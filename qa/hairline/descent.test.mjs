// Descent tests. Run: node qa/hairline/descent.test.mjs
// Checks: log-scale zoom, hero size, ruler numbers against SCALE.md, determinism, palette, API.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createDescent, descent, HOPS, SCALE, TIERS, derived, niceBar, fmtLength, fmtCount } from '../../public/hairline/engine/descent/index.js';
import { hopState, hopsFor, decadesOf } from '../../public/hairline/engine/descent/hops.js';
import { LADDER, cardText, cardShapes } from '../../public/hairline/engine/descent/hud.js';
import { textShapes, textWidth } from '../../public/hairline/engine/descent/font.js';
import { DESCENT_TICKS, descentPlan, hopIdFor, createDescentPlayer } from '../../public/hairline/engine/views/transitions.js';
import { PORTS, CACHES } from '../../public/hairline/engine/views/common.js';
import { ROLES, rolesHexes, SH } from '../../public/hairline/engine/descent/colors.js';
import { paletteFor, isInPalette } from '../../public/hairline/engine/core/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const SCALE_MD = fs.readFileSync(new URL('../../games/hairline/docs/SCALE.md', import.meta.url), 'utf8');
const ALL = createDescent({ from: 'side', to: 'lattice', seed: 7 });

t('three hops cover side to lattice; zoom is 3 to 4 decades', () => {
  assert.equal(ALL.hops.length, 3);
  const dec = ALL.hops.reduce((a, h) => a + decadesOf(h), 0);
  assert.ok(dec >= 3 && dec <= 4, 'decades ' + dec);        // 100 nm/px to 0.05 nm/px = 3.3 decades (2000x)
  assert.ok(Math.abs(dec - Math.log10(100 / 0.05)) < 1e-9);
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
  assert.ok(ALL.frame(0).camera.scale === 100 && Math.abs(ALL.frame(1).camera.scale - 0.05) < 1e-9);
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
    const a = hopState(HOPS[i], 1), b = hopState(HOPS[i + 1], 0);
    assert.ok(Math.abs(a.s - b.s) / a.s < 1e-9, 's hop ' + i);
    assert.equal(a.pal, b.pal);
    assert.ok(Math.abs(a.pitch - b.pitch) < 1e-9); assert.ok(Math.abs(a.yaw - b.yaw) < 1e-9);
    assert.ok(Math.abs(a.ay - b.ay) < 1e-9);
    assert.ok(Math.abs(a.heroW - b.heroW) < 1e-9);
  }
});

