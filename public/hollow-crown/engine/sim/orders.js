// Orders: one current order per unit plus a shift queue. Each order is a small state machine:
// approach, then act. Casts have a cast point and a backswing; any new order during the backswing
// cancels it at once (animation canceling). Channels end on a stun, a silence or a new order.
// Orders come from players, bots and lane rules in the same object form (Command pattern).
// Source: research/engine.md 9.1; Robert Nystrom, "Game Programming Patterns" (Command).
import { MASK, FLAG, kindOk } from './world.js';
import { startAttack, cancelAttack } from './combat.js';
import { canCast, cast, rv, stepChannel, endChannel, slotIndex, SLOT_COUNT } from './ability.js';
import { canSee } from './vision.js';
import { REL } from './projectile.js';
import { EV, takeEvent } from './evpool.js';
import { atan2Q } from './trig.js';

export const ORDER = Object.freeze({ none: 0, move: 1, attackMove: 2, attack: 3, cast: 4, hold: 5, follow: 6, pickUp: 7, buy: 8, recall: 9, lane: 10, stop: 0 });
const NAMES = ['none', 'move', 'attackMove', 'attack', 'cast', 'hold', 'follow', 'pickUp', 'buy', 'recall', 'lane'];
export const MOVE = Object.freeze({ none: 0, point: 1, chase: 2, flow: 3 });
const ACQUIRE_EVERY = 6; // ticks between target searches for attack-move and lane orders
const DEFAULT_AGGRO = 8;

export const orderName = (ctx, id) => NAMES[ctx.world.f.order[ctx.world.idx(id)]];

// order: { type, x, z, target, slot, field, queue }. queue: add after the current order.
export function issue(ctx, id, order, queue = order.queue) {
  const w = ctx.world, f = w.f;
  if (!w.alive(id)) return false;
  const i = w.idx(id);
  if (f.dead[i]) return false;
  const type = ORDER[order.type];
  if (type === undefined) throw new Error('unknown order ' + order.type);
  if (queue && f.order[i] !== 0) {
    let q = ctx.queues[i];
    if (!q) q = ctx.queues[i] = [];
    q.push(order);
    return true;
  }
  if (ctx.queues[i]) ctx.queues[i].length = 0;
  // a new order cancels a cast in progress (cast point, backswing or channel)
  if (f.castPhase[i] === 3) endChannel(ctx, i);
  f.castPhase[i] = 0;
  setOrder(ctx, i, type, order);
  return true;
}

function setOrder(ctx, i, type, o) {
  const f = ctx.world.f;
  // a move-like order cancels an attack windup
  if (type !== ORDER.attack || o.target !== f.atkTarget[i]) cancelAttack(ctx, i);
  f.order[i] = type;
  f.ordState[i] = 0;
  f.ordTarget[i] = o.target !== undefined ? o.target : -1;
  f.ordX[i] = o.x !== undefined ? o.x : f.x[i];
  f.ordZ[i] = o.z !== undefined ? o.z : f.z[i];
  f.ordSlot[i] = o.slot !== undefined ? slotIndex(o.slot) : -1;
  f.ordField[i] = o.field !== undefined ? o.field : -1;
  f.target[i] = -1;
  f.acqTimer[i] = 0;
  f.arrived[i] = 0;
  f.stuck[i] = 0; f.progT[i] = 0; f.progX[i] = f.x[i]; f.progZ[i] = f.z[i];
  f.moveMode[i] = 0;
  if (type === ORDER.move) moveTo(ctx, i, f.ordX[i], f.ordZ[i]);
  if (type === ORDER.none) { f.moveMode[i] = 0; f.vx[i] = 0; f.vz[i] = 0; }
  if ((type === ORDER.pickUp || type === ORDER.buy || type === ORDER.recall) && ctx.hooks.order) ctx.hooks.order(ctx, ctx.world.id(i), o);
}

export function moveTo(ctx, i, x, z) {
  const f = ctx.world.f;
  const newGoal = f.moveMode[i] !== MOVE.point || f.gx[i] !== x || f.gz[i] !== z;
  f.moveMode[i] = MOVE.point;
  f.gx[i] = x; f.gz[i] = z;
  f.arrived[i] = 0;
  if (newGoal && ctx.requestPath) ctx.requestPath(i, x, z);
}

