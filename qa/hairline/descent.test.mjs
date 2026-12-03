// Descent tests. Run: node qa/hairline/descent.test.mjs
// Checks: log-scale zoom, hero size, ruler numbers against SCALE.md, determinism, palette, API.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import inspector from 'node:inspector';
import { createDescent, descent, LOOK_HOLD_MS, LOOK_BACK_MS, HOPS, LEAD, LEAD_MS, LEAD_IN, wantsLeadIn, SCALE, TIERS, derived, niceBar, fmtLength, fmtCount, PRINT, roomAnchors } from '../../public/hairline/engine/descent/index.js';
import { hopState, hopsFor, decadesOf, splitWeighted, SWAP_HALF, WINDOW_OPEN, WINDOW_FULL } from '../../public/hairline/engine/descent/hops.js';
import { LADDER, LADDER_PX, ladderY, logPos, cardText, cardShapes, cardBox, CARD_Y, HUD, PANEL_TICKS } from '../../public/hairline/engine/descent/hud.js';
import { SWAP_GROUPS, groupOf, groupsDone, HERO_Z } from '../../public/hairline/engine/descent/hero.js';
import { windowRect, HAIR, LATTICE, boreRadius } from '../../public/hairline/engine/descent/world.js';
import { PLAN } from '../../public/hairline/engine/descent/target.js';
import { ROOMS, ROOM_OF_VIEW, LOOK, SOLID_ROOM } from '../../public/hairline/engine/content/rooms.js';
import { PLAN_LOOK } from '../../public/hairline/engine/views/plan.js';
import { SOLID_BACK, SOLID_STACK, solidCamera } from '../../public/hairline/engine/views/solid.js';
import { loadBuiltinRig, createAnimator, HERO_RIGS } from '../../public/hairline/engine/anim/index.js';
import { createHero3D } from '../../public/hairline/engine/anim/rig_hero_3d.js';
import { textShapes, textWidth } from '../../public/hairline/engine/descent/font.js';
import { DESCENT_TICKS, descentPlan, hopIdFor, createDescentPlayer, diveTicks } from '../../public/hairline/engine/views/transitions.js';
import { PORTS, CACHES, KEYS } from '../../public/hairline/engine/views/common.js';
import { ROLES, rolesHexes, SH, BANNED } from '../../public/hairline/engine/descent/colors.js';
import { paletteFor, isInPalette } from '../../public/hairline/engine/core/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const SCALE_MD = fs.readFileSync(new URL('../../games/hairline/docs/SCALE.md', import.meta.url), 'utf8');
const ALL = createDescent({ from: 'side', to: 'lattice', seed: 7 });

t('three hops cover side to lattice; zoom is 3 to 4 decades', () => {
  assert.equal(ALL.hops.length, 3);
  const dec = ALL.hops.reduce((a, h) => a + decadesOf(h), 0);
  // Round 6: hop 2 is a look ahead that ends at 1.6 nm / 24 px = 0.0667 nm/px (the 24 px rig is the 1.6 nm carrier
  // to scale), not at the 0.05 nm/px of the tier D room. 100 / 0.0667 = 1500x, 3.18 decades. (Was 2000x.)
  assert.ok(dec >= 3 && dec <= 4, 'decades ' + dec);
  assert.ok(Math.abs(dec - Math.log10(100 / (TIERS.D.heroNm / 24))) < 1e-9);
});

t('log scale: nm per px falls strictly with t, and the log speed stays even', () => {
  const N = 1200;
  let prev = Infinity; const steps = [];
  let prevDec = 0;
  for (let i = 0; i <= N; i++) {
    const f = ALL.frame(i / N);
    const s = f.camera.scale;
    assert.ok(s < prev, 'not strictly falling at ' + i); prev = s;
    if (i) steps.push(f.camera.decades - prevDec);
    prevDec = f.camera.decades;
  }
  assert.ok(ALL.frame(0).camera.scale === 100 && Math.abs(ALL.frame(1).camera.scale - 1.6 / 24) < 1e-9);   // round 6: the look-ahead end, see the first test
  // decades is per hop, so compare steps inside one hop (the middle third of each hop)
  for (let h = 0; h < 3; h++) {
    const a = Math.floor(N * (h + 0.0) / 3) + 2, b = Math.floor(N * (h + 1.0) / 3) - 2;
    const seg = steps.slice(a, b);
    const mean = seg.reduce((x, y) => x + y, 0) / seg.length;
    for (const v of seg) assert.ok(v > mean * 0.6 && v < mean * 1.5, 'uneven log step in hop ' + h);
  }
});

t('hops join: scale, palette, pitch, yaw and anchor match at each boundary', () => {
  for (let i = 0; i < HOPS.length - 1; i++) {
    // Round 5: the anchor moves to the hero's place in the room, so a hop of a route starts where the hop before it
    // ended (createDescent hands that place to hopState as `start`).
    const a = hopState(HOPS[i], 1), b = hopState(HOPS[i + 1], 0, { ax: a.ax, ay: a.ay });
    assert.ok(Math.abs(a.s - b.s) / a.s < 1e-9, 's hop ' + i);
    assert.equal(a.pal, b.pal);
    assert.ok(Math.abs(a.pitch - b.pitch) < 1e-9); assert.ok(Math.abs(a.yaw - b.yaw) < 1e-9);
    assert.ok(Math.abs(a.ay - b.ay) < 1e-9 && Math.abs(a.ax - b.ax) < 1e-9);
    assert.ok(Math.abs(a.heroW - b.heroW) < 1e-9);
  }
  // In a route the anchor in the frames has no jump at a boundary, and it never moves more than 4 px in a tick.
  for (const d of [ALL, createDescent({ from: 'side', to: 'solid', leadIn: true })]) {
    const N = 180 * d.segments.length; let prev = d.frame(0).state.anchor;
    for (let i = 1; i <= N; i++) {
      const a = d.frame(i / N).state.anchor;
      assert.ok(Math.abs(a.x - prev.x) <= 4 && Math.abs(a.y - prev.y) <= 4, `anchor jumps at ${i}/${N}: ${JSON.stringify(prev)} to ${JSON.stringify(a)}`);
      prev = { ...a };
    }
  }
});

t('hop ends match the SCALE.md tier table', () => {
  const rows = SCALE_MD.split('\n').filter((l) => /^\| [ABCD]( \(stub\))? \|/.test(l));
  assert.equal(rows.length, 4);
  const want = { A: '100 nm', B: '5 nm', C: '0.4167 nm', D: '0.05 nm' };
  for (const r of rows) assert.ok(r.includes('| ' + want[r[2]]), r);
  assert.equal(HOPS[0].s0, 100); assert.equal(HOPS[0].s1, 5);
  assert.ok(Math.abs(HOPS[1].s1 - 200 / 480) < 1e-12);
  // Round 6 (new rule): hop 2 ends where the 24 px rig is the 1.6 nm carrier, so the zoom on the screen is the
  // shrink ratio of SCALE.md, 10 nm / 1.6 nm = 6.25. The tier D row of SCALE.md (0.05 nm/px, 32 px hero) is unchanged.
  assert.ok(Math.abs(HOPS[2].s1 - TIERS.D.heroNm / 24) < 1e-12 && Math.abs(HOPS[2].s0 / HOPS[2].s1 - 6.25) < 1e-9);
  assert.ok(Math.abs(TIERS.C.heroNm / TIERS.D.heroNm - 6.25) < 1e-12 && Math.abs(HOPS[2].heroW[1] * HOPS[2].s1 - TIERS.D.heroNm) < 1e-12);
  // shrink ratios 20x, 10x (hero), 6.25x to the tier D stub. Carrier sizes are AUDIT A2: 2.0 um, 100 nm, 10 nm.
  assert.deepEqual([TIERS.A.heroNm, TIERS.B.heroNm, TIERS.C.heroNm, TIERS.D.heroNm], [2000, 100, 10, 1.6]);
  assert.equal(TIERS.A.heroNm / TIERS.B.heroNm, 20);
  assert.equal(TIERS.B.heroNm / TIERS.C.heroNm, 10);
});

t('hero keeps its screen size while the world scales', () => {
  const widths = new Set();
  for (let i = 0; i <= 100; i++) {
    const f = ALL.frame(i / 100);
    const w = f.state.hero.width;
    // Round 3: the descent draws the real hero rigs (A2). 20 px in the side and plan views, 24 px in the solid view.
    assert.ok(w === 20 || w === 24, 'hero width ' + w);
    const bb = f.state.hero.bbox;
    assert.equal(bb.x + bb.w / 2, f.state.anchor.x, 'hero centred on the anchor in x');
    assert.ok(bb.h >= 17 && bb.h <= 42, 'hero height ' + bb.h);
    widths.add(w);
  }
  assert.deepEqual([...widths].sort(), [20, 24]);
  // inside hop 0 the hero is 20 px at every zoom level
  const d0 = createDescent({ from: 'side', to: 'plan' });
  for (let i = 0; i <= 50; i++) assert.equal(d0.frame(i / 50).state.hero.width, 20);
  // two zoom levels with the same pitch give the same hero shapes (zoom does not scale the hero)
  // (round 6: the tilt of hop 0 starts at u 0.16, so the second frame is at u 0.14)
  const a = d0.frame(0.0), b = d0.frame(0.14);
  assert.equal(a.state.pitchDeg, 0); assert.equal(b.state.pitchDeg, 0);
  assert.ok(a.camera.scale / b.camera.scale > 1.3);
  // The hero records are the rig parts. They carry an id such as 'visor'. The old check filtered by colour and
  // would have compared two empty lists with the rig records.
  const heroOf = (f) => f.shapes.filter((s) => typeof s.id === 'string').map((s) => ({ ...s, z: 0 }));
  assert.ok(heroOf(a).length >= 20, 'the side rig has ' + heroOf(a).length + ' parts');
  assert.ok(heroOf(a).some((s) => s.id === 'visor' || /visor/.test(s.id)), 'the hero has a visor part');
  assert.equal(JSON.stringify(heroOf(a)), JSON.stringify(heroOf(b)));
  // the side rig is 20 x 34 at pitch 0 (A2)
  assert.equal(a.state.hero.bbox.w, 20); assert.equal(a.state.hero.bbox.h, 34);
  // after the swap of each hop the hero is the rig of the new view
  assert.equal(createDescent({ from: 'plan', to: 'solid' }).frame(0.9).state.hero.width, 24);
});

t('ruler numbers come from SCALE.md', () => {
  // constants printed in SCALE.md
  assert.match(SCALE_MD, /Human hair width \| 70 um/);
  assert.match(SCALE_MD, /Min metal pitch \| Intel 4: 30 nm/);
  assert.match(SCALE_MD, /Silicon lattice constant \| 0\.543 nm/);
  assert.match(SCALE_MD, /Contacted gate pitch \| Intel 14 nm: 70 nm\. Intel 10 nm: 54 nm\. Intel 4: 50 nm/);
  assert.equal(SCALE.hairNm, 70000); assert.equal(SCALE.pitchNm, 30); assert.equal(SCALE.siCellNm, 0.543); assert.equal(SCALE.gatePitchNm, 50);
  // the stated ratios in section 2
  assert.match(SCALE_MD, /about 2,300 pitches/); assert.match(SCALE_MD, /about 129,000 cells/); assert.match(SCALE_MD, /about 28/);
  const d = derived();
  assert.ok(Math.abs(d.hairPerPitch / SCALE.stated.hairPerPitch - 1) < 0.02);
  assert.ok(Math.abs(d.hairPerCell / SCALE.stated.hairPerCell - 1) < 0.01);
  assert.ok(Math.abs(d.gateInCells / SCALE.stated.gateInCells - 1) < 0.03);
  // the fact lines use those numbers
  assert.ok(HOPS[0].fact.text.startsWith('2,300 '));
  assert.ok(HOPS[1].fact.text.startsWith('129,000 '));
  assert.ok(HOPS[2].fact.text.startsWith('28 '));
  // ladder stops: 70 um, 10 um, 1 um, 100 nm, 5 nm
  assert.deepEqual(LADDER.map((l) => l.label), ['70 um', '10 um', '1 um', '100 nm', '5 nm']);
  for (const l of LADDER) assert.equal(fmtLength(l.nm), l.label);
  assert.equal(fmtLength(0.5), '0.5 nm');
});

