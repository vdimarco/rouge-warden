// R6 P6F motion critic: a scripted check of every attack and hurt clip on the engine animator, as a player
// sees it at 30 and 60 fps (held pose steps at the table's poseHz). It does not trust the tables' own tags:
// it reads the poses the animator shows on each display frame and scores them against a fixed rubric
// (the R1 CR-motion pass bar and the P5E done-when: wind-up, smear, contact on time, recovery; hurt snaps,
// holds and settles). Score per clip = 10 x checks passed / checks. Pass bar (R6 P6F fix): EVERY clip run
// scores at least 7, at 30 and at 60 fps; the mean is printed but does not gate. A failing clip names its
// table file, so the owner of that file can fix it. It is a script written by the package that tunes the
// P6F tables, not an independent critic: a separate CR-motion run should still judge the clips.
// Usage: node qa/hollow-crown/motion-critic.mjs [unit ...]   (env VERBOSE=1 lists every failed check)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUB = ROOT + '/public/hollow-crown/';
const A = await import(PUB + 'engine/anim/index.js');
const dir = PUB + 'game/content/anim/';
const idx = JSON.parse(fs.readFileSync(dir + 'index.json', 'utf8'));
const T = A.mergeTables(idx.files.map((f) => A.loadPoseTables(JSON.parse(fs.readFileSync(dir + f, 'utf8'))))).units;
// unit id -> the table file it comes from (for the owner of a failing clip)
const FILE_OF = {};
for (const f of idx.files) for (const id of Object.keys(JSON.parse(fs.readFileSync(dir + f, 'utf8')).units || {})) FILE_OF[id] = f;
const VERBOSE = !!process.env.VERBOSE;

// rubric numbers
const SWING_DEG = 35; // the widest joint moves at least this far from the wind-up peak to the contact: it reads at game scale
const POP_DEG = 75; // no joint jumps more than this in one shown step outside smear -> contact
const SNAP_DEG = 8; // a hurt's first pose is at least this far from its start pose
const SETTLE_S = 0.6, SETTLE_DEG = 3; // a hurt is back within 3 deg of its start by 0.6 s

const deg = (qa, qb, j) => {
  const d = Math.abs(qa[j * 4] * qb[j * 4] + qa[j * 4 + 1] * qb[j * 4 + 1] + qa[j * 4 + 2] * qb[j * 4 + 2] + qa[j * 4 + 3] * qb[j * 4 + 3]);
  return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI;
};
const maxDeg = (qa, qb, J) => { let m = 0; for (let j = 0; j < J; j++) m = Math.max(m, deg(qa, qb, j)); return m; };

function film(def, name, fps) {
  const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, {});
  const clip = def.clips[name], dt = 1 / fps, J = def.jointCount;
  an.play(name, { fade: 0, loop: false });
  const frames = [];
  const n = Math.ceil((clip.length + 0.25) / dt);
  for (let i = 0; i < n; i++) {
    an.update(dt);
    if (an.current !== name) break; // chained into its next clip
    frames.push({ t: (i + 1) * dt, at: an.shownAt, q: Float32Array.from(an.pose.quats) });
  }
  // shown poses: runs of frames with the same clip time
  const shown = [];
  for (const f of frames) {
    const last = shown[shown.length - 1];
    if (last && Math.abs(last.at - f.at) < 1e-6) { last.frames++; last.end = f.t; } else shown.push({ at: f.at, t: f.t, end: f.t, frames: 1, q: f.q });
  }
  return { frames, shown, J, clip };
}

