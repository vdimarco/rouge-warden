// Navigation checks for Hollow Crown (package E6): grid, clearance, A*, string pulling,
// flow fields, dynamic blocks, vision rays and timing.
// Run: node qa/hollow-crown/nav.test.mjs
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

const nav = await import('../../public/hollow-crown/engine/nav/index.js');
const { createNavGrid, createPathfinder, findPath, lineOfSight, pull, buildLaneField, sample, refresh, refreshAll, visibleCells, REFRESH_BUDGET, STEP_BUDGET } = nav;
const { makeSampleLevel } = await import('../../public/hollow-crown/engine/level/index.js');
const { createRng } = await import('../../public/hollow-crown/engine/core/index.js');

// Collect the garbage of earlier tests before a timed part, so a 3 to 5 ms Mark-Compact of test
// garbage does not land inside a measured call (seen with --trace-gc). The game code itself
// allocates nothing in refresh() or step().
import v8 from 'node:v8';
import vm from 'node:vm';
v8.setFlagsFromString('--expose-gc');
const collect = vm.runInNewContext('gc');

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

const N = 256;
const SQRT2 = Math.SQRT2;
const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];

// A 256x256 test grid: random wall blobs, thin walls with gaps, and random move costs.
function makeTestGrid(seed) {
  const r = createRng(seed).stream('grid');
  const walk = new Uint8Array(N * N).fill(1);
  for (let i = 0; i < N * N; i++) { const c = r.float(); if (c < 0.15) walk[i] = 2; else if (c < 0.2) walk[i] = 4; }
  for (let k = 0; k < 260; k++) {
    const cx = r.int(0, N - 1), cy = r.int(0, N - 1), rad = r.range(1, 7);
    for (let y = Math.max(0, cy - 8); y < Math.min(N, cy + 9); y++)
      for (let x = Math.max(0, cx - 8); x < Math.min(N, cx + 9); x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) walk[y * N + x] = 0;
  }
  // Long walls with one-cell diagonal gaps: the corner rule must stop paths squeezing through.
  for (let k = 0; k < 14; k++) {
    const y0 = r.int(10, N - 11), x0 = r.int(0, 100), len = r.int(40, 150);
    for (let x = x0; x < Math.min(N, x0 + len); x++) walk[y0 * N + x] = 0;
    const g = r.int(x0 + 2, Math.min(N - 3, x0 + len - 3));
    walk[y0 * N + g] = 1; walk[y0 * N + g + 1] = 0;
  }
  // Diagonal-only gaps: two blocked cells that touch at a corner.
  for (let k = 0; k < 40; k++) {
    const x = r.int(1, N - 3), y = r.int(1, N - 3);
    walk[y * N + x] = 0; walk[(y + 1) * N + x + 1] = 0; walk[y * N + x + 1] = 1; walk[(y + 1) * N + x] = 1;
  }
  return createNavGrid({ w: N, h: N, navCell: 0.5, walk });
}

