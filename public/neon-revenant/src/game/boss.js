// game/boss.js: The Foreman. A boss with its own state machine (it does not use game/ai.js).
//
//   loadBossDef(json)                          data/enemies/foreman.json -> BossDef (throws on bad data)
//   loadBossContent(getJson)                   { def, rig, clips, template }
//   buildForemanLevel(template, seed)          a one-room Level for game/run.js (biome 'foreman')
//   createBoss(world, def, arena, opts)        the controller. Without def or opts: an inert stub.
//
// opts: { rig, clips (JSON by name), actors, tiles, combat, bus, x, y (feet, default: arena),
//         vfx?, clock?, camera?, stream?, rigDraw?, sound?(name, x, y, gain), onDefeat?() }
// Per tick:  boss.setTarget(playerBox..., alive); boss.update(enemyDt, playerId)
// Per frame: boss.submit(alpha)   HUD: boss.writeHud(hud.state)   Camera: boss.applyCamera(camera)
// Room swap or new game: boss.dispose(worldAlreadyCleared)
//
// Three phases at 66% and 33% health. One hit never skips a phase; during the phase roar the boss
// takes no damage. Attacks: crane slam (floor shockwaves from phase 2, two slams in phase 3),
// slag cannon (arcing globs, they can be parried), charge (the two platforms are above it; running
// into a wall stuns the boss). Every attack has a wind-up with a floor marker or an aim line.
// Round 6 (the boss lost to walk-up-and-mash): inside keepDistance he steps back; a hero who stays
// beside him gets the close sweep (both sides, low; from phase 2 it chains into a quick slam); backed
// into a wall he walks out toward the middle; attacks are a weighted pick, not a fixed order.
//
// Lane BOSSES (2026-12-03): the same machine drives every boss from its JSON. The Lockkeeper
// (data/enemies/lockkeeper.json, the Undercroft's exit room) adds a fifth attack, `throw` (an anchor
// thrown along the floor to the wall and reeled back, low: jump it twice), sludge puddles where her
// globs land and a flood behind each surge (def.cannon.puddle, def.charge.flood), her own shot colours
// (def.fx), a porthole glow (def.glow), a body that stays where she sat down (def.corpse) and a hook on
// a chain drawn apart from the rig (def.hook). Without those keys a boss plays exactly as before.
// boss.assist (default 1, main sets 1.15 on a touch screen) stretches every wind-up and the close-sweep
// patience: a phone thumb is slower than a key.
//
// World y is down. update() and submit() allocate nothing.

import { DT, TILE as TS, COMBAT } from '../config.js';
import { ENTITY, TEAM, EVENT, ACTOR_FLAG, DMG_FLAG, HIT_KIND, LAYER, TIMEGROUP, ROOM_TYPE, PORTAL_ROLE, CLIP_EVENT } from '../contracts.js';
import { loadRig, rigAttachIndex } from '../art/rig.js';
import { loadClip } from '../art/clip.js';
import { createAnimator } from '../art/animator.js';
import { segmentRect } from './ai.js';
import { EMITTER } from './particles.js';
import { buildRoom } from '../world/generate.js';
import { getBiome } from '../world/biomes.js';
import { decorate, decorateRoom } from '../world/decorate.js';
import { createStream, hashString } from '../core/rng.js';

export const BOSS_STATE = Object.freeze({ INTRO: 0, APPROACH: 1, TELEGRAPH: 2, ATTACK: 3, RECOVER: 4, STUN: 5, ROAR: 6, DEAD: 7, GONE: 8 });
export const BOSS_STATE_NAMES = Object.freeze(['intro', 'approach', 'telegraph', 'attack', 'recover', 'stun', 'roar', 'dead', 'gone']);
export const BOSS_ATTACK = Object.freeze({ SLAM: 0, CANNON: 1, CHARGE: 2, SWEEP: 3, THROW: 4 });
export const BOSS_ATTACK_NAMES = Object.freeze(['slam', 'cannon', 'charge', 'sweep', 'throw']);
/** The four attacks every boss defines (the engine uses them); `throw` is needed only by a boss whose phases list it. */
const BASE_ATTACKS = Object.freeze(['slam', 'cannon', 'charge', 'sweep']);
export const BOSS_CLIPS = Object.freeze(['idle', 'walk', 'slam_windup', 'slam', 'cannon_windup', 'cannon', 'charge_windup', 'charge', 'stun', 'roar', 'death', 'sweep_windup', 'sweep']);
/** Clips of the `throw` attack. A boss without them uses its sweep clips. */
export const BOSS_EXTRA_CLIPS = Object.freeze(['throw_windup', 'throw']);
const ALL_CLIPS = Object.freeze([...BOSS_CLIPS, ...BOSS_EXTRA_CLIPS]);
const CLIP_FALLBACK = Object.freeze({ throw_windup: 'sweep_windup', throw: 'sweep' });
const C = Object.freeze(Object.fromEntries(ALL_CLIPS.map((n, i) => [n, i])));
const WINDUP_CLIP = [C.slam_windup, C.cannon_windup, C.charge_windup, C.sweep_windup, C.throw_windup];

const MAX_GLOBS = 24, MAX_WAVES = 4, MAX_PUDDLES = 8, MAX_LINKS = 96, GLOB_ENTITY = 253;
const FLASH_EMISSIVE = 6;
/** TARGET_FLAG of game/combat.js: ELITE 1 | SUPER_ARMOR 2 (a parry never stuns the boss, no knockback). */
const TARGET_BITS = 1 | 2 | 4;
/** Shot colours when the def has no `fx` (The Foreman's slag). */
const FX_DEFAULT = Object.freeze({ globOuter: 'danger_red', globCore: 'flame', wave: 'flame', waveEdge: 'danger_red', cue: 'danger_red', splash: 'flame', telegraph: 'danger_red' });

/** @returns {object} BossDef */
export function loadBossDef(json) {
  const need = (c, m) => { if (!c) throw new Error('loadBossDef: ' + m); };
  need(json && typeof json.id === 'string', 'missing id');
  for (const k of ['w', 'h', 'hp']) need(json[k] > 0, `needs a positive number "${k}"`);
  need(Array.isArray(json.phases) && json.phases.length === 3, 'needs three phases');
  let last = 2;
  const used = new Set(BASE_ATTACKS);
  for (const p of json.phases) {
    need(p.hpBelow < last && p.hpBelow > 0, 'phase hpBelow must fall');
    last = p.hpBelow;
    need(Array.isArray(p.attacks) && p.attacks.length > 0 && p.attacks.every((a) => BOSS_ATTACK_NAMES.includes(a)), 'bad phase attacks');
    need(p.sweepAfter > 0, 'phase needs a positive "sweepAfter"');
    for (const a of p.attacks) used.add(a);
  }
  need(json.sweep && json.sweep.range > 0 && json.sweep.box, 'sweep needs a range and a box');
  need(json.backStep > 0 && json.corner > 0 && json.relocate && json.relocate.speed > 0 && json.relocate.time > 0, 'needs backStep, corner and relocate');
  for (const n of used) need(json[n] && json[n].telegraph >= 0.4 && json[n].damage > 0, `attack "${n}" needs telegraph >= 0.4 and damage`);
  if (used.has('throw')) {
    const t = json.throw;
    need(t.speed > 0 && t.returnSpeed > 0 && t.range > 0 && t.hold >= 0 && t.recover > 0 && t.box && t.box.w > 0 && t.box.h > 0, 'throw needs speed, returnSpeed, range, hold, recover and a box');
  }
  const pd = json.cannon.puddle;
  if (pd) need(pd.life > 0 && pd.w > 0 && pd.damage > 0, 'cannon.puddle needs life, w and damage');
  const fl = json.charge.flood;
  if (fl) need(fl.life > 0 && fl.damage > 0 && fl.fromPhase >= 0, 'charge.flood needs life, damage and fromPhase');
  return json;
}

/**
 * @param {(path:string) => Promise<object>} getJson path relative to src/
 * @param {string} [id] boss id (data/enemies/<id>.json), default 'foreman'
 */
export async function loadBossContent(getJson, id) {
  const def = loadBossDef(await getJson(`./data/enemies/${id || 'foreman'}.json`));
  const [rig, template, ...clipJsons] = await Promise.all([
    getJson(`./data/rigs/${def.rig}.json`), getJson(`./data/templates/${def.template || 'foundry/boss_foreman_01.json'}`),
    ...def.clips.map((n) => getJson(`./data/clips/${def.rig}/${n}.json`)),
  ]);
  const clips = {};
  def.clips.forEach((n, i) => { clips[n] = clipJsons[i]; });
  return { def, rig, clips, template };
}

/**
 * The arena as a Level of one room (game/run.js shape). The exit portal wins the run (to: null);
 * boss.onDefeat should win it without the walk. room.boss = { x, y } is the boss spawn, feet px.
 */
