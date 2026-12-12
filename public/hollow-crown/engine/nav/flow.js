// Lane flow fields. Research: research/engine.md 5.4.
// One integration field per lane and team: Dijkstra from the enemy end of the lane over walk cost,
// plus a cost for standing outside the lane band, so waves keep to their lane. Each cell stores the
// direction (0-7, 255 = none) to its best neighbour.
// Costs are integers (straight 10, diagonal 14), so a partial repair gives exactly the values of a
// full rebuild. After a dynamic block, refresh() repairs only the cells whose route changed and
// marks the 32 x 32 cell tiles it wrote (Emerson, "Crowd Pathfinding and Steering Using Flow Field
// Tiles", Game AI Pro 2013; the repair is the usual invalidate-then-resweep of incremental Dijkstra).
import { DX, DY, nearestCell, createNavGrid } from './grid.js';

export const NONE = 255;
export const TILE = 32;
const INF = 0xffffffff;
const STEP = Uint8Array.from([10, 10, 10, 10, 14, 14, 14, 14]);
const INV = Float32Array.from([1, 1, 1, 1, Math.SQRT1_2, Math.SQRT1_2, Math.SQRT1_2, Math.SQRT1_2]);

// Distance in tiles from world (x, z) to a polyline [[x, z], ...].
export function polylineDistance(points, x, z) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const ax = points[i - 1][0], az = points[i - 1][1], bx = points[i][0], bz = points[i][1];
    const vx = bx - ax, vz = bz - az, len2 = vx * vx + vz * vz;
    let t = len2 > 0 ? ((x - ax) * vx + (z - az) * vz) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = ax + vx * t - x, dz = az + vz * t - z, d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// Per-cell distance to the lane line, in tiles.
export function laneDistanceField(grid, points, out = new Float32Array(grid.w * grid.h)) {
  const { w, h, navCell } = grid;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = polylineDistance(points, (x + 0.5) * navCell, (y + 0.5) * navCell);
  return out;
}

// lanePoints run from team 0's base to team 1's base. Team 0 walks to the last point, team 1 to the first.
// opts.halfWidth: lane band half width in tiles (default 4). opts.penalty: extra cost per tile outside.
export function buildLaneField(grid, lanePoints, team, opts = {}) {
  if (!warmed) warmRefresh();
  const { w, h, navCell } = grid;
  const n = w * h;
  const halfWidth = opts.halfWidth ?? 4, penalty = opts.penalty ?? 2;
  const dist = laneDistanceField(grid, lanePoints);
  const band = new Uint8Array(n), pen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const over = dist[i] - halfWidth;
    if (over <= 0) band[i] = 1;
    else pen[i] = Math.min(200, Math.ceil(over * penalty));
  }
  const end = team === 0 ? lanePoints[lanePoints.length - 1] : lanePoints[0];
  const open = grid.open;
  // A lane end on a cell edge (a Crownstone at a whole tile) takes the cell on the map centre's side,
  // so the two teams' goals are mirror cells on a point-symmetric map (P6B side bias; before, team 1's
  // goal sat one cell off and every value of its fields with it).
  const edgeCell = (v, n) => { const t = v / navCell, c = Math.floor(t); return c === t && c > n / 2 ? c - 1 : c; };
  const goal = nearestCell(grid, edgeCell(end[0], w), edgeCell(end[1], h), 16, (i) => open[i] > 0);
  const tilesX = Math.ceil(w / TILE), tilesY = Math.ceil(h / TILE);
  const field = {
    grid, team, points: lanePoints, w, h, goal, band, pen,
    value: new Uint32Array(n).fill(INF), dir: new Uint8Array(n).fill(NONE),
    tilesX, tilesY, touched: new Uint8Array(tilesX * tilesY), touchedCount: 0,
    heap: new Int32Array(n), hpos: new Int32Array(n).fill(-1), size: 0,
    queue: new Int32Array(n), queued: [], qi: 0, lastRect: null, phase: 0, qHead: 0, qTail: 0,
    rx0: 0, ry0: 0, rx1: 0, ry1: 0, version: grid.version,
  };
  if (goal >= 0) {
    field.value[goal] = 0;
    push(field, goal);
    sweep(field, Infinity);
  }
  field.touched.fill(0); field.touchedCount = 0;
  return field;
}