t('ruler bar and counter follow the zoom', () => {
  // start of the descent: screen is 48 um wide, bar 10 um, 1,600 wire pitches across
  const f0 = ALL.frame(0);
  assert.equal(f0.hud.ruler.label, '10 um');
  assert.ok(Math.abs(f0.hud.across - 1600) < 1e-6);
  assert.equal(fmtCount(f0.hud.across), '1,600');
  // end of hop 0: screen is 2.4 um wide, 80 pitches
  const e0 = createDescent({ from: 'side', to: 'plan' }).frame(1);
  assert.ok(Math.abs(e0.hud.across - 80) < 1e-6);
  // the end: a 5 nm bar at 0.05 nm/px
  assert.equal(ALL.frame(1).hud.ruler.label, '5 nm');
  // the counter only falls
  let prev = Infinity;
  for (let i = 0; i <= 300; i++) { const a = createDescent({ from: 'side', to: 'plan' }).frame(i / 300).hud.across; assert.ok(a <= prev); prev = a; }
  // bar length stays on screen and readable
  for (let i = 0; i <= 200; i++) { const b = ALL.frame(i / 200).hud.ruler; assert.ok(b.px >= 56 && b.px <= 160, 'bar px ' + b.px); }
  const nb = niceBar(0.05); assert.equal(nb.nm, 5);
  // hero real size counts down: 2.0 um, 100 nm, 10 nm, 1.6 nm
  assert.ok(Math.abs(ALL.frame(0).hud.heroNm - 2000) < 1e-6);
  assert.ok(Math.abs(ALL.frame(1).hud.heroNm - 1.6) < 1e-6);
});

t('determinism: same seed and t give the same frame, in any call order', () => {
  const a = createDescent({ from: 'side', to: 'lattice', seed: 42 }), b = createDescent({ from: 'side', to: 'lattice', seed: 42 });
  const ts = [0, 0.13, 0.31, 0.5, 0.74, 0.9, 1];
  const A = ts.map((x) => JSON.stringify(a.frame(x).shapes));
  const B = ts.slice().reverse().map((x) => JSON.stringify(b.frame(x).shapes)).reverse();
  assert.deepEqual(A, B);
  const c = createDescent({ from: 'side', to: 'lattice', seed: 43 });
  assert.notEqual(JSON.stringify(c.frame(0.1).shapes), A[0] === undefined ? '' : JSON.stringify(a.frame(0.1).shapes));
  assert.equal(JSON.stringify(a.frame(0.31).shapes), A[2]);                // repeat call
});

t('colours: every shape uses the palette of its frame (SHARED plus biome)', () => {
  for (const id of ['B1', 'B2', 'B3']) for (const hex of rolesHexes(id)) assert.ok(isInPalette(id, hex), id + ' ' + hex);
  for (const k of Object.keys(SH)) assert.ok(isInPalette('B1', SH[k]), 'SHARED ' + k);
  for (let i = 0; i <= 60; i++) {
    const f = ALL.frame(i / 60);
    for (const s of f.shapes) assert.ok(isInPalette(f.palette, s.palette), `${f.palette} t=${i}/60 ${s.palette}`);
    assert.ok(isInPalette(f.palette, f.clear));
  }
});

t('shapes follow the ShapeRecord contract and stay inside a budget', () => {
  const types = new Set(['capsule', 'rbox', 'ring', 'circle', 'poly']);
  let max = 0;
  for (let i = 0; i <= 80; i++) {
    const f = ALL.frame(i / 80);
    max = Math.max(max, f.shapes.length);
    for (const s of f.shapes) {
      assert.ok(types.has(s.type), s.type);
      assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.w) && Number.isFinite(s.h));
      assert.ok(Number.isInteger(s.z));
      if (s.type === 'poly') assert.ok(s.pts.length >= 6 && s.pts.length <= 16);
      assert.ok(Math.abs(s.x) < 800 && Math.abs(s.y) < 600, 'far shape ' + s.type);
    }
    // z is unique and rising outside the hero. Round 5: the hero keeps the z steps of its rig in a band of its own
    // (HERO_Z wide, above the world and under the near dust and the HUD), so parts that share a z are one outline.
    const L = f.state.layers, h0 = L.far + L.motes + L.world, h1 = h0 + L.hero;
    for (let k = 1; k < f.shapes.length; k++) {
      if (k >= h0 && k < h1) { assert.ok(f.shapes[k].z >= h0 && f.shapes[k].z < h0 + HERO_Z, 'hero z in its band'); continue; }
      assert.ok(f.shapes[k].z > f.shapes[k - 1].z || k === h1, 'z rises at ' + k);
    }
    if (h1 < f.shapes.length) assert.equal(f.shapes[h1].z, h0 + HERO_Z, 'the layers over the hero start above its band');
  }
  assert.ok(max < 12000, 'peak shapes ' + max);
  console.log('   peak shapes', max);
});

t('frame time in node stays low', () => {
  const t0 = performance.now();
  for (let i = 0; i <= 60; i++) ALL.frame(i / 60);
  const ms = (performance.now() - t0) / 61;
  console.log('   mean ms per frame', ms.toFixed(1));
  assert.ok(ms < 40);
});

t('new detail per decade: hair scales, grains, wire grid, gates, fins, atoms', () => {
  const count = (f, pal) => f.shapes.filter((s) => s.palette === pal).length;
  const d = createDescent({ from: 'side', to: 'lattice', seed: 1 });
  // hair scales: polygons with the copper hair ramp at the start
  const f0 = d.frame(0.0);
  assert.ok(f0.shapes.filter((s) => s.type === 'poly').length > 15, 'cuticle scales');
  // wire grid appears after the first swap
  const mid = d.frame(0.40);
  assert.ok(mid.shapes.filter((s) => s.type === 'rbox').length > 500, 'wire grid');
  // atoms: circles at the end
  const end = d.frame(1);
  assert.ok(end.shapes.filter((s) => s.type === 'circle').length > 500, 'atoms');
});

t('views and hops: hopsFor, reverse, unknown view', () => {
  assert.deepEqual(hopsFor('side', 'plan').hops.map((h) => h.id), ['side-plan']);
  assert.deepEqual(hopsFor('plan', 'solid').hops.map((h) => h.id), ['plan-solid']);
  assert.deepEqual(hopsFor('solid', 'lattice').hops.map((h) => h.id), ['solid-lattice']);
  assert.deepEqual(hopsFor('side', 'solid').hops.map((h) => h.id), ['side-plan', 'plan-solid']);
  assert.equal(hopsFor('solid', 'side').reverse, true);
  assert.throws(() => hopsFor('side', 'moon'));
  const up = createDescent({ from: 'solid', to: 'side' });
  assert.ok(up.frame(0).camera.scale < 1 && up.frame(1).camera.scale === 100, 'reverse zooms out');
  assert.throws(() => createDescent({ from: 'plan', to: 'plan' }).frame(0));
});

t('API: descent.frame(t) and descent.run(target, from, to, opts)', () => {
  descent.configure({ seed: 3, from: 'side', to: 'plan' });
  const f = descent.frame(0.5);
  assert.ok(f.shapes.length && f.palette && f.camera && f.lights.length);
  // fake 2D context
  const calls = { fillRect: 0 };
  const ctx = new Proxy({}, { get: (_, k) => (k === 'fillRect' ? () => { calls.fillRect++; } : k === 'canvas' ? {} : () => {}), set: () => true });
  let done = 0;
  const h = descent.run(ctx, 'side', 'plan', { seed: 3, onDone: () => done++ });
  assert.equal(h.t, 0); assert.ok(calls.fillRect > 0);
  let steps = 0;
  while (!h.finished && steps < 1000) { h.update(1 / 60); steps++; }
  assert.ok(h.finished && done === 1);
  // Round 4: the first way down from tier A plays the hair lead-in (1.4 s) and then the hop (3 s).
  assert.equal(h.descent.leadIn, true);
  assert.ok(steps >= 259 && steps <= 269, 'lead-in 1.4 s and 3 s per hop: ' + steps);
  // Without the lead-in the hop is 3 s, as before.
  const hn = descent.run(ctx, 'side', 'plan', { seed: 3, leadIn: false });
  let stepsN = 0;
  while (!hn.finished && stepsN < 1000) { hn.update(1 / 60); stepsN++; }
  assert.ok(stepsN >= 175 && stepsN <= 185, 'about 3 s per hop: ' + stepsN);
  // fake renderer
  const log = [];
  const r = { begin: (fr) => log.push('begin:' + fr.palette), drawShape: (b) => log.push('shapes:' + (b.length > 0)), end: () => log.push('end'), setPalette: () => {} };
  const h2 = descent.run(r, 'side', 'solid', { seed: 3 });
  assert.deepEqual(log.slice(0, 3), ['begin:B1', 'shapes:true', 'end']);
  assert.ok(Math.abs(h2.descent.duration - (6 + LEAD_MS / 1000)) < 1e-9, 'two hops and the lead-in: ' + h2.descent.duration);
  assert.equal(descent.run(r, 'side', 'solid', { seed: 3, leadIn: false, draw: false }).descent.duration, 6);
  // skip
  h2.skip(); assert.ok(h2.finished && h2.t === 1);
  assert.equal(log[log.length - 3].startsWith('begin:B1'), true);   // round 5: the solid room is biome B1, so the tier is drawn in B1
  // skip by input
  let pressed = false;
  const h3 = descent.run(r, 'plan', 'solid', { input: { pressed: (a) => pressed && a === 'interact' } });
  h3.update(0.1); assert.ok(!h3.finished); pressed = true; h3.update(0.1); assert.ok(h3.finished);
  return h3.promise.then(() => {});
});

// ------------------------------------------------------------------ the game shell uses the descent (AUDIT E4, A5, A6)
function fakeRenderer(log = []) {
  return { log, begin: (fr) => log.push({ palette: fr.palette, lights: fr.lights, view: fr.camera.view }), drawShape: () => {}, end: () => {}, setPalette: () => {} };
}

t('run: draw:false moves time without drawing; seek is exact; lights go into begin', () => {
  const r = fakeRenderer();
  const h = descent.run(r, 'side', 'plan', { seed: 3, draw: false, duration: 3000 });
  assert.equal(r.log.length, 0, 'no draw at start');
  h.update(1 / 60); h.seek(0.5);
  assert.equal(r.log.length, 0, 'no draw from update or seek');
  assert.equal(h.t, 0.5);
  const fr = h.draw();
  assert.equal(r.log.length, 1);
  assert.ok(r.log[0].lights.length >= 1 && r.log[0].lights === fr.lights, 'the frame lights reach the renderer');
  for (let k = 0; k <= 180; k++) h.seek(k / 180);
  assert.ok(h.finished && h.t === 1);
  assert.equal(r.log.length, 1);
  const h2 = descent.run(r, 'side', 'plan', { draw: false }); h2.skip();
  assert.ok(h2.finished); assert.equal(r.log.length, 1, 'skip does not draw');
});

t('tier card: shown after the swap, names the tier you arrive in, also in reverse', () => {
  const hop = HOPS[0];
  assert.deepEqual(cardText(hop), { title: 'TIER B: PLAN VIEW', sub: 'CARRIER ' + fmtLength(TIERS.B.heroNm) });
  assert.deepEqual(cardText(hop, true), { title: 'TIER A: SIDE VIEW', sub: 'CARRIER ' + fmtLength(TIERS.A.heroNm) });
  assert.equal(cardText(HOPS[1]).title, 'TIER C: TRANSISTOR');
  for (const h of HOPS) for (const rev of [false, true]) for (const s of cardShapes(h, rev)) {
    assert.ok(s.x - s.w / 2 >= 0 && s.x + s.w / 2 <= 480 && s.y >= 0 && s.y <= 270, 'card inside the screen');
    assert.ok(isInPalette('B1', s.palette) && isInPalette('B2', s.palette) && isInPalette('B3', s.palette), 'card colour is shared: ' + s.palette);
  }
  const nCard = cardShapes(hop).length;
  const down = createDescent({ from: 'side', to: 'plan', seed: 2 }), noCard = createDescent({ from: 'side', to: 'plan', seed: 2, card: false });
  const extra = (u) => down.frame(u).shapes.length - noCard.frame(u).shapes.length;
  assert.equal(extra(hop.swap - 0.1), 0, 'no card before the swap');
  // Round 6 (new rule, critic descent 5): the scale rail never has a panel and is drawn at one strength, with or
  // without the card. So the card adds exactly its own records. (Round 5 took the panel away under the card.)
  assert.equal(extra(hop.swap + 0.15), nCard, 'card after the swap');
  const lad = (d) => d.frame(hop.swap + 0.15).shapes.filter((s) => s.x >= 424 && s.x <= 474 && s.y >= 32 && s.y <= 186 && s.z > 1000);
  for (const d of [noCard, down]) {
    assert.ok(!lad(d).some((s) => s.palette === SH.panel && s.w >= 40), 'the rail has no panel');
    assert.ok(lad(d).some((s) => s.palette === SH.shellDark) && !lad(d).some((s) => s.palette === SH.ui), 'the rail marks are the dim step');
    assert.ok(lad(d).some((s) => s.palette === SH.visor), 'the marker is the one bright mark of the rail');
  }
  assert.equal(JSON.stringify(lad(noCard)), JSON.stringify(lad(down)), 'the rail is the same under the card');
  assert.equal(extra(hop.swap + 0.4), 0, 'card goes away');
  // Reverse: play time runs from u = 1 to 0, so "after the swap" is u below the swap.
  const up = createDescent({ from: 'plan', to: 'side', seed: 2 }), upNo = createDescent({ from: 'plan', to: 'side', seed: 2, card: false });
  const tOf = (u) => 1 - u;
  assert.equal(up.frame(tOf(hop.swap - 0.15)).shapes.length - upNo.frame(tOf(hop.swap - 0.15)).shapes.length, cardShapes(hop, true).length);
  assert.equal(up.frame(tOf(hop.swap + 0.15)).shapes.length - upNo.frame(tOf(hop.swap + 0.15)).shapes.length, 0);
});

