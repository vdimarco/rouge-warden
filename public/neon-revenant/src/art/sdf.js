// art/sdf.js: JS mirror of the GLSL chunk 'sdf' (src/shaders/chunks/sdf.glsl.js). Lane E.
// Same maths, same branch order, so tools, tests and the auto-fit see what the GPU draws.
//
// Conventions (docs/CONTRACTS.md section 0): px, y DOWN, angles clockwise on screen.
// Every sdg* function writes out[0] = signed distance (negative inside), out[1], out[2] = unit
// gradient of the distance in the same space as the input point (y down).
//
// Part parameters (part space = bone space, px). `a`, `b` are the two points of the record,
// `r0`, `r1`, `extra` its three scalars:
//   CIRCLE     centre a, radius r0
//   CAPSULE    segment a-b, radius r0
//   UCAPSULE   segment a-b, radius r0 at a, r1 at b
//   BOX        centre a, half size b
//   RBOX       centre a, half size b (outer), corner radius r0
//   OBOX       segment a-b (centre line), full thickness r0, rounding r1 (grows the shape)
//   TRI        isosceles: apex a, base centre b, base half width r0, rounding r1
//   TRAPEZOID  axis a-b, half width r0 at a, r1 at b, rounding extra
//   ELLIPSE    centre a, radii b
//   ARC        centre a, b = direction of the arc's middle, radius r0, half thickness r1,
//              extra = half aperture in radians (PI = full ring)
//   BEZIER     quadratic: start a, end b, control point (r1, extra), half thickness r0
//   VESICA     lens with tips a and b, half width r0 (clamped to half the length), rounding r1
//   MOON       disc centre a radius r0 minus disc centre b radius r1
//   PIE        centre a, b = direction of the middle, radius r0, extra = half aperture in radians
//
// Mirroring (facing = -1): bones arrive already mirrored (direction (cos, sin) flipped in x), and
// part space y is negated. See evalPart.

import { SHAPE, SHAPE_COUNT, PART, BONE, quantizeNormal } from '../contracts.js';
import { RENDER, HEIGHT_SCALE, LIGHT_BANDS } from '../config.js';

const EPS = 1e-6;
const SQRT3 = 1.7320508075688772;
const abs = Math.abs, sqrt = Math.sqrt, min = Math.min, max = Math.max;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

export function sdgCircle(px, py, ax, ay, r, out) {
  const qx = px - ax, qy = py - ay, l = sqrt(qx * qx + qy * qy);
  out[0] = l - r;
  if (l > EPS) { out[1] = qx / l; out[2] = qy / l; } else { out[1] = 1; out[2] = 0; }
}

export function sdgCapsule(px, py, ax, ay, bx, by, r, out) {
  const pax = px - ax, pay = py - ay, bax = bx - ax, bay = by - ay;
  const bb = bax * bax + bay * bay;
  const h = bb > EPS ? clamp((pax * bax + pay * bay) / bb, 0, 1) : 0;
  const qx = pax - h * bax, qy = pay - h * bay, l = sqrt(qx * qx + qy * qy);
  out[0] = l - r;
  if (l > EPS) { out[1] = qx / l; out[2] = qy / l; }
  else if (bb > EPS) { const il = 1 / sqrt(bb); out[1] = -bay * il; out[2] = bax * il; }
  else { out[1] = 1; out[2] = 0; }
}

export function sdgUCapsule(px, py, ax, ay, bx, by, r0, r1, out) {
  const bax = bx - ax, bay = by - ay;
  const L = sqrt(bax * bax + bay * bay);
  if (L <= EPS || abs(r0 - r1) >= L) { // one end disc contains the other
    if (r0 >= r1) sdgCircle(px, py, ax, ay, r0, out); else sdgCircle(px, py, bx, by, r1, out);
    return;
  }
  const eyx = bax / L, eyy = bay / L, exx = eyy, exy = -eyx;
  const qx = px - ax, qy = py - ay;
  let lx = qx * exx + qy * exy;
  const ly = qx * eyx + qy * eyy;
  const sx = lx < 0 ? -1 : 1; lx = abs(lx);
  const sb = (r0 - r1) / L, sa = sqrt(1 - sb * sb);
  const k = -sb * lx + sa * ly;
  let d, gx, gy;
  if (k < 0) {
    const l = sqrt(lx * lx + ly * ly);
    d = l - r0;
    if (l > EPS) { gx = lx / l; gy = ly / l; } else { gx = 0; gy = -1; }
  } else if (k > sa * L) {
    const ty = ly - L, l = sqrt(lx * lx + ty * ty);
    d = l - r1;
    if (l > EPS) { gx = lx / l; gy = ty / l; } else { gx = 0; gy = 1; }
  } else {
    d = lx * sa + ly * sb - r0; gx = sa; gy = sb;
  }
  gx *= sx;
  out[0] = d; out[1] = gx * exx + gy * eyx; out[2] = gx * exy + gy * eyy;
}

/** Box centred on the origin, half size (hx, hy). Local helper shared by BOX, RBOX and OBOX. */
function boxLocal(qx, qy, hx, hy, out) {
  const wx = abs(qx) - hx, wy = abs(qy) - hy;
  const sx = qx < 0 ? -1 : 1, sy = qy < 0 ? -1 : 1;
  const g = max(wx, wy);
  if (g > 0) {
    const mx = max(wx, 0), my = max(wy, 0), l = sqrt(mx * mx + my * my);
    out[0] = l; out[1] = sx * mx / l; out[2] = sy * my / l;
  } else {
    out[0] = g;
    if (wx > wy) { out[1] = sx; out[2] = 0; } else { out[1] = 0; out[2] = sy; }
  }
}

export function sdgBox(px, py, ax, ay, hx, hy, out) { boxLocal(px - ax, py - ay, hx, hy, out); }

export function sdgRBox(px, py, ax, ay, hx, hy, r, out) {
  const rr = clamp(r, 0, min(hx, hy));
  boxLocal(px - ax, py - ay, hx - rr, hy - rr, out);
  out[0] -= rr;
}

export function sdgOBox(px, py, ax, ay, bx, by, th, round, out) {
  const bax = bx - ax, bay = by - ay;
  const L = sqrt(bax * bax + bay * bay);
  let dx = 1, dy = 0;
  if (L > EPS) { dx = bax / L; dy = bay / L; }
  const qx = px - (ax + bx) * 0.5, qy = py - (ay + by) * 0.5;
  boxLocal(qx * dx + qy * dy, -qx * dy + qy * dx, L * 0.5, th * 0.5, out);
  const gx = out[1], gy = out[2];
  out[0] -= round; out[1] = gx * dx - gy * dy; out[2] = gx * dy + gy * dx;
}

