// Map viewer (package G1): the whole of Ardenmere through the game renderer and lighting, one place
// at a time. Shows each place at its signature mood (BIBLE 18 item 2) and the Crownfall framing of the
// four mood shots. ?test: no animation loop; window.__map drives it (qa/hollow-crown/places.e2e.mjs).
// ?place=<id>&mood=<mood>&isolate opens a place.
// "One palette" fills the place map with the shown place, so the whole frame uses its 48 colors.
// Props and terrain chunks are culled to the camera's ground rect each frame (the map has about
// 1500 props); lights are culled to the rect grown by their radius.
import { createRenderer, createDrawList } from '../engine/render/index.js';
import { createLighting } from '../engine/light/index.js';
import { parseLevel } from '../engine/level/index.js';
import { buildRecipe } from '../engine/mesh/index.js';
import { buildMapScene } from '../game/content/map/scene.js';
import { PLACES, PLACE_INDEX, MOOD_SHOT } from '../game/content/places.js';
import { placeMood } from '../game/content/moods.js';
import { paletteSet, PALETTES } from '../game/content/palettes.js';
import { RECIPES } from '../game/content/models/props/index.js';

export const MOOD_TIMES = { dawn: 15, day: 60, dusk: 165, night: 240 };
const params = new URLSearchParams(location.search);
const TEST = params.has('test');
if (TEST) document.body.classList.add('test');
const canvas = document.getElementById('c');
const renderer = createRenderer(canvas, { test: TEST, quality: params.get('quality') || 'high' });
const lighting = createLighting(renderer.gl, renderer, { quality: renderer.quality });
renderer.setLighting(lighting);
const camera = renderer.createCamera();
const dl = createDrawList();

const st = { place: params.get('place') || 'crownfall', mood: params.get('mood') || null, isolate: params.has('isolate'), at: null, time: 0, zoom: 1, scene: null, level: null,
  lights: [], drawn: { chunks: 0, props: 0, lights: 0 } };
const field = paletteSet();
const PLACE = Object.fromEntries(PLACES.map((p) => [p.id, p]));

async function load() {
  const json = await (await fetch(new URL('../game/content/map/ardenmere.json', import.meta.url))).json();
  st.level = parseLevel(json);
  const scene = buildMapScene(st.level, { recipes: RECIPES, buildRecipe, flecks: !params.has('noflecks') });
  for (const t of scene.terrain) t.gpu = renderer.uploadMesh(t.mesh);
  for (const w of scene.waters) w.gpu = renderer.uploadMesh(w.mesh);
  for (const g of scene.props) g.gpu = g.mesh ? renderer.uploadMesh(g.mesh) : -1;
  st.scene = scene;
  applyPalette();
  return true;
}

function applyPalette() {
  const pm = st.scene.placeMap;
  let data = pm.data;
  if (st.isolate) data = new Uint8Array(pm.w * pm.h).fill(PLACE_INDEX[st.place] ?? 0);
  renderer.setPalette({ places: field, placeMap: { w: pm.w, h: pm.h, cell: pm.cell, data }, groundMap: st.scene.groundMap });
}

// Show a place (or any spot) at a mood. o: { at: [x, z], isolate, zoom }.
function show(place, mood, o = {}) {
  st.place = place;
  st.mood = mood || PLACE[place].signatureMood;
  st.at = o.at || PLACE[place].view;
  if (o.isolate !== undefined) st.isolate = !!o.isolate;
  if (o.zoom !== undefined) st.zoom = o.zoom;
  st.time = MOOD_TIMES[st.mood];
  applyPalette();
  syncUI();
}

const ms = {};
function render() {
  const sc = st.scene;
  if (!sc) return null;
  const mood = placeMood(lighting.moods.sample(st.time), st.place, ms);
  renderer.setMood(mood);
  lighting.setMood(mood);
  lighting.setTime(st.time);
  camera.setZoom(st.zoom);
  const [x, z] = st.at || PLACE[st.place].view;
  camera.setTarget(x, z, sc.heightAt(x, z));
  const info = renderer.beginFrame(camera, 1, st.time);
  const r = info.rect, pad = 4;
  dl.clear();
  let chunks = 0, props = 0;
  for (const t of sc.terrain) {
    const b = t.bounds;
    if (b[2] < r[0] - pad || b[0] > r[2] + pad || b[3] < r[1] - pad || b[1] > r[3] + pad) continue;
    dl.mesh(t.gpu, null, { id: 1 }); chunks++;
  }
  for (const g of sc.props) {
    if (g.gpu < 0) continue;
    const opts = { id: g.objectId };
    for (const inst of g.instances) {
      const ax = inst.at[0], az = inst.at[1], reach = 8;
      if (ax < r[0] - reach || ax > r[2] + reach || az < r[1] - reach || az > r[3] + reach) continue;
      dl.mesh(g.gpu, inst.xform, opts); props++;
    }
  }
  for (const w of sc.waters) dl.water(w.gpu, null, { id: 8 });
  st.lights.length = 0;
  for (const l of sc.lights) {
    if (l.torch && mood.torchesOn === false) continue;
    if (l.x < r[0] - l.radius || l.x > r[2] + l.radius || l.z < r[1] - l.radius || l.z > r[3] + l.radius) continue;
    st.lights.push(l);
  }
  renderer.submit(dl);
  renderer.addLights(st.lights);
  const stats = renderer.endFrame();
  st.drawn = { chunks, props, lights: st.lights.length };
  return stats;
}