t('descent plan: first time 3 s (4.4 s with the hair lead-in out of tier A), later under 1 s, going up is the quick reverse', () => {
  assert.equal(hopIdFor('side', 'plan'), 'side-plan'); assert.equal(hopIdFor('plan', 'side'), 'side-plan');
  assert.equal(hopIdFor('side', 'solid'), null); assert.equal(descentPlan('side', 'side'), null);
  const first = descentPlan('side', 'plan', {});
  // The first descent out of tier A is the dive the user picked (draft B2, about 10 s; it replaced the lead-in and
  // the 3 s hop). It can be skipped after 0.5 s.
  assert.deepEqual(first, { hop: 'side-plan', reverse: false, kind: 'full', leadIn: false, dive: 'B2', ticks: diveTicks('B2'), skipAfter: 30 });
  assert.ok(first.ticks / 60 >= 9.5 && first.ticks / 60 <= 10.5, 'the dive is about 10 s: ' + first.ticks / 60); assert.equal(first.skipAfter / 60, 0.5);
  const second = descentPlan('plan', 'solid', {});
  assert.deepEqual(second, { hop: 'plan-solid', reverse: false, kind: 'full', leadIn: false, dive: null, ticks: 180, skipAfter: 30 });
  assert.equal(second.ticks / 60, 3);
  // The dive again: the 3 s cut BR, skippable after 0.5 s.
  const again = descentPlan('side', 'plan', { 'side-plan': true });
  assert.equal(again.kind, 'short'); assert.equal(again.dive, 'BR'); assert.ok(Math.abs(again.ticks / 60 - 3) < 0.1); assert.equal(again.skipAfter, 30); assert.equal(again.leadIn, false);
  const up = descentPlan('plan', 'side', {});
  assert.ok(up.reverse && up.kind === 'up' && up.ticks / 60 < 1 && up.ticks <= again.ticks && up.leadIn === false);
  assert.equal(descentPlan('plan', 'solid', { 'side-plan': true }).kind, 'full', 'each hop has its own first time');
  assert.deepEqual(DESCENT_TICKS, { full: 180, lead: 84, short: 48, up: 36, skipAfter: 30 });
});

t('descent player: steps in sim ticks, skip only after 0.5 s, ends once', () => {
  const r = fakeRenderer();
  const P = createDescentPlayer(r, null);
  const done = [];
  P.start('side', 'plan', { seed: 4, seen: {}, onDone: (i) => done.push(i) });
  assert.ok(P.active);
  for (let k = 1; k <= 29; k++) assert.equal(P.tick(true), false, 'a key before 0.5 s does not skip');
  assert.equal(P.state().k, 29); assert.equal(P.state().skippable, false);
  assert.equal(r.log.length, 0, 'ticks do not draw');
  P.draw(); assert.equal(r.log.length, 1);
  assert.equal(P.tick(false), false); assert.equal(P.state().skippable, true);
  assert.equal(P.tick(true), true, 'a key after 0.5 s skips');
  assert.ok(!P.active && P.state() === null);
  assert.deepEqual(done.map((d) => [d.hop, d.kind, d.skipped, d.k, d.from, d.to]), [['side-plan', 'full', true, 31, 'side', 'plan']]);
  // No key: the dive (B2) runs its whole length. The time is k / ticks with no drift.
  P.start('side', 'plan', { seed: 4, seen: {}, onDone: (i) => done.push(i) });
  const N = diveTicks('B2');
  assert.equal(P.state().dive, 'B2');
  for (let k = 1; k < N; k++) { assert.equal(P.tick(false), false); assert.equal(P.state().t, k / N); }
  assert.equal(P.tick(false), true);
  assert.equal(done[1].skipped, false);
  // Seen before: the 3 s cut BR, which a key held from the start ends on tick 30 (0.5 s). Going up: 36 ticks.
  P.start('side', 'plan', { seen: { 'side-plan': true }, onDone: (i) => done.push(i) });
  assert.equal(P.state().dive, 'BR');
  let n1 = 0; while (P.active) { P.tick(true); n1++; }
  P.start('plan', 'side', { seen: {}, onDone: (i) => done.push(i) });
  let n2 = 0; while (P.active) { P.tick(false); n2++; }
  assert.deepEqual([n1, n2], [30, 36]);
  assert.ok(done[3].reverse);
  // Same tick, same frame: two players give the same shapes.
  const a = createDescentPlayer(fakeRenderer(), null), b = createDescentPlayer(fakeRenderer(), null);
  a.start('plan', 'solid', { seed: 9 }); b.start('plan', 'solid', { seed: 9 });
  assert.equal(descent.info().leadIn, false, 'no lead-in on the second hop');
  for (let k = 0; k < 77; k++) { a.tick(false); b.tick(false); }
  const fa = descent.run(fakeRenderer(), 'plan', 'solid', { seed: 9, draw: false, duration: 3000 });
  fa.seek(77 / 180);
  assert.equal(a.state().t, b.state().t); assert.equal(a.state().t, fa.t);
});

t('ports: every port has its other end, and a going-down port names an ability of the save', () => {
  const ids = new Set();
  for (const view of Object.keys(PORTS)) for (const p of PORTS[view]) {
    const other = PORTS[p.to].find((o) => o.id === p.id);
    assert.ok(other && other.to === view, `${view} ${p.id} has no way back`);
    assert.ok(hopIdFor(view, p.to), `${view} to ${p.to} is one hop`);
    const down = !descentPlan(view, p.to).reverse;
    assert.equal(p.dir, down ? 'down' : 'up');
    assert.equal(!!p.needs, down, 'only a port going down is gated');
    if (p.needs) assert.ok(['shrink_1', 'shrink_2'].includes(p.needs));
    ids.add(p.id);
  }
  assert.deepEqual([...ids].sort(), ['P1', 'P2']);
  assert.equal(PORTS.side[0].needs, 'shrink_1'); assert.equal(PORTS.plan.find((p) => p.to === 'solid').needs, 'shrink_2');
  // AUDIT A8: no fixed cache; the guardian of the room drops the key that opens its port.
  assert.equal(CACHES.side.length + CACHES.plan.length, 0);
  assert.deepEqual([KEYS.demo_side.ability, KEYS.demo_side.port], ['shrink_1', 'P1']); assert.deepEqual([KEYS.demo_plan.ability, KEYS.demo_plan.port], ['shrink_2', 'P2']);
});

// Round 3 integration. With every glyph 3 px wide, W read as H ("VIEH") and N read as a small n.
t('font: W, H, M and N are different glyphs, and the text width matches the shapes', () => {
  const grid = (ch) => {
    const w = textWidth(ch), g = Array.from({ length: 5 }, () => Array(w).fill('.'));
    for (const s of textShapes(ch, 0, 0, '#ffffff')) for (let x = s.x - s.w / 2; x < s.x + s.w / 2; x++) g[s.y - 0.5][x] = '#';
    return g.map((r) => r.join('')).join('/');
  };
  const seen = new Set(['W', 'H', 'M', 'N', 'U', 'V', 'n', 'm', 'u'].map(grid));
  assert.equal(seen.size, 9, 'nine glyphs, nine pictures');
  // W and H differ in more than one pixel row
  const w = grid('W').split('/'), h = grid('H').split('/');
  assert.ok(w[0].length > h[0].length, 'W is wider than H');
  assert.equal(grid('W').split('/')[4], '.#.#.', 'W ends in two points, not two legs');
  for (const str of ['TIER B: PLAN VIEW', 'LOCKED. NEEDS RETICLE STEP II', '2.4 um', '100 nm']) {
    let right = 0;
    for (const s of textShapes(str, 0, 0, '#ffffff')) right = Math.max(right, s.x + s.w / 2);
    assert.equal(right, textWidth(str), str);
    let right2 = 0;
    for (const s of textShapes(str, 0, 0, '#ffffff', 2)) right2 = Math.max(right2, s.x + s.w / 2);
    assert.equal(right2, textWidth(str, 2), str + ' at scale 2');
  }
});


// ------------------------------------------------------------------ Round 4: lead-in, labels, swap, zoom field
const LEADD = createDescent({ from: 'side', to: 'plan', seed: 7, leadIn: true });
const hitBox = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

t('lead-in (A5): starts at a 70 um hair cross section and ends exactly at the tier A start of the hop', () => {
  assert.match(SCALE_MD, /Human hair width \| 70 um/);
  assert.match(SCALE_MD, /\| Hairs across a die \| 10 mm \/ 70 um \| about 143 \|/);
  assert.equal(SCALE.hairNm, 70000); assert.equal(SCALE.dieNm, 10e6);
  assert.ok(Math.abs(derived().hairPerDie - SCALE.stated.hairPerDie) < 1, 'die / hair = ' + derived().hairPerDie);
  assert.ok(LEAD.fact.text.startsWith('143 '));
  assert.deepEqual(LEADD.segments, ['lead-in', 'side-plan']);
  assert.equal(LEADD.leadIn, true);
  assert.ok(Math.abs(LEADD.leadShare - LEAD_MS / (LEAD_MS + 3000)) < 1e-12);
  assert.ok(Math.abs(LEADD.duration - (LEAD_MS + 3000) / 1000) < 1e-12);
  // first frame: 400 nm/px, so the hair is 175 px across and the whole cut face is on the 270 px screen
  const f0 = LEADD.frame(0);
  assert.equal(f0.camera.scale, LEAD_IN.nmPerPx); assert.equal(LEAD_IN.nmPerPx, 400);
  assert.equal(SCALE.hairNm / f0.camera.scale, 175); assert.equal(LEAD_IN.hairPx, 175);
  assert.ok(LEAD_IN.hairPx < 270 && LEAD_IN.hairPx > 135, 'the hair fills more than half the height and fits');
  assert.equal(f0.state.lead, true); assert.equal(f0.state.hop, 'lead-in'); assert.equal(f0.view, 'side'); assert.equal(f0.palette, 'B1');
  // the hair is drawn: a 'HAIR 70 um' label with a dimension line of 175 px
  const hairLabel = f0.hud.boxes.find((b) => b.kind === 'text' && /^HAIR 70 um/.test(b.text));
  assert.ok(hairLabel, 'the hair is named with its size');
  const dim = f0.hud.boxes.find((b) => b.id === 'dim.hair.line');
  assert.ok(dim && dim.nm === 70000 && Math.abs(dim.px - 175) <= 1 && Math.abs(dim.w - 175) <= 1, 'hair dimension line: ' + JSON.stringify(dim));
  // the line keeps the true length while it is on the screen, and it is there for a good part of the lead-in
  let shown = 0;
  for (let i = 0; i <= 100; i++) {
    const f = LEADD.frame(LEADD.timeOf(0, i / 100)), dl = f.hud.boxes.find((b) => b.id === 'dim.hair.line');
    if (!dl) continue;
    shown++;
    assert.ok(Math.abs(dl.px * f.camera.scale - 70000) <= f.camera.scale, `hair line ${dl.px} px at ${f.camera.scale} nm/px`);
    const wl = f.hud.boxes.find((b) => b.id === 'dim.wire.line');
    if (wl) assert.ok(Math.abs(wl.px * f.camera.scale - 25000) <= f.camera.scale, `wire line ${wl.px} px at ${f.camera.scale} nm/px`);
  }
  assert.ok(shown >= 30, 'the hair is measured for ' + shown + ' percent of the lead-in');
  // the end of the lead-in is the start of the hop: same scale, pitch, anchor, palette, hero
  const tJoin = LEADD.timeOf(1, 0);
  assert.ok(Math.abs(tJoin - LEADD.leadShare) < 1e-12);
  const a = hopState(LEAD, 1), b = hopState(HOPS[0], 0);
  assert.ok(Math.abs(a.s - b.s) < 1e-9); assert.equal(a.s, 100); assert.equal(a.pal, b.pal);
  assert.ok(Math.abs(a.pitch - b.pitch) < 1e-12 && Math.abs(a.yaw - b.yaw) < 1e-12 && Math.abs(a.ay - b.ay) < 1e-12 && Math.abs(a.heroW - b.heroW) < 1e-9);
  // (Round 6: the text panel depends on the tick of the play, and the lead-in shifts the ticks. The frames are
  // compared with the panel held on in both.)
  const plain = createDescent({ from: 'side', to: 'plan', seed: 7, panel: true }), leadP = createDescent({ from: 'side', to: 'plan', seed: 7, leadIn: true, panel: true });
  const strip = (f) => JSON.stringify(f.shapes.filter((x) => typeof x.id === 'string'));
  assert.equal(strip(LEADD.frame(tJoin)), strip(plain.frame(0)), 'the hero at the join is the hero of the hop start');
  // after the join the frames are the frames of the plain hop
  for (const u of [0.1, 0.5, 0.56, 0.9, 1]) {
    assert.equal(JSON.stringify(leadP.frame(leadP.timeOf(1, u)).shapes), JSON.stringify(plain.frame(u).shapes), 'hop frame at u=' + u);
  }
});

