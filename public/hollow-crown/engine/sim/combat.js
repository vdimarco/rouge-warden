// Damage and heal queue, resolved once per tick in insertion order; attacks with a windup; deaths.
// Order per event: invulnerable check, dealt and ability multipliers, source amplify, type reduction
// (steel by armor, arcane by mres, true none), taken multiplier, game hook, shields, HP, triggers, death.
// Source: research/engine.md 8.2; Robert Nystrom, "Game Programming Patterns" (Event Queue).
import { MASK, FLAG, DMG } from './world.js';
import { HIT } from './stats.js';
import { SLOTS, fireTrigger, TRIG, removeSlot, clearStatuses } from './status.js';
import { EV, takeEvent } from './evpool.js';

export const DTYPE = Object.freeze({ steel: 0, arcane: 1, true: 2, heal: 3 });
const QCAP = 8192;

export function createDamageQueue() {
  return {
    n: 0,
    src: new Int32Array(QCAP), tgt: new Int32Array(QCAP), amt: new Float64Array(QCAP),
    type: new Uint8Array(QCAP), flags: new Uint16Array(QCAP), ab: new Int16Array(QCAP),
    a: new Float64Array(2), // amount scratch for calls (see resolveDamage)
  };
}

// ev: { source, target, amount, type: 'steel'|'arcane'|'true'|'heal' or a DTYPE number, flags, ability }
export function queueDamage(ctx, ev) {
  pushDamage(ctx, ev.source === undefined ? -1 : ev.source, ev.target, ev.amount,
    typeof ev.type === 'number' ? ev.type : DTYPE[ev.type], ev.flags | 0, ev.ability === undefined ? -1 : ev.ability);
}

export function pushDamage(ctx, src, tgt, amount, type, flags, ability) {
  const q = ctx.dq;
  if (q.n === QCAP) resolveDamage(ctx); // full: resolve now, order kept
  const k = q.n++;
  q.src[k] = src; q.tgt[k] = tgt; q.amt[k] = amount; q.type[k] = type; q.flags[k] = flags; q.ab[k] = ability;
}

// This loop runs about once per hit, a few times a tick: V8 optimizes it only after some thousands of
// runs (about 3,000 ticks of a small fight), and until then it makes a heap number for each float it
// reads from a typed array or computes. So the common hit reads few floats: the armor factor and the
// hitMods bits are cached by stats.recompute, a multiplier that is exactly 1 is skipped (x * 1 is x,
// bit for bit), the new HP is kept in a local, and rare steps (heals, shields, statuses, hooks, hero
// rules) are calls that take indices only, with amounts in the q.a scratch (as in trig.js).
export function resolveDamage(ctx) {
  const q = ctx.dq, w = ctx.world, f = w.f, A = q.a;
  for (let k = 0; k < q.n; k++) {
    const tgt = q.tgt[k];
    if (!w.alive(tgt)) continue;
    const t = w.idx(tgt);
    if (f.dead[t]) continue;
    const type = q.type[k], flags = q.flags[k];
    if (type === DTYPE.heal) { applyHeal(ctx, k, t); continue; }
    if (f.flags[t] & FLAG.INVULN) continue;
    const src = q.src[k];
    const s = w.alive(src) ? w.idx(src) : -1;
    let amount = q.amt[k];
    if (s >= 0) {
      if (f.hitMods[s] & HIT.DEALT) amount *= f.dmgDealt[s];
      if (flags & DMG.ABILITY) amount *= 1 + f.spellAmp[s] / 100;
      if (ctx.status.count[t]) { amplifyFrom(ctx, t, src); if (A[1] !== 1) amount *= A[1]; }
    }
    if (type === DTYPE.steel) { if (f.hitMods[t] & HIT.ARMOR) amount *= f.armorMul[t]; }
    else if (type === DTYPE.arcane) amount *= 1 - f.mres[t];
    if (f.hitMods[t] & HIT.TAKEN) amount *= f.dmgTaken[t];
    if (ctx.hooks.onDamage) { A[0] = amount; hookDamage(ctx, k); amount = A[0]; }
    if (!(amount > 0)) continue;
    if (!(flags & DMG.NOSHIELD) && ctx.status.count[t]) { A[0] = amount; absorb(ctx, t); amount = A[0]; }
    let hp = f.hp[t];
    if (amount > 0) { hp -= amount; f.hp[t] = hp; f.lastAttacker[t] = src; }
    const e = takeEvent(ctx.evp, EV.damaged);
    e.source = src; e.target = tgt; e.amount = amount; e.type = type; e.flags = flags; e.ability = q.ab[k];
    ctx.events.emit('damaged', e);
    if (s >= 0 && ((f.mask[s] & MASK.HERO) || (f.hitMods[s] & HIT.LEECH) || (f.hitMods[t] & HIT.REFLECT))) { A[0] = amount; afterHit(ctx, k, t, s); hp = f.hp[t]; }
    if (ctx.status.count[t]) {
      fireTrigger(ctx, t, TRIG.onDamaged, src);
      if (flags & DMG.ATTACK) fireTrigger(ctx, t, TRIG.onAttacked, src);
      hp = f.hp[t];
    }
    if (hp <= 0 && !f.dead[t]) kill(ctx, t, src);
  }
  q.n = 0;
}

