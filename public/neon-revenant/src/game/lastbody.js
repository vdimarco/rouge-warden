// game/lastbody.js: your last body (OpenGame Jam twist). Every run is a new body. The body you died in
// last time waits in the next run, in the biome where it fell, carrying what you carried. It fights with
// the weapon it holds. Beat it and it drops that weapon; skip its room and keep your health.
//
//   recordBody(at)                     the record kept in meta when the hero dies (meta.lastBody)
//   normalizeBody(obj)                 a clean record from a save, or null
//   bodyReward(rec)                    the item it drops: the first of melee, ranged, skill the run did not start with
//   bodyStyle(rec)                     'blade' or 'gun': how it fights, from that item's slot
//   bodyBiome(rec)                     the biome it waits in (a death in the Foreman's arena waits in the Foundry)
//   placeBody(rec, level, biomeId)     index of the room it waits in, or -1 (another biome, or no room fits)
//   standPoint(room, tile)             { x, y } feet on a floor in that room, or null
//   bodyEnemyJson(style)               the enemy type, for game/enemies.js loadEnemyDef
//   bodyClips(style, heroClips)        the clips it plays: the hero's own, with a wind-up cut from the attack
//
// Pure: no DOM, no simulation state, no RNG. main.js does the spawning, the drop and the story lines.

import { TILE } from '../contracts.js';

export const LASTBODY_VERSION = 1;
export const BODY_ID = 'lastbody';
/** The run's starting kit (items.js STARTING_LOADOUT): a body that only carries these drops the melee weapon. */
const STARTERS = new Set(['plasma_saber', 'laser_blaster', 'frag_grenade']);
const BIOMES = new Set(['undercroft', 'scaffold', 'bazaar', 'foundry']);
/** Side rooms it prefers, in order: off the main path, so fighting it is a choice. */
const SIDE_TAGS = ['treasure', 'terminal', 'rune'];
const ID_RE = /^[a-z][a-z0-9_]{0,31}$/;

const str = (v) => (typeof v === 'string' && ID_RE.test(v) ? v : '');
const int = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/**
 * The record of the body the hero just died in.
 * @param {{biomeId:string, depth?:number, room?:object, runNo?:number, loadout?:{melee?:string, ranged?:string, skill1?:string, skill2?:string}}} at
 */
export function recordBody(at) {
  const lo = (at && at.loadout) || {};
  const room = at && at.room;
  return normalizeBody({
    v: LASTBODY_VERSION, biome: at && at.biomeId, depth: room && typeof room.depth === 'number' ? room.depth : 0,
    run: at && at.runNo, melee: lo.melee, ranged: lo.ranged, skill: lo.skill1 || lo.skill2 || '',
  });
}

/** A clean record, or null when there is no body to meet (no save, an unknown biome, nothing carried). */
export function normalizeBody(o) {
  if (!o || typeof o !== 'object' || o.v !== LASTBODY_VERSION) return null;
  const biome = str(o.biome) === 'foreman' ? 'foreman' : BIOMES.has(str(o.biome)) ? str(o.biome) : '';
  if (!biome) return null;
  const rec = { v: LASTBODY_VERSION, biome, depth: int(o.depth), run: int(o.run), melee: str(o.melee), ranged: str(o.ranged), skill: str(o.skill) };
  if (!rec.melee && !rec.ranged && !rec.skill) return null;
  return rec;
}

/** The biome the body waits in. The Foreman's arena is one room with no side rooms: it waits in the Foundry. */
export function bodyBiome(rec) { return rec ? (rec.biome === 'foreman' ? 'foundry' : rec.biome) : ''; }

/** The item the body drops when beaten. */
export function bodyReward(rec) {
  if (!rec) return '';
  for (const id of [rec.melee, rec.ranged, rec.skill]) if (id && !STARTERS.has(id)) return id;
  return rec.melee || rec.ranged || rec.skill;
}

/**
 * How it fights: with a gun when the reward is its ranged weapon, else with a blade.
 * @param {object} rec
 * @param {(id:string) => string} [slotOf] item id -> 'melee' | 'ranged' | 'skill' (items.js ITEM_INFO)
 */
