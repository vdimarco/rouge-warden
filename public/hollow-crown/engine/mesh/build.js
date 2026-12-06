// Mesh primitives and ops (ARCHITECTURE 2.5). Pure: runs in node.
// Mesh = { positions: Float32Array(3n), normals: Float32Array(3n), colors: Uint8Array(4n) RGBA,
//          attrs: Uint8Array(4n) (material, bone0, bone1, weight1), indices: Uint16Array | Uint32Array }.
// Color alpha 255 = plain surface; lower alpha = emissive (strength 1 - a / 255), as render/meshes.js reads it.
// Faces wind counter-clockwise seen from outside. Every primitive is centred on the origin.
// Default shading is flat: each polygon keeps its own corners, so faces read as crisp facets.
import { hex } from '../core/index.js';

const WHITE = [255, 255, 255, 255];
const NO_ATTR = [0, 0, 0, 0];

// Color input: '#rrggbb', [r,g,b] / [r,g,b,a] in 0..255. -> [r,g,b,a] bytes.
export function toRGBA(c, alpha = 255) {
  if (c == null) return WHITE.slice();
  if (typeof c === 'string') { const v = hex(c); return [Math.round(v[0] * 255), Math.round(v[1] * 255), Math.round(v[2] * 255), alpha]; }
  return [c[0] | 0, c[1] | 0, c[2] | 0, c.length > 3 ? c[3] | 0 : alpha];
}

// ---------- builder: polygons in, flat mesh out ----------
// Each polygon gets its own corners and its Newell normal; it is split into a fan, or into
// the triangles given (for concave caps).
export function createBuilder() {
  const P = [], N = [], C = [], A = [], I = [];
  let color = WHITE, attr = NO_ATTR;
  const b = {
    setColor(c) { color = c ? toRGBA(c) : WHITE; return b; },
    setAttr(a) { attr = a || NO_ATTR; return b; },
    // pts: [[x,y,z], ...] counter-clockwise from outside. tris: optional [[i,j,k], ...] into pts.
    poly(pts, tris) {
      if (!tris) {
        pts = dedupe(pts);
        if (pts.length < 3) return b;
      }
      const n = newell(pts);
      if (!n) return b;
      const base = P.length / 3;
      for (const p of pts) {
        P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]);
        C.push(color[0], color[1], color[2], color[3]); A.push(attr[0], attr[1], attr[2], attr[3]);
      }
      if (tris) for (const t of tris) I.push(base + t[0], base + t[1], base + t[2]);
      else for (let i = 1; i < pts.length - 1; i++) I.push(base, base + i, base + i + 1);
      return b;
    },
    // Quad or triangle; a quad with two equal corners becomes a triangle.
    quad(a, c, d, e) { return b.poly(e ? [a, c, d, e] : [a, c, d]); },
    finish() { return makeMesh(P, N, C, A, I); },
  };
  return b;
}

export function makeMesh(P, N, C, A, I) {
  const n = P.length / 3;
  return {
    positions: Float32Array.from(P),
    normals: Float32Array.from(N),
    colors: Uint8Array.from(C),
    attrs: Uint8Array.from(A),
    indices: n > 65535 ? Uint32Array.from(I) : Uint16Array.from(I),
  };
}

function dedupe(pts) {
  const out = [];
  for (const p of pts) {
    const q = out[out.length - 1];
    if (!q || !same(p, q)) out.push(p);
  }
  while (out.length > 1 && same(out[0], out[out.length - 1])) out.pop();
  return out;
}
const same = (p, q) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9 && Math.abs(p[2] - q[2]) < 1e-9;

// Newell's method: robust normal of a (maybe slightly bent) polygon.
function newell(pts) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], c = pts[(i + 1) % pts.length];
    x += (a[1] - c[1]) * (a[2] + c[2]);
    y += (a[2] - c[2]) * (a[0] + c[0]);
    z += (a[0] - c[0]) * (a[1] + c[1]);
  }
  const l = Math.hypot(x, y, z);
  return l > 1e-12 ? [x / l, y / l, z / l] : null;
}

