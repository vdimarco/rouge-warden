// Math helpers. Vectors and matrices are Float32Array; every op writes into `out` and returns it.
// sinT, cosT, atan2T use 4096-entry tables with linear interpolation. The tables are built
// with + - * / and Math.sqrt only (exactly rounded in IEEE 754), never Math.sin, so the bytes
// are the same in every JS engine (see research/engine.md 10).

export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
const HALF_PI = 1.5707963267948966;
const N = 4096;

// sin(x) for x in [-pi/2, pi/2] by Taylor series to x^23 (error under 1e-16).
function sinSeries(x) {
  const x2 = x * x;
  let term = x, sum = x;
  for (let k = 1; k <= 11; k++) {
    term = (-term * x2) / ((2 * k) * (2 * k + 1));
    sum += term;
  }
  return sum;
}
// atan(t) for t in [0, 1]: halve the angle twice, then a series.
function atanSeries(t) {
  // atan(t) = 2 atan(t / (1 + sqrt(1 + t^2)))
  let u = t / (1 + Math.sqrt(1 + t * t));
  u = u / (1 + Math.sqrt(1 + u * u)); // now u <= tan(pi/16) ~ 0.199
  const u2 = u * u;
  let p = u, sum = u;
  for (let k = 1; k <= 14; k++) {
    p *= -u2;
    sum += p / (2 * k + 1);
  }
  return 4 * sum;
}

const SIN = new Float64Array(N + 1);
for (let i = 0; i <= N; i++) {
  const a = (i / N) * TAU; // 0..2pi
  // Fold into [-pi/2, pi/2] with exact identities.
  let v;
  if (a <= HALF_PI) v = sinSeries(a);
  else if (a <= 3 * HALF_PI) v = sinSeries(PI - a);
  else v = sinSeries(a - TAU);
  SIN[i] = v;
}
const ATAN = new Float64Array(N + 1);
for (let i = 0; i <= N; i++) ATAN[i] = atanSeries(i / N);

const SCALE = N / TAU;
export function sinT(a) {
  let x = a * SCALE;
  x -= Math.floor(x / N) * N;
  const i = Math.floor(x);
  const f = x - i;
  return SIN[i] + (SIN[i + 1] - SIN[i]) * f;
}
export function cosT(a) { return sinT(a + HALF_PI); }
export function atan2T(y, x) {
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y;
  if (ax === 0 && ay === 0) return 0;
  const swap = ay > ax;
  const t = (swap ? ax / ay : ay / ax) * N;
  const i = Math.floor(t);
  const r = i >= N ? ATAN[N] : ATAN[i] + (ATAN[i + 1] - ATAN[i]) * (t - i);
  let a = swap ? HALF_PI - r : r;
  if (x < 0) a = PI - a;
  return y < 0 ? -a : a;
}

// ---------- scalars ----------
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
export function wrapAngle(a) { // to [-pi, pi)
  a -= Math.floor((a + PI) / TAU) * TAU;
  return a;
}
export const angleDiff = (a, b) => wrapAngle(a - b);
export const quantize = (v, steps) => Math.round(v * steps) / steps;

// ---------- v2 ----------
export const v2 = {
  create(x = 0, y = 0) { const o = new Float32Array(2); o[0] = x; o[1] = y; return o; },
  set(o, x, y) { o[0] = x; o[1] = y; return o; },
  copy(o, a) { o[0] = a[0]; o[1] = a[1]; return o; },
  add(o, a, b) { o[0] = a[0] + b[0]; o[1] = a[1] + b[1]; return o; },
  sub(o, a, b) { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; return o; },
  scale(o, a, s) { o[0] = a[0] * s; o[1] = a[1] * s; return o; },
  dot: (a, b) => a[0] * b[0] + a[1] * b[1],
  len: (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1]),
  dist: (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2),
  normalize(o, a) { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1]); const k = l > 0 ? 1 / l : 0; o[0] = a[0] * k; o[1] = a[1] * k; return o; },
  lerp(o, a, b, t) { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; return o; },
};

