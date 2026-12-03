// Side view, round 4: hero details, the cone lamp, the stage top face, the back layers and the level outlines.
// No browser. Run: node qa/hairline/side.test.mjs
import assert from 'node:assert/strict';
import { createInput, createRng, isInPalette } from '../../public/hairline/engine/core/index.js';
import { ROOMS } from '../../public/hairline/engine/content/index.js';
import { loadBuiltinRig, buildShapes, rasterize } from '../../public/hairline/engine/anim/index.js';
import { coneGeom } from '../../public/hairline/engine/light/lightmath.js';
import { createSideView, OUTLINE, LAMP, FAR_COLUMNS } from '../../public/hairline/engine/views/side.js';

let n = 0;
const ok = (m) => { n++; console.log('ok', m); };
const SHELL = { L: '#f2e6d0', M: '#c9b79a', D: '#6e5f52' };
const masks = (r) => (Array.isArray(r.mask) ? r.mask : [r.mask || 'none']);

// ---------------------------------------------------------------------------------------------- the hero rig
const rig = loadBuiltinRig('hero_side');
const recs = buildShapes(rig, rig.restPose(), { x: 0, y: 0 }, { zBase: 0 });
const by = (id) => { const r = recs.find((x) => x.id === id); assert.ok(r, 'part ' + id); return r; };
const box = (r) => ({ x0: r.x - r.w / 2, x1: r.x + r.w / 2, y0: r.y - r.h / 2, y1: r.y + r.h / 2 });
// The main tone of a part: the colour its ramp holds most often.
const tone = (r) => {
  if (!r.ramp) return r.palette;
  const c = new Map();
  for (const h of r.ramp) if (h !== OUTLINE) c.set(h, (c.get(h) || 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1])[0][0];
};

{
  // Visor: the dark bezel shows on all four sides of the cyan panel, and the bezel is inside the head.
  const head = box(by('head')), bezel = box(by('bezel')), visor = box(by('visor')), core = box(by('visorCore'));
  assert.equal(by('bezel').palette, OUTLINE);
  for (const [a, b, side] of [[visor.x0 - bezel.x0, 1, 'back'], [bezel.x1 - visor.x1, 1, 'front'], [visor.y0 - bezel.y0, 1, 'top'], [bezel.y1 - visor.y1, 1, 'bottom']]) {
    assert.ok(a >= b, `the bezel shows ${a} px on the ${side} side of the visor`);
  }
  assert.ok(bezel.x0 >= head.x0 + 1 && bezel.x1 <= head.x1 - 1 && bezel.y0 >= head.y0 + 2 && bezel.y1 <= head.y1 - 2, 'the head shell frames the bezel');
  assert.ok(core.x0 >= visor.x0 + 1 && core.x1 <= visor.x1 - 1 && core.y0 >= visor.y0 + 1 && core.y1 <= visor.y1 - 1, 'the core has cyan all round it');
  for (const v of [bezel, visor, core]) for (const k of ['x0', 'x1', 'y0', 'y1']) assert.ok(Number.isInteger(v[k]), 'visor parts sit on whole pixels');
  ok('hero: a dark bezel frames the cyan visor panel on four sides; the core sits inside the panel');
}

{
  // Antenna: a collar, a copper pipe 2 px thick that rises, a 90 degree bend to the front, an amber tip at its end.
  const collar = box(by('collar')), pipe = box(by('antenna')), arm = box(by('antennaArm')), tip = box(by('tip')), head = box(by('head'));
  assert.equal(pipe.x1 - pipe.x0, 2, 'pipe is 2 px thick'); assert.equal(arm.y1 - arm.y0, 2, 'the bend is 2 px thick');
  assert.ok(pipe.y1 - pipe.y0 >= 3, 'the pipe rises 3 px or more');
  assert.equal(arm.y0, pipe.y0, 'the bend starts at the top of the pipe');
  assert.ok(arm.x1 > pipe.x1 && arm.x0 <= pipe.x1, 'the bend joins the pipe and goes forward');
  assert.equal(tip.x0, arm.x1, 'the tip is the end of the bend'); assert.equal(tip.y0, arm.y0);
  assert.ok(collar.y1 <= head.y0 + 1e-9 && collar.y0 >= pipe.y1 - 1e-9 && collar.x1 - collar.x0 > pipe.x1 - pipe.x0, 'a wider collar sits between the head and the pipe');
  assert.ok(by('antenna').ramp.includes('#d9772c') && by('antennaArm').ramp.includes('#d9772c'), 'copper pipe');
  assert.ok(by('tip').ramp.includes('#ffb23d') && by('tip').emissive.color === '#ffb23d', 'amber tip that glows');
  assert.ok(by('tip').emissive.k <= 0.6 && by('visor').emissive.k <= 0.4, 'small halos: the tip and the panel do not flood the head');
  ok('hero: bent copper antenna (collar, 2 px pipe, bend to the front) with the amber tip');
}

