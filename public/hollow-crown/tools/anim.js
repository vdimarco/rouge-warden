// Anim viewer (ARCHITECTURE 4.2): pick a unit and clip; play, step by pose step, scrub; side and front
// stick figures; a box-part stand-in model drawn as low-res pixels in the game camera; event marks on a
// timeline; foot slide meter; the reference sheet when the dev server serves /_refs/.
// Test hooks: window.__anim (ready, units, clips, select, playAll, slideTable, state).
import { CONFIG } from '../engine/core/index.js';
import {
  loadPoseTables, mergeTables, createRig, createAnimator, footSlide, strideClips, displayScaleFor, toWorld,
} from '../engine/anim/index.js';

const $ = (id) => document.getElementById(id);
const PX = CONFIG.pxPerTile, PITCH = CONFIG.pitchDeg * Math.PI / 180;
const CP = Math.cos(PITCH), SP = Math.sin(PITCH);
const errors = [];
const S = { units: {}, sets: {}, unit: null, clip: null, rig: null, anim: null, playing: true, place: { x: 0, z: 0, yaw: 0, scale: 1 },
  events: [], live: null, lastFrame: 0 };

// ---------- load ----------
async function load() {
  const idx = await (await fetch('../game/content/anim/index.json')).json();
  const loaded = [];
  for (const f of idx.files) {
    const t = loadPoseTables(await (await fetch('../game/content/anim/' + f)).json());
    for (const id of Object.keys(t.units)) S.sets[id] = f.replace(/\.json$/, '');
    loaded.push(t);
  }
  const m = mergeTables(loaded);
  if (m.errors.length) errors.push(...m.errors.map((e) => 'table: ' + e));
  S.warnings = m.warnings; // loader repairs (dips filled, default grips): shown under the slide table
  S.units = m.units;
  $('unit').innerHTML = Object.keys(S.units).map((id) => `<option>${id}</option>`).join('');
  slideTable();
}

function select(unitId, clipName) {
  const u = S.units[unitId];
  if (!u) throw new Error('no unit ' + unitId);
  if (S.unit !== u) {
    S.unit = u;
    $('unit').value = unitId;
    $('clip').innerHTML = Object.keys(u.clips).map((c) => `<option>${c}</option>`).join('');
    showRef(u);
  }
  clipName = clipName || (u.clips.idle ? 'idle' : Object.keys(u.clips)[0]);
  $('clip').value = clipName;
  S.clip = u.clips[clipName];
  S.rig = createRig(u);
  S.anim = createAnimator(S.rig, u.clips, { poseHz: $('posestep').checked ? u.poseHz : 0, feet: $('plant').checked ? undefined : false });
  S.anim.play(clipName, { fade: 0, loop: S.clip.loop || !!S.clip.stride });
  S.place = { x: 0, z: 0, yaw: moving() ? Math.PI / 2 : 0.45, scale: displayScaleFor(u) };
  S.events = []; S.live = { open: [], steps: [] };
  if (moving()) S.anim.setGroundSpeed(S.clip.stride / S.clip.length);
  advance(0);
  draw();
}

const moving = () => !!(S.clip && S.clip.stride && $('move').checked);

// ---------- update ----------
function advance(dt) {
  const a = S.anim, speed = moving() ? S.clip.stride / S.clip.length : 0;
  S.place.x += speed * dt;
  a.update(dt, { place: S.place });
  for (const e of a.events()) S.events.unshift(`${e.t.toFixed(3)}s ${e.name}${e.data ? ' ' + JSON.stringify(e.data) : ''}`);
  S.events.length = Math.min(S.events.length, 10);
  const m = S.rig.solve();
  for (let i = 0; i < m.length; i++) if (!Number.isFinite(m[i])) { errors.push(`${S.unit.id}.${S.clip.name}: bad matrix at t ${a.time}`); break; }
  liveSlide();
}