// Reference Dijkstra with the same move rules (8 neighbours, no corner cutting, cost = step * cell cost).
function dijkstra(grid, s, g, radius) {
  const n = grid.w * grid.h, dist = new Float64Array(n).fill(Infinity), done = new Uint8Array(n);
  const heap = []; // simple array heap of [d, i]
  const push = (d, i) => { heap.push([d, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, rr = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (rr < heap.length && heap[rr][0] < heap[m][0]) m = rr; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  dist[s] = 0; push(0, s);
  while (heap.length) {
    const [d, i] = pop();
    if (done[i]) continue; done[i] = 1;
    if (i === g) return d;
    const x = i % grid.w, y = (i / grid.w) | 0;
    for (let k = 0; k < 8; k++) {
      const nx = x + DX[k], ny = y + DY[k];
      if (!grid.walkable(nx, ny, radius)) continue;
      if (k >= 4 && (!grid.walkable(x + DX[k], y, radius) || !grid.walkable(x, y + DY[k], radius))) continue;
      const j = ny * grid.w + nx, nd = d + (k >= 4 ? SQRT2 : 1) * grid.cost(nx, ny);
      if (nd < dist[j]) { dist[j] = nd; push(nd, j); }
    }
  }
  return Infinity;
}

function randomWalkable(grid, r, radius) {
  for (;;) { const x = r.int(0, grid.w - 1), y = r.int(0, grid.h - 1); if (grid.walkable(x, y, radius)) return [x, y]; }
}
const center = (grid, c) => grid.toWorld(c[0], c[1]);

const grid = makeTestGrid(7);
const pairs = [];
{
  const r = createRng(99).stream('pairs');
  while (pairs.length < 200) {
    const radius = pairs.length % 4 === 3 ? 0.5 : 0;
    const a = randomWalkable(grid, r, radius), b = randomWalkable(grid, r, radius);
    pairs.push({ a, b, radius });
  }
}

test('grid: size, cells, walkable and clearance', () => {
  assert.equal(grid.w, 256); assert.equal(grid.h, 256);
  assert.deepEqual(grid.toCell(10.2, 3.9), [20, 7]);
  assert.deepEqual(grid.toWorld(20, 7), [10.25, 3.75]);
  assert.equal(grid.walkable(-1, 0, 0), false);
  // Clearance: blocked cells are 0, a cell next to a block is 1, and it never overstates the true distance.
  let checked = 0;
  for (let y = 0; y < N; y += 3) for (let x = 0; x < N; x += 3) {
    const c = grid.clearance[y * N + x];
    if (grid.cost(x, y) === 0) { assert.equal(c, 0); continue; }
    // True distance in cells to the nearest blocked cell or the outside.
    let best = Math.min(x + 1, y + 1, N - x, N - y);
    for (let yy = Math.max(0, y - 20); yy < Math.min(N, y + 21); yy++) for (let xx = Math.max(0, x - 20); xx < Math.min(N, x + 21); xx++)
      if (grid.cost(xx, yy) === 0) best = Math.min(best, Math.hypot(xx - x, yy - y));
    // The 3-4 chamfer is within about 6% of the true distance (Borgefors 1986).
    assert.ok(c <= best * 1.065 + 1e-9, `clearance ${c} > true ${best} at ${x},${y}`);
    assert.ok(c >= Math.min(16, Math.floor(best * 0.9)) - 1, `clearance ${c} far below true ${best}`);
    checked++;
  }
  assert.ok(checked > 3000);
});

test('A*: optimal octile paths on 200 random pairs (checked against Dijkstra)', () => {
  let found = 0, none = 0;
  for (const { a, b, radius } of pairs) {
    const ref = dijkstra(grid, a[1] * N + a[0], b[1] * N + b[0], radius);
    const res = findPath(grid, center(grid, a), center(grid, b), radius);
    if (ref === Infinity) {
      // Unreachable: either a fast fail or a path to the nearest reachable cell, never to the goal itself.
      assert.ok(res.status === 'fail' || res.cells[res.cellCount - 1] !== b[1] * N + b[0]);
      none++; continue;
    }
    assert.equal(res.status, 'done');
    assert.ok(Math.abs(res.cost - ref) < 1e-6, `cost ${res.cost} vs dijkstra ${ref}`);
    // The cell path really costs what it claims.
    let c = 0;
    for (let i = 1; i < res.cellCount; i++) {
      const p = res.cells[i - 1], q = res.cells[i];
      const diag = (p % N) !== (q % N) && ((p / N) | 0) !== ((q / N) | 0);
      c += (diag ? SQRT2 : 1) * grid.cost(q % N, (q / N) | 0);
    }
    assert.ok(Math.abs(c - ref) < 1e-6);
    found++;
  }
  console.log(`    ${found} paths match Dijkstra, ${none} unreachable pairs fail`);
  assert.ok(found >= 150);
});

test('A*: no path cuts a blocked corner', () => {
  let diag = 0;
  for (const { a, b, radius } of pairs) {
    const res = findPath(grid, center(grid, a), center(grid, b), radius);
    if (res.status !== 'done') continue;
    for (let i = 1; i < res.cellCount; i++) {
      const p = res.cells[i - 1], q = res.cells[i];
      const px = p % N, py = (p / N) | 0, qx = q % N, qy = (q / N) | 0;
      assert.ok(Math.abs(px - qx) <= 1 && Math.abs(py - qy) <= 1, 'steps are neighbours');
      assert.ok(grid.walkable(qx, qy, radius));
      if (px !== qx && py !== qy) {
        diag++;
        assert.ok(grid.walkable(qx, py, radius) && grid.walkable(px, qy, radius), `corner cut at ${px},${py} -> ${qx},${qy}`);
      }
    }
  }
  assert.ok(diag > 1000);
});

test('A*: nearest reachable goal when the goal is blocked or walled in; far unreachable goal fails fast', () => {
  let blocked = -1;
  for (let i = 0; i < N * N; i++) if (grid.cost(i % N, (i / N) | 0) === 0 && grid.clearance[i] === 0) {
    const x = i % N, y = (i / N) | 0; if (x > 5 && y > 5 && x < N - 6 && y < N - 6) { blocked = i; break; }
  }
  const r = createRng(3).stream('x');
  const from = randomWalkable(grid, r, 0);
  const res = findPath(grid, center(grid, from), grid.toWorld(blocked % N, (blocked / N) | 0), 0);
  assert.ok(res.status === 'done' || res.status === 'fail');
  if (res.status === 'done') {
    const last = res.cells[res.cellCount - 1];
    assert.ok(Math.hypot(last % N - blocked % N, ((last / N) | 0) - ((blocked / N) | 0)) <= 8);
  }
  // A walled-in pocket.
  const walk = new Uint8Array(64 * 64).fill(1);
  for (let k = 20; k <= 30; k++) { walk[20 * 64 + k] = 0; walk[30 * 64 + k] = 0; walk[k * 64 + 20] = 0; walk[k * 64 + 30] = 0; }
  const g2 = createNavGrid({ w: 64, h: 64, navCell: 0.5, walk });
  const inPocket = findPath(g2, g2.toWorld(2, 2), g2.toWorld(25, 25), 0);
  assert.equal(inPocket.status, 'done');
  const end = inPocket.cells[inPocket.cellCount - 1], ex = end % 64, ey = (end / 64) | 0;
  assert.ok(!(ex > 20 && ex < 30 && ey > 20 && ey < 30), 'ends outside the pocket');
  assert.ok(Math.hypot(ex - 25, ey - 25) <= 7, 'next to the pocket wall');
  // A wall that splits the map: a goal far behind it fails at once, with no search.
  walk.fill(1); for (let y = 0; y < 64; y++) walk[y * 64 + 32] = 0;
  const g3 = createNavGrid({ w: 64, h: 64, navCell: 0.5, walk });
  const pf = createPathfinder(g3);
  const h = pf.request(g3.toWorld(2, 2), g3.toWorld(60, 40), 0);
  assert.equal(pf.result(h).status, 'fail');
  pf.step(10);
  assert.equal(pf.result(h).expanded, 0, 'failed by the connected-part check');
});

test('A*: budgeted search gives the same result as sync', () => {
  const pf = createPathfinder(grid);
  const handles = pairs.slice(0, 60).map((p) => pf.request(center(grid, p.a), center(grid, p.b), p.radius));
  let ticks = 0;
  while (handles.some((h) => pf.result(h).status === 'pending')) { pf.step(97); ticks++; assert.ok(ticks < 100000); }
  pairs.slice(0, 60).forEach((p, k) => {
    const sync = findPath(grid, center(grid, p.a), center(grid, p.b), p.radius), got = pf.result(handles[k]);
    assert.equal(got.status, sync.status);
    if (sync.status !== 'done') return;
    assert.equal(got.cost, sync.cost);
    assert.deepEqual(Array.from(got.cells.subarray(0, got.cellCount)), Array.from(sync.cells.subarray(0, sync.cellCount)));
    assert.deepEqual(Array.from(got.points.subarray(0, got.pointCount * 2)), Array.from(sync.points.subarray(0, sync.pointCount * 2)));
  });
  handles.forEach((h) => pf.release(h));
  console.log(`    60 searches at 97 expansions a step took ${ticks} steps`);
});

test('string pulling keeps line of sight with clearance', () => {
  let legs = 0, cut = 0;
  for (const { a, b, radius } of pairs) {
    const res = findPath(grid, center(grid, a), center(grid, b), radius);
    if (res.status !== 'done') continue;
    const P = res.points;
    for (let i = 1; i < res.pointCount; i++) {
      assert.ok(lineOfSight(grid, [P[i * 2 - 2], P[i * 2 - 1]], [P[i * 2], P[i * 2 + 1]], radius), 'leg keeps sight');
      legs++;
    }
    let len = 0;
    for (let i = 1; i < res.pointCount; i++) len += Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]);
    let cellLen = 0;
    for (let i = 1; i < res.cellCount; i++) { const p = res.cells[i - 1], q = res.cells[i]; cellLen += Math.hypot(p % N - q % N, ((p / N) | 0) - ((q / N) | 0)) * 0.5; }
    assert.ok(len <= cellLen + 1e-6);
    cut += res.cellCount - res.pointCount;
  }
  // Pull on a straight open corridor keeps only the ends.
  const walk = new Uint8Array(32 * 32).fill(1);
  const g2 = createNavGrid({ w: 32, h: 32, navCell: 0.5, walk });
  const cells = []; for (let k = 0; k < 20; k++) cells.push(5 * 32 + 5 + k);
  const out = pull(g2, Int32Array.from(cells), 0);
  assert.equal(out.length, 4);
  // A wall next to the line: with clearance the line is refused, without it is allowed.
  walk.fill(1); for (let x = 0; x < 32; x++) walk[10 * 32 + x] = 0;
  const g3 = createNavGrid({ w: 32, h: 32, navCell: 0.5, walk });
  assert.equal(lineOfSight(g3, g3.toWorld(2, 11), g3.toWorld(28, 11), 0), true);
  assert.equal(lineOfSight(g3, g3.toWorld(2, 11), g3.toWorld(28, 11), 0.5), false);
  assert.equal(lineOfSight(g3, g3.toWorld(2, 9), g3.toWorld(28, 11), 0), false);
  console.log(`    ${legs} legs checked, ${cut} cells dropped by pulling`);
});

// Flow fields on the sample three-lane level.
const level = makeSampleLevel();
const lgrid = createNavGrid(level);

function followToGoal(field, i, maxSteps, g = lgrid) {
  const w = g.w;
  for (let s = 0; s < maxSteps; s++) {
    if (i === field.goal) return true;
    const d = field.dir[i];
    if (d > 7) return false;
    const x = i % w + DX[d], y = ((i / w) | 0) + DY[d];
    if (!g.walkable(x, y, 0)) return false;
    i = y * w + x;
  }
  return false;
}

test('flow fields lead every walkable cell of the lane band to the goal', () => {
  let cells = 0;
  for (const lane of level.lanes) for (const team of [0, 1]) {
    const field = buildLaneField(lgrid, lane.points, team);
    const goalPt = team === 0 ? lane.points[lane.points.length - 1] : lane.points[0];
    const [gx, gy] = lgrid.toCell(goalPt[0], goalPt[1]);
    assert.ok(Math.hypot(field.goal % lgrid.w - gx, ((field.goal / lgrid.w) | 0) - gy) < 4);
    for (let i = 0; i < lgrid.w * lgrid.h; i++) {
      if (field.band[i] === 0 || !lgrid.walkable(i % lgrid.w, (i / lgrid.w) | 0, 0)) continue;
      assert.ok(followToGoal(field, i, 4000), `lane ${lane.id} team ${team}: cell ${i % lgrid.w},${(i / lgrid.w) | 0} does not reach the goal`);
      cells++;
    }
    // sample() gives a unit direction toward the goal along the lane.
    const mid = lane.points[1];
    const [dx, dz] = sample(field, mid[0], mid[1]);
    assert.ok(Math.abs(Math.hypot(dx, dz) - 1) < 1e-6);
  }
  console.log(`    ${cells} lane band cells followed to their goal (3 lanes x 2 teams)`);
  assert.ok(cells > 20000);
});

test('flow: waves keep to their lane (path stays in the band)', () => {
  const lane = level.lanes[0], field = buildLaneField(lgrid, lane.points, 0);
  let i = (() => { const [x, y] = lgrid.toCell(lane.points[0][0], lane.points[0][1]); return y * lgrid.w + x; })();
  let out = 0, steps = 0;
  while (i !== field.goal && steps < 5000) {
    const d = field.dir[i]; i = (((i / lgrid.w) | 0) + DY[d]) * lgrid.w + i % lgrid.w + DX[d];
    if (!field.band[i]) out++; steps++;
  }
  assert.equal(i, field.goal);
  assert.equal(out, 0);
});

function sameField(a, b) {
  let diff = 0;
  for (let i = 0; i < a.value.length; i++) if (a.value[i] !== b.value[i]) diff++;
  return diff;
}

test('dynamic block rebuilds only touched tiles and matches a full rebuild', () => {
  const g = createNavGrid(level);
  const lane = level.lanes[1];
  const field = buildLaneField(g, lane.points, 0);
  const before = Uint32Array.from(field.value);
  const v0 = g.version;
  // A 3x3 tile wall across part of the middle lane.
  const p = lane.points[1];
  const cellRect = g.block({ x0: p[0] - 6, z0: p[1] - 1.5, x1: p[0] + 1.5, z1: p[1] + 1.5 });
  assert.ok(g.version > v0);
  const dirty = g.takeDirty();
  assert.equal(dirty.length, 1);
  // Default budget: one call per tick, each call short (CR-perf R0a finding 4).
  collect();
  let calls = 0, worst = 0, ms = 0;
  for (let ok = false; !ok;) { const t = performance.now(); ok = refresh(field, dirty[0]); const d = performance.now() - t; ms += d; worst = Math.max(worst, d); calls++; }
  const full = buildLaneField(g, lane.points, 0);
  assert.equal(sameField(field, full), 0, 'refreshed field equals a full rebuild');
  const total = field.tilesX * field.tilesY;
  // Every tile whose values changed was marked touched; untouched tiles kept their values.
  let changedTiles = 0;
  for (let ty = 0; ty < field.tilesY; ty++) for (let tx = 0; tx < field.tilesX; tx++) {
    let changed = false;
    for (let y = ty * 32; y < ty * 32 + 32 && !changed; y++) for (let x = tx * 32; x < tx * 32 + 32; x++) if (before[y * g.w + x] !== field.value[y * g.w + x]) { changed = true; break; }
    if (changed) { changedTiles++; assert.ok(field.touched[ty * field.tilesX + tx], 'changed tile marked'); }
  }
  assert.ok(field.touchedCount < total, `touched ${field.touchedCount} of ${total}`);
  // Directions still lead to the goal from the band.
  for (let i = 0; i < g.w * g.h; i++) if (field.band[i] && g.walkable(i % g.w, (i / g.w) | 0, 0)) assert.ok(followToGoal(field, i, 5000, g) || !reachable(g, i, field.goal));
  // Unblock: values return to the start.
  g.unblock(cellRect);
  const d2 = g.takeDirty();
  let worst2 = 0;
  for (let ok = false; !ok;) { const t = performance.now(); ok = refresh(field, d2[0]); worst2 = Math.max(worst2, performance.now() - t); }
  assert.equal(sameField(field, { value: before }), 0, 'unblock restores the field');
  console.log(`    block: ${changedTiles} tiles changed, ${field.touchedCount} of ${total} touched on unblock; refresh at the default budget ${REFRESH_BUDGET}: ${ms.toFixed(2)} ms in ${calls} calls, worst call ${worst.toFixed(2)} ms (unblock ${worst2.toFixed(2)} ms)`);
  assert.ok(worst < 2 && worst2 < 2, `one default refresh call took ${worst.toFixed(2)} / ${worst2.toFixed(2)} ms (limit 2 ms)`);
});

test('refreshAll: six fields share one budget a call, each call under 2 ms, result equals a rebuild', () => {
  const g = createNavGrid(level);
  const fields = [];
  for (const lane of level.lanes) for (const team of [0, 1]) fields.push(buildLaneField(g, lane.points, team));
  const before = fields.map((f) => Uint32Array.from(f.value));
  // One wall on each lane, as three changes in a row.
  const rects = level.lanes.map((lane) => { const p = lane.points[1]; return g.block({ x0: p[0] - 6, z0: p[1] - 1.5, x1: p[0] + 1.5, z1: p[1] + 1.5 }); });
  const dirty = g.takeDirty();
  let calls = 0, worst = 0;
  collect();
  for (const rect of dirty) for (let ok = false; !ok;) { const t = performance.now(); ok = refreshAll(fields, rect); worst = Math.max(worst, performance.now() - t); calls++; }
  for (let k = 0; k < fields.length; k++) {
    const lane = level.lanes[k >> 1];
    assert.equal(sameField(fields[k], buildLaneField(g, lane.points, k & 1)), 0, `field ${k} equals a rebuild`);
  }
  for (const r of rects) g.unblock(r);
  for (const rect of g.takeDirty()) for (let ok = false; !ok;) { const t = performance.now(); ok = refreshAll(fields, rect); worst = Math.max(worst, performance.now() - t); calls++; }
  for (let k = 0; k < fields.length; k++) assert.equal(sameField(fields[k], { value: before[k] }), 0, `field ${k} restored`);
  console.log(`    3 walls and 3 unblocks over 6 fields: ${calls} calls, worst call ${worst.toFixed(2)} ms`);
  assert.ok(worst < 2, `worst refreshAll call ${worst.toFixed(2)} ms (limit 2 ms)`);
});

function reachable(g, a, b) { const c = g.component(); return c[a] === c[b] && c[a] !== 0; }

test('dynamic block: clearance rebuilt locally equals a full rebuild', () => {
  const g = makeTestGrid(11);
  const r1 = g.block({ x0: 40, z0: 40, x1: 43, z1: 41 });
  const r2 = g.block({ x0: 41, z0: 40, x1: 42, z1: 46 });
  const fresh = createNavGrid({ w: N, h: N, navCell: 0.5, walk: Uint8Array.from(g.open) });
  assert.deepEqual(Array.from(g.clearance), Array.from(fresh.clearance));
  const v = g.version;
  g.unblock({ cx0: 150, cy0: 150, cx1: 155, cy1: 151 }); // nothing blocked there: no change
  assert.equal(g.version, v);
  const g0 = makeTestGrid(11);
  g.unblock(r1); g.unblock(r2);
  assert.deepEqual(Array.from(g.clearance), Array.from(g0.clearance));
  assert.deepEqual(Array.from(g.open), Array.from(g0.open));
});

test('vision: walls block sight, units below cannot see up', () => {
  const w = 64, walk = new Uint8Array(w * w).fill(1), height = new Uint8Array(w * w);
  for (let y = 0; y < w; y++) walk[y * w + 32] = 0; // wall at x = 32
  for (let y = 0; y < 16; y++) for (let x = 0; x < 20; x++) height[y * w + x] = 4; // plateau top-left
  const g = createNavGrid({ w, h: w, navCell: 0.5, walk, height });
  const out = new Uint8Array(w * w);
  const n = visibleCells(g, 12, 10, 7, g.heightLevel[20 * w + 24], out);
  assert.ok(n > 100);
  assert.equal(out[20 * w + 24], 1, 'own cell');
  assert.equal(out[20 * w + 34], 0, 'behind the wall');
  assert.equal(out[20 * w + 32], 1, 'the wall face is seen');
  assert.equal(out[14 * w + 18], 0, 'cannot see up onto the plateau');
  assert.equal(out[18 * w + 18], 1, 'open ground in front of the plateau is seen');
  out.fill(0);
  visibleCells(g, 5, 4, 7, 4, out);
  assert.equal(out[20 * w + 10], 1, 'from the plateau it sees down');
});

test('timing: the first step() after createPathfinder stays under 8 ms (warm-up at load)', () => {
  // Fresh grid and pathfinder: no search has run on them yet in this test.
  const g = createNavGrid(level);
  const t0 = performance.now();
  const pf = createPathfinder(g);
  const warmMs = performance.now() - t0;
  const r = createRng(21).stream('first');
  const hs = []; for (let k = 0; k < 200; k++) hs.push(pf.request(center(g, randomWalkable(g, r, 0)), center(g, randomWalkable(g, r, 0)), 0));
  collect();
  const firsts = [];
  for (let k = 0; k < 3; k++) { const t = performance.now(); pf.step(); firsts.push(performance.now() - t); }
  hs.forEach((h) => pf.release(h));
  assert.equal(pf.pending(), 0);
  console.log(`    warm-up at load ${warmMs.toFixed(1)} ms; first three steps at the default ${STEP_BUDGET}: ${firsts.map((x) => x.toFixed(2)).join(', ')} ms`);
  assert.ok(firsts[0] < 8, `first step ${firsts[0].toFixed(2)} ms`);
});

test('timing: 200 path requests in one tick stay under 4 ms', () => {
  const pf = createPathfinder(grid);
  const all = [];
  // Warm up the code paths.
  for (let k = 0; k < 3; k++) { const hs = pairs.map((p) => pf.request(center(grid, p.a), center(grid, p.b), p.radius)); while (hs.some((h) => pf.result(h).status === 'pending')) pf.step(); hs.forEach((h) => pf.release(h)); }
  const times = [];
  for (let run = 0; run < 15; run++) {
    const t0 = performance.now();
    const hs = pairs.map((p) => pf.request(center(grid, p.a), center(grid, p.b), p.radius));
    pf.step(); // one tick at the default budget
    times.push(performance.now() - t0);
    let ticks = 1; while (hs.some((h) => pf.result(h).status === 'pending')) { pf.step(); ticks++; }
    all.push(ticks);
    hs.forEach((h) => pf.release(h));
  }
  times.sort((a, b) => a - b);
  const med = times[times.length >> 1];
  // Whole cost of 200 sync searches, for the record.
  const t1 = performance.now();
  let exp = 0;
  for (const p of pairs) exp += findPath(grid, center(grid, p.a), center(grid, p.b), p.radius).expanded;
  const syncMs = performance.now() - t1;
  // The same on the sample three-lane level (open lanes, uniform cost).
  const pf2 = createPathfinder(lgrid), r2 = createRng(8).stream('p2');
  const hs2 = []; for (let k = 0; k < 200; k++) hs2.push(pf2.request(center(lgrid, randomWalkable(lgrid, r2, 0)), center(lgrid, randomWalkable(lgrid, r2, 0)), 0));
  const t2 = performance.now(); pf2.step(); const first2 = performance.now() - t2;
  let ticks2 = 1; while (hs2.some((h) => pf2.result(h).status === 'pending')) { pf2.step(); ticks2++; }
  console.log(`    sample level: first tick ${first2.toFixed(2)} ms, all 200 random paths done after ${ticks2} ticks`);
  console.log(`    one tick with 200 requests: median ${med.toFixed(2)} ms, max ${times[times.length - 1].toFixed(2)} ms; all 200 done after ${all[0]} ticks; 200 sync searches ${syncMs.toFixed(1)} ms (${exp} expansions, ${(syncMs * 1000 / exp).toFixed(3)} us each)`);
  assert.ok(med < 4, `median tick ${med} ms`);
});

// R6 P6B (R5 playtest problem 1, side bias): Ardenmere is point-symmetric, so team 1's lane field must be
// team 0's turned half round: the mirror cell has the same value and the opposite direction. Before,
// team 1's goal (a Crownstone on a whole tile) sat one cell off and equal routes went to whichever cell
// the heap popped first, and Veilwood's waves won most creep-only matches.
test('flow: the two teams\' lane fields on Ardenmere are mirror images (side bias)', async () => {
  const fs = await import('node:fs');
  const { parseLevel } = await import('../../public/hollow-crown/engine/level/index.js');
  const level = parseLevel(JSON.parse(fs.readFileSync(new URL('../../public/hollow-crown/game/content/map/ardenmere.json', import.meta.url), 'utf8')));
  const g = createNavGrid(level);
  const crown = [0, 1].map((t) => level.entities.find((e) => e.prefab === 'crownstone' && (e.team ?? e.owner) === t));
  const pts = (k) => [crown[0].at.slice(0, 2), ...level.lanes[k].points, crown[1].at.slice(0, 2)];
  const OPP = [1, 0, 3, 2, 7, 6, 5, 4];
  for (let li = 0; li < 3; li++) {
    const a = buildLaneField(g, pts(li), 0, { halfWidth: (level.lanes[li].width || 8) / 2 });
    const b = buildLaneField(g, pts(2 - li), 1, { halfWidth: (level.lanes[2 - li].width || 8) / 2 });
    let vbad = 0, dbad = 0;
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      const c = y * g.w + x, m = (g.h - 1 - y) * g.w + (g.w - 1 - x);
      if (a.value[c] !== b.value[m]) vbad++;
      if (!(a.dir[c] === 255 && b.dir[m] === 255) && b.dir[m] !== OPP[a.dir[c]]) dbad++;
    }
    console.log(`    lane ${li}: ${vbad} values and ${dbad} directions differ from the mirror`);
    assert.equal(vbad, 0); assert.equal(dbad, 0);
  }
});

