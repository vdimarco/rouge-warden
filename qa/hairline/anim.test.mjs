// Animation tests. Run: node qa/hairline/anim.test.mjs
import assert from 'node:assert/strict';
import {
  loadRig, loadAllRigs, loadBuiltinRig, createAnimator, getRigData, buildShapes, buildLights, recordBounds,
  createSpring, createChain, twoBone, fabrik, rasterize, coverStats, ascii,
  createHitStop, createTrauma, createSquash, createWhip, RIG_IDS,
} from '../../public/hairline/engine/anim/index.js';
import { isInPalette } from '../../public/hairline/engine/core/config.js';

let n = 0;
const t = (name, fn) => { try { fn(); n++; console.log('ok', name); } catch (e) { console.log('FAIL', name); throw e; } };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' got ' + a + ' want ' + b + ' +-' + tol);
const run = (a, secs, dt = 1 / 60) => { for (let i = 0; i < Math.round(secs / dt); i++) a.update(dt); };
const rigs = loadAllRigs();

// Round 6: the enemies have a rig for each view they are drawn in, so there are 14 rigs (it was 8).
t('all 14 rigs load and pass the checks', () => {
  assert.equal(RIG_IDS.length, 14);
  for (const id of RIG_IDS) assert.ok(rigs[id].clips.size >= 6, id);
});

t('rig checks name the check number', () => {
  const bad = (mut, check) => {
    const j = getRigData('hero_side');
    mut(j);
    assert.throws(() => loadRig(j), (e) => e.check === check, 'check ' + check);
  };
  bad((j) => { j.bones[2].parent = 'head'; }, 1);                              // parent after child
  bad((j) => { j.parts.find((p) => p.id === 'head').prim.size = [16, 8]; }, 2); // silhouette
  bad((j) => { j.bones.find((b) => b.id === 'head').pos = [0, 8]; }, 2);        // 32 tall: too short
  bad((j) => { j.palette.SHELL_L = '#123456'; }, 3);                           // colour not in palette
  bad((j) => { j.clips.find((c) => c.id === 'idle').keys[0].b.torso = 40; }, 4); // over the limit
  bad((j) => { const c = j.clips.find((c) => c.id === 'run'); c.keys[c.keys.length - 1].b.torso = 11; }, 7); // loop mismatch
  bad((j) => { j.parts.find((p) => p.id === 'torso').z = j.parts.find((p) => p.id === 'head').z; }, 9); // same z, no join tag
  bad((j) => { j.parts.find((p) => p.id === 'shinNear').join = 'other'; }, 9);  // same z, different join tags
  const e = getRigData('killer_particle');
  e.parts.push({ id: 'antennaX', bone: 'body', prim: { t: 'rbox', size: [1, 4] }, z: 9, mat: { ramp: ['ST_D'] }, outline: 'none' });
  assert.throws(() => loadRig(e), (er) => er.check === 6);
});

// The hero follows refs/locked/hero_sheet.jpg at the audit A2 size. The old checks (12 x 24, a visor
// slit, stowed arms, four pad feet) were for the F1 stand-in, which the audit voided.
t('hero side is 20 x 34 at rest and draws the locked look', () => {
  const rig = rigs.hero_side;
  const recs = buildShapes(rig, rig.restPose(), { x: 0, y: 0 }, { zBase: 0 });
  const b = recordBounds(recs);
  near(b.w, 20, 0.51, 'width'); near(b.h, 34, 0.51, 'height');
  const rs = rasterize(recs, -14, -38, 28, 40);
  const st = coverStats(rs);
  assert.ok(st.h >= 33 && st.h <= 35 && st.w >= 19 && st.w <= 21, 'raster ' + st.w + 'x' + st.h);
  // Colours: cream shell, cyan visor, copper pipe, amber tip.
  const hexes = new Set(recs.flatMap((r) => (r.ramp || [r.palette])));
  for (const c of ['#f2e6d0', '#c9b79a', '#6e5f52', '#5ff3ff', '#e8ffff', '#d9772c', '#ffb23d', '#1a1220']) assert.ok(hexes.has(c), 'missing colour ' + c);
  assert.ok(recs.some((r) => r.emissive && r.emissive.color === '#5ff3ff'), 'visor glows');
  assert.ok(recs.some((r) => r.emissive && r.emissive.color === '#e8ffff' && r.emissive.k > 1), 'visor core is brighter');
  assert.ok(recs.some((r) => r.emissive && r.emissive.color === '#ffb23d'), 'antenna tip glows');
  const by = (id) => { const r = recs.find((x) => x.id === id); assert.ok(r, 'part ' + id); return r; };
  // The head is the read: it is the widest part, wider than the torso, and about 20 x 13.
  const head = by('head'), torso = by('torso');
  near(head.w, 20, 1e-9); assert.ok(head.h >= 13 && head.h <= 14);
  near(torso.w, 14, 1e-9); near(torso.h, 10, 1e-9);
  for (const r of recs) assert.ok(r.w === undefined || r.w <= head.w, r.id + ' is wider than the head');
  // The visor is a panel on the front half of the head, not a slit: at least 8 x 4, inside a dark bezel.
  const visor = by('visor'), bezel = by('bezel'), core = by('visorCore');
  assert.ok(visor.w >= 8 && visor.h >= 4, 'visor panel ' + visor.w + 'x' + visor.h);
  // Round 5 (critic, hero item 1): the panel is 11 x 7, so it starts up to 3 px behind the middle of the head.
  assert.ok(visor.x > head.x && visor.x - visor.w / 2 >= head.x - 3, 'visor toward the front of the head');
  assert.ok(bezel.w > visor.w && bezel.h > visor.h && bezel.palette === '#1a1220');
  assert.ok(core.w < visor.w && core.h < visor.h && core.z > visor.z && visor.z > bezel.z && bezel.z > head.z);
  // Two arms and two legs, always drawn (no stowed arms, no pad feet).
  for (const id of ['armNear', 'foreNear', 'handNear', 'armFar', 'thighNear', 'shinNear', 'soleNear', 'thighFar', 'shinFar', 'soleFar', 'slot', 'ear', 'collar']) by(id);
  assert.ok(!recs.some((r) => /^pad|^pack/.test(r.id)), 'no pad feet, no backpack');
  // The antenna rises, bends to the front and ends in the amber tip.
  const pipe = by('antenna'), bend = by('antennaArm'), tip = by('tip');
  assert.ok(bend.x > pipe.x && tip.x > bend.x, 'bend goes forward');
  // Round 5 (critic, hero item 2): the tip glows. Its 1 px amber halo is the only thing over the bend.
  const halo = by('tipHaloV');
  near(b.y0, Math.min(bend.y - bend.h / 2, tip.y - tip.h / 2) - 1, 1e-9, 'the bend, with 1 px of tip halo over it, is the top of the hero');
  near(halo.y - halo.h / 2, b.y0, 1e-9, 'the top row is the halo of the tip');
});