function applyHeal(ctx, k, t) {
  const q = ctx.dq, f = ctx.world.f, src = q.src[k], tgt = q.tgt[k];
  const before = f.hp[t];
  const amount = ctx.hooks.adjustHeal ? ctx.hooks.adjustHeal(ctx, src, tgt, q.amt[k]) : q.amt[k];
  f.hp[t] += amount;
  if (f.hp[t] > f.hpMax[t]) f.hp[t] = f.hpMax[t];
  const e = takeEvent(ctx.evp, EV.healed);
  e.source = src; e.target = tgt; e.amount = f.hp[t] - before; e.ability = q.ab[k];
  ctx.events.emit('healed', e);
  if (ctx.hooks.onHeal) ctx.hooks.onHeal(ctx, src, tgt, e.amount);
}

// The game's damage hook (game/rules): amount in and out through q.a[0].
function hookDamage(ctx, k) {
  const q = ctx.dq;
  q.a[0] = ctx.hooks.onDamage(ctx, q.src[k], q.tgt[k], q.a[0], q.type[k], q.flags[k], q.ab[k]);
}

// Hero aggro memory, lifesteal and melee reflect. The dealt amount is in q.a[0].
function afterHit(ctx, k, t, s) {
  const q = ctx.dq, f = ctx.world.f, src = q.src[k], tgt = q.tgt[k], flags = q.flags[k];
  // hero hits hero: remembered for lane and tower aggro rules
  if ((f.mask[s] & MASK.HERO) && (f.mask[t] & MASK.HERO) && f.team[s] !== f.team[t]) { f.aggrTick[s] = ctx.tick; f.aggrVictim[s] = tgt; }
  if ((flags & DMG.ATTACK) && f.lifesteal[s] > 0 && q.a[0] > 0) pushDamage(ctx, src, src, q.a[0] * f.lifesteal[s] / 100, DTYPE.heal, 0, -1);
  if ((flags & DMG.ATTACK) && (flags & DMG.MELEE) && !(flags & DMG.REFLECT) && f.reflect[t] > 0) {
    pushDamage(ctx, tgt, src, q.amt[k] * f.reflect[t] / 100, DTYPE.steel, DMG.REFLECT, -1);
  }
}

// Damage multiplier from statuses on the target that amplify one source (for example a flare).
// The result goes to ctx.dq.a[1].
function amplifyFrom(ctx, t, src) {
  const st = ctx.status, A = ctx.dq.a;
  A[1] = 1;
  const list = ctx.statusDefs.list, base = t * SLOTS;
  for (let k = 0; k < SLOTS; k++) {
    const d = st.def[base + k];
    if (d >= 0 && list[d].amplify && st.src[base + k] === src) A[1] *= 1 + st.value[base + k] / 100;
  }
}

// Shields absorb oldest first. A shield that reaches 0 breaks (onBreak, then onExpire).
function absorb(ctx, t) {
  const st = ctx.status, list = ctx.statusDefs.list, base = t * SLOTS, A = ctx.dq.a;
  let amount = A[0];
  while (amount > 0) {
    let best = -1;
    for (let k = 0; k < SLOTS; k++) {
      const s = base + k, d = st.def[s];
      if (d >= 0 && list[d].isShield && st.shield[s] > 0 && (best < 0 || st.serial[s] < st.serial[best])) best = s;
    }
    if (best < 0) break;
    const take = amount < st.shield[best] ? amount : st.shield[best];
    st.shield[best] -= take;
    amount -= take;
    if (st.shield[best] <= 0) removeSlot(ctx, t, best, 1);
  }
  A[0] = amount;
}