{
  // Arm: a cuff band on the forearm and a gripper with two fingers.
  for (const name of ['Near', 'Far']) {
    const fore = box(by('fore' + name)), cuff = box(by('cuff' + name)), hand = box(by('hand' + name)), grip = box(by('grip' + name));
    assert.ok(cuff.y1 - cuff.y0 >= 2 && cuff.x1 - cuff.x0 === fore.x1 - fore.x0, 'the cuff is a band 2 px high across the forearm');
    assert.ok(cuff.y0 >= fore.y0 && cuff.y1 <= fore.y1, 'the cuff is on the forearm');
    assert.equal(tone(by('cuff' + name)), SHELL.D, 'the cuff is the dark tone');
    assert.equal(by('grip' + name).palette, OUTLINE);
    assert.equal(grip.y1, hand.y1, 'the notch opens at the end of the hand');
    assert.ok(grip.x0 - hand.x0 >= 1 && hand.x1 - grip.x1 >= 1, 'a finger on each side of the notch');
    assert.ok(grip.y1 - grip.y0 >= 2 && grip.y0 > hand.y0, 'the notch is 2 px deep and the palm is whole');
  }
  assert.equal(tone(by('handNear')), SHELL.L, 'the near hand is lighter than the sleeve');
  assert.equal(tone(by('armNear')), SHELL.M);
  assert.equal(tone(by('cuffLineNear')), SHELL.L, 'a light line over the cuff');
  ok('hero: cuff band and two finger gripper on both arms');
}

{
  // Legs: a gap of 3 px at rest. The raster of the leg rows has empty columns between the two legs.
  const near = box(by('shinNear')), far = box(by('shinFar'));
  assert.ok(far.x0 - near.x1 >= 3, `gap between the legs is ${far.x0 - near.x1} px`);
  const rs = rasterize(recs, -12, -6, 24, 6);
  for (let y = 1; y < 6; y++) {
    let run = 0, best = 0, seen = false, open = false;
    for (let x = 0; x < rs.w; x++) {
      const c = rs.cov[y * rs.w + x];
      if (c) { if (seen && open) best = Math.max(best, run); seen = true; open = false; run = 0; } else if (seen) { open = true; run++; }
    }
    assert.ok(best >= 3, `leg row ${y}: ${best} empty px between the legs`);
  }
  // A 1 px outline on each leg leaves 1 px of floor in a 3 px gap.
  ok('hero: 3 px gap between the legs at rest');
}

{
  // Three flat tones on the head and on the torso: light, mid and dark, each over a real area.
  const area = (ids) => { const a = { [SHELL.L]: 0, [SHELL.M]: 0, [SHELL.D]: 0 }; const list = recs.filter((r) => ids.includes(r.id)); const rs = rasterize(list, -12, -32, 24, 34); for (let i = 0; i < rs.top.length; i++) if (rs.top[i] >= 0) { const t = tone(list[rs.top[i]]); if (t in a) a[t]++; } return a; };
  const head = area(['head', 'headLight', 'headBase']);
  const torso = area(['torso', 'torsoFront', 'torsoNeck', 'torsoBase']);
  for (const [name, a, min] of [['head', head, 24], ['torso', torso, 12]]) {
    for (const k of ['L', 'M', 'D']) assert.ok(a[SHELL[k]] >= min, `${name}: tone ${k} covers ${a[SHELL[k]]} px (at least ${min})`);
    assert.ok(a[SHELL.M] > a[SHELL.L] && a[SHELL.M] > a[SHELL.D], `${name}: the mid tone is the largest`);
  }
  ok(`hero: three ramp steps on the head (${Object.values(head)}) and on the torso (${Object.values(torso)})`);
}