function liveSlide() {
  if (!S.anim.planter || !moving()) { S.live.text = moving() ? 'no foot planting on this unit' : 'not moving'; return; }
  const P = new Float32Array(3), W = new Float32Array(2);
  S.anim.planter.legs.forEach((l, i) => {
    S.rig.jointPos(l.end, P); toWorld(S.place, P[0], P[2], W);
    const o = S.live.open[i];
    if (l.planted) {
      if (!o) S.live.open[i] = { x: W[0], z: W[1], max: 0 };
      else o.max = Math.max(o.max, Math.hypot(W[0] - o.x, W[1] - o.z));
    } else if (o) { S.live.steps.unshift((o.max * PX).toFixed(2)); S.live.open[i] = null; }
  });
  S.live.steps.length = Math.min(S.live.steps.length, 8);
  const g = S.anim.gait;
  const gt = g ? `  stance ${g.map((d) => (d.stance ? 'down' : 'swing') + ' ' + d.beta.toFixed(2)).join(' / ')}, ${g[0].f.toFixed(2)} steps/s` : '';
  S.live.text = `last steps (px): ${S.live.steps.join(', ') || '-'}${gt}`;
}

// ---------- drawing: sticks ----------
const COL = { L: '#78c8ff', R: '#ff8c5a', C: '#e6e6e6', W: '#ffe650' };
function boneColor(n) {
  if (n === 'weapon') return COL.W;
  const s = n.slice(-1);
  return (s === 'L' || s === 'R') && n.length > 1 ? COL[s] : COL.C;
}

function drawSticks() {
  const c = $('stick'), g = c.getContext('2d'), rig = S.rig, H = S.unit.height;
  g.fillStyle = '#0e1018'; g.fillRect(0, 0, c.width, c.height);
  const k = (c.height - 30) / (H * 1.6), A = new Float32Array(3), B = new Float32Array(3);
  for (const [ox, ax, sg] of [[c.width * 0.25, 2, 1], [c.width * 0.75, 0, -1]]) {
    const oy = c.height - 14;
    g.strokeStyle = '#3c465e'; g.beginPath(); g.moveTo(ox - 110, oy); g.lineTo(ox + 110, oy); g.stroke();
    g.lineWidth = 2;
    for (let i = 0; i < rig.count; i++) {
      rig.jointPos(i, A); rig.tipPos(i, B);
      g.strokeStyle = boneColor(rig.names[i]);
      g.beginPath(); g.moveTo(ox + sg * A[ax] * k, oy - A[1] * k); g.lineTo(ox + sg * B[ax] * k, oy - B[1] * k); g.stroke();
      g.fillStyle = '#fff'; g.fillRect(ox + sg * A[ax] * k - 1, oy - A[1] * k - 1, 2, 2);
    }
    g.lineWidth = 1;
  }
}

// ---------- drawing: box-part stand-in, low-res software raster ----------
const LW = 128, LH = 96;
const img = new ImageData(LW, LH), zbuf = new Float32Array(LW * LH), ids = new Int16Array(LW * LH);
const LIGHT = norm([0.4, 0.8, 0.45]);
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function hexRgb(h) { return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); }

function thickness(n, H) {
  if (/^(spine|chest)$/.test(n)) return 0.11 * H;
  if (n === 'head') return 0.09 * H;
  if (n === 'root') return 0;
  if (/^(thigh|upperArm)/.test(n)) return 0.045 * H;
  return 0.035 * H;
}