export function kill(ctx, t, src) {
  const w = ctx.world, f = w.f;
  const tgt = w.id(t);
  f.hp[t] = 0;
  f.dead[t] = 1;
  ctx.counters.kills++;
  const s = w.alive(src) ? w.idx(src) : -1;
  const e = takeEvent(ctx.evp, EV.killed);
  e.target = tgt; e.source = src; e.kind = f.kind[t]; e.team = f.team[t]; e.deny = s >= 0 && f.team[s] === f.team[t];
  ctx.events.emit('killed', e);
  if (s >= 0 && ctx.status.count[s]) fireTrigger(ctx, s, TRIG.onKill, tgt);
  clearStatuses(ctx, t);
  ctx.channeling[t] = 0;
  f.flags[t] = 0;
  f.order[t] = 0; f.moveMode[t] = 0; f.atkWind[t] = -1; f.castPhase[t] = 0; f.mvT[t] = 0;
  const keep = ctx.hooks.onDeath ? ctx.hooks.onDeath(ctx, tgt, src) : false;
  if (!keep) w.despawn(tgt);
}

// Bring a kept dead unit back at a point with full HP and mana.
export function revive(ctx, id, x, z) {
  const w = ctx.world, f = w.f;
  if (!w.alive(id)) return false;
  const i = w.idx(id);
  f.dead[i] = 0;
  f.dirty[i] = 1;
  f.x[i] = f.px[i] = x; f.z[i] = f.pz[i] = z;
  f.vx[i] = 0; f.vz[i] = 0;
  f.hp[i] = f.hpMax[i]; f.mana[i] = f.manaMax[i];
  f.order[i] = 0; f.moveMode[i] = 0; f.atkWind[i] = -1; f.atkCd[i] = 0; f.stuck[i] = 0;
  const e = takeEvent(ctx.evp, EV.revived);
  e.target = id;
  ctx.events.emit('revived', e);
  return true;
}

// Start an attack on unit index j: windup is 35% of the interval (BIBLE 4).
export function startAttack(ctx, i, j) {
  const f = ctx.world.f;
  if (f.atkWind[i] >= 0 || f.atkCd[i] > 0) return false;
  if (f.flags[i] & (FLAG.STUN | FLAG.DISARM)) return false;
  // tick counts come from stats.recompute, so this path uses whole numbers only
  const ticks = f.atkTicks[i];
  f.atkCd[i] = ticks < 1 ? 1 : ticks;
  f.atkWind[i] = f.windTicks[i];
  f.atkTarget[i] = ctx.world.id(j);
  const e = takeEvent(ctx.evp, EV.attack);
  e.unit = ctx.world.id(i); e.target = f.atkTarget[i];
  ctx.events.emit('attack', e);
  return true;
}

export function cancelAttack(ctx, i) {
  const f = ctx.world.f;
  if (f.atkWind[i] >= 0) { f.atkWind[i] = -1; f.atkCd[i] = 0; }
}

// Windups count down; at zero the hit lands (melee) or a tracking shot leaves (ranged).
export function stepAttacks(ctx) {
  const w = ctx.world, f = w.f, live = w.live, n = w.count;
  for (let k = 0; k < n; k++) {
    const i = live[k];
    if (f.atkWind[i] < 0 || f.dead[i]) continue;
    if (f.flags[i] & (FLAG.STUN | FLAG.DISARM)) { cancelAttack(ctx, i); continue; }
    const tgt = f.atkTarget[i];
    if (!w.alive(tgt) || f.dead[w.idx(tgt)]) { f.atkWind[i] = -1; continue; }
    if (--f.atkWind[i] > 0) continue;
    f.atkWind[i] = -1;
    landAttack(ctx, i, w.idx(tgt));
  }
}

function landAttack(ctx, i, j) {
  const f = ctx.world.f;
  const src = ctx.world.id(i), tgt = ctx.world.id(j);
  if (ctx.status.count[i]) fireTrigger(ctx, i, TRIG.onAttack, tgt);
  if (f.miss[i] > 0) {
    if (ctx.rngSim.float() < ctx.prd(f.miss[i] / 100, f.missCount[i])) {
      f.missCount[i] = 0;
      const e = takeEvent(ctx.evp, EV.missed);
      e.unit = src; e.target = tgt;
      ctx.events.emit('missed', e);
      return;
    }
    f.missCount[i]++;
  }
  let amount = f.damage[i];
  if (ctx.hooks.attackDamage) amount = ctx.hooks.attackDamage(ctx, src, tgt, amount);
  if (f.projSpeed[i] > 0) {
    ctx.spawnAttackShot(i, j, amount);
  } else {
    pushDamage(ctx, src, tgt, amount, DTYPE.steel, DMG.ATTACK | DMG.MELEE, -1);
  }
}