// ---------------------------------------------------------------------------------------------- the view
function mount() {
  const calls = [];
  let frame = null;
  const renderer = { setRoomSDF: () => {}, begin: (f) => { frame = f; calls.length = 0; }, drawShape: (a) => calls.push(a), end: () => {} };
  const input = createInput();
  const view = createSideView();
  view.init({ core: { input, rng: createRng(3) }, renderer });
  view.enter(null);
  const draw = () => { view.draw(renderer, 1); return { back: calls[0], level: calls[1], dyn: calls[2], near: calls[3], frame }; };
  const step = (k) => { for (let t = 0; t < k; t++) { input.poll(); view.update(1 / 60); } };
  return { view, draw, step };
}
const m = mount();
const f = m.draw();
const SY = 208, SX0 = 224, SX1 = 416;

{
  // The stage lamp is one cone light with a pool. The beam is on the back wall and ends on the stage walk line.
  const cones = ROOMS.demo_side.lights.filter((l) => l.kind === 'cone');
  assert.equal(cones.length, 1, 'one cone light');
  const c = cones[0];
  assert.equal(f.frame.lights.filter((l) => l.kind === 'cone')[0], c, 'the cone reaches the frame');
  assert.ok(f.frame.lights.filter((l) => l.kind !== 'cone').length <= 14, 'point lights leave room for the shell');
  assert.equal(c.x, LAMP.x); assert.equal(c.z, LAMP.beamZ);
  assert.ok(Math.abs(c.y - LAMP.y) <= 2, 'the beam starts at the lamp mouth');
  assert.equal(c.y + c.length, SY, 'the beam ends on the walk line of the stage');
  assert.equal(c.x, (SX0 + SX1) / 2, 'the lamp is over the centre of the stage');
  assert.equal(c.steps, 3); assert.equal(c.ramp.length, 3);
  for (const h of [...c.ramp, c.color, c.pool.color]) assert.ok(isInPalette('B1', h), 'beam colour ' + h);
  const lum = (h) => parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.59 + parseInt(h.slice(5, 7), 16) * 0.11;
  assert.ok(lum(c.ramp[0]) < lum(c.ramp[1]) && lum(c.ramp[1]) < lum(c.ramp[2]) && lum(c.ramp[0]) > lum('#12303a'), 'beam steps go dim to bright, all brighter than the wall');
  assert.ok(c.pool && c.pool.intensity > 0 && c.pool.radius >= 60 && c.pool.radius <= (SX1 - SX0) / 2, 'the pool fits the stage');
  assert.ok(parseInt(c.pool.color.slice(1, 3), 16) > parseInt(c.pool.color.slice(5, 7), 16) + 60, 'the pool is warm');
  const g = coneGeom(c);
  const halfAtFloor = g.t1 * g.tan;
  assert.ok(halfAtFloor >= 45 && halfAtFloor <= (SX1 - SX0) / 2, `the beam is ${Math.round(halfAtFloor * 2)} px wide on the stage`);
  // Only the back wall is behind the beam plane. Every other layer is in front, so the beam never covers it.
  const behind = f.back.filter((r) => r.z < LAMP.beamZ);
  assert.ok(behind.length >= 2 && behind.every((r) => r._f === undefined && !r.ramp), 'behind the beam: flat wall shapes that do not move');
  for (const batch of [f.level, f.dyn, f.near]) for (const r of batch) assert.ok(r.z > LAMP.beamZ, 'in front of the beam plane');
  assert.ok(!f.back.some((r) => r.type === 'poly' && r._f === undefined), 'the old drawn light shaft is gone');
  // The lamp: a glowing bulb at the cone mouth, under an outlined shade.
  const bulb = f.level.find((r) => r.emissive && r.emissive.color === '#ffd08a' && Math.abs(r.x - LAMP.x) < 1 && Math.abs(r.y - LAMP.y) < 3);
  assert.ok(bulb && bulb.emissive.k >= 0.5, 'bulb at the cone mouth');
  assert.ok(f.level.some((r) => r.type === 'poly' && r.x === LAMP.x && r.y < LAMP.y && masks(r).includes('outline')), 'lamp shade');
  ok('lamp: one stepped cone light on the back wall plane, a warm pool on the stage walk line, a bulb and a shade');
}

