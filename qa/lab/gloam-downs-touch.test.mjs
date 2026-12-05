// Gloam Downs' touch plan in Node (public/lab/gloam-downs/touch.js, openspec/changes/gloam-downs-touch):
//   the six layouts and a sweep of phone sizes: Attack 80 px or more, the others 60 px or more, every pair 8 px or more apart, inside
//     the window, under the tools, right of the half-way line on an upright phone, and the stick's resting ring and the Use prompt on
//     no button;
//   the explorer: Jump alone, in Attack's place and size;
//   pickButton: the nearest drawn edge within the slop, nothing past it, and nothing past a drawn edge on the stick's half;
//   stickMove: the dead size, full tilt and the knob held to the ring.
// Run: node qa/lab/gloam-downs-touch.test.mjs
import assert from 'node:assert/strict';
import * as TOUCH from '../../public/lab/gloam-downs/touch.js';
const { touchLayout, touchKind, pickButton, stickMove, usePlace, TOUCH_ORDER, SLOP, STICK, GEAR_CLEAR } = TOUCH;

let n = 0;
const pass = (name, data) => { n++; console.log('PASS ' + name + (data ? ' ' + JSON.stringify(data) : '')); };
const NAMES = ['attack', ...TOUCH_ORDER];
const box = b => ({ x: b.x - b.d / 2, y: b.y - b.d / 2, w: b.d, h: b.d });
const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function faults(w, h) {
  const L = touchLayout(w, h, { run: true }), out = [];
  for (const k of NAMES) if (!L.buttons[k]) out.push(`no ${k}`);
  const bs = Object.entries(L.buttons);
  if (L.buttons.attack && L.buttons.attack.d < 80) out.push(`Attack ${L.buttons.attack.d}`);
  for (const [k, b] of bs) {
    if (k !== 'attack' && b.d < 60) out.push(`${k} ${b.d}`);
    const r = box(b);
    if (r.x < 0 || r.y < 0 || r.x + r.w > w + 1e-6 || r.y + r.h > h + 1e-6) out.push(`${k} outside`);
    if (r.y < 112 - 1e-6) out.push(`${k} under the tools (${r.y.toFixed(0)})`);
    if (L.kind === 'portrait' && r.x < w / 2) out.push(`${k} past the half-way line`);
    const s = L.stick, sr = { x: s.x - s.d / 2, y: s.y - s.d / 2, w: s.d, h: s.d };
    if (over(r, sr)) out.push(`${k} on the stick`);
  }
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    const [p, a] = bs[i], [q, b] = bs[j], g = Math.hypot(a.x - b.x, a.y - b.y) - a.d / 2 - b.d / 2;
    if (g < 8 - 1e-6) out.push(`${p}-${q} ${g.toFixed(1)} apart`);
  }
  // the Use prompt, as wide as it can be (its maxW) and 48 px tall, on no button and not on the stick
  const u = usePlace(L, w, h), uw = Math.min(u.maxW, 220), ur = u.centre ? { x: u.left - uw / 2, y: h - u.bottom - 48, w: uw, h: 48 } : { x: w - u.right - uw, y: h - u.bottom - 48, w: uw, h: 48 };
  for (const [k, b] of bs) if (over(ur, box(b))) out.push(`Use on ${k}`);
  const s = L.stick;
  if (over(ur, { x: s.x - s.d / 2, y: s.y - s.d / 2, w: s.d, h: s.d })) out.push('Use on the stick');
  return { L, out };
}

{ // the six layouts
  const rows = {};
  for (const [w, h, kind] of [[320, 640, 'portrait'], [390, 844, 'portrait'], [360, 640, 'portrait'], [844, 390, 'landscape'], [800, 600, 'tablet'], [1280, 720, 'tablet']]) {
    const { L, out } = faults(w, h);
    assert.equal(L.kind, kind, `${w}x${h}`);
    assert.deepEqual(out, [], `${w}x${h}: ${out.join('; ')}`);
    rows[`${w}x${h}`] = { a: L.a, s: L.s, top: Math.round(L.top) };
  }
  pass('the six layouts: Attack 80 px or more, the others 60 or more, 8 px apart, inside, under the tools, right of the half-way line upright, the Use prompt and the stick on no button', rows);
}

