// ui/iteminfo.js: lane ITEMS2. What a preview card says about an item: its type (a glyph and a word), at most
// one short line and three numbers per slot (melee: damage, speed, reach; ranged: damage, speed, venting;
// skill: damage, energy cost, cooldown).
//
//   typeOf(id) -> { key, word, rgb, glyph }      LINES[id] (30 characters at most)
//   cardStats(def) -> { dmg, spd, cd, reach, cost }   numbers read off the weapon data:
//       dmg    one hit (a combo: the average hit, with what defines the weapon: the far-tip crit, the quake, the
//              bleed), one shot (all its pellets) or one cast on one enemy that stays in it
//       spd    melee and ranged: hits or shots a second
//       cd     seconds: a skill's cooldown, a gun's or shield's overheat lockout
//       reach  melee: px the furthest plain hit reaches.   cost  skill: energy pips
//   STAT_MAX the value that fills each bar

import { ITEM_INFO } from '../game/items.js';

/** 7 x 7 category glyphs, '#' = ink. */
const GLYPHS = {
  BLADE: ['.....##', '....###', '...###.', '#.###..', '.###...', '.##....', '#..#...'],
  HEAVY: ['..#####', '.######', '.######', '..###..', '..##...', '.##....', '##.....'],
  STUN: ['....##.', '...##..', '..##...', '.#####.', '...##..', '..##...', '.##....'],
  SPEAR: ['.....##', '.....##', '....#..', '...#...', '..#....', '.#.....', '#......'],
  HAMMER: ['.#####.', '#######', '#######', '...#...', '...#...', '...#...', '..###..'],
  TWIN: ['#.....#', '##...##', '.##.##.', '..###..', '..###..', '.#...#.', '#.....#'],
  WHIP: ['.####..', '#....#.', '#.##.#.', '#.#..#.', '#..##..', '.#....#', '..####.'],
  GUN: ['.......', '######.', '#######', '###....', '.##....', '.##....', '.......'],
  BOW: ['##.....', '#.##...', '#...#..', '#######', '#...#..', '#.##...', '##.....'],
  THROWN: ['...#...', '.#.#.#.', '..###..', '###.###', '..###..', '.#.#.#.', '...#...'],
  FLAME: ['...#...', '..##...', '..###.#', '.######', '###.###', '##...##', '.#####.'],
  LAUNCHER: ['....###', '...####', '..###.#', '.###...', '###....', '##.....', '#......'],
  SHIELD: ['#######', '#.....#', '#.###.#', '#.###.#', '.#.#.#.', '..#.#..', '...#...'],
  HOOK: ['#...#..', '#...#..', '#...#..', '#...#..', '##.##..', '.###.##', '.....##'],
  BOMB: ['.....#.', '....#..', '..###..', '.#####.', '#######', '.#####.', '..###..'],
  TRAP: ['#.....#', '##.#.##', '#.#.#.#', '#.....#', '#.#.#.#', '#######', '.#####.'],
  TURRET: ['.......', '.####..', '.######', '.####..', '..##...', '.#..#..', '#....#.'],
  POWER: ['...#...', '#..#..#', '.#####.', '..###..', '.#####.', '#..#..#', '...#...'],
  FIELD: ['..###..', '.#...#.', '#..#..#', '#..##.#', '#.....#', '#######', '.......'],
  DECOY: ['.##....', '.##....', '###..#.', '.#..#.#', '.#...#.', '#.#.#.#', '#.#..#.'],
  ORBIT: ['..###..', '.#...#.', '##....#', '##.#..#', '#....##', '.#...##', '..###..'],
  TETHER: ['##.....', '##.....', '..#....', '...##..', '....#..', '.....##', '.....##'],
  SUPPORT: ['..###..', '..#.#..', '###.###', '#.....#', '###.###', '..#.#..', '..###..'],
};

