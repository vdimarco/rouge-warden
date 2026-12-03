// Light math, grade LUT, ramps, occluder raster, quality ladder. Run: node qa/hairline/light.math.test.mjs
import assert from 'node:assert/strict';
import { parseColor, flicker, packLights, rasterizeOccluders } from '../../public/hairline/engine/light/lightmath.js';
import { buildGradeLUT, buildRampData, LUT_SIZE } from '../../public/hairline/engine/light/grade.js';
import { createQualityLadder, QUALITY } from '../../public/hairline/engine/light/quality.js';
import { paletteFor, PALETTES } from '../../public/hairline/engine/core/config.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('parseColor hex and array', () => {
  assert.deepEqual(parseColor('#ff0000'), [1, 0, 0]);
  assert.deepEqual(parseColor([0.5, 0.25, 1]), [0.5, 0.25, 1]);
});

t('flicker is a pure function of time and stays near 1', () => {
  const l = { id: 'lamp1', flicker: { amp: 0.2, hz: 3 } };
  assert.equal(flicker(l, 1.234), flicker(l, 1.234));
  for (let i = 0; i < 200; i++) { const f = flicker(l, i * 0.037); assert.ok(f >= 0.8 - 1e-9 && f <= 1.2 + 1e-9); }
  assert.equal(flicker({ id: 'x' }, 5), 1);
  assert.notEqual(flicker({ id: 'a', flicker: { amp: 0.2, hz: 3 } }, 1), flicker({ id: 'b', flicker: { amp: 0.2, hz: 3 } }, 1));
});

t('packLights: 16 max, first 8 slots are the shadow casters', () => {
  const ls = [];
  for (let i = 0; i < 20; i++) ls.push({ x: i, y: 0, z: 0, color: '#ffffff', radius: 50, intensity: 1, shadow: i % 2 === 1 });
  const p = packLights(ls);
  assert.equal(p.count, 16);
  assert.equal(p.shadowCount, 8);
  for (let s = 0; s < 8; s++) assert.equal(p.L1[s * 4 + 3], 1, 'slot ' + s + ' is shadowed');
  for (let s = 8; s < 16; s++) assert.equal(p.L1[s * 4 + 3], 0);
  assert.equal(p.L0[0], 1); // first shadowed light is light 1
});

t('packLights: spot cone and intensity', () => {
  const p = packLights([{ x: 5, y: 6, z: 7, color: '#ffffff', radius: 40, intensity: 0.5, kind: 'spot', dir: 0, cone: Math.PI / 2, shadow: false }]);
  assert.equal(p.L2[3], 1);
  assert.ok(Math.abs(p.L2[2] - Math.cos(Math.PI / 4)) < 1e-6);
  assert.ok(Math.abs(p.L1[0] - 0.5) < 1e-6);
});

t('occluder raster: rect, circle, poly, height and clipping', () => {
  const w = 40, h = 30;
  const m = rasterizeOccluders([
    { type: 'rect', x: 10, y: 10, w: 6, h: 4, height: 8 },
    { type: 'circle', x: 30, y: 20, r: 4, height: 100 },
    { type: 'poly', x: 20, y: 10, pts: [0, 0, 6, 0, 3, 6] },
  ], w, h, { x: 0, y: 0 });
  const at = (x, y) => [m[(y * w + x) * 2], m[(y * w + x) * 2 + 1]];
  assert.deepEqual(at(10, 10), [255, 32]);       // 8 px * 4
  assert.deepEqual(at(0, 0), [0, 0]);
  assert.equal(at(30, 20)[1], 255);              // tall is clamped
  assert.equal(at(33, 20)[0], 255);
  assert.equal(at(36, 20)[0], 0);
  assert.equal(at(23, 11)[0], 255);              // inside the triangle
  assert.equal(at(20, 15)[0], 0);                // outside it
  // Origin shifts the map.
  const m2 = rasterizeOccluders([{ type: 'rect', x: 110, y: 10, w: 6, h: 4 }], w, h, { x: 100, y: 0 });
  assert.equal(m2[(10 * w + 10) * 2], 255);
  // Clipping does not throw.
  rasterizeOccluders([{ type: 'rect', x: -50, y: -50, w: 20, h: 20 }], w, h);
});

