// Line of sight on the nav grid and string pulling. Research: research/engine.md 5.3.
// The line test walks every cell the segment touches (a supercover line, Amanatides and Woo 1987).
// Where it passes exactly through a corner, both side cells must be clear, like the A* corner rule.
import { needCells } from './grid.js';

// Segment from world (ax, az) to (bx, bz): every touched cell has clearance for radius r.
export function losXZ(grid, ax, az, bx, bz, r = 0) {
  const P = LQ;
  P[0] = ax; P[1] = az; P[2] = bx; P[3] = bz; P[4] = r;
  return losQ(grid, P);
}

// losXZ with ax, az, bx, bz, r in P[0..4] (a Float64Array). The sim's hot loop calls this form,
// so no fractional number crosses the call (V8 boxes those when it does not inline the callee).
const LQ = new Float64Array(5);
export function losQ(grid, P) {
  const { w, h, navCell, clearance } = grid;
  const r = P[4];
  const need = r > 0 ? needCells(r, navCell) : 1;
  const fx = P[0] / navCell, fy = P[1] / navCell, tx = P[2] / navCell, ty = P[3] / navCell;
  let x = Math.floor(fx), y = Math.floor(fy);
  const ex = Math.floor(tx), ey = Math.floor(ty);
  if (!ok(clearance, w, h, need, x, y)) return false;
  const dx = tx - fx, dy = ty - fy;
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
  const ddx = dx !== 0 ? 1 / Math.abs(dx) : Infinity, ddy = dy !== 0 ? 1 / Math.abs(dy) : Infinity;
  let mx = dx > 0 ? (x + 1 - fx) * ddx : dx < 0 ? (fx - x) * ddx : Infinity;
  let my = dy > 0 ? (y + 1 - fy) * ddy : dy < 0 ? (fy - y) * ddy : Infinity;
  let left = Math.abs(ex - x) + Math.abs(ey - y);
  while (left > 0) {
    if (left >= 2 && Math.abs(mx - my) < 1e-9) {
      // Through a corner: both side cells and the diagonal cell.
      if (!ok(clearance, w, h, need, x + sx, y) || !ok(clearance, w, h, need, x, y + sy)) return false;
      x += sx; y += sy; mx += ddx; my += ddy; left -= 2;
    } else if (mx < my) { x += sx; mx += ddx; left--; }
    else { y += sy; my += ddy; left--; }
    if (!ok(clearance, w, h, need, x, y)) return false;
  }
  return true;
}

function ok(clearance, w, h, need, cx, cy) {
  return cx >= 0 && cy >= 0 && cx < w && cy < h && clearance[cy * w + cx] >= need;
}

export function lineOfSight(grid, a, b, r = 0) { return losXZ(grid, a[0], a[1], b[0], b[1], r); }

// String pulling: keep a waypoint only where the previous kept one cannot see the next cell.
// cells: cell indices from A*. Writes flat x, z pairs into out.points (grown when needed) and
// returns the point count; without out it returns a new Float32Array.
export function pull(grid, cells, r = 0, out = null, n = cells.length) {
  const target = out ?? { points: new Float32Array(Math.max(4, n * 2)), count: 0 };
  const count = pullInto(grid, cells, n, r, target);
  return out ? count : target.points.slice(0, count * 2);
}

export function pullInto(grid, cells, n, r, out) {
  const { w, navCell } = grid;
  out.count = 0;
  if (n === 0) return 0;
  let anchor = 0;
  put(out, cellX(cells[0], w, navCell), cellZ(cells[0], w, navCell));
  for (let k = 2; k < n; k++) {
    const ax = cellX(cells[anchor], w, navCell), az = cellZ(cells[anchor], w, navCell);
    if (!losXZ(grid, ax, az, cellX(cells[k], w, navCell), cellZ(cells[k], w, navCell), r)) {
      anchor = k - 1;
      put(out, cellX(cells[anchor], w, navCell), cellZ(cells[anchor], w, navCell));
    }
  }
  if (n > 1) put(out, cellX(cells[n - 1], w, navCell), cellZ(cells[n - 1], w, navCell));
  return out.count;
}

const cellX = (c, w, s) => ((c % w) + 0.5) * s;
const cellZ = (c, w, s) => (((c / w) | 0) + 0.5) * s;

function put(out, x, z) {
  if ((out.count + 1) * 2 > out.points.length) {
    const p = new Float32Array(out.points.length * 2 + 8);
    p.set(out.points); out.points = p;
  }
  out.points[out.count * 2] = x; out.points[out.count * 2 + 1] = z; out.count++;
}

// While moving: from (x, z), skip to the furthest of the next two waypoints that is in sight.
export function skipAhead(grid, x, z, points, count, i, r = 0) {
  for (let k = Math.min(count - 1, i + 2); k > i; k--) if (losXZ(grid, x, z, points[k * 2], points[k * 2 + 1], r)) return k;
  return i;
}
