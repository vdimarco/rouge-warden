// game/enemies.js (lane J): enemy types.
//
//   loadEnemyDef(json)                         data/enemies/<id>.json -> EnemyDef (checked; throws on bad data)
//   spawnEnemy(world | ai, def, x, y, tier, elite)
//   loadEnemyContent(getJson, ids)             defs plus the rig and clip JSON each def names
//   createEnemyView(ai, { rigDraw })           animators and rig submits for every living enemy
//                                              (view.onEvent forwards clip events: sounds, VFX names)
//   spawnFromRecord(ai, defs, spawn, tier)     one lane K spawn record -> one enemy (lane L's hooks.spawnEnemy)
//   spawnRoomEnemies(ai, defs, room, tier)     room.spawns -> enemies, skipping the ones already killed
//
// All behaviour lives in game/ai.js; a type is only numbers. Times are seconds, distances px
// (vision and leash in tiles, as in config.ENEMY), speeds px/s.
//
// A type whose JSON has "rig": null is drawn with a built-in placeholder rig (a few SDF parts
// on two bones) so that every type is visible before its authored rig exists.

import { TILE as TS, ENEMY, COMBAT } from '../config.js';
import { ENTITY, DMG_FLAG, HIT_KIND, ANIM, LAYER } from '../contracts.js';
import { BEHAVIOUR, ATTACK_KIND, TOKEN, ENEMY_CLIP_NAMES, AI } from './ai.js';
import { loadRig } from '../art/rig.js';
import { loadClip } from '../art/clip.js';
import { createAnimator } from '../art/animator.js';

/** Types of the first build (G2). `bruiser` is the elite. */
export const ENEMY_IDS = Object.freeze(['brawler', 'trooper', 'drone', 'gunner', 'turret', 'rat', 'bruiser']);

/** ANIM state each enemy clip name is played as (index = ENEMY_CLIP). */
export const ENEMY_CLIP_ANIM = Object.freeze([ANIM.IDLE, ANIM.WALK, ANIM.TELEGRAPH, ANIM.ATTACK1, ANIM.HURT, ANIM.DEATH]);

const BEHAVIOUR_OF = { melee: BEHAVIOUR.MELEE, ranged: BEHAVIOUR.RANGED, flyer: BEHAVIOUR.FLYER, turret: BEHAVIOUR.TURRET, swarm: BEHAVIOUR.SWARM };
const KIND_OF = { melee: ATTACK_KIND.MELEE, burst: ATTACK_KIND.BURST, hitscan: ATTACK_KIND.HITSCAN };
const MIN_TELEGRAPH = 0.2;   // s. Nothing attacks without a readable wind-up.
// Extra emissive bytes (255 = strength 8) for the cues. 32 is strength 1: a fully flat colour.
const FLASH_EMISSIVE = 10;
const WINDUP_EMISSIVE_MAX = 16;
const WINDUP_EMISSIVE_RELEASE = 20;
const WINDUP_EMISSIVE_SOFT = 5;   // blink of a type that keeps its colours (windupSwap: false)

function need(cond, id, msg) { if (!cond) throw new Error(`loadEnemyDef ${id}: ${msg}`); }
function numOr(v, d) { return typeof v === 'number' && Number.isFinite(v) ? v : d; }
function pair(v, lo, hi) {
  if (Array.isArray(v)) return [Number(v[0]), Number(v[1] === undefined ? v[0] : v[1])];
  if (typeof v === 'number') return [v, v];
  return [lo, hi];
}
function flagBits(list) {
  if (typeof list === 'number') return list;
  let f = 0;
  if (Array.isArray(list)) for (const n of list) { if (!(n in DMG_FLAG)) throw new Error(`loadEnemyDef: unknown flag "${n}"`); f |= DMG_FLAG[n]; }
  return f;
}

/**
 * @typedef {object} EnemyAttack
 * @property {string} name
 * @property {number} kind ATTACK_KIND
 * @property {number} token TOKEN.MELEE or TOKEN.RANGED
 * @property {number} telegraphMin wind-up, s
 * @property {number} telegraphMax
 * @property {number} active s the melee box is live
 * @property {number} recoverMin
 * @property {number} recoverMax
 * @property {number} cooldown s, jittered by config.ENEMY.cooldownJitter
 * @property {number} damage
 * @property {number} range horizontal distance (centre to centre) inside which the attack may start
 * @property {number} rangeMin
 * @property {number} rangeY
 * @property {number} boxX melee box, relative to the feet centre, facing +x
 * @property {number} boxY
 * @property {number} boxW
 * @property {number} boxH
 * @property {number} lunge px/s forward at the start of the active window
 * @property {number} hop px/s upward with the lunge (Wire Rat)
 * @property {number} shots
 * @property {number} interval s between shots
 * @property {number} delay s from the end of the wind-up to the first shot (the clips fire on tick 2)
 * @property {number} speed px/s, inside config.ENEMY.projectileSpeedMin..Max
 * @property {number} spread random half angle per shot, rad
 * @property {number} sweep total angle the burst fans over, rad (Heavy Gunner)
 * @property {boolean} track re-aim every shot (Turret)
 * @property {number} aimLock s before release at which the aim stops following
 * @property {number} aimLevel 0 = free aim; else the largest |sin| of the pitch
 * @property {boolean} aimLine draw the 1 px aim line for the whole wind-up
 * @property {number} maxRange hitscan and aim-line length
 * @property {number} muzzleX from the feet centre, facing +x
 * @property {number} muzzleY
 * @property {number} knockX
 * @property {number} knockY
 * @property {number} flags DMG_FLAG bits
 * @property {object} hit the record given to combat.projectileHit (lane I attack-def shape)
 */