export function bodyStyle(rec, slotOf) {
  const id = bodyReward(rec);
  if (!id) return 'blade';
  const slot = slotOf ? slotOf(id) : id === rec.ranged ? 'ranged' : 'melee';
  return slot === 'ranged' ? 'gun' : 'blade';
}

/**
 * The room the body waits in: a side room first (treasure, then terminal, then rune), so meeting it is a
 * detour the player chooses; else the main-path combat room nearest the depth it died at. Same record and
 * same level, same room.
 * @returns {number} index into level.rooms, or -1
 */
export function placeBody(rec, level, biomeId) {
  if (!rec || !level || !Array.isArray(level.rooms) || bodyBiome(rec) !== biomeId) return -1;
  const rooms = level.rooms;
  for (const tag of SIDE_TAGS) {
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i];
      if (r && !r.boss && r.onMainPath === false && r.tag === tag) return i;
    }
  }
  let best = -1, gap = Infinity;
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    if (!r || r.boss || r.tag !== 'combat') continue;
    const d = Math.abs((r.depth | 0) - rec.depth);
    if (d < gap) { gap = d; best = i; }
  }
  return best;
}

const T_EMPTY = TILE.EMPTY, T_SOLID = TILE.SOLID, T_ONEWAY = TILE.ONEWAY, T_HAZARD = TILE.HAZARD, T_BREAK = TILE.BREAKABLE;

/**
 * Feet position on a floor with two clear cells above it. Tries the room's own points first (loot, spawns),
 * stepped 40 px aside so the body does not stand on a chest; then columns out from the middle.
 * @param {object} room  a generated room ({ w, h, collision, loot, spawns } in tiles; points in px)
 * @param {number} tile  px per cell (16)
 * @returns {{x:number, y:number}|null}
 */
export function standPoint(room, tile) {
  const c = room && room.collision;
  if (!c || !room.w || !room.h) return null;
  const at = (cx, cy) => (cx < 0 || cy < 0 || cx >= room.w || cy >= room.h ? T_SOLID : c[cy * room.w + cx]);
  const clear = (k) => k === T_EMPTY;
  const floor = (k) => k === T_SOLID || k === T_ONEWAY || k === T_BREAK;
  /** The first floor at or under cell row cy in column cx with two clear cells over it: feet y in px, or -1. */
  const land = (cx, cy) => {
    for (let y = Math.max(2, cy); y < room.h; y++) {
      const k = at(cx, y);
      if (k === T_HAZARD) return -1;
      if (floor(k)) return clear(at(cx, y - 1)) && clear(at(cx, y - 2)) ? y * tile : -1;
    }
    return -1;
  };
  const points = [].concat(room.loot || [], room.spawns || []).filter((p) => p && typeof p.px === 'number' && typeof p.py === 'number');
  for (const p of points) {
    for (const dx of [40, -40, 24, -24]) {
      const cx = Math.floor((p.px + dx) / tile), cy = Math.floor((p.py - 1) / tile);
      const y = land(cx, cy);
      if (y >= 0 && Math.abs(y - p.py) <= tile * 2) return { x: (cx + 0.5) * tile, y };
    }
  }
  const mid = room.w >> 1;
  for (let d = 0; d < room.w; d++) {
    for (const cx of [mid + d, mid - d]) {
      if (cx < 2 || cx > room.w - 3) continue;
      const y = land(cx, 2);
      if (y >= 0) return { x: (cx + 0.5) * tile, y };
    }
  }
  return null;
}

/**
 * The enemy type (game/enemies.js loadEnemyDef). Hero sized. It is tougher than a brawler and chases
 * harder; the blade swings fast from close and lunges from further out, the gun keeps its distance.
 * Its wind-ups are the hero's own, so a player who knows the hero can read it.
 * @param {'blade'|'gun'} style
 */