t('hero parts use three flat tones and never lean on light for form', () => {
  // Each shell piece has one of three ramps. With the outline colour first, the lit steps of a ramp
  // are one tone over most of the light range, so the form does not need dither.
  for (const id of ['hero_side', 'hero_top', 'hero_3d']) {
    const rig = rigs[id];
    const recs = buildShapes(rig, rig.restPose(), { x: 0, y: 0 }, { zBase: 0 });
    const tones = new Set();
    for (const r of recs) {
      assert.equal(r.normalMode, 'flat', id + ' ' + r.id + ' is drawn flat');
      if (!r.ramp || !r.ramp.includes('#c9b79a')) continue;
      // Round 6: hero_top has its own outline colour (palette slot LINE, a dark brown). The other two keep OUT.
      // Round 6, hero_side: its LINE is now the shared grey #6e5f52 (it was #1a1220 in the rig, swapped by the view).
      // Its outlined pieces start at LINE; a detail with no outline (a seam on the shell) keeps OUT as its first step.
      const lined = (Array.isArray(r.mask) ? r.mask : [r.mask]).includes('outline');
      assert.equal(r.ramp[0], id === 'hero_side' && !lined ? '#1a1220' : rig.palette.LINE || '#1a1220', id + ' ' + r.id + ' ramp starts at the outline colour');
      const count = (h) => r.ramp.filter((c) => c === h).length;
      const main = ['#f2e6d0', '#c9b79a', '#6e5f52'].find((h) => count(h) >= 2);
      assert.ok(main, id + ' ' + r.id + ' has a main tone: ' + r.ramp);
      tones.add(main);
    }
    assert.deepEqual([...tones].sort(), ['#6e5f52', '#c9b79a', '#f2e6d0'], id + ' uses light, mid and dark');
  }
});

t('pieces with one join tag share a z; ramps are made once and shared between frames', () => {
  const rig = rigs.hero_side;
  const a = createAnimator(rig);
  const r1 = a.toShapes(a.poseAt('run', 0.05), { x: 0, y: 0 });
  const r2 = a.toShapes(a.poseAt('run', 0.15), { x: 3, y: 0 });
  const z = (list, id) => list.find((r) => r.id === id).z;
  assert.equal(z(r1, 'thighNear'), z(r1, 'shinNear')); assert.equal(z(r1, 'shinNear'), z(r1, 'soleNear'));
  assert.notEqual(z(r1, 'thighNear'), z(r1, 'thighFar'));
  assert.equal(r1.length, r2.length);
  for (let i = 0; i < r1.length; i++) {
    assert.notEqual(r1[i], r2[i], 'records are new objects');
    if (r1[i].ramp) { assert.equal(r1[i].ramp, r2[i].ramp, 'same ramp array for ' + r1[i].id); assert.ok(Object.isFrozen(r1[i].ramp)); }
    if (r1[i].emissive) assert.equal(r1[i].emissive, r2[i].emissive, 'same emissive object for ' + r1[i].id);
  }
  // The rest of the record is per frame.
  assert.notEqual(r1.find((r) => r.id === 'thighNear').rot, r2.find((r) => r.id === 'thighNear').rot);
});

t('shapes are valid records and every colour is in a palette', () => {
  for (const id of RIG_IDS) {
    const rig = rigs[id];
    const recs = buildShapes(rig, rig.restPose(), { x: 100, y: 100 });
    assert.ok(recs.length >= 3, id);
    for (const r of recs) {
      assert.ok(['capsule', 'rbox', 'ring', 'circle', 'poly'].includes(r.type), id + ' type ' + r.type);
      assert.ok(Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isInteger(r.z), id + ' xyz');
      if (r.type === 'poly') assert.ok(r.pts.length >= 6 && r.pts.length <= 16, id + ' poly points');
      else assert.ok(r.w > 0, id + ' w');
      const list = r.ramp || [r.palette];
      if (r.ramp) assert.ok(r.ramp.length >= 3 && r.ramp.length <= 6, id + ' ramp length');
      for (const c of list) assert.ok(rig.biomes.concat(['SHARED']).some((b) => isInPalette(b, c)), id + ' colour ' + c);
    }
  }
});

t('hot carrier has palette variants for B1 and B3', () => {
  const rig = rigs.hot_carrier;
  for (const biome of ['B1', 'B3']) {
    const recs = buildShapes(rig, rig.restPose(), { x: 0, y: 0 }, { biome });
    for (const r of recs) for (const c of (r.ramp || [r.palette])) assert.ok(isInPalette(biome, c), biome + ' ' + c);
  }
  const bad = getRigData('hot_carrier');
  bad.variants.B1.H_2 = '#123456';
  assert.throws(() => loadRig(bad), (e) => e.check === 3);
});

t('hero hurt box is 14 x 28 on the feet; roll swaps it and i-frames remove it', () => {
  const rig = rigs.hero_side;
  const a = createAnimator(rig);
  const hb = a.hurtBoxes();
  assert.equal(hb.length, 2 - 1);
  near(hb[0].w, 14, 1e-9); near(hb[0].h, 28, 1e-9); near(hb[0].y - hb[0].h / 2, 0, 1e-9, 'bottom at feet');
  a.play('roll', { blend: 0 });
  run(a, 5 / 60);               // after frame 2 (4 ticks)
  assert.equal(a.flags.iframes, true);
  assert.equal(a.hurtBoxes().length, 0);
  run(a, 0.2);
  assert.equal(a.flags.iframes, false);
  const low = rig.hurtBoxes(rig.restPose(), 'roll');
  assert.equal(low.length, 1); near(low[0].h, 14, 1e-9); near(low[0].y - low[0].h / 2, 0, 1e-9, 'low box sits on the feet');
});