/**
 * @param {object} json src/data/enemies/<id>.json
 * @returns {object} EnemyDef (frozen)
 */
export function loadEnemyDef(json) {
  if (!json || typeof json.id !== 'string') throw new Error('loadEnemyDef: missing id');
  const id = json.id;
  need(json.behaviour in BEHAVIOUR_OF, id, `behaviour must be one of ${Object.keys(BEHAVIOUR_OF).join(', ')}`);
  const behaviour = BEHAVIOUR_OF[json.behaviour];
  for (const k of ['w', 'h', 'hp']) need(typeof json[k] === 'number' && json[k] > 0, id, `needs a positive number "${k}"`);
  const fixed = behaviour === BEHAVIOUR.TURRET;
  const flying = behaviour === BEHAVIOUR.FLYER;
  const vision = json.vision || {};

  const attacks = (json.attacks || []).map((a, index) => {
    const what = `attack ${index}`;
    need(a.kind in KIND_OF, id, `${what}: kind must be melee, burst or hitscan`);
    const kind = KIND_OF[a.kind];
    const heavy = !!a.heavy;
    const tg = pair(a.telegraph, heavy ? ENEMY.telegraphHeavyMin : ENEMY.telegraphLightMin, heavy ? ENEMY.telegraphHeavyMax : ENEMY.telegraphLightMax);
    need(tg[0] >= MIN_TELEGRAPH && tg[1] >= tg[0], id, `${what}: telegraph must be at least ${MIN_TELEGRAPH} s`);
    const rc = pair(a.recover, ENEMY.recoverMin, ENEMY.recoverMax);
    need(rc[0] >= 0 && rc[1] >= rc[0], id, `${what}: bad recover`);
    need(typeof a.damage === 'number' && a.damage >= 0, id, `${what}: needs "damage"`);
    need(typeof a.range === 'number' && a.range > 0, id, `${what}: needs "range"`);
    const box = a.box || { x: 0, y: -json.h, w: json.w + 8, h: json.h };
    if (kind === ATTACK_KIND.MELEE) need(box.w > 0 && box.h > 0, id, `${what}: melee needs a box`);
    const speed = numOr(a.speed, 160);
    if (kind === ATTACK_KIND.BURST) {
      need(speed >= ENEMY.projectileSpeedMin && speed <= ENEMY.projectileSpeedMax, id,
        `${what}: speed ${speed} is outside ${ENEMY.projectileSpeedMin}..${ENEMY.projectileSpeedMax} px/s`);
      need(numOr(a.shots, 1) >= 1 && numOr(a.interval, 0.1) > 0, id, `${what}: bad shots or interval`);
    }
    const flags = flagBits(a.flags) | (heavy ? DMG_FLAG.HEAVY : 0) | (kind !== ATTACK_KIND.MELEE ? DMG_FLAG.PROJECTILE : 0);
    const knockX = numOr(a.knockX, heavy ? COMBAT.knockXMax : COMBAT.knockXMin);
    const knockY = numOr(a.knockY, heavy ? COMBAT.knockYMax : COMBAT.knockYMin);
    const hitKind = kind !== ATTACK_KIND.MELEE ? HIT_KIND.PROJECTILE : heavy ? HIT_KIND.HEAVY : HIT_KIND.LIGHT;
    return Object.freeze({
      index, name: String(a.name || `attack${index}`), kind,
      token: a.token === 'ranged' || (a.token === undefined && kind !== ATTACK_KIND.MELEE) ? TOKEN.RANGED : TOKEN.MELEE,
      telegraphMin: tg[0], telegraphMax: tg[1], active: numOr(a.active, 0.12),
      recoverMin: rc[0], recoverMax: rc[1], cooldown: numOr(a.cooldown, ENEMY.cooldownMin),
      damage: a.damage, range: a.range, rangeMin: numOr(a.rangeMin, 0), rangeY: numOr(a.rangeY, json.h),
      boxX: +box.x, boxY: +box.y, boxW: +box.w, boxH: +box.h,
      lunge: numOr(a.lunge, 0), hop: numOr(a.hop, 0),
      shots: numOr(a.shots, 1) | 0, interval: numOr(a.interval, 0.1), delay: numOr(a.delay, 2 / 60), speed,
      spread: numOr(a.spread, 0), sweep: numOr(a.sweep, 0), track: !!a.track,
      aimLock: numOr(a.aimLock, 0.15), aimLevel: numOr(a.aimLevel, 0),
      aimLine: a.aimLine === undefined ? kind === ATTACK_KIND.HITSCAN : !!a.aimLine,
      maxRange: numOr(a.maxRange, 320),
      muzzleX: numOr(a.muzzle && a.muzzle.x, json.w / 2 + 2), muzzleY: numOr(a.muzzle && a.muzzle.y, -json.h * 0.6),
      knockX, knockY, flags,
      // lane I attack-def shape, for combat.projectileHit (dodge, parry, reflect, feel)
      hit: Object.freeze({
        index, damage: a.damage, kind: kind !== ATTACK_KIND.MELEE ? 'projectile' : heavy ? 'heavy' : 'light', hitKind,
        knockX, knockY, breach: 0, flags, boxes: Object.freeze([]), critRule: 'none', critMul: 1, weapon: id,
      }),
    });
  });
  need(attacks.length > 0, id, 'needs at least one attack');

  // clips: ["idle", "walk", ...] or { walk: "move", ... } when a file has another name. -> [[name, file], ...]
  const clipSrc = Array.isArray(json.clips) ? json.clips.map((n) => [n, n]) : json.clips && typeof json.clips === 'object' ? Object.entries(json.clips) : [];
  const clips = clipSrc.filter(([n, f]) => ENEMY_CLIP_NAMES.includes(n) && typeof f === 'string').map((e) => Object.freeze([e[0], e[1]]));
  return Object.freeze({
    id, name: String(json.name || id),
    kind: fixed ? ENTITY.TURRET : ENTITY.ENEMY,
    behaviour, fixed, flying,
    elite: !!json.elite,
    rig: typeof json.rig === 'string' ? json.rig : null,
    aimBone: typeof json.aimBone === 'string' ? json.aimBone : null,   // bone the view turns to the aim (Turret head)
    clips: Object.freeze(clips),
    look: Object.freeze(Object.assign({ shape: fixed ? 'turret' : flying ? 'drone' : behaviour === BEHAVIOUR.SWARM ? 'rat' : 'biped', body: 'steel', trim: 'rust', glow: 'danger_red' }, json.look)),
    w: json.w | 0, h: json.h | 0,
    hp: json.hp, poise: numOr(json.poise, json.hp * 0.5),
    staggerTime: numOr(json.staggerTime, 0.8), hurtTime: numOr(json.hurtTime, 0.2), deathTime: numOr(json.deathTime, 0.7),
    superArmor: !!json.superArmor,
    // Hit armour on a committed attack: from `armourAfter` s into the wind-up to the end of the active
    // window a hit does damage but does not interrupt. GUARD_BREAK and EXPLOSION still do.
    windupArmour: !!json.windupArmour, armourAfter: Math.max(0, numOr(json.armourAfter, 0)),
    hurtCooldown: Math.max(0, numOr(json.hurtCooldown, 0.3)),   // s before it may attack again after a flinch
    // The swing back just after a hit: this much longer reach (px), a shorter wind-up (x counterQuick)
    // that has hit armour from its first tick. 0 reach = no counter.
    counterReach: Math.max(0, numOr(json.counterReach, 0)),
    counterQuick: Math.min(1, Math.max(0.6, numOr(json.counterQuick, 1))),
    armourFront: Math.min(1, Math.max(0, numOr(json.armourFront, 0))),
    knockScale: numOr(json.knockScale, fixed ? 0 : 1),
    patrolSpeed: fixed ? 0 : numOr(json.patrolSpeed, ENEMY.patrolSpeed),
    chaseSpeed: fixed ? 0 : numOr(json.chaseSpeed, ENEMY.chaseSpeed),
    accel: numOr(json.accel, 900),
    hoverHeight: numOr(json.hoverHeight, 40),
    rangeMin: numOr(json.rangeMin, 0), rangeMax: numOr(json.rangeMax, 0),
    visionAhead: numOr(vision.ahead, ENEMY.visionAheadTiles) * TS,
    visionBehind: numOr(vision.behind, ENEMY.visionBehindTiles) * TS,
    visionVertical: numOr(vision.vertical, ENEMY.visionVerticalTiles) * TS,
    visionOmni: vision.omni === undefined ? (fixed || flying) : !!vision.omni,
    leash: numOr(json.leash, ENEMY.leashTiles) * TS,
    // false: the wind-up blink adds a little light but keeps the type's own colours, so the pose carries it.
    windupSwap: json.windupSwap !== false,
    clipOverrides: json.clipOverrides || null,
    attacks: Object.freeze(attacks),
    cost: numOr(json.cost, 1), cap: numOr(json.cap, 4),
  });
}

