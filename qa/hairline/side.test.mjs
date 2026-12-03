// Side view, rounds 4 and 5: hero details, the cone lamp, the stage top face, the back layers and the level outlines.
// Round 5 (critic review of round 4): depth by colour, the wall ramp, glow clusters and motes, the stage rim and
// spill, the under-deck layer, the lamp spill, and the hero against hero_sheet.jpg.
// No browser. Run: node qa/hairline/side.test.mjs
import assert from 'node:assert/strict';
import { createInput, createRng, isInPalette, PALETTES } from '../../public/hairline/engine/core/index.js';
import { ROOMS } from '../../public/hairline/engine/content/index.js';
import { loadBuiltinRig, buildShapes, rasterize } from '../../public/hairline/engine/anim/index.js';
import { coneGeom, beamLevel } from '../../public/hairline/engine/light/lightmath.js';
import { createSideView, OUTLINE, LAMP, FAR_COLUMNS, WALL, FAR, MID, UNDER, SLAB, ORBS, MOTES, HERO_WARM, HERO_LINE, heroRamps, BAND, STAGE, SWING, SWING_COLORS, HURT, STUN, TOWER, DECK_BASE, PLATFORM_LIP, ORB_TONES, NEEDLE_LEN } from '../../public/hairline/engine/views/side.js';

let n = 0;
const ok = (m) => { n++; console.log('ok', m); };
const SHELL = { L: '#f2e6d0', M: '#c9b79a', D: '#6e5f52' };
// Round 6: the hero's outline is the shared warm grey (every biome palette has it; the round 5 brown of B1 broke
// the descent lead-in). Only the brown trim is a B1 colour, swapped in by the side view.
const LINE = HERO_LINE, BROWN = HERO_WARM.BROWN;
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const lumOf = (h) => { const c = rgb(h); return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; };
const dist = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const masks = (r) => (Array.isArray(r.mask) ? r.mask : [r.mask || 'none']);

// ---------------------------------------------------------------------------------------------- the hero rig
const rig = loadBuiltinRig('hero_side');
const recs = buildShapes(rig, rig.restPose(), { x: 0, y: 0 }, { zBase: 0 });
// The rig keeps shared colours in its LINE and BROWN slots (it is also drawn in palettes with no brown).
// The side view swaps in the browns of B1. The checks below look at the hero as the side view draws it.
const rigRamps = new Map(recs.filter((r) => r.ramp).map((r) => [r.id, r.ramp]));
const warm = heroRamps(rig);
for (const r of recs) if (r.ramp && warm.has(r.id)) r.ramp = warm.get(r.id);
const by = (id) => { const r = recs.find((x) => x.id === id); assert.ok(r, 'part ' + id); return r; };
const box = (r) => ({ x0: r.x - r.w / 2, x1: r.x + r.w / 2, y0: r.y - r.h / 2, y1: r.y + r.h / 2 });
// The main tone of a part: the colour its ramp holds most often.
const tone = (r) => {
  if (!r.ramp) return r.palette;
  const c = new Map();
  for (let i = 0; i < r.ramp.length; i++) { const h = r.ramp[i]; if (i === 0 && (h === OUTLINE || h === LINE) && r.ramp.length > 1) continue; c.set(h, (c.get(h) || 0) + 1); }
  return [...c].sort((a, b) => b[1] - a[1])[0][0];
};

{
  // Visor (round 5): a cyan panel 11 x 7 in a dark bezel 1 px wide on all four sides, inside the head, with a
  // lighter core bar 2 px high. Round 4 had a panel 8 x 4.
  const head = box(by('head')), bezel = box(by('bezel')), visor = box(by('visor')), core = box(by('visorCore')), low = box(by('visorLow'));
  assert.equal(by('bezel').palette, OUTLINE);
  assert.equal(visor.x1 - visor.x0, 11, 'the panel is 11 px wide'); assert.equal(visor.y1 - visor.y0, 7, 'the panel is 7 px high');
  for (const [a, side] of [[visor.x0 - bezel.x0, 'back'], [bezel.x1 - visor.x1, 'front'], [visor.y0 - bezel.y0, 'top'], [bezel.y1 - visor.y1, 'bottom']]) {
    assert.equal(a, 1, `the bezel shows ${a} px on the ${side} side of the visor`);
  }
  assert.ok(bezel.x0 >= head.x0 + 1 && bezel.x1 <= head.x1 - 1 && bezel.y0 >= head.y0 + 2 && bezel.y1 <= head.y1 - 2, 'the head shell frames the bezel');
  assert.ok((visor.x0 + visor.x1) / 2 > (head.x0 + head.x1) / 2, 'the visor is toward the front of the head');
  assert.ok(core.x0 >= visor.x0 + 1 && core.x1 <= visor.x1 - 1 && core.y0 >= visor.y0 + 1 && core.y1 <= visor.y1 - 1, 'the core has cyan all round it');
  assert.equal(core.y1 - core.y0, 2, 'the core bar is 2 px high'); assert.ok(core.x1 - core.x0 >= 6, 'the core is a bar');
  assert.equal(by('visor').palette, '#5ff3ff'); assert.equal(by('visorCore').palette, '#e8ffff');
  assert.ok(lumOf(by('visorCore').palette) > lumOf(by('visor').palette), 'the core is lighter than the panel');
  assert.ok(low.y1 === visor.y1 && low.x0 === visor.x0 && low.x1 === visor.x1 && low.y1 - low.y0 === 1 && lumOf(by('visorLow').palette) < lumOf(by('visor').palette), 'a darker bottom row in the panel');
  assert.ok(by('visorCore').z > by('visor').z && by('visorLow').z > by('visor').z && by('visor').z > by('bezel').z && by('bezel').z > by('head').z);
  for (const v of [bezel, visor, core, low]) for (const k of ['x0', 'x1', 'y0', 'y1']) assert.ok(Number.isInteger(v[k]), 'visor parts sit on whole pixels');
  ok('hero: visor 11 x 7 in a 1 px dark bezel, with a lighter core bar 2 px high');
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
  // The tip (round 5): an amber-white core 2 x 2 with a 1 px amber halo round it (a plus 4 x 4 without the corners).
  assert.equal(by('tip').palette, '#fff3c8', 'amber-white core'); assert.equal(tip.x1 - tip.x0, 2); assert.equal(tip.y1 - tip.y0, 2);
  assert.equal(by('tip').emissive.color, '#ffb23d', 'the tip glows amber');
  const hh = box(by('tipHaloH')), hv = box(by('tipHaloV'));
  assert.equal(by('tipHaloH').palette, '#ffb23d'); assert.equal(by('tipHaloV').palette, '#ffb23d');
  assert.ok(hh.x0 === tip.x0 - 1 && hh.x1 === tip.x1 + 1 && hh.y0 === tip.y0 && hh.y1 === tip.y1, 'halo: 1 px in front of and behind the core');
  assert.ok(hv.y0 === tip.y0 - 1 && hv.y1 === tip.y1 + 1 && hv.x0 === tip.x0 && hv.x1 === tip.x1, 'halo: 1 px over and under the core');
  assert.ok(by('tip').z > by('tipHaloH').z && by('tip').z > by('tipHaloV').z && by('tipHaloH').z > by('antennaArm').z, 'the core is over the halo, the halo over the pipe');
  for (const id of ['tip', 'tipHaloH', 'tipHaloV']) assert.ok(!masks(by(id)).includes('outline'), 'the glow has no outline');
  assert.ok(by('tipHaloH').emissive && by('tipHaloV').emissive, 'the halo pixels glow');
  assert.ok(by('tip').emissive.k <= 0.6 && by('visor').emissive.k <= 0.4, 'small halos: the tip and the panel do not flood the head');
  ok('hero: bent copper antenna (collar, 2 px pipe, bend to the front) with an amber-white tip in a 1 px amber halo');
}