t('two-bone IK reaches targets inside the reach', () => {
  const r = twoBone(2, 2, 1.5, -2.5, 1);
  near(Math.hypot(r.end[0] - 1.5, r.end[1] + 2.5), 0, 1e-6);
  assert.ok(r.reached);
  const far = twoBone(2, 2, 10, 0, 1);
  assert.ok(!far.reached); near(Math.hypot(far.end[0], far.end[1]), 4, 1e-3, 'straight');
});

t('hero leg IK: foot lands on the target in side and 3d', () => {
  for (const [id, thigh, foot, tgt] of [['hero_side', 'thighNear', 'footNear', [-4.75, 0.75]], ['hero_side', 'thighFar', 'footFar', [1.25, 0.75]], ['hero_3d', 'thighL', 'footL', [-4, 0.875, 0]]]) {
    const rig = rigs[id];
    const a = createAnimator(rig);
    a.ik.foot(thigh, ...tgt.slice(0, rig.view === '3d' ? 3 : 2));
    a.update(1 / 60);
    const p = a.pose().bones[foot];
    near(p.x, tgt[0], 0.02, id + ' x'); near(p.y, tgt[1], 0.02, id + ' y');
    if (rig.view === '3d') near(p.z, tgt[2], 0.02, id + ' z');
    // The knee folds back: the shin local angle stays inside its limit (no warnings).
    assert.equal(a.warnings, 0, id + ' limits');
  }
});

t('foot planting: a planted foot does not slide while the body moves', () => {
  const rig = rigs.hero_side;
  const a = createAnimator(rig);
  // A 45 degree slope y = x + 3.25 (world, y up). The planted foot pivot sits on it at x = -2.5.
  const slopeY = (x) => x + 3.25;
  a.setOrigin(0, 0);
  a.ik.plant('thighNear', -2.5, slopeY(-2.5));
  a.update(1 / 60);
  for (let i = 1; i <= 20; i++) {
    a.setOrigin(i * 0.04, i * 0.015);          // the body walks slowly up the slope
    a.update(1 / 60);
    const p = a.pose().bones.footNear;
    near(p.x + i * 0.04, -2.5, 0.03, 'world x ' + i);
    near(p.y + i * 0.015, slopeY(-2.5), 0.03, 'world y ' + i);
  }
  a.ik.release('thighNear');
});

t('FABRIK reaches a target and keeps the bone lengths', () => {
  const pts = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ x: i * 2, y: 0 }));
  const it = fabrik(pts, 6, 7, 0, { iters: 20, tol: 0.05 });
  near(pts[6].x, 6, 0.06); near(pts[6].y, 7, 0.06);
  for (let i = 0; i < 6; i++) near(Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y), 2, 1e-6, 'len ' + i);
  assert.equal(pts[0].x, 0); assert.ok(it >= 1);
  const out = fabrik(pts, 50, 0, 0);
  assert.equal(out, 0); near(pts[6].x, 12, 1e-6);
});

t('FABRIK on the hot carrier tail', () => {
  const rig = rigs.hot_carrier;
  const a = createAnimator(rig);
  a.update(1 / 60);
  a.ik.chain('tailChain', 6, -8);
  run(a, 0.2);
  const pts = a.pose().chains.tailChain;
  near(pts.at(-1).x, 6, 0.3); near(pts.at(-1).y, -8, 0.3);
});

t('springs: overshoot depends on damping, small tiers do not overshoot', () => {
  const peak = (zeta) => { const s = createSpring({ k: 200, zeta }); let m = 0; for (let i = 0; i < 120; i++) { s.step(1 / 60, 1); m = Math.max(m, s.x); } return m; };
  assert.ok(peak(0.6) > 1.05, 'zeta 0.6 overshoots');
  assert.ok(peak(1) < 1.001, 'zeta 1 does not');
  const a = createSpring({ k: 200, zeta: 0.6 });
  for (let i = 0; i < 180; i++) a.step(1 / 60, 3);
  near(a.x, 3, 0.01);
});

// The antenna is a bent pipe now (it was a 1 px Verlet whip on the stand-in). It is one stiff bone on
// a spring that leans back with speed. The lean is the antenna angle relative to the head, in degrees;
// positive is back.
t('antenna leans back while running and settles with a small overshoot', () => {
  const rig = rigs.hero_side;
  const lean = (an) => { const p = an.pose().bones; return p.antenna.rot - p.head.rot; };
  const a = createAnimator(rig, { quality: 'high' });
  a.play('run', { blend: 0 });
  a.setVelocity(135, 0);
  run(a, 1.0);
  const running = lean(a);
  // Same clip with no motion: no lean.
  const still = createAnimator(rig, { quality: 'high' });
  still.play('run', { blend: 0 });
  run(still, 1.0);
  near(lean(still), 0, 0.01, 'no lean at rest');
  assert.ok(running > 8 && running <= 16.01, 'tip trails behind while running: ' + running);
  // The tip of the bend moves back by about 1 px.
  const tipX = (an) => { const p = an.pose().bones.antenna; return p.x + 5 * Math.cos(p.rot * Math.PI / 180) - 4 * Math.sin(p.rot * Math.PI / 180); };
  assert.ok(tipX(a) < tipX(still) - 0.5, 'tip x ' + tipX(a) + ' against ' + tipX(still));
  // Facing left and moving left gives the same lean in the rig frame.
  const l = createAnimator(rig); l.setFacing(-1); l.play('run', { blend: 0 }); l.setVelocity(-135, 0); run(l, 1.0);
  near(lean(l), running, 0.01, 'mirrored');
  a.play('idle', { blend: 0 });
  a.setVelocity(0, 0);
  const trace = [];
  for (let i = 0; i < 150; i++) { a.update(1 / 60); trace.push(lean(a)); }
  const start = trace[0];
  assert.ok(start > 4, 'it starts away from rest: ' + start);
  const crossings = trace.reduce((c, v, i) => (i && Math.sign(v) !== Math.sign(trace[i - 1]) && Math.abs(v) > 0.3 && Math.abs(trace[i - 1]) > 0.3 ? c + 1 : c), 0);
  assert.ok(crossings <= 2, 'at most one visible overshoot: crossings ' + crossings);
  const over = Math.max(...trace.map((v) => -v));
  assert.ok(over > 0.3 && over < start * 0.5, 'a small overshoot: ' + over + ' of ' + start);
  near(trace.at(-1), 0, 0.2, 'settled');
});

