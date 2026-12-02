// art/pose.js: Pose (one Float32Array) and the FK + IK solve into the bone texture layout.
// Lane G. No allocation after createPose.
//
// Pose data layout, n = rig.boneCount, c = rig.ikChains.length:
//   [0] rootX  [1] rootY     offset of the whole body from the entity root, px, facing-right space
//   [2] rootAngle            radians; turns the body about rig.pivot (rolls, flips)
//   [3] squash               vertical scale sy about the feet; x scales by 1 / sy. 1 = none
//   [4 .. 4+n)               local bone angle, radians (absolute: replaces the bind angle)
//   [4+n .. 4+2n)            lengthScale per bone: scales where this bone's children attach
//   [4+2n .. 4+2n+3c)        per IK chain: target x, target y, weight (0 = FK, 1 = IK)
// IK targets are in the rig's facing-right space, relative to the entity root (feet), before
// squash. solveBones mirrors everything when facing = -1.

import { solveTwoBone } from './ik.js';

const PI = Math.PI, TAU = Math.PI * 2;
export const POSE_HEAD = 4;
export const POSE_ROOT_X = 0, POSE_ROOT_Y = 1, POSE_ROOT_ANGLE = 2, POSE_SQUASH = 3;
const SQUASH_MIN = 0.5, SQUASH_MAX = 1.6;

function wrap(a) { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; }

/**
 * @typedef {object} Pose
 * @property {object} rig
 * @property {Float32Array} data
 * @property {number} n bone count
 * @property {number} chains IK chain count
 * @property {number} oAngle offset of the angles
 * @property {number} oLen offset of the length scales
 * @property {number} oIk offset of the IK records
 */

/** A new pose holding the rig's bind pose. */
export function createPose(rig) {
  const n = rig.boneCount, c = rig.ikChains.length;
  const pose = { rig, data: new Float32Array(POSE_HEAD + 2 * n + 3 * c), n, chains: c, oAngle: POSE_HEAD, oLen: POSE_HEAD + n, oIk: POSE_HEAD + 2 * n };
  poseReset(pose);
  return pose;
}

/** Back to the bind pose. */
export function poseReset(pose) {
  const d = pose.data, rig = pose.rig, n = pose.n;
  d.fill(0);
  d[POSE_SQUASH] = 1;
  for (let i = 0; i < n; i++) { d[pose.oAngle + i] = rig.restAngle[i]; d[pose.oLen + i] = 1; }
}

export function poseCopy(src, out) { out.data.set(src.data); }

/**
 * out = a + (b - a) * t. Every angle, the root angle included, goes the short way round.
 * a, b and out must come from the same rig; out may be a or b.
 */
export function poseBlend(a, b, t, out) { blendData(a.data, b.data, t, null, out.data, a.oAngle, a.n, true); }

/**
 * Typed-array form used by clips. `spin` (or null) holds extra whole turns: spin[0] for the
 * root angle, spin[1 + i] for bone i. wrapRoot = false keeps the root angle linear, so a clip
 * can write 45 then 315 degrees and get a 270 degree roll.
 */
export function blendData(a, b, t, spin, out, oAngle, n, wrapRoot) {
  const len = out.length;
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + ((wrapRoot ? wrap(b[2] - a[2]) : b[2] - a[2]) + (spin ? spin[0] * TAU : 0)) * t;
  out[3] = a[3] + (b[3] - a[3]) * t;
  const end = oAngle + n;
  for (let i = oAngle; i < end; i++) {
    out[i] = a[i] + (wrap(b[i] - a[i]) + (spin ? spin[1 + i - oAngle] * TAU : 0)) * t;
  }
  for (let i = end; i < len; i++) out[i] = a[i] + (b[i] - a[i]) * t;
}

const _ik = new Float64Array(2);

/**
 * FK, then IK for every chain with weight > 0, then squash, then mirror for facing.
 * out = boneCount * 4 floats (x, y, cos, sin), the bone texture layout. Positions are
 * rootX/rootY plus the body; pass 0, 0 to get bones relative to the entity root, which is what
 * rigDraw.submit wants. With facing = -1 the bones come out mirrored the way lane E expects:
 * x negated, cos negated, sin kept.
 */
