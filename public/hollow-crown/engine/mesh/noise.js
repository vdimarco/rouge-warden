// Seeded value and simplex noise in 2D and 3D, and fbm (ARCHITECTURE 2.5). Pure.
// Simplex after Stefan Gustavson, "Simplex noise demystified" (2005). Outputs are in -1..1.
import { createRng } from '../core/index.js';

const G3 = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];
const F2 = 0.5 * (Math.sqrt(3) - 1), U2 = (3 - Math.sqrt(3)) / 6, F3 = 1 / 3, U3 = 1 / 6;

export function createNoise(seed = 1) {
  const r = createRng(seed).stream('noise'), p = new Uint8Array(512), perm = new Uint8Array(256);
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) { const j = r.int(0, i), t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const h2 = (x, y) => p[(x & 255) + p[y & 255]] / 255;
  const h3 = (x, y, z) => p[(x & 255) + p[(y & 255) + p[z & 255]]] / 255;
  const fade = (t) => t * t * (3 - 2 * t);

  function value2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), u = fade(x - xi), v = fade(y - yi);
    const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
  }
  function value3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
    const l = (a, b, t) => a + (b - a) * t;
    const f = (dz) => l(l(h3(xi, yi, zi + dz), h3(xi + 1, yi, zi + dz), u), l(h3(xi, yi + 1, zi + dz), h3(xi + 1, yi + 1, zi + dz), u), v);
    return l(f(0), f(1), w) * 2 - 1;
  }
  function simplex2(x, y) {
    const s = (x + y) * F2, i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * U2;
    const x0 = x - (i - t), y0 = y - (j - t), i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
    const x1 = x0 - i1 + U2, y1 = y0 - j1 + U2, x2 = x0 - 1 + 2 * U2, y2 = y0 - 1 + 2 * U2;
    const c = (gx, gy, gi) => { let q = 0.5 - gx * gx - gy * gy; if (q < 0) return 0; q *= q; const g = G3[gi % 12]; return q * q * (g[0] * gx + g[1] * gy); };
    const ii = i & 255, jj = j & 255;
    return 70 * (c(x0, y0, p[ii + p[jj]]) + c(x1, y1, p[ii + i1 + p[jj + j1]]) + c(x2, y2, p[ii + 1 + p[jj + 1]]));
  }
  function simplex3(x, y, z) {
    const s = (x + y + z) * F3, i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s), t = (i + j + k) * U3;
    const x0 = x - (i - t), y0 = y - (j - t), z0 = z - (k - t);
    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; } else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
    } else if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; } else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; } else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    const c = (gx, gy, gz, gi) => { let q = 0.6 - gx * gx - gy * gy - gz * gz; if (q < 0) return 0; q *= q; const g = G3[gi % 12]; return q * q * (g[0] * gx + g[1] * gy + g[2] * gz); };
    const ii = i & 255, jj = j & 255, kk = k & 255;
    return 32 * (c(x0, y0, z0, p[ii + p[jj + p[kk]]])
      + c(x0 - i1 + U3, y0 - j1 + U3, z0 - k1 + U3, p[ii + i1 + p[jj + j1 + p[kk + k1]]])
      + c(x0 - i2 + 2 * U3, y0 - j2 + 2 * U3, z0 - k2 + 2 * U3, p[ii + i2 + p[jj + j2 + p[kk + k2]]])
      + c(x0 - 1 + 3 * U3, y0 - 1 + 3 * U3, z0 - 1 + 3 * U3, p[ii + 1 + p[jj + 1 + p[kk + 1]]]));
  }
  const clamp1 = (v) => (v < -1 ? -1 : v > 1 ? 1 : v);
  // fbm: octaves of simplex, each at double frequency and half amplitude, normalised to -1..1.
  function fbm2(x, y, octaves = 4) {
    let sum = 0, amp = 1, norm = 0, f = 1;
    for (let o = 0; o < octaves; o++) { sum += amp * simplex2(x * f, y * f); norm += amp; amp *= 0.5; f *= 2; }
    return clamp1(sum / norm);
  }
  function fbm3(x, y, z, octaves = 4) {
    let sum = 0, amp = 1, norm = 0, f = 1;
    for (let o = 0; o < octaves; o++) { sum += amp * simplex3(x * f, y * f, z * f); norm += amp; amp *= 0.5; f *= 2; }
    return clamp1(sum / norm);
  }
  return { value2, value3, simplex2: (x, y) => clamp1(simplex2(x, y)), simplex3: (x, y, z) => clamp1(simplex3(x, y, z)), fbm2, fbm3 };
}
