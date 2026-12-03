// Asset viewer: draws a rig with the real renderer and lights, in side, top and 3D views.
// URL: ?rig=<url of rig json>&view=side|top|3d&palette=B1&bare&test (test: no loop, stepped, use window.__viewer)
// window.__viewer = { ready, loadRig(json), capture({clip,frame}) -> png data URL, draw(), renderer }
import { createRenderer } from '/engine/render/index.js';
import { loadLenient } from '../lib/clipcheck.js';
import { createAnimator } from '/engine/anim/animator.js';

const q = new URLSearchParams(location.search);
const test = q.has('test');
const bare = q.has('bare');
const $ = (id) => document.getElementById(id);
const canvas = $('c');
const state = { rig: null, anim: null, clip: null, t: 0, playing: !test, view: q.get('view') || 'side', palette: q.get('palette') || 'B1', zoom: Number(q.get('zoom') || (test ? 1 : 3)), light: { x: 200, y: 120 }, lz: 24 };
$('view').value = state.view; $('palette').value = state.palette; $('zoom').value = String(state.zoom);

const renderer = createRenderer(canvas, { test, palette: state.palette, quality: 'high' });
const VIEWMAP = { side: 'side', top: 'plan', '3d': 'solid' };

function say(m) { $('msg').textContent = m; }

// Rig list: the content folder is optional. A missing index.json is fine.
async function fillRigList() {
  const sel = $('rigSel');
  sel.innerHTML = '<option value="">(pick)</option>';
  try {
    const r = await fetch('/engine/content/rigs/index.json');
    if (!r.ok) return;
    for (const id of await r.json()) { const o = document.createElement('option'); o.value = `/engine/content/rigs/${id}.json`; o.textContent = id; sel.appendChild(o); }
  } catch { /* no content folder yet */ }
}

function setRig(json) {
  // The viewer shows a rig even when a loop is bad (the clip viewer reports that). Other rig errors stop here.
  const lr = loadLenient(json);
  if (lr.fatal) throw new Error(lr.fatal.message);
  const rig = lr.rig;
  state.rig = rig;
  state.anim = createAnimator(rig);
  const cs = $('clip');
  cs.innerHTML = '';
  for (const id of rig.clips.keys()) { const o = document.createElement('option'); o.textContent = id; cs.appendChild(o); }
  state.clip = rig.clips.size ? [...rig.clips.keys()][0] : null;
  if (state.clip) state.anim.play(state.clip, { blend: 0, restart: true });
  state.t = 0;
  // Pick the view that matches the rig.
  const v = rig.view === 'top' ? 'top' : rig.view === '3d' ? '3d' : 'side';
  state.view = v; $('view').value = v;
  say(`${rig.id}: ${rig.parts.length} parts, ${rig.bones.length} bones, ${rig.clips.size} clips`);
}

function pose() {
  const a = state.anim;
  if (!state.clip) return a.pose();
  if (test || !state.playing) return a.poseAt(state.clip, state.t);
  return a.pose();
}

function draw() {
  const r = renderer;
  const view = VIEWMAP[state.view];
  const cam = { x: 0, y: 0, zoom: state.zoom, view };
  const shapes = [];
  // Bare mode (?bare) draws the body alone, for the compare tool. Else a backdrop, and a floor strip in side view.
  if (!bare) shapes.push({ type: 'rbox', x: 240, y: 135, w: 480, h: 270, r: 0, ramp: 'bg', normalMode: 'flat', z: -50 });
  if (!bare && state.view === 'side') shapes.push({ type: 'rbox', x: 240, y: 200, w: 480, h: 20, r: 0, ramp: 'metal', normalMode: 'edge', bevel: 2, z: -10, mask: 'outline' });
  const lights = [
    { x: state.light.x, y: state.light.y, z: state.lz, color: '#5ff3ff', radius: 110, intensity: 1.1, shadow: false },
    { x: 80, y: 60, z: 30, color: '#ffd08a', radius: 160, intensity: 0.5 },
  ];
  if (state.rig) {
    const p = pose();
    const origin = { x: 240, y: state.view === 'side' ? 190 : 135 };
    shapes.push(...state.anim.toShapes(p, origin, {}));
    lights.push(...state.anim.toLights(p, origin, {}));
  }
  r.begin({ camera: cam, time: state.t, dt: 1 / 60, palette: state.palette, ambient: [0.3, 0.32, 0.34], lights });
  r.drawShape(shapes);
  r.end();
}

// A frame as a PNG data URL (480x270, the low-res picture, no upscale).
function capture(o = {}) {
  if (o.clip && state.rig) { state.clip = o.clip; $('clip').value = o.clip; }
  if (state.clip && o.frame !== undefined) state.t = o.frame / state.rig.clips.get(state.clip).fps;
  const keep = state.zoom; state.zoom = 1;
  draw();
  state.zoom = keep;
  const px = renderer.readPixels(0, 0, 480, 270);
  const c = document.createElement('canvas'); c.width = 480; c.height = 270;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px), 480, 270), 0, 0);
  return c.toDataURL('image/png');
}

async function loadFromUrl(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('rig not found: ' + url);
  setRig(await r.json());
}

function wire() {
  $('rigSel').onchange = (e) => e.target.value && loadFromUrl(e.target.value).catch((x) => say(x.message));
  $('file').onchange = async (e) => { const f = e.target.files[0]; if (f) { try { setRig(JSON.parse(await f.text())); } catch (x) { say(x.message); } } };
  $('view').onchange = (e) => { state.view = e.target.value; };
  $('palette').onchange = (e) => { state.palette = e.target.value; renderer.setPalette(state.palette); };
  $('clip').onchange = (e) => { state.clip = e.target.value; state.t = 0; state.anim.play(state.clip, { blend: 0.1, restart: true }); };
  $('zoom').onchange = (e) => { state.zoom = Number(e.target.value); };
  $('lz').oninput = (e) => { state.lz = Number(e.target.value); };
  $('play').onclick = () => { state.playing = !state.playing; $('play').textContent = state.playing ? 'pause' : 'play'; };
  const step = (d) => { if (!state.clip) return; const c = state.rig.clips.get(state.clip); state.playing = false; $('play').textContent = 'play'; state.t = Math.max(0, Math.min(c.duration, state.t + d / c.fps)); };
  $('stepb').onclick = () => step(-1); $('stepf').onclick = () => step(1);
  canvas.addEventListener('mousemove', (e) => {
    const b = canvas.getBoundingClientRect();
    state.light.x = (e.clientX - b.left) / b.width * 480; state.light.y = (e.clientY - b.top) / b.height * 270;
  });
}

const ready = renderer.ready.then(async () => {
  await fillRigList();
  if (q.get('rig')) await loadFromUrl(q.get('rig'));
  draw();
  if (!test) {
    wire();
    renderer.resize(innerWidth, innerHeight - 40);
    addEventListener('resize', () => renderer.resize(innerWidth, innerHeight - 40));
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (state.rig && state.playing) { state.anim.update(dt); state.t = state.anim.t; }
      draw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
});

window.__viewer = { ready, loadRig: async (json) => { setRig(json); }, capture, draw, renderer, state };