// ---------- UI ----------
const selPlace = document.getElementById('place'), selMood = document.getElementById('mood'), chkIso = document.getElementById('isolate');
for (const p of PLACES) { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; selPlace.appendChild(o); }
function syncUI() { selPlace.value = st.place; selMood.value = st.mood; chkIso.checked = st.isolate; }
selPlace.onchange = () => show(selPlace.value, PLACE[selPlace.value].signatureMood);
selMood.onchange = () => { st.mood = selMood.value; st.time = MOOD_TIMES[st.mood]; };
chkIso.onchange = () => { st.isolate = chkIso.checked; applyPalette(); };
document.getElementById('moodShot').onclick = () => show('crownfall', st.mood || 'dusk', { at: MOOD_SHOT.view });
const keys = new Set();
addEventListener('keydown', (e) => {
  keys.add(e.key.toLowerCase());
  if (e.key === '+' || e.key === '=') st.zoom = Math.max(0, st.zoom - 1);
  if (e.key === '-') st.zoom = Math.min(2, st.zoom + 1);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('resize', () => renderer.resize());

function loop(now) {
  const speed = 0.4;
  if (!st.at) st.at = PLACE[st.place].view.slice();
  else st.at = st.at.slice();
  if (keys.has('arrowleft') || keys.has('a')) st.at[0] -= speed;
  if (keys.has('arrowright') || keys.has('d')) st.at[0] += speed;
  if (keys.has('arrowup') || keys.has('w')) st.at[1] -= speed;
  if (keys.has('arrowdown') || keys.has('s')) st.at[1] += speed;
  st.time = MOOD_TIMES[st.mood] + (now / 1000) % 1; // a little light flicker, the mood stays
  render();
  const d = st.drawn;
  document.getElementById('status').textContent = `${st.at[0].toFixed(1)}, ${st.at[1].toFixed(1)}  ${d.chunks} chunks, ${d.props} props, ${d.lights} lights`;
  requestAnimationFrame(loop);
}

// ---------- test API ----------
const read = (data) => ({ w: renderer.size.low[0], h: renderer.size.low[1], data: Array.from(data) });
const ready = load();
window.__map = {
  ready,
  places: () => PLACES.map((p) => ({ id: p.id, name: p.name, mood: p.signatureMood, view: p.view, colors: PALETTES[p.id].colors.length })),
  moodShot: () => ({ view: MOOD_SHOT.view.slice(), moods: MOOD_SHOT.moods.slice() }),
  show(place, mood, o) { show(place, mood, o); return render(); },
  render: () => render(),
  // The frame contains display pigments, not the source paint used for matching.
  palette: (id) => field[PLACE_INDEX[id]].display.slice(),
  readLowRes: () => read(renderer.readLowRes()),
  readPass: (name) => read(renderer.readPass(name)),
  debug: (flags) => renderer.setDebug(flags || {}),
  // World point -> low-res pixel [x, y], y from the top (readLowRes rows are bottom-up).
  project(x, y, z) {
    const s = camera.worldToScreen(x, y, z), m = (renderer.size.low[0] - renderer.size.view[0]) / 2;
    return [s[0] + m, s[1] + m];
  },
  // Lights drawn in the last frame, with their ground point on screen.
  lights: () => st.lights.map((l) => ({ x: l.x, y: l.y, z: l.z, steps: l.steps, radius: l.radius, torch: l.torch, place: l.place, ground: st.scene.heightAt(l.x, l.z) })),
  scene: () => st.scene,
  info: () => ({ place: st.place, mood: st.mood, at: st.at, isolate: st.isolate, drawn: { ...st.drawn }, low: renderer.size.low.slice(), quality: renderer.quality }),
};

ready.then(() => {
  show(st.place, st.mood || PLACE[st.place].signatureMood);
  if (!TEST) requestAnimationFrame(loop);
  else render();
});
