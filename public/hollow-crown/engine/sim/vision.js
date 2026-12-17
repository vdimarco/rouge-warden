// Team vision at 10 Hz on a one-tile grid: every VISION entity paints a disc of its vision radius.
// Hidden units need true sight. Units in brush are seen only by an enemy standing in the same brush
// (ctx.hooks.brushAt(x, z) gives a brush id, 0 for none). Line of sight and high ground come from
// ctx.hooks.losBlocked(x0, z0, x1, z1) when the nav package provides it; without it, discs are open.
// Exports vision discs for light/fog.js.
import { MASK, FLAG } from './world.js';

export const TEAMS = 3; // 0 and 1 play, 2 is neutral
const EVERY = 3; // ticks: 10 Hz

export function createVision(w, h) {
  return {
    w, h,
    seen: Array.from({ length: TEAMS }, () => new Uint8Array(w * h)),
    truth: Array.from({ length: TEAMS }, () => new Uint8Array(w * h)),
    brushSeen: Array.from({ length: TEAMS }, () => new Uint8Array(256)),
    brushOf: null,
    version: 0,
  };
}

export function stepVision(ctx, force) {
  if (!force && ctx.tick % EVERY !== 0) return;
  const V = ctx.vision, w = ctx.world, f = w.f, live = w.live, n = w.count;
  if (!V.brushOf) V.brushOf = new Uint8Array(w.cap);
  for (let t = 0; t < TEAMS; t++) { V.seen[t].fill(0); V.truth[t].fill(0); V.brushSeen[t].fill(0); }
  const brushAt = ctx.hooks.brushAt, los = ctx.hooks.losBlocked;
  for (let k = 0; k < n; k++) {
    const i = live[k];
    if (f.dead[i] || !w.isLive(i)) continue;
    V.brushOf[i] = brushAt && (f.mask[i] & MASK.UNIT) ? brushAt(f.x[i], f.z[i]) : 0;
  }
  for (let k = 0; k < n; k++) {
    const i = live[k];
    if (!(f.mask[i] & MASK.VISION) || f.dead[i] || !w.isLive(i)) continue;
    const r = f.vision[i];
    if (!(r > 0)) continue;
    const t = f.team[i] < TEAMS ? f.team[i] : TEAMS - 1;
    paint(V, V.seen[t], f, i, los);
    if (f.trueSight[i]) paint(V, V.truth[t], f, i, los);
    if (V.brushOf[i]) V.brushSeen[t][V.brushOf[i]] = 1;
  }
  V.version++;
}

function paint(V, grid, f, i, los) {
  // Read coordinates in the hot loop so the VM need not allocate boxed
  // floats at each call while stepVision is still warming up.
  const x = f.x[i], z = f.z[i], r = f.vision[i];
  const W = V.w, H = V.h;
  const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(W - 1, Math.floor(x + r));
  const z0 = Math.max(0, Math.floor(z - r)), z1 = Math.min(H - 1, Math.floor(z + r));
  const r2 = r * r;
  for (let cz = z0; cz <= z1; cz++) {
    const dz = cz + 0.5 - z;
    for (let cx = x0; cx <= x1; cx++) {
      const dx = cx + 0.5 - x;
      if (dx * dx + dz * dz > r2) continue;
      if (los && los(x, z, cx + 0.5, cz + 0.5)) continue;
      grid[cz * W + cx] = 1;
    }
  }
}

function cellOf(V, x, z) {
  let cx = Math.floor(x), cz = Math.floor(z);
  if (cx < 0) cx = 0; else if (cx >= V.w) cx = V.w - 1;
  if (cz < 0) cz = 0; else if (cz >= V.h) cz = V.h - 1;
  return cz * V.w + cx;
}

export function canSee(ctx, team, id) {
  const w = ctx.world;
  if (!w.alive(id)) return false;
  const i = w.idx(id), f = w.f;
  if (f.dead[i]) return false;
  if (f.team[i] === team) return true;
  const V = ctx.vision;
  const c = cellOf(V, f.x[i], f.z[i]);
  if (V.truth[team][c]) return true;
  if (!V.seen[team][c]) return false;
  if (f.flags[i] & FLAG.HIDDEN) return false;
  const b = V.brushOf ? V.brushOf[i] : 0;
  if (b && !V.brushSeen[team][b]) return false;
  return true;
}

export function seenCell(ctx, team, x, z) {
  return ctx.vision.seen[team][cellOf(ctx.vision, x, z)] === 1;
}

// Vision discs of a team as [x, z, r] triples in out (a Float32Array). Returns the disc count.
export function visionDiscs(ctx, team, out) {
  const w = ctx.world, f = w.f, live = w.live, n = w.count;
  let m = 0;
  for (let k = 0; k < n && (m + 1) * 3 <= out.length; k++) {
    const i = live[k];
    if (!(f.mask[i] & MASK.VISION) || f.dead[i] || f.team[i] !== team || !(f.vision[i] > 0)) continue;
    out[m * 3] = f.x[i]; out[m * 3 + 1] = f.z[i]; out[m * 3 + 2] = f.vision[i];
    m++;
  }
  return m;
}