// ---------- primitives ----------
export function box(w, h, d) {
  const x = w / 2, y = h / 2, z = d / 2, b = createBuilder();
  b.quad([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]);
  b.quad([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]);
  b.quad([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]);
  b.quad([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]);
  b.quad([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]);
  b.quad([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]);
  return b.finish();
}

// Box with rounded edges: a cube grid whose corner cells bend round on radius r (seg steps per corner).
export function roundBox(w, h, d, r, seg = 2) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const e = [w / 2 - r, h / 2 - r, d / 2 - r];
  const steps = [];
  for (let i = 0; i <= seg; i++) steps.push([-1, -1 + i / seg]);
  for (let i = 0; i <= seg; i++) steps.push([1, i / seg]);
  const pt = (s, t) => { // s: side signs, t: direction on the unit cube surface
    const l = Math.hypot(t[0], t[1], t[2]);
    return [s[0] * e[0] + (r * t[0]) / l, s[1] * e[1] + (r * t[1]) / l, s[2] * e[2] + (r * t[2]) / l];
  };
  const b = createBuilder();
  for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3;
    const at = (i, j) => {
      const s = [0, 0, 0], t = [0, 0, 0];
      s[ax] = sg; t[ax] = sg; s[u] = steps[i][0]; t[u] = steps[i][1]; s[v] = steps[j][0]; t[v] = steps[j][1];
      return pt(s, t);
    };
    for (let i = 0; i < steps.length - 1; i++) for (let j = 0; j < steps.length - 1; j++) {
      const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      b.poly(sg > 0 ? q : q.reverse());
    }
  }
  return b.finish();
}

// Revolve helper shared with lathe.js: rings of a profile [[r, y], ...] from bottom to top.
// split: cut each facet into this many columns along its flat chord (faces stay planar, so the
// silhouette and the facet look do not change); paint patterns then get room to follow the surface.
// With split > 1 the caps are fans from the centre, so no cap triangle is a sliver.
export function revolve(profile, seg, { cap = true, twist = 0, start = 0, split = 1, b = createBuilder() } = {}) {
  const tw = (twist * Math.PI) / 180, sp = Math.max(1, split | 0);
  const y0 = profile[0][1], y1 = profile[profile.length - 1][1], span = y1 - y0 || 1;
  const ring = (k) => {
    const [r, y] = profile[k], off = (tw * (y - y0)) / span, corner = [], out = [];
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2 + off + start;
      corner.push([Math.sin(a) * r, y, Math.cos(a) * r]);
    }
    for (let i = 0; i < seg; i++) {
      const p = corner[i], q = corner[(i + 1) % seg];
      for (let s = 0; s < sp; s++) { const t = s / sp; out.push([p[0] + (q[0] - p[0]) * t, y, p[2] + (q[2] - p[2]) * t]); }
    }
    return out;
  };
  const rings = profile.map((_, k) => ring(k)), n = seg * sp;
  for (let k = 0; k < profile.length - 1; k++) {
    const A = rings[k], B = rings[k + 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      b.poly([A[i], A[j], B[j], B[i]]);
    }
  }
  if (cap) {
    const ends = [[0, -1], [profile.length - 1, 1]];
    for (const [k, dir] of ends) {
      if (profile[k][0] <= 1e-9) continue;
      const R = rings[k];
      if (sp === 1) { b.poly(dir < 0 ? R.slice().reverse() : R.slice()); continue; }
      const c = [0, profile[k][1], 0];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.poly(dir < 0 ? [c, R[j], R[i]] : [c, R[i], R[j]]); }
    }
  }
  return b;
}

export function cylinder(r, h, seg = 8) { return revolve([[r, -h / 2], [r, h / 2]], seg).finish(); }
export function cone(r, h, seg = 8) { return revolve([[r, -h / 2], [0, h / 2]], seg).finish(); }

// Capsule: straight middle of length h plus two hemispheres of ceil(seg / 4) rings each.
export function capsule(r, h, seg = 8) {
  const R = Math.max(1, Math.ceil(seg / 4)), prof = [[0, -h / 2 - r]];
  for (let i = 1; i <= R; i++) { const a = -Math.PI / 2 + (Math.PI / 2) * (i / R); prof.push([r * Math.cos(a), -h / 2 + r * Math.sin(a)]); }
  for (let i = R; i >= 1; i--) { const a = Math.PI / 2 - (Math.PI / 2) * (i / R); prof.push([r * Math.cos(a), h / 2 + r * Math.sin(a)]); }
  prof.push([0, h / 2 + r]);
  return revolve(prof, seg).finish();
}

