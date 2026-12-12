// Extrude and sweep a 2D shape (ARCHITECTURE 2.5): walls, blades, roofs, wings, banners, roads, roots.
// Shapes are [[x, y], ...]; either winding is accepted. Concave caps are split by ear clipping
// (Eberly, "Triangulation by Ear Clipping", Geometric Tools 2002).
import { createBuilder } from './build.js';

const area = (s) => { let a = 0; for (let i = 0; i < s.length; i++) { const p = s[i], q = s[(i + 1) % s.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
export function ccw(shape) {
  const s = shape.map((p) => [p[0], p[1]]);
  return area(s) < 0 ? s.reverse() : s;
}

// Ear clipping for a simple counter-clockwise polygon -> [[i, j, k], ...].
export function triangulate(s) {
  const idx = s.map((_, i) => i), out = [];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inside = (p, a, b, c) => cross(a, b, p) >= -1e-12 && cross(b, c, p) >= -1e-12 && cross(c, a, p) >= -1e-12;
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
      const a = s[ia], b = s[ib], c = s[ic];
      if (cross(a, b, c) <= 1e-12) continue;
      let ear = true;
      for (const j of idx) {
        if (j === ia || j === ib || j === ic) continue;
        const p = s[j];
        if ((p[0] === a[0] && p[1] === a[1]) || (p[0] === b[0] && p[1] === b[1]) || (p[0] === c[0] && p[1] === c[1])) continue;
        if (inside(p, a, b, c)) { ear = false; break; }
      }
      if (!ear) continue;
      out.push([ia, ib, ic]); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) { out.push([idx[0], idx[1], idx[2]]); idx.splice(1, 1); } // degenerate input: fall back to a fan step
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}

// Move each corner of a counter-clockwise shape inward by d (mitred, capped at 3 d).
export function inset(s, d) {
  const n = s.length, out = [];
  for (let i = 0; i < n; i++) {
    const p = s[(i + n - 1) % n], c = s[i], q = s[(i + 1) % n];
    const e1 = norm2([c[0] - p[0], c[1] - p[1]]), e2 = norm2([q[0] - c[0], q[1] - c[1]]);
    const n1 = [-e1[1], e1[0]], n2 = [-e2[1], e2[0]];
    const m = [n1[0] + n2[0], n1[1] + n2[1]], k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    let x = (m[0] / Math.max(k, 1e-6)) * d, y = (m[1] / Math.max(k, 1e-6)) * d;
    const l = Math.hypot(x, y);
    if (l > 3 * d) { x *= (3 * d) / l; y *= (3 * d) / l; }
    out.push([c[0] + x, c[1] + y]);
  }
  return out;
}
const norm2 = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

// Extrude along Z, centred: from -depth/2 to +depth/2. bevel: chamfer width at both ends.
// steps: side rings between the ends.
export function extrude(shape, depth, { bevel = 0, steps = 1 } = {}) {
  const s = ccw(shape), n = s.length, z0 = -depth / 2, z1 = depth / 2;
  if (n < 3) throw new Error('extrude: shape needs 3 or more points');
  const b = createBuilder(), bv = Math.min(bevel, depth / 2 - 1e-6);
  const inner = bv > 0 ? inset(s, bv) : s;
  const lo = z0 + bv, hi = z1 - bv;
  const ring = (sh, z) => sh.map((p) => [p[0], p[1], z]);
  const side = (A, B) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.poly([A[i], A[j], B[j], B[i]]); } };
  if (bv > 0) side(ring(inner, z0), ring(s, lo));
  for (let k = 0; k < steps; k++) side(ring(s, lo + ((hi - lo) * k) / steps), ring(s, lo + ((hi - lo) * (k + 1)) / steps));
  if (bv > 0) side(ring(s, hi), ring(inner, z1));
  const tris = triangulate(inner);
  b.poly(ring(inner, z1), tris);
  b.poly(ring(inner, z0).reverse(), tris.map(([i, j, k]) => [n - 1 - i, n - 1 - k, n - 1 - j]));
  return b.finish();
}

// Sweep a shape along a 3D path with parallel-transport frames (no sudden flips).
// scale(t) and twist(t) (degrees) take t = 0..1 by path length. Ends are capped.
export function sweep(shape, path, { scale = null, twist = null, cap = true } = {}) {
  if (path.length < 2) throw new Error('sweep: path needs 2 or more points');
  const s = ccw(shape), n = s.length, m = path.length;
  const len = [0];
  for (let i = 1; i < m; i++) len.push(len[i - 1] + dist(path[i], path[i - 1]));
  const total = len[m - 1] || 1;
  const T = path.map((_, i) => norm3(sub(path[Math.min(i + 1, m - 1)], path[Math.max(i - 1, 0)])));
  let N = Math.abs(T[0][1]) < 0.9 ? norm3(cross([0, 1, 0], T[0])) : norm3(cross([1, 0, 0], T[0]));
  const rings = [];
  for (let i = 0; i < m; i++) {
    if (i > 0) { // rotate N by the turn from T[i-1] to T[i]
      const ax = cross(T[i - 1], T[i]), sn = Math.hypot(ax[0], ax[1], ax[2]), cs = dot(T[i - 1], T[i]);
      if (sn > 1e-9) N = rotate(N, [ax[0] / sn, ax[1] / sn, ax[2] / sn], Math.atan2(sn, cs));
      N = norm3(sub(N, mul(T[i], dot(N, T[i]))));
    }
    const B = cross(T[i], N), t = len[i] / total, k = scale ? scale(t) : 1;
    const tw = twist ? (twist(t) * Math.PI) / 180 : 0, c = Math.cos(tw), sn = Math.sin(tw);
    rings.push(s.map(([x0, y0]) => {
      const x = (x0 * c - y0 * sn) * k, y = (x0 * sn + y0 * c) * k;
      return [path[i][0] + N[0] * x + B[0] * y, path[i][1] + N[1] * x + B[1] * y, path[i][2] + N[2] * x + B[2] * y];
    }));
  }
  const b = createBuilder();
  for (let r = 0; r < m - 1; r++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    b.poly([rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i]]);
  }
  if (cap) {
    const tris = triangulate(s);
    b.poly(rings[m - 1], tris);
    b.poly(rings[0].slice().reverse(), tris.map(([i, j, k]) => [n - 1 - i, n - 1 - k, n - 1 - j]));
  }
  return b.finish();
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// Rodrigues rotation of v about unit axis k by angle a.
function rotate(v, k, a) {
  const c = Math.cos(a), s = Math.sin(a), kv = cross(k, v), d = dot(k, v);
  return [v[0] * c + kv[0] * s + k[0] * d * (1 - c), v[1] * c + kv[1] * s + k[1] * d * (1 - c), v[2] * c + kv[2] * s + k[2] * d * (1 - c)];
}
