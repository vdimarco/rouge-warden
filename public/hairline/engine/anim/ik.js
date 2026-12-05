// Inverse kinematics. Pure code: runs in node.
// Two-bone IK uses the law of cosines. FABRIK is from Aristidou and Lasenby,
// "FABRIK: a fast, iterative solver for the inverse kinematics problem",
// Graphical Models 73(5), 2011.

import { clamp } from './math.js';

// Solve a planar two-bone chain.
// Root is at (0,0). Segment lengths l1, l2. Target (tx,ty), in the same plane.
// Angles are world direction angles in radians (counter-clockwise from +x).
// side is +1 or -1: it picks the elbow side.
// Returns { a1, a2, reached, elbow:[x,y], end:[x,y] }.
export function twoBone(l1, l2, tx, ty, side = 1) {
  const d0 = Math.hypot(tx, ty);
  const maxR = l1 + l2 - 1e-6;
  const minR = Math.abs(l1 - l2) + 1e-6;
  const d = clamp(d0, minR, maxR);
  const base = Math.atan2(ty, tx);
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const a1 = base + side * Math.acos(cosA);
  const ex = Math.cos(a1) * l1, ey = Math.sin(a1) * l1;
  // The second segment points from the elbow to the (clamped) target.
  const px = Math.cos(base) * d, py = Math.sin(base) * d;
  const a2 = Math.atan2(py - ey, px - ex);
  return {
    a1, a2,
    reached: d0 <= maxR && d0 >= minR,
    elbow: [ex, ey],
    end: [ex + Math.cos(a2) * l2, ey + Math.sin(a2) * l2],
  };
}

// FABRIK on a list of points [{x,y,...}]. Lengths are kept. The root stays at pts[0].
// Returns the number of iterations used. Works in 2D or 3D (z is used if present).
export function fabrik(pts, tx, ty, tz = 0, opts = {}) {
  const iters = opts.iters ?? 8, tol = opts.tol ?? 0.25;
  const n = pts.length;
  const is3 = pts[0].z !== undefined;
  const len = [];
  let total = 0;
  for (let i = 0; i < n - 1; i++) {
    const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y, is3 ? pts[i + 1].z - pts[i].z : 0);
    len.push(l); total += l;
  }
  const root = { x: pts[0].x, y: pts[0].y, z: is3 ? pts[0].z : 0 };
  const dist = Math.hypot(tx - root.x, ty - root.y, is3 ? tz - root.z : 0);
  if (dist >= total) {
    // Out of reach: stretch straight toward the target.
    const k = 1 / (dist || 1);
    let x = root.x, y = root.y, z = root.z;
    for (let i = 1; i < n; i++) {
      x += (tx - root.x) * k * len[i - 1]; y += (ty - root.y) * k * len[i - 1];
      pts[i].x = x; pts[i].y = y;
      if (is3) { z += (tz - root.z) * k * len[i - 1]; pts[i].z = z; }
    }
    return 0;
  }
  let it = 0;
  for (; it < iters; it++) {
    const e = pts[n - 1];
    if (Math.hypot(e.x - tx, e.y - ty, is3 ? e.z - tz : 0) <= tol) break;
    // Backward: tip to the target.
    pts[n - 1].x = tx; pts[n - 1].y = ty; if (is3) pts[n - 1].z = tz;
    for (let i = n - 2; i >= 0; i--) pull(pts[i], pts[i + 1], len[i], is3);
    // Forward: root back to its place.
    pts[0].x = root.x; pts[0].y = root.y; if (is3) pts[0].z = root.z;
    for (let i = 1; i < n; i++) pull(pts[i], pts[i - 1], len[i - 1], is3);
  }
  return it;
}

function pull(p, q, l, is3) {
  const dx = p.x - q.x, dy = p.y - q.y, dz = is3 ? p.z - q.z : 0;
  const d = Math.hypot(dx, dy, dz) || 1e-9;
  const k = l / d;
  p.x = q.x + dx * k; p.y = q.y + dy * k;
  if (is3) p.z = q.z + dz * k;
}