function drawModel() {
  const rig = S.rig, H = S.unit.height, place = S.place, M = rig.world;
  // camera follows the unit, snapped to whole low-res pixels
  const camX = Math.round(place.x * PX) / PX, camZ = place.z;
  const sx = (x) => (x - camX) * PX + LW / 2;
  const sy = (y, z) => -(y * CP - (z - camZ) * SP) * PX + LH * 0.72;
  zbuf.fill(Infinity); ids.fill(-1);
  const d = img.data;
  for (let i = 0; i < LW * LH; i++) { d[i * 4] = 38; d[i * 4 + 1] = 44; d[i * 4 + 2] = 40; d[i * 4 + 3] = 255; }
  // ground tiles: a checker every tile, so foot slide reads against the ground
  for (let py = 0; py < LH; py++) for (let px = 0; px < LW; px++) {
    const wz = camZ + ((py - LH * 0.72) / PX) / SP, wx = camX + (px - LW / 2) / PX;
    if ((Math.floor(wx) + Math.floor(wz)) & 1) { const o = (py * LW + px) * 4; d[o] = 46; d[o + 1] = 54; d[o + 2] = 48; }
  }
  const W = new Float32Array(2);
  for (let j = 0; j < rig.count; j++) {
    const n = rig.names[j], t = rig.tip.subarray(j * 3, j * 3 + 3), len = Math.hypot(t[0], t[1], t[2]), w = thickness(n, H);
    if (len < 1e-4 || w <= 0) continue;
    const dir = [t[0] / len, t[1] / len, t[2] / len];
    const up = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const a = norm([dir[1] * up[2] - dir[2] * up[1], dir[2] * up[0] - dir[0] * up[2], dir[0] * up[1] - dir[1] * up[0]]);
    const b = [dir[1] * a[2] - dir[2] * a[1], dir[2] * a[0] - dir[0] * a[2], dir[0] * a[1] - dir[1] * a[0]];
    const corners = [];
    for (const s of [0, 1]) for (const u of [-1, 1]) for (const v of [-1, 1]) {
      const l = [t[0] * s + (a[0] * u + b[0] * v) * w, t[1] * s + (a[1] * u + b[1] * v) * w, t[2] * s + (a[2] * u + b[2] * v) * w];
      const o = j * 12;
      const mx = M[o] * l[0] + M[o + 1] * l[1] + M[o + 2] * l[2] + M[o + 3];
      const my = M[o + 4] * l[0] + M[o + 5] * l[1] + M[o + 6] * l[2] + M[o + 7];
      const mz = M[o + 8] * l[0] + M[o + 9] * l[1] + M[o + 10] * l[2] + M[o + 11];
      toWorld(place, mx, mz, W);
      corners.push([W[0], my * place.scale, W[1]]);
    }
    const col = hexRgb(boneColor(n));
    const faces = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
    for (const f of faces) {
      const p = f.map((i) => corners[i]);
      const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
      const nn = norm([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]);
      const lit = Math.abs(nn[0] * LIGHT[0] + nn[1] * LIGHT[1] + nn[2] * LIGHT[2]);
      const shade = lit > 0.66 ? 1 : lit > 0.33 ? 0.78 : 0.58; // three bands
      const rgb = col.map((c) => Math.round(c * shade));
      const s = p.map((q) => [sx(q[0]), sy(q[1], q[2]), -q[1] * SP - q[2] * CP]);
      tri(s[0], s[1], s[2], rgb, j); tri(s[0], s[2], s[3], rgb, j);
    }
  }
  // 1 px dark outline around the silhouette
  let drawn = 0;
  for (let py = 0; py < LH; py++) for (let px = 0; px < LW; px++) {
    const i = py * LW + px;
    if (ids[i] >= 0) { drawn++; continue; }
    if ((px > 0 && ids[i - 1] >= 0) || (px < LW - 1 && ids[i + 1] >= 0) || (py > 0 && ids[i - LW] >= 0) || (py < LH - 1 && ids[i + LW] >= 0)) {
      d[i * 4] = 12; d[i * 4 + 1] = 10; d[i * 4 + 2] = 16;
    }
  }
  S.modelPixels = drawn;
  const c = $('model'), g = c.getContext('2d');
  if (c.width !== LW) { c.width = LW; c.height = LH; }
  g.putImageData(img, 0, 0);
}

function tri(a, b, c, rgb, id) {
  const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), maxX = Math.min(LW - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), maxY = Math.min(LH - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (Math.abs(area) < 1e-9) return;
  const d = img.data;
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const px = x + 0.5, py = y + 0.5;
    const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
    const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
    const w2 = 1 - w0 - w1;
    if (w0 < 0 || w1 < 0 || w2 < 0) continue;
    const z = a[2] * w0 + b[2] * w1 + c[2] * w2, i = y * LW + x;
    if (z >= zbuf[i]) continue;
    zbuf[i] = z; ids[i] = id;
    d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2];
  }
}