function nextOrder(ctx, i) {
  const q = ctx.queues[i];
  if (q && q.length) { setOrder(ctx, i, ORDER[q[0].type], q.shift()); return; }
  const f = ctx.world.f;
  f.order[i] = 0; f.moveMode[i] = 0; f.ordTarget[i] = -1;
}

// Can unit i attack or target unit index j now?
export function targetable(ctx, i, j) {
  const f = ctx.world.f;
  if (f.dead[j] || !ctx.world.isLive(j) || (f.flags[j] & FLAG.UNTARGETABLE)) return false;
  if (f.team[j] !== f.team[i] && (f.flags[j] & FLAG.HIDDEN) && !canSee(ctx, f.team[i], ctx.world.id(j))) return false;
  return true;
}

// Default target search: nearest visible enemy unit in reach. The game may replace it (ai/lane.js).
export function acquireNearest(ctx, i, r) {
  ctx.acqR[0] = r;
  return acquireNearestQ(ctx, i);
}

// acquireNearest with the reach in ctx.acqR[0], so no number is passed (and boxed) on the call.
function acquireNearestQ(ctx, i) {
  const f = ctx.world.f, out = ctx.acqOut;
  const hash = ctx.ensureHash(), hq = hash.q;
  hq[0] = f.x[i]; hq[1] = f.z[i]; hq[2] = ctx.acqR[0];
  const n = hash.queryCircleQ(MASK.UNIT, out);
  let best = -1, bd = Infinity;
  for (let k = 0; k < n; k++) {
    const j = out[k];
    if (j === i || f.team[j] === f.team[i] || !targetable(ctx, i, j)) continue;
    if (!canSee(ctx, f.team[i], ctx.world.id(j))) continue;
    const dx = f.x[j] - f.x[i], dz = f.z[j] - f.z[i];
    const d = Math.sqrt(dx * dx + dz * dz) - f.radius[j];
    if (d < bd) { bd = d; best = j; }
  }
  return best < 0 ? -1 : ctx.world.id(best);
}

// Target search with the reach in ctx.acqR[0]. A game hook is called as hooks.acquire(ctx, i) and reads
// the reach from ctx.acqR[0] (ai/lane.js does).
function acquire(ctx, i) {
  return ctx.hooks.acquire ? ctx.hooks.acquire(ctx, i) : acquireNearestQ(ctx, i);
}

// Distances between units are computed in place (dx, dz from i to j, then sqrt), not by a helper:
// a helper's fractional result is boxed when V8 does not inline it.

// Attack unit j if in reach, else chase it (unless held). Returns false if j is no longer valid.
function engage(ctx, i, tgt, hold) {
  const w = ctx.world, f = w.f;
  if (!w.alive(tgt)) return false;
  const j = w.idx(tgt);
  if (!targetable(ctx, i, j)) return false;
  const ex = f.x[j] - f.x[i], ez = f.z[j] - f.z[i];
  const d = Math.sqrt(ex * ex + ez * ez), reach = f.range[i] + f.radius[i] + f.radius[j];
  if (d <= reach) {
    f.moveMode[i] = MOVE.none;
    ctx.xz[0] = f.x[j]; ctx.xz[1] = f.z[j];
    face(ctx, i);
    if (f.atkWind[i] < 0 && f.atkCd[i] <= 0 && !(f.flags[i] & FLAG.DISARM)) startAttack(ctx, i, j);
  } else {
    if (f.atkWind[i] >= 0 && d > reach + 1) cancelAttack(ctx, i);
    if (hold) return d <= reach + 0.5;
    if (f.atkWind[i] < 0) { f.moveMode[i] = MOVE.chase; f.gx[i] = f.x[j]; f.gz[i] = f.z[j]; }
  }
  return true;
}

// Turn unit i to face the point (ctx.xz[0], ctx.xz[1]) (passed in scratch so no number is boxed).
function face(ctx, i) {
  const f = ctx.world.f, x = ctx.xz[0], z = ctx.xz[1];
  const dx = x - f.x[i], dz = z - f.z[i];
  if (dx * dx + dz * dz > 1e-12) { const A = ctx.move.a; A[0] = dx; A[1] = dz; atan2Q(A, 0); f.yaw[i] = A[0]; }
}

