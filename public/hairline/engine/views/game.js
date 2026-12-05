// Game shell. One renderer and one light module shared by the three views.
// Normal play: the tier changes only at a print port, with the ability owned (AUDIT A6). The change is the descent.
// Test mode (?test): window.__hl (engine/API.md section 7), keys 1, 2, 3 and __hl.goto as shortcuts, no rAF loop.
// URL: ?test  ?seed=N  ?quality=low|medium|high  ?reset (empty the save)  ?touch=auto|on|off
//      test only: ?view=side|plan|solid  ?scale=N (canvas size)  ?save=1 (use localStorage; the default is memory)
//                 ?play (the whole game in test mode: title, enemies, HUD, sound; without it the rooms are empty, as
//                 the view tests expect)  ?start=1 (with ?play: skip the title)
//
// Round 5, the playable slice ("full" below: normal play, or ?test&play):
//   engine/game runs one game per room: the hero's combat, the enemies, the boss. Its hero controller drives the view's
//   hero (view.setDriver). views/actors.js draws its entities. engine/ui gives the title, the HUD, the menus, touch,
//   the gamepad, the codex and the save (ui/save.js, v2). engine/audio is bound to the core event bus.
//   Flow: title -> side room (three enemies; the pattern cache shows when the room is clear) -> print port -> plan room
//   -> print port -> solid room with Latch-up -> death band and lot report, or the cleared report -> a new sample.

import { createCore, createSave } from '../core/index.js';
import { createRenderer } from '../render/index.js';
import { createLighting } from '../light/index.js';
import { ROOM_OF_VIEW, SIDE_AREA } from '../content/index.js';
import { textShapes, textWidth } from '../descent/font.js';
import { createSideView } from './side.js';
import { createPlanView, wireShapes, lensShapes } from './plan.js';
import { createSolidView } from './solid.js';
import { createTransitions, createDescentPlayer } from './transitions.js';
import { PORTS, CACHES, KEYS, DOORS, ABILITY_NAME, nearSpot, spotScreen, portShapes, cacheShapes, doorShapes, lookDownShapes, tenderShapes, capacitorShapes } from './common.js';
import * as QUEST from '../game/quests.js';
import { pickGoal, markerLift, markerPlace } from '../game/goal.js';
import { ROOMS } from '../content/index.js';
import { PLAN_LENS, SOLID_CORES, SOLID_HATCHES } from '../content/rooms.js';
import { canGrab, angleOf, heldBlock, fitOf, tileBlocked } from '../content/scale.js';
import { parseRoom } from '../phys/index.js';
import { setSolidLook } from '../descent/world.js';
import { makeWires, frameAt, keepView, layView, powerOf, hasSide, layResult, LENS_N } from '../content/lens.js';
import { turnHero, nextAngle, VIEW_NAMES, spinFaces, spinX, spinPhi, TURN_TICKS } from '../content/turn.js';
import { createGame, inputFromCore, createBot } from '../game/index.js';
import {
  createUI, createSave as createSaveV2, createTouchControls, createGamepad, createInputFeed, readInput, keymapOf, isTouchDevice,
  hudStateFrom, recordRun, CODEX, isUnverified, TIER_OF_VIEW, bindLabel, withKey,
} from '../ui/index.js';
import { attachMenuPointer, framePoint } from '../ui/pointer.js';
import { createAudio } from '../audio/index.js';
import { createActors, heroClip } from './actors.js';

const KEY_VIEW = { Digit1: 'side', Digit2: 'plan', Digit3: 'solid', Numpad1: 'side', Numpad2: 'plan', Numpad3: 'solid' };
const W = 480, H = 270;
const MSG_TICKS = 150;          // how long a message stays (2.5 s)
const PORT_COOLDOWN = 20;       // ticks after an arrival before a port takes a press again
const KEY_HOLD = 50;            // ticks between taking a print key and the start of its descent (AUDIT A8)
const CARD_TICKS = 120;         // the name of a side room shows this long after entering it
const RESET_HOLD = 60;          // round 16: ticks the lens key is held for the wiring to go back to its start (1 s)
const HOLD_SHOWN = 12;          // ticks of a hold before the prompt shows the reset filling

// ---------------------------------------------------------------- the slice: who stands where
// Side and plan: world px of the room. Solid: the game runs on the deck as a plan room of 100 x 440 px
// (game x = world x + SOLID_PLANE.ox, game y = world z + SOLID_PLANE.oz). The stack is solid in it.
export const SOLID_PLANE = Object.freeze({ ox: 50, oz: 220, w: 100, h: 440, tile: 2 });
// Round 15 c: every box of the room but the slab is solid in the plane (the stack, the fence), and the gate too
// while it is shut.
export function solidPlaneRoom(id = 'demo_solid', gateOpen = false) {
  const T = SOLID_PLANE.tile, w = SOLID_PLANE.w / T, h = SOLID_PLANE.h / T;
  const boxes = ROOMS[id].boxes.filter((b) => b.id !== 'slab' && !(b.id === 'gate' && gateOpen)).map((b) => ({
    x0: (b.x + SOLID_PLANE.ox) / T, x1: (b.x + b.w + SOLID_PLANE.ox) / T, y0: (b.z + SOLID_PLANE.oz) / T, y1: (b.z + b.d + SOLID_PLANE.oz) / T }));
  const rows = [];
  for (let y = 0; y < h; y++) { let r = ''; for (let x = 0; x < w; x++) r += boxes.some((b) => x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1) ? '#' : '.'; rows.push(r); }
  return { schema: 'hairline.room/1', id: id + '_plane', view: 'plan', biome: 'B1', size: [w, h], tileSize: T, tiles: rows,
    legend: { '.': 'empty', '#': 'solid' }, entities: [], lights: [], doors: [], variants: [], graph: { enter: [], exit: [], links: [] } };
}
// The foes of each room (BIBLE sections 9 and 10). Latch-up is the stack itself: its vent and core window are at the
// foot of the stack's near face (game y 182 is that face), and that is where the needle hurts it.
// Keyed by room id for the side area (AUDIT A8: three rooms) and by view for the plan and solid rooms.
// guardian: this foe has GUARDIAN.hp times the health and drops the print key of the room (views/common.js KEYS).
export const FOES = Object.freeze({
  // Round 11 (the first room of a first cave): simple foes only (enemies.js STRAY): stray particles that bob and
  // drift, and cold carriers that hop. They hurt by touch and die in two or three hits.
  side_a: { enemies: [{ type: 'killer_particle', x: 250, y: 150, simple: true }, { type: 'hot_carrier', x: 340, y: 200, simple: true },
    { type: 'killer_particle', x: 430, y: 130, simple: true }, { type: 'hot_carrier', x: 500, y: 200, simple: true },
    { type: 'killer_particle', x: 570, y: 160, simple: true }] },
  side_b: { enemies: [{ type: 'via_void', x: 230, y: 214 }, { type: 'seu_strike', x: 330, y: 120 }, { type: 'hot_carrier', x: 450, y: 90 },
    { type: 'killer_particle', x: 520, y: 160 }] },
  demo_side: { enemies: [
    { type: 'killer_particle', x: 318, y: 150, guardian: { key: 'demo_side', name: 'PARTICLE CLUSTER', adds: 'killer_particle' } },
    { type: 'via_void', x: 468, y: 214 }, { type: 'hot_carrier', x: 540, y: 120 }] },
  plan: { enemies: [
    { type: 'seu_strike', x: 250, y: 120, guardian: { key: 'demo_plan', name: 'UPSET CLUSTER', adds: 'hot_carrier' } },
    { type: 'killer_particle', x: 330, y: 160 }, { type: 'hot_carrier', x: 400, y: 96 }] },
  solid: {
    enemies: [{ type: 'hot_carrier', x: 50, y: 300 }],
    boss: { x: 50, y: 194, taps: [{ x: 14, y: 262 }, { x: 86, y: 262 }, { x: 14, y: 414 }, { x: 86, y: 414 }], switches: [{ x: 50, y: 424 }] },
  },
  // Round 15 c: the Gate Deck. A carrier on the near side and a stray particle past the gate.
  solid_gate: { enemies: [{ type: 'hot_carrier', x: 76, y: 270 }, { type: 'killer_particle', x: 50, y: 120 }] },
});
const VIEW_INDEX = { side: 0, plan: 1, solid: 2 };
// The codex entry a first kill opens.
const CODEX_OF_KILL = { killer_particle: 'c_killer_particle', via_void: 'c_electromigration', seu_strike: 'c_soft_error', hot_carrier: 'c_hot_carrier', latchup: 'c_latchup' };
const CODEX_OF_VIEW = { side: 'c_layers', plan: 'c_cell_rows', solid: 'c_fin' };
const SHOT_OWNER = { bead: 'via_void', carrier_shot: 'latchup', seu_mark: 'seu_strike', ring: 'latchup', wave: 'latchup', sweep: 'latchup', column: 'latchup' };
const WIN_HOLD = 150;           // ticks between the boss's death and the lot report