t('verlet chain keeps stick length and stays finite', () => {
  const c = createChain({ n: 6, stick: 3, iters: 6, stiff: 0.02 });
  c.reset(0, 0, 0, 1);
  for (let i = 0; i < 300; i++) c.step(1 / 60, { x: Math.sin(i / 20) * 20, y: 0, dx: 0, dy: 1 }, { x: 0, y: 0 }, -900);
  for (let i = 0; i < 5; i++) { const d = Math.hypot(c.pts[i + 1].x - c.pts[i].x, c.pts[i + 1].y - c.pts[i].y); near(d, 3, 0.4, 'stick ' + i); }
  assert.ok(c.pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
});

t('whip bends along its length mid-swing and snaps straight at the end', () => {
  const w = createWhip({ n: 8, stick: 3 });
  const R = 12;                                   // the hand swings on an arc
  const at = (a) => ({ x: R * Math.cos(a), y: R * Math.sin(a), dx: Math.cos(a + Math.PI / 2), dy: Math.sin(a + Math.PI / 2) });
  w.reset(R, 0, 0, 1);
  let maxBend = 0;
  const dt = 1 / 60;
  for (let i = 0; i < 12; i++) {
    w.step(dt, at((i / 12) * Math.PI * 0.9), { x: 0, y: 0 });
    maxBend = Math.max(maxBend, w.bend());
  }
  assert.ok(maxBend > 1.2, 'bends mid swing ' + maxBend);
  w.snap();
  const end = at(Math.PI * 0.9);
  for (let i = 0; i < 6; i++) w.step(dt, end, { x: 0, y: 0 });
  assert.ok(w.bend() < 0.3, 'straight after snap ' + w.bend());
  // The tip points along the end direction.
  const p = w.pts;
  const vx = p.at(-1).x - p[0].x, vy = p.at(-1).y - p[0].y;
  near(Math.atan2(vy, vx), Math.atan2(end.dy, end.dx), 0.15, 'tip along the swing');
});

t('clips blend: halfway through the blend the pose is between the two clips', () => {
  const rig = rigs.hero_side;
  const pure = (id, tm) => createAnimator(rig).poseAt(id, tm).bones.thighNear.rot;
  const a = createAnimator(rig, { clip: 'idle' });
  const from = a.pose().bones.thighNear.rot;
  a.play('land', { blend: 0.2, restart: true });
  a.update(0.1);                                  // half the blend
  const mid = a.pose().bones.thighNear.rot;
  const toVal = pure('land', 0.1);
  assert.ok(mid > Math.min(from, toVal) - 0.5 && mid < Math.max(from, toVal) + 0.5, 'between ' + from + ' ' + mid + ' ' + toVal);
  run(a, 0.15);
  // After the blend the pose follows the new clip only.
  const t1 = a.t;
  near(a.pose().bones.thighNear.rot, pure('land', t1), 1e-6);
  // Blend of 0 is a cut.
  const b = createAnimator(rig, { clip: 'idle' });
  b.play('attack1', { blend: 0 }); b.update(0);
  near(b.pose().bones.upperArmR.rot, createAnimator(rig).poseAt('attack1', 0).bones.upperArmR.rot, 1e-6);
});

t('clip sampling is pure and eases between keys', () => {
  const rig = rigs.hero_side;
  const a = createAnimator(rig);
  const p0 = a.poseAt('attack1', 4 / 30), p1 = a.poseAt('attack1', 4 / 30);
  assert.deepEqual(p0.bones.upperArmR, p1.bones.upperArmR);
  near(a.poseAt('attack1', 4 / 30).bones.upperArmR.rot, 40 - 8, 0.01, 'key value at frame 4 (world: arm 40 plus torso -8)');
  const mid = a.poseAt('attack1', 3 / 30).params.armed;
  assert.equal(mid, 1);
});

t('events fire once, at the right frame (light attack 4 / 7 / 15)', () => {
  const rig = rigs.hero_side;
  const clip = rig.clips.get('attack1');
  assert.equal(clip.frames, 15);
  const a = createAnimator(rig, { clip: 'idle' });
  const log = [];
  a.on('event', (e) => log.push({ ...e, tick: ticks }));
  let ticks = 0;
  a.play('attack1', { blend: 0, restart: true });
  for (let i = 0; i < 40; i++) { ticks++; a.update(1 / 60); }
  const names = log.filter((e) => e.clip === 'attack1').map((e) => e.e);
  assert.deepEqual(names, ['hit_on', 'hit_off', 'cancel_window', '@end']);
  const on = log.find((e) => e.e === 'hit_on'), off = log.find((e) => e.e === 'hit_off'), end = log.find((e) => e.e === '@end');
  assert.equal(on.f, 4); assert.equal(off.f, 7); assert.equal(end.f, 15);
  // Frame 4 at 30 fps is 8 ticks. The event arrives on tick 8 or 9.
  assert.ok(on.tick >= 8 && on.tick <= 9, 'hit_on tick ' + on.tick);
  assert.ok(off.tick >= 14 && off.tick <= 15, 'hit_off tick ' + off.tick);
  assert.ok(end.tick >= 30 && end.tick <= 31, 'end tick ' + end.tick);
});

t('events do not repeat with small steps, and loop clips fire again each cycle', () => {
  const rig = rigs.hero_side;
  const a = createAnimator(rig, { clip: 'idle' });
  let steps = 0;
  a.on('event', (e) => { if (e.e === 'step') steps++; });
  a.play('run', { blend: 0, restart: true });
  // 6 frames at 24 fps = 0.25 s per cycle; events at frames 0 and 3. 1 second = 4 cycles = 8 events.
  for (let i = 0; i < 120; i++) a.update(1 / 120);
  assert.ok(steps >= 7 && steps <= 9, 'steps ' + steps);
  // Same with large and small steps: the count is the same.
  const b = createAnimator(rig, { clip: 'idle' });
  let s2 = 0;
  b.on('event', (e) => { if (e.e === 'step') s2++; });
  b.play('run', { blend: 0, restart: true });
  for (let i = 0; i < 20; i++) b.update(0.05);
  near(s2, steps, 1);
  // A one-shot clip never fires an event twice, even if it is held.
  const c = createAnimator(rig, { clip: 'idle' });
  let d = 0;
  c.on('event', (e) => { if (e.e === 'dust') d++; });
  c.play('land', { blend: 0, restart: true });
  for (let i = 0; i < 60; i++) c.update(1 / 60);
  assert.equal(d, 1);
});

t('play with the same clip does not restart; restart does', () => {
  const rig = rigs.hero_side;
  const a = createAnimator(rig, { clip: 'run' });
  run(a, 0.1);
  const t0 = a.t;
  a.play('run');
  assert.equal(a.t, t0);
  a.play('run', { restart: true });
  assert.equal(a.t, 0);
});

t('same input gives the same pose (determinism)', () => {
  const seq = () => {
    const a = createAnimator(rigs.hero_side);
    a.setVelocity(100, 0);
    a.play('run', { blend: 0.1 });
    run(a, 0.5);
    a.play('attack1', { blend: 0.1 });
    run(a, 0.4);
    return JSON.stringify(a.pose());
  };
  assert.equal(seq(), seq());
});

t('every clip of every rig plays in the animator without warnings or NaN', () => {
  for (const id of RIG_IDS) {
    const rig = rigs[id];
    for (const clip of rig.clips.values()) {
      const a = createAnimator(rig, { clip: clip.id });
      for (let i = 0; i < Math.ceil(clip.duration * 60) + 2; i++) a.update(1 / 60);
      const p = a.pose();
      for (const b of Object.values(p.bones)) assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.rot), id + '/' + clip.id);
      for (const d of rig.params) { assert.ok(p.params[d.id] >= d.min - 1e-9 && p.params[d.id] <= d.max + 1e-9, id + '/' + clip.id + ' param ' + d.id + '=' + p.params[d.id]); }
      assert.equal(a.warnings, 0, id + '/' + clip.id + ' limit warnings');
      // Drawable at every clip.
      assert.ok(a.toShapes(p, { x: 50, y: 50 }).length > 0);
    }
  }
});