export function buildForemanLevel(template, seed) {
  // The arena takes the Foundry Deck look (parallax hall, iron walls) under the biome id 'foreman'.
  const base = getBiome('foreman'), look = getBiome('foundry');
  const biomeDef = Object.freeze({
    ...base,
    // A colder hall than the Foundry rooms (round 6): the Scaffold Row ramps (gunmetal steel, as the
    // reference boss), steel-blue haze and backdrop, cold strip lights; the furnaces and pours stay warm.
    // With the Foundry ramps a rust-brown boss on a rust-brown wall read as one mass.
    palette: 'scaffold', paletteFallback: 'foundry',
    parallax: { ...look.parallax, zones: ['hud_blue', 'neon_cyan', 'hud_blue'] }, dressing: look.dressing, heroFlame: look.heroFlame, materials: look.materials,
    ambient: [0.07, 0.066, 0.085], ambientFloor: 0.42,
    fog: { color: [0.035, 0.05, 0.085], density: 0.08, falloff: 0.7, noiseScale: 1 / 56, scrollX: 0.04, scrollY: -0.06 },
    lightScript: { mode: 'authored', zones: ['neon_cyan', 'flame'], accent: 'hud_blue', stripRadius: 112, stripIntensity: 1.1 },
    decor: { railing: 1, cable: 0.35, drape: 0.2, crate: 0, barrel: 0, sign: 0, silhouette: true, truss: false, terminalGlow: 0 },
    graph: null,
  });
  const room = buildRoom(template, false, biomeDef);
  room.id = 0; room.type = ROOM_TYPE.BOSS; room.tag = 'boss'; room.depth = 0; room.onMainPath = true;
  const inP = room.portals.findIndex((p) => p.role === PORTAL_ROLE.IN), exitP = room.portals.findIndex((p) => p.role === PORTAL_ROLE.EXIT);
  Object.assign(room.portals[exitP], { to: null, rune: 0, secret: false, locked: false });
  const sp = room.spawnPoints.find((s) => s.kind === 'boss');
  room.boss = { x: sp.px, y: sp.py };
  const level = {
    biome: 'foreman', biomeDef, seed: seed >>> 0, runes: 0, rooms: [room], links: [],
    entrance: { room: 0, portal: inP }, exits: [{ room: 0, portal: exitP, to: null, rune: 0, secret: false, locked: false }],
    graph: null, borrowed: '', chips: 0,
  };
  decorate(level, biomeDef, createStream((hashString('foreman') ^ (seed | 0)) >>> 0));
  room.crates = [];                  // a bare arena: no barrels or boxes to snag a charge
  return level;
}

/**
 * A biome level whose exit room is a boss arena (the Lockkeeper: the Undercroft's last room). The
 * generated exit room is swapped for the arena built from content.template, in the same slot: same
 * room id, same link from the room before it, the same exits (to, rune, secret, locked) on the
 * arena's exit portals in template order. room.boss = feet px of the boss spawn, room.bossId = def.id.
 * The arena takes the level's own biome look; it is decorated on a stream of its own, so the rest of
 * the level is the same with and without it. Mutates and returns `level`.
 */
export function spliceBossArena(level, content) {
  const exitId = level.graph ? level.graph.exit : level.exits[0].room;
  const old = level.rooms[exitId], t = content.template;
  // Play-test (2026-12-03): the hero arrives on the side away from the door he left by. The arena's in door is
  // on its left; when the room before it is left by its left door, the arena is mirrored.
  const oldIn0 = old.portals.find((p) => p.role === PORTAL_ROLE.IN), from = oldIn0 && oldIn0.link && level.rooms[oldIn0.link.room].portals[oldIn0.link.portal];
  const room = buildRoom(t, !!(from && from.side === 'L'), level.biomeDef);
  room.id = old.id; room.type = old.type; room.tag = old.tag; room.depth = old.depth; room.onMainPath = old.onMainPath;
  room.portals = room.allPortals.slice();
  const inP = room.portals.findIndex((p) => p.role === PORTAL_ROLE.IN);
  const exitPs = [];
  room.portals.forEach((p, i) => { if (p.role === PORTAL_ROLE.EXIT) exitPs.push(i); });
  if (inP < 0 || exitPs.length < level.exits.length) throw new Error(`spliceBossArena: ${t.id} needs one in portal and ${level.exits.length} exit portals`);
  // The link into the old exit room now ends at the arena's in portal.
  const oldIn = old.portals.findIndex((p) => p.role === PORTAL_ROLE.IN);
  const back = old.portals[oldIn] && old.portals[oldIn].link;
  if (!back) throw new Error('spliceBossArena: the exit room has no linked in portal');
  room.portals[inP].link = { room: back.room, portal: back.portal };
  level.rooms[back.room].portals[back.portal].link = { room: room.id, portal: inP };
  for (const l of level.links) {
    if (l.toRoom === room.id) l.toPortal = inP;
    if (l.fromRoom === room.id) l.fromPortal = inP;
  }
  level.exits.forEach((e, k) => {
    const pi = exitPs[k];
    Object.assign(room.portals[pi], { to: e.to, rune: e.rune, secret: e.secret, locked: e.locked });
    e.portal = pi;
  });
  // Unused exit portals of the template are dropped (portal indices above stay valid: they come last).
  room.portals = room.portals.filter((p) => p.role !== PORTAL_ROLE.EXIT || p.to !== undefined);
  const sp = room.spawnPoints.find((s) => s.kind === 'boss');
  if (!sp) throw new Error(`spliceBossArena: ${t.id} has no boss spawn`);
  room.boss = { x: sp.px, y: sp.py };
  room.bossId = content.def.id;
  room.spawns = []; room.loot = [];
  decorateRoom(room, level.biomeDef, createStream((hashString(content.def.id) ^ (level.seed | 0)) >>> 0));
  room.crates = [];
  level.rooms[exitId] = room;
  return level;
}

/**
 * Lock 9's sluice gate (one-bone rig, feet at the bottom centre, 48 x 84 px): riveted steel leaves,
 * a painted 9, a hand wheel and a high-water line. It covers the arena's floor exit until the
 * Lockkeeper falls, then rises (main.js draws it at gateY - open * 84).
 */
export function lockGateRig() {
  const P = (shape, a, b, r0, layer, ramp, shade, extra) => ({ shape, bone: 'b', a, b, r0, layer, ramp, shade, flags: 50, ...(extra || {}) });
  const parts = [
    P('RBOX', [0, -42], [24, 42], 2, 0, 'steel', -3),                              // the leaf
    P('BOX', [0, -84], [26, 2.5], undefined, 1, 'steel', -1, { bevel: 0 }),        // top lip
    P('BOX', [-23, -42], [1.6, 41], undefined, 1, 'steel', -1, { bevel: 0 }),      // guides
    P('BOX', [23, -42], [1.6, 41], undefined, 1, 'steel', -1, { bevel: 0 }),
  ];
  for (const y of [-70, -50, -30, -10]) parts.push(P('BOX', [0, y], [21, 1.1], undefined, 1, 'steel', -2, { bevel: 0 }));   // ribs
  for (const y of [-78, -62, -46, -22, -6]) for (const x of [-19, 19]) parts.push(P('CIRCLE', [x, y], undefined, 1.1, 2, 'steel', 1));
  // the painted 9: a ring and a tail, in old hazard paint
  parts.push(P('ARC', [-1, -52], [0, -1], 7.5, 2, 'hazard', -2, { r1: 1.7, extra: 3.1, flags: 18 }));
  parts.push(P('CAPSULE', [6.5, -52], [5, -30], 1.7, 2, 'hazard', -2, { flags: 18 }));
  parts.push(P('CAPSULE', [5, -30], [-5, -27], 1.7, 2, 'hazard', -2, { flags: 18 }));
  // high-water line at 3.1 m, marked D
  parts.push(P('BOX', [0, -80], [21, 0.6], undefined, 2, 'rust', 1, { bevel: 0 }));
  // hand wheel
  parts.push(P('ARC', [12, -16], [0, -1], 4.5, 3, 'rust', 0, { r1: 0.9, extra: 3.1 }));
  parts.push(P('CAPSULE', [7.5, -16], [16.5, -16], 0.7, 3, 'rust', -1));
  parts.push(P('CAPSULE', [12, -20.5], [12, -11.5], 0.7, 3, 'rust', -1));
  parts.push(P('CIRCLE', [12, -16], undefined, 1.4, 4, 'steel', 1));
  return { id: 'lock_gate', boneCount: 1, bones: [{ name: 'b' }], parts };
}

