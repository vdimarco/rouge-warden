// Core tests. Run: node qa/hairline/core.test.mjs
import assert from 'node:assert/strict';
import { mulberry32, createRng, createLoop, createInput, createEvents, createCore, createSave, cleanSave, emptySave, SAVE_KEY, CONFIG, PALETTES, paletteFor, isInPalette, SHARED_SLOTS } from '../../public/hairline/engine/core/index.js';
import { createQualityLadder } from '../../public/hairline/engine/light/quality.js';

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
  // Round 4: two grey-violets for the plan floor (26). Round 6: the lit plan floor #524a60 and the warm floor under
  // the plan hero #62504f, so B1 has 28. The other biomes keep the ART_DIRECTION limit of 24 to 26.
  assert.equal(PALETTES.B1.length, 28);
  assert.equal(PALETTES.B2.length, 25);
  assert.equal(PALETTES.B3.length, 26);
  for (const id of Object.keys(PALETTES)) for (const h of PALETTES[id]) assert.match(h, /^#[0-9a-f]{6}$/);
  assert.equal(paletteFor('B1').length, 16 + 28);
  for (const id of ['HUB', 'B2', 'B3']) assert.ok(PALETTES[id].length >= 24 && PALETTES[id].length <= 26, id + ' has 24 to 26 colours');
  assert.ok(PALETTES.B1.length >= 24 && PALETTES.B1.length <= 28, 'B1 has 24 to 28 colours');
  for (const h of ['#524a60', '#62504f']) assert.equal(paletteFor('B1').filter((c) => c === h).length, 1, h + ' is listed once');
  assert.ok(isInPalette('B1', '#433c50') && isInPalette('B1', '#2b2536') && isInPalette('B1', '#524a60') && isInPalette('B1', '#62504f'));
  assert.ok(isInPalette('B2', '#7a52e0') && !isInPalette('B1', '#123456'));
});
t('core: createCore step polls input then emits tick', () => {
  const seen = [];
  const core = createCore({ seed: 3, step: (dt, tick, c) => seen.push([tick, c.input.pressed('jump')]) });
  core.input.setKey('Space', true);
  core.loop.stepFixed(2);
  assert.deepEqual(seen, [[0, true], [1, false]]);
});

// E8: reseed gives the stream of a fresh generator, in place.
t('rng: reseed equals a fresh generator with that seed', () => {
  const a = createRng(1);
  const held = a.next;                        // a holder of the old function must see the new stream too
  for (let i = 0; i < 17; i++) a.next();
  assert.equal(a.reseed(5), a);
  const b = createRng(5);
  assert.equal(a.seed, b.seed);
  assert.deepEqual([held(), a.float(), a.int(0, 99), a.range(2, 3), a.chance(0.5)], [b.next(), b.float(), b.int(0, 99), b.range(2, 3), b.chance(0.5)]);
  assert.equal(a.fork().next(), b.fork().next());
  a.reseed('lot-7');
  assert.equal(a.next(), createRng('lot-7').next());
});