export function sdgTri(px, py, ax, ay, bx, by, hw, round, out) {
  const bax = bx - ax, bay = by - ay;
  const L = sqrt(bax * bax + bay * bay);
  let eyx = 0, eyy = 1;
  if (L > EPS) { eyx = bax / L; eyy = bay / L; }
  const exx = eyy, exy = -eyx;
  const rx = px - ax, ry = py - ay;
  let lx = rx * exx + ry * exy;
  const ly = rx * eyx + ry * eyy;
  const sx = lx < 0 ? -1 : 1; lx = abs(lx);
  const qx = max(hw, 1e-4), qy = max(L, 1e-4);
  const t1 = clamp((lx * qx + ly * qy) / (qx * qx + qy * qy), 0, 1);
  const e1x = lx - qx * t1, e1y = ly - qy * t1;       // from the slanted edge
  const t2 = clamp(lx / qx, 0, 1);
  const e2x = lx - qx * t2, e2y = ly - qy;            // from the base
  const d1 = e1x * e1x + e1y * e1y, d2 = e2x * e2x + e2y * e2y;
  const inside = min(ly * qx - lx * qy, qy - ly) > 0;
  const sg = inside ? -1 : 1;
  let dist, gx, gy;
  if (d1 < d2) {
    dist = sqrt(d1);
    if (dist > EPS) { gx = sg * e1x / dist; gy = sg * e1y / dist; }
    else { const il = 1 / sqrt(qx * qx + qy * qy); gx = qy * il; gy = -qx * il; }
  } else {
    dist = sqrt(d2);
    if (dist > EPS) { gx = sg * e2x / dist; gy = sg * e2y / dist; } else { gx = 0; gy = 1; }
  }
  gx *= sx;
  out[0] = sg * dist - round; out[1] = gx * exx + gy * eyx; out[2] = gx * exy + gy * eyy;
}

export function sdgTrapezoid(px, py, ax, ay, bx, by, ra, rb, round, out) {
  const bax = bx - ax, bay = by - ay;
  let L = sqrt(bax * bax + bay * bay);
  let eyx = 0, eyy = 1;
  if (L > EPS) { eyx = bax / L; eyy = bay / L; }
  L = max(L, 1e-4);
  const exx = eyy, exy = -eyx;
  const qx = px - ax, qy = py - ay;
  let x = qx * exx + qy * exy;
  const y = qx * eyx + qy * eyy;
  const sx = x < 0 ? -1 : 1; x = abs(x);
  const nearA = y < 0.5 * L;
  const cax = max(0, x - (nearA ? ra : rb));
  const cay = nearA ? y : y - L;                       // signed offset from the nearer cap line
  const between = y > 0 && y < L;
  const rba = rb - ra;
  const f = clamp((rba * (x - ra) + y * L) / (rba * rba + L * L), 0, 1);
  const cbx = x - ra - f * rba, cby = y - f * L;
  const sg = (cbx < 0 && between) ? -1 : 1;
  const dA = cax * cax + cay * cay, dB = cbx * cbx + cby * cby;
  let dist, gx, gy;
  if (dA < dB) {
    dist = sqrt(dA);
    if (dist > EPS) { gx = sg * cax / dist; gy = sg * cay / dist; } else { gx = 0; gy = nearA ? -1 : 1; }
  } else {
    dist = sqrt(dB);
    if (dist > EPS) { gx = sg * cbx / dist; gy = sg * cby / dist; }
    else { const il = 1 / sqrt(L * L + rba * rba); gx = L * il; gy = -rba * il; }
  }
  gx *= sx;
  out[0] = sg * dist - round; out[1] = gx * exx + gy * eyx; out[2] = gx * exy + gy * eyy;
}

/** Number of fixed-point iterations of the ellipse closest-point solve. Same in GLSL. */
export const ELLIPSE_ITERATIONS = 5;

export function sdgEllipse(px, py, ax, ay, rxIn, ryIn, out) {
  const rx = max(rxIn, 1e-3), ry = max(ryIn, 1e-3);
  if (abs(rx - ry) < 1e-4) { sdgCircle(px, py, ax, ay, rx, out); return; }
  const ox = px - ax, oy = py - ay;
  const sx = ox < 0 ? -1 : 1, sy = oy < 0 ? -1 : 1;
  const x0 = abs(ox), y0 = abs(oy);
  // Closest point by the evolute iteration (first quadrant). No trig, stable in 32-bit floats.
  let tx = 0.7071067811865476, ty = 0.7071067811865476;
  const ee = rx * rx - ry * ry;
  for (let i = 0; i < ELLIPSE_ITERATIONS; i++) {
    const ex = ee * tx * tx * tx / rx, ey = -ee * ty * ty * ty / ry;
    const ux = rx * tx - ex, uy = ry * ty - ey;
    const vx = x0 - ex, vy = y0 - ey;
    const r = sqrt(ux * ux + uy * uy), q = max(sqrt(vx * vx + vy * vy), 1e-8);
    tx = clamp((vx * r / q + ex) / rx, 0, 1);
    ty = clamp((vy * r / q + ey) / ry, 0, 1);
    const t = sqrt(tx * tx + ty * ty);
    if (t > 1e-8) { tx /= t; ty /= t; } else { tx = 1; ty = 0; }
  }
  const cx = rx * tx, cy = ry * ty;
  const dx = x0 - cx, dy = y0 - cy;
  const dist = sqrt(dx * dx + dy * dy);
  const nx = x0 / rx, ny = y0 / ry;
  const sg = nx * nx + ny * ny < 1 ? -1 : 1;
  let gx, gy;
  if (dist > EPS) { gx = sg * dx / dist; gy = sg * dy / dist; }
  else { const mx = cx / (rx * rx), my = cy / (ry * ry), il = 1 / sqrt(mx * mx + my * my); gx = mx * il; gy = my * il; }
  out[0] = sg * dist; out[1] = gx * sx; out[2] = gy * sy;
}