export function stepOrders(ctx) {
  const w = ctx.world, f = w.f, live = w.live, n = w.count, ab = ctx.ab;
  for (let k = 0; k < n; k++) {
    const i = live[k];
    if (!(f.mask[i] & MASK.UNIT) || f.dead[i] || !w.isLive(i)) continue;
    // timers
    if (f.atkCd[i] > 0) f.atkCd[i]--;
    const ab0 = i * SLOT_COUNT;
    for (let s = 0; s < SLOT_COUNT; s++) if (ab.cd[ab0 + s] > 0) ab.cd[ab0 + s]--;
    const fl = f.flags[i];
    if (fl & FLAG.STUN) {
      if (f.castPhase[i] === 3) endChannel(ctx, i);
      if (f.castPhase[i] === 1) f.castPhase[i] = 0;
      cancelAttack(ctx, i);
      f.vx[i] = 0; f.vz[i] = 0;
      continue;
    }
    // casts in progress
    const ph = f.castPhase[i];
    if (ph === 1) { // cast point
      if (fl & FLAG.SILENCE) { f.castPhase[i] = 0; nextOrder(ctx, i); continue; }
      if (--f.castT[i] > 0) continue;
      const slot = f.castSlot[i];
      if (cast(ctx, w.id(i), slot, f.castX[i], f.castZ[i], f.castTarget[i])) {
        if (f.castPhase[i] !== 3) {
          const d = ab.def[ab0 + slot];
          const bs = d >= 0 ? Math.ceil(rv(ctx.abilities.list[d].bs, ab.rank[ab0 + slot]) * 30 - 1e-9) : 0;
          f.castPhase[i] = bs > 0 ? 2 : 0;
          f.castT[i] = bs;
          if (bs === 0) nextOrder(ctx, i);
        }
      } else { f.castPhase[i] = 0; nextOrder(ctx, i); }
      continue;
    }
    if (ph === 3) { // channel
      if (fl & FLAG.SILENCE) { endChannel(ctx, i); nextOrder(ctx, i); continue; }
      if (stepChannel(ctx, i)) nextOrder(ctx, i);
      continue;
    }
    if (ph === 2) { // backswing
      if (--f.castT[i] <= 0) { f.castPhase[i] = 0; nextOrder(ctx, i); }
      continue;
    }
    switch (f.order[i]) {
      case ORDER.none: break;
      case ORDER.move:
        if (f.arrived[i]) nextOrder(ctx, i);
        break;
      case ORDER.attack:
        if (!engage(ctx, i, f.ordTarget[i], false)) { cancelAttack(ctx, i); nextOrder(ctx, i); }
        break;
      case ORDER.follow: {
        const t = f.ordTarget[i];
        if (!w.alive(t) || f.dead[w.idx(t)]) { nextOrder(ctx, i); break; }
        const j = w.idx(t);
        const ex = f.x[j] - f.x[i], ez = f.z[j] - f.z[i];
        if (Math.sqrt(ex * ex + ez * ez) > 2 + f.radius[i] + f.radius[j]) { f.moveMode[i] = MOVE.chase; f.gx[i] = f.x[j]; f.gz[i] = f.z[j]; }
        else f.moveMode[i] = MOVE.none;
        break;
      }
      case ORDER.hold:
      case ORDER.attackMove:
      case ORDER.lane: {
        const hold = f.order[i] === ORDER.hold;
        const aggro = hold ? f.range[i] + f.radius[i] + 1 : (f.aggro[i] > 0 ? f.aggro[i] : Math.max(DEFAULT_AGGRO, f.range[i] + 2));
        let t = f.target[i];
        // re-search on a timer, or at once when the target is gone
        let valid = t >= 0 && w.alive(t) && !f.dead[w.idx(t)] && targetable(ctx, i, w.idx(t));
        if (valid) {
          const tj = w.idx(t), ex = f.x[tj] - f.x[i], ez = f.z[tj] - f.z[i];
          valid = Math.sqrt(ex * ex + ez * ez) <= aggro + f.radius[tj] + 2;
        }
        if (f.atkWind[i] < 0 && (!valid || --f.acqTimer[i] <= 0)) {
          f.acqTimer[i] = ACQUIRE_EVERY;
          ctx.acqR[0] = aggro;
          const nt = f.damage[i] > 0 ? acquire(ctx, i) : -1;
          if (nt >= 0) { t = nt; valid = true; } else if (!valid) t = -1;
          f.target[i] = t;
        }
        if (valid && t >= 0 && engage(ctx, i, t, hold)) break;
        f.target[i] = -1;
        if (hold) { f.moveMode[i] = MOVE.none; break; }
        if (f.order[i] === ORDER.lane) { f.moveMode[i] = MOVE.flow; break; }
        if (f.moveMode[i] !== MOVE.point || f.gx[i] !== f.ordX[i] || f.gz[i] !== f.ordZ[i]) moveTo(ctx, i, f.ordX[i], f.ordZ[i]);
        if (f.arrived[i]) nextOrder(ctx, i);
        break;
      }
      case ORDER.cast: stepCastOrder(ctx, i); break;
      default: nextOrder(ctx, i); break; // pickUp, buy, recall: handled by the game hook at issue
    }
  }
}