// ---------- v3 ----------
export const v3 = {
  create(x = 0, y = 0, z = 0) { const o = new Float32Array(3); o[0] = x; o[1] = y; o[2] = z; return o; },
  set(o, x, y, z) { o[0] = x; o[1] = y; o[2] = z; return o; },
  copy(o, a) { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; return o; },
  add(o, a, b) { o[0] = a[0] + b[0]; o[1] = a[1] + b[1]; o[2] = a[2] + b[2]; return o; },
  sub(o, a, b) { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; return o; },
  scale(o, a, s) { o[0] = a[0] * s; o[1] = a[1] * s; o[2] = a[2] * s; return o; },
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross(o, a, b) {
    const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0];
    o[0] = x; o[1] = y; o[2] = z; return o;
  },
  len: (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]),
  normalize(o, a) {
    const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); const k = l > 0 ? 1 / l : 0;
    o[0] = a[0] * k; o[1] = a[1] * k; o[2] = a[2] * k; return o;
  },
  lerp(o, a, b, t) { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; },
  transformQuat(o, a, q) {
    const x = a[0], y = a[1], z = a[2], qx = q[0], qy = q[1], qz = q[2], qw = q[3];
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    o[0] = x + qw * tx + qy * tz - qz * ty;
    o[1] = y + qw * ty + qz * tx - qx * tz;
    o[2] = z + qw * tz + qx * ty - qy * tx;
    return o;
  },
};

// ---------- q4 (x, y, z, w) ----------
export const q4 = {
  create() { const o = new Float32Array(4); o[3] = 1; return o; },
  identity(o) { o[0] = 0; o[1] = 0; o[2] = 0; o[3] = 1; return o; },
  set(o, x, y, z, w) { o[0] = x; o[1] = y; o[2] = z; o[3] = w; return o; },
  copy(o, a) { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; o[3] = a[3]; return o; },
  mul(o, a, b) {
    const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3];
    o[0] = aw * bx + ax * bw + ay * bz - az * by;
    o[1] = aw * by - ax * bz + ay * bw + az * bx;
    o[2] = aw * bz + ax * by - ay * bx + az * bw;
    o[3] = aw * bw - ax * bx - ay * by - az * bz;
    return o;
  },
  normalize(o, a) {
    const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2] + a[3] * a[3]); const k = l > 0 ? 1 / l : 0;
    o[0] = a[0] * k; o[1] = a[1] * k; o[2] = a[2] * k; o[3] = a[3] * k; return o;
  },
  fromAxisAngle(o, axis, rad) {
    const s = Math.sin(rad / 2);
    o[0] = axis[0] * s; o[1] = axis[1] * s; o[2] = axis[2] * s; o[3] = Math.cos(rad / 2); return o;
  },
  // Euler angles in radians, applied in order Y (yaw), X (pitch), Z (roll): q = qy * qx * qz.
  fromEuler(o, x, y, z) {
    const cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2), cz = Math.cos(z / 2), sz = Math.sin(z / 2);
    o[0] = cy * sx * cz + sy * cx * sz;
    o[1] = sy * cx * cz - cy * sx * sz;
    o[2] = cy * cx * sz - sy * sx * cz;
    o[3] = cy * cx * cz + sy * sx * sz;
    return o;
  },
  slerp(o, a, b, t) {
    let bx = b[0], by = b[1], bz = b[2], bw = b[3];
    let cos = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
    if (cos < 0) { cos = -cos; bx = -bx; by = -by; bz = -bz; bw = -bw; }
    let k0, k1;
    if (cos > 0.9995) { k0 = 1 - t; k1 = t; }
    else {
      const th = Math.acos(cos), s = Math.sin(th);
      k0 = Math.sin((1 - t) * th) / s; k1 = Math.sin(t * th) / s;
    }
    o[0] = a[0] * k0 + bx * k1; o[1] = a[1] * k0 + by * k1; o[2] = a[2] * k0 + bz * k1; o[3] = a[3] * k0 + bw * k1;
    return q4.normalize(o, o);
  },
};

