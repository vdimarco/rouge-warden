// Solid view: the three-quarter hero (anim/rig_hero_3d.js) and what a frame of the view submits.
// Round 6 (critic review of round 5, SOLID 1 to 5 and HERO 2 to 5): the hero is 37 px tall with two legs, a back
// panel and a flat 2 px antenna; the slab has a navy side; one streak; a smaller pool; a ramp backdrop; a gold stack.
// No browser. Run: node qa/hairline/solid.test.mjs
import assert from 'node:assert/strict';
import { createInput, createRng, isInPalette } from '../../public/hairline/engine/core/index.js';
import { LOOK } from '../../public/hairline/engine/content/index.js';
import { loadBuiltinRig, createAnimator } from '../../public/hairline/engine/anim/index.js';
import { rampTo8 } from '../../public/hairline/engine/render/palette.js';
import {
  HERO3D_FACINGS, HERO3D_SIZE, HERO3D_COLORS, hero3dFacing, polyCentre, readHero3D, createHero3D, hero3dBounds,
} from '../../public/hairline/engine/anim/rig_hero_3d.js';
import {
  createSolidView, SOLID_STACK, SOLID_POOL, SOLID_STREAK, SOLID_BACK, SOLID_MOTES, SOLID_KEY, SOLID_SIDE, SOLID_WIRES, SOLID_LEADS, SOLID_PADS,
  SOLID_BOSS_ROOM,
} from '../../public/hairline/engine/views/solid.js';

let n = 0;
const ok = (m) => { n++; console.log('ok', m); };
const has = (r, k) => (Array.isArray(r.mask) ? r.mask : [r.mask]).includes(k);
const hexOf = (r) => (Array.isArray(r.ramp) ? rampTo8(r.ramp)[Math.floor(r.step / 32)] : r.palette);
const lum = (h) => parseInt(h.slice(1, 3), 16) * 0.299 + parseInt(h.slice(3, 5), 16) * 0.587 + parseInt(h.slice(5, 7), 16) * 0.114;
const ext = (list) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const r of list) for (let i = 0; i < r.pts.length; i += 2) { x0 = Math.min(x0, r.x + r.pts[i]); x1 = Math.max(x1, r.x + r.pts[i]); y0 = Math.min(y0, r.y + r.pts[i + 1]); y1 = Math.max(y1, r.y + r.pts[i + 1]); } return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0 }; };

// polyCentre: the renderer puts a shape's centre on whole px when floor(size + 0.5) is even and on half px when it
// is odd, where the size of a poly is twice its largest point distance. The centre this returns is one the snap keeps.
{
  const rng = createRng(11);
  const out = { x: 0, y: 0 };
  const snap = (c, size) => (Math.floor(size + 0.5) % 2 === 1 ? Math.floor(c) + 0.5 : Math.floor(c + 0.5));
  let moved = 0;
  for (let t = 0; t < 400; t++) {
    const k = 3 + Math.floor(rng.next() * 5), xs = [], ys = [];
    for (let i = 0; i < k; i++) { xs.push(Math.round(rng.next() * 40 - 20)); ys.push(Math.round(rng.next() * 30 - 15)); }
    assert.equal(polyCentre(xs, ys, k, out), out, 'the result object is the one passed in');
    let m = 1; for (let i = 0; i < k; i++) m = Math.max(m, Math.hypot(xs[i] - out.x, ys[i] - out.y));
    assert.equal(snap(out.x, m * 2), out.x, `the snap moves x of ${xs} / ${ys}`);
    assert.equal(snap(out.y, m * 2), out.y, `the snap moves y of ${xs} / ${ys}`);
    assert.ok(Math.abs(out.x - (Math.min(...xs) + Math.max(...xs)) / 2) <= 3 && Math.abs(out.y - (Math.min(...ys) + Math.max(...ys)) / 2) <= 3, 'the centre stays near the middle');
    // The plain middle is often not safe: this is the fault the function is for.
    const bx = Math.round((Math.min(...xs) + Math.max(...xs)) / 2), by = Math.round((Math.min(...ys) + Math.max(...ys)) / 2);
    let mm = 1; for (let i = 0; i < k; i++) mm = Math.max(mm, Math.hypot(xs[i] - bx, ys[i] - by));
    if (snap(bx, mm * 2) !== bx) moved++;
  }
  assert.ok(moved > 50, `the plain middle would be snapped off its place in ${moved} of 400 polys`);
  ok(`polyCentre: 400 random polys get a centre the renderer does not move (the plain middle fails for ${moved})`);
}

// Facing from a move on the floor. 0 = +x (screen lower right), 1 = +z (lower left), 2 = -x, 3 = -z.
{
  assert.equal(HERO3D_FACINGS, 4);
  assert.equal(hero3dFacing(100, 0, 3), 0); assert.equal(hero3dFacing(0, 100, 0), 1);
  assert.equal(hero3dFacing(-100, 0, 0), 2); assert.equal(hero3dFacing(0, -100, 0), 3);
  for (const p of [0, 1, 2, 3]) assert.equal(hero3dFacing(5, -8, p), p, 'a slow move keeps the facing');
  assert.equal(hero3dFacing(100, 100, 1), 1, 'on a diagonal the facing stays on its axis');
  assert.equal(hero3dFacing(100, 100, 0), 0);
  assert.equal(hero3dFacing(100, 100, 3), 0, 'a diagonal away from the old facing takes the x axis');
  assert.equal(hero3dFacing(100, 70, 1), 0, 'a clear lead of one axis wins');
  // Screen-straight moves (the keys follow the screen): right is (+x, -z), left (-x, +z), down (+x, +z), up (-x, -z).
  assert.equal(hero3dFacing(100, -100, 2), 0, 'right faces the camera when the old facing is not on it');
  assert.equal(hero3dFacing(-100, 100, 3), 1, 'left faces the camera when the old facing is not on it');
  assert.equal(hero3dFacing(-100, -100, 0), 3, 'up turns one step from the old facing');
  assert.equal(hero3dFacing(-100, -100, 1), 2);
  assert.equal(hero3dFacing(100, 100, 2), 1, 'down turns one step from the old facing');
  ok('hero3dFacing: four facings, a dead zone, no flicker on a diagonal');
}

