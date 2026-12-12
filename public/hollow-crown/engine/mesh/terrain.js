// Terrain mesh from a level heightmap (ARCHITECTURE 2.5). Pure.
// Level fields used (decoded by engine/level): w, h (or size: [w, h]), height (per cell, tiles,
// row-major z then x), material (per cell, MATERIALS id; default ground 14), optional cliff
// (height step that makes a wall, default 0.75) and colors ({ materialId: '#hex' }).
// Each cell is one top face. Its corners average only the neighbours within a cliff step, so
// ramps stay smooth and cliffs become clean vertical faces (pixel ledges, research/engine.md 13).
import { createBuilder, bounds } from './build.js';

const GROUND = 14;
const cache = new WeakMap();

function dims(level) { return level.size ? level.size : [level.w, level.h]; }

// Corner heights per cell: Float32Array(w * h * 4) in order (x0z0, x1z0, x1z1, x0z1).
function corners(level) {
  let c = cache.get(level);
  if (c && c.src === level.height) return c.data;
  const [w, h] = dims(level), H = level.height, cliff = level.cliff || 0.75;
  const data = new Float32Array(w * h * 4);
  const hAt = (x, z) => H[Math.min(h - 1, Math.max(0, z)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const me = hAt(x, z);
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([cx, cz], k) => {
      let s = 0, n = 0;
      for (const [dx, dz] of [[cx - 1, cz - 1], [cx, cz - 1], [cx - 1, cz], [cx, cz]]) {
        const v = hAt(x + dx, z + dz);
        if (Math.abs(v - me) < cliff) { s += v; n++; }
      }
      data[(z * w + x) * 4 + k] = s / n;
    });
  }
  cache.set(level, { src: level.height, data });
  return data;
}

export function heightAt(level, x, z) {
  const [w, h] = dims(level), C = corners(level);
  const cx = Math.min(w - 1, Math.max(0, Math.floor(x))), cz = Math.min(h - 1, Math.max(0, Math.floor(z)));
  const u = Math.min(1, Math.max(0, x - cx)), v = Math.min(1, Math.max(0, z - cz)), i = (cz * w + cx) * 4;
  return (C[i] * (1 - u) + C[i + 1] * u) * (1 - v) + (C[i + 3] * (1 - u) + C[i + 2] * u) * v;
}

export function normalAt(level, x, z) {
  const [w, h] = dims(level), C = corners(level);
  const cx = Math.min(w - 1, Math.max(0, Math.floor(x))), cz = Math.min(h - 1, Math.max(0, Math.floor(z)));
  const u = Math.min(1, Math.max(0, x - cx)), v = Math.min(1, Math.max(0, z - cz)), i = (cz * w + cx) * 4;
  const dx = (C[i + 1] - C[i]) * (1 - v) + (C[i + 2] - C[i + 3]) * v;
  const dz = (C[i + 3] - C[i]) * (1 - u) + (C[i + 2] - C[i + 1]) * u;
  const l = Math.hypot(dx, 1, dz);
  return [-dx / l, 1 / l, -dz / l];
}

// -> [{ chunkId, mesh, bounds }], chunks row by row (chunkId = cz * chunksX + cx).
export function buildTerrain(level, chunkSize = 32, { colorOf = null } = {}) {
  const [w, h] = dims(level), C = corners(level), mat = level.material;
  const cols = level.colors || {};
  const colorFor = (m) => (colorOf ? colorOf(m) : cols[m] || null);
  const out = [], nx = Math.ceil(w / chunkSize), nz = Math.ceil(h / chunkSize);
  for (let cz = 0; cz < nz; cz++) for (let cx = 0; cx < nx; cx++) {
    const b = createBuilder();
    for (let z = cz * chunkSize; z < Math.min(h, (cz + 1) * chunkSize); z++) for (let x = cx * chunkSize; x < Math.min(w, (cx + 1) * chunkSize); x++) {
      const i = (z * w + x) * 4, m = mat ? mat[z * w + x] : GROUND;
      b.setColor(colorFor(m)).setAttr([m, 0, 0, 0]);
      b.poly([[x, C[i + 3], z + 1], [x + 1, C[i + 2], z + 1], [x + 1, C[i + 1], z], [x, C[i], z]]);
      // Walls on the east and south edges (the west and north ones belong to the neighbour).
      if (x + 1 < w) {
        const j = (z * w + x + 1) * 4, a0 = C[i + 1], a1 = C[i + 2], b0 = C[j], b1 = C[j + 3];
        if (a0 !== b0 || a1 !== b1) {
          const hi = a0 + a1 >= b0 + b1;
          b.setAttr([hi ? m : (mat ? mat[z * w + x + 1] : GROUND), 0, 0, 0]);
          const q = [[x + 1, b1, z + 1], [x + 1, b0, z], [x + 1, a0, z], [x + 1, a1, z + 1]];
          b.poly(hi ? q : q.reverse());
        }
      }
      if (z + 1 < h) {
        const j = ((z + 1) * w + x) * 4, a0 = C[i + 3], a1 = C[i + 2], b0 = C[j], b1 = C[j + 1];
        if (a0 !== b0 || a1 !== b1) {
          const hi = a0 + a1 >= b0 + b1;
          b.setAttr([hi ? m : (mat ? mat[(z + 1) * w + x] : GROUND), 0, 0, 0]);
          const q = [[x, b0, z + 1], [x + 1, b1, z + 1], [x + 1, a1, z + 1], [x, a0, z + 1]];
          b.poly(hi ? q : q.reverse());
        }
      }
    }
    const mesh = b.finish();
    out.push({ chunkId: cz * nx + cx, mesh, bounds: bounds(mesh) });
  }
  return out;
}