// E1: the ladder is fed the CPU work time. A fake display: 16.7 ms between frames, 2 ms of work per frame.
function fakeDisplay({ intervalMs, workMs, frames, feed }) {
  let clock = 0;
  const ladder = createQualityLadder({ level: 'high' });
  const seen = [];
  const loop = createLoop({
    now: () => clock, raf: () => 0, caf: () => {},
    step: () => { clock += workMs * 0.25; },             // sim work
    render: () => { clock += workMs * 0.75; },           // draw work
    frameEnd: (work, dt) => { seen.push(work); ladder.push(feed === 'interval' ? dt * 1000 : work, dt); },
  });
  let t = 0;
  loop.tick(t);
  for (let i = 0; i < frames; i++) { t += intervalMs; clock = t; loop.tick(t); }
  return { ladder, seen, loop };
}
t('loop: frameEnd gets the work time, and 2 ms of work at 60 Hz stays on High', () => {
  const r = fakeDisplay({ intervalMs: 1000 / 60, workMs: 2, frames: 1200, feed: 'work' });   // 20 s
  assert.equal(r.ladder.level, 'high');
  assert.ok(r.seen.length > 1000);
  for (const w of r.seen.slice(5)) assert.ok(w >= 1.4 && w <= 2.6, 'work ms ' + w);   // 1 step plus 1 render, about 2 ms
  assert.ok(Math.abs(r.loop.workMs - 2) < 0.6);
});
t('loop: the old feed (frame interval) would fall to Low on the same display', () => {
  const r = fakeDisplay({ intervalMs: 1000 / 60, workMs: 2, frames: 1200, feed: 'interval' });
  assert.equal(r.ladder.level, 'low');
});
t('loop: slow work (14 ms) still drops a level', () => {
  const r = fakeDisplay({ intervalMs: 1000 / 60, workMs: 14, frames: 200, feed: 'work' });   // 3.3 s
  assert.equal(r.ladder.level, 'medium');
});
t('core: frameEnd is passed through createCore', () => {
  const got = [];
  const core = createCore({ loop: { now: () => 0, raf: () => 0, caf: () => {} }, frameEnd: (w, dt, c) => got.push([w, dt, c === core]) });
  core.loop.tick(0); core.loop.tick(20);
  assert.deepEqual(got[1], [0, 0.02, true]);
});
t('loop: stop pauses, start resumes with no catch-up', () => {
  let clock = 0, steps = 0; const q = [];
  const loop = createLoop({ now: () => clock, raf: (fn) => { q.push(fn); return q.length; }, caf: () => { q.length = 0; }, step: () => steps++, render: () => {} });
  const pump = (ms) => { clock += ms; const fn = q.shift(); if (fn) fn(clock); };
  loop.start(); pump(1000 / 60 + 0.01); pump(1000 / 60);
  assert.equal(steps, 2);
  loop.stop();
  pump(5000);
  assert.equal(steps, 2, 'no step while stopped');
  assert.equal(loop.running, false);
  clock += 60000;                                        // a long time lost
  loop.start(); pump(1000 / 60);
  assert.equal(steps, 3, 'one step, not a burst');
});

// E3: a paused input lets go of everything and ignores presses.
t('input: setEnabled(false) releases all and ignores presses', () => {
  const i = createInput();
  i.setKey('KeyD', true); i.poll();
  assert.ok(i.down('right'));
  i.setEnabled(false); i.poll();
  assert.ok(!i.down('right') && i.released('right') && !i.enabled);
  i.setKey('Space', true); i.setAction('interact', true); i.poll();
  assert.ok(!i.down('jump') && !i.pressed('interact') && !i.anyPressed());
  i.setKey('Space', false);
  i.setEnabled(true);
  i.setKey('Space', true); i.poll();
  assert.ok(i.pressed('jump') && i.anyPressed());
  i.poll();
  assert.ok(!i.anyPressed());
});

// Save: hairline.save.v1.
t('save: empty, round trip, broken data', () => {
  assert.equal(SAVE_KEY, 'hairline.save.v1');
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  const a = createSave({ storage });
  assert.deepEqual(a.data, emptySave());
  assert.deepEqual(a.data.abilities, { shrink_1: false, shrink_2: false });
  a.data.abilities.shrink_1 = true; a.data.hops['side-plan'] = true; a.data.ports.P1 = true;
  assert.equal(a.write(), true);
  assert.ok(mem.has('hairline.save.v1'));
  const b = createSave({ storage });
  assert.deepEqual(b.data, { v: 1, abilities: { shrink_1: true, shrink_2: false }, hops: { 'side-plan': true }, ports: { P1: true } });
  const ref = b.data; b.reset();
  assert.equal(b.data, ref); assert.deepEqual(b.data, emptySave());
  assert.deepEqual(createSave({ storage }).data, emptySave(), 'reset reached the storage');
  mem.set('hairline.save.v1', '{not json');
  assert.deepEqual(createSave({ storage }).data, emptySave());
  assert.deepEqual(cleanSave({ abilities: { shrink_1: 1, shrink_2: true, fly: true }, hops: { 'a b': true, ok: true, no: 'yes' }, ports: 7 }),
    { v: 1, abilities: { shrink_1: false, shrink_2: true }, hops: { ok: true }, ports: {} });
  const m = createSave();                                // no storage: memory only
  assert.equal(m.write(), false);
  const bad = createSave({ storage: { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); } } });
  assert.deepEqual(bad.data, emptySave()); assert.equal(bad.write(), false);
});
console.log(n + ' tests passed');
