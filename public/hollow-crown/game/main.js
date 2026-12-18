// Hollow Crown boot (ARCHITECTURE 8, package GI): renderer, lighting, fog, audio, input, UI, debug,
// the screen state machine and the frame loop.
// Screens (G5 createFlow): title -> side -> pick -> loading -> match -> result, plus pause, settings and
// howto. The menus float over Ardenmere at the Crownscar crossing (the A-01 framing). The match is
// game/view/match.js (sim, G3 rules, G4 bots) drawn by game/view/scene.js through a mirror of the sim
// world (view/mirror.js), with G2 models, G6 effects, the G5 HUD and G7 sound.
// Check scenes (?scene=<name>, __hc.scene) are the engine testbeds of view/scenes.js; they run on their
// stand-in world and do not touch the match.
// URL: ?test (window.__hc, loop stepped by __hc.step), ?scene=<name>, ?seed=<n>, ?quality=high|medium|low,
// ?pixels=high|fine|small|medium|large (pixel size at boot; the default is high, fine under ?test),
// ?debug (F-key toggles and the perf HUD without ?test).
import { createLoop, createRng, CONFIG, createLog, hex } from '../engine/core/index.js';
import { createRenderer, lastLabels } from '../engine/render/index.js';
import { PIXEL_SIZES, MAX_DPR } from '../engine/render/size.js';
import { createLighting, createFogTextures } from '../engine/light/index.js';
import { createInput, createActions, createPicker, createTouchControls, createPadControls } from '../engine/input/index.js';
import { createUI, computeLayout, readSafeArea } from '../engine/ui/index.js';
import { createAudio } from '../engine/audio/index.js';
import { createDebug, DEBUG_KEYS } from '../engine/debug/index.js';
import { loadPoseTables, mergeTables } from '../engine/anim/index.js';
import { parseLevel } from '../engine/level/index.js';
import { buildRecipe } from '../engine/mesh/index.js';
import { visionDiscs, canCast, cooldownLeft, ORDER, targetable } from '../engine/sim/index.js';
import { pickAutoTarget, shouldDrop, nearestEnemy } from './rules/auto-attack.js';
import { standSpot, structureBodies, routeAround } from '../engine/nav/index.js';
import { createSceneView, createStandinWorld, createGameCamera, createSelection, SCENES, SCENE_NAMES } from './view/index.js';
import { createMatch } from './view/match.js';
import { rememberDraft } from './content/draft.js';
import { createObjectiveMarks } from './view/objective-marks.js';
import { createFountainCue } from './view/fountain.js';
import { MAP_SCENES, MAP_SCENE_NAMES } from './view/map-scenes.js';
import { createMirror } from './view/mirror.js';
import { createHudModel } from './view/hud-model.js';
import { createAim } from './view/aim.js';
import { createInspector, heroBrief, ROLE_WORD } from './view/inspect.js';
import { drawRoster } from './ui/hud.js';
import { createMoments } from './view/moments.js';
import { drawUnitCard } from './ui/card.js';
import { installTestHooks } from './test.js';
import { buildMapScene } from './content/map/scene.js';
import { PLACE_IDS } from './content/places.js';
import { ECONOMY } from './content/economy.js';
import { placeMood } from './content/moods.js';
import { paletteSet } from './content/palettes.js';
import { pickWeather } from './content/weather.js';
import { HEROES } from './content/heroes.js';
import { UNITS } from './content/units.js';
import { abilityInfo, ABILITY_BY_ID } from './content/abilities.js';
import { stageHeight, HERO_STAGE, HERO_STAGE_PHONE } from './content/scale.js';
import { RECIPES as PROP_RECIPES } from './content/models/props/index.js';
import { RECIPES as HERO_RECIPES } from './content/models/heroes/index.js';
import { RECIPES as UNIT_RECIPES } from './content/models/units/index.js';
import { RECIPES as STRUCT_RECIPES, structureLights, stageFor } from './content/models/structures/index.js';
import {
  setupUi, createFlow, createSettings, drawHud, drawShop, drawScoreboard, createBanners, createFeed, hudLayout,
} from './ui/index.js';
import { createFx } from './fx/index.js';
import { wrap } from './ui/screens/common.js';
// R6 P6E: the second way to play (Drawn Lots): its screen and a title menu row.
import { installModes, isMode } from './modes/index.js';
import { SCREENS } from './ui/screens/list.js';
import { MENU as TITLE_ROWS } from './ui/screens/title.js';
import { applySettings } from './ui/settings.js';
import { setHowtoKeys, keyName } from './ui/text.js';
import { itemActive, itemAimInfo, createItemHint, itemHintText, ITEM_HINT_SECONDS } from './ui/item-help.js';
import { minimapPoint } from './ui/minimap.js';
import { createGameAudio, simLookup } from './audio/index.js';
import { PING_SOUNDS } from './audio/events.js';
import { signalsOf, PING_COLORS, PING_SHOW } from './bots/signals.js';
import { createPingWheel } from './ui/ping-wheel.js';
import { drawShopGlow, shopGlow } from './ui/shop.js';
import { createTeamCue } from './ui/team-cue.js';

const log = createLog('main');
export const MOOD_TIMES = { dawn: 15, day: 60, dusk: 165, night: 240 };
const ANIM_DIR = new URL('./content/anim/', import.meta.url);
const MAP_URL = new URL('./content/map/ardenmere.json', import.meta.url);
// The menus' world view: the Crownscar crossing under the Crown ring at dusk (A-01).
export const TITLE_VIEW = { x: 64, z: 66, time: MOOD_TIMES.dusk };
const SLOT_KEYS = ['Q', 'W', 'E', 'R'];
const FACTIONS = ['emberhold', 'veilwood'];
const FACTION_COLOR = ['#e8a15a', '#5ff2e0']; // ui/text.js FACTIONS colors, by team
const TPS = 30;
const MASK_HERO = 4, MASK_STRUCT = 32; // engine/sim MASK.HERO, MASK.STRUCTURE (bot.mjs reads the same bits)

// Setting -> what it changes (P3A, M-SETTINGS). env: the app's hooks. Each handler takes (value, boot).
// contracts.test checks one handler per setting and that applySettings runs all of them at boot.
export function settingHandlers(env) {
  return {
    master: () => env.volumes(), music: () => env.volumes(), effects: () => env.volumes(),
    edgePan: (v) => env.edgePan(v),
    // Quick cast on: keys cast at once (or on release when the Keys page chose it); off: click to confirm.
    quickCast: (v) => env.castMode(v ? (env.castModeNow() === 'release' ? 'release' : 'quick') : 'confirm'),
    damageNumbers: (v) => env.damageNumbers(v),
    graphics: (v, boot) => env.quality(v, boot),
    pixelSize: (v, boot) => env.pixelSize(v, boot),
    lights: (v) => env.lights(v),
    shadows: (v) => env.shadows(v),
    reducedMotion: (v) => env.reducedMotion(v),
  };
}

// Pose tables for the animated units (engine/anim). Resolves to the merged units, or null on failure
// (units then draw as static stand-ins).
export async function loadAnimTables(fetchFn = typeof fetch === 'function' ? fetch : null) {
  if (!fetchFn) return null;
  const get = async (u) => { const r = await fetchFn(u); if (!r.ok) throw new Error(`${u} answered ${r.status}`); return r.json(); };
  const idx = await get(new URL('index.json', ANIM_DIR));
  const tables = [];
  for (const f of idx.files) tables.push(loadPoseTables(await get(new URL(f, ANIM_DIR))));
  const m = mergeTables(tables);
  if (m.errors.length) log.warn('pose tables: ' + m.errors.join('; '));
  return m.units;
}

// Fixed-size log of app events ({ tick, type, ... }); the oldest drop out (R0a CR-code 8).
export function createEventLog(cap = 4096) {
  const ring = new Array(cap);
  let head = 0, n = 0;
  return {
    get length() { return n; },
    push(e) { ring[head] = e; head = (head + 1) % cap; if (n < cap) n++; },
    since(tick = 0) { const out = []; for (let k = 0; k < n; k++) { const e = ring[(head - n + k + cap) % cap]; if (e.tick >= tick) out.push(e); } return out; },
  };
}

export function parseOptions(search = typeof location !== 'undefined' ? location.search : '') {
  const p = new URLSearchParams(search);
  const q = p.get('quality');
  return {
    test: p.has('test'),
    debug: p.has('debug') || p.has('test'),
    seed: p.has('seed') ? Number(p.get('seed')) >>> 0 : 1,
    scene: p.get('scene') || null,
    quality: q === 'high' || q === 'medium' || q === 'low' ? q : null,
    pixels: PIXEL_SIZES.includes(p.get('pixels')) ? p.get('pixels') : null,
  };
}

// Phone layout at the last relayout: heroes take the phone stage scale (content/scale.js HERO_STAGE_PHONE).
// Meshes are sized when a unit is first drawn, so a window that crosses the phone size mid-match keeps them.
let heroPhone = false;
// Recipe models for the scene view (G2a, G2b, G2c).
const MODELS = {
  recipes: { ...HERO_RECIPES, ...UNIT_RECIPES, ...STRUCT_RECIPES },
  build: buildRecipe,
  displayHeight: (id) => stageHeight(id, !!HEROES[id], heroPhone),
  structureLights, stageFor,
  // Unit lights: each hero's own light (HEROES[id].light), Cindermaw's furnace glow; creeps keep the
  // faction light of the view kinds; camp monsters have none.
  lightOf: (() => {
    const cache = new Map();
    return (id) => {
      if (cache.has(id)) return cache.get(id);
      let l = null;
      const h = HEROES[id];
      if (h && h.light) l = { y: 1.6, color: h.light.color, radius: Math.min(3.5, h.light.radius || 3), intensity: 1, steps: 4 };
      else if (UNITS[id] && UNITS[id].role === 'boss') l = { y: 1.6, color: '#ff6a1f', radius: 4, intensity: 1, steps: 4 };
      else if (UNITS[id] && /camp|river/.test(UNITS[id].role)) l = { y: 0.8, color: '#5ff2e0', radius: 1.6, intensity: 0.6, steps: 3 };
      if (l) l.colorRgb = hex(l.color);
      cache.set(id, l);
      return l;
    };
  })(),
};

