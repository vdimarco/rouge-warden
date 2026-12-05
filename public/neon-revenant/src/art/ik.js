// art/ik.js: analytic two-bone IK (Juckett form). Lane G. No allocation.
//
// Conventions (docs/CONTRACTS.md section 0): px, y DOWN, angles in radians, 0 = +x, positive =
// clockwise on screen. The chain root is at the origin; (tx, ty) is the target relative to it.
//
// bendSign: +1 makes the middle joint's relative angle positive (clockwise). For a leg hanging
// down in a rig that faces +x, +1 puts the knee forward (+x); -1 puts an elbow backward.
// solveBones (art/pose.js) solves in the rig's own facing-right space and mirrors afterwards, so
// the bend flips with facing by itself. A caller that solves in world space must pass
// `bendSign * facing`.

import { ANIMATION } from '../config.js';

/**
 * @param {number} tx target x relative to the chain root
 * @param {number} ty target y relative to the chain root
 * @param {number} d1 length of the first bone (> 0)
 * @param {number} d2 length of the second bone (> 0)
 * @param {number} bendSign +1 or -1
 * @param {Float32Array|Float64Array|number[]} out out[0] = t1, angle of the first bone;
 *        out[1] = t2, angle of the second bone RELATIVE to the first
 * @returns {boolean} true when the target was reachable as given; false when it was clamped to
 *          ANIMATION.ikReach (0.98) of full reach, or pushed out of the dead zone |d1 - d2|
 */
export function solveTwoBone(tx, ty, d1, d2, bendSign, out) {
  const maxReach = (d1 + d2) * ANIMATION.ikReach;
  const diff = d1 > d2 ? d1 - d2 : d2 - d1;
  const minReach = diff + (d1 + d2) * (1 - ANIMATION.ikReach);
  let dist = Math.sqrt(tx * tx + ty * ty);
  let ok = true;
  if (dist < 1e-6) { tx = minReach; ty = 0; dist = minReach; ok = false; }
  if (dist > maxReach) { const s = maxReach / dist; tx *= s; ty *= s; dist = maxReach; ok = false; }
  else if (dist < minReach) { const s = minReach / dist; tx *= s; ty *= s; dist = minReach; ok = false; }
  let c2 = (dist * dist - d1 * d1 - d2 * d2) / (2 * d1 * d2);
  if (c2 > 1) c2 = 1; else if (c2 < -1) c2 = -1;
  const t2 = bendSign < 0 ? -Math.acos(c2) : Math.acos(c2);
  const t1 = Math.atan2(ty, tx) - Math.atan2(d2 * Math.sin(t2), d1 + d2 * c2);
  out[0] = t1; out[1] = t2;
  return ok;
}
