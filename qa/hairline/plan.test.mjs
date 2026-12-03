// Plan view, round 5: the floor light, the long key shadows, the bevelled frame, the quiet traces, the hero's
// weight on the floor. Node only: the view runs against a mock renderer that records what a frame submits.
//   node qa/hairline/plan.test.mjs
// The pixel checks of the same items are in plan.e2e.mjs.
import assert from 'node:assert/strict';
import { createInput, createRng, isInPalette } from '../../public/hairline/engine/core/index.js';
import { rampTo8 } from '../../public/hairline/engine/render/palette.js';
import { keyGeom } from '../../public/hairline/engine/light/lightmath.js';
import { parseRoom } from '../../public/hairline/engine/phys/index.js';
import { ROOMS, LOOK } from '../../public/hairline/engine/content/index.js';
import { createPlanView, PLAN_KEY, PLAN_LOOK, PLAN_ZONES, PLAN_POOL, planZone } from '../../public/hairline/engine/views/plan.js';

let n = 0;
const ok = (m) => { n++; console.log('ok', m); };
const lum = (h) => parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.59 + parseInt(h.slice(5, 7), 16) * 0.11;
// The colour a flat record shows in plain light, and the colour of a key shadow on it (one ramp colour down;
// at the bottom of a ramp it stays). The same rule as the light pass (API.md, "Key light", item 18).
const entry = (r) => Math.floor(r.step / 32);
const lit = (r) => rampTo8(r.ramp)[entry(r)];
const shade = (r) => { const row = rampTo8(r.ramp); let i = entry(r); while (i > 0 && row[i] === row[entry(r)]) i--; return row[i]; };

function mount() {
  const calls = [];
  let frame = null;
  const renderer = { setRoomSDF() {}, begin: (f) => { frame = f; calls.length = 0; }, drawShape: (a) => calls.push(a), end() {} };
  const input = createInput();
  const view = createPlanView();
  view.init({ core: { input, rng: createRng(3) }, renderer });
  view.enter(null);
  const draw = () => { view.draw(renderer, 1); return { batches: calls.slice(), frame }; };
  const step = (ticks, held = {}) => { for (let t = 0; t < ticks; t++) { for (const a of ['left', 'right', 'up', 'down', 'jump', 'roll']) input.setAction(a, !!held[a]); input.poll(); view.update(1 / 60); } };
  return { view, draw, step };
}

const room = parseRoom(ROOMS.demo_plan);
const solidAt = (x, y) => { const tx = Math.floor(x / 8), ty = Math.floor(y / 8); return tx < 0 || ty < 0 || tx >= room.w || ty >= room.h || room.tiles[ty * room.w + tx] === 1; };
const m = mount();
m.step(5);
const d0 = m.draw();
const [floor, walls, dyn] = d0.batches;
assert.equal(d0.batches.length, 3, 'floor, walls and moving shapes are three batches');

// ---- Ramps: palette only, 3 to 6 colours.
for (const [name, ramp] of Object.entries(PLAN_LOOK)) {
  assert.ok(ramp.length >= 3 && ramp.length <= 6, `PLAN_LOOK.${name} has ${ramp.length} colours`);
  for (const h of ramp) assert.ok(isInPalette('B1', h), `PLAN_LOOK.${name}: ${h} is not in B1`);
}
for (const batch of d0.batches) for (const r of batch) if (Array.isArray(r.ramp)) for (const h of r.ramp) assert.ok(isInPalette('B1', h), `${r.type} ramp colour ${h} is not in B1`);
ok('plan ramps: 3 to 6 colours, all in B1');