// Icosphere: 20 faces, each split in 4 per level, points pushed to radius r.
export function sphere(r, level = 1) {
  const t = (1 + Math.sqrt(5)) / 2;
  let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const norm = (p) => { const l = Math.hypot(p[0], p[1], p[2]); return [p[0] / l, p[1] / l, p[2] / l]; };
  V = V.map(norm);
  for (let l = 0; l < level; l++) {
    const mid = new Map(), F2 = [];
    const m = (a, b) => {
      const k = a < b ? a + '_' + b : b + '_' + a;
      let i = mid.get(k);
      if (i === undefined) { i = V.length; V.push(norm([(V[a][0] + V[b][0]) / 2, (V[a][1] + V[b][1]) / 2, (V[a][2] + V[b][2]) / 2])); mid.set(k, i); }
      return i;
    };
    for (const [a, b, c] of F) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); F2.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    F = F2;
  }
  const b = createBuilder();
  for (const f of F) b.poly(f.map((i) => [V[i][0] * r, V[i][1] * r, V[i][2] * r]));
  return b.finish();
}

// Torus around +Y: seg around the ring, seg2 around the tube.
export function torus(R, r, seg = 12, seg2 = 6) {
  const b = createBuilder();
  const p = (i, j) => {
    const a = (i / seg) * Math.PI * 2, c = (j / seg2) * Math.PI * 2, rr = R + r * Math.cos(c);
    return [Math.sin(a) * rr, r * Math.sin(c), Math.cos(a) * rr];
  };
  for (let i = 0; i < seg; i++) for (let j = 0; j < seg2; j++) b.poly([p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]);
  return b.finish();
}

// Wedge: full w x d base, sloping from the front bottom edge (+z) up to the back top edge (-z).
export function wedge(w, h, d) {
  const x = w / 2, y = h / 2, z = d / 2, b = createBuilder();
  b.quad([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]);
  b.quad([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]);
  b.quad([-x, -y, z], [x, -y, z], [x, y, -z], [-x, y, -z]);
  b.poly([[x, -y, z], [x, -y, -z], [x, y, -z]]);
  b.poly([[-x, -y, -z], [-x, -y, z], [-x, y, -z]]);
  return b.finish();
}

// Flat grid on y = 0, facing up, div x div cells, shared corners (an open sheet, not a solid).
export function plane(w, d, div = 1) {
  const P = [], N = [], C = [], A = [], I = [];
  for (let j = 0; j <= div; j++) for (let i = 0; i <= div; i++) {
    P.push((i / div - 0.5) * w, 0, (j / div - 0.5) * d); N.push(0, 1, 0); C.push(...WHITE); A.push(...NO_ATTR);
  }
  for (let j = 0; j < div; j++) for (let i = 0; i < div; i++) {
    const a = j * (div + 1) + i, c = a + div + 1;
    I.push(a, c, a + 1, a + 1, c, c + 1);
  }
  return makeMesh(P, N, C, A, I);
}

// ---------- ops ----------
export function merge(...meshes) {
  meshes = meshes.flat().filter(Boolean);
  let nv = 0, ni = 0;
  for (const m of meshes) { nv += m.positions.length / 3; ni += m.indices.length; }
  const out = {
    positions: new Float32Array(nv * 3), normals: new Float32Array(nv * 3), colors: new Uint8Array(nv * 4),
    attrs: new Uint8Array(nv * 4), indices: nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni),
  };
  let v = 0, i = 0;
  for (const m of meshes) {
    out.positions.set(m.positions, v * 3); out.normals.set(m.normals, v * 3);
    out.colors.set(m.colors, v * 4); out.attrs.set(m.attrs, v * 4);
    for (let k = 0; k < m.indices.length; k++) out.indices[i + k] = m.indices[k] + v;
    v += m.positions.length / 3; i += m.indices.length;
  }
  return out;
}