t('lead-in: the carrier is drawn to scale (2.0 um), and the zoom is strictly inward', () => {
  let prev = Infinity, prevW = 0;
  for (let i = 0; i <= 200; i++) {
    const f = LEADD.frame(LEADD.timeOf(0, i / 200));
    const s = f.camera.scale;
    assert.ok(s < prev || i === 0, 'scale falls'); prev = s;
    assert.ok(Math.abs(f.hud.heroNm - 2000) < 1e-6, 'the carrier is 2.0 um in the whole lead-in');
    const w = f.state.hero.width;
    assert.ok(Math.abs(w - 2000 / s) < 1e-6, `hero px ${w} is 2000 nm at ${s} nm/px`);
    assert.ok(w >= prevW, 'the hero grows'); prevW = w;
    const bb = f.state.hero.bbox;
    assert.ok(Math.abs(bb.x + bb.w / 2 - f.state.anchor.x) < 1e-9);
  }
  assert.equal(LEADD.frame(0).state.hero.width, 5);
  assert.ok(Math.abs(LEADD.frame(LEADD.timeOf(0, 1)).state.hero.width - 20) < 1e-6);
  // no lead-in on the way up, on a later hop, or when not asked for
  assert.equal(createDescent({ from: 'plan', to: 'side', leadIn: true }).leadIn, false);
  assert.equal(createDescent({ from: 'plan', to: 'solid', leadIn: true }).leadIn, false);
  assert.equal(createDescent({ from: 'side', to: 'plan' }).leadIn, false);
  assert.equal(createDescent({ from: 'side', to: 'lattice', leadIn: true }).segments.length, 4);
});

t('lead-in rule of descent.run: auto plays it on the first long way down from tier A only', () => {
  assert.equal(wantsLeadIn('side', 'plan', {}), true);
  assert.equal(wantsLeadIn('side', 'solid', {}), true);
  assert.equal(wantsLeadIn('side', 'plan', { duration: 3000 }), true);
  assert.equal(wantsLeadIn('side', 'plan', { duration: 800 }), false, 'the short repeat has no lead-in');
  assert.equal(wantsLeadIn('plan', 'side', { duration: 3000 }), false, 'no lead-in on the way up');
  assert.equal(wantsLeadIn('plan', 'solid', {}), false);
  assert.equal(wantsLeadIn('side', 'plan', { leadIn: false }), false);
  assert.equal(wantsLeadIn('side', 'plan', { leadIn: true, duration: 800 }), true);
  // with a fixed duration the lead-in takes its share and the total stays the same
  const r = fakeRenderer();
  const h = descent.run(r, 'side', 'plan', { seed: 3, draw: false, duration: 3000 });
  assert.equal(h.descent.leadIn, true); assert.equal(h.descent.duration, 3);
  h.seek(h.descent.leadShare / 2);
  assert.equal(h.draw().state.lead, true);
  h.seek(h.descent.leadShare + 0.01);
  assert.equal(h.draw().state.lead, false);
  // splitWeighted is the inverse of timeOf
  for (const [i, u] of [[0, 0], [0, 0.4], [1, 0.25], [1, 1]]) {
    const got = splitWeighted(LEADD.timeOf(i, u), [LEAD_MS, 3000]);
    if (i === 0 && u === 0) assert.equal(got.index, 0);
    assert.ok(got.index === i && Math.abs(got.u - u) < 1e-9 || (u === 1 && got.index === i), JSON.stringify(got));
  }
});

// Every descent the game or the demo can show, with the frames to test.
const ROUTES = [
  ['lead', createDescent({ from: 'side', to: 'lattice', seed: 7, leadIn: true })],
  ['down', ALL],
  ['up', createDescent({ from: 'lattice', to: 'side', seed: 7 })],
  ['hop0', createDescent({ from: 'side', to: 'plan', seed: 5 })],
  ['hop1', createDescent({ from: 'plan', to: 'solid', seed: 5 })],
  ['hop2', createDescent({ from: 'solid', to: 'lattice', seed: 5 })],
  ['nohint', createDescent({ from: 'side', to: 'solid', seed: 5, skipHint: false, leadIn: true })],
];

t('scale bar: label times px is the true length at every moment, and it is drawn that long', () => {
  for (const [name, d] of ROUTES) for (let i = 0; i <= 240; i++) {
    const f = d.frame(i / 240), r = f.hud.ruler, s = f.camera.scale;
    assert.ok(Math.abs(r.px * s - r.nm) < 1e-6 * r.nm, `${name} ${i}: ${r.px} px at ${s} nm/px is not ${r.nm} nm`);
    assert.equal(r.label, fmtLength(r.nm));
    assert.ok(r.px >= 56 && r.px <= 160, `${name} ${i}: bar ${r.px} px`);
    const bar = f.hud.boxes.find((b) => b.id === 'ruler.bar');
    // Round 6 (new rule): the text panels, the ruler bar with them, are drawn only in the first and last 40 ticks
    // of a play. In between the numbers stay in frame.hud.ruler and nothing of the ruler is drawn.
    if (!f.hud.panel) { assert.ok(!bar && !f.hud.boxes.some((b) => b.id === 'ruler.0' || b.id === 'title'), `${name} ${i}: no ruler outside the panel ticks`); continue; }
    assert.ok(bar, 'the bar has a box');
    assert.ok(Math.abs(bar.w - r.px) <= 1, `${name} ${i}: bar drawn ${bar.w} px, wants ${r.px}`);
    const lab = f.hud.boxes.find((b) => b.id === 'ruler.0');
    assert.equal(lab.text, r.label);
  }
});

t('ladder: the marker sits at the true place of the current scale at every moment', () => {
  // the stops are at their own place on the log axis, in order, and at least a label height apart
  const ys = LADDER.map((l) => f0y(l.nm));
  function f0y(nm) { return ladderY(nm / LADDER_PX); }
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] >= 7, 'stops ' + ys.join(','));
  assert.equal(logPos(LADDER[0].nm), 0); assert.equal(logPos(LADDER[LADDER.length - 1].nm), 1);
  for (const [name, d] of ROUTES) {
    let prevY = null;
    for (let i = 0; i <= 240; i++) {
      const f = d.frame(i / 240), lad = f.hud.ladder, s = f.camera.scale;
      assert.ok(Math.abs(lad.nm - LADDER_PX * s) < 1e-6 * lad.nm, 'the marker shows what 100 px are');
      assert.equal(lad.px, LADDER_PX);
      assert.equal(lad.y, ladderY(s), `${name} ${i}`);
      // log axis: the marker is between the two stops that bracket the value
      for (let k = 0; k < LADDER.length - 1; k++) {
        if (lad.nm <= LADDER[k].nm && lad.nm >= LADDER[k + 1].nm) assert.ok(lad.y >= ys[k] && lad.y <= ys[k + 1], `${name} ${i}: marker ${lad.y} not between ${ys[k]} and ${ys[k + 1]}`);
      }
      if (prevY !== null) assert.ok(d.reverse ? lad.y <= prevY : lad.y >= prevY, `${name} ${i}: the marker moves one way`);
      prevY = lad.y;
      const mark = f.hud.boxes.find((b) => b.id === 'ladder.mark');
      assert.ok(mark && mark.y <= lad.y && mark.y + mark.h > lad.y, 'the drawn marker is at ladder.y');
      const val = f.hud.boxes.find((b) => b.id === 'ladder.now');
      assert.equal(val.text, fmtLength(lad.nm), 'the value under the header is the marker value');
    }
  }
  // the lead-in starts above the 10 um stop (40 um) and ends on it; hop 0 ends at 500 nm
  assert.ok(LEADD.frame(0).hud.ladder.y < ys[1]); assert.equal(LEADD.frame(LEADD.leadShare).hud.ladder.y, ys[1]);
  assert.equal(LEADD.frame(0).hud.ladder.nm, 40000);
});

t('labels at 480x270: no text touches another text, a mark, the hero or the card (the "1 um" overlap)', () => {
  let frames = 0, texts = 0;
  for (const [name, d] of ROUTES) for (let i = 0; i <= 360; i++) {
    const f = d.frame(i / 360), boxes = f.hud.boxes;
    frames++;
    const ids = new Set();
    for (const b of boxes) { assert.ok(!ids.has(b.id), `${name} ${i}: two boxes named ${b.id}`); ids.add(b.id); }
    for (const b of boxes) {
      if (b.kind !== 'text') continue;
      texts++;
      assert.ok(b.x >= 1 && b.y >= 1 && b.x + b.w <= 479 && b.y + b.h <= 269, `${name} ${i}: "${b.text}" leaves the screen ${JSON.stringify(b)}`);
      for (const o of boxes) {
        if (o === b || o.id === b.on) continue;                       // a text sits on its own panel
        if (o.kind === 'panel' && b.on && o.id !== b.on && !hitBox(b, o)) continue;
        assert.ok(!hitBox(b, o), `${name} ${i} (u=${f.state.u.toFixed(3)} ${f.state.hop}): "${b.text}" overlaps ${o.id} ${JSON.stringify(b)} ${JSON.stringify(o)}`);
      }
      // a text on a panel is inside it
      if (b.on) { const p = boxes.find((o) => o.id === b.on); assert.ok(p && b.x >= p.x && b.y >= p.y && b.x + b.w <= p.x + p.w && b.y + b.h <= p.y + p.h, `${name} ${i}: "${b.text}" leaves its panel`); }
    }
    // panels do not cover each other, the hero or the reticle either
    const solid = boxes.filter((b) => b.kind === 'panel' || b.id === 'hero');
    for (let a = 0; a < solid.length; a++) for (let c = a + 1; c < solid.length; c++) {
      assert.ok(!hitBox(solid[a], solid[c]), `${name} ${i}: ${solid[a].id} covers ${solid[c].id}`);
    }
    // every ladder stop label is on the screen and named
    for (const l of LADDER) assert.ok(boxes.some((b) => b.kind === 'text' && b.text === l.label && b.id.startsWith('ladder.')), `${name} ${i}: ladder label ${l.label}`);
  }
  console.log('   frames', frames, 'texts', texts);
  // The boxes are the drawn glyphs: each text box holds exactly the shapes of its string.
  const f = LEADD.frame(0.2);
  for (const b of f.hud.boxes.filter((x) => x.kind === 'text')) {
    const want = textShapes(b.text, b.x, b.y, '#ffffff', b.h / 5).map((g) => [g.x, g.y, g.w, g.h].join(','));
    const have = new Set(f.shapes.map((g) => [g.x, g.y, g.w, g.h].join(',')));
    for (const w of want) assert.ok(have.has(w), `glyph of "${b.text}" is drawn where its box says`);
  }
});

t('swap: no flash. The palette changes once, at the swap, and no HUD-sized blank covers the screen', () => {
  for (const hop of HOPS) {
    assert.equal(hop.flash, undefined, 'the flash is gone');
    assert.ok(hop.swap > 0.5 && hop.swap < 0.85);
    const d = createDescent({ hops: [hop], from: hop.from, to: hop.to, seed: 3 });
    let changes = 0, prev = null;
    for (let i = 0; i <= 600; i++) {
      const f = d.frame(i / 600);
      if (prev && f.palette !== prev) { changes++; assert.ok(Math.abs(i / 600 - hop.swap) <= 1 / 600 + 1e-9, 'palette changes at the swap'); }
      prev = f.palette;
      // no record covers the screen in a bright colour (the old flash was a full-screen rect of the lightest tone)
      for (const s of f.shapes) {
        if (s.type !== 'rbox' || s.w < 440 || s.h < 240) continue;
        assert.ok(s.palette !== SH.white && s.palette !== SH.visorCore && s.palette !== SH.visor, `full-screen bright rect at u=${i / 600}`);
      }
      // no step of the swap window has a frame without the hero
      assert.ok(f.shapes.filter((s) => typeof s.id === 'string').length >= 10, 'the hero is on the screen at u=' + i / 600);
    }
    assert.equal(changes, hop.pal[0] === hop.pal[1] ? 0 : 1, hop.id + ' palette changes');
  }
});

