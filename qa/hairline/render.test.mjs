// Render pure-code tests. Run: node qa/hairline/render.test.mjs
import assert from 'node:assert/strict';
import { fitScale, splitCamera, carryShift } from '../../public/hairline/engine/render/target.js';
import { createRampTable, rampTo8, namedRamps, ROWS } from '../../public/hairline/engine/render/palette.js';
import { packShape, FLOATS, quantRot, maskFlags } from '../../public/hairline/engine/render/shapes.js';
import { hexToRgb } from '../../public/hairline/engine/core/config.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('fitScale picks the largest whole scale and centres', () => {
  assert.deepEqual(fitScale(1920, 1080), { scale: 4, x: 0, y: 0, w: 1920, h: 1080 });
  const f = fitScale(1500, 900);
  assert.equal(f.scale, 3); assert.equal(f.x, 30); assert.equal(f.y, 45);
  assert.equal(fitScale(479, 269).scale, 1);          // never below 1
  assert.equal(fitScale(960, 539).scale, 1);          // height limits
});
t('splitCamera and carryShift keep whole device px', () => {
  const s = splitCamera(10.75, -3.25);
  assert.deepEqual([s.x, s.y], [10, -4]);
  assert.ok(Math.abs(s.fx - 0.75) < 1e-9 && Math.abs(s.fy - 0.75) < 1e-9);
  const c = carryShift(0.75, 0.25, 4);
  assert.deepEqual(c, { dx: -3, dy: -1 });
});
t('rampTo8 picks, never blends', () => {
  const r = rampTo8(['#000000', '#808080', '#ffffff']);
  assert.equal(r.length, 8);
  assert.ok(r.every((h) => ['#000000', '#808080', '#ffffff'].includes(h)));
  assert.equal(r[0], '#000000'); assert.equal(r[7], '#ffffff');
});
t('named ramps exist per palette and stay in the palette', () => {
  for (const id of ['B1', 'B2', 'B3', 'HUB']) {
    const r = namedRamps(id);
    for (const k of ['shell', 'visor', 'antenna', 'bg', 'warm', 'cool', 'metal']) assert.ok(r[k], `${id}.${k}`);
  }
});
t('ramp table: rows are stable and shared; strict mode throws; loose mode snaps', () => {
  const strict = createRampTable('B1', { strict: true });
  const a = strict.resolve({ ramp: 'shell' }), b = strict.resolve({ ramp: ['#1a1220', '#6e5f52', '#c9b79a', '#f2e6d0'] });
  assert.equal(a, b);
  assert.throws(() => strict.resolve({ palette: '#123456' }), /not in palette/);
  assert.throws(() => strict.resolve({ ramp: ['#1a1220', '#6e5f52'] }), /3 to 6/);
  const loose = createRampTable('B1');
  const r = loose.resolve({ palette: '#123456' });
  assert.ok(r >= 0 && r < ROWS);
  const d = loose.rampData();
  const pal = new Set(loose.palette.map((h) => hexToRgb(h).join(',')));
  for (let i = 0; i < loose.count * 8; i++) assert.ok(pal.has([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]].join(',')), 'row colour in palette');
});
t('ramp table: 128 row limit and palette switch resets rows', () => {
  const rt = createRampTable('B1');
  const pal = rt.palette;
  assert.throws(() => { for (let i = 0; i < 140; i++) rt.rowFor([pal[i % pal.length], pal[(i + 1) % pal.length], pal[(Math.floor(i / pal.length) + 3) % pal.length]]); }, /full/);
  assert.equal(rt.count, ROWS);
  assert.equal(ROWS, 128);
  rt.setPalette('B2');
  assert.ok(rt.count < 20);
  assert.equal(rt.paletteId, 'B2');
});
t('packShape writes the layout', () => {
  const out = new Float32Array(FLOATS);
  packShape({ type: 'rbox', x: 10, y: 20, w: 12, h: 8, r: 2, rot: 0.3, z: 5, mask: 'outline', normalMode: 'edge', flip: { x: true } }, 3, out, 0, hexToRgb);
  assert.deepEqual([out[0], out[1], out[2], out[3]], [10, 20, 12, 8]);
  assert.equal(out[7], 5); assert.equal(out[8], 1); assert.equal(out[9], 3);
  const fl = out[11];
  assert.equal(fl & 3, 1); assert.equal((fl >> 2) & 31, 1); assert.equal((fl >> 7) & 1, 1);
  assert.ok(Math.abs(out[5] - quantRot(0.3)) < 1e-6);
});
t('rotation is quantised to 15 degrees', () => {
  const step = Math.PI / 12;
  for (const r of [0.01, 0.2, 1.0, 2.9, -0.7]) { const q = quantRot(r) / step; assert.ok(Math.abs(q - Math.round(q)) < 1e-9); }
});
t('poly packing: 3 to 8 points, bounds', () => {
  const out = new Float32Array(FLOATS);
  packShape({ type: 'poly', x: 0, y: 0, pts: [0, -4, 4, 4, -4, 4], z: 0 }, 0, out, 0, hexToRgb);
  assert.equal((out[11] >> 9) & 15, 3);
  // Round 6: the quad of a poly is the box of its points about the centre (it was a square of twice the largest
  // point distance, 11.3 px here). The centre no longer depends on this size (see the poly snap check in render.e2e).
  assert.deepEqual([out[2], out[3]], [8, 8]);
  packShape({ type: 'poly', x: 0, y: 0, pts: [0, 0, 3, 0, 3, 2, 0, 2], z: 0 }, 0, out, 0, hexToRgb);
  assert.deepEqual([out[2], out[3]], [6, 4]);
  assert.throws(() => packShape({ type: 'poly', x: 0, y: 0, pts: [0, 0, 1, 1] }, 0, out, 0, hexToRgb), /3 to 8/);
  assert.throws(() => packShape({ type: 'blob', x: 0, y: 0 }, 0, out, 0, hexToRgb), /unknown shape/);
});
t('mask flags combine', () => {
  assert.equal(maskFlags(['outline', 'occluder']), 5);
  assert.equal(maskFlags('none'), 0);
  assert.throws(() => maskFlags('glow'), /unknown mask/);
});
t('ramp cache: a second lookup is a hit and makes no row (AUDIT E6)', () => {
  const rt = createRampTable('B1', { strict: true });
  const rows0 = rt.count;
  const c0 = rt.cacheStats();
  const a = rt.resolve({ ramp: 'warm' });
  const b = rt.resolve({ ramp: ['#3a1d10', '#6b3216', '#a2501f', '#d9772c'] });
  const f = rt.resolve({ palette: '#3fe0ff' });
  const c1 = rt.cacheStats();
  assert.equal(c1.misses - c0.misses, 3);
  const rows1 = rt.count;
  // Same name, a NEW array with the same colours (views build one per frame), same flat colour.
  for (let i = 0; i < 50; i++) {
    assert.equal(rt.resolve({ ramp: 'warm' }), a);
    assert.equal(rt.resolve({ ramp: ['#3a1d10', '#6b3216', '#a2501f', '#d9772c'] }), b);
    assert.equal(rt.resolve({ palette: '#3fe0ff' }), f);
  }
  const c2 = rt.cacheStats();
  assert.equal(c2.misses, c1.misses, 'no miss on repeat');
  assert.equal(c2.hits - c1.hits, 150);
  assert.equal(rt.count, rows1, 'no new rows');
  assert.ok(rows1 >= rows0);
  // A ramp that is a prefix of another one is a different row.
  const short = rt.resolve({ ramp: ['#3a1d10', '#6b3216', '#a2501f'] });
  assert.notEqual(short, b);
  // A name that is registered again points at the new row.
  rt.registerRamp('warm', ['#2a3238', '#4a555c', '#7d8a90']);
  assert.notEqual(rt.resolve({ ramp: 'warm' }), a);
  // A palette switch drops the cache: old rows are gone, the lookup works again.
  rt.setPalette('B2');
  const w2 = rt.resolve({ ramp: 'warm' });
  assert.ok(w2 < rt.count);
  assert.throws(() => rt.resolve({ ramp: ['#3a1d10', '#6b3216', '#a2501f', '#d9772c'] }), /not in palette/);
});
t('mask flags: noglow bit, empty mask, array with one entry', () => {
  assert.equal(maskFlags('noglow'), 8);
  assert.equal(maskFlags(['outline', 'noglow']), 9);
  assert.equal(maskFlags(undefined), 0);
  assert.equal(maskFlags(['outline']), 1);
  assert.throws(() => maskFlags(['outline', 'glow']), /unknown mask/);
});
t('round 6 masks: receive and glowover, and where they sit in the flags', () => {
  assert.equal(maskFlags('receive'), 16);
  assert.equal(maskFlags('glowover'), 32);
  assert.equal(maskFlags(['noshadow', 'receive']), 18);
  assert.equal(maskFlags(['outline', 'noglow', 'glowover']), 41);
  const out = new Float32Array(FLOATS);
  // The old bits keep their place: normal mode 0-1, mask bits 0-4 at 2-6, flips at 7-8, point count at 9-12.
  packShape({ type: 'poly', x: 0, y: 0, pts: [0, -4, 4, 4, -4, 4], mask: ['outline', 'noshadow', 'receive', 'glowover'], flip: { y: true } }, 0, out, 0, hexToRgb);
  const fl = out[11];
  assert.equal((fl >> 2) & 31, 1 | 2 | 16); assert.equal((fl >> 8) & 1, 1); assert.equal((fl >> 9) & 15, 3);
  assert.equal((fl >> 13) & 3, 1, 'mask bit 5 (glowover) is flag bit 13');
  assert.equal(((fl >> 2) & 31) | (((fl >> 13) & 3) << 5), 51, 'the shader puts the six mask bits together again');
  assert.equal(Math.fround(fl), fl, 'the flags fit a float');
});
t('round 6 perf HUD lines', async () => {
  const { perfLines } = await import('../../public/hairline/engine/render/perfhud.js');
  const lines = perfLines({ drawCalls: 8, passes: 8, shapes: 412, buildMs: 0.52, buildPeakMs: 1.3, cpuMs: 0.9, endMs: 0.38, rampRows: 71, rampMax: 128, quality: 'high', scale: 3, occUploads: 4, occBytes: 912 });
  assert.equal(lines[0], 'draw calls 8  passes 8');
  assert.equal(lines[1], 'cpu build 0.52 ms  (peak 1.30)');
  assert.equal(lines[3], 'ramp rows 71 of 128');
  assert.ok(lines.join(' ').includes('occluder uploads 4'));
  const again = []; assert.equal(perfLines({ drawCalls: 1, passes: 1, shapes: 0, buildMs: 0, buildPeakMs: 0, cpuMs: 0, endMs: 0, rampRows: 1, rampMax: 128, quality: 'low', scale: 1, occUploads: 0, occBytes: 0 }, again), again);
});
console.log(`render.test: ${n} passed`);