t('hero has the same clips by role in all three views', () => {
  for (const name of ['idle', 'roll', 'attack1', 'attack2', 'attack3', 'parry', 'skill_cast', 'hurt', 'die', 'print_in']) {
    for (const id of ['hero_side', 'hero_top', 'hero_3d']) assert.ok(rigs[id].clips.has(name), id + ' ' + name);
  }
  assert.ok(rigs.hero_side.clips.has('run') && rigs.hero_top.clips.has('walk') && rigs.hero_3d.clips.has('walk') && rigs.hero_3d.clips.has('hop'));
  for (const id of ['hero_side', 'hero_top', 'hero_3d']) assert.equal(rigs[id].palette.VISOR, '#5ff3ff');
});

// Round 4: the plan view hero is a three-quarter figure that stands on the floor (anim/tq.js). It replaces the
// round 3 top-down blob (a 14 x 20 head top that was turned to the facing). The old checks of that footprint
// went with it. The width (20 px, audit A2), the hurt circle, the roll shadow and the amber tip are kept.
t('hero top: a standing figure 20 wide, one pose per facing, no record is turned', () => {
  const rig = rigs.hero_top;
  const at = (f, pose) => buildShapes(rig, pose || rig.restPose(), { x: 0, y: 0 }, { facing: f, zBase: 0 });
  const by = (recs, id) => recs.find((r) => r.id === id);
  const seen = new Set();
  for (let f = 0; f < 8; f++) {
    const recs = at(f);
    const b = recordBounds(recs);
    near(b.w, 20, 1e-9, 'facing ' + f + ' width');
    assert.ok(b.h >= 29 && b.h <= 31, 'facing ' + f + ' height ' + b.h);
    assert.ok(b.y1 <= 1 && b.y1 >= 0, 'the origin is at the feet');
    for (const r of recs) {
      assert.equal(r.type, 'rbox', r.id);
      assert.ok(r.rot === undefined, 'facing ' + f + ': ' + r.id + ' has no rot');
      assert.ok(Number.isInteger(r.x - r.w / 2) && Number.isInteger(r.y - r.h / 2) && Number.isInteger(r.w) && Number.isInteger(r.h), 'facing ' + f + ': ' + r.id + ' is on whole px');
    }
    // The head box is the same at every facing: 20 x 15, the largest part.
    const head = by(recs, 'head');
    near(head.w, 20, 1e-9); near(head.h, 15, 1e-9); near(head.x, 0, 1e-9); near(head.y, -17.5, 1e-9);
    for (const id of ['footL', 'footR', 'torso', 'armL', 'armR', 'handL', 'handR', 'headTop', 'collar', 'antenna', 'tip']) assert.ok(by(recs, id), 'facing ' + f + ' has ' + id);
    assert.ok(!recs.some((r) => /^pad|^pack/.test(r.id)));
    seen.add(JSON.stringify(recs.map((r) => [r.id, r.x, r.y, r.w, r.h])));
  }
  assert.equal(seen.size, 8, 'the 8 facings are 8 different poses');
  // The visor is on the face. Toward the camera (2) it is the whole 12 px panel in the middle of the head.
  const v = (f) => by(at(f), 'visor');
  near(v(2).w, 12, 1e-9); near(v(2).x, 0, 1e-9); near(v(2).h, 4, 1e-9);
  near(by(at(2), 'bezel').w, 16, 1e-9); near(by(at(2), 'visorCore').w, 6, 1e-9);
  // Turned, it slides to that side and gets narrower. Left and right mirror each other.
  assert.ok(v(1).x > 2 && v(1).w < 12 && v(0).x > v(1).x && v(0).w < v(1).w, 'the visor turns with the hero');
  for (const [l, r] of [[3, 1], [4, 0], [5, 7]]) { near(v(l).x, -v(r).x, 1e-9); near(v(l).w, v(r).w, 1e-9); }
  // From the back (6) there is no visor: two vent slots show. On the back diagonals a 1 px strip is left.
  assert.ok(!v(6) && by(at(6), 'ventL') && by(at(6), 'ventR') && !by(at(2), 'ventL'));
  near(v(7).w, 1, 1e-9); assert.ok(v(7).x > 8);
  // The antenna bends toward the facing, and the tip is the highest part when the hero looks away.
  assert.ok(by(at(0), 'tip').x > by(at(0), 'antenna').x && by(at(4), 'tip').x < by(at(4), 'antenna').x);
  assert.ok(by(at(6), 'tip').y < by(at(2), 'tip').y);
  // The arm that is nearer the camera is drawn over the torso, the other one under it.
  const side = at(0);
  assert.ok(by(side, 'armR').z > by(side, 'torso').z && by(side, 'armL').z < by(side, 'torso').z);
  near(rig.hurtBoxes(rig.restPose())[0].r, 7, 1e-9, 'hurt circle');
});

