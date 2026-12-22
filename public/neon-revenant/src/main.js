// main.js: boot, wiring and the harness hook. Director-owned (lane TD).
//
// WAVE 3 BUILD (integrator 2, 2026-12-02): a playable run. Title, Undercroft (3 to 4 rooms), Scaffold Row
// (4 to 6 rooms), each forward portal opening when the room's enemies are dead, then a run-complete screen.
// Lanes K (templates, generateLevel) and L (run, meta, interact) are wired. The hand-written P1 room stays
// as the harness scene 'room' (old tests and tools); the game and the scene 'level' play the run.
// Integrator 1: one room that plays. Wired lanes: A (GL core), B (runtime),
// C (frame graph, parallax city, bloom, present, HUD layer), D (lights, shadows, flood GI, composite),
// E (palette, rig draw), F (terrain, decor), G (rig, clips, animator), H (physics), I (player, combat,
// feel, camera, items), J (AI, enemy view), L (entity store, pickups), M (particles, vfx, forward FX,
// rain), N (audio, music), O (font, HUD, menus), P (profiler), Q (hero and enemy rigs and clips).
// Stand-ins that remain, each marked `P1`, used by the scene 'room' only:
//   - the hand-written game/p1room.js with a fixed spawn list
//   - the P1 run counters, a small object in this file
// Signatures: docs/CONTRACTS.md. Integration notes: docs/log/INTEGRATION.md.

import config, {
  INTERNAL_W, INTERNAL_H, LOW_W, LOW_H, TILE as TILE_PX,
  QUALITY, QUALITY_DEFAULT, DT, BINDINGS, LOOP, POOLS, TICK_RATE,
} from './config.js';
import * as contracts from './contracts.js';
import { createContext, onContextLost, onContextRestored, observeResize } from './gl/context.js';
import { createRegistry } from './gl/resources.js';
import { createProgramSet, defineChunk } from './gl/shaders.js';
import { createBatcher } from './gl/batch.js';
import { createLoop } from './core/loop.js';
import { createRng } from './core/rng.js';
import { createClock } from './core/time.js';
import { createBus } from './core/events.js';
import { createInput } from './core/input.js';
import * as save from './core/save.js';
import { createPalette } from './render/palette.js';
import { createRigDraw, rigProgramDef, registerSdfChunks } from './render/rigdraw.js';
import { createFrameGraph, frameGraphProgramDefs } from './render/framegraph.js';
import { createLights } from './render/lights.js';
import { createOccluder, occluderProgramDefs } from './render/light/occluder.js';
import { createShadowAtlas, shadowAtlasProgramDefs } from './render/light/shadowatlas.js';
import { createDirect, directProgramDefs } from './render/light/direct.js';
import { createGI, giProgramDefs } from './render/light/gi.js';
import { createComposite, compositeProgramDefs } from './render/composite.js';
import { createTerrain, terrainProgramDef, registerMaterialChunks } from './render/terrain.js';
import { createDecor, decorProgramDef, DECOR_LIGHT_FLOATS } from './render/decor.js';
import { createFxDraw, fxProgramDefs } from './render/fxdraw.js';
import { createParticles, EMITTER } from './game/particles.js';
import { createVfx } from './game/vfx.js';
import { loadRig, rigAttachIndex } from './art/rig.js';
import { loadClip } from './art/clip.js';
import { createAnimator } from './art/animator.js';
import { createTiles } from './physics/tiles.js';
import { createActors } from './physics/actor.js';
import { createAudio } from './audio/engine.js';
import { loadBank, soundId } from './audio/bank.js';
import { createMusic } from './audio/music.js';
import { createProfiler, runPerf } from './dev/profiler.js';
import { buildP1Room } from './game/p1room.js';
import { createWorld } from './game/world.js';
import { createPlayer, PSTATE, PSTATE_NAMES } from './game/player.js';
import { createCombat } from './game/combat.js';
import { createFeel } from './game/feel.js';
import { createCamera } from './game/camera.js';
import { loadItems, itemDef, ITEM_FILES, STARTING_LOADOUT, createGrenades, applyScroll, MAX_GRENADES, LOOT_POOL } from './game/items.js';
import { createAI, AI, AI_NAMES } from './game/ai.js';
import { loadEnemyContent, createEnemyView, spawnFromRecord, spawnEnemy, loadEnemyDef } from './game/enemies.js';
import { heatMods, bossDefAtHeat, HEAT_RULES } from './game/heat.js';
import { createFrozenRain, SHARD_STATE, FROZEN_TUNE } from './game/frozenrain.js';
import { recordBody, normalizeBody, bodyReward, bodyStyle, bodyBiome, placeBody, standPoint, bodyEnemyJson, bodyClips } from './game/lastbody.js';
import { createPickups } from './game/pickups.js';
import { loadTemplateLibrary, generateLevel } from './world/generate.js';
import { walkCollision } from './world/traversal.js';
import { biomeFrameParams } from './world/biomes.js';
import { createRun, usableSave, RUN_PHASE } from './game/run.js';
import { loadMeta } from './game/meta.js';
import { createInteract, IKIND, RUNE_NAMES } from './game/interact.js';
import { createMapScreen, mapLayout, syncVisited } from './ui/map.js';
import { createRunScreens } from './ui/runscreens.js';
import { createFont } from './ui/font.js';
import { createUi, uiProgramDefs } from './ui/draw.js';
import { createHud } from './ui/hud.js';
import { createMenus } from './ui/menus.js';
import { cue } from './audio/cues.js';
import { createBoss, loadBossContent, buildForemanLevel, spliceBossArena, lockGateRig } from './game/boss.js';
import { createLoadout, LOOT_TUNE } from './game/loadout.js';
import { createSkills } from './game/skills.js';
import { createArsenal, arsenalRigDefs, RAMP_RGB } from './game/arsenal.js';
import { AUGMENTS, AUGMENT_IDS } from './game/augments.js';
import { ITEM_INFO } from './game/items.js';
import { ICON } from './ui/icons.js';
import { createGear } from './game/gear.js';                 // lane ITEMS2: new item types
import { createGearView } from './ui/gearview.js';          // lane ITEMS2: their drawing, preview cards, armory
import { createStory, talkHolds } from './game/story.js';
import { createStoryWorld, BARK_KIND, barkRoll } from './game/storyworld.js';
import { createSpeech } from './ui/speech.js';
import { createDanger } from './ui/danger.js';
import { createCodex } from './ui/codex.js';
import { createTutor, TUTOR_REWARD, BOSS_HINT_TICKS } from './game/tutor.js';
import { createTutorCard, createTutorAid } from './ui/tutorcard.js';
import { createLessonsPage } from './ui/lessons.js';

const { ACTION, LAYER, TIMEGROUP, BATCH, ANIM, CLIP_EVENT, LIGHT_FLAG, DEBUG_VIEWS, EVENT, ENTITY, TEAM, PICKUP, FLOAT_TEXT, PORTAL_ROLE } = contracts;

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
const bootEl = document.getElementById('boot');
const query = new URLSearchParams(location.search);
const HARNESS = !!query.get('harness');
/** Enemies spawn in the real game. Harness loads are an empty room unless asked (old picture tests). */
const ENEMIES_DEFAULT = query.has('enemies') ? query.get('enemies') !== '0' : !HARNESS;
const HUD_ON = query.get('hud') !== '0';
/** The run always has enemies unless the page says ?enemies=0 (or a load passes enemies: false). */
const RUN_ENEMIES_DEFAULT = query.get('enemies') !== '0';
/**
 * Wave 1C cold open: a first visit (no save of any kind) does not boot to the title. The run waits in the
 * Undercroft entrance next to two Wire Rats, and the first key, click or tap plays it. ?coldopen=1 forces the
 * cold open, ?coldopen=0 boots to the title as a returning visit does. Never on harness pages or ?scene=room.
 */
const COLD_Q = query.get('coldopen');
const COLD_RATS = [112, 140];             // px ahead of the hero where the two Wire Rats stand
const LOGO_IN = 40, LOGO_HOLD = 150, LOGO_OUT = 60;   // ticks: the logo over play after the cold open's first kill

/** Everything the lanes create, by name. Filled in by boot(); null until wired. */
const sys = {
  ctx: null, registry: null, programs: null, batcher: null,           // lane A
  loop: null, rng: null, clock: null, bus: null, input: null,         // lane B
  frameGraph: null, present: null, parallax: null,                    // lane C
  lights: null, occluder: null, shadowAtlas: null, direct: null, gi: null, composite: null, // lane D
  palette: null, rigDraw: null,                                       // lane E
  terrain: null, decor: null, waterDraw: null,                        // lane F
  tiles: null, walkTiles: null, actors: null, solids: null, spatial: null, projectiles: null, // lane H (walkTiles: the hero's grid, world/traversal.js)
  world: null, run: null, meta: null, level: null, pickups: null, interact: null, // lanes K, L (run: the real run, or the P1 counters in the scene 'room')
  player: null, combat: null, feel: null, camera: null, grenades: null, // lane I
  loadout: null, skills: null,                                        // lane LOOT
  gear: null, gearView: null, codex: null,                            // lane ITEMS2
  ai: null, enemyView: null, boss: null,                              // lane J
  particles: null, vfx: null, fxDraw: null,                           // lane M
  audio: null, music: null,                                           // lane N
  font: null, ui: null, hud: null, menus: null,                       // lane O
  profiler: null,                                                     // lane P
  tutor: null, tutorCard: null, tutorAid: null, lessonsPage: null,    // lane TUTOR
  lessonsLayout: null,                                                // lane TUTOR: rects of the lessons page (tests)
  animator: null,                                                     // lane G (the hero's)
};

const state = {
  tick: 0,
  scene: /** @type {string|null} */ (null),
  quality: QUALITY[QUALITY_DEFAULT],
  scripted: /** @type {number[]|null} */ (null),   // actions held by __pv.setInput
  wired: /** @type {string[]} */ ([]),             // lanes wired so far
  debugView: /** @type {string|null} */ (null),
  frame: 0,
  inPerf: false,
  lightsVisible: 0,
};

/** Reused view record: filled once per rendered frame. */
const view = { camX: 0, camY: 0, camIntX: 0, camIntY: 0, camFracX: 0, camFracY: 0, zoom: 1, tick: 0, alpha: 0, backW: 0, backH: 0 };

function status(text, isError) {
  if (!bootEl) return;
  bootEl.textContent = text;
  bootEl.className = isError ? 'err' : '';
}

// ---------------------------------------------------------------------------
// Game state of the P1 room.
// ---------------------------------------------------------------------------
const hero = {
  rig: null, rigHandle: -1, clips: null,
  actor: -1,
  attachFlame: 0, attachHand: 3, attachTip: 1, attachBase: 2, attachChest: 6,
  light: -1,                                   // the hero's own warm light (lights id)
};
const HERO_ENTITY = 1;
const DEATH_SCREEN_TICKS = 75;                 // from the killing blow to the death screen
const HERO_FLASH_EMISSIVE = 10;                // extra emissive byte of the hit flash (as game/enemies.js)
const v2 = new Float32Array(2);
const oneBone = new Float32Array([0, 0, 1, 0]);
const oneBoneMirror = new Float32Array([0, 0, -1, 0]);   // FIX8: rigdraw needs mirrored bones when facing < 0
let room = null;
let paletteDef = null;
let biomePalettes = null;                       // R5-biomes: ramp sets by biome.palette
let roomW = 0, roomH = 0;
let enemyContent = null;
let bossContent = null;
/** Lane BOSSES: every boss's content by id (bossContent above is The Foreman's). */
const bossContents = {};
/** Lock 9's gate over the Lock Chamber's floor exit: rig handle, feet px, 0 shut .. 1 up. */
const gate = { rig: -1, on: false, x: 0, y: 0, open: 0, opening: false };
/** Wind-ups and the close-sweep patience on a touch screen (game/boss.js boss.assist). */
const TOUCH_BOSS_ASSIST = 1.15;
let rampPale = 5;
/** Rig handles of the small emissive props drawn through the rig drawer: pickups by PICKUP kind, the grenade. */
const pickupRig = new Int32Array(16).fill(-1);
let grenadeRig = -1;
/** Lane LOOT: rig handles of floor item pods by glow ramp name, the ally drone and the cryo mine. */
const podRig = {};
let droneRig = -1, mineRig = -1;
/** Lane ARSENAL: rig handles of shots, the turret and the aegis pane by arsenal draw kind; a rotating one-bone scratch. */
const arsenalRig = {};
const spinBone = new Float32Array([0, 0, 1, 0]);
/** Camera proxy for systems made once (the camera is remade per load). */
const camProxy = { shake(t) { if (sys.camera) sys.camera.shake(t); } };
function lootLight(x, y, r, R, G, B, i, ticks) { if (sys.lights) sys.lights.flash(x, y, r, R, G, B, i, ticks); }
const GLOW_RGB = { flame: [1.0, 0.48, 0.1], neon_cyan: [0.21, 0.84, 0.91], neon_green: [0.24, 1.0, 0.54], neon_magenta: [1.0, 0.25, 0.82], neon_purple: [0.48, 0.24, 1.0], hud_blue: [0.16, 0.55, 1.0] };
function lootGlow(x, y, ramp) { const c = GLOW_RGB[ramp] || GLOW_RGB.neon_cyan; lootLight(x, y, 40, c[0], c[1], c[2], 1.1, 1); }

/** What is in play, and the play-test switches. */
const game = {
  mode: 'p1',         // 'p1': the hand-written room (scene 'room'); 'run': the generated run (scene 'level', the game)
  enemies: ENEMIES_DEFAULT,
  god: false,
  deathT: 0,          // ticks since the hero died
  restarts: 0,
  seed: 1,
  skillCooldown: 0,   // full cooldown of skill 1, s (HUD ring)
  won: 0,             // 1 while the run-complete screen is up
  wonT: 0,            // ticks it has been up
  roomsCleared: 0,    // ROOM_CLEAR events of this run
  swapped: false,     // applyRoom() ran inside this tick
  decorDirty: false,  // the room's decor and lights must be rebuilt (a portal opened)
  banner: '', bannerT: 0,   // one line at the top centre (biome name, ROOM CLEAR), ticks left
  musicState: 'explore',    // what the music was last told (kept in the harness too, where there is no music)
  aggroHold: 0,       // ticks the combat layer stays on after the last enemy lost interest
  uses: 0,            // lane TUTOR: things used with the use button since the page loaded
  tutorReps: 0,       // lane TUTOR: repetitions already sounded
  // wave 1C: the cold open
  cold: 0,            // 1 while the cold-open run waits for the first key or tap (the sim is held)
  coldRun: false,     // the run in play began as a cold open
  logoT: 0,           // ticks the logo has been up over play (0: not up)
  firstKillTicks: -1, // run ticks from the first key to the cold open's first kill (-1: none yet)
  firstInputMs: -1,   // ms from page load to the first key or tap that played the cold open
  coldCalm: false,    // FIX11: the cold open's rats hold their attacks until the ATTACK prompt or the hero's first swing
  logoWait: false,    // FIX11: the first kill is in; the logo comes up once nothing is fighting the hero
  bodyId: -1,         // jam twist: world id of your last body while it stands in the loaded room
  bodyBiome: '',      // the biome whose arrival line about the body was said this run
  iceShown: false,    // jam twist: the FROZEN RAIN banner was shown this run
};
/** Wave 1C: a key, click or tap arrived while the cold open waits (read and cleared by stepSim). */
let coldKey = false;
const ACTION_IDS = Object.values(ACTION);
/** P1 run counters, in the shape the HUD and pickups read. The scene 'room' uses them; the run uses game/run.js. */
const p1run = { gold: 0, cells: 0, flask: 0, flaskMax: 2, scrolls: [0, 0, 0], timeTicks: 0, kills: 0, meta: null };
/** The active run record: p1run, or theRun (game/run.js) in mode 'run'. */
let run = p1run;
/** Lane L's run and what belongs to it. Made once in boot(). */
let theRun = null, runKill = null, templateLib = null;
/** Jam twist (game/lastbody.js): the hero rig and clip JSON, and the body's enemy type per style, made on first use. */
const heroBody = { rig: null, clips: {} }, bodyTypes = {};
const BODY_WIN_BANNER = 'YOU TOOK IT BACK';
/** Jam twist (game/frozenrain.js): a parry freezes the rain; ice to stand on; a swing sends it flying. */
const frozenRain = createFrozenRain();
let frozenSwings = 0, iceRig = -1;
const iceBone = new Float32Array([0, 0, 1, 0]);
const songs = {};
const BANNERS = { foreman: 'THE FOREMAN', undercroft: 'UNDERCROFT', scaffold: 'SCAFFOLD ROW', bazaar: 'NEON BAZAAR', foundry: 'FOUNDRY DECK', clear: 'ROOM CLEAR' };
/** Event counts since the last load or restart (play-tests assert on these). */
const counters = { hits: 0, playerHits: 0, hurts: 0, playerHurts: 0, kills: 0, parries: 0, dodges: 0, telegraphs: 0, staggers: 0, floatTexts: 0, pickups: 0, bits: 0, deaths: 0, shots: 0,
  shieldBreaks: 0, heartbeats: 0, edgeArrows: 0 };   // wave 1A

/** P1 spawn list (feet centre, px). Lane K's templates and lane L's run.js replace it. */
const P1_SPAWNS = [
  { kind: 'brawler', px: 37 * TILE_PX + 8, py: 13 * TILE_PX, facing: -1 },   // low walkway, right tower
  { kind: 'brawler', px: 12 * TILE_PX, py: 17 * TILE_PX, facing: 1 },        // sub-floor, left
  { kind: 'trooper', px: 5 * TILE_PX, py: 13 * TILE_PX, facing: 1 },         // low walkway, left tower
  { kind: 'drone', px: 24 * TILE_PX, py: 3 * TILE_PX, air: true },           // top of the open shaft: out of sight from the spawn
];

function playSound(name, x, y, gain) { if (sys.feel) sys.feel.sound(name, x, y, gain); }

// Streams handed to systems that live across loads: load() replaces sys.rng, these follow it.
let aiRng = null, lootRng = null;
const aiStream = { float() { return aiRng.float(); } };
const lootStream = { u32() { return lootRng.u32(); } };
// The AI is created once and vfx once per load: the AI talks to whichever vfx is current.
const aiRamps = { danger_red: 18 };
const aiVfx = {
  get ramps() { return sys.vfx ? sys.vfx.ramps : aiRamps; },
  beam(x0, y0, x1, y1, ramp, width, ticks) { sys.vfx.beam(x0, y0, x1, y1, ramp, width, ticks); },
  hitSpark(x, y, dirX, dirY, power) { sys.vfx.hitSpark(x, y, dirX, dirY, power); },
  telegraphArc(x, y, radius, a0, a1, ticks) { sys.vfx.telegraphArc(x, y, radius, a0, a1, ticks); },
};

// ---- bus listeners (module-level functions: nothing is created per tick)
function onFloatText(id, amount, x, y) { counters.floatTexts++; sys.vfx.floatText(x, y, id, 0, amount); if (id === FLOAT_TEXT.DODGE) counters.dodges++; }
function onHit(attackerId) { counters.hits++; if (attackerId === HERO_ENTITY) counters.playerHits++; }
function onHurt(targetId, dmg, dirX, src) {
  counters.hurts++;
  if (targetId !== HERO_ENTITY) return;
  counters.playerHurts++;
  // Wave 1A: a hit from something off-screen puts an arrow on that edge.
  if (src >= 0 && sys.danger && sys.camera) {
    const b = sys.boss, isBoss = b && src === b.id, wx = isBoss ? b.x : sys.world.x[src], wy = (isBoss ? b.y : sys.world.y[src]) - 12;
    if (sys.danger.hurt(wx, wy, sys.camera.x - INTERNAL_W / 2, sys.camera.y - INTERNAL_H / 2)) counters.edgeArrows++;
  }
}
function onKillEvent() { counters.kills++; }
function onParry(defender) {
  counters.parries++;
  // Jam twist: the hero's parry freezes the rain (not an enemy's block, not while the hero is dead).
  const pl = sys.player;
  if (defender !== HERO_ENTITY || !pl || pl.dead || !sys.walkTiles) return;
  if (frozenRain.trigger(pl.x, pl.y, pl.facing, sys.walkTiles, sys.tiles) > 0 || frozenRain.frozen > 0) {
    frozenSwings = pl.attacks;
    if (!game.iceShown) { game.iceShown = true; game.banner = 'FROZEN RAIN'; game.bannerT = 120; }   // once a run: name the twist
    if (sys.camera) sys.camera.shake(0.25);
    playSound('pickup_cell', pl.x, pl.y, 0.9);
  }
}
/** A flying ice shard at (x, y): the first enemy or boss it touches takes the damage. True when it hit. */
function iceHit(x, y, r, dir) {
  const ai = sys.ai;
  for (let i = 0; i < ai.count; i++) {
    if (!ai.alive[i] || ai.state[i] === AI.DEAD) continue;
    const d = ai.defs[i];
    if (x + r < ai.bx[i] || x - r > ai.bx[i] + d.w || y + r < ai.by[i] || y - r > ai.by[i] + d.h) continue;
    sys.combat.damage(ai.eid[i], ICE_DAMAGE, dir, 140, 50, contracts.DMG_FLAG.PROJECTILE, HERO_ENTITY);
    return true;
  }
  const b = sys.boss;
  if (b && b.alive && Math.abs(x - b.x) < b.def.w / 2 + r && y < b.y + r && y > b.y - b.def.h - r) {
    sys.combat.damage(b.id, ICE_DAMAGE, dir, 0, 0, contracts.DMG_FLAG.PROJECTILE, HERO_ENTITY);
    return true;
  }
  return false;
}
const ICE_DAMAGE = FROZEN_TUNE.damage;
const ICE_AIM_RANGE = 200;
const iceTarget = { x: 0, y: 0 };
/** Where a shard at (x, y) flying the way dir faces aims: the middle of the nearest enemy or boss in front, or null. */
function iceAim(x, y, dir) {
  const ai = sys.ai;
  let best = ICE_AIM_RANGE * ICE_AIM_RANGE, found = false;
  for (let i = 0; i < ai.count; i++) {
    if (!ai.alive[i] || ai.state[i] === AI.DEAD) continue;
    const d = ai.defs[i], ex = ai.bx[i] + d.w / 2, ey = ai.by[i] + d.h / 2, dx = ex - x, dy = ey - y;
    if (dx * dir < 8) continue;
    const q = dx * dx + dy * dy;
    if (q < best) { best = q; iceTarget.x = ex; iceTarget.y = ey; found = true; }
  }
  const b = sys.boss;
  if (b && b.alive) {
    const ey = b.y - b.def.h / 2, dx = b.x - x, dy = ey - y, q = dx * dx + dy * dy;
    if (dx * dir >= 8 && q < best) { iceTarget.x = b.x; iceTarget.y = ey; found = true; }
  }
  return found ? iceTarget : null;
}
function onTelegraph(id, attack, ticks) { if (!barked.has(id)) { barked.add(id); storyBark(id, 'see', 20); } counters.telegraphs++; if (ticks > 30) playSound('drone_charge', sys.world.x[id], sys.world.y[id], 0.5); else playSound('enemy_alert', sys.world.x[id], sys.world.y[id], 0.5); }
function onStagger() { counters.staggers++; }
function onPickup(kind, amount, x, y) {
  counters.pickups++;
  if (kind === PICKUP.BITS) { counters.bits += amount; playSound('pickup_bit', x, y, 0.6); } else playSound('pickup_cell', x, y, 0.8);
}
function onPlayerDie(x, y, killer) {
  if (game.mode === 'run') {
    let by = '';
    if (sys.boss && killer === sys.boss.id) by = sys.boss.def.id;
    else { const sl = sys.ai.slotOf(killer); if (sl >= 0) by = sys.ai.defs[sl].id; }
    sys.story.setLast(theRun.biomeId, by);
  }
  counters.deaths++; game.deathT = 0; playSound('death', x, y, 1);
  // Jam twist: this body waits in the next run (meta is saved by theRun.die()).
  if (game.mode === 'run' && theRun.level) sys.meta.lastBody = recordBody({ biomeId: theRun.biomeId, room: theRun.room, runNo: runNo(), loadout: sys.loadout.serialize() });
  if (game.mode === 'run') { theRun.die(); if (sys.music) sys.music.stinger('death'); }   // cells in hand are lost, meta is saved
}
function onRoomClear() {
  if (game.mode === 'run' && theRun.room) { sys.loadout.onRoomClear(theRun.room); skillReward(theRun.room); }   // lane LOOT: augment offers
  game.roomsCleared++; game.decorDirty = true;
  if (!(game.bannerT > 0 && game.banner === BODY_WIN_BANNER)) { game.banner = BANNERS.clear; game.bannerT = 150; }   // jam twist: the body's banner stays up
  cue.roomClear();
}
/**
 * FIX7 (finding 4): the first biome's first combat room on the main path leaves a skill pod when it is
 * cleared, so every run meets a second skill early. The skill is one the hero does not carry, picked from
 * the run seed. On the floor by the hero (never in the air). Once per room (room state).
 */