// Unit direction for a world point: [dx, dz]. [0, 0] at the goal or where no route exists.
const scratch = new Float32Array(2);
export function sample(field, x, z, out = scratch) {
  const { w, h } = field, s = field.grid.navCell;
  const cx = Math.floor(x / s), cy = Math.floor(z / s);
  out[0] = 0; out[1] = 0;
  if (cx < 0 || cy < 0 || cx >= w || cy >= h) return out;
  const c = cy * w + cx, d = field.dir[c];
  if (d === NONE) {
    // No route from this cell: the goal itself, or a cell off the field (a unit pushed into a corner
    // the field does not cover). Off the field, head for the nearest cell that has a route (P3D:
    // before, such a unit got [0, 0] and stood there for good).
    if (c !== field.goal) offField(field, cx, cy, x, z, out);
    return out;
  }
  // Aim at the centre of the cell two steps down the field (P3D). The raw step direction sent a unit
  // that stood off its cell's centre, near a wall corner, straight into the corner; heading for a
  // cell centre ahead pulls it back onto the route.
  let tx = cx + DX[d], ty = cy + DY[d];
  const d2 = field.dir[ty * w + tx];
  if (d2 !== NONE) { tx += DX[d2]; ty += DY[d2]; }
  const ax = (tx + 0.5) * s - x, az = (ty + 0.5) * s - z, l = Math.sqrt(ax * ax + az * az);
  if (l > 1e-9) { out[0] = ax / l; out[1] = az / l; } else { out[0] = DX[d] * INV[d]; out[1] = DY[d] * INV[d]; }
  return out;
}

// Rings of 1 to OFF_RING cells (5 tiles) round (cx, cy): the routed cell with the lowest value in the first
// ring that has one; out gets the unit direction from (x, z) to its centre. [0, 0] if none.
const OFF_RING = 10;
function offField(field, cx, cy, x, z, out) {
  const { w, h, value } = field, s = field.grid.navCell;
  for (let r = 1; r <= OFF_RING; r++) {
    let best = -1, bv = INF;
    for (let y = cy - r; y <= cy + r; y++) {
      if (y < 0 || y >= h) continue;
      const edge = y === cy - r || y === cy + r;
      for (let xx = cx - r; xx <= cx + r; xx += edge ? 1 : 2 * r) {
        if (xx < 0 || xx >= w) continue;
        const i = y * w + xx;
        if (value[i] < bv) { bv = value[i]; best = i; }
      }
    }
    if (best >= 0) {
      const dx = ((best % w) + 0.5) * s - x, dz = (((best / w) | 0) + 0.5) * s - z;
      const l = Math.sqrt(dx * dx + dz * dz);
      if (l > 1e-9) { out[0] = dx / l; out[1] = dz / l; }
      return;
    }
  }
}

// Default work per refresh() call, in units (one heap pop or one dropped or seeded cell).
// About 0.4 ms warm in node (about 0.2 us a unit). Critic CR-perf R0a finding 4: the old
// unbounded default took up to 18.7 ms in one call.
export const REFRESH_BUDGET = 2000;

// Repair the field after the grid changed inside rect (a cell rect from grid.takeDirty()).
// Call again with the same rect, once per tick, until it returns true. Every phase of the repair
// (drop, seed, sweep) counts against the budget, so one call stays short; a big repair is spread
// over several ticks. Until it is done, dropped cells have no direction ([0, 0]).
// Several rects queue up and are done in order.
// buildLaneField is for load time only (about 12 ms a field); during a match use refresh.
export function refresh(field, rect, budget = REFRESH_BUDGET) {
  if (rect && rect !== field.lastRect) enqueue(field, rect);
  run(field, budget);
  return done(field);
}

// Repair several fields (all lanes and teams) after one change, with one shared budget per call.
// Fields are done in order. Returns true when all are done.
export function refreshAll(fields, rect, budget = REFRESH_BUDGET) {
  let left = budget;
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    if (rect && rect !== f.lastRect) enqueue(f, rect);
    if (left > 0) left -= run(f, left);
  }
  for (let i = 0; i < fields.length; i++) if (!done(fields[i])) return false;
  return true;
}

// Run a few repairs on a small private grid once, at load, so the repair code is compiled
// before the first block in a match (cold, the first call took 1.6 to 3 ms instead of 0.4).
let warmed = false;
export function warmRefresh() {
  warmed = true;
  const w = 64, walk = new Uint8Array(w * w).fill(1);
  const g = createNavGrid({ w, h: w, navCell: 0.5, walk });
  const f = buildLaneField(g, [[2, 16], [30, 16]], 0, { halfWidth: 3 });
  for (let k = 0; k < 6; k++) {
    const r = g.block({ cx0: 20 + k, cy0: 20, cx1: 22 + k, cy1: 44 });
    for (const rect of g.takeDirty()) while (!refresh(f, rect, 300));
    g.unblock(r);
    for (const rect of g.takeDirty()) while (!refresh(f, rect, 300));
  }
}