export function sdgArc(px, py, ax, ay, dirx, diry, ra, rb, aperture, out) {
  const dl = sqrt(dirx * dirx + diry * diry);
  let eyx = 0, eyy = 1;
  if (dl > EPS) { eyx = dirx / dl; eyy = diry / dl; }
  const exx = eyy, exy = -eyx;
  const qx = px - ax, qy = py - ay;
  let lx = qx * exx + qy * exy;
  const ly = qx * eyx + qy * eyy;
  const sx = lx < 0 ? -1 : 1; lx = abs(lx);
  let scx = Math.sin(aperture), scy = Math.cos(aperture);
  const scl = 1 / sqrt(scx * scx + scy * scy); scx *= scl; scy *= scl;   // GPU sin/cos are not exactly unit
  let d, gx, gy;
  if (scy * lx > scx * ly) {                           // past the end: distance to the end point
    const vx = lx - scx * ra, vy = ly - scy * ra, l = sqrt(vx * vx + vy * vy);
    d = l;
    if (l > EPS) { gx = vx / l; gy = vy / l; } else { gx = scx; gy = scy; }
  } else {
    const l = sqrt(lx * lx + ly * ly), t = l - ra;
    d = abs(t);
    const s = t < 0 ? -1 : 1;
    if (l > EPS) { gx = s * lx / l; gy = s * ly / l; } else { gx = 0; gy = -1; }
  }
  gx *= sx;
  out[0] = d - rb; out[1] = gx * exx + gy * eyx; out[2] = gx * exy + gy * eyy;
}

/** Newton refinements of the bezier parameter after the closed-form solve. Same in GLSL. */
export const BEZIER_NEWTON_STEPS = 2;

/** Quadratic bezier A -> C with control B, half thickness r. */
export function sdgBezier(px, py, Ax, Ay, Cx, Cy, Bx, By, r, out) {
  const ax = Bx - Ax, ay = By - Ay;
  const bx = Ax - 2 * Bx + Cx, by = Ay - 2 * By + Cy;
  const bb = bx * bx + by * by;
  if (bb < 0.01) { sdgCapsule(px, py, Ax, Ay, Cx, Cy, r, out); return; } // control on the chord: a line
  const cx = ax * 2, cy = ay * 2;
  const dx = Ax - px, dy = Ay - py;
  const kk = 1 / bb;
  const kx = kk * (ax * bx + ay * by);
  const ky = kk * (2 * (ax * ax + ay * ay) + (dx * bx + dy * by)) / 3;
  const kz = kk * (dx * ax + dy * ay);
  const p = ky - kx * kx;
  const p3 = p * p * p;
  const q = kx * (2 * kx * kx - 3 * ky) + kz;
  let h = q * q + 4 * p3;
  let t, vx, vy, res;
  if (h >= 0) {
    h = sqrt(h);
    const x0 = (h - q) * 0.5, x1 = (-h - q) * 0.5;
    const u0 = (x0 < 0 ? -1 : 1) * Math.pow(abs(x0), 1 / 3), u1 = (x1 < 0 ? -1 : 1) * Math.pow(abs(x1), 1 / 3);
    t = clamp(u0 + u1 - kx, 0, 1);
    vx = dx + (cx + bx * t) * t; vy = dy + (cy + by * t) * t;
    res = vx * vx + vy * vy;
  } else {
    const z = sqrt(-p);
    const v = Math.acos(clamp(q / (p * z * 2), -1, 1)) / 3;
    const m = Math.cos(v), n = Math.sin(v) * SQRT3;
    const ta = clamp((m + m) * z - kx, 0, 1), tb = clamp((-n - m) * z - kx, 0, 1);
    const wx = dx + (cx + bx * ta) * ta, wy = dy + (cy + by * ta) * ta;
    const zx = dx + (cx + bx * tb) * tb, zy = dy + (cy + by * tb) * tb;
    const ra = wx * wx + wy * wy, rb = zx * zx + zy * zy;
    if (ra < rb) { t = ta; vx = wx; vy = wy; res = ra; } else { t = tb; vx = zx; vy = zy; res = rb; }
  }
  // Two Newton steps on t: the closed form loses digits in 32-bit floats near the curve's evolute.
  for (let i = 0; i < BEZIER_NEWTON_STEPS; i++) {
    const ex = cx + 2 * bx * t, ey = cy + 2 * by * t;
    const den = ex * ex + ey * ey + 2 * (vx * bx + vy * by);
    if (den > 1e-8) {
      t = clamp(t - (vx * ex + vy * ey) / den, 0, 1);
      vx = dx + (cx + bx * t) * t; vy = dy + (cy + by * t) * t;
    }
  }
  res = vx * vx + vy * vy;
  const dist = sqrt(res);
  out[0] = dist - r;
  if (dist > EPS) { out[1] = -vx / dist; out[2] = -vy / dist; }
  else {
    const tx = cx + 2 * bx * t, ty = cy + 2 * by * t, tl = sqrt(tx * tx + ty * ty);
    if (tl > EPS) { out[1] = -ty / tl; out[2] = tx / tl; } else { out[1] = 1; out[2] = 0; }
  }
}

export function sdgVesica(px, py, ax, ay, bx, by, wIn, round, out) {
  const bax = bx - ax, bay = by - ay;
  const L = sqrt(bax * bax + bay * bay);
  let eyx = 0, eyy = 1;
  if (L > EPS) { eyx = bax / L; eyy = bay / L; }
  const exx = eyy, exy = -eyx;
  const hh = max(L * 0.5, 1e-3);
  const w = clamp(wIn, 1e-3, hh);
  const d = (hh * hh - w * w) / (2 * w), r = (hh * hh + w * w) / (2 * w);
  const qx = px - (ax + bx) * 0.5, qy = py - (ay + by) * 0.5;
  let lx = qx * exx + qy * exy, ly = qx * eyx + qy * eyy;
  const sx = lx < 0 ? -1 : 1, sy = ly < 0 ? -1 : 1;
  lx = abs(lx); ly = abs(ly);
  let dist, gx, gy;
  if ((ly - hh) * d > lx * hh) {                       // beyond a tip
    const vy = ly - hh, l = sqrt(lx * lx + vy * vy);
    dist = l;
    if (l > EPS) { gx = lx / l; gy = vy / l; } else { gx = 0; gy = 1; }
  } else {
    const vx = lx + d, l = sqrt(vx * vx + ly * ly);
    dist = l - r;
    if (l > EPS) { gx = vx / l; gy = ly / l; } else { gx = 1; gy = 0; }
  }
  gx *= sx; gy *= sy;
  out[0] = dist - round; out[1] = gx * exx + gy * eyx; out[2] = gx * exy + gy * eyy;
}

