// Statuses: timed (or permanent) marks on a unit with flags, stat mods, periodic effects and triggers.
// Up to 16 per unit in typed arrays. Stack rules: refresh, add, independent, strongest.
// Effects run through ctx.runFrom (set by context.js), so this file does not import ability.js.
// Source: research/engine.md 8.3; idea of effects-as-data from the Unreal Gameplay Ability System docs.
import { FLAG } from './world.js';
import { STAT } from './stats.js';

export const SLOTS = 16;
export const STACK = Object.freeze({ refresh: 0, add: 1, independent: 2, strongest: 3 });
export const DISPEL = Object.freeze({ basic: 1, strong: 2, none: 3 });
const PERMANENT = -1;

export function createStatusStore(cap) {
  const n = cap * SLOTS;
  const st = {
    def: new Int16Array(n).fill(-1),
    src: new Int32Array(n),
    team: new Uint8Array(n),
    ticks: new Int32Array(n),
    timer: new Int32Array(n),
    stacks: new Uint8Array(n),
    value: new Float64Array(n),
    rank: new Uint8Array(n),
    shield: new Float64Array(n),
    serial: new Uint32Array(n),
    count: new Uint8Array(cap),
    nextSerial: 1,
    collectMods,
  };
  return st;
}

const defOf = (ctx, d) => (typeof d === 'number' ? ctx.statusDefs.list[d] : ctx.statusDefs.list[ctx.statusDefs.byId.get(d)]);

// Apply a status. opts: { duration (s), ticks, value, rank, shield }. Returns the slot used, or -1.
export function applyStatus(ctx, target, d, source = -1, opts) {
  const w = ctx.world, f = w.f;
  if (!w.alive(target)) return -1;
  const i = w.idx(target);
  if (f.dead[i]) return -1;
  const def = defOf(ctx, d);
  if (!def) throw new Error('unknown status ' + d);
  const st = ctx.status;
  const rank = opts && opts.rank !== undefined ? opts.rank : 1;
  let ticks;
  if (opts && opts.ticks !== undefined) ticks = opts.ticks;
  else if (opts && opts.duration !== undefined) ticks = opts.duration > 0 ? Math.ceil(opts.duration * 30 - 1e-9) : PERMANENT;
  else ticks = def.ticks;
  if (def.debuff && ticks > 0 && f.statusResist[i] > 0) ticks = Math.ceil(ticks * (1 - f.statusResist[i]) - 1e-9);
  if (def.knock && (f.flags[i] & FLAG.KNOCK_IMMUNE)) return -1;
  const value = opts && opts.value !== undefined ? opts.value : 0;
  const base = i * SLOTS;
  let slot = -1;
  if (def.stack !== STACK.independent) {
    for (let k = 0; k < SLOTS; k++) if (st.def[base + k] === def.index) { slot = base + k; break; }
  }
  if (slot >= 0) {
    switch (def.stack) {
      case STACK.refresh:
        st.ticks[slot] = ticks; st.value[slot] = value; st.src[slot] = source; st.rank[slot] = rank;
        break;
      case STACK.add:
        if (st.stacks[slot] < def.maxStacks) st.stacks[slot]++;
        st.ticks[slot] = ticks; st.value[slot] = value; st.src[slot] = source; st.rank[slot] = rank;
        break;
      case STACK.strongest:
        if (value > st.value[slot]) { st.value[slot] = value; st.src[slot] = source; st.rank[slot] = rank; }
        if (ticks === PERMANENT || (st.ticks[slot] !== PERMANENT && ticks > st.ticks[slot])) st.ticks[slot] = ticks;
        break;
    }
    if (opts && opts.shield !== undefined) st.shield[slot] = opts.shield;
  } else {
    for (let k = 0; k < SLOTS; k++) if (st.def[base + k] < 0) { slot = base + k; break; }
    if (slot < 0) { // full: replace the instance closest to ending
      let best = Infinity;
      for (let k = 0; k < SLOTS; k++) {
        const t = st.ticks[base + k] === PERMANENT ? Infinity : st.ticks[base + k];
        if (t < best) { best = t; slot = base + k; }
      }
      if (slot < 0) return -1;
      clearSlot(ctx, i, slot);
    }
    st.def[slot] = def.index; st.src[slot] = source;
    st.team[slot] = w.alive(source) ? f.team[w.idx(source)] : f.team[i]; st.ticks[slot] = ticks; st.timer[slot] = def.every;
    st.stacks[slot] = 1; st.value[slot] = value; st.rank[slot] = rank;
    st.shield[slot] = opts && opts.shield !== undefined ? opts.shield : 0;
    st.serial[slot] = st.nextSerial++;
    st.count[i]++;
  }
  if (def.mods.length) f.dirty[i] = 1;
  if (def.flagBits) refreshFlags(ctx, i);
  if (st.src[slot] === source && w.alive(source)) st.team[slot] = f.team[w.idx(source)];
  if (def.onApply) ctx.runFrom(def.onApply, st.src[slot], target, st.rank[slot], st.value[slot], slot);
  return slot;
}