export function bodyEnemyJson(style) {
  const gun = style === 'gun';
  const slash = {
    name: 'slash', kind: 'melee', telegraph: [0.3, 0.38], active: 0.14, recover: [0.32, 0.48], cooldown: 0.65,
    damage: 16, range: 28, rangeY: 22, box: { x: 2, y: -26, w: 30, h: 22 }, lunge: 150,
  };
  const attacks = gun ? [
    Object.assign({}, slash, { range: 22, cooldown: 1.1 }),
    { name: 'bolts', kind: 'burst', telegraph: [0.42, 0.52], shots: 3, interval: 0.12, speed: 195, spread: 0.03, damage: 10, range: 175, rangeMin: 36,
      rangeY: 30, aimLevel: 0.35, aimLine: true, aimLock: 0.18, maxRange: 280, recover: [0.38, 0.55], cooldown: 1.15, muzzle: { x: 10, y: -16 } },
  ] : [
    slash,
    { name: 'lunge', kind: 'melee', heavy: true, telegraph: [0.5, 0.6], active: 0.16, recover: [0.55, 0.75], cooldown: 1.3,
      damage: 28, range: 46, rangeMin: 26, rangeY: 24, box: { x: 0, y: -34, w: 40, h: 34 }, lunge: 270 },
  ];
  return {
    id: BODY_ID + (gun ? '_gun' : ''),
    name: 'YOUR LAST BODY',
    note: 'game/lastbody.js. The body the hero died in last run, drawn with the hero rig in a ghost tint (look.ghost).',
    behaviour: gun ? 'ranged' : 'melee',
    rig: 'hero',
    look: { shape: 'biped', body: 'pale', trim: 'steel', glow: 'neon_magenta', ghost: 'neon_magenta' },
    w: 10, h: 26,
    hp: 230, poise: 110, staggerTime: 0.7, hurtTime: 0.14, hurtCooldown: 0.1,
    windupArmour: true, armourAfter: 0.1, counterReach: 18, counterQuick: 0.75,
    deathTime: 1.0, patrolSpeed: 50, chaseSpeed: gun ? 95 : 125, accel: 1100,
    rangeMin: gun ? 60 : 0, rangeMax: gun ? 125 : 0,
    vision: { ahead: 18, behind: 10, vertical: 8 }, leash: 40,
    windupSwap: true,
    cost: 0, cap: 1,
    attacks,
  };
}

/**
 * The clips, by enemy clip name (game/ai.js ENEMY_CLIP_NAMES). Idle, walk, hurt and death are the hero's.
 * The wind-up and the attack are cut from the hero's first sword swing (blade) or the shot (gun): the
 * wind-up eases into the ready pose and holds it, the attack starts there, so the hit lands on its first
 * tick as the AI expects.
 * @param {'blade'|'gun'} style
 * @param {{[name:string]: object}} hero hero clip JSON by file name (idle, run, hurt, death, attack1, shoot)
 */
export function bodyClips(style, hero) {
  const gun = style === 'gun';
  const src = gun ? hero.shoot : hero.attack1;
  if (!src || !hero.idle) return null;
  const P = src.poses;
  const base = { poseRate: src.poseRate, angleUnit: src.angleUnit, loop: false, boxes: src.boxes || [] };
  const [rest, set, strike, after] = gun ? ['ready', 'aim', 'recoil', 'settle'] : ['ready', 'windup', 'contact', 'recover'];
  const windup = Object.assign({}, base, {
    name: 'windup', ticks: 10, poses: P,
    keys: [{ t: 0, pose: rest }, { t: 6, pose: set, ease: 'OUT' }], events: [],
  });
  const attack = Object.assign({}, base, {
    name: 'attack', ticks: 16, poses: P,
    keys: [{ t: 0, pose: set }, { t: 1, pose: strike, ease: 'STEP', hold: 3 }, { t: 12, pose: after, ease: 'IN_OUT' }],
    events: [{ t: 1, type: 'SFX', sound: gun ? 'blaster_shot' : 'saber_swing_1' }],
  });
  return { idle: hero.idle, walk: hero.run, windup, attack, hurt: hero.hurt, death: hero.death };
}