{
  // Arm (round 5): three bands. A sleeve, a brown cuff band 2 px high, and a hand with a 2 x 2 gripper notch.
  for (const name of ['Near', 'Far']) {
    const fore = box(by('fore' + name)), cuff = box(by('cuff' + name)), hand = box(by('hand' + name)), grip = box(by('grip' + name));
    assert.ok(cuff.y1 - cuff.y0 === 2 && cuff.x1 - cuff.x0 === fore.x1 - fore.x0, 'the cuff is a band 2 px high across the forearm');
    assert.ok(cuff.y0 >= fore.y0 && cuff.y1 <= fore.y1, 'the cuff is on the forearm');
    assert.equal(tone(by('cuff' + name)), BROWN, 'the cuff is brown, darker than the sleeve and the hand');
    assert.equal(by('grip' + name).palette, OUTLINE);
    assert.equal(grip.y1, hand.y1, 'the notch opens at the end of the hand');
    assert.ok(grip.x0 - hand.x0 >= 1 && hand.x1 - grip.x1 >= 1, 'a finger on each side of the notch');
    assert.ok(grip.y1 - grip.y0 === 2 && grip.x1 - grip.x0 === 2 && grip.y0 > hand.y0, 'the notch is 2 x 2 and the palm is whole');
    assert.ok(!recs.some((r) => r.id === 'cuffLine' + name || r.id === 'cap' + name), 'no extra stripes on the arm');
  }
  assert.equal(tone(by('armNear')), SHELL.L, 'the near sleeve is the light tone');
  assert.equal(tone(by('foreNear')), SHELL.L);
  assert.equal(tone(by('handNear')), SHELL.M, 'the hand is a darker tone than the sleeve');
  assert.equal(tone(by('torso')), SHELL.M, 'the torso side is the mid tone, so the light sleeve stands off it');
  // The gap between the arm and the torso: the near arm is an outlined piece in front of the torso and overlaps it,
  // so its outline is drawn on the torso beside it.
  const armB = box(by('armNear')), torsoB = box(by('torso'));
  assert.ok(masks(by('armNear')).includes('outline') && by('armNear').z > by('torso').z, 'the near arm has its own outline in front of the torso');
  assert.ok(armB.x1 > torsoB.x0 && armB.x1 < torsoB.x1 - 4 && armB.x0 < torsoB.x0, 'the arm lies over the back edge of the torso');
  assert.equal(by('armNear').ramp[0], LINE, 'the gap is the outline colour');
  ok('hero: light sleeve, brown cuff 2 px, hand with a 2 x 2 gripper notch, and a 1 px line between arm and torso');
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
  // Round 5: cream legs with a 1 px brown sole. No grey leg.
  for (const side of ['Near', 'Far']) {
    for (const id of ['thigh' + side, 'shin' + side]) {
      assert.equal(tone(by(id)), SHELL.M, id + ' is cream');
      assert.ok(!by(id).ramp.slice(1).includes(SHELL.D), id + ' has no grey shade step: it stays cream in dim light (round 6: step 0, the outline, is the shared grey)');
    }
    const sole = box(by('sole' + side));
    assert.equal(tone(by('sole' + side)), BROWN, 'brown sole'); assert.equal(sole.y1 - sole.y0, 1, 'the sole is 1 px');
    assert.equal(sole.y1, 0, 'the sole is the bottom row');
  }
  ok('hero: 3 px gap between the legs at rest; cream legs with a 1 px brown sole');
}

{
  // Flat tones on the head and on the torso: light, mid and a dark band, each over a real area. Round 5: the grey
  // tone is only a thin band (it read as another material), and the torso base is brown.
  const area = (ids) => { const a = { [SHELL.L]: 0, [SHELL.M]: 0, [SHELL.D]: 0, [BROWN]: 0 }; const list = recs.filter((r) => ids.includes(r.id)); const rs = rasterize(list, -12, -32, 24, 34); for (let i = 0; i < rs.top.length; i++) if (rs.top[i] >= 0) { const t = tone(list[rs.top[i]]); if (t in a) a[t]++; } return a; };
  const head = area(['head', 'headLight', 'headBase']);
  const torso = area(['torso', 'torsoFront', 'torsoNeck', 'torsoBase']);
  assert.ok(head[SHELL.L] >= 24 && head[SHELL.D] >= 12, `head: light ${head[SHELL.L]} px, dark band ${head[SHELL.D]} px`);
  assert.ok(torso[SHELL.L] >= 12 && torso[SHELL.D] >= 8 && torso[BROWN] >= 8, `torso: light ${torso[SHELL.L]}, dark line ${torso[SHELL.D]}, brown base ${torso[BROWN]} px`);
  for (const [name, a] of [['head', head], ['torso', torso]]) assert.ok(a[SHELL.M] > a[SHELL.L] && a[SHELL.M] > a[SHELL.D], `${name}: the mid tone is the largest`);
  // The whole body: grey covers little, brown trim is there, and cream is the body.
  const shellIds = recs.filter((r) => r.ramp && (r.ramp.includes(SHELL.M) || r.ramp.includes(SHELL.D) || r.ramp.includes(BROWN)) && !r.ramp.includes('#d9772c')).map((r) => r.id);
  const all = area(shellIds);
  const total = all[SHELL.L] + all[SHELL.M] + all[SHELL.D] + all[BROWN];
  assert.ok(total >= 380, `shell area ${total} px`);
  assert.ok(all[SHELL.D] <= total * 0.1, `grey is ${all[SHELL.D]} of ${total} px (at most 10 %)`);
  assert.ok(all[BROWN] >= 20 && all[BROWN] <= total * 0.12, `brown trim is ${all[BROWN]} px`);
  assert.ok(all[SHELL.L] + all[SHELL.M] >= total * 0.82, 'the body is cream');
  ok(`hero: head tones (${Object.values(head)}), torso tones (${Object.values(torso)}); grey ${all[SHELL.D]} and brown ${all[BROWN]} of ${total} px`);
}

{
  // Outline (round 6): a colour of the shared set, lighter than near-black. Deep shade on the shell is brown.
  let outlined = 0;
  for (const r of recs) {
    if (!masks(r).includes('outline')) continue;
    outlined++;
    assert.ok(Array.isArray(r.ramp) && r.ramp[0] === LINE, `part ${r.id} has the hero outline (${r.ramp && r.ramp[0]})`);
  }
  assert.ok(outlined >= 20, `${outlined} outlined parts`);
  // Changed in round 6 (was: a dark brown of B1). The outline must be in every biome palette, so it is a shared colour.
  assert.ok(PALETTES.SHARED.includes(LINE), 'the outline is a shared colour');
  for (const b of Object.keys(PALETTES)) if (b !== 'SHARED') assert.ok(isInPalette(b, LINE), `palette ${b} has the outline colour`);
  assert.ok(lumOf(LINE) > lumOf(OUTLINE) && lumOf(LINE) < lumOf(SHELL.M), 'darker than the shell, lighter than near-black');
  assert.equal(rig.palette.LINE, LINE, 'the rig holds the outline colour itself: no view swaps it');
  assert.ok(!('LINE' in HERO_WARM), 'the side view swaps only the brown trim');
  for (const id of ['head', 'torso']) assert.equal(by(id).ramp[1], BROWN, id + ': the deepest shade step is brown');
  for (const id of ['bezel', 'slot', 'ear', 'gripNear']) assert.equal(by(id).palette, OUTLINE, id + ' stays near-black');
  assert.deepEqual([LINE, BROWN], ['#6e5f52', '#6b3216']); assert.ok(isInPalette('B1', BROWN));
  // The rig itself: shared colours only, so it draws in every palette (the descent draws it in a B2 frame).
  const shared = new Set(PALETTES.SHARED);
  for (const [slot, hex] of Object.entries(rig.palette)) assert.ok(shared.has(hex), `rig slot ${slot} ${hex} is a shared colour`);
  for (const [id, ramp] of rigRamps) for (const h of ramp) assert.ok(shared.has(h), `rig part ${id}: ${h}`);
  // The swap changes only the two slots: same length, and every other entry is the same colour.
  assert.ok(warm.size >= 8 && [...warm.keys()].every((id) => rigRamps.get(id).includes(rig.palette.BROWN)), `${warm.size} parts get the warm ramp: round 6, only the parts with brown in them (was every outlined part)`);
  for (const [id, w] of warm) {
    const base = rigRamps.get(id);
    assert.ok(base && base.length === w.length && Object.isFrozen(w), 'warm ramp of ' + id);
    for (let i = 0; i < w.length; i++) assert.ok(w[i] === base[i] || (w[i] === LINE && base[i] === rig.palette.LINE && i === 0) || (w[i] === BROWN && base[i] === rig.palette.BROWN), `${id} step ${i}: ${base[i]} to ${w[i]}`);
  }
  assert.equal(heroRamps(rig).get('head').join(), warm.get('head').join());
  ok(`hero: ${outlined} outlined parts, all with the shared ${LINE}; details stay ${OUTLINE}`);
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
  // Round 6: one cone. Its three steps run along its length (the lightest at the lamp, the darkest ends on the
  // stage) and no step runs down its sides, so the picture has one cone and not three nested ones.
  assert.equal(c.fall, 1, 'the light falls to nothing at the end: three equal steps along the length');
  assert.ok(c.edge >= 50, 'a hard side edge');
  {
    const lv = (x, y) => beamLevel(c, x, y);
    const at = (t) => c.y + c.near + (c.length - c.near) * t;
    assert.deepEqual([0.1, 0.5, 0.9].map((t) => lv(c.x, at(t))), [3, 2, 1], 'steps along the axis: 3, 2, 1');
    for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const y = at(t), hw = (y - coneGeom(c).py) * coneGeom(c).tan, on = lv(c.x, y);
      for (let dx = 0; dx < hw - 1.5; dx++) assert.equal(lv(c.x + dx, y), on, `row ${Math.round(y)}: one step across the cone (x +${dx})`);
      assert.equal(lv(c.x + hw + 1, y), 0, 'nothing outside the cone');
    }
    assert.equal(lv(c.x, c.y + c.length + 1), 0, 'the cone ends on the stage');
  }
  assert.ok(c.pool && c.pool.intensity > 0 && c.pool.radius >= 60 && c.pool.radius <= (SX1 - SX0) / 2, 'the pool fits the stage');
  assert.ok(parseInt(c.pool.color.slice(1, 3), 16) > parseInt(c.pool.color.slice(5, 7), 16) + 60, 'the pool is warm');
  const g = coneGeom(c);
  const halfAtFloor = g.t1 * g.tan;
  assert.ok(halfAtFloor >= 45 && halfAtFloor <= (SX1 - SX0) / 2, `the beam is ${Math.round(halfAtFloor * 2)} px wide on the stage`);
  // Only the back wall is behind the beam plane. Every other layer is in front, so the beam never covers it.
  const behind = f.back.filter((r) => r.z < LAMP.beamZ);
  assert.ok(behind.length >= 2 && behind.every((r) => r._f === undefined && !r.ramp), 'behind the beam: flat wall shapes that do not move');
  for (const batch of [f.level, f.dyn, f.near]) for (const r of batch) assert.ok(r.z > LAMP.beamZ, 'in front of the beam plane');
  assert.ok(!f.back.some((r) => r.type === 'poly' && r._f === undefined && !r.dither), 'the old drawn light shaft is gone (round 6: the only polys on the wall are the 1 px dither pieces)');
  // The lamp: a glowing bulb at the cone mouth, under an outlined shade.
  const bulb = f.level.find((r) => r.emissive && r.emissive.color === '#ffd08a' && Math.abs(r.x - LAMP.x) < 1 && Math.abs(r.y - LAMP.y) < 3);
  assert.ok(bulb && bulb.emissive.k >= 0.5, 'bulb at the cone mouth');
  assert.ok(f.level.some((r) => r.type === 'poly' && r.x === LAMP.x && r.y < LAMP.y && masks(r).includes('outline')), 'lamp shade');
  ok('lamp: one stepped cone light on the back wall plane, a warm pool on the stage walk line, a bulb and a shade');
}