/**
 * Contract entry point. The first argument is the world the AI was created with (createAI sets
 * world.ai) or the AI itself.
 * @param {number} x feet centre, world px
 * @param {number} y feet, world px
 * @returns {number} entity id, or -1
 */
export function spawnEnemy(world, def, x, y, tier, elite) {
  const ai = world && typeof world.spawn === 'function' && world.tokens ? world : world && world.ai;
  if (!ai) throw new Error('spawnEnemy: pass the AI, or a world that createAI was given');
  return ai.spawn(def, x, y, tier || 0, !!elite);
}

/**
 * Fetches defs and the rig and clip files each def names.
 * @param {(path:string) => Promise<object>} getJson path relative to src/, e.g. './data/enemies/brawler.json'
 * @param {string[]} [ids]
 * @returns {Promise<{[id:string]: {def:object, rig:object|null, clips:{[name:string]:object}}}>}
 */
export async function loadEnemyContent(getJson, ids = ENEMY_IDS) {
  const out = {};
  await Promise.all(ids.map(async (id) => {
    const def = loadEnemyDef(await getJson(`./data/enemies/${id}.json`));
    let rig = null;
    const clips = {};
    if (def.rig) {
      const [rigJson, ...clipJsons] = await Promise.all([
        getJson(`./data/rigs/${def.rig}.json`),
        ...def.clips.map((c) => getJson(`./data/clips/${def.rig}/${c[1]}.json`)),
      ]);
      rig = rigJson;
      def.clips.forEach((c, i) => { clips[c[0]] = clipJsons[i]; });
      Object.assign(clips, def.clipOverrides);     // a def may carry its own version of a clip
    }
    out[id] = { def, rig, clips };
  }));
  return out;
}

