// game/items.js: weapon and item definitions, rolls, stat chips, grenades. Lane I.
//
// Data: src/data/weapons/<id>.json. The boot code fetches the files in ITEM_FILES and calls
// loadItems(jsons); after that itemDef(id) returns a frozen WeaponDef (see combat.js loadWeapon).
//
//   Plasma Saber     melee, 3-hit combo, crits from behind
//   Thermal Cleaver  melee, one slow heavy blow, crits a staggered target, breaks guards
//   Laser Blaster    hitscan, overheats, crits near overheat
//   Frag Grenade     skill, 1 energy pip, arc + bounce + blast
//   Medkit           2 charges, heals 60% of max HP

import { COMBAT } from '../config.js';
import { ACTOR_FLAG, SCROLL } from '../contracts.js';
import { loadWeapon } from './combat.js';

/** File names (without .json) under src/data/weapons/. */
export const ITEM_FILES = Object.freeze(['plasma_saber', 'thermal_cleaver', 'laser_blaster', 'frag_grenade', 'medkit']);

/** What the hero starts a run with. */
export const STARTING_LOADOUT = Object.freeze({ melee: 'plasma_saber', ranged: 'laser_blaster', skill1: 'frag_grenade', skill2: null, medkit: 'medkit' });

const defs = new Map();

/** Registers weapon JSONs (array, or {id: json}). Returns the id -> def Map. */
export function loadItems(jsons) {
  const arr = Array.isArray(jsons) ? jsons : Object.values(jsons);
  for (const j of arr) defs.set(j.id, loadWeapon(j));
  return defs;
}

/** @returns {object} the frozen def, or throws when the id was never loaded */
export function itemDef(id) {
  const d = defs.get(id);
  if (!d) throw new Error(`itemDef: "${id}" is not loaded (call loadItems first)`);
  return d;
}

export function hasItem(id) { return defs.has(id); }

const POOL = { weapon: ['plasma_saber', 'thermal_cleaver', 'laser_blaster'], skill: ['frag_grenade'] };
const AFFIXES = Object.freeze(['none', 'none', 'keen', 'heavy', 'swift']);   // keen: +crit mul, heavy: +breach, swift: cosmetic for now
const COLOUR = { plasma_saber: SCROLL.RED, thermal_cleaver: SCROLL.RED, laser_blaster: SCROLL.PURPLE, frag_grenade: SCROLL.GREEN };

/**
 * Rolls a drop. Not a hot path (allocates the instance).
 * @param {object} stream rng stream (core/rng.js): int(n), float()
 * @param {number} biomeDepth 0 for the first biome
 * @param {'weapon'|'skill'} kind
 * @returns {{id:string, kind:string, level:number, damageMul:number, affix:string, colour:number, name:string}}
 */
export function rollItem(stream, biomeDepth, kind) {
  const pool = (POOL[kind] || POOL.weapon).filter((id) => defs.size === 0 || defs.has(id));
  const id = pool[stream.int(pool.length)];
  const level = 1 + (biomeDepth | 0) + (stream.float() < 0.25 ? 1 : 0);
  const affix = AFFIXES[stream.int(AFFIXES.length)];
  const damageMul = Math.pow(1.12, level - 1) * (affix === 'keen' ? 1.05 : 1);
  const d = defs.get(id);
  return { id, kind, level, damageMul, affix, colour: COLOUR[id] ?? SCROLL.RED, name: d ? d.name : id };
}

/**
 * A stat chip (scroll): +25% max HP (the gain is also healed) and x1.15 damage for weapons of
 * that colour. player.chips[colour] counts them; player.damageMulFor(colour) reads it.
 */
export function applyScroll(player, colour) {
  if (colour < 0 || colour > 2) return;
  player.chips[colour]++;
  const add = Math.round(COMBAT.playerHp * COMBAT.chipHpBonus);
  player.maxHp += add;
  player.hp = Math.min(player.maxHp, player.hp + add);
  if (player.refreshDamage) player.refreshDamage();
}

