// Hollow Crown boot (ARCHITECTURE 8, package EI): renderer, lighting, fog, audio, input, UI, debug,
// the screen state machine and the frame loop.
// Screens now: `title` (engine testbed menu over the lane-dusk scene) and `scene` (a testbed scene).
// The match screens (side, pick, loading, match, result, pause, settings, howto) come with G5 and GI.
// URL: ?test (window.__hc, loop stepped by __hc.step), ?scene=<name>, ?seed=<n>, ?quality=high|medium|low,
// ?debug (F-key toggles and the perf HUD without ?test).
import { createLoop, createRng, CONFIG, createLog } from '../engine/core/index.js';
import { createRenderer } from '../engine/render/index.js';
import { createLighting, createFogTextures } from '../engine/light/index.js';
import { createInput, createActions, createPicker } from '../engine/input/index.js';
import { createUI, computeLayout, readSafeArea } from '../engine/ui/index.js';
import { createAudio } from '../engine/audio/index.js';
import { createDebug, DEBUG_KEYS } from '../engine/debug/index.js';
import { loadPoseTables, mergeTables } from '../engine/anim/index.js';
import { createSceneView, createStandinWorld, createGameCamera, createSelection, SCENES, SCENE_NAMES } from './view/index.js';
import { installTestHooks } from './test.js';

const log = createLog('main');
export const MOOD_TIMES = { dawn: 15, day: 60, dusk: 165, night: 240 };
const MENU = [['lane-dusk', 'LANE AT DUSK'], ['clash-night', 'CLASH AT NIGHT'], ['day', 'LANE BY DAY'], ['fight', 'FIGHT TEST']];
const MENU_TEXT = MENU.map((m) => m[1]);
const ANIM_DIR = new URL('./content/anim/', import.meta.url);

// Pose tables for the animated units (engine/anim). Resolves to the merged units, or null on failure
// (units then draw as static stand-ins).
export async function loadAnimTables(fetchFn = typeof fetch === 'function' ? fetch : null) {
  if (!fetchFn) return null;
  const idx = await (await fetchFn(new URL('index.json', ANIM_DIR))).json();
  const tables = [];
  for (const f of idx.files) tables.push(loadPoseTables(await (await fetchFn(new URL(f, ANIM_DIR))).json()));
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
  };
}