/**
 * One lane K spawn record -> one enemy. Spawn = { kind, x, y (tiles), px, py (px: bottom centre of
 * the cell, or the cell centre for an air spawn), tier, elite, air, facing }. Records without
 * px / py are placed from the tile cell. `defs` maps kind -> EnemyDef, or -> the entries of
 * loadEnemyContent. For lane L: hooks.spawnEnemy = (spawn) => spawnFromRecord(ai, defs, spawn, tier).
 * @returns {number} entity id, or -1 (unknown kind, or the store is full)
 */
export function spawnFromRecord(ai, defs, spawn, tier) {
  const entry = defs[spawn.kind];
  const def = entry && entry.def ? entry.def : entry;
  if (!def) return -1;
  let x, y;
  if (typeof spawn.px === 'number' && typeof spawn.py === 'number') {
    x = spawn.px; y = spawn.air || def.flying ? spawn.py + def.h / 2 : spawn.py;
  } else {
    x = (spawn.x + 0.5) * TS; y = (spawn.y + 1 - (def.flying ? 2 : 0)) * TS;
  }
  const id = ai.spawn(def, x, y, typeof spawn.tier === 'number' ? spawn.tier : tier || 0, !!spawn.elite);
  if (id >= 0 && (spawn.facing === 1 || spawn.facing === -1)) ai.face(id, spawn.facing);
  return id;
}

/**
 * Spawns every enemy of a room from room.spawns. Entries whose index is set in room.state.dead
 * are skipped (G3 backtracking). Unknown kinds are skipped. For use without lane L's run, which
 * walks room.spawns itself and calls hooks.spawnEnemy.
 * @returns {number} enemies spawned
 */
export function spawnRoomEnemies(ai, defs, room, tier) {
  const spawns = (room && room.spawns) || [];
  const dead = room && room.state && room.state.dead;
  let n = 0;
  for (let i = 0; i < spawns.length; i++) {
    if (dead && dead[i]) continue;
    ai.spawnIndex = i;
    if (spawnFromRecord(ai, defs, spawns[i], tier) >= 0) n++;
  }
  ai.spawnIndex = -1;
  return n;
}

// ---------------------------------------------------------------------------
// Placeholder rigs: two bones (body, aim), a few parts. Part space: +x forward, y down,
// origin at the body centre.
// ---------------------------------------------------------------------------

const F_LIT = 18;     // RECV_SHADOW | OUTLINE
const F_GLOW = 24;    // UNLIT | OUTLINE