export function clone(m) {
  return { positions: m.positions.slice(), normals: m.normals.slice(), colors: m.colors.slice(), attrs: m.attrs.slice(), indices: m.indices.slice() };
}

// Apply a column-major 4x4 matrix. Normals use the inverse transpose; a mirroring matrix flips winding.
export function transform(mesh, m) {
  const out = clone(mesh), P = out.positions, N = out.normals;
  const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], k = m[10];
  // cofactor matrix = det * inverse transpose of the 3x3 part
  const c00 = e * k - f * h, c01 = f * g - d * k, c02 = d * h - e * g;
  const c10 = c * h - b * k, c11 = a * k - c * g, c12 = b * g - a * h;
  const c20 = b * f - c * e, c21 = c * d - a * f, c22 = a * e - b * d;
  const det = a * c00 + b * c01 + c * c02, s = det < 0 ? -1 : 1;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    P[i] = a * x + d * y + g * z + m[12]; P[i + 1] = b * x + e * y + h * z + m[13]; P[i + 2] = c * x + f * y + k * z + m[14];
    const nx = N[i], ny = N[i + 1], nz = N[i + 2];
    let ox = (c00 * nx + c10 * ny + c20 * nz) * s, oy = (c01 * nx + c11 * ny + c21 * nz) * s, oz = (c02 * nx + c12 * ny + c22 * nz) * s;
    const l = Math.hypot(ox, oy, oz) || 1;
    N[i] = ox / l; N[i + 1] = oy / l; N[i + 2] = oz / l;
  }
  if (det < 0) flipWinding(out.indices);
  return out;
}

function flipWinding(I) { for (let t = 0; t < I.length; t += 3) { const x = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = x; } }

const AXIS = { x: 0, y: 1, z: 2 };
export function mirror(mesh, axis = 'x') {
  const s = [1, 1, 1]; s[typeof axis === 'number' ? axis : AXIS[axis]] = -1;
  const m = new Float32Array(16); m[0] = s[0]; m[5] = s[1]; m[10] = s[2]; m[15] = 1;
  return transform(mesh, m);
}

// One set of corners per triangle, normal from the triangle.
export function flatNormals(mesh) {
  const I = mesh.indices, n = I.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Uint8Array(n * 4), A = new Uint8Array(n * 4);
  for (let t = 0; t < n; t += 3) {
    const fn = triNormal(mesh.positions, I[t], I[t + 1], I[t + 2]);
    for (let k = 0; k < 3; k++) {
      const v = I[t + k], o = t + k;
      P[o * 3] = mesh.positions[v * 3]; P[o * 3 + 1] = mesh.positions[v * 3 + 1]; P[o * 3 + 2] = mesh.positions[v * 3 + 2];
      N[o * 3] = fn[0]; N[o * 3 + 1] = fn[1]; N[o * 3 + 2] = fn[2];
      C.set(mesh.colors.subarray(v * 4, v * 4 + 4), o * 4); A.set(mesh.attrs.subarray(v * 4, v * 4 + 4), o * 4);
    }
  }
  const idx = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  return { positions: P, normals: N, colors: C, attrs: A, indices: idx };
}