t('swap: the hero is re-printed part by part from the feet up, with both rigs on the screen at the midpoint', () => {
  assert.deepEqual(SWAP_GROUPS.map((g) => g.id), ['legs', 'torso', 'arms', 'head', 'antenna']);
  for (let i = 1; i < SWAP_GROUPS.length; i++) assert.ok(SWAP_GROUPS[i].at > SWAP_GROUPS[i - 1].at);
  assert.equal(groupsDone(0), 0); assert.equal(groupsDone(0.5), 3); assert.equal(groupsDone(1), 5);
  assert.equal(groupOf('shin_f'), 0); assert.equal(groupOf('visor'), 3); assert.equal(groupOf('antenna'), 4);
  for (const [hop, idsFrom, idsTo] of [[HOPS[0], 'side', 'plan'], [HOPS[1], 'plan', 'solid']]) {
    const d = createDescent({ hops: [hop], from: hop.from, to: hop.to, seed: 3 });
    const heroIds = (u) => d.frame(u).shapes.filter((s) => typeof s.id === 'string').map((s) => s.id);
    const before = heroIds(hop.swap - SWAP_HALF - 0.01), after = heroIds(hop.swap + SWAP_HALF + 0.01);
    assert.notDeepEqual(before, after, 'two different rigs');
    assert.equal(d.frame(hop.swap - SWAP_HALF - 0.01).state.swap, null);
    assert.equal(d.frame(hop.swap + SWAP_HALF + 0.01).state.swap, null);
    // midpoint: swapQ 0.5, three groups new (legs, torso, arms), head and antenna still old
    assert.ok(Math.abs(d.frame(hop.swap).state.swapQ - 0.5) < 1e-9, 'swapQ at the swap is ' + d.frame(hop.swap).state.swapQ);
    const uMid = hop.swap + 0.002;                                    // just past the middle: the arms have arrived
    const mid = d.frame(uMid);
    assert.deepEqual({ done: mid.state.swap.done, from: mid.state.swap.from, to: mid.state.swap.to }, { done: 3, from: idsFrom, to: idsTo });
    const midIds = heroIds(uMid);
    const oldHead = before.filter((id) => groupOf(id) >= 3), newLow = after.filter((id) => groupOf(id) < 3);
    assert.ok(oldHead.length >= 2 && newLow.length >= 4);
    assert.deepEqual(midIds.slice().sort(), [...oldHead, ...newLow].sort(), 'old head on new body at the midpoint');
    // the groups arrive one after another, and never go back
    let prevDone = 0; const seen = new Set();
    for (let i = 0; i <= 140; i++) {
      const u = hop.swap - SWAP_HALF + (2 * SWAP_HALF) * i / 140;
      const f = d.frame(u), sw = f.state.swap;
      const done = sw ? sw.done : (f.state.swapQ >= 1 ? 5 : 0);
      assert.ok(done >= prevDone, 'groups only arrive'); prevDone = done; seen.add(done);
      // matched silhouette: the hero box keeps its centre and its feet, and its height changes by small steps
      const bb = f.state.hero.bbox;
      assert.ok(Math.abs(bb.x + bb.w / 2 - f.state.anchor.x) < 1e-9);
      assert.ok(bb.h >= 17 && bb.h <= 44, 'hero height in the swap ' + bb.h);
    }
    assert.deepEqual([...seen].sort(), [0, 1, 2, 3, 4, 5], 'each part group has its own step');
    // each step is on the screen for at least 2 frames at 60 fps in a 3 s hop
    const perStep = (2 * SWAP_HALF) * 0.2 * 180;
    assert.ok(perStep >= 4, 'frames per step ' + perStep);
    // the print line marks the height reached and rises
    const lineY = (u) => { const f = d.frame(u); const l = f.shapes.filter((s) => s.palette === SH.visor && s.h === 1 && s.w >= 28 && s.w <= 36 && Math.abs(s.x - f.state.anchor.x) < 1); return l.length ? l[0].y : null; };
    const y1 = lineY(hop.swap - 0.03), y2 = lineY(hop.swap + 0.03);
    assert.ok(y1 !== null && y2 !== null && y2 < y1, `print line rises: ${y1} then ${y2}`);
    assert.equal(lineY(hop.swap + SWAP_HALF + 0.02), null, 'no print line after the swap');
  }
});

t('window: the next tier is a patch under the hero that grows with the zoom and covers the screen at the swap', () => {
  // state.window is a world rectangle in nm round the hero column. Its screen width is (x1 - x0) / nmPerPx.
  for (const hop of HOPS.filter((h) => h.window)) {
    const d = createDescent({ hops: [hop], from: hop.from, to: hop.to, seed: 3 });
    const w0 = d.frame(0).state.window;
    assert.ok(w0 && w0.open === 0, 'the window is there from the start, closed');
    // closed, it is exactly the screen of the next tier: 480 px at hop.s1
    // Round 6 (new rule): hop 1 opens the port ring of the plan room (a circle, hop.bore = 11 room px of nm) and
    // hop 2 the dark seat of the solid room's port (hop.seat). Only hop 0 still starts as the next tier's screen.
    if (hop.bore) assert.ok(Math.abs(w0.r - hop.bore) < 1e-9 && Math.abs(hop.bore / hop.s0 - 11) < 1e-9 && Math.abs((w0.x1 - w0.x0) - 2 * hop.bore) < 1e-9, JSON.stringify(w0));
    else if (hop.seat) assert.ok(Math.abs((w0.x1 - w0.x0) - 2 * hop.seat) < 1e-9 && Math.abs((w0.y1 - w0.y0) - 2 * hop.seat) < 1e-9, JSON.stringify(w0));
    else assert.ok(Math.abs((w0.x1 - w0.x0) - 480 * hop.s1) < 1e-9 && Math.abs((w0.y1 - w0.y0) - 270 * hop.s1) < 1e-9, JSON.stringify(w0));
    let prevPx = 0, openAt = null;
    for (let i = 0; i <= 400; i++) {
      const u = (hop.swap - 1e-6) * i / 400, f = d.frame(u), w = f.state.window;
      assert.ok(w, 'window at u=' + u);
      assert.ok(w.x0 < 0 && w.x1 > 0 && w.y0 < 0 && w.y1 > 0, 'the window holds the hero');
      const px = (w.x1 - w.x0) / f.camera.scale;
      // it grows while its edge is on the screen; once it is wider than the screen it stays wider
      if (prevPx < 480) assert.ok(px > prevPx, `the window only grows on the screen: ${px} after ${prevPx}`); else assert.ok(px >= 480, 'stays full: ' + px);
      prevPx = px;
      if (w.open > 0 && openAt === null) openAt = u;
      if (u < hop.swap - WINDOW_OPEN) assert.equal(w.open, 0);
    }
    assert.ok(Math.abs(openAt - (hop.swap - WINDOW_OPEN)) < 0.01, 'opens at ' + openAt);
    // full before the swap: wider and taller than the screen, so the swap changes the palette and nothing else
    const fl = d.frame(hop.swap - WINDOW_FULL / 2), full = fl.state.window, s = fl.camera.scale;
    assert.equal(full.open, 1);
    assert.ok(-full.x0 / s >= 240 && full.x1 / s >= 240 && (full.y1 - full.y0) / s >= 270, 'full before the swap: ' + JSON.stringify(full) + ' at ' + s);
    assert.equal(d.frame(hop.swap + 0.001).state.window, null, 'no window after the swap');
    // half open it is a patch, not the screen
    const st = hopState(hop, hop.swap - WINDOW_OPEN * 0.8), r = windowRect(hop, st);
    assert.ok((r.x1 - r.x0) / st.s > 30 && (r.x1 - r.x0) / st.s < 480, 'a patch: ' + (r.x1 - r.x0) / st.s);
    // the window brings shapes of the next tier: more world shapes with it than the old world alone has at u = 0
    const a = d.frame(hop.swap - WINDOW_OPEN / 2), b = d.frame(hop.swap - 0.001), c = d.frame(hop.swap + 0.001);
    // (the solid room is one slab and one stack: its outline is about 100 records; hop 1 had no window before round 5)
    // (round 6: the outline of the solid room is 60 records now, the old side quads of the slab are gone: least 50)
    const least = hop.id === 'plan-solid' ? 50 : 200;
    assert.ok(a.state.layers.world > least && b.state.layers.world > least, `${hop.id}: ${a.state.layers.world}, ${b.state.layers.world}`);
    // across the swap the world keeps its place: the count of world shapes changes by under a quarter
    assert.ok(Math.abs(b.state.layers.world - c.state.layers.world) / c.state.layers.world < 0.25, `world shapes before ${b.state.layers.world} and after ${c.state.layers.world} the swap`);
  }
  assert.deepEqual(HOPS.map((h) => !!h.window), [true, true, true]);   // round 5: hop 1 (plan to solid) has a window too
});

t('zoom field: every moment has structure in stepped tones, and something of the next scale grows in', () => {
  // The round 3 frame at k=0.60 of hop 0 was one flat field with thin lines. Count the tones and the pieces.
  const d = createDescent({ from: 'side', to: 'plan', seed: 7 });
  for (let i = 0; i <= 60; i++) {
    const u = i / 60, f = d.frame(u);
    const world = f.shapes.slice(f.state.layers.far + f.state.layers.motes, f.state.layers.far + f.state.layers.motes + f.state.layers.world);
    const tones = new Set(world.map((s) => (s.ramp ? s.ramp[s.ramp.length - 1] : s.palette)));
    assert.ok(tones.size >= 5, `u=${u.toFixed(2)}: ${tones.size} tones in the world`);
    assert.ok(world.length >= 150, `u=${u.toFixed(2)}: ${world.length} world shapes`);
    // big pieces (over 12 px both ways) and fine pieces (6 px or less one way) together: sizes to compare
    const big = world.filter((s) => s.w >= 12 && s.h >= 12).length, fine = world.filter((s) => Math.min(s.w, s.h) <= 6).length;
    assert.ok(big >= 3 && fine >= 30, `u=${u.toFixed(2)}: big ${big}, fine ${fine}`);
  }
  // parallax: a far layer that moves slower and a near layer that moves faster than the world
  for (const [name, dd] of ROUTES.slice(0, 2)) for (let i = 0; i <= 40; i++) {
    const f = dd.frame(i / 40);
    // the far layer stands behind the side view; from above the depth is the window and the lifted metal
    if (f.state.pitchDeg < 20) assert.ok(f.state.layers.far >= 1, `${name} ${i}: far layer`);
    assert.ok(f.state.layers.near >= 3, `${name} ${i}: near dust`);
  }
  const fa = d.frame(0.30), fb = d.frame(0.34);
  assert.ok(fa.state.layers.near >= 3, 'near dust');
  assert.notEqual(JSON.stringify(fa.shapes.slice(0, fa.state.layers.far)), JSON.stringify(fb.shapes.slice(0, fb.state.layers.far)), 'the far layer moves with the zoom');
  // grow-in: between two moments 4 frames apart the picture changes at every part of each hop (no dead time)
  for (const [name, dd] of ROUTES) {
    let prev = null;
    for (let i = 0; i <= 45; i++) {
      const f = dd.frame(i / 45);
      const sig = JSON.stringify(f.shapes.slice(0, f.shapes.length - f.state.layers.hud - f.state.layers.card).map((s) => [s.type, Math.round(s.x), Math.round(s.y), Math.round(s.w), Math.round(s.h)]));
      assert.notEqual(sig, prev, `${name} ${i}: the picture stands still`);
      prev = sig;
    }
  }
});

t('ramps: a record with a ramp names only palette colours, and its last step is its flat colour', () => {
  for (const [name, d] of ROUTES.slice(0, 3)) for (let i = 0; i <= 40; i++) {
    const f = d.frame(i / 40);
    for (const s of f.shapes) {
      if (!s.ramp) continue;
      for (const c of s.ramp) assert.ok(isInPalette(f.palette, c), `${name} ${i}: ramp colour ${c} not in ${f.palette}`);
      if (s.emissive && s.emissive.color) assert.ok(isInPalette(f.palette, s.emissive.color));
    }
    // the key light is on only when the camera looks down
    // (30 degrees is the solid room, which has a key light)
    if (f.key) { assert.ok(f.state.pitchDeg > 29.9, 'key light with pitch ' + f.state.pitchDeg); assert.ok(f.key.length > 0 && Number.isFinite(f.key.dir)); }
    for (const s of f.shapes) if (s.height !== undefined) assert.ok(s.height >= 0 && s.height <= 63 && Number.isFinite(s.height));
  }
  // the camera view is one the renderer and the lighting module know
  for (let i = 0; i <= 30; i++) assert.ok(['side', 'plan', 'solid'].includes(ALL.frame(i / 30).camera.view));
  // the card sits under the feet of the hero in every hop (the hero box ends at y 179 at most)
  for (const h of HOPS) for (const rev of [false, true]) { const b = cardBox(h, rev); assert.ok(b.y === CARD_Y - 1 && b.y > 180 && b.y + b.h < 224 && b.x > 126, JSON.stringify(b)); }
});

