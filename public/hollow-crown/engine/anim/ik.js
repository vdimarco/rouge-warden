// Inverse kinematics on a rig (research/engine.md 12.3). All targets in model space.
// twoBone: analytic, law of cosines, with a pole hint for the bend side. The knee (or elbow) point is
//   built in the plane of the target and the pole, then each bone is turned by the shortest arc onto it.
//   Same idea as D. Holden, "Simple Two Joint IK" (theorangeduck.com, 2017), done with points instead of angles.
// lookAt: turn one joint's forward toward a point, clamped.
// fabrik: Aristidou and Lasenby, "FABRIK: A fast, iterative solver for the Inverse Kinematics problem" (2011).

const A = new Float32Array(3), B = new Float32Array(3), C = new Float32Array(3), K = new Float32Array(3);
const U = new Float32Array(3), V = new Float32Array(3), T = new Float32Array(3);
const EPS = 1e-6;

// Move joint `end` (or the tip of `lower` when end < 0) onto target by turning `upper` and `lower`.
// pole: model-space point the middle joint should bend toward (null: keep the current bend side).
// Returns the distance left to the target after solving (0 when reachable).
// fresh = true: the caller's FK is current, so skip the full FK at the start. Inside, only the three
// chain joints are updated; joints below `end` (toes, fingers) are stale until the next rig.fk().
export function twoBone(rig, upper, lower, end, target, pole = null, fresh = false) {
  twoBoneQ(rig, upper, lower, end, target, pole, fresh);
  return MISS[0];
}

// twoBoneQ: the same solve with no return value; the distance left goes to MISS[0]. The engine calls this
// one, so no number is boxed on return (critic R0b perf 8, code 8).
export const MISS = new Float64Array(1);
export function twoBoneQ(rig, upper, lower, end, target, pole = null, fresh = false) {
  if (!fresh) rig.fk();
  rig.jointPos(upper, A); rig.jointPos(lower, B);
  if (end >= 0) rig.jointPos(end, C); else rig.tipPos(lower, C);
  // lengths written out (no helper calls that return numbers in the hot path)
  let qx = B[0] - A[0], qy = B[1] - A[1], qz = B[2] - A[2];
  const lab = Math.sqrt(qx * qx + qy * qy + qz * qz);
  qx = C[0] - B[0]; qy = C[1] - B[1]; qz = C[2] - B[2];
  const lbc = Math.sqrt(qx * qx + qy * qy + qz * qz);
  if (lab < EPS || lbc < EPS) { qx = C[0] - target[0]; qy = C[1] - target[1]; qz = C[2] - target[2]; MISS[0] = Math.sqrt(qx * qx + qy * qy + qz * qz); return; }
  sub(U, target, A);
  let lat = Math.sqrt(U[0] * U[0] + U[1] * U[1] + U[2] * U[2]);
  if (lat < EPS) { U[0] = 0; U[1] = -1; U[2] = 0; lat = EPS; }
  scale(U, U, 1 / lat);
  const minR = Math.abs(lab - lbc) + 1e-5, maxR = lab + lbc - 1e-5;
  const r = lat < minR ? minR : lat > maxR ? maxR : lat;
  // Bend side: the pole (or the current middle joint) minus its part along the reach line.
  if (pole) sub(V, pole, A); else sub(V, B, A);
  let d = V[0] * U[0] + V[1] * U[1] + V[2] * U[2];
  V[0] -= U[0] * d; V[1] -= U[1] * d; V[2] -= U[2] * d;
  let lv = Math.sqrt(V[0] * V[0] + V[1] * V[1] + V[2] * V[2]);
  if (lv < 1e-5) { // straight chain and no pole: bend toward +Z (knees forward), else +Y
    d = U[2]; V[0] = -U[0] * d; V[1] = -U[1] * d; V[2] = 1 - U[2] * d;
    lv = Math.sqrt(V[0] * V[0] + V[1] * V[1] + V[2] * V[2]);
    if (lv < 1e-5) { d = U[1]; V[0] = -U[0] * d; V[1] = 1 - U[1] * d; V[2] = -U[2] * d; lv = Math.sqrt(V[0] * V[0] + V[1] * V[1] + V[2] * V[2]); }
  }
  scale(V, V, 1 / lv);
  const x = (lab * lab - lbc * lbc + r * r) / (2 * r);
  const h = Math.sqrt(Math.max(0, lab * lab - x * x));
  for (let k = 0; k < 3; k++) K[k] = A[k] + U[k] * x + V[k] * h;
  // Upper bone: (B - A) onto (K - A).
  sub(T, B, A); sub(C, K, A);
  turnQ(rig, upper, T, C, Math.PI);
  chainFK(rig, upper, lower, end);
  rig.jointPos(lower, B);
  if (end >= 0) rig.jointPos(end, C); else rig.tipPos(lower, C);
  // Lower bone: (C - B) onto (reach point - B).
  sub(T, C, B);
  for (let k = 0; k < 3; k++) K[k] = A[k] + U[k] * r - B[k];
  turnQ(rig, lower, T, K, Math.PI);
  chainFK(rig, upper, lower, end);
  if (end >= 0) rig.jointPos(end, C); else rig.tipPos(lower, C);
  const ex = C[0] - target[0], ey = C[1] - target[1], ez = C[2] - target[2];
  MISS[0] = Math.sqrt(ex * ex + ey * ey + ez * ez);
}