export function sdgMoon(px, py, ax, ay, bx, by, ra, rb, out) {
  const bax = bx - ax, bay = by - ay;
  const d = sqrt(bax * bax + bay * bay);
  const qx = px - ax, qy = py - ay;
  if (d < 1e-4) {                                      // concentric: a ring
    const l = sqrt(qx * qx + qy * qy);
    let gx = 1, gy = 0;
    if (l > EPS) { gx = qx / l; gy = qy / l; }
    if (l - ra > rb - l) { out[0] = l - ra; out[1] = gx; out[2] = gy; }
    else { out[0] = rb - l; out[1] = -gx; out[2] = -gy; }
    return;
  }
  const exx = bax / d, exy = bay / d, eyx = -exy, eyy = exx;
  const lx = qx * exx + qy * exy;
  let ly = qx * eyx + qy * eyy;
  const sy = ly < 0 ? -1 : 1; ly = abs(ly);
  const ca = (ra * ra - rb * rb + d * d) / (2 * d);
  const cb = sqrt(max(ra * ra - ca * ca, 0));
  let dist, gx, gy;
  if (d * (lx * cb - ly * ca) > d * d * max(cb - ly, 0)) {   // nearest feature is a horn tip
    const vx = lx - ca, vy = ly - cb, l = sqrt(vx * vx + vy * vy);
    dist = l;
    if (l > EPS) { gx = vx / l; gy = vy / l; } else { gx = 0; gy = 1; }
  } else {
    const l1 = sqrt(lx * lx + ly * ly);
    const vx = lx - d, l2 = sqrt(vx * vx + ly * ly);
    if (l1 - ra > rb - l2) {
      dist = l1 - ra;
      if (l1 > EPS) { gx = lx / l1; gy = ly / l1; } else { gx = -1; gy = 0; }
    } else {
      dist = rb - l2;
      if (l2 > EPS) { gx = -vx / l2; gy = -ly / l2; } else { gx = -1; gy = 0; }
    }
  }
  gy *= sy;
  out[0] = dist; out[1] = gx * exx + gy * eyx; out[2] = gx * exy + gy * eyy;
}

export function sdgPie(px, py, ax, ay, dirx, diry, r, aperture, out) {
  const dl = sqrt(dirx * dirx + diry * diry);
  let eyx = 0, eyy = 1;
  if (dl > EPS) { eyx = dirx / dl; eyy = diry / dl; }
  const exx = eyy, exy = -eyx;
  const qx = px - ax, qy = py - ay;
  let lx = qx * exx + qy * exy;
  const ly = qx * eyx + qy * eyy;
  const sx = lx < 0 ? -1 : 1; lx = abs(lx);
  let cx = Math.sin(aperture), cy = Math.cos(aperture);
  const cn = 1 / sqrt(cx * cx + cy * cy); cx *= cn; cy *= cn;            // GPU sin/cos are not exactly unit
  const len = sqrt(lx * lx + ly * ly);
  const l = len - r;
  const along = lx * cx + ly * cy;
  const side = cy * lx - cx * ly;
  // Signed distance to the straight edge and its gradient.
  let e, egx, egy;
  if (along > 0 && along < r) { e = side; egx = cy; egy = -cx; }         // foot on the edge: exact normal
  else {
    const cl = clamp(along, 0, r);
    const vx = lx - cx * cl, vy = ly - cy * cl;
    const m = sqrt(vx * vx + vy * vy);
    const sg = side > 0 ? 1 : side < 0 ? -1 : 0;
    e = m * sg;
    if (m > EPS) { egx = sg * vx / m; egy = sg * vy / m; } else { egx = cy; egy = -cx; }
  }
  let d, gx, gy;
  if (l > e) {
    d = l;
    if (len > EPS) { gx = lx / len; gy = ly / len; } else { gx = cx; gy = cy; }
  } else { d = e; gx = egx; gy = egy; }
  gx *= sx;
  out[0] = d; out[1] = gx * exx + gy * eyx; out[2] = gx * exy + gy * eyy;
}

// ---------------------------------------------------------------------------
// Dispatch and combinators
// ---------------------------------------------------------------------------

/** Distance + gradient of one shape in part space. Mirror of GLSL sdgShape. */
export function sdgShape(shape, px, py, ax, ay, bx, by, r0, r1, ex, out) {
  switch (shape) {
    case SHAPE.CIRCLE: sdgCircle(px, py, ax, ay, r0, out); break;
    case SHAPE.CAPSULE: sdgCapsule(px, py, ax, ay, bx, by, r0, out); break;
    case SHAPE.UCAPSULE: sdgUCapsule(px, py, ax, ay, bx, by, r0, r1, out); break;
    case SHAPE.BOX: sdgBox(px, py, ax, ay, bx, by, out); break;
    case SHAPE.RBOX: sdgRBox(px, py, ax, ay, bx, by, r0, out); break;
    case SHAPE.OBOX: sdgOBox(px, py, ax, ay, bx, by, r0, r1, out); break;
    case SHAPE.TRI: sdgTri(px, py, ax, ay, bx, by, r0, r1, out); break;
    case SHAPE.TRAPEZOID: sdgTrapezoid(px, py, ax, ay, bx, by, r0, r1, ex, out); break;
    case SHAPE.ELLIPSE: sdgEllipse(px, py, ax, ay, bx, by, out); break;
    case SHAPE.ARC: sdgArc(px, py, ax, ay, bx, by, r0, r1, ex, out); break;
    case SHAPE.BEZIER: sdgBezier(px, py, ax, ay, bx, by, r1, ex, r0, out); break;
    case SHAPE.VESICA: sdgVesica(px, py, ax, ay, bx, by, r0, r1, out); break;
    case SHAPE.MOON: sdgMoon(px, py, ax, ay, bx, by, r0, r1, out); break;
    case SHAPE.PIE: sdgPie(px, py, ax, ay, bx, by, r0, ex, out); break;
    default: out[0] = 1e9; out[1] = 1; out[2] = 0;
  }
}

const _s = new Float64Array(3);

/**
 * Signed distance of the part record at `off` in `part` (16 floats, contracts.PART layout),
 * for a point in part space.
 */