const T = (key, rgb) => Object.freeze({ key, word: key, rgb, glyph: GLYPHS[key] });
export const TYPES = Object.freeze({
  BLADE: T('BLADE', 0xff9a4a), HEAVY: T('HEAVY', 0xff7a1a), STUN: T('STUN', 0x3dff8a), SPEAR: T('SPEAR', 0x6fe6ff), HAMMER: T('HAMMER', 0xffb45a),
  TWIN: T('TWIN', 0xff6fdd), WHIP: T('WHIP', 0x7dffb0), GUN: T('GUN', 0x6fe6ff), BOW: T('BOW', 0x9dff9d), THROWN: T('THROWN', 0xff6fdd),
  FLAME: T('FLAME', 0xff7a1a), LAUNCHER: T('LAUNCHER', 0x6fb4ff), SHIELD: T('SHIELD', 0x8fd0ff), HOOK: T('HOOK', 0x6fb4ff),
  BOMB: T('BOMB', 0xffb45a), TRAP: T('TRAP', 0xffd75a), TURRET: T('TURRET', 0x35d6e8), POWER: T('POWER', 0xc890ff), FIELD: T('FIELD', 0x6fb4ff),
  DECOY: T('DECOY', 0x6fe6ff), ORBIT: T('ORBIT', 0xff6fdd), TETHER: T('TETHER', 0x6fb4ff), SUPPORT: T('SUPPORT', 0x3dff8a),
});

/** The armory's order. */
export const TYPE_ORDER = Object.freeze(['BLADE', 'HEAVY', 'STUN', 'SPEAR', 'HAMMER', 'TWIN', 'WHIP', 'SHIELD', 'HOOK', 'GUN', 'BOW', 'THROWN', 'FLAME', 'LAUNCHER', 'BOMB', 'TRAP', 'TURRET', 'ORBIT', 'TETHER', 'DECOY', 'FIELD', 'SUPPORT', 'POWER']);

const ITEM = {
  plasma_saber: ['BLADE', 'THREE CUTS. BACKSTABS CRIT'],
  mono_katana: ['BLADE', 'LONG CUTS, THEN A LUNGE'],
  thermal_cleaver: ['HEAVY', 'ONE HUGE BLOW. BREAKS GUARDS'],
  shock_baton: ['STUN', 'EVERY HIT STUNS'],
  longshore_pike: ['SPEAR', 'POKE FAR. THE TIP CRITS'],
  piledriver: ['HAMMER', 'THE FLOOR QUAKES BOTH WAYS'],
  twin_fangs: ['TWIN', 'FIVE QUICK CUTS. BLEEDS'],
  cable_whip: ['WHIP', 'LASH FAR. THE TIP YANKS'],
  mirror_guard: ['SHIELD', 'TAP: PARRY. HOLD, HIT: FLASH'],
  ram_bulwark: ['SHIELD', 'HOLD: BLOCK. THEN HIT: RAM'],
  mag_hook: ['HOOK', 'DRAGS ENEMIES TO YOU'],
  laser_blaster: ['GUN', 'BEAM. OVERHEATS'],
  scatter_gun: ['GUN', 'FIVE PELLETS UP CLOSE'],
  rail_driver: ['GUN', 'PIERCES EVERYTHING IN LINE'],
  filament_bow: ['BOW', 'ARROW ARCS, PIERCES ONE'],
  frost_bow: ['BOW', 'ARROWS FREEZE'],
  bolt_caster: ['BOW', 'STICKS, THEN EXPLODES'],
  ripper_disc: ['THROWN', 'OUT AND BACK. BLEEDS'],
  razor_fan: ['THROWN', 'THREE BLADES THAT BLEED'],
  pyre_hose: ['FLAME', 'FLAMES THAT KEEP BURNING'],
  flame_wave: ['FLAME', 'FIRE RUNS ALONG THE FLOOR'],
  tumbler: ['LAUNCHER', 'LOBBED SHELL BOUNCES'],
  arc_lash: ['WHIP', 'SHOCK CRACK THAT CHAINS'],
  frag_grenade: ['BOMB', 'LOBBED BLAST'],
  cryo_mine: ['TRAP', 'MINE THAT FREEZES'],
  jaw_trap: ['TRAP', 'SNAPS SHUT AND HOLDS'],
  sentry_drone: ['TURRET', 'A GUN THAT FOLLOWS YOU'],
  bulwark_turret: ['TURRET', 'A GUN LEFT ON THE FLOOR'],
  hardlight_aegis: ['SHIELD', 'PANE THAT BLOCKS THE FRONT'],
  orbit_blades: ['ORBIT', 'CIRCLE YOU, EAT BULLETS'],
  shock_tether: ['TETHER', 'LIVE WIRE. CROSSERS FRY'],
  holo_decoy: ['DECOY', 'THEY ATTACK YOUR COPY'],
  gravity_well: ['FIELD', 'SUCKS THEM IN, THEN BURSTS'],
  stasis_field: ['FIELD', 'ENEMIES AND SHOTS CRAWL'],
  siphon_pylon: ['SUPPORT', 'DRAINS FOES, HEALS YOU'],
  emp_pulse: ['POWER', 'RING THAT STUNS'],
  phase_blink: ['POWER', 'JUMP THROUGH, CUTTING'],
};