function triNormal(P, a, b, c) {
  const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
  const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

// Weld by position: -> { ids: Int32Array (vertex -> point), points: Float64Array, count }.
// Positions are rounded to eps; a numeric hash of the rounded ints finds equal points.
export function weld(mesh, eps = 1e-5) {
  const n = mesh.positions.length / 3, map = new Map(), ids = new Int32Array(n), pts = [], r = new Float64Array(n * 3);
  for (let i = 0; i < n * 3; i++) r[i] = Math.round(mesh.positions[i] / eps);
  for (let i = 0; i < n; i++) {
    const x = r[i * 3], y = r[i * 3 + 1], z = r[i * 3 + 2];
    const h = (Math.imul((x | 0) ^ Math.imul(y | 0, 73856093), 19349663) ^ Math.imul(z | 0, 83492791)) | 0;
    let list = map.get(h), v = -1;
    if (list) { for (const k of list) if (r[k * 3] === x && r[k * 3 + 1] === y && r[k * 3 + 2] === z) { v = ids[k]; break; } } else { list = []; map.set(h, list); }
    if (v < 0) { v = pts.length / 3; pts.push(mesh.positions[i * 3], mesh.positions[i * 3 + 1], mesh.positions[i * 3 + 2]); list.push(i); }
    ids[i] = v;
  }
  return { ids, points: Float64Array.from(pts), count: pts.length / 3 };
}

// Smooth shading: each corner averages the normals of the faces at its position that lie within
// angleDeg of its own face, weighted by the face's corner angle there (Thurmer and Wuthrich 1998,
// "Computing vertex normals from polygonal facets"), so a quad split in two triangles counts once,
// not twice. Identical corners are then shared again.
export function smoothNormals(mesh, angleDeg = 45) {
  const f = flatNormals(mesh), { ids, count } = weld(f), I = f.indices, nt = I.length / 3;
  const cosA = Math.cos((angleDeg * Math.PI) / 180), P = f.positions;
  const cornerAngle = new Float64Array(nt * 3), byPoint = Array.from({ length: count }, () => []);
  for (let t = 0; t < nt; t++) {
    for (let k = 0; k < 3; k++) {
      const a = t * 3 + k, b = t * 3 + ((k + 1) % 3), c = t * 3 + ((k + 2) % 3);
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
      const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
      const d = (ux * vx + uy * vy + uz * vz) / ((Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz)) || 1);
      cornerAngle[a] = Math.acos(Math.max(-1, Math.min(1, d)));
      byPoint[ids[a]].push(a);
    }
  }
  const N = f.normals.slice();
  for (let v = 0; v < I.length; v++) {
    const t0 = (v / 3) | 0;
    let x = 0, y = 0, z = 0;
    for (const c of byPoint[ids[v]]) {
      const t = (c / 3) | 0;
      const d = f.normals[t * 9] * f.normals[t0 * 9] + f.normals[t * 9 + 1] * f.normals[t0 * 9 + 1] + f.normals[t * 9 + 2] * f.normals[t0 * 9 + 2];
      if (d >= cosA - 1e-9) { const w = cornerAngle[c]; x += f.normals[t * 9] * w; y += f.normals[t * 9 + 1] * w; z += f.normals[t * 9 + 2] * w; }
    }
    const l = Math.hypot(x, y, z);
    if (l > 1e-12) { N[v * 3] = x / l; N[v * 3 + 1] = y / l; N[v * 3 + 2] = z / l; }
  }
  f.normals.set(N);
  return compact(f);
}

// Share corners that are equal in every attribute (normals compared to 4 decimals).
// A numeric hash finds candidates; a full compare settles them (string keys were the slow part).
export function compact(mesh) {
  const n = mesh.positions.length / 3, P = mesh.positions, N = mesh.normals, C = mesh.colors, A = mesh.attrs;
  const pb = new Uint32Array(P.buffer, P.byteOffset, P.length), q = new Int32Array(n * 3);
  for (let i = 0; i < n * 3; i++) q[i] = Math.round(N[i] * 10000);
  const c32 = new Uint32Array(n), a32 = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    c32[i] = (C[i * 4] | (C[i * 4 + 1] << 8) | (C[i * 4 + 2] << 16) | (C[i * 4 + 3] << 24)) >>> 0;
    a32[i] = (A[i * 4] | (A[i * 4 + 1] << 8) | (A[i * 4 + 2] << 16) | (A[i * 4 + 3] << 24)) >>> 0;
  }
  const equal = (i, j) => pb[i * 3] === pb[j * 3] && pb[i * 3 + 1] === pb[j * 3 + 1] && pb[i * 3 + 2] === pb[j * 3 + 2]
    && q[i * 3] === q[j * 3] && q[i * 3 + 1] === q[j * 3 + 1] && q[i * 3 + 2] === q[j * 3 + 2] && c32[i] === c32[j] && a32[i] === a32[j];
  const map = new Map(), remap = new Int32Array(n), keep = [];
  for (let i = 0; i < n; i++) {
    let h = 2166136261;
    const mix = (v) => { h = Math.imul(h ^ v, 16777619); };
    mix(pb[i * 3]); mix(pb[i * 3 + 1]); mix(pb[i * 3 + 2]); mix(q[i * 3]); mix(q[i * 3 + 1]); mix(q[i * 3 + 2]); mix(c32[i]); mix(a32[i]);
    let list = map.get(h), v = -1;
    if (list) { for (const k of list) if (equal(keep[k], i)) { v = k; break; } } else { list = []; map.set(h, list); }
    if (v < 0) { v = keep.length; keep.push(i); list.push(v); }
    remap[i] = v;
  }
  const m = keep.length, Po = new Float32Array(m * 3), No = new Float32Array(m * 3), Co = new Uint8Array(m * 4), Ao = new Uint8Array(m * 4);
  keep.forEach((i, k) => {
    Po.set(P.subarray(i * 3, i * 3 + 3), k * 3); No.set(N.subarray(i * 3, i * 3 + 3), k * 3);
    Co.set(C.subarray(i * 4, i * 4 + 4), k * 4); Ao.set(A.subarray(i * 4, i * 4 + 4), k * 4);
  });
  const I = m > 65535 ? new Uint32Array(mesh.indices.length) : new Uint16Array(mesh.indices.length);
  for (let t = 0; t < I.length; t++) I[t] = remap[mesh.indices[t]];
  return { positions: Po, normals: No, colors: Co, attrs: Ao, indices: I };
}