export function boot(canvas, opts = {}) {
  const o = { ...parseOptions(), ...opts };
  const renderer = createRenderer(canvas, { test: o.test, quality: o.quality || undefined });
  const gl = renderer.gl;
  const lighting = createLighting(gl, renderer, { quality: renderer.quality });
  renderer.setLighting(lighting);
  let fog = createFogTextures(gl, { mapW: CONFIG.map.w, mapH: CONFIG.map.h });
  const FOG_HIST = 256, FOG_DISCS = 64; // 25.6 s of 10 Hz fog updates, kept for a context restore
  const fogHist = { xyz: new Float32Array(FOG_HIST * FOG_DISCS * 3), count: new Uint8Array(FOG_HIST), dt: new Float32Array(FOG_HIST), head: 0, n: 0 };
  renderer.setFog(fog);

  const view = createSceneView(renderer, { seed: o.seed });
  const world = createStandinWorld(1024);
  view.setWorld(world);
  const pixelCam = renderer.createCamera();
  const camera = createGameCamera(pixelCam, { reducedMotion: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches });
  const selection = createSelection();
  const debug = createDebug({ renderer, lighting });
  const ui = createUI(gl);
  const audio = createAudio({ seed: o.seed });
  const input = createInput(canvas);
  const dpr = () => Math.min(2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
  const picker = createPicker(pixelCam, () => 0, () => view.pickList(), { cssPerLow: () => renderer.size.scale / dpr() });
  const actions = createActions(input, null, { pick: picker, relation: (id) => (world.f.team[id] === 0 ? 'ally' : 'enemy'), size: () => [canvas.clientWidth, canvas.clientHeight] });

  let rng = createRng(o.seed);
  let fxRng = rng.stream('fx');
  const events = createEventLog(4096);
  // Commands are kept for checks only (?test); the sim takes them from queueCommand when GI wires it.
  const commands = createEventLog(o.test ? 4096 : 1);
  const st = {
    screen: 'title', scene: null, tick: 0, simTime: 0, fxTime: 0, moodBase: MOOD_TIMES.dusk, moodFrozen: true,
    lastFrame: 0, frameMs: null, cpuMs: 0, simMs: 0, stats: null, layout: null, mood: null, uiClick: null,
  };

  // ---------- scenes ----------
  function loadScene(name) {
    const make = SCENES[name];
    if (!make) throw new Error(`unknown scene "${name}" (have: ${SCENE_NAMES.join(', ')})`);
    const s = make();
    world.clear();
    view.load(s.scene);
    for (const [kind, team, x, z, u] of s.units) world.spawn(kind, team, x, z, u || {});
    world.settle(); // attackers face their targets before the first frame
    camera.set(s.camera[0], s.camera[1]);
    st.moodBase = s.time; st.moodFrozen = true;
    st.scene = name;
    selection.select(-1);
    fog.reset();
    // Explored once, then the units' vision each 10 Hz update.
    st.explored = s.explored;
    fog.update(s.explored, null, 1);
    fogHist.n = 0;
    fogUpdate(1);
    events.push({ tick: st.tick, type: 'scene', name });
    return { name, units: world.count, statics: view.stats.statics };
  }

  // The fog state eases on the GPU (engine/light/fog.js) and has no CPU copy, so after a context loss
  // it cannot be rebuilt from the vision of this moment alone (R0b: clash-night came back 1902 lit
  // pixels off). Each update's discs go into a fixed ring (FOG_HIST updates, FOG_DISCS discs each, no
  // allocation per update) and the restore replays the ring. Older updates drop out of the ring; any
  // fog pixel whose vision held still for two updates no longer depends on them (ease 0.5 per update).
  function fogUpdate(dt) {
    const discs = view.fogDiscs(), h = fogHist, slot = (h.head + h.n) % FOG_HIST, base = slot * FOG_DISCS * 3;
    const n = Math.min(discs.length, FOG_DISCS);
    for (let k = 0; k < n; k++) { const d = discs[k]; h.xyz[base + k * 3] = d.x; h.xyz[base + k * 3 + 1] = d.z; h.xyz[base + k * 3 + 2] = d.r; }
    h.count[slot] = n; h.dt[slot] = dt;
    if (h.n < FOG_HIST) h.n++; else h.head = (h.head + 1) % FOG_HIST;
    fog.update(n === discs.length ? discs : h.xyz.subarray(base, base + n * 3), null, dt);
  }
  function fogReplay() {
    const h = fogHist;
    for (let k = 0; k < h.n; k++) {
      const slot = (h.head + k) % FOG_HIST, base = slot * FOG_DISCS * 3;
      fog.update(h.xyz.subarray(base, base + h.count[slot] * 3), null, k === 0 ? 1 : h.dt[slot]);
    }
  }

  function setScreen(name, sceneName) {
    if (name === 'scene') loadScene(sceneName);
    else if (name === 'title') loadScene('lane-dusk');
    st.screen = name;
    events.push({ tick: st.tick, type: 'screen', name });
  }

  // ---------- sim step (stand-in world until GI wires engine/sim and game/rules) ----------
  function step() {
    const t0 = performance.now();
    world.step(CONFIG.dt);
    st.tick++;
    st.simTime += CONFIG.dt;
    if (st.tick % 3 === 0) fogUpdate(0.1); // 10 Hz
    st.simMs = performance.now() - t0;
  }

  // ---------- commands ----------
  function command(c) {
    c = { tick: st.tick, ...c };
    switch (c.type) {
      case 'pan': camera.pan(c.dx || 0, c.dz || 0); break;
      case 'zoom': camera.zoomBy(c.step || 0); break;
      case 'center': camera.setFollowing(c.on); break;
      case 'cameraLock': camera.toggleLock(); break;
      case 'ranges': selection.setRanges(c.on); break;
      case 'select': selection.select(c.target ?? -1); break;
      case 'cancel': case 'pause': if (st.screen === 'scene') setScreen('title'); break;
      default: commands.push(c); events.push({ tick: st.tick, type: 'command', command: c });
    }
    return c;
  }

  // ---------- UI ----------
  function relayout() {
    st.layout = computeLayout({ w: canvas.clientWidth, h: canvas.clientHeight, dpr: dpr(), safe: readSafeArea(), scale: renderer.size.scale });
  }
  function drawUI(frameInput) {
    const L = st.layout;
    ui.begin({ layout: L, input: frameInput });
    if (st.screen === 'title') {
      // Title (locked ui-fx/title.webp): the name in the title font with the bevel outline, then one
      // menu panel with a tan-brass frame and an arrow cursor (R0b CR-style 15). The sigil is G5's.
      const big = L.uiW >= 200;
      const t = L.anchor('top', 10, 11, { margin: Math.max(4, L.uiLen(24)) });
      ui.label('HOLLOW CROWN', t.x + 5, t.y, { font: 'title', align: 'center', bevel: true, scale: big ? 2 : 1, id: 'title' });
      ui.label('ENGINE TESTBED', t.x + 5, t.y + (big ? 30 : 17), { align: 'center', color: 'dim', outline: true, id: 'subtitle' });
      const rowH = Math.max(11, L.uiLen(44));
      const m = ui.menuSize(MENU_TEXT, { rowH });
      const box = L.anchor('center', m.w, m.h, { dy: L.uiLen(20) });
      const hit = ui.menu('menu', box.x, box.y, MENU_TEXT, { rowH });
      if (hit >= 0) st.uiClick = MENU[hit][0];
      if (!ui.focus && !o.test) ui.setFocus('menu:0');
      const f = L.anchor('bottom', 10, 7, { margin: L.uiLen(10) });
      ui.label('THE MATCH COMES IN A LATER ROUND', f.x + 5, f.y, { align: 'center', color: 'dim', outline: true, id: 'footer' });
    } else {
      const bh = L.uiLen(44), bw = Math.max(bh, 34);
      const b = L.anchor('top-right', bw, bh);
      if (ui.button('back', b.x, b.y, bw, bh, 'BACK')) st.uiClick = 'title';
      if (!debug.flags.hud) {
        const a = L.anchor('top-left', 10, 7, { margin: 3 });
        ui.label(String(st.scene).toUpperCase(), a.x, a.y, { outline: true, id: 'scene-name' });
      }
    }
    if (debug.flags.hud) debug.hud(ui, L, app.stats());
    if (ui.back && st.screen === 'scene') st.uiClick = 'title';
    return ui.end();
  }

  // ---------- frame ----------
  function frameInput(frameDt) {
    input.poll();
    if (o.debug) for (const ev of input.events) if (ev.type === 'keydown' && (DEBUG_KEYS[ev.code] || ev.code === 'F5')) debug.toggleKey(ev.code);
    if (st.screen === 'scene') for (const c of actions.update({ tick: st.tick, dt: frameDt })) command(c);
  }

  function render(alpha = 1, frameDt = 1 / 60) {
    const t0 = performance.now();
    st.fxTime += frameDt;
    const cycle = st.moodFrozen ? st.moodBase : st.moodBase + st.simTime;
    st.mood = lighting.moods.sample(cycle);
    renderer.setMood(st.mood);
    lighting.setMood(st.mood);
    view.setMood(st.mood);
    lighting.setTime(st.fxTime);
    camera.update(frameDt, fxRng);
    const info = renderer.beginFrame(pixelCam, alpha, st.fxTime);
    audio.setListener(camera.x, camera.z, { w: info.view2[0] * info.texelWorld, h: info.view2[1] * info.texelWorld });
    view.updateFx(frameDt);
    // Decals and the overlay source are reused every frame (R0a CR-code 7).
    decals.length = 0;
    for (const d of selection.decals(world, rangeOf)) decals.push(d);
    overlaySrc.lights = view.lights; overlaySrc.world = world;
    const r = info.rect;
    overlaySrc.rect[0] = r[0]; overlaySrc.rect[1] = r[1]; overlaySrc.rect[2] = r[2]; overlaySrc.rect[3] = r[3];
    for (const d of debug.decals(overlaySrc)) decals.push(d);
    drawExtra.dt = frameDt; drawExtra.tick = st.tick;
    view.draw(alpha, drawExtra);
    uiFrame.events = input.events;
    renderer.drawUI(drawUIHook);
    st.stats = renderer.endFrame();
    input.consume();
    if (st.uiClick) { const c = st.uiClick; st.uiClick = null; if (c === 'title') setScreen('title'); else setScreen('scene', c); }
    const now = performance.now();
    // cpuMs: this function's own CPU time. frameMs: time from the last frame to this one, only when the
    // loop runs on its own (play mode); under ?test frames are driven by checks, so it stays null and
    // the frame stats are not fed (R0a CR-perf 7).
    st.cpuMs = now - t0;
    if (!o.test) { st.frameMs = st.lastFrame ? now - st.lastFrame : st.cpuMs; debug.frames.add(st.frameMs); }
    st.lastFrame = now;
    return st.stats;
  }
  const decals = [];
  const rangeOf = () => 6;
  const overlaySrc = { lights: null, world: null, rect: [0, 0, 0, 0], cell: CONFIG.hashCell };
  const drawExtra = { decals, dt: 0, tick: 0 };
  const uiFrame = { events: null };
  const drawUIHook = () => drawUI(uiFrame);

  const loop = createLoop({
    step,
    render: (alpha, frameDt) => { frameInput(frameDt); render(alpha, frameDt); },
  });

  const onResize = () => { renderer.resize(); relayout(); };
  addEventListener('resize', onResize);
  renderer.onRestored(() => {
    // Everything with GL objects is rebuilt from its CPU copy: lighting, fog, the UI batch (shaders,
    // buffers, glyph atlas; R0a CR-code 1). Meshes come back with the renderer (restoreMeshes).
    lighting.restore();
    ui.batch.rebuild();
    fog = createFogTextures(gl, { mapW: CONFIG.map.w, mapH: CONFIG.map.h });
    renderer.setFog(fog);
    // The world, the animators and the scene's meshes stay as they were (no reload, R0a CR-code 1):
    // only the fog textures are new, so mark the explored ground and replay the vision updates.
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
    get fog() { return fog; },
    step(n = 1) { for (let i = 0; i < n; i++) step(); },
    render,
    frameInput,
    command,
    setScreen,
    loadScene,
    setSeed(n) { rng = createRng(n >>> 0); fxRng = rng.stream('fx'); o.seed = n >>> 0; },
    setTime(seconds) { st.moodBase = seconds; st.simTime = 0; },
    setMood(name) {
      if (!(name in MOOD_TIMES)) throw new Error(`unknown mood "${name}" (have: ${Object.keys(MOOD_TIMES).join(', ')})`);
      st.moodBase = MOOD_TIMES[name]; st.simTime = 0;
    },
    setQuality(name) { renderer.setQuality(name); lighting.setQuality(name); },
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
        cpuMs: st.cpuMs, rendererCpuMs: s.cpuMs, animMs: view.stats.animMs, rigs: view.stats.rigs, gpuMs: g,
        gpuTotal: gk.length ? gk.reduce((a, k) => a + g[k], 0) : null, simMs: st.simMs, draws: s.draws, tris: s.tris,
        lights: lighting.stats().lights || s.lights, particles: s.particles, units: view.stats.units, quality: renderer.quality, low: renderer.size.low, scale: renderer.size.scale,
      };
    },
  };

  relayout();
  setScreen(o.scene ? 'scene' : 'title', o.scene);
  render(1, 0);
  // Units animate once the pose tables are in; until then they draw as static stand-ins.
  app.ready = (o.animTables !== undefined ? Promise.resolve(o.animTables) : loadAnimTables())
    .then((units) => { view.setAnimTables(units); return true; })
    .catch((e) => { log.warn('pose tables not loaded: ' + (e && e.message)); return true; });
  if (o.test) installTestHooks(app);
  else loop.start();
  log.info(`boot: ${o.test ? 'test' : 'play'} mode, quality ${renderer.quality}, low ${renderer.size.low.join('x')} x${renderer.size.scale}`);
  return app;
}
