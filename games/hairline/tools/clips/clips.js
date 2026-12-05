// Clip viewer: play, step, onion skin, timing curves, loop error.
// window.__clips = { load(json), report(), setFrame(f) } for tests.
import { loadLenient, clipReport, curve, movedBones } from '../lib/clipcheck.js';
import { createAnimator } from '/engine/anim/animator.js';

const $ = (id) => document.getElementById(id);
const S = { rigJson: null, rig: null, anim: null, clip: null, frame: 0, playing: false, report: null };
const pc = $('pose'), pg = pc.getContext('2d');
const cc = $('curves'), cg = cc.getContext('2d');

// Draw ShapeRecords on a 2D canvas. Colours: a record palette hex, or the middle of its ramp.
function hexOf(r) { return typeof r.palette === 'string' && r.palette[0] === '#' ? r.palette : Array.isArray(r.ramp) ? r.ramp[Math.floor(r.ramp.length / 2)] : '#c9b79a'; }
function drawRecords(g, list, ox, oy, k, alpha, tint) {
  g.save(); g.globalAlpha = alpha; g.translate(ox, oy); g.scale(k, k);
  for (const r of list.slice().sort((a, b) => a.z - b.z)) {
    g.save(); g.translate(r.x, r.y); g.rotate(r.rot || 0);
    g.fillStyle = tint || hexOf(r); g.strokeStyle = tint || hexOf(r);
    if (r.type === 'capsule') { g.beginPath(); g.roundRect(-r.w / 2, -r.h / 2, r.w, r.h, r.h / 2); g.fill(); }
    else if (r.type === 'rbox') { g.beginPath(); g.roundRect(-r.w / 2, -r.h / 2, r.w, r.h, r.r || 0); g.fill(); }
    else if (r.type === 'circle') { g.beginPath(); g.arc(0, 0, r.w / 2, 0, 7); g.fill(); }
    else if (r.type === 'ring') { g.lineWidth = r.h; g.beginPath(); g.arc(0, 0, Math.max(0.5, (r.w - r.h) / 2), 0, 7); g.stroke(); }
    else if (r.type === 'poly') { g.beginPath(); g.moveTo(r.pts[0], r.pts[1]); for (let i = 2; i < r.pts.length; i += 2) g.lineTo(r.pts[i], r.pts[i + 1]); g.closePath(); g.fill(); }
    g.restore();
  }
  g.restore();
}

function poseAtFrame(f) { return S.anim.poseAt(S.clip, f / S.rig.clips.get(S.clip).fps); }

function drawPose() {
  pg.clearRect(0, 0, pc.width, pc.height);
  if (!S.rig || !S.clip) return;
  const clip = S.rig.clips.get(S.clip);
  const k = 5, ox = 0, oy = 0, org = { x: 32, y: S.rig.view === 'side' ? 52 : 32 };
  const n = Number($('onion').value);
  for (let d = n; d >= 1; d--) {
    for (const [sgn, tint] of [[-1, '#ff4d4d'], [1, '#7bff9a']]) {
      let f = S.frame + sgn * d;
      if (clip.loop) f = ((f % clip.frames) + clip.frames) % clip.frames;
      if (f < 0 || f > clip.frames) continue;
      drawRecords(pg, S.anim.toShapes(poseAtFrame(f), org, {}), ox, oy, k, 0.22, tint);
    }
  }
  drawRecords(pg, S.anim.toShapes(poseAtFrame(S.frame), org, {}), ox, oy, k, 1, null);
}

function drawCurves() {
  cg.clearRect(0, 0, cc.width, cc.height);
  if (!S.rig || !S.clip) return;
  const bone = $('bone').value;
  const clip = S.rig.clips.get(S.clip);
  const chans = [['rz', '#ffb23d'], ['x', '#5ff3ff'], ['y', '#7bff9a']];
  cg.strokeStyle = '#2a3040'; cg.strokeRect(0.5, 0.5, cc.width - 1, cc.height - 1);
  for (const [ch, col] of chans) {
    const v = curve(S.rig, S.clip, bone, ch);
    if (!v.length || v.every((a) => a === 0)) continue;
    const lo = Math.min(...v), hi = Math.max(...v), span = Math.max(1e-6, hi - lo);
    cg.strokeStyle = col; cg.beginPath();
    v.forEach((a, i) => { const x = 8 + i / clip.frames * (cc.width - 16), y = cc.height - 12 - (a - lo) / span * (cc.height - 24); i ? cg.lineTo(x, y) : cg.moveTo(x, y); });
    cg.stroke(); cg.fillStyle = col; cg.fillText(`${ch} ${lo.toFixed(1)}..${hi.toFixed(1)}`, 10, 12 + chans.findIndex((c) => c[0] === ch) * 12);
  }
  // Event ticks and the current frame.
  cg.fillStyle = '#e8e2d4';
  for (const ev of clip.events) { const x = 8 + ev.f / clip.frames * (cc.width - 16); cg.fillRect(x, cc.height - 8, 1, 8); }
  const cx = 8 + S.frame / clip.frames * (cc.width - 16);
  cg.strokeStyle = '#fff'; cg.beginPath(); cg.moveTo(cx, 0); cg.lineTo(cx, cc.height); cg.stroke();
}