export function sdShape(shape, px, py, part, off) {
  sdgShape(shape, px, py, part[off + PART.T1_AX], part[off + PART.T1_AY], part[off + PART.T1_BX], part[off + PART.T1_BY],
    part[off + PART.T2_R0], part[off + PART.T2_R1], part[off + PART.T2_EXTRA], _s);
  return _s[0];
}

/** Hard union of two (d, gx, gy) triples: a and b are arrays, result in out (may alias a). */
export function sdgMin(a, b, out) {
  if (a[0] < b[0]) { out[0] = a[0]; out[1] = a[1]; out[2] = a[2]; } else { out[0] = b[0]; out[1] = b[1]; out[2] = b[2]; }
}

/**
 * Quadratic smooth union (iq). k = blend thickness in px, also the largest inflation.
 * The gradient of the result is NOT unit length inside the blend; normalize it once at the end.
 * out may alias a.
 */
export function sdgSmin(a, b, k, out) {
  const k4 = k * 4;
  const h = max(k4 - abs(a[0] - b[0]), 0);
  const m = 0.25 * h * h / k4, n = 0.5 * h / k4;
  const t = a[0] < b[0] ? n : 1 - n;
  const d = min(a[0], b[0]) - m;
  const gx = a[1] + (b[1] - a[1]) * t, gy = a[2] + (b[2] - a[2]) * t;
  out[0] = d; out[1] = gx; out[2] = gy;
}

/** Scalar smooth union, same formula as sdgSmin's distance. */
export function smin(a, b, k) {
  const k4 = k * 4;
  const h = max(k4 - abs(a - b), 0);
  return min(a, b) - 0.25 * h * h / k4;
}

/**
 * Bevel rule of SYNTHESIS 1.5, mirror of GLSL pvBevel. d signed distance, (gx, gy) unit gradient
 * with y down, w bevel width. out = normal x, y (y UP), z, height above base in px.
 */
export function bevel(d, gx, gy, w, out) {
  const s = clamp(1 + d / max(w, 1e-4), 0, 1);
  const c = sqrt(max(1 - s * s, 0));
  out[0] = gx * s; out[1] = -gy * s; out[2] = c; out[3] = w * c;
}

/**
 * One part at a world pixel. Mirror of GLSL evalPart.
 * @param {Float32Array} parts packed part records
 * @param {number} off float offset of the part record
 * @param {Float32Array|number[]} bones x, y, cos, sin per bone
 * @param {number} boneBase index of the rig's first bone in `bones`
 * @param {number} facing 1 or -1
 * @param {number} ox, oy added to every bone position (the entity root)
 * out = d, gx, gy (world, y down)
 */
export function evalPart(parts, off, bones, boneBase, facing, ox, oy, wx, wy, out) {
  const bo = (boneBase + (parts[off + PART.T0_BONE] | 0)) * BONE.FLOATS;
  const c = bones[bo + BONE.COS], s = bones[bo + BONE.SIN];
  const qx = wx - (bones[bo + BONE.X] + ox), qy = wy - (bones[bo + BONE.Y] + oy);
  const lx = c * qx + s * qy, ly = (-s * qx + c * qy) * facing;
  sdgShape(parts[off + PART.T0_SHAPE] | 0, lx, ly,
    parts[off + PART.T1_AX], parts[off + PART.T1_AY], parts[off + PART.T1_BX], parts[off + PART.T1_BY],
    parts[off + PART.T2_R0], parts[off + PART.T2_R1], parts[off + PART.T2_EXTRA], out);
  const gx = out[1], gy = out[2] * facing;
  out[1] = c * gx - s * gy; out[2] = s * gx + c * gy;
}

// ---------------------------------------------------------------------------
// Rig packing: rig JSON parts -> the float rows of the part texture
// ---------------------------------------------------------------------------

/** Bits above the 8 GFLAG bits in the part's flags float hold emissive strength in 1/16 units. */
export const PART_EMISSIVE_SHIFT = 256;
export const PART_EMISSIVE_UNITS = 16;
/** Ramp level an emissive part glows with: clamp(EMISSIVE_LEVEL + shade, 0, 7). */
export const EMISSIVE_LEVEL = 5;
/** Group layer bias range. The instance depth uses (bias + 16) of 32 slots per entity. */
export const LAYER_BIAS_MIN = -16;
export const LAYER_BIAS_MAX = 15;

const SHAPE_BY_NAME = Object.freeze({
  ...SHAPE, SEGMENT: SHAPE.CAPSULE, UNEVEN_CAPSULE: SHAPE.UCAPSULE, ROUNDED_BOX: SHAPE.RBOX, ORIENTED_BOX: SHAPE.OBOX,
  TRIANGLE: SHAPE.TRI, QUAD_BEZIER: SHAPE.BEZIER,
});

function num(v, dflt) { return typeof v === 'number' && Number.isFinite(v) ? v : dflt; }
function pair(v, i) { return Array.isArray(v) || ArrayBuffer.isView(v) ? num(v[i], 0) : 0; }

/** Bounding circle of a part record in part space: out = cx, cy, radius. */
export function partBound(parts, off, out) {
  const shape = parts[off + PART.T0_SHAPE] | 0;
  const ax = parts[off + PART.T1_AX], ay = parts[off + PART.T1_AY], bx = parts[off + PART.T1_BX], by = parts[off + PART.T1_BY];
  const r0 = parts[off + PART.T2_R0], r1 = parts[off + PART.T2_R1], ex = parts[off + PART.T2_EXTRA];
  const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, hl = 0.5 * sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
  let cx = ax, cy = ay, r = 0;
  switch (shape) {
    case SHAPE.CIRCLE: r = r0; break;
    case SHAPE.CAPSULE: cx = mx; cy = my; r = hl + r0; break;
    case SHAPE.UCAPSULE: cx = mx; cy = my; r = hl + max(r0, r1); break;
    case SHAPE.BOX: case SHAPE.RBOX: r = sqrt(bx * bx + by * by); break;
    case SHAPE.OBOX: cx = mx; cy = my; r = hl + r0 * 0.5 + max(r1, 0); break;
    case SHAPE.TRI: cx = mx; cy = my; r = hl + r0 + max(r1, 0); break;
    case SHAPE.TRAPEZOID: cx = mx; cy = my; r = hl + max(r0, r1) + max(ex, 0); break;
    case SHAPE.ELLIPSE: r = max(bx, by); break;
    case SHAPE.ARC: r = r0 + r1; break;
    case SHAPE.BEZIER: {
      cx = mx; cy = my;
      const kx = r1 - mx, ky = ex - my;
      r = max(hl, sqrt(kx * kx + ky * ky)) + r0;
      break;
    }
    case SHAPE.VESICA: cx = mx; cy = my; r = hl + max(r1, 0); break;
    case SHAPE.MOON: r = r0; break;
    case SHAPE.PIE: r = r0; break;
    default: r = 0;
  }
  out[0] = cx; out[1] = cy; out[2] = max(r, 0);
}