function clearSlot(ctx, i, slot) {
  const st = ctx.status;
  const def = ctx.statusDefs.list[st.def[slot]];
  st.def[slot] = -1;
  st.count[i]--;
  if (def.mods.length) ctx.world.f.dirty[i] = 1;
  if (def.flagBits) refreshFlags(ctx, i);
  return def;
}

// End one instance. reason: 0 expired, 1 broken shield, 2 dispelled or removed.
export function removeSlot(ctx, i, slot, reason) {
  const st = ctx.status;
  const src = st.src[slot], rank = st.rank[slot], value = st.value[slot];
  const def = clearSlot(ctx, i, slot);
  const id = ctx.world.id(i);
  // slot is free now; pass its team through runFrom's last argument instead
  const team = st.team[slot];
  if (reason === 1 && def.onBreak) ctx.runFrom(def.onBreak, src, id, rank, value, -1, team);
  if (reason <= 1 && def.onExpire) ctx.runFrom(def.onExpire, src, id, rank, value, -1, team);
}

export function refreshFlags(ctx, i) {
  const st = ctx.status, list = ctx.statusDefs.list, base = i * SLOTS;
  let bits = 0;
  for (let k = 0; k < SLOTS; k++) { const d = st.def[base + k]; if (d >= 0) bits |= list[d].flagBits; }
  if (ctx.channeling[i]) bits |= FLAG.CHANNELING;
  const f = ctx.world.f;
  const was = f.flags[i];
  f.flags[i] = bits;
  if ((was ^ bits) & FLAG.SLOW_IMMUNE) f.dirty[i] = 1;
}

// Remove statuses. kind: 'basic' removes basic ones, 'strong' removes basic and strong.
// opts: { id } removes only that status (any dispel level); { buffs: true } targets buffs instead of debuffs.
export function dispel(ctx, target, kind = 'basic', opts) {
  const w = ctx.world;
  if (!w.alive(target)) return 0;
  const i = w.idx(target), st = ctx.status, list = ctx.statusDefs.list, base = i * SLOTS;
  const only = opts && opts.id !== undefined ? (typeof opts.id === 'number' ? opts.id : ctx.statusDefs.byId.get(opts.id)) : -1;
  const level = DISPEL[kind] || 1;
  const buffs = !!(opts && opts.buffs);
  let n = 0;
  for (let k = 0; k < SLOTS; k++) {
    const d = st.def[base + k];
    if (d < 0) continue;
    const def = list[d];
    if (only >= 0) { if (d !== only) continue; }
    else if (def.dispel > level || def.debuff === buffs) continue;
    removeSlot(ctx, i, base + k, 2);
    n++;
  }
  return n;
}

export function hasFlag(ctx, id, flag) {
  return ctx.world.alive(id) && (ctx.world.f.flags[ctx.world.idx(id)] & flag) !== 0;
}

export function statusCount(ctx, id, sid) {
  if (!ctx.world.alive(id)) return 0;
  const d = typeof sid === 'number' ? sid : ctx.statusDefs.byId.get(sid);
  const st = ctx.status, base = ctx.world.idx(id) * SLOTS;
  let n = 0;
  for (let k = 0; k < SLOTS; k++) if (st.def[base + k] === d) n++;
  return n;
}

// First instance of a status: { ticks, value, stacks, source, rank, shield } or null. For tests and UI.
export function statusInfo(ctx, id, sid) {
  if (!ctx.world.alive(id)) return null;
  const d = typeof sid === 'number' ? sid : ctx.statusDefs.byId.get(sid);
  const st = ctx.status, base = ctx.world.idx(id) * SLOTS;
  for (let k = 0; k < SLOTS; k++) {
    const s = base + k;
    if (st.def[s] === d) return { ticks: st.ticks[s], value: st.value[s], stacks: st.stacks[s], source: st.src[s], rank: st.rank[s], shield: st.shield[s] };
  }
  return null;
}