{
  // The stage has a top face: flat pieces of the plate material that the walk line runs through.
  const faces = f.level.filter((r) => r.type === 'poly' && r.material === 7);
  assert.ok(faces.length >= 3, 'face, groove and inner disc');
  const ext = (r) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < r.pts.length; i += 2) { x0 = Math.min(x0, r.x + r.pts[i]); x1 = Math.max(x1, r.x + r.pts[i]); y0 = Math.min(y0, r.y + r.pts[i + 1]); y1 = Math.max(y1, r.y + r.pts[i + 1]); } return { x0, x1, y0, y1 }; };
  const outer = faces.map(ext).sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0))[0];
  assert.ok(outer.y0 <= SY - 4 && outer.y1 >= SY + 2, `the top face spans y ${outer.y0} to ${outer.y1} round the walk line ${SY}`);
  assert.ok(outer.y1 - outer.y0 >= 8, 'the face is 8 px high or more');
  assert.ok(outer.x0 >= SX0 && outer.x1 <= SX1 && outer.x1 - outer.x0 >= (SX1 - SX0) - 8, 'the face is as wide as the stage');
  const zs = faces.map((r) => r.z).sort((a, b) => a - b);
  assert.ok(zs[zs.length - 1] - zs[0] < 0.25, 'the rings share one outline (z steps under 0.25)');
  const inner = faces.find((r) => r.ramp.includes('#ffd08a') && r.ramp.includes('#f2a24a') && r.ramp[0] === OUTLINE && r !== faces[0]);
  assert.ok(inner, 'a gold inner disc');
  const pool = ROOMS.demo_side.lights.find((l) => l.kind === 'cone').pool;
  const ie = ext(inner);
  assert.ok(ie.x0 < LAMP.x - pool.radius + 12 && ie.x1 > LAMP.x + pool.radius - 12, 'the pool lies on the inner disc');
  // The hero stands in front of the face.
  for (const r of f.dyn) if (r.id) assert.ok(r.z > zs[zs.length - 1]);
  ok('stage: a top face 10 px high round the walk line, with a groove and a gold disc under the lamp pool');
}

{
  // Back layers: wall traces (0.3), far machines (0.45) and mid pipes and tanks (0.7). Copper at two depths.
  const layer = (k) => f.back.filter((r) => r._f === k);
  const far = layer(0.45), mid = layer(0.7), traces = layer(0.3);
  assert.ok(traces.length >= 10 && far.length >= 60 && mid.length >= 60, `layers: ${traces.length} trace, ${far.length} far, ${mid.length} mid shapes`);
  const copper = new Set(['#3a1d10', '#6b3216', '#a2501f', '#d9772c']);
  const farCopper = far.filter((r) => copper.has(r.palette)).length;
  assert.ok(farCopper >= far.length * 0.5, `far layer: ${farCopper} of ${far.length} shapes are dark copper`);
  assert.ok(far.every((r) => !r.ramp), 'far layer: flat palette colours only (fog; no lamp changes it)');
  assert.ok(!far.some((r) => r.palette === '#a2501f' && !r.emissive) && !far.some((r) => r.palette === '#d9772c'), 'far layer stays darker than the mid layer');
  const midRamp = mid.filter((r) => r.ramp && r.ramp.includes('#a2501f') && r.ramp.includes('#d9772c'));
  assert.ok(midRamp.length >= mid.length * 0.8, 'mid layer: lit copper ramps');
  for (const r of [...far, ...mid, ...traces]) {
    assert.ok(!masks(r).includes('outline'), 'back layers have no outline');
    for (const h of r.ramp || [r.palette]) assert.ok(isInPalette('B1', h), 'B1 colour ' + h);
  }
  // Machines, not only pipes: a wide far cabinet and a mid tank with a gauge.
  assert.ok(far.some((r) => r.w >= 30 && r.h >= 28 && r.h < 60), 'far layer has a cabinet');
  assert.ok(mid.some((r) => r.type === 'rbox' && r.w >= 24 && r.h >= 48 && r.r >= 4), 'mid layer has a tank');
  assert.ok(mid.some((r) => r.type === 'ring'), 'mid layer has a valve wheel');
  assert.ok(mid.filter((r) => r.type === 'rbox' && (r.w >= 60 || r.h >= 60)).length >= 6, 'mid layer has long pipe runs');
  const zmax = (l) => Math.max(...l.map((r) => r.z)), zmin = (l) => Math.min(...l.map((r) => r.z));
  assert.ok(zmax(traces) < zmin(far) && zmax(far) < zmin(mid) && zmax(mid) < Math.min(...f.level.map((r) => r.z)), 'depth order: traces, far, mid, level');
  // Parallax in whole px, and each layer at its own speed.
  const x0 = new Map(f.back.map((r) => [r, r.x]));
  m.view.spawnAt(600, 224); m.step(200);
  const g = m.draw();
  const cx = Math.round(m.view.camera.x);
  assert.ok(cx >= 150, 'camera at the right end');
  for (const [k, list] of [[0.3, traces], [0.45, far], [0.7, mid]]) {
    const want = Math.round(cx * (1 - k));
    for (const r of list) assert.equal(r.x - x0.get(r), want, `layer ${k} moves ${want} px for a camera move of ${cx}`);
  }
  // No far column crosses the middle of the beam at any camera place (the beam is on the wall behind it).
  for (let c = 0; c <= 160; c += 4) for (const bx of FAR_COLUMNS) {
    const x = bx + Math.round(c * 0.55);
    assert.ok(x + 27 < LAMP.x - 30 || x - 27 > LAMP.x + 30, `far column ${bx} at camera ${c} covers the beam`);
  }
  assert.equal(g.back, f.back, 'the back layer list is reused');
  m.view.spawnAt(88, 224); m.step(200);
  ok(`back wall: ${far.length} far machine shapes (0.45) and ${mid.length} mid pipe and tank shapes (0.7), copper, parallax in whole px`);
}