export function solveBones(rig, pose, rootX, rootY, facing, out) {
  const d = pose.data, n = rig.boneCount, oA = pose.oAngle, oL = pose.oLen, oIk = pose.oIk;
  const parent = rig.parent, restX = rig.restX, restY = rig.restY, inherit = rig.inherit, order = rig.order, length = rig.length;
  const X = rig._x, Y = rig._y, A = rig._a, C = rig._c, S = rig._s;
  const rootAngle = d[POSE_ROOT_ANGLE], cr = Math.cos(rootAngle), sr = Math.sin(rootAngle);
  const px = rig.pivotX, py = rig.pivotY, ox = d[POSE_ROOT_X], oy = d[POSE_ROOT_Y];

  for (let q = 0; q < n; q++) {
    const i = order[q], p = parent[i];
    if (p < 0) {
      const lx = restX[i] - px, ly = restY[i] - py;
      X[i] = px + cr * lx - sr * ly + ox; Y[i] = py + sr * lx + cr * ly + oy;
      A[i] = rootAngle + d[oA + i];
    } else {
      const lx = restX[i] * d[oL + p], ly = restY[i];
      X[i] = X[p] + C[p] * lx - S[p] * ly; Y[i] = Y[p] + S[p] * lx + C[p] * ly;
      A[i] = (inherit[i] ? A[p] : rootAngle) + d[oA + i];
    }
    C[i] = Math.cos(A[i]); S[i] = Math.sin(A[i]);
  }

  const chains = rig.ikChains;
  for (let ci = 0; ci < chains.length; ci++) {
    const w = d[oIk + ci * 3 + 2];
    if (!(w > 0)) continue;
    const ch = chains[ci], u = ch.upper, l = ch.lower;
    solveTwoBone(d[oIk + ci * 3] - X[u], d[oIk + ci * 3 + 1] - Y[u], length[u] * d[oL + u], length[l] * d[oL + l], ch.bend, _ik);
    let a1 = _ik[0], a2 = _ik[0] + _ik[1];
    if (w < 1) { a1 = A[u] + wrap(a1 - A[u]) * w; a2 = A[l] + wrap(a2 - A[l]) * w; }
    A[u] = a1; C[u] = Math.cos(a1); S[u] = Math.sin(a1);
    const sub = ch.subtree;
    for (let q = 0; q < sub.length; q++) {
      const i = sub[q], p = parent[i];
      const lx = restX[i] * d[oL + p], ly = restY[i];
      X[i] = X[p] + C[p] * lx - S[p] * ly; Y[i] = Y[p] + S[p] * lx + C[p] * ly;
      A[i] = i === l ? a2 : (inherit[i] ? A[p] : rootAngle) + d[oA + i];
      C[i] = Math.cos(A[i]); S[i] = Math.sin(A[i]);
    }
  }

  let sy = d[POSE_SQUASH];
  if (!(sy > 0)) sy = 1;
  if (sy < SQUASH_MIN) sy = SQUASH_MIN; else if (sy > SQUASH_MAX) sy = SQUASH_MAX;
  const sx = 1 / sy;
  if (facing < 0) {
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      out[o] = rootX - X[i] * sx; out[o + 1] = rootY + Y[i] * sy; out[o + 2] = -C[i]; out[o + 3] = S[i];
    }
  } else {
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      out[o] = rootX + X[i] * sx; out[o + 1] = rootY + Y[i] * sy; out[o + 2] = C[i]; out[o + 3] = S[i];
    }
  }
}

/**
 * A point (lx, ly) in a bone's part space -> the space the solved `bones` are in.
 * Works for both facings (lane E negates part-space y when facing = -1).
 * @param {Float32Array} bones output of solveBones
 * @param {number} bone bone index
 * @param {number} facing 1 or -1, the value given to solveBones
 * @param {Float32Array|number[]} out out[0] = x, out[1] = y
 */
export function boneLocalToRoot(bones, bone, facing, lx, ly, out) {
  const o = bone * 4, c = bones[o + 2], s = bones[o + 3];
  if (facing < 0) ly = -ly;
  out[0] = bones[o] + c * lx - s * ly;
  out[1] = bones[o + 1] + s * lx + c * ly;
}

/** Tip of an IK chain (end of its lower bone), in the space the solved `bones` are in. */
export function chainTip(rig, pose, bones, chainIndex, out) {
  const l = rig.ikChains[chainIndex].lower, o = l * 4, len = rig.length[l] * pose.data[pose.oLen + l];
  out[0] = bones[o] + bones[o + 2] * len;
  out[1] = bones[o + 1] + bones[o + 3] * len;
}

/** Position of attach point `attachIndex`, in the space the solved `bones` are in. */
export function attachPos(rig, bones, attachIndex, facing, out) {
  const a = rig.attach[attachIndex];
  boneLocalToRoot(bones, a.bone, facing, a.x, a.y, out);
}