// ---------- drawing: timeline, info ----------
function drawTimeline() {
  const c = $('timeline'), g = c.getContext('2d'), clip = S.clip, L = clip.length, w = c.width - 20;
  const X = (t) => 10 + (t / L) * w;
  g.fillStyle = '#0e1018'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#3c465e'; g.beginPath(); g.moveTo(10, 28); g.lineTo(10 + w, 28); g.stroke();
  // pose steps
  g.fillStyle = '#2a3046';
  const hz = S.unit.poseHz;
  for (let t = 0; t <= L + 1e-9; t += 1 / hz) g.fillRect(Math.round(X(t)), 24, 1, 8);
  g.fillStyle = '#e6e6e6';
  for (const k of clip.keys) g.fillRect(Math.round(X(k.t)) - 1, 18, 3, 20);
  g.font = '10px monospace';
  let row = 0;
  for (const e of clip.events) {
    const hot = e.name === 'hit' || e.name === 'release';
    g.fillStyle = hot ? '#ff5a4a' : '#ffb347';
    g.fillRect(Math.round(X(e.t)), 4, 2, 14);
    g.fillText(e.name, Math.round(X(e.t)) + 3, 12 + (row++ % 2) * 30);
  }
  g.fillStyle = '#7cf'; g.fillRect(Math.round(X(S.anim.time)), 0, 2, c.height);
  $('scrub').value = String(Math.round((S.anim.time / L) * 1000));
}

function drawInfo() {
  const c = S.clip, u = S.unit, key = c.keys.filter((k) => k.t <= S.anim.time + 1e-9).pop();
  const lines = [
    `${u.id} (${S.sets[u.id]}, rest ${u.restPose}) ${c.name}: ${c.length}s ${c.loop ? 'loop' : 'once'}  poseHz ${u.poseHz}`,
    `t ${S.anim.time.toFixed(3)}  rate ${S.anim.rate.toFixed(2)}  measured ${!!c.measured}`,
    c.stride ? `stride ${c.stride} tiles per cycle (${(c.stride / c.length).toFixed(2)} tiles/s), display scale ${S.place.scale.toFixed(2)}` : '',
    c.hitAt != null ? `hitAt ${c.hitAt} (${(c.hitAt / c.length * 100).toFixed(1)}%)` : '',
    c.releaseAt != null ? `releaseAt ${c.releaseAt} (${(c.releaseAt / c.length * 100).toFixed(1)}%)` : '',
    c.next ? `next ${c.next}` : c.nextIf ? `next ${c.nextIf.clip} ${c.nextIf.when}` : '',
    key ? `key ${key.t}: ${key.ref}${key.frame != null ? ' frame ' + key.frame : ''}` : '',
    'events:', ...S.events,
  ];
  $('info').textContent = lines.filter(Boolean).join('\n');
  $('live').textContent = S.live.text || '';
}

function draw() { drawSticks(); drawModel(); drawTimeline(); drawInfo(); }

// ---------- slide table ----------
function slideTable() {
  const rows = [];
  $('slide').insertAdjacentHTML('beforeend', '<tr><th>clip</th><th>slide</th><th>skate</th><th></th><th>stance</th><th>cycles/s</th><th>sweep/reach</th><th>swing px/pose</th></tr>');
  for (const u of Object.values(S.units)) for (const c of strideClips(u)) {
    const r = footSlide(u, c), g = r.gait;
    const v = r.legs === 0 ? ['na', 'n/a (glides)'] : r.maxPx <= 1 && r.skatePx <= 1 ? ['pass', 'pass'] : ['fail', 'over'];
    rows.push({ unit: u.id, clip: c, px: r.maxPx, skatePx: r.skatePx, verdict: v[1], beta: g.beta, f: g.f, sweep: g.sweepRatio, swingPx: g.swingPx });
    const gc = r.legs ? `<td>${g.beta.toFixed(2)}</td><td>${g.f.toFixed(2)}</td><td>${g.sweepRatio.toFixed(2)}</td><td>${g.swingPx.toFixed(1)}</td>` : '<td></td><td></td><td></td><td></td>';
    $('slide').insertAdjacentHTML('beforeend', `<tr data-unit="${u.id}" data-clip="${c}"><td>${u.id}.${c}</td><td>${r.maxPx.toFixed(2)} px</td><td>${r.skatePx.toFixed(2)} px</td><td class="${v[0]}">${v[1]}</td>${gc}</tr>`);
  }
  if (S.warnings && S.warnings.length) {
    $('slide').insertAdjacentHTML('afterend', `<p id="warnings">loader repairs: ${S.warnings.map((w) => w.replace(/</g, '&lt;')).join('; ')}</p>`);
  }
  S.slide = rows;
}