function chainFK(rig, a, b, c) { rig.fkJoint(a); rig.fkJoint(b); if (c >= 0) rig.fkJoint(c); }

// Turn joint j toward a point (model space) so its local axis `fwd` points at it, by at most limitDeg.
export function lookAt(rig, j, target, limitDeg = 60, fwd = [0, 0, 1]) {
  rig.fk();
  const m = rig.world, o = j * 12;
  T[0] = m[o] * fwd[0] + m[o + 1] * fwd[1] + m[o + 2] * fwd[2];
  T[1] = m[o + 4] * fwd[0] + m[o + 5] * fwd[1] + m[o + 6] * fwd[2];
  T[2] = m[o + 8] * fwd[0] + m[o + 9] * fwd[1] + m[o + 10] * fwd[2];
  rig.jointPos(j, A);
  sub(K, target, A);
  if (len(K) < EPS) return 0;
  const ang = turnJoint(rig, j, T, K, limitDeg * Math.PI / 180);
  rig.fk();
  return ang * 180 / Math.PI;
}

// Rotate joint j (in world terms) by the shortest arc from vector `from` to vector `to`, angle capped.
export function turnJoint(rig, j, from, to, maxAngle = Math.PI) {
  turnQ(rig, j, from, to, maxAngle);
  return TURN[0];
}
// turnQ: the same turn with no return value; the angle turned goes to TURN[0] (no boxed number).
export const TURN = new Float64Array(1);
export function turnQ(rig, j, from, to, maxAngle) {
  TURN[0] = 0;
  // written out, no helper calls that return numbers (they box a number each when not inlined)
  const fx = from[0], fy = from[1], fz = from[2], tx = to[0], ty = to[1], tz = to[2];
  const lf = Math.sqrt(fx * fx + fy * fy + fz * fz), lt = Math.sqrt(tx * tx + ty * ty + tz * tz);
  if (lf < EPS || lt < EPS) return;
  let ax = fy * tz - fz * ty, ay = fz * tx - fx * tz, az = fx * ty - fy * tx;
  const s = Math.sqrt(ax * ax + ay * ay + az * az), c = (fx * tx + fy * ty + fz * tz) / (lf * lt);
  let ang = Math.atan2(s / (lf * lt), c);
  if (ang < 1e-7) return;
  if (s < 1e-9) { // opposite: any perpendicular axis (from x (1,0,0) or from x (0,1,0))
    if (Math.abs(fx) < 0.9) { ax = 0; ay = fz; az = -fy; } else { ax = -fz; ay = 0; az = fx; }
  }
  const la = 1 / Math.sqrt(ax * ax + ay * ay + az * az);
  ax *= la; ay *= la; az *= la;
  // Math.min, not `if (ang > maxAngle) ang = maxAngle`: that phi of a float and the tagged argument
  // boxed one number a call in V8 (R2 GFX-perf: 10 KB a frame for 130 animators).
  ang = Math.min(ang, maxAngle);
  // World axis into the joint's frame: R^T * axis (R = world rotation of j).
  const m = rig.world, o = j * 12;
  const lx = m[o] * ax + m[o + 4] * ay + m[o + 8] * az;
  const ly = m[o + 1] * ax + m[o + 5] * ay + m[o + 9] * az;
  const lz = m[o + 2] * ax + m[o + 6] * ay + m[o + 10] * az;
  const h = ang / 2, sh = Math.sin(h);
  // local[j] = local[j] * q, q = (l * sin h, cos h)
  const q = rig.local, bx = lx * sh, by = ly * sh, bz = lz * sh, bw = Math.cos(h);
  const qo = j * 4, qx = q[qo], qy = q[qo + 1], qz = q[qo + 2], qw = q[qo + 3];
  const x = qw * bx + qx * bw + qy * bz - qz * by;
  const y = qw * by - qx * bz + qy * bw + qz * bx;
  const z = qw * bz + qx * by - qy * bx + qz * bw;
  const w = qw * bw - qx * bx - qy * by - qz * bz;
  const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
  q[qo] = x * l; q[qo + 1] = y * l; q[qo + 2] = z * l; q[qo + 3] = w * l;
  TURN[0] = ang;
}