{
  // The stage has a top face: flat pieces of the plate material that the walk line runs through.
  // Round 6: the face is a flat ellipse 12 to 14 px high (it was a cut box), with its rings as ellipses inside it.
  const faces = f.level.filter((r) => r.type === 'poly' && r.material === 7);
  assert.ok(faces.length >= 4, 'lip, rim ring, mid ring and inner disc');
  const ext = (r) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < r.pts.length; i += 2) { x0 = Math.min(x0, r.x + r.pts[i]); x1 = Math.max(x1, r.x + r.pts[i]); y0 = Math.min(y0, r.y + r.pts[i + 1]); y1 = Math.max(y1, r.y + r.pts[i + 1]); } return { x0, x1, y0, y1 }; };
  const rim = faces.find((r) => r.stage === 'rim'), outer = ext(rim);
  assert.ok(outer.y0 <= SY - 4 && outer.y1 >= SY + 2, `the top face spans y ${outer.y0} to ${outer.y1} round the walk line ${SY}`);
  assert.ok(outer.y1 - outer.y0 >= 12 && outer.y1 - outer.y0 <= 14, `the face is ${outer.y1 - outer.y0} px high (12 to 14)`);
  assert.equal(outer.y1 - outer.y0, STAGE.face);
  assert.ok(outer.x0 >= SX0 && outer.x1 <= SX1 && outer.x1 - outer.x0 >= (SX1 - SX0) - 8, 'the face is as wide as the stage');
  const zs = faces.map((r) => r.z).sort((a, b) => a - b);
  assert.ok(zs[zs.length - 1] - zs[0] < 0.25, 'the rings share one outline (z steps under 0.25)');
  const inner = faces.find((r) => r.stage === 'inner');
  assert.ok(inner && inner.ramp[0] === OUTLINE && inner.ramp.slice(1).every((h) => h === '#ffd08a'), 'a gold inner disc, one flat colour');
  const pool = ROOMS.demo_side.lights.find((l) => l.kind === 'cone').pool;
  const ie = ext(inner);
  assert.ok(ie.x0 < LAMP.x - pool.radius + 12 && ie.x1 > LAMP.x + pool.radius - 12, 'the pool lies on the inner disc');
  // The hero stands in front of the face.
  for (const r of f.dyn) if (r.id) assert.ok(r.z > zs[zs.length - 1]);
  ok(`stage: a top face ${outer.y1 - outer.y0} px high round the walk line, with a gold disc under the lamp pool`);
}

