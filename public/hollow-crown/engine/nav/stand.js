// Where a move order on a blocked spot should go (R6 P6B, R5 playtest problem 4).
// standSpot(grid, x, z, radius, opts) -> [x, z] or null
//   The nearest point to (x, z), within opts.maxR tiles (default 4), where a unit of `radius` can stand:
//   its nav cell has the clearance the unit needs, the unit can walk there from opts.from ([x, z],
//   optional; buildings count as blocks), and it is outside every body in opts.bodies (flat [x, z, r, x, z, r, ...]:
//   buildings are sim bodies, not nav blocks). Returns the click itself when it is already fine.
//   null: no such point (the caller shows "Can't go there").
// Rings of 1/8 tile, 32 directions each; the first ring with a fine point gives the nearest one there.
// For a point inside a body, the point just outside the body along the ray from its centre is tried
// first: that is the spot the player meant (the edge of the building they clicked).
const STEP = 0.125;
const DIRS = 32;
const CS = new Float64Array(DIRS), SN = new Float64Array(DIRS);
for (let k = 0; k < DIRS; k++) { CS[k] = Math.cos(k * 2 * Math.PI / DIRS); SN[k] = Math.sin(k * 2 * Math.PI / DIRS); }
const OUT = [0, 0];

export function standSpot(grid, x, z, radius = 0.5, opts = {}) {
  const maxR = opts.maxR ?? 4, bodies = opts.bodies || null, s = grid.navCell;
  const need = grid.need ? grid.need(radius) : Math.max(1, Math.ceil(radius / s + 0.5 - 1e-9));
  const reach = opts.from ? reachable(grid, opts.from[0], opts.from[1], need, radius, bodies) : null;
  const ok = (px, pz) => {
    const cx = Math.floor(px / s), cz = Math.floor(pz / s);
    if (cx < 0 || cz < 0 || cx >= grid.w || cz >= grid.h) return false;
    const c = cz * grid.w + cx;
    if (grid.open[c] === 0 || grid.clearance[c] < need) return false;
    if (reach && !reach[c]) return false;
    if (bodies) for (let b = 0; b + 2 < bodies.length; b += 3) {
      const dx = px - bodies[b], dz = pz - bodies[b + 1], r = bodies[b + 2] + radius;
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  };
  if (ok(x, z)) { OUT[0] = x; OUT[1] = z; return OUT.slice(); }
  // inside a body: just outside it along the ray from its centre
  if (bodies) for (let b = 0; b + 2 < bodies.length; b += 3) {
    const dx = x - bodies[b], dz = z - bodies[b + 1], r = bodies[b + 2] + radius + 0.05, d = Math.hypot(dx, dz);
    if (d >= r || d < 1e-6) continue;
    const px = bodies[b] + dx / d * r, pz = bodies[b + 1] + dz / d * r;
    if (Math.hypot(px - x, pz - z) <= maxR && ok(px, pz)) return [px, pz];
  }
  for (let rr = STEP; rr <= maxR + 1e-9; rr += STEP) {
    let best = -1;
    for (let k = 0; k < DIRS; k++) if (ok(x + CS[k] * rr, z + SN[k] * rr)) { best = k; break; }
    if (best >= 0) return [x + CS[best] * rr, z + SN[best] * rr];
  }
  return null;
}

// Cells a unit can walk to from (x, z): clearance at least need and outside every body (a gate that
// fills a narrow lane cuts the lane for a unit as wide as the gap). A flood fill over the grid (8
// neighbours, no corner cutting), from the open cells within 1 tile of the start. Once per order.
let REACH = null, QUEUE = null, PARENT = null;
const GAP = 0.4; // tiles
function reachable(grid, x, z, need, radius, bodies) {
  const { w, h } = grid, s = grid.navCell, n = w * h;
  if (!REACH || REACH.length !== n) { REACH = new Uint8Array(n); QUEUE = new Int32Array(n); PARENT = new Int32Array(n); }
  const R = REACH, Q = QUEUE;
  R.fill(0);
  // cells inside a body (grown by GAP: a gap the steering cannot thread counts as closed) are closed
  // (2) before the fill
  if (bodies) for (let b = 0; b + 2 < bodies.length; b += 3) {
    const r = bodies[b + 2] + radius + GAP;
    for (let cy = Math.max(0, Math.floor((bodies[b + 1] - r) / s)); cy <= Math.min(h - 1, Math.floor((bodies[b + 1] + r) / s)); cy++) {
      for (let cx = Math.max(0, Math.floor((bodies[b] - r) / s)); cx <= Math.min(w - 1, Math.floor((bodies[b] + r) / s)); cx++) {
        const dx = (cx + 0.5) * s - bodies[b], dz = (cy + 0.5) * s - bodies[b + 1];
        if (dx * dx + dz * dz < r * r) R[cy * w + cx] = 2;
      }
    }
  }
  const free = (c) => R[c] === 0 && grid.open[c] !== 0 && grid.clearance[c] >= need;
  let head = 0, tail = 0;
  const x0 = Math.floor(x / s), z0 = Math.floor(z / s), k = Math.ceil(1 / s);
  for (let cy = z0 - k; cy <= z0 + k; cy++) for (let cx = x0 - k; cx <= x0 + k; cx++) {
    if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
    const c = cy * w + cx;
    if (free(c)) { R[c] = 1; Q[tail++] = c; PARENT[c] = -1; }
  }
  const DXn = [1, -1, 0, 0, 1, 1, -1, -1], DYn = [0, 0, 1, -1, 1, -1, 1, -1];
  while (head < tail) {
    const c = Q[head++], cx = c % w, cy = (c / w) | 0;
    for (let d = 0; d < 8; d++) {
      const nx = cx + DXn[d], ny = cy + DYn[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (!free(j)) continue;
      if (d >= 4 && (!free(cy * w + nx) && R[cy * w + nx] !== 1 || !free(ny * w + cx) && R[ny * w + cx] !== 1)) continue;
      R[j] = 1; Q[tail++] = j; PARENT[j] = c;
    }
  }
  for (let c = 0; c < n; c++) if (R[c] === 2) R[c] = 0;
  return R;
}

// A walk from `from` to `to` (a spot standSpot gave) that keeps clear of the bodies: the corner points of
// the flood fill's route, pulled tight with straight-line checks. [] when the straight line is clear
// (the sim's own path does the rest), null when `to` cannot be reached. The sim's paths do not know the
// buildings (they are bodies, not nav blocks), and a hero sent past a gate to its far side could walk
// round it for good.
export function routeAround(grid, from, to, radius, bodies) {
  if (!bodies || !bodies.length || lineClear(grid, from[0], from[1], to[0], to[1], radius, bodies)) return [];
  const s = grid.navCell, need = grid.need ? grid.need(radius) : Math.max(1, Math.ceil(radius / s + 0.5 - 1e-9));
  const R = reachable(grid, from[0], from[1], need, radius, bodies), w = grid.w;
  let c = Math.floor(to[1] / s) * w + Math.floor(to[0] / s);
  if (!R[c]) return null;
  const cells = [];
  for (let k = 0; c >= 0 && k < 100000; k++) { cells.push(c); c = PARENT[c]; }
  cells.reverse();
  const pts = [];
  let ax = from[0], az = from[1];
  for (let k = 1; k < cells.length; k++) {
    const cx = (cells[k] % w + 0.5) * s, cz = (((cells[k] / w) | 0) + 0.5) * s;
    if (!lineClear(grid, ax, az, cx, cz, radius, bodies)) {
      const p = cells[k - 1], px = (p % w + 0.5) * s, pz = (((p / w) | 0) + 0.5) * s;
      pts.push([px, pz]); ax = px; az = pz;
    }
  }
  pts.push([to[0], to[1]]);
  return pts;
}
function lineClear(grid, x0, z0, x1, z1, radius, bodies) {
  const s = grid.navCell, need = grid.need ? grid.need(radius) : 1, n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (s * 0.5)) + 1;
  for (let k = 0; k <= n; k++) {
    const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n;
    const c = Math.floor(z / s) * grid.w + Math.floor(x / s);
    if (k > 0 && (grid.open[c] === 0 || grid.clearance[c] < need)) return false;
    for (let b = 0; b + 2 < bodies.length; b += 3) {
      const dx = x - bodies[b], dz = z - bodies[b + 1], r = bodies[b + 2] + radius;
      if (dx * dx + dz * dz < r * r) return false;
    }
  }
  return true;
}

// The bodies of the sim's structures as the flat list standSpot reads ([x, z, r, ...]), into out.
export function structureBodies(world, structureMask, out = []) {
  const f = world.f;
  out.length = 0;
  for (let k = 0; k < world.count; k++) {
    const i = world.live[k];
    if (!(f.mask[i] & structureMask) || f.dead[i] || !(f.radius[i] > 0)) continue;
    out.push(f.x[i], f.z[i], f.radius[i]);
  }
  return out;
}
