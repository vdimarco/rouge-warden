// The Rootfall map: lanes, river, bases, camps, trees and a nav grid with A*.
// The map is point-symmetric around its center: (x, y) on one side is (MAP - x, MAP - y) on the other.
import { MAP } from "./data.js";
import { rng } from "./rng.js";

export const CELL = 40;
export const GRID = MAP / CELL;

const mirror = ([x, y]) => [MAP - x, MAP - y];

export const FOUNTAIN = [[260, 3740], [3740, 260]];
export const HEARTWOOD = [[650, 3350], [3350, 650]];

// Lanes, from the Ember Grove's end to the Tide Grove's end.
const TOP = [[470, 3150], [330, 2300], [340, 700], [700, 340], [2300, 330], [3150, 470]];
const MID = [[760, 3240], [2000, 2000], [3240, 760]];
const BOT = TOP.map(mirror).reverse();
export const LANES = { top: TOP, mid: MID, bot: BOT };
export const LANE_KEYS = ["top", "mid", "bot"];

// The river runs along y = x. Every point on it is the same distance from both fountains.
export const RIVER = [[120, 120], [3880, 3880]];
export const RIVER_HALF = 110;
export const STAG_PIT = [2450, 2450];

// Camps. Ember side first; the Tide side mirrors it.
const EMBER_CAMPS = [
  { at: [1000, 2500], kind: "small" },
  { at: [1500, 1950], kind: "medium" },
  { at: [2050, 2950], kind: "large" },
  { at: [2700, 3200], kind: "small" },
];
export const CAMPS = [
  ...EMBER_CAMPS.map((c) => ({ ...c, side: 0 })),
  ...EMBER_CAMPS.map((c) => ({ at: mirror(c.at), kind: c.kind, side: 1 })),
  { at: STAG_PIT, kind: "stag", side: 2 },
];

// Jungle trails that join lanes, camps and the river, so the jungle has ways through it.
const EMBER_TRAILS = [
  [[330, 2500], [1000, 2500], [1500, 1950], [1400, 1400]],
  [[1000, 2500], [1300, 2700], [1500, 2500]],
  [[1500, 2500], [2050, 2950], [2700, 3200], [2900, 3660]],
  [[2050, 2950], [2400, 2700], [2450, 2450]],
  [[1500, 1950], [1750, 1750]],
  [[1000, 2500], [950, 3050]],
  [[2700, 3200], [2600, 2800]],
];
export const TRAILS = [...EMBER_TRAILS, ...EMBER_TRAILS.map((t) => t.map(mirror))];

// Points along a polyline.
export function polyLength(p) { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; }
export function pointAt(p, t) {
  const total = polyLength(p); let want = total * t;
  for (let i = 1; i < p.length; i++) {
    const seg = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (want <= seg || i === p.length - 1) { const k = seg ? Math.min(1, want / seg) : 0; return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k]; }
    want -= seg;
  }
  return p[p.length - 1].slice();
}
export function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
export function distToPoly(px, py, p) { let d = Infinity; for (let i = 1; i < p.length; i++) d = Math.min(d, distToSeg(px, py, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1])); return d; }
// how far along a lane (0 at the Ember end, 1 at the Tide end) a point is
export function laneProgress(lane, x, y) {
  const p = LANES[lane]; let best = Infinity, at = 0, run = 0;
  const total = polyLength(p);
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1], [bx, by] = p[i], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, seg = Math.sqrt(l);
    let t = l ? ((x - ax) * dx + (y - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
    if (d < best) { best = d; at = (run + seg * t) / total; }
    run += seg;
  }
  return at;
}

// Towers. For each lane: the Ember outer and inner, the Tide outer and inner.
export function towerSpots() {
  const out = [];
  for (const lane of LANE_KEYS) {
    const p = LANES[lane];
    out.push({ team: 0, lane, tier: 1, at: pointAt(p, 0.40) });
    out.push({ team: 0, lane, tier: 2, at: pointAt(p, 0.17) });
    out.push({ team: 1, lane, tier: 1, at: pointAt(p, 0.60) });
    out.push({ team: 1, lane, tier: 2, at: pointAt(p, 0.83) });
  }
  const [hx, hy] = HEARTWOOD[0];
  for (const off of [[-60, -330], [330, 60]]) {
    out.push({ team: 0, lane: "base", tier: 3, at: [hx + off[0], hy + off[1]] });
    out.push({ team: 1, lane: "base", tier: 3, at: mirror([hx + off[0], hy + off[1]]) });
  }
  return out;
}

