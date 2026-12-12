// Effect viewer, package G6: boots the game page on a testbed scene and wires createFx into the frame,
// the way GI wires it into the match. `?test` (used by qa/hollow-crown/fx.e2e.mjs) steps by ticks;
// without it the loop runs and the list plays the chosen effect again every few seconds.
// window.__fx = { app, fx, ready, play(id, at), step(n), center(), project(x, y, z), clearUnits(), stage(),
//   stats() }.
import { boot } from '../main.js';
import { createFx, FX } from './index.js';
import { ground } from '../view/standins.js';

const params = new URLSearchParams(location.search);
const test = params.has('test');
const canvas = document.getElementById('game');
const app = boot(canvas, { test, debug: test, scene: params.get('scene') || 'clash-night' });
const { renderer, view, world } = app;

const out = [0, 0, 0];
const fx = createFx({
  reducedMotion: false,
  others: [view.particles],
  heightAt: () => 0,
  pos(id, o) {
    if (id < 0 || id >= world.count || !world.f.alive[id]) return false;
    o[0] = world.f.x[id]; o[1] = 0; o[2] = world.f.z[id];
    return true;
  },
  info(id) {
    if (id < 0 || id >= world.count) return null;
    return { kind: '', team: world.f.team[id], faction: world.f.team[id] === 1 ? 'veilwood' : 'emberhold' };
  },
});
const sink = { lights: [], decals: [], shake: (px, s) => app.camera.shake(px, s) };
const placeView = { rect: [0, 0, 0, 0], mood: 'night', placeAt: () => params.get('place') || 'reedmarch', water: () => false, heightAt: () => 0, warm: [], perches: [], smokers: [], units: { n: 0, xz: new Float32Array(0) } };
let camInfo = null;

// Hooks: the camera info for the pen, fx update after the view's own particles, lights and decals
// into the view's draw, the fx stores into the effects pass.
const beginFrame = renderer.beginFrame.bind(renderer);
renderer.beginFrame = (cam, alpha, time) => {
  camInfo = beginFrame(cam, alpha, time);
  fx.setCamera(camInfo);
  const r = camInfo.rect;
  placeView.rect[0] = r[0]; placeView.rect[1] = r[1]; placeView.rect[2] = r[2]; placeView.rect[3] = r[3];
  placeView.mood = (app.st.mood && app.st.mood.name) || 'night';
  return camInfo;
};
const updateFx = view.updateFx.bind(view);
view.updateFx = (dt) => {
  updateFx(dt);
  sink.lights.length = 0; sink.decals.length = 0;
  fx.update(dt, sink, placeView);
};
const draw = view.draw.bind(view);
view.draw = (alpha, extra = {}) => {
  const lights = extra.lights ? extra.lights.concat(sink.lights) : sink.lights;
  const decals = extra.decals ? extra.decals.concat(sink.decals) : sink.decals;
  return draw(alpha, { ...extra, lights, decals });
};
const drawEffects = renderer.drawEffects.bind(renderer);
const stores = [view.particles, ...fx.stores];
renderer.drawEffects = (f) => drawEffects({ ...f, particles: stores });

// The effect stage: the camera target, so effects play in the middle of the view.
function center() { return [app.camera.x, app.camera.z]; }

window.__fx = {
  app, fx, FX, sink, view: placeView,
  ready: app.ready,
  center,
  // at: { dx, dz } offset of the point from the centre; from: [dx, dz] offset of the caster.
  play(id, at = {}) {
    const [cx, cz] = center();
    const from = at.from || [-3, 0];
    return fx.play(id, { x: cx + (at.dx || 0), z: cz + (at.dz || 0), fromX: cx + from[0], fromZ: cz + from[1],
      tx: at.tx !== undefined ? cx + at.tx : undefined, tz: at.tz !== undefined ? cz + at.tz : undefined, rank: at.rank || 1, team: at.team || 0 });
  },
  step(n = 1) { return window.__hc.step(n); },
  project: (x, y, z) => window.__hc.project(x, y, z),
  clearUnits() { world.clear(); },
  // A plain dark ground patch at the B-05 zoom (the clash-night camera, palette and night mood) with
  // nothing else on it: no lane paving, props, scene bolts or units, so a strip shows only the effect
  // (CR-style R1 finding 18).
  stage() {
    app.loadScene('clash-night');
    world.clear();
    const [cx, cz] = center();
    view.load({ statics: [{ mesh: 'fx-stage-ground', make: () => ground({ size: 40, div: 20, center: [cx, cz], colors: { grass: '#21372c' } }), opts: { id: 1 } }],
      waters: [], lights: [], emitters: [], vision: [], numbers: [] });
    fx.clear();
    fx.weather('clear');
  },
  weather(id) { fx.weather(id); },
  stats() { return { ...fx.stats(), view: view.particles.count, sinkLights: sink.lights.length, lightSteps: sink.lights.map((l) => l.steps), renderer: app.stats() }; },
};

if (!test) {
  const sel = document.getElementById('fx');
  for (const id of Object.keys(FX).sort()) { const o = document.createElement('option'); o.value = o.textContent = id; sel.appendChild(o); }
  let last = -1e9;
  const tick = (t) => {
    if (t - last > 4000) { last = t; window.__fx.play(sel.value, { dx: 2, dz: 0, from: [-4, 0] }); }
    requestAnimationFrame(tick);
  };
  sel.addEventListener('change', () => { fx.clear(); last = -1e9; });
  requestAnimationFrame(tick);
}
