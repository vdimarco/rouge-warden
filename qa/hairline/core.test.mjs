// Core tests. Run: node qa/hairline/core.test.mjs
import assert from 'node:assert/strict';
import { mulberry32, createRng, createLoop, createInput, createEvents, createCore, CONFIG, PALETTES, paletteFor, isInPalette, SHARED_SLOTS } from '../../public/hairline/engine/core/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('rng test vector seed 1', () => {
  const r = mulberry32(1);
  const got = [r(), r(), r()].map((x) => x.toFixed(10));
  assert.deepEqual(got, ['0.6270739406', '0.0027357212', '0.5274470400']);
});
t('rng same seed same stream, string seed', () => {
  const a = createRng('lot-7'), b = createRng('lot-7'), c = createRng('lot-8');
  const sa = [a.next(), a.next()], sb = [b.next(), b.next()];
  assert.deepEqual(sa, sb);
  assert.notEqual(c.next(), sa[0]);
});
t('rng int range and shuffle keep items', () => {
  const r = createRng(5);
  for (let i = 0; i < 500; i++) { const v = r.int(2, 4); assert.ok(v >= 2 && v <= 4); }
  assert.deepEqual(r.shuffle([1, 2, 3, 4, 5]).sort(), [1, 2, 3, 4, 5]);
});
t('events on/once/off/emit', () => {
  const e = createEvents(); const log = [];
  const f = (d) => log.push('f' + d);
  e.on('a', f); e.once('a', (d) => log.push('o' + d));
  e.emit('a', 1); e.emit('a', 2); e.off('a', f); e.emit('a', 3);
  assert.deepEqual(log, ['f1', 'o1', 'f2']);
});
t('loop: 60 Hz fixed step, alpha, clamp', () => {
  let steps = 0, alpha = -1;
  const loop = createLoop({ step: () => steps++, render: (a) => (alpha = a), now: () => 0, raf: () => 0, caf: () => {} });
  loop.tick(0);
  loop.tick(1000 / 60 * 2.5);
  assert.equal(steps, 2);
  assert.ok(Math.abs(alpha - 0.5) < 1e-9);
  steps = 0; loop.tick(1e6);        // huge stall is clamped to maxCatchUp
  assert.equal(steps, CONFIG.maxCatchUp);
});
t('loop: 144 Hz display runs the same sim speed', () => {
  let steps = 0;
  const loop = createLoop({ step: () => steps++, render: () => {}, now: () => 0, raf: () => 0, caf: () => {} });
  for (let i = 1; i <= 144; i++) loop.tick(i * (1000 / 144));
  assert.ok(Math.abs(steps - 60) <= 1, 'steps ' + steps);
});
t('loop: stepFixed', () => {
  let steps = 0;
  const loop = createLoop({ step: () => steps++, render: () => {} });
  loop.stepFixed(10);
  assert.equal(steps, 10); assert.equal(loop.ticks, 10);
});
t('input: 6 frame buffer', () => {
  const i = createInput();
  i.setKey('Space', true); i.poll();
  assert.ok(i.pressed('jump') && i.buffered('jump'));
  i.setKey('Space', false);
  for (let k = 0; k < 5; k++) i.poll();     // age 5, the 6th frame
  assert.ok(i.buffered('jump'));
  i.poll();                                 // age 6
  assert.ok(!i.buffered('jump'));
});
t('input: consume, axis, release, blur-safe', () => {
  const i = createInput();
  i.setKey('KeyD', true); i.setKey('ArrowLeft', true); i.poll();
  assert.equal(i.axis('left', 'right'), 0);
  i.setKey('ArrowLeft', false); i.poll();
  assert.equal(i.axis('left', 'right'), 1);
  i.setKey('Space', true); i.poll();
  assert.ok(i.consume('jump')); assert.ok(!i.buffered('jump'));
  i.setKey('Space', false); i.poll();
  assert.ok(i.released('jump'));
  assert.equal(i.setKey('KeyQ', true), false);
});
t('input: tap inside one tick still registers', () => {
  const i = createInput();
  i.setKey('KeyJ', true); i.setKey('KeyJ', false); i.poll();
  assert.ok(i.pressed('attack') && !i.down('attack'));
});
t('input: pad stub', () => {
  const i = createInput(); i.setPad(() => ({ jump: true })); i.poll();
  assert.ok(i.down('jump'));
});
t('config: palette sizes and ids', () => {
  assert.equal(PALETTES.SHARED.length, 16);
  assert.equal(SHARED_SLOTS.length, 16);
  assert.equal(PALETTES.HUB.length, 24);
  assert.equal(PALETTES.B1.length, 24);
  assert.equal(PALETTES.B2.length, 25);
  assert.equal(PALETTES.B3.length, 26);
  for (const id of Object.keys(PALETTES)) for (const h of PALETTES[id]) assert.match(h, /^#[0-9a-f]{6}$/);
  assert.equal(paletteFor('B1').length, 16 + 24);
  assert.ok(isInPalette('B2', '#7a52e0') && !isInPalette('B1', '#123456'));
});
t('core: createCore step polls input then emits tick', () => {
  const seen = [];
  const core = createCore({ seed: 3, step: (dt, tick, c) => seen.push([tick, c.input.pressed('jump')]) });
  core.input.setKey('Space', true);
  core.loop.stepFixed(2);
  assert.deepEqual(seen, [[0, true], [1, false]]);
});
console.log(n + ' tests passed');
