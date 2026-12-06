// ?test hooks and window.__hc (ARCHITECTURE 6, package EI). With ?test the loop does not run on its
// own: checks drive it with __hc.step (software WebGL is slow). Music never starts on its own.
// Parts that need later packages (start a match, gold, levels) answer { ok: false, reason }.
import { SCENE_NAMES, LATER_SCENES } from './view/index.js';
import { CONFIG } from '../engine/core/index.js';

const PASSES = ['albedo', 'normal', 'id', 'material', 'depth', 'lit', 'glow', 'edges', 'water', 'final'];
const later = (what, pkg) => ({ ok: false, reason: `${what} needs ${pkg} (not built yet)` });

export function installTestHooks(app) {
  const { renderer, world, camera, debug, audio, events } = app;
  const read = (data) => ({ w: renderer.size.low[0], h: renderer.size.low[1], data: Array.from(data) });

  const hc = {
    ready: app.ready || Promise.resolve(true),
    state() {
      const f = world.f, units = [];
      world.each((i) => units.push({ id: i, kind: f.kind[i], team: f.team[i], x: f.x[i], z: f.z[i], hp: f.hp[i], yaw: f.yaw[i], target: f.tgt ? f.tgt[i] : -1, attack: f.atkEvery ? f.atkEvery[i] : 0 }));
      const m = app.st.mood || {};
      return {
        screen: app.st.screen, scene: app.st.scene, tick: app.st.tick, time: app.st.simTime,
        mood: m.name || null, cycle: app.st.moodFrozen ? app.st.moodBase : app.st.moodBase + app.st.simTime,
        teams: [0, 1], heroes: units.filter((u) => u.kind === 'hero').map((u) => ({ ...u, mana: 0, level: 1, gold: 0, items: [], alive: true })),
        units, structures: [], score: [0, 0], winner: null,
      };
    },
    // Advance the sim n ticks, then draw one frame (alpha 1, frame time n ticks).
    step(n = 1) {
      app.frameInput(n * CONFIG.dt);
      app.step(n);
      return app.render(1, n * CONFIG.dt);
    },
    render() { return app.render(1, 0); },
    setSeed: (n) => app.setSeed(n),
    setTime: (s) => app.setTime(s),
    setMood: (name) => app.setMood(name),
    setQuality(name) { app.setQuality(name); return renderer.quality; },
    setZoom(i) { camera.setZoom(i); return camera.zoom; },
    start: () => later('a match', 'G3, G4 and GI'),
    scene(name) { app.setScreen('scene', name); app.render(1, 0); return { name, units: world.count, stats: app.stats() }; },
    scenes: () => ({ built: SCENE_NAMES.slice(), later: LATER_SCENES.slice() }),
    title() { app.setScreen('title'); return app.render(1, 0); },
    command: (order) => app.command(order),
    commands: () => app.commands.since(0),
    spawn(kind, team, x, z, o) { return world.spawn(kind, team, x, z, o || {}); },
    kill(id) { world.kill(id); events.push({ tick: app.st.tick, type: 'kill', id }); },
    give: () => later('gold', 'G3'),
    level: () => later('levels', 'G3'),
    camera(x, z) { camera.set(x, z); return camera.info(); },
    cameraInfo() {
      const c = renderer.camera;
      return { snapped: c.snapped.slice(), frac: c.frac.slice(), texelWorld: c.texelWorld, lowRes: renderer.size.low.slice(), scale: renderer.size.scale, target: [camera.x, camera.z], zoom: camera.zoom };
    },
    // World point -> low-res buffer pixel [x, y], y from the top (readLowRes rows are bottom-up).
    project(x, y, z) {
      const s = camera.pixel.worldToScreen(x, y, z), m = (renderer.size.low[0] - renderer.size.view[0]) / 2;
      return [s[0] + m, s[1] + m];
    },
    readLowRes: () => read(renderer.readLowRes()),
    readPass(name) {
      if (!PASSES.includes(name)) throw new Error(`readPass: unknown pass ${name} (${PASSES.join(', ')})`);
      return read(renderer.readPass(name));
    },
    passes: () => PASSES.slice(),
    stats: () => app.stats(),
    debug: (flags) => debug.set(flags || {}),
    // App events and the world log (attack starts and hits), by tick.
    events(since = 0) {
      const out = events.since(since);
      if (world.log) for (const e of world.log(since)) out.push(e);
      return out.sort((a, b) => a.tick - b.tick);
    },
    // Animation of world unit id: { unit, clip, time, rate, mode, scale, springs, chains, events } or null.
    anim: (id) => app.view.animOf(id),
    // Animation events since a tick: [{ tick, id, name, clip, t }].
    animEvents: (since = 0) => app.view.animEvents(since),
    audio: () => audio.info(),
    limits: () => debug.limits(),
    ui: () => app.ui.widgets.map((w) => ({ ...w, css: app.st.layout.cssRect(w) })),
    layout: () => { const L = app.st.layout; return { name: L.name, k: L.k, w: L.w, h: L.h, dpr: L.dpr, uiW: L.uiW, uiH: L.uiH, safe: { ...L.safe }, cssPerUi: L.cssPerUi }; },
    // Scene report for checks: what the frame holds.
    report() {
      const s = app.stats(), v = app.view;
      return { scene: app.st.scene, units: v.stats.units, rigs: v.stats.rigs, lights: v.lights.length, particles: v.particles.count, numbers: v.numbers, statics: v.stats.statics, draws: s.draws, tris: s.tris, quality: renderer.quality, fog: !!app.fog, shadows: renderer.debug.shadows };
    },
  };
  window.__hc = hc;
  return hc;
}