// ---- 1. The floor ramp: three flat tones, lightest in the middle. One shadow colour for all three.
{
  const base = floor.find((r) => r.type === 'rbox' && r.w >= 480 && r.h >= 270);
  const zones = floor.filter((r) => r.type === 'poly' && r.pts.length === 16 && r.height === 0).sort((a, b) => a.z - b.z);
  assert.ok(base && zones.length === 2, 'a base tone and two octagon zones');
  assert.ok(base.z < zones[0].z && zones[0].z < zones[1].z, 'the lighter zone is drawn over the darker one');
  const tones = [lit(base), lit(zones[0]), lit(zones[1])];
  assert.deepEqual(tones, ['#2b2536', '#433c50', '#4a555c']);
  assert.ok(lum(tones[0]) < lum(tones[1]) - 10 && lum(tones[1]) < lum(tones[2]) - 10, 'each step is lighter toward the centre');
  for (const r of [base, ...zones]) { assert.equal(r.normalMode, 'flat'); assert.equal(shade(r), '#2b2536', 'the key shadow is the dark violet in every zone'); }
  // The zones are where the function says: the centre of the room is the lightest, the rim the darkest.
  assert.equal(planZone(240, 136), 2); assert.equal(planZone(60, 136), 1); assert.equal(planZone(28, 136), 0); assert.equal(planZone(240, 30), 0);
  const [x0, y0, x1, y1] = PLAN_ZONES.cen;
  assert.ok(Math.abs((x0 + x1) / 2 - 240) <= 1 && Math.abs((y0 + y1) / 2 - 136) <= 1, 'the lightest zone is centred on the room');
  assert.ok((x1 - x0) * (y1 - y0) > 0.25 * 432 * 224, 'and it is a large part of the floor, not a spot');
  // No point light makes these steps: the room still has no lamp that could draw a dithered pool.
  assert.ok(d0.frame.lights.every((l) => l.radius <= 16), 'no point light wide enough to draw a pool');
  ok(`floor ramp: ${tones.join(' < ')}, shadow #2b2536, flat shapes`);
}

// ---- 2. A cyan wedge on the floor in front of each wall lamp.
{
  const lamps = walls.filter((r) => r.emissive && r.emissive.color === '#3fe0ff');
  assert.equal(lamps.length, 8, 'eight wall lamps');
  const wedges = floor.filter((r) => r.type === 'poly' && r.pts.length === 8 && r.ramp === PLAN_LOOK.wedge);
  assert.equal(wedges.length, 16, 'a wedge and a core for each lamp');
  for (const lamp of lamps) {
    const mine = wedges.filter((w) => Math.hypot(w.x - lamp.x, w.y - lamp.y) < 22);
    assert.equal(mine.length, 2, `lamp at ${lamp.x},${lamp.y} has a wedge and a core`);
    const [outer, core] = mine.sort((a, b) => a.z - b.z);
    assert.ok(lum(lit(core)) > lum(lit(outer)), 'the core next to the lamp is the brighter step');
    for (const w of mine) {
      const c = lit(w);
      assert.ok(parseInt(c.slice(5, 7), 16) > parseInt(c.slice(1, 3), 16) + 30, `wedge colour ${c} is teal`);
      assert.ok(w.mask === 'noshadow' && w.height === 0, 'lamp light fills the key shadow it lies in');
      // It starts on the floor edge and opens into the room: the far edge is wider, on open floor, and at most 30 px away.
      const p = w.pts, near = Math.hypot(p[2] - p[0], p[3] - p[1]), far = Math.hypot(p[4] - p[6], p[5] - p[7]);
      const fx = w.x + (p[4] + p[6]) / 2, fy = w.y + (p[5] + p[7]) / 2;
      assert.ok(far > near && !solidAt(fx, fy), 'the wedge opens onto the floor');
      const len = Math.hypot(fx - w.x, fy - w.y);
      assert.ok(len >= 8 && len <= 30, `a short wedge (${len.toFixed(1)} px)`);
      assert.ok(Math.hypot(fx - 240, fy - 136) < Math.hypot(w.x - 240, w.y - 136), 'it points into the room');
    }
  }
  ok('lamp light: 8 lamps, each with a teal wedge and a brighter core on the floor in front of it');
}