function done(field) { return field.phase === 0 && field.qi >= field.queued.length; }

function enqueue(field, rect) {
  // touched lists the tiles written since the field was last idle.
  if (done(field)) { field.touched.fill(0); field.touchedCount = 0; field.queued.length = 0; field.qi = 0; }
  field.queued.push(rect); field.lastRect = rect;
}

// Spend up to budget units on the queued repairs. Returns the units used.
function run(field, budget) {
  let used = 0;
  while (used < budget) {
    if (field.phase === 0) {
      if (field.qi >= field.queued.length) break;
      used += startScan(field, field.queued[field.qi++]);
      field.phase = 1;
    } else if (field.phase === 1) used += cascade(field, budget - used);
    else if (field.phase === 2) used += seed(field, budget - used);
    else {
      used += sweep(field, budget - used);
      if (field.size === 0) field.phase = 0;
    }
  }
  if (done(field)) { field.queued.length = 0; field.qi = 0; }
  field.version = field.grid.version;
  return used;
}

// --- internals ---

function markTile(field, i) {
  const t = (((i / field.w) | 0) >> 5) * field.tilesX + ((i % field.w) >> 5);
  if (!field.touched[t]) { field.touched[t] = 1; field.touchedCount++; }
}

// May a unit on cell v take move k? Target clear, and both side cells clear for a diagonal.
function legal(field, v, k) {
  const { w, h } = field, open = field.grid.open;
  const x = v % w, y = (v / w) | 0, nx = x + DX[k], ny = y + DY[k];
  if (nx < 0 || ny < 0 || nx >= w || ny >= h || open[ny * w + nx] === 0) return false;
  return k < 4 || (open[y * w + nx] !== 0 && open[ny * w + x] !== 0);
}

function less(field, a, b) { return field.value[a] < field.value[b] || (field.value[a] === field.value[b] && a < b); }
function up(field, k) {
  const heap = field.heap, hpos = field.hpos, v = heap[k];
  while (k > 0) {
    const p = (k - 1) >> 1;
    if (!less(field, v, heap[p])) break;
    heap[k] = heap[p]; hpos[heap[k]] = k; k = p;
  }
  heap[k] = v; hpos[v] = k;
}
function down(field, k) {
  const heap = field.heap, hpos = field.hpos, v = heap[k], size = field.size;
  for (;;) {
    const l = 2 * k + 1;
    if (l >= size) break;
    const c = l + 1 < size && less(field, heap[l + 1], heap[l]) ? l + 1 : l;
    if (!less(field, heap[c], v)) break;
    heap[k] = heap[c]; hpos[heap[k]] = k; k = c;
  }
  heap[k] = v; hpos[v] = k;
}
function push(field, i) {
  if (field.hpos[i] >= 0) { up(field, field.hpos[i]); return; }
  field.heap[field.size] = i; field.hpos[i] = field.size; field.size++;
  up(field, field.size - 1);
}
function pop(field) {
  const heap = field.heap, top = heap[0];
  field.hpos[top] = -1;
  field.size--;
  if (field.size > 0) { heap[0] = heap[field.size]; field.hpos[heap[0]] = 0; down(field, 0); }
  return top;
}

