// A* on the nav grid. Research: research/engine.md 5.2.
// - Octile heuristic (Red Blob Games, "Heuristics"). Move cost = step length x cost of the cell entered.
// - 8 neighbours; a diagonal step needs both side cells clear (no corner cutting).
// - Binary heap with decrease-key on Int32Array; node state stamped per search, never cleared.
// - Equal f: the node with the larger g goes first (fewer ties, same optimal cost).
// - A shared expansion budget per tick; a search that runs out continues next tick.
// - Goal on a blocked cell: the nearest clear cell in the start's connected part.
// Handles index fixed result slots, so nothing is allocated per request after warm-up.
// createPathfinder warms the search up on the real grid (opts.warm, default true), so the first
// match tick does not run cold code: without it the first step() took 8 to 20 ms in node.
import { DX, DY, nearestCell, needCells } from './grid.js';
import { pullInto, losXZ } from './smooth.js';

const SQRT2 = Math.SQRT2;
const OCT = SQRT2 - 2;
const GOAL_SEARCH = 12; // cells
// Default node expansions per step() (one sim tick). About 0.3 us each warm in node, so about 1 ms.
// The budget counts expansions, not ms, so the tick a path finishes on is the same on every machine
// (replays and state hashes stay equal). Critic CR-perf R0a finding 5: 6000 took 70 to 85% of the tick.
export const STEP_BUDGET = 3000;