// ---- 3. The warm pool under the hero: two steps, radius about 40 px, hard edge, follows the hero, no garbage.
{
  const pool = (b) => [b.find((r) => r.id === 'poolOut'), b.find((r) => r.id === 'poolIn')];
  const [po, pi] = pool(dyn);
  const h = { x: m.view.hero().x, y: m.view.hero().y };      // a copy: the view returns its live state
  assert.ok(po && pi && po.type === 'circle' && pi.type === 'circle', 'two discs');
  assert.equal(po.w, PLAN_POOL.outer); assert.equal(pi.w, PLAN_POOL.inner);
  assert.ok(po.w / 2 >= 36 && po.w / 2 <= 44 && pi.w < po.w * 0.6 && pi.w >= 24, `radius ${po.w / 2} and ${pi.w / 2} px`);
  for (const r of [po, pi]) {
    assert.ok(r.x === Math.round(h.x) && Math.abs(r.y - h.y) <= 3, 'the pool is centred on the feet');
    assert.equal(r.normalMode, 'flat'); assert.equal(r.height, 0);
    const c = lit(r);
    assert.ok(parseInt(c.slice(1, 3), 16) > parseInt(c.slice(5, 7), 16) + 20, `pool colour ${c} is warm`);
    assert.notEqual(shade(r), c, 'a key shadow shows on the pool');
  }
  assert.ok(lum(lit(po)) > lum('#4a555c') + 10, 'the outer step is lighter than the lightest floor tone');
  assert.ok(pi.z > po.z && po.z > Math.max(...floor.filter((r) => r.type === 'poly' && r.pts.length === 16).map((r) => r.z)), 'over the floor tones');
  assert.ok(po.z < Math.min(...floor.filter((r) => r.type === 'capsule').map((r) => r.z)), 'under the traces');
  m.step(40, { right: true, down: true });
  const d1 = m.draw();
  const [po1, pi1] = pool(d1.batches[2]);
  assert.ok(po1 === po && pi1 === pi, 'the two pool records are reused, not rebuilt');
  assert.ok(po.x === Math.round(m.view.hero().x) && po.x > Math.round(h.x) + 10, 'the pool follows the hero');
  assert.equal(d1.batches[0], floor); assert.equal(d1.batches[1], walls);
  ok(`hero pool: ${lit(po)} radius ${po.w / 2}, ${lit(pi)} radius ${pi.w / 2}, follows the hero, records reused`);
}

// ---- 4. Shadows: 24 to 30 px each way from a wall top, one direction, one flat step. A body sized hero shadow.
{
  const key = m.draw().frame.key;
  assert.equal(key, PLAN_KEY);
  assert.ok(Math.abs(Math.cos(key.dir) + Math.SQRT1_2) < 1e-9 && Math.abs(Math.sin(key.dir) - Math.SQRT1_2) < 1e-9, 'down and left at 45 degrees');
  assert.equal(key.steps, 1);
  const reach = (height, samples) => { const g = keyGeom(key, samples); const s = Math.round(Math.abs(g.sx)); let r = 0; for (let i = 1; i <= g.n; i++) if ((height - g.bias) / g.rise - i > 0) r = i * s; return { px: r, stride: s }; };
  const wall = reach(24, 16);
  assert.ok(wall.px >= 24 && wall.px <= 30 && wall.stride <= 2, `a wall top throws ${wall.px} px`);
  for (const [q, samples] of [['medium', 12], ['low', 8]]) { const w = reach(24, samples); assert.ok(w.px >= 22 && w.px <= 30, `${q}: ${w.px} px`); }
  const tall = walls.filter((r) => r.height >= 24 && r.mask === 'outline' && r.material === 1);
  assert.ok(tall.length >= 10, 'the frame, the bays and the block cast');
  const oc = m.draw().frame.occluders;
  assert.equal(oc.length, 1);
  const hero = reach(oc[0].height, 16);
  // The hero is 20 px wide and 29 tall. Its shadow is the feet slab swept down-left: as wide as the body.
  assert.ok(oc[0].w >= 12 && oc[0].w <= 14 && oc[0].h >= 4 && hero.px >= 10 && hero.px <= 18, `hero slab ${oc[0].w} x ${oc[0].h}, shadow ${hero.px} px each way`);
  assert.ok(oc[0].w + hero.px >= 20 && oc[0].h + hero.px >= 16, 'the shadow is about the size of the body');
  ok(`shadows: wall ${wall.px} px each way, hero ${oc[0].w + hero.px} x ${oc[0].h + hero.px} px, one step, down-left`);
}

