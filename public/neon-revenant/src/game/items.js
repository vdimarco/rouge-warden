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
export const ITEM_FILES = Object.freeze([
  'plasma_saber', 'thermal_cleaver', 'laser_blaster', 'frag_grenade', 'medkit',
  // Lane LOOT: two melee, two ranged, five skills.
  'mono_katana', 'shock_baton', 'scatter_gun', 'rail_driver',
  'emp_pulse', 'sentry_drone', 'phase_blink', 'cryo_mine', 'flame_wave',
  // Lane ARSENAL: seven ranged weapons with travelling shots (game/arsenal.js), three skills.
  'filament_bow', 'frost_bow', 'ripper_disc', 'bolt_caster', 'pyre_hose', 'tumbler', 'arc_lash',
  'bulwark_turret', 'hardlight_aegis', 'razor_fan',
  // Lane ITEMS2: four melee classes, two parry shields, a hook (game/gear.js), seven skills.
  'longshore_pike', 'piledriver', 'twin_fangs', 'cable_whip', 'mirror_guard', 'ram_bulwark', 'mag_hook',
  'jaw_trap', 'gravity_well', 'holo_decoy', 'orbit_blades', 'shock_tether', 'stasis_field', 'siphon_pylon',
]);

/** What the hero starts a run with. */
export const STARTING_LOADOUT = Object.freeze({ melee: 'plasma_saber', ranged: 'laser_blaster', skill1: 'frag_grenade', skill2: null, medkit: 'medkit' });

/**
 * Lane LOOT: what the UI needs to show an item without reading its JSON. slot: 'melee' | 'ranged' | 'skill'.
 * icon: ui/icons.js ICON name. ramp: palette ramp of its glow (floor pod, trail, beam). tag: three words or less.
 * stats: the compare bars, 0..5 each: [damage, speed, reach] for weapons, [power, cost (5 = cheap), cooldown (5 = short)] for skills.
 */