/** A rig object rigDraw.registerRig accepts ({ parts, bones, boneCount }), sized to the def's box. */
export function placeholderRig(def) {
  const L = def.look, hw = def.w / 2, hh = def.h / 2;
  const parts = [];
  const P = (shape, bone, a, b, r0, r1, layer, ramp, shade, flags, emissive) => {
    const p = { shape, bone, a, layer, ramp, shade, flags };
    if (b) p.b = b;
    if (r0 !== null) p.r0 = r0;
    if (r1 !== null) p.r1 = r1;
    if (emissive) p.emissive = emissive;
    parts.push(p);
  };
  if (L.shape === 'drone') {
    P('ELLIPSE', 'body', [0, 0], [hw + 1, hh], null, null, 0, L.body, 0, F_LIT);
    P('BOX', 'body', [-1, -hh - 1], [hw + 2, 1], null, null, 1, L.trim, -1, F_LIT);
    P('OBOX', 'aim', [0, 2], [hw + 3, 2], 2, 0, 2, L.trim, -1, F_LIT);
    P('CIRCLE', 'aim', [hw - 1, 0], null, 2, null, 3, L.glow, 0, F_GLOW, 4);
  } else if (L.shape === 'turret') {
    P('RBOX', 'body', [0, hh - 3], [hw + 1, 3], 1, null, 0, L.trim, -1, F_LIT);
    P('RBOX', 'body', [0, 1], [hw - 2, hh - 3], 2, null, 1, L.body, 0, F_LIT);
    P('OBOX', 'aim', [0, -2], [hw + 6, -2], 3, 0.5, 2, L.body, -1, F_LIT);
    P('CIRCLE', 'aim', [2, -2], null, 2, null, 3, L.glow, 0, F_GLOW, 4);
  } else if (L.shape === 'rat') {
    P('ELLIPSE', 'body', [-1, 1], [hw, hh - 1], null, null, 0, L.body, 0, F_LIT);
    P('CIRCLE', 'body', [hw - 1, 0], null, hh - 1, null, 1, L.body, 1, F_LIT);
    P('CAPSULE', 'body', [-hw, 1], [-hw - 5, -2], 0.8, null, -1, L.trim, 0, F_LIT);
    P('CIRCLE', 'body', [hw, -1], null, 1, null, 2, L.glow, 0, F_GLOW, 4);
  } else {
    const torso = def.h * 0.36, leg = def.h * 0.38, head = Math.max(3, def.w * 0.3);
    const top = -hh + head * 2;                          // torso top
    P('CAPSULE', 'body', [-2, hh - leg], [-3, hh - 1], 1.8, null, -2, L.trim, -2, F_LIT);
    P('CAPSULE', 'body', [2, hh - leg], [3, hh - 1], 1.8, null, -1, L.trim, -1, F_LIT);
    P('RBOX', 'body', [0, top + torso / 2], [hw - 1, torso / 2 + 1], 2, null, 0, L.body, 0, F_LIT);
    P('CIRCLE', 'body', [1, -hh + head], null, head, null, 1, L.body, 1, F_LIT);
    P('BOX', 'body', [head * 0.5 + 1, -hh + head], [head * 0.5, 1], null, null, 3, L.glow, 0, F_GLOW, 3);
    P('OBOX', 'aim', [1, top + torso * 0.45], [hw + 7, top + torso * 0.45], 2.5, 0.3, 2, L.trim, 0, F_LIT);
  }
  return { id: `placeholder:${def.id}`, placeholder: true, boneCount: 2, bones: [{ name: 'body' }, { name: 'aim' }], parts };
}

/** Enemy bolt: one bone along the velocity, an unlit emissive streak with a hot head. 6 x 3 px. */
export function boltRig() {
  return { id: 'enemy_bolt', boneCount: 1, bones: [{ name: 'bolt' }], parts: [
    { shape: 'CAPSULE', bone: 'bolt', a: [-4, 0], b: [0, 0], r0: 1.2, layer: 0, ramp: 'danger_red', shade: 1, flags: 8, emissive: 5 },
    { shape: 'CIRCLE', bone: 'bolt', a: [0.5, 0], r0: 1.3, layer: 1, ramp: 'flame', shade: 3, flags: 8, emissive: 6 },
  ] };
}
const BOLT_ENTITY = 254;   // g0 id of bolts: non-zero, shared

// ---------------------------------------------------------------------------
// View: one animator per living enemy, submitted to lane E's rig drawer.
// ---------------------------------------------------------------------------

/**
 * @param {object} ai from createAI
 * @param {{rigDraw?: object, rampId?: (name:string) => number}} [deps] rigDraw: render/rigdraw.js (may be set
 *        later with view.setRigDraw). rampId: palette.rampId, for the wind-up and hit-flash colours.
 */
