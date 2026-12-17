// SDF graph and surface nets (ARCHITECTURE 2.5): creatures, rocks, roots, cliffs, tree canopies.
// Nodes are plain objects, so recipes stay data:
//   { sphere: r }  { box: [w,h,d] }  { roundBox: [w,h,d], r }  { capsule: h, r } (along y) or
//   { capsule: [[ax,ay,az],[bx,by,bz]], r }  { cone: [r, h] } (base at -h/2)  { torus: [R, r] }
//   { ellipsoid: [rx,ry,rz] }
//   { union: [..] }  { subtract: [a, b] }  { intersect: [..] }  { smoothUnion: [..], k }
//   { translate: [x,y,z], node }  { rotate: [degX,degY,degZ], node }  { scale: s, node }
//   { twist: k, node } (radians per unit y)  { bend: k, node }  { mirror: 'x'|'y'|'z', node }
//   { displace: { amount, freq, seed, octaves }, node }
// Distances after Inigo Quilez, "Distance functions" (iquilezles.org/articles/distfunctions).
// Meshing: naive surface nets after Mikola Lysenko, "Smooth Voxel Terrain (Part 2)" (0fps.net, 2012).
import { m4 } from '../core/index.js';
import { createBuilder, decimate as decimateMesh } from './build.js';
import { createNoise } from './noise.js';

// Helpers that make the node objects.
export const sdf = {
  sphere: (r) => ({ sphere: r }),
  box: (size) => ({ box: size }),
  roundBox: (size, r) => ({ roundBox: size, r }),
  capsule: (h, r) => ({ capsule: h, r }),
  cone: (r, h) => ({ cone: [r, h] }),
  torus: (R, r) => ({ torus: [R, r] }),
  ellipsoid: (radii) => ({ ellipsoid: radii }),
  union: (nodes) => ({ union: nodes }),
  subtract: (a, b) => ({ subtract: [a, b] }),
  intersect: (nodes) => ({ intersect: nodes }),
  smoothUnion: (nodes, k) => ({ smoothUnion: nodes, k }),
  translate: (t, node) => ({ translate: t, node }),
  rotate: (deg, node) => ({ rotate: deg, node }),
  scale: (s, node) => ({ scale: s, node }),
  twist: (k, node) => ({ twist: k, node }),
  bend: (k, node) => ({ bend: k, node }),
  mirror: (axis, node) => ({ mirror: axis, node }),
  displace: (opts, node) => ({ displace: opts, node }),
};

const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
const AX = { x: 0, y: 1, z: 2 };