{
  // Back layers: wall traces (0.3), far machines (0.45) and mid pipes and tanks (0.7).
  const layer = (k) => f.back.filter((r) => r._f === k);
  const far = layer(0.45), mid = layer(0.7), traces = layer(0.3);
  assert.ok(traces.length >= 10 && far.length >= 60 && mid.length >= 60, `layers: ${traces.length} trace, ${far.length} far, ${mid.length} mid shapes`);
  // Round 5, depth by colour. Round 4 had dark copper in the far layer and full copper in the mid layer, so the
  // layers sat at the value of the play layer. Now each back layer is tinted toward the wall and has less contrast.
  assert.ok(far.every((r) => !r.ramp), 'far layer: flat palette colours only (fog; no lamp changes it)');
  const farSet = new Set(Object.values(FAR));
  const farBody = far.filter((r) => !r.emissive && farSet.has(r.palette));
  assert.ok(farBody.length >= far.length * 0.9, `far layer: ${farBody.length} of ${far.length} shapes use the far colours`);
  const LEVEL_BODY = '#d9772c', wall = WALL[2], midBody = MID[4];
  const area = (r) => (r.type === 'circle' ? r.w * r.w : r.w * r.h);
  const farMain = [...farBody.reduce((m, r) => m.set(r.palette, (m.get(r.palette) || 0) + area(r)), new Map())].sort((a, b) => b[1] - a[1])[0][0];
  assert.equal(farMain, FAR.body, 'the far body colour covers the most area');
  // Colour distance to the wall: far < mid < play layer. The far body is about 70 % wall, the mid body about 40 %.
  const dFar = dist(FAR.body, wall), dMid = dist(midBody, wall), dLevel = dist(LEVEL_BODY, wall);
  assert.ok(dFar < dMid * 0.5 && dMid < dLevel * 0.6, `distance to the wall: far ${dFar.toFixed(0)}, mid ${dMid.toFixed(0)}, level ${dLevel.toFixed(0)}`);
  assert.ok(dFar <= dLevel * 0.3, 'the far body keeps at most 30 % of the copper (70 % wall)');
  // Value (round 8, anchor.jpg): the far columns are dark shapes against the teal glow of the wall, then mid,
  // then level. Four separate values: far, wall, mid, level.
  assert.ok(lumOf(FAR.body) + 10 < lumOf(wall) && lumOf(wall) < lumOf(midBody) && lumOf(midBody) + 40 < lumOf(LEVEL_BODY), 'value order: far, wall, mid, level');
  assert.ok(lumOf(wall) - lumOf(FAR.body) < 30, 'the far columns stay near the wall in value (fog)');
  // Contrast inside a layer falls with depth.
  const span = (list) => Math.max(...list.map(lumOf)) - Math.min(...list.map(lumOf));
  const farSpan = span([FAR.shade, FAR.body, FAR.lit, FAR.band]), midSpan = span(MID.slice(2)), levelSpan = span(['#6b3216', '#a2501f', '#d9772c', '#f2a24a', '#ffd08a']);
  assert.ok(farSpan < midSpan && midSpan < levelSpan * 0.6, `contrast: far ${farSpan.toFixed(0)}, mid ${midSpan.toFixed(0)}, level ${levelSpan.toFixed(0)}`);
  for (const h of Object.values(FAR)) assert.ok(lumOf(h) <= lumOf(MID[5]), 'no far colour is brighter than the mid layer');
  assert.ok(!far.some((r) => ['#a2501f', '#d9772c', '#f2a24a', '#ffd08a'].includes(r.palette) && !r.emissive), 'no lit copper in the far layer');
  const midRamp = mid.filter((r) => r.ramp === MID);
  assert.ok(midRamp.length >= mid.length * 0.8, 'mid layer: the lit dark copper ramp');
  assert.equal(MID[MID.length - 1], '#a2501f', 'the brightest mid tone is the body tone of the level, one under its lit tones');
  for (const h of ['#d9772c', '#f2a24a', '#ffd08a']) assert.ok(!mid.some((r) => r.ramp && r.ramp.includes(h)), 'no bright copper in the mid layer: ' + h);
  // Traces: 1 px lines in the darkest wall step, each with a small ring at its end.
  for (const r of traces) { assert.equal(r.palette, WALL[0], 'a trace is the darkest wall step'); assert.ok(Math.min(r.w, r.h) === 1, `a trace is 1 px thick (${r.type} ${r.w} x ${r.h})`); }
  assert.ok(traces.filter((r) => r.type === 'ring').length >= 12, 'trace ends');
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
  ok(`back layers: ${far.length} far shapes (0.45, grey-teal) and ${mid.length} mid shapes (0.7, dark copper), ${traces.length} trace shapes, parallax in whole px`);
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
  assert.ok(outlined >= 140, `${outlined} outlined level shapes`);   // round 6: 150 before; the drum is now a few large pieces
  // A piece without the mask must lie inside an outlined piece (a rivet, an inset, a lamp glass), or be a
  // light strip. Check: its centre is covered by an outlined shape with a lower or equal z.
  // A poly covers its bounding box here (the drum pieces and the ellipses are convex and nearly fill it).
  const polyBox = (o, x, y) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < o.pts.length; i += 2) { x0 = Math.min(x0, o.pts[i]); x1 = Math.max(x1, o.pts[i]); y0 = Math.min(y0, o.pts[i + 1]); y1 = Math.max(y1, o.pts[i + 1]); } return x - o.x >= x0 && x - o.x <= x1 && y - o.y >= y0 && y - o.y <= y1; };
  const inside = (o, x, y) => (o.type === 'circle' ? Math.hypot(x - o.x, y - o.y) <= o.w / 2 : o.type === 'poly' ? polyBox(o, x, y) : Math.abs(x - o.x) <= o.w / 2 && Math.abs(y - o.y) <= o.h / 2);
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
  // Round 6 wiring: the hero's records are pooled by the animator and used again by the next draw, so the list that
  // is kept over later draws is a copy.
  const hero = f.dyn.filter((r) => typeof r.id === 'string' && rig.parts.some((p) => p.id === r.id)).map((r) => ({ ...r }));
  assert.ok(hero.length >= 30, `${hero.length} hero records`);
  for (const r of hero) assert.ok(masks(r).includes('noglow'), `hero part ${r.id} has the noglow mask`);
  assert.ok(hero.find((r) => r.id === 'visorCore').emissive.k < 0.45, 'the core throws no halo in this view');
  assert.equal(hero.find((r) => r.id === 'visorCore').emissive.color, '#e8ffff');
  const a = m.draw().dyn.find((r) => r.id === 'visorCore').emissive, b = m.draw().dyn.find((r) => r.id === 'visorCore').emissive;
  assert.equal(a, b, 'the same emissive object each frame (no per-frame garbage)');
  // The view draws the hero with the brown line and trim, and uses the same ramp objects every frame.
  for (const r of hero) if (masks(r).includes('outline')) assert.equal(r.ramp[0], LINE, `hero part ${r.id} in the frame has the hero outline`);
  assert.equal(hero.find((r) => r.id === 'soleNear').ramp[1], BROWN);
  assert.equal(m.draw().dyn.find((r) => r.id === 'head').ramp, m.draw().dyn.find((r) => r.id === 'head').ramp, 'the same ramp object each frame');
  ok('hero in the side view: every part has noglow, the visor core has no halo');
}

// ---------------------------------------------------------------------------------------------- round 5
{
  // Round 6 (was: four steps, radial round the beam, which read as discs). One vertical band of light stands
  // under the lamp, so a row of the wall has three flat steps: wall, band, core. The ceiling band and the skirting
  // are a fourth, darker step. Dither is only a checker 2 px wide at each step edge.
  assert.equal(WALL.length, 4);
  for (let i = 0; i < 4; i++) { assert.ok(isInPalette('B1', WALL[i])); if (i) assert.ok(lumOf(WALL[i]) > lumOf(WALL[i - 1]), 'wall steps go dark to light'); }
  const wallShapes = f.back.filter((r) => r.z < LAMP.beamZ);
  assert.ok(wallShapes.every((r) => WALL.includes(r.palette) && !r.ramp), 'the wall uses only its four flat steps');
  assert.ok(!wallShapes.some((r) => r.type === 'circle' || (r.r || 0) > 0), 'no disc and no round corner on the wall');
  const plain = wallShapes.filter((r) => !r.dither), dots = wallShapes.filter((r) => r.dither);
  const wallAt = (x, y) => { let best = null; for (const r of plain) if (r.w > 1 && Math.abs(x - r.x) <= r.w / 2 && Math.abs(y - r.y) <= r.h / 2 && (!best || r.z > best.z)) best = r; return WALL.indexOf(best.palette); };
  assert.ok(plain.filter((r) => r.w === 1).every((r) => r.palette === WALL[0] && Math.abs(r.x - LAMP.x) > BAND.w / 2 + 20), 'plate seams: 1 px, darkest step, none near the band');
  assert.equal(BAND.x, LAMP.x, 'the band stands under the lamp');
  assert.ok(BAND.core < BAND.w && BAND.w <= 240 && BAND.core >= 40);   // round 8: a wide glow, as anchor.jpg
  for (let y = BAND.y0 + 2; y < BAND.y1 - 1; y += 5) {
    const row = []; for (let x = 0; x < 640; x++) row.push(wallAt(x + 0.5, y + 0.5));
    assert.deepEqual([...new Set(row)].sort(), [1, 2, 3], `row ${y}: three steps`);
    let changes = 0; for (let x = 1; x < 640; x++) if (row[x] !== row[x - 1]) changes++;
    assert.equal(changes, 4, `row ${y}: wall, band, core, band, wall`);
    assert.equal(row[LAMP.x], 3); assert.equal(row[LAMP.x - BAND.core / 2 - 3], 2); assert.equal(row[LAMP.x + BAND.w / 2 + 3], 1);
    for (let x = 0; x < 320; x++) assert.equal(row[x], row[639 - x], 'the band is the same on both sides of the lamp');
  }
  // The band is vertical: a column has one step from the ceiling band to the skirting.
  for (const x of [LAMP.x, LAMP.x + BAND.core / 2 + 10, 100]) assert.equal(new Set([20, 60, 100, 140, 180, 195].map((y) => wallAt(x, y))).size, 1, 'column ' + x + ' is one step');
  assert.equal(wallAt(LAMP.x, 4), 0, 'dark ceiling band'); assert.equal(wallAt(LAMP.x, 215), 0, 'dark skirting'); assert.equal(wallAt(40, 4), 0);
  // Dither (decision A4): only within 2 px outside each of the four step edges, in the lighter of the two steps.
  assert.ok(dots.length >= 300, `${dots.length} dither pieces`);
  const edges = [[BAND.w / 2, WALL[2]], [BAND.core / 2, WALL[3]]];
  for (const r of dots) {
    const e = edges.find(([half]) => Math.abs(Math.abs(r.x - LAMP.x) - half - 1) < 1e-9);
    assert.ok(e && r.palette === e[1] && r.type === 'poly' && r.pts.length === 8 && r.pts.every((v) => Math.abs(v) <= 1.2) && r.y > BAND.y0 && r.y < BAND.y1, `dither piece at ${r.x},${r.y}`);
  }
  assert.equal(BAND.dither, 2, 'the dither band is 2 px wide');
  const cone = ROOMS.demo_side.lights.find((l) => l.kind === 'cone'), g = coneGeom(cone);
  assert.ok((cone.length) * g.tan <= BAND.w / 2 + 4, 'the cone stays inside the band');
  assert.equal(cone.ramp[0], WALL[3], 'the dim step of the cone is the core of the band: the cone fades into it at the stage');
  ok(`back wall: one vertical band in three flat steps a row, ${dots.length} dither pieces at its four edges only`);
}