function defaultBevel(shape, r0, r1, bx, by) {
  switch (shape) {
    case SHAPE.CIRCLE: case SHAPE.CAPSULE: return max(r0, 0.5);
    case SHAPE.UCAPSULE: return max(r0, r1, 0.5);
    case SHAPE.ELLIPSE: return max(min(bx, by), 0.5);
    default: return 1;
  }
}

const packCache = new WeakMap();
const _b3 = new Float64Array(3);

/**
 * Normalize a rig's parts into the packed form shared by rasterizeRig and render/rigdraw.js.
 *
 * Part JSON (research 05 section 5), all fields optional except shape:
 *   { shape: number | name, a:[x,y], b:[x,y], r0, r1, extra, bone: index | name, layer, group, k,
 *     ramp: id | name, baseShade (or shade), bevel, dither, flags (GFLAG bits), emissive (0..8) }
 * Parts with the same `group` value are smooth-unioned and drawn as one quad; a part without
 * `group` is its own group. Groups keep first-appearance order; parts keep rig order inside a
 * group. A group with more than 8 parts is split (a warning is recorded).
 *
 * @param {object} rig { parts: object[], bones?: {name}[], boneCount?: number }
 * @param {{rampId?: (name:string)=>number, fresh?: boolean}} [opts]
 * @returns {PackedRig}
 */
export function packRig(rig, opts) {
  if (rig && rig.parts instanceof Float32Array && rig.groupRow) return rig; // already packed
  if (Array.isArray(rig)) rig = { parts: rig };
  const resolver = opts && opts.rampId;
  if (!resolver && !(opts && opts.fresh)) {
    const hit = packCache.get(rig);
    if (hit) return hit;
  }
  const src = rig.parts || [];
  const bones = rig.bones || [];
  const warnings = [];
  const boneIndex = (b, i) => {
    if (typeof b === 'number') return b | 0;
    if (typeof b === 'string') {
      const k = bones.findIndex((x) => x && x.name === b);
      if (k >= 0) return k;
      warnings.push(`part ${i}: unknown bone "${b}", using bone 0`);
    }
    return 0;
  };
  // Group assignment in first-appearance order, split at MAX_PER_GROUP.
  const keyOf = (p, i) => (p.group === undefined || p.group === null ? '\u0000solo' + i : 'g' + String(p.group));
  const groups = []; const open = new Map();
  for (let i = 0; i < src.length; i++) {
    const key = keyOf(src[i], i);
    let g = open.get(key);
    if (!g || g.length >= PART.MAX_PER_GROUP) {
      if (g) warnings.push(`group ${String(src[i].group)} has more than ${PART.MAX_PER_GROUP} parts and was split`);
      g = []; groups.push(g); open.set(key, g);
    }
    g.push(i);
  }
  const n = src.length;
  const out = {
    partCount: n,
    parts: new Float32Array(n * PART.FLOATS),
    source: new Uint16Array(n),          // packed index -> index in rig.parts
    bound: new Float32Array(n * 3),      // cx, cy, r per part, part space
    groupCount: groups.length,
    groupRow: new Uint16Array(groups.length),   // first packed part of the group
    groupSize: new Uint8Array(groups.length),
    groupLayer: new Int8Array(groups.length),   // layer bias of the group (its first part)
    groupK: new Float32Array(groups.length),    // largest k in the group (quad inflation)
    groupOrder: new Uint16Array(groups.length), // back-to-front draw order (layer bias, then index)
    boneCount: 0,
    warnings,
  };
  let row = 0, maxBone = -1;
  for (let g = 0; g < groups.length; g++) {
    out.groupRow[g] = row; out.groupSize[g] = groups[g].length;
    let kMax = 0;
    for (let j = 0; j < groups[g].length; j++, row++) {
      const i = groups[g][j], p = src[i], o = row * PART.FLOATS, f = out.parts;
      let shape = typeof p.shape === 'string' ? SHAPE_BY_NAME[p.shape.toUpperCase()] : p.shape;
      if (!(shape >= 0 && shape < SHAPE_COUNT)) { warnings.push(`part ${i}: unknown shape ${String(p.shape)}, using CIRCLE`); shape = SHAPE.CIRCLE; }
      const bone = boneIndex(p.bone, i);
      if (bone > maxBone) maxBone = bone;
      const layer = clamp(Math.round(num(p.layer, 0)), LAYER_BIAS_MIN, LAYER_BIAS_MAX);
      const k = clamp(num(p.k, 1), 0, RENDER.blendKMax);
      if (j === 0) out.groupLayer[g] = layer;
      if (j > 0 && k > kMax) kMax = k;
      let ramp = p.ramp;
      if (typeof ramp === 'string') {
        if (resolver) ramp = resolver(ramp);
        else { warnings.push(`part ${i}: ramp name "${ramp}" needs opts.rampId, using 0`); ramp = 0; }
      }
      const r0 = num(p.r0, num(p.r, 0)), r1 = num(p.r1, 0);
      const bx = pair(p.b, 0), by = pair(p.b, 1);
      f[o + PART.T0_SHAPE] = shape; f[o + PART.T0_BONE] = bone; f[o + PART.T0_LAYER_BIAS] = layer; f[o + PART.T0_K] = k;
      f[o + PART.T1_AX] = pair(p.a, 0); f[o + PART.T1_AY] = pair(p.a, 1); f[o + PART.T1_BX] = bx; f[o + PART.T1_BY] = by;
      f[o + PART.T2_R0] = r0; f[o + PART.T2_R1] = r1; f[o + PART.T2_EXTRA] = num(p.extra, 0);
      f[o + PART.T2_BEVEL] = num(p.bevel, defaultBevel(shape, r0, r1, bx, by));
      f[o + PART.T3_RAMP] = clamp(Math.round(num(ramp, 0)), 0, 255);
      f[o + PART.T3_SHADE] = clamp(Math.round(num(p.baseShade, num(p.shade, 0))), -LIGHT_BANDS, LIGHT_BANDS);
      f[o + PART.T3_DITHER] = clamp(num(p.dither, RENDER.ditherCharacter), 0, 1);
      const em = clamp(Math.round(num(p.emissive, 0) * PART_EMISSIVE_UNITS), 0, RENDER.emissiveMax * PART_EMISSIVE_UNITS);
      f[o + PART.T3_FLAGS] = (num(p.flags, 0) & 255) + PART_EMISSIVE_SHIFT * em;
      out.source[row] = i;
      partBound(f, o, _b3);
      out.bound[row * 3] = _b3[0]; out.bound[row * 3 + 1] = _b3[1]; out.bound[row * 3 + 2] = _b3[2];
    }
    out.groupK[g] = kMax;
  }
  out.boneCount = max(num(rig.boneCount, 0), bones.length, maxBone + 1);
  const order = Array.from({ length: groups.length }, (_, i) => i).sort((x, y) => (out.groupLayer[x] - out.groupLayer[y]) || (x - y));
  out.groupOrder.set(order);
  if (!resolver && !(opts && opts.fresh)) packCache.set(rig, out);
  return out;
}