{
  // Outlines: every outlined level piece uses the same dark colour, and every large piece is outlined.
  let outlined = 0;
  for (const r of f.level) {
    if (!masks(r).includes('outline')) continue;
    outlined++;
    assert.ok(Array.isArray(r.ramp), 'an outlined level piece has a ramp');
    assert.equal(r.ramp[0], OUTLINE, `outline colour of a level piece at ${r.x},${r.y} is ${r.ramp[0]}`);
  }
  assert.ok(outlined >= 150, `${outlined} outlined level shapes`);
  // A piece without the mask must lie inside an outlined piece (a rivet, an inset, a lamp glass), or be a
  // light strip. Check: its centre is covered by an outlined shape with a lower or equal z.
  const inside = (o, x, y) => (o.type === 'circle' ? Math.hypot(x - o.x, y - o.y) <= o.w / 2 : o.type === 'poly' ? Math.abs(x - o.x) <= 96 && Math.abs(y - o.y) <= 16 : Math.abs(x - o.x) <= o.w / 2 && Math.abs(y - o.y) <= o.h / 2);
  let bare = 0;
  for (const r of f.level) {
    if (masks(r).includes('outline') || r.emissive) continue;
    if (!f.level.some((o) => masks(o).includes('outline') && o.z <= r.z && inside(o, r.x, r.y))) bare++;
  }
  assert.equal(bare, 0, `${bare} level pieces have no outline and are not inside an outlined piece`);
  assert.equal(OUTLINE, '#1a1220');
  ok(`outlines: ${outlined} outlined level shapes, all with ${OUTLINE}; no bare level piece`);
}

{
  // The hero in the frame: no halo and no beam is drawn over any of its parts, details included.
  const hero = f.dyn.filter((r) => typeof r.id === 'string' && rig.parts.some((p) => p.id === r.id));
  assert.ok(hero.length >= 30, `${hero.length} hero records`);
  for (const r of hero) assert.ok(masks(r).includes('noglow'), `hero part ${r.id} has the noglow mask`);
  assert.ok(hero.find((r) => r.id === 'visorCore').emissive.k < 0.45, 'the core throws no halo in this view');
  assert.equal(hero.find((r) => r.id === 'visorCore').emissive.color, '#e8ffff');
  const a = m.draw().dyn.find((r) => r.id === 'visorCore').emissive, b = m.draw().dyn.find((r) => r.id === 'visorCore').emissive;
  assert.equal(a, b, 'the same emissive object each frame (no per-frame garbage)');
  ok('hero in the side view: every part has noglow, the visor core has no halo');
}

console.log(`side.test: ${n} passed`);
