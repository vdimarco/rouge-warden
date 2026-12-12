// Stats in stages: (base + flat) * (1 + sum pct / 100) * product of mults, rebuilt only for dirty units.
// Armor per BIBLE 4: damage * 15 / (15 + armor). Magic resist (mres) is 0.15 unless the kind says otherwise.
// Source: Robert Nystrom, "Game Programming Patterns" (Dirty Flag).
import { FLAG } from './world.js';

export const STATS = Object.freeze([
  'hpMax', 'manaMax', 'hpRegen', 'manaRegen', 'armor', 'mres', 'damage', 'atkInterval', 'atkSpeed', 'range',
  'speed', 'turnRate', 'vision', 'spellAmp', 'lifesteal', 'reflect', 'statusResist', 'dmgTaken', 'dmgDealt', 'miss',
]);
export const NS = STATS.length;
export const STAT = Object.freeze(Object.fromEntries(STATS.map((s, i) => [s, i])));
// Defaults for a new unit's base row.
const DEFAULT = new Float64Array(NS);
DEFAULT[STAT.mres] = 0.15;
DEFAULT[STAT.atkInterval] = 1;
DEFAULT[STAT.dmgTaken] = 1;
DEFAULT[STAT.dmgDealt] = 1;
// Bits of world field hitMods: which damage modifiers of a unit are not neutral. combat.js reads
// these bits (whole numbers) instead of the float stats on every hit.
export const HIT = Object.freeze({ DEALT: 1, TAKEN: 2, LEECH: 4, REFLECT: 8, ARMOR: 16 });
const S_ATKSPEED = STAT.atkSpeed, S_INTERVAL = STAT.atkInterval, S_SPEED = STAT.speed;

export function armorMult(a) {
  if (a >= 0) return 15 / (15 + a);
  return 2 - 15 / (15 - a); // negative armor: more damage, never twice
}

export function createStatStore(cap) {
  return {
    base: new Float64Array(cap * NS),
    flat: new Float64Array(NS),
    pct: new Float64Array(NS),
    mult: new Float64Array(NS),
  };
}

export function resetBase(ctx, i) {
  ctx.stats.base.set(DEFAULT, i * NS);
}

export function setBase(ctx, id, stat, v) {
  const i = ctx.world.idx(id);
  const s = typeof stat === 'number' ? stat : STAT[stat];
  if (s === undefined) throw new Error('unknown stat ' + stat);
  ctx.stats.base[i * NS + s] = v;
  ctx.world.f.dirty[i] = 1;
}

export function getBase(ctx, id, stat) {
  return ctx.stats.base[ctx.world.idx(id) * NS + STAT[stat]];
}

// Rebuild one unit's final stats from its base row and its statuses' mods.
export function recompute(ctx, i) {
  const { base, flat, pct, mult } = ctx.stats;
  const f = ctx.world.f;
  flat.fill(0); pct.fill(0); mult.fill(1);
  ctx.status.collectMods(ctx, i, flat, pct, mult);
  const o = i * NS;
  const slowImmune = (f.flags[i] & FLAG.SLOW_IMMUNE) !== 0;
  if (slowImmune && pct[S_SPEED] < 0) pct[S_SPEED] = 0;
  const oldMax = f.hpMax[i], oldMana = f.manaMax[i];
  for (let s = 0; s < NS; s++) {
    let v = (base[o + s] + flat[s]) * (1 + pct[s] / 100) * mult[s];
    if (slowImmune && s === S_SPEED && mult[s] < 1) v = (base[o + s] + flat[s]) * (1 + pct[s] / 100);
    write(f, s, i, v < 0 && s !== STAT.armor ? 0 : v);
  }
  // attack speed shortens the interval
  f.atkInterval[i] = (base[o + S_INTERVAL] + flat[S_INTERVAL]) * mult[S_INTERVAL] / (1 + (base[o + S_ATKSPEED] + flat[S_ATKSPEED]) * (1 + pct[S_ATKSPEED] / 100) / 100);
  // Cached here so the attack and damage code reads few floats (code that V8 has not optimized yet
  // makes a heap number for each float it reads): an attack every round(interval * 30) ticks, the hit
  // at 35% of it (BIBLE 4), the armor factor, and the hitMods bits. These fields are written by this
  // function only, like the final stats.
  f.atkTicks[i] = Math.round(f.atkInterval[i] * 30);
  f.windTicks[i] = Math.ceil(f.atkInterval[i] * 30 * 0.35 - 1e-9);
  f.armorMul[i] = armorMult(f.armor[i]);
  f.hitMods[i] = (f.dmgDealt[i] !== 1 ? HIT.DEALT : 0) | (f.dmgTaken[i] !== 1 ? HIT.TAKEN : 0) |
    (f.lifesteal[i] > 0 ? HIT.LEECH : 0) | (f.reflect[i] > 0 ? HIT.REFLECT : 0) | (f.armorMul[i] !== 1 ? HIT.ARMOR : 0);
  // keep current HP and mana; a higher max adds the difference
  if (f.hpMax[i] > oldMax && oldMax > 0) f.hp[i] += f.hpMax[i] - oldMax;
  if (f.manaMax[i] > oldMana && oldMana > 0) f.mana[i] += f.manaMax[i] - oldMana;
  if (f.hp[i] > f.hpMax[i]) f.hp[i] = f.hpMax[i];
  if (f.mana[i] > f.manaMax[i]) f.mana[i] = f.manaMax[i];
  f.dirty[i] = 0;
}

function write(f, s, i, v) {
  switch (s) {
    case 0: f.hpMax[i] = v; break;
    case 1: f.manaMax[i] = v; break;
    case 2: f.hpRegen[i] = v; break;
    case 3: f.manaRegen[i] = v; break;
    case 4: f.armor[i] = v; break;
    case 5: f.mres[i] = v > 1 ? 1 : v; break;
    case 6: f.damage[i] = v; break;
    case 7: break; // interval written after the loop
    case 8: break; // attack speed has no field of its own
    case 9: f.range[i] = v; break;
    case 10: f.speed[i] = v; break;
    case 11: f.turnRate[i] = v; break;
    case 12: f.vision[i] = v; break;
    case 13: f.spellAmp[i] = v; break;
    case 14: f.lifesteal[i] = v; break;
    case 15: f.reflect[i] = v; break;
    case 16: f.statusResist[i] = v > 1 ? 1 : v; break;
    case 17: f.dmgTaken[i] = v; break;
    case 18: f.dmgDealt[i] = v; break;
    case 19: f.miss[i] = v > 100 ? 100 : v; break;
  }
}

// Recompute every dirty unit, in index order.
export function stepStats(ctx) {
  const w = ctx.world, f = w.f, live = w.live, n = w.count;
  for (let k = 0; k < n; k++) { const i = live[k]; if (f.dirty[i]) recompute(ctx, i); }
}