{
  // Glow orbs (round 6): piled by the stage and at the pillars, 10 to 16 px, as on anchor.jpg. Each is two flat
  // steps and a 2 px glint. Changed: sizes were 6 to 14 px, and each orb had to touch the deck line.
  assert.ok(ORBS.length >= 10 && ORBS.length <= 16, `${ORBS.length} orbs`);
  const left = ORBS.filter((o) => o[0] < SX0), right = ORBS.filter((o) => o[0] > SX1);
  assert.ok(left.length >= 4 && right.length >= 4 && left.length + right.length === ORBS.length, `orbs: ${left.length} left and ${right.length} right of the stage`);
  const DECK = 224;
  const byStage = ORBS.filter((o) => Math.abs(o[0] - LAMP.x) < 96 + 60);
  assert.ok(byStage.length >= 8, `${byStage.length} orbs within 60 px of the stage`);
  ORBS.forEach(([x, y, d, tone], i) => {
    assert.ok(d >= 10 && d <= 16, 'orb size ' + d);
    // An orb rests on the deck, or on two orbs under it (a pile).
    const onDeck = y + d / 2 >= DECK - 2 && y + d / 2 <= DECK + 3;
    const under = ORBS.filter((o) => o !== ORBS[i] && o[1] > y && Math.hypot(o[0] - x, o[1] - y) <= (o[2] + d) / 2 + 1);
    assert.ok(onDeck || under.length >= 2, `orb at ${x},${y} rests on the deck or on two orbs`);
    const recs = f.back.filter((r) => r.orb === i);
    assert.equal(recs.length, 3, 'rim, body, glint');
    const [rim, body, glint] = recs;
    assert.ok(rim.type === 'circle' && body.type === 'circle' && rim.w === d && body.w === d - 4 && body.z > rim.z && lumOf(body.palette) > lumOf(rim.palette), 'two flat steps: a dim rim and a brighter body');
    assert.ok(body.x < rim.x && body.y < rim.y, 'the rim is thicker at the bottom right (the light comes from the top left)');
    assert.ok(!rim.ramp && !body.ramp && isInPalette('B1', rim.palette) && isInPalette('B1', body.palette), 'flat B1 colours');
    assert.deepEqual([rim.palette, body.palette, glint.palette], [ORB_TONES[tone].rim, ORB_TONES[tone].body, ORB_TONES[tone].glint]);
    assert.ok(glint.type === 'rbox' && glint.w === 2 && glint.h === 1 && glint.emissive && glint.emissive.k < 0.45 && lumOf(glint.palette) > lumOf(body.palette) && glint.x < x && glint.y < y, 'a glint at the top left, with no halo');
    for (const r of recs) assert.ok(r.z > Math.max(...f.back.filter((q) => q._f === 0.7).map((q) => q.z)) && r.z < Math.min(...f.level.filter((q) => q.y > 200).map((q) => q.z)), 'between the mid layer and the deck');
  });
  assert.ok(new Set(ORBS.map((o) => o[2])).size >= 4 && new Set(ORBS.map((o) => o[3])).size === 3, 'orbs of many sizes and three tones');
  ok(`glow orbs: ${ORBS.length} orbs of 10 to 16 px (${left.length} left, ${right.length} right), piled, two flat steps and a glint each`);
}

{
  // Motes: 40 or more in the first frame a player sees, in three sizes, and the same on every start.
  const count = (v) => {
    // Round 6: a mote of 3 or 5 px is a plus. The particle is its level bar; the pooled `plus` records are the
    // other bar and the centre, and are not counted here.
    const all = v.draw().dyn;
    const d = all.filter((r) => r.id === undefined && r.mask === 'noshadow' && r.emissive && !r.plus && r.orb === undefined);
    d.plus = all.filter((r) => r.plus);
    const cx = v.view.camera.x;
    return d.filter((r) => r.x >= cx && r.x < cx + 480 && r.y >= 0 && r.y < 224);
  };
  const a = mount(), b = mount();
  const ma = count(a), mb = count(b);
  assert.ok(ma.length >= 40 && ma.length <= 110, `${ma.length} motes in the first frame`);
  const sizes = new Map(); for (const r of ma) sizes.set(r.w, (sizes.get(r.w) || 0) + 1);
  // Changed in round 6: the sizes were 1, 2 and 3 px squares. Now a point, a plus of 3 px and a plus of 5 px.
  assert.deepEqual([...sizes.keys()].sort(), [1, 3, 5], 'three sizes');
  assert.ok(sizes.get(1) > sizes.get(3) && sizes.get(3) > sizes.get(5) && sizes.get(5) >= 2, `sizes: ${[...sizes].sort()}`);
  {
    // Every mote over 1 px is a plus: a level bar and an upright bar of the same length, 1 px thick, on whole px,
    // with a lighter centre pixel.
    const all = a.draw().dyn, bars = all.filter((r) => r.id === undefined && r.mask === 'noshadow' && r.emissive && !r.plus && r.w > 1);
    const vs = all.filter((r) => r.plus === 'v'), cs = all.filter((r) => r.plus === 'c');
    assert.ok(bars.length >= 8 && vs.length === bars.length && cs.length === bars.length, `${bars.length} plus motes, ${vs.length} upright bars, ${cs.length} centres`);
    bars.forEach((h, i) => {
      const v = vs[i], c = cs[i];
      assert.ok(h.h === 1 && v.w === 1 && v.h === h.w && v.x === h.x && v.y === h.y && c.x === h.x && c.y === h.y && c.w === 1 && c.h === 1, 'a plus with 1 px arms');
      assert.ok((h.x * 2) % 2 === 1 && (h.y * 2) % 2 === 1, 'on whole pixels');
      assert.ok(v.palette === h.palette && lumOf(c.palette) > lumOf(h.palette) && c.z > v.z, 'a lighter centre');
      assert.ok(h.emissive.k < 0.45, 'no halo');
    });
    assert.equal(a.draw().dyn.filter((r) => r.plus === 'v')[0], vs[0], 'the plus records are pooled (no per-frame garbage)');
  }
  assert.deepEqual(ma.map((r) => [r.x, r.y, r.w]), mb.map((r) => [r.x, r.y, r.w]), 'the same motes on every start');
  const AMBER = ma.filter((r) => rgb(r.palette)[0] > rgb(r.palette)[2] + 40);
  for (const r of ma) assert.ok(isInPalette('B1', r.palette), 'mote colour ' + r.palette);
  assert.ok(ma.filter((r) => r.y > 135).length > ma.length * 0.5, `most motes are in the lower half of the hall (${ma.filter((r) => r.y > 135).length} of ${ma.length})`);
  assert.ok(AMBER.length >= 1 && AMBER.every((r) => Math.abs(r.x - LAMP.x) < 110), 'a few amber motes, near the beam');
  assert.ok(ma.some((r) => r.z > 7) && ma.filter((r) => r.z < 0).length > ma.length * 0.6, 'most motes are behind the level, a few in front');
  // The count holds while the game runs, and the same input gives the same motes (the core rng drives them).
  a.step(600); b.step(600);
  const la = count(a), lb = count(b);
  assert.ok(la.length >= 40 && la.length <= 110, `${la.length} motes after 10 s`);
  assert.deepEqual(la.map((r) => [r.x, r.y]), lb.map((r) => [r.x, r.y]), 'deterministic');
  assert.ok(MOTES.every >= 1 && MOTES.warm >= 300);
  ok(`motes: ${ma.length} at the start, ${la.length} after 10 s, sizes ${[...sizes].sort().map((e) => e.join(':')).join(' ')}`);
}