{ // a sweep of phones and small tablets, both ways up
  let count = 0;
  for (let w = 320; w <= 440; w += 10) for (let h = 568; h <= 960; h += 24) {
    for (const [a, b] of [[w, h], [h, w]]) {
      const { out } = faults(a, b);
      assert.deepEqual(out, [], `${a}x${b}: ${out.join('; ')}`);
      count++;
    }
  }
  pass('every phone size from 320x568 to 440x960, upright and on its side, keeps the same rules', { sizes: count });
}

{ // the easiest slots for the buttons pressed most: Roll and Jump next to Attack
  for (const [w, h] of [[390, 844], [844, 390], [800, 600]]) {
    const L = touchLayout(w, h, { run: true }), A = L.buttons.attack;
    const ring = k => Math.hypot(L.buttons[k].x - A.x, L.buttons[k].y - A.y);
    const inner = A.d / 2 + L.gap + L.s / 2;
    assert(Math.abs(ring('roll') - inner) < 1 && Math.abs(ring('jump') - inner) < 1, `${w}x${h}: Roll and Jump on the first ring`);
    assert(L.buttons.roll.x < A.x - 1 && Math.abs(L.buttons.roll.y - A.y) < 1, `${w}x${h}: Roll left of Attack`);
    assert(L.buttons.jump.y < A.y - 1 && Math.abs(L.buttons.jump.x - A.x) < 1, `${w}x${h}: Jump above Attack`);
    for (const k of ['ab1', 'ab2', 'heal', 'off']) assert(ring(k) > inner + 1, `${w}x${h}: ${k} further out`);
  }
  pass('Roll sits left of Attack and Jump above it, on the first ring; the abilities, Heal and the off-hand further out');
}

{ // Heal, the button pressed in a pinch, gets the nearest slot after Roll and Jump, within 250 px of the bottom-right corner
  const rows = {};
  for (const [w, h] of [[320, 640], [390, 844], [360, 640], [844, 390], [800, 600], [1280, 720]]) {
    const L = touchLayout(w, h, { run: true }), reach = k => Math.hypot(w - L.buttons[k].x, h - L.buttons[k].y);
    const far = TOUCH_ORDER.filter(k => !['roll', 'jump'].includes(k)).map(reach);
    assert(reach('heal') <= Math.min(...far) + 0.5, `${w}x${h}: Heal is the nearest after Roll and Jump`);
    assert(reach('heal') <= 250, `${w}x${h}: Heal ${reach('heal').toFixed(0)} px from the corner`);
    rows[`${w}x${h}`] = Math.round(reach('heal'));
  }
  pass('Heal is the nearest button after Roll and Jump, 250 px or less from the bottom-right corner', rows);
}

{ // on a tablet the stick rests over the gear row (gear.css: the bottom-left corner, 14 px up and 40 px tall, from 760x560)
  for (const [w, h] of [[800, 600], [1280, 720], [1024, 768]]) {
    const L = touchLayout(w, h, { run: true }), bottom = h - (L.stick.y + L.stick.d / 2);
    assert(bottom >= 14 + 40 + 8, `${w}x${h}: the stick's ring ${bottom.toFixed(0)} px from the bottom`);
    assert(L.stick.y - L.stick.d / 2 > h * 0.4, `${w}x${h}: the stick still low on the screen`);
  }
  assert(GEAR_CLEAR >= 30);
  pass('on a tablet the stick rests 8 px or more over the gear row');
}

{ // the explorer
  for (const [w, h] of [[390, 844], [844, 390], [320, 640]]) {
    const L = touchLayout(w, h, { run: false }), R = touchLayout(w, h, { run: true });
    assert.deepEqual(Object.keys(L.buttons), ['jump']);
    assert.deepEqual(L.buttons.jump, R.buttons.attack, `${w}x${h}: Jump in Attack's place`);
  }
  pass('the explorer: Jump alone, in Attack\'s place and size');
}

{ // kinds
  assert.equal(touchKind(390, 844), 'portrait');
  assert.equal(touchKind(844, 390), 'landscape');
  assert.equal(touchKind(932, 430), 'landscape');
  assert.equal(touchKind(800, 600), 'tablet');
  assert.equal(touchKind(1280, 720), 'tablet');
  pass('the kinds of window: upright, a phone on its side (500 px tall or less) and a tablet');
}