/** One-bone emissive rigs: the slag glob, the floor shockwave and the wind-up cue (colours from def.fx). */
function dot(id, parts) { return { id, boneCount: 1, bones: [{ name: 'b' }], parts: parts.map((p) => ({ bone: 'b', flags: 8, ...p })) }; }
const globRig = (id, f) => dot(id + '_glob', [
  { shape: 'CAPSULE', a: [-6, 0], b: [0, 0], r0: 1.6, layer: 0, ramp: f.globOuter, shade: 0, emissive: 4 },
  { shape: 'CIRCLE', a: [0, 0], r0: 3.4, layer: 1, ramp: f.globCore, shade: 0, emissive: 4 },
  { shape: 'CIRCLE', a: [0.5, -0.5], r0: 1.4, layer: 2, ramp: f.globCore, shade: 2, emissive: 6 },
]);
const waveRig = (id, f) => dot(id + '_wave', [
  { shape: 'TRI', a: [1, -14], b: [-2, 0], r0: 6, layer: 0, ramp: f.wave, shade: -1, emissive: 3 },
  { shape: 'TRI', a: [-6, -8], b: [-8, 0], r0: 4, layer: 0, ramp: f.waveEdge, shade: 0, emissive: 3 },
  { shape: 'TRI', a: [3, -8], b: [1, 0], r0: 3, layer: 1, ramp: f.wave, shade: 2, emissive: 5 },
]);
const cueRig = (id, f) => dot(id + '_cue', [
  { shape: 'CIRCLE', a: [0, 0], r0: 2.5, layer: 0, ramp: f.cue, shade: 1, emissive: 2.5 },
  { shape: 'CAPSULE', a: [-7, 0], b: [7, 0], r0: 0.6, layer: 1, ramp: f.globCore, shade: 1, emissive: 2 },
  { shape: 'CAPSULE', a: [0, -7], b: [0, 7], r0: 0.6, layer: 1, ramp: f.globCore, shade: 1, emissive: 2 },
]);
/** The Lockkeeper's anchor hook (drawn pointing along +x: shank, crown, two flukes) and one chain link. */
const hookRig = (id) => ({ id: id + '_hook', boneCount: 1, bones: [{ name: 'b' }], parts: [
  { bone: 'b', shape: 'CIRCLE', a: [-7, 0], r0: 2.2, layer: 0, ramp: 'steel', shade: 0, flags: 50 },
  { bone: 'b', shape: 'CIRCLE', a: [-7, 0], r0: 1.0, layer: 1, ramp: 'cable', shade: -2, flags: 50 },
  { bone: 'b', shape: 'CAPSULE', a: [-6, 0], b: [5, 0], r0: 1.5, layer: 0, ramp: 'steel', shade: -1, flags: 50 },
  { bone: 'b', shape: 'CAPSULE', a: [-3, -3.5], b: [-3, 3.5], r0: 1.0, layer: 0, ramp: 'steel', shade: 0, flags: 50 },
  { bone: 'b', shape: 'ARC', a: [2, 0], b: [1, 0], r0: 5, r1: 1.4, extra: 1.25, layer: 1, ramp: 'rust', shade: 0, flags: 50 },
  { bone: 'b', shape: 'TRI', a: [1.2, -6.8], b: [3.5, -4], r0: 1.8, r1: 0.3, layer: 2, ramp: 'steel', shade: 1, flags: 50 },
  { bone: 'b', shape: 'TRI', a: [1.2, 6.8], b: [3.5, 4], r0: 1.8, r1: 0.3, layer: 2, ramp: 'steel', shade: 1, flags: 50 },
] });
const linkRig = (id) => ({ id: id + '_link', boneCount: 1, bones: [{ name: 'b' }], parts: [
  { bone: 'b', shape: 'ARC', a: [0, 0], b: [0, -1], r0: 1.6, r1: 0.6, extra: 3.1, layer: 0, ramp: 'steel', shade: 0, flags: 18 },
] });

function hitRecord(index, a, flags, kind, weapon) {
  return Object.freeze({
    index, damage: a.damage, kind, hitKind: kind === 'projectile' ? HIT_KIND.PROJECTILE : HIT_KIND.HEAVY,
    knockX: a.knockX || 0, knockY: a.knockY || 0, breach: 0, flags, boxes: Object.freeze([]), critRule: 'none', critMul: 1, weapon: weapon || 'foreman',
  });
}

const stub = () => ({ id: -1, alive: false, phase: 0, hp: 0, maxHp: 0, stub: true, update(dt, playerId) { void dt; void playerId; } });

/**
 * @param {object|null} world game/world.js store
 * @param {object|null} def loadBossDef result
 * @param {{x:number, y:number, w:number, h:number}|null} arena the room's inner rect, world px; y + h is the floor
 * @param {object} [opts] see the file header
 */