function skillReward(rm) {
  if (theRun.biomesEntered !== 1 || !rm.onMainPath || rm.tag !== 'combat' || !theRun.level) return;
  const st = rm.state || (rm.state = {});
  if (st.skillPod) return;
  let first = null;
  for (const r of theRun.level.rooms) if (r.onMainPath && r.tag === 'combat' && (!first || r.depth < first.depth)) first = r;
  if (first !== rm) return;
  st.skillPod = true;
  const S = sys.loadout.state, pool = LOOT_POOL.skill.filter((id) => id !== S.skill1 && id !== S.skill2);
  if (!pool.length) return;
  const id = pool[(contracts.hash2i(theRun.seed | 0, 0x5c111) >>> 0) % pool.length];
  const pl = sys.player, t = sys.tiles;
  const y0 = Math.floor(pl.y);
  const floorAt = (x) => {               // the top of the first floor under (x, hero feet), or -1
    if (t.solidAt(x, y0 - 6) || t.solidAt(x, y0 - 14)) return -1;                   // that spot is in a wall
    for (let y = y0 - 4; y < y0 + 160; y++) if (t.solidAt(x, y) || t.atPx(x, y) === contracts.TILE.ONEWAY) return (y >> 4) << 4;
    return -1;
  };
  for (const d of [28, -28, 16, -16, 0]) {
    const x = Math.round(pl.x + pl.facing * d), y = floorAt(x);
    if (y >= 0) { sys.loadout.drop(id, x, y); return; }
  }
}
// ---------------------------------------------------------------------------
// Lane STORY (docs/STORY_BIBLE.md): lines for moments the run already has. Words only: nothing here changes a run.
// ---------------------------------------------------------------------------
/** The next new run plays the opening (the title's START RUN on a save that has never seen it). */
let storyOpening = false;
const storyBoss = { id: '', dead: false };
/** Wave 1A: ticks the fight stays held after a story line goes, so the one-tick gap before a queued
 *  line cannot start a wind-up that is called off the next tick (and the reader gets a beat). */
const TALK_GRACE = 15;
let talkHeld = 0;
/** FIX11 (round 11, finding 2): the line that holds the fight is the boss's own (owner 'boss'); ticks it has held
 *  her past her intro or roar; the most it may (1.5 s). */
let talkBoss = false, bossTalkT = 0;
const BOSS_TALK_MAX = 90;
const COLD_QUIET = 1200;   // FIX11: no ambient PA line over the first prompts until the first kill or 20 s (an idle player still hears it)
const barked = new Set();
const storyIn = { x: 0, y: 0, dead: false, aggro: 0, pressed: false, skip: false, slams: 0, charged: 0, holdPA: false };
const TERM_LETTER = { undercroft: 'U', scaffold: 'S', bazaar: 'B', foundry: 'F', cathedral: 'C', spire: 'P' };
const RUNE_LINE = { [contracts.RUNE.MAG_GRIPS]: 'RUNE.MAG', [contracts.RUNE.PHASE_DASH]: 'RUNE.PHASE', [contracts.RUNE.GRAPPLE_LINE]: 'RUNE.GRAPPLE', [contracts.RUNE.CORE_OVERLOAD]: 'RUNE.CORE' };
/** The run being played, counted from 1 (meta counts runs that ended). */
function runNo() { return (sys.meta.runs | 0) + 1; }
/** Queue a story line. FIX8: it is marked seen by speech.onShow once it was on screen, not here. */
function storySay(e, opts) { if (!e) return false; return sys.speech.say(e, opts); }
/** interact.onTerminal: the biome's next terminal line, as a bubble over the terminal. */
function storyTerminal(x, y) {
  const b = theRun ? theRun.biomeId : '', L = TERM_LETTER[b];
  if (!L) return '';
  sys.story.setContext(runNo(), b, '', 0);
  const e = sys.story.pickUnseen('TERM.' + L);
  if (!e) return '';
  storySay(e, { anchor: 'world', wx: x, wy: y - 30, owner: 'term', now: true });
  return e.lines.join(' ');
}
/** The title's sub line after a win (bible 11.1). */
function titleSubline() {
  const w = sys.meta.wins | 0, e = sys.story.line(w >= 3 ? 'TITLE.W3' : w >= 1 ? 'TITLE.W1' : '');
  sys.menus.subline = e ? e.lines.join('  ') : '';
}
/** A boss is in its intro: its line, by how often you have met it (bible 11.9). */
function storyBossIntro(id) {
  const st = sys.story;
  if (id !== 'lockkeeper' && id !== 'foreman') return;
  const kills = st.boss(id).kills, met = st.bossMet(id);
  st.meet(id);
  storyBoss.id = id; storyBoss.dead = false;
  const e = id === 'lockkeeper' ? st.line(met === 1 ? 'LOCK.intro.first' : kills > 0 ? 'LOCK.intro.killed' : 'LOCK.intro.again')
    : st.line(met === 1 ? 'FORE.intro.first' : runNo() >= 4 ? 'FORE.intro.rui' : 'FORE.intro.again');
  storySay(e, { anchor: 'top', owner: 'boss', now: true, speaker: id });          // TUTOR: play-test 2, clear of boss and hero
  // Moru's fifth box plays before the last boss of this build (bible 14.4).
  if (id === 'foreman') { st.setContext(runNo(), 'foundry', '', 0); st.cx.beforeFinal = true; const m = st.pick('MORU.5', { onceOnly: true }); st.cx.beforeFinal = false; if (m) storySay(m, { anchor: 'top', owner: 'moru' }); }
}
function onBossPhase(bossId, phase) {
  const id = storyBoss.id;
  if (!id || storyBoss.dead) return;
  const e = sys.story.line((id === 'lockkeeper' ? 'LOCK.' : 'FORE.') + (phase >= 2 ? 'p3' : 'p2'));
  storySay(e, { anchor: 'top', owner: 'boss', now: true, speaker: id });
}
/** The boss has fallen: its last line, the Lattice's note, and for the Lockkeeper, Moru's first box. */
function storyBossDown() {
  const st = sys.story, id = storyBoss.id;
  storyBoss.dead = true;
  const kills = st.bossKilled(id);
  if (id === 'lockkeeper') {
    storySay(st.line(kills === 1 ? 'LOCK.death.first' : 'LOCK.death.again'), { anchor: 'top', owner: 'boss', now: true, speaker: id });
    st.setContext(runNo(), 'undercroft', '', 0);
    const lat = st.pick('LAT.LOCK', { onceOnly: true });
    if (lat) storySay(lat, { anchor: 'top', owner: 'moru' });
    for (const k of ['MORU.1A', 'MORU.1B', 'MORU.1C']) { const e = st.line(k); if (e && !st.seen(k) && st.holds(e)) { storySay(e, { anchor: 'top', owner: 'moru' }); st.meet('moru'); } }
  } else storySay(st.line(kills === 1 ? 'FORE.death.first' : 'FORE.death.again'), { anchor: 'top', owner: 'boss', now: true, speaker: id });
}
/** A bark over an enemy (bible 11.8): 20% when it first attacks, 15% when it breaks. Never in a boss fight. */
function storyBark(id, set, chance) {
  if (game.mode !== 'run' || (sys.boss && sys.boss.alive)) return;
  const slot = sys.ai.slotOf(id);
  if (slot < 0) return;
  const kind = BARK_KIND[sys.ai.defs[slot].id];
  if (!kind || barkRoll(id * 31 + set.length, theRun.seed ^ state.tick) >= chance) return;
  const e = sys.story.pick('BARK.' + kind + '.' + set);
  if (e && sys.speech.bark(e.lines[0], sys.world.x[id], sys.world.y[id] - sys.ai.defs[slot].h - 4)) sys.story.mark(e, 'BARK.' + kind + '.' + set);
}
/** The death screen's line (bible 11.10): first death, then the killer, then the biome, then the pool. */
function storyDeathLine() {
  const st = sys.story;
  st.setContext(sys.meta.runs | 0, st.st.last.biome, '', 0);
  const e = st.pick('DEATH.');
  if (e) st.mark(e);
  sys.menus.deathLine = e ? e.lines : null;
}
/** The interim ending under RUN COMPLETE (bible 11.13 and 14.4): the Lattice, Nona, Moru. */
function storyEnding() {
  const st = sys.story, out = [];
  st.setContext(sys.meta.runs | 0, 'foundry', '', 0);
  for (const pre of ['LAT.FOREMAN', 'WIN.FORE', 'MORU.3A', 'MORU.6A', 'MORU.3B']) {
    if (out.length >= 3) break;
    const e = st.pick(pre, { onceOnly: pre !== 'WIN.FORE' });
    if (e) { st.mark(e); out.push({ lines: e.lines, speaker: e.speaker }); }
  }
  sys.menus.ending = out;
  titleSubline();
}
/** The safehouse between biomes: Nona at her bench (a line, or what she says of the cells), then Pim. */
function storySafehouse() {
  const st = sys.story;
  st.setContext(runNo(), theRun.biomeId, 'safehouse', theRun.banked);
  const n = st.pick('SAFE.', { onceOnly: true }) || st.pick('NONA.', { onceOnly: true }) || st.pick('BANK.');
  // FIX8 (round 8, finding 3): the safehouse lines go first; a boss aftermath still talking waits behind them.
  storySay(n, { anchor: 'top', owner: 'safe', defer: true });
  st.setContext(runNo(), theRun.biomeId, '', theRun.banked);
  const p = st.pick('PIM.');
  if (p) { storySay(p, { anchor: 'top', owner: 'safe', front: true }); st.meet('pim'); }
}
function onShieldBreak(id, x, y, src) {
  sys.vfx.floatString(x, y, 'SHIELD', 0); cue.shieldBreak();
  // Wave 1A: a crack, shards and a short freeze of the hero and whoever broke it.
  const pl = sys.player;
  if (!pl || id !== pl.id) return;
  counters.shieldBreaks++;
  const sx = src >= 0 ? (sys.boss && src === sys.boss.id ? sys.boss.x : sys.world.x[src]) : pl.x - pl.facing;
  sys.feel.hit('shieldBreak', pl.x, pl.y - 14, sx <= pl.x ? 1 : -1, src >= 0 ? src : -1, pl.id);
}
function onPortalEnter() { playSound('portal_enter', sys.player.x, sys.player.y, 1); }
/** Lane L's world.onKill slot: an enemy died at (x, y) (feet). Drop Bits (and sometimes a Cell). */
function onWorldKill(id, kind, elite, x, y, killer) {
  run.kills++;
  sys.pickups.dropFromEnemy(x, y - 10, !!elite, 0);
  if (sys.loadout) sys.loadout.onKill(id, kind, elite, x, y, killer);
}
/** Lane LOOT: a chest also gives a weapon or skill, the same one for the same run, room and chest. */
function onChestLoot(x, y, slot) {
  const rm = theRun && theRun.room;
  const t = sys.tiles, side = t && (t.solidAt(x + 16, y - 8) || !t.solidAt(x + 16, y + 2) && t.atPx(x + 16, y + 2) !== contracts.TILE.ONEWAY) ? -14 : 14;
  sys.loadout.drop('any', x + side, y, contracts.hash2i(((rm ? rm.id : 0) + 1) * 977 + slot, theRun ? theRun.biomesEntered : 0));
}
/** Clip events of enemy rigs: sounds only. Hits and shots come from the AI. */
function onEnemyClipEvent(id, type, ev, x, y) {
  if (type === CLIP_EVENT.SFX) playSound(ev.sound, x, y, 0.8);
  else if (type === CLIP_EVENT.SHAKE && sys.camera) sys.camera.shake(ev.trauma * 0.5);
}
/** God mode sits in front of the hero's damage handler. */
function guardDamage(pl) {
  const take = pl.takeDamage;
  // Jam build: heat 1 (HEAVY HANDS) and up, in a run: what the hero takes from anyone else is 25% more.
  pl.takeDamage = (amount, dirX, knockX, knockY, flags, sourceId) => (game.god ? 0
    : take(game.mode === 'run' && sourceId !== HERO_ENTITY ? amount * heatMods(theRun.heat).hurtMul : amount, dirX, knockX, knockY, flags, sourceId));
}

// ---------------------------------------------------------------------------
// Fixed tick. Order is locked (SYNTHESIS section 2.4, "Tick order inside step").
// ---------------------------------------------------------------------------
function step(tick) {
  state.tick = tick;
  const p = sys.profiler;
  if (!state.inPerf) p.begin('js.sim');      // runPerf wraps step in 'js.sim' itself
  stepSim(tick);
  if (!state.inPerf) p.end('js.sim');
}