export const LINES = Object.freeze(Object.fromEntries(Object.entries(ITEM).map(([id, v]) => [id, v[1]])));
export function typeOf(id) { const v = ITEM[id]; return v ? TYPES[v[0]] : TYPES.POWER; }
export function nameOf(id) { return String(id).replace(/_/g, ' ').toUpperCase(); }
/** Every item with a card, in armory order (by type, then as listed). */
export function armoryIds() {
  const ids = Object.keys(ITEM).filter((id) => ITEM_INFO[id]);
  return ids.sort((a, b) => TYPE_ORDER.indexOf(ITEM[a][0]) - TYPE_ORDER.indexOf(ITEM[b][0]));
}

/** Damage of one 90 tick bleed (game/arsenal.js), measured in the harness. */
const BLEED = 18;

/** What one cast of a skill does to one enemy that stays in it (damage). */
function skillDamage(d) {
  const a = d.attacks && d.attacks[0] ? d.attacks[0].damage : 0;
  switch (d.type) {
    case 'thrown': case 'emp': case 'mine': case 'aegis': case 'decoy': return a;
    case 'blink': return a;
    case 'drone': return Math.round(a * Math.floor((d.lifeTime || 10) / (d.fireEvery || 0.5)));
    case 'turret': return Math.round(a * Math.floor((d.lifeTime || 10) / (d.fireEvery || 0.5)));
    case 'wave': return a + Math.floor((d.burnTicks || 0) / 20) * (d.burnDamage || 0);
    case 'fan': return a * (d.count || 3);
    case 'jaws': return a + BLEED;
    case 'well': return Math.round(a * Math.floor(d.lifeTime * 60 / d.tickEvery) + d.json.blast.damage);
    case 'orbit': return a * Math.floor(d.lifeTime * 60 / d.every);
    case 'tether': return a * Math.floor(d.lifeTime * 60 / d.tickEvery);
    case 'siphon': return a * Math.floor(d.lifeTime * 60 / d.every);
    case 'stasis': return 0;
    default: return a;
  }
}

export const STAT_MAX = Object.freeze({ dmg: [70, 170], spd: [6, 12], cd: [4, 15], reach: [100, 100], cost: [3, 3] });   // [weapons, skills]

export function cardStats(def) {
  const info = ITEM_INFO[def.id];
  const a = def.attacks || [];
  if (info.slot === 'melee') {
    let dmg = 0, ticks = 0, reach = 0;
    for (const h of a) { dmg += h.damage; ticks += h.startup + h.active + h.recovery; for (const b of h.boxes || []) reach = Math.max(reach, b.x + b.w); }
    let hit = dmg / a.length;
    // what the weapon is for counts: a tip that crits by spacing, a bleed every few hits, the floor quake
    if (def.crit && def.crit.rule === 'far') hit *= def.crit.mul;
    if (def.bleedEvery) hit += BLEED / def.bleedEvery;
    if (def.quake) { hit += def.quake.damage; reach = Math.max(reach, 14 + def.quakeRadius); }
    return { dmg: Math.round(hit), spd: Math.round(a.length * 600 / ticks) / 10, cd: Math.round(ticks / a.length / 6) / 10, reach: Math.round(reach), cost: 0 };
  }
  if (info.slot === 'ranged') {
    const h = a[0];
    if (def.type === 'shield') {
      const c = def.counter.damage + h.damage;
      return { dmg: c, spd: Math.round(600 / (def.shield.parryTicks + 14)) / 10, cd: Math.round((def.coolDelay + 1 / def.overheatCoolRate) * 10) / 10, reach: 0, cost: 0 };
    }
    let dmg = h.damage * (def.pellets || 1);
    if (def.shot && def.shot.kind === 'puff') dmg = h.damage * (def.shot.count || 6);
    if (def.blast) dmg += def.blast.damage;
    const ticks = Math.max(10, h.startup + h.recovery);
    return { dmg: Math.round(dmg), spd: Math.round(600 / ticks) / 10, cd: Math.round((def.coolDelay + 1 / (def.overheatCoolRate || 0.6)) * 10) / 10, reach: 0, cost: 0 };
  }
  const cd = def.cooldown || 1;
  return { dmg: Math.round(skillDamage({ ...def, json: def })), spd: 0, cd, reach: 0, cost: def.energyCost || 1 };
}