// Dijkstra outward from the heap: a cell v that can step onto popped u gets value[u] + cost(v).
function sweep(field, budget) {
  const { w, h, value, dir, pen } = field, open = field.grid.open, team = field.team ? 1 : 0;
  let used = 0;
  while (field.size > 0 && used < budget) {
    const u = pop(field);
    used++;
    const vu = value[u];
    if (vu === INF) continue;
    const x = u % w, y = (u / w) | 0;
    for (let k = 0; k < 8; k++) {
      // Neighbour v steps onto u with move k' (the opposite of k).
      const nx = x + DX[k], ny = y + DY[k];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const v = ny * w + nx;
      if (open[v] === 0) continue;
      if (k >= 4 && (open[y * w + nx] === 0 || open[ny * w + x] === 0)) continue;
      const nv = vu + STEP[k] * (open[v] + pen[v]);
      if (nv < value[v]) {
        value[v] = nv; dir[v] = OPP[k]; markTile(field, v);
        push(field, v);
      } else if (nv === value[v] && v !== field.goal && RANK[team * 8 + OPP[k]] < RANK[team * 8 + dir[v]]) {
        // an equal route: the tie goes to a fixed direction order, mirrored for team 1 (P6B side bias)
        dir[v] = OPP[k]; markTile(field, v);
      }
    }
  }
  return used;
}
const OPP = Uint8Array.from([1, 0, 3, 2, 7, 6, 5, 4]);
// Tie order of the 8 moves (lower wins), then the same order for team 1 with each move turned round.
// The map is point-symmetric and team 1's field is team 0's turned half round, so a tie that team 0
// breaks toward move d team 1 breaks toward OPP[d]. Before, ties went to whichever cell the heap
// popped first (by cell index), and the two teams' waves took different steps on mirrored ground
// (P6B: the waves drifted apart in the first second, and Veilwood won most matches). RANK[NONE]
// does not exist, so a cell without a direction (dir NONE) is set by the strict branch first.
const RANK = Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 1, 0, 3, 2, 7, 6, 5, 4]);

// A repair runs in phases so it can stop at any point and go on next call:
// 1 scan the rect and drop cells whose step is now blocked or illegal (cost: rect cells),
// cascade: drop every cell whose direction leads into a dropped cell (cost: 1 per dropped cell),
// 2 seed: push the clear cells with a value next to a dropped cell, and the rect cells (1 per cell),
// 3 sweep: Dijkstra from the seeds (1 per pop).
function startScan(field, rect) {
  const { w, h, value, dir, queue } = field, open = field.grid.open;
  const x0 = Math.max(0, rect.cx0 - 1), y0 = Math.max(0, rect.cy0 - 1);
  const x1 = Math.min(w, rect.cx1 + 1), y1 = Math.min(h, rect.cy1 + 1);
  field.rx0 = x0; field.ry0 = y0; field.rx1 = x1; field.ry1 = y1;
  let tail = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * w + x;
    if (value[i] === INF) continue;
    if (i === field.goal && open[i] !== 0) continue;
    if (open[i] === 0 || (i !== field.goal && (dir[i] === NONE || !legal(field, i, dir[i])))) {
      value[i] = INF; dir[i] = NONE; markTile(field, i); queue[tail++] = i;
    }
  }
  field.qHead = 0; field.qTail = tail;
  return Math.max(1, (x1 - x0) * (y1 - y0));
}

function cascade(field, budget) {
  const { w, h, value, dir, queue } = field;
  let head = field.qHead, tail = field.qTail, used = 0;
  while (head < tail && used < budget) {
    const c = queue[head++], x = c % w, y = (c / w) | 0;
    used++;
    for (let k = 0; k < 8; k++) {
      const nx = x + DX[k], ny = y + DY[k];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const v = ny * w + nx;
      if (value[v] !== INF && dir[v] === OPP[k]) { value[v] = INF; dir[v] = NONE; markTile(field, v); queue[tail++] = v; }
    }
  }
  field.qHead = head; field.qTail = tail;
  if (head >= tail) { field.phase = 2; field.qHead = 0; }
  return used;
}

function seed(field, budget) {
  const { w, h, value, dir, queue } = field, open = field.grid.open;
  let head = field.qHead, used = 0;
  const tail = field.qTail;
  while (head < tail && used < budget) {
    const c = queue[head++], x = c % w, y = (c / w) | 0;
    used++;
    for (let k = 0; k < 8; k++) {
      const nx = x + DX[k], ny = y + DY[k];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const v = ny * w + nx;
      if (value[v] !== INF && open[v] !== 0) push(field, v);
    }
  }
  field.qHead = head;
  if (head < tail) return used;
  // The cells in the rect (newly opened cells take their value from these), then the goal.
  for (let y = field.ry0; y < field.ry1; y++) for (let x = field.rx0; x < field.rx1; x++) {
    const i = y * w + x;
    if (value[i] !== INF && open[i] !== 0) push(field, i);
  }
  used += Math.max(1, (field.rx1 - field.rx0) * (field.ry1 - field.ry0));
  // A goal cell that was blocked and is open again.
  if (field.goal >= 0 && open[field.goal] !== 0 && value[field.goal] !== 0) { value[field.goal] = 0; dir[field.goal] = NONE; push(field, field.goal); }
  field.phase = 3;
  return used;
}