/** Damage multiplier from chips for an item instance or id. */
export function chipDamageMul(player, itemId) {
  const colour = COLOUR[itemId] ?? SCROLL.RED;
  return Math.pow(COMBAT.chipDamageMul, player.chips[colour] || 0);
}

// ---------------------------------------------------------------------------
// Grenades: a few thrown actors with a fuse. One store for every thrower.
// ---------------------------------------------------------------------------

const MAX_GRENADES = 8;

/**
 * @param {object} actors physics/actor.js
 * @param {object} combat game/combat.js
 * @param {object} bus
 * @param {{vfx?:object, feel?:object}} [opts]
 */
export function createGrenades(actors, combat, bus, opts) {
  const o = opts || {};
  const actor = new Int32Array(MAX_GRENADES).fill(-1), fuse = new Int16Array(MAX_GRENADES), owner = new Int32Array(MAX_GRENADES), teamOf = new Uint8Array(MAX_GRENADES);
  const defOf = new Array(MAX_GRENADES).fill(null);
  const g = {
    actor, fuse,
    get count() { let n = 0; for (let i = 0; i < MAX_GRENADES; i++) if (actor[i] >= 0) n++; return n; },

    /** Throws one from (x, y) in direction dirX. Returns the slot or -1. */
    throw(def, ownerId, team, x, y, dirX, carryVx) {
      for (let i = 0; i < MAX_GRENADES; i++) {
        if (actor[i] >= 0) continue;
        const s = def.size || 4;
        const a = actors.spawn(x - s / 2, y - s / 2, s, s, ACTOR_FLAG.GRAVITY | ACTOR_FLAG.COLLIDE_TILES | ACTOR_FLAG.ONEWAY);
        if (a < 0) return -1;
        actors.vx[a] = dirX * def.throwVx + (carryVx || 0) * 0.5; actors.vy[a] = def.throwVy;
        actor[i] = a; fuse[i] = def.fuseTicks; owner[i] = ownerId; teamOf[i] = team; defOf[i] = def;
        return i;
      }
      return -1;
    },

    /** Once per tick. dt 0 freezes them. */
    update(dt, tiles) {
      if (dt <= 0) return;
      for (let i = 0; i < MAX_GRENADES; i++) {
        const a = actor[i];
        if (a < 0) continue;
        const def = defOf[i];
        const vx0 = actors.vx[a], vy0 = actors.vy[a];
        const hit = actors.integrate(a, dt, def.gravity, 600, tiles, null);
        if (hit & 1) actors.vx[a] = -vx0 * def.bounce;
        if (hit & 2) { actors.vy[a] = Math.abs(vy0) > 60 ? -vy0 * def.bounce : 0; actors.vx[a] *= 0.7; }
        const x = actors.x[a] + actors.w[a] / 2, y = actors.y[a] + actors.h[a] / 2;
        // touching an enemy sets it off
        let boom = --fuse[i] <= 0;
        if (!boom && combat.nearest(x, y, 8, 14, teamOf[i]) >= 0) boom = true;
        if (boom) {
          actors.kill(a); actor[i] = -1;
          combat.explosion(x, y, def.radius, def.attacks[0], teamOf[i], owner[i]);
          if (o.vfx && o.vfx.explosion) o.vfx.explosion(x, y, def.radius);
          if (o.feel) o.feel.sound('explosion', x, y, 1);
        }
      }
    },

    /** World centre of grenade `i` for drawing: out[0] = x, out[1] = y. False when the slot is empty. */
    pos(i, out) {
      const a = actor[i];
      if (a < 0) return false;
      out[0] = actors.x[a] + actors.w[a] / 2; out[1] = actors.y[a] + actors.h[a] / 2;
      return true;
    },

    clear() { for (let i = 0; i < MAX_GRENADES; i++) if (actor[i] >= 0) { actors.kill(actor[i]); actor[i] = -1; } },
  };
  return g;
}

export { MAX_GRENADES };