t('ramp table: a run empties it on its first frame and when it ends, and no frame carries a pad record', () => {
  const calls = [];
  const r = { paletteId: 'B1', begin: () => {}, end: () => {}, drawShape: (b) => calls.push(['draw', b.length, b[b.length - 1]]), setPalette(id) { this.paletteId = id; calls.push(['pal', id]); } };
  const h = descent.run(r, 'side', 'plan', { seed: 3, draw: false, duration: 3000 });
  assert.equal(calls.length, 0);
  const f0 = h.draw();
  assert.deepEqual(calls[0], ['pal', 'B1'], 'the first frame empties the table though the palette is the same');
  assert.equal(calls[1][1], f0.state.shapeCount, 'the first frame has no extra record');
  h.seek(0.1); const f1 = h.draw();
  assert.equal(calls.length, 3, 'no reset on the second frame');
  // Round 4 integration: the renderer hands the rows to the lighting module after every setPalette (render.e2e checks
  // that), so the 1 px off-screen record that forced a new row count is gone.
  assert.equal(calls[2][1], f1.state.shapeCount, 'a later frame has no extra record');
  for (const s of f1.shapes) assert.ok(!(s.x < 0 && s.y < 0 && s.w === 1 && s.h === 1), 'no 1 px record off the screen');
  // Round 5: side to plan is B1 all the way (the plan room is biome B1), so there is no reset inside the hop.
  h.seek(0.9); h.draw();
  assert.equal(calls.filter((c) => c[0] === 'pal').length, 1, 'no palette change in a hop between two B1 rooms');
  h.skip();
  assert.deepEqual(calls[calls.length - 1], ['pal', 'B1'], 'the end empties the table for the room');
  // Round 6 (new rule): the lattice vista is drawn in B1 like the room it is under (its roles are the B1 teals),
  // so the hop into it never changes the palette: one reset at the start, none at the swap. (Was B1 then B3.)
  calls.length = 0; r.paletteId = 'B1';
  const h2 = descent.run(r, 'solid', 'lattice', { seed: 3, draw: false, duration: 3000 });
  h2.draw(); h2.seek(0.5); h2.draw(); h2.seek(0.9); h2.draw(); h2.seek(0.95); h2.draw();
  assert.deepEqual(calls.filter((c) => c[0] === 'pal'), [['pal', 'B1']], 'no palette change, one reset');
  h2.skip();
  assert.deepEqual(calls[calls.length - 1], ['pal', 'B1']);
});

// ------------------------------------------------------------------ round 5
t('round 5: each tier is drawn in the palette of its room, and no record is magenta', () => {
  assert.deepEqual(HOPS.map((h) => h.pal), [['B1', 'B1'], ['B1', 'B1'], ['B1', 'B1']], 'the three demo rooms are biome B1; round 6: the lattice vista under the solid room is B1 too');
  for (const v of ['side', 'plan', 'solid']) assert.equal(ROOMS[ROOM_OF_VIEW[v]].biome, 'B1');
  assert.deepEqual([...BANNED].sort(), ['#6a1a6a', '#c03ab0', '#ff8ae8', '#ff8fb0']);
  for (const pal of ['B1', 'B2', 'B3']) for (const hex of rolesHexes(pal)) assert.ok(!BANNED.includes(hex), `role colour ${hex} of ${pal} is banned`);
  for (const [name, d] of ROUTES) for (let i = 0; i <= 90; i++) {
    const f = d.frame(i / 90);
    for (const s of f.shapes) {
      assert.ok(!BANNED.includes(s.palette), `${name} ${i}: ${s.palette}`);
      if (s.ramp) for (const c of s.ramp) assert.ok(!BANNED.includes(c), `${name} ${i}: ramp ${c}`);
      if (s.emissive && s.emissive.color) assert.ok(!BANNED.includes(s.emissive.color));
    }
  }
  // The end of each hop uses the colours of its room: the plan floor and frame, the deck and the teal backdrop.
  const tones = (f) => new Set(f.shapes.slice(0, f.state.layers.far + f.state.layers.motes + f.state.layers.world).map((s) => s.palette));
  const pe = tones(createDescent({ from: 'side', to: 'plan' }).frame(1));
  // (the floor shapes of the plan view use entry 3 of their ramp stretched to 8 steps: #2b2536, #433c50 and #4a555c)
  const FLOOR = [PLAN_LOOK.floorOut[2], PLAN_LOOK.floorMid[2], PLAN_LOOK.floorCen[2]];
  assert.deepEqual(FLOOR, ['#2b2536', '#433c50', '#4a555c']);
  for (const c of [...FLOOR, LOOK.copper[2]]) assert.ok(pe.has(c), 'plan room colour ' + c);
  const fs1 = createDescent({ from: 'plan', to: 'solid' }).frame(1), se = tones(fs1);
  for (const c of [LOOK.deck[3], LOOK.deck[4], SOLID_BACK.steps[1], SOLID_BACK.steps[2]]) assert.ok(se.has(c), 'solid room colour ' + c);
  assert.equal(fs1.clear, SOLID_BACK.steps[0], 'the clear colour of the solid tier is the room backdrop');
});

t('round 5: the anchor moves to the hero\'s place in the room (ports of the views)', () => {
  const A = roomAnchors();
  const p1 = PORTS.plan.find((p) => p.id === 'P1'), p2 = PORTS.plan.find((p) => p.id === 'P2'), s2 = PORTS.solid[0];
  assert.deepEqual(A.planArrive, [p1.x, p1.y - 3]); assert.deepEqual(A.planLeave, [p2.x, p2.y - 3]);
  const cam = solidCamera(s2.x - s2.z, (s2.x + s2.z) / 2 + s2.y);
  assert.deepEqual(A.solidArrive, [s2.x - s2.z - cam.x, (s2.x + s2.z) / 2 + s2.y - cam.y]);
  assert.deepEqual([HOPS[0].ax[1], HOPS[0].ay[1]], A.planArrive);
  assert.deepEqual([HOPS[1].ax[0], HOPS[1].ay[0]], A.planLeave);
  assert.deepEqual([HOPS[1].ax[1], HOPS[1].ay[1]], A.solidArrive);
  assert.deepEqual([HOPS[2].ax[0], HOPS[2].ay[0]], A.solidArrive);
  const d0 = createDescent({ from: 'side', to: 'plan' }), d1 = createDescent({ from: 'plan', to: 'solid' });
  assert.deepEqual(d0.frame(0).state.anchor, { x: 240, y: 176 }); assert.deepEqual(d0.frame(1).state.anchor, { x: A.planArrive[0], y: A.planArrive[1] });
  assert.deepEqual(d1.frame(0).state.anchor, { x: A.planLeave[0], y: A.planLeave[1] }); assert.deepEqual(d1.frame(1).state.anchor, { x: A.solidArrive[0], y: A.solidArrive[1] });
  // cfg.start puts the first frame where the hero stands in the room it leaves
  assert.deepEqual(createDescent({ from: 'plan', to: 'solid', start: [200, 120] }).frame(0).state.anchor, { x: 200, y: 120 });
  // the plan rig stands with its origin on the port (the plan camera is at y 1)
  const hb = d0.frame(1).state.hero.bbox;
  assert.equal(hb.x + hb.w / 2, p1.x); assert.ok(hb.y + hb.h >= p1.y - 1 && hb.y + hb.h <= p1.y, 'feet on the port: ' + (hb.y + hb.h));
});

t('round 5: a hop ends on the room outline at the room\'s place, then the detail is printed (no hard cut)', () => {
  assert.ok(Math.abs(PRINT - 20 / 180) < 1e-12);
  const worldOf = (f) => f.shapes.slice(f.state.layers.far + f.state.layers.motes, f.state.layers.far + f.state.layers.motes + f.state.layers.world);
  // hop 0: every wall block of the plan room is a rectangle at its room px (camera y 1), from before the print on
  const d0 = createDescent({ from: 'side', to: 'plan' });
  for (const u of [1, 1 - PRINT]) {
    const f = d0.frame(u), w = worldOf(f);
    if (u === 1) { assert.equal(f.camera.scale, 5); assert.equal(f.state.pitchDeg, 90); assert.equal(f.state.world, 'plan'); }
  }
  const end0 = worldOf(d0.frame(1));
  let found = 0;
  for (const r of PLAN.walls) {
    const x0 = Math.max(-6, r.x), x1 = Math.min(486, r.x + r.w), y0 = Math.max(-6, r.y - 1), y1 = Math.min(276, r.y + r.h - 1);
    if (end0.some((s) => s.type === 'rbox' && s.x === (x0 + x1) / 2 && s.y === (y0 + y1) / 2 && s.w === x1 - x0 && s.h === y1 - y0 && s.palette === LOOK.copper[1])) found++;   // round 6: the plan frame's darker copper (was copper[2])
  }
  assert.equal(found, PLAN.walls.length, `wall blocks at their room px: ${found} of ${PLAN.walls.length}`);
  // Round 6 (critic, descent 3): the wires have bevels. Each wall 4 px or taller has a 1 px lit far edge and a 1 px dark near edge.
  const tall = PLAN.walls.filter((r) => r.h >= 4 && r.y >= 0 && r.y + r.h <= 270 && r.x >= 0 && r.x + r.w <= 480);
  assert.ok(tall.length >= 10);
  for (const r of tall) {
    const edges = end0.filter((s) => s.h === 1 && s.w === r.w && s.x === r.x + r.w / 2 && s.y >= r.y - 2 && s.y <= r.y + r.h);
    assert.ok(edges.some((s) => s.palette === ROLES.frame.B1[1]) && edges.some((s) => s.palette === ROLES.trace.B1[0]), `bevel edges of the wire at ${r.x},${r.y}: ${JSON.stringify(edges.map((s) => [s.y, s.palette]))}`);
  }
  // the floor zones are at their room px too: the first row of the centre zone
  const cz = PLAN.zones.cen;
  // Round 6: the plan room draws its floor in #433c50 with one lit zone (#524a60) in the middle, not the round 5
  // centre rectangle in floorCen. The descent ends on that: floor step 2 as the ground, the lit zone in bands
  // centred on the centre zone, inside it.
  assert.equal(PLAN_LOOK.floor[4], ROLES.floor.B1[3]); assert.equal(PLAN_LOOK.floor[2], ROLES.floor.B1[2]);
  const lit = end0.filter((s) => s.palette === PLAN_LOOK.floor[4] && s.type === 'rbox' && s.w > 100);
  assert.ok(lit.length >= 4 && lit.every((s) => s.x === (cz[0] + cz[2]) / 2 && s.x - s.w / 2 >= cz[0] && s.x + s.w / 2 <= cz[2] && s.y >= cz[1] && s.y <= cz[3]), 'the lit zone of the floor');
  // the print: nothing of the detail before the last 20 ticks, all of it at the end, and a print line between
  const lampGlow = (f) => worldOf(f).filter((s) => s.emissive && s.palette === '#3fe0ff' && s.w < 100).length;   // (not the print line)
  assert.ok(worldOf(d0.frame(1 - PRINT / 2)).some((s) => s.emissive && s.palette === '#3fe0ff' && s.w > 300 && s.h <= 3), 'the print line');
  const before = d0.frame(1 - PRINT - 0.005), mid = d0.frame(1 - PRINT / 2), end = d0.frame(1);
  assert.equal(before.state.printQ, 0); assert.ok(Math.abs(mid.state.printQ - 0.5) < 1e-9); assert.equal(end.state.printQ, 1);
  assert.equal(lampGlow(before), 0, 'no lamps before the print');
  assert.ok(lampGlow(end) >= 8, 'the lamps of the room at the end: ' + lampGlow(end));
  assert.ok(lampGlow(mid) > 0 && lampGlow(mid) <= lampGlow(end));
  let prev = 0;
  for (let k = 0; k <= 20; k++) { const g = lampGlow(d0.frame(1 - PRINT + PRINT * k / 20)); assert.ok(g >= prev, `the print only adds (tick ${k}: ${g} lamps after ${prev})`); prev = g; }
  // hop 1: the cap of the stack and the hero's port are where the solid view draws them
  const d1 = createDescent({ from: 'plan', to: 'solid' }), f1 = d1.frame(1), w1 = worldOf(f1);
  assert.ok(Math.abs(f1.state.pitchDeg - 30) < 1e-9 && Math.abs(f1.state.yawDeg - 45) < 1e-9);
  const st = SOLID_ROOM.boxes.find((b) => b.id === 'stack'), capG = SOLID_STACK[SOLID_STACK.length - 1][2];
  const cx = st.x + st.w / 2, czz = st.z + st.d / 2, cam = solidCamera(PORTS.solid[0].x - PORTS.solid[0].z, (PORTS.solid[0].x + PORTS.solid[0].z) / 2 + PORTS.solid[0].y);
  const sx = cx - czz - cam.x, sy = (cx + czz) / 2 - st.h - cam.y;
  assert.ok(w1.some((s) => s.type === 'poly' && Math.abs(s.x - sx) <= 1 && Math.abs(s.y - sy) <= 1 && Math.abs(s.w - 2 * (st.w + 2 * capG)) <= 2 && Math.abs(s.h - (st.w + 2 * capG)) <= 2), `the cap of the stack at (${sx}, ${sy})`);
  assert.equal(d1.frame(1 - PRINT - 0.005).state.printQ, 0);
  const wires = (f) => worldOf(f).filter((s) => s.emissive && s.palette === '#3fe0ff').length;
  assert.equal(wires(d1.frame(1 - PRINT - 0.005)), 0); assert.ok(wires(f1) >= 8, 'signal wires at the end');
  // the lead-in and the stub do not print
  assert.equal(createDescent({ from: 'solid', to: 'lattice' }).frame(1).state.printQ, 0);
});