/**
 * World-space bounds of one group, padded: out = x0, y0, x1, y1 (integers, x1/y1 exclusive).
 * Same code path for the GPU quad (render/rigdraw.js) and the software rasterizer.
 * A part is bounded by its circle (packed.bound), except BOX and RBOX, which use the exact box of
 * the rotated half extents: |cos| hx + |sin| hy by |sin| hx + |cos| hy. For an axis-aligned
 * 640x320 wall that is 640x320 px of fragment work where the circle gave 716x716 (round-1 fix).
 * @returns {boolean} false when the group is empty
 */
export function groupBounds(packed, g, bones, boneBase, facing, ox, oy, pad, out) {
  const row = packed.groupRow[g], n = packed.groupSize[g];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const o = (row + i) * PART.FLOATS, bo = (boneBase + (packed.parts[o + PART.T0_BONE] | 0)) * BONE.FLOATS;
    const c = bones[bo + BONE.COS], s = bones[bo + BONE.SIN];
    const cx = packed.bound[(row + i) * 3], cy = packed.bound[(row + i) * 3 + 1] * facing, r = packed.bound[(row + i) * 3 + 2];
    const wx = bones[bo + BONE.X] + ox + c * cx - s * cy, wy = bones[bo + BONE.Y] + oy + s * cx + c * cy;
    let ex = r, ey = r;
    const shape = packed.parts[o + PART.T0_SHAPE] | 0;
    if (shape === SHAPE.BOX || shape === SHAPE.RBOX) {
      const hx = abs(packed.parts[o + PART.T1_BX]), hy = abs(packed.parts[o + PART.T1_BY]);
      const ac = abs(c), as = abs(s);
      ex = ac * hx + as * hy; ey = as * hx + ac * hy;
      if (ex > r) ex = r;       // never larger than the circle (guards a non-unit bone)
      if (ey > r) ey = r;
    }
    if (wx - ex < x0) x0 = wx - ex;
    if (wy - ey < y0) y0 = wy - ey;
    if (wx + ex > x1) x1 = wx + ex;
    if (wy + ey > y1) y1 = wy + ey;
  }
  if (!(x1 >= x0)) return false;
  const p = pad + packed.groupK[g];
  out[0] = Math.floor(x0 - p); out[1] = Math.floor(y0 - p); out[2] = Math.ceil(x1 + p); out[3] = Math.ceil(y1 + p);
  return true;
}

const _u = new Float64Array(3), _p = new Float64Array(3), _w = new Float64Array(3), _bv = new Float64Array(4);
const _q = new Float64Array(4), _rect = new Float64Array(4);

/**
 * One blend group at a world pixel. Mirror of the fragment loop in render/rigdraw.js.
 *   - smooth union of the parts in rig order (a part's k blends it into the union before it; k = 0 is a hard min)
 *   - hard edge: inside when the union distance is < 0
 *   - material: among the parts that contain the pixel on their own (d_i < 0) the highest layer bias
 *     wins, ties go to the smaller d_i; in the fillet where no single part contains the pixel the
 *     nearest part wins
 *   - surface for the bevel: the union, unless a higher-layer part overrode the nearest one; then
 *     that part's own distance and gradient (an overlay such as a visor on a head)
 * res = d, gx, gy (world, y down, unit), winner packed part index.
 * @returns {boolean} true when the pixel is inside the group
 */
export function evalGroup(packed, g, bones, boneBase, facing, ox, oy, wx, wy, res) {
  const row = packed.groupRow[g], n = packed.groupSize[g], parts = packed.parts;
  let best = row, bestKey = -1e9, bestD = 1e9, nearD = 1e9, nearLayer = 0;
  for (let i = 0; i < n; i++) {
    const o = (row + i) * PART.FLOATS;
    evalPart(parts, o, bones, boneBase, facing, ox, oy, wx, wy, _p);
    const d = _p[0], layer = parts[o + PART.T0_LAYER_BIAS], k = parts[o + PART.T0_K];
    if (i === 0) { _u[0] = _p[0]; _u[1] = _p[1]; _u[2] = _p[2]; }
    else if (k > 1e-4) sdgSmin(_u, _p, k, _u);
    else sdgMin(_u, _p, _u);
    if (d < nearD) { nearD = d; nearLayer = layer; }
    const key = d < 0 ? layer : -1e6;
    if (key > bestKey || (key === bestKey && d < bestD)) { bestKey = key; bestD = d; best = row + i; _w[0] = _p[0]; _w[1] = _p[1]; _w[2] = _p[2]; }
  }
  if (!(_u[0] < 0)) return false;
  let d = _u[0], gx = _u[1], gy = _u[2];
  if (bestKey > nearLayer) { d = _w[0]; gx = _w[1]; gy = _w[2]; }
  const gl = sqrt(gx * gx + gy * gy);
  if (gl > EPS) { gx /= gl; gy /= gl; } else { gx = 0; gy = -1; }
  res[0] = d; res[1] = gx; res[2] = gy; res[3] = best;
  return true;
}

/** Base height in px that a part's layer bias adds under its bevel. Same rule in the shader. */
export function layerBaseHeight(layerBias) { return max(layerBias, 0); }