// R6 P6B (R5 playtest problem 4): a move order onto a blocked tile or a building body. standSpot gives the
// nearest spot within 4 tiles where the hero can stand (the order then walks there), or null (the game
// shows "Can't go there"). 200 random blocked clicks near Ardenmere's buildings: each gives a spot the
// hero reaches (within 1 tile, moving within 0.5 s) or the cue; never an idle hero without the cue.
// The R5 click at (17.1, 113.7) by the Crownstone: the hero moves within 0.5 s and ends within 2 tiles.
test('blocked move orders walk to the nearest standable spot or give the cue (200 clicks)', async () => {
  const fs = await import('node:fs');
  const R = new URL('../../public/hollow-crown/', import.meta.url);
  const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
  const { queueCommand, MASK, kill } = await import(new URL('engine/sim/index.js', R));
  const { standSpot, structureBodies, routeAround } = nav;
  const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
  const probe = createHeadlessMatch({ level: JSON.parse(JSON.stringify(level)), seed: 3, size: 3 });
  const m = createHeadlessMatch({ level, seed: 3, size: 3, skip: probe.heroes.map((h) => h.id), objectives: false });
  const { ctx } = m, w = ctx.world, f = w.f, grid = ctx.nav;
  const id = m.heroes[0].id, i = w.idx(id), rad = f.radius[i];
  m.step(1); // the world lists its units after the first commit
  const bodies = structureBodies(w, MASK.STRUCTURE, []);
  const blockedAt = (x, z) => {
    const cx = Math.floor(x / grid.navCell), cz = Math.floor(z / grid.navCell);
    if (cx < 0 || cz < 0 || cx >= grid.w || cz >= grid.h) return true;
    const c = cz * grid.w + cx;
    if (grid.open[c] === 0 || grid.clearance[c] < grid.need(rad)) return true;
    for (let b = 0; b < bodies.length; b += 3) if (Math.hypot(x - bodies[b], z - bodies[b + 1]) < bodies[b + 2] + rad) return true;
    return false;
  };
  const r = createRng(61).stream('clicks');
  // start spots: open ground 5 to 9 tiles from a building
  const startNear = (bx, bz) => { for (let k = 0; k < 200; k++) { const a = r.range(0, 6.283), d = r.range(5, 9), x = bx + Math.cos(a) * d, z = bz + Math.sin(a) * d; if (!blockedAt(x, z)) return [x, z]; } return null; };
  const run = (sx, sz, cx, cz) => {
    f.x[i] = sx; f.z[i] = sz; f.px[i] = sx; f.pz[i] = sz;
    queueCommand(ctx, { unit: id, type: 'stop' });
    f.hp[i] = f.hpMax[i];
    m.step(2);
    const sp = standSpot(grid, cx, cz, rad, { maxR: 4, from: [sx, sz], bodies: structureBodies(w, MASK.STRUCTURE, []) });
    if (!sp) return { cue: true };
    // as main.js queueWalk: past a building, the corner points first, then the spot
    const route = routeAround(grid, [sx, sz], sp, rad, structureBodies(w, MASK.STRUCTURE, []));
    if (route && route.length > 1) { route.forEach((p, k) => queueCommand(ctx, { unit: id, type: 'move', x: p[0], z: p[1], queue: k > 0 })); }
    else queueCommand(ctx, { unit: id, type: 'move', x: sp[0], z: sp[1] });
    let moved = -1;
    for (let t = 1; t <= 30 * 25; t++) {
      f.hp[i] = f.hpMax[i]; // towers do not end the walk
      // no lane creeps: a wave jammed in a gate holds the hero up, which is not what this checks
      for (let k = 0; k < w.count; k++) { const u = w.live[k]; if ((f.mask[u] & MASK.CREEP) && !f.dead[u]) kill(ctx, u, -1); }
      m.step();
      if (moved < 0 && Math.hypot(f.x[i] - sx, f.z[i] - sz) > 0.2) moved = t;
      if (t > 15 && f.order[i] === 0 && !(ctx.queues[i] && ctx.queues[i].length)) break;
    }
    return { sp, moved, end: [f.x[i], f.z[i]], dSpot: Math.hypot(f.x[i] - sp[0], f.z[i] - sp[1]), dClick: Math.hypot(f.x[i] - cx, f.z[i] - cz), already: Math.hypot(sx - sp[0], sz - sp[1]) < 0.6 };
  };
  // the R5 playtest click
  const r5 = run(10, 120, 17.1, 113.7);
  assert.ok(!r5.cue, 'R5 click gave the cue');
  assert.ok(r5.moved >= 0 && r5.moved <= 15, `R5 click: moved after ${r5.moved} ticks`);
  assert.ok(r5.dClick <= 2, `R5 click: ended ${r5.dClick.toFixed(2)} tiles from the click at ${r5.end.map((v) => v.toFixed(1))}`);
  // a click deep in a wood (no standable spot within 4 tiles) gives the cue (null), not an order
  let deep = null;
  for (let k = 0; k < 4000 && !deep; k++) { const x = r.range(1, 127), z = r.range(1, 127); if (blockedAt(x, z) && !standSpot(grid, x, z, rad, { maxR: 4, bodies })) deep = [x, z]; }
  assert.ok(deep, 'no deep click found');
  assert.equal(standSpot(grid, deep[0], deep[1], rad, { maxR: 4, bodies, from: [10, 120] }), null);
  let ok = 0, cues = 0, idle = 0, far = 0, worstSpot = 0, worstClick = 0;
  const bad = [];
  const S = [];
  for (let b = 0; b < bodies.length; b += 3) S.push([bodies[b], bodies[b + 1], bodies[b + 2]]);
  for (let k = 0; k < 200; k++) {
    const [bx, bz, br] = S[k % S.length];
    let cx, cz, tries = 0;
    do { const a = r.range(0, 6.283), d = r.range(0, br + 3); cx = bx + Math.cos(a) * d; cz = bz + Math.sin(a) * d; } while (!blockedAt(cx, cz) && ++tries < 400);
    const st = startNear(bx, bz);
    if (!st) { bad.push(`no start by ${bx},${bz}`); continue; }
    const res = run(st[0], st[1], cx, cz);
    if (res.cue) { cues++; ok++; continue; }
    const moving = res.moved >= 0 && res.moved <= 15;
    if (!moving && !res.already) { idle++; bad.push(`idle: click ${cx.toFixed(1)},${cz.toFixed(1)} from ${st.map((v) => v.toFixed(1))}`); continue; }
    worstSpot = Math.max(worstSpot, res.dSpot); worstClick = Math.max(worstClick, res.dClick);
    if (res.dSpot > 1.0) { far++; bad.push(`short: from ${st.map((v) => v.toFixed(2))} click ${cx.toFixed(1)},${cz.toFixed(1)} spot ${res.sp.map((v) => v.toFixed(1))} end ${res.end.map((v) => v.toFixed(1))} (${res.dSpot.toFixed(2)})`); continue; }
    ok++;
  }
  console.log(`    R5 click: moved after ${r5.moved} ticks, ended ${r5.dClick.toFixed(2)} tiles from it; 200 clicks: ${ok} fine (${cues} cues), ${idle} idle, ${far} short; worst end ${worstSpot.toFixed(2)} tiles from the spot, ${worstClick.toFixed(2)} from the click`);
  assert.equal(ok, 200, bad.slice(0, 6).join('; '));
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log(`ok - ${name}`); }
  catch (e) { console.log(`FAIL - ${name}\n${e.stack}`); }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
