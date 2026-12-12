// Sample a clip at a time (README "Keys" and "Angles").
// Angle numbers are interpolated (not wrapped), then turned into quaternions with each joint's signs:
// q = Ry(sy*yaw) * Rx(sp*pitch) * Rz(sr*roll). Root y and z are fractions of the rest height.
import { q4 } from '../core/index.js';
import { EASE } from './tables.js';

const D2R = Math.PI / 180;

export function createSample(jointCount) {
  return {
    angles: new Float32Array(jointCount * 3),  // degrees
    root: new Float32Array(5),                 // y, z (fractions of height), pitch, yaw, roll (deg)
    weaponPos: new Float32Array(3),
    hasWeaponPos: false,
    key: 0,                                    // index of the key at or before t
  };
}

// Ease of the segment that ends at the key (README): u in 0..1 -> weight of the end key.
export function ease(kind, u, pow = 2) {
  switch (kind) {
    case EASE.in: return Math.pow(u, pow);
    case EASE.out: return 1 - Math.pow(1 - u, pow);
    case EASE.inOut: return pow > 2 ? u * u * u * (u * (u * 6 - 15) + 10) : u * u * (3 - 2 * u);
    case EASE.step: return u >= 1 ? 1 : 0;
    default: return u;
  }
}

// Clip-local time: loops wrap, one-shots clamp.
export function clipTime(clip, t) {
  const L = clip.length;
  if (clip.loop) { t %= L; if (t < 0) t += L; return t; }
  return t < 0 ? 0 : t > L ? L : t;
}

export function sampleClip(clip, time, out) {
  const t = clipTime(clip, time), keys = clip.keys, n = keys.length;
  let i = 0;
  while (i + 1 < n && keys[i + 1].t <= t + 1e-9) i++;
  const a = keys[i], b = i + 1 < n ? keys[i + 1] : null;
  out.key = i;
  let w = 0;
  if (b) {
    const u = (t - a.t) / (b.t - a.t);
    w = ease(b.ease, u < 0 ? 0 : u > 1 ? 1 : u, b.easePow);
  }
  const A = a.angles, oa = out.angles;
  if (w === 0) oa.set(A);
  else { const B = b.angles; for (let k = 0; k < A.length; k++) oa[k] = A[k] + (B[k] - A[k]) * w; }
  const ra = a.root, or = out.root;
  if (w === 0) or.set(ra);
  else { const rb = b.root; for (let k = 0; k < 5; k++) or[k] = ra[k] + (rb[k] - ra[k]) * w; }
  const wa = a.weaponPos, wb = b ? b.weaponPos : null;
  out.hasWeaponPos = !!wa;
  if (wa) {
    if (w === 0 || !wb) out.weaponPos.set(wa);
    else for (let k = 0; k < 3; k++) out.weaponPos[k] = wa[k] + (wb[k] - wa[k]) * w;
  }
  return out;
}

// Local rotation of every joint from angles (deg) into quats (Float32Array J*4).
const Q = new Float32Array(4);
export function anglesToQuats(def, angles, quats) {
  const joints = def.rig.joints;
  for (let j = 0; j < joints.length; j++) {
    const s = joints[j].signs;
    q4.fromEuler(Q, s[0] * angles[j * 3] * D2R, s[1] * angles[j * 3 + 1] * D2R, s[2] * angles[j * 3 + 2] * D2R);
    quats[j * 4] = Q[0]; quats[j * 4 + 1] = Q[1]; quats[j * 4 + 2] = Q[2]; quats[j * 4 + 3] = Q[3];
  }
  return quats;
}

// Root quaternion from root pitch, yaw, roll (deg) with the root joint's signs.
export function rootQuat(def, root, out) {
  const s = def.rig.joints[0].signs;
  return q4.fromEuler(out, s[0] * root[2] * D2R, s[1] * root[3] * D2R, s[2] * root[4] * D2R);
}