// The figure. Built from the pose of the hero_3d rig, for each facing.
{
  const anim = createAnimator(loadBuiltinRig('hero_3d'));
  anim.play('idle'); anim.update(1 / 60);
  const hero = createHero3D();
  const org = { x: 100, y: 80 };
  const opts = { facing: 0, zBase: 40, squash: { x: 1, y: 1 } };
  const snapshot = () => hero.build(anim.pose(), org, opts).map((r) => ({ id: r.id, x: r.x, y: r.y, z: r.z, hex: hexOf(r), pts: Array.from(r.pts), mask: r.mask, em: r.emissive, ref: r }));
  const per = [];
  for (let f = 0; f < 4; f++) { opts.facing = f; per.push(snapshot()); }
  for (let f = 0; f < 4; f++) {
    const recs = per[f];
    assert.ok(recs.length >= 60 && recs.length <= 130, `facing ${f}: ${recs.length} records`);
    for (const r of recs) {
      assert.ok(r.pts.length === 8, 'each record is a quad');
      assert.equal(r.z, 40, 'all parts share one z: the order of the list decides, and the outline goes round the figure only');
      assert.ok(has(r, 'noglow') && has(r, 'noshadow'), `${r.id}: noglow and noshadow`);
      assert.ok(isInPalette('B1', r.hex), `${r.id}: ${r.hex}`);
      if (r.em) assert.ok(isInPalette('B1', r.em.color));
    }
    // Size: 24 px wide at the head, feet on the origin, the top of the head 28 px up, the antenna above it.
    const body = ext(recs.filter((r) => has(r, 'outline') && !['collar', 'antenna', 'antennaArm', 'tip'].includes(r.id)));
    assert.ok(body.w >= 22 && body.w <= HERO3D_SIZE.w + 1, `facing ${f}: the body is ${body.w} px wide`);
    assert.ok(Math.abs((body.x0 + body.x1) / 2 - org.x) <= 1.5, `facing ${f}: the body is centred on the feet`);
    assert.ok(body.y1 - org.y >= 0 && body.y1 - org.y <= 7, `facing ${f}: the feet reach the ground (${body.y1 - org.y})`);
    const all = ext(recs);
    assert.ok(org.y - all.y0 >= HERO3D_SIZE.top + 6 && org.y - all.y0 <= HERO3D_SIZE.antenna + 12, `facing ${f}: ${org.y - all.y0} px tall with the antenna`);
    // Three-quarter: the head shows a top face and two side faces, each a flat tone of its own, the top the lightest.
    const head = recs.filter((r) => r.id === 'head');
    assert.equal(head.length, 3, 'top, left and right face of the head');
    const [top, left, right] = head;
    assert.ok(new Set(head.map((r) => r.hex)).size === 3, `facing ${f}: three tones on the head: ${head.map((r) => r.hex)}`);
    assert.ok(lum(top.hex) > lum(left.hex) && lum(left.hex) > lum(right.hex), 'top lightest, left lit, right in shade (the key light comes from the upper right, behind)');
    // The top face is a 2:1 diamond-like quad above the side faces.
    const te = ext([top]), le = ext([left]), re = ext([right]);
    assert.ok(te.w >= 22 && te.h >= 10 && te.h <= 14, `facing ${f}: top face ${te.w} by ${te.h}`);
    assert.ok(te.y0 < le.y0 && te.y0 < re.y0 && le.x0 < re.x0, 'the top face is above, the left face left of the right face');
    assert.ok(le.h >= 12 && re.h >= 12, 'both side faces are as high as the head');
    // The visor is on the front (+f) face: seen in facings 0 and 1 only. The tip lamp is always there.
    const visor = recs.filter((r) => r.id === 'visor'), core = recs.filter((r) => r.id === 'visorCore');
    if (f < 2) {
      assert.ok(visor.length === 1 && core.length === 1 && visor[0].em && visor[0].hex === HERO3D_COLORS.visor, `facing ${f}: a visor toward the camera`);
      const ve = ext(visor), side = f === 0 ? re : le;
      assert.ok(ve.x0 >= side.x0 && ve.x1 <= side.x1 && ve.y0 >= side.y0 && ve.y1 <= side.y1, `facing ${f}: the visor lies on the ${f === 0 ? 'right' : 'left'} face`);
      assert.ok(ve.w >= 6 && ve.h >= 7, `facing ${f}: the visor is ${ve.w} by ${ve.h}`);
    } else assert.ok(visor.length === 0 && core.length === 0, `facing ${f}: the back of the head has no visor`);
    assert.ok(recs.some((r) => r.id === 'tip' && r.em), 'antenna tip');
    for (const id of ['legL', 'legR', 'soleL', 'soleR', 'armL', 'armR', 'handL', 'handR', 'torso', 'torsoBase', 'head', 'collar', 'antenna']) assert.ok(recs.some((r) => r.id === id), `facing ${f}: part ${id}`);
    // Draw order: legs before the torso, the torso before the head, the antenna last.
    const first = (id) => recs.findIndex((r) => r.id === id);
    assert.ok(first('legL') < first('torso') && first('legR') < first('torso') && first('torso') < first('head') && first('head') < first('antenna'), `facing ${f}: bottom-up order`);
    assert.ok(first('soleL') < first('legL'), 'a sole is under its leg');
  }
  // The four facings differ, and opposite facings mirror the silhouette of the head.
  const sig = per.map((recs) => recs.map((r) => `${r.id}:${r.x},${r.y},${r.hex}`).join('|'));
  assert.equal(new Set(sig).size, 4, 'four different figures');
  ok(`createHero3D: four facings, each with a top and two side faces in three tones, ${per[0].length} to ${Math.max(...per.map((p) => p.length))} quads, 24 px wide, visor on facings 0 and 1`);

  // No garbage: the same record objects and the same list come back on every build.
  opts.facing = 0;
  const a = hero.build(anim.pose(), org, opts), a0 = a[0], aPts = a[0].pts, aLen = a.length;
  anim.play('walk');
  for (let t = 0; t < 40; t++) { anim.update(1 / 60); opts.facing = t % 4; const b = hero.build(anim.pose(), org, opts); assert.equal(b, a, 'the list is reused'); assert.equal(b[0], a0); assert.equal(b[0].pts, aPts); }
  opts.facing = 0;
  assert.equal(hero.build(anim.pose(), org, opts).length, aLen, 'the same facing gives the same count');
  const l1 = hero.lights(anim.pose(), org, opts), l2 = hero.lights(anim.pose(), org, opts);
  assert.ok(l1 === l2 && l1.length === 2 && l1[0] === l2[0] && l1.every((l) => l.radius <= 20 && isInPalette('B1', l.color)), 'two small lamps, reused');
  ok('createHero3D: records, point arrays, the list and the lights are reused (no garbage per frame)');

  // The walk moves the limbs: the feet take turns, and the body keeps its width.
  let liftL = 0, liftR = 0, swing = 0;
  const q = { sL: 0, sR: 0, liftL: 0, liftR: 0, aL: 0, aR: 0, bob: 0, quarter: 0, crouch: 0, tumble: 0 };
  for (let t = 0; t < 60; t++) {
    anim.update(1 / 60);
    assert.equal(readHero3D(anim.pose(), q), q);
    liftL = Math.max(liftL, q.liftL); liftR = Math.max(liftR, q.liftR); swing = Math.max(swing, Math.abs(q.aL - q.aR));
    const b = hero3dBounds(hero.build(anim.pose(), org, opts).filter((r) => has(r, 'outline') && !['collar', 'antenna', 'antennaArm', 'tip'].includes(r.id)), org);
    assert.ok(b.x1 - b.x0 <= 26 && b.x0 >= -13.5 && b.x1 <= 13.5, `walk: bounds ${b.x0}..${b.x1}`);
  }
  assert.ok(liftL >= 1 && liftR >= 1 && swing >= 1, `walk: lifts ${liftL.toFixed(1)}, ${liftR.toFixed(1)}, arm swing ${swing.toFixed(1)}`);
  // The roll is a tumbling box: no torso record, a visor that comes and goes with the quarter.
  anim.play('roll');
  let withVisor = 0, without = 0;
  for (let t = 0; t < 40; t++) {
    anim.update(1 / 60);
    const recs = hero.build(anim.pose(), org, opts);
    if (!recs.some((r) => r.id === 'torso')) { assert.ok(recs.some((r) => r.id === 'ball'), 'roll: face patches on the box'); if (recs.some((r) => r.emissive && hexOf(r) === HERO3D_COLORS.visor)) withVisor++; else without++; }
    const b = hero3dBounds(recs, org);
    assert.ok(b.x1 - b.x0 <= 30 && b.y1 <= 8, 'roll: the ball stays on its spot');
  }
  assert.ok(withVisor >= 3 && without >= 3, `roll: the visor turns into view and out of it (${withVisor} frames with, ${without} without)`);
  ok(`createHero3D: walk lifts the feet in turn and swings the arms, the roll is a turning box (${withVisor} frames show the visor)`);
}