t('round 5: hair of cuticle scales, copper grains in three steps with dark boundaries', () => {
  const lead = createDescent({ from: 'side', to: 'plan', leadIn: true });
  const f = lead.frame(0), L = f.state.layers, world = f.shapes.slice(L.far + L.motes, L.far + L.motes + L.world);
  // the scales: polygons of six points in the two browns and the light brown, in rows (HAIR.row), over a dark ground
  const scales = world.filter((s) => s.type === 'poly' && s.pts.length === 12 && ROLES.hair.B1.slice(0, 3).includes(s.palette));
  assert.ok(scales.length >= 100, 'cuticle scales on the cut end: ' + scales.length);
  const by = {}; for (const s of scales) by[s.palette] = (by[s.palette] || 0) + 1;
  assert.ok(by[ROLES.hair.B1[1]] >= 20 && by[ROLES.hair.B1[2]] >= 20, 'two browns: ' + JSON.stringify(by));
  // the highlight band is at the upper left of the disc: the light brown scales lie left of and above the centre
  const hairC = { x: 240 + HAIR.x / 400, y: 176 - HAIR.r / 400 };
  const lit = scales.filter((s) => s.palette === ROLES.hair.B1[2]), mx = lit.reduce((a, s) => a + s.x, 0) / lit.length, my = lit.reduce((a, s) => a + s.y, 0) / lit.length;
  assert.ok(mx < hairC.x - 8 && my < hairC.y - 8, `highlight at the upper left: ${mx.toFixed(0)}, ${my.toFixed(0)} against ${hairC.x}, ${hairC.y}`);
  assert.ok(world.some((s) => s.palette === ROLES.hair.B1[3]), 'tan free edges in the highlight band');
  assert.ok(Math.floor((HAIR.r - HAIR.medulla) / HAIR.row) >= 6, 'rows of scales');
  // the grains of hop 0 while the camera tilts: three copper steps, on the dark copper of the pad (the boundaries)
  const d0 = createDescent({ from: 'side', to: 'plan' }), M = ROLES.metal.B1;
  for (const u of [0.4, 0.44, 0.48]) {
    const g = d0.frame(u), GL = g.state.layers, w = g.shapes.slice(GL.far + GL.motes, GL.far + GL.motes + GL.world);
    // a grain is a polygon that takes the key shadow: its ramp has the darker steps under its colour
    const grains = w.filter((s) => s.type === 'poly' && s.ramp && s.ramp[0] !== s.ramp[2] && M.includes(s.palette));
    const steps = new Set(grains.map((s) => s.palette));
    // (round 6: the grains are a tiling of bigger hexes and the ones at the frame edge are teal or dark, so 10 is the least)
    assert.ok(grains.length >= 10 && steps.size >= 3, `u=${u}: ${grains.length} grains in ${steps.size} copper steps`);
    for (const s of grains) assert.equal(s.mask, 'none', 'a grain has no ink outline: the boundary is the pad colour');
    assert.ok(w.some((s) => s.palette === M[0] && s.w * s.h > 20000), 'the dark copper ground of the pad');
    assert.ok(w.some((s) => ROLES.diel.B1.includes(s.palette) && s.type === 'poly' && s.ramp[0] !== s.ramp[2]), 'teal grains at the far edge of the field');
  }
});

t('round 5: the hero is the rig of the view, with the z steps of the rig (no outline round each part)', () => {
  const d0 = createDescent({ from: 'side', to: 'plan' });
  for (const [u, rigId] of [[0, HERO_RIGS.side], [0.9, HERO_RIGS.top]]) {
    const f = d0.frame(u), L = f.state.layers, h0 = L.far + L.motes + L.world, hero = f.shapes.slice(h0, h0 + L.hero).filter((s) => typeof s.id === 'string');
    // the facing each view starts in: the side rig looks right (1), the plan rig has facing 0 (views/plan.js)
    const facing = rigId === HERO_RIGS.top ? 0 : 1, a = createAnimator(loadBuiltinRig(rigId)); a.setFacing(facing);
    const rig = a.toShapes(a.pose(), { x: 0, y: 0 }, { biome: 'B1', squash: { x: 1, y: 1 }, zBase: 0, facing });
    assert.deepEqual(hero.map((s) => s.id), rig.map((s) => s.id), 'the parts of the rig, in its order');
    assert.deepEqual(hero.map((s) => s.z - h0), rig.map((s) => s.z), 'the z of the rig');
    assert.deepEqual(hero.map((s) => s.mask), rig.map((s) => s.mask));
    assert.deepEqual(hero.map((s) => [s.w, s.h]), rig.map((s) => [s.w, s.h]), 'no squash outside the swap');
  }
  // parts of one limb share a z, so the renderer draws one outline round the limb
  const f = d0.frame(0), z = (id) => f.shapes.find((s) => s.id === id).z;
  assert.equal(z('thighNear'), z('shinNear')); assert.equal(z('shinNear'), z('soleNear'));
  // the solid rig is the box rig of the solid view: every record on one z
  const fs = createDescent({ from: 'plan', to: 'solid' }).frame(0.95), LS = fs.state.layers, s0 = LS.far + LS.motes + LS.world;
  const h3 = fs.shapes.slice(s0, s0 + LS.hero);
  assert.ok(h3.length >= 40 && h3.every((s) => s.type === 'poly' && s.z === s0 && Number.isFinite(s.w) && Number.isFinite(s.h)), 'the box rig on one z');
  const ref = createHero3D().build(createAnimator(loadBuiltinRig(HERO_RIGS['3d'])).pose(), { x: fs.state.anchor.x, y: fs.state.anchor.y }, { facing: 0, zBase: 0 });
  assert.deepEqual(h3.map((s) => [s.id, s.x, s.y]), ref.map((s) => [s.id, s.x, s.y]), 'as the solid view draws it, feet on the anchor');
});

t('round 5: small text panels, nothing at the lower left, the ladder is dimmed under the card', () => {
  let worst = 0;
  for (const [name, d] of ROUTES) for (let i = 0; i <= 120; i++) {
    const f = d.frame(i / 120), B = f.hud.boxes;
    const fixed = B.filter((b) => b.kind === 'panel' && ['title', 'ruler', 'ladder'].includes(b.id));
    // Round 6 (new rule, critic descent 5): the title and the ruler panel are drawn only in the first and the last 40
    // ticks of a play; the rail keeps its reserved box (40 px wide, no panel record) on every frame.
    assert.equal(fixed.length, f.hud.panel ? 3 : 1);
    assert.equal(B.find((b) => b.id === 'ladder').w, 40, 'the rail is 40 px wide');
    if (!f.hud.panel) { assert.ok(!B.some((b) => b.id === 'title' || b.id === 'ruler')); continue; }
    const area = fixed.reduce((a, b) => a + b.w * b.h, 0) / (480 * 270);
    worst = Math.max(worst, area);
    assert.ok(area < 0.125, `${name} ${i}: the three panels cover ${(area * 100).toFixed(1)} % of the screen`);
    const title = B.find((b) => b.id === 'title');
    assert.equal(title.h, 18, 'the title panel is two lines'); assert.ok(title.w <= 200);
    assert.ok(!B.some((b) => b.id === 'title.2' || b.id === 'title.3' || b.id === 'you'), 'no third line and no panel for the carrier size');
    assert.ok(B.find((b) => b.id === 'ruler').h <= 16 && B.find((b) => b.id === 'ladder').w <= 50);
    // the hero arrives at the lower left of the solid room: the fixed panels keep out of that corner
    for (const b of fixed) assert.ok(!(b.x < 240 && b.y + b.h > 135), `${b.id} at the lower left`);
  }
  console.log('   fixed panels cover at most', (worst * 100).toFixed(1), '% of the screen (round 4: about 18 %)');
});

t('round 5: the play path reuses its buffers, and its frames are the snapshot frames', () => {
  const key = (s) => JSON.stringify([s.type, s.x, s.y, s.w, s.h, s.r, s.rot, s.pts ? Array.from(s.pts) : null, s.palette, s.ramp, s.step, s.normalMode, s.bevel, s.emissive, s.z, s.mask, s.height, s.id]);
  for (const [name, d] of ROUTES.slice(0, 3)) {
    const N = 90;
    for (let i = 0; i <= N; i++) {
      const a = d.play(i / N), b = d.frame(i / N);
      assert.equal(a.shapes.length, b.shapes.length, `${name} ${i}`);
      for (let k = 0; k < a.shapes.length; k++) if (key(a.shapes[k]) !== key(b.shapes[k])) assert.fail(`${name} ${i} shape ${k}: ${key(a.shapes[k])} is not ${key(b.shapes[k])}`);
      assert.deepEqual(JSON.parse(JSON.stringify(a.state)), JSON.parse(JSON.stringify(b.state)));
      assert.deepEqual(JSON.parse(JSON.stringify(a.hud)), JSON.parse(JSON.stringify(b.hud)));
      assert.equal(a.clear, b.clear); assert.equal(a.key, b.key);
    }
    // a second pass over the same times: the same frame object, the same array, the same records, and no new ones
    const before = d.poolStats(), f1 = d.play(0.3), arr = f1.shapes, r0 = arr[0], r9 = arr[9];
    for (let i = 0; i <= N; i++) d.play(i / N);
    const f2 = d.play(0.3);
    assert.ok(f2 === f1 && f2.shapes === arr && f2.shapes[0] === r0 && f2.shapes[9] === r9 && f2.state === f1.state && f2.hud === f1.hud && f2.lights === f1.lights, 'the frame, the array and the records are reused');
    assert.deepEqual(d.poolStats(), before, 'no new record in the second pass');
    assert.ok(before.records > 500);
    // a snapshot is not touched by later frames
    const snap = d.frame(0.3), sig = JSON.stringify(snap.shapes.map(key));
    d.play(0.7); d.frame(0.8);
    assert.equal(JSON.stringify(snap.shapes.map(key)), sig, 'a frame from frame(t) is a copy the caller can keep');
  }
  // descent.run draws from the pool
  const seen = [];
  const r = { paletteId: 'B1', begin: () => {}, end: () => {}, drawShape: (b) => seen.push(b), setPalette() {} };
  const h = descent.run(r, 'side', 'plan', { draw: false, leadIn: false });
  h.draw(); h.seek(0.5); h.draw();
  assert.ok(seen[0] === seen[1], 'the run hands the renderer the same array each frame');
});

// ------------------------------------------------------------------ round 6
const worldOf6 = (f) => f.shapes.slice(f.state.layers.far + f.state.layers.motes, f.state.layers.far + f.state.layers.motes + f.state.layers.world);

t('round 6: hop 2 is a look ahead: 6.25x down to the silicon surface, a held vista, and back to the solid room', () => {
  const hop = HOPS[2], S1 = TIERS.D.heroNm / 24;
  assert.ok(hop.look && hop.window && Math.abs(hop.s0 / hop.s1 - 6.25) < 1e-9);
  const d = createDescent({ from: 'solid', to: 'lattice', lookAhead: true, seed: 3 }), plain = createDescent({ from: 'solid', to: 'lattice', seed: 3 });
  assert.ok(d.lookAhead && !plain.lookAhead, 'a look ahead only when asked for');
  assert.ok(!createDescent({ from: 'lattice', to: 'solid', lookAhead: true }).lookAhead, 'never going up');
  assert.ok(!createDescent({ from: 'side', to: 'plan', lookAhead: true }).lookAhead, 'only a route that ends in the lattice');
  assert.ok(Math.abs(d.duration - plain.duration - (LOOK_HOLD_MS + LOOK_BACK_MS) / 1000) < 1e-9, 'the hold and the way back are added to the play');
  // the way down is the plain hop
  const tDown = d.timeOf(0, 1), down = d.frame(tDown);
  assert.ok(Math.abs(tDown - 3 / 5) < 1e-9);
  assert.equal(down.state.world, 'lattice'); assert.ok(Math.abs(down.camera.scale - S1) < 1e-12); assert.equal(down.state.look, 0);
  for (const u of [0, 0.3, 0.6, 0.9]) assert.ok(Math.abs(d.frame(d.timeOf(0, u)).camera.scale - plain.frame(u).camera.scale) < 1e-12);
  // the carrier is to scale in the vista: the 24 px rig is 1.6 nm
  assert.equal(down.state.hero.width, 24); assert.ok(Math.abs(down.state.hero.width * down.camera.scale - TIERS.D.heroNm) < 1e-9);
  // the hold: the camera stands still, the state says so, and the dimers flip (same count of shapes, other shapes)
  const h1 = d.frame(d.timeOfLook('hold', 0.1)), h2 = d.frame(d.timeOfLook('hold', 0.7));
  for (const h of [h1, h2]) { assert.equal(h.state.look, 1); assert.ok(Math.abs(h.camera.scale - S1) < 1e-12); assert.equal(h.state.world, 'lattice'); assert.deepEqual(h.state.anchor, down.state.anchor); }
  assert.ok(Math.abs(h1.state.hold - 0.1) < 1e-9 && Math.abs(h2.state.hold - 0.7) < 1e-9);
  assert.equal(h1.state.layers.world, h2.state.layers.world);
  assert.notEqual(JSON.stringify(worldOf6(h1)), JSON.stringify(worldOf6(h2)), 'the dimers flip while the vista is held');
  // the way back: the scale rises strictly and the play ends as it began, in the solid room
  let prev = S1;
  for (let i = 1; i <= 60; i++) { const f = d.frame(d.timeOfLook('back', i / 60)); assert.equal(f.state.look, 2); assert.ok(f.camera.scale > prev, 'back ' + i); prev = f.camera.scale; }
  const a = d.frame(0), z = d.frame(1);
  assert.equal(z.state.world, 'solid'); assert.equal(z.camera.scale, TIERS.C.nmPerPx); assert.equal(z.view, 'solid');
  assert.equal(JSON.stringify(z.shapes), JSON.stringify(a.shapes), 'the last frame is the first frame: the room the hero left');
  // every colour of the look ahead is a B1 colour, and no frame is over the shape budget
  const N = 300; let peak = 0;
  for (let i = 0; i <= N; i++) { const f = d.frame(i / N); peak = Math.max(peak, f.shapes.length); for (const sh of f.shapes) assert.ok(isInPalette('B1', sh.palette), `look ahead ${i}: ${sh.palette}`); }
  assert.ok(peak <= 8000, 'peak shapes ' + peak);
  console.log('   look ahead: peak shapes', peak);
  // descent.run looks ahead by default when it is sent to the lattice, and can be told not to
  const r = { paletteId: 'B1', begin() {}, end() {}, drawShape() {}, setPalette() {} };
  assert.ok(descent.run(r, 'solid', 'lattice', { draw: false }).descent.lookAhead);
  assert.ok(!descent.run(r, 'solid', 'lattice', { draw: false, lookAhead: false }).descent.lookAhead);
});