function openArea(x, y) {
  // distance to the nearest thing that must stay clear of trees
  let d = Infinity;
  for (const k of LANE_KEYS) d = Math.min(d, distToPoly(x, y, LANES[k]) - 200);
  for (const t of TRAILS) d = Math.min(d, distToPoly(x, y, t) - 95);
  d = Math.min(d, distToSeg(x, y, RIVER[0][0], RIVER[0][1], RIVER[1][0], RIVER[1][1]) - RIVER_HALF - 70);
  for (const c of CAMPS) d = Math.min(d, Math.hypot(x - c.at[0], y - c.at[1]) - (c.kind === "stag" ? 330 : 250));
  for (const f of FOUNTAIN) d = Math.min(d, Math.hypot(x - f[0], y - f[1]) - 900);
  for (const h of HEARTWOOD) d = Math.min(d, Math.hypot(x - h[0], y - h[1]) - 620);
  return d;
}

// Build the trees and the walkable grid. Deterministic: the same seed gives the same forest.
export function buildMap(seed = 7) {
  const r = rng(seed);
  const trees = [];
  // Trees on a jittered lattice, mirrored, so both sides get the same forest.
  const step = 74;
  for (let gy = 0; gy * step < MAP + step; gy++) {
    for (let gx = 0; gx * step < MAP + step; gx++) {
      const x = gx * step + (r() - 0.5) * 46 + (gy % 2) * 30, y = gy * step + (r() - 0.5) * 46;
      if (x + y > MAP) continue; // only the Ember half; mirror the rest
      const d = openArea(x, y);
      if (d < 12) continue;
      const edge = x < 120 || y < 120 || x > MAP - 120 || y > MAP - 120;
      if (!edge && d < 40 && r() < 0.55) continue;
      const rad = 30 + r() * 18, v = Math.floor(r() * 4);
      trees.push({ x, y, r: rad, v, side: 0 });
      if (Math.abs(x + y - MAP) > 2) trees.push({ x: MAP - x, y: MAP - y, r: rad, v, side: 1 });
    }
  }
  // Edge wall so nobody walks off the map.
  const blocked = new Uint8Array(GRID * GRID);
  for (let gy = 0; gy < GRID; gy++) for (let gx = 0; gx < GRID; gx++) if (gx === 0 || gy === 0 || gx === GRID - 1 || gy === GRID - 1) blocked[gy * GRID + gx] = 1;
  for (const t of trees) {
    const rr = t.r * 0.8, x0 = Math.floor((t.x - rr) / CELL), x1 = Math.floor((t.x + rr) / CELL), y0 = Math.floor((t.y - rr) / CELL), y1 = Math.floor((t.y + rr) / CELL);
    for (let gy = Math.max(0, y0); gy <= Math.min(GRID - 1, y1); gy++) for (let gx = Math.max(0, x0); gx <= Math.min(GRID - 1, x1); gx++) {
      const cx = (gx + 0.5) * CELL, cy = (gy + 0.5) * CELL;
      if (Math.hypot(cx - t.x, cy - t.y) < rr + CELL * 0.35) blocked[gy * GRID + gx] = 1;
    }
  }
  // Fill pockets that the fountains cannot reach, so a unit never gets stuck in one.
  const seen = new Uint8Array(GRID * GRID), q = [];
  const start = Math.floor(FOUNTAIN[0][1] / CELL) * GRID + Math.floor(FOUNTAIN[0][0] / CELL);
  seen[start] = 1; q.push(start);
  while (q.length) {
    const c = q.pop(), cx = c % GRID, cy = (c / GRID) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const n = ny * GRID + nx; if (seen[n] || blocked[n]) continue; seen[n] = 1; q.push(n);
    }
  }
  for (let i = 0; i < blocked.length; i++) if (!blocked[i] && !seen[i]) blocked[i] = 1;
  return { trees, blocked, nav: new Nav(blocked) };
}