// Polygons of a flat mesh (one corner set per triangle, as flatNormals gives): the builder splits each
// polygon into a fan, so a triangle joins the one before it when both have the same normal, the same
// fan corner and share the fan edge. -> Int32Array (triangle -> group id), group count.
// Painting per polygon, not per triangle, keeps a quad one color (no diagonal half-quad patches).
export function faceGroups(flat) {
  const P = flat.positions, N = flat.normals, nt = flat.indices.length / 3, gid = new Int32Array(nt);
  const eq = (a, b) => Math.abs(P[a * 3] - P[b * 3]) < 1e-7 && Math.abs(P[a * 3 + 1] - P[b * 3 + 1]) < 1e-7 && Math.abs(P[a * 3 + 2] - P[b * 3 + 2]) < 1e-7;
  let g = -1;
  for (let t = 0; t < nt; t++) {
    const a = t * 3, p = a - 3;
    const join = t > 0 && eq(a, p) && eq(a + 1, p + 2)
      && Math.abs(N[a * 3] - N[p * 3]) < 1e-4 && Math.abs(N[a * 3 + 1] - N[p * 3 + 1]) < 1e-4 && Math.abs(N[a * 3 + 2] - N[p * 3 + 2]) < 1e-4;
    gid[t] = join ? g : ++g;
  }
  return { gid, count: g + 1 };
}

// Area-weighted centre and normal of each face group. -> { centre: Float64Array(3g), normal: Float64Array(3g) }
function groupCentres(m, gid, count) {
  const P = m.positions, cen = new Float64Array(count * 3), nor = new Float64Array(count * 3), area = new Float64Array(count);
  for (let t = 0; t < gid.length; t++) {
    const v = t * 3, g = gid[t];
    const ux = P[v * 3 + 3] - P[v * 3], uy = P[v * 3 + 4] - P[v * 3 + 1], uz = P[v * 3 + 5] - P[v * 3 + 2];
    const wx = P[v * 3 + 6] - P[v * 3], wy = P[v * 3 + 7] - P[v * 3 + 1], wz = P[v * 3 + 8] - P[v * 3 + 2];
    const ar = Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) + 1e-12;
    for (let a = 0; a < 3; a++) cen[g * 3 + a] += ((P[v * 3 + a] + P[v * 3 + 3 + a] + P[v * 3 + 6 + a]) / 3) * ar;
    area[g] += ar;
    if (!nor[g * 3] && !nor[g * 3 + 1] && !nor[g * 3 + 2]) for (let a = 0; a < 3; a++) nor[g * 3 + a] = m.normals[v * 3 + a];
  }
  for (let g = 0; g < count; g++) for (let a = 0; a < 3; a++) cen[g * 3 + a] /= area[g];
  return { centre: cen, normal: nor };
}