// ---- 5. The frame: darker body, bevelled tiles in three tones, a 4 px inner ledge.
{
  const body = walls.filter((r) => r.mask === 'outline' && r.material === 1);
  for (const r of body) assert.equal(lit(r), '#6b3216', 'the frame body is the dark red copper');
  const faces = walls.filter((r) => r.type === 'rbox' && !r.rot && r.height === 24 && lit(r) === '#a2501f' && r.w >= 14 && r.h >= 14);
  assert.ok(faces.length >= 30, `${faces.length} raised tiles`);
  const edge = (f, x, y, w, h) => walls.find((r) => r.type === 'rbox' && r.z > f.z && Math.abs(r.x - x) < 0.01 && Math.abs(r.y - y) < 0.01 && r.w === w && r.h === h);
  for (const f of faces) {
    const x0 = f.x - f.w / 2, y0 = f.y - f.h / 2;
    const top = edge(f, f.x, y0 + 0.5, f.w, 1), right = edge(f, x0 + f.w - 0.5, f.y, 1, f.h);
    const bottom = edge(f, f.x - 0.5, y0 + f.h - 0.5, f.w - 1, 1), left = edge(f, x0 + 0.5, f.y + 0.5, 1, f.h - 1);
    assert.ok(top && right && bottom && left, `tile at ${x0},${y0} has four bevel edges`);
    assert.ok(lum(lit(top)) > lum(lit(f)) && lum(lit(right)) > lum(lit(f)), 'the edges toward the key light are lighter than the face');
    assert.ok(lum(lit(bottom)) < lum(lit(f)) && lum(lit(left)) < lum(lit(f)), 'the edges away from it are darker');
  }
  const tones = new Set(walls.filter((r) => r.height >= 12 && !r.emissive && r.ramp !== LOOK.steel).map(lit));
  for (const c of ['#3a1d10', '#6b3216', '#a2501f', '#d9772c']) assert.ok(tones.has(c), `frame tone ${c}`);
  assert.ok(!walls.some((r) => !r.emissive && r.ramp !== LOOK.steel && ['#ffd08a', '#f2a24a'].includes(lit(r)) && Math.max(r.w, r.h || 0) > 3), 'no bright orange fill on the frame (a 3 px glint on a bolt head is the most)');
  // The ledge: lower than the frame top, 4 px wide, on all four walls and the four chamfers, darker than a tile face.
  const ledge = walls.filter((r) => r.height === 12 && lit(r) === '#6b3216');
  const bars = ledge.filter((r) => r.type === 'rbox');
  const side = (f) => bars.filter(f).reduce((s, r) => s + Math.max(r.w, r.h), 0);
  assert.ok(bars.every((r) => Math.min(r.w, r.h) === 4));
  assert.ok(side((r) => r.y === 22) >= 150 && side((r) => r.y === 250) >= 150 && side((r) => r.x === 22) >= 100 && side((r) => r.x === 458) >= 100, 'a ledge along the top, bottom, left and right wall');
  assert.equal(ledge.filter((r) => r.type === 'poly').length, 4, 'and along the four chamfers');
  assert.ok(lum(shade(ledge[0])) < lum(lit(ledge[0])), 'the frame top can shade the ledge');
  ok(`frame: body #6b3216, ${faces.length} bevelled tiles, tones ${[...tones].sort().join(' ')}, 4 px ledge`);
}

// ---- 6. Traces: 2 px, one step darker, 4 px pads, a glint on about one run in five. Dust specks.
{
  const runs = floor.filter((r) => r.type === 'capsule');
  assert.ok(runs.length >= 30);
  for (const r of runs) { assert.equal(r.h, 2, 'a trace is 2 px'); assert.equal(lit(r), '#6b3216'); assert.equal(shade(r), '#3a1d10'); }
  const pads = floor.filter((r) => r.type === 'rbox' && r.w === 4 && r.h === 4 && r.z === -40);
  assert.equal(pads.length, 34, 'a 4 px pad at each end of the 17 traces');
  for (const p of pads) assert.equal(lit(p), '#a2501f');
  const glints = floor.filter((r) => r.type === 'rbox' && r.z === -41);
  assert.ok(glints.every((g) => Math.min(g.w, g.h) === 1 && Math.max(g.w, g.h) <= 10 && lum(lit(g)) > lum('#6b3216') + 40), 'a glint is a 1 px lighter line');
  assert.ok(glints.length >= runs.length / 8 && glints.length <= runs.length / 4, `${glints.length} glints on ${runs.length} runs`);
  assert.ok(!floor.some((r) => r.type === 'capsule' && r.h > 2) && !floor.some((r) => r.type === 'circle' && r.w >= 6), 'no 3 px line and no 6 px pad is left');
  const specks = floor.filter((r) => r.type === 'rbox' && r.w === 1 && r.h === 1 && r.z === -53);
  assert.ok(specks.length >= 30, `${specks.length} dust specks`);
  for (const s of specks) assert.ok(!solidAt(s.x, s.y), 'a speck is on open floor');
  const again = mount(); again.step(5);
  assert.deepEqual(again.draw().batches[0].filter((r) => r.z === -53).map((r) => [r.x, r.y]), specks.map((r) => [r.x, r.y]), 'the specks are the same on every run');
  ok(`traces: ${runs.length} runs of 2 px in #6b3216, 34 pads of 4 px, ${glints.length} glints; ${specks.length} dust specks`);
}

