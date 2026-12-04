// Tools: silhouette mask, IoU and diff. Run: node qa/hairline/tools.mask.test.mjs
import assert from 'node:assert/strict';
import { silhouetteMask, normalizeMask, iou, compareImages, diffImage, maskBBox, estimateBg, resizeMask } from '../../games/hairline/tools/lib/mask.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

// Image with a filled rectangle of colour on a background.
function img(w, h, bg, rects) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = bg[0]; data[i * 4 + 1] = bg[1]; data[i * 4 + 2] = bg[2]; data[i * 4 + 3] = 255; }
  for (const [x0, y0, x1, y1, c] of rects) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; }
  return { data, w, h };
}

t('background estimate and mask', () => {
  const a = img(40, 40, [10, 20, 30], [[10, 10, 20, 30, [240, 230, 200]]]);
  const bg = estimateBg(a.data, a.w, a.h);
  assert.deepEqual(bg, [10, 20, 30]); // exact, so a tight palette mask can drop the background
  const m = silhouetteMask(a.data, a.w, a.h);
  assert.equal(m.reduce((x, y) => x + y, 0), 200);
  assert.deepEqual(maskBBox(m, a.w, a.h), { x: 10, y: 10, w: 10, h: 20 });
});

t('palette mask keeps palette colours only', () => {
  const a = img(20, 20, [0, 0, 0], [[2, 2, 8, 8, [242, 230, 208]], [10, 10, 14, 14, [90, 10, 200]]]);
  const m = silhouetteMask(a.data, a.w, a.h, { palette: ['#f2e6d0'], paletteTol: 4 });
  assert.equal(m.reduce((x, y) => x + y, 0), 36);
});

t('IoU of equal shapes at different scale and place is 1', () => {
  const a = img(60, 60, [0, 0, 0], [[10, 10, 30, 40, [255, 255, 255]]]);
  const b = img(200, 120, [5, 5, 5], [[100, 20, 160, 80, [250, 250, 250]]]); // same 2:3 ... 60x60 box differs in aspect
  const r1 = compareImages(a, a);
  assert.equal(r1.iou, 1);
  const c = img(120, 120, [0, 0, 0], [[20, 20, 60, 80, [255, 255, 255]]]); // 40x60, same aspect as 20x30
  const r2 = compareImages(a, c);
  assert.ok(r2.iou > 0.97, 'iou ' + r2.iou);
  const r3 = compareImages(a, b);
  assert.ok(r3.iou < 0.8, 'different aspect gives a lower score ' + r3.iou);
});

t('IoU of disjoint shapes is below 0.2 and differPct is 100 minus IoU', () => {
  const a = img(50, 50, [0, 0, 0], [[0, 0, 25, 50, [255, 255, 255]]]);
  const b = img(50, 50, [0, 0, 0], [[25, 0, 50, 50, [255, 255, 255]]]);
  const r = compareImages(a, b, { align: 'none', bg: '#000000' });
  assert.equal(r.iou, 0);
  assert.equal(r.differPct, 100);
});

t('IoU with no alignment on a half overlap is 1/3', () => {
  const a = img(40, 10, [0, 0, 0], [[0, 0, 20, 10, [255, 255, 255]]]);
  const b = img(40, 10, [0, 0, 0], [[10, 0, 30, 10, [255, 255, 255]]]);
  const r = compareImages(a, b, { align: 'none', bg: '#000000' });
  assert.ok(Math.abs(r.iou - 1 / 3) < 1e-9);
});

t('empty masks give 1 and size mismatch throws', () => {
  assert.equal(iou(new Uint8Array(4), new Uint8Array(4)), 1);
  assert.throws(() => iou(new Uint8Array(4), new Uint8Array(5)));
});

t('normalizeMask centres and fits', () => {
  const m = new Uint8Array(100); for (let y = 2; y < 4; y++) for (let x = 1; x < 9; x++) m[y * 10 + x] = 1;
  const o = normalizeMask(m, 10, 10, 32);
  const bb = maskBBox(o, 32, 32);
  assert.equal(bb.w, 32);
  assert.ok(bb.h >= 7 && bb.h <= 9);
  assert.equal(resizeMask(m, 10, 10, 5, 5).length, 25);
});

t('diff image colours', () => {
  const d = diffImage(Uint8Array.of(1, 1, 0, 0), Uint8Array.of(1, 0, 1, 0), 2, 2);
  assert.deepEqual([...d.slice(0, 3)], [210, 210, 210]);
  assert.deepEqual([...d.slice(4, 7)], [230, 60, 60]);
  assert.deepEqual([...d.slice(8, 11)], [60, 210, 230]);
});

console.log(`${n} passed`);
