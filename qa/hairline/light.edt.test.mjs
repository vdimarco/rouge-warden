// EDT and room SDF tests. Run: node qa/hairline/light.edt.test.mjs
import assert from 'node:assert/strict';
import { edtSquared, buildRoomSDF, sampleSDF } from '../../public/hairline/engine/light/edt.js';
import { mulberry32 } from '../../public/hairline/engine/core/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

function brute(mask, w, h) {
  const out = new Float64Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let best = Infinity;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (mask[j * w + i]) {
      const d = (i - x) ** 2 + (j - y) ** 2; if (d < best) best = d;
    }
    out[y * w + x] = best;
  }
  return out;
}

t('EDT equals brute force on random grids', () => {
  const rng = mulberry32(7);
  for (let run = 0; run < 20; run++) {
    const w = 3 + Math.floor(rng() * 20), h = 3 + Math.floor(rng() * 20);
    const m = new Uint8Array(w * h);
    const density = [0.02, 0.1, 0.4][run % 3];
    for (let i = 0; i < m.length; i++) m[i] = rng() < density ? 1 : 0;
    m[Math.floor(rng() * m.length)] = 1; // at least one seed
    const a = edtSquared(m, w, h), b = brute(m, w, h);
    for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-9, `run ${run} cell ${i}: ${a[i]} vs ${b[i]}`);
  }
});

t('EDT single seed gives exact squared distances', () => {
  const m = new Uint8Array(5 * 4); m[1 * 5 + 2] = 1;
  const d = edtSquared(m, 5, 4);
  assert.equal(d[1 * 5 + 2], 0);
  assert.equal(d[3 * 5 + 0], 4 + 4);
  assert.equal(d[0 * 5 + 4], 4 + 1);
});

t('EDT with no seed stays huge', () => {
  const d = edtSquared(new Uint8Array(16), 4, 4);
  assert.ok(d[5] > 1e10);
});

t('room SDF: sign, zero crossing at the wall edge, exact distance', () => {
  // 6 x 3 tiles of 16 px. Solid column at tx=2 (x from 32 to 48), all rows.
  const tiles = ['..#...', '..#...', '..#...'];
  const sdf = buildRoomSDF(tiles, 6, 3, 16, { scale: 2 });
  assert.equal(sdf.w, 48); assert.equal(sdf.h, 24); assert.equal(sdf.scale, 2);
  // Air point 10 px left of the wall face (x = 22): distance 10.
  assert.ok(Math.abs(sampleSDF(sdf, 22, 24) - 10) < 0.01);
  // Air point 20 px right of the right face (x = 68): distance 20.
  assert.ok(Math.abs(sampleSDF(sdf, 68, 24) - 20) < 0.01);
  // Inside, 4 px from the left face (x = 36): depth 4, negative.
  assert.ok(Math.abs(sampleSDF(sdf, 36, 24) + 4) < 0.01);
  // Wall face itself is zero.
  assert.ok(Math.abs(sampleSDF(sdf, 32, 24)) < 0.01);
});

t('room SDF equals brute force distance to solid edge (axis-aligned box)', () => {
  const tiles = ['......', '.##...', '.##...', '......'];
  const sdf = buildRoomSDF(tiles, 6, 4, 16, { scale: 4 });
  // Box is x 16..48, y 16..48. Distance from a point to a box.
  const box = (x, y) => {
    const dx = Math.max(16 - x, 0, x - 48), dy = Math.max(16 - y, 0, y - 48);
    return Math.hypot(dx, dy);
  };
  for (let cy = 0; cy < sdf.h; cy++) for (let cx = 0; cx < sdf.w; cx++) {
    const x = (cx + 0.5) * sdf.scale, y = (cy + 0.5) * sdf.scale;
    const d = sdf.data[cy * sdf.w + cx];
    if (d > 0) {
      // Cell centre distance to the nearest solid CELL centre, minus half a cell, never over the true distance by more than a cell.
      assert.ok(Math.abs(d - box(x, y)) <= sdf.scale * 0.75, `cell ${cx},${cy}: ${d} vs ${box(x, y)}`);
    } else assert.ok(box(x, y) === 0);
  }
});

t('room SDF from a Uint8Array and from strings agree', () => {
  const rows = ['..#', '.#.', '...'];
  const arr = new Uint8Array([0, 0, 1, 0, 1, 0, 0, 0, 0]);
  const a = buildRoomSDF(rows, 3, 3, 16, { scale: 4 }), b = buildRoomSDF(arr, 3, 3, 16, { scale: 4 });
  assert.deepEqual(a.data, b.data);
  const open = buildRoomSDF(new Uint8Array(4), 2, 2, 16, { scale: 4 });
  assert.ok(open.data.every((v) => v > 1000), 'an empty room has no solid, so the distance is huge');
});

t('room SDF is deterministic and 480x272 room fits 240x136 cells', () => {
  const rows = []; for (let y = 0; y < 17; y++) rows.push(y === 16 || y === 0 ? '#'.repeat(30) : '#' + '.'.repeat(28) + '#');
  const a = buildRoomSDF(rows, 30, 17, 16), b = buildRoomSDF(rows, 30, 17, 16);
  assert.equal(a.w, 240); assert.equal(a.h, 136);
  assert.deepEqual(a.data, b.data);
});

console.log(`${n} tests passed`);