function stepSim(tick) {
  const clock = sys.clock, bus = sys.bus, input = sys.input;
  clock.advance();
  // 1. input (scripted input from __pv.setInput overrides devices inside lane B)
  input.sample(tick);
  updateMusic();
  // Wave 1C: the cold open holds the run until the first key, click or tap (a pad button counts too); that
  // press only starts it. It is also the gesture that lets the audio play.
  if (game.cold === 1) {
    let go = coldKey;
    // FIX11 (round 11, finding 8): keys, clicks and taps come through coldKey (filtered to the game); a pad press here.
    if (input.lastDevice() === 'pad') for (let i = 0; i < ACTION_IDS.length && !go; i++) if (input.pressed(ACTION_IDS[i])) go = true;
    coldKey = false;
    if (!go) { bus.clear(); return; }
    for (let i = 0; i < ACTION_IDS.length; i++) input.consume(ACTION_IDS[i]);
    game.cold = 0;
    if (game.firstInputMs < 0) game.firstInputMs = Math.round(performance.now());
    sys.story.flag('coldOpen');                 // saved: the next visit gets the title, and START RUN plays the opening
    cue.select();
  }
  // lane STORY: lines type, wait and go (held while paused). FIX8 (round 8, findings 5 and 7): only boss, terminal
  // and Nona lines come up in a fight; only the safehouse's lines while a run screen is open.
  if (!sys.menus.active) {
    const bossFight = game.mode === 'run' && !!(sys.boss && sys.boss.alive);
    const fight = game.mode === 'run' && sys.ai && (sys.ai.aggroCount > 0 || bossFight);
    // FIX11 (round 11, finding 2): in a boss fight only the boss speaks (Nona's run-start line waits it out).
    sys.speech.hold = sys.screens.active ? 2 : bossFight ? 3 : fight ? 1 : 0;
    sys.speech.update();
  }
  // The run-complete screen (drawn in drawHud): a confirm key goes to the title.
  if (game.won && !sys.menus.active) {
    if (++game.wonT > 45 && (input.pressed(ACTION.JUMP) || input.pressed(ACTION.MELEE) || input.pressed(ACTION.INTERACT) || input.pressed(ACTION.PAUSE))) {
      input.consume(ACTION.JUMP); input.consume(ACTION.MELEE); input.consume(ACTION.INTERACT); input.consume(ACTION.SKILL2); input.consume(ACTION.PAUSE);
      game.won = 0;
      cue.select();
      sys.menus.open('title');
    }
    bus.clear();
    return;
  }
  // Menus: title, pause, death screen. While one is open the sim does not step. A restart happens in here.
  if (!sys.menus.active && sys.screens.update()) { bus.clear(); return; }
  if (sys.menus.update()) { bus.clear(); return; }
  if (game.logoT > 0 && ++game.logoT > LOGO_IN + LOGO_HOLD + LOGO_OUT) game.logoT = 0;   // wave 1C: the logo over play
  // FIX11 (round 11, finding 12): it waits for the other rat: up when nothing fights the hero (or 6 s after the kill).
  if (game.logoWait && (sys.ai.aggroCount === 0 || theRun.timeTicks - game.firstKillTicks > 360)) { game.logoWait = false; game.logoT = 1; }
  const pl = sys.player, a = sys.actors, cam = sys.camera, world = sys.world;
  const inRun = game.mode === 'run';
  // Age transient lights first: a 1 tick flash asked for during this tick must still be alive at render.
  sys.lights.update();
  if (game.bannerT > 0) game.bannerT--;
  // The iris wipe of a room swap: nothing plays, the run counts the wipe and swaps the room when it is shut.
  if (inRun && theRun.busy) { stepWipe(); bus.clear(); return; }
  // Interactables first (G17): a press of E that a portal, terminal or chest takes must not reach skill 2.
  if (inRun) {
    const it = sys.interact;
    const pressedE = !pl.dead && input.pressed(ACTION.INTERACT);
    // FIX7 (finding 5): a door takes the hero only while the player steers into it: not mid-roll, not just
    // after a Phase Blink, not while knocked back.
    const blinks = sys.skills.casts.blink;
    if (blinks !== doorIntent.blinks) { doorIntent.blinks = blinks; doorIntent.blinkTick = state.tick; }
    const st = pl.stateName, ax = input.axisX();
    const steer = st === 'roll' || st === 'hurt' || st === 'dead' || state.tick - doorIntent.blinkTick < 15 ? 0 : ax > 0.3 ? 1 : ax < -0.3 ? -1 : 0;
    it.itemHere = !pl.dead && sys.loadout.reach(pl);       // lane ITEMS2: an item in a doorway gets E
    const used = it.update(world.x[pl.id], world.y[pl.id], pressedE, steer);
    if (pressedE && it.focus >= 0 && it.focusLocked && !deadPortal(it)) cue.denied();
    else if (used && (it.kind[it.focus] === IKIND.CHEST || it.kind[it.focus] === IKIND.CURSED_CHEST)) cue.chest();
    pl.inInteractZone = it.focus >= 0 && !it.yielded;
    if (used) { input.consume(ACTION.INTERACT); input.consume(ACTION.SKILL2); }
    if (used && pressedE && it.focus >= 0 && it.kind[it.focus] !== IKIND.PORTAL) game.uses++;     // lane TUTOR
    // The prompt tag sits over the hero's head (view px).
    if (it.focus >= 0 && !it.yielded && !pl.dead && !deadPortal(it)) sys.hud.prompt('E', it.prompt, it.promptNoun, world.x[pl.id] - (cam.x - INTERNAL_W / 2), world.y[pl.id] - 46 - (cam.y - INTERNAL_H / 2));
    else sys.hud.clearPrompt();
  }
  // Lane LOOT: OVERDRIVE, queued augment effects, and the floor item in reach (E takes it; Q for skill slot 1).
  {
    const lo = sys.loadout, free = !pl.dead && !(inRun && sys.interact.focus >= 0 && !sys.interact.yielded);
    if (lo.update(DT, pl, free && input.pressed(ACTION.INTERACT), free && input.pressed(ACTION.SKILL1))) {
      game.uses++;
      input.consume(ACTION.INTERACT); input.consume(ACTION.SKILL2); input.consume(ACTION.SKILL1);
    }
    if (free && lo.state.focus >= 0) pl.inInteractZone = true;     // E takes the item, it does not fire skill 2
  }
  // Lane STORY: Nona, the net, story objects, embers, the opening. INTERACT near Nona talks (and fires no skill).
  if (inRun) {
    const free = !pl.dead && sys.interact.focus < 0 && sys.loadout.state.focus < 0, si = storyIn;
    // FIX11: in the cold open, until the first kill, the rats count as a fight here (no Lattice line over the first prompts)
    si.x = pl.x; si.y = pl.y; si.dead = pl.dead; si.aggro = sys.ai.aggroCount + (sys.boss && sys.boss.alive ? 1 : 0) + (game.coldRun && game.firstKillTicks < 0 && theRun.timeTicks < COLD_QUIET ? 1 : 0);
    si.pressed = free && input.pressed(ACTION.INTERACT);
    // FIX8 (round 8, finding 4): a button skips the opening; the stick does not (a phone thumb rests on it).
    si.skip = input.pressed(ACTION.JUMP) || input.pressed(ACTION.MELEE) || input.pressed(ACTION.RANGED) || input.pressed(ACTION.ROLL) || input.pressed(ACTION.INTERACT);
    si.slams = pl.slams | 0; si.charged = (pl.chargedMelee | 0) + (pl.chargedShots | 0); si.holdPA = sys.tutor.opens;     // lane TUTOR
    if (sys.storyWorld.update(si)) { game.uses++; input.consume(ACTION.INTERACT); input.consume(ACTION.SKILL2); }
    const npc = sys.storyWorld.npc;
    if (free && sys.storyWorld.useZone) { pl.inInteractZone = true; sys.hud.prompt('E', 'TALK', '', npc.x - (cam.x - INTERNAL_W / 2), npc.y - 34 - (cam.y - INTERNAL_H / 2)); }
  }
  // 2. TODO(lane H): moving solids
  // 3. player (dtFor: hitstop freezes the hero)
  pl.update(clock.dtFor(TIMEGROUP.PLAYER, pl.id));
  const pa = pl.actor;
  const px = a.x[pa] + a.w[pa] / 2, py = a.y[pa] + a.h[pa];
  world.x[pl.id] = px; world.y[pl.id] = py; world.hp[pl.id] = pl.hp;
  // Jam twist: frozen rain. A swing while the drops hang sends the ice in reach flying; the rain's clock is held.
  if (pl.attacks !== frozenSwings) { frozenSwings = pl.attacks; frozenRain.swing(pl.x, pl.y, pl.facing, iceAim); }
  frozenRain.update(iceHit);
  { const rn = sys.vfx.rain; rn.clock = rn.clock < 0 ? tick : rn.clock + (frozenRain.frozen > 0 ? 0 : 1); rn.ice = frozenRain.fade; }
  // 4. enemies
  const edt = clock.dt(TIMEGROUP.ENEMY);
  // FIX11 (round 11, finding 3): the cold open's rats leave the hero be (they do not see him, and hold any attack)
  // until the ATTACK prompt is up or he swings.
  if (game.coldCalm && (sys.tutor.step !== 0 || pl.attacks > 0 || pl.dead || !game.coldRun)) game.coldCalm = false;
  sys.ai.setTarget(a.x[pa], a.y[pa], a.w[pa], a.h[pa], !pl.dead && !game.coldCalm);
  sys.ai.setView(cam.x - INTERNAL_W / 2, cam.y - INTERNAL_H / 2, INTERNAL_W, INTERNAL_H);
  // Wave 1A: while a story line is on screen enemies and the boss hold their attacks (play-test 1).
  const said = sys.speech.cur;
  if (talkHolds(said)) { talkHeld = TALK_GRACE; talkBoss = said.owner === 'boss'; } else if (talkHeld > 0) talkHeld--;
  const talk = talkHeld > 0;
  sys.ai.holdAttacks = talk || game.coldCalm;
  if (sys.boss) {
    // FIX11 (round 11, finding 2): the truce is the boss's own lines only, and it lasts at most BOSS_TALK_MAX ticks
    // past her intro and her roar (she is immune in those anyway); then the fight goes on under the line.
    const b = sys.boss, st = b.stateName;
    if (talk && talkBoss) bossTalkT = st === 'intro' || st === 'roar' ? 0 : bossTalkT + 1; else bossTalkT = 0;
    b.hold = talk && talkBoss && bossTalkT <= BOSS_TALK_MAX;
  }
  sys.ai.update(edt, pl.id);
  sys.enemyView.update(edt);
  if (sys.boss) {
    sys.boss.setTarget(a.x[pa], a.y[pa], a.w[pa], a.h[pa], !pl.dead, pl.state === PSTATE.ROLL);   // wave 1B: a roll through her fills the break bar
    sys.gearView.bossFields(sys.boss);                // lane ITEMS2: stasis slows her, the decoy draws her aim
    sys.boss.update(edt, pl.id);
    if (sys.boss) sys.boss.writeHud(sys.hud.state);
    if (sys.boss && !sys.boss.alive && storyBoss.id && !storyBoss.dead) storyBossDown();
  }
  stepGate();                                    // lane BOSSES: Lock 9 opening
  // 5. remaining actors
  a.decayLift(clock.dt(TIMEGROUP.PLAYER));
  // 6. projectiles (enemy bolts are stepped inside the AI), grenades
  sys.grenades.update(clock.dt(TIMEGROUP.WORLD), sys.tiles);
  // 7. combat
  sys.combat.resolve(tick);
  sys.skills.update(clock.dt(TIMEGROUP.WORLD), pl);   // lane LOOT: drone, mines, fire waves, burns
  sys.arsenal.update(clock.dt(TIMEGROUP.WORLD), pl);  // lane ARSENAL: travelling shots, pools, statuses, turret
  sys.gear.update(clock.dt(TIMEGROUP.WORLD), pl);     // lane ITEMS2
  // 8. pickups, run counters. The hero owns the medkit charges; the run record mirrors them (a medkit pickup adds to it).
  run.flask = pl.medkits;
  sys.pickups.update(DT, pl.dead || (inRun && theRun.busy) ? null : pl, px, py, run, sys.tiles);
  if (run.flask !== pl.medkits) pl.medkits = run.flask;
  if (inRun) theRun.update();                  // timer, room-clear check, the first tick of a wipe
  else if (!pl.dead) run.timeTicks++;
  // events of this tick
  bus.each(EVENT.ROOM_CLEAR, onRoomClear);
  bus.each(EVENT.FLOAT_TEXT, onFloatText);
  bus.each(EVENT.HIT, onHit);
  bus.each(EVENT.HURT, onHurt);
  bus.each(EVENT.KILL, onKillEvent);
  bus.each(EVENT.PARRY, onParry);
  bus.each(EVENT.TELEGRAPH, onTelegraph);
  bus.each(EVENT.STAGGER, onStagger);
  bus.each(EVENT.PICKUP, onPickup);
  bus.each(EVENT.PLAYER_DIE, onPlayerDie);
  bus.each(EVENT.SHIELD_BREAK, onShieldBreak);
  bus.each(EVENT.BOSS_PHASE, onBossPhase);
  bus.each(EVENT.PORTAL_ENTER, onPortalEnter);
  // A portal opened, a chest opened: the room's decor and lights change.
  if (inRun && (game.decorDirty || sys.interact.dirty)) rebuildRoomLook();
  // Lane LOOT: an augment offer that is due opens its card screen (the sim waits while it is up).
  if (inRun && !theRun.busy && !pl.dead && !game.won && !sys.screens.active) {
    const cards = sys.loadout.offer();
    if (cards) { if (cards.length) sys.screens.openAugment(cards, false); else sys.loadout.skipOffer(); }
  }
  // Floor items glow in their colour (a light for one tick, renewed every tick).
  { const ds = sys.loadout.state.drops; for (let i = 0; i < ds.length; i++) { const info = ITEM_INFO[ds[i].id]; if (info) lootGlow(ds[i].x, ds[i].y - 12, info.ramp); } }
  // 9. particles, flames, vfx ages (chains are stepped inside the animator)
  const fdt = clock.dt(TIMEGROUP.FX);
  heroFx(pl, px, py);
  sys.particles.update(fdt, sys.tiles);
  sys.vfx.update(fdt);
  // 10. feel timers
  sys.feel.update();
  // Wave 1A: the heartbeat under COMBAT.lowHpFraction of health (faster and louder the lower it is).
  if (sys.danger.update(pl.hp, pl.maxHp, !pl.dead && !game.won)) { counters.heartbeats++; cue.heartbeat(1 + 0.2 * sys.danger.level, 0.55 + 0.45 * sys.danger.level); }
  // 11. camera
  pl.cameraFollow(cam);
  if (sys.boss) sys.boss.applyCamera(cam);
  cam.update(DT);
  if (inRun) stepTutor(pl);                    // lane TUTOR: reads the hero's counters, changes nothing in the run but the reward
  // 12. audio
  if (sys.audio) sys.audio.setListener(cam.x, cam.y);
  bus.clear();
  // Death: hold on the body for a moment, then the death screen (NEW RUN starts a new run).
  if (pl.dead && ++game.deathT === DEATH_SCREEN_TICKS) openDeathScreen();
}

// ---------------------------------------------------------------------------
// Lane TUTOR (game/tutor.js, ui/tutorcard.js): one lesson at a time, learned by doing the move.
// ---------------------------------------------------------------------------
const tutorIn = { player: null, loot: null, uses: 0, hostiles: 0, quiet: false, hold: false, bossBar: false };
function stepTutor(pl) {
  const t = sys.tutor, h = tutorIn;
  h.player = pl; h.loot = sys.loadout.state; h.uses = game.uses; h.hostiles = sys.ai ? sys.ai.aliveCount : 0;
  h.hold = sys.storyWorld.phase !== '';        // the first lesson starts after the opening
  // the card waits and steps aside: story lines, a boss, death, the win, a compare card, a run screen
  h.quiet = !h.hold && !sys.speech.cur && !(sys.boss && sys.boss.alive) && !pl.dead && !game.won && sys.loadout.state.focus < 0 && !sys.screens.active;
  // wave 1B: a boss with a break bar stands ready (past her intro): the hold-to-charge hint may show (the HUD keeps it in the boss block, clear of her lines)
  const b = sys.boss;
  h.bossBar = !!b && b.alive && b.hasBreak && b.stateName !== 'intro' && !b.hold && !pl.dead && !sys.screens.active;   // FIX11 (finding 5): not in the truce
  const learned = t.tick(h);
  sys.hud.state.bossHint = t.bossHint > 0 ? t.bossHint / BOSS_HINT_TICKS : 0;
  if (learned) theRun.cells += TUTOR_REWARD;
  if (t.reps !== game.tutorReps) { game.tutorReps = t.reps; if (t.flash && !t.lesson) cue.lessonDone(); else cue.lessonRep(); }
}
/** What a lesson needs of a room. */
function tutorRoomInfo(rm) {
  const walk = sys.walkTiles, info = { boss: !!rm.boss, ladder: false, walkway: false, wall: true, usable: false };
  for (let y = 1; y < rm.h - 1; y++) {
    for (let x = 1; x < rm.w - 1; x++) {
      const v = walk.at(x, y);
      if (v === contracts.TILE.LADDER) info.ladder = true;
      else if (v === contracts.TILE.ONEWAY && walk.at(x, y - 1) === contracts.TILE.EMPTY && walk.at(x, y + 1) === contracts.TILE.EMPTY) info.walkway = true;
    }
  }
  info.usable = rm.tag === 'entrance' || !!(rm.interact && rm.interact.length) || !!(rm.loot && rm.loot.some((l) => l.kind === 'chest' || l.kind === 'cursedChest'));
  return info;
}

const tutorFrame = { show: false, tutor: null, mode: 'kb', icons: {}, reward: TUTOR_REWARD, vw: 0, vh: 0, dpr: 1, view: [0, 0, 0, 0], portrait: false, gap: 0,
  obstacles: Array.from({ length: 32 }, () => [0, 0, 0, 0]), n: 0, hero: null, time: 0 };
const aidIn = { show: false, tutor: null, room: 0, tiles: null, player: null, hostiles: 0 };
const bossKeep = [[0, 0, 0, 0], [0, 0, 0, 0]];
const TUTOR_BLOCKS = ['vitals', 'map', 'money', 'slots', 'boss', 'banner', 'prompt'];
let touchLay = null, touchLayAge = 0, tutorObstacles = 0;
function addTutorObstacle(x, y, w, h) { const o = tutorFrame.obstacles[tutorObstacles++]; o[0] = x; o[1] = y; o[2] = w; o[3] = h; return o; }
/** May the tutorial put anything on screen now? */
function tutorShows() {
  const pl = sys.player;
  return game.mode === 'run' && !!pl && !pl.dead && !game.won && !sys.menus.active && !sys.screens.active && !theRun.busy && !sys.speech.cur &&
    sys.storyWorld.phase === '' && !(sys.boss && sys.boss.alive) && sys.loadout.state.focus < 0 && sys.tutor.visible;
}
/** The boss and the hero, backbuffer px: a boss's line at the top keeps clear of them. */
function bossLineKeep(v) {
  const b = sys.boss, pl = sys.player, L = sys.ui.layer;
  if (!b || !pl || !L) { sys.speech.keep = null; return; }
  const set = (r, x, y, w, h) => { r[0] = L.viewToBackX(x - w / 2 - v.camX); r[1] = L.viewToBackY(y - h - v.camY); r[2] = w * L.scale; r[3] = h * L.scale; };
  set(bossKeep[0], b.x, b.y, (b.def && b.def.w) || 48, (b.def && b.def.h) || 70);
  set(bossKeep[1], pl.x, pl.y, 20, 34);
  sys.speech.keep = bossKeep;
}
/** The aids in the room, in the HUD pass. */
function drawTutorAid(v, show) {
  const a = aidIn;
  a.show = show; a.tutor = sys.tutor; a.room = game.mode === 'run' && theRun.room ? theRun.biomesEntered * 100 + theRun.roomIndex : 0;
  a.tiles = sys.walkTiles; a.player = sys.player; a.hostiles = sys.ai ? sys.ai.aliveCount : 0;
  if (game.mode !== 'run' || !a.player) { sys.tutorAid.clear(); return; }
  sys.tutorAid.update(a);
  if (show) sys.tutorAid.draw(sys.ui, v);
}
/** The card: where the picture, the HUD, the thumbs and the hero are, in CSS px. */
function drawTutorCard(v, show) {
  const card = sys.tutorCard, f = tutorFrame, t = sys.tutor, ui = sys.ui, touch = sys.menus.touch, onTouch = isTouch();
  f.show = show; f.tutor = t;
  if (!show) { card.frame(f); if (touch) touch.setHint(null); return; }
  const r = sys.ctx.canvas.getBoundingClientRect(), k = r.width / (ui.backW || 1), hs = sys.hud.state, ic = f.icons;
  f.vw = window.innerWidth; f.vh = window.innerHeight; f.dpr = window.devicePixelRatio || 1;
  f.view[0] = r.left + ui.left * k; f.view[1] = r.top + ui.top * k; f.view[2] = (ui.right - ui.left) * k; f.view[3] = (ui.bottom - ui.top) * k;
  f.mode = onTouch ? 'touch' : sys.input.lastDevice();
  f.portrait = onTouch && f.vh > f.vw;
  f.time = performance.now();
  ic.jump = ICON.JUMP; ic.roll = ICON.ROLL; ic.parry = ICON.PARRY; ic.medkit = ICON.MEDKIT; ic.interact = ICON.USE; ic.ult = ICON.ULT;
  ic.melee = hs.meleeIcon; ic.ranged = hs.rangedIcon; ic.grenade = hs.skill1Icon; ic.skill2 = hs.skill2Icon >= 0 ? hs.skill2Icon : ICON.CANISTER;
  tutorObstacles = 0;
  const add = addTutorObstacle;
  const L = ui.layer;
  f.hero = add(r.left + L.viewToBackX(sys.player.x - 14 - v.camX) * k, r.top + L.viewToBackY(sys.player.y - 40 - v.camY) * k, 28 * L.scale * k, 46 * L.scale * k);
  const B = sys.hud.blocks;
  for (let i = 0; i < TUTOR_BLOCKS.length; i++) { const b = B[TUTOR_BLOCKS[i]]; if (b[2] > 0 && !sys.menus.hidesHud) add(r.left + b[0] * k - 2, r.top + b[1] * k - 2, b[2] * k + 4, b[3] * k + 4); }
  f.gap = 0;
  if (onTouch && touch) {
    if (!touchLay || ++touchLayAge > 20 || touchLay.w !== f.vw) { touchLay = touch.layout(); touchLay.w = f.vw; touchLayAge = 0; }
    let left = 1e9;
    for (const b of touchLay.buttons) { add(b.x - b.r - 3, b.y - b.r - 3, 2 * b.r + 6, 2 * b.r + 6); if (b.id !== 'pause' && b.id !== 'map') left = Math.min(left, b.x - b.r); }
    const s = touchLay.stick;
    add(s.x - s.r - 4, s.y - s.r - 4, 2 * s.r + 8, 2 * s.r + 8);
    if (!f.portrait) f.gap = (s.x + s.r + left) / 2;
  }
  sys.gearView.eachRect(add);                                    // merge: the item card and the slot chips
  f.n = tutorObstacles;
  const up = card.frame(f);
  if (touch) { const l = up && !t.flash ? t.lesson : null; touch.setHint(l ? l.btn : null, l ? l.stick : '', !!l && l.touch[0] === 'HOLD'); }
}

/** True when the thing in reach is a portal that leads nowhere (the biome's arrival portal): no prompt for it. */
function deadPortal(it) {
  const d = it.data[it.focus];
  if (it.kind[it.focus] !== IKIND.PORTAL || !d) return false;
  const p = theRun.room.portals[d.index];
  return !p || (!p.link && p.to === undefined);
}

/** The hero's flame and warm light follow the head and chest. */
function heroFx(pl, px, py) {
  if (!pl.dead) {
    sys.animator.attachPos(hero.attachFlame, v2);
    // In a roll the head passes under the body: keep the flame base 3 px above the floor.
    sys.vfx.flame(v2[0], Math.min(v2[1] + 1, py - 3), sys.actors.vx[pl.actor], 0);
  }
  sys.lights.set(hero.light, px + pl.facing * 4, py - 20);
  if (!pl.dead && pl.charging) chargeGlow(pl);
}

/**
 * Lane ARSENAL: the charge builds as light in the weapon's colour: at the blade tip (melee) or the muzzle
 * (ranged), growing with the charge, with sparks drawn in; when full it pulses and throws a brighter star.
 */
function chargeGlow(pl) {
  const melee = pl.chargeMelee >= pl.chargeRanged, k = melee ? pl.chargeMelee : pl.chargeRanged, ready = melee ? pl.chargeReadyMelee : pl.chargeReadyRanged;
  const w = pl.weapons, name = melee ? (w.melee && w.melee.trail) || 'flame' : (w.ranged && w.ranged.beamRamp) || 'neon_cyan';
  const c = RAMP_RGB[name] || RAMP_RGB.neon_cyan;
  if (melee) sys.animator.attachPos(hero.attachTip, v2);
  else { v2[0] = pl.x + pl.facing * 10; v2[1] = pl.y - 15; }
  const pulse = ready ? (((state.tick >> 3) & 1) ? 1.35 : 0.9) : 1;
  lootLight(v2[0], v2[1], (14 + 34 * k) * pulse, c[0], c[1], c[2], (0.6 + 1.6 * k) * pulse, 1);
  const vfx = sys.vfx, r = vfx.ramps ? (vfx.ramps[name] || 0) : 0;
  // a glow in the weapon's colour that swells with the charge; when full it pulses with a star
  if ((state.tick & 1) === 0) vfx.glint(v2[0], v2[1], (3 + 7 * k) * pulse, r, 2, ready && ((state.tick >> 3) & 1) ? 4 : 0);
  if ((state.tick & 3) === 0 && !ready) {
    const ang = state.tick * 0.9, d = 12 - 8 * k;           // a spark drawn in toward the point
    vfx.hitSpark(v2[0] + Math.cos(ang) * d, v2[1] + Math.sin(ang) * d, -Math.cos(ang), -Math.sin(ang), 1);
  }
}

/** One tick of a room swap (run.busy): the iris shuts for 12 ticks, the room swaps, the iris opens for 12. */
function stepWipe() {
  const pl = sys.player, cam = sys.camera;
  theRun.update();                               // calls applyRoom() through hooks.onRoom when the iris is shut; may win the run
  game.swapped = false;
  const fdt = sys.clock.dt(TIMEGROUP.FX);
  heroFx(pl, pl.x, pl.y);
  sys.particles.update(fdt, sys.tiles);
  sys.vfx.update(fdt);
  sys.feel.update();
  cam.update(DT);
  if (sys.audio) sys.audio.setListener(cam.x, cam.y);
}

/** Explore, combat (held 3 s after the last enemy loses interest), low health, silence on death. */
function updateMusic() {
  const pl = sys.player;
  let want = 'explore';
  if (pl && !game.won && sys.menus.active !== 'title') {
    if (pl.dead) want = 'silent';
    else {
      if (sys.ai.aggroCount > 0) game.aggroHold = 180; else if (game.aggroHold > 0 && !sys.menus.active) game.aggroHold--;
      if (game.aggroHold > 0) want = 'combat'; else if (pl.hp < pl.maxHp * 0.25) want = 'lowhp';
    }
  }
  if (sys.boss && sys.boss.alive && (want === 'explore' || want === 'combat')) want = 'boss';
  if (want !== game.musicState) { game.musicState = want; if (sys.music) sys.music.setState(want); }
}

/** Numbers of the death screen and the run-complete screen. */
function fillStats() {
  const st = sys.menus.stats;
  st.timeTicks = run.timeTicks; st.kills = run.kills; st.bits = run.gold; st.seed = game.seed;
  st.heat = game.mode === 'run' ? theRun.heat | 0 : 0;
  if (game.mode === 'run') { st.rooms = game.roomsCleared; st.cells = sys.meta.cells; }
  else { st.rooms = sys.ai.aliveCount === 0 && game.enemies ? 1 : 0; st.cells = run.cells; }
}

function openDeathScreen() {
  fillStats();
  if (game.mode === 'run') storyDeathLine(); else sys.menus.deathLine = null;
  sys.menus.open('death');
}

// ---------------------------------------------------------------------------
// Render: submit, then the frame graph runs passes 1 to 12.
// ---------------------------------------------------------------------------
function fillView(alpha) {
  sys.camera.snapshot(view, alpha);            // camX, camY, camIntX, camIntY, camFracX, camFracY, zoom (shake and bumps included)
  view.tick = state.tick; view.alpha = alpha;
  view.backW = sys.ctx.canvas.width; view.backH = sys.ctx.canvas.height;
}

/** skills.forEachDraw callback: the ally drone and the cryo mines (lane LOOT). */
function submitSkillThing(kind, x, y, facing, glow) {
  if (kind === 'drone') sys.rigDraw.submit(droneRig, facing < 0 ? oneBoneMirror : oneBone, Math.round(x), Math.round(y), facing, LAYER.PICKUP, 0, 0, 0, 0, glow > 0.5 ? 3 : 0);
  else sys.rigDraw.submit(mineRig, oneBone, Math.round(x), Math.round(y), 1, LAYER.PICKUP, 0, 0, 0, 0, glow >= 1 ? 6 : 0);
}

/**
 * arsenal.forEachDraw callback (lane ARSENAL): shots turn with their flight (the bone carries the angle), the
 * turret and the aegis pane face the way they face. All-glow shots take their weapon's colour (rampSwap).
 */