export function createBoss(world, def, arena, opts) {
  if (!def || !arena || !opts) return stub();
  const o = opts, actors = o.actors, combat = o.combat, bus = o.bus || null, vfx = o.vfx || null, clock = o.clock || null;
  let tiles = o.tiles, rigDraw = o.rigDraw || null;
  const floorY = arena.y + arena.h;
  const startX = o.x === undefined ? arena.x + arena.w * 0.7 : o.x, startY = o.y === undefined ? floorY : o.y;

  const rig = loadRig(o.rig);
  const table = {};
  for (let i = 0; i < ALL_CLIPS.length; i++) table[i] = loadClip(o.clips[ALL_CLIPS[i]] || o.clips[CLIP_FALLBACK[ALL_CLIPS[i]]], rig);
  const anim = createAnimator(rig, table, { autoSquash: false });
  const atCore = rigAttachIndex(rig, 'core'), atClaw = rigAttachIndex(rig, 'claw'), atEye = rigAttachIndex(rig, 'eye');
  const atHandRaw = rigAttachIndex(rig, 'hand'), atHand = atHandRaw >= 0 ? atHandRaw : atClaw;
  const fx = { ...FX_DEFAULT, ...(def.fx || {}) };
  const wpn = def.id;
  const assist = { mul: 1 };

  const actor = actors.spawn(Math.round(startX - def.w / 2), Math.round(startY - def.h), def.w, def.h,
    ACTOR_FLAG.COLLIDE_TILES | ACTOR_FLAG.GRAVITY);
  if (actor < 0) throw new Error('createBoss: no free actor');
  const id = world.create(ENTITY.BOSS, TEAM.ENEMY, actor);
  if (id < 0) { actors.kill(actor); throw new Error('createBoss: the entity store is full'); }

  const slamHit = hitRecord(0, def.slam, DMG_FLAG.HEAVY, 'heavy', wpn);
  const waveHit = hitRecord(1, { ...def.slam.wave, knockX: def.cannon.knockX, knockY: def.slam.knockY }, DMG_FLAG.HEAVY, 'heavy', wpn);
  const globHit = hitRecord(2, def.cannon, DMG_FLAG.PROJECTILE, 'projectile', wpn);
  const chargeHit = hitRecord(3, def.charge, DMG_FLAG.HEAVY, 'heavy', wpn);
  const sweepHit = hitRecord(4, def.sweep, DMG_FLAG.HEAVY, 'heavy', wpn);
  const thr = def.throw || null, puddle = def.cannon.puddle || null, flood = def.charge.flood || null;
  const throwHit = thr ? hitRecord(5, thr, DMG_FLAG.HEAVY, 'heavy', wpn) : null;
  // A puddle pops the hero up and out, like the Foundry's slag: one hit per puddle.
  const puddleHit = puddle ? hitRecord(6, { damage: puddle.damage, knockX: 60, knockY: 200 }, 0, 'heavy', wpn) : null;
  const floodHit = flood ? hitRecord(7, { damage: flood.damage, knockX: 60, knockY: 200 }, 0, 'heavy', wpn) : null;

  // Doubles that change per tick live in typed arrays.
  const S = new Float64Array(16);
  const T = 0, DUR = 1, GAP = 2, SHOT_T = 3, PREVX = 4, PREVY = 5, AIMX = 6, AIMY = 7, CLOSE = 8, RELOC = 9, HOOKX = 10, HOOKT = 11, HOOK0 = 12, CHARGE0 = 13, GLOW = 14;
  const weights = new Float32Array(BOSS_ATTACK_NAMES.length), since = new Uint8Array(BOSS_ATTACK_NAMES.length);
  const tgt = new Float32Array(4), v2 = new Float32Array(2), ray = new Float32Array(4);
  const cueBone = new Float32Array(4), globBone = new Float32Array(4), hookBone = new Float32Array([0, 0, 1, 0]);
  const gAlive = new Uint8Array(MAX_GLOBS), gx = new Float32Array(MAX_GLOBS), gy = new Float32Array(MAX_GLOBS), gvx = new Float32Array(MAX_GLOBS), gvy = new Float32Array(MAX_GLOBS), gLife = new Float32Array(MAX_GLOBS);
  const wAlive = new Uint8Array(MAX_WAVES), wx = new Float32Array(MAX_WAVES), wDir = new Int8Array(MAX_WAVES), wLife = new Float32Array(MAX_WAVES), wHit = new Uint8Array(MAX_WAVES);
  // Puddles: a floor strip [x0, x1] that pops the hero out once (pKind 0 sludge, 1 flood).
  const pAlive = new Uint8Array(MAX_PUDDLES), px0 = new Float32Array(MAX_PUDDLES), px1 = new Float32Array(MAX_PUDDLES), pLife = new Float32Array(MAX_PUDDLES), pHit = new Uint8Array(MAX_PUDDLES), pKind = new Uint8Array(MAX_PUDDLES);
  const animCtx = { vx: 0, vy: 0, onGround: true, facing: -1, x: startX, y: startY };

  let tgtAlive = false, playerId = -1, facing = -1, state = BOSS_STATE.INTRO, phase = 0, pendingPhase = 0;
  let attack = -1, attackCount = 0, lastPick = -1, prevPick = -1, relocDir = 0, slamsLeft = 0, shotsLeft = 0, shotN = 0, hitDone = 0, flash = 0, tick = 0, disposed = false, cueId = -1;
  /** The thrown hook: 0 in the hand, 1 going out, 2 caught at the end, 3 coming back. */
  let hookState = 0, hookDir = 1;
  let handles = null, globHandle = -1, waveHandle = -1, cueHandle = -1, hookHandle = -1, linkHandle = -1;
  const rampFx = (n) => (o.rampId ? o.rampId(n) : 0);
  let hp = def.hp;
  const maxHp = def.hp;
  S[T] = 0; S[DUR] = def.introTime; S[PREVX] = startX; S[PREVY] = startY;

  const rnd = () => (o.stream ? o.stream.float() : 0.5);
  const left = () => actors.x[actor];
  const cx = () => actors.x[actor] + def.w * 0.5;
  const fy = () => actors.y[actor] + def.h;
  // Lane ITEMS2: where she aims and walks; the holo decoy replaces it for a while (hits still test the real hero).
  const lure = { on: false, x: 0, y: 0 };
  const tcx = () => (lure.on ? lure.x : tgt[0] + tgt[2] * 0.5);
  const tcy = () => (lure.on ? lure.y : tgt[1] + tgt[3] * 0.5);
  const sound = (n, gain) => { if (o.sound) o.sound(n, cx(), fy() - 40, gain); };
  const shake = (t) => { const cam = o.camera; if (cam) cam.shake(t); };

  function setState(s, dur, clipId) {
    state = s; S[T] = 0; S[DUR] = dur;
    if (clipId !== undefined) anim.play(clipId, true);
  }
  function faceTarget() { const dx = tcx() - cx(); if (dx > 3) facing = 1; else if (dx < -3) facing = -1; }
  function phaseDef() { return def.phases[phase]; }

  anim.onEvent = (type) => { if (type === CLIP_EVENT.FOOTSTEP && state !== BOSS_STATE.GONE) { shake(state === BOSS_STATE.ATTACK ? 0.14 : 0.07); sound('crate_break', 0.5); if (vfx) vfx.hitSpark(cx() + facing * 14, fy() - 1, -facing, -1, 1); } };

  // ---- damage in --------------------------------------------------------------------------
  const handler = {
    hp,
    takeDamage(amount) {
      handler.hp = hp;
      if (state === BOSS_STATE.DEAD || state === BOSS_STATE.GONE || state === BOSS_STATE.INTRO || state === BOSS_STATE.ROAR || pendingPhase > phase) return 0;
      let dealt = amount;
      if (state === BOSS_STATE.STUN) dealt *= 1.25;
      const next = phase + 1;
      if (next < def.phases.length) {
        const floor = maxHp * def.phases[next].hpBelow;
        if (hp - dealt <= floor) { dealt = hp - floor; pendingPhase = next; }
      }
      if (dealt <= 0) return 0;
      hp -= dealt; if (hp < 0.5) hp = 0;
      handler.hp = hp; world.hp[id] = hp; flash = COMBAT.flashTicks;
      if (hp <= 0) die();
      return dealt;
    },
  };
  combat.register(id, TEAM.ENEMY, actor, hp, ENTITY.BOSS, TARGET_BITS);
  combat.setHandler(id, handler);
  world.x[id] = startX; world.y[id] = startY; world.w[id] = def.w; world.h[id] = def.h; world.hp[id] = hp; world.maxHp[id] = maxHp; world.flags[id] |= 1;
  if (bus) bus.emit(EVENT.SPAWN, id, ENTITY.BOSS, startX, startY);

  function die() {
    setState(BOSS_STATE.DEAD, def.deathTime, C.death);
    clearShots();
    actors.vx[actor] = 0;
    // As game/ai.js: combat emits HURT and KILL; the run's bookkeeping is ours. The world entity
    // stays until the death ends, so the room is not "clear" before the boss has fallen.
    const st = world.roomState;
    if (st) st.kills = (st.kills || 0) + 1;
    world.w[id] = 0;
    if (world.onKill) world.onKill(id, ENTITY.BOSS, 1, cx(), fy(), playerId);
    hookState = 0;
    if (def.deathFx === 'steam') {
      // She is not blown apart: the key hits the floor, the valves let go, steam and dirty water.
      shake(0.5); sound('explosion', 0.6); sound('crate_break', 1);
      if (o.particles) { o.particles.emit(EMITTER.SMOKE, cx(), fy() - 30, 0, -1, 14); o.particles.emit(EMITTER.SPLASH, cx(), fy() - 20, 0, -1, 16); }
    } else { shake(0.7); sound('explosion', 1); }
  }

  // ---- damage out -------------------------------------------------------------------------
  function strike(rec, x, y, dirX) {
    if (!tgtAlive || playerId < 0) return;
    boss.strikes++;
    if (combat.projectileHit(id, playerId, rec, x, y, dirX) === 1) boss.hitsLanded++;
  }
  /** A rect in front of the boss (def box, mirrored by facing) against the target box. */
  function boxHits(b) {
    const x = facing > 0 ? cx() + b.x : cx() - b.x - b.w, y = fy() + b.y;
    return tgtAlive && x < tgt[0] + tgt[2] && x + b.w > tgt[0] && y < tgt[1] + tgt[3] && y + b.h > tgt[1];
  }
  /** A heavy blow on the floor: fire and scrap for The Foreman, dirty water and grit for a def with impact 'water'. */
  function impact(x, y, r) {
    if (def.impact === 'water') {
      if (o.particles) { o.particles.emit(EMITTER.SPLASH, x, y, 0, -1, 18); o.particles.emit(EMITTER.DUST, x, y + 4, 0, -1, 10); o.particles.emit(EMITTER.DEBRIS_GREEN, x, y, 0, -1, 3); }
      if (vfx) vfx.glint(x, y, r * 0.8, rampSplash, 6, 0);
    } else if (vfx) vfx.explosion(x, y, r);
  }
  function clearShots() { gAlive.fill(0); wAlive.fill(0); pAlive.fill(0); }

  /** A floor strip that pops the hero out once. kind 0 sludge (a glob landed), 1 flood (behind a surge). */
  function addPuddle(x0, x1, life, kind) {
    let k = -1;
    for (let i = 0; i < MAX_PUDDLES; i++) if (!pAlive[i]) { k = i; break; }
    if (k < 0) { k = 0; for (let i = 1; i < MAX_PUDDLES; i++) if (pLife[i] < pLife[k]) k = i; }   // all wet: the oldest dries first
    const lo = arena.x + 2, hi = arena.x + arena.w - 2;
    pAlive[k] = 1; px0[k] = x0 < lo ? lo : x0; px1[k] = x1 > hi ? hi : x1; pLife[k] = life; pHit[k] = 0; pKind[k] = kind;
    boss.puddles++;
  }

  function spawnWave(x, dir) {
    for (let i = 0; i < MAX_WAVES; i++) {
      if (wAlive[i]) continue;
      wAlive[i] = 1; wx[i] = x; wDir[i] = dir; wLife[i] = def.slam.wave.life; wHit[i] = 0;
      return;
    }
  }
  function spawnGlob(n) {
    const c = def.cannon;
    const mx = cx() + facing * c.muzzle.x, my = fy() + c.muzzle.y;
    // 0, +1, -1, +2, -2 ... steps of `spread` around where the target is now.
    const k = n === 0 ? 0 : ((n + 1) >> 1) * (n & 1 ? 1 : -1);
    const ax = (tgtAlive ? tcx() : cx() + facing * 140) + k * c.spread, ay = tgtAlive ? tcy() : floorY - 12;
    let t = Math.abs(ax - mx) / c.speed; t = t < c.timeMin ? c.timeMin : t > c.timeMax ? c.timeMax : t;
    for (let i = 0; i < MAX_GLOBS; i++) {
      if (gAlive[i]) continue;
      gAlive[i] = 1; gx[i] = mx; gy[i] = my; gvx[i] = (ax - mx) / t; gvy[i] = (ay - my - 0.5 * c.gravity * t * t) / t; gLife[i] = 4;
      boss.globsFired++;
      break;
    }
    if (vfx) vfx.hitSpark(mx, my, facing, -0.5, 2);
    sound('drone_fire', 0.8); shake(0.12);
  }
  function splash(x, y) {
    const r = def.cannon.splash;
    if (vfx) {
      if (puddle) { if (o.particles) o.particles.emit(EMITTER.SPLASH, x, y - 2, 0, -1, 8); }
      else vfx.hitSpark(x, y - 2, 0, -1, 3);
      vfx.beam(x - r, y - 1, x + r, y - 1, rampSplash, 2, 6);
    }
    sound('crate_break', 0.7);
    if (tgtAlive) {
      const nx = x < tgt[0] ? tgt[0] : x > tgt[0] + tgt[2] ? tgt[0] + tgt[2] : x;
      const ny = y < tgt[1] ? tgt[1] : y > tgt[1] + tgt[3] ? tgt[1] + tgt[3] : y;
      if ((nx - x) * (nx - x) + (ny - y) * (ny - y) <= r * r) strike(globHit, nx, ny, tcx() >= x ? 1 : -1);
    }
    if (puddle && y >= floorY - 3) addPuddle(x - puddle.w / 2, x + puddle.w / 2, puddle.life, 0);
  }
  const rampDanger = o.rampId ? o.rampId('danger_red') : 18, rampFlame = o.rampId ? o.rampId('flame') : 13;
  const rampTele = def.fx ? rampFx(fx.telegraph) : rampDanger, rampSplash = def.fx ? rampFx(fx.splash) : rampFlame;
  const rampPuddle = def.fx ? rampFx(fx.puddle || fx.splash) : rampFlame, rampPuddleEdge = def.fx ? rampFx(fx.puddleEdge || fx.splash) : rampFlame;

  function stepShots(dt) {
    const c = def.cannon, w = def.slam.wave;
    for (let i = 0; i < MAX_GLOBS; i++) {
      if (!gAlive[i]) continue;
      gLife[i] -= dt;
      const x0 = gx[i], y0 = gy[i];
      gvy[i] += c.gravity * dt;
      const x1 = x0 + gvx[i] * dt, y1 = y0 + gvy[i] * dt;
      if (tgtAlive && segmentRect(x0, y0, x1, y1, tgt[0] - 3, tgt[1] - 3, tgt[2] + 6, tgt[3] + 6) >= 0) {
        gAlive[i] = 0; strike(globHit, x1, y1, gvx[i] < 0 ? -1 : 1);
        if (vfx) vfx.hitSpark(x1, y1, -gvx[i], -gvy[i], 2);
        continue;
      }
      if (tiles.rayDDA(x0, y0, x1, y1, ray)) { gAlive[i] = 0; splash(ray[0], ray[1]); continue; }
      if (gLife[i] <= 0) { gAlive[i] = 0; continue; }
      gx[i] = x1; gy[i] = y1;
    }
    for (let i = 0; i < MAX_WAVES; i++) {
      if (!wAlive[i]) continue;
      wLife[i] -= dt; wx[i] += wDir[i] * w.speed * dt;
      if (wLife[i] <= 0 || wx[i] < arena.x + 4 || wx[i] > arena.x + arena.w - 4) { wAlive[i] = 0; continue; }
      if (!wHit[i] && tgtAlive && wx[i] - w.w / 2 < tgt[0] + tgt[2] && wx[i] + w.w / 2 > tgt[0] && floorY - w.h < tgt[1] + tgt[3] && floorY > tgt[1]) {
        wHit[i] = 1; strike(waveHit, wx[i], floorY - 6, wDir[i]);
      }
    }
    // Puddles: a strip of dirty water on the floor, bubbling; a hero standing in it is popped out once.
    const onFloor = tgtAlive && tgt[1] + tgt[3] >= floorY - 2;
    for (let i = 0; i < MAX_PUDDLES; i++) {
      if (!pAlive[i]) continue;
      pLife[i] -= dt;
      if (pLife[i] <= 0) { pAlive[i] = 0; continue; }
      if (!pHit[i] && onFloor && tgt[0] + tgt[2] - 2 > px0[i] && tgt[0] + 2 < px1[i]) {
        pHit[i] = 1; strike(pKind[i] ? floodHit : puddleHit, tcx(), floorY - 3, tcx() >= (px0[i] + px1[i]) * 0.5 ? 1 : -1);
      }
    }
    if (hookState > 0) stepHook(dt);
    if (vfx && (puddle || flood)) drawPuddles();
  }

  /** The anchor on the floor: out to the wall (or its range), a short catch, then reeled back. Low: jump it. */
  function stepHook(dt) {
    const b = thr.box;
    if (hookState === 1) {
      S[HOOKX] += hookDir * thr.speed * dt;
      const wall = hookDir > 0 ? arena.x + arena.w - b.w * 0.5 - 2 : arena.x + b.w * 0.5 + 2;
      if ((hookDir > 0 ? S[HOOKX] >= wall : S[HOOKX] <= wall) || Math.abs(S[HOOKX] - S[HOOK0]) >= thr.range) {
        if (hookDir > 0 ? S[HOOKX] > wall : S[HOOKX] < wall) S[HOOKX] = wall;
        hookState = 2; S[HOOKT] = thr.hold;
        shake(0.25); sound('crate_break', 0.9);
        if (vfx) vfx.hitSpark(S[HOOKX] + hookDir * 6, floorY - 6, -hookDir, -0.6, 2);
      }
    } else if (hookState === 2) {
      S[HOOKT] -= dt;
      if (S[HOOKT] <= 0) { hookState = 3; sound('enemy_alert', 0.6); }
    } else {
      S[HOOKX] -= hookDir * thr.returnSpeed * dt;
      if (hookDir > 0 ? S[HOOKX] <= cx() + 12 : S[HOOKX] >= cx() - 12) { hookState = 0; return; }
    }
    if ((tick & 3) === 0 && hookState !== 2 && o.particles) o.particles.emit(EMITTER.DUST, S[HOOKX], floorY - 1, -hookDir, -0.3, 1);
    // One hit going out, one coming back.
    const bit = hookState === 3 ? 8 : 4;
    if (!(hitDone & bit) && tgtAlive) {
      const x0 = S[HOOKX] - b.w * 0.5, y0 = floorY - b.h;
      if (x0 < tgt[0] + tgt[2] && x0 + b.w > tgt[0] && y0 < tgt[1] + tgt[3] && floorY > tgt[1]) {
        hitDone |= bit; strike(throwHit, S[HOOKX], floorY - b.h * 0.5, hookState === 3 ? -hookDir : hookDir);
      }
    }
  }

  // ---- the state machine -------------------------------------------------------------------
  function startAttack(kind, follow) {
    const p = phaseDef();
    attack = kind; hitDone = 0;
    faceTarget();
    const a = def[BOSS_ATTACK_NAMES[kind]];
    // The close sweep is a short read already: later phases shave less off it.
    const mul = kind === BOSS_ATTACK.SWEEP ? Math.max(0.9, p.telegraphMul) : p.telegraphMul;
    const dur = (follow ? a.followTelegraph : a.telegraph) * (follow ? 1 : mul) * assist.mul;
    S[CLOSE] = 0;
    setState(BOSS_STATE.TELEGRAPH, dur, WINDUP_CLIP[kind]);
    actors.vx[actor] = 0;
    S[AIMX] = tcx(); S[AIMY] = tcy();
    if (!follow) boss.attacksStarted[kind]++;
    if (bus) bus.emit(EVENT.TELEGRAPH, id, kind, Math.round(dur / DT), 0);
  }

  /** Free floor between the boss and the arena wall on side dir (1 right, -1 left), px. */
  function roomOn(dir) { return dir > 0 ? arena.x + arena.w - left() - def.w : left() - arena.x; }

  /**
   * Weighted pick from the phase list. Distance and height shape the weights, the same attack is
   * less likely twice and never three times running, and the first attack of a phase is the best
   * fit (a readable opener). Never `sweep`: that one answers a hero who stays in close.
   */
  function chooseAttack() {
    const p = phaseDef(), dx = tcx() - cx(), adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
    const high = tgt[1] + tgt[3] < floorY - 20;                 // on a platform
    weights.fill(0);
    for (let i = 0; i < p.attacks.length; i++) weights[BOSS_ATTACK_NAMES.indexOf(p.attacks[i])] += 1;
    // A slam on a far target would miss; a charge needs a run-up and floor to run on; slag reaches anywhere.
    weights[BOSS_ATTACK.SLAM] *= adx > def.slam.reach + 40 ? 0.1 : adx <= def.slam.reach ? 1.6 : 0.8;
    weights[BOSS_ATTACK.CANNON] *= (adx < 70 ? 0.6 : adx > 150 ? 1.8 : 1.2) * (high ? 2.2 : 1);
    weights[BOSS_ATTACK.CHARGE] *= adx < 60 || roomOn(dir) < 80 ? 0 : high ? 0.35 : 1.2;
    weights[BOSS_ATTACK.SWEEP] = 0;
    // The anchor runs along the floor: a hero on a platform is already out of its way.
    weights[BOSS_ATTACK.THROW] *= high ? 0.2 : adx < 40 ? 0.5 : 1.4;
    // Each pick an attack sits out makes it likelier; the one just used is less likely, never three in a row.
    for (let i = 0; i < weights.length; i++) { const n = since[i] < 6 ? since[i] : 6; weights[i] *= 1 + 0.5 * n + 0.15 * n * n; }
    if (lastPick >= 0) { weights[lastPick] *= lastPick === prevPick ? 0 : 0.4; }
    let sum = 0, best = BOSS_ATTACK.SLAM;
    for (let i = 0; i < weights.length; i++) { sum += weights[i]; if (weights[i] > weights[best]) best = i; }
    let k = best;
    if (sum > 0 && attackCount > 0) {
      let r = rnd() * sum;
      for (k = 0; k < weights.length - 1; k++) { r -= weights[k]; if (r < 0 && weights[k] > 0) break; }
      if (weights[k] <= 0) k = best;
    } else if (sum <= 0) k = adx > def.slam.reach + 40 ? BOSS_ATTACK.CANNON : BOSS_ATTACK.SLAM;
    attackCount++;
    prevPick = lastPick; lastPick = k;
    for (let i = 0; i < since.length; i++) if (since[i] < 255) since[i]++;
    since[k] = 0;
    return k;
  }

  function telegraphTick() {
    const mw = assist.mul > 1 ? 2 : 1;                         // thicker warning lines on a touch screen
    const dur = S[DUR], remain = dur - S[T];
    if (attack === BOSS_ATTACK.CANNON) {
      if (remain > 0.2 && tgtAlive) { faceTarget(); S[AIMX] = tcx(); S[AIMY] = tcy(); }
      if (vfx) vfx.beam(cx() + facing * def.cannon.muzzle.x, fy() + def.cannon.muzzle.y, S[AIMX], S[AIMY], rampTele, mw, 2);
    } else if (attack === BOSS_ATTACK.SWEEP) {
      // Floor marker on both sides, ends blinking: the swing covers the floor around him.
      if (vfx) {
        const b = def.sweep.box, x0 = cx() + b.x, x1 = cx() + b.x + b.w, top = floorY + b.y;
        vfx.beam(x0, floorY - 2, x1, floorY - 2, rampTele, mw, 2);
        if ((tick & 4) === 0) { vfx.beam(x0, floorY - 2, x0, top, rampTele, mw, 2); vfx.beam(x1, floorY - 2, x1, top, rampTele, mw, 2); }
      }
    } else if (attack === BOSS_ATTACK.THROW) {
      // A dashed line along the floor to where the anchor will stop, the dashes crawling outward; the chain rattles.
      if (vfx) {
        const x0 = cx() + facing * 14, wall = facing > 0 ? Math.min(arena.x + arena.w - 4, x0 + thr.range) : Math.max(arena.x + 4, x0 - thr.range);
        const len = Math.abs(wall - x0), off = (tick >> 1) % 12;
        for (let d = off; d < len; d += 12) { const e = d + 6 < len ? d + 6 : len; vfx.beam(x0 + facing * d, floorY - 2, x0 + facing * e, floorY - 2, rampTele, mw, 2); }
        if ((tick & 4) === 0) vfx.beam(wall, floorY - 2, wall, floorY - 14, rampTele, mw, 2);
      }
      if ((tick % 9) === 0) sound('enemy_alert', 0.25);
    } else if (vfx) {
      // Floor marker over what the attack will cover.
      const reach = attack === BOSS_ATTACK.SLAM ? def.slam.reach : arena.w;
      let x1 = cx() + facing * reach;
      if (x1 < arena.x) x1 = arena.x; else if (x1 > arena.x + arena.w) x1 = arena.x + arena.w;
      vfx.beam(cx(), floorY - 2, x1, floorY - 2, rampTele, mw, 2);
      if (attack === BOSS_ATTACK.SLAM) { if ((tick & 4) === 0) vfx.beam(x1, floorY - 2, x1, floorY - 26, rampTele, mw, 2); }
      else if ((tick & 7) === 0) vfx.hitSpark(cx() - facing * 20, fy() - 4, -facing, -0.6, 1);
    }
    if (S[T] >= dur) beginAttack();
  }

  function beginAttack() {
    if (attack === BOSS_ATTACK.SLAM) {
      setState(BOSS_STATE.ATTACK, def.slam.active + 0.05, C.slam);
    } else if (attack === BOSS_ATTACK.CANNON) {
      shotsLeft = phaseDef().globs; shotN = 0; S[SHOT_T] = 0.03;
      setState(BOSS_STATE.ATTACK, shotsLeft * def.cannon.interval + 0.2, C.cannon);
    } else if (attack === BOSS_ATTACK.SWEEP) {
      setState(BOSS_STATE.ATTACK, def.sweep.active + 0.05, C.sweep);
    } else if (attack === BOSS_ATTACK.THROW) {
      // The state lasts until the hook is back in her hand (stepHook); 8 s is only a guard.
      hookDir = facing; S[HOOK0] = S[HOOKX] = cx() + facing * 16; hookState = 1;
      setState(BOSS_STATE.ATTACK, 8, C.throw);
      shake(0.2); sound('drone_fire', 0.7);
    } else {
      S[CHARGE0] = cx();
      setState(BOSS_STATE.ATTACK, def.charge.maxTime, C.charge);
      sound('explosion', 0.5);
    }
  }

  /** The flood behind a surge (def.charge.flood, from its phase on): the floor she dragged herself over stays wet. */
  function floodBehind() {
    if (!flood || phase < flood.fromPhase) return;
    const a = S[CHARGE0], b = cx();
    if (Math.abs(b - a) > 24) addPuddle(Math.min(a, b), Math.max(a, b), flood.life, 1);
  }

  function recover(t) { setState(BOSS_STATE.RECOVER, t, C.idle); actors.vx[actor] = 0; }

  function attackTick(dt) {
    if (attack === BOSS_ATTACK.SLAM) {
      actors.vx[actor] = 0;
      if (S[T] >= 3 / 60 && !(hitDone & 2)) {          // the claw lands on tick 3 of the clip
        hitDone |= 2;
        const ix = cx() + facing * def.slam.wave.start;
        shake(0.55); sound('explosion', 0.9);
        impact(ix, floorY - 6, 14);
        if (phaseDef().shockwave) { spawnWave(ix, 1); spawnWave(ix, -1); }
      }
      if ((hitDone & 2) && !(hitDone & 1) && boxHits(def.slam.box)) { hitDone |= 1; strike(slamHit, tcx(), tcy(), facing); }
      if (S[T] >= S[DUR]) {
        if (slamsLeft > 1) { slamsLeft--; startAttack(BOSS_ATTACK.SLAM, true); }
        else recover(def.slam.recover * (phase === 2 ? 0.85 : 1));
      }
    } else if (attack === BOSS_ATTACK.SWEEP) {
      actors.vx[actor] = 0;
      if (S[T] >= 2 / 60 && !(hitDone & 2)) {          // the crane comes through on tick 2 to 4 of the clip
        hitDone |= 2;
        shake(0.35); sound('explosion', 0.6);
        if (vfx) { const b = def.sweep.box; vfx.hitSpark(cx() + b.x + 8, floorY - 4, -1, -0.4, 2); vfx.hitSpark(cx() + b.x + b.w - 8, floorY - 4, 1, -0.4, 2); }
      }
      if ((hitDone & 2) && !(hitDone & 1) && S[T] <= def.sweep.active && boxHits(def.sweep.box)) {
        hitDone |= 1; strike(sweepHit, tcx(), tcy(), tcx() >= cx() ? 1 : -1);   // thrown away from him, either side
      }
      if (S[T] >= S[DUR]) {
        // From phase 2 a hero who got out in front of him eats a quick follow-up slam.
        if (phaseDef().sweepFollow && tgtAlive && Math.abs(tcx() - cx()) < def.slam.reach + 30) { slamsLeft = 1; startAttack(BOSS_ATTACK.SLAM, true); }
        else recover(def.sweep.recover);
      }
    } else if (attack === BOSS_ATTACK.CANNON) {
      S[SHOT_T] -= dt;
      if (shotsLeft > 0 && S[SHOT_T] <= 0) { spawnGlob(shotN++); shotsLeft--; S[SHOT_T] += def.cannon.interval; }
      if (S[T] >= S[DUR]) recover(def.cannon.recover);
    } else if (attack === BOSS_ATTACK.THROW) {
      actors.vx[actor] = 0;
      if (hookState === 0 || S[T] >= S[DUR]) { hookState = 0; recover(thr.recover * (phase === 2 ? 0.8 : 1)); }
    } else {
      const c = def.charge;
      actors.vx[actor] = facing * (c.speed + c.speedPerPhase * phase);
      if (!hitDone && boxHits(c.box)) { hitDone = 1; strike(chargeHit, tcx(), tcy(), facing); }
      // A surge pushes a wall of dirty water ahead of her.
      if (c.wave && (tick & 1) === 0 && o.particles) o.particles.emit(EMITTER.SPLASH, cx() + facing * (def.w * 0.5 + 4), floorY - 4, facing, -1, 3);
      const atWall = facing > 0 ? left() + def.w >= arena.x + arena.w - 2 : left() <= arena.x + 2;
      if (atWall) {
        actors.vx[actor] = 0; shake(0.8); sound('explosion', 1);
        if (c.wave) { if (o.particles) o.particles.emit(EMITTER.SPLASH, facing > 0 ? arena.x + arena.w - 4 : arena.x + 4, floorY - 10, -facing, -1, 20); }
        else if (vfx) vfx.explosion(facing > 0 ? arena.x + arena.w - 2 : arena.x + 2, floorY - 40, 18);
        boss.stuns++;
        floodBehind();
        setState(BOSS_STATE.STUN, c.stun, C.stun);
      } else if (S[T] >= S[DUR]) { floodBehind(); recover(c.recover); }
    }
  }

  /**
   * Between attacks: walk in to keepDistance, step back when the hero is closer than that, walk
   * out of a corner, and answer a hero who stays beside him with the close sweep.
   */
  function approachTick(dt) {
    const p = phaseDef(), dx = tcx() - cx(), adx = Math.abs(dx), sw = def.sweep;
    const near = tgtAlive && adx < sw.range && tgt[1] + tgt[3] > floorY + sw.box.y;   // beside him, low enough to be swept
    S[CLOSE] = near ? S[CLOSE] + dt : Math.max(0, S[CLOSE] - dt * 0.5);
    S[GAP] -= dt;
    if (near && S[CLOSE] >= p.sweepAfter * assist.mul) { slamsLeft = 0; startAttack(BOSS_ATTACK.SWEEP, false); return; }
    let want = 0;
    if (S[RELOC] > 0) {
      S[RELOC] -= dt;
      facing = relocDir;
      want = relocDir * def.relocate.speed;
      if (roomOn(-relocDir) >= def.relocate.clear) S[RELOC] = 0;
      if (S[GAP] < 0.15) S[GAP] = 0.15;                      // finish the walk out before the next attack
    } else {
      faceTarget();
      if (tgtAlive && adx > def.keepDistance) want = facing * p.walk;
      else if (tgtAlive && adx < def.keepDistance * 0.85 && roomOn(-facing) > 10) want = -facing * p.walk * def.backStep;
    }
    actors.vx[actor] = want;
    anim.play(want !== 0 ? C.walk : C.idle);
    if (S[GAP] <= 0 && tgtAlive) {
      const k = chooseAttack();
      slamsLeft = k === BOSS_ATTACK.SLAM ? p.slams : 0;
      startAttack(k, false);
    }
  }

  function toApproach() {
    setState(BOSS_STATE.APPROACH, 0, C.idle); S[GAP] = phaseDef().gap;
    // Backed into a wall (a charge, or stepping away from the hero): walk out toward the middle.
    const l = roomOn(-1), r = roomOn(1);
    if (Math.min(l, r) < def.corner) { relocDir = l < r ? 1 : -1; S[RELOC] = def.relocate.time; }
  }

  function enterPhase() {
    phase = pendingPhase; attackCount = 0; slamsLeft = 0; clearShots(); hookState = 0;
    actors.vx[actor] = 0;
    setState(BOSS_STATE.ROAR, def.roarTime, C.roar);
    if (bus) bus.emit(EVENT.BOSS_PHASE, id, phase, 0, 0);
    shake(0.6); sound('explosion', 0.8); sound('drone_charge', 1);
    if (def.deathFx === 'steam') { if (o.particles) { o.particles.emit(EMITTER.SMOKE, cx() - facing * 14, fy() - def.h + 6, 0, -1, 12); o.particles.emit(EMITTER.SPLASH, cx(), fy() - 24, 0, -1, 14); } }
    else if (vfx) { vfx.explosion(cx() - 16, fy() - 70, 10); vfx.explosion(cx() + 14, fy() - 44, 8); }
    boss.phaseChanges++;
  }

  function physics(dt) {
    let v = actors.vy[actor] + 1250 * dt;
    if (v > 360) v = 360;
    actors.vy[actor] = v;
    if (actors.moveX(actor, actors.vx[actor] * dt, tiles, null)) actors.vx[actor] = 0;
    if (actors.moveY(actor, actors.vy[actor] * dt, tiles, null)) actors.vy[actor] = 0;
  }

  const boss = {
    id, stub: false, def, actor,
    get alive() { return state !== BOSS_STATE.DEAD && state !== BOSS_STATE.GONE; },
    /** 0, 1, 2. */
    get phase() { return phase; },
    get hp() { return hp; }, get maxHp() { return maxHp; },
    get state() { return state; }, get stateName() { return BOSS_STATE_NAMES[state]; }, get stateTime() { return S[T]; },
    get attack() { return attack; }, get facing() { return facing; },
    /** Feet centre. */
    get x() { return state === BOSS_STATE.GONE ? S[PREVX] : cx(); }, get y() { return state === BOSS_STATE.GONE ? floorY : fy(); },
    /** True once the death has played out and onDefeat has been called. */
    get defeated() { return state === BOSS_STATE.GONE; },
    animator: anim, rig,
    /** Globs in flight (alive, x, y, vx, vy) and floor waves (alive, x, dir): read-only. */
    globs: { alive: gAlive, x: gx, y: gy, vx: gvx, vy: gvy }, waves: { alive: wAlive, x: wx, dir: wDir },
    // counters for tests
    attacksStarted: [0, 0, 0, 0, 0], puddles: 0, strikes: 0, hitsLanded: 0, globsFired: 0, phaseChanges: 0, stuns: 0,
    /** Zoom-to-fit hint, written each update: the view centre that holds both fighters, and the zoom (<= 1) that would. */
    cameraHint: { x: startX, y: startY - 56, zoom: 1, active: true },

    /** Wind-up and close-sweep stretch (1 = as authored; main sets more on a touch screen). */
    get assist() { return assist.mul; }, set assist(v) { assist.mul = v > 0.5 && v < 2 ? v : 1; },
    /** The thrown anchor: state 0 in hand, 1 out, 2 caught, 3 back; x on the floor. */
    get hook() { return { state: hookState, x: S[HOOKX], dir: hookDir }; },
    /** Puddles on the floor now: [{ x0, x1, life, kind }]. Tests only (allocates). */
    puddleList() { const out = []; for (let i = 0; i < MAX_PUDDLES; i++) if (pAlive[i]) out.push({ x0: px0[i], x1: px1[i], life: pLife[i], kind: pKind[i] }); return out; },

    /** Lane ITEMS2: aim at (x, y) instead of the hero (the holo decoy); call setLure() to end it. */
    setLure(x, y) { lure.on = x !== undefined; if (lure.on) { lure.x = x; lure.y = y; } },
    get lured() { return lure.on; },
    /** Lane ITEMS2: a stasis field slows the boss (1 = normal). */
    slow: 1,
    /** Lane ITEMS2: destroy globs within r of (x, y); onCut(bossId) per glob. Returns the count. */
    cutShots(x, y, r, onCut) {
      let n = 0;
      for (let i = 0; i < MAX_GLOBS; i++) {
        if (!gAlive[i] || (gx[i] - x) * (gx[i] - x) + (gy[i] - y) * (gy[i] - y) > r * r) continue;
        gAlive[i] = 0; n++;
        if (onCut) onCut(id);
        if (vfx) vfx.hitSpark(gx[i], gy[i], -gvx[i], -gvy[i], 2);
      }
      return n;
    },
    setTarget(x, y, w, h, isAlive) { tgt[0] = x; tgt[1] = y; tgt[2] = w; tgt[3] = h; tgtAlive = !!isAlive; },
    setTiles(t) { tiles = t; },
    setRigDraw(rd) { rigDraw = rd; handles = null; },

    /** One fixed tick. dt = the enemy time group's dt (0 freezes). */
    update(dt, pid) {
      playerId = pid;
      if (disposed || state === BOSS_STATE.GONE || dt <= 0) return;
      tick++;
      if (flash > 0) flash--;
      const edt = (clock && clock.dtFor ? clock.dtFor(TIMEGROUP.ENEMY, id) : dt) * boss.slow;
      S[PREVX] = cx(); S[PREVY] = fy();
      stepShots(dt * boss.slow);
      if (edt <= 0) { animCtx.vx = 0; anim.update(0, animCtx); return; }
      S[T] += edt;
      if (pendingPhase > phase && state !== BOSS_STATE.DEAD) enterPhase();
      switch (state) {
        case BOSS_STATE.INTRO:
          if (tgtAlive) faceTarget();
          if (S[T] >= S[DUR]) toApproach();
          break;
        case BOSS_STATE.APPROACH: approachTick(edt); break;
        case BOSS_STATE.TELEGRAPH: telegraphTick(); break;
        case BOSS_STATE.ATTACK: attackTick(edt); break;
        case BOSS_STATE.RECOVER: case BOSS_STATE.STUN: case BOSS_STATE.ROAR:
          actors.vx[actor] = 0;
          if (S[T] >= S[DUR]) toApproach();
          break;
        case BOSS_STATE.DEAD:
          actors.vx[actor] = 0;
          if (def.deathFx === 'steam') {
            // Valves letting go one after another: steam off her back, dirty water at her feet.
            if (o.particles && S[T] < S[DUR] - 0.4 && (tick % 9) === 0) { o.particles.emit(EMITTER.SMOKE, cx() - facing * (8 + rnd() * 14), fy() - 20 - rnd() * 30, 0, -1, 4); o.particles.emit(EMITTER.SPLASH, cx() + (rnd() - 0.5) * 30, fy() - 4, 0, -1, 3); }
            if ((tick % 23) === 0 && S[T] < S[DUR] - 0.7) { shake(0.12); sound('crate_break', 0.5); }
          } else if (vfx && S[T] < S[DUR] - 0.7 && (tick % 11) === 0) { vfx.explosion(cx() + (rnd() - 0.5) * 56, fy() - 10 - rnd() * 74, 9 + rnd() * 10); shake(0.3); sound('explosion', 0.7); }
          if (S[T] >= S[DUR]) { finish(); return; }
          break;
        default: break;
      }
      physics(edt);
      // keep inside the arena
      if (actors.x[actor] < arena.x) actors.x[actor] = arena.x;
      else if (actors.x[actor] + def.w > arena.x + arena.w) actors.x[actor] = Math.floor(arena.x + arena.w - def.w);
      world.x[id] = cx(); world.y[id] = fy();
      combat.facing[id] = facing;
      animCtx.vx = actors.vx[actor]; animCtx.facing = facing; animCtx.x = cx(); animCtx.y = fy();
      anim.update(edt, animCtx);
      if (def.glow && atEye >= 0 && vfx && (tick & 1) === 0 && (state === BOSS_STATE.TELEGRAPH || state === BOSS_STATE.ROAR)) glowTick();
      const h = boss.cameraHint;
      const px = tgtAlive ? tcx() : cx();
      h.x = (cx() + px) * 0.5; h.y = floorY - 64;
      const need = Math.abs(cx() - px) + 140;
      h.zoom = need > 480 ? Math.max(0.85, 480 / need) : 1;
    },

    /** Queue the boss, its shots and its wind-up cue (between rigDraw.begin() and the batcher upload). */
    submit(alpha) {
      if (!rigDraw || disposed) return;
      if (!handles) {
        handles = rigDraw.registerRig(rig) + 1; globHandle = rigDraw.registerRig(globs); waveHandle = rigDraw.registerRig(waves); cueHandle = rigDraw.registerRig(cues);
        if (def.hook) { hookHandle = rigDraw.registerRig(hookRig(def.id)); linkHandle = rigDraw.registerRig(linkRig(def.id)); }
      }
      if (state === BOSS_STATE.GONE && def.corpse) {
        // She sat down where she fell and stays there, dim.
        rigDraw.submit(handles - 1, anim.bones, S[PREVX], S[PREVY], facing, LAYER.PROP, 0, 0, 0, 0, 0);
      }
      if (state !== BOSS_STATE.GONE) {
        const x = S[PREVX] + (cx() - S[PREVX]) * alpha, y = S[PREVY] + (fy() - S[PREVY]) * alpha;
        const dead = state === BOSS_STATE.DEAD;
        if (!(dead && S[DUR] - S[T] < 0.5 && (tick & 2))) {
          let em = 0, lift = 1;
          // A hit brightens his own ramps one step and glows a little; no swap to the pale ramp,
          // so the rig never turns into a white blob under a combo (round 5 review, item 4).
          if (flash > 0) { em = FLASH_EMISSIVE; lift = 2; }
          else if (state === BOSS_STATE.STUN && (tick & 8)) lift = 2;
          if (dead) lift = 0;
          rigDraw.submit(handles - 1, anim.bones, x, y, facing, LAYER.ENEMY, id, 0, 0, lift, em);
          if (state === BOSS_STATE.TELEGRAPH && ((tick >> 2) & 1)) {
            anim.attachPos(attack === BOSS_ATTACK.SLAM ? atClaw : attack === BOSS_ATTACK.CANNON ? atCore : attack === BOSS_ATTACK.THROW ? atHand : atEye, v2);
            const k = tick * 0.12;
            cueBone[2] = Math.cos(k); cueBone[3] = Math.sin(k);
            rigDraw.submit(cueHandle, cueBone, v2[0], v2[1], 1, LAYER.PICKUP, GLOB_ENTITY, 0, 0, 0, Math.round(4 * Math.min(1, S[T] / S[DUR])));
          }
          if (hookHandle >= 0 && !dead) submitHook();
        }
      }
      const back = (1 - alpha) * DT;
      for (let i = 0; i < MAX_GLOBS; i++) {
        if (!gAlive[i]) continue;
        const l = Math.hypot(gvx[i], gvy[i]) || 1;
        globBone[2] = gvx[i] / l; globBone[3] = gvy[i] / l;
        rigDraw.submit(globHandle, globBone, gx[i] - gvx[i] * back, gy[i] - gvy[i] * back, 1, LAYER.PICKUP, GLOB_ENTITY, 0, 0, 0, 0);
      }
      for (let i = 0; i < MAX_WAVES; i++) {
        if (!wAlive[i]) continue;
        globBone[2] = wDir[i]; globBone[3] = 0;
        rigDraw.submit(waveHandle, globBone, wx[i], floorY, wDir[i], LAYER.PICKUP, GLOB_ENTITY, 0, 0, (tick >> 2) & 1, 0);
      }
    },

    /** The boss bar of ui/hud.js. */
    writeHud(h) {
      if (disposed || state === BOSS_STATE.GONE) { h.bossMax = 0; return; }
      h.bossName = def.name; h.bossHp = Math.ceil(hp); h.bossMax = maxHp;
    },

    /** Pull the follow camera toward the middle of the fight. Call every tick, before camera.update. */
    applyCamera(camera) {
      if (cueId >= 0) { camera.removeCue(cueId); cueId = -1; }
      if (disposed || state === BOSS_STATE.GONE) return;
      const h = boss.cameraHint;
      cueId = camera.addCue(h.x, h.y, 2000, 2001, 0.8);
    },

    /**
     * Give back the actor, the combat target and the world entity (room swap, new game).
     * @param {boolean} [keepWorld] the world entity is already gone, or about to be cleared
     */
    dispose(keepWorld) {
      if (disposed) return;
      disposed = true; clearShots();
      if (state !== BOSS_STATE.GONE) release(!!keepWorld);
      if (cueId >= 0 && o.camera) o.camera.removeCue(cueId);
      cueId = -1;
    },
  };
  const globs = globRig(def.id, fx), waves = waveRig(def.id, fx), cues = cueRig(def.id, fx);

  /** The anchor and its chain: hanging from her hand, or out on the floor with the chain paid out behind it. */
  function submitHook() {
    anim.attachPos(atHand, v2);
    const hx = v2[0], hy = v2[1];
    let ax, ay, ex, ey;
    if (hookState === 0) {
      ax = hx; ay = Math.min(hy + def.hook.hang, floorY - 4);
      hookBone[2] = 0; hookBone[3] = 1;
      ex = ax; ey = ay - 7;
    } else {
      ax = S[HOOKX]; ay = floorY - 5;
      hookBone[2] = hookDir; hookBone[3] = 0;
      ex = ax - hookDir * 7; ey = ay;
    }
    rigDraw.submit(hookHandle, hookBone, Math.round(ax), Math.round(ay), 1, LAYER.ENEMY, GLOB_ENTITY, 0, 0, 0, 0);
    const dx = ex - hx, dy = ey - hy, len = Math.hypot(dx, dy);
    let n = Math.floor(len / 4.5);
    if (n > MAX_LINKS) n = MAX_LINKS;
    const sag = hookState === 0 ? 0 : Math.min(10, len * 0.06);
    for (let k = 1; k < n; k++) {
      const t = k / n;
      let y = hy + dy * t + Math.sin(t * Math.PI) * sag;
      if (y > floorY - 2) y = floorY - 2;
      globBone[2] = k & 1 ? 1 : 0; globBone[3] = k & 1 ? 0 : 1;
      rigDraw.submit(linkHandle, globBone, Math.round(hx + dx * t), Math.round(y), 1, LAYER.ENEMY, GLOB_ENTITY, 0, 0, 0, 0);
    }
  }

  /** The porthole flares through a wind-up and a phase roar (the rig's own porthole glows the rest of the time). */
  function glowTick() {
    anim.attachPos(atEye, v2);
    const g = def.glow, rp = rampFx(g.ramp);
    let r = g.radius;
    if (state === BOSS_STATE.TELEGRAPH) r *= 0.6 + 0.8 * Math.min(1, S[T] / (S[DUR] || 1));
    else r *= 1.4;
    vfx.glint(v2[0], v2[1], r, rp, 3, state === BOSS_STATE.TELEGRAPH && S[DUR] - S[T] < 0.25 ? 4 : 0);
  }

  /** Puddles drawn as low strips: a dirty fill line and a bright skin that flickers as it dries. */
  function drawPuddles() {
    for (let i = 0; i < MAX_PUDDLES; i++) {
      if (!pAlive[i]) continue;
      if (pLife[i] < 0.6 && (tick & 2)) continue;
      vfx.beam(px0[i], floorY - 1, px1[i], floorY - 1, rampPuddle, 2, 2);
      vfx.beam(px0[i] + 2, floorY - 3, px1[i] - 2, floorY - 3, rampPuddleEdge, 1, 2);
      if (o.particles && (tick % 13) === (i % 13)) o.particles.emit(EMITTER.SPLASH, px0[i] + (px1[i] - px0[i]) * rnd(), floorY - 3, 0, -1, 1);
    }
  }

  function release(keepWorld) {
    actors.kill(actor);
    if (combat.unregister) combat.unregister(id);
    if (!keepWorld && world.alive[id] && world.kind[id] === ENTITY.BOSS) world.destroy(id);
  }
  function finish() {
    S[PREVX] = cx(); S[PREVY] = fy();
    state = BOSS_STATE.GONE; boss.cameraHint.active = false;
    release(false);
    if (o.onDefeat) o.onDefeat();
  }

  anim.play(C.roar, true);
  animCtx.facing = facing;
  anim.update(0, animCtx);
  return boss;
}