function showReport() {
  const rep = S.report = clipReport(S.rigJson);
  const v = $('verdict');
  if (rep.fatal) { v.className = 'fail'; v.textContent = `FAIL rig check ${rep.fatal.check}: ${rep.fatal.message}`; return; }
  const cur = rep.clips.find((c) => c.id === S.clip);
  v.className = cur && cur.pass ? 'pass' : 'fail';
  v.textContent = cur ? `${cur.pass ? 'PASS' : 'FAIL'} ${cur.id}: max joint error at the loop point ${cur.maxDeg.toFixed(2)} degrees${cur.worstBone ? ' (' + cur.worstBone + ')' : ''}${cur.reason ? ' - ' + cur.reason : ''}` : '';
  $('table').innerHTML = '<table><tr><th>clip</th><th>loop</th><th>max deg</th><th></th></tr>' +
    rep.clips.map((c) => `<tr><td>${c.id}</td><td>${c.loop ? 'yes' : 'no'}</td><td>${c.maxDeg.toFixed(2)}</td><td class="${c.pass ? 'pass' : 'fail'}">${c.pass ? 'PASS' : 'FAIL'}</td></tr>`).join('') + '</table>';
}

function pickClip(id) {
  S.clip = id; S.frame = 0;
  const clip = S.rig.clips.get(id);
  $('frame').max = clip.frames; $('frame').value = 0;
  const bs = $('bone'); bs.innerHTML = '';
  for (const b of movedBones(S.rig, id)) { const o = document.createElement('option'); o.textContent = b; bs.appendChild(o); }
  refresh();
}
function setFrame(f) { const c = S.rig.clips.get(S.clip); S.frame = Math.max(0, Math.min(c.frames, f)); $('frame').value = S.frame; refresh(); }
function refresh() { if (!S.rig) return; $('fl').textContent = `${S.frame}/${S.rig.clips.get(S.clip).frames}`; drawPose(); drawCurves(); showReport(); }

function load(json) {
  S.rigJson = json;
  const r = loadLenient(json);
  if (r.fatal) { S.rig = null; showReport(); return S.report; }
  S.rig = r.rig; S.anim = createAnimator(S.rig);
  const cs = $('clip'); cs.innerHTML = '';
  for (const id of S.rig.clips.keys()) { const o = document.createElement('option'); o.textContent = id; cs.appendChild(o); }
  if (S.rig.clips.size) pickClip([...S.rig.clips.keys()][0]);
  return S.report;
}

$('file').onchange = async (e) => { const f = e.target.files[0]; if (f) load(JSON.parse(await f.text())); };
$('clip').onchange = (e) => pickClip(e.target.value);
$('bone').onchange = drawCurves;
$('onion').onchange = drawPose;
$('frame').oninput = (e) => setFrame(Number(e.target.value));
$('stepb').onclick = () => setFrame(S.frame - 1);
$('stepf').onclick = () => setFrame(S.frame + 1);
$('play').onclick = () => { S.playing = !S.playing; $('play').textContent = S.playing ? 'pause' : 'play'; };
setInterval(() => {
  if (!S.playing || !S.rig) return;
  const c = S.rig.clips.get(S.clip);
  setFrame(S.frame >= c.frames ? 0 : S.frame + 1);
}, 1000 / 12);

const rigUrl = new URLSearchParams(location.search).get('rig');
if (rigUrl) fetch(rigUrl).then((r) => r.json()).then(load);
window.__clips = { load, setFrame, report: () => S.report, state: S };