{ // pickButton
  const B = [{ name: 'attack', x: 300, y: 700, d: 90 }, { name: 'roll', x: 212, y: 700, d: 66 }];
  assert.equal(pickButton(300, 700, B), 'attack', 'the centre');
  assert.equal(pickButton(300 + 45 + 10, 700, B), 'attack', '10 px off the edge');
  assert.equal(pickButton(300 + 45 + SLOP + 1, 700, B), null, 'past the slop');
  // between the two (an 11 px gap): the nearer edge wins
  assert.equal(pickButton(212 + 33 + 3, 700, B), 'roll');
  assert.equal(pickButton(212 + 33 + 8, 700, B), 'attack');
  // left of the half-way line, only a touch on the drawn button counts
  assert.equal(pickButton(212 - 33 - 4, 700, B, { minX: 195 }), null, 'past the edge, on the stick\'s half');
  assert.equal(pickButton(212 - 30, 700, B, { minX: 195 }), 'roll', 'on the drawn button, on the stick\'s half');
  assert.equal(pickButton(212 - 33 - 4, 700, B), 'roll', 'no half-way line given');
  assert.equal(pickButton(50, 50, B), null);
  assert.equal(pickButton(10, 10, []), null);
  pass('pickButton: the nearest drawn edge within the slop, nothing past it, and nothing past an edge on the stick\'s half', { slop: SLOP });
}

{ // stickMove
  assert.deepEqual(stickMove(0, 0), { mx: 0, mz: 0, kx: 0, ky: 0 });
  const d = stickMove(STICK.dead, 0);
  assert.equal(d.mx, 0, 'the dead size moves nothing');
  const f = stickMove(0, -STICK.full);
  assert(Math.abs(f.mz - 1) < 1e-9 && Math.abs(f.mx) < 1e-9, 'full tilt up walks forward at full');
  const half = stickMove((STICK.dead + STICK.full) / 2, 0);
  assert(Math.abs(half.mx - 0.5) < 1e-9, 'half way between dead and full: half');
  const far = stickMove(300, 400);
  assert(Math.abs(Math.hypot(far.kx, far.ky) - STICK.travel) < 1e-9 && Math.abs(Math.hypot(far.mx, far.mz) - 1) < 1e-9, 'the knob held to the ring, the tilt at most 1');
  pass('stickMove: a dead size of 6 px, full at 52 px, the knob held to 44 px');
}

{ /* the calm camera (openspec/changes/gloam-downs-calm-camera). C7: on an upright phone a first touch on the left half holds the stick
     only below 0.45 of the height; above that it looks. Landscape and wide windows keep the whole left half for the stick */
  const { stickTakes, touchYaw } = TOUCH;
  assert.equal(typeof stickTakes, 'function', 'touch.js stickTakes');
  for (const [w, h] of [[390, 844], [320, 640], [360, 640]]) {
    assert(!stickTakes(0.25 * w, 0.3 * h, w, h), `${w}x${h}: a touch high on the left looks`);
    assert(stickTakes(0.25 * w, 0.8 * h, w, h), `${w}x${h}: a touch low on the left holds the stick`);
    assert(!stickTakes(0.75 * w, 0.8 * h, w, h), `${w}x${h}: the right half never holds the stick`);
  }
  for (const [w, h] of [[844, 390], [800, 600], [1280, 720]]) assert(stickTakes(0.25 * w, 0.2 * h, w, h), `${w}x${h}: the whole left half holds the stick`);
  /* C6: a swipe across the look band (half the width) turns about 120° or more on any window; on a wide one as before (0.009 rad/px) */
  const out = {};
  for (const w of [320, 360, 390, 844, 1280]) {
    const k = touchYaw(w), turn = k * w / 2 * 180 / Math.PI;
    assert(turn >= 118 && k >= 0.009 - 1e-12, `${w} px: a half-width swipe turns ${turn.toFixed(0)}°`);
    out[w] = Math.round(turn);
  }
  assert(Math.abs(touchYaw(1280) - 0.009) < 1e-12 && Math.abs(touchYaw(844) - 0.009) < 1e-12, 'a wide window keeps 0.009 rad per px');
  pass('C6 and C7: the upper left of an upright phone looks; a half-width swipe turns 120° or more', { turn: out });
}

console.log(`${n} checks passed`);