// A* on the grid with octile distance, then string pulling.
export class Nav {
  constructor(blocked) {
    this.b = blocked;
    this.g = new Float32Array(GRID * GRID); this.f = new Float32Array(GRID * GRID);
    this.from = new Int32Array(GRID * GRID); this.stamp = new Uint32Array(GRID * GRID); this.closed = new Uint32Array(GRID * GRID);
    this.run = 0; this.heap = [];
  }
  cell(x, y) { const gx = Math.max(0, Math.min(GRID - 1, Math.floor(x / CELL))), gy = Math.max(0, Math.min(GRID - 1, Math.floor(y / CELL))); return gy * GRID + gx; }
  free(x, y) { if (x < 0 || y < 0 || x >= MAP || y >= MAP) return false; return !this.b[this.cell(x, y)]; }
  // nearest free cell center to a point
  nearestFree(x, y) {
    if (this.free(x, y)) return [x, y];
    const c0x = Math.floor(x / CELL), c0y = Math.floor(y / CELL);
    for (let rad = 1; rad < 20; rad++) {
      let best = null, bd = Infinity;
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
        const gx = c0x + dx, gy = c0y + dy; if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) continue;
        if (this.b[gy * GRID + gx]) continue;
        const cx = (gx + 0.5) * CELL, cy = (gy + 0.5) * CELL, d = Math.hypot(cx - x, cy - y);
        if (d < bd) { bd = d; best = [cx, cy]; }
      }
      if (best) return best;
    }
    return [x, y];
  }
  // true when a straight walk from a to b stays on free cells
  clear(ax, ay, bx, by) {
    const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / (CELL * 0.5));
    for (let i = 1; i <= n; i++) { const t = i / n; if (!this.free(ax + (bx - ax) * t, ay + (by - ay) * t)) return false; }
    return true;
  }
  path(ax, ay, bx, by) {
    [bx, by] = this.nearestFree(bx, by);
    if (this.clear(ax, ay, bx, by)) return [[bx, by]];
    const s = this.cell(...this.nearestFree(ax, ay)), goal = this.cell(bx, by);
    const run = ++this.run, g = this.g, f = this.f, from = this.from, stamp = this.stamp, closed = this.closed;
    const gx = goal % GRID, gy = (goal / GRID) | 0;
    const h = (c) => { const dx = Math.abs((c % GRID) - gx), dy = Math.abs(((c / GRID) | 0) - gy); return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy); };
    const heap = this.heap; heap.length = 0;
    const push = (c) => { heap.push(c); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (f[heap[p]] <= f[c]) break; heap[i] = heap[p]; i = p; } heap[i] = c; };
    const pop = () => {
      const top = heap[0], last = heap.pop(), n = heap.length;
      if (n) {
        heap[0] = last; let i = 0;
        for (;;) {
          const l = i * 2 + 1, r = l + 1; let m = i;
          if (l < n && f[heap[l]] < f[heap[m]]) m = l;
          if (r < n && f[heap[r]] < f[heap[m]]) m = r;
          if (m === i) break;
          const t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m;
        }
      }
      return top;
    };
    stamp[s] = run; g[s] = 0; f[s] = h(s); from[s] = -1; push(s);
    let found = false, iter = 0;
    while (heap.length && iter++ < 9000) {
      const c = pop(); if (closed[c] === run) continue; closed[c] = run;
      if (c === goal) { found = true; break; }
      const cx = c % GRID, cy = (c / GRID) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        const n = ny * GRID + nx; if (this.b[n] || closed[n] === run) continue;
        if (dx && dy && (this.b[cy * GRID + nx] || this.b[ny * GRID + cx])) continue; // no corner cutting
        const ng = g[c] + (dx && dy ? Math.SQRT2 : 1);
        if (stamp[n] !== run || ng < g[n]) { stamp[n] = run; g[n] = ng; f[n] = ng + h(n); from[n] = c; push(n); }
      }
    }
    if (!found) return [[bx, by]];
    const cells = []; for (let c = goal; c !== -1; c = from[c]) cells.push(c);
    cells.reverse();
    const pts = cells.map((c) => [((c % GRID) + 0.5) * CELL, (((c / GRID) | 0) + 0.5) * CELL]);
    pts[pts.length - 1] = [bx, by];
    // string pulling
    const out = []; let cur = [ax, ay], i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !this.clear(cur[0], cur[1], pts[j][0], pts[j][1])) j--;
      out.push(pts[j]); cur = pts[j]; i = j;
    }
    if (!out.length) out.push(pts[pts.length - 1]);
    return out;
  }
}