// ---- 7. The plan hero (hero_top, round 5): cream legs on a sole, arms that read, an amber-white tip, a pipe mouth.
{
  const { loadBuiltinRig, buildShapes } = await import('../../public/hairline/engine/anim/index.js');
  const rig = loadBuiltinRig('hero_top');
  const at = (f) => buildShapes(rig, rig.restPose(), { x: 0, y: 0 }, { facing: f, zBase: 0 });
  const by = (recs, id) => recs.find((r) => r.id === id);
  const flat = (r) => r.palette || r.ramp[Math.min(2, r.ramp.length - 1)];
  for (let f = 0; f < 8; f++) {
    const recs = at(f);
    for (const sd of ['L', 'R']) {
      const foot = by(recs, 'foot' + sd), sole = by(recs, 'sole' + sd);
      assert.ok(foot.ramp.filter((c) => c === '#c9b79a').length >= 2, 'the leg is cream');
      assert.ok(sole && sole.h === 1 && sole.z > foot.z && flat(sole) === '#6e5f52', 'a 1 px brown sole');
      assert.equal(sole.y + sole.h / 2, foot.y + foot.h / 2, 'the sole is the bottom row of the foot');
      assert.ok(Math.abs(sole.x - foot.x) < 0.01 && sole.w < foot.w, 'inside the foot outline');
      const fore = by(recs, 'fore' + sd), cuff = by(recs, 'cuff' + sd), hand = by(recs, 'hand' + sd), grip = by(recs, 'grip' + sd);
      assert.ok(cuff.h === 2 && cuff.w === fore.w && cuff.x === fore.x && cuff.y > fore.y && flat(cuff) === '#6e5f52' && cuff.z > fore.z, 'a 2 px darker cuff at the end of the fore arm');
      assert.ok(grip.w === 1 && grip.h === 1 && grip.x === hand.x && flat(grip) === '#1a1220' && grip.z > hand.z, 'a dark gap between the two gripper fingers');
    }
    // No two parts that overlap share a z, except the pieces of one arm or of the antenna (they are one outline).
    for (let i = 0; i < recs.length; i++) for (let j = i + 1; j < recs.length; j++) {
      const a = recs[i], b = recs[j];
      if (a.z !== b.z || Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2) continue;
      const one = (re) => re.test(a.id) && re.test(b.id);
      assert.ok(one(/^(arm|fore|hand)L/) || one(/^(arm|fore|hand)R/) || one(/collar|antenna/), `facing ${f}: ${a.id} and ${b.id} overlap at z ${a.z}`);
    }
  }
  // Toward the camera and away from it the arms lie beside the torso: a 1 px dark gap marks each. From the side
  // the near arm lies on the torso and has the gap, the far arm is behind the torso and needs none.
  for (const f of [2, 6]) { const g = at(f).filter((r) => /^gap/.test(r.id)); assert.equal(g.length, 2, `facing ${f}: two gaps`); for (const r of g) assert.ok(r.w === 1 && flat(r) === '#1a1220'); }
  assert.equal(at(0).filter((r) => /^gap/.test(r.id)).length, 1, 'side: the gap of the near arm only');
  // The tip: amber-white, glowing above the halo threshold. Toward the camera the bend is a 4 px pipe mouth round it.
  const tip = by(at(2), 'tip'), mouth = by(at(2), 'antennaArm');
  assert.ok(tip.w === 2 && tip.h === 2 && tip.ramp.includes('#ffb23d') && tip.ramp.includes('#fff3c8') && tip.emissive.color === '#ffb23d' && tip.emissive.k >= 0.45, 'a 2 x 2 amber-white tip that glows');
  assert.ok(mouth && mouth.w === 4 && mouth.h === 4 && mouth.x === tip.x && mouth.y === tip.y && mouth.z < tip.z, 'facing the camera the bend is a pipe mouth with the tip in its middle');
  assert.ok(!by(at(6), 'antennaArm') || by(at(6), 'antennaArm').w === 2, 'away from the camera it is the straight pipe');
  ok('plan hero: cream legs on soles, cuffs, gripper gaps, arm gaps, amber-white tip, pipe mouth toward the camera');
}

// ---- The sim does not read the art: the same inputs give the same hero with or without a draw.
{
  const a = mount(), b = mount();
  for (let i = 0; i < 6; i++) { a.step(10, { right: i % 2 === 0, down: true }); a.draw(); b.step(10, { right: i % 2 === 0, down: true }); }
  assert.deepEqual(a.view.state().hero, b.view.state().hero);
  ok('drawing does not change the sim');
}

console.log(`plan.test: ${n} checks passed`);