export const ITEM_INFO = Object.freeze({
  plasma_saber: { slot: 'melee', icon: 'SABER', ramp: 'flame', tag: 'COMBO, BACKSTAB', stats: [3, 3, 2] },
  thermal_cleaver: { slot: 'melee', icon: 'CLEAVER', ramp: 'flame', tag: 'SLOW GUARD BREAK', stats: [5, 1, 2] },
  mono_katana: { slot: 'melee', icon: 'KATANA', ramp: 'neon_cyan', tag: 'FAST, LONG REACH', stats: [2, 5, 4] },
  shock_baton: { slot: 'melee', icon: 'BATON', ramp: 'neon_green', tag: 'EVERY HIT STUNS', stats: [2, 4, 1] },
  laser_blaster: { slot: 'ranged', icon: 'BLASTER', ramp: 'neon_cyan', tag: 'HITSCAN BEAM', stats: [2, 4, 4] },
  scatter_gun: { slot: 'ranged', icon: 'SCATTER', ramp: 'neon_magenta', tag: '5 PELLETS, SHOVE', stats: [4, 3, 1] },
  rail_driver: { slot: 'ranged', icon: 'RAIL', ramp: 'hud_blue', tag: 'PIERCES ALL', stats: [5, 1, 5] },
  frag_grenade: { slot: 'skill', icon: 'GRENADE', ramp: 'flame', tag: 'ARC, BLAST', stats: [4, 4, 4] },
  emp_pulse: { slot: 'skill', icon: 'EMP', ramp: 'hud_blue', tag: 'RING STUN', stats: [2, 4, 3] },
  sentry_drone: { slot: 'skill', icon: 'DRONE', ramp: 'neon_green', tag: 'ALLY GUN', stats: [3, 2, 1] },
  phase_blink: { slot: 'skill', icon: 'BLINK', ramp: 'neon_magenta', tag: 'TELEPORT CUT', stats: [2, 4, 5] },
  cryo_mine: { slot: 'skill', icon: 'MINE', ramp: 'neon_cyan', tag: 'FREEZE TRAP', stats: [3, 4, 4] },
  flame_wave: { slot: 'skill', icon: 'WAVE', ramp: 'flame', tag: 'FIRE WALL, BURN', stats: [4, 2, 3] },
  // Lane ARSENAL. weight: how often the item comes up in a roll against the others of its slot (default 1).
  filament_bow: { slot: 'ranged', icon: 'BOW', ramp: 'neon_green', tag: 'ARC ARROW, PIERCE', stats: [3, 3, 5], weight: 4 },
  frost_bow: { slot: 'ranged', icon: 'FROSTBOW', ramp: 'neon_cyan', tag: 'ARROWS FREEZE', stats: [2, 3, 4], weight: 4 },
  ripper_disc: { slot: 'ranged', icon: 'DISC', ramp: 'neon_magenta', tag: 'RETURNS, BLEEDS', stats: [3, 3, 3], weight: 4 },
  bolt_caster: { slot: 'ranged', icon: 'XBOW', ramp: 'flame', tag: 'STICKY BLAST', stats: [4, 2, 4], weight: 4 },
  pyre_hose: { slot: 'ranged', icon: 'HOSE', ramp: 'flame', tag: 'FLAME STREAM', stats: [3, 5, 1], weight: 4 },
  tumbler: { slot: 'ranged', icon: 'LAUNCHER', ramp: 'hud_blue', tag: 'BOUNCING SHELL', stats: [5, 1, 3], weight: 4 },
  arc_lash: { slot: 'ranged', icon: 'LASH', ramp: 'neon_purple', tag: 'WHIP, CHAINS', stats: [3, 4, 2], weight: 4 },
  bulwark_turret: { slot: 'skill', icon: 'TURRET', ramp: 'neon_cyan', tag: 'DEPLOY GUN', stats: [3, 2, 2], weight: 4 },
  hardlight_aegis: { slot: 'skill', icon: 'AEGIS', ramp: 'hud_blue', tag: 'FRONT SHIELD', stats: [1, 4, 3], weight: 4 },
  razor_fan: { slot: 'skill', icon: 'FAN', ramp: 'neon_magenta', tag: '3 BLADES, BLEED', stats: [3, 4, 4], weight: 4 },
  // Lane ITEMS2.
  longshore_pike: { slot: 'melee', icon: 'PIKE', ramp: 'neon_cyan', tag: 'LONG THRUSTS', stats: [3, 3, 5], weight: 3 },
  piledriver: { slot: 'melee', icon: 'MAUL', ramp: 'flame', tag: 'GROUND QUAKE', stats: [5, 1, 4], weight: 3 },
  twin_fangs: { slot: 'melee', icon: 'FANGS', ramp: 'neon_magenta', tag: 'FIVE FAST CUTS', stats: [3, 5, 1], weight: 3 },
  cable_whip: { slot: 'melee', icon: 'WHIP', ramp: 'neon_green', tag: 'TIP CRITS', stats: [3, 3, 5], weight: 3 },
  mirror_guard: { slot: 'ranged', icon: 'MIRROR', ramp: 'neon_cyan', tag: 'PARRY, REFLECT', stats: [2, 4, 1], weight: 4 },
  ram_bulwark: { slot: 'ranged', icon: 'RAM', ramp: 'flame', tag: 'BLOCK, CHARGE', stats: [3, 2, 1], weight: 4 },
  mag_hook: { slot: 'ranged', icon: 'HOOK', ramp: 'hud_blue', tag: 'DRAGS ENEMIES IN', stats: [2, 3, 5], weight: 4 },
  jaw_trap: { slot: 'skill', icon: 'JAWS', ramp: 'flame', tag: 'TRAP, ROOTS', stats: [4, 4, 4], weight: 2 },
  gravity_well: { slot: 'skill', icon: 'WELL', ramp: 'neon_purple', tag: 'PULLS, COLLAPSES', stats: [3, 2, 2], weight: 2 },
  holo_decoy: { slot: 'skill', icon: 'DECOY', ramp: 'neon_cyan', tag: 'FOOLS ENEMIES', stats: [2, 4, 2], weight: 2 },
  orbit_blades: { slot: 'skill', icon: 'ORBIT', ramp: 'neon_magenta', tag: 'SPINNING GUARD', stats: [3, 4, 2], weight: 2 },
  shock_tether: { slot: 'skill', icon: 'TETHER', ramp: 'hud_blue', tag: 'LIVE LINK', stats: [3, 3, 3], weight: 2 },
  stasis_field: { slot: 'skill', icon: 'STASIS', ramp: 'hud_blue', tag: 'SLOWS TIME', stats: [0, 3, 1], weight: 2 },
  siphon_pylon: { slot: 'skill', icon: 'SIPHON', ramp: 'neon_green', tag: 'DRAINS, HEALS', stats: [2, 2, 1], weight: 2 },
});

/** Items that can drop or be sold, by slot (lane LOOT). */
export const LOOT_POOL = Object.freeze({
  melee: Object.freeze(['plasma_saber', 'thermal_cleaver', 'mono_katana', 'shock_baton', 'longshore_pike', 'piledriver', 'twin_fangs', 'cable_whip']),
  ranged: Object.freeze(['laser_blaster', 'scatter_gun', 'rail_driver', 'filament_bow', 'frost_bow', 'ripper_disc', 'bolt_caster', 'pyre_hose', 'tumbler', 'arc_lash', 'mirror_guard', 'ram_bulwark', 'mag_hook']),
  skill: Object.freeze(['frag_grenade', 'emp_pulse', 'sentry_drone', 'phase_blink', 'cryo_mine', 'flame_wave', 'bulwark_turret', 'hardlight_aegis', 'razor_fan', 'jaw_trap', 'gravity_well', 'holo_decoy', 'orbit_blades', 'shock_tether', 'stasis_field', 'siphon_pylon']),
});

/**
 * Lane ARSENAL: a weighted pick from `pool` by an unsigned hash (deterministic). ITEM_INFO weight, default 1.
 * @param {string[]} pool @param {number} h unsigned 32-bit
 */