// node -> f(x, y, z) -> signed distance (negative inside).
export function compileSdf(node) {
  if (typeof node === 'function') return node;
  if (node.sphere !== undefined) { const r = node.sphere; return (x, y, z) => len3(x, y, z) - r; }
  if (node.box !== undefined || node.roundBox !== undefined) {
    const s = node.box || node.roundBox, r = node.roundBox ? node.r || 0 : 0;
    const bx = s[0] / 2 - r, by = s[1] / 2 - r, bz = s[2] / 2 - r;
    return (x, y, z) => {
      const qx = Math.abs(x) - bx, qy = Math.abs(y) - by, qz = Math.abs(z) - bz;
      return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
    };
  }
  if (node.capsule !== undefined) {
    const r = node.r, c = node.capsule;
    const a = Array.isArray(c) ? c[0] : [0, -c / 2, 0], b = Array.isArray(c) ? c[1] : [0, c / 2, 0];
    const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2], bb = bax * bax + bay * bay + baz * baz || 1;
    return (x, y, z) => {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      const h = Math.min(1, Math.max(0, (px * bax + py * bay + pz * baz) / bb));
      return len3(px - bax * h, py - bay * h, pz - baz * h) - r;
    };
  }
  if (node.cone !== undefined) { // capped cone, Quilez sdCappedCone with r2 = 0 unless given
    const r1 = node.cone[0], hh = node.cone[1] / 2, r2 = node.cone[2] || 0;
    const k1x = r2, k1y = hh, k2x = r2 - r1, k2y = 2 * hh, k2 = k2x * k2x + k2y * k2y;
    return (x, y, z) => {
      const qx = Math.sqrt(x * x + z * z), qy = y;
      const cax = qx - Math.min(qx, qy < 0 ? r1 : r2), cay = Math.abs(qy) - hh;
      const t = Math.min(1, Math.max(0, ((k1x - qx) * k2x + (k1y - qy) * k2y) / k2));
      const cbx = qx - k1x + k2x * t, cby = qy - k1y + k2y * t;
      const s = cbx < 0 && cay < 0 ? -1 : 1;
      return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby));
    };
  }
  if (node.torus !== undefined) { const [R, r] = node.torus; return (x, y, z) => Math.hypot(Math.hypot(x, z) - R, y) - r; }
  if (node.ellipsoid !== undefined) {
    const [a, b, c] = node.ellipsoid;
    return (x, y, z) => {
      const k0 = len3(x / a, y / b, z / c), k1 = len3(x / (a * a), y / (b * b), z / (c * c));
      return k1 > 1e-12 ? (k0 * (k0 - 1)) / k1 : -Math.min(a, b, c);
    };
  }
  if (node.union) { const fs = node.union.map(compileSdf); return (x, y, z) => { let d = Infinity; for (const f of fs) d = Math.min(d, f(x, y, z)); return d; }; }
  if (node.intersect) { const fs = node.intersect.map(compileSdf); return (x, y, z) => { let d = -Infinity; for (const f of fs) d = Math.max(d, f(x, y, z)); return d; }; }
  if (node.subtract) { const a = compileSdf(node.subtract[0]), b = compileSdf(node.subtract[1]); return (x, y, z) => Math.max(a(x, y, z), -b(x, y, z)); }
  if (node.smoothUnion) {
    const fs = node.smoothUnion.map(compileSdf), k = node.k || 0.1;
    return (x, y, z) => {
      let d = fs[0](x, y, z);
      for (let i = 1; i < fs.length; i++) {
        const e = fs[i](x, y, z), h = Math.min(1, Math.max(0, 0.5 + (0.5 * (e - d)) / k));
        d = e + (d - e) * h - k * h * (1 - h);
      }
      return d;
    };
  }
  if (node.translate) { const f = compileSdf(node.node), [tx, ty, tz] = node.translate; return (x, y, z) => f(x - tx, y - ty, z - tz); }
  if (node.rotate) {
    const f = compileSdf(node.node), d = Math.PI / 180;
    const m = m4.fromEuler(m4.create(), node.rotate[0] * d, node.rotate[1] * d, node.rotate[2] * d);
    // inverse of a rotation = transpose: p_local = R^T p
    return (x, y, z) => f(m[0] * x + m[1] * y + m[2] * z, m[4] * x + m[5] * y + m[6] * z, m[8] * x + m[9] * y + m[10] * z);
  }
  if (node.scale !== undefined) { const f = compileSdf(node.node), s = node.scale; return (x, y, z) => f(x / s, y / s, z / s) * s; }
  if (node.twist !== undefined) {
    const f = compileSdf(node.node), k = node.twist;
    return (x, y, z) => { const c = Math.cos(k * y), s = Math.sin(k * y); return f(c * x - s * z, y, s * x + c * z) * 0.9; };
  }
  if (node.bend !== undefined) {
    const f = compileSdf(node.node), k = node.bend;
    return (x, y, z) => { const c = Math.cos(k * x), s = Math.sin(k * x); return f(c * x - s * y, s * x + c * y, z) * 0.9; };
  }
  if (node.mirror) {
    const f = compileSdf(node.node), a = AX[node.mirror];
    return (x, y, z) => f(a === 0 ? Math.abs(x) : x, a === 1 ? Math.abs(y) : y, a === 2 ? Math.abs(z) : z);
  }
  if (node.displace) {
    const f = compileSdf(node.node), o = node.displace, n = createNoise(o.seed || 1), fr = o.freq || 1, oct = o.octaves || 3, amt = o.amount || 0.1;
    return (x, y, z) => f(x, y, z) + amt * n.fbm3(x * fr, y * fr, z * fr, oct);
  }
  throw new Error('sdf: unknown node ' + JSON.stringify(Object.keys(node)));
}

// Conservative bounds of a node: { min, max }.
export function sdfBounds(node) {
  const B = (h) => ({ min: [-h[0], -h[1], -h[2]], max: [h[0], h[1], h[2]] });
  const all = (list) => list.map(sdfBounds).reduce((a, b) => ({ min: a.min.map((v, i) => Math.min(v, b.min[i])), max: a.max.map((v, i) => Math.max(v, b.max[i])) }));
  const grow = (b, d) => ({ min: b.min.map((v) => v - d), max: b.max.map((v) => v + d) });
  if (node.sphere !== undefined) return B([node.sphere, node.sphere, node.sphere]);
  if (node.box || node.roundBox) { const s = node.box || node.roundBox; return B([s[0] / 2, s[1] / 2, s[2] / 2]); }
  if (node.capsule !== undefined) {
    const c = node.capsule, r = node.r;
    if (!Array.isArray(c)) return B([r, c / 2 + r, r]);
    return { min: [0, 1, 2].map((i) => Math.min(c[0][i], c[1][i]) - r), max: [0, 1, 2].map((i) => Math.max(c[0][i], c[1][i]) + r) };
  }
  if (node.cone) { const r = Math.max(node.cone[0], node.cone[2] || 0); return B([r, node.cone[1] / 2, r]); }
  if (node.torus) { const [R, r] = node.torus; return B([R + r, r, R + r]); }
  if (node.ellipsoid) return B(node.ellipsoid);
  if (node.union || node.intersect) return all(node.union || node.intersect);
  if (node.subtract) return sdfBounds(node.subtract[0]);
  if (node.smoothUnion) return grow(all(node.smoothUnion), node.k || 0.1);
  if (node.translate) { const b = sdfBounds(node.node), t = node.translate; return { min: b.min.map((v, i) => v + t[i]), max: b.max.map((v, i) => v + t[i]) }; }
  if (node.rotate) {
    const b = sdfBounds(node.node), d = Math.PI / 180, m = m4.fromEuler(m4.create(), node.rotate[0] * d, node.rotate[1] * d, node.rotate[2] * d);
    const out = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (let c = 0; c < 8; c++) {
      const p = [c & 1 ? b.max[0] : b.min[0], c & 2 ? b.max[1] : b.min[1], c & 4 ? b.max[2] : b.min[2]];
      for (let a = 0; a < 3; a++) { const v = m[a] * p[0] + m[4 + a] * p[1] + m[8 + a] * p[2]; out.min[a] = Math.min(out.min[a], v); out.max[a] = Math.max(out.max[a], v); }
    }
    return out;
  }
  if (node.scale !== undefined) { const b = sdfBounds(node.node); return { min: b.min.map((v) => v * node.scale), max: b.max.map((v) => v * node.scale) }; }
  if (node.twist !== undefined || node.bend !== undefined) {
    const b = sdfBounds(node.node), r = Math.max(...b.min.map(Math.abs), ...b.max.map(Math.abs));
    return node.twist !== undefined ? { min: [-r, b.min[1], -r], max: [r, b.max[1], r] } : B([r, r, Math.max(-b.min[2], b.max[2])]);
  }
  if (node.mirror) { const b = sdfBounds(node.node), a = AX[node.mirror], m = Math.max(Math.abs(b.min[a]), Math.abs(b.max[a])); b.min[a] = -m; b.max[a] = m; return b; }
  if (node.displace) return grow(sdfBounds(node.node), Math.abs(node.displace.amount || 0.1));
  throw new Error('sdf: no bounds for ' + JSON.stringify(Object.keys(node)));
}