export async function boot() {
  const q = new URLSearchParams(location.search);
  const test = q.has('test');
  const full = !test || q.has('play');     // the whole game: enemies, HUD, menus, sound
  const canvas = document.getElementById('screen');
  const quality = q.get('quality') || (test ? 'medium' : 'high');
  const seed = Number(q.get('seed') || 1);

  let tick = 0, cur = null;
  let paused = false;            // true while the GL context is lost
  let anyKey = false;            // a key or a touch went down since the last sim tick
  let cooldown = 0;
  let near = null;               // the port the hero stands on, or null
  const DOOR_REACH = 18;          // px from a hatch's middle: its half width (16) and 2
  let nearDoor = null;           // the hatch the hero stands at, or null (side area, full play)
  let nearHatch = null;          // round 15 c: the floor hatch the hero stands at in a solid room, or null
  // Round 12 (game/quests.js): the hero is at the Tender; the open talk ({ lines, i }) or null.
  let nearTender = false, talk = null;
  let key = null;                // the print key on the floor: { x, y, ability, port, name }, or null
  let keyT = 0;                  // ticks left before the taken key's descent starts
  let card = 0;                  // ticks left of the room name
  // Round 13: the view of a turn room (content/turn.js). depth: the hero's depth in px along the line of sight.
  const turn = { angle: 0, depth: 240, said: 0, spin: null };   // spin: the turn that plays now, or null
  const spinBuf = [];
  // Round 14: the lens of the plan room (content/lens.js). wires: the wiring of the room now; pic: the kept view or
  // null; contact: port P2 has power; flash: the shutter (1 to 0).
  // Round 16: hold: ticks the lens key is held (-1: the reset is done, wait for the key to go up); used: the hero
  // has laid a view (the relic card goes).
  const lens = { wires: null, live: null, contact: false, pic: null, flash: 0, shapes: [], hold: 0 };
  // Round 16 (user: "How do I lay wire? It's not clear"): the input the player used last ('keys', 'pad' or 'touch'),
  // for the names of the controls on screen (ui/input.js bindLabel). And the card of a relic just taken: its line
  // stays until the hero first uses the relic (game/quests.js RELICS: use, view).
  let device = 'keys', relicCard = null;
  // Round 15: the core of the solid room (content/scale.js). block: where it lies (game px of the floor plane),
  // or null when the stack holds it. angle: kept while it is held. fit: how the held block sits on the socket.
  const core3 = { block: null, held: false, angle: 0, fit: 'off', at: { x: 0, y: 0, s: 0, depth: 0 }, flash: 0 };
  // The room of each view. A new run (startRun) starts in the first room of the side area; the plain test page shows
  // the last one, demo_side, as before.
  const rooms = { side: ROOM_OF_VIEW.side, plan: 'demo_plan', solid: 'demo_solid' };
  let msg = null;                // { text, color, x, y, left } in draw px of the current view
  const perf = { workMs: 0, frameDt: 0 };
  const views = { side: createSideView(), plan: createPlanView(), solid: createSolidView() };

  // The save. In full play it is the v2 save of engine/ui (settings, bindings, codex, stats; v1 is migrated).
  // The plain test page keeps the small core save in memory, as the view tests expect.
  let storage = null;
  if (!test || q.get('save') === '1') { try { storage = window.localStorage; } catch { storage = null; } }
  const store = full ? createSaveV2({ storage }) : createSave({ storage });
  if (q.has('reset')) store.reset();

  const core = createCore({
    seed,
    keymap: full ? keymapOf(store.data.settings.bindings) : undefined,
    step: (dt) => onStep(dt),
    render: (alpha) => onRender(alpha),
    // E1: the ladder gets the CPU work time of the frame (steps plus draw), not the time between two frames.
    frameEnd: (workMs, frameDt) => {
      perf.workMs = workMs; perf.frameDt = frameDt;
      if (frameDt > 0) lighting.frame(workMs, frameDt);
    },
  });
  const renderer = createRenderer(canvas, { test, palette: 'B1', quality });
  const lighting = createLighting(renderer, { events: core.events, palette: 'B1', quality, auto: !test });
  renderer.setLighting(lighting);
  const transitions = createTransitions(renderer);
  const player = createDescentPlayer(renderer, lighting);

  const ctx = { core, renderer, lighting, save: store.data, room: null };
  for (const v of Object.values(views)) { v.init(ctx); v.extras = drawExtras; }
  core.input.attach(window);

  // ---------------------------------------------------------------- the game, the UI and the sound (full play)
  let game = null, bot = null;
  let slot = 1, runTicks = 0, winT = 0, lastFoe = '', stepT = 0, codexNew = 0;
  const cleared = {};            // room id -> its foes are gone (side_a, side_b, demo_side, plan, solid)
  const carry = { on: false, hp: 0, flasks: 0, cells: 0, scrap: 0 };
  const keys = {}, uiIn = { down: {}, pressed: {} }, hudState = {};
  const stepRec = { x: 0, y: 0 }, uiRec = { id: '' };
  const actorOpts = { ox: 0, oz: 0, tick: 0, lights: null };
  const actors = full ? createActors() : null;
  // BIBLE section 18: an entry with an unverified fact stays hidden until it is verified.
  const ui = full ? createUI({ save: store, entries: CODEX.filter((e) => !isUnverified(e)) }) : null;
  const touch = full ? createTouchControls({ mode: q.get('touch') || store.data.settings.touch, extra: true, onChange: (st) => {
    for (const k in st) if (st[k] === true || (typeof st[k] === 'number' && st[k] !== 0)) { device = 'touch'; return; }
  } }) : null;
  if (full && touch.visible) device = 'touch';
  const pad = full ? createGamepad({ bindings: store.data.settings.bindings }) : null;
  const feed = full ? createInputFeed() : null;
  const audio = full ? createAudio({ strict: test, volume: { master: store.data.settings.volume / 10 } }).attach(window) : null;
  const autoScale = () => (store.data.settings.hudScale || (Math.min(innerWidth / W, innerHeight / H) < 1.4 ? 2 : 1));
  if (full) {
    ui.setHud(hudState);
    ui.setTouchHint(isTouchDevice(window));
    ui.setScale(autoScale());
    audio.bind(core.events, { scale: () => (player.active && player.nmPerPx ? player.nmPerPx() : 0), dive: () => (player.active ? player.dive() : null) });
    audio.listener.on = true;
  }

  // Start the game of the room the hero just entered. The view's own controller holds the arrival place.
  function makeGame(id) {
    const solid = id === 'solid', h = views[id].hero();
    const stats = QUEST.heroStats(ctx.save.progress);
    views[id].setDriver(null);
    const foes = foesOf(id);
    game = createGame({
      seed: (seed * 7919 + slot * 977 + VIEW_INDEX[id]) >>> 0,
      view: id === 'side' ? 'side' : 'plan',
      room: solid ? solidPlaneRoom(rooms.solid, rooms.solid === 'solid_gate' && gateSolved()) : ROOMS[rooms[id]],
      spawn: solid ? { x: h.x + SOLID_PLANE.ox, y: h.z + SOLID_PLANE.oz } : { x: h.x, y: h.y },
      enemies: foes ? foes.enemies : [], boss: foes && foes.boss ? foes.boss : null,
      slot, shake: store.data.settings.shake !== false, events: core.events,
      cells: carry.on ? carry.cells : 0,
      // Round 12: the relics and the level (game/quests.js heroStats): Integrity, the bolt, the wall cling.
      hp: stats.hpMax, shotDef: stats.shot, abilities: { cling: stats.cling },
    });
    xpSeen = 0;
    if (carry.on) {
      const r = game.run, st = game.hero.ctrl.state;
      const hp = Math.min(carry.hp, stats.hpMax);
      st.hp = hp; game.hero.hp = hp; r.hp = hp; r.flasks = carry.flasks; r.scrap = carry.scrap;
      for (const k of CARRIED) r[k] = carry[k] || 0;
      for (const k of Object.keys(r.killsBy)) r.killsBy[k] = carry.killsBy[k] || 0;
    }
    actors.reset();
    if (solid) views.solid.setDriver(game.hero.ctrl, SOLID_PLANE.ox, SOLID_PLANE.oz); else views[id].setDriver(game.hero.ctrl);
    bot = null;
    if (ui.unlock(CODEX_OF_VIEW[id])) codexNew++;
  }
  const CARRIED = ['kills', 'swings', 'hitsLanded', 'damageDealt', 'damageTaken', 'parries', 'blocks', 'dodges', 'rolls'];
  carry.killsBy = {};
  function keepRun() {
    if (!game) return;
    const r = game.run;
    carry.on = true; carry.hp = r.hp; carry.flasks = r.flasks; carry.cells = r.cells; carry.scrap = r.scrap;
    for (const k of CARRIED) carry[k] = r[k];
    for (const k of Object.keys(r.killsBy)) carry.killsBy[k] = r.killsBy[k];
    if (r.cleared && r.status === 'playing') cleared[foeKey(cur)] = true;
  }
  // Round 15: in full play the stack sleeps until its core fits (QUEST.SIZED). A sleeping stack has no boss, and its
  // foes are kept under their own key, so a cleared room before the core does not clear the boss.
  const awake = () => !full || !!ctx.save.progress.items[QUEST.SIZED];
  const gateSolved = () => !!ctx.save.progress.items[SOLID_CORES.solid_gate.mark];
  const foeKey = (id) => (id === 'side' ? rooms.side : id !== 'solid' ? id : rooms.solid === 'solid_gate' ? 'solid_gate' : !awake() ? 'solid_sleep' : id);
  function foesOf(id) {
    if (cleared[foeKey(id)]) return null;
    if (id === 'solid' && rooms.solid === 'solid_gate') return FOES.solid_gate;
    const f = FOES[id === 'side' ? rooms.side : id];
    if (id !== 'solid' || !full) return f;
    if (!awake()) return { enemies: f.enemies };
    return cleared.solid_sleep ? { enemies: [], boss: f.boss } : f;
  }
  // A new sample: every room as at the start, the hero at the side room's spawn point.
  function startRun() {
    player.cancel(); transitions.cancel();
    for (const v of Object.values(views)) v.init(ctx);
    carry.on = false; for (const k of Object.keys(cleared)) delete cleared[k];
    runTicks = 0; winT = 0; lastFoe = ''; codexNew = 0; cooldown = 0; game = null; key = null; keyT = 0; lens.pic = null; core3.held = false;
    // AUDIT A8: a new run owns no print key. The hops seen stay, so a repeat descent is the short cut.
    for (const a of Object.keys(ABILITY_NAME)) ctx.save.abilities[a] = false;
    store.write();
    rooms.side = SIDE_AREA[0]; resetTurn(rooms.side); views.side.setRoom(rooms.side);
    rooms.solid = 'demo_solid'; views.solid.setRoom(rooms.solid);
    cur = null;
    enterView('side', null);
    if (ui.unlock('c_fiducial')) codexNew++;
  }
  function endRun(won) {
    const r = game.run;
    recap.run = r; recap.cleared = won; recap.cause = lastFoe; recap.tier = TIER_OF_VIEW[cur]; recap.codexNew = codexNew;
    const t = r.tick; r.tick = runTicks;                    // the report shows the time of the whole run
    recordRun(store, r, won);
    ui.open(won ? 'recap' : 'death', recap);
    r.tick = t;
    slot = (slot % 25) + 1;
  }
  const recap = { run: null, cleared: false, cause: '', tier: 'A', codexNew: 0 };
  const guardBar = { hp: 0, hpMax: 1, alive: true, gain: -1, state: '' };    // the HUD bar of a guardian
  // The HUD numbers of this tick: the run, and the bar of the guardian or of the boss.
  function hud() {
    const gd = game && game.guardian;
    if (gd && gd.alive && gd.state !== 'death') {
      guardBar.hp = gd.hp; guardBar.hpMax = gd.hpMax;
      hudStateFrom(game.run, cur, guardBar, hudState, gd.guardian.name, 1);
    } else hudStateFrom(game ? game.run : null, cur || 'side', game && game.boss && game.boss.e.alive && game.boss.e.pose !== 'death' ? game.boss.e : null, hudState);
    const p = ctx.save.progress;
    hudState.level = QUEST.levelOf(p.xp); hudState.xpPart = QUEST.levelPart(p.xp);
    hudState.quest = QUEST.trackLine(p, questWorld());
    // Round 16: the view the lens holds, as a small picture on the HUD (ui/hud.js).
    hudState.kept = cur === 'plan' && lens.pic ? lens.pic.join('') : '';
  }

  // ---------------------------------------------------------------- round 12: quests, relics, levels
  let xpSeen = 0;
  const qWorld = { swept: false, strays: -1 };
  // What the quests need to know of this run: is the scribe line clear, and how many strays are left in it.
  function questWorld() {
    const here = cur === 'side' && rooms.side === 'side_a' && game;
    let n = -1;
    if (here) { n = 0; for (const e of game.entities) if (e.alive && e.kind === 'enemy' && e.state !== 'death') n++; }
    qWorld.swept = !!cleared.side_a || (here && (game.run.cleared || n === 0));
    qWorld.strays = n;
    return qWorld;
  }
  // The stats of the progress go into this room's hero at once: a level, a relic. full: health to the new most.
  function applyStats(full) {
    if (!game) return;
    const s = QUEST.heroStats(ctx.save.progress), h = game.hero;
    if (s.hpMax !== h.hpMax) h.setHpMax(s.hpMax, full);
    else if (full) h.heal(s.hpMax);
    h.shotDef = s.shot;
    if (h.ctrl.abilities) h.ctrl.abilities.cling = s.cling;
  }
  function gainRelic(id) {
    ui.banner('RELIC: ' + QUEST.RELICS[id].name, '#ffb23d', QUEST.RELICS[id].name);
    // Round 16: a relic with a control shows its line on a card until its first use.
    if (QUEST.RELICS[id].use) relicCard = { id };
    if (QUEST.RELICS[id].codex && ui.unlock(QUEST.RELICS[id].codex)) codexNew++;
    core.events.emit('relic', { id });
  }
  // Round 16: the name of the control of an action, for the input the player used last (never a fixed key name).
  // touchWord: the word on the touch button. The plan room's TURN button says LENS.
  const keyOf = (action, touchWord) => (full ? bindLabel(store.data.settings.bindings, action, device, touchWord) : '');
  const lensKey = () => keyOf('turn', 'LENS');
  // The card's text now: the line with the control's name in it.
  const cardText = (c) => { const R = QUEST.RELICS[c.id]; return withKey(R.line, keyOf(R.use, R.touch)); };
  // The card shows where its control works: the relic's view (a side room only when it turns).
  const cardHere = (c) => QUEST.RELICS[c.id].view === cur && (cur !== 'side' || !!(ROOMS[rooms.side] && ROOMS[rooms.side].turn));
  // The hero used a relic's control where it works: its card goes.
  function relicUsed(id) { if (relicCard && relicCard.id === id) relicCard = null; }
  // XP of this tick's kills into the progress. A new level: more Integrity, a stronger bolt, full health.
  function stepXp() {
    const r = game.run;
    if (r.xp === xpSeen) return;
    const p = ctx.save.progress, was = QUEST.levelOf(p.xp);
    p.xp += r.xp - xpSeen; xpSeen = r.xp;
    const lv = QUEST.levelOf(p.xp);
    if (lv > was) {
      applyStats(true);
      ui.banner('LEVEL UP: LV' + lv, '#ffb23d', 'LV' + lv);
      core.events.emit('levelup', { level: lv });
    }
    store.write();
  }
  function startTalk() {
    const res = QUEST.talk(ctx.save.progress, questWorld());
    talk = { lines: res.lines, i: 0 };
    for (const id of res.relics) gainRelic(id);
    if (res.relics.length) applyStats(true);
    store.write();
    core.events.emit('talk', { started: res.started, done: res.done, relics: res.relics });
  }

  // Read this tick's game events: the cause of a death, the codex, the end of the run.
  function gameEvents() {
    const ev = game.events;
    for (let i = 0; i < ev.length; i++) {
      const e = ev[i];
      if (e.type === 'hitstop' && e.id === 1 && e.target) {
        const list = game.entities;
        for (let j = 1; j < list.length; j++) if (list[j].id === e.target) { lastFoe = SHOT_OWNER[list[j].type] || list[j].type; break; }
      } else if (e.type === 'kill') {
        if (CODEX_OF_KILL[e.kind] && ui.unlock(CODEX_OF_KILL[e.kind])) codexNew++;      // ui.unlock raises the banner in the HUD row
      } else if (e.type === 'run:end') {
        if (e.kind === 'dead') { if (!lastFoe && game.boss) lastFoe = 'latchup'; endRun(false); } else winT = WIN_HOLD;
      } else if (e.type === 'reward') ui.banner('TUNNEL PATTERN LOADED', '#7bff9a', 'PATTERN');
      else if (e.type === 'key' && KEYS[e.kind]) {
        key = { x: Math.round(e.x), y: Math.round(e.y), ...KEYS[e.kind] };
        if (e.kind === 'demo_side') {
          const relic = QUEST.guardianDown(ctx.save.progress);
          if (relic) { gainRelic(relic); applyStats(true); store.write(); core.events.emit('quest', { id: 'cluster', done: true }); }
        }
      }
    }
  }
  function command(c) {
    if (c.type === 'start' || c.type === 'restart') startRun();
    else if (c.type === 'pause') core.events.emit('pause', PAUSE_MENU);
    else if (c.type === 'resume') core.events.emit('resume', PAUSE_MENU);
    else if (c.type === 'quit') { game = null; audio.music(null); audio.setBed(null); }
    else if (c.type === 'bindings') { core.input.setKeymap(keymapOf(store.data.settings.bindings)); pad.setBindings(store.data.settings.bindings); }
    else if (c.type === 'erase') ctx.save = store.data;
    else if (c.type === 'setting') {
      const st = store.data.settings;
      if (c.id === 'volume') audio.set({ master: st.volume / 10 });
      else if (c.id === 'touch') touch.setMode(st.touch);
      else if (c.id === 'hudScale') ui.setScale(autoScale());
      else if (c.id === 'shake') { if (game) game.fx.trauma.enabled = st.shake !== false; }
      else if (c.id === 'quality' && st.quality !== 'auto') { renderer.setQuality(st.quality); lighting.setQuality(st.quality); }
    }
  }
  const PAUSE_MENU = { reason: 'menu' };

  function enterView(id, from) {
    if (cur) views[cur].exit();
    cur = id;
    ctx.room = rooms[id] || ROOM_OF_VIEW[id];
    near = null; nearDoor = null; nearHatch = null; msg = null; key = null; keyT = 0; nearTender = false; talk = null;
    card = full && id === 'side' ? CARD_TICKS : 0;
    // Full play: a room starts with an empty ramp table (128 rows). The rooms, the rigs of the foes, the flat actor
    // records and the UI each add rows, and the rows of the last room or of a menu are not needed in this one.
    if (full) renderer.setPalette(renderer.paletteId);
    views[id].enter(from);
    if (full) makeGame(id);
    if (full && id === 'plan') resetLens();
    if (full && id === 'solid') resetCore();
    setTouchTurn();
    core.events.emit('view:change', { from, to: id });
  }

  // Test shortcut: change the view with the dither dissolve. Not used by normal play.
  function setView(id, instant) {
    if (id === cur || !views[id]) return;
    const from = cur;
    player.cancel();
    if (instant || !from) { transitions.cancel(); enterView(id, from); } else transitions.start(() => enterView(id, from));
  }

  // ---------------------------------------------------------------- ports, caches, messages
  // Round 14: a port with `power` needs power from the wiring of its room in full play (content/lens.js).
  const portState = (port) => (port.needs && !ctx.save.abilities[port.needs] ? 'locked'
    : noPower(port) ? 'dark' : 'open');
  // The side view's ports stand in the last room of the side area only.
  const portsHere = () => (cur === 'side' && rooms.side !== ROOM_OF_VIEW.side ? NONE
    : cur === 'solid' && full ? PORTS.solid.filter((p) => (p.room || 'demo_solid') === rooms.solid) : PORTS[cur]);
  // Round 15 c: the floor hatches between the two solid rooms (full play).
  const hatchesHere = () => (full && cur === 'solid' ? SOLID_HATCHES[rooms.solid] || NONE : NONE);
  const doorsHere = () => (full && cur === 'side' ? (DOORS[rooms.side] || NONE).filter(inView) : NONE);
  // A hatch or an item of a turn room shows in its own view only.
  const inView = (s) => s.angle === undefined || (!turn.spin && s.angle === turn.angle);   // hidden while the room turns
  const NONE = Object.freeze([]);

  // text: one line, or a list of lines (round 16: the last line is drawn at the place, the others over it).
  // msg.text joins them.
  function say(text, color, spot, up, ticks = MSG_TICKS) {
    const p = spotScreen(cur, spot), lines = Array.isArray(text) ? text : [text];
    msg = { text: lines.join(' '), lines, color, x: p.x, y: p.y - up, left: ticks };
  }
  // Round 16: a port of the plan room with no power (content/lens.js), whether or not it is locked as well.
  const noPower = (port) => !!port.power && full && cur === 'plan' && !lens.contact;
  // What a port with no power says: find the lens first; then how to use it, with the lens's control.
  const NO_POWER_TICKS = 300;
  const noPowerLines = (port) => (lensOwned()
    ? ['NO POWER AT ' + port.id, 'KEEP A TURN OF WIRE WITH ' + lensKey() + '. LAY IT IN THE GAP']
    : ['NO POWER AT ' + port.id, 'FIND THE KEEP LENS']);

  // A pattern cache is an elite reward (BIBLE section 8): in full play it shows when the room's foes are gone.
  const cachesShown = () => !full || !game || game.run.cleared;

  function playSpots() {
    const h = views[cur].hero();
    for (const c of CACHES[cur]) {
      if (!cachesShown() || ctx.save.abilities[c.ability] || !nearSpot(cur, h, c, 12)) continue;
      ctx.save.abilities[c.ability] = true;
      store.write();
      say(ABILITY_NAME[c.ability] + ' PATTERN LOADED', '#7bff9a', c, 34);
      core.events.emit('ability', { id: c.ability });
    }
    if (card > 0) card--;
    // A hero who is down (the death frames) or a run that has ended takes no key, no puzzle key and no E: a drop or a
    // hatch then would make the game again and bring the hero back with no Integrity.
    const down = !!game && (!game.hero.alive || game.run.status !== 'playing');
    // A key taken just before the death: its ability is kept, but its descent does not start.
    if (down && keyT > 0) { keyT = 0; key = null; }
    // A print key on the floor (AUDIT A8): take it, and its descent starts after a short hold.
    if (key && !keyT && !down && nearSpot(cur, h, key, 12)) {
      ctx.save.abilities[key.ability] = true;
      store.write();
      if (full) ui.banner(key.name, '#7bff9a', 'KEY');
      core.events.emit('ability', { id: key.ability });
      keyT = KEY_HOLD;
    }
    if (keyT > 0 && --keyT === 0) {
      const port = portsHere().find((p) => p.id === key.port);
      key = null;
      if (port && portState(port) === 'dark') { say(noPowerLines(port), '#ff4d4d', port, 50, NO_POWER_TICKS); return; }
      if (port) { startDescent(port); return; }
    }
    // Round 12: the items of the quests (the capacitor at the top of the shaft) and the Tender.
    if (full && (cur === 'side' || cur === 'plan')) {
      const p = ctx.save.progress;
      for (const id of Object.keys(QUEST.ITEMS)) {
        const it = QUEST.ITEMS[id];
        if (it.room !== rooms[cur] || p.items[id] || !inView(it) || !nearSpot(cur, h, it, 12)) continue;
        QUEST.take(p, id); store.write();
        if (it.relic) { gainRelic(it.relic); applyStats(true); setTouchTurn(); } else ui.banner('FOUND: ' + it.name, '#3fe0ff', 'FOUND');
        say(it.name, '#3fe0ff', it, 40);
        core.events.emit('item', { id });
      }
    }
    const T0 = QUEST.TENDER;
    nearTender = full && cur === 'side' && rooms.side === T0.room && nearSpot(cur, h, T0, 20);
    if (talk && !nearTender) talk = null;                     // the hero walked away
    near = null; nearDoor = null; nearHatch = null;
    if (game) { const gh = game.hero.ctrl.state; for (const d of hatchesHere()) if (Math.hypot(gh.x - d.x, gh.y - d.y) <= 14) nearHatch = d; }
    for (const p of portsHere()) if (nearSpot(cur, h, p)) near = p;
    // A hatch is 32 px wide: the hero is at it anywhere in its frame (DOOR_REACH), not only at its middle.
    for (const d of doorsHere()) if (nearSpot(cur, h, d, DOOR_REACH)) nearDoor = d;
    if (keyT > 0) { if (cooldown > 0) cooldown--; return; }
    if (down) return;
    // The cooldown after an arrival holds back E (doors, hatches, ports) only. The puzzle key (turn, lens, lift) works
    // at once, so a lift pressed just after a hatch is not lost.
    if (stepTurn() || stepLens() || stepCore()) { if (cooldown > 0) cooldown--; return; }
    if (cooldown > 0) { cooldown--; return; }
    // E (use), or up in the side view with the hero on the floor (user: "I should be able to press up or e to enter
    // a door"). On the floor only, so a jump with up held does not take the hero through.
    const enter = core.input.pressed('interact')
      || (cur === 'side' && core.input.pressed('up') && !!(game ? game.hero.ground : h.ground));
    if (nearTender && enter) {
      if (!talk) startTalk(); else if (++talk.i >= talk.lines.length) talk = null;
      return;
    }
    if (nearDoor && enter) { goThrough(nearDoor); return; }
    if (nearHatch && enter) { goHatch(nearHatch); return; }
    if (!near || !enter) return;
    if (portState(near) === 'dark') {
      say(noPowerLines(near), '#ff4d4d', near, 50, NO_POWER_TICKS);
      core.events.emit('port:locked', { id: near.id, needs: 'power' });
      return;
    }
    if (portState(near) === 'locked') {
      // Round 16: a locked port with no power says both.
      const lockLine = 'LOCKED. NEEDS ' + ABILITY_NAME[near.needs];
      if (noPower(near)) say([...noPowerLines(near), lockLine], '#ff4d4d', near, 50, NO_POWER_TICKS);
      else say(lockLine, '#ff4d4d', near, cur === 'plan' ? 44 : 72);
      core.events.emit('port:locked', { id: near.id, needs: near.needs });
      return;
    }
    startDescent(near);
  }

  // A hatch to the next side room: the run goes on, the room fades, the hero stands at the other end of the link.
  function goThrough(door) {
    keepRun();
    cooldown = PORT_COOLDOWN;
    transitions.start(() => enterRoom(door.to, door.id), { ticks: 10, flash: 0 });
    core.events.emit('door', { id: door.id, from: rooms.side, to: door.to });
  }
  function enterRoom(id, doorId) {
    rooms.side = id;
    resetTurn(id);
    views.side.setRoom(id);
    const d = (DOORS[id] || NONE).find((x) => x.id === doorId);
    if (d) views.side.spawnAt(d.x, d.y);
    enterView('side', 'side');
    cooldown = PORT_COOLDOWN;
  }

  // ---------------------------------------------------------------- round 13: turn the view (content/turn.js)
  function resetTurn(id) {
    const R = ROOMS[id];
    turn.angle = 0; turn.depth = R && R.turn ? R.turn.n * 8 : 240;
    if (turn.spin) { turn.spin = null; views.side.setSpin(null); }
    if (R && R.turn) R.angle = 0;
  }
  // The hero presses TURN in a turn room: the view turns a quarter, through the views the relics give.
  function stepTurn() {
    const R = ROOMS[rooms.side];
    if (!full || cur !== 'side' || !R.turn || !game || transitions.active || !core.input.pressed('turn')) return false;
    const h = views.side.hero(), count = QUEST.heroStats(ctx.save.progress).angles;
    const next = nextAngle(turn.angle, count);
    if (next < 0) {
      say('THE VIEW WILL NOT TURN YET', '#ff4d4d', { x: h.x, y: h.y }, 40);
      core.events.emit('turn:locked', {});
      return true;
    }
    const res = turnHero(R.turn, turn.angle, next, { x: h.x, y: h.y }, !!game.hero.ground, turn.depth);
    relicUsed('prism');
    if (!res.ok) {
      say('NO ROOM TO TURN', '#ff4d4d', { x: h.x, y: h.y }, 40);
      core.events.emit('turn:blocked', { angle: turn.angle });
      return true;
    }
    // Round 13 b (user: "make the turn actually rotate like fez"): the room turns round its vertical axis for
    // TURN_TICKS. The game waits, and the hero turns with the room at its place in the block.
    keepRun();
    turn.spin = { from: turn.angle, to: next, t: 0, res, R, y: h.y };
    stepSpin();
    core.events.emit('turn', { from: turn.angle, to: next });
    return true;
  }
  // One tick of a turn. At the end, the room is built again for the new view.
  function stepSpin() {
    const sp = turn.spin;
    if (!sp) return;
    sp.t++;
    const k = Math.min(1, sp.t / TURN_TICKS), phi = spinPhi(sp.from, sp.to, k);
    views.side.setSpin(spinFaces(sp.R.turn, phi, spinBuf));
    const st = game.hero.ctrl.state, x = spinX(sp.R.turn, sp.res.X, sp.res.Z, phi);
    st.x = st.px = Math.round(x); st.y = st.py = sp.y; st.vx = 0; st.vy = 0;
    if (k < 1) return;
    turn.spin = null;
    views.side.setSpin(null);
    sp.R.angle = sp.to; turn.angle = sp.to; turn.depth = sp.res.depth;
    views.side.setRoom(rooms.side);
    views.side.spawnAt(sp.res.x, sp.res.y);
    enterView('side', 'side');
  }

  // ---------------------------------------------------------------- round 14: the lens (content/lens.js)
  // The wiring of the plan room, new each time the hero enters it. A solved room (progress.items.wired_p2) has the
  // bay's piece on the gap. Full play only.
  function resetLens() {
    const R = ROOMS[rooms.plan];
    lens.flash = 0;
    if (!R.wires) { lens.wires = null; lens.contact = false; views.plan.setWires(null); return; }
    const { bay, gap } = PLAN_LENS;
    lens.wires = makeWires(R.wires, [{ x: bay.x, y: bay.y, w: LENS_N, h: LENS_N }]);
    if (ctx.save.progress.items[QUEST.WIRED]) layView(lens.wires, keepView(lens.wires, bay.x, bay.y), gap.x, gap.y, planSolid());
    refreshWires();
  }
  function planSolid() { const r = views.plan.roomData(); return (x, y) => r.tiles[y * r.w + x] === 1; }
  function refreshWires() {
    const p = powerOf(lens.wires);
    lens.live = p.live; lens.contact = p.contact;
    lens.shapes.length = 0;
    views.plan.setWires(wireShapes(lens.wires, p.live, lens.shapes, hasSide));
  }
  const lensOwned = () => QUEST.heroStats(ctx.save.progress).lens;
  function lensFrame() { const h = views.plan.hero(); return frameAt(h.x, h.y, h.facing8); }
  // The hero presses LENS (the TURN key) in the plan room: keep the view in the frame, or lay the kept one down.
  // Round 16: held for RESET_HOLD ticks, the key puts the room's wiring back as it was on entering (resetLens) and
  // drops a kept view. The press itself still keeps or lays, as a tap does.
  function stepLens() {
    if (lens.flash > 0) lens.flash = Math.max(0, lens.flash - 0.25);
    if (!full || cur !== 'plan' || !game || !lens.wires || transitions.active || !lensOwned()) { lens.hold = 0; return false; }
    const pressed = core.input.pressed('turn');
    if (!core.input.down('turn')) lens.hold = 0;
    else if (!pressed && lens.hold >= 0 && ++lens.hold >= RESET_HOLD) { lens.hold = -1; resetWiring(); return true; }
    if (!pressed) return false;
    lens.hold = 0;
    const h = views.plan.hero(), f = lensFrame(), at = { x: h.x, y: h.y };
    keepRun();
    lens.flash = 1;
    if (!lens.pic) {
      lens.pic = keepView(lens.wires, f.x, f.y);
      say('VIEW KEPT', '#3fe0ff', at, 44);
      core.events.emit('lens:keep', { x: f.x, y: f.y });
      return true;
    }
    const before = { contact: lens.contact, live: lens.live.slice() };
    const n = layView(lens.wires, lens.pic, f.x, f.y, planSolid());
    lens.pic = null;
    refreshWires();
    const res = layResult(before, lens, n);
    relicUsed('keep_lens');
    core.events.emit('lens:lay', { x: f.x, y: f.y, cells: n, result: res });
    if (res === 'power') {
      ctx.save.progress.items[QUEST.WIRED] = true; store.write();
      ui.banner('P2 HAS POWER', '#3fe0ff', 'POWER');
      say('LAID. P2 HAS POWER', '#3fe0ff', at, 44);
      core.events.emit('lens:power', { port: 'P2' });
    } else if (res === 'cut') say(['LAID. THE BUS IS CUT', 'HOLD ' + lensKey() + ' TO PUT IT BACK'], '#ff4d4d', at, 44, NO_POWER_TICKS);
    else if (res === 'dark') say('LAID. STILL NO POWER', '#ffb23d', at, 44);
    else say(res === 'none' ? 'NOTHING CHANGED' : 'VIEW LAID', '#3fe0ff', at, 44);
    return true;
  }
  function resetWiring() {
    const h = views.plan.hero();
    resetLens();
    lens.pic = null; lens.flash = 1;
    say('WIRING PUT BACK', '#3fe0ff', { x: h.x, y: h.y }, 44);
    core.events.emit('lens:reset', {});
  }
  // The TURN button of the touch controls: TURN in a turn room, LENS in the plan room once the hero has the lens.
  function setTouchTurn() {
    if (!full || !touch.setTurn) return;
    if (cur === 'plan') touch.setTurn(lensOwned(), 'LENS');
    else if (cur === 'solid') touch.setTurn(!!core3.block, core3.held ? 'DROP' : 'LIFT');
    else touch.setTurn(cur === 'side' && !!ROOMS[rooms.side].turn, 'TURN');
  }

  // ---------------------------------------------------------------- round 15: size by distance (content/scale.js)
  // The size puzzle of the solid room the hero is in (content/rooms.js SOLID_CORES), and whether it is solved.
  const CORE = () => SOLID_CORES[rooms.solid];
  const coreSolved = () => !!ctx.save.progress.items[CORE().mark];
  function resetCore() {
    const C = CORE(), done = coreSolved();
    core3.held = false; core3.fit = 'off'; core3.flash = 0;
    core3.block = done ? null : { ...C.block };
    if (C.kind === 'stack') {
      views.solid.setAsleep(!done);
      if (!done) say('THE STACK SLEEPS. ITS CORE IS GONE', '#ffb23d', views.solid.hero(), 60);
    } else {
      views.solid.setAsleep(false); views.solid.setGate(done);
      if (!done) say('THE GATE IS SHUT. ITS CORE IS TOO BIG', '#ffb23d', views.solid.hero(), 60);
    }
  }
  // The floor plane stops the line of sight at the stack and at the edges of the deck.
  // The grid is kept per room and made again when the tiles change (openGate sets coreGrid.room to null).
  const coreGrid = { room: null, fn: null };
  function coreBlocked() {
    const r = game.room;
    if (coreGrid.room !== r) { coreGrid.room = r; coreGrid.fn = tileBlocked(r.tiles, r.w, r.h, r.tileSize); }
    return coreGrid.fn;
  }
  // The held block, where the hero's sight puts it this tick. stepCore and the draw both ask, so it is kept for the
  // same hero, facing and angle.
  const heldKey = { x: NaN, y: NaN, f: NaN, a: NaN, room: null };
  function heldNow() {
    const h = game.hero.ctrl.state, k = heldKey;
    if (k.x === h.x && k.y === h.y && k.f === h.facing8 && k.a === core3.angle && k.room === coreGrid.room && coreGrid.room === game.room) return core3.at;
    heldBlock(core3.angle, h.x, h.y, h.facing8, coreBlocked(), core3.at);
    k.x = h.x; k.y = h.y; k.f = h.facing8; k.a = core3.angle; k.room = coreGrid.room;
    return core3.at;
  }
  // The hero presses LIFT (the TURN key) in the solid room: lift the core when it is near, or let it go.
  function stepCore() {
    if (core3.flash > 0) core3.flash = Math.max(0, core3.flash - 0.1);
    if (!full || cur !== 'solid' || !game || !core3.block || transitions.active) return false;
    const h = game.hero.ctrl.state;
    if (core3.held) core3.fit = fitOf(heldNow(), CORE().socket);
    core3.near = !core3.held && canGrab(core3.block, h.x, h.y);
    if (!core.input.pressed('turn')) return false;
    if (!core3.held) {
      if (!canGrab(core3.block, h.x, h.y)) { say('GO NEAR THE CORE TO LIFT IT', '#ffb23d', views.solid.hero(), 60); return true; }
      core3.angle = angleOf(core3.block, h.x, h.y); core3.held = true; core3.flash = 1;
      core3.fit = fitOf(heldNow(), CORE().socket);
      core.events.emit('core:lift', { s: core3.block.s });
      setTouchTurn();
      return true;
    }
    const b = heldNow(), fit = fitOf(b, CORE().socket);
    core3.held = false; core3.flash = 1;
    core3.block = { x: b.x, y: b.y, s: b.s };
    core.events.emit('core:drop', { x: b.x, y: b.y, s: b.s, fit });
    if (fit === 'fits') { if (CORE().kind === 'gate') openGate(); else wakeStack(); return true; }
    const at = { x: b.x - SOLID_PLANE.ox, y: 0, z: b.y - SOLID_PLANE.oz };
    say(fit === 'small' ? 'TOO SMALL FOR THE SOCKET' : fit === 'big' ? 'TOO BIG FOR THE SOCKET' : fit === 'aside' ? 'NOT ON THE SOCKET' : 'SIZE ' + Math.round(b.s), '#ffb23d', at, 30 + b.s);
    setTouchTurn();
    return true;
  }
  // The core fits: the stack takes it in and wakes. Latch-up comes out at the foot of the stack.
  function wakeStack() {
    const dead = game.run.cleared;
    keepRun();
    if (dead) cleared.solid_sleep = true;
    ctx.save.progress.items[QUEST.SIZED] = true; store.write();
    core3.block = null; core3.held = false; core3.fit = 'fits'; msg = null;
    views.solid.setAsleep(false);
    makeGame('solid');
    setTouchTurn();
    if (full) ui.banner('THE STACK WAKES', '#3fe0ff', 'CORE');
    core.events.emit('core:fit', { boss: 'latchup' });
  }

  // Round 15 c: the small core fits the slot of the Gate Deck: the gate sinks into the deck.
  function openGate() {
    ctx.save.progress.items[CORE().mark] = true; store.write();
    core3.block = null; core3.held = false; core3.fit = 'fits'; msg = null;
    views.solid.setGate(true);
    // The gate's tiles go empty in place (the tile world reads them live). The game is not made again, so the foes
    // keep their health and a dead foe stays dead.
    if (game) game.room.tiles.set(parseRoom(solidPlaneRoom(rooms.solid, true)).tiles);
    coreGrid.room = null;                                    // the wall grid of the held core is made again
    setTouchTurn();
    if (full) ui.banner('THE GATE OPENS', '#3fe0ff', 'CORE');
    core.events.emit('core:fit', { gate: true });
  }
  // A floor hatch: the run goes on, the room fades, the hero stands on the hatch with the same id in the other room.
  function goHatch(d) {
    keepRun();
    cooldown = PORT_COOLDOWN;
    transitions.start(() => {
      rooms.solid = d.to;
      views.solid.setRoom(d.to);
      const back = (SOLID_HATCHES[d.to] || NONE).find((x) => x.id === d.id);
      if (back) views.solid.spawnAt(back.x - SOLID_PLANE.ox, 0, back.y - SOLID_PLANE.oz);
      enterView('solid', 'solid');
      cooldown = PORT_COOLDOWN;
    }, { ticks: 10, flash: 0 });
    core.events.emit('door', { id: d.id, from: rooms.solid, to: d.to });
  }

  function startDescent(port) {
    const from = cur, to = port.to;
    if (full) keepRun();
    // The first frame of the descent has the hero where it stood in the room (descent/index.js, `start`).
    const hp = spotScreen(from, views[from].hero()), cam = views[from].camera;
    const start = [Math.round(hp.x - cam.x), Math.round(hp.y - cam.y)];
    // The room fades into the descent. The descent has no room, so it has no room shadows.
    // The descent draws the solid deck the hero leaves or lands on, as it is now (descent/world.js setSolidLook).
    if (from === 'solid' || to === 'solid') {
      const arrive = to === 'solid' ? (PORTS.solid.find((p) => p.id === port.id) || {}) : {};
      const room = to === 'solid' ? (full && arrive.room ? arrive.room : (full ? rooms.solid : 'demo_solid')) : rooms.solid;
      const items = (ctx.save.progress && ctx.save.progress.items) || {};
      setSolidLook({ room, awake: !full || !!items[SOLID_CORES.demo_solid.mark], gate: !!items[SOLID_CORES.solid_gate.mark] });
    }
    transitions.start(() => {
      renderer.setRoomSDF(null);
      const plan = player.start(from, to, { seed: core.rng.seed, seen: ctx.save.hops, start, onDone: (info) => endDescent(port, info) });
      core.events.emit('descent:start', { port: port.id, ...plan });
    }, { ticks: 10, flash: 0 });
    msg = null;
  }

  function endDescent(port, info) {
    ctx.save.hops[info.hop] = true;
    ctx.save.ports[port.id] = true;
    store.write();
    // Arrive on the other end of the link: the port with the same id in the new view.
    const arrive = PORTS[info.to].find((p) => p.id === port.id);
    transitions.start(() => {
      // Round 15 c: in full play P2 lands on the Gate Deck.
      if (info.to === 'solid' && full && arrive && arrive.room) { rooms.solid = arrive.room; views.solid.setRoom(arrive.room); }
      if (arrive && views[info.to].spawnAt) views[info.to].spawnAt(arrive.x, arrive.y, arrive.z);
      enterView(info.to, info.from);
    }, { ticks: 12, flash: 0 });
    cooldown = PORT_COOLDOWN;
    core.events.emit('descent:end', { port: port.id, ...info });
  }

  // Called by the view inside draw(), before begin(). Adds ports, caches, the prompt and the message.
  function drawExtras(out, lights) {
    for (const d of doorsHere()) doorShapes(d, tick, out, lights);
    for (const p of portsHere()) {
      const st = portState(p);
      portShapes(cur, p, st === 'dark' ? 'locked' : st, tick, out, lights);
      if (st === 'locked') lookDownShapes(cur, p, tick, out);
    }
    if (key && !keyT) cacheShapes(cur, key, tick, out, lights);
    if (full && cur === 'side') {
      const p = ctx.save.progress;
      for (const id of Object.keys(QUEST.ITEMS)) if (QUEST.ITEMS[id].room === rooms.side && !p.items[id] && inView(QUEST.ITEMS[id])) capacitorShapes(QUEST.ITEMS[id], tick, out, lights);
      if (rooms.side === QUEST.TENDER.room) tenderShapes(QUEST.TENDER, views.side.hero().x, tick, out, lights, QUEST.tenderNews(p, questWorld()));
    }
    if (full && cur === 'plan') {
      const p = ctx.save.progress;
      for (const id of Object.keys(QUEST.ITEMS)) if (QUEST.ITEMS[id].room === rooms.plan && !p.items[id]) capacitorShapes(QUEST.ITEMS[id], tick, out, lights);
      if (game && lens.wires && lensOwned()) { const f = lensFrame(); lensShapes(f.x, f.y, LENS_N, lens.pic, lens.flash, tick, out, hasSide); lensPrompt(out, f); }
    }
    if (full && cur === 'solid' && game) coreDraw(out);
    if (cachesShown()) for (const c of CACHES[cur]) if (!ctx.save.abilities[c.ability]) cacheShapes(cur, c, tick, out, lights);
    if (full && game) goalDraw(out);
    if (full && game) {
      actorOpts.ox = cur === 'solid' ? SOLID_PLANE.ox : 0; actorOpts.oz = cur === 'solid' ? SOLID_PLANE.oz : 0; actorOpts.tick = tick; actorOpts.lights = lights;
      actors.build(game, cur, out, actorOpts);
    }
    if (card > 0 && cur === 'side' && ROOMS[rooms.side].name) {
      const cam = views[cur].camera;
      const R = ROOMS[rooms.side];
      label(out, R.turn ? R.name + '   ' + VIEW_NAMES[turn.angle] + ' VIEW' : R.name, '#e8e4dc', Math.floor(cam.x) + W / 2, Math.floor(cam.y) + 30);
    }
    if (talk) talkBox(out, talk);
    else if (relicCard && full && cardHere(relicCard)) cardBox(out, relicCard);
    // A message of more lines grows up from its place, so it keeps clear of what lies under it (the bus by P2).
    if (msg) for (let i = 0, n = msg.lines.length; i < n; i++) label(out, msg.lines[i], msg.color, msg.x, msg.y - (n - 1 - i) * 11);
    else if (nearTender && !talk) label(out, 'E/UP  TALK', '#ffb23d', QUEST.TENDER.x, QUEST.TENDER.y - 66);
    else if (nearDoor) label(out, 'E/UP  ' + ROOMS[nearDoor.to].name, '#e8e4dc', nearDoor.x, nearDoor.y - 72);
    else if (near) {
      const p = spotScreen(cur, near);
      const ps = portState(near), open = ps === 'open';
      const keys = cur === 'side' ? 'E/UP  ' : 'E  ';
      // Round 16: a locked port with no power says both.
      const shut = ps === 'dark' ? 'NO POWER' : noPower(near) ? 'LOCKED. NO POWER' : 'LOCKED';
      label(out, open ? keys + (near.dir === 'up' ? 'PRINT UP' : 'PRINT DOWN') : shut, open ? '#e8e4dc' : '#ff4d4d', p.x, p.y - (cur === 'plan' ? 50 : 72));
    }
    // The HUD and the panels that lie over the world (pause, the death band). The camera of this frame, shake included.
    if (full) {
      const v = views[cur], cam = v.camera;
      ui.build(out, cur === 'plan' ? v.shakeX : Math.floor(cam.x) + v.shakeX, cur === 'plan' ? 1 + v.shakeY : Math.floor(cam.y) + v.shakeY);
    }
  }

  // The socket on the deck, and the core: where it lies, or where the hero's sight holds it, with the sight lines.
  function coreDraw(out) {
    const ox = SOLID_PLANE.ox, oz = SOLID_PLANE.oz, C = CORE(), k = C.socket, done = coreSolved();
    const v = views.solid;
    v.socketShapes(out, k.x - ox, k.y - oz, (k.min + k.max) / 2 + (C.kind === 'gate' ? 4 : 0), done ? 'live' : core3.held && core3.fit === 'fits' ? 'ready' : 'dark', tick);
    // The Gate Deck's small core stays in its slot, lit.
    if (done && C.kind === 'gate') v.cubeShapes(out, k.x - ox, k.y - oz, (k.min + k.max) / 2, 'held', tick, 0);
    // A socket that waits for its core has blinking corner lamps, and its name shows when the hero is near.
    const gh = game.hero.ctrl.state, tags = !goalHidden() && !msg;
    if (!done) {
      v.socketLamps(out, k.x - ox, k.y - oz, (k.min + k.max) / 2 + (C.kind === 'gate' ? 4 : 0), tick);
      if (tags && Math.hypot(gh.x - k.x, gh.y - k.y) <= TAG_REACH) { const p = spotScreen('solid', { x: k.x - ox, y: 0, z: k.y - oz }); label(out, 'SOCKET', '#ffb23d', p.x, p.y - 26); }
    }
    // The hero behind the core: drawn again over it as an outlined silhouette (views/solid.js xrayShapes).
    xray = false;
    const xr = (bx, bz, s) => {
      const box = v.cubeBox(bx, bz, s), o = v.heroOrigin(), my = o.y - 12;
      if (v.heroKey() < box.key && o.x > box.x0 + 3 && o.x < box.x1 - 3 && my > box.y0 && my < box.y1) { v.xrayShapes(out, box.key + 8); xray = true; }
    };
    for (const d of hatchesHere()) {
      v.socketShapes(out, d.x - ox, d.y - oz, 24, 'live', tick);
      if (d === nearHatch) { const p = spotScreen('solid', { x: d.x - ox, y: 0, z: d.y - oz }); label(out, 'E  ' + ROOMS[d.to].name, '#e8e4dc', p.x, p.y - 44); }
    }
    if (!core3.block) return;
    if (core3.held) {
      const b = heldNow(), h = v.hero();
      v.cubeShapes(out, b.x - ox, b.y - oz, b.s, 'held', tick, core3.flash);
      xr(b.x - ox, b.y - oz, b.s);
      v.sightShapes(out, h.x, h.y - 16, h.z, b.x - ox, b.y - oz, b.s);
      const tag = { fits: 'FITS', small: 'TOO SMALL', big: 'TOO BIG', aside: 'LINE IT UP', off: '' }[core3.fit];
      const p = spotScreen('solid', { x: b.x - ox, y: -b.s, z: b.y - oz });
      if (tag) label(out, tag, core3.fit === 'fits' ? '#3fe0ff' : '#ffb23d', p.x, p.y - 16);
    } else {
      const b = core3.block;
      v.cubeShapes(out, b.x - ox, b.y - oz, b.s, 'rest', tick, core3.flash);
      xr(b.x - ox, b.y - oz, b.s);
      const p = spotScreen('solid', { x: b.x - ox, y: -b.s, z: b.y - oz });
      if (core3.near) label(out, 'Q/R  LIFT', '#e8e4dc', p.x, p.y - 18);
      else if (tags && Math.hypot(gh.x - b.x, gh.y - b.y) <= TAG_REACH + b.s / 2) label(out, 'CORE', '#3fe0ff', p.x, p.y - 30);
    }
  }

  // ---------------------------------------------------------------- the objective marker and the name tags
  // User: "I don't see the machine" ... "all". The thing the player must find or use next (game/goal.js) gets a
  // small bobbing arrow over it, or an arrow at the screen edge when it is off screen. The things to take and the
  // Tender get a name tag when the hero is near. None of it shows in a menu, a talk, the death frames or a turn;
  // the descent draws no room at all. Reduced motion (the system setting, or ?motion=reduce): the arrow keeps still.
  const motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const still = () => q.get('motion') === 'reduce' || !!(motionQuery && motionQuery.matches);
  const TAG_REACH = 64;              // px from the hero: a thing's name tag shows
  const TENDER_TAG_REACH = 220;      // px: the Tender's tag, while talking to it is the goal
  let xray = false;                  // this frame drew the hero over the core (views/solid.js xrayShapes)
  const goalSeen = { kind: '', name: '', on: false, x: 0, y: 0, dir: 0, drawn: false };
  const goalHidden = () => !full || !game || !cur || ui.blocking || !!talk || player.active || !!turn.spin
    || !game.hero.alive || game.run.status !== 'playing';
  // What is in the room now, in the spot coordinates of the view, for game/goal.js pickGoal.
  function goalNow() {
    if (!full || !game || !cur) return null;
    const solid = cur === 'solid', ox = SOLID_PLANE.ox, oz = SOLID_PLANE.oz;
    const spot = (x, y) => (solid ? { x: x - ox, y: 0, z: y - oz } : { x, y });
    const foes = [];
    for (const e of game.entities) if (e.alive && e.kind === 'enemy' && e.state !== 'death' && !e.guardian) foes.push(spot(e.x, e.y));
    const gd = game.guardian, b = game.boss && game.boss.e, C = solid ? CORE() : null;
    const cell = (c) => ({ x: (c.x + LENS_N / 2) * 8, y: (c.y + LENS_N / 2) * 8 });
    return pickGoal({
      view: cur, room: rooms[cur], progress: ctx.save.progress, abilities: ctx.save.abilities, swept: questWorld().swept,
      foes, guardian: gd && gd.alive && gd.state !== 'death' ? spot(gd.x, gd.y) : null,
      boss: b && b.alive && b.pose !== 'death' ? { x: b.x - ox, y: -24, z: b.y - oz } : null,
      key: key && !keyT ? { x: key.x, y: key.y } : null,
      doors: cur === 'side' ? DOORS[rooms.side] || NONE : NONE, angle: turn.angle,
      ports: portsHere(), hero: views[cur].hero(),
      lens: cur === 'plan' && lens.wires ? { pic: !!lens.pic, bay: cell(PLAN_LENS.bay), gap: cell(PLAN_LENS.gap) } : null,
      core: solid ? {
        kind: C.kind, done: coreSolved(), held: core3.held,
        block: core3.block ? (core3.held ? null : { x: core3.block.x - ox, y: -core3.block.s, z: core3.block.y - oz }) : null,
        socket: { x: C.socket.x - ox, y: 0, z: C.socket.y - oz },
      } : null,
      hatches: solid ? hatchesHere().map((d) => ({ ...spot(d.x, d.y), to: d.to })) : NONE,
    });
  }
  // The arrow: a head and a stem, warm yellow with a dark line. dir 0..7 is the way it points (0 east, 2 south).
  const ARROW = [[0, 0, -6, -5, -6, 5], [-11, -2, -5, -2, -5, 2, -11, 2]];
  const MARK_RAMP = Object.freeze(['#0b0d14', '#ffd36b', '#ffd36b', '#ffd36b']);
  const MARK_EM = Object.freeze({ color: '#ffd36b', k: 0.6 });
  const MARK_MASK = Object.freeze(['outline', 'noglow']);
  function arrowShapes(out, x, y, dir) {
    const a = dir * Math.PI / 4, c = Math.round(Math.cos(a) * 1000) / 1000, s = Math.round(Math.sin(a) * 1000) / 1000;
    for (const base of ARROW) {
      const pts = [];
      for (let i = 0; i < base.length; i += 2) pts.push(Math.round(base[i] * c - base[i + 1] * s), Math.round(base[i] * s + base[i + 1] * c));
      out.push({ type: 'poly', x, y, pts, ramp: MARK_RAMP, step: 255, normalMode: 'flat', mask: MARK_MASK, material: 8, z: 4990, height: 60, emissive: MARK_EM, id: 'goalMark' });
    }
  }
  function goalDraw(out) {
    goalSeen.drawn = false;
    const g = goalNow();
    goalSeen.kind = g ? g.kind : ''; goalSeen.name = g ? g.name : '';
    if (goalHidden()) return;
    tagsDraw(out, g);
    // At the goal the prompt takes the arrow's place (talk, lift).
    if (!g || (g.kind === 'tender' && nearTender) || (g.kind === 'core' && core3.near)) return;
    const cam = views[cur].camera, cx = Math.floor(cam.x), cy = Math.floor(cam.y);
    const p = spotScreen(cur, g), tip = { x: p.x, y: p.y - markerLift(cur, g.kind) };
    const m = markerPlace(tip, { x: cx, y: cy, w: W, h: H });
    const bob = m.on && !still() ? Math.round(1.5 + 1.5 * Math.sin(tick / 9)) : 0;
    arrowShapes(out, m.x, m.y - bob, m.dir);
    goalSeen.on = m.on; goalSeen.x = m.x - cx; goalSeen.y = m.y - bob - cy; goalSeen.dir = m.dir; goalSeen.drawn = true;
  }
  // Name tags: an item or a print key near the hero, and the Tender from farther away while it is the goal.
  function tagsDraw(out, g) {
    const h = views[cur].hero(), p = ctx.save.progress;
    const near = (s, r) => Math.hypot(h.x - s.x, h.y - s.y) <= r;
    if (cur === 'side' || cur === 'plan') {
      for (const id of Object.keys(QUEST.ITEMS)) {
        const it = QUEST.ITEMS[id];
        if (it.room === rooms[cur] && !p.items[id] && inView(it) && near(it, TAG_REACH)) tag(out, it.name, '#3fe0ff', it.x, it.y - 54, it.y + 4);
      }
      if (key && !keyT && near(key, TAG_REACH)) tag(out, key.name, '#7bff9a', key.x, key.y - (cur === 'side' ? 54 : 38), key.y + 6);
    }
    const T0 = QUEST.TENDER;
    if (cur === 'side' && rooms.side === T0.room && g && g.kind === 'tender' && !nearTender && Math.abs(h.x - T0.x) <= TENDER_TAG_REACH) {
      label(out, T0.name, '#ffb23d', T0.x, T0.y - 64);
    }
  }

  // A name tag over a thing, or under it when over it would run into the HUD rows at the top of the screen.
  const HUD_ROWS = 22;
  function tag(out, text, color, x, above, below) {
    label(out, text, color, x, above - Math.floor(views[cur].camera.y) < HUD_ROWS ? below : above);
  }
  // A line of pixel text on a dark panel, centred on x. Kept inside the screen of the current camera.
  function label(out, text, color, x, y) {
    const cam = views[cur].camera;
    const w = textWidth(text) + 8;
    const cx = Math.floor(cam.x), cy = Math.floor(cam.y);
    const x0 = Math.max(cx + 4, Math.min(cx + W - 4 - w, Math.round(x - w / 2)));
    const y0 = Math.max(cy + 4, Math.min(cy + H - 14, Math.round(y)));
    const z = 5000;
    out.push({ type: 'rbox', x: x0 + w / 2, y: y0 + 4.5, w, h: 11, r: 0, ramp: ['#0b0d14', '#0b0d14', '#0b0d14'], palette: '#0b0d14', normalMode: 'flat', z, mask: 'noglow', height: 60 });
    for (const s of textShapes(text, x0 + 4, y0 + 2, color, 1)) { s.z = z + 1; s.mask = 'noglow'; s.height = 60; out.push(s); }
  }

  // Round 12: the Tender's words. A panel at the foot of the screen: the name, up to three lines of text, and a
  // mark that says E or up goes on. Wrapped by words to the width of the panel.
  function talkBox(out, t) {
    const cam = views[cur].camera, cx = Math.floor(cam.x), cy = Math.floor(cam.y);
    const w = 300, x0 = cx + ((W - w) >> 1), z = 5000;
    const words = talkLine(t).split(' '), rows = [];
    let row = '';
    for (const wd of words) { const next = row ? row + ' ' + wd : wd; if (textWidth(next) > w - 16 && row) { rows.push(row); row = wd; } else row = next; }
    if (row) rows.push(row);
    const h = 20 + rows.length * 8, y0 = cy + H - h - 30;
    const box = (x, y, bw, bh, c, zz) => out.push({ type: 'rbox', x: x + bw / 2, y: y + bh / 2, w: bw, h: bh, r: 0, ramp: [c, c, c], palette: c, normalMode: 'flat', z: zz, mask: 'noglow', height: 60 });
    box(x0 - 1, y0 - 1, w + 2, h + 2, '#ffb23d', z);
    box(x0, y0, w, h, '#0b0d14', z + 1);
    const put = (str, x, y, c) => { for (const sh of textShapes(str, x, y, c, 1)) { sh.z = z + 2; sh.mask = 'noglow'; sh.height = 60; out.push(sh); } };
    put(QUEST.TENDER.name, x0 + 8, y0 + 5, '#ffb23d');
    rows.forEach((r, i) => put(r, x0 + 8, y0 + 14 + i * 8, '#e8e4dc'));
    const more = (t.i + 1) + '/' + t.lines.length + ((tick >> 4) & 1 ? ' >' : '  ');
    put(more, x0 + w - 8 - textWidth(more), y0 + 5, '#7d8a90');
  }

  // A line of the Tender, with the name of the turn control in it (game/quests.js LINES: '{KEY}').
  const talkLine = (t) => withKey(t.lines[t.i], keyOf('turn', 'TURN'));

  // Round 16: the words of the lens prompt by the frame: the control and what it does now. Held: the reset fills.
  function lensPromptText() {
    if (lens.hold > HOLD_SHOWN) return 'PUT BACK';
    return lensKey() + (lens.pic ? '  LAY' : '  KEEP');
  }
  // The prompt sits on the side of the frame away from the hero (below the frame when the hero faces south), so the
  // hero does not hide it. A bar under it fills while the key is held for the reset.
  function lensPrompt(out, f) {
    const h = views.plan.hero(), S = LENS_N * 8, cx = f.x * 8 + S / 2;
    const below = f.y * 8 + S / 2 > h.y + 8, text = lensPromptText(), tw = textWidth(text) + 8;
    // A message on screen (P2's lines, a lay's result) wins the place: the prompt moves to the other side of the
    // frame, and waits if both sides are covered.
    const hitsMsg = (py) => {
      if (!msg) return false;
      const n = msg.lines.length;
      for (let i = 0; i < n; i++) {
        const ly = msg.y - (n - 1 - i) * 11, lw = textWidth(msg.lines[i]) + 8;
        if (Math.abs(ly - py) < 11 && Math.abs(msg.x - cx) < (lw + tw) / 2) return true;
      }
      return false;
    };
    const ys = below ? [f.y * 8 + S + 3, f.y * 8 - 14] : [f.y * 8 - 14, f.y * 8 + S + 3];
    const y = ys.find((py) => !hitsMsg(py));
    if (y === undefined) return;
    label(out, text, lens.pic ? '#3fe0ff' : '#e8e4dc', cx, y);
    if (lens.hold > HOLD_SHOWN) {
      const k = Math.min(1, lens.hold / RESET_HOLD), w = Math.max(1, Math.round(30 * k));
      const bar = (x, bw, c, z) => out.push({ type: 'rbox', x: x + bw / 2, y: y + 12, w: bw, h: 2, r: 0, ramp: [c, c, c], palette: c, normalMode: 'flat', z, mask: 'noglow', height: 60 });
      bar(Math.round(cx - 15), 30, '#0b0d14', 5000); bar(Math.round(cx - 15), w, '#3fe0ff', 5001);
    }
  }
  // Round 16: the card of a relic just taken, at the top of the screen under the HUD: its name, and its line with
  // the control's name, wrapped to the panel. It stays until the relic is first used.
  function cardBox(out, c) {
    const cam = views[cur].camera, cx = Math.floor(cam.x), cy = Math.floor(cam.y);
    const w = 300, x0 = cx + ((W - w) >> 1), z = 5000;
    const rows = wrapWords(cardText(c), w - 16);
    const h = 20 + rows.length * 8, y0 = cy + (ui.scale === 2 ? 56 : 30);
    const box = (x, y, bw, bh, col, zz) => out.push({ type: 'rbox', x: x + bw / 2, y: y + bh / 2, w: bw, h: bh, r: 0, ramp: [col, col, col], palette: col, normalMode: 'flat', z: zz, mask: 'noglow', height: 60 });
    box(x0 - 1, y0 - 1, w + 2, h + 2, '#3fe0ff', z);
    box(x0, y0, w, h, '#0b0d14', z + 1);
    const put = (str, x, y, col) => { for (const sh of textShapes(str, x, y, col, 1)) { sh.z = z + 2; sh.mask = 'noglow'; sh.height = 60; out.push(sh); } };
    put('RELIC: ' + QUEST.RELICS[c.id].name, x0 + 8, y0 + 5, '#ffb23d');
    rows.forEach((r, i) => put(r, x0 + 8, y0 + 14 + i * 8, '#e8e4dc'));
  }
  function wrapWords(text, width) {
    const rows = [];
    let row = '';
    for (const wd of text.split(' ')) { const next = row ? row + ' ' + wd : wd; if (textWidth(next) > width && row) { rows.push(row); row = wd; } else row = next; }
    if (row) rows.push(row);
    return rows;
  }

  // ---------------------------------------------------------------- step and render
  function onStep(dt) {
    tick++;
    const skip = anyKey || core.input.anyPressed();
    anyKey = false;
    if (full) { if (!stepUI()) { transitions.tick(); return; } }
    if (player.active) player.tick(skip);
    else {
      if (turn.spin) stepSpin();
      else if (full && game) stepGame(dt);
      views[cur].update(dt);
      if (!turn.spin) playSpots();
      if (msg && --msg.left <= 0) msg = null;
    }
    transitions.tick();
  }

  // The pad, touch and the menus. Returns true when the world may step.
  function stepUI() {
    pad.poll();
    if (pad.state.last >= 0 || pad.state.ax !== 0 || pad.state.ay !== 0) device = 'pad';
    if (ui.capturing === 'pad' && pad.state.last >= 0) ui.capturePad(pad.state.last);
    readInput(core.input, uiIn);
    const was = ui.mode, menu = ui.blocking;
    ui.step(uiIn);
    if (menu) {
      const p = uiIn.pressed;
      if (p.up || p.down || p.left || p.right) { uiRec.id = 'move'; core.events.emit('ui:move', uiRec); }
      if (ui.mode !== was || p.jump || p.attack || p.interact) { uiRec.id = 'ok'; core.events.emit('ui:ok', uiRec); }
    }
    for (let c = ui.take(); c; c = ui.take()) command(c);
    mouse.sync();
    // Pad and touch go into the core input for the next tick's poll.
    feed.apply(core.input, pad.state.actions, touch.state);
    return !ui.blocking && cur !== null;
  }

  const aimAt = { on: false, x: 0, y: 0 };
  // One tick of the room's game, then the view's hero follows it.
  function stepGame() {
    const v = views[cur], r = game.run;
    if (bot) { const b = bot.act(game); for (const k in b) keys[k] = b[k]; } else inputFromCore(core.input, keys);
    // A player's keys follow the screen in the solid room (game/hero.js keyAxes). The bot steers in floor axes.
    game.input.turn = !bot && cur === 'solid';
    // A left click this tick: its point in room px. The solid room turns the floor, so it keeps the keys.
    if (aimAt.on) {
      aimAt.on = false;
      if (!bot && cur !== 'solid') {
        const v = views[cur], cx = cur === 'plan' ? 0 : Math.floor(v.camera.x), cy = cur === 'plan' ? 1 : Math.floor(v.camera.y);
        game.input.aimX = aimAt.x + cx; game.input.aimY = aimAt.y + cy; game.input.aimAge = -1;
      }
    }
    // A print port takes the interact press when the hero stands on one. The supply switch needs it elsewhere.
    game.step(keys);
    if (r.status === 'playing') runTicks++;
    gameEvents();
    stepXp();
    const h = game.hero;
    v.clip = heroClip(h.pose);
    v.flash = h.flash > 0 && (h.flash & 1) === 1;
    v.blink = h.act === 'dead' ? 0 : h.blinkLeft;
    // The stun and the push of the last blow, for the view's own hurt and stun pictures (side: ticks and a sign;
    // solid: a flag). hitX points from the attacker to the hero.
    if (cur === 'side') { v.stun = h.stunLeft; v.hitDir = Math.sign(h.hitX); } else if (cur === 'solid') v.stun = h.stunLeft > 0;
    v.shakeX = game.fx.shakeX; v.shakeY = game.fx.shakeY;
    actors.step(game, 1 / 60, cur);
    hud();
    // A foot plant every 16 ticks of a run on the ground: the step sound.
    if (h.pose === 'run') { if (++stepT % 16 === 8) { stepRec.x = h.x; stepRec.y = h.y; core.events.emit('step', stepRec); } } else stepT = 0;
    audio.listener.x = (cur === 'side' ? v.camera.x : 0) + W / 2;
    if (winT > 0 && --winT === 0) endRun(true);
  }

  function onRender(alpha) {
    if (paused) return;
    renderer.mark();                                           // buildMs counts the view's list building too
    goalSeen.drawn = false; xray = false;
    if (full && (ui.fullscreen || cur === null)) { ui.draw(renderer, tick / 60); return; }
    if (player.active) player.draw(); else views[cur].draw(renderer, alpha);
  }

  // ---------------------------------------------------------------- context loss (E3)
  // Lost: stop the loop and let go of the input. The sim does not step. Restored: the renderer and the lighting
  // rebuild their GL objects themselves; the room, the hero and a running descent are plain JS state and stay.
  renderer.on('contextlost', () => {
    paused = true;
    core.loop.stop();
    core.input.setEnabled(false);
    document.body.classList.add('lost');
    core.events.emit('pause', { reason: 'contextlost' });
  });
  renderer.on('contextrestored', () => {
    paused = false;
    core.input.setEnabled(true);
    document.body.classList.remove('lost');
    onRender(0);
    if (!test) core.loop.start();
    core.events.emit('resume', { reason: 'contextrestored' });
  });

  addEventListener('keydown', (e) => {
    if (e.repeat || paused) return;
    device = 'keys';
    // The controls screen takes the next key. In a menu, Enter is the accept key as well.
    if (full && ui.capturing === 'keys') { ui.captureKey(e.code); e.preventDefault(); return; }
    if (full && ui.capturing === 'pad' && e.code === 'Escape') { ui.cancelCapture(); return; }
    if (full && e.code === 'Enter' && ui.blocking) { core.input.setAction('jump', true); enterHeld = true; e.preventDefault(); }
    anyKey = true;
    const id = test && !full && KEY_VIEW[e.code];
    if (id) setView(id, false);
  }, true);
  addEventListener('keyup', (e) => { if (e.code === 'Enter' && enterHeld) { enterHeld = false; core.input.setAction('jump', false); } });
  addEventListener('pointerdown', (e) => { if (!paused) anyKey = true; if (e.pointerType === 'touch') device = 'touch'; });
  // Mouse aim: a left click on the picture is a point in the room. The next tick's attack swings toward it
  // (game/hero.js startAttack). Frame px come through the canvas box (CSS may scale it) and the letterbox.
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || (e.pointerType && e.pointerType !== 'mouse')) return;
    if (framePoint(canvas, e.clientX, e.clientY, aimAt)) aimAt.on = true;
  });
  // The mouse on the menus: hover selects a row, a click chooses it, a right click goes back, the wheel scrolls. A
  // press that a menu takes never reaches the game as an attack (ui/pointer.js).
  const mouse = full ? attachMenuPointer({
    canvas, ui, enabled: () => !paused,
    onMove: () => { uiRec.id = 'move'; core.events.emit('ui:move', uiRec); },
    onOk: () => { uiRec.id = 'ok'; core.events.emit('ui:ok', uiRec); },
  }) : null;
  addEventListener('blur', () => { if (full) { feed.release(core.input); touch.release(); } });
  let enterHeld = false;

  // Canvas size. The renderer picks the largest whole scale that fits the device pixels and letterboxes the rest.
  // A window with fewer device pixels than 480 x 270 cannot hold scale 1: then the canvas is 480 x 270 and CSS
  // shrinks it to fit. That is the only case with a scale that is not a whole number.
  const fit = () => {
    if (test && !q.has('fit')) {
      if (q.has('scale')) renderer.resize(W * Number(q.get('scale')), H * Number(q.get('scale')), 1);
      return;
    }
    const d = window.devicePixelRatio || 1;
    const aw = innerWidth * d, ah = innerHeight * d;
    if (aw >= W && ah >= H) {
      // A phone: the largest whole scale can leave much of a narrow window empty (390 px wide at ratio 2 holds 780
      // device px: scale 1, a picture 240 CSS px wide). When it would use under 70 percent of the window, the
      // canvas is drawn one whole scale larger and CSS shrinks it to fit. The pixels are then not all the same size.
      const sc = Math.floor(Math.min(aw / W, ah / H));
      const phone = innerWidth < 600 || innerHeight < 420;
      if (!phone || Math.max((sc * W) / aw, (sc * H) / ah) >= 0.7) { renderer.resize(innerWidth, innerHeight); return; }
      renderer.resize(W * (sc + 1), H * (sc + 1), 1);
      const kk = Math.min(innerWidth / W, innerHeight / H);
      canvas.style.width = Math.floor(W * kk) + 'px';
      canvas.style.height = Math.floor(H * kk) + 'px';
      return;
    }
    renderer.resize(W, H, 1);
    const k = Math.min(innerWidth / W, innerHeight / H);
    canvas.style.width = Math.floor(W * k) + 'px';
    canvas.style.height = Math.floor(H * k) + 'px';
  };
  fit();
  addEventListener('resize', () => { fit(); if (full) ui.setScale(autoScale()); if (!test && !paused && (cur || full)) onRender(core.loop.alpha); });

  await renderer.ready;
  // Full play opens on the title screen: no room is entered before START. ?start=1 (test) goes straight to the side room.
  if (!full) enterView((test && q.get('view')) || 'side', null);
  else if (test && q.get('start') === '1') { ui.open('play'); startRun(); if (q.get('view') && q.get('view') !== 'side') setView(q.get('view'), true); }

  // ---------------------------------------------------------------- test hooks
  function stepN(n = 1, inputs) {
    if (paused) return 0;                                    // no sim while the context is lost
    const held = inputs ? Object.keys(inputs).filter((a) => inputs[a]) : [];
    for (const a of held) core.input.setAction(a, true);
    for (let i = 0; i < n; i++) {
      core.input.poll();
      onStep(1 / 60);
      core.events.emit('tick', { dt: 1 / 60, tick });
    }
    for (const a of held) core.input.setAction(a, false);
    return n;
  }
  function frame() {
    if (full) hud();
    onRender(0);
    return { w: W, h: H, hash: renderer.frameHash(), stats: renderer.stats() };
  }
  // Start again as a fresh boot would: every view rebuilt, tick 0, no transition, no descent.
  function restart(view, roomId) {
    player.cancel(); transitions.cancel();
    for (const v of Object.values(views)) v.init(ctx);
    rooms.side = roomId && ROOMS[roomId] && ROOMS[roomId].view === 'side' ? roomId : ROOM_OF_VIEW.side;
    rooms.solid = roomId && ROOMS[roomId] && ROOMS[roomId].view === 'solid' ? roomId : 'demo_solid';
    views.solid.setRoom(rooms.solid);
    resetTurn(rooms.side);
    views.side.setRoom(rooms.side);
    tick = 0; cooldown = 0; anyKey = false; lens.pic = null; core3.held = false;
    const id = view || cur || 'side';
    cur = null;
    if (full) { carry.on = false; for (const k of Object.keys(cleared)) delete cleared[k]; runTicks = 0; winT = 0; if (ui.mode !== 'play') ui.open('play'); }
    enterView(id, null);
  }
  const perfOut = {};
  let botKeep = null, botGame = null, botSkill = 0;
  const hooks = {
    ready: Promise.resolve(),
    step: stepN,
    frame,
    pixels: (x, y, w, h) => renderer.readPixels(x, y, w, h),
    state: () => ({
      ...(cur ? views[cur].state() : { view: null }), tick, transition: transitions.active, paused,
      mode: player.active ? 'descent' : 'play', descent: player.state(),
      port: near ? { id: near.id, state: portState(near) } : null, message: msg ? msg.text : null,
      room: rooms[cur] || null, door: nearDoor ? { id: nearDoor.id, to: nearDoor.to } : null,
      key: key ? { x: key.x, y: key.y, ability: key.ability, taken: keyT > 0 } : null,
      guardian: full && game && game.guardian ? { hp: game.guardian.hp, hpMax: game.guardian.hpMax, type: game.guardian.type } : null,
      save: JSON.parse(JSON.stringify(ctx.save)),
      // Round 14: the lens of the plan room. frame: its top-left cell now; held: a view is kept.
      core: full && cur === 'solid' ? { room: rooms.solid, kind: CORE().kind, solved: coreSolved(), gate: rooms.solid === 'solid_gate' ? gateSolved() : null, hatch: nearHatch ? nearHatch.to : null, awake: awake(), dark: views.solid.asleep(), held: core3.held, fit: core3.fit, near: !!core3.near, angle: core3.angle,
        block: core3.block ? (core3.held ? (({ x, y, s, depth }) => ({ x, y, s, depth }))(heldNow()) : { ...core3.block }) : null } : null,
      lens: lens.wires && cur === 'plan' ? { own: lensOwned(), held: !!lens.pic, pic: lens.pic ? lens.pic.join('') : null, frame: lensFrame(), contact: lens.contact, wires: lens.shapes.length,
        hold: lens.hold, prompt: full && lensOwned() ? lensPromptText() : null, kept: hudState.kept || '', cells: lens.wires.c.join('') } : null,
      turn: ROOMS[rooms.side] && ROOMS[rooms.side].turn ? { angle: turn.angle, depth: turn.depth, count: QUEST.heroStats(ctx.save.progress).angles, spin: turn.spin ? { from: turn.spin.from, to: turn.spin.to, t: turn.spin.t } : null } : null,
      // The objective marker of the last frame: the goal (game/goal.js) and where the arrow was drawn, in frame px.
      goal: full ? { ...goalSeen, now: goalNow() } : null, xray: full && cur === 'solid' ? xray : false,
      tender: nearTender, talk: talk ? { i: talk.i, n: talk.lines.length, line: talkLine(talk) } : null,
      // Round 16: the input the player used last, the relic card on show, the HUD's kept view, the message's lines.
      input: device, card: relicCard && full ? { id: relicCard.id, text: cardText(relicCard), shown: !talk && cardHere(relicCard) } : null,
      lines: msg ? msg.lines.slice() : null,
      ...(full ? {
        ui: ui.mode, slot, runTicks, cleared: { ...cleared }, cachesShown: cachesShown(),
        run: game ? JSON.parse(JSON.stringify(game.run)) : null,
        fighter: game ? { x: game.hero.x, y: game.hero.y, pose: game.hero.pose, act: game.hero.act, hp: game.hero.hp } : null,
        foes: game ? game.entities.filter((e) => e.kind === 'enemy' || e.kind === 'boss').map((e) => ({ id: e.id, kind: e.kind, type: e.type, x: Math.round(e.x), y: Math.round(e.y), hp: e.hp, pose: e.pose })) : [],
        audio: { context: audio.state().context, song: audio.state().song, bed: audio.state().bed },
        touch: { visible: touch.visible, mode: touch.mode, turn: touch.turnShown, turnLabel: touch.turnLabel },
      } : {}),
    }),
    goto: (view, roomId, spawn) => { restart(view, roomId); if (spawn && views[view].spawnAt) views[view].spawnAt(spawn.x, spawn.y, spawn.z); },
    switchView: (id) => setView(id, false),
    // Same stream and same world as a fresh boot with ?seed=n (E8). The save is kept.
    setSeed: (n) => { core.rng.reseed(n); restart(); },
    setQuality: (qq) => { renderer.setQuality(qq); lighting.setQuality(qq); },
    setPalette: (id) => renderer.setPalette(id),
    grant: (id, on = true) => { ctx.save.abilities[id] = !!on; store.write(); },
    // Round 16: the input the prompts name ('keys', 'pad', 'touch'), as if the player had just used it.
    setInput: (d) => { if (d === 'keys' || d === 'pad' || d === 'touch') device = d; return device; },
    resetSave: () => store.reset(),
    // Round 12: set the quest progress (game/quests.js) and give its stats to this room's hero.
    setProgress: (p) => { ctx.save.progress = QUEST.cleanProgress(p); store.write(); if (full) applyStats(true); },
    core, renderer, lighting, views, perf, save: ctx.save,
    rampRows: () => renderer.rampCount(),
    perf: () => renderer.perf(perfOut),
    // Full play: the tells drawn by the last frame, in frame px: [{ key: 'src:move', shape, live, last, x, y, w, h }].
    tells() {
      if (!full || !game || !cur) return [];
      const v = views[cur], cx = cur === 'plan' ? v.shakeX : Math.floor(v.camera.x) + v.shakeX, cy = cur === 'plan' ? 1 + v.shakeY : Math.floor(v.camera.y) + v.shakeY;
      return actors.tellBoxes.map((b) => ({ ...b, x: Math.round(b.x - cx), y: Math.round(b.y - cy), w: Math.round(b.w), h: Math.round(b.h) }));
    },
    // Full play (?test&play): the parts, and a bot that plays the hero for n ticks through the game's own input.
    full, ui, touch, pad, audio, actors, store,
    get game() { return game; },
    bot(n = 60, skill = 0.9) {
      if (!full || !game) return 0;
      // The same bot goes on while the room and the skill are the same, so a caller may step it one tick at a time.
      if (!botKeep || botGame !== game || botSkill !== skill) { botKeep = createBot({ skill, seed: 7 }); botGame = game; botSkill = skill; }
      bot = botKeep;
      const g = game;
      let k = 0;
      for (; k < n && game === g && g.run.status === 'playing' && !ui.blocking; k++) stepN(1);
      bot = null;
      for (const b in keys) keys[b] = false;
      return k;
    },
    // Hurt the hero as an enemy does (a test of the hurt, the death and the report).
    hurt(amount = 10) { if (game && game.hero.alive) { game.hero.applyDamage(amount, game.hero.cx - 10, game.hero.cy, false); if (game.hero.act === 'dead') lastFoe = lastFoe || 'killer_particle'; } return game ? game.run.hp : 0; },
  };
  if (test) window.__hl = hooks;                             // E2: no global in normal play
  if (test) frame(); else onRender(0);                       // no pixel read back in normal play
  if (!test) core.loop.start();
  document.documentElement.dataset.ready = '1';              // the boot signal (qa/arcade/quiet.mjs and the play checks)
  return hooks;
}