// fn(p, n) -> '#hex' | [r,g,b(,a)] bytes | null (keep the old color).
// perFace: one color per polygon (see faceGroups), taken at its centre.
export function paint(mesh, fn, { perFace = false } = {}) {
  const m = perFace ? flatNormals(mesh) : clone(mesh), n = m.positions.length / 3;
  if (perFace) {
    const { gid, count } = faceGroups(m), { centre, normal } = groupCentres(m, gid, count), cols = new Array(count);
    for (let g = 0; g < count; g++) {
      const f = fn([centre[g * 3], centre[g * 3 + 1], centre[g * 3 + 2]], [normal[g * 3], normal[g * 3 + 1], normal[g * 3 + 2]]);
      cols[g] = f == null ? null : f;
    }
    for (let t = 0; t < gid.length; t++) {
      const f = cols[gid[t]];
      if (f == null) continue;
      const v = t * 3, c = toRGBA(f, m.colors[v * 4 + 3]);
      for (let k = 0; k < 3; k++) m.colors.set(c, (v + k) * 4);
    }
  } else {
    for (let v = 0; v < n; v++) {
      const c = fn([m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]], [m.normals[v * 3], m.normals[v * 3 + 1], m.normals[v * 3 + 2]]);
      if (c != null) m.colors.set(toRGBA(c, m.colors[v * 4 + 3]), v * 4);
    }
  }
  return m;
}

// Per-polygon test on a flat mesh: fn(centre, normal) -> bool, for each triangle. Used for band materials.
export function polyMask(flat, fn) {
  const { gid, count } = faceGroups(flat), { centre, normal } = groupCentres(flat, gid, count), hit = new Uint8Array(count);
  for (let g = 0; g < count; g++) hit[g] = fn([centre[g * 3], centre[g * 3 + 1], centre[g * 3 + 2]], [normal[g * 3], normal[g * 3 + 1], normal[g * 3 + 2]]) ? 1 : 0;
  const out = new Uint8Array(gid.length);
  for (let t = 0; t < gid.length; t++) out[t] = hit[gid[t]];
  return out;
}

export function setColor(mesh, c, alpha = 255) {
  const rgba = toRGBA(c, alpha);
  for (let i = 0; i < mesh.colors.length; i += 4) mesh.colors.set(rgba, i);
  return mesh;
}
export function setMaterial(mesh, id) { for (let i = 0; i < mesh.attrs.length; i += 4) mesh.attrs[i] = id; return mesh; }
// Rigid part: both bone slots the same, weight 0.
export function setBone(mesh, bone) {
  for (let i = 0; i < mesh.attrs.length; i += 4) { mesh.attrs[i + 1] = bone; mesh.attrs[i + 2] = bone; mesh.attrs[i + 3] = 0; }
  return mesh;
}

// Move every distinct position by a seeded offset up to `amount`; equal positions move together,
// so a closed mesh stays closed. Normals are recomputed flat.
export function jitter(mesh, seed, amount) {
  const { ids, points, count } = weld(mesh), off = new Float64Array(count * 3);
  for (let v = 0; v < count; v++) for (let a = 0; a < 3; a++) {
    off[v * 3 + a] = (hash3(points[v * 3] * 997, points[v * 3 + 1] * 991, points[v * 3 + 2] * 983 + a * 7.31, seed) * 2 - 1) * amount;
  }
  const m = clone(mesh);
  for (let i = 0; i < ids.length; i++) for (let a = 0; a < 3; a++) m.positions[i * 3 + a] += off[ids[i] * 3 + a];
  return flatNormals(m);
}

// Integer hash of a point and seed -> 0..1 (deterministic in every JS engine).
export function hash3(x, y, z, seed) {
  let h = (Math.round(x * 64) * 73856093) ^ (Math.round(y * 64) * 19349663) ^ (Math.round(z * 64) * 83492791) ^ Math.imul(seed | 0, 2654435761);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function bounds(mesh) {
  const P = mesh.positions, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { if (P[i + a] < min[a]) min[a] = P[i + a]; if (P[i + a] > max[a]) max[a] = P[i + a]; }
  if (!P.length) { min.fill(0); max.fill(0); }
  return { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] };
}