const ARSENAL_SWAP = { arrow: 1, shard: 1, slug: 1, knife: 1 };
function submitArsenalThing(kind, x, y, ang, facing, glow, ramp) {
  const h = arsenalRig[kind];
  if (h === undefined || h < 0) return;
  const swap = ARSENAL_SWAP[kind] ? sys.palette.rampId(ramp) : 0, em = glow >= 1 ? 3 : 0;
  if (kind === 'turret' || kind === 'aegis') { sys.rigDraw.submit(h, facing < 0 ? oneBoneMirror : oneBone, Math.round(x), Math.round(y), facing, LAYER.PICKUP, 0, 0, 0, 0, em); return; }
  spinBone[2] = Math.cos(ang); spinBone[3] = Math.sin(ang);
  sys.rigDraw.submit(h, spinBone, Math.round(x), Math.round(y), 1, LAYER.PICKUP, 0, 0, swap, 0, em);
}

/**
 * Frozen rain: a hanging drop is a short ice ledge at the top of its cell, with a drip under it; it blinks out as it
 * melts. A flying one is the same shape, turned along its flight.
 */
function iceRigDef() {
  // A clear slab with five drops frozen mid-fall under it: reads as rain that stopped, not as a lamp.
  const parts = [
    { shape: 'CAPSULE', bone: 'b', a: [-7, 1], b: [7, 1], r0: 1.4, layer: 0, ramp: 'glass', shade: 1, flags: 24, emissive: 1 },
    { shape: 'CAPSULE', bone: 'b', a: [-6, 0], b: [6, 0], r0: 0.5, layer: 1, ramp: 'neon_cyan', shade: 2, flags: 8, emissive: 2 },
  ];
  for (const [x, len] of [[-6, 4], [-3, 7], [0, 5], [3, 8], [6, 4]]) {
    parts.push({ shape: 'CAPSULE', bone: 'b', a: [x, 2], b: [x, 2 + len], r0: 0.55, layer: 0, ramp: 'neon_cyan', shade: 1, flags: 8, emissive: 2 });
  }
  return { id: 'ice_drop', boneCount: 1, bones: [{ name: 'b' }], parts };
}
function submitIce() {
  if (iceRig < 0) return;
  const s = frozenRain.shards, fade = frozenRain.fade, melting = fade < 1 && (state.tick & 2);
  for (let i = 0; i < s.n; i++) {
    const k = s.state[i];
    if (k === SHARD_STATE.NONE || (k === SHARD_STATE.HANG && melting)) continue;
    sys.rigDraw.submit(iceRig, iceBone, Math.round(s.x[i]), Math.round(s.y[i]), 1, LAYER.PICKUP, 0, 0, 0, 0, k === SHARD_STATE.FLY ? 3 : 0);
  }
}
function submitPickup(kind, x, y) {
  const h = pickupRig[kind] >= 0 ? pickupRig[kind] : pickupRig[PICKUP.BITS];
  sys.rigDraw.submit(h, oneBone, Math.round(x), Math.round(y), 1, LAYER.PICKUP, 0, 0, 0, 0, 0);
}

/**
 * One frame: every pass, ending on the backbuffer. No allocation.
 * Round-2 code finding 1: the frame is always the current tick (alpha 1). FX, lights and flames
 * have no previous position, so an interpolated body was drawn one tick behind its own flame.
 */
function renderFrame(alpha) {
  const ctx = sys.ctx;
  if (ctx.lost || !sys.programs.ready) return;
  const p = sys.profiler, batcher = sys.batcher, rigDraw = sys.rigDraw, fg = sys.frameGraph, pl = sys.player;
  state.frame++;
  fillView(alpha);

  // Submit. Roots are whole pixels (section 1.2).
  p.begin('js.submit');
  batcher.begin();
  rigDraw.begin();
  sys.decor.submit(view);
  sys.enemyView.submit(alpha);
  if (sys.boss) sys.boss.submit(alpha);
  if (game.mode === 'run') sys.storyWorld.submit(state.tick);       // lane STORY: Nona, the net, story objects, embers
  if (gate.on) rigDraw.submit(gate.rig, oneBone, Math.round(gate.x), Math.round(gate.y - gate.open * GATE_H), 1, LAYER.PROP, 0, 0, 0, 0, 0);
  sys.pickups.forEach(submitPickup);
  submitIce();
  sys.gearView.submit(state.tick);                                    // lane ITEMS2: effects, held shapes
  const gr = sys.grenades;
  for (let i = 0; i < MAX_GRENADES; i++) if (gr.pos(i, v2)) rigDraw.submit(grenadeRig, oneBone, Math.round(v2[0]), Math.round(v2[1]), 1, LAYER.PICKUP, 0, 0, 0, 0, 0);
  // Lane LOOT: floor item pods (bobbing), the ally drone, cryo mines.
  const ds = sys.loadout.state.drops;
  for (let i = 0; i < ds.length; i++) {
    const info = ITEM_INFO[ds[i].id], h = info ? sys.gearView.pod(ds[i].id, podRig[info.ramp]) : -1;   // lane ITEMS2: new items have their own look
    if (h >= 0) rigDraw.submit(h, oneBone, ds[i].x, ds[i].y - (((state.tick + i * 17) >> 4) & 1), 1, LAYER.PICKUP, 0, 0, 0, 0, i === sys.loadout.state.focus ? 4 : 0);
  }
  sys.skills.forEachDraw(submitSkillThing);
  sys.arsenal.forEachDraw(submitArsenalThing);
  const hx = pl.prevX + (pl.x - pl.prevX) * alpha, hy = pl.prevY + (pl.y - pl.prevY) * alpha;
  const flash = sys.feel.flashing(pl.id);
  // A hit flash is pale, one shade up and under emissive strength 1, as on the enemies: the shape stays readable.
  // OVERDRIVE: the hero glows (a flickering emissive lift, lane LOOT). Lane ARSENAL: a charge lifts it as it builds, and pulses when full.
  const ch = pl.charging ? Math.max(pl.chargeMelee, pl.chargeRanged) : 0;
  const chEm = ch >= 1 ? ((state.tick >> 3) & 1 ? 7 : 4) : ch > 0 ? Math.round(ch * 3) : 0;
  const od = sys.loadout.overdrive ? ((state.tick >> 2) & 1 ? 6 : 3) : chEm;
  // Gamedev cheatsheet (i-frames): the hero blinks at 10 Hz (3 ticks shown, 3 hidden) while it cannot be hurt.
  if (!(pl.safeBlink && ((state.tick / 3) | 0) & 1)) rigDraw.submit(hero.rigHandle, sys.animator.bones, hx, hy, sys.animator.facing, LAYER.PLAYER, pl.id, 0, flash ? rampPale : 0, flash ? 1 : 0, flash ? HERO_FLASH_EMISSIVE : od);
  sys.fxDraw.submit(view, sys.particles, sys.vfx, 0, 0);
  batcher.upload();
  p.end('js.submit');

  fg.render(view);

  p.count('draws', batcher.drawCalls + fg.stats.draws + (sys.occluder.draws || 0) + (sys.gi.draws || 0) + 5);
  p.count('instances', batcher.count(BATCH.RIG) + batcher.count(BATCH.TERRAIN_DECOR) + batcher.count(BATCH.FX));
  p.count('lights', state.lightsVisible);
  p.count('particles', sys.particles.soa.count);
  p.count('batchDrops', batcher.drops[BATCH.RIG] + batcher.drops[BATCH.FX] + batcher.drops[BATCH.TERRAIN_DECOR] + rigDraw.stats.dropped + sys.fxDraw.stats.dropped);
}

/** FIX7: the last Phase Blink seen (count and tick), for the door rule. */
const doorIntent = { blinks: 0, blinkTick: -1000 };

/** Pass 12: HUD and menus, at backbuffer resolution. */
function drawHud(v, fg) {
  const ui = sys.ui, hud = sys.hud, pl = sys.player, layer = fg.hud;
  // The room-swap iris: everything outside a circle around the hero is the void colour. Under the HUD.
  if (game.mode === 'run' && theRun.iris > 0 && pl && !sys.menus.active) {
    layer.iris(layer.viewToBackX(pl.x - v.camX), layer.viewToBackY(pl.y - 16 - v.camY), (1 - theRun.iris) * 320 * layer.scale, 0.02, 0.027, 0.05, 1);
  }
  // FIX7: backbuffer px per CSS px. A phone at devicePixelRatio 3 draws a 3x backbuffer; the HUD unit
  // follows it so the HUD is the same size in CSS px as in the CDP-emulated pictures (finding 2).
  const cssW = sys.ctx.canvas.clientWidth;
  ui.density = cssW > 0 ? sys.ctx.canvas.width / cssW : 1;
  ui.begin(layer);
  if (pl) {
    const hs = hud.state;
    hs.cdRanged = pl.overheated ? 1 : pl.heat;
    hs.cdSkill1 = game.skillCooldown > 0 ? Math.max(0, Math.min(1, pl.skillCooldown / game.skillCooldown)) : 0;
  }
  hud.state.touch = !!(sys.menus.touch && sys.menus.touch.active);      // round 6: no keyboard labels on a phone
  if (pl) lootHud(hud.state, pl);
  if (pl && !sys.menus.active && !game.won) sys.danger.draw();          // wave 1A: the red edge and hit arrows, under the HUD
  if (!sys.menus.hidesHud) hud.draw(v, pl, run);
  if (!sys.menus.active && !game.won && !sys.screens.active) drawRunText();
  if (game.won && !sys.menus.active) sys.menus.drawWin(game.wonT);
  if (!sys.menus.active) sys.screens.draw();
  ui.touchActive = hud.state.touch;                                     // FIX8: bubbles keep clear of the thumb buttons
  const lesson = tutorShows();                                          // lane TUTOR: the aid in the room, under the bubbles
  drawTutorAid(v, lesson);
  bossLineKeep(v);
  if (!sys.menus.active && !game.won) sys.speech.draw(v, ui.hudBlocks, sys.screens.active ? sys.screens.titleBox : null);   // lane STORY: over the safehouse too
  // wave 1C: the cold open's prompt while it waits, then the logo over play after the first kill
  if ((game.cold === 1 || game.logoT > 0) && !sys.menus.active) {      // keep the logo under the tutor card (card rect is last frame's, CSS px)
    const cr = sys.tutorCard.rect;
    if (cr[2] > 0) { const r = sys.ctx.canvas.getBoundingClientRect(); sys.menus.logoFloor = (cr[1] + cr[3] - r.top) * ((ui.backW || r.width) / (r.width || 1)); }
    else sys.menus.logoFloor = 0;
  }
  if (game.cold === 1 && !sys.menus.active) sys.menus.drawColdPrompt();
  else if (game.logoT > 0 && !sys.menus.active) {
    const t = game.logoT;
    sys.menus.drawLogo(t < LOGO_IN ? t / LOGO_IN : t < LOGO_IN + LOGO_HOLD ? 1 : 1 - (t - LOGO_IN - LOGO_HOLD) / LOGO_OUT);
  }
  sys.menus.draw(v);
  if (sys.menus.active === 'pause') { sys.screens.drawLoadout(sys.loadout); hud.drawRunInfo(run); }   // lane LOOT: what the run carries; UIBEAUTY: time and money
  ui.flush();
  sys.gearView.frame(v);                                              // lane ITEMS2: the preview card and the armory
  drawTutorCard(v, lesson && !sys.menus.active);                         // lane TUTOR: after the HUD, so its blocks are known
}

/** Lane LOOT: what the HUD shows of the loadout (icons, costs, cooldowns, OVERDRIVE), and the touch ULT button. */
const SKILL_LABEL = { frag_grenade: 'GRENADE', emp_pulse: 'EMP', sentry_drone: 'DRONE', phase_blink: 'BLINK', cryo_mine: 'MINE', flame_wave: 'FLAME',
  bulwark_turret: 'TURRET', hardlight_aegis: 'AEGIS', razor_fan: 'FAN' };
let lastNameM = '', lastNameR = '';
function lootHud(hs, pl) {
  const S = sys.loadout.state;
  const m = ITEM_INFO[S.melee], r = ITEM_INFO[S.ranged], s1 = ITEM_INFO[S.skill1], s2 = ITEM_INFO[S.skill2];
  hs.meleeIcon = m ? ICON[m.icon] : ICON.SABER; hs.rangedIcon = r ? ICON[r.icon] : ICON.BLASTER;
  hs.skill1Icon = s1 ? ICON[s1.icon] : -1; hs.skill2Icon = s2 ? ICON[s2.icon] : -1;
  hs.skill1Label = SKILL_LABEL[S.skill1] || ''; hs.skill2Label = SKILL_LABEL[S.skill2] || '';
  const w = pl.weapons;
  hs.skill1Cost = w.skill1 ? w.skill1.energyCost || 1 : 1; hs.skill2Cost = w.skill2 ? w.skill2.energyCost || 1 : 1;
  hs.cdSkill1 = pl.skill1CdMax > 0 ? Math.max(0, Math.min(1, pl.skillCooldown / pl.skill1CdMax)) : 0;
  hs.cdSkill2 = pl.skill2CdMax > 0 ? Math.max(0, Math.min(1, pl.skill2Cooldown / pl.skill2CdMax)) : 0;
  hs.ult = S.ult; hs.ultActive = S.ultT > 0 ? S.ultT / LOOT_TUNE.ultTime : 0;
  if (S.melee !== lastNameM || S.ranged !== lastNameR) {     // a new name only when a weapon changed (no string per frame)
    lastNameM = S.melee; lastNameR = S.ranged;
    hs.weaponName = (w.melee ? w.melee.name : '') + ' & ' + (w.ranged ? w.ranged.name : '');
  }
  const t = sys.menus.touch;
  if (t && t.hud) {
    // Lane UIBEAUTY: the touch buttons show the carried items, cooldowns, heat, medkits, and appear when useful.
    const th = t.hud;
    th.melee = hs.meleeIcon; th.ranged = hs.rangedIcon; th.skill1 = hs.skill1Icon; th.skill2 = hs.skill2Icon;
    th.cd1 = hs.cdSkill1; th.cd2 = hs.cdSkill2; th.short1 = pl.energy < hs.skill1Cost; th.short2 = pl.energy < hs.skill2Cost;
    th.heat = pl.heat > 0 ? Math.min(1, pl.heat) : 0; th.hot = !!pl.overheated; th.med = run.flask | 0;
    th.use = !!pl.inInteractZone && !pl.dead; th.ult = S.ult; th.live = S.ultT > 0 ? S.ultT / LOOT_TUNE.ultTime : 0;
    // Lane ARSENAL: a ring round the held button fills with the charge.
    th.chargeM = pl.charging ? pl.chargeMelee : 0; th.chargeR = pl.charging ? pl.chargeRanged : 0;
    th.readyM = pl.chargeReadyMelee || pl.shieldArmed; th.readyR = pl.chargeReadyRanged;   // lane ITEMS2: MELEE fires a charged shield
    t.applyHud();
  } else if (t && t.setUlt) t.setUlt(S.ult >= 1, S.ultT > 0);
}


/** The banner (biome name, ROOM CLEAR) and the line a terminal shows. */
function drawRunText() {
  // Lane UIBEAUTY: the HUD places both, clear of its own blocks and the touch buttons.
  if (game.bannerT > 0 && game.banner) sys.hud.drawBanner(game.banner, game.bannerT > 30 ? 1 : game.bannerT / 30);
  const it = sys.interact;
  if (game.mode === 'run' && it.messageTicks > 0 && it.message && !it.storyLine) sys.hud.drawMessage(it.message);
}

let resize = null;
/** rAF render callback. */
function render(alpha, frameMs) {
  if (resize) resize.apply();                  // round-1 code finding 6: resize before drawing, never after
  renderFrame(1);                              // round-2 code finding 1: always the current tick
  if (pv.onFrame) pv.onFrame();                // play-test recorder: copy the picture while it is still there
  sys.profiler.frame(frameMs);
  sys.profiler.draw(null, null);               // DOM overlay (F3); the HUD batch belongs to lane O's drawer
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function getJson(rel) {
  // Jam build: src/pack.js carries every data file (tools/neon-revenant-jam/build.mjs), so one request serves them all.
  const pack = globalThis.__NR_PACK, key = rel.startsWith('./') ? rel.slice(2) : rel;
  if (pack && typeof pack[key] === 'string') return JSON.parse(pack[key]);
  const res = await fetch(new URL(rel, import.meta.url));
  if (!res.ok) throw new Error(`${rel}: HTTP ${res.status}`);
  return res.json();
}

const HERO_CLIPS = ['IDLE', 'RUN', 'JUMP', 'FALL', 'LAND', 'ROLL', 'ATTACK1', 'ATTACK2', 'ATTACK3', 'LADDER', 'HURT', 'DEATH', 'PARRY', 'SHOOT', 'LEDGE_CLIMB'];

/** A one-bone emissive dot for the rig drawer (pickups, the grenade). */
function dotRig(id, ramp, r, core) {
  const parts = [{ shape: 'CIRCLE', bone: 'dot', a: [0, 0], r0: r, layer: 0, ramp, shade: 2, flags: 8, emissive: 5 }];
  if (core) parts.push({ shape: 'CIRCLE', bone: 'dot', a: [0, 0], r0: r * 0.5, layer: 1, ramp: core, shade: 3, flags: 8, emissive: 6 });
  return { id, boneCount: 1, bones: [{ name: 'dot' }], parts };
}

/**
 * Lane LOOT: a floor item pod. A steel cradle with a glowing data capsule floating in it, in the item's
 * colour. The pivot is the cradle's floor contact (feet), the capsule hovers 8 to 16 px up.
 */
function podRigDef(ramp) {
  const one = (shape, a, b, r0, layer, rp, shade, flags, emissive) => ({ shape, bone: 'dot', a, b, r0, layer, ramp: rp, shade, flags, emissive });
  return { id: 'pod_' + ramp, boneCount: 1, bones: [{ name: 'dot' }], parts: [
    one('CAPSULE', [-6, -1.5], [6, -1.5], 1.6, 0, 'steel', 0, 50, 0),
    one('CAPSULE', [-6, -1.5], [-4, -6], 1.0, 0, 'steel', -1, 50, 0),
    one('CAPSULE', [6, -1.5], [4, -6], 1.0, 0, 'steel', -1, 50, 0),
    one('CAPSULE', [0, -17], [0, -9], 4.2, 1, ramp, 0, 8, 2),
    one('CAPSULE', [0, -16], [0, -10], 2.4, 2, ramp, 2, 8, 3),
    one('CIRCLE', [-1, -15], undefined, 1.0, 3, 'pale', 3, 8, 5),
  ] };
}
/** The Sentry Drone: a shell, a green eye, two rotor arms. Pivot = its centre. */
function droneRigDef() {
  const one = (shape, a, b, r0, layer, rp, shade, flags, emissive) => ({ shape, bone: 'dot', a, b, r0, layer, ramp: rp, shade, flags, emissive });
  return { id: 'ally_drone', boneCount: 1, bones: [{ name: 'dot' }], parts: [
    one('CIRCLE', [0, 0], undefined, 5.5, 0, 'drone_shell', 1, 50, 0),
    one('CAPSULE', [-4, 4], [4, 4], 1.4, 0, 'steel', -1, 50, 0),
    one('CAPSULE', [-11, -6], [-4, -4], 1.0, 0, 'steel', 0, 50, 0),
    one('CAPSULE', [-13, -7], [-8, -7], 0.8, 1, 'neon_green', 2, 8, 2),
    one('CAPSULE', [11, -6], [4, -4], 1.0, 0, 'steel', 0, 50, 0),
    one('CAPSULE', [13, -7], [8, -7], 0.8, 1, 'neon_green', 2, 8, 2),
    one('CIRCLE', [2, 0.5], undefined, 2.3, 1, 'neon_green', 3, 8, 6),
  ] };
}
/** The Cryo Mine: a flat disc with a cyan lamp. Pivot = floor contact. */
function mineRigDef() {
  const one = (shape, a, b, r0, layer, rp, shade, flags, emissive) => ({ shape, bone: 'dot', a, b, r0, layer, ramp: rp, shade, flags, emissive });
  return { id: 'cryo_mine', boneCount: 1, bones: [{ name: 'dot' }], parts: [
    one('CAPSULE', [-6, -2], [6, -2], 2.0, 0, 'steel', 0, 50, 0),
    one('CAPSULE', [-4, -4], [4, -4], 1.2, 0, 'steel', 2, 50, 0),
    one('CAPSULE', [-5, -2.5], [5, -2.5], 0.6, 1, 'neon_cyan', 1, 8, 3),
    one('CIRCLE', [0, -5.5], undefined, 2.0, 2, 'neon_cyan', 3, 8, 6),
  ] };
}

const NO_WEBGL2 = 'NEON REVENANT cannot start: this browser has no WebGL2.\n\nUse a current Chrome, Edge, Firefox or Safari and turn hardware acceleration on.\n(If WebGL is switched off in the browser settings or by a policy, switch it on and reload.)';
function hasWebGL2() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch (_) { return false; }
}