t('hop ends match the SCALE.md tier table', () => {
  const rows = SCALE_MD.split('\n').filter((l) => /^\| [ABCD]( \(stub\))? \|/.test(l));
  assert.equal(rows.length, 4);
  const want = { A: '100 nm', B: '5 nm', C: '0.4167 nm', D: '0.05 nm' };
  for (const r of rows) assert.ok(r.includes('| ' + want[r[2]]), r);
  assert.equal(HOPS[0].s0, 100); assert.equal(HOPS[0].s1, 5);
  assert.ok(Math.abs(HOPS[1].s1 - 200 / 480) < 1e-12); assert.equal(HOPS[2].s1, 0.05);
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
    assert.equal(bb.x + bb.w / 2, 240, 'hero centred in x');
    assert.ok(bb.h >= 17 && bb.h <= 42, 'hero height ' + bb.h);
    widths.add(w);
  }
  assert.deepEqual([...widths].sort(), [20, 24]);
  // inside hop 0 the hero is 20 px at every zoom level
  const d0 = createDescent({ from: 'side', to: 'plan' });
  for (let i = 0; i <= 50; i++) assert.equal(d0.frame(i / 50).state.hero.width, 20);
  // two zoom levels with the same pitch give the same hero shapes (zoom does not scale the hero)
  const a = d0.frame(0.0), b = d0.frame(0.2);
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
  // after the flash of each hop the hero is the rig of the new view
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
    // z is unique and rising
    for (let k = 1; k < f.shapes.length; k++) assert.ok(f.shapes[k].z > f.shapes[k - 1].z);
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
  // wire grid appears after the first flash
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
  assert.ok(steps >= 175 && steps <= 185, 'about 3 s per hop: ' + steps);
  // fake renderer
  const log = [];
  const r = { begin: (fr) => log.push('begin:' + fr.palette), drawShape: (b) => log.push('shapes:' + (b.length > 0)), end: () => log.push('end'), setPalette: () => {} };
  const h2 = descent.run(r, 'side', 'solid', { seed: 3 });
  assert.deepEqual(log.slice(0, 3), ['begin:B1', 'shapes:true', 'end']);
  assert.equal(h2.descent.duration, 6);
  // skip
  h2.skip(); assert.ok(h2.finished && h2.t === 1);
  assert.equal(log[log.length - 3].startsWith('begin:B3'), true);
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

t('tier card: shown after the flash, names the tier you arrive in, also in reverse', () => {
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
  assert.equal(extra(hop.flash - 0.1), 0, 'no card before the flash');
  assert.equal(extra(hop.flash + 0.15), nCard, 'card after the flash');
  assert.equal(extra(hop.flash + 0.4), 0, 'card goes away');
  // Reverse: play time runs from u = 1 to 0, so "after the flash" is u below the flash.
  const up = createDescent({ from: 'plan', to: 'side', seed: 2 }), upNo = createDescent({ from: 'plan', to: 'side', seed: 2, card: false });
  const tOf = (u) => 1 - u;
  assert.equal(up.frame(tOf(hop.flash - 0.15)).shapes.length - upNo.frame(tOf(hop.flash - 0.15)).shapes.length, cardShapes(hop, true).length);
  assert.equal(up.frame(tOf(hop.flash + 0.15)).shapes.length - upNo.frame(tOf(hop.flash + 0.15)).shapes.length, 0);
});

t('descent plan: first time 3 s, later under 1 s, going up is the quick reverse', () => {
  assert.equal(hopIdFor('side', 'plan'), 'side-plan'); assert.equal(hopIdFor('plan', 'side'), 'side-plan');
  assert.equal(hopIdFor('side', 'solid'), null); assert.equal(descentPlan('side', 'side'), null);
  const first = descentPlan('side', 'plan', {});
  assert.deepEqual(first, { hop: 'side-plan', reverse: false, kind: 'full', ticks: 180, skipAfter: 30 });
  assert.equal(first.ticks / 60, 3); assert.equal(first.skipAfter / 60, 0.5);
  const again = descentPlan('side', 'plan', { 'side-plan': true });
  assert.equal(again.kind, 'short'); assert.ok(again.ticks / 60 < 1);
  const up = descentPlan('plan', 'side', {});
  assert.ok(up.reverse && up.kind === 'up' && up.ticks / 60 < 1 && up.ticks <= again.ticks);
  assert.equal(descentPlan('plan', 'solid', { 'side-plan': true }).kind, 'full', 'each hop has its own first time');
  assert.deepEqual(DESCENT_TICKS, { full: 180, short: 48, up: 36, skipAfter: 30 });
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
  // No key: exactly 180 ticks. The time is k / 180 with no drift.
  P.start('side', 'plan', { seed: 4, seen: {}, onDone: (i) => done.push(i) });
  for (let k = 1; k < 180; k++) { assert.equal(P.tick(false), false); assert.equal(P.state().t, k / 180); }
  assert.equal(P.tick(false), true);
  assert.equal(done[1].skipped, false);
  // Seen before: 48 ticks, and a key cannot cut it shorter. Going up: 36 ticks.
  P.start('side', 'plan', { seen: { 'side-plan': true }, onDone: (i) => done.push(i) });
  let n1 = 0; while (P.active) { P.tick(true); n1++; }
  P.start('plan', 'side', { seen: {}, onDone: (i) => done.push(i) });
  let n2 = 0; while (P.active) { P.tick(false); n2++; }
  assert.deepEqual([n1, n2], [48, 36]);
  assert.ok(done[3].reverse);
  // Same tick, same frame: two players give the same shapes.
  const a = createDescentPlayer(fakeRenderer(), null), b = createDescentPlayer(fakeRenderer(), null);
  a.start('plan', 'solid', { seed: 9 }); b.start('plan', 'solid', { seed: 9 });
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
  assert.deepEqual(CACHES.side.map((c) => c.ability), ['shrink_1']); assert.deepEqual(CACHES.plan.map((c) => c.ability), ['shrink_2']);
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

console.log(`\n${n} descent tests passed`);