export function createPathfinder(grid, opts = {}) {
  const { w, h, navCell } = grid;
  const n = w * h;
  const maxSlots = opts.maxRequests ?? 512;
  const g = new Float64Array(n), f = new Float64Array(n);
  const parent = new Int32Array(n), seen = new Uint32Array(n), closed = new Uint32Array(n);
  const heap = new Int32Array(n), hpos = new Int32Array(n);
  let size = 0, stamp = 0;

  const slots = [];
  for (let i = 0; i < maxSlots; i++) {
    slots.push({
      status: 'free', start: -1, goal: -1, need: 1, radius: 0, fromX: 0, fromZ: 0, toX: 0, toZ: 0, exactGoal: false,
      cells: new Int32Array(64), cellCount: 0, points: new Float32Array(32), pointCount: 0, count: 0, cost: 0, expanded: 0,
    });
  }
  const queue = new Int32Array(maxSlots);
  let qHead = 0, qLen = 0;
  let active = -1, waiting = 0; // waiting: slots with status 'pending'

  function less(a, b) { return f[a] < f[b] || (f[a] === f[b] && g[a] > g[b]); }
  function up(k) {
    const v = heap[k];
    while (k > 0) {
      const p = (k - 1) >> 1, pv = heap[p];
      if (!less(v, pv)) break;
      heap[k] = pv; hpos[pv] = k; k = p;
    }
    heap[k] = v; hpos[v] = k;
  }
  function down(k) {
    const v = heap[k];
    for (;;) {
      const l = 2 * k + 1;
      if (l >= size) break;
      const r = l + 1;
      const c = r < size && less(heap[r], heap[l]) ? r : l;
      if (!less(heap[c], v)) break;
      heap[k] = heap[c]; hpos[heap[k]] = k; k = c;
    }
    heap[k] = v; hpos[v] = k;
  }
  function pop() {
    const top = heap[0];
    size--;
    if (size > 0) { heap[0] = heap[size]; down(0); }
    return top;
  }

  function hOct(i, goal) {
    const dx = Math.abs((i % w) - (goal % w)), dy = Math.abs(((i / w) | 0) - ((goal / w) | 0));
    return dx + dy + OCT * (dx < dy ? dx : dy);
  }

  function request(from, to, radius = 0) {
    let id = -1;
    for (let i = 0; i < maxSlots; i++) if (slots[i].status === 'free') { id = i; break; }
    if (id < 0) throw new Error('pathfinder: no free request slot (release old handles)');
    const s = slots[id];
    s.radius = radius; s.need = needCells(radius, navCell);
    s.fromX = from[0]; s.fromZ = from[1]; s.toX = to[0]; s.toZ = to[1];
    s.cellCount = 0; s.pointCount = 0; s.count = 0; s.cost = 0; s.expanded = 0;
    const clear = grid.clearance, need = s.need;
    const sx = Math.floor(from[0] / navCell), sy = Math.floor(from[1] / navCell);
    const gx = Math.floor(to[0] / navCell), gy = Math.floor(to[1] / navCell);
    s.start = nearestCell(grid, sx, sy, GOAL_SEARCH, (i) => clear[i] >= need);
    if (s.start < 0) { s.status = 'fail'; return id; }
    const comp = grid.component(), sc = comp[s.start];
    s.goal = nearestCell(grid, gx, gy, GOAL_SEARCH, (i) => clear[i] >= need && comp[i] === sc);
    s.exactGoal = s.goal === gy * w + gx;
    if (s.goal < 0) { s.status = 'fail'; return id; }
    s.status = 'pending'; waiting++;
    // Released handles leave stale queue entries; drop them before the queue would wrap.
    if (qLen >= maxSlots) compact();
    queue[(qHead + qLen) % maxSlots] = id; qLen++;
    return id;
  }

  function compact() {
    let n = 0;
    for (let k = 0; k < qLen; k++) {
      const id = queue[(qHead + k) % maxSlots];
      if (slots[id].status === 'pending' && id !== active) queue[(qHead + n++) % maxSlots] = id;
    }
    qLen = n;
  }

  function begin(id) {
    const s = slots[id];
    stamp++;
    if (stamp === 0xffffffff) { seen.fill(0); closed.fill(0); stamp = 1; }
    size = 0;
    g[s.start] = 0; f[s.start] = hOct(s.start, s.goal); parent[s.start] = -1; seen[s.start] = stamp;
    heap[0] = s.start; hpos[s.start] = 0; size = 1;
    active = id;
  }

  // Run searches until the budget of node expansions is spent. Returns expansions used.
  function step(budget = STEP_BUDGET) {
    let used = 0;
    const open = grid.open, clear = grid.clearance;
    while (used < budget) {
      if (active < 0) {
        if (qLen === 0) break;
        const id = queue[qHead]; qHead = (qHead + 1) % maxSlots; qLen--;
        if (slots[id].status !== 'pending') continue; // released while queued
        begin(id);
      }
      const s = slots[active], goal = s.goal, need = s.need;
      let done = false;
      while (used < budget) {
        if (size === 0) { s.status = 'fail'; waiting--; done = true; break; }
        const i = pop();
        closed[i] = stamp;
        used++; s.expanded++;
        if (i === goal) { finish(s); done = true; break; }
        const x = i % w, y = (i / w) | 0, gi = g[i];
        for (let k = 0; k < 8; k++) {
          const nx = x + DX[k], ny = y + DY[k];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (clear[j] < need || closed[j] === stamp) continue;
          if (k >= 4 && (clear[y * w + nx] < need || clear[ny * w + x] < need)) continue;
          const ng = gi + (k >= 4 ? SQRT2 : 1) * open[j];
          if (seen[j] !== stamp) {
            seen[j] = stamp; g[j] = ng; f[j] = ng + hOct(j, goal); parent[j] = i;
            heap[size] = j; hpos[j] = size; size++; up(size - 1);
          } else if (ng < g[j]) {
            g[j] = ng; f[j] = ng + hOct(j, goal); parent[j] = i; up(hpos[j]);
          }
        }
      }
      if (done) active = -1;
    }
    return used;
  }

  function finish(s) {
    let len = 0;
    for (let i = s.goal; i !== -1; i = parent[i]) len++;
    if (s.cells.length < len) s.cells = new Int32Array(Math.max(len, s.cells.length * 2));
    let k = len;
    for (let i = s.goal; i !== -1; i = parent[i]) s.cells[--k] = i;
    s.cellCount = len;
    s.cost = g[s.goal];
    pullInto(grid, s.cells, len, s.radius, s);
    // End exactly on the asked point when it lies in the goal cell and is in sight.
    const c = s.count;
    if (s.exactGoal && c >= 2 && losXZ(grid, s.points[c * 2 - 4], s.points[c * 2 - 3], s.toX, s.toZ, s.radius)) {
      s.points[c * 2 - 2] = s.toX; s.points[c * 2 - 1] = s.toZ;
    }
    s.pointCount = c;
    s.status = 'done'; waiting--;
  }

  function result(id) { return slots[id]; }
  function release(id) {
    const s = slots[id];
    if (active === id) active = -1;
    if (s.status === 'pending') waiting--;
    s.status = 'free';
  }
  // Requests still waiting for a result.
  function pending() { return waiting; }

  // Throwaway searches between spread clear cells, run in small steps so V8 compiles both the
  // inner loop and step() itself. Leaves no slot in use and no search queued.
  function warm(pairs = 6) {
    if (qLen > 0 || active >= 0) return 0;
    const clear = grid.clearance, cells = [];
    // A fixed spread of probes (golden ratio steps), so warm-up is the same on every run.
    for (let k = 0; k < 64 && cells.length < pairs * 2; k++) {
      const fx = (k * 0.6180339887) % 1, fy = (k * 0.7548776662 + 0.5) % 1;
      const c = nearestCell(grid, (fx * w) | 0, (fy * h) | 0, GOAL_SEARCH, (i) => clear[i] >= 1);
      if (c >= 0) cells.push(c);
    }
    let used = 0;
    for (let k = 0; k + 1 < cells.length; k += 2) {
      const a = cells[k], b = cells[k + 1];
      const id = request([(a % w + 0.5) * navCell, (((a / w) | 0) + 0.5) * navCell], [(b % w + 0.5) * navCell, (((b / w) | 0) + 0.5) * navCell], 0);
      for (let t = 0; t < 400 && slots[id].status === 'pending'; t++) used += step(500);
      release(id);
    }
    return used;
  }

  const pf = { request, step, result, release, pending, warm };
  if (opts.warm !== false) warm();
  return pf;
}

// Sync search for tests and tools. Returns a copy of the result.
const finders = new WeakMap();
export function findPath(grid, from, to, radius = 0) {
  let pf = finders.get(grid);
  if (!pf) { pf = createPathfinder(grid, { maxRequests: 4, warm: false }); finders.set(grid, pf); }
  const h = pf.request(from, to, radius);
  while (pf.result(h).status === 'pending') pf.step(Infinity);
  const s = pf.result(h);
  const out = {
    status: s.status, cost: s.cost, expanded: s.expanded,
    cells: s.cells.slice(0, s.cellCount), cellCount: s.cellCount,
    points: s.points.slice(0, s.pointCount * 2), pointCount: s.pointCount,
  };
  pf.release(h);
  return out;
}