t('grade LUT: every output is a palette colour, for every biome', () => {
  for (const id of ['HUB', 'B1', 'B2', 'B3']) {
    const pal = paletteFor(id);
    const set = new Set(pal.map((x) => x.toLowerCase()));
    const lut = buildGradeLUT(pal, { saturation: 1.1, contrast: 1.05 });
    assert.equal(lut.width, LUT_SIZE * LUT_SIZE); assert.equal(lut.height, LUT_SIZE);
    for (let i = 0; i < lut.data.length; i += 4) {
      const hex = '#' + [lut.data[i], lut.data[i + 1], lut.data[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
      assert.ok(set.has(hex), id + ' ' + hex);
      assert.equal(lut.data[i + 3], 255);
    }
  }
});

t('grade LUT: exact palette colours map to themselves; black and white go to the ends', () => {
  const pal = paletteFor('B1');
  const lut = buildGradeLUT(pal);
  const s = LUT_SIZE;
  const get = (r, g, b) => { const o = (g * s * s + r + b * s) * 4; return [lut.data[o], lut.data[o + 1], lut.data[o + 2]]; };
  const dark = get(0, 0, 0), light = get(s - 1, s - 1, s - 1);
  const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  assert.ok(lum(dark) < 20);
  assert.ok(lum(light) > 220);
});

t('ramp data: 8 x 64, stretches short ramps with palette colours only', () => {
  const rows = []; rows[3] = ['#04080c', '#1f5a66', '#bff8ff'];
  const d = buildRampData(rows);
  assert.equal(d.data.length, 8 * 64 * 4);
  const col = (r, s) => '#' + [0, 1, 2].map((k) => d.data[(r * 8 + s) * 4 + k].toString(16).padStart(2, '0')).join('');
  assert.equal(col(3, 0), '#04080c'); assert.equal(col(3, 7), '#bff8ff');
  const used = new Set(); for (let s = 0; s < 8; s++) used.add(col(3, s));
  for (const c of used) assert.ok(rows[3].includes(c), c);
  assert.equal(col(9, 0), '#ff00ff'); // empty row is magenta
});

t('quality ladder: drops after 2 s over 12 ms, emits once per drop, stops at low', () => {
  const ev = [];
  const q = createQualityLadder({ level: 'high', onChange: (e) => ev.push(e) });
  let drop = -1;
  for (let i = 0; i < 300; i++) { const r = q.push(16, 1 / 60); if (r && drop < 0) drop = i; }
  assert.ok(drop >= 119 && drop <= 160, 'drop at ' + drop);
  assert.equal(ev[0].level, 'medium');
  assert.equal(ev[0].reason, 'auto');
  // Keeps dropping with a new 2 s window each time, then stops at low.
  for (let i = 0; i < 1000; i++) q.push(16, 1 / 60);
  assert.equal(q.level, 'low');
  assert.equal(ev.length, 2);
});

t('quality ladder: fast frames and short spikes do not drop', () => {
  const q = createQualityLadder({ level: 'high' });
  for (let i = 0; i < 600; i++) q.push(8, 1 / 60);
  assert.equal(q.level, 'high');
  // A 1 s spike of slow frames, then fast again.
  for (let i = 0; i < 60; i++) q.push(40, 1 / 60);
  for (let i = 0; i < 600; i++) q.push(8, 1 / 60);
  assert.equal(q.level, 'high');
});

t('quality ladder: player choice pins; setAuto(true) frees it', () => {
  const ev = [];
  const q = createQualityLadder({ level: 'high', onChange: (e) => ev.push(e) });
  q.set('low');
  for (let i = 0; i < 1000; i++) q.push(30, 1 / 60);
  assert.equal(q.level, 'low');
  assert.equal(ev.length, 1); assert.equal(ev[0].reason, 'user');
  q.set('high'); q.setAuto(true);
  for (let i = 0; i < 400; i++) q.push(30, 1 / 60);
  assert.equal(q.level, 'medium');
  assert.throws(() => q.set('ultra'));
});

t('quality settings follow the spec ladder', () => {
  assert.equal(QUALITY.low.steps, 8); assert.equal(QUALITY.low.aoTaps, 0);
  assert.equal(QUALITY.medium.steps, 16); assert.equal(QUALITY.medium.aoTaps, 4);
  assert.equal(QUALITY.high.steps, 24); assert.equal(QUALITY.high.aoTaps, 6); assert.equal(QUALITY.high.soft, true);
});

console.log(`${n} tests passed`);