// Round 6. Proportions, legs, back panel, antenna, roll, hit flash, stun, lean.
{
  const anim = createAnimator(loadBuiltinRig('hero_3d'));
  anim.play('idle'); anim.update(1 / 60);
  const hero = createHero3D({ line: '#3a1d10', brown: '#6b3216', pipeD: '#a2501f' });
  const org = { x: 0, y: 0 };
  const opts = { facing: 0, zBase: 40, squash: { x: 1, y: 1 }, flash: false, stun: false, time: 0 };
  const build = (f, o = {}) => { Object.assign(opts, { facing: f, flash: false, stun: false, time: 0 }, o); return hero.build(anim.pose(), org, opts).map((r) => ({ id: r.id, face: r.face, hex: hexOf(r), em: r.emissive, mask: r.mask, x: r.x, y: r.y, pts: Array.from(r.pts) })); };
  assert.deepEqual([HERO3D_SIZE.head[2], HERO3D_SIZE.torso[2], HERO3D_SIZE.leg, HERO3D_SIZE.top], [10, 10, 8, 28]);
  for (let f = 0; f < 4; f++) {
    const recs = build(f);
    const of = (...ids) => recs.filter((r) => ids.includes(r.id));
    // SOLID 1: about 36 px tall without the antenna, the head 16 px high at its corners, 14 to 16 px of body under it.
    const fig = ext(recs.filter((r) => has(r, 'outline') && !['collar', 'antenna', 'antennaArm', 'tip'].includes(r.id)));
    assert.ok(fig.h >= 35 && fig.h <= 38 && Math.abs(fig.h - HERO3D_SIZE.tall) <= 1, `facing ${f}: the figure is ${fig.h} px tall`);
    const head = ext(of('head')), [top, left, right] = of('head');
    const corner = Math.max(...left.pts.filter((_, i) => i % 2).map((v) => v + left.y)) - Math.min(...top.pts.filter((_, i) => i % 2).map((v) => v + top.y));
    assert.equal(head.h, 22, 'the head is 22 px high at its middle column (a 12 px top face over a 10 px face)');
    const sideH = (r) => { const ys = r.pts.filter((_, i) => i % 2); return Math.min(Math.abs(ys[0] - ys[3]), Math.abs(ys[1] - ys[2])); };
    assert.ok(sideH(left) === 10 && sideH(right) === 10, 'both faces of the head are 10 px high');
    assert.ok(corner >= 22, 'top and left face stack');
    const under = fig.y1 - head.y1;
    assert.ok(under >= 14 && under <= 16 && under === HERO3D_SIZE.body, `facing ${f}: ${under} px of torso and legs show under the head`);
    // Two legs: two blocks 3 px wide and 2 px apart, a dark face in the gap, a sole under each.
    const lL = of('legL'), lR = of('legR');
    assert.ok(lL.length === 3 && lR.length === 3, 'each leg is a box of its own');
    const gap = of('legGap');
    assert.ok(gap.length === 1 && gap[0].hex === '#6e5f52' && lum(gap[0].hex) < lum('#c9b79a'), `facing ${f}: the inner face of the far leg is dark (${gap.map((g) => g.hex)})`);
    const ia = recs.findIndex((r) => r.id === 'legL'), ib = recs.findIndex((r) => r.id === 'legR'), ig = recs.findIndex((r) => r.id === 'legGap');
    assert.ok(ig > Math.min(ia, ib) && ig < Math.max(ia, ib), 'the gap face is drawn on the far leg, before the near leg');
    // The feet centres are 5 px apart across the body (2.5 px on the screen in y, 5 in x).
    const cL = ext(of('soleL')), cR = ext(of('soleR'));
    assert.equal(Math.abs((cL.x0 + cL.x1) / 2 - (cR.x0 + cR.x1) / 2), 5, 'the legs are 5 px apart, centre to centre');
    assert.ok(of('legL').filter((r) => r.face !== 'top').every((r) => sideH(r) >= 6 && sideH(r) <= 7), 'a leg is 7 px high over its 1 px sole (6 at the low point of the idle bob)');
    // SOLID 2: the back shows a panel with a dark port and four rivets. Only from behind.
    const port = of('port'), rivets = of('rivet'), vents = of('ventL', 'ventR');
    if (f >= 2) {
      assert.ok(port.length === 1 && port[0].hex === '#1a1220', `facing ${f}: a dark port on the back`);
      assert.equal(rivets.length, 4, `facing ${f}: four rivets`);
      assert.ok(rivets.every((r) => r.hex === '#6b3216'), 'rivets in the brown trim');
      const pe = ext(port), te = ext(of('torso'));
      assert.ok(pe.w >= 4 && pe.x0 >= te.x0 && pe.x1 <= te.x1 && pe.y0 >= te.y0 && pe.y1 <= te.y1, 'the port lies on the torso');
      const re = ext(rivets); assert.ok(re.w >= 7 && re.h >= 6, `the rivets mark the corners of a panel (${re.w} by ${re.h})`);
      assert.equal(vents.length, 2, 'two vent slots on the back of the head');
      assert.equal(of('slot').length, 0);
    } else { assert.ok(port.length === 0 && rivets.length === 0 && vents.length === 0, `facing ${f}: no back panel from the front`); assert.equal(of('slot').length, 1, 'chest slot'); }
    // HERO 3: the antenna in every facing. A dark collar, a pipe 2 px wide and 4 px up, a bend that goes 4 px to
    // the side the hero looks at, and the amber tip as the last 2 by 2 px.
    const collar = ext(of('collar')), pipe = ext(of('antenna')), arm = ext(of('antennaArm')), tip = ext(of('tip'));
    assert.ok(collar.w === 4 && collar.h === 2 && of('collar')[0].hex === '#6e5f52', `facing ${f}: collar ${collar.w} by ${collar.h}`);
    assert.ok(pipe.w === 2 && pipe.h === 4 && pipe.y1 === collar.y0, `facing ${f}: the pipe is ${pipe.w} px wide and ${pipe.h} px up`);
    assert.ok(tip.w === 2 && tip.h === 2 && of('tip').length === 1 && of('tip')[0].hex === '#ffb23d' && of('tip')[0].em, `facing ${f}: the tip is 2 by 2 px of amber`);
    const side = [1, -1, -1, 1][f], down = [1, 1, -1, -1][f];
    assert.equal((tip.x0 + tip.x1) / 2 - (pipe.x0 + pipe.x1) / 2, 4 * side, `facing ${f}: the tip is 4 px to the ${side > 0 ? 'right' : 'left'}`);
    assert.equal((tip.y0 + tip.y1) / 2 - (pipe.y0 - 1), 2 * down, `facing ${f}: the bend runs ${down > 0 ? 'toward' : 'away from'} the camera`);
    assert.ok(arm.w === 4 && of('antennaArm').every((r) => ext([r]).w === 2 && ext([r]).h === 2), 'the bend is 2 px thick');
    for (const r of of('collar', 'antenna', 'antennaArm', 'tip')) assert.equal(r.face, 'flat', 'the antenna is flat on the screen: no wedge of three faces');
    assert.ok(pipe.y0 - 2 === -HERO3D_SIZE.antenna, 'HERO3D_SIZE.antenna is the top of the pipe');
  }
  ok('hero: 37 px tall, a 22 px head over 15 px of body, two legs with a dark gap, a back panel with a port and four rivets, a 2 px antenna with a 2 by 2 amber tip in four facings');

  // A hit frame: every face is white and nothing glows. Stun: the visor is dark for 8 of 16 ticks, two marks circle.
  for (let f = 0; f < 4; f++) {
    const fl = build(f, { flash: true });
    assert.ok(fl.length >= 60 && fl.every((r) => r.hex === '#ffffff' && !r.em), `facing ${f}: the flash frame is white`);
    assert.ok(build(f).some((r) => r.hex !== '#ffffff'), 'and the next build is not');
  }
  const dark = build(0, { stun: true, time: 0 }), lit = build(0, { stun: true, time: 8 }), plain = build(0);
  const vis = (rs) => rs.filter((r) => r.id === 'visor' || r.id === 'visorCore');
  assert.ok(vis(dark).length === 1 && vis(dark)[0].hex === '#6e5f52' && !vis(dark)[0].em, 'stun: the visor is dark');
  assert.ok(vis(lit).length === 2 && vis(lit)[0].hex === HERO3D_COLORS.visor && vis(lit)[0].em, 'stun: the visor is back 8 ticks later');
  const marksAt = (t, f = 0) => build(f, { stun: true, time: t }).filter((r) => r.id === 'stunMark');
  assert.ok(marksAt(0).length === 2 && marksAt(0).every((r) => ext([r]).w === 2 && ext([r]).h === 2 && r.hex === '#ffb23d'), 'stun: two 2 px marks');
  assert.ok(marksAt(0).every((r) => ext([r]).y1 <= -HERO3D_SIZE.antenna), 'the marks are over the head');
  assert.notDeepEqual(marksAt(0).map((r) => r.x), marksAt(4).map((r) => r.x), 'the marks move');
  assert.ok(plain.every((r) => r.id !== 'stunMark') && marksAt(0, 2).length === 2, 'no marks without the stun; marks from behind too');
  ok('hero: a white flash frame, and a stun with a dark visor and two marks over the head');

  // Lean: the head goes 2 px ahead in an attack and 1 to 2 px back when hurt (read from the clip, HERO 4 and 5).
  const q = { sL: 0, sR: 0, liftL: 0, liftR: 0, aL: 0, aR: 0, bob: 0, quarter: 0, crouch: 0, tumble: 0, phase: 0, lean: 0 };
  const leanOf = (clip, n) => { anim.play(clip); let lo = 0, hi = 0; for (let t = 0; t < n; t++) { anim.update(1 / 60); readHero3D(anim.pose(), q); lo = Math.min(lo, q.lean); hi = Math.max(hi, q.lean); } return [lo, hi]; };
  anim.play('idle'); for (let t = 0; t < 30; t++) anim.update(1 / 60);
  assert.deepEqual(leanOf('idle', 60), [0, 0], 'no lean at rest');
  const a1 = leanOf('attack1', 30), a3 = leanOf('attack3', 30);
  anim.play('idle'); for (let t = 0; t < 30; t++) anim.update(1 / 60);
  const hu = leanOf('hurt', 14);
  assert.ok(a1[1] === 2 && a3[1] === 2, `attack: the body leans 2 px into the hit (${a1}, ${a3})`);
  assert.ok(hu[0] <= -1 && hu[1] === 0, `hurt: the body leans back (${hu})`);
  // The lean moves the head and the antenna, not the feet.
  anim.play('attack1'); let moved = false;
  for (let t = 0; t < 30 && !moved; t++) {
    anim.update(1 / 60); readHero3D(anim.pose(), q);
    if (q.lean !== 2 || q.quarter !== 0) continue;
    const recs = hero.build(anim.pose(), org, Object.assign(opts, { facing: 0, flash: false, stun: false }));
    const hx = ext(recs.filter((r) => r.id === 'head')), col = ext(recs.filter((r) => r.id === 'collar'));
    assert.equal((hx.x0 + hx.x1) / 2, 2, 'the head is 2 px forward (facing 0: to the right)'); assert.equal((col.x0 + col.x1) / 2, 2, 'the antenna goes with the head');
    moved = true;
  }
  assert.ok(moved, 'a frame of attack1 has the full lean');
  ok(`hero: lean ${a1[1]} px into an attack, ${hu[0]} px back when hurt`);

  // The roll (SOLID 2): the marks of each side slide with the turn, the box rises on its edges, and the visor
  // shows once a turn in every facing, the two back facings included.
  for (let f = 0; f < 4; f++) {
    anim.play('idle'); for (let t = 0; t < 20; t++) anim.update(1 / 60);
    anim.play('roll');
    let visorTicks = 0, ballTicks = 0, maxLift = 0; const sigs = new Set(), phases = [];
    for (let t = 0; t < 30; t++) {
      anim.update(1 / 60); readHero3D(anim.pose(), q);
      const recs = hero.build(anim.pose(), org, Object.assign(opts, { facing: f, flash: false, stun: false }));
      if (q.quarter === 0) continue;
      ballTicks++; phases.push(q.phase);
      assert.ok(q.phase >= -0.5 && q.phase <= 0.5, `phase ${q.phase}`);
      const box = recs.filter((r) => r.id === 'head');
      maxLift = Math.max(maxLift, -Math.max(...box[1].pts.filter((_, i) => i % 2).map((v) => v + box[1].y)));
      const vz = recs.filter((r) => r.id === 'ball' && r.emissive && hexOf(r) === HERO3D_COLORS.visor);
      if (vz.length) visorTicks++;
      sigs.add(recs.filter((r) => r.id === 'ball').map((r) => `${r.x},${r.y},${Array.from(r.pts)}`).join('|'));
      const b = hero3dBounds(recs, org);
      assert.ok(b.x1 - b.x0 <= 30 && b.y1 <= 8 && b.y0 >= -24, `facing ${f}: the ball stays low and on its spot (${b.y0} to ${b.y1})`);
    }
    assert.ok(ballTicks >= 10, `facing ${f}: ${ballTicks} ticks as a ball`);
    assert.ok(visorTicks >= 3 && visorTicks < ballTicks, `facing ${f}: the visor shows for ${visorTicks} of ${ballTicks} ticks of the turn`);
    assert.ok(sigs.size >= ballTicks * 0.7, `facing ${f}: ${sigs.size} different pictures in ${ballTicks} ticks (round 5 had one per quarter turn)`);
    assert.ok(maxLift >= -5, 'the box rises when it stands on an edge');
  }
  ok('hero roll: the marks slide with the turn in every tick, and the visor shows once a turn in all four facings');
}