// ---------- reference ----------
function showRef(u) {
  const body = $('refbody');
  const sheet = (u.sheet || '').split(' ')[0].replace(/^refs\//, '');
  const motion = `/_refs/motion/${S.sets[u.id]}/${u.id}-${'run'}.webp`;
  const list = [...new Set([sheet && '/_refs/' + sheet, u.id === 'mirrow' && '/_refs/locked/heroes-2/mirrow-poses.webp'].filter(Boolean))];
  body.textContent = '';
  if (!list.length) { body.textContent = 'no reference named'; return; }
  for (const src of list) {
    const im = new Image();
    im.alt = src; im.onerror = () => { im.remove(); if (!body.querySelector('img')) body.textContent = 'reference not served (use node games/hollow-crown/tools/serve.mjs)'; };
    im.src = src; body.appendChild(im);
  }
  const m = new Image();
  m.onload = () => body.appendChild(m);
  m.src = motion; // contact sheet, only when the motion clips exist
}

// ---------- loop and controls ----------
function frame(now) {
  const dt = Math.min(0.1, (now - (S.lastFrame || now)) / 1000) * +$('speed').value;
  S.lastFrame = now;
  if (S.playing && S.anim) { advance(dt); draw(); }
  requestAnimationFrame(frame);
}

function bind() {
  $('unit').onchange = () => select($('unit').value);
  $('clip').onchange = () => select(S.unit.id, $('clip').value);
  for (const id of ['move', 'plant', 'posestep']) $(id).onchange = () => select(S.unit.id, S.clip.name);
  $('play').onclick = () => { S.playing = !S.playing; $('play').textContent = S.playing ? 'pause' : 'play'; };
  $('step').onclick = () => { S.playing = false; $('play').textContent = 'play'; advance(1 / S.unit.poseHz); draw(); };
  $('scrub').oninput = () => {
    S.playing = false; $('play').textContent = 'play';
    const t = (+$('scrub').value / 1000) * S.clip.length;
    S.anim.play(S.clip.name, { fade: 0 }); S.anim.update(t, { place: S.place }); S.anim.events();
    S.rig.solve(); draw();
  };
  addEventListener('keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); $('play').click(); } if (e.code === 'Period') $('step').click(); });
}

// ---------- test hooks ----------
window.__anim = {
  errors,
  ready: null,
  units: () => Object.keys(S.units),
  clips: (id) => Object.keys(S.units[id].clips),
  select: (u, c) => { select(u, c); return window.__anim.state(); },
  state: () => ({ unit: S.unit && S.unit.id, clip: S.clip && S.clip.name, time: S.anim && S.anim.time, modelPixels: S.modelPixels, live: S.live && S.live.steps.slice() }),
  slideTable: () => S.slide,
  pause: () => { S.playing = false; },
  // Play every clip of every unit for its length (or one cycle) at 30 Hz, drawing each frame.
  playAll() {
    S.playing = false;
    const out = [];
    for (const id of Object.keys(S.units)) for (const c of Object.keys(S.units[id].clips)) {
      select(id, c);
      const n = Math.ceil(S.clip.length * 30) + 2;
      let minPx = Infinity, evs = 0;
      for (let i = 0; i < n; i++) { advance(1 / 30); draw(); minPx = Math.min(minPx, S.modelPixels); evs = S.events.length; }
      out.push({ unit: id, clip: c, frames: n, minModelPixels: minPx, events: evs });
    }
    return out;
  },
};

window.__anim.ready = load().then(() => {
  bind();
  select('brannoc', 'run');
  requestAnimationFrame(frame);
  return true;
}).catch((e) => { errors.push(String(e && e.stack || e)); throw e; });