// FABRIK on a free point chain: points Float32Array(n*3), lengths (n-1); the first point stays fixed.
// Returns the distance from the last point to the target.
export function fabrik(points, lengths, target, iters = 10, tol = 1e-4) {
  const n = lengths.length + 1;
  const rx = points[0], ry = points[1], rz = points[2];
  let total = 0;
  for (const l of lengths) total += l;
  const dx = target[0] - rx, dy = target[1] - ry, dz = target[2] - rz;
  const dr = Math.hypot(dx, dy, dz);
  if (dr >= total) { // out of reach: stretch toward it
    for (let i = 1; i < n; i++) {
      const k = lengths[i - 1] / dr;
      points[i * 3] = points[i * 3 - 3] + dx * k; points[i * 3 + 1] = points[i * 3 - 2] + dy * k; points[i * 3 + 2] = points[i * 3 - 1] + dz * k;
    }
  } else {
    for (let it = 0; it < iters; it++) {
      const e = n - 1;
      points[e * 3] = target[0]; points[e * 3 + 1] = target[1]; points[e * 3 + 2] = target[2];
      for (let i = e - 1; i >= 0; i--) pull(points, i, i + 1, lengths[i]);
      points[0] = rx; points[1] = ry; points[2] = rz;
      for (let i = 1; i < n; i++) pull(points, i, i - 1, lengths[i - 1]);
      const ex = points[e * 3] - target[0], ey = points[e * 3 + 1] - target[1], ez = points[e * 3 + 2] - target[2];
      if (Math.hypot(ex, ey, ez) < tol) break;
    }
  }
  const e = (n - 1) * 3;
  return Math.hypot(points[e] - target[0], points[e + 1] - target[1], points[e + 2] - target[2]);
}

// Place point i on the line to point j at distance l from j.
function pull(p, i, j, l) {
  const dx = p[i * 3] - p[j * 3], dy = p[i * 3 + 1] - p[j * 3 + 1], dz = p[i * 3 + 2] - p[j * 3 + 2];
  const d = Math.hypot(dx, dy, dz) || 1e-9, k = l / d;
  p[i * 3] = p[j * 3] + dx * k; p[i * 3 + 1] = p[j * 3 + 1] + dy * k; p[i * 3 + 2] = p[j * 3 + 2] + dz * k;
}

function sub(o, a, b) { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; return o; }
function scale(o, a, k) { o[0] = a[0] * k; o[1] = a[1] * k; o[2] = a[2] * k; return o; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
// sqrt, not Math.hypot: hypot is several times slower in V8 and these run per leg per frame
function len(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
function dist(a, b) { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return Math.sqrt(x * x + y * y + z * z); }
function cross(o, a, b) {
  const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0];
  o[0] = x; o[1] = y; o[2] = z; return o;
}