// ---------- decimate ----------
// Edge collapse limited to flat regions: a point is removed (moved onto a neighbour) only when all
// faces around it lie within angleDeg of each other and share color, material and bone, the
// collapse keeps the surface manifold (link condition) and flips no face. Flat-shaded result.
export function decimate(mesh, angleDeg = 3) {
  const { ids, points, count } = weld(mesh);
  const I = mesh.indices, nt = I.length / 3, cosA = Math.cos((angleDeg * Math.PI) / 180);
  const T = new Int32Array(nt * 3), key = [], color = [], attr = [], alive = new Uint8Array(nt).fill(1);
  for (let t = 0; t < nt; t++) {
    for (let k = 0; k < 3; k++) T[t * 3 + k] = ids[I[t * 3 + k]];
    const v = I[t * 3];
    color.push(mesh.colors.subarray(v * 4, v * 4 + 4)); attr.push(mesh.attrs.subarray(v * 4, v * 4 + 4));
    key.push(Array.from(color[t]).join(',') + '|' + Array.from(attr[t]).join(','));
  }
  const P = Array.from(points);
  const faces = Array.from({ length: count }, () => new Set());
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) faces[T[t * 3 + k]].add(t);
  const nrm = (t) => {
    const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
    return l > 1e-14 ? [x / l, y / l, z / l, l] : [0, 0, 0, 0];
  };
  const neighbours = (u) => { const s = new Set(); for (const t of faces[u]) for (let k = 0; k < 3; k++) if (T[t * 3 + k] !== u) s.add(T[t * 3 + k]); return s; };
  let changed = true;
  while (changed) {
    changed = false;
    for (let u = 0; u < count; u++) {
      const fu = faces[u];
      if (!fu.size) continue;
      const ns = [...fu].map(nrm), k0 = key[[...fu][0]];
      let flat = true;
      for (const t of fu) if (key[t] !== k0) { flat = false; break; }
      if (!flat) continue;
      for (let i = 0; i < ns.length && flat; i++) for (let j = i + 1; j < ns.length; j++) {
        if (ns[i][0] * ns[j][0] + ns[i][1] * ns[j][1] + ns[i][2] * ns[j][2] < cosA) { flat = false; break; }
      }
      if (!flat) continue;
      const nu = neighbours(u);
      for (const v of nu) {
        // Link condition: u and v share exactly the two points opposite their edge.
        const nv = neighbours(v);
        let common = 0; for (const w of nu) if (nv.has(w)) common++;
        if (common !== 2) continue;
        // Faces of u that survive must keep facing the same way.
        let ok = true;
        const saved = [P[u * 3], P[u * 3 + 1], P[u * 3 + 2]];
        const before = new Map(); for (const t of fu) before.set(t, nrm(t));
        P[u * 3] = P[v * 3]; P[u * 3 + 1] = P[v * 3 + 1]; P[u * 3 + 2] = P[v * 3 + 2];
        for (const t of fu) {
          let hasV = false; for (let k = 0; k < 3; k++) if (T[t * 3 + k] === v) hasV = true;
          if (hasV) continue;
          const a = before.get(t), b = nrm(t);
          if (b[3] < 1e-12 || a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < cosA) { ok = false; break; }
        }
        P[u * 3] = saved[0]; P[u * 3 + 1] = saved[1]; P[u * 3 + 2] = saved[2];
        if (!ok) continue;
        for (const t of [...fu]) {
          let hasV = false; for (let k = 0; k < 3; k++) if (T[t * 3 + k] === v) hasV = true;
          if (hasV) { alive[t] = 0; for (let k = 0; k < 3; k++) faces[T[t * 3 + k]].delete(t); continue; }
          for (let k = 0; k < 3; k++) if (T[t * 3 + k] === u) T[t * 3 + k] = v;
          faces[v].add(t);
        }
        faces[u].clear();
        changed = true;
        break;
      }
    }
  }
  const b = createBuilder();
  for (let t = 0; t < nt; t++) {
    if (!alive[t]) continue;
    b.setColor(color[t]).setAttr(attr[t]);
    b.poly([0, 1, 2].map((k) => { const v = T[t * 3 + k]; return [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]; }));
  }
  return b.finish();
}