export function boot(canvas, opts = {}) {
  const o = { ...parseOptions(), ...opts };
  const renderer = createRenderer(canvas, { test: o.test, quality: o.quality || undefined });
  const gl = renderer.gl;
  const lighting = createLighting(gl, renderer, { quality: renderer.quality });
  renderer.setLighting(lighting);
  // The Lights setting (R4 P4E carry-over, M-SETTINGS): at most st.lightCap lights reach the light pass,
  // the ones nearest the camera (the renderer hands its full list to lighting.setLights each frame).
  const lightKeep = [], lightIdx = [], lightD = new Float64Array(4096);
  const byDist = (a, b) => lightD[a] - lightD[b];
  const setLightsRaw = lighting.setLights;
  lighting.setLights = (list) => {
    const cap = st.lightCap | 0;
    st.lightsIn = list ? list.length : 0;
    if (!cap || !list || list.length <= cap || list.length > lightD.length) return setLightsRaw(list);
    lightIdx.length = 0;
    for (let i = 0; i < list.length; i++) { const l = list[i], dx = l.x - camera.x, dz = l.z - camera.z; lightD[i] = dx * dx + dz * dz; lightIdx.push(i); }
    lightIdx.sort(byDist);
    lightKeep.length = 0;
    for (let k = 0; k < cap; k++) lightKeep.push(list[lightIdx[k]]);
    return setLightsRaw(lightKeep);
  };
  let fog = createFogTextures(gl, { mapW: CONFIG.map.w, mapH: CONFIG.map.h });
  const FOG_HIST = 256, FOG_DISCS = 160; // 25.6 s of 10 Hz fog updates, kept for a context restore
  const fogHist = { xyz: new Float32Array(FOG_HIST * FOG_DISCS * 3), count: new Uint8Array(FOG_HIST), dt: new Float32Array(FOG_HIST), head: 0, n: 0 };
  const visionBuf = new Float32Array(FOG_DISCS * 3);
  renderer.setFog(fog);

  const view = createSceneView(renderer, { seed: o.seed });
  // Units on Low use the recipes' coarser level of detail (about half the vertices; GI R1 perf).
  const models = { ...MODELS, lod: () => (renderer.quality === 'low' ? 1 : 0) };
  const world = createStandinWorld(1024);
  view.setWorld(world);
  const pixelCam = renderer.createCamera();
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The game camera works in base texels (engine/render/size.js): the fine setting draws `detail` texels each.
  const baseLow = [0, 0];
  const camera = createGameCamera(pixelCam, { reducedMotion: reduced, viewSize: () => { const z = renderer.size; baseLow[0] = z.low[0] / z.detail; baseLow[1] = z.low[1] / z.detail; return baseLow; } });
  const selection = createSelection();
  const debug = createDebug({ renderer, lighting });
  const ui = createUI(gl);
  const uiArt = setupUi(ui, gl);
  const audio = createAudio({ seed: o.seed });
  const input = createInput(canvas);
  const settings = createSettings();
  const pad = createPadControls({ menu: true, hero: () => playerXZ(), abilityInfo: (slot) => slotInfo(slot) });
  const banners = createBanners(), feed = createFeed();
  const moments = createMoments();
  // The drawing buffer's DPR (renderer size.dpr: size.js canvasDpr), so the HUD layout
  // and the canvas agree; before the first resize, the window's (capped).
  const dpr = () => renderer.size.dpr || Math.min(MAX_DPR, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);

  let rng = createRng(o.seed);
  let fxRng = rng.stream('fx');
  const events = createEventLog(4096);
  // Player commands, kept for checks (?test): each with what it did in the match (`did`).
  const commands = createEventLog(o.test ? 4096 : 1);
  const st = {
    mode: 'menu', scene: null, tick: 0, simTime: 0, fxTime: 0, moodBase: TITLE_VIEW.time, moodFrozen: true,
    lastFrame: 0, frameMs: null, cpuMs: 0, simMs: 0, stats: null, layout: null, mood: null, place: 'crownscar',
    match: null, mirror: null, hud: null, hudOut: null, overlay: null, scoreHeld: false, unlocked: false, result: null,
    map: null, mapReady: false, worldShown: null, weatherCycle: -1, tl: null, touch: false,
  };
  const current = () => (st.mode === 'scene' ? 'scene' : flowScreen());
  const flowScreen = () => (flow ? flow.screen : 'title');

  // ---------- input bridge ----------
  const viewWorld = () => (st.mode === 'scene' ? world : st.mirror || world);
  const heightAt = (x, z) => (st.map && (st.mode !== 'scene' || st.sceneOnMap) ? st.map.heightAt(x, z) : 0);
  camera.setHeight(heightAt);
  view.setGround(heightAt);
  // Heroes win close clicks (P3A, pick.js HERO_WEIGHT): the view's kind tells a hero.
  // The shop wagon is picked only when no other unit is under the pointer (playtest follow-up: a hero standing in front
  // of the wagon is still the one clicked): the first pass leaves it out (weight Infinity is never picked).
  let pickNoShop = false;
  const pickWeight = (u) => {
    const f = viewWorld().f;
    if (pickNoShop && f.model && SHOP_MODEL.test(f.model[u.id] || '')) return Infinity;
    return f.kind[u.id] === 'hero' ? 0.6 : 1;
  };
  // R4 P4A: units draw at renderer.charScale, so their pick bodies grow with it.
  const pickScaled = () => {
    const list = view.pickList(), k = renderer.charScale || 1;
    if (k !== 1) for (let i = 0; i < list.length; i++) { list[i].height *= k; list[i].radius = 0.5 * k; }
    return list;
  };
  const rawPicker = createPicker(pixelCam, heightAt, pickScaled, { cssPerLow: () => renderer.size.scale / dpr(), weight: pickWeight });
  const picker = {
    ground: (px, py) => rawPicker.ground(px, py),
    unit(px, py) {
      pickNoShop = true;
      let id = null;
      try { id = rawPicker.unit(px, py); } finally { pickNoShop = false; }
      return id != null ? id : rawPicker.unit(px, py);
    },
  };
  const relation = (i) => {
    const w = viewWorld(), f = w.f;
    if (st.match && w === st.mirror) {
      if (f.simId[i] === st.match.player.id) return 'self';
      return f.team[i] === st.match.player.team ? (f.kind[i] === 'hero' ? 'allyHero' : 'ally') : 'enemy';
    }
    return f.team[i] === 0 ? 'ally' : 'enemy';
  };
  // For orders a fountain is no target (the rules make it untargetable): a click on it is a click on the ground.
  // The fountain's card still reads its side from relation().
  // An own building (gate, tower, keep) is 'allyBuilding': a right click on it moves, and a left click selects
  // it, then moves there once it is selected (engine/input/actions.js).
  // The enemy shop is no target either (playtest follow-up); the own shop is an own building, and a left click or
  // a tap on it opens the shop (ownShopAt).
  const orderRelation = (i) => {
    if (st.match && viewWorld() === st.mirror && FOUNTAIN_MODEL.test(st.mirror.f.model[i] || '')) return 'ground';
    if (st.match && viewWorld() === st.mirror && SHOP_MODEL.test(st.mirror.f.model[i] || '') && st.mirror.f.team[i] !== st.match.player.team) return 'ground';
    const r = relation(i);
    return r === 'ally' && st.match && viewWorld() === st.mirror && st.mirror.f.kind[i] === 'structure' ? 'allyBuilding' : r;
  };
  // ITEMS (R7): the item in inventory slot n (1..6) and its active's aim info (null: empty or passive).
  const itemIn = (n) => st.match?.rules.heroInfo(st.match.player.id).items[(n | 0) - 1] || null;
  const itemSlotInfo = (n) => { const it = itemIn(n); return it ? itemAimInfo(it.id) : null; };
  function slotInfo(slot) {
    if (typeof slot === 'string' && slot.startsWith('item')) return itemSlotInfo(+slot.slice(4));
    if (!st.match) return { target: 'point' };
    const id = HEROES[st.match.player.heroId].slots[slot], info = abilityInfo(id), def = ABILITY_BY_ID[id];
    const rank = st.hud?.m.player.abilities[SLOT_KEYS.indexOf(slot)]?.rank || 1;
    if (rank > 1) for (const k of ['range', 'radius', 'width', 'angle']) if (Array.isArray(def[k])) info[k] = def[k][rank - 1] ?? info[k];
    return info;
  }
  const actions = createActions(input, null, { pick: picker, relation: orderRelation, selected: () => selection.selected, abilityInfo: slotInfo, itemInfo: itemSlotInfo, size: () => [canvas.clientWidth, canvas.clientHeight], noEdge: (x, y) => overHud(x, y), blocked: (x, y) => st.overlay === 'shop' || overHud(x, y) });
  // P3B hit feel: the mirror's hits go to scene.feedEvents once a frame with the damage-number setting.
  const feedOpts = { damageNumbers: true };
  // The quality setting at boot waits for the app object (setQuality lives on it).
  let qualityWanted = null;
  const savedSetting = (k) => { try { return k in JSON.parse(localStorage.getItem('hollow-crown:settings') || '{}'); } catch { return false; } };
  let appRef = null;
  const setQualityLater = (v) => { if (appRef) appRef.setQuality(v); else qualityWanted = v; };

  // ---------- game sound (G7) ----------
  // The lookup follows the current match (a new sim context per match).
  let lookup = null;
  const lookupProxy = {
    isHero: (id) => !!lookup && lookup.isHero(id), isStructure: (id) => !!lookup && lookup.isStructure(id),
    team: (id) => (lookup ? lookup.team(id) : -1), kind: (id) => (lookup ? lookup.kind(id) : undefined),
    pos: (id, out) => (lookup ? lookup.pos(id, out) : null),
  };
  const sound = createGameAudio(audio, {
    lookup: lookupProxy,
    volume: (name) => settings.get(name),
    player: () => (st.match ? st.match.player.id : -1),
    now: () => (st.match ? st.match.ctx.tick / TPS : st.fxTime),
  });
  const soundReady = Promise.resolve().then(() => sound.load()).catch((e) => log.warn('sound bake failed: ' + (e && e.message)));
  function applyVolumes() {
    if (!audio.setBus) return;
    audio.setBus('master', settings.get('master'));
    audio.setBus('music', 0.7 * settings.get('music'));
    audio.setBus('ambience', 0.6 * settings.get('effects'));
    audio.setBus('sfx', settings.get('effects'));
    audio.setBus('ui', settings.get('effects'));
  }

  // ---------- effects (G6) ----------
  const fxPos = (id, out) => {
    const m = st.match;
    if (!m || !m.ctx.world.alive(id)) return false;
    const i = id & 4095, f = m.ctx.world.f;
    out[0] = f.x[i]; out[1] = heightAt(f.x[i], f.z[i]); out[2] = f.z[i];
    return true;
  };
  const fxInfoObj = { kind: '', team: 0, faction: 'emberhold', hero: null, ranged: false, structure: null, ability: null, target: -1, hp: 0, hpMax: 1 };
  const fxInfo = (id) => {
    const m = st.match;
    if (!m || id < 0 || !m.ctx.world.alive(id)) return null;
    const i = id & 4095, f = m.ctx.world.f, k = m.ctx.kindList[f.kind[i]], name = k ? k.name : '';
    fxInfoObj.kind = name; fxInfoObj.team = f.team[i]; fxInfoObj.faction = FACTIONS[f.team[i]] || 'neutral';
    fxInfoObj.hero = HEROES[name] ? name : null; fxInfoObj.ranged = f.range[i] > 2; fxInfoObj.structure = st.mirror && st.mirror.f.kind[i] === 'structure' ? name : null;
    fxInfoObj.target = f.atkTarget[i]; fxInfoObj.hp = f.hp[i]; fxInfoObj.hpMax = f.hpMax[i] || 1;
    return fxInfoObj;
  };
  const fx = createFx({
    rng: fxRng, reducedMotion: reduced || settings.get('reducedMotion'), others: [view.particles],
    pos: fxPos, heightAt, info: fxInfo,
    structures: (team) => (st.match ? st.match.rules.structures.filter((s) => s.team === team && s.alive) : []),
  });
  view.setExtraStores(fx.stores);
  // Every setting has a handler that runs at boot and on each change (P3A, M-SETTINGS; checked by
  // contracts.test through settingHandlers).
  const settingsApplied = applySettings(settings, settingHandlers({
    volumes: applyVolumes,
    // At boot only a saved choice counts (the renderer picks a level for the device) and ?quality wins.
    quality: (v, boot) => { if (boot && (o.quality || !savedSetting('graphics'))) return; if (v !== renderer.quality) setQualityLater(v); },
    reducedMotion: (v) => { camera.setReducedMotion(!!v || reduced); if (fx && fx.setReducedMotion) fx.setReducedMotion(!!v || reduced); if (view.setReducedMotion) view.setReducedMotion(!!v || reduced); },
    edgePan: (v) => actions.setEdgePan(!!v),
    shadows: (v) => debug.set({ shadows: !!v }),
    castMode: (m) => actions.setCastMode(m),
    castModeNow: () => actions.castMode,
    damageNumbers: (v) => { st.damageNumbers = !!v; feedOpts.damageNumbers = !!v; if (view.setDamageNumbers) view.setDamageNumbers(!!v); },
    // ?pixels=<name> wins at boot. Under ?test the default is the player's default (fine), so the checks see
    // what a player sees (pixel-size follow-up, 2026-12-13); a check tuned on the classic grid asks for
    // ?pixels=medium.
    // Under ?test the boot default stays 'fine' (high-res pass, 2026-12-14), so the checks that count texels
    // keep their numbers; ?pixels=high or a saved choice opens on 'high'.
    pixelSize: (v, boot) => {
      if (boot && o.pixels) v = o.pixels;
      else if (boot && o.test && v === 'high' && !savedSetting('pixelSize')) v = 'fine';
      renderer.setPixelSize(v); if (!boot) onResize();
    },
    lights: (v) => { st.lightCap = v | 0; }, // applied in the lighting.setLights wrapper above
  }));
  if (settingsApplied.missing.length) log.warn('settings without a handler: ' + settingsApplied.missing.join(', '));
  setHowtoKeys(actions.keymap);
  const teamCue = createTeamCue();
  const sink = { lights: [], decals: [], shake: (px, s) => camera.shake(px, s) };
  const placeView = {
    rect: [0, 0, 0, 0], mood: 'dusk', placeAt: (x, z) => placeAt(x, z), water: () => false, heightAt,
    perches: [], warm: [], smokers: [], units: { n: 0, xz: new Float32Array(512) },
  };
  // Anim events with their data go to fx and sound (G6, G7 requests).
  const animEv = { id: -1, name: '', data: null, x: 0, z: 0, clip: '', t: 0, tick: 0 };
  view.onAnimEvent((i, e, x, z) => {
    if (!st.match || !st.mirror) return;
    animEv.id = st.mirror.f.simId[i]; animEv.name = e.name; animEv.data = e.data || null; animEv.x = x; animEv.z = z;
    animEv.clip = e.clip; animEv.t = e.t; animEv.tick = st.match.ctx.tick;
    fx.onAnimEvent(animEv);
    sound.onAnimEvent(animEv);
  });

  // ---------- the map ----------
  // Thin poles that carry their own light cast no sun shadow (R2 GFX-light): the lamp fills its post's
  // shadow, and the moon shadows of a row of posts ran as straight 1 px seams through the pools.
  const LIT_POLES = new Set(['lamp-post', 'torch']);
  let levelJson = null;
  async function loadMap() {
    const t0 = performance.now();
    const res = await fetch(MAP_URL);
    if (!res.ok) throw new Error(`the map (${MAP_URL.pathname}) answered ${res.status}`);
    levelJson = await res.text();
    const level = parseLevel(JSON.parse(levelJson));
    const sc = buildMapScene(level, { recipes: PROP_RECIPES, buildRecipe });
    const statics = [];
    for (const t of sc.terrain) statics.push({ mesh: t.id, make: () => t.mesh, xform: null, opts: { id: 1, lowShadow: false }, bounds: t.bounds, group: 'terrain' });
    for (const g of sc.props) {
      if (!g.mesh) continue;
      for (const inst of g.instances) {
        const r = Math.max(1.5, inst.h || 1) + 1, x = inst.at[0], z = inst.at[1];
        statics.push({ mesh: 'prop-' + g.recipe, make: () => g.mesh, xform: inst.xform, opts: { id: g.objectId, shadow: LIT_POLES.has(g.recipe) ? false : undefined }, bounds: [x - r, z - r, x + r, z + r], group: 'props' });
      }
    }
    const waters = sc.waters.map((wt) => ({ mesh: wt.id, make: () => wt.mesh, xform: null, opts: { id: 8 } }));
    st.map = { level, scene: sc, view: { statics, waters, lights: sc.lights, emitters: [], vision: [] }, heightAt: sc.heightAt, placeMap: sc.placeMap };
    st.mapReady = true;
    log.info(`map built in ${(performance.now() - t0).toFixed(0)} ms: ${statics.length} statics, ${sc.lights.length} lights`);
    if (st.mode === 'menu') showMapWorld();
  }
  // Place id under a world point (place map, one texel per tile).
  function placeAt(x, z) {
    const pm = st.map && st.map.placeMap;
    if (!pm) return 'crownscar';
    const tx = Math.max(0, Math.min(pm.w - 1, Math.floor(x))), tz = Math.max(0, Math.min(pm.h - 1, Math.floor(z)));
    return PLACE_IDS[pm.data[tz * pm.w + tx]] || 'crownscar';
  }
  // Put the map into the view (menus and match); world: the stand-in world (menus) or a mirror.
  function showMapWorld(w = null) {
    if (!st.mapReady) return false;
    if (st.worldShown !== 'map') {
      view.load(st.map.view);
      renderer.setPalette({ places: paletteSet(), placeMap: st.map.placeMap, groundMap: st.map.scene.groundMap });
      st.worldShown = 'map';
    }
    view.setModels(models);
    if (w) view.setWorld(w); else { world.clear(); view.setWorld(world); }
    return true;
  }
  function explore(discs) {
    fog.reset();
    fogHist.n = 0;
    st.explored = discs;
    fog.update(discs, null, 1);
  }

  // ---------- testbed scenes ----------
  const ZERO_PLACES = { w: CONFIG.map.w, h: CONFIG.map.h, cell: 1, data: new Uint8Array(CONFIG.map.w * CONFIG.map.h) };
  function loadScene(name) {
    const make = SCENES[name] || MAP_SCENES[name];
    if (!make) throw new Error(`unknown scene "${name}" (have: ${SCENE_NAMES.concat(MAP_SCENE_NAMES).join(', ')})`);
    const s = make();
    if (s.map && !st.mapReady) throw new Error(`scene "${name}" needs the map (await __hc.ready)`);
    endMatchView();
    world.clear();
    if (s.map) {
      // The real map with the scene's sparks and numbers; units with their G2 models.
      view.load({ ...st.map.view, emitters: s.scene.emitters || [], numbers: s.scene.numbers || null });
      renderer.setPalette({ places: paletteSet(), placeMap: st.map.placeMap, groundMap: st.map.scene.groundMap });
      st.worldShown = 'map-scene';
      view.setModels(models);
    } else {
      if (st.worldShown !== 'scene:' + name) renderer.setPalette({ places: null, placeMap: ZERO_PLACES, groundMap: null });
      view.load(s.scene);
      st.worldShown = 'scene:' + name;
      view.setModels(null);
    }
    st.sceneOnMap = !!s.map;
    view.setTeam(0);
    view.setWorld(world);
    for (const [kind, team, x, z, u] of s.units) world.spawn(kind, team, x, z, u || {});
    world.settle(); // attackers face their targets before the first frame
    camera.set(s.camera[0], s.camera[1]);
    camera.setLock(false);
    st.moodBase = s.time; st.moodFrozen = true;
    st.scene = name;
    selection.select(-1);
    explore(s.explored);
    fogUpdate(1);
    events.push({ tick: st.tick, type: 'scene', name });
    return { name, units: world.count, statics: view.stats.statics };
  }

  // The fog state eases on the GPU (engine/light/fog.js) and has no CPU copy, so after a context loss
  // it cannot be rebuilt from the vision of this moment alone (R0b: clash-night came back 1902 lit
  // pixels off). Each update's discs go into a fixed ring (FOG_HIST updates, FOG_DISCS discs each, no
  // allocation per update) and the restore replays the ring.
  function fogUpdate(dt) {
    const h = fogHist, slot = (h.head + h.n) % FOG_HIST, base = slot * FOG_DISCS * 3;
    let n = 0;
    if (st.match && st.mode !== 'scene') {
      n = visionDiscs(st.match.ctx, st.match.player.team, visionBuf);
      h.xyz.set(visionBuf.subarray(0, n * 3), base);
    } else {
      const discs = view.fogDiscs();
      n = Math.min(discs.length, FOG_DISCS);
      for (let k = 0; k < n; k++) { const d = discs[k]; h.xyz[base + k * 3] = d.x; h.xyz[base + k * 3 + 1] = d.z; h.xyz[base + k * 3 + 2] = d.r; }
    }
    h.count[slot] = n; h.dt[slot] = dt;
    if (h.n < FOG_HIST) h.n++; else h.head = (h.head + 1) % FOG_HIST;
    fog.update(h.xyz.subarray(base, base + n * 3), null, dt);
  }
  function fogReplay() {
    const h = fogHist;
    for (let k = 0; k < h.n; k++) {
      const slot = (h.head + k) % FOG_HIST, base = slot * FOG_DISCS * 3;
      fog.update(h.xyz.subarray(base, base + h.count[slot] * 3), null, k === 0 ? 1 : h.dt[slot]);
    }
  }

  // ---------- screens ----------
  function showMenuWorld() {
    st.mode = 'menu';
    st.scene = null;
    if (st.match) return; // pause and result keep the match behind them
    if (showMapWorld()) {
      camera.set(TITLE_VIEW.x, TITLE_VIEW.z);
      st.moodBase = TITLE_VIEW.time; st.moodFrozen = true;
      explore([{ x: 64, z: 64, r: 26 }]);
    } else loadScene('lane-dusk');
  }
  function setScreen(name, sceneName) {
    if (name === 'scene') { st.mode = 'scene'; loadScene(sceneName); }
    else {
      if (st.match && (name === 'title' || name === 'side')) endMatchView();
      showMenuWorld();
      flow.open(name, {});
    }
    events.push({ tick: st.tick, type: 'screen', name });
    sound.setScreen(current(), { side: st.match ? st.match.player.team : 0 });
    markScreen();
  }
  // The page shows its arcade GAMES button (index.html, data-switch) on the title only: the canvas carries the screen.
  function markScreen() { const s = current(); if (canvas.dataset && canvas.dataset.screen !== s) canvas.dataset.screen = s; }

  installModes({ screens: SCREENS, menu: TITLE_ROWS }); // R6 P6E: Drawn Lots (modes/index.js)
  const flow = createFlow({
    settings,
    keys: actions, // the Keys page remaps the live action map (G5 request)
    start: 'title',
    onAction(a, fl) {
      events.push({ tick: st.tick, type: 'action', action: a, screen: fl.screen });
      // Touch opens on the field so that the move and learn prompts are visible. The wagon and coin both open the shop.
      // R5 P5D fix: the title's Practice (params.practice, P5F) runs the guided practice, not a plain match.
      if (a.go === 'match' && (a.params || fl.params || {}).practice) {
        practice.start(a.params || fl.params).then(() => { if (st.match) { fl.go('match'); afterFlow(); } }, (e) => log.info('practice failed: ' + (e && e.message)));
        return true;
      }
      if (a.go === 'match') { startMatch(a.params || fl.params); fl.go('match'); afterFlow(); if (st.match && !st.touch) st.overlay = 'shop'; return true; }
      // R6 P6E: Play again and Change hero after a Drawn Lots match open a fresh draw, not the pick screen.
      if (fl.screen === 'result' && (a.start || a.go === 'pick') && st.matchParams && st.matchParams.mode) {
        const mode = st.matchParams.mode, q = a.start || a.params || {};
        endMatchView(); showMenuWorld();
        fl.go('title'); fl.go(mode, { difficulty: q.difficulty, size: q.size }); afterFlow();
        return true;
      }
      // No loading screen without a map: the pick screen stays (the #fail note says why).
      if ((a.go === 'loading' || a.start) && !st.mapReady) { events.push({ tick: st.tick, type: 'blocked', screen: 'loading', reason: st.mapError || 'map not ready' }); return true; }
      // Surrender (P3A, M-SOFTLOCK): the rules set the winner; step() starts the ending, then the result.
      if (a.surrender && st.match) {
        const r = st.match.rules.surrender(st.match.player.team);
        events.push({ tick: st.tick, type: 'surrender', ok: !!(r && r.ok), reason: r && r.reason });
        fl.go('match'); afterFlow(); return true;
      }
      if (a.keys) { setHowtoKeys(actions.keymap); return false; }
      if (a.resume) { fl.go('match'); afterFlow(); return true; }
      if (a.fullscreen) { toggleFullscreen(); return true; }
      // Leaving a match (quit, or from the result to another screen): back to the menu world.
      const leaving = st.match && (a.quit || a.start || (a.go && fl.screen === 'result' && a.go !== 'settings'));
      if (leaving) { endMatchView(); showMenuWorld(); }
      if (a.quit) { fl.go('title'); afterFlow(); return true; }
      return false;
    },
  });
  let lastFlow = 'title';
  markScreen();
  function afterFlow() {
    markScreen();
    if (flow.screen === lastFlow) return;
    if (lastFlow === 'match') {
      st.tc?.reset();
      st.itemTip = 0; st.scoreHeld = false;
      actions.disarm();
      selection.setRanges(false);
    }
    lastFlow = flow.screen;
    events.push({ tick: st.tick, type: 'screen', name: flow.screen });
    const side = st.match ? st.match.player.team : (flow.params && flow.params.side === 'veilwood' ? 1 : 0);
    if (flow.screen === 'result' && st.result) sound.setScreen('result', { won: st.result.won, side });
    else sound.setScreen(flow.screen, { side });
  }

  // ---------- the practice hook (R5 P5D stub for P5F) ----------
  // P5F ships game/ui/screens/practice.js. Contract: it exports startPractice(app, params) -> a run
  // { update(dt), draw(ui, L), end() } (each optional); startPractice starts its own match with
  // app.startMatch. main.js calls run.update each rendered match frame, run.draw after the match HUD, and
  // run.end when the match view closes. P5F shipped it (its bots use KNOBS.practice, imported in
  // bots/knobs.js from bots/practice-tier.js). If the import fails, a plain Easy match stands in.
  const practice = {
    ready: false, mod: null,
    async load() {
      if (practice.mod) return practice.mod;
      try { practice.mod = await import('./ui/screens/practice.js'); practice.ready = typeof practice.mod.startPractice === 'function'; }
      catch (e) { practice.mod = {}; practice.ready = false; log.info('practice: game/ui/screens/practice.js not there yet; a plain Easy match stands in'); }
      return practice.mod;
    },
    async start(p = {}) {
      const mod = await practice.load();
      if (practice.ready) { st.practice = mod.startPractice(app, p) || null; if (st.practice) st.hint = null; return st.practice; } // R6 P6B: no first-match hint in practice
      const m = startMatch({ ...p, difficulty: 'easy' }); flow.go('match'); afterFlow();
      return { match: m, stub: true };
    },
  };

  // ---------- the match ----------
  function startMatch(p = {}) {
    if (!st.mapReady) throw new Error('the map is not loaded yet');
    endMatchView();
    st.autoAtk = null;
    st.pendingSpell = null;
    const side = p.side === 'veilwood' ? 'veilwood' : p.side === 'emberhold' ? 'emberhold' : (HEROES[p.hero] && HEROES[p.hero].faction) || 'emberhold';
    const m = createMatch({
      level: JSON.parse(levelJson), seed: p.seed ?? o.seed, side, hero: p.hero, difficulty: p.difficulty || 'normal', size: p.size || 3, playerBot: !!p.bot,
      allies: p.allies || 'normal', // R4 P4C: the allied bots' tier (pick screen)
      // R5 P5C: the draft the loading card showed (picks and bans); without it, the player's ban only.
      ...(p.draft && p.draft.picks ? { picks: p.draft.picks, bans: p.draft.bans || [] } : p.bans && p.bans.length ? { bans: p.bans } : {}),
    });
    if (p.draft) rememberDraft(null); // the draft went in by hand; do not leave it for the next match
    const mirror = createMirror(m.ctx, { team: m.player.team, player: m.player.id });
    st.match = m; st.mirror = mirror; st.result = null; st.overlay = null; st.weatherCycle = -1;
    st.firstBlood = false; st.crownFall = null; st.ending = null;
    st.matchParams = { side, hero: m.player.heroId, difficulty: m.difficulty, size: m.size, allies: p.allies || 'normal', mode: isMode(p) }; // R6 P6E: mode
    st.inspect = createInspector(m.ctx, m.rules);
    { let own = 0, other = 0; for (const h of m.heroes) { if (h.team === m.player.team) own++; else if (h.team === 1 - m.player.team) other++; } st.heads = [Math.max(1, own - 1), Math.max(1, other)]; }
    if (st.layout) relayout();
    st.hud = createHudModel(m, mirror, { inspector: st.inspect });
    moments.reset(m.player.id); st.hoverId = -1; st.pinned = -1; st.pinHead = null; st.headHover = null; st.card = null;
    lookup = simLookup(m.ctx);
    m.ctx.events.on('*', onMatchEvent);
    showMapWorld(mirror);
    view.setTeam(m.player.team);
    selection.setTeam(m.player.team);
    // R4 P4B: spell marks in viewer-relative colours; a mark round an unseen caster is not drawn.
    if (fx.player && fx.player.setViewer) fx.player.setViewer(m.player.team, (id) => id >= 0 && st.mirror === mirror && (mirror.f.team[id & 4095] === m.player.team || mirror.f.seen[id & 4095] === 1));
    st.mode = 'menu';
    st.moodFrozen = false;
    banners.clear(); feed.clear(); fx.clear();
    selection.select(-1);
    const f = m.ctx.world.f, pi = m.player.id & 4095;
    camera.set(f.x[pi], f.z[pi]);
    camera.setLock(!!(p.lock ?? p.bot)); // a bot-played hero: the camera follows it
    camera.setFollowing(true); // the camera follows the player's hero by default (Controls package)
    st.pulse = null; st.lookHold = false;
    // First match hint (Mobile and Controls packages): how to move, until the first move order.
    st.hint = hintSeen() ? null : { t: 0, moved: -1 };
    st.itemHint = null; st.itemTip = 0;
    const rs = m.rules.state();
    st.fountains = rs.fountains.map((p) => [p[0], p[1]]); st.shops = (rs.shops || []).map((p) => [p[0], p[1]]); st.shopSign = null; st.lowHint = null; st.lowSeen = false; fountainCue.clear();
    camera.follow(() => (st.match ? [st.match.ctx.world.f.x[st.match.player.id & 4095], st.match.ctx.world.f.z[st.match.player.id & 4095]] : null));
    explore([]);
    fogUpdate(1);
    events.push({ tick: st.tick, type: 'match', side, hero: m.player.heroId, picks: m.picks, mode: isMode(p) });
    log.info(`match: ${side} ${m.player.heroId} (${m.difficulty}), picks ${m.picks.map((t) => t.join(' ')).join(' | ')}`);
    return m;
  }
  function endMatchView() {
    if (st.practice) { const pr = st.practice; st.practice = null; if (pr.end) pr.end(); }
    if (!st.match) return;
    st.match.ctx.events.off && st.match.ctx.events.off('*', onMatchEvent);
    st.match = null; st.mirror = null; st.hud = null; lookup = null; aimMod.clear();
    st.inspect = null; st.hoverId = -1; st.pinned = -1; st.pinHead = null; st.headHover = null; st.card = null; selection.setHover(-1);
    st.heads = null; if (st.layout) relayout();
    if (fx.player && fx.player.setViewer) fx.player.setViewer(0, null);
    camera.follow(null); camera.setLock(false); camera.setFollowing(false);
    st.hint = null; st.pulse = null; st.flares = null; st.noGo = null; st.itemHint = null; st.itemTip = 0;
    st.fountains = null; st.shops = null; st.shopSign = null; st.lowHint = null; drawExtra.more = null;
    fx.clear();
    view.setWorld(world);
  }
  // Sim and rule events: the app log (checks), fx, sound, kill feed and banners.
  function onMatchEvent(e, type) {
    fx.onSimEvent(e, type);
    sound.onSimEvent(e, type);
    switch (type) {
      case 'heroKilled': {
        st.hud.refresh(); // keep the score in sync with the new callout
        const m = st.match, k = m.ctx.world, kf = k.f;
        const kid = e.killer, kname = kid >= 0 && k.alive(kid) ? m.ctx.kindList[kf.kind[kid & 4095]].name : 'tower';
        feed.push({ killer: HEROES[kname] ? kname : 'tower', victim: e.hero, killerTeam: 1 - e.team, victimTeam: e.team });
        events.push({ tick: st.tick, type, hero: e.hero, team: e.team });
        if (!st.firstBlood) { st.firstBlood = true; banners.push('first-blood', undefined, 1 - e.team); events.push({ tick: st.tick, type: 'banner', kind: 'first-blood' }); }
        // Kill moments (R4 P4E, M-MOMENTS): double, triple, shutdown and wipe banners with a sound.
        const alive = (team) => { let n = 0; for (const h of m.heroes) if (h.team === team && h.id !== e.unit && k.alive(h.id) && !kf.dead[h.id & 4095]) n++; return n; };
        if (e.unit === m.player.id || e.unit === moments.rival) banners.dismiss('rival');
        const calls = moments.onKill(e, m.time(), alive, m.size);
        if (calls.length) sound.moment(calls[0].kind, calls[0].team === m.player.team);
        for (const mo of calls) {
          const who = HEROES[mo.kind === 'revenge' ? e.hero : kname];
          banners.push(mo.kind, undefined, mo.team, mo.kind === 'wipe' ? null : who?.name.split(' ')[0]);
          events.push({ tick: st.tick, type: 'banner', kind: mo.kind, team: mo.team, killer: mo.killer, victim: mo.victim, streak: mo.streak, count: mo.count });
        }
        break;
      }
      case 'respawned': if (st.match && lookup) moments.onRespawn(lookup.team(e.unit)); break;
      case 'recallStart': case 'recallCancel': case 'recalled':
        if (view.recallEvent) view.recallEvent(type, e.unit); // R5 integration: P5E recall clip for every unit
        if (e.unit === st.match.player.id) events.push({ tick: st.tick, type, reason: e.reason });
        break;
      case 'banner':
        banners.push(e.kind, e.text, e.team, undefined, e.objective);
        if (e.objective) st.hud.refresh();
        if (e.kind === 'well-contest') sound.moment(e.kind);
        if (e.kind?.startsWith('well-')) events.push({ tick: st.tick, type, kind: e.kind, text: e.text });
        break;
      // A lantern flare on the bus (P5D): only the player's team sees and hears it.
      case 'ping':
        if (st.match && e.team === st.match.player.team) {
          addFlare(e);
          for (const id of PING_SOUNDS[e.type] || PING_SOUNDS.gather) sound.ui(id);
          events.push({ tick: st.tick, type: 'ping', kind: e.type, x: e.x, z: e.z, bot: !!e.bot, from: e.from, seq: e.seq });
        }
        break;
      // BIBLE 13 banners the rules have no banner event for (R1 CR-game 5)
      case 'nightFall': banners.push('night', undefined, -1); events.push({ tick: st.tick, type: 'banner', kind: 'night' }); break;
      case 'dayBreak': banners.push('dawn', undefined, -1); events.push({ tick: st.tick, type: 'banner', kind: 'dawn' }); break;
      case 'castFailed':
        if (e.unit === st.match.player.id) { events.push({ tick: st.tick, type: 'castFailed', slot: e.slot, reason: e.reason }); if (st.hud && st.hud.refuse(e.slot, e.reason)) sound.ui('clink'); }
        break;
      case 'structureDestroyed':
        if (/watch|keep|spire|tower/i.test(e.structure || '')) { banners.push('tower', undefined, e.by ?? (1 - e.team)); events.push({ tick: st.tick, type: 'banner', kind: 'tower' }); }
        if (/crownstone/i.test(e.structure || '')) st.crownFall = { x: e.x, z: e.z, unit: e.unit };
        events.push({ tick: st.tick, type, team: e.team, unit: e.unit, structure: e.structure });
        break;
      case 'itemBought':
        if (st.match && e.unit === st.match.player.id) offerItemHint(e.item); // ITEMS (R7): the one-time item hint
        events.push({ tick: st.tick, type, team: e.team, unit: e.unit, item: e.item });
        break;
      case 'bossKilled': case 'guardianKilled': case 'winner': case 'levelUp': case 'holdFast': case 'itemSold':
        events.push({ tick: st.tick, type, team: e.team, unit: e.unit, structure: e.structure, reason: e.reason, level: e.level, item: e.item });
        break;
      default: break;
    }
  }
  // The end (BIBLE 16 step 9, R1 CR-game 7): on a Crownstone kill the frame slows to 0.25 for 1 s, the
  // camera pans to the broken shard, the winners' heroes play victory and the mood goes to endless day
  // (Emberhold won) or night (Veilwood won); then the result opens. ENDING_TICKS counts sim steps, so ?test
  // checks run it by stepping. A 20:00 stop or a surrender skips the slow part.
  const ENDING_TICKS = 75, SLOW_TICKS = 30;
  function startEnding() {
    const m = st.match, w = m.winner();
    const S = st.crownFall && m.rules.structures.find((s) => s.id === st.crownFall.unit);
    st.ending = { t: 0, winner: w, from: [camera.x, camera.z], to: S ? [S.x, S.z] : null, slow: !!S };
    st.mirror.setWinner(w);
    st.moodBase = w === 0 ? MOOD_TIMES.day : MOOD_TIMES.night;
    camera.setLock(false); camera.follow(null);
    events.push({ tick: st.tick, type: 'ending', winner: w, crownstone: !!S });
    if (!S) st.ending.t = ENDING_TICKS - 15;
  }
  function endingStep() {
    const e = st.ending;
    e.t++;
    if (e.to) { const k = Math.min(1, e.t / SLOW_TICKS), s = k * k * (3 - 2 * k); camera.set(e.from[0] + (e.to[0] - e.from[0]) * s, e.from[1] + (e.to[1] - e.from[1]) * s); }
    if (e.t >= ENDING_TICKS) { st.ending = null; endMatch(e.winner === st.match.player.team); st.endMood = true; }
  }
  // frame time scale during the ending's slow part
  const timeScale = () => (st.ending && st.ending.slow && st.ending.t < SLOW_TICKS ? 0.25 : 1);
  function endMatch(won) {
    const m = st.match;
    const winner = m.winner();
    const mvpId = st.hud.mvpId(winner), rows = st.hud.rows();
    for (const r of rows) r.mvp = r.id === mvpId;
    st.result = {
      won, draw: winner === 2, side: FACTIONS[m.player.team], hero: m.player.heroId, difficulty: m.difficulty, size: m.size, allies: st.matchParams.allies, mode: st.matchParams.mode, time: m.time(),
      mvp: st.hud.mvp(winner), mvpId, rows, winner, reason: m.rules.state().endReason,
    };
    events.push({ tick: st.tick, type: 'result', winner, won, time: st.result.time, reason: st.result.reason });
    flow.open('result', st.result);
    afterFlow();
  }

  // The marker follows team sight. Leaving sight during a rematch removes
  // the alert immediately and does not rearm it on the next visible frame.
  function checkRival(m) {
    const id = moments.rival;
    if (id < 0) return;
    const f = st.mirror.f, i = m.ctx.world.idx(m.player.id), j = m.ctx.world.idx(id);
    const previous = moments.nearby;
    if (!moments.meet(f, i, j)) {
      if (previous && !moments.nearby) banners.dismiss('rival');
      return;
    }
    const name = HEROES[lookup.kind(id)]?.name.split(' ')[0];
    banners.push('rival', undefined, 1 - m.player.team, name);
    sound.moment('rival', false);
    events.push({ tick: st.tick, type: 'banner', kind: 'rival', rival: id });
  }

  // ---------- sim step ----------
  function step() {
    const t0 = performance.now();
    st.tick++;
    if (st.mode === 'scene') {
      world.step(CONFIG.dt);
      st.simTime += CONFIG.dt;
    } else if (st.match && flow.screen === 'match') {
      const m = st.match;
      if (st.ending) endingStep();
      // A winner set outside a sim step (surrender) starts the ending too; before P3A the match froze.
      else if (m.winner() >= 0) { if (!st.result) startEnding(); }
      else {
        const pending = st.pendingSpell;
        if (pending) {
          const me = m.player.id;
          if (m.ctx.world.f.dead[m.ctx.world.idx(me)] || m.ctx.tick > pending.until) st.pendingSpell = null;
          else if (cooldownLeft(m.ctx, me, pending.cast.slot) === 0) {
            // Recheck the actual cost, target and status on release, exactly as for a fresh press.
            st.pendingSpell = null;
            command(pending.cast);
          }
        }
        if (!st.pendingSpell) autoAttackStep(m);
        if (m.step()) {
          st.mirror.sync();
          checkRival(m);
          st.simTime += CONFIG.dt;
          if (m.winner() >= 0) startEnding();
        }
      }
    } else if (!st.match) {
      st.simTime += CONFIG.dt; // the title world (frozen mood) only animates its particles
    }
    if (st.tick % 3 === 0 && (st.mode === 'scene' || (st.match && flow.screen === 'match'))) fogUpdate(0.1); // 10 Hz
    st.simMs = performance.now() - t0;
  }

  // ---------- commands ----------
  // A player order from input (or __hc.command), turned into a sim order for the player's hero or a
  // client action. Returns the command with `did`: what it changed (checks read it).
  const SPELL_BUFFER = 6; // ticks, 200 ms at 30 Hz
  const interruptsSpell = new Set(['move', 'attackMove', 'tap', 'attack', 'follow', 'stop', 'hold', 'cast',
    'arm', 'item', 'recall', 'waystone', 'shop', 'pause', 'cancel']);
  function command(c) {
    c = { tick: st.tick, ...c };
    const m = st.match && st.mode !== 'scene' && flow.screen === 'match' ? st.match : null;
    const me = m ? m.player.id : -1;
    const simTarget = (t) => (t == null || t < 0 ? -1 : st.mirror ? st.mirror.idOf(t) : -1);
    // A held stick sends a move every frame. Let an explicit attack or cast
    // reach its hit frame before resuming, even if the stick is released.
    if (m && (c.src === 'touch' || c.src === 'pad') && ((c.type === 'move' && c.dir) || c.type === 'stop')) {
      const pending = st.pendingSpell;
      if (c.type === 'move' && pending?.cast.src === c.src) {
        // Both controls report the held stick straight after the cast. Ignore repeats
        // within about 11 degrees of that heading, but let a deliberate turn replace it.
        if (st.stickActionAt === st.tick && !pending.stick) pending.stick = c.dir;
        const d = pending.stick;
        if (d && d[0] * c.dir[0] + d[1] * c.dir[1] >= 0.98) return c;
      }
      const w = m.ctx.world, i = w.idx(me), f = w.f;
      if (st.stickActionAt === st.tick || f.castPhase[i] === 1 || f.castPhase[i] === 3 || (f.atkWind[i] >= 0 && !st.autoAtk)) return c;
    }
    if (st.pendingSpell && interruptsSpell.has(c.type)) st.pendingSpell = null;
    let did = null;
    switch (c.type) {
      case 'pan': camera.setFollowing(false); camera.pan(c.dx || 0, c.dz || 0); did = 'camera'; break;
      case 'zoom': camera.zoomBy(c.step || 0); did = 'zoom ' + camera.zoom; break;
      // Space (held or tapped) centres on the hero and the camera follows it again (Controls package).
      case 'center': if (c.on) camera.setFollowing(true); did = 'follow ' + !!c.on; break;
      case 'cameraLock': camera.toggleLock(); did = 'lock ' + camera.locked; break;
      case 'ranges': selection.setRanges(c.on); did = 'ranges ' + !!c.on; break;
      case 'select':
        // a left click on the own shop wagon opens the shop (playtest follow-up), and does not select it
        if (m && ownShopAt(c.target)) { st.overlay = 'shop'; did = 'shop true'; events.push({ tick: st.tick, type: 'shopOpen', src: 'world' }); break; }
        selection.select(c.target ?? -1); did = 'select'; break;
      // Pin the unit card (R4 P4E, M-INFO): Ctrl or Alt + left click on a unit; on the ground it unpins.
      case 'pin': {
        const t = simTarget(c.target);
        st.pinned = t >= 0 && st.pinned !== t ? t : -1;
        did = 'pin ' + st.pinned;
        break;
      }
      case 'scoreboard': st.scoreHeld = !!c.on; did = 'scoreboard ' + !!c.on; break;
      case 'shop': if (m) { st.overlay = st.overlay === 'shop' ? null : 'shop'; did = 'shop ' + (st.overlay === 'shop'); } break;
      // Cancel (Escape or right click over a pending aim, attack-move or learn mode) never pauses
      // (P3A, M-CANCEL): it closes an overlay or just drops the mode. Only 'pause' opens the menu.
      case 'cancel':
        if (st.mode === 'scene') { setScreen('title'); did = 'title'; }
        else if (m && st.overlay) { st.overlay = null; did = 'close'; }
        else { actions.disarm(); did = 'cancelled'; }
        break;
      case 'pause':
        if (st.mode === 'scene') { setScreen('title'); did = 'title'; }
        else if (m && st.overlay) { st.overlay = null; did = 'close'; }
        else if (m) { st.pendingPause = true; did = 'pause'; } // opened after this frame's UI (its Escape would resume it)
        break;
      // Ability icon on the HUD (P3A, PLAY-4): arm the aim; no-target abilities cast at once.
      case 'arm': {
        if (!m) break;
        const why = canCast(m.ctx, me, c.slot);
        if (why === 'rank' || why === 'cooldown' || why === 'mana' || why === 'disabled') { did = { unit: me, type: 'arm', slot: c.slot, ok: false, reason: why }; if (st.hud && st.hud.refuse(c.slot, why)) sound.ui('clink'); break; }
        const r = actions.arm(c.slot);
        if (r === 'none') { const [x, z] = playerXZ(); return command({ type: 'cast', slot: c.slot, x, z, target: null, src: c.src }); }
        did = r;
        break;
      }
      // Recall (P3A key B, P3F rules): the sim's recall order; the rules' order hook runs the channel.
      case 'recall':
        if (m) { did = { unit: me, type: 'recall' }; m.queue(did); }
        break;
      case 'tap': { // a touch tap on the world (Mobile package): attack a foe, else move there
        if (!m) break;
        const id = picker.unit(c.x, c.y);
        // a tap on the own shop wagon, or on its sign over it, opens the shop (playtest follow-up)
        if ((id != null && ownShopAt(id)) || onShopSign(c.x, c.y)) { st.overlay = 'shop'; did = 'shop true'; events.push({ tick: st.tick, type: 'shopOpen', src: 'world' }); break; }
        const rel = id != null ? orderRelation(id) : null;
        if (rel === 'enemy') { const t = simTarget(id); if (t >= 0) { did = { unit: me, type: 'attack', target: t }; m.queue(did); } }
        // a tap on the fountain also shows its card for a few seconds (playtest "make the fountain more obvious")
        if (id != null && st.mirror && FOUNTAIN_MODEL.test(st.mirror.f.model[id] || '')) st.tapCard = { id: simTarget(id), until: st.tick + TAP_CARD_TICKS };
        if (!did) {
          const [x, z] = picker.ground(c.x, c.y), sp = moveSpot(m, x, z);
          if (sp) { did = { unit: me, type: 'move', x: sp[0], z: sp[1] }; queueWalk(m, did); pulseAt(x, z, sp); } else did = noGo(me, 'move', x, z);
        }
        movedOnce(); camera.setFollowing(true);
        break;
      }
      case 'move': case 'attackMove':
        if (m) {
          // R6 P6B (problem 4): a click on a blocked spot or a building walks to the nearest spot the hero
          // can stand on within 4 tiles; with none, a "Can't go there" cue and no order.
          const sp = moveSpot(m, c.x, c.z);
          if (!sp) { did = noGo(me, c.type, c.x, c.z); break; }
          did = { unit: me, type: c.type, x: sp[0], z: sp[1] };
          if (c.queue) did.queue = true; // Shift: after the current order (P3A, M-QUEUE)
          queueWalk(m, did);
          if (c.src === 'mouse') pulseAt(c.x, c.z, sp); // where the hero will go (Controls package)
          movedOnce();
          if (c.src === 'touch' || c.src === 'pad') camera.setFollowing(true);
        }
        break;
      // The touch attack button (phone controls fix, 2026-12-14; before, its { auto } command had no target
      // and did nothing): a tap attack-moves toward the nearest seen foe within ATTACK_SEEK tiles (the sim's
      // attack-move then picks targets by the lane classes); a hold locks onto the nearest enemy hero.
      case 'attack': if (c.auto && c.target == null) { if (m) did = attackButton(m, me, !!c.hero); break; }
      // falls through
      case 'follow': {
        const t = simTarget(c.target);
        if (m && t >= 0) { did = { unit: me, type: c.type, target: t }; if (c.queue) did.queue = true; m.queue(did); }
        break;
      }
      case 'stop': case 'hold':
        if (m) { did = { unit: me, type: c.type }; m.queue(did); }
        break;
      case 'cast':
        // Retain one confirmed press just before recharge. Lock the sim id so a
        // recycled view slot can never redirect the cast. Shift queues stay explicit.
        if (m && !c.queue && canCast(m.ctx, me, c.slot) === 'cooldown') {
          const left = cooldownLeft(m.ctx, me, c.slot);
          if (left <= SPELL_BUFFER) {
            const cast = { ...c, simTarget: c.simTarget ?? simTarget(c.target) };
            delete cast.tick;
            st.pendingSpell = { cast, until: m.ctx.tick + SPELL_BUFFER };
            did = { unit: me, type: 'cast', slot: c.slot, buffered: true };
            break;
          }
        }
        // A touch tap on an ability (no drag) carries no point (R5 P5D fix): aim it here at the nearest seen
        // foe in reach (heroes first), or the most hurt ally hero for an ally spell. Before, a tap on a point
        // or unit spell sent a cast at no point, which did nothing.
        if (m && ((c.auto && !Number.isFinite(c.x)) || (c.dir && slotInfo(c.slot).target === 'unit')) && c.target == null && canCast(m.ctx, me, c.slot) === true) {
          const a = autoAim(m, me, c.slot, c.dir ? c : null);
          if (!a) { did = { unit: me, type: 'cast', slot: c.slot, ok: false, reason: 'No target near' }; events.push({ tick: st.tick, type: 'castFailed', slot: c.slot, reason: 'none-near', src: 'command' }); if (st.hud && st.hud.refuse(c.slot, 'No target near')) sound.ui('clink'); break; }
          c.x = a[0]; c.z = a[1]; c.simTarget = a[2];
        }
        if (m) {
          // rank, mana, cooldown and stun are checked before the order goes in (R1 CR-game 6); a refused
          // cast says why in `did` and in the app log ('castFailed'), and the sim's own castFailed is logged too
          let ok = canCast(m.ctx, me, c.slot);
          const target = c.simTarget ?? simTarget(c.target);
          if (ok === true && slotInfo(c.slot).target === 'unit') {
            const def = ABILITY_BY_ID[HEROES[m.player.heroId].slots[c.slot]];
            const w = m.ctx.world, j = w.idx(target), ally = /ally/.test(def.targetMask);
            if (target < 0 || !w.alive(target) || !targetable(m.ctx, w.idx(me), j) ||
                (w.f.team[j] === m.player.team) !== ally || (/hero/.test(def.targetMask) && !(w.f.mask[j] & MASK_HERO))) {
              ok = ally ? 'Choose an ally' : 'Choose an enemy';
            }
          }
          if (ok !== true) { did = { unit: me, type: 'cast', slot: c.slot, ok: false, reason: ok }; events.push({ tick: st.tick, type: 'castFailed', slot: c.slot, reason: ok, src: 'command' }); if (st.hud && st.hud.refuse(c.slot, ok)) sound.ui('clink'); }
          else { did = { unit: me, type: 'cast', slot: c.slot, x: c.x, z: c.z, target }; if (c.queue) did.queue = true; m.queue(did); }
        }
        break;
      case 'levelUp':
        if (m) { did = { learn: c.slot, ...m.rules.learn(me, c.slot) }; if (st.hud && st.hud.refresh) st.hud.refresh(); }
        break;
      // ITEMS (R7): an item use is checked like a cast (cooldown, stun, dead) and a refused use gets the same
      // line, slot flash and clink; a tap or a pad press (auto) aims for the player like a tapped ability.
      case 'item':
        if (m) did = useItem(m, me, c, simTarget);
        break;
      // A click on an item slot: a no-target item is used at once; one that aims arms like a skill icon.
      case 'itemClick': {
        if (!m) break;
        const n = c.slot | 0, it = itemIn(n), ai = it ? itemAimInfo(it.id) : null;
        if (!ai || ai.target === 'none') { did = useItem(m, me, { slot: n, auto: true }, simTarget); break; }
        const why = canCast(m.ctx, me, it.slot);
        if (why !== true) { did = refuseItem(me, n, why); break; }
        did = { item: n, arm: actions.arm(n) };
        break;
      }
      case 'itemInfo': st.itemTip = c.on ? c.slot | 0 : 0; did = 'itemInfo ' + st.itemTip; break;
      case 'holdFast':
        if (m) did = { holdFast: true, ...m.rules.holdFast(m.player.team) };
        break;
      case 'buy': if (m) did = { buy: c.item, ...m.rules.onBuy(me, c.item) }; break;
      case 'sell': if (m) did = { sell: c.slot, ...m.rules.onSell(me, c.slot) }; break;
      // R5 P5B waystone (D6): the shop's WAYSTONE button starts the 3 s channel at an own outer tower
      case 'waystone': if (m && m.rules.waystone) did = { waystone: true, ...m.rules.waystone(me) }; break;
      case 'autoLevel': if (m) { did = { autoLevel: m.rules.autoLearn(me) }; if (st.hud && st.hud.refresh) st.hud.refresh(); } break;
      // A look carries map tiles (x, z) from the HUD minimap, or (u, v) 0..1 over the touch minimap's rect
      // (phone controls fix, F2: the touch look was read as x, z = undefined, the camera centre became NaN and
      // every later frame threw in the audio listener).
      case 'look': {
        let x = c.x, z = c.z;
        if (!Number.isFinite(x) || !Number.isFinite(z)) [x, z] = lookPoint(c.u, c.v);
        if (Number.isFinite(x) && Number.isFinite(z)) { camera.setFollowing(false); camera.set(x, z); did = 'camera'; c.x = x; c.z = z; }
        break;
      }
      // A lantern flare (R5 P5D, M-PINGS): Alt + click, the touch hold wheel, or Alt + click on the minimap.
      // It goes on the team's signal bus; allied bots answer it (bots/signals.js), the flare shows from the
      // bus's 'ping' event (onMatchEvent).
      case 'ping':
        if (m && Number.isFinite(c.x) && Number.isFinite(c.z)) {
          const p = signalsOf(m.ctx).ping(m.player.team, c.kind || 'gather', Math.max(0, Math.min(CONFIG.map.w, c.x)), Math.max(0, Math.min(CONFIG.map.h, c.z)), me);
          did = p ? { ping: p.type, x: p.x, z: p.z, seq: p.seq } : { ping: c.kind, ok: false, reason: 'too fast' };
          if (!p && st.hud) sound.ui('clink');
        }
        break;
      case 'bag': if (st.tl) { st.tl.itemsOpen = !st.tl.itemsOpen; did = 'bag ' + st.tl.itemsOpen; } break;
      default: break;
    }
    if (did && did.ok !== false && (c.type === 'cast' || c.type === 'attack' || c.type === 'item')) st.stickActionAt = st.tick;
    if (m && (c.type === 'buy' || c.type === 'sell')) st.hud?.refresh();
    c.did = did;
    commands.push(c);
    events.push({ tick: st.tick, type: 'command', command: c });
    return c;
  }

  // Auto aim for a tapped ability (touch, R5 P5D): -> [x, z, sim target id] or null when nothing is in reach.
  // A unit or point spell takes the nearest enemy the team sees within its range + AUTO_REACH tiles (a hero
  // counts AUTO_HERO tiles nearer); an ally spell the most hurt allied hero in reach (the hero itself if none);
  // a no-target spell casts on the hero.
  const AUTO_REACH = 3, AUTO_HERO = 6;
  function autoAim(m, me, slot, aim = null) {
    const id = HEROES[m.player.heroId].slots[slot];
    return autoAimFor(m, me, ABILITY_BY_ID[id] || {}, slotInfo(slot), aim);
  }
  // def: the ability def (targetMask), ai: its abilityInfo (or item-help itemAimInfo).
  function autoAimFor(m, me, def, ai, aim = null) {
    const w = m.ctx.world, f = w.f, pi = w.idx(me), x0 = f.x[pi], z0 = f.z[pi], team = m.player.team;
    if (ai.target === 'none' || !ai.target) return [x0, z0, -1];
    const range = (ai.range || 4) + AUTO_REACH, ally = /ally/.test(def.targetMask || '');
    let best = -1, bs = Infinity;
    for (let n = 0; n < w.count; n++) {
      const j = w.idx(w.live[n]);
      if (!(f.mask[j] & 2) || !targetable(m.ctx, pi, j)) continue;
      const hero = !!(f.mask[j] & MASK_HERO);
      if (ally) {
        if (f.team[j] !== team || !hero) continue;
        const d = Math.hypot(f.x[j] - x0, f.z[j] - z0);
        if (d > range) continue;
        const sc = aim ? Math.hypot(f.x[j] - aim.x, f.z[j] - aim.z) : f.hp[j] / (f.hpMax[j] || 1) + (j === pi ? 0.05 : 0);
        if (sc < bs) { bs = sc; best = j; }
      } else {
        if (f.team[j] === team || (f.mask[j] & MASK_STRUCT)) continue;
        if (st.mirror && st.mirror.f.seen[j] !== 1) continue;
        if (/hero/.test(def.targetMask || '') && !hero) continue;
        const d = Math.hypot(f.x[j] - x0, f.z[j] - z0);
        if (d > range) continue;
        const sc = aim ? Math.hypot(f.x[j] - aim.x, f.z[j] - aim.z) : d - (hero ? AUTO_HERO : 0);
        if (sc < bs) { bs = sc; best = j; }
      }
    }
    if (best < 0) return ally ? [x0, z0, me] : null;
    let x = f.x[best], z = f.z[best];
    if (ai.target !== 'unit') { const dx = x - x0, dz = z - z0, d = Math.hypot(dx, dz), r = ai.range || d; if (d > r && d > 0) { x = x0 + dx / d * r; z = z0 + dz / d * r; } }
    return [x, z, ai.target === 'unit' ? w.id(best) : -1];
  }

  // ---------- auto attack and the touch attack button (phone controls fix, 2026-12-14) ----------
  // Setting 'autoAttack': 'auto' (default) is on with touch controls on a touch device, off with a mouse; 'on' / 'off' for both.
  // A bot-played hero (?bot) is left to its bot.
  const ATTACK_SEEK = 12; // tiles: how far the attack button looks for a foe
  function autoAttackOn() {
    const v = settings.get('autoAttack');
    if (st.match && st.match.playerBot) return false;
    return v === 'on' || (v !== 'off' && !!st.touch && touchDevice());
  }
  // 'auto' follows the input device, not the window size: a mouse in a short desktop window keeps the
  // desktop rule (no auto attack). Before any pointer, a coarse primary pointer (a phone or tablet) counts.
  const coarse = typeof matchMedia === 'function' ? matchMedia('(pointer: coarse)') : null;
  function touchDevice() {
    if (input.lastPointer) return input.lastPointer === 'touch';
    return !!(coarse && coarse.matches);
  }
  const seenBy = (j) => !!(st.mirror && st.mirror.f.seen[j] === 1);
  const autoOpts = { seen: seenBy, tick: 0 };
  // Each sim tick before the step: an idle hero (no order: after a move, the stick let go or a stop) picks the
  // nearest foe in its attack reach (auto-attack.js: hero hitting it, creeps, heroes, buildings; never by
  // itself under an enemy tower) and attacks it; the target drops when it leaves the leash, so the hero does
  // not chase by itself. The player's own orders take over at once.
  function autoAttackStep(m) {
    const w = m.ctx.world, f = w.f, me = m.player.id;
    const a = st.autoAtk;
    if (!autoAttackOn() || !w.alive(me) || f.dead[w.idx(me)]) { st.autoAtk = null; return; }
    // The sim still shows last tick's order until m.step drains the command queue.
    // Neither acquisition nor a leash stop may replace the player's next order.
    for (const order of m.ctx.commands) {
      if (order.unit === me) { st.autoAtk = null; return; }
    }
    // A Waystone or Recall can be channeling even while the sim reports ORDER.none.
    if (m.rules.recallLeft(me) > 0 || m.rules.waystoneLeft(me) > 0) { st.autoAtk = null; return; }
    const i = w.idx(me);
    autoOpts.tick = m.ctx.tick;
    if (a) {
      if (f.order[i] !== ORDER.attack || f.ordTarget[i] !== a.target) { if (st.tick > a.tick + 1) st.autoAtk = null; else return; }
      else {
        if (shouldDrop(w, i, a.target, a.at, autoOpts)) { m.queue({ unit: me, type: 'stop' }); st.autoAtk = null; events.push({ tick: st.tick, type: 'autoAttack', state: 'drop', target: a.target }); }
        return;
      }
    }
    if (f.order[i] !== ORDER.none || f.castPhase[i] !== 0 || f.atkWind[i] >= 0 || (st.tick % 3) !== 0) return;
    const t = pickAutoTarget(w, i, autoOpts);
    if (t < 0) return;
    m.queue({ unit: me, type: 'attack', target: t });
    st.autoAtk = { target: t, at: [f.x[i], f.z[i]], tick: st.tick };
    events.push({ tick: st.tick, type: 'autoAttack', state: 'start', target: t });
  }
  function attackButton(m, me, heroLock) {
    const w = m.ctx.world;
    if (!w.alive(me)) return null;
    const i = w.idx(me);
    // Only a successful order supersedes auto attack. A failed lock must leave the leash intact.
    const t = nearestEnemy(w, i, ATTACK_SEEK, { seen: seenBy, heroes: heroLock });
    if (t < 0) {
      events.push({ tick: st.tick, type: 'castFailed', reason: 'none-near', src: 'attack' });
      if (st.hud && st.hud.refuse(null, 'No target near')) sound.ui('clink');
      return { unit: me, type: 'attack', ok: false, reason: 'No target near' };
    }
    const f = w.f, j = w.idx(t);
    if (heroLock) { const o = { unit: me, type: 'attack', target: t, lock: true }; m.queue(o); return o; }
    const o = { unit: me, type: 'attackMove', x: f.x[j], z: f.z[j], toward: t };
    m.queue(o); movedOnce();
    return o;
  }
  // A touch minimap point (u, v of its rect) -> map tiles, through the map square drawn this frame.
  function lookPoint(u, v) {
    if (!Number.isFinite(u) || !Number.isFinite(v)) return [NaN, NaN];
    const r = st.tl && st.tl.minimap;
    const p = r ? minimapAt(r.x + u * r.w, r.y + v * r.h) : null;
    return p || [Math.max(0, Math.min(1, u)) * CONFIG.map.w, Math.max(0, Math.min(1, v)) * CONFIG.map.h];
  }
  // A level-up button shows while the ability has a free point (the HUD model's canLevel), in a match.
  const SLOT_INDEX = { Q: 0, W: 1, E: 2, R: 3 };
  function canLevelSlot(slot) {
    if (!st.match || flow.screen !== 'match' || st.overlay) return false;
    const vm = st.hud && st.hud.m, a = vm && vm.player && vm.player.abilities ? vm.player.abilities[SLOT_INDEX[slot]] : null;
    return !!(a && a.canLevel);
  }

  // ---------- items (ITEMS, R7) ----------
  // Use the item in slot c.slot (1..6). A refused use (empty, passive, cooldown, stunned, dead, nothing to aim
  // at) says why on the HUD with the slot flash and the clink, like a refused cast. c.auto (a touch tap or a
  // pad press) aims for the player: a no-target item on the hero; an ally item at the most hurt allied hero
  // in reach (the hero itself if none); a point item by the hero (a blink goes forward, where the hero faces).
  function refuseItem(me, n, why, seconds) {
    events.push({ tick: st.tick, type: 'itemFailed', slot: n, reason: why });
    if (st.hud && st.hud.refuse(null, why, { item: n, seconds })) sound.ui('clink');
    return { unit: me, type: 'item', item: n, ok: false, reason: why };
  }
  function useItem(m, me, c, simTarget) {
    const n = c.slot | 0, info = m.rules.heroInfo(me), x = info.items[n - 1];
    // A quick cast can consume the last charge before this frame draws.
    // Preserve only the preview while its key is down. Orders still use
    // the live bag, including any new item in the same slot.
    if (c.src === 'key') {
      st.heldItemSlot = 'item' + n;
      st.heldItemInfo = x ? itemAimInfo(x.id) : null;
    }
    if (!x) return refuseItem(me, n, 'empty');
    const def = itemActive(x.id), ai = itemAimInfo(x.id);
    if (!def || !ai || x.slot < 0) return refuseItem(me, n, 'itemPassive');
    const why = canCast(m.ctx, me, x.slot);
    if (why !== true) return refuseItem(me, n, why, x.cd);
    const w = m.ctx.world, f = w.f, pi = w.idx(me);
    let px = c.x, pz = c.z, target = simTarget(c.target);
    if (ai.target === 'none') { px = f.x[pi]; pz = f.z[pi]; target = -1; } else if (ai.target === 'unit') {
      // an ally item: the ally hero under the cursor, else the most hurt one in reach (or the hero itself)
      const ok = target >= 0 && w.alive(target) && targetable(m.ctx, pi, w.idx(target)) && f.team[w.idx(target)] === m.player.team && (f.mask[w.idx(target)] & MASK_HERO);
      if (!ok) { const a = autoAimFor(m, me, def, ai); target = a ? a[2] : me; }
      const t = w.idx(target); px = f.x[t]; pz = f.z[t];
    } else if (c.auto || !Number.isFinite(px)) {
      // a point item from a tap or the pad: by the hero; a blink forward where the hero faces
      const blink = (def.effects || []).some((e) => e.op === 'blink');
      const d = blink ? ai.range || 4 : 0, yaw = f.yaw[pi]; // yaw = atan2(dx, dz) (engine/sim/move.js)
      px = f.x[pi] + Math.sin(yaw) * d; pz = f.z[pi] + Math.cos(yaw) * d; target = -1;
    }
    const order = m.rules.itemCommand(me, n - 1, { x: px, z: pz, target });
    if (!order) return refuseItem(me, n, 'empty');
    m.queue(order);
    if (st.itemHint && st.itemHint.slot === n) st.itemHint.used = true; // the hint goes once the item is used
    return order;
  }
  // The live keys of the six item slots ('1'..'6' unless remapped), read from the key map now and then.
  const ITEM_KEYS = ['1', '2', '3', '4', '5', '6'];
  let itemKeysAt = -1;
  function itemKeys() {
    if (st.tick - itemKeysAt < 60 && itemKeysAt >= 0) return ITEM_KEYS;
    itemKeysAt = st.tick;
    const km = actions.keymap;
    for (let k = 0; k < 6; k++) ITEM_KEYS[k] = keyName(((km && km['item' + (k + 1)]) || [])[0]) || String(k + 1);
    return ITEM_KEYS;
  }
  // The one-time item hint: the first usable item the player buys (or, with none bought, the starting
  // draught once the move hint is gone) gets a short line that points at its slot. Seen once, never again
  // (localStorage ITEM_HINT_KEY); a tap or click on it, a use of the item or ITEM_HINT_SECONDS end it.
  const itemHintOnce = createItemHint(typeof localStorage !== 'undefined' ? localStorage : null);
  function offerItemHint(id) {
    if (!st.match || st.practice || st.itemHint) return;
    const info = st.match.rules.heroInfo(st.match.player.id);
    const k = info.items.findIndex((x) => x && x.id === id);
    const h = itemHintOnce.offer(id, k + 1);
    if (h) { st.itemHint = h; events.push({ tick: st.tick, type: 'itemHint', item: id, slot: h.slot }); }
  }
  const HINT_R = { x: 0, y: 0, w: 0, h: 0 };
  function drawItemHint(L, dt, out, vm) {
    // with no item bought yet: the starting draught, once the move hint has gone and 8 s have passed
    if (!st.itemHint && !st.hint && !st.practice && !vm.player.fighting && st.match && st.match.time() > 8 && !itemHintOnce.seen()) {
      const it = (vm.player.items || []).find((x) => x && x.active);
      if (it) offerItemHint(it.id);
    }
    const h = st.itemHint;
    st.itemHintRect = null;
    if (!h) return;
    h.t += dt;
    if (h.used || h.t > ITEM_HINT_SECONDS) { st.itemHint = null; return; }
    // Combat and the more urgent retreat cue have priority over learning the bag.
    if (st.touch && (vm.player.fighting || st.lowHint || st.hint || st.tc?.aiming || st.itemTip)) return;
    const touch = !!out.touch, tl = out.tl;
    const folded = touch && tl && tl.itemsFolded && !tl.itemsOpen;
    const text = itemHintText(h.name, h.slot, h.id, { touch, key: itemKeys()[h.slot - 1], folded });
    // the slot it points at (the bag while the items are folded away)
    let r = out.itemRects[h.slot - 1];
    if (folded && tl.bag) r = uiRectOf(L, tl.bag);
    if (!r || !r.w) return;
    const S = L.safe, maxW = Math.min(S.w - 8, 170);
    const lines = wrap(ui, text, maxW - 12);
    let w = 0;
    for (const l of lines) w = Math.max(w, ui.fonts.word.measure(l).w);
    const pw = w + 12, minH = touch ? L.uiLen(44) : 0, ph = Math.max(lines.length * 10 + 7, minH);
    // landscape phones: left of the item block; elsewhere above the slot, over the toast row and the status lines
    const side = touch && L.name !== 'portrait-phone';
    let x, y;
    if (side) {
      // left of the whole item block (it is 3 x 2), level with the slot
      let left = r.x;
      for (const q of out.itemRects) if (q.w && q.x < left) left = q.x;
      x = left - 6 - pw; y = r.y + ((r.h - ph) >> 1);
    } else {
      x = r.x + (r.w >> 1) - (pw >> 1);
      const toast = hudLayout(L, layOpts(st.touch)).ui.toast; // the row exists even with no toast showing
      y = Math.min(r.y, touch && toast ? toast.y : r.y) - 6 - ph - (touch ? 0 : 26);
    }
    x = Math.max(S.x + 2, Math.min(x, S.x + S.w - 2 - pw)); y = Math.max(S.y + 2, Math.min(y, S.y + S.h - 2 - ph));
    // off the fixed HUD and the status chips (playtest: the hint sat on BLIND/EMBER on 390x844, and under the
    // ally heads on 844x390)
    y = offHud(L, x, y, pw, ph, out.statusRect); x = DODGE.x;
    y = dodgeSelf(L, x, y, pw, ph, false, 1); x = DODGE.x; // off the player's own hero and its name (playtest: heroes)
    // the whole hint is a button: a tap or click closes it
    if (ui.button('hint:item', x, y, pw, ph, null, { style: 'plain' })) { st.itemHint = null; return; }
    const hr = st.itemHintRect = HINT_R; hr.x = x; hr.y = y; hr.w = pw; hr.h = ph;
    ui.panel(x, y, pw, ph, { style: 'plain', id: 'hint:item:panel' });
    const ty = y + ((ph - lines.length * 10) >> 1) + 1;
    for (let i = 0; i < lines.length; i++) ui.label(lines[i], x + (pw >> 1), ty + i * 10, { align: 'center', color: i ? 'text' : 'gold', id: 'hint:item:line:' + i });
    // a gold pointer to the slot, and a gold frame round it
    const tx = side ? x + pw + 1 : Math.max(x + 3, Math.min(r.x + (r.w >> 1), x + pw - 4)), tyy = side ? Math.max(y + 3, Math.min(r.y + (r.h >> 1), y + ph - 4)) : y + ph;
    for (let k = 0; k < 4; k++) {
      if (side) ui.rect(tx + k, tyy - 3 + k, 1, 7 - 2 * k, 'gold');
      else ui.rect(tx - 3 + k, tyy + k, 7 - 2 * k, 1, 'gold');
    }
    const pulse = ((st.fxTime || 0) * 2) % 1 < 0.5;
    if (pulse) { ui.rect(r.x - 2, r.y - 2, r.w + 4, 1, 'gold'); ui.rect(r.x - 2, r.y + r.h + 1, r.w + 4, 1, 'gold'); ui.rect(r.x - 2, r.y - 1, 1, r.h + 2, 'gold'); ui.rect(r.x + r.w + 1, r.y - 1, 1, r.h + 2, 'gold'); }
  }

  // ---------- UI ----------
  // HUD layout options: the head rows are as wide as the match's teams (hud.js drawHud uses the same
  // counts), so main.js, the touch controls and the HUD share one layout object.
  const LAY_T = { touch: true, allies: undefined, enemies: undefined }, LAY_D = { touch: false, allies: undefined, enemies: undefined };
  function layOpts(touch) { const o = touch ? LAY_T : LAY_D; o.allies = st.heads ? st.heads[0] : undefined; o.enemies = st.heads ? st.heads[1] : undefined; return o; }
  function relayout() {
    st.layout = computeLayout({ w: canvas.clientWidth, h: canvas.clientHeight, dpr: dpr(), safe: readSafeArea(), scale: renderer.size.base, touch: coarse?.matches });
    st.tl = hudLayout(st.layout, layOpts(true)).tl;
    if (st.tc) st.tc.setLayout(st.tl);
    else st.tc = createTouchControls(st.tl, { hero: () => playerXZ(), abilityInfo: slotInfo, mouse: false, blocked: (x, y) => overHud(x, y), canLevel: canLevelSlot,
      canLearn: (slot) => canLevelSlot(slot) && st.hud.m.player.abilities[SLOT_INDEX[slot]].rank === 0 });
    st.touch = st.layout.name !== 'desktop';
    heroPhone = st.layout.name !== 'desktop';
    fitCamera();
  }
  // Phones (Mobile package): the tile size and where the hero sits. The view shows at least as many
  // tiles per screen height as 1280x720 does (240 rows at 14 px a tile) in landscape, and at least
  // 15 tiles across in portrait; 9 to 14 px a tile. The followed hero sits in the middle of the part
  // of the screen the HUD leaves clear, and the clamp keeps that part inside the map.
  const DESK_TILES = 240 / CONFIG.zoomPxPerTile[1];
  function fitCamera() {
    const L = st.layout;
    if (!L || !st.touch) { camera.setFit(null); return; }
    const H = hudLayout(L, layOpts(true)), c = H.clear, sz = renderer.size;
    // in base texels (the game camera's unit; size.js detail)
    const vw = sz.view[0] / sz.detail, vh = sz.view[1] / sz.detail, S = sz.scale * sz.detail;
    const want = L.name === 'portrait-phone' ? vw / 19 : vh / DESK_TILES;
    const ppt = Math.max(7, Math.min(11, Math.floor(want + 1e-9)));
    if (!c) { camera.setFit({ ppt }); return; }
    const k = L.k / S; // texels per UI px
    const y0 = vh - sz.device[1] / S; // the view's top rows above the canvas (under 1 texel)
    const cl = c.x * k, ct = c.y * k + y0, cr = (c.x + c.w) * k, cb = (c.y + c.h) * k + y0;
    camera.setFit({ ppt, pad: [cl, ct, Math.max(0, vw - cr), Math.max(0, vh - cb)], focus: [(cl + cr) / 2 - vw / 2, (ct + cb) / 2 - vh / 2] });
  }
  // Hint and tap pulse (Mobile and Controls packages).
  const HINT_KEY = 'hollow-crown:hint-move';
  function hintSeen() { try { return typeof localStorage !== 'undefined' && localStorage.getItem(HINT_KEY) === '1'; } catch { return false; } }
  function movedOnce() {
    if (!st.hint || st.hint.moved >= 0) return;
    st.hint.moved = st.hint.t;
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(HINT_KEY, '1'); } catch { /* private mode */ }
  }
  const PULSE_S = 0.6;
  function startPulse(x, z) { st.pulse = { x, z, t: 0 }; }
  // R6 P6B: the pulse stays on the clicked point when the stand spot is under a tile from it (a click by a
  // prop edge); a click on a building or a cliff shows the pulse where the hero will stand.
  function pulseAt(x, z, sp) { if (Math.hypot(sp[0] - x, sp[1] - z) < 1) startPulse(x, z); else startPulse(sp[0], sp[1]); }
  // R6 P6B (problem 4): the spot a move order goes to (engine/nav/stand.js), or null for "Can't go there".
  const BODIES = [];
  function moveSpot(m, x, z) {
    const ctx = m.ctx, grid = ctx.nav;
    if (!grid || !grid.component) return [x, z];
    const f = ctx.world.f, i = m.player.id & 4095;
    return standSpot(grid, x, z, f.radius[i] || 0.5, { maxR: 4, from: [f.x[i], f.z[i]], bodies: structureBodies(ctx.world, MASK_STRUCT, BODIES) });
  }
  // The order, or (past a building) the corner points round it first and the order last, queued: the
  // sim's paths do not know the buildings (engine/nav/stand.js routeAround).
  function queueWalk(m, did) {
    const ctx = m.ctx, grid = ctx.nav, f = ctx.world.f, i = m.player.id & 4095;
    const route = grid && grid.component && !did.queue ? routeAround(grid, [f.x[i], f.z[i]], [did.x, did.z], f.radius[i] || 0.5, BODIES) : null;
    if (!route || route.length < 2) { m.queue(did); return; }
    for (let k = 0; k + 1 < route.length; k++) m.queue({ unit: did.unit, type: did.type, x: route[k][0], z: route[k][1], queue: k > 0 });
    m.queue({ ...did, queue: true });
  }
  const NOGO_S = 1.4; // the cue shows at least 1 s
  const FOUNTAIN_MODEL = /^fountain-/, TAP_CARD_TICKS = 4 * TPS;
  const SHOP_MODEL = /^shop-/;
  // Is the css point x, y on the shop sign drawn last frame (touch: the sign is a label, so a tap there reaches the world)?
  function onShopSign(x, y) {
    const r = st.shopSign, L = st.layout;
    if (!r || !r.w || !L) return false;
    const c = L.cssRect(r);
    return x >= c.x - 4 && y >= c.y - 4 && x < c.x + c.w + 4 && y < c.y + c.h + 4;
  }
  // Is view index i the player's own shop wagon (in a match)?
  function ownShopAt(i) {
    if (!st.match || i == null || i < 0 || viewWorld() !== st.mirror) return false;
    const mf = st.mirror.f;
    return !!mf.alive[i] && SHOP_MODEL.test(mf.model[i] || '') && mf.team[i] === st.match.player.team;
  }
  function noGo(me, type, x, z) {
    st.noGo = { x, z, t: 0 };
    if (sound) sound.ui('clink');
    events.push({ tick: st.tick, type: 'moveRefused', x, z });
    return { unit: me, type, x, z, ok: false, reason: 'blocked' };
  }
  const noGoRing = { shape: 'ring', x: 0, z: 0, r: 0.6, color: hex('#e2533b'), alpha: 1 };
  function drawNoGo(L, dt) {
    const g = st.noGo;
    if (!g || !st.match) return;
    g.t += dt;
    if (g.t >= NOGO_S) { st.noGo = null; return; }
    noGoRing.x = g.x; noGoRing.z = g.z; noGoRing.alpha = 1 - 0.5 * (g.t / NOGO_S);
    decals.push(noGoRing);
    const H = hudLayout(L, layOpts(st.touch));
    const area = H.clear || { x: L.safe.x, y: L.safe.y + Math.floor(L.safe.h * 0.22), w: L.safe.w, h: L.safe.h };
    const text = "Can't go there", tw = ui.fonts.word.measure(text).w, pw = tw + 12, ph = 18;
    const x = area.x + Math.floor((area.w - pw) / 2), y = area.y + Math.floor(area.h * 0.55);
    ui.panel(x, y, pw, ph, { style: 'plain', id: 'nogo' });
    ui.label(text, x + Math.floor(pw / 2), y + 5, { align: 'center', color: 'gold', id: 'nogo:text' });
  }
  const pulseRing = { shape: 'ring', x: 0, z: 0, r: 0, color: null, alpha: 1 };
  const pulseInk = { shape: 'ring', x: 0, z: 0, r: 0, color: hex('#0b0e24'), alpha: 1 };
  function drawPulse(dt) {
    const p = st.pulse;
    if (!p || !st.match) return;
    p.t += dt;
    if (p.t >= PULSE_S) { st.pulse = null; return; }
    const k = p.t / PULSE_S, r = 0.3 + 0.7 * k;
    pulseRing.x = pulseInk.x = p.x; pulseRing.z = pulseInk.z = p.z;
    pulseRing.r = r; pulseInk.r = r + 0.14;
    pulseRing.color = MARK_COLOR[st.match.player.team] || MARK_COLOR[0];
    decals.push(pulseInk, pulseRing);
  }
  const HINT_MOVE_R = { x: 0, y: 0, w: 0, h: 0 }, CARD_O = { x: 0, y: 0, pinned: false, avoid: null }; // the move hint this frame, for the card
  const HINT_TOUCH = ['Drag anywhere to move', 'Tap a foe to attack'];
  // with Auto attack on (the phone default) the hero hits foes in reach by itself
  const HINT_AUTO = ['Drag anywhere to move', 'Auto attack in range'];
  const HINT_MOUSE = ['Click the ground to move', 'Q W E R cast', 'Space centers the camera'];
  const HINT_LAST = 25, HINT_AFTER = 3; // seconds shown at most; seconds after the first move
  function drawHint(L, dt) {
    const h = st.hint;
    if (!h) return;
    // R6 P6B (R5 problem 7): the guided practice teaches moving itself; its panel and this hint never show together
    if (st.practice) { st.hint = null; return; }
    h.t += dt;
    if (h.t > (st.touch ? 12 : HINT_LAST) || (h.moved >= 0 && h.t - h.moved > (st.touch ? 1 : HINT_AFTER))) { st.hint = null; return; }
    const H = hudLayout(L, layOpts(st.touch));
    const area = H.clear || { x: L.safe.x, y: L.safe.y + Math.floor(L.safe.h * 0.22), w: L.safe.w, h: L.safe.h };
    // On touch the clear part can be a narrow strip (568 x 320: one word a line, over the hero). There the hint
    // tries a few wrap widths, each from the top of the clear part and from the safe area's lower left corner,
    // moved off the HUD and the touch controls (the level-up + included; critic: it hid + W and + E) and then
    // off the own hero. The first clear of both wins; else the first clear of the HUD and the controls.
    const Sa = L.safe, texts = st.touch ? (autoAttackOn() ? HINT_AUTO : HINT_TOUCH) : HINT_MOUSE;
    const widths = st.touch ? [Math.min(200, Math.max(area.w - 8, Sa.w - 16)), 150, 110, 90] : [Math.min(area.w - 8, 200)];
    let lines = null, pw = 0, ph = 0, x = 0, y = 0, grade = -1;
    for (let n = 0; n < widths.length && grade < 2; n++) {
      const ls = [];
      for (const t of texts) for (const l of wrap(ui, t, widths[n] - 12)) ls.push(l);
      let w = 0;
      for (const l of ls) w = Math.max(w, ui.fonts.word.measure(l).w);
      const bw = w + 12, bh = ls.length * 10 + 8;
      const starts = [[Math.max(Sa.x + 2, Math.min(area.x + Math.floor((area.w - bw) / 2), Sa.x + Sa.w - 2 - bw)), area.y + 4]];
      if (st.touch) starts.push([Sa.x + 2, Sa.y + Sa.h - 2 - bh]);
      for (const [sx, sy] of starts) {
        let x0 = sx, y0 = sy;
        // off the fixed HUD first (integration review: on 390x844 the ally heads cut "TAP THE GROUND TO MOV",
        // on 844x390 the box hid the SLOW chip), then off the player's own hero
        y0 = offHud(L, x0, y0, bw, bh, null); x0 = DODGE.x;
        const yy = dodgeSelf(L, x0, y0, bw, bh, true, 0), xx = DODGE.x;
        let g = 1;
        for (let j = 0; g && j < staticN; j++) if (hitsR(xx, yy, bw, bh, STATIC_R[j])) g = 0;
        if (g && !(selfZoneOn && hitsR(xx, yy, bw, bh, SELF_ZONE))) g = 2;
        if (!st.touch) g = 2;
        if (g > grade) { grade = g; lines = ls; pw = bw; ph = bh; x = xx; y = yy; }
        if (grade === 2) break;
      }
    }
    LASTX[0] = x; LASTY[0] = y;
    HINT_MOVE_R.x = x; HINT_MOVE_R.y = y; HINT_MOVE_R.w = pw; HINT_MOVE_R.h = ph;
    notePassing(x, y, pw, ph);
    ui.panel(x, y, pw, ph, { style: 'plain', id: 'hint:move' });
    for (let i = 0; i < lines.length; i++) ui.label(lines[i], x + Math.floor(pw / 2), y + 5 + i * 10, { align: 'center', color: i ? 'text' : 'gold', id: 'hint:line:' + i });
  }
  // Low health (playtest "make the fountain of health more obvious"): once a match, when the player's hero is under
  // LOW_HP of its HP, out of a fight (no HP lost for LOW_CALM s, no seen enemy hero within LOW_FOE tiles), alive,
  // not recalling and away from its fountain's pool, a short hint says where to heal, with the live recall key,
  // and a gold arrow at the screen edge points to the fountain while it is off screen. Not in the practice
  // match (its guide has its own low-health tip).
  const LOW_HP = 0.3, LOW_CALM = 3, LOW_FOE = 9, LOW_SHOW = 7;
  const LOW_DESK = ['Low health: go to the fountain', 'or press {k} to recall.'], LOW_TOUCH = ['Low health: go to the fountain', 'or tap RECALL.'];
  const lowWatch = { hp: 0, calm: 0 };
  function watchLowHealth(dt) {
    const m = st.match;
    if (!m || st.practice || st.lowSeen || !st.fountains || flow.screen !== 'match') return;
    const w = m.ctx.world, f = w.f, me = m.player.id, i = me & 4095;
    if (!w.alive(me) || f.dead[i]) { lowWatch.hp = 0; lowWatch.calm = 0; return; }
    const hp = f.hp[i];
    if (hp < lowWatch.hp - 0.5) lowWatch.calm = 0; else lowWatch.calm += dt;
    lowWatch.hp = hp;
    if (hp >= f.hpMax[i] * LOW_HP || lowWatch.calm < LOW_CALM) return;
    const F = st.fountains[m.player.team], R = ECONOMY.fountain.healRadius;
    if (!F || Math.hypot(f.x[i] - F[0], f.z[i] - F[1]) <= R) return;
    if (st.hud && st.hud.m && st.hud.m.player && st.hud.m.player.recall > 0) return;
    const mf = st.mirror && st.mirror.f;
    if (mf) for (let k = 0; k < st.mirror.count; k++) {
      if (!mf.alive[k] || mf.seen[k] !== 1 || mf.kind[k] !== 'hero' || mf.team[k] === m.player.team) continue;
      if (Math.hypot(mf.x[k] - f.x[i], mf.z[k] - f.z[i]) < LOW_FOE) return;
    }
    st.lowSeen = true;
    st.lowHint = { t: 0 };
    events.push({ tick: st.tick, type: 'lowHealthHint', hp: hp / f.hpMax[i] });
  }
  const LOW_UI = [0, 0];
  function fountainUi(L, x, z, up = 0) {
    const sz = renderer.size;
    if (!sz) return null;
    const s = pixelCam.worldToScreen(x, heightAt(x, z) + up, z), mg = (sz.low[0] - sz.view[0]) / 2;
    const k = sz.device[0] / Math.max(1, sz.css[0]);
    const dx = (s[0] + mg - 1) * sz.scale, dy = (s[1] + mg - 1 - sz.view[1]) * sz.scale + sz.device[1];
    const u = L.toUi(dx / k, dy / k);
    LOW_UI[0] = u[0]; LOW_UI[1] = u[1];
    return LOW_UI;
  }
  function drawLowHint(L, dt) {
    const h = st.lowHint;
    st.lowHintRect = null;
    if (!h || !st.match) return;
    h.t += dt;
    const me = st.match.player.id, F = st.fountains && st.fountains[st.match.player.team];
    const f = st.match.ctx.world.f, i = me & 4095;
    const home = F && Math.hypot(f.x[i] - F[0], f.z[i] - F[1]) <= ECONOMY.fountain.healRadius;
    if (h.t > LOW_SHOW || home || f.dead[i]) { st.lowHint = null; return; }
    const H = hudLayout(L, layOpts(st.touch));
    const area = H.clear || { x: L.safe.x, y: L.safe.y + Math.floor(L.safe.h * 0.22), w: L.safe.w, h: L.safe.h };
    const key = keyName(((actions.keymap && actions.keymap.recall) || [])[0]) || 'B';
    const maxW = Math.min(area.w - 8, 220);
    const lines = [];
    for (const t of st.touch ? LOW_TOUCH : LOW_DESK) for (const l of wrap(ui, t.replace('{k}', key), maxW - 12)) lines.push(l);
    let w = 0;
    for (const l of lines) w = Math.max(w, ui.fonts.word.measure(l).w);
    const pw = w + 12, ph = Math.max(lines.length * 10 + 8, st.touch ? L.uiLen(44) : 0);
    const y = dodgeSelf(L, area.x + Math.floor((area.w - pw) / 2), area.y + Math.floor(area.h * 0.18), pw, ph, false, 4), x = DODGE.x;
    // the whole hint is a button: a tap or click closes it
    if (ui.button('hint:low', x, y, pw, ph, null, { style: 'plain' })) { st.lowHint = null; return; }
    ui.panel(x, y, pw, ph, { style: 'plain', id: 'hint:low:panel' });
    const ty = y + ((ph - lines.length * 10) >> 1) + 1;
    for (let k = 0; k < lines.length; k++) ui.label(lines[k], x + (pw >> 1), ty + k * 10, { align: 'center', color: k ? 'text' : 'gold', id: 'hint:low:line:' + k });
    const r = st.lowHintRect = LOW_R; r.x = x; r.y = y; r.w = pw; r.h = ph;
    // the arrow to the fountain, at the screen edge while the fountain is off screen
    st.lowArrow = null;
    const P = F && fountainUi(L, F[0], F[1]);
    if (!P) return;
    const S = L.safe, mg = 16;
    const x0 = S.x + mg, y0 = S.y + mg, x1 = S.x + S.w - mg, y1 = S.y + S.h - mg;
    if (P[0] >= x0 && P[0] <= x1 && P[1] >= y0 && P[1] <= y1) return;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let ddx = P[0] - cx, ddy = P[1] - cy;
    const len = Math.hypot(ddx, ddy) || 1; ddx /= len; ddy /= len;
    const tt = Math.min(Math.abs(ddx) > 1e-6 ? (ddx > 0 ? x1 - cx : x0 - cx) / ddx : 1e9, Math.abs(ddy) > 1e-6 ? (ddy > 0 ? y1 - cy : y0 - cy) / ddy : 1e9);
    let ax = Math.round(cx + ddx * tt), ay = Math.round(cy + ddy * tt);
    // Off the HUD blocks, the hint panels and the card (critic: on the 844x390 phone the arrow sat under the
    // item hint): slide it along its screen edge to the nearest free spot, then point it at the fountain again.
    if (arrowBlocked(ax, ay)) {
      const side = Math.abs(ax - x0) < 1 || Math.abs(ax - x1) < 1; // on a left or right edge: slide up and down
      let best = null;
      for (let d = 4; d <= Math.max(S.w, S.h) && !best; d += 4) {
        for (const sg of [-1, 1]) {
          const qx = side ? ax : ax + sg * d, qy = side ? ay + sg * d : ay;
          if (qx < x0 || qx > x1 || qy < y0 || qy > y1 || arrowBlocked(qx, qy)) continue;
          best = [qx, qy]; break;
        }
      }
      if (best) {
        ax = best[0]; ay = best[1];
        ddx = P[0] - ax; ddy = P[1] - ay;
        const l2 = Math.hypot(ddx, ddy) || 1; ddx /= l2; ddy /= l2;
      }
    }
    // a gold arrow with an ink edge: a head 8 px long, then a shaft (unit steps, so the 2 px dots join up;
    // ARROW_R covers its 18 px)
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < 18; k++) {
        const half = k < 8 ? Math.floor(k * 0.75) : 1;
        for (let j = -half; j <= half; j++) {
          const qx = Math.round(ax - ddx * k - ddy * j), qy = Math.round(ay - ddy * k + ddx * j);
          if (pass === 0) ui.rect(qx - 2, qy - 2, 4, 4, '#0b0e24'); else ui.rect(qx - 1, qy - 1, 2, 2, 'gold');
        }
      }
    }
    st.lowArrow = { x: ax, y: ay, dx: ddx, dy: ddy, px: P[0], py: P[1], blocked: arrowBlocked(ax, ay) };
  }
  const LOW_R = { x: 0, y: 0, w: 0, h: 0 };
  // The shop sign (playtest follow-up: "players must see where the shop is"): while the player's hero is alive within
  // SHOP_NEAR tiles of its own shop wagon and has the gold for its next pick (shopGlow, the HUD glow's rule), a
  // small gold-framed label with a coin floats over the wagon, its frame pulsing. It keeps off the player's own hero
  // and the name labels (dodgeSelf), and is not drawn over a HUD block. On desktop it is a button too (a click opens
  // the shop); on touch it is only a label, so it stays small, and the tap target is the wagon itself.
  const SHOP_NEAR = 10, SHOP_UP = 4.4, SIGN_R = { x: 0, y: 0, w: 0, h: 0 };
  function drawShopSign(L, vm) {
    st.shopSign = null;
    const m = st.match;
    if (!m || !st.shops || st.overlay === 'shop' || flow.screen !== 'match') return;
    const S = st.shops[m.player.team], f = m.ctx.world.f, i = m.player.id & 4095;
    if (!S || !m.ctx.world.alive(m.player.id) || f.dead[i]) return;
    if (Math.hypot(f.x[i] - S[0], f.z[i] - S[1]) > SHOP_NEAR || !shopGlow(vm)) return;
    const P = fountainUi(L, S[0], S[1], SHOP_UP);
    if (!P) return;
    const text = st.touch ? 'TAP TO SHOP' : 'SHOP: CLICK';
    const tw = ui.fonts.word.measure(text).w;
    const pw = tw + 20, ph = 14;
    const x0 = Math.round(P[0] - pw / 2), y0 = Math.round(P[1] - ph);
    let y = dodgeSelf(L, x0, y0, pw, ph, false, 5), x = DODGE.x;
    const Sa = L.safe;
    // never over a touch control or a shown level-up + (critic: TAP TO SHOP covered + E on 863 x 360)
    if (st.touch) for (let j = 0; j < staticN; j++) if (hitsR(x, y, pw, ph, STATIC_R[j])) { y = offHud(L, x, y, pw, ph, null); x = DODGE.x; break; }
    for (let j = 0; j < staticN; j++) if (hitsR(x, y, pw, ph, STATIC_R[j])) return;
    if (x < Sa.x || y < Sa.y || x + pw > Sa.x + Sa.w || y + ph > Sa.y + Sa.h) return;
    const out = st.hudOut;
    if (out && out.rects) for (const k in out.rects) {
      const r = out.rects[k];
      if (k === 'feed' || k === 'banner' || k === 'cancel' || !r || !r.w) continue;
      if (x + pw > r.x && x < r.x + r.w && y + ph > r.y && y < r.y + r.h) return;
    }
    if (!st.touch && ui.button('shop:sign', x, y, pw, ph, null, { style: 'plain' })) { st.overlay = 'shop'; events.push({ tick: st.tick, type: 'shopOpen', src: 'sign' }); return; }
    ui.panel(x, y, pw, ph, { style: 'plain', id: 'shop:sign:panel' });
    const on = Math.floor(st.fxTime * 3) % 2 === 0;
    ui.rect(x - 1, y - 1, pw + 2, 1, on ? 'gold' : 'cursor'); ui.rect(x - 1, y + ph, pw + 2, 1, on ? 'gold' : 'cursor');
    ui.rect(x - 1, y, 1, ph, on ? 'gold' : 'cursor'); ui.rect(x + pw, y, 1, ph, on ? 'gold' : 'cursor');
    const cy = y + ((ph - 5) >> 1);
    ui.rect(x + 5, cy, 3, 5, 'gold'); ui.rect(x + 4, cy + 1, 5, 3, 'gold'); ui.rect(x + 6, cy + 1, 1, 3, 'amber');
    ui.label(text, x + 13, y + ((ph - 8) >> 1), { color: 'gold', id: 'shop:sign:text' });
    // a small tail down to the wagon, while the sign stands over it
    if (x === x0 && y === y0) ui.rect(Math.round(P[0]) - 1, y + ph, 3, 2, on ? 'gold' : 'cursor');
    const r = st.shopSign = SIGN_R; r.x = x; r.y = y; r.w = pw; r.h = ph;
  }
  // Is the low-health arrow (tip at x, y in UI px; it reaches ARROW_R back) over a HUD block, a hint panel or the card?
  const ARROW_R = 18;
  function arrowBlocked(x, y) {
    const hit = (r) => r && r.w && x + ARROW_R > r.x && x - ARROW_R < r.x + r.w && y + ARROW_R > r.y && y - ARROW_R < r.y + r.h;
    if (hit(st.itemHintRect) || hit(st.lowHintRect) || hit(st.cardRect)) return true;
    const out = st.hudOut;
    if (out && out.rects) for (const k in out.rects) { if (k !== 'feed' && k !== 'banner' && k !== 'cancel' && hit(out.rects[k])) return true; }
    return false;
  }
  const playerXZ = () => {
    if (!st.match) return [camera.x, camera.z];
    const f = st.match.ctx.world.f, i = st.match.player.id & 4095;
    return [f.x[i], f.z[i]];
  };
  const appInfo = { unlocked: false, time: 0, reducedMotion: false, loaded: 1, loadSeconds: 0.6, fullscreen: null };
  // Full screen on touch devices (Mobile package), offered in the pause menu where the API exists.
  const doc = typeof document !== 'undefined' ? document : null;
  const fsElement = () => doc && (doc.fullscreenElement || doc.webkitFullscreenElement) || null;
  const fsAble = () => !!(doc && (doc.fullscreenEnabled || doc.webkitFullscreenEnabled));
  function toggleFullscreen() {
    try {
      if (fsElement()) { (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc); return; }
      const el = doc.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
      const r = req && req.call(el, { navigationUI: 'hide' });
      if (r && r.catch) r.catch((e) => log.warn('full screen refused: ' + (e && e.message)));
    } catch (e) { log.warn('full screen failed: ' + (e && e.message)); }
  }
  const menuCrop = [0, 512, 768, 432];
  function drawUI(frame) {
    const L = st.layout;
    const nav = frame.nav;
    ui.begin({ layout: L, input: frame.input, nav, modal: flow.screen === 'match' && st.overlay === 'shop' ? 'shop:' : '' });
    if (st.mode === 'scene') {
      const bh = L.uiLen(44), bw = Math.max(bh, 34);
      const b = L.anchor('top-right', bw, bh);
      if (ui.button('back', b.x, b.y, bw, bh, 'BACK')) st.uiClick = 'title';
      if (!debug.flags.hud) {
        const a = L.anchor('top-left', 10, 7, { margin: 3 });
        ui.label(String(st.scene).toUpperCase(), a.x, a.y, { outline: true, id: 'scene-name' });
      }
      if (ui.back) st.uiClick = 'title';
    } else if (flow.screen === 'match' && st.match) {
      drawMatchHud(L, frame);
    } else {
      // A quiet wash of the same landscape behind menus separates the
      // controls from the world. The actual battle stays visible on pause.
      const cover = flow.screen === 'title' && !flow.params.page;
      if (!cover && !st.match && uiArt.valley) {
        const span = Math.min(768, 432 * L.devW / L.devH);
        menuCrop[0] = Math.min(768 - span, 550 - span / 2);
        menuCrop[2] = span;
        menuCrop[3] = span * L.devH / L.devW;
        ui.picture(null, 0, 0, L.devW / L.k, L.devH / L.k, ...menuCrop, 0x343852ff);
      } else if (!cover) ui.rect(0, 0, L.uiW + 1, L.uiH + 1, 'ink', 0.5);
      appInfo.unlocked = st.unlocked; appInfo.time = st.match ? st.match.time() : 0;
      appInfo.reducedMotion = settings.get('reducedMotion');
      appInfo.loaded = st.mapReady ? 1 : 0.5;
      appInfo.fullscreen = st.touch && fsAble() ? (fsElement() ? 'leave' : 'enter') : null;
      flow.draw(ui, L, frame.dt, appInfo);
      canvas.toggleAttribute('data-profile', flow.screen === 'title' && flow.params.page === 'profile');
      afterFlow();
    }
    if (debug.flags.hud) debug.hud(ui, L, app.stats());
    return ui.end();
  }
  const hudOpts = { view: { x: 0, z: 0, w: 1, h: 1 }, touch: false, shopOpen: false, mood: 'dawn', moodLength: 30, nextMoodIn: 0, cycle: 0 };
  function drawMatchHud(L, frame) {
    const m = st.match;
    hudOpts.touch = st.touch; hudOpts.shopOpen = st.overlay === 'shop';
    hudOpts.mood = st.mood ? st.mood.name : 'dawn';
    const t = m.time(), pos = t % 300;
    hudOpts.cycle = pos;
    const bounds = pos < 30 ? [0, 30] : pos < 150 ? [30, 150] : pos < 180 ? [150, 180] : [180, 300];
    hudOpts.moodLength = bounds[1] - bounds[0]; hudOpts.nextMoodIn = bounds[1] - pos;
    const vm = st.hud.update(hudOpts);
    // ITEMS (R7): the live item keys for the slot labels, pad buttons in the tooltips once a pad is used,
    // and the slot a finger holds (its tooltip)
    vm.itemKeys = itemKeys(); vm.pad = !!st.padUsed; vm.itemTip = st.touch ? st.itemTip | 0 : 0;
    const io = { input: st.overlay === 'shop' ? null : frame.input, touch: st.tc, heads: st.overlay !== 'shop' && st.overlay !== 'roster' };
    vm.headMark = st.pinHead;
    const out = drawHud(ui, L, vm, io);
    st.hudOut = out;
    if (st.overlay !== 'shop') feed.tick(frame.dt); // before beginDodge: its feed box is the one drawn below
    beginDodge(L, out);
    // Heads (playtest "who the heroes are"): hover shows that hero's card, a click pins it (again: unpins);
    // on touch the head rows open the roster.
    st.headHover = out.headHover ? { enemy: out.headHover.enemy, k: out.headHover.k } : null;
    if (out.headPick) pinHead(vm, out.headPick.enemy, out.headPick.k, true);
    if (out.roster && !st.overlay) st.overlay = 'roster';
    if (st.overlay !== 'shop') drawHint(L, frame.dt);
    if (st.overlay !== 'shop') drawItemHint(L, frame.dt, out, vm);
    watchLowHealth(frame.dt);
    if (st.overlay !== 'shop') drawLowHint(L, frame.dt);
    drawShopSign(L, vm);
    drawNoGo(L, frame.dt);
    // P5B unspent-gold reminder: a pulsing frame round the touch shop button, or round the gold on desktop.
    if (st.overlay !== 'shop') {
      const sb = st.touch && out.tl ? out.tl.buttons.find((b) => b.id === 'shop') : null;
      const gr = sb ? uiRectOf(L, sb) : out.goldRect ? { x: out.goldRect.x - 1, y: out.goldRect.y - 1, w: out.goldRect.w + 24, h: out.goldRect.h + 2 } : null;
      st.shopGlow = gr ? drawShopGlow(ui, gr, vm, st.fxTime) : false;
    }
    if (st.touch) pingWheel.draw(ui, L);
    if (st.practice && st.practice.draw) st.practice.draw(ui, L);
    if (out.look) command({ type: 'look', x: out.look[0], z: out.look[1], src: 'hud' });
    if (out.level != null) command({ type: 'levelUp', slot: SLOT_KEYS[out.level] ?? out.level, src: 'hud' });
    if (out.autoLevel) command({ type: 'autoLevel', src: 'hud' });
    // ITEMS (R7): out.item is the slot (1..6) already; before, + 1 used the item to its right (or nothing).
    if (out.item != null) command({ type: 'itemClick', slot: out.item | 0, src: 'hud' });
    // An ability icon arms the aim (P3A, PLAY-4); before, it cast on the hero's own feet.
    if (out.ability != null) command({ type: 'arm', slot: SLOT_KEYS[out.ability] ?? out.ability, src: 'hud' });
    if (st.overlay !== 'shop') {
      // the feed's heads are fixed HUD for the name labels and the passing boxes (beginDodge)
      feed.draw(ui, L, 0, st.touch); // aged by feed.tick before beginDodge
      banners.draw(ui, L, frame.dt, st.touch, placeBanner, reduced || settings.get('reducedMotion'));
    }
    // the roster first, so a hero picked on it shows its card in the same frame
    if (st.overlay === 'roster') {
      const r = drawRoster(ui, L, vm, roleOf);
      if (r.pick) { pinHead(vm, r.pick.enemy, r.pick.k, false); st.overlay = null; }
      else if (r.close) st.overlay = null;
    }
    drawCard(L, out);
    labelKeepOut(L, out);
    if (st.scoreHeld || st.overlay === 'scoreboard') drawScoreboard(ui, L, vm);
    if (st.overlay === 'shop') {
      const a = drawShop(ui, L, vm);
      if (a && a.buy) command({ type: 'buy', item: a.buy, src: 'shop' });
      if (a && a.sell != null) command({ type: 'sell', slot: a.sell, src: 'shop' });
      if (a && a.waystone) command({ type: 'waystone', src: 'shop' });
      if (a && a.close) st.overlay = null;
    }
  }
  // Hero heads (playtest): { enemy, k } -> the HUD head record (k -1: the player's own hero).
  const roleOf = (hero) => (HEROES[hero] ? ROLE_WORD[HEROES[hero].role] || '' : '');
  const headOf = (vm, ref) => (!vm || !ref ? null : ref.k < 0 ? vm.player : (ref.enemy ? vm.enemies : vm.allies)[ref.k] || null);
  // Pin a hero picked on its head (toggle: a second click on the same head unpins).
  function pinHead(vm, enemy, k, toggle) {
    const h = headOf(vm, { enemy, k });
    if (!h) return;
    if (toggle && st.pinHead && st.pinHead.enemy === enemy && st.pinHead.k === k) { st.pinHead = null; st.pinned = -1; return; }
    st.pinHead = { enemy, k }; st.pinned = h.id;
  }
  // The unit card (R4 P4E, M-INFO): the hovered unit, else the pinned one, else (touch) the hero's attack
  // target. Desktop: under the ally heads at the top left; touch: at the top of the clear world part.
  // Playtest (heroes): a hovered head comes before the pin; a hero picked on its head keeps its card while it
  // is dead or in fog, as a brief (name, role, level, DEAD or NOT SEEN; inspect.js heroBrief).
  const CARD_RECT = { x: 0, y: 0, w: 0, h: 0 };
  function drawCard(L, out) {
    st.cardRect = null;
    const m = st.match;
    if (!m || !st.inspect || st.overlay === 'shop' || st.overlay === 'roster') { st.card = null; return; }
    // phone controls fix (F7): the card is not drawn over the cancel zone while a finger aims, nor over the
    // ping wheel
    if (st.touch && ((st.tc && st.tc.aiming) || pingWheel.open)) { st.card = null; return; }
    const vm = st.hud && st.hud.m;
    if (st.pinHead && !headOf(vm, st.pinHead)) st.pinHead = null;
    if (st.pinHead && headOf(vm, st.pinHead).id !== st.pinned) st.pinHead = null; // the pin moved to a unit in the world
    if (st.pinned >= 0 && !m.ctx.world.alive(st.pinned) && !st.pinHead) st.pinned = -1;
    // hovering the player's own hero does not hide a pinned card (it has no card of its own)
    let id = st.hoverId >= 0 && st.hoverId !== m.player.id ? st.hoverId : -1, head = null;
    if (id < 0 && st.headHover) { head = headOf(vm, st.headHover); id = head ? head.id : -1; }
    if (id < 0 && st.pinned >= 0) { id = st.pinned; head = st.pinHead ? headOf(vm, st.pinHead) : null; }
    if (st.tapCard && st.tick > st.tapCard.until) st.tapCard = null;
    if (id < 0 && st.tapCard) id = st.tapCard.id;
    if (id < 0 && st.touch) { const t = m.ctx.world.f.atkTarget[m.player.id & 4095]; if (t >= 0 && m.ctx.world.alive(t) && st.mirror.f.seen[t & 4095] === 1) id = t; }
    if (id < 0 || (id === m.player.id && !head)) { st.card = null; return; }
    // a unit the player's team does not see has no card (fog); a hero picked on its head gets its brief
    const hidden = !m.ctx.world.alive(id) || (st.mirror.f.team[id & 4095] !== m.player.team && st.mirror.f.seen[id & 4095] !== 1);
    if (hidden && !head) { st.card = null; return; }
    const rel = head ? (head === vm.player ? 'self' : head.team === m.player.team ? 'allyHero' : 'enemy') : relation(id & 4095);
    const c = hidden ? heroBrief(head, rel, id) : st.inspect.card(id, rel);
    st.card = c;
    if (!c) return;
    const H = hudLayout(L, layOpts(st.touch)), r = (out && out.rects) || H.ui;
    let x, y;
    if (!st.touch) { x = r.allies.x; y = r.allies.y + r.allies.h + 4; }
    else if (H.clear) { x = H.clear.x + 2; y = H.clear.y + 2; }
    else { x = L.safe.x + 2; y = L.safe.y + 40; }
    // off the player's own hero and its name (playtest: heroes), at the last card's size
    if (CARD_RECT.w) { y = dodgeSelf(L, x, y, CARD_RECT.w, CARD_RECT.h, true, 3); x = DODGE.x; }
    CARD_O.x = x; CARD_O.y = y; CARD_O.pinned = id === st.pinned; CARD_O.avoid = st.hint ? HINT_MOVE_R : null;
    const d = drawUnitCard(ui, L, c, CARD_O);
    if (d) { CARD_RECT.x = d.x; CARD_RECT.y = d.y; CARD_RECT.w = d.w; CARD_RECT.h = d.h; st.cardRect = CARD_RECT; notePassing(d.x, d.y, d.w, d.h); }
  }

  // ---------- the player's own hero stays readable (playtest "who the heroes are", critic fix) ----------
  // The HUD's passing boxes (the move hint, the item hint, banners, the unit card) move off the player's own
  // hero and its name label: selfZone is that hero's label plate (with its marker) down to its feet, in UI
  // px, from the last frame. dodgeSelf moves a box that would cover it (or a passing box placed earlier this
  // frame) to the nearest free height above or below; with no free height it stays. The other heroes' labels
  // keep out of every HUD box (labelKeepOut -> renderer.setLabelKeepOut); the own label only of the fixed HUD.
  const SELF_ZONE = { x: 0, y: 0, w: 0, h: 0 }, SELF_CSS = { x: 0, y: 0, w: 0, h: 0 };
  const PASS_R = [], STATIC_R = [], SOFT_R = [];
  let passN = 0, staticN = 0, softN = 0, selfZoneOn = false;
  const rectPool = (arr, k) => arr[k] || (arr[k] = { x: 0, y: 0, w: 0, h: 0 });
  const hitsR = (x, y, w, h, r) => r.w > 0 && x < r.x + r.w && r.x < x + w && y < r.y + r.h && r.y < y + h;
  function beginDodge(L, out) {
    passN = 0; staticN = 0; softN = 0; selfZoneOn = false;
    // the fixed HUD in UI px: the layout's blocks (not the feed, banner and cancel slots) and the touch controls
    if (out && out.rects) for (const k in out.rects) {
      if (k === 'feed' || k === 'banner' || k === 'cancel') continue;
      const r = out.rects[k];
      if (!r || !r.w) continue;
      const q = rectPool(STATIC_R, staticN++); q.x = r.x; q.y = r.y; q.w = r.w; q.h = r.h;
    }
    // the kill feed's heads (critic: they covered names; integration: the item hint drew under them on 844x390)
    const fb = st.overlay !== 'shop' && feed.box(L, st.touch);
    if (fb) { const q = rectPool(STATIC_R, staticN++); q.x = fb.x; q.y = fb.y; q.w = fb.w; q.h = fb.h; }
    // the status chips (SLOW, ...) by the hero panel: fixed HUD for the labels and every passing box (a hint moved
    // off the own hero by dodgeSelf landed back on them on 844x390)
    const sr = out && out.statusRect;
    if (sr && sr.w) { const q = rectPool(STATIC_R, staticN++); q.x = sr.x; q.y = sr.y; q.w = sr.w; q.h = sr.h; }
    const tl = out && out.tl;
    if (tl) {
      const add = (c) => { if (!c || !c.w) return; const [x0, y0] = L.toUi(c.x, c.y), [x1, y1] = L.toUi(c.x + c.w, c.y + c.h); const q = rectPool(STATIC_R, staticN++); q.x = Math.floor(x0); q.y = Math.floor(y0); q.w = Math.ceil(x1) - q.x; q.h = Math.ceil(y1) - q.y; };
      add(tl.attack); for (const c of tl.abilities || []) add(c); for (const c of tl.buttons || []) add(c);
      if (!(tl.itemsFolded && !tl.itemsOpen)) for (const c of tl.items || []) add(c);
      if (tl.bag) add(tl.bag);
      if (st.tc?.aiming) add(tl.cancel);
      // the level-up + buttons that show this frame (hud.js draws them while a point is free and no spell aims)
      if (tl.levels && !(st.tc && st.tc.aiming)) for (const c of tl.levels) if (canLevelSlot(c.slot)) add(c);
    }
    // the own label of the last frame, and the hero's feet
    const m = st.match;
    if (!m || st.labelsOff || !m.ctx.world.alive(m.player.id)) return;
    let me = null;
    const sz = renderer.size, k = sz.device[0] / Math.max(1, sz.css[0]);
    // Keep passing panels clear of the signal and its well where space allows.
    // Its anchor is the bottom centre and its size is in base texels.
    for (const b of objectiveMarks.signals) {
      const p = fountainUi(L, b.x, b.z, b.up), scale = sz.base / L.k;
      const q = rectPool(SOFT_R, softN++);
      q.w = Math.ceil(b.w * scale) + 4; q.h = Math.ceil(b.h * scale) + 4;
      q.x = Math.floor(p[0] - q.w / 2); q.y = Math.floor(p[1] - q.h + 2);
      q.h = Math.ceil(fountainUi(L, b.x, b.z)[1] + 8 * scale) - q.y;
    }
    // the other heroes' label places over their bars (soft: a box keeps off them when it can)
    for (const r of lastLabels()) {
      if (r.self) { me = r; continue; }
      if (softN >= SOFT_R.length && softN >= 16) continue;
      const w = r.w * sz.scale / k, h = r.h * sz.scale / k;
      const ax = (r.ax - 1) * sz.scale / k, ay = ((sz.low[1] - r.ay - 1 - sz.view[1]) * sz.scale + sz.device[1]) / k;
      const [x0, y0] = L.toUi(ax - w / 2, ay - h - 2), [x1, y1] = L.toUi(ax + w / 2, ay);
      const q = rectPool(SOFT_R, softN++); q.x = Math.floor(x0); q.y = Math.floor(y0); q.w = Math.ceil(x1) - q.x; q.h = Math.ceil(y1) - q.y;
    }
    if (!me) return;
    const top = sz.low[1] - (me.y + me.h * 12 / 7); // the marker over the plate: about 5 label px
    SELF_CSS.x = (me.x - me.h / 7 - 1) * sz.scale / k; SELF_CSS.y = ((top - 1 - sz.view[1]) * sz.scale + sz.device[1]) / k;
    SELF_CSS.w = (me.w + 2 * me.h / 7) * sz.scale / k;
    const f = m.ctx.world.f, i = m.player.id & 4095, mg = (sz.low[0] - sz.view[0]) / 2;
    const p = camera.pixel.worldToScreen(f.x[i], st.map ? st.map.heightAt(f.x[i], f.z[i]) : 0, f.z[i]);
    const feetY = ((p[1] + mg - 1 - sz.view[1]) * sz.scale + sz.device[1]) / k;
    SELF_CSS.h = Math.max(me.h * 12 / 7 * sz.scale / k, feetY + 4 - SELF_CSS.y);
    const [x0, y0] = L.toUi(SELF_CSS.x, SELF_CSS.y), [x1, y1] = L.toUi(SELF_CSS.x + SELF_CSS.w, SELF_CSS.y + SELF_CSS.h);
    SELF_ZONE.x = Math.floor(x0) - 2; SELF_ZONE.y = Math.floor(y0) - 2; SELF_ZONE.w = Math.ceil(x1) - SELF_ZONE.x + 2; SELF_ZONE.h = Math.ceil(y1) - SELF_ZONE.y + 2;
    selfZoneOn = true;
  }
  function notePassing(x, y, w, h) { const q = rectPool(PASS_R, passN++); q.x = x; q.y = y; q.w = w; q.h = h; }
  // -> y for a passing box (x, y, w, h in UI px; DODGE.x holds its x after the call); the box is noted as
  // placed unless noNote (noted when drawn). key (0..5; 4 the low-health hint, 5 the shop sign): the box, for its last place. Candidates: its own
  // place, its last place, above or below the own hero, a hero label or a passing box placed before, each at
  // its own x, beside the hero or beside a fixed HUD block it would cover. Free means off the own hero, the
  // boxes placed before and the fixed HUD; the nearest free place that also keeps off the other heroes'
  // label places wins, else the nearest free one; with none the box stays (over the fixed HUD it would block
  // taps). The last place wins ties, so a box does not hop while heroes move under it.
  const DODGE = { x: 0 }, CX = new Float64Array(10), CY = new Float64Array(48);
  const LASTX = new Float64Array(6).fill(NaN), LASTY = new Float64Array(6).fill(NaN);
  function dodgeSelf(L, x, y, w, h, noNote, key = -1) {
    let bx = x, by = y;
    const clash = (xx, yy) => { if (selfZoneOn && hitsR(xx, yy, w, h, SELF_ZONE)) return true; for (let j = 0; j < passN; j++) if (hitsR(xx, yy, w, h, PASS_R[j])) return true; return false; };
    const onHud = (xx, yy) => { for (let j = 0; j < staticN; j++) if (hitsR(xx, yy, w, h, STATIC_R[j])) return j; return -1; };
    const onSoft = (xx, yy) => { for (let j = 0; j < softN; j++) if (hitsR(xx, yy, w, h, SOFT_R[j])) return true; return false; };
    if (selfZoneOn && (clash(x, y) || onSoft(x, y))) {
      const S = L.safe;
      const inside = (xx, yy) => xx >= S.x + 1 && xx + w <= S.x + S.w - 1 && yy >= S.y + 1 && yy + h <= S.y + S.h - 1;
      let ny = 0;
      CY[ny++] = y; CY[ny++] = SELF_ZONE.y - h - 2; CY[ny++] = SELF_ZONE.y + SELF_ZONE.h + 2;
      for (let j = 0; j < passN && ny < CY.length - 1; j++) { CY[ny++] = PASS_R[j].y - h - 2; CY[ny++] = PASS_R[j].y + PASS_R[j].h + 2; }
      for (let j = 0; j < softN && ny < CY.length - 1; j++) { CY[ny++] = SOFT_R[j].y - h - 2; CY[ny++] = SOFT_R[j].y + SOFT_R[j].h + 2; }
      const hasLast = key >= 0 && LASTY[key] === LASTY[key];
      let found = false, bestSoft = true, bestD = 0;
      const consider = (xx, yy, d) => {
        if (!inside(xx, yy) || clash(xx, yy) || onHud(xx, yy) >= 0) return;
        const soft = onSoft(xx, yy);
        if (!found || (bestSoft && !soft) || (bestSoft === soft && d < bestD)) { found = true; bestSoft = soft; bestD = d; bx = xx; by = yy; }
      };
      if (hasLast) consider(LASTX[key], LASTY[key], -1);
      for (let a = 0; a < ny; a++) {
        const yy = Math.round(CY[a]);
        let nx = 0;
        CX[nx++] = x; CX[nx++] = SELF_ZONE.x - w - 2; CX[nx++] = SELF_ZONE.x + SELF_ZONE.w + 2;
        for (let c = 0; c < 3; c++) { const j = onHud(Math.round(CX[c]), yy); if (j >= 0) { CX[nx++] = STATIC_R[j].x - w - 2; CX[nx++] = STATIC_R[j].x + STATIC_R[j].w + 2; } }
        for (let c = 0; c < nx; c++) { const xx = Math.round(Math.max(S.x + 2, Math.min(CX[c], S.x + S.w - 2 - w))); consider(xx, yy, Math.abs(xx - x) + Math.abs(yy - y)); }
      }
    }
    DODGE.x = bx;
    if (key >= 0) { LASTX[key] = bx; LASTY[key] = by; }
    if (!noNote) notePassing(bx, by, w, h);
    return by;
  }
  // A box (UI px) moved off the fixed HUD blocks and one more rect (extra): the nearest spot just above,
  // under, left or right of a block it hits, inside the safe area and clear of all of them. -> y; x in DODGE.x.
  function offHud(L, x, y, w, h, extra) {
    const hits = (xx, yy) => {
      for (let j = 0; j < staticN; j++) if (hitsR(xx, yy, w, h, STATIC_R[j])) return STATIC_R[j];
      if (extra && extra.w && hitsR(xx, yy, w, h, extra)) return extra;
      return null;
    };
    DODGE.x = x;
    if (!hits(x, y)) return y;
    const S = L.safe;
    const inside = (xx, yy) => xx >= S.x + 1 && xx + w <= S.x + S.w - 1 && yy >= S.y + 1 && yy + h <= S.y + S.h - 1;
    let bx = x, by = y, bestD = Infinity;
    const all = [];
    for (let j = 0; j < staticN; j++) all.push(STATIC_R[j]);
    if (extra && extra.w) all.push(extra);
    // two rounds: the sides of each block, then those spots moved again off a second block
    let seeds = [[x, y]];
    for (let round = 0; round < 2 && bestD === Infinity; round++) {
      const next = [];
      for (const [sx, sy] of seeds) for (const r of all) {
        if (!hitsR(sx, sy, w, h, r)) continue;
        for (const [cx, cy] of [[sx, r.y - h - 2], [sx, r.y + r.h + 2], [r.x - w - 2, sy], [r.x + r.w + 2, sy]]) {
          const xx = Math.round(cx), yy = Math.round(cy);
          if (!inside(xx, yy)) continue;
          if (hits(xx, yy)) { next.push([xx, yy]); continue; }
          const d = Math.abs(xx - x) + Math.abs(yy - y);
          if (d < bestD) { bestD = d; bx = xx; by = yy; }
        }
      }
      seeds = next.slice(0, 16);
    }
    // none: the nearest free spot up or down the safe area at the same x, then at x moved to either side
    // (integration: with the kill feed counted as HUD, on 844x390 the sides of the blocks were all taken)
    if (bestD === Infinity) {
      for (const xx of [x, S.x + 2, S.x + S.w - 2 - w]) for (let yy = S.y + 1; yy + h <= S.y + S.h - 1; yy += 2) {
        if (!inside(xx, yy) || hits(xx, yy)) continue;
        const d = Math.abs(xx - x) + Math.abs(yy - y);
        if (d < bestD) { bestD = d; bx = xx; by = yy; }
      }
    }
    DODGE.x = bx;
    return by;
  }
  const BANNER_R = { x: 0, y: 0, w: 0, h: 0 };
  function placeBanner(r) {
    BANNER_R.w = r.w; BANNER_R.h = r.h;
    BANNER_R.y = dodgeSelf(st.layout, r.x, r.y, r.w, r.h, false, 2); BANNER_R.x = DODGE.x;
    return BANNER_R;
  }
  // The HUD boxes of this frame, in css px, for the next frame's name labels.
  const KO_CSS = [], KO_PASS = [];
  function labelKeepOut(L, out) {
    let n = 0;
    const put = (r, passing) => { if (!r || !r.w || n >= 48) return; const c = L.cssRect(r), q = rectPool(KO_CSS, n); q.x = c.x; q.y = c.y; q.w = c.w; q.h = c.h; KO_PASS[n++] = passing; };
    for (let j = 0; j < staticN; j++) put(STATIC_R[j], false);
    for (let j = 0; j < passN; j++) put(PASS_R[j], true);
    if (out && out.tipRect) put(out.tipRect, true);
    renderer.setLabelKeepOut(KO_CSS, n, KO_PASS);
  }
  // A css rect in UI px (whole pixels, rounded outward).
  function uiRectOf(L, c) {
    const [x0, y0] = L.toUi(c.x, c.y), [x1, y1] = L.toUi(c.x + c.w, c.y + c.h);
    return { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(x1) - Math.floor(x0), h: Math.ceil(y1) - Math.floor(y0) };
  }
  // CSS point -> map tile [x, z] when it is on the minimap drawn this frame, else null.
  function minimapAt(x, y) {
    const out = st.hudOut, L = st.layout;
    if (!out || !out.rects || !out.rects.minimap || !L || !L.toUi) return null;
    const [ux, uy] = L.toUi(x, y);
    return minimapPoint(ux, uy);
  }
  // CSS point over the touch head zones that open the roster (hud.js).
  function overRoster(x, y) {
    const out = st.hudOut, L = st.layout;
    if (!out || !out.rosterZones || !L) return false;
    for (const r of out.rosterZones) if (r && r.w && inRectCss(L.cssRect(r), x, y)) return true;
    return false;
  }
  // CSS point over a HUD block (mouse world orders there are dropped).
  function overHud(x, y) {
    const out = st.hudOut, L = st.layout;
    if (!out || !out.rects || !L) return false;
    // the unit card and the tooltip drawn last frame are HUD too (R4 P4E)
    for (const r of [st.cardRect, out.tipRect, st.itemHintRect, st.lowHintRect, st.touch ? null : st.shopSign]) {
      if (!r || !r.w) continue;
      const c = L.cssRect(r);
      if (x >= c.x && y >= c.y && x < c.x + c.w && y < c.y + c.h) return true;
    }
    for (const k in out.rects) {
      if (k === 'feed' || k === 'banner' || k === 'cancel') continue; // words only, or shown while aiming
      const r = out.rects[k];
      if (!r || !r.w) continue;
      const c = L.cssRect(r);
      if (x >= c.x && y >= c.y && x < c.x + c.w && y < c.y + c.h) return true;
    }
    return false;
  }

  // ---------- pings (R5 P5D) ----------
  // The touch wheel opens on a still finger over the world outside the move stick's zone and the touch
  // controls, or over the minimap.
  const inRectCss = (r, x, y) => r && x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
  function pingAllowed(x, y) {
    if (!st.match || flow.screen !== 'match' || st.overlay) return false;
    if (minimapAt(x, y)) return true;
    const tl = st.tl;
    if (tl) {
      if (inRectCss(tl.stickZone, x, y) || inRectCss(tl.attack, x, y) || inRectCss(tl.minimap, x, y) || (tl.bag && inRectCss(tl.bag, x, y))) return false;
      for (const r of tl.abilities) if (inRectCss(r, x, y)) return false;
      for (const r of tl.items) if (inRectCss(r, x, y)) return false;
      for (const r of tl.buttons) if (inRectCss(r, x, y)) return false;
      if (tl.levels) for (const r of tl.levels) if (inRectCss(r, x, y) && canLevelSlot(r.slot)) return false;
    }
    return !overHud(x, y);
  }
  const pingWheel = createPingWheel({ allowed: pingAllowed });
  const tcInput = Object.create(input); // the raw input with the wheel's finger taken out (events per frame)
  // Flares of the player's team on the ground: a falling ring that lands as the type's mark, and a light.
  // st.flares: [{ type, x, z, t, bot, from }] (t: seconds shown).
  const FLARE_RGB = {}, FLARE_INK = hex('#0b0e24');
  for (const k in PING_COLORS) FLARE_RGB[k] = hex(PING_COLORS[k]);
  const flareDecals = [], flareLights = [];
  const flareDecal = (n) => flareDecals[n] || (flareDecals[n] = { shape: 'ring', x: 0, y: 0, z: 0, r: 1, dir: [0, 1], width: 0.22, color: null, alpha: 1, dotted: false });
  const flareLight = (n) => flareLights[n] || (flareLights[n] = { x: 0, y: 1.4, z: 0, color: null, intensity: 1, radius: 3.2, steps: 4, flicker: 0, pulse: 0, seed: n, castsPool: true, fx: true });
  const SPOKES = [0, 2.094, 4.189]; // gather: three spokes pointing in
  const CHEVRON = [-0.785, -2.356]; // on my way: strokes meeting at the tip (screen up is -z)
  function addFlare(e) {
    const list = st.flares || (st.flares = []);
    if (list.length >= 8) list.shift();
    list.push({ type: e.type, x: e.x, z: e.z, t: 0, bot: !!e.bot, from: e.from });
  }
  // R5 P5C: Lantern wells and Beacon stones show their state in the world (a ring and a light).
  const objectiveMarks = createObjectiveMarks({ heightAt: (x, z) => heightAt(x, z), pen: fx.player.pen });
  const objList = [];
  // The fountain of health (playtest "make the fountain of health more obvious", game/view/fountain.js): the
  // healing pool at its exact radius in each team's colour, ripples and spray, and the heal cue on heroes in it.
  const fountainCue = createFountainCue({ heightAt: (x, z) => heightAt(x, z), particles: view.particles, healRadius: ECONOMY.fountain.healRadius });
  fountainCue.onChime(() => { if (sound) sound.ui('fountain-heal'); });
  const fountainOpts = { colors: null, reducedMotion: false };
  function drawFountain(dt) {
    if (!st.match || !st.fountains || !st.mirror || st.fountainOff) { drawExtra.more = null; return; } // fountainOff: checks read the frame without it
    fountainOpts.reducedMotion = !!settings.get('reducedMotion');
    fountainCue.update(dt, st.mirror, st.fountains, st.match.player.team, drawExtra.self, sink, fountainOpts);
    drawExtra.more = fountainCue.numbers;
  }
  function drawObjectiveMarks() {
    const r = st.match && st.match.rules;
    if (!r || !r.objectives || !r.objectiveInfo) return;
    objList.length = r.objectives.length;
    for (let k = 0; k < objList.length; k++) objList[k] = r.objectiveInfo(k);
    objectiveMarks.update(objList, st.match.ctx.tick / TPS, sink, st.match.player.team, reduced || !!settings.get('reducedMotion'));
  }

  function drawFlares(dt) {
    const list = st.flares;
    if (!list || !list.length || !st.match) return;
    let nd = 0, nl = 0;
    for (let k = list.length - 1; k >= 0; k--) {
      const F = list[k];
      F.t += dt;
      if (F.t >= PING_SHOW) { list.splice(k, 1); continue; }
    }
    for (let k = 0; k < list.length; k++) {
      const F = list[k], col = FLARE_RGB[F.type] || FLARE_RGB.gather, y = heightAt(F.x, F.z);
      const land = Math.min(1, F.t / 0.35), fade = F.t > PING_SHOW - 0.6 ? (PING_SHOW - F.t) / 0.6 : 1;
      const beat = 0.5 + 0.5 * Math.cos(F.t * 7);
      // the falling lantern ring: from 3.2 tiles down to the mark, then a slow breath
      const R = land < 1 ? 3.2 - 2 * land * land : 1.2 + 0.12 * beat;
      let d = flareDecal(nd++); d.shape = 'ring'; d.x = F.x; d.y = y; d.z = F.z; d.r = R + 0.14; d.color = FLARE_INK; d.alpha = fade; d.dotted = false; decals.push(d);
      d = flareDecal(nd++); d.shape = 'ring'; d.x = F.x; d.y = y; d.z = F.z; d.r = R; d.color = col; d.alpha = fade; d.dotted = false; decals.push(d);
      if (land >= 1) {
        if (F.type === 'gather') {
          for (const a of SPOKES) {
            d = flareDecal(nd++); d.shape = 'line'; d.color = col; d.alpha = fade; d.width = 0.24; d.r = 0.7;
            d.dir[0] = -Math.cos(a); d.dir[1] = -Math.sin(a); d.x = F.x + Math.cos(a) * 2.1; d.z = F.z + Math.sin(a) * 2.1; d.y = y; decals.push(d);
          }
        } else if (F.type === 'danger') {
          for (const a of [0.785, 2.356]) {
            d = flareDecal(nd++); d.shape = 'line'; d.color = col; d.alpha = fade; d.width = 0.26; d.r = 1.5;
            d.dir[0] = Math.cos(a); d.dir[1] = Math.sin(a); d.x = F.x - Math.cos(a) * 0.75; d.z = F.z - Math.sin(a) * 0.75; d.y = y; decals.push(d);
          }
        } else {
          // on my way: a chevron pointing up the screen (two short strokes) over a small filled dot
          for (const a of CHEVRON) {
            d = flareDecal(nd++); d.shape = 'line'; d.color = col; d.alpha = fade; d.width = 0.26; d.r = 0.9;
            d.dir[0] = Math.cos(a); d.dir[1] = Math.sin(a); d.x = F.x - Math.cos(a) * 0.9; d.z = F.z - 0.35 - Math.sin(a) * 0.9; d.y = y; decals.push(d);
          }
          d = flareDecal(nd++); d.shape = 'circle'; d.x = F.x; d.y = y; d.z = F.z + 0.5; d.r = 0.45; d.color = col; d.alpha = fade; d.dotted = false; decals.push(d);
        }
      }
      const L = flareLight(nl++);
      L.x = F.x; L.z = F.z; L.y = y + 1.4; L.color = col; L.intensity = (land < 1 ? 1.6 : 1 + 0.35 * beat) * fade; L.radius = 3.2;
      sink.lights.push(L);
    }
  }

  // ---------- frame ----------
  const frameNav = [];
  const uiFrame = { input, nav: frameNav, dt: 0 };
  const padShortcuts = { up: 'shop', down: 'recall', left: 'holdFast', right: 'center' };
  const menuDirs = ['Up', 'Down', 'Left', 'Right'];
  let repeatDir = '', repeatAt = 0;
  function frameInput(frameDt) {
    input.poll();
    for (const ev of input.events) {
      if (ev.type === 'keydown' || ev.type === 'pointerdown') st.unlocked = true;
      if (o.debug && ev.type === 'keydown' && (DEBUG_KEYS[ev.code] || ev.code === 'F5')) debug.toggleKey(ev.code);
    }
    frameNav.length = 0;
    const playing = st.match && flow.screen === 'match' && !st.overlay;
    pad.setMenu(!playing);
    // In play, arrow keys and Space steer the camera. They must not also
    // activate the HUD control that the player clicked most recently.
    uiFrame.input = input;
    if (playing && input.events.some((e) => e.type === 'keydown')) {
      uiFrame.input = { ...input, events: input.events.filter((e) => e.type !== 'keydown' || (e.code !== 'Space' && !e.code.startsWith('Arrow'))) };
    }
    const heldDir = !playing && menuDirs.find((d, i) => input.isDown('Arrow' + d) || input.pads[0]?.buttons[12 + i]?.pressed);
    if (heldDir !== repeatDir) { repeatDir = heldDir; repeatAt = 0.42; }
    else if (heldDir && (repeatAt -= frameDt) <= 0) { frameNav.push(heldDir.toLowerCase()); repeatAt = 0.12; }
    for (const c of pad.update(input.pads[0] || null, { tick: st.tick })) {
      st.unlocked = true; st.padUsed = true;
      if (playing && c.type === 'nav') command({ type: padShortcuts[c.dir], on: true, src: 'pad' });
      else if (c.type === 'nav') frameNav.push(c.dir);
      else if (c.type === 'confirm') frameNav.push('confirm');
      else if (c.type === 'back') frameNav.push('back');
      else if (c.type === 'pause' && flow.screen === 'pause') frameNav.push('back');
      else if (c.type === 'pause' && flow.screen === 'match' && st.match) command({ type: 'pause', src: 'pad' });
      else if (st.match && flow.screen === 'match' && !st.overlay) command(c);
    }
    if (st.mode === 'scene') { for (const c of actions.update({ tick: st.tick, dt: frameDt })) command(c); return; }
    if (st.match && flow.screen === 'match') {
      const shop = st.overlay === 'shop';
      for (const c of actions.update({ tick: st.tick, dt: frameDt, shop })) {
        // Mouse world orders over the HUD or under the open shop are the HUD's, not the world's.
        const px = c.px ?? input.mouse.x, py = c.py ?? input.mouse.y;
        // A mouse cast or item aimed over the HUD is dropped too (P3A fix): its aim stays armed.
        if ((c.type === 'cast' || c.type === 'item') && c.src === 'mouse' && (shop || overHud(px, py))) continue;
        // Alt + click on the minimap pings that map point (P5D); elsewhere on the HUD it is dropped.
        if (c.type === 'ping' && (shop || overHud(px, py))) {
          const mp = !shop ? minimapAt(px, py) : null;
          if (mp) command({ type: 'ping', kind: c.kind === 'danger' && c.target != null ? 'gather' : c.kind, x: mp[0], z: mp[1], src: 'minimap' });
          continue;
        }
        if ((c.type === 'move' || c.type === 'attack' || c.type === 'attackMove' || c.type === 'follow' || c.type === 'select' || c.type === 'pin') && c.src === 'mouse' && (shop || overHud(px, py))) {
          // Right click (or A-click) on the minimap orders the hero there (P3A, M-MINIMAP).
          const mp = !shop && c.click !== 'left' && c.type !== 'select' && c.type !== 'pin' ? minimapAt(px, py) : null;
          if (mp) command({ type: c.type === 'attackMove' ? 'attackMove' : 'move', x: mp[0], z: mp[1], queue: c.queue, src: 'minimap' });
          continue;
        }
        if (shop && c.type !== 'shop' && c.type !== 'cancel' && c.type !== 'pause' && c.type !== 'scoreboard' && !(c.type === 'ranges' && !c.on)) continue;
        command(c);
      }
      if (st.touch && st.overlay === 'shop') {
        // The shop owns every tap, even where a HUD button is underneath.
        st.tc.reset();
        st.itemTip = 0;
      } else if (st.touch) {
        // The ping wheel (P5D): a still finger on the world or the minimap; the touch controls do not see
        // a finger the wheel took.
        const drop = shop ? null : pingWheel.update(input, frameDt);
        if (drop) {
          const mp = minimapAt(drop.x, drop.y);
          const g = mp || picker.ground(drop.x, drop.y);
          command({ type: 'ping', kind: drop.kind, x: g[0], z: g[1], src: mp ? 'minimap' : 'touch' });
        }
        tcInput.events = pingWheel.filter(input.events);
        for (const c of st.tc.update(tcInput, { tick: st.tick })) {
          if (c.type === 'tap' && st.itemHintRect && st.layout && inRectCss(st.layout.cssRect(st.itemHintRect), c.x, c.y)) continue; // a tap on the item hint closes it, it is no move
          if (c.type === 'tap' && st.lowHintRect && st.layout && inRectCss(st.layout.cssRect(st.lowHintRect), c.x, c.y)) continue; // the low-health hint too
          if (st.overlay === 'roster' && c.type !== 'pause') continue; // the roster takes every tap (hud.js drawRoster)
          // The open shop takes the taps over it (phone controls fix, F4: item and BUY taps also walked the hero,
          // cast refused spells and attacked). Only the shop and pause buttons still answer; the stick's let-go
          // stop still goes through so the hero does not walk on.
          if (st.overlay === 'shop' && c.type !== 'shop' && c.type !== 'pause' && c.type !== 'stop') continue;
          if (c.type === 'tap' && overRoster(c.x, c.y)) continue; // a tap on the heads opens the roster, it is no move
          command({ ...c, src: c.src || 'touch' });
        }
      }
      updateHover();
    }
  }
  // Hover (R4 P4E, M-INFO): the unit under the mouse, picked in the same frame the card is drawn, so the
  // card shows on the first frame of a hover. Not over the HUD or the shop, and not on touch screens.
  function updateHover() {
    let i = -1;
    const mo = input.mouse;
    if (!st.touch && st.overlay !== 'shop' && mo && (mo.inside || mo.seen) && !overHud(mo.x, mo.y)) {
      const u = picker.unit(mo.x, mo.y);
      if (u != null) i = u;
    }
    // Touch (phone controls fix, 2026-12-14): the red ring under the foe the hero is attacking (an auto target,
    // an attack-move pick or a tapped foe), the same mark a mouse hover draws.
    // The ring only: st.hoverId stays the finger's pick, so a hero pinned on the roster keeps its card (the card
    // falls back to the attack target itself; integration: the auto target's card replaced a roster pick).
    const picked = i;
    if (st.touch && i < 0 && st.match && st.mirror) {
      const w = st.match.ctx.world, f = w.f, me = st.match.player.id;
      if (w.alive(me)) {
        const k = w.idx(me), o = f.order[k];
        const t = o === ORDER.attack ? f.ordTarget[k] : f.atkTarget[k] >= 0 ? f.atkTarget[k] : f.target[k];
        if (t >= 0 && w.alive(t) && st.mirror.f.seen[t & 4095] === 1) i = t & 4095;
      }
    }
    selection.setHover(i);
    st.ringId = i >= 0 && st.mirror ? st.mirror.idOf(i) : -1; // the unit under the hover ring (sim id)
    st.hoverId = picked >= 0 && st.mirror ? st.mirror.idOf(picked) : -1;
  }

  const mood = {};
  function render(alpha = 1, frameDt = 1 / 60) {
    const t0 = performance.now();
    st.fxTime += frameDt;
    const inMatch = !!st.match && st.mode !== 'scene';
    frameDt *= timeScale();
    const ended = inMatch && (st.ending || st.result);
    const cycle = ended ? st.moodBase : inMatch ? st.match.time() % 300 : st.moodFrozen ? st.moodBase : st.moodBase + st.simTime;
    view.setDraw({ units: debug.flags.drawUnits !== false, terrain: debug.flags.drawTerrain !== false, props: debug.flags.drawProps !== false,
      labels: !!st.match && st.mode !== 'scene' && !st.labelsOff, colorblind: !!settings.get('colorblind') });
    const base = lighting.moods.sample(cycle);
    const onMap = st.worldShown === 'map' || st.worldShown === 'map-scene';
    if (onMap) {
      st.place = placeAt(camera.x, camera.z);
      st.mood = placeMood(base, st.place, mood);
    } else st.mood = base;
    renderer.setMood(st.mood);
    lighting.setMood(st.mood);
    view.setMood(st.mood);
    view.setNightness(st.mood.weights ? (st.mood.weights.night || 0) + 0.5 * (st.mood.weights.dusk || 0) : st.mood.name === 'night' ? 1 : 0);
    lighting.setTime(st.fxTime);
    camera.update(frameDt, fxRng);
    const info = renderer.beginFrame(pixelCam, alpha, st.fxTime);
    audio.setListener(camera.x, camera.z, { w: info.view2[0] * info.texelWorld, h: info.view2[1] * info.texelWorld });
    if (inMatch) {
      sound.setMood(st.mood.name);
      sound.setPlace(st.place);
      const ci = Math.floor(st.match.time() / 300);
      if (ci !== st.weatherCycle) { st.weatherCycle = ci; fx.weather(pickWeather(ci, fxRng)); }
    }
    sound.update();
    view.updateFx(frameDt);
    // P3B: this frame's hits go to the scene (numbers, flash, hit-stop); P3C: the aim preview.
    if (inMatch && st.mirror && view.feedEvents && st.mirror.drainHits) view.feedEvents(st.mirror.drainHits(), feedOpts.damageNumbers);
    if (inMatch && flow.screen === 'match') updateAim();
    // G6 effects: camera, then update into the sink (lights and decals merge into the view's draw).
    fx.setCamera(info);
    const r = info.rect;
    placeView.rect[0] = r[0]; placeView.rect[1] = r[1]; placeView.rect[2] = r[2]; placeView.rect[3] = r[3];
    placeView.mood = st.mood.name;
    sink.lights.length = 0; sink.decals.length = 0;
    fx.update(inMatch && flow.screen !== 'match' ? 0 : frameDt, sink, placeView);
    decals.length = 0;
    const vw = viewWorld();
    for (const d of selection.decals(vw, rangeOf)) decals.push(d);
    drawExtra.self = playerMark(vw);
    const rival = inMatch && moments.rival >= 0 ? st.match.ctx.world.idx(moments.rival) : -1;
    drawExtra.rival = rival >= 0 && vw.f.seen[rival] && vw.f.simId[rival] === moments.rival ? rival : -1;
    // The team cue rings under every other hero (R5 P5F; always on since the hero-readability playtest)
    if (st.match && !st.cueOff) teamCue.decals(vw, st.match.player.team, drawExtra.self, decals, !!settings.get('colorblind'));
    drawPulse(inMatch && flow.screen === 'match' ? frameDt : 0);
    if (inMatch) drawFlares(flow.screen === 'match' ? frameDt : 0);
    if (inMatch) drawObjectiveMarks();
    if (inMatch) drawFountain(flow.screen === 'match' ? frameDt : 0);
    if (inMatch && st.practice && st.practice.update && flow.screen === 'match') st.practice.update(frameDt);
    for (const d of sink.decals) decals.push(d);
    overlaySrc.lights = view.lights; overlaySrc.world = vw;
    overlaySrc.rect[0] = r[0]; overlaySrc.rect[1] = r[1]; overlaySrc.rect[2] = r[2]; overlaySrc.rect[3] = r[3];
    for (const d of debug.decals(overlaySrc)) decals.push(d);
    drawExtra.dt = inMatch && flow.screen !== 'match' ? 0 : frameDt;
    drawExtra.tick = inMatch ? st.match.ctx.tick : st.tick;
    drawExtra.rect = onMap ? r : null;
    // R2b (GFX-perf, R2-CR-perf-2): statics use the view rect snapped out to a STATIC_SNAP grid, so the
    // static set (and the shadow cache key) changes only when the camera crosses a grid line, not in
    // most frames of a pan. The G-buffer view cull still drops the off-screen ones.
    if (onMap) {
      const sr = staticRect;
      sr[0] = Math.floor(r[0] / STATIC_SNAP) * STATIC_SNAP; sr[1] = Math.floor(r[1] / STATIC_SNAP) * STATIC_SNAP;
      sr[2] = Math.ceil(r[2] / STATIC_SNAP) * STATIC_SNAP; sr[3] = Math.ceil(r[3] / STATIC_SNAP) * STATIC_SNAP;
      drawExtra.staticRect = sr;
    } else drawExtra.staticRect = null;
    drawExtra.lights = sink.lights;
    view.draw(alpha, drawExtra);
    uiFrame.dt = frameDt;
    renderer.drawUI(drawUIHook);
    // The illustrated cover is opaque. Keep the scene warm for the first
    // frame and pass previews, then skip rendering hidden geometry.
    st.stats = renderer.endFrame(st.mode !== 'scene' && !st.match && uiArt.valley);
    input.consume();
    if (st.pendingPause) { st.pendingPause = false; if (st.match && flow.screen === 'match') { flow.open('pause', { time: st.match.time() }); afterFlow(); } }
    if (st.uiClick) { const c = st.uiClick; st.uiClick = null; if (c === 'title') setScreen('title'); else setScreen('scene', c); }
    const now = performance.now();
    st.cpuMs = now - t0;
    if (!o.test) { st.frameMs = st.lastFrame ? now - st.lastFrame : st.cpuMs; debug.frames.add(st.frameMs); }
    st.lastFrame = now;
    return st.stats;
  }
  // P3C aim preview (game/view/aim.js, aim.update(actions, hero, abilityInfo) -> selection.setPreview).
  // A guarded stub until the module lands (a dynamic import of a missing file logs a 404).
  const aimMod = createAim({ selection, input, pick: picker, pos: fxPos, canvas, attackRange: (id) => (st.match ? st.match.ctx.world.f.range[id & 4095] : 1), rank: (id, s) => (st.hud ? st.hud.m.player.abilities[SLOT_KEYS.indexOf(s)].rank : 1) });
  const previewInfo = (slot) => slot === st.heldItemSlot ? st.heldItemInfo : slotInfo(slot);
  function updateAim() {
    if (!st.match || st.overlay) { st.heldItemSlot = null; aimMod.clear(); return; }
    const hero = st.hud && st.hud.player ? st.hud.player : st.match.player;
    const stick = (st.touch && st.tc?.aiming) || pad.aiming;
    if (stick?.cancel) { aimMod.clear(); return; }
    if (stick && !stick.dir) stick.point = autoAim(st.match, st.match.player.id, stick.slot);
    const preview = aimMod.update(actions, hero, previewInfo, stick);
    if (preview.slot !== st.heldItemSlot) st.heldItemSlot = null;
  }
  const decals = [];
  const rangeOf = (i) => {
    if (st.match && st.mirror && viewWorld() === st.mirror) { const id = st.mirror.f.simId[i]; return id >= 0 ? st.match.ctx.world.f.range[id & 4095] : 6; }
    return 6;
  };
  const overlaySrc = { lights: null, world: null, rect: [0, 0, 0, 0], cell: CONFIG.hashCell };
  const drawExtra = { decals, dt: 0, tick: 0, rect: null, staticRect: null, lights: null, self: -1, rival: -1 };
  const STATIC_SNAP = 4, staticRect = [0, 0, 0, 0]; // world units (tiles)
  // The player's own hero (CR-game R2 5): a stepped ring at its feet in the faction color (a faction
  // ring inside a 1 px ink ring, so it reads on a busy ground and at night), and the view draws its
  // bar in the self color. -> the hero's index in the view world (-1: no match, dead, or mark off).
  // The index is kept between frames and checked against the sim id, so the search runs only on a change.
  const MARK_COLOR = [hex(FACTION_COLOR[0]), hex(FACTION_COLOR[1])];
  // R4 P4A request: a smaller self ring under the larger fighters (0.78/0.92 before).
  const markRing = { shape: 'ring', x: 0, z: 0, r: 0.62, color: null, alpha: 1 };
  const markInk = { shape: 'ring', x: 0, z: 0, r: 0.76, color: hex('#0b0e24'), alpha: 1 };
  let markIdx = -1;
  function playerMark(vw) {
    if (!st.match || !st.mirror || vw !== st.mirror || st.markOff) return -1;
    const f = vw.f, id = st.match.player.id;
    if (markIdx < 0 || markIdx >= vw.count || f.simId[markIdx] !== id) {
      markIdx = -1;
      for (let i = 0; i < vw.count; i++) if (f.simId[i] === id) { markIdx = i; break; }
    }
    if (markIdx < 0 || !f.alive[markIdx]) return -1;
    markRing.x = markInk.x = f.x[markIdx]; markRing.z = markInk.z = f.z[markIdx];
    // The radii were set under heroes at 1.15 times their height; they grow with the stage scale (track U:
    // 1.25 desktop, 1.35 phones), so the larger body does not cover the ring (mark.e2e, integration round 3).
    const k = (heroPhone ? HERO_STAGE_PHONE : HERO_STAGE) / 1.1; // a step past the body growth, so the ring shows as on 1275a414
    markRing.r = 0.62 * k; markInk.r = 0.76 * k;
    markRing.color = MARK_COLOR[st.match.player.team] || MARK_COLOR[0];
    decals.push(markInk, markRing);
    return markIdx;
  }
  const drawUIHook = () => drawUI(uiFrame);

  const loop = createLoop({
    step,
    render: (alpha, frameDt) => { frameInput(frameDt); render(alpha, frameDt); },
  });

  const onResize = () => { renderer.resize(); relayout(); };
  // Mobile browser chrome can resize 100dvh without a window resize event.
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      if (st.layout && (canvas.clientWidth !== st.layout.w || canvas.clientHeight !== st.layout.h)) onResize();
    }).observe(canvas);
  }
  coarse?.addEventListener?.('change', onResize);
  addEventListener('resize', onResize);
  renderer.onRestored(() => {
    // Everything with GL objects is rebuilt from its CPU copy: lighting, fog, the UI batch (shaders,
    // buffers, glyph atlas; R0a CR-code 1). Meshes come back with the renderer (restoreMeshes).
    lighting.restore();
    ui.batch.rebuild();
    fog = createFogTextures(gl, { mapW: CONFIG.map.w, mapH: CONFIG.map.h });
    renderer.setFog(fog);
    if (st.explored) fog.update(st.explored, null, 1);
    fogReplay();
    log.info('view rebuilt after context restore');
  });
  // The page goes silent and still when hidden (repo rule; engine/audio suspends itself).
  document.addEventListener('visibilitychange', () => {
    if (o.test) return;
    if (document.visibilityState === 'hidden') loop.pause(true); else loop.pause(false);
  });

  const app = {
    renderer, lighting, view, world, camera, selection, debug, ui, audio, input, actions, loop, events, commands, options: o, st,
    flow, settings, sound, fx, banners, feed, fountainCue, picker,
    get aim() { return aimMod.state; }, // the aim preview now (slot, shape): ITEMS checks read it
    get fog() { return fog; },
    get match() { return st.match; },
    get mirror() { return st.mirror; },
    get map() { return st.map; },
    get screen() { return current(); },
    step(n = 1) { for (let i = 0; i < n; i++) step(); },
    render,
    frameInput,
    command,
    setScreen,
    loadScene,
    practice,
    startMatch(p) {
      const m = startMatch(p);
      flow.go('match'); afterFlow();
      return m;
    },
    setSeed(n) { rng = createRng(n >>> 0); fxRng = rng.stream('fx'); o.seed = n >>> 0; },
    setTime(seconds) {
      if (st.match && st.mode !== 'scene') { st.match.rules.setTime(seconds); return; }
      st.moodBase = seconds; st.simTime = 0;
    },
    setMood(name) {
      if (!(name in MOOD_TIMES)) throw new Error(`unknown mood "${name}" (have: ${Object.keys(MOOD_TIMES).join(', ')})`);
      if (st.match && st.mode !== 'scene') {
        // Move the match clock to that mood within the current cycle.
        const t = st.match.time(), c = Math.floor(t / 300) * 300;
        st.match.rules.setTime(c + MOOD_TIMES[name]);
        return;
      }
      st.moodBase = MOOD_TIMES[name]; st.simTime = 0;
    },
    setQuality(name) {
      const was = renderer.quality;
      const dprWas = renderer.size.dpr;
      renderer.setQuality(name); lighting.setQuality(name);
      if (renderer.size.dpr !== dprWas) relayout(); // a quality with another buffer DPR cap (size.js canvasDpr)
      if (was !== renderer.quality && st.worldShown && !String(st.worldShown).startsWith('scene:')) view.setModels(models); // rebuild units at the new detail
    },
    // Frame figures: fps, frameMs, median and p95 come from frame-to-frame times in play mode and are
    // null under ?test (checks time frames themselves). cpuMs is the CPU time of one render() call,
    // rendererCpuMs the renderer's share of it.
    stats() {
      const s = st.stats || { draws: 0, tris: 0, lights: 0, particles: 0, cpuMs: 0, gpuMs: {} };
      const g = s.gpuMs || {};
      const gk = Object.keys(g);
      const live = !o.test && debug.frames.count > 0;
      return {
        fps: live ? debug.frames.fps() : null, frameMs: live ? st.frameMs : null, median: live ? debug.frames.median() : null, p95: live ? debug.frames.p95() : null,
        cpuMs: st.cpuMs, rendererCpuMs: s.cpuMs, animMs: view.stats.animMs, rigs: view.stats.rigs, gpuMs: g, passMs: s.passMs || null, shadowCached: !!s.shadowCached,
        gpuTotal: gk.length ? gk.reduce((a, k) => a + g[k], 0) : null, simMs: st.simMs, draws: s.draws, tris: s.tris,
        lights: lighting.stats().lights || s.lights, particles: s.particles, units: view.stats.units, quality: renderer.quality, low: renderer.size.low, scale: renderer.size.scale,
        thinkMs: st.match ? st.match.thinkMs : 0, matchSimMs: st.match ? st.match.simMs : 0,
        match: st.match ? st.match.stats() : null, groups: view.groups,
      };
    },
  };

  appRef = app;
  if (qualityWanted) { const q = qualityWanted; qualityWanted = null; app.setQuality(q); }
  relayout();
  st.uiClick = null;
  // A map scene waits for the map (app.ready).
  if (o.scene && !MAP_SCENES[o.scene]) setScreen('scene', o.scene); else showMenuWorld();
  render(1, 0);
  // Units animate once the pose tables are in; until then they draw as static stand-ins. The map is
  // built from code at boot (about 0.2 s); the menus show it once it is in.
  const tables = (o.animTables !== undefined ? Promise.resolve(o.animTables) : loadAnimTables())
    .then((units) => { view.setAnimTables(units); return true; })
    .catch((e) => { log.warn('pose tables not loaded: ' + (e && e.message)); return true; });
  // A failed map load shows the page's #fail note with Retry (a reload) and the arcade link, and the
  // menus never enter loading (R1 CR-code 5).
  const map = loadMap().catch((e) => {
    st.mapError = (e && e.message) || 'unknown error';
    log.error('map not loaded: ' + st.mapError);
    events.push({ tick: st.tick, type: 'mapError', message: st.mapError });
    if (typeof opts.onFail === 'function') opts.onFail('Hollow Crown could not load its map: ' + st.mapError);
  });
  app.ready = Promise.all([tables, map, soundReady, uiArt.ready]).then(() => {
    if (o.scene && MAP_SCENES[o.scene] && st.mapReady) setScreen('scene', o.scene);
    if (!st.match) render(1, 0);
    return true;
  });
  if (o.test) { installTestHooks(app); if (typeof window !== 'undefined') window.__hcApp = app; } // flow.e2e reads the sim queue
  else loop.start();
  log.info(`boot: ${o.test ? 'test' : 'play'} mode, quality ${renderer.quality}, low ${renderer.size.low.join('x')} x${renderer.size.scale}`);
  return app;
}