{
  // The stage (round 6): a round drum. On top, three rings round the walk line as flat ellipses (rim ring, mid
  // ring, inner disc) with a darker groove between them, as on anchor.jpg. The side is one curved silhouette in
  // flat bands that get darker toward the ends. Changed: round 5 had cut boxes of 12 points, lit spill bands and
  // four dark end boxes.
  const faces = f.level.filter((r) => r.type === 'poly' && r.material === 7 && r.stage !== 'lip').sort((a, b) => a.z - b.z);
  const hw = (r) => Math.max(...r.pts.filter((_, i) => i % 2 === 0)), hh = (r) => Math.max(...r.pts.filter((_, i) => i % 2 === 1));
  assert.deepEqual(faces.map((r) => r.stage), ['rim', 'grooveA', 'mid', 'grooveB', 'inner'], 'three rings and two grooves');
  for (let i = 1; i < faces.length; i++) assert.ok(hw(faces[i]) < hw(faces[i - 1]) && hh(faces[i]) < hh(faces[i - 1]), 'each ellipse lies inside the one under it');
  for (const r of faces) {
    assert.equal(r.x, LAMP.x); assert.ok(hw(r) / hh(r) >= 12, 'a flat ellipse'); assert.equal(r.pts.length, 16, 'an ellipse of 8 points');
    assert.ok(r.ramp[0] === OUTLINE && new Set(r.ramp.slice(1)).size === 1, 'one flat colour: no lamp draws circles on the face');
    for (let i = 0; i < 16; i += 2) assert.ok(r.pts.some((v, j) => j % 2 === 0 && Math.abs(v + r.pts[i]) < 1e-9 && Math.abs(r.pts[j + 1] - r.pts[i + 1]) < 1e-9), 'mirrored left to right');
  }
  assert.ok(hh(faces[0]) * 2 >= 12 && hh(faces[0]) * 2 <= 14, `the top face is ${hh(faces[0]) * 2} px high`);
  const col = (id) => faces.find((r) => r.stage === id).ramp[1];
  assert.ok(lumOf(col('rim')) < lumOf(col('mid')) && lumOf(col('mid')) < lumOf(col('inner')), 'the rings get lighter toward the lamp pool');
  assert.ok(lumOf(col('grooveA')) < lumOf(col('rim')) && lumOf(col('grooveB')) < lumOf(col('mid')), 'a groove is darker than the ring outside it');
  for (const g of STAGE.rings) assert.ok(isInPalette('B1', g.color));
  // The plate has a lip: the same ellipse, a few px lower, one step darker than the rim ring.
  const lip = f.level.find((r) => r.stage === 'lip');
  assert.ok(lip && hw(lip) === hw(faces[0]) && lip.y - faces[0].y === STAGE.lip && lumOf(lip.ramp[1]) < lumOf(col('rim')) && lip.z < faces[0].z, 'the lip of the plate');
  // The side of the drum: bands, each narrower one a step lighter, all from the face down. The bottom edge is
  // lower in the middle than at the ends (a round drum seen from a little above).
  const bands = f.level.filter((r) => r.stage === 'band').sort((a, b) => hw(b) - hw(a));
  assert.equal(bands.length, STAGE.bands.length); assert.ok(bands.length >= 4, `${bands.length} bands`);
  for (let i = 1; i < bands.length; i++) assert.ok(hw(bands[i]) < hw(bands[i - 1]) && lumOf(bands[i].ramp[1]) > lumOf(bands[i - 1].ramp[1]) && bands[i].z > bands[i - 1].z && bands[i].x === LAMP.x, 'a narrower band is one step lighter and centred under the lamp');
  for (const b of bands) assert.ok(new Set(b.ramp.slice(1)).size === 1 && isInPalette('B1', b.ramp[1]), 'a band is one flat B1 colour');
  const wide = bands[0], yAt = (r, sx) => { let m = -1e9; for (let i = 0; i < r.pts.length; i += 2) if (Math.sign(r.pts[i]) === sx || (sx === 0 && Math.abs(r.pts[i]) < hw(r) - 1)) m = Math.max(m, r.pts[i + 1]); return m; };
  assert.ok(hw(wide) >= (SX1 - SX0) / 2 - 4 && hw(wide) < (SX1 - SX0) / 2, 'the drum is a little narrower than its top plate');
  const endY = Math.max(...wide.pts.filter((_, i) => i % 2 === 1 && Math.abs(wide.pts[i - 1]) === hw(wide))), midY = Math.max(...wide.pts.filter((_, i) => i % 2 === 1));
  assert.ok(midY - endY >= 3 && midY - endY <= 6, `the bottom of the drum is ${midY - endY} px lower in the middle than at its ends`);
  void yAt;
  const und = f.level.find((r) => r.stage === 'under');
  assert.ok(und && und.ramp[1] === '#3a1d10' && und.z < wide.z, 'a dark underside shows under the drum');
  // Panels: dark insets, narrower toward the ends (they turn away), the same on both halves.
  const panels = f.level.filter((r) => r.stage === 'panel');
  assert.equal(panels.length, 6);
  for (const d of [-1, 1]) {
    const half = panels.filter((r) => Math.sign(r.x - LAMP.x) === d).sort((a, b) => Math.abs(a.x - LAMP.x) - Math.abs(b.x - LAMP.x));
    assert.ok(half.length === 3 && half[0].w > half[1].w && half[1].w > half[2].w, 'panels get narrower toward the end of the drum');
    for (const q of half) assert.ok(panels.some((o) => o.w === q.w && Math.abs((o.x - LAMP.x) + (q.x - LAMP.x)) < 1e-9 && o !== q), 'mirrored');
  }
  // The pedestal under the drum is narrower, in shade, and behind the drum.
  const ped = f.level.find((r) => r.type === 'rbox' && r.material === 5 && masks(r).includes('outline'));
  assert.ok(ped && ped.w < (SX1 - SX0) / 2 && ped.z < 2 && ped.x === LAMP.x && ped.ramp.includes('#3a1d10') && !ped.ramp.includes('#d9772c'), 'pedestal');
  ok(`stage: a round drum, ${faces.length} ellipses on the top (3 rings), ${bands.length} flat bands on the side, ${panels.length} panels, a pedestal`);
}

{
  // Round 6: the towers are one step darker than the deck, so the lit stage and the platform lips are the lightest metal.
  assert.equal(TOWER.base, DECK_BASE - 1, 'tower base step is one under the deck');
  assert.ok(PLATFORM_LIP > DECK_BASE, 'a platform lip is lighter than the deck');
  const stepOf = (r) => (r.step - 16) / 32;
  const towers = f.level.filter((r) => r.type === 'rbox' && r.ramp && r.w >= 28 && r.h >= 200 && masks(r).includes('outline'));
  assert.ok(towers.length >= 2 && towers.some((r) => r.x < 40) && towers.some((r) => r.x > 600), 'a tower at each end');
  for (const t of towers) assert.equal(stepOf(t), TOWER.base, 'tower body step');
  const deck = f.level.filter((r) => r.type === 'rbox' && r.ramp && r.h === SLAB && r.w >= 100 && r.y > 224);
  assert.ok(deck.length >= 1); for (const dk of deck) assert.equal(stepOf(dk), DECK_BASE, 'deck step');
  ok(`towers: body step ${TOWER.base}, one under the deck (${DECK_BASE})`);
}

{
  // Under the deck: the slab is thin, and below it is a dark layer of pipes and brackets in the two darkest
  // copper steps. No row of windows below the deck line (round 4 had one).
  const DECK = 224, under = f.level.filter((r) => !r.ramp && [UNDER.dark, UNDER.lit, UNDER.void].includes(r.palette) && r.y > DECK + SLAB - 1);
  assert.ok(SLAB >= 12 && SLAB <= 22, 'slab ' + SLAB);
  assert.ok(under.length >= 60, `${under.length} under-deck shapes`);
  assert.deepEqual([UNDER.dark, UNDER.lit], ['#3a1d10', '#6b3216'], 'the two darkest copper steps');
  const cnt = (h) => under.filter((r) => r.palette === h).length;
  assert.ok(cnt(UNDER.dark) >= 20 && cnt(UNDER.lit) >= 20, `dark ${cnt(UNDER.dark)}, lit ${cnt(UNDER.lit)}`);
  for (const r of under) { assert.ok(!r.emissive && !masks(r).includes('outline'), 'flat, no outline, no glow'); assert.ok(r.y - (r.h || 0) / 2 >= DECK + SLAB - 1e-9 || r.type !== 'rbox', 'below the slab'); }
  assert.ok(under.some((r) => r.type === 'rbox' && r.w >= 150 && r.h >= 4), 'a long pipe');
  assert.ok(under.filter((r) => r.type === 'rbox' && r.h >= 30 && r.w >= 6 && r.w <= 8).length >= 4, 'brackets');
  assert.ok(under.filter((r) => r.type === 'poly').length >= 8, 'gussets and braces');
  assert.ok(under.some((r) => r.type === 'ring'), 'a valve wheel');
  assert.ok(under.some((r) => r.x < SX0) && under.some((r) => r.x > SX1), 'on both sides of the stage');
  // The void behind them: an outlined dark piece from the slab down, as wide as the room.
  const voidRec = f.level.find((r) => r.ramp && r.ramp[1] === UNDER.void && r.w >= 560);   // from pillar to pillar
  assert.ok(voidRec && Math.abs(voidRec.y - voidRec.h / 2 - (DECK + SLAB)) < 1e-9 && voidRec.ramp.slice(1).every((h) => h === UNDER.void), 'a dark void under the slab');
  // No window (a dark inset panel) in the deck outside the stage.
  // Round 6: the drum panels are flat #0c1c26 pieces (they were lit ramps).
  const panels = f.level.filter((r) => r.type === 'rbox' && (r.palette === '#0c1c26' || (r.ramp && r.ramp[0] === '#04080c' && r.ramp.includes('#12303a'))) && r.y > DECK && r.h >= 8);
  assert.ok(panels.length >= 3 && panels.every((r) => r.x > SX0 && r.x < SX1 && r.stage === 'panel'), 'the only dark panels below the deck line are on the stage drum');
  ok(`under the deck: a ${SLAB} px slab over ${under.length} flat pipe, bracket and bolt shapes in ${UNDER.dark} and ${UNDER.lit}`);
}