async function boot() {
  if (!hasWebGL2()) { const e = new Error('WebGL2 is not available'); e.userMessage = NO_WEBGL2; throw e; }
  status('NEON REVENANT\nboot: loading');

  // Data first (one round of fetches), so the program set can be made in one go.
  const [palDef, rigJson, weaponJsons, enemies, lib, songScaffold, songUndercroft, ...clipJsons] = await Promise.all([
    getJson('./data/palettes/scaffold.json'),
    getJson('./data/rigs/hero.json'),
    Promise.all(ITEM_FILES.map((n) => getJson(`./data/weapons/${n}.json`))),
    loadEnemyContent(getJson),
    loadTemplateLibrary(getJson),
    getJson('./data/music/scaffold.json'),
    getJson('./data/music/undercroft.json'),
    ...HERO_CLIPS.map((n) => getJson(`./data/clips/hero/${n.toLowerCase()}.json`)),
  ]);
  paletteDef = palDef;
  const pals = await Promise.all(['bazaar', 'foundry', 'undercroft'].map((n) => getJson(`./data/palettes/${n}.json`)));
  biomePalettes = { scaffold: palDef, bazaar: pals[0], foundry: pals[1], undercroft: pals[2] };
  enemyContent = enemies;
  templateLib = lib;
  songs.scaffold = songScaffold; songs.undercroft = songUndercroft;
  loadItems(weaponJsons);
  bossContent = await loadBossContent(getJson);
  bossContents.foreman = bossContent;
  bossContents.lockkeeper = await loadBossContent(getJson, 'lockkeeper');
  // Lane STORY: the script (from docs/STORY_BIBLE.md) and Nona's rig.
  const [storyScript, nonaRig, nonaIdle, nonaTalk] = await Promise.all([
    getJson('./data/story/script.json'), getJson('./data/rigs/nona.json'), getJson('./data/clips/nona/idle.json'), getJson('./data/clips/nona/talk.json')]);
  status('NEON REVENANT\nboot: compiling');

  // Lane A: GL core.
  const ctx = sys.ctx = createContext(canvas);
  sys.registry = createRegistry(ctx);
  registerSdfChunks(defineChunk);                              // the contract chunks are registered by gl/shaders.js itself
  registerMaterialChunks(defineChunk);
  sys.programs = createProgramSet(ctx, [
    rigProgramDef(), ...frameGraphProgramDefs(),
    ...occluderProgramDefs(), ...shadowAtlasProgramDefs(), ...directProgramDefs(), ...giProgramDefs(), ...compositeProgramDefs(),
    terrainProgramDef(), decorProgramDef(), ...fxProgramDefs(), ...uiProgramDefs(),
  ]);
  sys.batcher = createBatcher(ctx, sys.registry);
  resize = observeResize(canvas, (w, h) => { view.backW = w; view.backH = h; });
  state.wired.push('A');

  // Lane P: profiler (F3 overlay, F9 context loss).
  sys.profiler = createProfiler(ctx);
  sys.profiler.bindKeys(window);
  state.wired.push('P');

  // Lane B: core runtime.
  sys.clock = createClock();
  sys.bus = createBus();
  sys.rng = createRng(1);
  sys.input = createInput(window, BINDINGS);
  sys.loop = createLoop({ step, render, maxSteps: LOOP.maxSteps, onError: (e) => status('stopped: ' + (e && e.message || e), true) });
  state.wired.push('B');

  // Lane E: palette and rig draw.
  const palette = sys.palette = createPalette(ctx, sys.registry);
  palette.load(palDef);
  sys.profiler.palette = palette;
  const rampId = (name) => palette.rampId(name);
  rampPale = rampId('pale');
  sys.rigDraw = createRigDraw(ctx, sys.registry, sys.programs, sys.batcher, { rampId });
  sys.rigDraw.setRampTexture(palette.rampTex);
  state.wired.push('E');

  // Lanes G and Q: the hero rig and its clips.
  hero.rig = loadRig(rigJson);
  hero.rigHandle = sys.rigDraw.registerRig(hero.rig);
  hero.clips = {};
  HERO_CLIPS.forEach((n, i) => { hero.clips[ANIM[n]] = loadClip(clipJsons[i], hero.rig); });
  // Jam twist: your last body is drawn with the hero's own rig and clips.
  heroBody.rig = rigJson;
  HERO_CLIPS.forEach((n, i) => { heroBody.clips[n.toLowerCase()] = clipJsons[i]; });
  hero.attachFlame = rigAttachIndex(hero.rig, 'flame');
  hero.attachHand = rigAttachIndex(hero.rig, 'hand');
  hero.attachTip = rigAttachIndex(hero.rig, 'weaponTip');
  hero.attachBase = rigAttachIndex(hero.rig, 'weaponBase');
  hero.attachChest = rigAttachIndex(hero.rig, 'chest');
  // Pickups and the grenade: small emissive dots on the rig drawer (lane L: pickups have no drawer).
  pickupRig[PICKUP.BITS] = sys.rigDraw.registerRig(dotRig('pickup_bit', 'hazard', 1.6, 'flame'));
  pickupRig[PICKUP.CELL] = sys.rigDraw.registerRig(dotRig('pickup_cell', 'neon_cyan', 2.0, 'pale'));
  pickupRig[PICKUP.ENERGY] = sys.rigDraw.registerRig(dotRig('pickup_energy', 'neon_green', 1.8, 'pale'));
  pickupRig[PICKUP.FOOD] = pickupRig[PICKUP.MEDKIT] = sys.rigDraw.registerRig(dotRig('pickup_food', 'neon_green', 2.4, null));
  pickupRig[PICKUP.CHIP] = sys.rigDraw.registerRig(dotRig('pickup_chip', 'neon_magenta', 2.4, 'pale'));
  grenadeRig = sys.rigDraw.registerRig(dotRig('grenade', 'steel', 2.2, 'danger_red'));
  iceRig = sys.rigDraw.registerRig(iceRigDef());                                                           // jam twist: frozen rain
  for (const r of ['flame', 'neon_cyan', 'neon_green', 'neon_magenta', 'neon_purple', 'hud_blue']) podRig[r] = sys.rigDraw.registerRig(podRigDef(r));   // lane LOOT
  droneRig = sys.rigDraw.registerRig(droneRigDef()); mineRig = sys.rigDraw.registerRig(mineRigDef());
  { const defs = arsenalRigDefs(); for (const k in defs) arsenalRig[k] = sys.rigDraw.registerRig(defs[k]); }   // lane ARSENAL
  gate.rig = sys.rigDraw.registerRig(lockGateRig());                                                         // lane BOSSES
  state.wired.push('G', 'Q');

  // Lane F: terrain and decor.
  const ropts = { rampId, rampTex: palette.rampTex };
  sys.terrain = createTerrain(ctx, sys.registry, sys.programs, ropts);
  sys.decor = createDecor(ctx, sys.registry, sys.programs, sys.batcher, ropts);
  state.wired.push('F');

  // Lane H: physics. The room's grid is loaded in load(). Hero, enemies and grenades share the store.
  sys.actors = createActors(128);
  state.wired.push('H');

  // Lanes L, I, J: systems that live across loads. Per-load state is rebuilt in resetGame().
  aiRng = sys.rng.stream('ai'); lootRng = sys.rng.stream('loot');
  aiRamps.danger_red = rampId('danger_red');
  sys.world = createWorld(POOLS.entities, { bus: sys.bus });
  sys.world.onKill = onWorldKill;
  sys.pickups = createPickups(sys.world, { bus: sys.bus, stream: lootStream, applyScroll });
  sys.combat = createCombat(sys.world, null, sys.bus, { actors: sys.actors });
  sys.ai = createAI(sys.world, null, null, sys.combat, sys.bus, { actors: sys.actors, vfx: aiVfx, clock: sys.clock, stream: aiStream });
  sys.enemyView = createEnemyView(sys.ai, { rigDraw: sys.rigDraw, rampId });
  for (const id in enemyContent) { const c = enemyContent[id]; sys.enemyView.addType(c.def, c.rig, c.clips); }
  sys.enemyView.onEvent = onEnemyClipEvent;
  // Wave 1C: a first visit has no save of any kind. Read before anything of this page writes one.
  const coldBoot = !HARNESS && query.get('scene') !== 'room' &&
    (COLD_Q !== null ? COLD_Q !== '0' : !save.hasSave('meta') && !save.hasSave('run') && !save.hasSave('settings'));
  // Lanes K and L: meta (saved), interactables, the run. The run takes world.onKill; the scene 'room' takes it back.
  sys.meta = loadMeta();
  sys.story = createStory(sys.meta, storyScript);
  // Lane TUTOR: on in the game; off on harness pages unless ?tutor=1 (?tutor=0 switches it off anywhere).
  sys.tutor = createTutor(sys.meta, { enabled: query.has('tutor') ? query.get('tutor') !== '0' : !HARNESS });
  sys.interact = createInteract(sys.world, { bus: sys.bus, pickups: sys.pickups, stream: lootStream, damage: sys.combat.damage, combat: sys.combat });
  theRun = createRun(1, sys.meta, {
    world: sys.world, bus: sys.bus, pickups: sys.pickups, interact: sys.interact, generateLevel: makeLevel,
    hooks: { onBiome, onRoom: applyRoom, spawnEnemy: spawnRunEnemy, extraEnemies: spawnLastBody, freeEntity: freeRunEntity, onWin, onSafehouse, onRune },
  });
  const baseRunKill = sys.world.onKill;
  // Lane LOOT: kills also charge OVERDRIVE, set off Volatile Core and give an elite's item and augment offer.
  runKill = (id, kind, elite, x, y, killer) => {
    baseRunKill(id, kind, elite, x, y, killer); sys.loadout.onKill(id, kind, elite, x, y, killer);
    if (id === game.bodyId) lastBodyBeaten(x, y);
    // Wave 1C: the cold open's first kill brings the logo up over play.
    if (game.coldRun && game.firstKillTicks < 0) { game.firstKillTicks = theRun.timeTicks; game.logoWait = true; }   // FIX11 (finding 12): up once the fight is over
    // Lane STORY: a working dead may say something as it breaks; an elite leaves a memory ember.
    if (kind !== ENTITY.BOSS) { storyBark(id, 'die', 15); if (elite) sys.storyWorld.dropEmber(x, y); }
    // Lane BOSSES: the Lockkeeper's reward (an item at her feet now, an augment pick) waits for her to sit down and the gate to rise.
    if (kind === ENTITY.BOSS && sys.boss && sys.boss.def.id === 'lockkeeper') {
      sys.loadout.state.sinceQueued = LOOT_TUNE.offerDelay - Math.round((sys.boss.def.deathTime + GATE_OPEN_S + 0.4) / DT);
      // The item she drops is laid on the floor in front of her, not under the body that sits down there.
      const ds = sys.loadout.state.drops, it = ds[ds.length - 1];
      if (it && Math.abs(it.x - x) < 2) it.x = Math.round(Math.max(TILE_PX * 2, Math.min(roomW - TILE_PX * 3, x + sys.boss.facing * 40)));
    }
  };
  sys.world.onKill = onWorldKill;
  theRun.portalLocked = portalLocked;            // forward and exit portals open when the room is clear
  sys.interact.portalLocked = portalLocked;
  sys.run = run;
  state.wired.push('I', 'J', 'K', 'L');

  // Lane LOOT: the carried loadout, floor items, augments, OVERDRIVE; the active skills.
  sys.loadout = createLoadout({ combat: sys.combat, sound: playSound, onLight: lootLight, camera: camProxy, pickups: sys.pickups });
  sys.skills = createSkills({ combat: sys.combat, sound: playSound, onLight: lootLight, camera: camProxy });
  // Lane ARSENAL: travelling shots, charged shots, status effects, the turret, the aegis, the razor fan.
  sys.arsenal = createArsenal({ combat: sys.combat, actors: sys.actors, sound: playSound, onLight: lootLight, camera: camProxy });
  sys.skills.arsenal = sys.arsenal;
  // Lane ITEMS2: the new types.
  sys.gear = createGear({ combat: sys.combat, actors: sys.actors, ai: sys.ai, arsenal: sys.arsenal, boss: () => sys.boss, sound: playSound, onLight: lootLight, camera: camProxy });
  sys.skills.gear = sys.gear;
  sys.ai.gear = sys.gear;
  sys.interact.onChestOpen = onChestLoot;
  theRun.lootRecord = () => sys.loadout.serialize();
  theRun.restoreLoot = (rec, pl) => sys.loadout.restore(rec, pl);
  state.wired.push('LOOT');

  // G10: one program status read per poll, yielding between polls. setTimeout, not rAF, so the
  // harness (which may never deliver a second animation frame) still gets `ready`.
  while (!sys.programs.pollReady()) await new Promise((r) => setTimeout(r, 0));
  presetSamplers();
  sys.programs.warmUp();
  if (sys.programs.warmUpErrors.length) console.warn('warmUp: ' + sys.programs.warmUpErrors.join('; '));

  // Lane C: frame graph (targets, Frame and Biome blocks, parallax city, bloom, present).
  const quality = state.quality;
  const fg = sys.frameGraph = createFrameGraph(ctx, sys.registry, sys.programs, quality, { rampId, profiler: sys.profiler });
  fg.setPalette(palette);
  sys.present = fg.present; sys.parallax = fg.parallax;
  state.wired.push('C');

  // Lane D: lights, occluder SDF, shadow atlas, direct, flood GI, composite. Plugged in as stages.
  const lights = sys.lights = createLights();
  lights.createTexture(sys.registry); lights.maxLights = quality.maxLights;
  const occluder = sys.occluder = createOccluder(ctx, sys.registry, sys.programs);   // no profiler: the stage span covers it (queries cannot nest)
  const atlas = sys.shadowAtlas = createShadowAtlas(ctx, sys.registry, sys.programs);
  const direct = sys.direct = createDirect(ctx, sys.registry, sys.programs); direct.taps = quality.shadowTaps;
  const gi = sys.gi = createGI(ctx, sys.registry, sys.programs, quality.gi);
  const composite = sys.composite = createComposite(ctx, sys.registry, sys.programs);
  composite.wet = quality.wet; composite.fog = quality.fog;
  const ambient = new Float32Array(3);
  let atlasTex = null;
  fg.setStage('prepare', (v) => { state.lightsVisible = lights.upload(v); fg.setLightCount(state.lightsVisible); });
  fg.setStage('occluder', (v, t) => { fg.setTarget('sdf', occluder.build(t.g1)); });
  fg.setStage('atlas', (v, t) => { atlasTex = atlas.fill(t.sdf, lights.tex, state.lightsVisible, fg.quality.shadowSteps); fg.setTarget('atlas', atlasTex); });
  fg.setStage('gi', (v, t) => { const b = fg.biomeData; ambient[0] = b[0]; ambient[1] = b[1]; ambient[2] = b[2]; gi.run(t.g2, t.sdf, ambient); });
  fg.setStage('direct', (v, t) => { direct.run(t.g1, t.sdf, atlasTex, lights.tex, state.lightsVisible); });
  fg.setStage('composite', (v, t) => { composite.run(t, gi, palette.rampTex, null, null, v); });
  fg.setTarget('light', direct.light); fg.setTarget('fogLight', direct.fogLight);
  fg.coverage = 'composite';
  fg.stageDebugViews = ['sdf', 'direct', 'gi'];
  // The biome: dark, cool ambient; teal haze; rain. (lane K: world/biomes.js will own this record.)
  // Round-2 look fixes W2, W3: denser near-neutral fog that takes the hue of the zone lights; ambient floor 0.42.
  fg.setBiome(p1Biome());
  state.wired.push('D');

  // Lane M: forward FX. Particles and vfx are remade in resetGame() so a load is repeatable.
  sys.fxDraw = createFxDraw(ctx, sys.registry, sys.programs, sys.batcher, { rainBase: 0.1 });
  sys.fxDraw.setRampTexture(palette.rampTex);
  sys.fxDraw.setFogLight(direct.fogLight);
  state.wired.push('M');

  // Lane O: font, HUD, menus (pass 12, backbuffer resolution).
  sys.font = createFont(ctx, sys.registry);
  sys.ui = createUi(ctx, sys.programs, sys.batcher, sys.font);
  sys.ui.setPalette(palette);
  sys.hud = createHud(sys.font, sys.batcher, sys.ui);
  sys.hud.setMap([{ x: 0, y: 0 }], []);          // P1: one room
  sys.hud.visited[0] = 1;
  sys.menus = createMenus(sys.font, sys.input, save, sys.ui, {
    onRestart: restart, onStart: startFromTitle, onTitle: () => { if (game.mode === 'run') theRun.autosave(); },
    heat: { max: () => sys.meta.heatMax | 0, get: () => sys.meta.heat | 0, set: (n) => sys.meta.setHeat(n) },   // jam build: heat levels
    onVolume: (v) => { if (sys.audio && sys.audio.setMasterVolume) sys.audio.setMasterVolume(v); },
    codex: sys.codex = createCodex(() => sys.story.codex(), { armory: true }),   // lane ITEMS2: the ARMORY tab
    lessons: sys.lessonsPage = createLessonsPage({ tutor: () => sys.tutor, isTouch, device: () => sys.input.lastDevice() }),   // lane TUTOR
  });
  sys.tutorCard = createTutorCard({ onSkip: () => { if (!sys.menus.active && sys.tutor.skip()) { cue.back(); sys.tutorCard.hide(); } } });
  sys.tutorAid = createTutorAid();
  sys.lessonsLayout = () => sys.lessonsPage.layout;
  // Lane STORY: words on screen, and the story in the rooms (Nona, the net, objects, embers).
  sys.speech = createSpeech(sys.ui, sys.font);
  sys.danger = createDanger(sys.ui);                 // wave 1A: low-health edge and heartbeat, off-screen hit arrows
  // FIX8 (round 8, findings 3 and 4): a story line is saved as seen only once it was on screen.
  sys.speech.onQueue = (e) => sys.story.queued(e); sys.speech.onShow = (e) => sys.story.mark(e); sys.speech.onLose = (e) => sys.story.unqueued(e);
  if (sys.menus.touch) sys.menus.touch.playTap = sys.speech;
  { const nr = loadRig(nonaRig);
    sys.storyWorld = createStoryWorld({ rigDraw: sys.rigDraw, story: sys.story, speech: sys.speech, createAnimator,
      nona: { rig: nr, clips: { idle: loadClip(nonaIdle, nr), talk: loadClip(nonaTalk, nr) } }, light: lootLight, sound: playSound }); }
  sys.interact.onTerminal = storyTerminal;
  titleSubline();
  sys.mapScreen = createMapScreen(sys.ui, sys.font, sys.hud, theRun);
  sys.screens = createRunScreens(sys.input, sys.font, sys.ui, theRun, {
    onNewRun: startNewRun, onContinue: continueRun, onBack: () => sys.menus.open('title'),
    isTouch: () => !!(sys.menus.touch && sys.menus.touch.active),
    // Lane LOOT: augment picks, the safehouse vendor.
    onAugment: (id) => { sys.loadout.pick(id); theRun.autosave(); },
    vendor: () => sys.loadout.state.stock,
    onBuy: (k) => { const why = sys.loadout.buy(k, theRun); if (!why) theRun.autosave(); return why; },
    bits: () => theRun.gold,
    carried: () => sys.loadout.state,                            // FIX7: the safehouse says what a buy replaces
    reserve: () => sys.gearView.reserve(),                       // lane ITEMS2: room for the offer's card
  });
  if (sys.menus.touch) sys.menus.touch.addScreen(sys.screens);   // R5-touch: taps reach these screens
  // A closed or hidden tab keeps the run as it stands.
  const keep = () => { if (game.mode === 'run' && theRun) theRun.autosave(); };
  window.addEventListener('pagehide', keep);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') keep(); });
  // Lane ITEMS2: preview cards (floor, mouse, held button, safehouse), the armory, the new items' drawing.
  sys.gearView = createGearView({ sys, game, state, view, canvas, hero, enemyContent: () => enemyContent, run: () => theRun, palette: () => paletteDef, harness: HARNESS,
    demoRigs: { drone: droneRigDef(), mine: mineRigDef(), grenade: dotRig('demo_grenade', 'steel', 2.2, 'danger_red') } });
  state.wired.push('O');

  // Drawers. G-buffer order: back wall, solid terrain, decor, rigs.
  fg.addDrawer('gbuffer', (v) => sys.terrain.draw(v, 'back'), 0);
  fg.addDrawer('gbuffer', (v) => sys.terrain.draw(v, 'solid'), 1);
  fg.addDrawer('gbuffer', (v) => sys.decor.draw(v), 2);
  fg.addDrawer('gbuffer', (v) => sys.rigDraw.flush(v), 10);
  fg.addDrawer('fx', (v) => sys.fxDraw.flush(v), 0);
  if (HUD_ON) fg.addDrawer('hud', drawHud, 0);

  // Lane N: audio. Silent until the first key or click (autoplay policy). A failure here must not stop the game.
  try {
    const audio = createAudio();
    for (const f of ['player', 'world', 'ui', 'enemy', 'loot']) await loadBank(await getJson(`./data/sfx/${f}.json`), audio);
    sys.audio = audio;
    if (audio.setMasterVolume) audio.setMasterVolume(sys.menus.volume);     // the saved setting
    if (!HARNESS) {
      sys.music = createMusic(audio, sys.rng.stream('music'));
      sys.music.setSong(songs.scaffold); game.song = 'scaffold';
    }
    audio.setBiome({ id: 'scaffold' });
    // Round-2 code finding 11: keep asking until the context really runs (a first gesture may not resume it).
    const unlock = () => {
      audio.unlock();
      if (audio.running) { window.removeEventListener('keydown', unlock); window.removeEventListener('pointerdown', unlock); }
    };
    window.addEventListener('keydown', unlock);
    window.addEventListener('pointerdown', unlock);
    state.wired.push('N');
  } catch (e) {
    console.warn('audio: ' + (e && e.message || e));
  }

  // Context loss: stop the sim; on restore rebuild registry, programs, data, then poll and resume.
  onContextLost(ctx, () => { sys.loop.stop(); status('NEON REVENANT\ncontext lost', true); });
  onContextRestored(ctx, () => sys.registry.restoreAll());
  onContextRestored(ctx, () => sys.programs.restore());
  onContextRestored(ctx, () => { sys.palette.reupload(); sys.rigDraw.restore(); sys.profiler.onContextRestored(); resumeAfterRestore(); });

  // TODO(lane J): game/boss.js

  // The harness starts in the hand-written room (old tests and tools). The game starts a run and
  // holds it under the title screen: START RUN (Space, Enter, J or E) begins it, and that key press
  // is also the gesture that unlocks the audio.
  // ?scene=room opens the hand-written room with no title (the smoke test and old captures).
  // Wave 1C: a first visit gets the cold open instead: the run waits in the Undercroft entrance next to two Wire
  // Rats, and the first key, click or tap plays it.
  if (HARNESS || query.get('scene') === 'room') await load('room', { view: query.get('view') || null });
  else {
    const qs = query.get('seed');
    // Play-tests of the jam twist: ?body=blade or ?body=gun puts a test body in the Undercroft (it stays in this
    // browser's save until it is beaten) and the run starts in the room where it waits.
    const bodyQ = query.get('body');
    if (bodyQ === 'blade' || bodyQ === 'gun') {
      sys.meta.lastBody = normalizeBody({ v: 1, biome: 'undercroft', depth: 2, run: 1, melee: bodyQ === 'gun' ? 'plasma_saber' : 'mono_katana',
        ranged: bodyQ === 'gun' ? 'rail_driver' : 'laser_blaster', skill: 'frag_grenade' });
    }
    await load('level', { seed: qs !== null ? +qs : (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0, view: query.get('view') || null, cold: coldBoot });
    if (bodyQ === 'blade' || bodyQ === 'gun') {
      const i = placeBody(sys.meta.lastBody, theRun.level, theRun.biomeId), rm = i >= 0 ? theRun.level.rooms[i] : null;
      if (rm) theRun.enterRoom(i, Math.max(0, rm.portals.findIndex((p) => p.role === PORTAL_ROLE.IN)));
    }
    if (coldBoot) {
      game.cold = 1;
      const any = () => { if (game.cold === 1) coldKey = true; };
      // FIX11 (round 11, findings 8 and 14): only a click or tap on the game (its canvas, the page around it or
      // the touch controls) plays it; a page's own buttons (the play-test recorder's start) do not.
      const onGame = (e) => { const t = e.target; return t === canvas || t === document.body || t === document.documentElement || !!(t && t.closest && t.closest('#pv-touch')); };
      const tap = (e) => { if (game.cold === 1 && onGame(e)) coldKey = true; };
      window.addEventListener('keydown', any, true);
      window.addEventListener('pointerdown', tap, true);
      window.addEventListener('touchstart', tap, { capture: true, passive: true });
    } else sys.menus.open('title');
  }
  window.addEventListener('keydown', (e) => {
    const m = /^Digit(\d)$/.exec(e.code);
    if (m) setView(+m[1] <= 1 ? null : VIEW_KEYS[+m[1]] || null);
  });
  status('NEON REVENANT  wave 3\nA/D move, Space jump, Shift roll, J saber (x3), K blaster, L parry, Q grenade, R medkit, E portals and terminals, W/S ladders, S+Space drop, Esc pause, F3 profiler');
  // The title screen lists the controls, so the boot line goes once the game is up.
  if (bootEl) bootEl.hidden = true;
  if (!HARNESS) sys.loop.start();
}

/** The biome record of the hand-written P1 room (round-2 look fixes W2, W3). */
function p1Biome() {
  const q = state.quality;
  return {
    palette: paletteDef,
    ambient: [0.045, 0.06, 0.09], ambientFloor: 0.42,
    fog: { color: [0.02, 0.05, 0.06], density: 0.12, falloff: 0.5, noiseScale: 1 / 64, scrollX: 0.12, scrollY: 0.03 },
    weather: { rain: q.rain ? 0.8 : 0, angle: 0.26, wetness: q.wet ? 0.8 : 0, wind: 0 },
  };
}

/**
 * warmUp() draws each program once with default uniforms, so every sampler reads unit 0. A program
 * that mixes sampler types (terrain: usampler2D map + sampler2D ramp; fxRain: usampler2D columns +
 * sampler2D fog light) then raises INVALID_OPERATION. Give those samplers their real units first.
 */
function presetSamplers() {
  const gl = sys.ctx.gl;
  let p = sys.programs.use('terrain');
  gl.uniform1i(p.u.uMap, 0); gl.uniform1i(p.u.uRampTex, 1);
  p = sys.programs.use('fxRain');
  gl.uniform1i(p.u.uRainColTex, 1); gl.uniform1i(p.u.uFogLight, 2);
}

/** Round-1 code finding 1: after a restore the programs relink; poll, warm up, then draw again. */
async function resumeAfterRestore() {
  const ctx = sys.ctx, gen = ctx.generation;
  while (!sys.programs.pollReady()) {
    await new Promise((r) => setTimeout(r, 0));
    if (ctx.lost || ctx.generation !== gen) return;
  }
  presetSamplers();
  sys.programs.warmUp();
  sys.loop.resetTiming();
  if (!HARNESS) sys.loop.start();
  status('NEON REVENANT\ncontext restored');
}

// Keys 2..9 -> debug views (1 = lit).
const VIEW_KEYS = [null, null, 'ramp', 'normal', 'emissive', 'sdf', 'direct', 'gi', 'flags', 'ids'];
/** Legacy names of the wave 1 smoke build, kept for tools: g0 -> ramp, g1 -> normal, g2 -> emissive. */
const VIEW_ALIAS = { g0: 'ramp', g1: 'normal', g2: 'emissive' };
/** Debug view switch. null or 'lit' = the lit scene; any name of contracts.DEBUG_VIEWS. */
function setView(name) {
  let n = name || null;
  if (n && VIEW_ALIAS[n]) n = VIEW_ALIAS[n];
  if (n === 'lit') n = null;
  if (n && !DEBUG_VIEWS.includes(n)) throw new Error(`__pv.setView: unknown view "${name}" (have ${DEBUG_VIEWS.join(', ')})`);
  state.debugView = n;
  sys.frameGraph.setDebugView(n);
}

function hexRgb(hex, out) {
  const v = parseInt(hex.slice(1), 16);
  out[0] = (v >> 16 & 255) / 255; out[1] = (v >> 8 & 255) / 255; out[2] = (v & 255) / 255;
}

/**
 * Scene loader. 'room' is the hand-written P1 room; 'level' starts a run (Undercroft, then Scaffold Row).
 * TODO(lanes E, D): 'asset' | 'lighttest'.
 * params: { seed, view, enemies }. For 'room', enemies: true spawns the P1 enemies and false leaves the room
 * empty; left out, the page default applies (on in the game, off under ?harness=1 unless ?enemies=1).
 * For 'level', enemies default to on; { biome: 'scaffold' } starts in that biome, { room: n } in room n of it,
 * { god: true } makes the hero take no damage and { fight: true } stands him in front of the first ground enemy.
 */
async function load(scene, params) {
  if (!contracts.SCENES.includes(scene)) throw new Error(`__pv.load: unknown scene "${scene}"`);
  if (scene !== 'room' && scene !== 'level') throw new Error(`__pv.load("${scene}"): not wired yet (this build has "room" and "level")`);
  const prm = params || {};
  state.scene = scene;
  state.tick = 0;
  state.frame = 0;
  state.scripted = null;
  sys.loop.setTick(0);
  sys.loop.resetTiming();
  sys.clock.reset();
  sys.input.reset();
  sys.input.setScripted(null);
  sys.bus.clear();
  game.seed = prm.seed === undefined ? 1 : prm.seed | 0;
  game.enemies = prm.enemies === undefined ? (scene === 'level' ? RUN_ENEMIES_DEFAULT : ENEMIES_DEFAULT) : !!prm.enemies;
  game.god = false; game.restarts = 0;
  game.won = 0; game.wonT = 0; game.banner = ''; game.bannerT = 0; game.aggroHold = 0;
  sys.rng = createRng(game.seed);
  sys.profiler.reset();
  sys.frameGraph.frame = 0;
  sys.menus.close();
  setView(prm.view || null);

  if (scene === 'level') {
    startRun(game.seed, prm);
    game.god = !!prm.god;                        // perf runs: the hero must outlive the measurement
    if (prm.fight) {                             // perf runs: stand the hero in front of the first ground enemy so the room fights
      const ai = sys.ai;
      for (let i = 0; i < ai.count; i++) {
        if (!ai.alive[i] || ai.defs[i].flying) continue;
        const e = enemyInfo(i), pl = sys.player;
        pl.teleport(e.x + (e.facing < 0 ? -24 : 24), e.y);
        sys.camera.teleport(pl.x, pl.y, pl.facing);
        break;
      }
    }
    return;
  }

  // The hand-written room: collision, terrain map, decor, lights, rain. Nothing of a run stays behind.
  sys.tutorCard.hide(); sys.tutorAid.clear();
  game.mode = 'p1'; run = p1run; sys.run = run;
  sys.world.onKill = onWorldKill;
  sys.world.setRoom(null);
  sys.interact.clear(); sys.interact.dirty = false;
  sys.hud.clearPrompt();
  sys.hud.setMap([{ x: 0, y: 0 }], []);
  sys.hud.visited[0] = 1; sys.hud.state.mapCurrent = 0;
  usePalette(null);
  sys.frameGraph.setBiome(p1Biome());
  room = buildP1Room();
  roomW = room.w * TILE_PX; roomH = room.h * TILE_PX;
  sys.tiles = createTiles(room.w, room.h, room.collision);
  sys.walkTiles = createTiles(room.w, room.h, walkCollision(room.w, room.h, room.collision));
  sys.terrain.setLevel(room.w, room.h, room.collision, room.material, room.back);
  sys.decor.setLevel(room.decor, roomW, roomH);
  sys.parallax.setRoom(roomW);                 // round-2 look fix W4: city signs take the room's light zone
  addRoomLights(room.spawnX, room.spawnY);

  resetGame();
}

const lightRgb = [0, 0, 0];
/** The light list of the loaded room: one light per emissive decor item, then the hero's own. */
function addRoomLights(heroX, heroY) {
  const L = sys.lights, D = sys.decor.lights, rgb = lightRgb;
  L.clear();
  for (let i = 0; i < sys.decor.lightCount; i++) {
    const k = i * DECOR_LIGHT_FLOATS;
    hexRgb(paletteDef.ramps[D[k + 3]].colors[5], rgb);
    const big = D[k + 2] >= 72;
    // Strip lights and portals cast shadows and light the haze; terminal and sign glows are small fills.
    const lid = L.add(D[k], D[k + 1], big ? D[k + 2] * 1.1 : D[k + 2] * 1.3, rgb[0], rgb[1], rgb[2], D[k + 4] * 1.5, D[k + 5] + 12,
      big ? LIGHT_FLAG.SHADOW | LIGHT_FLAG.FOG : 0);
    if (lid >= 0 && D[k + 6] > 0) L.setCone(lid, 0, 1, D[k + 6]);      // round-2 look fix W1: strip lights shine down
  }
  // The hero's orange flame and saber light: the only warm light in the room (bible: orange is the player's).
  hero.light = L.add(heroX, heroY - 20, 56, 1.0, 0.48, 0.1, 1.3, 18, LIGHT_FLAG.FLICKER);
}

// ---------------------------------------------------------------------------
// The run (lanes K and L): levels, room swaps, portals, win.
// ---------------------------------------------------------------------------

/** deps.generateLevel of the run: lane K's level in the played game's shape (world/graph.js RUN_PLAN). */
function makeLevel(biomeId, seed, runes, opts) {
  if (biomeId === 'foreman') return buildForemanLevel(bossContent.template, seed);
  const level = generateLevel(biomeId, seed, runes, templateLib, { run: true, via: opts && opts.via });
  // Lane BOSSES: the Undercroft ends in the Lock Chamber; its way up runs through the Lockkeeper.
  if (biomeId === 'undercroft') spliceBossArena(level, bossContents.lockkeeper);
  return level;
}

/** True while the room still holds enemies the player has to kill (the look of its forward portals). */
function roomHolds(rm) {
  const st = rm.state;
  if (!game.enemies || !st || st.cleared) return false;
  if (rm.boss) return true;
  for (let i = 0; i < rm.spawns.length; i++) if (!st.dead[i]) return true;
  return false;
}

/**
 * run.portalLocked and interact.portalLocked: forward, challenge and exit portals open when the
 * room's enemies are dead; an exit behind a rune the player lacks stays shut.
 */
function portalLocked(i) {
  const rm = theRun.room, p = rm && rm.portals ? rm.portals[i] : null;
  if (!p) return true;
  if (p.locked) return true;
  if (rm.state && rm.state.cleared) return false;
  if (rm.boss && roomHolds(rm)) return true;      // lane BOSSES: the door shuts behind you until the boss is down
  return p.role === PORTAL_ROLE.FORWARD || p.role === PORTAL_ROLE.EXIT || p.role === PORTAL_ROLE.CHALLENGE;
}

/** Decor and lights of the run's room. A portal that is still shut is drawn in danger red. Allocates: room swaps and portal openings only. */
function rebuildRoomLook() {
  const rm = room, items = [], holds = roomHolds(rm);
  for (const it of rm.decor) {
    const p = it.portal !== undefined ? rm.portals[it.portal] : null;
    if (p && holds && !p.locked && (p.role === PORTAL_ROLE.FORWARD || p.role === PORTAL_ROLE.EXIT || p.role === PORTAL_ROLE.CHALLENGE || (rm.boss && p.role === PORTAL_ROLE.IN))) items.push({ ...it, ramp: 'danger_red', shade: -2 });
    else items.push(it);
  }
  sys.interact.decorItems(items);                // chests (and crates) are not in room.decor
  sys.interact.dirty = false; game.decorDirty = false;
  sys.decor.setLevel(items, roomW, roomH);
  const pl = sys.player;
  addRoomLights(pl.x, pl.y);
}

const zeroTmp = new Int32Array(64);
/** World id 0 means "no entity" to combat and the AI. A room swap frees it with everything else: take it back. */
function reserveZero() {
  const w = sys.world;
  if (w.alive[0]) return;
  let n = 0, id;
  while ((id = w.create(ENTITY.PROP, TEAM.NEUTRAL, -1)) > 0 && n < zeroTmp.length) zeroTmp[n++] = id;
  while (n > 0) w.destroy(zeroTmp[--n]);
}

/** hooks.onRoom: load a room of the run everywhere and stand the hero at (x, y), its feet centre. */
function applyRoom(rm, roomIndex, portalIndex, x, y, facing) {
  const pl = sys.player, cam = sys.camera, world = sys.world;
  dropBoss();
  frozenRain.clear();                            // before the grids change: the ice cells go back in the old room
  game.bodyId = -1;
  room = rm; roomW = rm.pxW; roomH = rm.pxH;
  sys.tiles = createTiles(rm.w, rm.h, rm.collision);
  sys.walkTiles = createTiles(rm.w, rm.h, rm.walk || walkCollision(rm.w, rm.h, rm.collision));
  sys.terrain.setLevel(rm.w, rm.h, rm.collision, rm.material, rm.back);
  sys.parallax.setRoom(roomW);
  // The old room's enemies were released one by one (hooks.freeEntity); this drops shots, tokens and the room timer.
  sys.ai.clear(true);
  sys.enemyView.clear();
  sys.grenades.clear();
  sys.ai.setTiles(sys.tiles);
  sys.enemyView.setTiles(sys.tiles);
  sys.particles.clear();
  sys.vfx.clear();
  const rainOn = state.quality.rain && rm.rain ? theRun.level.biomeDef.weather.rain : 0;
  sys.vfx.setRain(rainOn, rainOn > 0 ? rm.rain : null);
  reserveZero();
  cam.setBounds(0, 0, roomW, roomH);
  pl.setRoom(sys.walkTiles, x, y, sys.tiles);    // the hero walks the grid with thin roofs one-way; his shots use the real one
  pl.facing = facing;
  // Lane LOOT: skills lapse with the room; the room's floor items load. The run's first room has a weapon
  // a few steps in from the arrival door, so a new item is met at once.
  sys.skills.clear();
  sys.skills.setRoom(sys.tiles, sys.vfx);
  sys.arsenal.clear();
  sys.arsenal.setRoom(sys.tiles, sys.vfx);
  sys.loadout.setRoom(rm, sys.vfx);
  sys.gear.clear(); sys.gear.setRoom(sys.tiles, sys.vfx, sys.particles);   // lane ITEMS2
  if (theRun.biomesEntered === 1 && rm.tag === 'entrance' && !(rm.state && rm.state.seeded)) {
    let sx = x;
    for (const d of [72, 56, 40, 24]) {
      const cx = x + facing * d;
      if (!sys.tiles.solidAt(cx, y - 8) && !sys.tiles.solidAt(cx, y - 20) && (sys.tiles.solidAt(cx, y + 2) || sys.tiles.atPx(cx, y + 2) === contracts.TILE.ONEWAY)) { sx = cx; break; }
    }
    sys.loadout.seedStarter(rm, sx, y);
  }
  world.x[pl.id] = pl.x; world.y[pl.id] = pl.y;
  rebuildRoomLook();
  cam.teleport(pl.x, pl.y, facing);
  pl.update(0);                                  // pose the rig in the new room
  syncVisited(sys.hud, theRun.level);
  sys.hud.visited[roomIndex] = 1; sys.hud.state.mapCurrent = roomIndex;
  sys.hud.clearPrompt();
  placeGate(rm);
  if (rm.boss && game.enemies && !rm.state.cleared) spawnBoss(rm);
  barked.clear();
  sys.storyWorld.onRoom(rm, theRun.level, theRun.biomeId, roomIndex, sys.tiles, x, y, facing, theRun.biomesEntered === 1 && rm.tag === 'entrance');
  if (theRun.biomesEntered === 1 && rm.tag !== 'entrance' && !rm.boss) sys.loadout.scout(rm, sys.tiles, x, y, facing);   // lane ITEMS2: new types early
  sys.tutor.enterRoom(theRun.biomesEntered + ':' + theRun.biomeId + ':' + roomIndex, tutorRoomInfo(rm));   // lane TUTOR
  game.swapped = true;
}

/**
 * A boss of an arena room (game/boss.js): The Foreman (his death wins the run) or the Lockkeeper (the
 * Undercroft's exit room: her death opens Lock 9 and the way on). Its name goes up as the banner and
 * the music plays its boss figure.
 */
function spawnBoss(rm) {
  const c = bossContents[rm.bossId || 'foreman'] || bossContent;
  const lock = c.def.id === 'lockkeeper';
  // FIX8 (round 8, finding 6): on a phone the boss starts nearer the middle, so her intro is not played under the
  // right thumb's buttons: at the door the view's left half covers about 0.4 of these 34-36 tile arenas.
  // A mirrored arena (the Lock Chamber, entered by its right door) has her on the left, under the left thumb's
  // stick: there she starts as far from the left wall instead.
  const mirroredArena = rm.boss.x < roomW / 2;
  const bossX = !isTouch() ? rm.boss.x
    : mirroredArena ? Math.max(rm.boss.x, Math.round(roomW * 0.64)) : Math.min(rm.boss.x, Math.round(roomW * 0.36));
  sys.boss = createBoss(sys.world, bossDefAtHeat(c.def, game.mode === 'run' ? theRun.heat : 0), { x: TILE_PX, y: TILE_PX, w: roomW - 2 * TILE_PX, h: rm.boss.y - TILE_PX }, {
    rig: c.rig, clips: c.clips, actors: sys.actors, tiles: sys.tiles, combat: sys.combat, bus: sys.bus,
    x: bossX, y: rm.boss.y, vfx: sys.vfx, clock: sys.clock, camera: sys.camera, stream: aiStream, rigDraw: sys.rigDraw, particles: sys.particles,
    rampId: (n) => sys.palette.rampId(n), sound: playSound,
    onDefeat: lock ? onLockkeeperDown : () => { sys.hud.state.bossMax = 0; theRun.win(); },
  });
  if (isTouch()) sys.boss.assist = TOUCH_BOSS_ASSIST;
  sys.boss.writeHud(sys.hud.state);
  // FIX8 (round 8, finding 6): the boss bar carries the name; no second banner.
  game.banner = ''; game.bannerT = 0;
  if (sys.music) sys.music.stinger('boss');
  storyBossIntro(c.def.id);
}
/** True while the touch controls are in use (a phone). */
function isTouch() { return !!(sys.menus && sys.menus.touch && sys.menus.touch.active); }

/** The Lock Chamber's gate: over the floor exit of a Lockkeeper room, shut until she is down. */
function placeGate(rm) {
  gate.on = false; gate.opening = false;
  if (rm.bossId !== 'lockkeeper') return;
  // The floor exit (the lowest; on the right unless the arena is mirrored).
  const p = rm.portals.filter((q) => q.role === PORTAL_ROLE.EXIT).sort((q1, q2) => q2.py - q1.py)[0];
  if (!p) return;
  gate.on = true; gate.x = p.px; gate.y = p.py; gate.open = rm.state && rm.state.cleared ? 1 : 0;
}
/** onDefeat of the Lockkeeper: she has sat down. The gate grinds up; the shaft behind it is dry. */
function onLockkeeperDown() {
  sys.hud.state.bossMax = 0;
  if (gate.on && gate.open < 1) gate.opening = true;
  game.decorDirty = true;
}
/** One tick of the gate going up: dust (not water) falls out of the shaft, the floor shakes. */
function stepGate() {
  if (!gate.opening) return;
  gate.open += DT / GATE_OPEN_S;
  const top = gate.y - gate.open * GATE_H;
  if ((state.tick & 1) === 0) sys.particles.emit(EMITTER.DUST, gate.x + ((state.tick * 7) % 40) - 20, gate.y - 2, 0, -1, 2);
  if ((state.tick % 5) === 0) sys.particles.emit(EMITTER.SMOKE, gate.x + ((state.tick * 13) % 36) - 18, top + 4, 0, 1, 1);
  if ((state.tick % 20) === 0) { playSound('crate_break', gate.x, gate.y - 40, 0.6); sys.camera.shake(0.12); }
  if (gate.open >= 1) { gate.open = 1; gate.opening = false; playSound('explosion', gate.x, gate.y - 40, 0.5); sys.camera.shake(0.3); }
}
const GATE_OPEN_S = 1.8, GATE_H = 84;
/** Room swap or new game: the world entities are already gone, or are about to be cleared. */
function dropBoss() {
  storyBoss.id = '';
  if (sys.boss) { sys.boss.dispose(true); sys.boss = null; }
  if (sys.hud) sys.hud.state.bossMax = 0;
}

/** hooks.spawnEnemy: one enemy from room.spawns[index]. */
function spawnRunEnemy(spawn, index) {
  if (!game.enemies) return -1;
  sys.ai.spawnIndex = index;
  const bd = theRun.level && theRun.level.biomeDef;
  sys.ai.damageBoost = bd && bd.enemyDamage > 0 ? bd.enemyDamage : 1;   // wave 1A: Undercroft and Scaffold Row hit harder
  const id = spawnFromRecord(sys.ai, enemyContent, spawn, theRun.depth);
  sys.ai.spawnIndex = -1; sys.ai.damageBoost = 1;
  // Jam build: heat 2 (IRON SKIN) and up: the room's enemies have 30% more health.
  const hpMul = heatMods(theRun.heat).enemyHpMul, slot = id > 0 && hpMul !== 1 ? sys.ai.slotOf(id) : -1;
  if (slot >= 0) { const ai = sys.ai; ai.maxHp[slot] = ai.hp[slot] = Math.round(ai.maxHp[slot] * hpMul); sys.world.hp[id] = sys.world.maxHp[id] = ai.hp[slot]; }
  return id;
}

/** Jam twist: the body's enemy type for a style ('blade' | 'gun'), registered with the enemy view on first use. */
function lastBodyType(style) {
  let def = bodyTypes[style];
  if (!def) {
    def = bodyTypes[style] = loadEnemyDef(bodyEnemyJson(style));
    sys.enemyView.addType(def, heroBody.rig, bodyClips(style, heroBody.clips));
  }
  return def;
}
const itemSlot = (id) => (ITEM_INFO[id] ? ITEM_INFO[id].slot : '');

/**
 * hooks.extraEnemies: your last body, when this is the room it waits in. It stands on a floor in the room,
 * facing the door you came in by. A side room is preferred (game/lastbody.js placeBody), so it is a fight
 * the player chooses. Nona says one line the first time each run that the body is near, and when it is met.
 */
function spawnLastBody(rm, roomIndex) {
  const rec = sys.meta.lastBody;
  if (game.mode !== 'run' || !game.enemies || !rec || !heroBody.rig) return 0;
  if (placeBody(rec, theRun.level, theRun.biomeId) !== roomIndex) return 0;
  const p = standPoint(rm, TILE_PX);
  if (!p) return 0;
  sys.ai.spawnIndex = -1;
  const id = spawnEnemy(sys.ai, lastBodyType(bodyStyle(rec, itemSlot)), p.x, p.y, theRun.depth, false);
  if (id < 0) return 0;
  const slot = sys.ai.slotOf(id), pl = sys.player;
  if (slot >= 0 && pl) sys.ai.face(id, pl.x < p.x ? -1 : 1);
  game.bodyId = id;
  game.banner = 'YOUR LAST BODY'; game.bannerT = 210;
  const st = sys.story;
  st.setContext(runNo(), theRun.biomeId, '', 0);
  storySay(st.pick('BODY.'), { anchor: 'bottom', owner: 'body' });
  return 1;
}
/** On entering a biome where the body waits: a word from Nona, so the detour is a choice the player can make. */
function lastBodyNear() {
  const rec = sys.meta.lastBody;
  if (game.mode !== 'run' || !rec || game.bodyBiome === theRun.biomeId || bodyBiome(rec) !== theRun.biomeId) return;
  if (placeBody(rec, theRun.level, theRun.biomeId) < 0) return;
  game.bodyBiome = theRun.biomeId;
  const st = sys.story;
  st.setContext(runNo(), theRun.biomeId, '', 0);
  storySay(st.pick('BODYNEAR.'), { anchor: 'bottom', owner: 'body' });
}
/** The body is down: it drops the item it carried, and is gone for good. */
function lastBodyBeaten(x, y) {
  const rec = sys.meta.lastBody;
  game.bodyId = -1;
  if (!rec) return;
  const item = bodyReward(rec);
  if (item && ITEM_INFO[item]) sys.loadout.drop(item, x, y);
  sys.meta.lastBody = null;
  sys.meta.save();
  game.banner = BODY_WIN_BANNER; game.bannerT = 180;
  const st = sys.story;
  st.setContext(runNo(), theRun.biomeId, '', 0);
  storySay(st.pick('BODYWIN.'), { anchor: 'bottom', owner: 'body' });
}

/** hooks.freeEntity: an entity the room swap removes. Enemies give back their actor, AI row and hurtbox. */
function freeRunEntity(id) { sys.ai.release(id); }

/** The ramp set of a biome (same ramp ids and names everywhere) and the colour the hero's flame burns in it (G18). */
function usePalette(b) {
  const def = (b && biomePalettes[b.palette]) || biomePalettes.scaffold;
  if (paletteDef !== def) { paletteDef = def; sys.palette.load(def); }
  if (sys.vfx) sys.vfx.flameRamp = b && b.heroFlame ? sys.palette.rampId(b.heroFlame) : 0;
}

/** hooks.onBiome: the look, the sound and the minimap of a biome. */
function onBiome(level, biomeId) {
  usePalette(level.biomeDef);
  const b = level.biomeDef, fp = biomeFrameParams(b, state.quality, paletteDef);
  fp.ambientFloor = Math.max(fp.ambientFloor, 0.42);                         // round-2 look fix W3
  if (biomeId === 'scaffold') { fp.fog.color = [0.02, 0.05, 0.06]; fp.fog.density = 0.12; }   // W2
  if (!(b.parallax && b.parallax.city)) fp.parallax = { groups: 0 };         // no city skyline underground
  sys.frameGraph.setBiome(fp);
  if (sys.audio) sys.audio.setBiome({ id: biomeId });
  if (sys.music && songs[b.music] && game.song !== b.music) { sys.music.setSong(songs[b.music]); game.song = b.music; }
  if (sys.music && theRun.biomesEntered > 1) sys.music.stinger('biome');
  // Minimap: the room graph of the level.
  const m = mapLayout(level);
  sys.hud.setMap(m.nodes, m.links);
  game.banner = BANNERS[biomeId] || ''; game.bannerT = 210;
  lastBodyNear();
  // The passage between biomes refilled the medkit (run.enterPassage); the hero owns the charges.
  if (sys.player && theRun.biomesEntered > 1) sys.player.medkits = Math.max(sys.player.medkits, theRun.flaskMax);
}

/** hooks.onSafehouse: between two biomes. */
function onSafehouse() {
  sys.hud.clearPrompt(); game.banner = ''; game.bannerT = 0;
  // Lane LOOT: one augment for leaving the biome (once per exit, a resumed save does not add another),
  // then the safehouse with the vendor's stock.
  sys.loadout.onBiomeExit(theRun.biomesEntered);
  sys.loadout.restock(theRun.biomesEntered);
  const cards = sys.loadout.offer();
  if (cards && cards.length) sys.screens.openAugment(cards, true);
  else sys.screens.openSafehouse();
  storySafehouse();
}

/** hooks.onRune: a rune was taken; its exits have opened. */
function onRune(bit) {
  game.banner = 'RUNE: ' + (RUNE_NAMES[bit] || ''); game.bannerT = 210; game.decorDirty = true; cue.chest();
  const e = sys.story.line(RUNE_LINE[bit]);
  if (e && !sys.story.seen(e.id)) { storySay(e, { anchor: 'bottom', owner: 'rune', front: true }); sys.interact.storyLine = true; }
  sys.story.flag('newRune');
  if (bit === contracts.RUNE.GRAPPLE_LINE) sys.story.flag('grapple');
}

/** hooks.onWin: the last exit portal was taken. */
function onWin() {
  fillStats();
  // Jam build: the heat won at, and the heat this win opened (game/heat.js).
  const h = theRun.heat | 0, open = theRun.heatUnlocked | 0;
  sys.menus.winLine = (h > 0 ? 'THE FOREMAN IS DOWN AT HEAT ' + h + '.' : 'THE FOREMAN IS DOWN.') + (open > 0 ? ' HEAT ' + open + ' IS OPEN.' : '');
  if (open > 0) { sys.meta.setHeat(open); game.banner = 'HEAT ' + open + ': ' + HEAT_RULES[open - 1].name; game.bannerT = 240; }
  sys.hud.clearPrompt();
  game.won = 1; game.wonT = 0;
  storyEnding();
  cue.win();
}

/**
 * A new run from its first room: fresh hero, counters, level. Used by load('level'), the title's
 * START RUN, the death screen's NEW RUN and the pause menu's RESTART RUN.
 * @param {number} seed @param {{biome?:string, room?:number}} [prm] tools: start in another biome or room
 */
function startRun(seed, prm) {
  game.mode = 'run'; run = theRun; sys.run = run;
  sys.screens.close();
  sys.world.onKill = runKill;
  game.seed = seed >>> 0;
  sys.rng = createRng(game.seed);
  sys.menus.close();
  game.won = 0; game.wonT = 0; game.roomsCleared = 0; game.banner = ''; game.bannerT = 0; game.aggroHold = 0;
  game.bodyId = -1; game.bodyBiome = ''; game.iceShown = false;
  if (!sys.tiles) sys.tiles = createTiles(1, 1, new Uint8Array(1));
  if (!sys.walkTiles) sys.walkTiles = sys.tiles;
  newGame(0, 0);
  // wave 1C: a cold open plays at once: no opening, no drop down the chute, no line before the first move
  const cold = !!(prm && prm.cold);
  game.cold = 0; game.coldRun = cold; game.logoT = 0; game.firstKillTicks = -1; game.logoWait = false;
  sys.storyWorld.onRunStart(runNo(), !cold, storyOpening && !cold);   // lane STORY: the core drops into the net; the opening once
  storyOpening = false;
  sys.tutor.newRun();                                              // lane TUTOR: a new run's rooms are all new
  if (cold) sys.tutor.coldOpen();                                  // wave 1C: JUMP, ATTACK, then the held strike, in order
  theRun.restart(game.seed);                     // first biome, entrance room (hooks: onBiome, applyRoom, spawnRunEnemy)
  if (cold) {
    coldRats();
    // FIX11 (round 11, finding 4): the room shows while the cold open waits; no iris wipe to open (the sim is held).
    theRun.iris = 0; theRun.phase = RUN_PHASE.PLAY; theRun.busy = false;
  }
  game.coldCalm = cold;                          // FIX11 (round 11, finding 3): the rats wait for the ATTACK prompt
  if (prm && prm.biome && prm.biome !== theRun.biomeId) theRun.enterBiome(prm.biome);
  if (prm && prm.room > 0 && theRun.level.rooms[prm.room]) {
    const rm = theRun.level.rooms[prm.room];
    theRun.enterRoom(prm.room, Math.max(0, rm.portals.findIndex((p) => p.role === PORTAL_ROLE.IN)));
  }
  const pl = sys.player;
  theRun.flaskMax = Math.max(theRun.flaskMax, pl.medkits);
  if (heatMods(theRun.heat).noMedkits) theRun.flaskMax = 0;     // jam build: heat 4 (NO MEDKITS) and up
  pl.medkits = theRun.flask = theRun.flaskMax;
  sys.enemyView.update(0);
  game.swapped = false;
}

/**
 * Wave 1C: the cold open's two Wire Rats, on the entrance floor a few steps ahead of the hero (behind him when
 * the floor ahead is too short). They are not in the room's spawn list: once dead they stay dead.
 */
function coldRats() {
  const pl = sys.player, rat = enemyContent && enemyContent.rat;
  if (!game.enemies || !rat || !pl) return;
  const tl = sys.tiles, y = Math.round(pl.y);
  // Integration (1A x 1C): the rats hit with the biome's danger boost, as the room's own spawns do (spawnRunEnemy).
  const bd = theRun.level && theRun.level.biomeDef;
  sys.ai.damageBoost = bd && bd.enemyDamage > 0 ? bd.enemyDamage : 1;
  try { coldRatsPlace(pl, rat, tl, y); } finally { sys.ai.damageBoost = 1; }
}

function coldRatsPlace(pl, rat, tl, y) {
  const standAt = (x) => x > TILE_PX && x < roomW - TILE_PX && !tl.solidAt(x - 6, y - 6) && !tl.solidAt(x + 6, y - 6) && !tl.solidAt(x, y - 12) &&
    (tl.solidAt(x - 5, y + 2) || tl.atPx(x - 5, y + 2) === contracts.TILE.ONEWAY) && (tl.solidAt(x + 5, y + 2) || tl.atPx(x + 5, y + 2) === contracts.TILE.ONEWAY);
  for (const s of [pl.facing, -pl.facing]) {
    let n = 0;
    for (const d of COLD_RATS) {
      const x = Math.round(pl.x + s * d);
      // the floor all the way there, so the rats stand on the hero's floor
      let ok = standAt(x);
      for (let k = 16; ok && k < d; k += 8) if (!standAt(Math.round(pl.x + s * k))) ok = false;
      if (!ok) continue;
      const id = spawnEnemy(sys.ai, rat.def, x, y, theRun.depth, false);
      if (id >= 0) { sys.ai.face(id, -s); n++; }
    }
    if (n) return;
  }
}

/** The title's START RUN: offer the saved run when there is one. */
function startFromTitle() {
  const rec = save.loadSave('run', {});
  if (usableSave(rec)) { sys.screens.openResume(rec); return; }
  startNewRun();
}

/** A new run: a new seed each time, unless the page pins one with ?seed=. */
function startNewRun() {
  save.clearSave('run');
  // wave 1C: a cold open skipped the opening; the next START RUN plays it (if it was never shown)
  storyOpening = ((sys.meta.runs | 0) === 0 || !!sys.meta.story.flags.coldOpen) && !sys.story.shown('OPEN.1');
  const qs = query.get('seed');
  startRun(qs !== null ? +qs : (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0, null);
}

/** Go on with a saved run (run.serialize record). */
function continueRun(rec) {
  game.mode = 'run'; run = theRun; sys.run = run;
  sys.world.onKill = runKill;
  game.seed = rec.seed >>> 0;
  sys.rng = createRng(game.seed);
  sys.menus.close();
  game.won = 0; game.wonT = 0; game.roomsCleared = 0; game.banner = ''; game.bannerT = 0; game.aggroHold = 0;
  newGame(0, 0);
  sys.storyWorld.onRunStart(runNo(), false, false);
  sys.tutor.resumeRun();                                           // lane TUTOR: the rooms it entered stay entered
  if (!theRun.resume(rec)) { startNewRun(); return; }
  sys.enemyView.update(0);
  game.swapped = false;
}

/**
 * Everything that plays, from scratch, with the hero's feet at (x, y): FX pools, entities, the
 * camera, the hero. No room-specific state (rain, camera bounds, enemies): the caller adds it.
 * It does not touch the tick counter or the input, so it is safe inside a tick (hitstops are dropped).
 */
function newGame(x, y) {
  frozenRain.clear();
  aiRng = sys.rng.stream('ai'); lootRng = sys.rng.stream('loot');
  // FX pools (remade so the same load + input gives the same pixels).
  const rampId = (name) => sys.palette.rampId(name);
  sys.particles = createParticles(POOLS.particles, { rampId, seed: 0x9e3779b9 });
  sys.vfx = createVfx({
    particles: sys.particles, rampId, seed: 0x51ed270b,
    onLight: (x, y, radius, r, g, b, intensity, ticks) => { sys.lights.flash(x, y, radius, r, g, b, intensity, ticks); },
  });

  // Entities: drop the old room's, then the hero takes world id 1 (id 0 is kept as "no entity").
  dropBoss();
  gate.on = false; gate.opening = false;
  const a = sys.actors, world = sys.world, combat = sys.combat;
  sys.ai.clear();
  sys.enemyView.clear();
  if (sys.grenades) sys.grenades.clear();
  if (hero.actor >= 0) a.kill(hero.actor);
  sys.pickups.clear();
  combat.clear();
  combat.onHit = null; combat.onParry = null;      // the new player chains its own
  world.clear();
  world.create(ENTITY.PROP, TEAM.NEUTRAL, -1);      // id 0
  sys.clock.reset();
  sys.ai.setTiles(sys.tiles);
  sys.enemyView.setTiles(sys.tiles);

  // Lane I: camera, feel, grenades, the hero.
  const cam = sys.camera = createCamera({ w: INTERNAL_W, h: INTERNAL_H });
  sys.feel = createFeel(sys.clock, cam, sys.lights, sys.particles, sys.audio, sys.input, { vfx: sys.vfx, soundId, emitters: EMITTER });
  combat.feel = sys.feel;
  sys.grenades = createGrenades(a, combat, sys.bus, { vfx: sys.vfx, feel: sys.feel });
  sys.animator = createAnimator(hero.rig, hero.clips);
  sys.skills.clear();
  sys.skills.setRoom(sys.tiles, sys.vfx);
  sys.arsenal.clear();
  sys.arsenal.setRoom(sys.tiles, sys.vfx);
  sys.gear.clear(); sys.gear.setRoom(sys.tiles, sys.vfx, sys.particles);   // lane ITEMS2
  const pl = sys.player = createPlayer(world, a, sys.animator, sys.input, {
    tiles: sys.walkTiles || sys.tiles, rayTiles: sys.tiles, solids: null, bus: sys.bus, combat, feel: sys.feel, camera: cam,
    grenades: sys.grenades, vfx: sys.vfx, particles: sys.particles, skills: sys.skills, arsenal: sys.arsenal, gear: sys.gear,
    x, y,
    melee: itemDef(STARTING_LOADOUT.melee), ranged: itemDef(STARTING_LOADOUT.ranged),
    skill1: itemDef(STARTING_LOADOUT.skill1), medkit: itemDef(STARTING_LOADOUT.medkit),
  });
  if (pl.id !== HERO_ENTITY) throw new Error('resetGame: the hero must be world entity ' + HERO_ENTITY + ', got ' + pl.id);
  guardDamage(pl);
  pl.onBlock = (src, flags, stun) => sys.arsenal.onBlock(pl, src, flags, stun);   // lane ARSENAL: the aegis
  // Lane LOOT: a new run's loadout (a resumed run puts its saved one back in run.resume), hooked onto the hero and combat.
  sys.loadout.reset(game.seed);
  sys.loadout.setVfx(sys.vfx);
  sys.loadout.bind(pl);
  const heroHit = combat.onHit;
  combat.onHit = (att, tgt, def, crit, killed) => { heroHit(att, tgt, def, crit, killed); sys.loadout.onHit(att, tgt, def, crit, killed); sys.gear.onHit(att, tgt, def, crit, killed); };
  { const heroParry = combat.onParry; combat.onParry = (d, att, x, y, refl) => { if (heroParry) heroParry(d, att, x, y, refl); sys.gear.onParry(d, att, x, y, refl, pl); }; }   // lane ITEMS2: shield counters
  sys.gear.setAnimator(sys.animator, hero.attachHand, hero.attachTip); sys.gear.setHero(pl);
  if (game.mode === 'run') { theRun.flaskBase = pl.medkits; theRun.bindPlayer(pl, combat); }   // runes, bench upgrades, saved health; the medkit item's charges are the base the bench adds to
  game.skillCooldown = itemDef(STARTING_LOADOUT.skill1).cooldown || 1;
  sys.hud.state.skill1Cost = itemDef(STARTING_LOADOUT.skill1).energyCost || 1;
  hero.actor = pl.actor;
  world.x[pl.id] = pl.x; world.y[pl.id] = pl.y; world.w[pl.id] = a.w[pl.actor]; world.h[pl.id] = a.h[pl.actor];
  world.hp[pl.id] = pl.hp; world.maxHp[pl.id] = pl.maxHp;
  for (const k in counters) counters[k] = 0;
  if (sys.danger) sys.danger.reset();
  talkHeld = 0;
  game.deathT = 0;
}

/**
 * The hand-written room from scratch: newGame(), then its rain, camera bounds, enemies and the P1
 * counters. Called by load('room') and by a restart there (death screen, pause menu).
 */
function resetGame() {
  newGame(room.spawnX, room.spawnY);
  const pl = sys.player, cam = sys.camera;
  sys.vfx.setRain(state.quality.rain ? 0.8 : 0, state.quality.rain ? room.rain : null);
  cam.setBounds(0, 0, roomW, roomH);
  cam.teleport(pl.x, pl.y, 1);
  sys.lights.set(hero.light, pl.x + 4, pl.y - 20);
  pl.update(0);                                   // pose the rig before the first frame

  // Lane J: the room's enemies.
  if (game.enemies) {
    for (let i = 0; i < P1_SPAWNS.length; i++) {
      sys.ai.spawnIndex = i;
      spawnFromRecord(sys.ai, enemyContent, P1_SPAWNS[i], 0);
    }
    sys.ai.spawnIndex = -1;
    sys.enemyView.update(0);
  }

  run.gold = 0; run.cells = 0; run.flask = pl.medkits; run.flaskMax = pl.medkits; run.timeTicks = 0; run.kills = 0;
  run.scrolls[0] = run.scrolls[1] = run.scrolls[2] = 0;
}

/**
 * Death screen NEW RUN, pause menu RESTART RUN, __pv.restart. In a run: a new run from the first
 * room with a new seed. In the scene 'room': the same room again.
 */
function restart() {
  game.restarts++;
  if (game.mode === 'run') { startRun(contracts.hashU32((game.seed + 0x9e3779b9 + game.restarts) >>> 0), null); return; }
  sys.rng = createRng(game.seed + game.restarts);
  sys.menus.close();
  resetGame();
}

const sceneBuf = new Uint8Array(INTERNAL_W * INTERNAL_H * 4);
const lowBuf = new Uint8Array(LOW_W * LOW_H * 4);
const lowRes = { w: 0, h: 0, data: sceneBuf };
/** Render once at alpha 1, then read a target back. Rows top first (CONTRACTS 2.4). Harness only. */
function readLowRes(target) {
  const name = target || 'scene';
  if (!contracts.TARGETS.includes(name) && !['par0', 'par1', 'par2', 'final'].includes(name)) throw new Error(`__pv.readLowRes: unknown target "${name}"`);
  renderFrame(1);
  if (name === 'scene') {
    sys.frameGraph.readScene(sceneBuf);
    lowRes.w = INTERNAL_W; lowRes.h = INTERNAL_H; lowRes.data = sceneBuf;
  } else {
    sys.frameGraph.readTarget(name, lowBuf);
    lowRes.w = LOW_W; lowRes.h = LOW_H; lowRes.data = lowBuf;
  }
  return lowRes;
}

const ready = boot().then(
  () => undefined,
  (err) => {
    const noGl = err && (err.userMessage || /WebGL2 is not available/.test(String(err.message)));
    status(noGl ? NO_WEBGL2 : 'NEON REVENANT could not start.\n' + (err && err.message ? err.message : err), true);
    if (noGl && bootEl) bootEl.classList.add('fatal');
    throw err;
  },
);

// ---------------------------------------------------------------------------
// Harness hook (SYNTHESIS section 2.4 "Director", plus lane P's readLowRes / perf / setView) and
// the play-test helpers of wave 3. Actions may be given as contracts.ACTION ids or as names
// ('LEFT', 'RIGHT', 'UP', 'DOWN', 'JUMP', 'ROLL', 'MELEE', 'RANGED', 'PARRY', 'SKILL1', 'MEDKIT', 'PAUSE', ...).
// ---------------------------------------------------------------------------
function actionId(a) {
  if (typeof a === 'number') return a;
  const id = ACTION[String(a).toUpperCase()];
  if (id === undefined) throw new Error(`__pv: unknown action "${a}" (have ${Object.keys(ACTION).join(', ')})`);
  return id;
}
function actionList(actions) {
  if (actions === null || actions === undefined) return [];
  return (Array.isArray(actions) ? actions : [actions]).map(actionId);
}
function enemyInfo(i) {
  const ai = sys.ai, d = ai.defs[i];
  return {
    id: ai.eid[i], slot: i, type: d.id, x: ai.bx[i] + d.w / 2, y: ai.by[i] + d.h, w: d.w, h: d.h,
    hp: ai.hp[i], maxHp: ai.maxHp[i], state: ai.state[i], stateName: AI_NAMES[ai.state[i]] || String(ai.state[i]),
    facing: ai.facing[i], telegraph: ai.telegraph[i], dead: ai.state[i] === AI.DEAD, frozen: sys.clock.frozen(ai.eid[i]),
  };
}

const pv = window.__pv = {
  ready,
  load,
  /** Advance n fixed ticks with no rAF and no rendering. */
  step(n) { sys.loop.stepManual(n); },
  /** Render once, then read 'scene' (480x270: sky + city + play layer) or any 576x352 target. The buffer is reused. */
  readLowRes,
  /** As readLowRes, bytes only. */
  readPixels(target) { return readLowRes(target).data; },
  perf(opts) {
    const was = sys.loop.running;
    sys.loop.stop();
    state.inPerf = true;
    return runPerf(sys.profiler, sys.ctx.gl, { ...opts, step: (n) => pv.step(n), render: () => renderFrame(1) })
      .finally(() => { state.inPerf = false; if (was) { sys.loop.resetTiming(); sys.loop.start(); } });
  },
  stats() {
    const a = sys.actors, pl = sys.player, id = pl ? pl.actor : -1, an = sys.animator, cam = sys.camera;
    return {
      ...sys.profiler.snapshot(), wired: state.wired.slice(), tick: state.tick, scene: state.scene,
      view: state.debugView || 'lit', renderer: sys.ctx.caps.renderer,
      rig: { ...sys.rigDraw.stats }, batchDrops: sys.batcher.totalDrops,
      actor: id >= 0 ? { x: a.x[id], y: a.y[id], vx: a.vx[id], vy: a.vy[id], grounded: pl.grounded, facing: pl.facing, mode: pl.state } : null,
      anim: an ? { state: an.state, tick: an.stateTick, done: an.done } : null,
      cam: cam ? { x: cam.x - INTERNAL_W / 2, y: cam.y - INTERNAL_H / 2 } : null,
      lights: { live: sys.lights.count, visible: state.lightsVisible, dropped: sys.lights.dropped },
      particles: sys.particles ? sys.particles.soa.count : 0,
      room: room ? { w: room.w, h: room.h } : null,
      enemies: sys.ai ? sys.ai.aliveCount : 0, pickups: sys.pickups ? sys.pickups.count : 0,
    };
  },
  /** Scripted input: the actions (ids or names) held from the next tick on. null = devices. */
  setInput(actions) { state.scripted = actions ? actionList(actions) : null; sys.input.setScripted(state.scripted); },
  /** Hold `actions` for n ticks, then release them (scripted input stays on, with nothing held). */
  hold(actions, n) { pv.setInput(actionList(actions)); pv.step(n === undefined ? 1 : n); pv.setInput([]); },
  /** Press `actions` for `ticks` (default 1), then step `after` ticks (default 0) with nothing held. */
  tap(actions, ticks, after) { pv.hold(actions, ticks === undefined ? 1 : ticks); if (after > 0) pv.step(after); },
  /** Run a script: [[actions, ticks], ...], e.g. [[['RIGHT'], 30], [['MELEE'], 1], [[], 6]]. */
  script(list) { for (const [actions, n] of list) { pv.setInput(actionList(actions)); pv.step(n); } pv.setInput([]); },
  /** Step one tick at a time, holding `actions`, until fn() is truthy. Returns the ticks stepped, or -1 after `max` (default 600). */
  stepUntil(fn, max, actions) {
    const m = max === undefined ? 600 : max;
    pv.setInput(actionList(actions));
    let n = 0;
    while (n < m && !fn()) { pv.step(1); n++; }
    const ok = !!fn();
    pv.setInput([]);
    return ok ? n : -1;
  },
  setView,

  // ---- play-test helpers (wave 3)
  /** Start the hand-written room with enemies: load('room', { enemies: true, seed }). */
  start(opts) { return load('room', { enemies: true, ...(opts || {}) }); },
  /** Start a run (Undercroft, then Scaffold Row): load('level', { seed, enemies, biome, room }). */
  startRun(opts) { return load('level', opts || {}); },
  /** Open the title screen over the loaded scene, as the game does at boot. tap('JUMP') picks START RUN. */
  title() { sys.menus.open('title'); },
  /**
   * Wave 1C, the cold open: waiting (held for the first key or tap), run (the run in play began as one), logo (ticks
   * the logo has been up, 0: not up), firstKillTicks (run ticks to the first kill, -1: none), firstInputMs (ms from
   * page load to the first key, -1: none), rats (Wire Rats alive in the room).
   */
  coldOpen() {
    let rats = 0;
    for (let i = 0; i < sys.ai.count; i++) if (sys.ai.alive[i] && sys.ai.defs[i].id === 'rat') rats++;
    return { waiting: game.cold === 1, run: game.coldRun, logo: game.logoT, firstKillTicks: game.firstKillTicks, firstInputMs: game.firstInputMs, rats };
  },
  /** As the death screen's NEW RUN: a new run (mode 'run') or the same room again (scene 'room'). */
  restart,
  /** The loaded room of the run: index, biome, portals (feet px, role, locked), enemies left. null in the scene 'room'. */
  room() {
    if (game.mode !== 'run' || !theRun.room) return null;
    const rm = theRun.room, roles = contracts.PORTAL_ROLE_NAMES;
    return {
      index: theRun.roomIndex, count: theRun.level.rooms.length, biome: theRun.biomeId, tag: rm.tag, template: rm.template, mirrored: rm.mirrored,
      w: rm.w, h: rm.h, cleared: !!rm.state.cleared, spawns: rm.spawns.length, enemiesLeft: sys.world.hostileCount(),
      portals: rm.portals.map((p, i) => ({ index: i, role: roles[p.role], x: p.px, y: p.py, side: p.side, locked: portalLocked(i), to: p.to === undefined ? undefined : p.to, link: p.link || null })),
      chests: rm.loot.filter((l) => l.kind === 'chest').length, terminals: rm.interact.length,
    };
  },
  /** Stand the hero on portal i of the loaded room (run mode). No tick is stepped. */
  teleportToPortal(i) { const p = theRun.room.portals[i]; pv.teleport(p.px, p.py); return pv.player(); },
  /** What the hero can use right now: { focus, prompt, noun, locked, message }. */
  interact() { const it = sys.interact; return { focus: it.focus, prompt: it.prompt, noun: it.promptNoun, locked: it.focusLocked, message: it.message, count: it.count }; },
  /** Kill every enemy of the room through combat (a play-test shortcut). Returns how many were hit. */
  killAll() {
    let n = 0;
    for (const e of pv.enemies()) if (!e.dead) { sys.combat.damage(e.id, 99999, 1, 60, 40, 0, HERO_ENTITY); n++; }
    return n;
  },
  /** Saved meta progress: banked cells, runs, deaths, wins. */
  meta() { const m = sys.meta; return { cells: m.cells, totalCells: m.totalCells, runs: m.runs, deaths: m.deaths, wins: m.wins, kills: m.kills, bestDepth: m.bestDepth, bestTimeTicks: m.bestTimeTicks }; },
  /** The hero. x, y = feet centre, world px. */
  player() {
    const pl = sys.player, an = sys.animator;
    return {
      id: pl.id, x: pl.x, y: pl.y, vx: pl.vx, vy: pl.vy, facing: pl.facing, grounded: pl.grounded,
      hp: pl.hp, maxHp: pl.maxHp, recoverable: pl.recoverable, shield: pl.shield, maxShield: pl.maxShield,
      energy: pl.energy, medkits: pl.medkits, heat: pl.heat, overheated: pl.overheated,
      state: pl.state, stateName: PSTATE_NAMES[pl.state], combo: pl.combo, hitActive: pl.hitActive,
      invulnerable: pl.invulnerable, dead: pl.dead, anim: an.state, animTick: an.stateTick,
      frozen: sys.clock.frozen(pl.id), jumps: pl.jumps, rolls: pl.rolls, attacks: pl.attacks, shots: pl.shots, damageTaken: pl.damageTaken,
    };
  },
  /** Living enemies (a dying one stays listed with dead: true until its clip ends). x, y = feet centre. */
  enemies() {
    const out = [], ai = sys.ai;
    for (let i = 0; i < ai.count; i++) if (ai.alive[i]) out.push(enemyInfo(i));
    return out;
  },
  /** One enemy by entity id, or null when it is gone. */
  enemy(id) { const i = sys.ai.slotOf(id); return i >= 0 && sys.ai.alive[i] ? enemyInfo(i) : null; },
  /** Pickups on the floor: [{ kind, kindName, x, y, amount }]. */
  pickups() {
    const out = [], names = Object.keys(PICKUP);
    sys.pickups.forEach((kind, x, y, amount) => { out.push({ kind, kindName: names.find((n) => PICKUP[n] === kind), x, y, amount }); });
    return out;
  },
  /** Run counters, the open menu screen ('' = none, 'death', 'pause', ...) and event counts since the last load or restart. */
  run() {
    return {
      gold: run.gold, cells: run.cells, kills: run.kills, timeTicks: run.timeTicks, flask: run.flask,
      dead: sys.player.dead, deathTicks: game.deathT, screen: game.won && !sys.menus.active ? 'win' : sys.menus.active, restarts: game.restarts,
      enemies: game.enemies, god: game.god, seed: game.seed, counters: { ...counters },
      mode: game.mode, won: !!game.won, roomsCleared: game.roomsCleared, music: game.musicState, banner: game.bannerT > 0 ? game.banner : '',
      biome: game.mode === 'run' ? theRun.biomeId : 'scaffold', roomIndex: game.mode === 'run' ? theRun.roomIndex : 0,
      rooms: game.mode === 'run' && theRun.level ? theRun.level.rooms.length : 1,
      iris: game.mode === 'run' ? theRun.iris : 0, busy: game.mode === 'run' ? theRun.busy : false,
      banked: game.mode === 'run' ? theRun.banked : 0,
    };
  },
  /** The boss of the room (The Foreman, the Lockkeeper), or null. */
  boss() {
    const b = sys.boss;
    if (!b) return null;
    return { id: b.id, boss: b.def.id, name: b.def.name, x: b.x, y: b.y, hp: b.hp, maxHp: b.maxHp, phase: b.phase, state: b.stateName, stateTime: b.stateTime, attack: b.attack, facing: b.facing, alive: b.alive, defeated: b.defeated,
      started: b.attacksStarted.slice(), strikes: b.strikes, landed: b.hitsLanded, globs: b.globsFired, stuns: b.stuns, puddles: b.puddles, assist: b.assist, hook: b.hook,
      // wave 1B: the break bar (0..1), a break's time left (0..1), armour plates, the counters
      breakFill: b.breakFill, brokenLeft: b.brokenLeft, plates: b.plates, platesMax: b.platesMax, crowd: b.crowd, breaks: b.breaks, platesCracked: b.platesCracked,
      punishes: b.punishes, rollThroughs: b.rollThroughs, breakHits: b.breakHits.slice(), platesBy: b.platesBy.slice(), exposed: sys.combat.exposedMul[b.id],
      gate: { on: gate.on, open: gate.open, opening: gate.opening } };
  },
  /**
   * Lane BOSSES, tests only: start a run (load('level', opts)) and stand at the door of a boss room:
   * 'lockkeeper' (the Undercroft's exit room) or 'foreman' (his arena). The iris is opening; step 13
   * ticks to play. Returns pv.room().
   */
  async toBoss(id, opts) {
    await load('level', opts || {});
    if (id === 'foreman') theRun.enterBiome('foreman');
    else if (id === 'lockkeeper') {
      if (theRun.biomeId !== 'undercroft') theRun.enterBiome('undercroft');
      const ri = theRun.level.rooms.findIndex((r) => r.bossId === 'lockkeeper');
      theRun.enterRoom(ri, theRun.level.rooms[ri].portals.findIndex((p) => p.role === PORTAL_ROLE.IN));
    } else throw new Error('__pv.toBoss: unknown boss "' + id + '" (have lockkeeper, foreman)');
    sys.enemyView.update(0);
    return pv.room();
  },
  /** Lock 9's gate in the loaded room: { on, open (0 shut .. 1 up), opening, x, y (feet, world px: the door it covers) }. */
  lockGate() { return { on: gate.on, open: gate.open, opening: gate.opening, x: gate.x, y: gate.y }; },
  /** Damage the room's boss through combat as the hero (a phase change still stops at its threshold). */
  damageBoss(amount) { const b = sys.boss; return b && b.alive ? sys.combat.damage(b.id, amount, 1, 0, 0, 0, HERO_ENTITY) : 0; },
  /** Put the hero's feet centre at (x, y), world px. Velocity is zeroed; the camera snaps. */
  teleport(x, y) { const pl = sys.player; pl.teleport(x, y); sys.camera.teleport(pl.x, pl.y, pl.facing); },
  /**
   * Put the hero `dist` px (default 30) in front of an enemy (the side it faces; negative = behind
   * it), on the enemy's floor line, turned to face it. No tick is stepped.
   */
  teleportToEnemy(id, dist) {
    const e = pv.enemy(id);
    if (!e) throw new Error('__pv.teleportToEnemy: no enemy ' + id);
    const off = (dist === undefined ? 30 : dist) * (e.facing < 0 ? -1 : 1);
    pv.teleport(e.x + off, e.y);
    sys.player.facing = off > 0 ? -1 : 1;
    return pv.player();
  },
  /** God mode: the hero takes no damage (hits are ignored before shield and health). */
  god(on) { game.god = on === undefined ? true : !!on; return game.god; },
  /** Wave 1A: readable danger. level 0..1 under COMBAT.lowHpFraction, heartbeats and edge arrows so far, arrows up now;
   *  hold: enemies hold their attacks (a story line is up); held: hits that were held back. */
  danger() {
    const d = sys.danger;
    return { level: d.level, beats: d.beats, arrows: d.arrows, arrowsShown: d.arrowsShown, hold: sys.ai.holdAttacks, held: sys.ai.hitsHeld + (sys.boss ? sys.boss.hitsHeld : 0) };
  },
  /** Set the hero's health (and optionally shield) directly. */
  setHp(hp, shield) { const pl = sys.player; pl.hp = Math.max(1, Math.min(pl.maxHp, hp)); if (shield !== undefined) pl.shield = Math.max(0, Math.min(pl.maxShield, shield)); },
  /** Spawn an enemy: kind 'brawler' | 'trooper' | 'drone' | 'gunner' | 'turret' | 'rat' | 'bruiser'; feet centre px. Returns its id. */
  spawn(kind, x, y, facing, elite) {
    if (!enemyContent[kind]) throw new Error(`__pv.spawn: unknown enemy "${kind}" (have ${Object.keys(enemyContent).join(', ')})`);
    const id = spawnFromRecord(sys.ai, enemyContent, { kind, px: x, py: y, facing, elite: !!elite }, 0);
    sys.enemyView.update(0);
    return id;
  },
  /** Damage an enemy through combat, as a hit from the hero's side would. Returns the damage dealt. */
  damageEnemy(id, amount) { const e = pv.enemy(id); return e ? sys.combat.damage(id, amount, e.x >= sys.player.x ? 1 : -1, 120, 80, 0, HERO_ENTITY) : 0; },
  /** Drop a pickup: kind name or id ('BITS', 'CELL', 'FOOD', 'ENERGY', 'CHIP'). */
  dropPickup(kind, x, y, amount) { return sys.pickups.spawn(typeof kind === 'number' ? kind : PICKUP[String(kind).toUpperCase()], x, y, amount === undefined ? 1 : amount, 0, 0); },
  /** Names for the numbers above. */
  names: { action: Object.keys(ACTION), playerState: PSTATE_NAMES, enemyState: AI_NAMES, pickup: Object.keys(PICKUP) },

  // ---- lane LOOT (tests and play-test shortcuts)
  /** The run's loadout, floor items, augments, OVERDRIVE, skills in play, and the open card screen. */
  loot() {
    const S = sys.loadout.state, k = sys.skills;
    return {
      melee: S.melee, ranged: S.ranged, skill1: S.skill1, skill2: S.skill2, augments: S.augments.slice(),
      ult: S.ult, ultT: S.ultT, overdrive: sys.loadout.overdrive, pending: S.pending, offers: S.offers,
      drops: S.drops.map((d) => ({ ...d })), focus: S.focus, focusSlot: S.focusSlot,
      taken: S.taken, chains: S.chains, booms: S.booms, thorns: S.thorns, leeched: S.leeched, ultUses: S.ultUses,
      stock: S.stock.map((s) => ({ ...s })),
      skills: { drone: k.drone.on, droneShots: k.drone.shots, mines: k.mines, waves: k.waves, burns: k.burns, casts: { ...k.casts } },
      screen: sys.screens.active, cards: sys.screens.cards,
      hero: { speedMul: sys.player.speedMul, doubleJump: sys.player.doubleJump, airDash: sys.player.airDash, maxShield: sys.player.maxShield,
        heatMul: sys.player.heatMul, cooldownMul: sys.player.cooldownMul, energyRegenMul: sys.player.energyRegenMul, secondChance: sys.player.secondChance,
        skill1Cd: sys.player.skillCooldown, skill2Cd: sys.player.skill2Cooldown },
    };
  },
  /** Carry item `id` now (its slot from items.js ITEM_INFO; a skill goes to `slot` 1 or 2, default 2). */
  giveItem(id, slot) { return sys.loadout.give(id, slot); },
  /** Put item `id` on the floor at (x, y) feet px (default: 24 px in front of the hero). */
  dropItem(id, x, y) { const pl = sys.player; return sys.loadout.drop(id, x === undefined ? pl.x + pl.facing * 24 : x, y === undefined ? pl.y : y); },
  /**
   * Jam twist: your last body. lastBody() is { rec, room, here } (rec: the saved record or null; room: the
   * index of the room it waits in this level, -1 for none; here: its world id in the loaded room, -1 for none).
   * setLastBody(rec) puts a record in meta (null clears it); it shows the next time its room is entered.
   */
  lastBody() {
    const rec = sys.meta.lastBody;
    return { rec: rec ? { ...rec } : null, room: rec && theRun && theRun.level ? placeBody(rec, theRun.level, theRun.biomeId) : -1, here: game.bodyId };
  },
  /** Jam twist, frozen rain: freeze() acts as a hero parry would; ice() is the freeze and the shards. */
  freeze() { onParry(HERO_ENTITY); return pv.ice(); },
  ice() {
    const s = frozenRain.shards, shards = [];
    for (let i = 0; i < s.n; i++) if (s.state[i]) shards.push({ x: s.x[i], y: s.y[i], state: s.state[i] === SHARD_STATE.FLY ? 'fly' : 'hang' });
    return { frozen: frozenRain.frozen, fade: frozenRain.fade, freezes: frozenRain.freezes, hits: frozenRain.hits, shards, rainClock: sys.vfx.rain.clock };
  },
  setLastBody(rec) { sys.meta.lastBody = rec ? normalizeBody(rec) : null; sys.meta.save(); return pv.lastBody(); },
  /** Take augment `id` at once (as if picked from an offer). */
  grantAugment(id) { sys.loadout.state.pending++; return sys.loadout.pick(id); },
  /** Set the OVERDRIVE charge (0..1). */
  chargeUlt(v) { sys.loadout.state.ult = v === undefined ? 1 : v; },
  /** Queue an augment offer that is due at once (it opens on the next tick). */
  queueOffer() { const S = sys.loadout.state; S.pending++; S.sinceQueued = LOOT_TUNE.offerDelay; },
  /** Augment ids, item ids. */
  lootNames: { augments: AUGMENT_IDS, items: Object.keys(ITEM_INFO) },
  /** Lane ITEMS2: gear state and counters; the preview card on screen (null when hidden). */
  gear() {
    const g = sys.gear, pl = sys.player, s = g.stats;
    return { stats: { ...s, casts: { ...s.casts }, byItem: { ...s.byItem } }, jaws: g.jawCount, well: g.well.on, decoy: g.decoy.on ? { x: g.decoy.x, y: g.decoy.y, hits: g.decoy.hits } : null,
      orbit: g.orbit.on, tether: g.tether.on ? g.tether.target : -1, stasis: g.stasis.on, siphon: g.siphon.on ? { healed: g.siphon.healed } : null, hook: g.hook.state,
      shield: pl.shieldRaised, parryOpen: pl.parryOpen, blocked: pl.blockedHits, blockedDamage: pl.blockedDamage };
  },
  /** Lane ITEMS2: the preview card as shown (rect in CSS px, item, why), the obstacles it keeps clear of. */
  preview() { return sys.gearView.preview(); },
  /** Lane ARSENAL: shots in flight, pools, statuses, turret, counters, and the hero's charges and aegis. */
  arsenal() {
    const ar = sys.arsenal, pl = sys.player, s = ar.stats;
    return {
      shots: ar.list(), pools: ar.pools, status: ar.statusCounts(),
      turret: { on: ar.turret.on, x: ar.turret.x, y: ar.turret.y, shots: ar.turret.shots },
      stats: { ...s, casts: { ...s.casts }, byWeapon: { ...s.byWeapon } },
      chargeMelee: pl.chargeMelee, chargeRanged: pl.chargeRanged, readyMelee: pl.chargeReadyMelee, readyRanged: pl.chargeReadyRanged,
      charging: pl.charging, chargedMelee: pl.chargedMelee, chargedShots: pl.chargedShots, guardT: pl.guardT, blocks: pl.blocks,
    };
  },

  // ---- lane TUTOR (tests)
  /** The tutorial: the lesson up, its pips, what is learned, the card on screen (CSS px) and the aids. */
  tutor() {
    const t = sys.tutor, c = sys.tutorCard, a = sys.tutorAid;
    return {
      enabled: t.enabled, off: t.off, beat: t.beat, want: t.rec.want, active: t.lesson ? t.lesson.id : '', pips: t.pips, visible: t.visible, replay: t.rec.replay, missing: t.missing,
      flash: t.flash ? t.flash.id : '', flashFirst: t.flashFirst, done: Object.keys(t.rec.done), skipped: Object.keys(t.rec.skip), offers: { ...t.rec.offers },
      rooms: t.rec.rooms.slice(), reps: t.reps, silent: t.silent, info: t.info ? { ...t.info } : null,
      card: c.shown ? c.rect.slice() : null, holo: a.holo.on ? { x: a.holo.x, y: a.holo.y } : null, mark: a.mark.on ? { x: a.mark.x, y: a.mark.y } : null,
    };
  },

  // Extras for tools and the console. Not part of the locked hook.
  config, contracts, sys, state, view, DT, hero, game, counters, TICK_RATE,
  /** The lane L run (game/run.js). The active run record is sys.run. */
  get theRun() { return theRun; },
};
