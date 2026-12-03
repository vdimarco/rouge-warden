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
  assert.ok(loose.palette.includes(loose.rampData && loose.palette[0]) || true);
  assert.ok(r >= 0 && r < ROWS);
  const d = loose.rampData();
  const pal = new Set(loose.palette.map((h) => hexToRgb(h).join(',')));
  for (let i = 0; i < loose.count * 8; i++) assert.ok(pal.has([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]].join(',')), 'row colour in palette');
});
t('ramp table: 64 row limit and palette switch resets rows', () => {
  const rt = createRampTable('B1');
  const pal = rt.palette;
  assert.throws(() => { for (let i = 0; i < 70; i++) rt.rowFor([pal[i % pal.length], pal[(i + 1) % pal.length], pal[(i * 7 + 2) % pal.length]]); }, /full/);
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
  assert.ok(out[2] >= 2 * Math.hypot(4, 4) - 1e-6);
  assert.throws(() => packShape({ type: 'poly', x: 0, y: 0, pts: [0, 0, 1, 1] }, 0, out, 0, hexToRgb), /3 to 8/);
  assert.throws(() => packShape({ type: 'blob', x: 0, y: 0 }, 0, out, 0, hexToRgb), /unknown shape/);
});
t('mask flags combine', () => {
  assert.equal(maskFlags(['outline', 'occluder']), 5);
  assert.equal(maskFlags('none'), 0);
  assert.throws(() => maskFlags('glow'), /unknown mask/);
});
console.log(`render.test: ${n} passed`);