/**
 * Software rasterizer for a rig: the same pixels the G-buffer pass writes, sampled at texel
 * centres. Pixel (x, y) of the grid is the world point (originX + x + 0.5, originY + y + 0.5).
 *
 * Two call forms:
 *   rasterizeRig(rig, bones, w, h, outMask, outRamp?, opts?)   fills the given arrays, returns undefined
 *   rasterizeRig(rigOrParts, bones, opts?)                     sizes the grid to the rig and returns
 *       { w, h, originX, originY, mask, ramp, shade, part, flags, normal, height }
 *
 * outMask: 0 = empty, else 1 + index of the winning part in rig.parts (capped at 255).
 * outRamp: ramp id of the winning part (or opts.rampSwap when non-zero).
 * opts: { originX = 0, originY = 0, facing = 1, rootX = 0, rootY = 0 (added to bone positions, rounded),
 *         boneBase = 0, rampSwap = 0, shadeOffset = 0, noClear = false,
 *         outShade: Uint8Array (base shade + 128), outFlags: Uint8Array (GFLAG bits),
 *         outNormal: Float32Array w*h*3 (quantized, y up), outHeight: Float32Array (px),
 *         outLevel: Uint8Array + light: [x, y, z] (y up) for a quick lit preview: ramp level 0..7 }
 */
export function rasterizeRig(rig, bones, w, h, outMask, outRamp, opts) {
  const packed = packRig(rig);
  if (typeof w !== 'number') return rasterizeAuto(packed, bones, w || {});
  const o = opts || {};
  const facing = o.facing === -1 ? -1 : 1;
  const ox = Math.round(o.rootX || 0), oy = Math.round(o.rootY || 0);
  const gx0 = o.originX || 0, gy0 = o.originY || 0, boneBase = o.boneBase || 0;
  const rampSwap = o.rampSwap || 0, shadeOffset = o.shadeOffset || 0;
  const outShade = o.outShade, outFlags = o.outFlags, outNormal = o.outNormal, outHeight = o.outHeight, outLevel = o.outLevel;
  const light = o.light;
  let lx = 0, ly = 0, lz = 1;
  if (light) { const il = 1 / (Math.hypot(light[0], light[1], light[2]) || 1); lx = light[0] * il; ly = light[1] * il; lz = light[2] * il; }
  if (!o.noClear) {
    outMask.fill(0);
    if (outRamp) outRamp.fill(0);
    if (outShade) outShade.fill(0);
    if (outFlags) outFlags.fill(0);
    if (outNormal) outNormal.fill(0);
    if (outHeight) outHeight.fill(0);
    if (outLevel) outLevel.fill(0);
  }
  const parts = packed.parts;
  const needSurface = !!(outNormal || outHeight || outLevel);
  for (let gi = 0; gi < packed.groupCount; gi++) {
    const g = packed.groupOrder[gi];
    if (!groupBounds(packed, g, bones, boneBase, facing, ox, oy, 0, _rect)) continue;
    const x0 = max(_rect[0] - gx0, 0), y0 = max(_rect[1] - gy0, 0), x1 = min(_rect[2] - gx0, w), y1 = min(_rect[3] - gy0, h);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (!evalGroup(packed, g, bones, boneBase, facing, ox, oy, gx0 + x + 0.5, gy0 + y + 0.5, _q)) continue;
        const win = _q[3], po = win * PART.FLOATS, i = y * w + x;
        outMask[i] = min(packed.source[win] + 1, 255);
        if (outRamp) outRamp[i] = rampSwap || parts[po + PART.T3_RAMP];
        const shade = parts[po + PART.T3_SHADE] + shadeOffset;
        if (outShade) outShade[i] = clamp(shade + 128, 0, 255);
        if (outFlags) outFlags[i] = (parts[po + PART.T3_FLAGS] & 255) | (o.flags || 0);
        if (needSurface) {
          bevel(_q[0], _q[1], _q[2], parts[po + PART.T2_BEVEL], _bv);
          const height = min(layerBaseHeight(parts[po + PART.T0_LAYER_BIAS]) + _bv[3], HEIGHT_SCALE);
          quantizeNormal(_bv[0], _bv[1], _bv[2], _bv);
          if (outNormal) { outNormal[i * 3] = _bv[0]; outNormal[i * 3 + 1] = _bv[1]; outNormal[i * 3 + 2] = _bv[2]; }
          if (outHeight) outHeight[i] = height;
          if (outLevel) {
            const lambert = max(_bv[0] * lx + _bv[1] * ly + _bv[2] * lz, 0);
            outLevel[i] = clamp(Math.floor(lambert * (LIGHT_BANDS - 1) + shade + 0.5), 0, LIGHT_BANDS - 1);
          }
        }
      }
    }
  }
  return undefined;
}

function rasterizeAuto(packed, bones, o) {
  const facing = o.facing === -1 ? -1 : 1;
  const ox = Math.round(o.rootX || 0), oy = Math.round(o.rootY || 0);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let g = 0; g < packed.groupCount; g++) {
    if (!groupBounds(packed, g, bones, o.boneBase || 0, facing, ox, oy, 1, _rect)) continue;
    x0 = min(x0, _rect[0]); y0 = min(y0, _rect[1]); x1 = max(x1, _rect[2]); y1 = max(y1, _rect[3]);
  }
  if (!(x1 > x0)) { x0 = 0; y0 = 0; x1 = 1; y1 = 1; }
  const w = x1 - x0, h = y1 - y0, n = w * h;
  const res = {
    w, h, originX: x0, originY: y0,
    mask: new Uint8Array(n), ramp: new Uint8Array(n), shade: new Uint8Array(n), flags: new Uint8Array(n),
    normal: new Float32Array(n * 3), height: new Float32Array(n), level: o.light ? new Uint8Array(n) : null,
    part: null,
  };
  res.part = res.mask;
  rasterizeRig(packed, bones, w, h, res.mask, res.ramp, {
    ...o, originX: x0, originY: y0, outShade: res.shade, outFlags: res.flags, outNormal: res.normal, outHeight: res.height,
    outLevel: res.level || undefined,
  });
  return res;
}

/** Text picture of a mask, for logs and quick looks: '.' empty, otherwise a digit or letter per part. */
export function maskToText(mask, w, h) {
  const glyphs = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let s = '';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) { const v = mask[y * w + x]; s += v ? glyphs[(v - 1) % glyphs.length] : '.'; }
    s += '\n';
  }
  return s;
}