// Remove every status, with no expire effects (death).
export function clearStatuses(ctx, i) {
  const st = ctx.status, base = i * SLOTS;
  for (let k = 0; k < SLOTS; k++) if (st.def[base + k] >= 0) clearSlot(ctx, i, base + k);
}

// Sum stat mods of a unit's statuses into flat, pct and mult rows (called by stats.recompute).
function collectMods(ctx, i, flat, pct, mult) {
  const slowImmune = (ctx.world.f.flags[i] & FLAG.SLOW_IMMUNE) !== 0;
  const st = ctx.status, list = ctx.statusDefs.list, base = i * SLOTS;
  for (let k = 0; k < SLOTS; k++) {
    const s = base + k, d = st.def[s];
    if (d < 0) continue;
    const def = list[d];
    const mods = def.mods;
    if (!mods.length) continue;
    const scale = def.stack === STACK.add ? st.stacks[s] : 1;
    for (let m = 0; m < mods.length; m++) {
      const mod = mods[m];
      let v = mod.ref !== 0 ? mod.ref * st.value[s] : (typeof mod.v === 'number' ? mod.v : mod.v[Math.min(st.rank[s], mod.v.length) - 1]);
      // Ignore each slow before combining modifiers so it cannot cancel a speed boost.
      if (slowImmune && mod.s === STAT.speed && v < (mod.kind === 2 ? 1 : 0)) continue;
      if (mod.kind === 0) flat[mod.s] += v * scale;
      else if (mod.kind === 1) pct[mod.s] += v * scale;
      else { for (let r = 0; r < scale; r++) mult[mod.s] *= v; }
    }
  }
}

// Run triggers of one kind (onAttack, onAttacked, onCast, onKill, onDamaged) for a unit's statuses.
export function fireTrigger(ctx, i, trig, other) {
  const st = ctx.status, list = ctx.statusDefs.list, base = i * SLOTS;
  if (st.count[i] === 0) return;
  const id = ctx.world.id(i);
  for (let k = 0; k < SLOTS; k++) {
    const s = base + k, d = st.def[s];
    if (d < 0) continue;
    const def = list[d];
    if (def.endOn & trig.bit) { removeSlot(ctx, i, s, 2); continue; }
    const fx = def[trig.name];
    if (fx) ctx.runFrom(fx, id, other, st.rank[s], st.value[s], s);
  }
}
export const TRIG = Object.freeze({
  onAttack: { name: 'onAttack', bit: 1 }, onAttacked: { name: 'onAttacked', bit: 2 }, onCast: { name: 'onCast', bit: 4 },
  onKill: { name: 'onKill', bit: 8 }, onDamaged: { name: 'onDamaged', bit: 16 },
});

// Durations, periodic effects, upkeep, regen. Called once per tick.
export function stepStatuses(ctx) {
  const w = ctx.world, f = w.f, live = w.live, n = w.count, st = ctx.status, list = ctx.statusDefs.list, dt = ctx.dt;
  for (let k = 0; k < n; k++) {
    const i = live[k];
    if (f.dead[i] || !w.isLive(i)) continue;
    // regen
    if (f.hpRegen[i] !== 0 && f.hp[i] > 0) { f.hp[i] += f.hpRegen[i] * dt; if (f.hp[i] > f.hpMax[i]) f.hp[i] = f.hpMax[i]; }
    if (f.manaRegen[i] !== 0) { f.mana[i] += f.manaRegen[i] * dt; if (f.mana[i] > f.manaMax[i]) f.mana[i] = f.manaMax[i]; }
    if (st.count[i] === 0) continue;
    const base = i * SLOTS;
    for (let s = base; s < base + SLOTS; s++) {
      const d = st.def[s];
      if (d < 0) continue;
      const def = list[d];
      if (def.upkeep > 0) {
        const cost = def.upkeep * dt;
        if (f.mana[i] < cost) { removeSlot(ctx, i, s, 0); continue; }
        f.mana[i] -= cost;
      }
      if (def.every > 0) {
        if (--st.timer[s] <= 0) {
          st.timer[s] = def.every;
          if (def.onTick) ctx.runFrom(def.onTick, st.src[s], w.id(i), st.rank[s], st.value[s], s);
          if (st.def[s] !== d) continue; // the tick removed it
        }
      }
      if (st.ticks[s] > 0 && --st.ticks[s] === 0) removeSlot(ctx, i, s, 0);
      if (f.dead[i]) break;
    }
  }
}