// Mesh an SDF with naive surface nets. bounds: { min, max } or null (from the node).
// voxel: grid step. opts.decimate: angle in degrees for flat-face merging (0 = off).
// Output is flat shaded: each quad is split on its shorter diagonal into two facets.
export function meshSdf(node, bounds, voxel, { decimate = 0 } = {}) {
  const f = compileSdf(node), bb = bounds || sdfBounds(node), pad = 2;
  const o = bb.min.map((v) => v - pad * voxel);
  const n = [0, 1, 2].map((a) => Math.ceil((bb.max[a] - bb.min[a]) / voxel) + 1 + 2 * pad);
  if (n[0] * n[1] * n[2] > 4e6) throw new Error('sdf: grid too large, raise the voxel size');
  const [nx, ny, nz] = n, sx = 1, sy = nx, sz = nx * ny;
  const val = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    val[i + j * sy + k * sz] = f(o[0] + i * voxel, o[1] + j * voxel, o[2] + k * voxel);
  }
  // One vertex per cell that the surface crosses: the mean of its edge crossings.
  const cellV = new Int32Array((nx - 1) * (ny - 1) * nz).fill(-1);
  const cid = (i, j, k) => i + j * (nx - 1) + k * (nx - 1) * (ny - 1);
  const V = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float64Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0;
    for (let c = 0; c < 8; c++) { cv[c] = val[i + (c & 1) + (j + ((c >> 1) & 1)) * sy + (k + (c >> 2)) * sz]; if (cv[c] < 0) inside++; }
    if (inside === 0 || inside === 8) continue;
    let px = 0, py = 0, pz = 0, m = 0;
    for (const [a, b] of E) {
      if ((cv[a] < 0) === (cv[b] < 0)) continue;
      const t = cv[a] / (cv[a] - cv[b]);
      px += (a & 1) + t * ((b & 1) - (a & 1)); py += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1)); pz += (a >> 2) + t * ((b >> 2) - (a >> 2));
      m++;
    }
    cellV[cid(i, j, k)] = V.length / 3;
    V.push(o[0] + (i + px / m) * voxel, o[1] + (j + py / m) * voxel, o[2] + (k + pz / m) * voxel);
  }
  // One quad per grid edge with a sign change, joining the 4 cells round that edge.
  const b = createBuilder(), pt = (v) => [V[v * 3], V[v * 3 + 1], V[v * 3 + 2]];
  const step = [sx, sy, sz];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const g = i + j * sy + k * sz, here = val[g] < 0;
    for (let a = 0; a < 3; a++) {
      if ((val[g + step[a]] < 0) === here) continue;
      const u = (a + 1) % 3, w = (a + 2) % 3, c = [i, j, k];
      const at = (du, dw) => { const q = c.slice(); q[u] -= du; q[w] -= dw; return cellV[cid(q[0], q[1], q[2])]; };
      let q = [at(1, 1), at(0, 1), at(0, 0), at(1, 0)];
      if (!here) q = q.reverse();
      const P = q.map(pt);
      const d02 = dist2(P[0], P[2]), d13 = dist2(P[1], P[3]);
      if (d02 <= d13) { b.poly([P[0], P[1], P[2]]); b.poly([P[0], P[2], P[3]]); }
      else { b.poly([P[0], P[1], P[3]]); b.poly([P[1], P[2], P[3]]); }
    }
  }
  const mesh = b.finish();
  return decimate ? decimateMesh(mesh, decimate) : mesh;
}
const dist2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