t('hero top: walk cycle (feet, arms, bob) and the roll poses', () => {
  const rig = rigs.hero_top;
  const a = createAnimator(rig);
  const by = (recs, id) => recs.find((r) => r.id === id);
  const fr = (n, f) => a.toShapes(a.poseAt('walk', n / 18), { x: 0, y: 0 }, { facing: f, zBase: 0 });
  // Seen from the side the feet cross: left ahead at frame 0, right ahead at frame 3.
  assert.ok(by(fr(0, 0), 'footL').x - by(fr(0, 0), 'footR').x >= 5 && by(fr(3, 0), 'footR').x - by(fr(3, 0), 'footL').x >= 5);
  // Toward the camera the foot that swings forward is off the floor.
  assert.ok(by(fr(0, 2), 'footL').y !== by(fr(0, 2), 'footR').y);
  // The hand of the right arm is ahead when the left foot is ahead.
  assert.ok(by(fr(0, 0), 'handR').x > by(fr(3, 0), 'handR').x + 2);
  // The body is 1 px up between two contacts. The feet stay on the floor line.
  near(by(fr(0, 2), 'head').y - by(fr(1.5, 2), 'head').y, 1, 1e-9);
  const poses = new Set();
  for (let n = 0; n < 6; n++) poses.add(JSON.stringify(fr(n, 1).map((r) => [r.id, r.x, r.y])));
  assert.ok(poses.size >= 4, 'the walk has ' + poses.size + ' different frames');
  for (let n = 0; n < 6; n++) for (let f = 0; f < 8; f++) assert.ok(!fr(n, f).some((r) => r.rot !== undefined));
  // Roll: three tucked poses between two standing ones. None is turned. The shadow shrinks at mid roll.
  const kinds = [];
  for (let i = 0; i <= 12; i++) {
    const recs = a.toShapes(a.poseAt('roll', i / 30), { x: 0, y: 0 }, { facing: 0, zBase: 0 });
    assert.ok(!recs.some((r) => r.rot !== undefined));
    assert.ok(recordBounds(recs).w <= 24.01, 'roll frame ' + i);
    const k = by(recs, 'torso') ? 'stand' : by(recs, 'visor') ? 'face' : by(recs, 'ventL') ? 'back' : 'top';
    if (kinds.at(-1) !== k) kinds.push(k);
  }
  assert.deepEqual(kinds, ['stand', 'back', 'top', 'face', 'stand']);
  a.setFacing(0);
  a.play('roll', { blend: 0, restart: true });
  const scales = [];
  for (let i = 0; i < 26; i++) { a.update(1 / 60); scales.push(a.pose().params.shadowScale); }
  near(Math.min(...scales), 0.85, 0.03, 'shadow shrinks 15 percent at mid roll');
  near(scales.at(-1), 1, 0.01, 'and returns');
  const recs = a.toShapes(a.pose(), { x: 0, y: 0 });
  const tip = recs.find((r) => r.id === 'tip');
  assert.ok(tip.ramp.includes('#ffb23d') && tip.emissive.color === '#ffb23d');
});

t('hero top: the antenna tip is drawn last (largest z)', () => {
  const rig = rigs.hero_top;
  const recs = buildShapes(rig, rig.restPose(), { x: 0, y: 0 });
  assert.equal(recs.reduce((m, r) => (r.z > m.z ? r : m)).id, 'tip');
});

t('enemy telegraphs are 18 to 36 ticks and flash a param', () => {
  const cases = { killer_particle: 'windup', via_void: 'windup', seu_strike: 'telegraph', hot_carrier: 'windup', latchup: 'rings_windup' };
  for (const [id, cid] of Object.entries(cases)) {
    const clip = rigs[id].clips.get(cid);
    const ticks = clip.duration * 60;
    assert.ok(ticks >= 18 - 1e-9 && ticks <= 36 + 1e-9, id + ' ' + cid + ' ' + ticks + ' ticks');
    assert.ok(clip.ptracks.size >= 1, id + ' has a flash param');
  }
  assert.equal(rigs.killer_particle.clips.get('windup').duration * 60, 24);
});

t('killer particle: spikes flare for the tell', () => {
  const rig = rigs.killer_particle;
  const a = createAnimator(rig, { clip: 'windup' });
  const len = (flare) => { const p = a.poseAt('windup', flare ? 12 / 30 : 0); return recordBounds(buildShapes(rig, p, { x: 0, y: 0 })).w; };
  assert.ok(len(true) > len(false) + 1, 'wider with flare');
});