function scoreAttack(def, name, fps) {
  const { shown, J, clip } = film(def, name, fps);
  const hit = clip.hitAt ?? (clip.impactTimes && clip.impactTimes[0]);
  const smearEv = clip.events.find((e) => e.name === 'smear');
  const checks = [];
  const add = (id, ok, info) => checks.push({ id, ok: !!ok, info });
  if (!(hit > 0)) { add('has a hit', false, 'no hitAt'); return checks; }
  const contactI = shown.findIndex((s) => s.at >= hit - 1e-3);
  // poses shown before the contact, after the ready pose at t = 0 (the animator may open on the first key)
  const before = shown.slice(0, contactI < 0 ? shown.length : contactI).filter((s) => s.at > 1e-3);
  const smearT = smearEv ? smearEv.t : null;
  const wind = smearT == null ? before : before.filter((s) => s.at < smearT - 1e-3);
  add('2+ wind-up poses shown', wind.length >= 2, `${wind.length}`);
  const smearShown = smearT != null && before.some((s) => Math.abs(s.at - smearT) < 1 / fps + 1e-3);
  add('smear pose shown before contact', smearShown, smearT == null ? 'no smear event' : `smear ${smearT}`);
  const contact = shown[contactI];
  add('contact shown within one frame of the hit', contact && contact.t - hit <= 1 / fps + 1e-6 && contact.t >= hit - 1e-6,
    contact ? `${((contact.t - hit) * 1000).toFixed(0)} ms` : 'never');
  add('contact held 1/30 s or more', contact && contact.end - contact.t + 1 / fps >= 1 / 30 - 1e-6, contact ? `${contact.frames} frames` : '');
  const after = contactI < 0 ? [] : shown.slice(contactI + 1);
  add('2+ recovery poses shown', after.length >= 2, `${after.length}`);
  // swing: the widest joint from the wind-up pose farthest from contact, to contact
  let swing = 0;
  if (contact) for (const w of wind) swing = Math.max(swing, maxDeg(w.q, contact.q, J));
  add(`swing ${SWING_DEG}+ deg`, swing >= SWING_DEG, `${swing.toFixed(0)} deg`);
  // pops: the biggest jump between shown poses, except into the smear (the smear is the drawn arc of the
  // swing, so it spans the wind-up to the contact by design) and into the contact (the smear -> contact snap)
  let pop = 0;
  for (let i = 1; i < shown.length; i++) {
    if (i === contactI || (smearT != null && Math.abs(shown[i].at - smearT) < 1e-3)) continue;
    pop = Math.max(pop, maxDeg(shown[i - 1].q, shown[i].q, J));
  }
  add(`no step over ${POP_DEG} deg`, pop <= POP_DEG, `${pop.toFixed(0)} deg`);
  return checks;
}

// A hurt is an additive layer over what the unit plays (scene.js: weight 0.6 on heroes, 0.8 on the rest).
// Film idle alone and idle with the hurt layered at 0.3 s, and score the difference the layer makes.
const HEROES = new Set(['brannoc', 'sela', 'oriel', 'mirrow', 'gorrum', 'wren', 'pell', 'hesper', 'fenna', 'ossery', 'corran', 'ysolde', 'dace', 'hollin', 'quill', 'lisle']);
function scoreHurt(def, name, fps) {
  const base = def.clips.idle ? 'idle' : Object.keys(def.clips).find((c) => def.clips[c].loop);
  const J = def.jointCount, dt = 1 / fps, w = HEROES.has(def.id) ? 0.6 : 0.8, T0 = 0.3;
  const mk = () => { const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, {}); an.play(base, { fade: 0, loop: true }); return an; };
  const a = mk(), b = mk();
  const frames = [];
  for (let i = 0; i < Math.ceil((T0 + 1) / dt); i++) {
    const t = (i + 1) * dt;
    // the same zero-weight layer on the plain run, so both take their pose steps on the same frames
    if (Math.abs(t - T0) < dt / 2) { a.layer(name, 0); b.layer(name, w); }
    a.update(dt); b.update(dt);
    if (t >= T0 - 1e-6) frames.push({ t: t - T0, d: maxDeg(a.pose.quats, b.pose.quats, J) });
  }
  const checks = [];
  const add = (id, ok, info) => checks.push({ id, ok: !!ok, info });
  const snapI = frames.findIndex((f) => f.d >= SNAP_DEG);
  const snap = frames[snapI];
  const step = def.poseHz > 0 ? 1 / def.poseHz : 0;
  add('snaps within one pose step', snap && snap.t <= step + dt + 1e-6, snap ? `${(snap.t * 1000).toFixed(0)} ms` : 'no snap');
  const peak = Math.max(...frames.map((f) => f.d));
  add(`flinch ${SNAP_DEG}+ deg`, peak >= SNAP_DEG, `${peak.toFixed(0)} deg`);
  let held = 0; if (snap) for (let i = snapI; i < frames.length && frames[i].d >= SNAP_DEG; i++) held++;
  add('flinch held 1/30 s or more', held * dt >= 1 / 30 - 1e-6, `${held} frames`);
  const late = frames.filter((f) => f.t >= SETTLE_S - 1e-6);
  const settle = late.length ? Math.max(...late.map((f) => f.d)) : 999;
  add(`settled within ${SETTLE_DEG} deg by ${SETTLE_S} s`, settle <= SETTLE_DEG, `${settle.toFixed(1)} deg`);
  let poses = 0, prev = -1; for (const f of frames) if (f.t < SETTLE_S && Math.abs(f.d - prev) > 0.5) { poses++; prev = f.d; }
  add('3+ distinct flinch poses', poses >= 3, `${poses}`);
  return checks;
}

