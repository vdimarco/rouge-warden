// P3B hit feel: numbers, flash, hit-stop requests, the number cap and the merge rule, the shake on
// ultimate hits, and no garbage collection in 20000 frames of hits plus world UI.
// node qa/hollow-crown/hitfeel.test.mjs
import { PerformanceObserver } from 'node:perf_hooks';
import { createHitFeel, FLASH, NUM_MAX, STOP_S, STOP_BIG, COLORS } from '../../public/hollow-crown/game/view/hitfeel.js';
import { buildWorldUI } from '../../public/hollow-crown/engine/render/worldui.js';
import { createFx } from '../../public/hollow-crown/game/fx/index.js';

let pass = 0, fail = 0;
const check = (name, fn) => {
  try { const r = fn(); if (r === false) throw new Error('false'); console.log('ok  ', name); pass++; }
  catch (e) { console.log('FAIL', name, '\n    ', e.message); fail++; }
};
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: ${a} !== ${b}`); };
const ok = (c, m) => { if (!c) throw new Error(m); };

const N = 64;
const pos = new Float32Array(N * 3);
for (let i = 0; i < N; i++) { pos[i * 3] = i; pos[i * 3 + 1] = 2; pos[i * 3 + 2] = 10; }
const posOf = (i, g, out) => { out[0] = pos[i * 3]; out[1] = pos[i * 3 + 1]; out[2] = pos[i * 3 + 2]; return true; };
const hit = (src, tgt, amount, o = {}) => ({ kind: 'hit', src, tgt, amount, type: o.type || 0, ult: o.ult, big: o.big, hero: o.hero || 0 });
const ctx = (o = {}) => ({ numbers: true, self: 1, onScreen: () => true, gen: () => 0, ...o });

check('a hit shows a number at once, and none with the setting off', () => {
  const h = createHitFeel(); h.resize(N);
  h.feed([hit(1, 5, 42)], ctx());
  eq((h.place(posOf), h.stats.numbers), 1, 'numbers on');
  eq(h.numbers[0].text, 42, 'text');
  ok(h.numbers[0].dy >= 4, 'number above the bar');
  const g = createHitFeel(); g.resize(N);
  g.feed([hit(1, 5, 42)], ctx({ numbers: false }));
  eq((g.place(posOf), g.stats.numbers), 0, 'numbers off');
  ok(g.flash(5) > 0, 'flash still on with numbers off');
});

check('a paid last hit shows gold only for the player, in view and with numbers on', () => {
  const h = createHitFeel(); h.resize(N);
  const kill = { kind: 'kill', src: 1, tgt: 5, gold: 27 };
  h.feed([kill], ctx({ numbers: false }));
  h.feed([kill], ctx({ onScreen: () => false }));
  h.feed([{ ...kill, src: 2 }, { ...kill, gold: 0, amount: 92 }], ctx());
  h.place(posOf);
  eq(h.stats.numbers, 0, 'no reward');
  h.feed([kill], ctx()); h.place(posOf);
  eq(h.stats.numbers, 1, 'one reward');
  eq(h.numbers[0].text, '+27', 'gold gain');
  eq(h.numbers[0].color, COLORS.bounty, 'gold color');
});

check('the flash lasts 3 frames, only on a visible unit', () => {
  const h = createHitFeel(); h.resize(N);
  h.feed([hit(1, 5, 10), hit(1, 6, 10)], ctx({ onScreen: (i) => i === 5 }));
  const seen = [];
  for (let f = 0; f < 5; f++) { seen.push(h.flash(5)); h.endFrame(1 / 60, N); }
  eq(seen.filter((v) => v > 0).length, FLASH.length, 'frames with flash');
  ok(seen[0] > seen[1] && seen[1] > seen[2], 'flash fades');
  eq(h.flash(6), 0, 'hidden unit has no flash');
  // a redraw with no time keeps the flash
  h.feed([hit(1, 5, 10)], ctx()); h.endFrame(0, N); ok(h.flash(5) === FLASH[0], 'held on a redraw');
});

check('hit-stop: big hits 60 ms, ultimates and kills 80 ms, on both units', () => {
  const h = createHitFeel(); h.resize(N);
  h.feed([hit(1, 5, 10)], ctx());
  eq(h.takeStopMs(5), 0, 'a small hit does not stop');
  h.feed([hit(1, 5, 200, { big: 1 })], ctx());
  const a = h.takeStopMs(5), b = h.takeStopMs(1);
  ok(a >= 50 && a <= 80 && a === STOP_S * 1000 && b === STOP_S * 1000, `big ${a} ${b}`);
  eq(h.takeStopMs(5), 0, 'taken once');
  h.feed([hit(2, 7, 50, { ult: 1 })], ctx());
  eq(h.takeStopMs(7), STOP_BIG * 1000, 'ult');
  h.feed([{ kind: 'kill', src: 3, tgt: 9 }], ctx());
  eq(h.takeStopMs(9), STOP_BIG * 1000, 'kill victim'); eq(h.takeStopMs(3), STOP_BIG * 1000, 'killer');
  ok(STOP_BIG >= 0.05 && STOP_BIG <= 0.08, 'range');
});

check('at most 6 numbers; the player\'s hits win over creep hits; creep numbers are sparse', () => {
  const h = createHitFeel(); h.resize(N);
  for (let k = 0; k < 40; k++) h.feed([hit(20 + (k % 10), 30 + (k % 12), 10)], ctx());
  ok((h.place(posOf), h.stats.numbers) <= 2, `creep numbers ${h.numbers.length}`);
  for (let k = 0; k < 20; k++) h.feed([hit(1, 40 + k, 30, { hero: 1 })], ctx());
  eq((h.place(posOf), h.stats.numbers), NUM_MAX, 'cap');
  ok(h.numbers.slice(0, h.stats.numbers).every((n) => n.prio === 2), 'player hits kept');
  h.feed([hit(9, 1, 25)], ctx());
  h.place(posOf);
  ok(h.numbers.some((n) => n.idx === 1 && n.color === COLORS.self), 'hit on the player shows in the self color');
});

check('hits from one source on one target within 0.3 s add up', () => {
  const h = createHitFeel(); h.resize(N);
  h.feed([hit(1, 5, 10), hit(1, 5, 15)], ctx());
  h.place(posOf);
  eq(h.stats.numbers, 1, 'one number'); eq(h.numbers[0].text, 25, 'sum');
  h.feed([hit(1, 5, 10, { type: 1 })], ctx()); h.place(posOf);
  ok(h.numbers.some((n) => n.color === COLORS.arcane), 'magic is violet');
});

check('numbers pop up 6 px and go after their life', () => {
  const h = createHitFeel(); h.resize(N);
  h.feed([hit(1, 5, 10)], ctx());
  const y0 = h.place(posOf)[0].dy;
  for (let f = 0; f < 15; f++) h.endFrame(1 / 60, N);
  eq(h.place(posOf)[0].dy - y0, 6, 'pop');
  for (let f = 0; f < 60; f++) h.endFrame(1 / 60, N);
  eq((h.place(posOf), h.stats.numbers), 0, 'gone');
});

check('big numbers draw at 2x in the world UI', () => {
  const cam = { m: new Float64Array([1 / 32, 0, 0, 0, 0, 1 / 32, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), w: 200, h: 120 };
  const r1 = buildWorldUI(null, [{ x: 0, y: 0, z: 0, text: 8, color: '#ffffff' }], cam).count;
  const r2 = buildWorldUI(null, [{ x: 0, y: 0, z: 0, text: 8, color: '#ffffff', scale: 2, dy: 4 }], cam).count;
  eq(r1, r2, 'same rect count (one rect per glyph pixel)');
  const d = buildWorldUI(null, [{ x: 0, y: 0, z: 0, text: 8, color: '#ffffff', scale: 2 }], cam).data;
  eq(d[2], 2, 'glyph pixel is 2 texels wide');
});

check('fx: an ultimate\'s hit on screen shakes the camera, a normal hit does not', () => {
  const infos = { 1: { hero: 'brannoc', team: 0, kind: 'brannoc' }, 2: { kind: 'creep', team: 1 } };
  const fx = createFx({ rng: { float: () => 0.5 }, info: (id) => infos[id] || null, pos: (id, out) => { out[0] = 10; out[1] = 0; out[2] = 10; return true; } });
  fx.setCamera({ rect: [0, 0, 30, 30], texelWorld: 0.1 });
  const shakes = [];
  const sink = { lights: [], decals: [], shake: (px, s) => shakes.push([px, s]) };
  fx.onSimEvent({ source: 1, target: 2, amount: 30, flags: 1 }, 'damaged'); fx.update(1 / 60, sink);
  eq(shakes.length, 0, 'normal hit');
  fx.onSimEvent({ unit: 1, ability: 'brannoc.r', slot: 3, x: 10, z: 10, target: -1, rank: 1 }, 'cast'); fx.update(1 / 60, sink);
  fx.onSimEvent({ source: 1, target: 2, amount: 200, flags: 2 }, 'damaged'); fx.update(1 / 60, sink);
  eq(shakes.length, 1, 'ult hit'); ok(shakes[0][0] === 2 && shakes[0][1] <= 0.2, 'size and time');
  fx.onSimEvent({ source: 1, target: 2, amount: 200, flags: 2 }, 'damaged'); fx.update(1 / 60, sink);
  eq(shakes.length, 1, 'one shake per 0.3 s');
  const far = createFx({ rng: { float: () => 0.5 }, info: (id) => infos[id] || null, pos: (id, out) => { out[0] = 90; out[2] = 90; return true; } });
  far.setCamera({ rect: [0, 0, 30, 30], texelWorld: 0.1 });
  const s2 = []; const sink2 = { lights: [], decals: [], shake: (px) => s2.push(px) };
  far.onSimEvent({ unit: 1, ability: 'brannoc.r', slot: 3, x: 90, z: 90 }, 'cast');
  far.onSimEvent({ source: 1, target: 2, amount: 200, flags: 2 }, 'damaged'); far.update(1 / 60, sink2);
  eq(s2.length, 0, 'off screen: no shake');
});

// GC: 20000 frames of hits, placing and world UI, in this process after a warm-up.
{
  const h = createHitFeel(); h.resize(N);
  const batch = { n: 0, kind: new Uint8Array(16), src: new Int32Array(16), tgt: new Int32Array(16), gen: new Uint32Array(16), amt: new Float32Array(16), type: new Uint8Array(16), flags: new Uint16Array(16), ult: new Uint8Array(16), big: new Uint8Array(16), hero: new Uint8Array(16) };
  const cam = { m: new Float64Array([1 / 32, 0, 0, 0, 0, 1 / 32, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), w: 400, h: 240 };
  const C = ctx();
  const frame = (k) => {
    batch.n = 3;
    for (let j = 0; j < 3; j++) { batch.kind[j] = 1; batch.src[j] = (k + j) % 4; batch.tgt[j] = 10 + ((k * 7 + j) % 30); batch.amt[j] = 10 + (k % 90); batch.type[j] = j % 2; batch.big[j] = k % 37 === 0 ? 1 : 0; batch.hero[j] = j === 0 ? 1 : 0; }
    h.feed(batch, C);
    for (let i = 0; i < 64; i++) h.takeStopMs(i);
    const nums = h.place(posOf);
    buildWorldUI(null, nums, cam);
    h.endFrame(1 / 60, N);
  };
  for (let k = 0; k < 3000; k++) frame(k);
  let gcs = 0;
  const obs = new PerformanceObserver((list) => { gcs += list.getEntries().length; });
  obs.observe({ entryTypes: ['gc'] });
  const m0 = process.memoryUsage().heapUsed;
  for (let k = 0; k < 20000; k++) frame(k);
  await new Promise((r) => setTimeout(r, 50));
  obs.disconnect();
  const kb = (process.memoryUsage().heapUsed - m0) / 1024;
  console.log(`     20000 frames: ${gcs} garbage collections, heap ${kb >= 0 ? '+' : ''}${kb.toFixed(1)} KB`);
  check('no garbage collection in 20000 frames of hits and numbers', () => { eq(gcs, 0, 'gcs'); });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