t('boss: 4 slabs, 132 tall, core only hurts when exposed', () => {
  const rig = rigs.latchup;
  assert.equal(rig.parts.filter((p) => /^slab\d$/.test(p.id)).length, 4);
  const p = rig.restPose();
  const hurt = rig.hurtBoxes(p).map((b) => b.id);
  assert.deepEqual(hurt, ['armour']);
  const q = rig.restPose({ exposed: 1 });
  assert.deepEqual(rig.hurtBoxes(q).map((b) => b.id).sort(), ['armour', 'core']);
  const solid = createAnimator(rig).toSolid(null, { x: 0, y: 0, z: 0 });
  assert.ok(solid.some((s) => s.kind === 'box3') && solid.some((s) => s.kind === 'cyl'));
  const top = Math.max(...solid.filter((s) => s.id === 'cap').map((s) => s.center[1] + 6));
  near(top, 132, 0.01);
  // Slabs turn with their clips.
  const a = createAnimator(rig, { clip: 'well_sweep' });
  const r0 = a.poseAt('well_sweep', 0).bones.slab2.rot, r1 = a.poseAt('well_sweep', 24 / 30).bones.slab2.rot;
  assert.ok(Math.abs(r1 - r0) > 90);
});

t('boss lights: the core light scales with latch', () => {
  const rig = rigs.latchup;
  const off = buildLights(rig, rig.restPose({ latch: 0 }), { x: 0, y: 0 });
  const on = buildLights(rig, rig.restPose({ latch: 1 }), { x: 0, y: 0 });
  assert.ok(on[0].intensity > off[0].intensity); assert.equal(on[0].shadow, true); assert.equal(on[0].radius, 80);
});

t('hero lights: visor and antenna tip', () => {
  const rig = rigs.hero_side;
  const l = buildLights(rig, rig.restPose(), { x: 0, y: 0 });
  assert.deepEqual(l.map((x) => x.color).sort(), ['#5ff3ff', '#ffb23d']);
  assert.ok(l.every((x) => x.kind === 'point' && x.shadow === false));
});

// The solid view sees the hero from behind by default. yaw turns it.
t('hero 3d: 24 x 41, back view by default, yaw 180 shows the visor', () => {
  const rig = rigs.hero_3d;
  const pose = rig.restPose();
  const back = buildShapes(rig, pose, { x: 0, y: 0 }, { zBase: 0 });
  const b = recordBounds(back);
  near(b.w, 24, 0.51); near(b.h, 41, 0.51);
  const top = (list, id) => { const r = list.find((x) => x.id === id); return r.z; };
  // From behind the head covers the visor, and the two back slots are on top of the head.
  assert.ok(top(back, 'visor') < top(back, 'head') && top(back, 'earL') > top(back, 'head'));
  const front = buildShapes(rig, pose, { x: 0, y: 0 }, { zBase: 0, yaw: 180 });
  assert.ok(top(front, 'visor') > top(front, 'head') && top(front, 'visorCore') > top(front, 'visor') && top(front, 'earL') < top(front, 'head'));
  const bf = recordBounds(front);
  near(bf.w, 24, 0.51); near(bf.h, 41, 0.51);
  // The antenna bends to the model's left: screen left from behind, screen right from the front.
  const tx = (list) => list.find((r) => r.id === 'tip').x;
  assert.ok(tx(back) < -3 && tx(front) > 3);
  near(tx(back), -tx(front), 1e-6);
  // A quarter turn shows the side: the head is 16 deep.
  const side = buildShapes(rig, pose, { x: 0, y: 0 }, { zBase: 0, yaw: 90 });
  near(side.find((r) => r.id === 'head').w, 16, 1e-6);
  // The animator passes yaw through.
  const a = createAnimator(rig);
  a.setYaw(180);
  assert.ok(top(a.toShapes(null, { x: 0, y: 0 }), 'visor') > top(a.toShapes(null, { x: 0, y: 0 }), 'head'));
  const lights = buildLights(rig, pose, { x: 0, y: 0 }, { yaw: 180 });
  assert.equal(lights.length, 2);
  near(lights.find((l) => l.color === '#5ff3ff').z, 8.4, 1e-6, 'the visor light is on the near side after the turn');
});

t('roll: the tucked body turns about its own centre and stays above the floor', () => {
  for (const id of ['hero_side', 'hero_3d']) {
    const rig = rigs[id];
    const a = createAnimator(rig);
    const clip = rig.clips.get('roll');
    let turned = 0;
    for (let f = 0; f <= clip.frames; f += 0.5) {
      const p = a.poseAt('roll', f / clip.fps);
      const b = recordBounds(buildShapes(rig, p, { x: 0, y: 0 }, { zBase: 0 }));
      // Screen y is down and the feet line is y = 0. The body may dip 2 px at most (the outline and a corner).
      assert.ok(b.y1 <= 2.01, id + ' frame ' + f + ' dips ' + b.y1.toFixed(2) + ' px under the floor');
      if (id === 'hero_side') {
        assert.ok(b.h <= 34.01, 'never taller than standing: ' + b.h.toFixed(1));
        // The 20 x 13 head has a 23.9 px diagonal. At 0.75 scale plus the folded limbs the ball is about 26 px.
        if (f >= 3 && f <= 8) assert.ok(b.h <= 27, 'tucked height at frame ' + f + ' is ' + b.h.toFixed(1));
      }
      turned = Math.min(turned, id === 'hero_side' ? p.bones.hip.rot : 0);
    }
    if (id === 'hero_side') near(turned, -360, 0.5, 'one full turn forward');
    // It ends standing.
    const end = a.poseAt('roll', clip.duration), rest = a.poseAt('idle', 0);
    near(end.bones.head.y, rest.bones.head.y, 0.01, id + ' head back up');
    near(((end.bones.head.x % 1) + 1) % 1, ((rest.bones.head.x % 1) + 1) % 1, 0.01);
  }
});

