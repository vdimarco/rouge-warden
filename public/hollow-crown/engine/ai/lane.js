// Lane unit and tower targeting rules (research/engine.md 11.1), stable and readable on purpose:
// - Lane units: an enemy hero who just hit an allied hero near me draws me for 2 s; otherwise the
//   nearest enemy, lane units before heroes before structures.
// - Towers: lane units first, then heroes; switch at once to a hero who hits an allied hero in range.
// useLaneRules(ctx) installs these as ctx.hooks.acquire for attack-move, lane and hold orders.
// Reaches go through ctx.acqR ([0] search reach, [1] victim reach for the draw), not call arguments:
// V8 boxes a fractional argument of a call it does not inline (see sim/move.js).
import { MASK, targetable } from '../sim/index.js';

const DRAW_TICKS = 60; // 2 s lock
const RECENT = 30; // a hit in the last second counts

function lockOf(ctx) {
  if (!ctx.laneLock) ctx.laneLock = new Int32Array(ctx.world.cap);
  return ctx.laneLock;
}

// Enemy hero within r of unit i who hit one of i's allied heroes (within r2 of i) in the last second.
// r = ctx.acqR[0], r2 = ctx.acqR[1].
function drawer(ctx, i) {
  const w = ctx.world, f = w.f, out = ctx.acqOut, r = ctx.acqR[0], r2 = ctx.acqR[1];
  const hash = ctx.ensureHash(), hq = hash.q; // numbers through hash.q: no boxed call arguments
  hq[0] = f.x[i]; hq[1] = f.z[i]; hq[2] = r;
  const n = hash.queryCircleQ(MASK.HERO, out);
  let best = -1, bd = Infinity;
  for (let k = 0; k < n; k++) {
    const j = out[k];
    if (f.team[j] === f.team[i] || f.aggrTick[j] < ctx.tick - RECENT || !targetable(ctx, i, j)) continue;
    const v = f.aggrVictim[j];
    if (!w.alive(v)) continue;
    const vi = w.idx(v);
    if (f.team[vi] !== f.team[i] || f.dead[vi]) continue;
    const vx = f.x[vi] - f.x[i], vz = f.z[vi] - f.z[i];
    if (vx * vx + vz * vz > r2 * r2) continue;
    const dx = f.x[j] - f.x[i], dz = f.z[j] - f.z[i], d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = j; }
  }
  return best;
}

function rankOf(m) { return (m & MASK.STRUCTURE) ? 2 : (m & MASK.HERO) ? 1 : 0; }

// Nearest enemy by class, then edge distance. maxClass limits classes (towers: 1 = no structures).
// r = ctx.acqR[0].
function nearestByClass(ctx, i, maxClass) {
  const f = ctx.world.f, out = ctx.acqOut, r = ctx.acqR[0];
  const hash = ctx.ensureHash(), hq = hash.q;
  hq[0] = f.x[i]; hq[1] = f.z[i]; hq[2] = r;
  const n = hash.queryCircleQ(MASK.UNIT, out);
  let best = -1, bc = 9, bd = Infinity;
  for (let k = 0; k < n; k++) {
    const j = out[k];
    if (j === i || f.team[j] === f.team[i] || !targetable(ctx, i, j)) continue;
    const c = rankOf(f.mask[j]);
    if (c > maxClass) continue;
    const dx = f.x[j] - f.x[i], dz = f.z[j] - f.z[i];
    const d = Math.sqrt(dx * dx + dz * dz) - f.radius[j];
    if (c < bc || (c === bc && d < bd)) { bc = c; bd = d; best = j; }
  }
  return best;
}

// r: search reach (default the unit's aggro, else 8).
export function laneAcquire(ctx, i, r) {
  const f = ctx.world.f;
  ctx.acqR[0] = r === undefined ? (f.aggro[i] > 0 ? f.aggro[i] : 8) : r;
  return laneAcquireQ(ctx, i);
}

function laneAcquireQ(ctx, i) {
  const w = ctx.world, f = w.f, lock = lockOf(ctx), A = ctx.acqR;
  const cur = f.target[i];
  if (lock[i] > ctx.tick && w.alive(cur) && targetable(ctx, i, w.idx(cur))) return cur;
  A[1] = A[0];
  const d = drawer(ctx, i);
  if (d >= 0) { lock[i] = ctx.tick + DRAW_TICKS; return w.id(d); }
  const j = nearestByClass(ctx, i, 2);
  return j < 0 ? -1 : w.id(j);
}

// r: reach (default range + radius).
export function towerAcquire(ctx, i, r) {
  const f = ctx.world.f;
  ctx.acqR[0] = r === undefined ? f.range[i] + f.radius[i] : r;
  return towerAcquireQ(ctx, i);
}

function towerAcquireQ(ctx, i) {
  const w = ctx.world, f = w.f, A = ctx.acqR;
  const r = A[0];
  A[0] = r + 1; A[1] = r + 1;
  const d = drawer(ctx, i);
  A[0] = r;
  if (d >= 0) return w.id(d);
  const cur = f.target[i];
  if (w.alive(cur)) {
    const j = w.idx(cur);
    const dx = f.x[j] - f.x[i], dz = f.z[j] - f.z[i];
    if (targetable(ctx, i, j) && Math.sqrt(dx * dx + dz * dz) <= r + f.radius[j]) return cur;
  }
  const j = nearestByClass(ctx, i, 1);
  return j < 0 ? -1 : w.id(j);
}

// The hook reads the reach the sim put in ctx.acqR[0].
export function useLaneRules(ctx) {
  ctx.hooks.acquire = (c, i) => ((c.world.f.mask[i] & MASK.STRUCTURE) ? towerAcquireQ(c, i) : laneAcquireQ(c, i));
}