{
  // Lamp spill: one step of light on the metal round each pillar window, and one flat step of cyan on each far column.
  const glass = f.level.filter((r) => r.emissive && r.emissive.color === '#3fe0ff' && r.type === 'rbox' && r.h >= 9 && r.w >= 4 && r.y < 200);
  assert.ok(glass.length >= 4, `${glass.length} pillar lamps`);
  for (const gl of glass) {
    const spill = f.level.find((r) => r.type === 'rbox' && !r.emissive && !masks(r).includes('outline') && r.x === gl.x && r.y === gl.y && r.w >= gl.w + 12 && r.h >= gl.h + 12 && r.z < gl.z);
    assert.ok(spill && spill.step === 7 * 32 + 16 && spill.ramp.includes('#ffd08a'), `spill round the lamp at ${gl.x},${gl.y}`);
    const ring = f.level.find((r) => r.palette === '#0b5a73' && r.x === gl.x && r.y === gl.y && r.w === gl.w + 2 && r.z < gl.z);
    assert.ok(ring, 'a cyan line round the glass');
  }
  const far = f.back.filter((r) => r._f === 0.45);
  const spills = far.filter((r) => r.palette === FAR.spill);
  assert.equal(spills.length, FAR_COLUMNS.length, 'one spill for each far column lamp');
  for (const sp of spills) {
    const lamp = far.find((r) => r.emissive && r.x === sp.x && Math.abs(r.y - sp.y) < 2);
    assert.ok(lamp && sp.w >= lamp.w + 12 && sp.h >= lamp.h + 12 && sp.z < lamp.z, 'the spill lies round the lamp, under it');
  }
  assert.ok(lumOf(FAR.spill) > lumOf(FAR.body) && rgb(FAR.spill)[2] > rgb(FAR.spill)[0] + 60, 'one cyan step over the column colour');
  ok(`lamp spill: ${glass.length} pillar lamps and ${spills.length} far lamps light the metal round them`);
}

{
  // Warm rim on the hero: only inside the lamp cone. 1 px of the lamp colour on the top of the head, and on the
  // side of the head toward the lamp when the hero is off the axis. The same two records every frame.
  const v = mount();
  const rims = (d) => d.dyn.filter((r) => r.id === 'rimTop' || r.id === 'rimSide');
  assert.equal(rims(v.draw()).length, 0, 'no rim at the spawn (outside the cone)');
  v.view.spawnAt(LAMP.x, SY); v.step(30);
  let d = v.draw();
  let top = d.dyn.find((r) => r.id === 'rimTop');
  const hl = d.dyn.find((r) => r.id === 'headLight'), hd = d.dyn.find((r) => r.id === 'head');
  assert.ok(top && !d.dyn.some((r) => r.id === 'rimSide'), 'on the axis: the top rim only');
  // The head can lean a little, so the rim is placed along the head's own up direction and has the same turn.
  const up = Math.hypot(top.x - hl.x, top.y - hl.y);
  assert.ok(top.h === 1 && top.w >= 12 && top.w <= hl.w && Math.abs(up - (hl.h / 2 - 0.5)) < 1e-6 && top.y < hl.y && Math.abs(top.x - hl.x) < 0.2 && (top.rot || 0) === (hl.rot || 0), 'the rim is the top row of the head');
  assert.ok(top.z === hl.z && d.dyn.indexOf(top) > d.dyn.indexOf(hl), 'same z as the head, later in the list (it wins)');
  assert.ok(top.ramp.slice(1).every((h) => h === '#ffd08a') && top.ramp[0] === LINE && masks(top).includes('outline') && masks(top).includes('noglow'), 'lamp colour, the hero outline, no glow over it');
  assert.equal(v.draw().dyn.find((r) => r.id === 'rimTop'), top, 'the rim record is reused');
  for (const [dx, sign] of [[-34, 1], [34, -1]]) {
    v.view.spawnAt(LAMP.x + dx, SY); v.step(30);
    d = v.draw();
    const side = d.dyn.find((r) => r.id === 'rimSide'), h2 = d.dyn.find((r) => r.id === 'head');
    assert.ok(side && d.dyn.some((r) => r.id === 'rimTop'), `rim at ${dx} px from the axis`);
    assert.ok(side.w === 1 && side.h >= 5 && Math.sign(side.x - h2.x) === sign && Math.abs(Math.hypot(side.x - h2.x, side.y - h2.y) - Math.hypot(h2.w / 2 - 0.5, 0.5)) < 1e-6 && (side.rot || 0) === (h2.rot || 0), 'the side rim is the edge column of the head toward the lamp');
  }
  v.view.spawnAt(LAMP.x + 150, 224); v.step(30);
  assert.equal(rims(v.draw()).length, 0, 'no rim on the deck beside the stage');
  void hd;
  ok('hero rim: warm 1 px rim on the head inside the lamp cone only, toward the lamp');
}

// ---------------------------------------------------------------------------------------------- round 6: hero states
const partIds = new Set(rig.parts.map((p) => p.id));
const heroOf = (d) => d.dyn.filter((r) => typeof r.id === 'string' && partIds.has(r.id));
const part = (d, id) => d.dyn.find((r) => r.id === id);