// ---------- m4 (column-major, like WebGL) ----------
export const m4 = {
  create() { const o = new Float32Array(16); o[0] = o[5] = o[10] = o[15] = 1; return o; },
  identity(o) { o.fill(0); o[0] = o[5] = o[10] = o[15] = 1; return o; },
  copy(o, a) { o.set(a); return o; },
  mul(o, a, b) {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      o[c * 4] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
      o[c * 4 + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
      o[c * 4 + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
      o[c * 4 + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
    }
    return o;
  },
  invert(o, a) {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return null;
    det = 1 / det;
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return o;
  },
  transpose(o, a) {
    if (o === a) {
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const t = a[i * 4 + j]; a[i * 4 + j] = a[j * 4 + i]; a[j * 4 + i] = t; }
      return o;
    }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[i * 4 + j] = a[j * 4 + i];
    return o;
  },
  // Orthographic projection to WebGL clip space (z -1..1), camera looks down -Z.
  ortho(o, l, r, b, t, n, f) {
    o.fill(0);
    o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n);
    o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1;
    return o;
  },
  perspective(o, fovy, aspect, n, f) {
    const k = 1 / Math.tan(fovy / 2);
    o.fill(0);
    o[0] = k / aspect; o[5] = k; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = (2 * f * n) / (n - f);
    return o;
  },
  // View matrix: eye looks at center.
  lookAt(o, eye, center, up) {
    let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    let l = Math.sqrt(zx * zx + zy * zy + zz * zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.sqrt(xx * xx + xy * xy + xz * xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0;
    o[4] = xy; o[5] = yy; o[6] = zy; o[7] = 0;
    o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
    o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    o[15] = 1;
    return o;
  },
  // Rotation and translation from a quaternion and a vector.
  fromRT(o, q, t) {
    const x = q[0], y = q[1], z = q[2], w = q[3];
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
    o[0] = 1 - (yy + zz); o[1] = xy + wz; o[2] = xz - wy; o[3] = 0;
    o[4] = xy - wz; o[5] = 1 - (xx + zz); o[6] = yz + wx; o[7] = 0;
    o[8] = xz + wy; o[9] = yz - wx; o[10] = 1 - (xx + yy); o[11] = 0;
    o[12] = t[0]; o[13] = t[1]; o[14] = t[2]; o[15] = 1;
    return o;
  },
  // Rotation from Euler angles (same order as q4.fromEuler), no translation.
  fromEuler(o, x, y, z) {
    const q = scratchQ;
    q4.fromEuler(q, x, y, z);
    return m4.fromRT(o, q, ZERO3);
  },
  translate(o, a, v) {
    if (o !== a) o.set(a);
    const x = v[0], y = v[1], z = v[2];
    o[12] = a[0] * x + a[4] * y + a[8] * z + a[12];
    o[13] = a[1] * x + a[5] * y + a[9] * z + a[13];
    o[14] = a[2] * x + a[6] * y + a[10] * z + a[14];
    o[15] = a[3] * x + a[7] * y + a[11] * z + a[15];
    return o;
  },
  scale(o, a, v) {
    for (let i = 0; i < 4; i++) { o[i] = a[i] * v[0]; o[4 + i] = a[4 + i] * v[1]; o[8 + i] = a[8 + i] * v[2]; o[12 + i] = a[12 + i]; }
    return o;
  },
  // Transform a point (w = 1) with perspective divide.
  mulPoint(o, m, p) {
    const x = p[0], y = p[1], z = p[2];
    const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
    o[0] = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w;
    o[1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
    o[2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) / w;
    return o;
  },
};
const scratchQ = q4.create();
const ZERO3 = v3.create();