t('arms swing in the run and the walk, opposite to the legs', () => {
  const a = createAnimator(rigs.hero_side);
  const p0 = a.poseAt('run', 0), p3 = a.poseAt('run', 3 / 24);
  // Near leg forward at frame 0: the near arm (upperArmL) is back, the far arm forward. Mirrored at frame 3.
  assert.ok(p0.bones.thighNear.rot > 20 && p0.bones.upperArmL.rot < -15 && p0.bones.upperArmR.rot > 15);
  assert.ok(p3.bones.thighNear.rot < -20 && p3.bones.upperArmL.rot > 15 && p3.bones.upperArmR.rot < -15);
  const t3 = createAnimator(rigs.hero_top);
  const w0 = t3.poseAt('walk', 0), w3 = t3.poseAt('walk', 3 / 18);   // round 4: the plan walk runs at 18 fps
  assert.ok(w0.bones.footL.x > w0.bones.footR.x + 3 && w3.bones.footL.x < w3.bones.footR.x - 3, 'feet alternate');
});

t('facing -1 mirrors the body', () => {
  const rig = rigs.hero_side;
  const a = buildShapes(rig, rig.restPose(), { x: 50, y: 50 }, { facing: 1 });
  const b = buildShapes(rig, rig.restPose(), { x: 50, y: 50 }, { facing: -1 });
  const va = a.find((r) => r.id === 'visor'), vb = b.find((r) => r.id === 'visor');
  near(va.x - 50, -(vb.x - 50), 1e-9); near(va.y, vb.y, 1e-9);
});

t('hit flash turns every part white for 2 ticks', () => {
  const a = createAnimator(rigs.hero_side);
  a.hit(2);
  assert.ok(a.toShapes(null, { x: 0, y: 0 }).every((r) => r.palette === '#ffffff'));
  a.update(1 / 60); a.update(1 / 60);
  assert.ok(a.toShapes(null, { x: 0, y: 0 }).some((r) => r.palette !== '#ffffff'));
});

t('squash: landing goes to about (1.25, 0.75) and returns in about 0.25 s, volume near 1', () => {
  const s = createSquash();
  s.land();
  near(s.x, 1.25, 1e-9); near(s.y, 0.75, 1e-9);
  assert.ok(s.volume > 0.9 && s.volume < 1.05);
  let tm = 0;
  while (s.x !== 1 && tm < 1) { s.step(1 / 60); tm += 1 / 60; if (s.volume < 0.9 || s.volume > 1.1) assert.fail('volume ' + s.volume); }
  near(tm, 0.25, 0.04);
  const j = createSquash().jump();
  near(j.x, 0.75, 1e-9); near(j.y, 1.25, 1e-9);
  // Squash scales about the feet: the feet y does not move.
  const rig = rigs.hero_side;
  const normal = buildShapes(rig, rig.restPose(), { x: 0, y: 0 }, { zBase: 0 });
  const sq = buildShapes(rig, rig.restPose(), { x: 0, y: 0 }, { zBase: 0, squash: { x: 1.25, y: 0.75 } });
  const bn = recordBounds(normal), bs = recordBounds(sq);
  near(bs.y1, bn.y1, 0.3, 'feet stay'); near(bs.h, bn.h * 0.75, 1);
  assert.ok(bs.w > bn.w);
});

t('hit stop: 3 / 6 / 8 ticks, longest wins', () => {
  const h = createHitStop();
  h.trigger('light');
  let frozen = 0; while (h.step()) frozen++;
  assert.equal(frozen, 3);
  h.trigger('heavy'); h.trigger('light');
  frozen = 0; while (h.step()) frozen++;
  assert.equal(frozen, 6);
  h.trigger('kill'); frozen = 0; while (h.step()) frozen++;
  assert.equal(frozen, 8);
  assert.equal(h.scale, 1);
});

t('shake: trauma squared, whole px, max 6, smooth noise, off switch, decay', () => {
  const tr = createTrauma({ seed: 3 });
  tr.add('kill');
  let m = 0, jump = 0, prev = null, sum = 0;
  for (let i = 0; i < 200; i++) {
    const s = tr.shake; assert.ok(Number.isInteger(s.x) && Number.isInteger(s.y)); m = Math.max(m, Math.abs(s.x), Math.abs(s.y));
    if (prev) { const d = Math.max(Math.abs(s.x - prev.x), Math.abs(s.y - prev.y)); jump = Math.max(jump, d); sum += d; }
    prev = s;
  }
  // One kill is 0.6 trauma: 0.36 x 6 px = 2.2 px at the top of the noise.
  assert.ok(m <= 3 && m >= 2, 'max ' + m);
  // Smooth noise (cheat sheet): the offset sways. Most ticks it stays or moves 1 px; a fresh random each tick jumped
  // up to 4 px and moved on most ticks.
  assert.ok(jump <= 1, 'largest step between two ticks ' + jump);
  assert.ok(sum / 199 < 0.75, 'mean step between two ticks ' + (sum / 199).toFixed(2));
  // Full trauma reaches the 6 px top.
  const full = createTrauma({ seed: 5 }); full.add(1);
  let mf = 0; for (let i = 0; i < 300; i++) { const s = full.shake; mf = Math.max(mf, Math.abs(s.x), Math.abs(s.y)); }
  assert.ok(mf <= 6 && mf >= 5, 'full trauma max ' + mf);
  tr.setEnabled(false);
  assert.deepEqual(tr.shake, { x: 0, y: 0 });
  tr.setEnabled(true);
  for (let i = 0; i < 120; i++) tr.step(1 / 60);
  assert.equal(tr.trauma, 0);
  assert.deepEqual(tr.shake, { x: 0, y: 0 });
  tr.add(0.5, { x: 1, y: 0 });
  let sx = 0, sy = 0;
  for (let i = 0; i < 100; i++) { const s = tr.shake; sx += Math.abs(s.x); sy += Math.abs(s.y); }
  assert.ok(sx > sy * 3, 'directional shake goes along the hit');
});

t('print of the hero (ascii) looks like a boxy cream body', () => {
  const rig = rigs.hero_side;
  const recs = buildShapes(rig, rig.restPose(), { x: 0, y: 0 }, { zBase: 0 });
  const rs = rasterize(recs, -8, -26, 16, 28);
  const art = ascii(rs);
  assert.ok(art.split('\n').filter((l) => l.includes('#')).length >= 23);
  if (process.env.SHOW) console.log(art);
});

console.log('\nanim tests: ' + n + ' passed');