t('round 6: the lattice vista is the Si(100) surface from the lattice constant, with new detail at each size', () => {
  const a = SCALE.siCellNm;
  assert.ok(Math.abs(LATTICE.cell - a / Math.SQRT2) < 1e-12 && Math.abs(LATTICE.row - 2 * a / Math.SQRT2) < 1e-12 && Math.abs(LATTICE.step - a / 4) < 1e-12);
  assert.ok(Math.abs(LATTICE.cell - 0.384) < 0.001 && Math.abs(LATTICE.row - 0.768) < 0.001 && Math.abs(LATTICE.step - 0.136) < 0.001);
  const d = createDescent({ from: 'solid', to: 'lattice', seed: 3 }), F = ROLES.fin.B1, A = ROLES.atom.B1, T = ROLES.diel.B1;
  const count = (f) => { const w = worldOf6(f); return { terr: new Set(w.filter((s) => T.includes(s.palette)).map((s) => s.palette)).size, beads: w.filter((s) => (s.palette === F[1] || s.palette === F[2]) && s.w <= 12 && s.h <= 12).length, atoms: w.filter((s) => (s.palette === A[2] || s.palette === A[3]) && s.w <= 4 && s.h <= 4).length }; };
  // at the end: a row is 11.5 px and a dimer 5.8 px, so the terraces, the dimers and the atom pairs are all drawn
  const end = d.frame(1), ce = count(end);
  assert.ok(Math.abs(LATTICE.row / end.camera.scale - 11.52) < 0.01);
  assert.ok(ce.terr >= 2 && ce.beads >= 300 && ce.atoms >= 40, JSON.stringify(ce));
  // just after the swap a dimer is under 4.6 px: dimers, no atoms yet. Each size adds detail, none is lost.
  const mid = d.frame(HOPS[2].swap + 0.02), cm = count(mid);
  assert.ok(LATTICE.cell / mid.camera.scale >= 3 && LATTICE.cell / mid.camera.scale < 4.6, 'a dimer is ' + LATTICE.cell / mid.camera.scale + ' px');
  assert.ok(cm.beads >= 300 && cm.atoms === 0 && cm.terr >= 2, JSON.stringify(cm));
  // the light is the carrier's: lit dimers are nearer to the hero than the dim ones, on average by more than 40 px
  const w = worldOf6(end), hx = end.state.anchor.x, hy = end.state.anchor.y - 8;
  const mean = (col) => { const b = w.filter((s) => s.palette === col && s.w <= 12 && s.h <= 12); return b.reduce((q, s) => q + Math.hypot(s.x - hx, s.y - hy), 0) / b.length; };
  assert.ok(mean(F[1]) - mean(F[2]) > 40, `lit dimers at ${mean(F[2]).toFixed(0)} px, dim ones at ${mean(F[1]).toFixed(0)} px`);
  // before the swap the vista is inside the seat of the port: the window starts as the seat, 11 room px x sqrt(2)
  assert.ok(Math.abs(HOPS[2].seat - 11 * Math.SQRT2 * TIERS.C.nmPerPx) < 1e-12);
});

t('round 6: hop 1 opens the port ring (a circle that grows), not a rectangle', () => {
  const hop = HOPS[1], d = createDescent({ from: 'plan', to: 'solid', seed: 3 });
  assert.ok(Math.abs(hop.bore / TIERS.B.nmPerPx - 11) < 1e-9, 'the bore starts as the dark middle of the port, 11 room px');
  let prev = 0;
  for (let i = 0; i <= 100; i++) {
    const u = (hop.swap - 1e-6) * i / 100, f = d.frame(u), w = f.state.window, st = hopState(hop, u);
    assert.ok(Math.abs(w.r - boreRadius(hop, st)) < 1e-9 && Math.abs(w.x1 - w.r) < 1e-9 && Math.abs(w.y0 + w.r) < 1e-9, 'the window is the square round the bore');
    const px = w.r / f.camera.scale;
    assert.ok(px >= prev - 1e-9, `the bore only grows on the screen: ${px} after ${prev}`); prev = px;
  }
  assert.ok(prev > 276, 'the bore is past the corners of the screen at the swap: ' + prev);
  // half open: the ring is drawn (ink and the grey of the port ring) and the deck of the solid room is inside it
  let uh = hop.swap - WINDOW_OPEN; while (d.frame(uh).state.window.r / d.frame(uh).camera.scale < 60) uh += 0.002;
  const half = d.frame(uh), w = worldOf6(half), r = half.state.window.r / half.camera.scale, ax = half.state.anchor.x, ay = half.state.anchor.y;
  assert.ok(r > 14 && r < 240, 'bore radius ' + r);
  assert.ok(w.some((s) => ROLES.barrier.B1.includes(s.palette)), 'the port ring');
  const deck = w.filter((s) => s.palette === LOOK.deck[3]);   // the top of the deck of the solid room
  assert.ok(deck.length > 0, 'the deck is printed inside the ring');
  for (const s of deck) assert.ok(Math.abs(s.x - ax) <= r * 1.5 + s.w / 2 + 2 && Math.abs(s.y - ay) <= r * 1.5 + s.h / 2 + 2, `deck record outside the ring: ${s.x},${s.y}`);
});

t('round 6: one 40 px scale rail at the dim step, the text panel only in the first and last 40 ticks', () => {
  assert.equal(PANEL_TICKS, 40); assert.equal(HUD.ladder.w, 40);
  for (const [name, d] of [...ROUTES, ['look', createDescent({ from: 'solid', to: 'lattice', lookAhead: true, seed: 5 })]]) {
    const ticks = Math.round(d.duration * 60);
    for (let k = 0; k <= ticks; k++) {
      const f = d.frame(k / ticks), B = f.hud.boxes, want = k <= PANEL_TICKS || k >= ticks - PANEL_TICKS;
      assert.equal(f.hud.panel, want, `${name} tick ${k} of ${ticks}`);
      assert.equal(B.some((b) => b.id === 'title'), want); assert.equal(B.some((b) => b.id === 'ruler.bar'), want);
      const rail = B.filter((b) => b.id === 'ladder');
      assert.equal(rail.length, 1, 'one rail'); assert.equal(rail[0].w, 40); assert.equal(rail[0].x + rail[0].w, 476);
      if (k % 20) continue;
      // the rail is drawn in the dim step with one bright marker, and has no panel record
      const L = f.state.layers, h0 = L.far + L.motes + L.world + L.hero + L.near, hud = f.shapes.slice(h0, h0 + L.hud).filter((s) => s.x >= 436 && s.x <= 476 && s.y >= 32 && s.y <= 168);
      assert.ok(hud.length > 10 && !hud.some((s) => s.palette === SH.panel && s.w >= 30), `${name} ${k}: no rail panel`);
      const dim = hud.filter((s) => s.palette === SH.shellDark).length, bright = hud.filter((s) => s.palette === SH.visor || s.palette === SH.ui).length;
      assert.ok(dim >= hud.length * 0.8 && bright >= 1 && bright <= 4, `${name} ${k}: ${dim} dim and ${bright} bright of ${hud.length}`);
    }
  }
  // cfg.panel holds the panel on (true) or off (false) for a whole play
  assert.ok(createDescent({ from: 'side', to: 'plan', panel: true }).frame(0.5).hud.panel);
  assert.ok(!createDescent({ from: 'side', to: 'plan', panel: false }).frame(0).hud.panel);
});

// Sampled allocation of a block of pooled frames, garbage included, split by the module that allocated.
async function allocOf(d, N, passes) {
  const session = new inspector.Session(); session.connect();
  const post = (m, p) => new Promise((res, rej) => session.post(m, p, (e, r) => (e ? rej(e) : res(r))));
  await post('HeapProfiler.startSampling', { samplingInterval: 512, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  for (let p = 0; p < passes; p++) for (let i = 0; i <= N; i++) d.play(i / N);
  const { profile } = await post('HeapProfiler.stopSampling'); session.disconnect();
  let own = 0, other = 0;
  (function walk(nd) { if (/\/engine\/descent\//.test(nd.callFrame.url)) own += nd.selfSize; else other += nd.selfSize; nd.children.forEach(walk); })(profile.head);
  return { own: own / (passes * (N + 1)), other: other / (passes * (N + 1)) };
}
const ALLOC = [];
for (const [name, cfg, budget] of [['lead and hop 0', { from: 'side', to: 'plan', seed: 7, leadIn: true }, 90000], ['hop 1', { from: 'plan', to: 'solid', seed: 7 }, 30000], ['look ahead', { from: 'solid', to: 'lattice', seed: 7, lookAhead: true }, 45000]]) {
  const d = createDescent(cfg), N = Math.round(d.duration * 60);
  for (let p = 0; p < 12; p++) for (let i = 0; i <= N; i++) d.play(i / N);
  ALLOC.push({ name, d, N, budget, got: await allocOf(d, N, 4) });
}

t('round 6: a descent reuses every buffer: a second pass adds no record, box, point array, string or painter slot', () => {
  for (const { name, d, N } of ALLOC) {
    const before = d.poolStats(), first = d.play(0), shapes = first.shapes, rec0 = shapes[0], recs = [];
    for (let i = 0; i <= N; i++) { const f = d.play(i / N); assert.ok(f === first && f.shapes === shapes, 'one frame object and one shape list'); if (i % 30 === 0) recs.push(f.shapes[f.shapes.length - 1]); }
    assert.deepEqual(d.poolStats(), before, name + ': the pool did not grow in a pass over every tick');
    assert.ok(before.records > 900 && before.boxes > 10 && before.points > 100 && before.strings > 20, JSON.stringify(before));
    // the records are the same objects on the next pass
    assert.ok(d.play(0).shapes[0] === rec0);
    for (let i = 0, k = 0; i <= N; i += 30, k++) { const f = d.play(i / N); assert.ok(f.shapes[f.shapes.length - 1] === recs[k], name + ': the record of tick ' + i + ' is reused'); }
    const last = d.play(1);
    assert.equal(shapes.length, last.state.shapeCount, 'the list is as long as the frame');
  }
});

t('round 6: allocation of a pooled frame, garbage counted (a gross budget: numbers the engine boxes are in it)', () => {
  // Measured with the sampling heap profiler, 4 passes over every tick after 12 warm passes. What is left in the
  // descent's own code are numbers the engine boxes when a fraction goes through a call it did not inline. No
  // record, array, string or closure is made (the test before this one). The budgets are about 1.5 times the
  // measured values (60, 18 and 29 KB a frame); before the round 6 pooling the three were about 132, 100 and
  // (with the new vista) 221 KB a frame, the hero rig included.
  for (const { name, budget, got } of ALLOC) {
    console.log(`   ${name}: ${Math.round(got.own)} B a frame in descent/, ${Math.round(got.other)} B in other modules (the hero rig)`);
    assert.ok(got.own < budget, `${name}: ${Math.round(got.own)} B a frame, budget ${budget}`);
  }
});

console.log(`\n${n} descent tests passed`);