{
  // Needle swing: a white-cyan arc for three clip frames (two ticks each) from the hit frame, one piece more each
  // frame; the body leans into it; the third hit is larger.
  const run = (clip) => {
    const v = mount(); v.view.spawnAt(300, SY); v.step(30);
    const rest = v.draw(), headX = part(rest, 'head').x, legX = part(rest, 'shinNear').x, px = v.view.hero().x;
    v.view.clip = clip;
    const frames = [];
    for (let t = 0; t < 30; t++) {
      v.step(1); const d = v.draw();
      const arcs = d.dyn.filter((r) => /^arc\d$/.test(r.id));
      frames.push({ t, arcs: arcs.map((r) => ({ id: r.id, palette: r.palette, z: r.z, pts: r.pts.slice(), x: r.x, y: r.y, rec: r })), needle: part(d, 'needle'), lean: part(d, 'head').x - headX, leg: part(d, 'shinNear').x - legX, clip: v.view.state().hero.clip });
    }
    return { frames, px, v };
  };
  const reach = (fr) => Math.max(0, ...fr.arcs.map((a) => { let m = 0; for (let i = 0; i < a.pts.length; i += 2) m = Math.max(m, Math.hypot(a.pts[i], a.pts[i + 1])); return m; }));
  const sum = {};
  for (const clip of ['attack1', 'attack2', 'attack3']) {
    const S = SWING[clip], { frames } = run(clip);
    assert.equal(frames[2].clip, clip);
    const on = frames.filter((fr) => fr.arcs.length);
    assert.ok(on.length >= S.frames * 2 - 1 && on.length <= S.frames * 2 + 1, `${clip}: the arc shows for ${on.length} ticks (3 frames at 30 fps)`);
    assert.equal(on[on.length - 1].t - on[0].t + 1, on.length, 'without a break');
    const counts = [...new Set(on.map((fr) => fr.arcs.length))];
    assert.deepEqual(counts, [1, 2, 3], `${clip}: the arc grows by one piece each frame (3 frames)`);
    for (const fr of on) {
      const newest = fr.arcs.find((a) => a.id === 'arc0');
      assert.ok(newest && newest.palette === '#e8ffff', 'the newest piece is white');
      for (const a of fr.arcs) { assert.equal(a.palette, SWING_COLORS[+a.id[3]]); assert.equal(a.pts.length, 12); }
      if (fr.arcs.length === 3) assert.ok(fr.arcs.some((a) => rgb(a.palette)[2] > rgb(a.palette)[0] + 60), 'the old pieces are cyan');
      assert.ok(fr.needle, 'the needle is drawn with the arc');
      // The clip moves the head too, so the head is at least S.lean px forward of its rest place.
      assert.ok(fr.lean >= S.lean, `${clip}: the head leans ${fr.lean} px into the swing`);
    }
    for (const c of SWING_COLORS) assert.ok(PALETTES.SHARED.includes(c), 'arc colour ' + c + ' is a shared colour');
    assert.ok(frames.slice(on[on.length - 1].t + S.hold * 2 + 3).every((fr) => !fr.needle && !fr.arcs.length), 'no arc and no needle after the swing');
    // Width: the newest piece is the widest.
    const w = (a) => Math.hypot(a.pts[2] - a.pts[8], a.pts[3] - a.pts[9]);
    const full = on.find((fr) => fr.arcs.length === 3).arcs.sort((a, b) => a.id.localeCompare(b.id));
    assert.ok(w(full[0]) > w(full[1]) && w(full[1]) > w(full[2]), 'pieces get thinner with age');
    sum[clip] = { reach: Math.max(...on.map(reach)), width: w(full[0]), sweep: Math.abs(S.a1 - S.a0), lean: S.lean };
  }
  assert.ok(sum.attack3.reach >= sum.attack1.reach + 6 && sum.attack3.width > sum.attack1.width && sum.attack3.sweep > sum.attack1.sweep && sum.attack3.lean > sum.attack1.lean, 'the third hit is larger: reach, width, sweep and lean');
  assert.ok(NEEDLE_LEN >= 10);
  // Facing left mirrors the arc. The same records every frame.
  const v = mount(); v.view.spawnAt(300, SY); v.step(30); v.view.hero().facing = -1; v.view.clip = 'attack1';
  let seen = null, same = true, left = false;
  for (let t = 0; t < 20; t++) { v.step(1); const d = v.draw(); const a = part(d, 'arc0'); if (a) { if (seen && seen !== a) same = false; seen = a; if (part(d, 'head').x < 300 - 1 && a.pts.some((q, i) => i % 2 === 0 && q < -10)) left = true; } }
  assert.ok(seen && same, 'the arc records are reused (no per-frame garbage)'); assert.ok(left, 'facing left: the arc is on the left');
  ok(`swing: a 3-frame white-cyan arc with a lean; reach ${sum.attack1.reach.toFixed(0)} px, third hit ${sum.attack3.reach.toFixed(0)} px`);
}

{
  // Hurt: the shell's flash makes the whole rig white for HURT.white ticks, and the body leans away from the hit.
  const v = mount(); v.view.spawnAt(300, SY); v.step(30);
  const rest = v.draw(), headX = part(rest, 'head').x, torsoX = part(rest, 'torso').x, legX = part(rest, 'shinNear').x;
  v.view.hitDir = -1; v.view.flash = true;   // the idle clip stays, so every move here is the view's knock-back
  const leans = [], whites = [];
  for (let t = 0; t < 16; t++) {
    v.step(1); if (t >= 7) { v.view.flash = false; } else v.view.flash = (t & 1) === 0;   // the shell blinks its flag
    const d = v.draw(), hero = heroOf(d);
    const white = hero.filter((r) => r.palette === '#ffffff' && !r.ramp).length;
    whites.push(white === hero.length ? 1 : white === 0 || hero.some((r) => r.ramp) ? 0 : -1);
    leans.push([part(d, 'head').x - headX, part(d, 'torso').x - torsoX, part(d, 'shinNear').x - legX]);
    if (whites[t] === 1) assert.ok(!d.dyn.some((r) => r.id === 'rimTop'), 'no rim over the white flash');
  }
  assert.ok(!whites.includes(-1));
  assert.deepEqual(whites.slice(0, HURT.white + 2), [...Array(HURT.white).fill(1), 0, 0], `white for ${HURT.white} ticks, then the colours are back`);
  assert.equal(whites.reduce((a, b) => a + b, 0), HURT.white, 'one flash for one hit: the blinking flag does not start it again');
  assert.ok(Math.abs(leans[0][0] + HURT.lean) < 0.5, 'knock-back: the head goes back by HURT.lean px, away from the hit');
  for (let t = 1; t < leans.length; t++) assert.ok(leans[t][0] >= leans[t - 1][0] - 2, 'the lean comes back');
  assert.ok(leans.slice(0, 6).every((l) => l[0] < 0 && Math.abs(l[1]) <= Math.abs(l[0]) && Math.abs(l[2]) < 0.5), 'the head leads, the torso follows by half, the feet stay');
  // The other side.
  const u = mount(); u.view.spawnAt(300, SY); u.step(30); const hx = part(u.draw(), 'head').x;
  u.view.hitDir = 1; u.view.flash = true; u.step(1);
  assert.ok(part(u.draw(), 'head').x - hx > 0, 'a hit from the left knocks the head to the right');
  assert.equal(u.view.state().hero.white, true);
  ok(`hurt: ${HURT.white} white ticks and a knock-back of ${HURT.lean} px that comes back in ${HURT.ticks} ticks`);
}

{
  // Stun: the head hangs, the visor is dark and blinks on for a few ticks, and marks circle over the head.
  const v = mount(); v.view.spawnAt(300, SY); v.step(30);
  const rest = v.draw(), headY = part(rest, 'head').y;
  assert.ok(part(rest, 'visor').palette === '#5ff3ff' && !rest.dyn.some((r) => /^stunMark/.test(r.id)));
  v.view.stun = 90;
  let lit = 0, dark = 0, run = 0, runs = [];
  const mx = new Set();
  for (let t = 0; t < STUN.period * 3; t++) {
    v.step(1); const d = v.draw();
    const vis = part(d, 'visor'), core = part(d, 'visorCore');
    const isDark = vis.palette === '#1a1220';
    if (isDark) { dark++; assert.ok(!vis.emissive && !core.emissive && core.palette === '#6e5f52', 'a dark visor does not glow; its core is a dead bar'); if (run) { runs.push(run); run = 0; } assert.ok(!d.frame.lights.some((l) => l.color === '#5ff3ff'), 'a dark visor gives no light'); }
    else { lit++; run++; assert.equal(vis.palette, '#5ff3ff'); }
    assert.ok(Math.abs(part(d, 'head').y - headY - STUN.drop) < 0.6, 'the head hangs (the idle clip breathes under 1 px)');
    const marks = d.dyn.filter((r) => /^stunMark/.test(r.id));
    assert.equal(marks.length, STUN.marks * 3, 'two marks: a plus each');
    for (const mk of marks) { assert.ok(mk.y < part(d, 'head').y - 6 && Math.abs(mk.x - part(d, 'head').x) <= STUN.radius + 1, 'over the head'); assert.ok(PALETTES.SHARED.includes(mk.palette)); }
    mx.add(marks[0].x);
    assert.equal(v.view.state().hero.clip, 'idle'); assert.equal(v.view.state().hero.stunned, true);
  }
  assert.equal(lit, STUN.on * 3, `the visor is lit ${STUN.on} of every ${STUN.period} ticks`);
  assert.ok(runs.every((r) => r === STUN.on) && dark > lit * 2, 'it blinks: short lit runs');
  assert.ok(mx.size >= 6, 'the marks move');
  assert.equal(part(v.draw(), 'stunMark0h'), part(v.draw(), 'stunMark0h'), 'the mark records are reused');
  v.view.stun = 0; v.step(2);
  const after = v.draw();
  assert.ok(part(after, 'visor').palette === '#5ff3ff' && Math.abs(part(after, 'head').y - headY) < 0.6 && !after.dyn.some((r) => /^stunMark/.test(r.id)), 'the stun ends');
  // The clip name 'stun' from the shell does the same.
  v.view.clip = 'stun'; v.step(1);
  assert.equal(v.view.state().hero.stunned, true);
  ok(`stun: head down ${STUN.drop} px, dark visor that blinks ${STUN.on} of ${STUN.period} ticks, ${STUN.marks} marks`);
}

console.log(`side.test: ${n} passed`);