export function weightedPick(pool, h) {
  let total = 0;
  for (const id of pool) total += (ITEM_INFO[id] && ITEM_INFO[id].weight) || 1;
  let r = (h >>> 0) % total;
  for (const id of pool) { r -= (ITEM_INFO[id] && ITEM_INFO[id].weight) || 1; if (r < 0) return id; }
  return pool[pool.length - 1];
}

/**
 * Lane ARSENAL: extra attacks of an item, loaded like its main ones: 'charged' (the charged melee strike or
 * charged shot), 'blast' (a bolt or shell going off), 'chargedBlast', 'chain', 'pool', 'bash'. Null when the
 * item has none. Built by loadItems, so nothing is made in a hot path.
 */
const extraAttacks = new Map();
const EXTRA_KEYS = ['charged', 'blast', 'chargedBlast', 'chain', 'pool', 'bash',
  'quake', 'chargedQuake', 'flurry', 'arc', 'boss', 'counter'];   // lane ITEMS2
export function itemAttack(id, key) {
  const e = extraAttacks.get(id);
  return e && e[key] ? e[key] : null;
}
/** Wave 1B: extra attack records by what made them: a full charge, or a shield's counter after a parry. */
const CHARGED_KEYS = Object.freeze(['charged', 'chargedBlast', 'chargedQuake']);
const chargedRecs = new Set(), counterRecs = new Set();
/** Wave 1B (boss break bar): 'charged' for a record a full charge made, 'counter' for a parry's counter, else ''. */
export function attackOrigin(rec) {
  return !rec ? '' : chargedRecs.has(rec) ? 'charged' : counterRecs.has(rec) ? 'counter' : '';
}

const defs = new Map();

/** Registers weapon JSONs (array, or {id: json}). Returns the id -> def Map. */
export function loadItems(jsons) {
  const arr = Array.isArray(jsons) ? jsons : Object.values(jsons);
  for (const j of arr) {
    defs.set(j.id, loadWeapon(j));
    const extra = {};
    let any = false;
    for (const k of EXTRA_KEYS) {
      const spec = j[k];
      if (!spec || typeof spec.damage !== 'number') continue;
      const a = Object.assign({ anim: 'SKILL', startup: 0, active: 0, recovery: 0 }, spec);
      extra[k] = loadWeapon({ id: j.id, name: j.name, crit: j.crit, critRange: j.critRange, attacks: [a] }).attacks[0];
      if (CHARGED_KEYS.includes(k)) chargedRecs.add(extra[k]); else if (k === 'counter') counterRecs.add(extra[k]);
      any = true;
    }
    if (any) extraAttacks.set(j.id, Object.freeze(extra));
  }
  return defs;
}

/** @returns {object} the frozen def, or throws when the id was never loaded */
export function itemDef(id) {
  const d = defs.get(id);
  if (!d) throw new Error(`itemDef: "${id}" is not loaded (call loadItems first)`);
  return d;
}

export function hasItem(id) { return defs.has(id); }

const POOL = { weapon: LOOT_POOL.melee.concat(LOOT_POOL.ranged), skill: LOOT_POOL.skill };
const AFFIXES = Object.freeze(['none', 'none', 'keen', 'heavy', 'swift']);   // keen: +crit mul, heavy: +breach, swift: cosmetic for now
const COLOUR = {
  plasma_saber: SCROLL.RED, thermal_cleaver: SCROLL.RED, mono_katana: SCROLL.RED, shock_baton: SCROLL.RED,
  laser_blaster: SCROLL.PURPLE, scatter_gun: SCROLL.PURPLE, rail_driver: SCROLL.PURPLE,
  frag_grenade: SCROLL.GREEN, emp_pulse: SCROLL.GREEN, sentry_drone: SCROLL.GREEN, phase_blink: SCROLL.GREEN, cryo_mine: SCROLL.GREEN, flame_wave: SCROLL.GREEN,
  filament_bow: SCROLL.PURPLE, frost_bow: SCROLL.PURPLE, ripper_disc: SCROLL.PURPLE, bolt_caster: SCROLL.PURPLE, pyre_hose: SCROLL.PURPLE, tumbler: SCROLL.PURPLE, arc_lash: SCROLL.PURPLE,
  bulwark_turret: SCROLL.GREEN, hardlight_aegis: SCROLL.GREEN, razor_fan: SCROLL.GREEN,
  longshore_pike: SCROLL.RED, piledriver: SCROLL.RED, twin_fangs: SCROLL.RED, cable_whip: SCROLL.RED,
  mirror_guard: SCROLL.PURPLE, ram_bulwark: SCROLL.PURPLE, mag_hook: SCROLL.PURPLE,
  jaw_trap: SCROLL.GREEN, gravity_well: SCROLL.GREEN, holo_decoy: SCROLL.GREEN, orbit_blades: SCROLL.GREEN, shock_tether: SCROLL.GREEN, stasis_field: SCROLL.GREEN, siphon_pylon: SCROLL.GREEN,
};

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