export function createEnemyView(ai, deps) {
  let rigDraw = (deps && deps.rigDraw) || null;
  const cap = ai.capacity;
  const types = new Map();                    // def -> type record
  const typeOf = new Array(cap).fill(null);
  const anim = new Array(cap).fill(null);     // animator of the slot, or null (placeholder)
  const boundGen = new Uint32Array(cap);
  const seenSeq = new Uint32Array(cap);
  const lastWant = new Int16Array(cap).fill(-1);
  const pos = new Float32Array(2);
  let curSlot = -1;
  // One handler for every animator: clip events (SFX, VFX, SHAKE...) go out with the entity id.
  function onClipEvent(type, ev) {
    if (view.onEvent && curSlot >= 0) view.onEvent(ai.eid[curSlot], type, ev, pos[0], pos[1]);
  }
  /** Turn bone `b` and everything under it so that it points along (dx, dy). Bones are (x, y, cos, sin). */
  function aimSubtree(t, bones, dx, dy) {
    const o = t.aimBone * 4, c0 = bones[o + 2], s0 = bones[o + 3];
    const cd = c0 * dx + s0 * dy, sd = c0 * dy - s0 * dx;
    const ox = bones[o], oy = bones[o + 1];
    bones[o + 2] = dx; bones[o + 3] = dy;
    const sub = t.aimSub;
    for (let k = 0; k < sub.length; k++) {
      const q = sub[k] * 4;
      const rx = bones[q] - ox, ry = bones[q + 1] - oy, c = bones[q + 2], sn = bones[q + 3];
      bones[q] = ox + rx * cd - ry * sd; bones[q + 1] = oy + rx * sd + ry * cd;
      bones[q + 2] = c * cd - sn * sd; bones[q + 3] = c * sd + sn * cd;
    }
  }
  const bound = new Uint8Array(cap);
  const age = new Float32Array(cap);
  const pbones = new Float32Array(8);         // placeholder bones (2), refilled per submit; rigDraw copies them
  const ctx = { vx: 0, vy: 0, onGround: true, facing: 1, x: 0, y: 0, tiles: null };
  const bolt = boltRig(), bbone = new Float32Array(4);
  let boltHandle = -1;
  const rampOf = (name, fallback) => { let id = -1; if (deps && deps.rampId) { try { id = deps.rampId(name); } catch { id = -1; } } return id >= 0 ? id : fallback; };
  const rampDanger = rampOf('danger_red', 18), rampPale = rampOf('pale', 5);
  if (rigDraw) ai.drawShots = false;         // bolts are drawn here as rigs, not as vfx tracers
  let tick = 0;

  function typeFor(def) {
    let t = types.get(def);
    if (!t) t = view.addType(def, null, null);
    return t;
  }
  function release(i) {
    if (anim[i]) typeOf[i].pool.push(anim[i]);
    anim[i] = null; typeOf[i] = null; bound[i] = 0;
  }

  const view = {
    types,
    /** Enemies submitted by the last submit(). */
    drawn: 0,
    /**
     * Optional: (entityId, type, ev, x, y) for every clip event of an authored rig. type is
     * contracts.CLIP_EVENT; ev.sound / ev.vfx / ev.trauma as in CONTRACTS 2.7; (x, y) = the body centre.
     * Gameplay does not depend on these: hits, shots and beams come from game/ai.js.
     */
    onEvent: null,

    /** The animator bound to a slot (null for a placeholder or a free slot). For tools and tests. */
    animatorOf(slot) { return anim[slot]; },

    setRigDraw(rd) { rigDraw = rd; boltHandle = -1; ai.drawShots = !rd; for (const t of types.values()) t.handle = -1; },
    setTiles(tiles) { ctx.tiles = tiles; },

    /**
     * Register the art of a type. rigJson null (or no 'idle' clip): the placeholder rig is used.
     * @param {object} def EnemyDef
     * @param {object|null} rigJson src/data/rigs/<rig>.json
     * @param {{[name:string]: object}|null} clipJsons by clip name (idle, walk, windup, attack, hurt, death)
     */
    addType(def, rigJson, clipJsons) {
      const t = { def, rig: null, clips: null, handle: -1, placeholder: true, pool: [], warnings: [], aimBone: -1, aimSub: [],
        // look.ghost: every part takes this ramp and glows a little (your last body). The wind-up and hit cues still win.
        ghost: def.look && def.look.ghost ? rampOf(def.look.ghost, 0) : 0 };
      if (rigJson && clipJsons && clipJsons.idle) {
        try {
          const rig = loadRig(rigJson);
          const table = {};
          for (let c = 0; c < ENEMY_CLIP_NAMES.length; c++) {
            const j = clipJsons[ENEMY_CLIP_NAMES[c]];
            if (j) table[ENEMY_CLIP_ANIM[c]] = loadClip(j, rig);
          }
          createAnimator(rig, table);   // fails here, not at the first spawn, when a clip does not fit the rig
          t.rig = rig; t.clips = table; t.placeholder = false;
          if (def.aimBone && rig.index.has(def.aimBone)) {
            t.aimBone = rig.index.get(def.aimBone);
            for (let k = 0; k < rig.order.length; k++) {      // parents come first in rig.order
              const b = rig.order[k];
              if (rig.parent[b] === t.aimBone || t.aimSub.includes(rig.parent[b])) t.aimSub.push(b);
            }
          }
        } catch (err) {
          t.warnings.push(String(err && err.message ? err.message : err));
        }
      }
      if (t.placeholder) t.rig = placeholderRig(def);
      types.set(def, t);
      return t;
    },

    /** Once per fixed tick, after ai.update. dt = the enemies' time-group dt (0 in hitstop). */
    update(dt) {
      tick++;
      for (let i = 0; i < ai.count; i++) {
        if (!ai.alive[i]) { if (bound[i]) release(i); continue; }
        const def = ai.defs[i];
        if (!bound[i] || boundGen[i] !== ai.gen[i]) {
          if (bound[i]) release(i);
          const t = typeFor(def);
          typeOf[i] = t; bound[i] = 1; boundGen[i] = ai.gen[i]; seenSeq[i] = ai.seq[i] - 1; age[i] = 0; lastWant[i] = -1;
          if (!t.placeholder) {
            const a = t.pool.length > 0 ? t.pool.pop() : createAnimator(t.rig, t.clips);
            a.onEvent = onClipEvent;
            curSlot = -1;
            a.play(ANIM.IDLE, true);
            anim[i] = a;
          }
        }
        age[i] += dt;
        const a = anim[i];
        if (!a) continue;
        let want = ENEMY_CLIP_ANIM[ai.clip[i]];
        if (!a.hasState(want)) want = ANIM.IDLE;
        const entered = seenSeq[i] !== ai.seq[i];
        seenSeq[i] = ai.seq[i];
        ctx.x = ai.bx[i] + def.w * 0.5; ctx.y = ai.by[i] + def.h;
        ctx.vx = dt > 0 ? (ai.bx[i] - ai.prevX[i]) / dt : 0; ctx.vy = dt > 0 ? (ai.by[i] - ai.prevY[i]) / dt : 0;
        ctx.onGround = def.flying ? true : ai.grounded[i] === 1;
        ctx.facing = ai.facing[i];
        curSlot = i; pos[0] = ctx.x; pos[1] = ctx.y - def.h * 0.5;
        // The AI owns the timing. A clip is (re)started when the wanted clip changes; the wind-up
        // holds its last pose until the AI releases (its clip would run on into the attack by itself);
        // the attack clip plays out through RECOVER and loops while a long burst is still firing.
        if (want !== lastWant[i]) { a.play(want, true); lastWant[i] = want; }
        else if (entered && want === ANIM.HURT) a.play(want, true);
        else if (a.state !== want && (want === ANIM.IDLE || want === ANIM.WALK || want === ANIM.TELEGRAPH)) a.play(want, true);
        else if (a.state !== want && want === ANIM.ATTACK1 && ai.state[i] === AI.ATTACK) a.play(want, true);
        const hold = want === ANIM.TELEGRAPH && a.state === ANIM.TELEGRAPH && a.clip && a.stateTick >= a.clip.ticks - 2;
        a.update(hold || ai.frozen[i] ? 0 : dt, ctx);
        curSlot = -1;
      }
      for (let i = ai.count; i < cap; i++) if (bound[i]) release(i);
    },

    /**
     * Queue every living enemy on the rig drawer (between rigDraw.begin() and the batcher upload).
     * @param {number} alpha render interpolation 0..1
     */
    submit(alpha) {
      view.drawn = 0;
      if (!rigDraw) return;
      for (let i = 0; i < ai.count; i++) {
        if (!ai.alive[i] || !bound[i]) continue;
        const def = ai.defs[i], t = typeOf[i];
        const dead = ai.state[i] === AI.DEAD;
        // A corpse blinks out over its last 0.25 s.
        if (dead && ai.stateDur[i] - ai.stateT[i] < 0.25 && (tick & 2)) continue;
        if (t.handle < 0) t.handle = rigDraw.registerRig(t.rig);
        const x = ai.prevX[i] + (ai.bx[i] - ai.prevX[i]) * alpha + def.w * 0.5;
        const y = ai.prevY[i] + (ai.by[i] - ai.prevY[i]) * alpha + def.h;
        const f = ai.facing[i] < 0 ? -1 : 1;
        // Wind-up cue: the body blinks danger red, 4 ticks on, 4 off, then stays red for the last
        // 0.12 s. The added emissive stays under strength 1, so the pose keeps its shading and the
        // bloom stays soft. A hit flashes it pale for COMBAT.flashTicks, shaded, so the shape and
        // the dark outline survive (round 4, finding 4).
        let em = 0, swap = 0, lift = 0;
        if (ai.flash[i] > 0) { em = FLASH_EMISSIVE; swap = rampPale; lift = 1; }
        else if (ai.state[i] === AI.TELEGRAPH) {
          const u = ai.telegraph[i] / 255;
          if (ai.stateDur[i] - ai.stateT[i] < 0.12) { if (def.windupSwap) swap = rampDanger; em = def.windupSwap ? WINDUP_EMISSIVE_RELEASE : WINDUP_EMISSIVE_MAX >> 1; }
          else if (((tick >> 2) & 1) === 1) {
            if (def.windupSwap) { swap = rampDanger; em = Math.round(WINDUP_EMISSIVE_MAX * u); }
            else em = Math.round(WINDUP_EMISSIVE_SOFT * u);
          }
        } else if (ai.elite[i]) em = ai.enraged[i] ? 22 : 10;
        if (t.ghost && swap === 0) { swap = t.ghost; em = Math.max(em, 4 + Math.round(3 * (1 + Math.sin(age[i] * 4)))); }
        const shade = dead ? -2 : lift;
        let bones;
        if (anim[i]) {
          bones = anim[i].bones;
          // Turret: the head follows the aim while it is aggro (the clips only aim level).
          const st = ai.state[i];
          if (t.aimBone >= 0 && !dead && st !== AI.IDLE && st !== AI.PATROL && (ai.aimX[i] < 0 ? -1 : 1) === f) aimSubtree(t, bones, ai.aimX[i], ai.aimY[i]);
        } else {
          const s = ai.state[i];
          const hover = def.flying && !dead ? Math.sin(age[i] * 5 + i) * 1.5 : 0;
          const bob = s === AI.PATROL || s === AI.CHASE ? Math.abs(Math.sin(age[i] * 10)) * -1.2 : Math.sin(age[i] * 3) * 0.4;
          // lean: back during the wind-up, forward in the attack, flat when dead
          let lean = s === AI.TELEGRAPH ? -0.22 : s === AI.ATTACK ? 0.2 : s === AI.HURT || s === AI.STAGGER ? -0.3 : 0;
          if (dead) lean = -Math.min(1.45, (ai.stateT[i] / 0.25) * 1.45);
          if (def.fixed || def.flying) lean *= 0.3;
          const c = Math.cos(lean), sn = Math.sin(lean);
          const sink = dead && !def.flying ? Math.min(1, ai.stateT[i] / 0.25) * (def.h * 0.5 - def.w * 0.4) : 0;
          bones = pbones;
          bones[0] = 0; bones[1] = -def.h * 0.5 + (def.fixed ? 0 : bob) + hover + sink; bones[2] = c * f; bones[3] = sn;
          // aim bone: follows the aim while aggro for turrets and drones, else rides the body
          const aims = (def.fixed || def.flying) && !dead && s !== AI.IDLE && s !== AI.PATROL;
          bones[4] = bones[0]; bones[5] = bones[1];
          if (aims) { bones[6] = ai.aimX[i] === 0 && ai.aimY[i] === 0 ? f : ai.aimX[i]; bones[7] = ai.aimY[i]; if ((bones[6] < 0 ? -1 : 1) !== f) { bones[6] = f; bones[7] = 0; } }
          else { bones[6] = bones[2]; bones[7] = bones[3]; }
        }
        rigDraw.submit(t.handle, bones, x, y, f, LAYER.ENEMY, ai.eid[i], 0, swap, shade, em);
        view.drawn++;
      }
      // Bolts: drawn one tick behind by (1 - alpha) so they move smoothly.
      const sh = ai.shots;
      if (sh.active > 0) {
        if (boltHandle < 0) boltHandle = rigDraw.registerRig(bolt);
        const back = (1 - alpha) * (1 / 60);
        for (let k = 0; k < sh.count; k++) {
          if (!sh.alive[k]) continue;
          const vx = sh.vx[k], vy = sh.vy[k], l = Math.hypot(vx, vy) || 1;
          bbone[0] = 0; bbone[1] = 0; bbone[2] = vx / l; bbone[3] = vy / l;
          rigDraw.submit(boltHandle, bbone, sh.x[k] - vx * back, sh.y[k] - vy * back, 1, LAYER.PICKUP, BOLT_ENTITY, 0, 0, 0, 0);
        }
      }
    },

    /** Drop every animator binding (room swap, after ai.clear()). */
    clear() { for (let i = 0; i < cap; i++) if (bound[i]) release(i); },
  };
  return view;
}