// Approach until in range, then start the cast point.
function stepCastOrder(ctx, i) {
  const w = ctx.world, f = w.f;
  const slot = f.ordSlot[i];
  const id = w.id(i);
  const ok = canCast(ctx, id, slot);
  if (ok !== true) {
    const ev = takeEvent(ctx.evp, EV.castFailed);
    ev.unit = id; ev.slot = slot; ev.reason = ok;
    ctx.events.emit('castFailed', ev);
    nextOrder(ctx, i); return;
  }
  const k = i * SLOT_COUNT + slot;
  const def = ctx.abilities.list[ctx.ab.def[k]], r = ctx.ab.rank[k];
  let x = f.ordX[i], z = f.ordZ[i], tgt = f.ordTarget[i];
  let inRange = true;
  const range = rv(def.range, r);
  if (def.target === 'unit') {
    if (!w.alive(tgt) || !targetable(ctx, i, w.idx(tgt))) { nextOrder(ctx, i); return; }
    const j = w.idx(tgt);
    if (def.rel !== REL.any && (def.rel === REL.ally) !== (f.team[j] === f.team[i])) { nextOrder(ctx, i); return; }
    if (!kindOk(f.mask[j], def.kinds)) { nextOrder(ctx, i); return; }
    x = f.x[j]; z = f.z[j];
    const ex = f.x[j] - f.x[i], ez = f.z[j] - f.z[i];
    inRange = Math.sqrt(ex * ex + ez * ez) <= range + f.radius[i] + f.radius[j];
  } else if (def.target === 'point' || def.target === 'area') {
    const dx = x - f.x[i], dz = z - f.z[i];
    inRange = Math.sqrt(dx * dx + dz * dz) <= range + f.radius[i] + 1e-9;
  }
  if (!inRange) {
    if (def.target === 'unit') { f.moveMode[i] = MOVE.chase; f.gx[i] = x; f.gz[i] = z; }
    else if (f.moveMode[i] !== MOVE.point || f.gx[i] !== x || f.gz[i] !== z) moveTo(ctx, i, x, z);
    return;
  }
  f.moveMode[i] = MOVE.none;
  cancelAttack(ctx, i);
  ctx.xz[0] = x; ctx.xz[1] = z;
  face(ctx, i);
  f.castPhase[i] = 1;
  f.castSlot[i] = slot;
  f.castX[i] = x; f.castZ[i] = z; f.castTarget[i] = tgt;
  f.castT[i] = Math.ceil(rv(def.cp, r) * 30 - 1e-9);
  const ev = takeEvent(ctx.evp, EV.castStart);
  ev.unit = id; ev.slot = slot; ev.ability = def.id; ev.x = x; ev.z = z; ev.target = tgt; ev.ticks = f.castT[i];
  ctx.events.emit('castStart', ev);
  // the first tick of the cast point is this tick
  if (--f.castT[i] <= 0) {
    if (cast(ctx, id, slot, x, z, tgt)) {
      if (f.castPhase[i] !== 3) {
        const bs = Math.ceil(rv(def.bs, r) * 30 - 1e-9);
        f.castPhase[i] = bs > 0 ? 2 : 0; f.castT[i] = bs;
        if (bs === 0) nextOrder(ctx, i);
      }
    } else { f.castPhase[i] = 0; nextOrder(ctx, i); }
  }
}

// Apply a command from a player or bot: { unit, type, ... }.
export function command(ctx, order) {
  return issue(ctx, order.unit, order, order.queue);
}