const want = process.argv.slice(2);
const units = want.length ? want : Object.keys(T);
const rows = [];
for (const id of units) {
  const def = T[id];
  if (!def) { console.log('no unit ' + id); continue; }
  for (const name of Object.keys(def.clips)) {
    const kind = /^attack/.test(name) ? 'attack' : name === 'hurt' ? 'hurt' : null;
    if (!kind) continue;
    for (const fps of [30, 60]) {
      const checks = kind === 'attack' ? scoreAttack(def, name, fps) : scoreHurt(def, name, fps);
      const score = (10 * checks.filter((c) => c.ok).length) / checks.length;
      rows.push({ id, name, kind, fps, score, checks });
    }
  }
}
const mean = (a) => a.reduce((s, r) => s + r.score, 0) / Math.max(1, a.length);
for (const r of rows) {
  const bad = r.checks.filter((c) => !c.ok);
  if (VERBOSE || r.score < 7) console.log(`${(r.id + '.' + r.name).padEnd(24)} ${String(r.fps).padStart(2)} fps ${r.score.toFixed(1)}  [${FILE_OF[r.id] || '?'}] ${bad.map((c) => c.id + ' (' + c.info + ')').join('; ')}`);
}
const groups = [['attack', 30], ['attack', 60], ['hurt', 30], ['hurt', 60]];
for (const [k, f] of groups) {
  const g = rows.filter((r) => r.kind === k && r.fps === f);
  console.log(`${k} ${f} fps: ${g.length} clips, mean ${mean(g).toFixed(2)}, lowest ${Math.min(...g.map((r) => r.score)).toFixed(1)}`);
}
// which checks fail most
const fails = new Map();
for (const r of rows) for (const c of r.checks) if (!c.ok) fails.set(r.kind + ': ' + c.id, (fails.get(r.kind + ': ' + c.id) || 0) + 1);
for (const [k, n] of [...fails].sort((a, b) => b[1] - a[1])) console.log(`  fails ${String(n).padStart(3)}  ${k}`);
const all = mean(rows);
const low = rows.filter((r) => r.score < 7);
const files = [...new Set(low.map((r) => FILE_OF[r.id] || '?'))];
console.log(`motion critic: ${rows.length} clip runs, mean ${all.toFixed(2)}/10; ${low.length} under 7${low.length ? ' (' + files.join(', ') + ')' : ''}; ${low.length ? 'FAIL' : 'PASS'} (every clip at least 7)`);
process.exitCode = low.length ? 1 : 0;