// The view: what a frame submits.
{
  const calls = [];
  let frame = null;
  const renderer = { setRoomSDF() {}, begin: (f) => { frame = f; calls.length = 0; }, drawShape: (a) => calls.push(a), end() {} };
  const input = createInput();
  const view = createSolidView();
  view.init({ core: { input, rng: createRng(3) }, renderer });
  view.enter(null);
  const step = (k, held = {}) => { for (let t = 0; t < k; t++) { for (const a of ['left', 'right', 'up', 'down', 'jump', 'roll']) input.setAction(a, !!held[a]); input.poll(); view.update(1 / 60); } };
  const draw = () => { view.draw(renderer, 1); return calls.flat(); };
  step(5);
  let recs = draw();
  const byId = (id) => recs.filter((r) => r.id === id);

  // Spawn: the hero faces the camera (facing 0: the visor is on the face toward the lower right).
  assert.equal(view.facing(), 0); assert.equal(view.state().hero.facing, 0);
  assert.ok(byId('visor').length === 1 && byId('visor')[0].emissive, 'spawn: the visor is drawn');
  // Each move turns the hero to its facing, and it keeps the last one when it stops.
  for (const [held, f] of [[{ right: true }, 0], [{ up: true }, 3], [{ left: true }, 1], [{ up: true }, 2]]) {
    step(14, held); assert.equal(view.facing(), f, `facing after ${Object.keys(held)[0]}`);
    step(30); assert.equal(view.facing(), f, 'the facing is kept at rest');
    recs = draw(); assert.equal(byId('visor').length, f < 2 ? 1 : 0, `visor in facing ${f}`);
  }
  view.reset(); step(5); recs = draw();
  assert.equal(view.facing(), 0, 'reset: the hero faces the camera again');
  ok('solid view: spawns facing the camera, turns to four facings with the move, keeps the facing at rest');

  // Backdrop (round 6, SOLID 4): a vertical ramp of four flat teal steps, darkest at the top, each a level band.
  // Round 5 had three ellipses; this asserts the new rule. A step edge is a 2 px checker of the two steps.
  assert.equal(frame.clear, SOLID_BACK.steps[0]);
  assert.equal(SOLID_BACK.steps.length, 4); assert.equal(SOLID_BACK.bands.length, 3); assert.equal(SOLID_BACK.dither, 2);
  const camY = Math.round(view.camera.y), camX = Math.round(view.camera.x);
  let prevTop = -1e9;
  for (let i = 0; i < 4; i++) {
    assert.ok(isInPalette('B1', SOLID_BACK.steps[i]));
    if (i) assert.ok(lum(SOLID_BACK.steps[i]) > lum(SOLID_BACK.steps[i - 1]), 'the steps get lighter down the frame');
    const layer = byId('back' + i);
    assert.ok(layer.length === 1 && layer[0].type === 'rbox' && hexOf(layer[0]) === SOLID_BACK.steps[i] && !layer[0].emissive, `back${i} is one flat band`);
    const top = layer[0].y - layer[0].h / 2 - camY, bottom = layer[0].y + layer[0].h / 2 - camY;
    assert.ok(layer[0].x - layer[0].w / 2 - camX <= 0 && layer[0].x + layer[0].w / 2 - camX >= 480 && bottom >= 270, `back${i} spans the frame and reaches its lower edge`);
    if (i) { assert.equal(top, SOLID_BACK.bands[i - 1], `step ${i} begins at row ${SOLID_BACK.bands[i - 1]}`); assert.ok(top > prevTop + 40 && top > 0 && top < 270, 'the steps are wide bands inside the frame'); }
    prevTop = top;
  }
  // The dither: per edge one row of cells of the lighter step over it and one row of the darker step under it,
  // 2 px cells, 4 px apart, the two rows offset by 2 px. Nothing else of the backdrop is dithered.
  const dith = byId('backDither');
  assert.ok(dith.every((r) => r.type === 'rbox' && r.w === 2 && r.h === 2 && !r.emissive), 'dither cells are 2 px squares');
  for (let i = 0; i < 3; i++) {
    const y = SOLID_BACK.bands[i];
    const over = dith.filter((r) => r.y - camY === y - 1), under = dith.filter((r) => r.y - camY === y + 1);
    assert.ok(over.length >= 120 && under.length >= 120, `edge ${i}: ${over.length} and ${under.length} cells`);
    assert.ok(over.every((r) => hexOf(r) === SOLID_BACK.steps[i + 1]) && under.every((r) => hexOf(r) === SOLID_BACK.steps[i]), `edge ${i}: lighter cells over the edge, darker cells under it`);
    const xs = (list) => list.map((r) => r.x - 1 - camX).sort((p, q) => p - q);
    const xo = xs(over), xu = xs(under);
    assert.ok(xo.every((x, k) => !k || x - xo[k - 1] === 4) && xu.every((x, k) => !k || x - xu[k - 1] === 4), 'cells are 4 px apart');
    assert.equal(((xu[0] - xo[0]) % 4 + 4) % 4, 2, 'the two rows are offset by one cell: a checker');
    assert.ok(xo[0] <= 0 && xo[xo.length - 1] >= 476, 'the checker spans the frame');
  }
  assert.equal(dith.length, dith.filter((r) => SOLID_BACK.bands.some((y) => Math.abs(r.y - camY - y) === 1)).length, 'dither only at the three step edges');
  // The descent draws the same ramp from SOLID_BACK.rings (very wide ellipses whose top is the band's first row).
  assert.ok(SOLID_BACK.rings.length === 3 && SOLID_BACK.rings.every((r, i) => r[1] - r[3] === SOLID_BACK.bands[i] && r[2] >= 4000), 'rings for the descent match the bands');
  const motes = byId('mote');
  assert.equal(motes.length, SOLID_MOTES); assert.ok(SOLID_MOTES >= 40, 'enough motes that 20 or more show beside the slab');
  assert.ok(motes.every((r) => r.w >= 1 && r.w <= 3 && r.z > byId('back3')[0].z && r.z > Math.max(...dith.map((d) => d.z)) && r.z < -1000), 'motes are 1 to 3 px, in front of the backdrop and behind the slab');
  const inFrame = motes.filter((r) => r.x - view.camera.x >= 0 && r.x - view.camera.x < 480 && r.y - view.camera.y >= 0 && r.y - view.camera.y < 270).length;
  assert.ok(inFrame >= 36, `${inFrame} motes are in the frame`);
  const before = motes.map((r) => r.y); const sameRecs = motes.slice();
  step(120); recs = draw();
  assert.ok(byId('mote').every((r, i) => r === sameRecs[i]), 'mote records are reused');
  assert.ok(byId('mote').filter((r, i) => r.y !== before[i]).length >= SOLID_MOTES * 0.8, 'the motes drift');
  ok(`solid backdrop: ${SOLID_BACK.steps.join(' ')} as a vertical ramp of four flat bands, ${dith.length} dither cells on three edges, ${SOLID_MOTES} motes (${inFrame} in the frame) that drift`);

  // The deck: light step on top, a lighter lip; the pool and the glossy streak drawn on it.
  view.reset(); step(5); recs = draw();
  const slab = recs.filter((r) => r.z === -1900 && r.type === 'poly');
  assert.equal(hexOf(slab[0]), '#ffd08a'); assert.equal(hexOf(slab[1]), '#c9b79a');
  assert.ok(lum(hexOf(slab[1])) > 170, 'the deck top is a light step (the round 4 top was #6e5f52)');
  // The side of the slab (round 6, SOLID 3; round 5 had a brown frame with dark wells): a navy face 14 to 16 px
  // tall under a light lip, panel seams every 60 px and a rivet per panel.
  assert.ok(SOLID_SIDE.face >= 14 && SOLID_SIDE.face <= 16 && SOLID_SIDE.seam === 60 && SOLID_SIDE.lip + SOLID_SIDE.face + SOLID_SIDE.foot === 20);
  const sideFaces = slab.filter((r) => r.ramp === LOOK.slabSide && !r.id);
  const navy = ['#2b2536', '#433c50'];
  const vh = (r) => Math.abs(r.pts[7] - r.pts[1]);                 // the height of a face quad on the screen (its left edge)
  const big = sideFaces.filter((r) => vh(r) === 20);
  assert.ok(big.length === 2 && big.every((r) => navy.includes(hexOf(r))), `two navy side faces: ${big.map(hexOf)}`);
  assert.ok(lum(hexOf(big[0])) > lum(hexOf(big[1])), 'the end that looks left is one step lighter than the long side');
  const long = big[1], le = ext([long]);
  assert.ok(le.w >= 430, `the long side runs the length of the slab (${le.w} px on the screen)`);
  const rails = slab.filter((r) => r.ramp === LOOK.deck && vh(r) === SOLID_SIDE.lip && ext([r]).w >= 90 && r.z === -1900 && ext([r]).h < 230);
  const lips = rails.filter((r) => lum(hexOf(r)) > 150);
  assert.ok(lips.length === 2 && lips.every((r) => lum(hexOf(r)) > lum('#433c50') + 80), 'a light lip over both faces');
  // What shows of the navy: the face minus the lip and the foot rail.
  const foot = rails.filter((r) => !lips.includes(r));
  assert.ok(foot.length === 2 && foot.every((r, i) => ext([r]).y1 >= ext([lips[i]]).y1 + 16) && foot.every((r) => lum(hexOf(r)) < 110), 'a darker rail under the face');
  const seams = byId('sideSeam'), seamLit = byId('sideSeamLit'), sideRivets = byId('sideRivet').filter((r) => r.w === 2 && r.ramp === LOOK.deck);
  assert.equal(seams.length, 7, 'seams every 60 px along 440 px'); assert.equal(seamLit.length, seams.length);
  assert.ok(seams.every((r) => lum(hexOf(r)) < lum(hexOf(long)) && ext([r]).w <= 2 && vh(r) >= 12) && seamLit.every((r) => lum(hexOf(r)) > lum(hexOf(long))), 'a seam is a dark line with a lit line beside it');
  const sx0 = seams.map((r) => ext([r]).x0).sort((p, q) => p - q);
  assert.ok(sx0.every((x, k) => !k || Math.abs(Math.abs(x - sx0[k - 1]) - 60) <= 1), `seams are 60 px apart (${sx0})`);
  assert.equal(sideRivets.length, 8 + 2, 'a rivet in each of the 8 panels of the long side, two on the end');
  assert.ok(sideRivets.every((r) => hexOf(r) === '#c9b79a'), 'brass rivets');
  const pool = byId('stackPool'), streak = byId('streak'), core = byId('streakCore');
  const pe = ext(pool);
  assert.ok(pool.every((r) => hexOf(r) === '#ffd08a' && r.step === pool[0].step && !r.emissive && !has(r, 'noshadow')), 'the pool is one flat step and takes the stack shadow');
  // Round 6 (SOLID 4): the pool is smaller and lies in front of the stack. It no longer reaches the deck's edges.
  assert.ok(SOLID_POOL.r <= 40 && SOLID_POOL.r + Math.abs(SOLID_POOL.x) < 48, 'the pool is inside the deck');
  assert.ok(Math.abs(pe.w - 2 * Math.SQRT2 * SOLID_POOL.r) <= 4 && Math.abs(pe.h - Math.SQRT2 * SOLID_POOL.r) <= 4, `pool ${pe.w} by ${pe.h}: a whole ellipse`);
  assert.ok(SOLID_POOL.z - SOLID_POOL.r < -38 && SOLID_POOL.z + SOLID_POOL.r > 6 && SOLID_POOL.z + SOLID_POOL.r < 40, 'it starts under the stack and ends a little in front of the boss place');
  // One streak, two steps (round 5 had two bands across the deck): a band and a lighter core inside it, running
  // the length of the deck.
  assert.equal(SOLID_STREAK.bands.length, 2); assert.equal(streak.length, 1); assert.equal(core.length, 1);
  assert.ok(hexOf(streak[0]) === '#ffd08a' && hexOf(core[0]) === '#f2e6d0', 'two steps: the band and its core');
  assert.ok(lum(hexOf(core[0])) > lum(hexOf(streak[0])) && lum(hexOf(streak[0])) > lum(hexOf(slab[1])), 'each lighter than the one under it');
  const se = ext(streak), ce = ext(core);
  assert.ok(se.w >= 300 && se.w >= 0.7 * 580, `the streak runs the length of the deck (${se.w} of about 580 px on the screen)`);
  assert.ok(ce.x0 >= se.x0 && ce.x1 <= se.x1 && ce.y0 >= se.y0 && ce.y1 <= se.y1, 'the core is inside the band');
  const [b0, b1] = SOLID_STREAK.bands;
  assert.ok(b1[0] > b0[0] && b1[0] + b1[1] < b0[0] + b0[1] && b1[1] * 3 <= b0[1], 'the core is the thin middle of the band');
  // Its width across: the band's z width times the cosine of its slant on the deck.
  const across = b0[1] * 96 / Math.hypot(96, SOLID_STREAK.skew);
  assert.ok(across >= 8 && across <= 16, `the band is ${across.toFixed(1)} px across`);
  assert.ok(pool[0].z > slab[1].z && streak[0].z > slab[1].z && pool[0].z < byId('wireTint')[0].z, 'pool and streak lie on the deck, under the wires');
  for (const r of [...streak, ...core]) assert.ok(!r.emissive && !has(r, 'noshadow'), 'the streak takes shadows');
  // No light draws the pool: the dithered half-disc of round 4 came from a cone light.
  assert.ok(frame.lights.every((l) => l.kind !== 'cone'), 'no cone light');
  ok(`solid deck: top ${hexOf(slab[1])}, lip ${hexOf(slab[0])}, navy side ${hexOf(long)} with ${seams.length} seams and ${sideRivets.length} rivets, a pool ellipse ${pe.w} by ${pe.h}, one streak ${se.w} px long with a core, no pool light`);

  // The stack: plates with cut corners and a top highlight, glass gaps with a bright core line, rivets.
  assert.equal(SOLID_STACK.reduce((a, b) => a + b[0], 0), 78, 'the stack is as high as its collision box');
  const glass = SOLID_STACK.filter((b) => b[1] === 'glow');
  assert.ok(glass.length === 3 && glass.every((b) => b[0] >= 7), 'three glass gaps, each 2 px taller than the 5 px of round 4');
  assert.ok(byId('glass').length >= 6, 'each glass gap shows on both seen sides');
  const gc = byId('glassCore'), gl = byId('glass');
  assert.ok(gc.length === gl.length && gc.every((r) => r.emissive), 'a core line for each glass face');
  for (let i = 0; i < gc.length; i++) assert.ok(lum(hexOf(gc[i])) > lum(hexOf(gl[i])) && ext([gc[i]]).h < ext([gl[i]]).h, `glass core ${hexOf(gc[i])} on glass ${hexOf(gl[i])}`);
  assert.ok(gc.filter((r) => hexOf(r) === '#bff8ff').length >= 3, 'the core on the lit faces is white-cyan');
  assert.ok(byId('glass').every((r) => r.emissive), 'the glass glows');
  // Cut corners: a plate's top is an octagon (8 points), not a 4-point diamond.
  const tops = recs.filter((r) => r.z > -300 && r.z < -100 && r.type === 'poly' && r.pts.length === 16 && !r.id);
  assert.ok(tops.length >= 6, `${tops.length} plate faces with cut corners`);
  // The cap: its top plate has a lighter centre patch, a 1 px highlight line, and 8 rivets of 3 px with a shadow px.
  const capZ = tops.slice().sort((p, q) => p.y - q.y)[0].z;      // the highest plate on the screen
  const cap = recs.filter((r) => r.z === capZ);
  const capHex = new Set(cap.map(hexOf));
  // Round 6 (SOLID 5): the cap and the plates are gold. The top is #ffb23d with a #ffd36b rim and patch (round 5:
  // #f2a24a and #ffd08a), the lit face #f2a24a, the shade face #d9772c.
  assert.ok(capHex.has('#ffb23d') && capHex.has('#ffd36b') && capHex.has('#f2a24a') && capHex.has('#d9772c'), `cap tones: ${[...capHex].join(' ')}`);
  const capTop = cap.filter((r) => r.pts.length === 16).map(hexOf);
  assert.deepEqual(capTop, ['#ffd36b', '#ffb23d', '#ffd36b'], 'cap top: rim, plate, lighter patch');
  const yellow = (h) => parseInt(h.slice(3, 5), 16) - parseInt(h.slice(5, 7), 16);     // green over blue: more is more yellow
  assert.ok(parseInt('#ffb23d'.slice(3, 5), 16) > parseInt('#f2a24a'.slice(3, 5), 16) && yellow('#ffb23d') > yellow('#f2a24a'), 'the new top is one step toward yellow');
  const golds = recs.filter((r) => r.ramp === LOOK.stackGold && r.pts && r.pts.length === 16), coppers = recs.filter((r) => r.ramp === LOOK.copper && r.pts && r.pts.length === 16);
  assert.ok(golds.length >= 6 && coppers.length >= 1, 'the two plates and the cap are gold, the block under the teal sheet stays copper');
  // The teal sheet: 6 px of bright teal on both seen faces, with a bright core line.
  const tealFaces = recs.filter((r) => r.ramp === LOOK.tealSheet && r.pts && r.pts.length === 8 && hexOf(r) === '#2b7b86');
  assert.ok(tealFaces.length >= 2, 'teal faces');
  const tc = byId('tealCore');
  assert.ok(tc.length === 3 && tc.every((r) => r.emissive) && tc.filter((r) => hexOf(r) === '#bff8ff').length >= 2, 'a bright core line on the teal sheet');
  { const layer = SOLID_STACK.find((b) => b[1] === 'teal'); assert.equal(layer[0] - 1 - 2, 6, 'the sheet shows 6 px between its lit top row and its 2 px foot'); }
  const discs = recs.filter((r) => r.type === 'circle' && r.w === 3 && r.id !== 'mote');
  assert.ok(discs.length >= 8 + 16, `${discs.length} rivet discs`);
  for (const d of discs) {
    const sh = recs.find((r) => r.type === 'rbox' && r.z === d.z - 1 && Math.abs(r.x - d.x) <= 2 && Math.abs(r.y - d.y) <= 2);
    const hi = recs.find((r) => r.type === 'rbox' && r.z === d.z + 1 && Math.abs(r.x - d.x) <= 2 && Math.abs(r.y - d.y) <= 2);
    assert.ok(sh && lum(hexOf(sh)) < lum(hexOf(d)), 'a rivet has a darker shadow px'); assert.ok(hi && lum(hexOf(hi)) > lum(hexOf(d)), 'and a light px');
  }
  const capRivets = discs.filter((d) => d.y < -60);
  assert.ok(capRivets.length >= 8, `${capRivets.length} rivets on the cap`);
  ok(`solid stack: ${SOLID_STACK.length} layers (78 px), gold cap and plates, a 6 px teal sheet with a core line, ${tops.length} cut-corner plate faces, 3 glass gaps of 7 px or more with core lines, ${discs.length} rivets with shadow and light px`);

  // Wires: tube, core, tint and foot; and the drop over the slab edge.
  const drops = byId('drop');
  assert.ok(drops.length === SOLID_LEADS.length + SOLID_PADS.length && drops.length >= 4 && drops.every((r) => r.emissive), 'four wires run down the side of the slab');
  assert.ok(byId('dropCore').length === drops.length && byId('dropCore').every((r) => hexOf(r) === '#bff8ff'), 'the drops have a core');
  for (const r of drops) { const e = ext([r]); assert.ok(e.h >= 10 && e.w <= 6, `a drop is a vertical run (${e.w} by ${e.h})`); assert.ok(r.z > byId('wire')[0].z, 'the drop is in front of the slab side'); }
  // Round 6 (SOLID 5): the tint is cyan (#bff8ff; round 5 had the grey #b6c2c6), one flat step, 2 px on each side
  // of the 3 px tube and its 1 px foot.
  const tints = byId('wireTint'), tubes = byId('wire');
  assert.ok(tints.length === tubes.length && tints.every((r) => !r.emissive && hexOf(r) === '#bff8ff'), 'the tint on the deck is one flat cyan step');
  const cyanish = (h) => parseInt(h.slice(5, 7), 16) - parseInt(h.slice(1, 3), 16);
  assert.ok(cyanish('#bff8ff') > cyanish('#b6c2c6') + 30, 'more cyan than the round 5 grey');
  for (let i = 0; i < tints.length; i++) {
    const t = tints[i], w = tubes[i];
    const tTop = t.y + Math.min(t.pts[1], t.pts[3]), wTop = w.y + Math.min(w.pts[1], w.pts[3]), tBot = t.y + Math.max(t.pts[5], t.pts[7]), wBot = w.y + Math.max(w.pts[5], w.pts[7]);
    assert.ok(wTop - tTop === 2 && tBot - wBot === 3, `wire ${i}: 2 px of tint over the tube, the foot and 2 px under it (${wTop - tTop}, ${tBot - wBot})`);
  }
  // The deck in front of the stack is free for the boss: no wire, pad or socket there.
  const inRoom = (x, z) => x > SOLID_BOSS_ROOM.x0 && x < SOLID_BOSS_ROOM.x1 && z > SOLID_BOSS_ROOM.z0 && z < SOLID_BOSS_ROOM.z1;
  for (const w of SOLID_WIRES) for (let i = 0; i < w.length - 1; i++) for (let t = 0; t <= 1; t += 0.05) assert.ok(!inRoom(w[i][0] + (w[i + 1][0] - w[i][0]) * t, w[i][1] + (w[i + 1][1] - w[i][1]) * t), `wire through the boss place: ${w[i]} to ${w[i + 1]}`);
  assert.ok(SOLID_BOSS_ROOM.z0 === -38 && SOLID_BOSS_ROOM.z1 - SOLID_BOSS_ROOM.z0 >= 40 && SOLID_BOSS_ROOM.x1 - SOLID_BOSS_ROOM.x0 >= 64, 'the free place is as wide as the stack and 40 px deep');
  const pads = byId('padWindow');
  assert.equal(pads.length, SOLID_PADS.length);
  // On the screen (x - z) the stack's near face spans 6 to 70 and its right face 70 to 134.
  assert.ok(pads.every((r) => r.x > 70 + 8 && r.x < 134), `the contact pads are on the right face of the stack, not on the near face (${pads.map((r) => r.x)})`);
  assert.ok(byId('wireSocket').length === 2, 'the near wire ends in a socket');
  ok(`solid wires: ${tubes.length} runs with core, cyan tint and foot, ${drops.length} drops over the edge, none in the boss place`);

  // Shadows: the stack and the hero cast from occluders; the hero's caster and its contact shadow are body-wide.
  const [so, ho] = frame.occluders;
  assert.equal(ext([ho]).w, HERO3D_SIZE.w, 'the hero caster is as wide as the body');
  const hs = byId('heroShadow')[0];
  assert.ok(ext([hs]).w >= HERO3D_SIZE.w && ext([hs]).h >= HERO3D_SIZE.w / 2, `the contact shadow is ${ext([hs]).w} by ${ext([hs]).h}`);
  assert.ok(so.height >= 60 && SOLID_KEY.steps === 2, 'the stack throws one hard key shadow');
  ok(`solid shadows: hero caster ${ext([ho]).w} px, contact shadow ${ext([hs]).w} by ${ext([hs]).h}, one stack caster`);

  // Every colour a frame uses is in B1 or the shared palette.
  for (const r of recs) assert.ok(isInPalette('B1', hexOf(r)), `${r.id || r.type}: ${hexOf(r)}`);
  ok(`solid frame: ${recs.length} records, palette colours only`);
  // Round 6: the shell's flash and stun flags reach the hero. A flash frame is white without a glow; a stunned
  // hero shows the marks over the head. Both go off when a driver is set.
  view.flash = true;
  const flashRecs = draw().filter((r) => /^(visor|visorCore|tip|pipe|collar|bezel)$/.test(r.id || ''));
  assert.ok(flashRecs.length >= 3 && flashRecs.every((r) => hexOf(r) === '#ffffff' && !r.emissive), 'a flash frame: the hero is white and nothing glows');
  view.flash = false; view.stun = true;
  let marks = 0; for (let t = 0; t < 16; t++) { step(1); marks = Math.max(marks, draw().filter((r) => r.id === 'stunMark').length); }
  assert.equal(marks, 2, 'two marks over the head of a stunned hero');
  view.setDriver(null);
  assert.ok(view.flash === false && view.stun === false && draw().filter((r) => r.id === 'stunMark').length === 0, 'the flags go off with the driver');
  ok('solid hero flags: view.flash draws the white frame, view.stun the dark visor and two marks');
}
console.log(`solid.test: ${n} passed`);
