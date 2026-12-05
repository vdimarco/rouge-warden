// Small math helpers for anim. Pure code: runs in node.

export const DEG = Math.PI / 180;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;

// Easing. The name is stored in clip data. All map 0..1 to 0..1.
export const EASE = {
  lin: (t) => t,
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  io: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  in3: (t) => t * t * t,
  out3: (t) => 1 - (1 - t) ** 3,
  io3: (t) => (t < 0.5 ? 4 * t * t * t : 1 - 4 * (1 - t) ** 3),
  hold: (t) => (t >= 1 ? 1 : 0),
  back: (t) => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
};

export function ease(name, t) {
  const f = EASE[name || 'lin'];
  if (!f) throw new Error('unknown ease ' + name);
  return f(t < 0 ? 0 : t > 1 ? 1 : t);
}

// 3x3 matrices are row-major arrays of 9. They rotate column vectors.
export const M3_ID = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];
export function m3mul(a, b) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  }
  return o;
}
export function m3vec(m, x, y, z) {
  return [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
}
// Euler angles in degrees. Order: yaw (y) outer, then pitch (x), then roll (z). Right-hand rule.
export function m3euler(rx, ry, rz) {
  const ax = rx * DEG, ay = ry * DEG, az = rz * DEG;
  const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay), cz = Math.cos(az), sz = Math.sin(az);
  const X = [1, 0, 0, 0, cx, -sx, 0, sx, cx];
  const Y = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
  const Z = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
  return m3mul(Y, m3mul(X, Z));
}

// Wrap an angle in degrees to -180..180.
export function wrap180(a) {
  a = (a + 180) % 360;
  if (a < 0) a += 360;
  return a - 180;
}
