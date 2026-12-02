// sdf.glsl.js: GLSL chunk 'sdf'. Lane E. The 14 SHAPE primitives with distance and gradient,
// smooth union, and the part evaluator that reads the part and bone data textures.
// The JS mirror with the same maths and branch order is src/art/sdf.js; keep the two in step.
//
// Chunks registered by registerSdfChunks(defineChunk):
//   'sdf.shapes'  pure functions: sdg<Shape>, sdgShape, sdgMin, sdgSmin. No uniforms.
//   'sdf.rig'     uPartTex, uBoneTex, sdfFacing, sdfBoneBase, sdfPartTexel, sdfEvalPart, evalPart, sdfEvalGroup.
//                 Needs 'sdf.shapes' and the contract chunk (pvBevel is used by the caller, not here).
//   'sdf'         both, in that order. This is the chunk SYNTHESIS 2.4 names.
//
// Every sdg* returns vec3(signed distance, unit gradient.xy). Space: px, y DOWN.
// Parameter meaning per shape is listed at the top of src/art/sdf.js.

import { SHAPE, PART } from '../../contracts.js';
import { ELLIPSE_ITERATIONS, BEZIER_NEWTON_STEPS, PART_EMISSIVE_SHIFT, PART_EMISSIVE_UNITS, EMISSIVE_LEVEL } from '../../art/sdf.js';

/** Part texture size: 4 texels wide (one part per row), this many rows. */
export const PART_TEX_W = PART.TEXELS;
export const PART_TEX_H = 2048;
/** Bone texture size: 256 bones per row. */
export const BONE_TEX_W = 256;
export const BONE_TEX_H = 32;

export const shapes = `
// ---- sdf: primitives (mirror of src/art/sdf.js) ----
const float SDF_EPS = 1e-6;

vec3 sdgCircle(vec2 p, vec2 a, float r) {
  vec2 q = p - a; float l = length(q);
  return vec3(l - r, l > SDF_EPS ? q / l : vec2(1.0, 0.0));
}

vec3 sdgCapsule(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a, ba = b - a;
  float bb = dot(ba, ba);
  float h = bb > SDF_EPS ? clamp(dot(pa, ba) / bb, 0.0, 1.0) : 0.0;
  vec2 q = pa - h * ba; float l = length(q);
  vec2 g = l > SDF_EPS ? q / l : (bb > SDF_EPS ? vec2(-ba.y, ba.x) * inversesqrt(bb) : vec2(1.0, 0.0));
  return vec3(l - r, g);
}

vec3 sdgUCapsule(vec2 p, vec2 a, vec2 b, float r0, float r1) {
  vec2 ba = b - a;
  float L = length(ba);
  if (L <= SDF_EPS || abs(r0 - r1) >= L) {
    if (r0 >= r1) return sdgCircle(p, a, r0);
    return sdgCircle(p, b, r1);
  }
  vec2 ey = ba / L, ex = vec2(ey.y, -ey.x);
  vec2 q = p - a;
  float lx = dot(q, ex), ly = dot(q, ey);
  float sx = lx < 0.0 ? -1.0 : 1.0; lx = abs(lx);
  float sb = (r0 - r1) / L, sa = sqrt(1.0 - sb * sb);
  float k = -sb * lx + sa * ly;
  float d; vec2 g;
  if (k < 0.0) {
    float l = length(vec2(lx, ly));
    d = l - r0; g = l > SDF_EPS ? vec2(lx, ly) / l : vec2(0.0, -1.0);
  } else if (k > sa * L) {
    vec2 t = vec2(lx, ly - L); float l = length(t);
    d = l - r1; g = l > SDF_EPS ? t / l : vec2(0.0, 1.0);
  } else {
    d = lx * sa + ly * sb - r0; g = vec2(sa, sb);
  }
  g.x *= sx;
  return vec3(d, g.x * ex + g.y * ey);
}

// Box centred on the origin.
vec3 sdfBoxLocal(vec2 q, vec2 hs) {
  vec2 w = abs(q) - hs;
  vec2 s = vec2(q.x < 0.0 ? -1.0 : 1.0, q.y < 0.0 ? -1.0 : 1.0);
  float g = max(w.x, w.y);
  if (g > 0.0) {
    vec2 m = max(w, 0.0); float l = length(m);
    return vec3(l, s * m / l);
  }
  return vec3(g, w.x > w.y ? vec2(s.x, 0.0) : vec2(0.0, s.y));
}

vec3 sdgBox(vec2 p, vec2 a, vec2 hs) { return sdfBoxLocal(p - a, hs); }

vec3 sdgRBox(vec2 p, vec2 a, vec2 hs, float r) {
  float rr = clamp(r, 0.0, min(hs.x, hs.y));
  vec3 v = sdfBoxLocal(p - a, hs - rr);
  return vec3(v.x - rr, v.yz);
}

vec3 sdgOBox(vec2 p, vec2 a, vec2 b, float th, float rnd) {
  vec2 ba = b - a;
  float L = length(ba);
  vec2 dir = L > SDF_EPS ? ba / L : vec2(1.0, 0.0);
  vec2 q = p - (a + b) * 0.5;
  vec3 v = sdfBoxLocal(vec2(q.x * dir.x + q.y * dir.y, -q.x * dir.y + q.y * dir.x), vec2(L * 0.5, th * 0.5));
  return vec3(v.x - rnd, v.y * dir.x - v.z * dir.y, v.y * dir.y + v.z * dir.x);
}

vec3 sdgTri(vec2 p, vec2 a, vec2 b, float hw, float rnd) {
  vec2 ba = b - a;
  float L = length(ba);
  vec2 ey = L > SDF_EPS ? ba / L : vec2(0.0, 1.0), ex = vec2(ey.y, -ey.x);
  vec2 r = p - a;
  float lx = dot(r, ex), ly = dot(r, ey);
  float sx = lx < 0.0 ? -1.0 : 1.0; lx = abs(lx);
  vec2 q = vec2(max(hw, 1e-4), max(L, 1e-4));
  vec2 l = vec2(lx, ly);
  vec2 e1 = l - q * clamp(dot(l, q) / dot(q, q), 0.0, 1.0);
  vec2 e2 = l - q * vec2(clamp(lx / q.x, 0.0, 1.0), 1.0);
  float d1 = dot(e1, e1), d2 = dot(e2, e2);
  bool inside = min(ly * q.x - lx * q.y, q.y - ly) > 0.0;
  float sg = inside ? -1.0 : 1.0;
  float dist; vec2 g;
  if (d1 < d2) {
    dist = sqrt(d1);
    g = dist > SDF_EPS ? sg * e1 / dist : vec2(q.y, -q.x) * inversesqrt(dot(q, q));
  } else {
    dist = sqrt(d2);
    g = dist > SDF_EPS ? sg * e2 / dist : vec2(0.0, 1.0);
  }
  g.x *= sx;
  return vec3(sg * dist - rnd, g.x * ex + g.y * ey);
}

vec3 sdgTrapezoid(vec2 p, vec2 a, vec2 b, float ra, float rb, float rnd) {
  vec2 ba = b - a;
  float L = length(ba);
  vec2 ey = L > SDF_EPS ? ba / L : vec2(0.0, 1.0), ex = vec2(ey.y, -ey.x);
  L = max(L, 1e-4);
  vec2 q = p - a;
  float x = dot(q, ex), y = dot(q, ey);
  float sx = x < 0.0 ? -1.0 : 1.0; x = abs(x);
  bool nearA = y < 0.5 * L;
  float cax = max(0.0, x - (nearA ? ra : rb));
  float cay = nearA ? y : y - L;
  bool between = y > 0.0 && y < L;
  float rba = rb - ra;
  float f = clamp((rba * (x - ra) + y * L) / (rba * rba + L * L), 0.0, 1.0);
  float cbx = x - ra - f * rba, cby = y - f * L;
  float sg = (cbx < 0.0 && between) ? -1.0 : 1.0;
  float dA = cax * cax + cay * cay, dB = cbx * cbx + cby * cby;
  float dist; vec2 g;
  if (dA < dB) {
    dist = sqrt(dA);
    g = dist > SDF_EPS ? sg * vec2(cax, cay) / dist : vec2(0.0, nearA ? -1.0 : 1.0);
  } else {
    dist = sqrt(dB);
    g = dist > SDF_EPS ? sg * vec2(cbx, cby) / dist : vec2(L, -rba) * inversesqrt(L * L + rba * rba);
  }
  g.x *= sx;
  return vec3(sg * dist - rnd, g.x * ex + g.y * ey);
}

vec3 sdgEllipse(vec2 p, vec2 a, vec2 radii) {
  float rx = max(radii.x, 1e-3), ry = max(radii.y, 1e-3);
  if (abs(rx - ry) < 1e-4) return sdgCircle(p, a, rx);
  vec2 o = p - a;
  vec2 s = vec2(o.x < 0.0 ? -1.0 : 1.0, o.y < 0.0 ? -1.0 : 1.0);
  float x0 = abs(o.x), y0 = abs(o.y);
  float tx = 0.7071067811865476, ty = 0.7071067811865476;
  float ee = rx * rx - ry * ry;
  for (int i = 0; i < ${ELLIPSE_ITERATIONS}; i++) {
    float ex = ee * tx * tx * tx / rx, ey = -ee * ty * ty * ty / ry;
    float ux = rx * tx - ex, uy = ry * ty - ey;
    float vx = x0 - ex, vy = y0 - ey;
    float r = sqrt(ux * ux + uy * uy), q = max(sqrt(vx * vx + vy * vy), 1e-8);
    tx = clamp((vx * r / q + ex) / rx, 0.0, 1.0);
    ty = clamp((vy * r / q + ey) / ry, 0.0, 1.0);
    float t = sqrt(tx * tx + ty * ty);
    if (t > 1e-8) { tx /= t; ty /= t; } else { tx = 1.0; ty = 0.0; }
  }
  vec2 c = vec2(rx * tx, ry * ty);
  vec2 d = vec2(x0, y0) - c;
  float dist = length(d);
  vec2 n = vec2(x0 / rx, y0 / ry);
  float sg = dot(n, n) < 1.0 ? -1.0 : 1.0;
  vec2 g;
  if (dist > SDF_EPS) g = sg * d / dist;
  else { vec2 m = c / vec2(rx * rx, ry * ry); g = m * inversesqrt(dot(m, m)); }
  return vec3(sg * dist, g * s);
}

vec3 sdgArc(vec2 p, vec2 a, vec2 dir, float ra, float rb, float aperture) {
  float dl = length(dir);
  vec2 ey = dl > SDF_EPS ? dir / dl : vec2(0.0, 1.0), ex = vec2(ey.y, -ey.x);
  vec2 q = p - a;
  float lx = dot(q, ex), ly = dot(q, ey);
  float sx = lx < 0.0 ? -1.0 : 1.0; lx = abs(lx);
  vec2 sc = normalize(vec2(sin(aperture), cos(aperture)));
  float d; vec2 g;
  if (sc.y * lx > sc.x * ly) {
    vec2 v = vec2(lx, ly) - sc * ra; float l = length(v);
    d = l; g = l > SDF_EPS ? v / l : sc;
  } else {
    float l = length(vec2(lx, ly)), t = l - ra;
    d = abs(t);
    float s = t < 0.0 ? -1.0 : 1.0;
    g = l > SDF_EPS ? s * vec2(lx, ly) / l : vec2(0.0, -1.0);
  }
  g.x *= sx;
  return vec3(d - rb, g.x * ex + g.y * ey);
}

// Quadratic bezier A -> C with control B, half thickness r.
vec3 sdgBezier(vec2 pos, vec2 A, vec2 C, vec2 B, float r) {
  vec2 a = B - A;
  vec2 b = A - 2.0 * B + C;
  float bb = dot(b, b);
  if (bb < 0.01) return sdgCapsule(pos, A, C, r);
  vec2 c = a * 2.0;
  vec2 d = A - pos;
  float kk = 1.0 / bb;
  float kx = kk * dot(a, b);
  float ky = kk * (2.0 * dot(a, a) + dot(d, b)) / 3.0;
  float kz = kk * dot(d, a);
  float p = ky - kx * kx;
  float p3 = p * p * p;
  float q = kx * (2.0 * kx * kx - 3.0 * ky) + kz;
  float h = q * q + 4.0 * p3;
  float t; vec2 v; float res;
  if (h >= 0.0) {
    h = sqrt(h);
    float x0 = (h - q) * 0.5, x1 = (-h - q) * 0.5;
    float u0 = (x0 < 0.0 ? -1.0 : 1.0) * pow(abs(x0), 1.0 / 3.0), u1 = (x1 < 0.0 ? -1.0 : 1.0) * pow(abs(x1), 1.0 / 3.0);
    t = clamp(u0 + u1 - kx, 0.0, 1.0);
    v = d + (c + b * t) * t;
    res = dot(v, v);
  } else {
    float z = sqrt(-p);
    float w = acos(clamp(q / (p * z * 2.0), -1.0, 1.0)) / 3.0;
    float m = cos(w), n = sin(w) * 1.7320508075688772;
    float ta = clamp((m + m) * z - kx, 0.0, 1.0), tb = clamp((-n - m) * z - kx, 0.0, 1.0);
    vec2 wa = d + (c + b * ta) * ta, wb = d + (c + b * tb) * tb;
    float da = dot(wa, wa), db = dot(wb, wb);
    if (da < db) { t = ta; v = wa; res = da; } else { t = tb; v = wb; res = db; }
  }
  for (int i = 0; i < ${BEZIER_NEWTON_STEPS}; i++) {
    vec2 e = c + 2.0 * b * t;
    float den = dot(e, e) + 2.0 * dot(v, b);
    if (den > 1e-8) {
      t = clamp(t - dot(v, e) / den, 0.0, 1.0);
      v = d + (c + b * t) * t;
    }
  }
  res = dot(v, v);
  float dist = sqrt(res);
  vec2 g;
  if (dist > SDF_EPS) g = -v / dist;
  else {
    vec2 tg = c + 2.0 * b * t; float tl = length(tg);
    g = tl > SDF_EPS ? vec2(-tg.y, tg.x) / tl : vec2(1.0, 0.0);
  }
  return vec3(dist - r, g);
}

vec3 sdgVesica(vec2 p, vec2 a, vec2 b, float wIn, float rnd) {
  vec2 ba = b - a;
  float L = length(ba);
  vec2 ey = L > SDF_EPS ? ba / L : vec2(0.0, 1.0), ex = vec2(ey.y, -ey.x);
  float hh = max(L * 0.5, 1e-3);
  float w = clamp(wIn, 1e-3, hh);
  float d = (hh * hh - w * w) / (2.0 * w), r = (hh * hh + w * w) / (2.0 * w);
  vec2 q = p - (a + b) * 0.5;
  float lx = dot(q, ex), ly = dot(q, ey);
  vec2 s = vec2(lx < 0.0 ? -1.0 : 1.0, ly < 0.0 ? -1.0 : 1.0);
  lx = abs(lx); ly = abs(ly);
  float dist; vec2 g;
  if ((ly - hh) * d > lx * hh) {
    vec2 v = vec2(lx, ly - hh); float l = length(v);
    dist = l; g = l > SDF_EPS ? v / l : vec2(0.0, 1.0);
  } else {
    vec2 v = vec2(lx + d, ly); float l = length(v);
    dist = l - r; g = l > SDF_EPS ? v / l : vec2(1.0, 0.0);
  }
  g *= s;
  return vec3(dist - rnd, g.x * ex + g.y * ey);
}

vec3 sdgMoon(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  vec2 ba = b - a;
  float d = length(ba);
  vec2 q = p - a;
  if (d < 1e-4) {
    float l = length(q);
    vec2 g = l > SDF_EPS ? q / l : vec2(1.0, 0.0);
    if (l - ra > rb - l) return vec3(l - ra, g);
    return vec3(rb - l, -g);
  }
  vec2 ex = ba / d, ey = vec2(-ex.y, ex.x);
  float lx = dot(q, ex), ly = dot(q, ey);
  float sy = ly < 0.0 ? -1.0 : 1.0; ly = abs(ly);
  float ca = (ra * ra - rb * rb + d * d) / (2.0 * d);
  float cb = sqrt(max(ra * ra - ca * ca, 0.0));
  float dist; vec2 g;
  if (d * (lx * cb - ly * ca) > d * d * max(cb - ly, 0.0)) {
    vec2 v = vec2(lx - ca, ly - cb); float l = length(v);
    dist = l; g = l > SDF_EPS ? v / l : vec2(0.0, 1.0);
  } else {
    float l1 = length(vec2(lx, ly));
    vec2 v = vec2(lx - d, ly); float l2 = length(v);
    if (l1 - ra > rb - l2) { dist = l1 - ra; g = l1 > SDF_EPS ? vec2(lx, ly) / l1 : vec2(-1.0, 0.0); }
    else { dist = rb - l2; g = l2 > SDF_EPS ? -v / l2 : vec2(-1.0, 0.0); }
  }
  g.y *= sy;
  return vec3(dist, g.x * ex + g.y * ey);
}

vec3 sdgPie(vec2 p, vec2 a, vec2 dir, float r, float aperture) {
  float dl = length(dir);
  vec2 ey = dl > SDF_EPS ? dir / dl : vec2(0.0, 1.0), ex = vec2(ey.y, -ey.x);
  vec2 q = p - a;
  float lx = dot(q, ex), ly = dot(q, ey);
  float sx = lx < 0.0 ? -1.0 : 1.0; lx = abs(lx);
  vec2 c = normalize(vec2(sin(aperture), cos(aperture)));
  vec2 lp = vec2(lx, ly);
  float len = length(lp);
  float l = len - r;
  float along = dot(lp, c);
  float side = c.y * lx - c.x * ly;
  float e; vec2 eg;
  if (along > 0.0 && along < r) { e = side; eg = vec2(c.y, -c.x); }
  else {
    vec2 v = lp - c * clamp(along, 0.0, r);
    float m = length(v);
    float sg = side > 0.0 ? 1.0 : (side < 0.0 ? -1.0 : 0.0);
    e = m * sg;
    eg = m > SDF_EPS ? sg * v / m : vec2(c.y, -c.x);
  }
  float d; vec2 g;
  if (l > e) { d = l; g = len > SDF_EPS ? lp / len : c; }
  else { d = e; g = eg; }
  g.x *= sx;
  return vec3(d, g.x * ex + g.y * ey);
}

// One shape in part space. ab = a.xy, b.xy; rr = r0, r1, extra, (unused).
vec3 sdgShape(int shape, vec2 p, vec4 ab, vec4 rr) {
  switch (shape) {
    case ${SHAPE.CIRCLE}: return sdgCircle(p, ab.xy, rr.x);
    case ${SHAPE.CAPSULE}: return sdgCapsule(p, ab.xy, ab.zw, rr.x);
    case ${SHAPE.UCAPSULE}: return sdgUCapsule(p, ab.xy, ab.zw, rr.x, rr.y);
    case ${SHAPE.BOX}: return sdgBox(p, ab.xy, ab.zw);
    case ${SHAPE.RBOX}: return sdgRBox(p, ab.xy, ab.zw, rr.x);
    case ${SHAPE.OBOX}: return sdgOBox(p, ab.xy, ab.zw, rr.x, rr.y);
    case ${SHAPE.TRI}: return sdgTri(p, ab.xy, ab.zw, rr.x, rr.y);
    case ${SHAPE.TRAPEZOID}: return sdgTrapezoid(p, ab.xy, ab.zw, rr.x, rr.y, rr.z);
    case ${SHAPE.ELLIPSE}: return sdgEllipse(p, ab.xy, ab.zw);
    case ${SHAPE.ARC}: return sdgArc(p, ab.xy, ab.zw, rr.x, rr.y, rr.z);
    case ${SHAPE.BEZIER}: return sdgBezier(p, ab.xy, ab.zw, rr.yz, rr.x);
    case ${SHAPE.VESICA}: return sdgVesica(p, ab.xy, ab.zw, rr.x, rr.y);
    case ${SHAPE.MOON}: return sdgMoon(p, ab.xy, ab.zw, rr.x, rr.y);
    case ${SHAPE.PIE}: return sdgPie(p, ab.xy, ab.zw, rr.x, rr.z);
  }
  return vec3(1e9, 1.0, 0.0);
}

// ---- sdf: combinators ----
vec3 sdgMin(vec3 a, vec3 b) { return a.x < b.x ? a : b; }
// Quadratic smooth union (iq). k = blend thickness in px and the largest inflation.
// The gradient is not unit length inside the blend: normalize once after the last union.
vec3 sdgSmin(vec3 a, vec3 b, float k) {
  float k4 = k * 4.0;
  float h = max(k4 - abs(a.x - b.x), 0.0);
  float m = 0.25 * h * h / k4, n = 0.5 * h / k4;
  return vec3(min(a.x, b.x) - m, mix(a.yz, b.yz, a.x < b.x ? n : 1.0 - n));
}
`;

export const rig = `
// ---- sdf: rig part evaluation ----
// Part texture: RGBA32F, ${PART_TEX_W} texels per row, one part per row. Bone texture: RGBA32F,
// ${BONE_TEX_W} bones per row, texel = world x, world y, cos, sin. texelFetch only.
uniform sampler2D uPartTex;
uniform sampler2D uBoneTex;
// Set these two before calling evalPart or sdfEvalGroup (per instance).
float sdfFacing = 1.0;   // 1 or -1; -1 negates part-space y (bones arrive already mirrored)
int sdfBoneBase = 0;     // index of the instance's first bone in the bone texture

vec4 sdfPartTexel(int row, int t) { return texelFetch(uPartTex, ivec2(t, row), 0); }

// World px (y down) -> vec3(d, gradient in world space) for a part given its first three texels.
vec3 sdfEvalPart(vec4 t0, vec4 t1, vec4 t2, vec2 worldPx) {
  int bi = sdfBoneBase + int(t0.y + 0.5);
  vec4 bone = texelFetch(uBoneTex, ivec2(bi & ${BONE_TEX_W - 1}, bi >> ${Math.log2(BONE_TEX_W)}), 0);
  vec2 q = worldPx - bone.xy;
  vec2 lp = vec2(bone.z * q.x + bone.w * q.y, (-bone.w * q.x + bone.z * q.y) * sdfFacing);
  vec3 s = sdgShape(int(t0.x + 0.5), lp, t1, t2);
  vec2 g = vec2(s.y, s.z * sdfFacing);
  return vec3(s.x, bone.z * g.x - bone.w * g.y, bone.w * g.x + bone.z * g.y);
}

vec3 evalPart(int row, vec2 worldPx) {
  return sdfEvalPart(sdfPartTexel(row, 0), sdfPartTexel(row, 1), sdfPartTexel(row, 2), worldPx);
}

// One blend group of count (1..${PART.MAX_PER_GROUP}) parts starting at row. Same rule as art/sdf.js evalGroup:
// smooth union in row order; inside when the union distance is < 0; the material comes from the
// highest layer bias among parts that contain the pixel (ties: smaller distance), or the nearest
// part in a fillet; the surface is the union unless a higher-layer part overrode the nearest one.
// Returns false outside. dg = vec3(d, unit gradient), winner = row of the material part.
bool sdfEvalGroup(int row, int count, vec2 worldPx, out vec3 dg, out int winner) {
  vec3 u = vec3(1e9, 1.0, 0.0), win = u;
  float bestKey = -1e9, bestD = 1e9, nearD = 1e9, nearLayer = 0.0;
  winner = row;
  dg = u;
  for (int i = 0; i < ${PART.MAX_PER_GROUP}; i++) {
    if (i >= count) break;
    vec4 t0 = sdfPartTexel(row + i, 0);
    vec3 s = sdfEvalPart(t0, sdfPartTexel(row + i, 1), sdfPartTexel(row + i, 2), worldPx);
    if (i == 0) u = s;
    else if (t0.w > 1e-4) u = sdgSmin(u, s, t0.w);
    else u = sdgMin(u, s);
    if (s.x < nearD) { nearD = s.x; nearLayer = t0.z; }
    float key = s.x < 0.0 ? t0.z : -1e6;
    if (key > bestKey || (key == bestKey && s.x < bestD)) { bestKey = key; bestD = s.x; winner = row + i; win = s; }
  }
  if (!(u.x < 0.0)) return false;
  if (bestKey > nearLayer) u = win;
  float gl = length(u.yz);
  dg = vec3(u.x, gl > SDF_EPS ? u.yz / gl : vec2(0.0, -1.0));
  return true;
}

// Flags float of texel 3: low 8 bits GFLAG, the rest emissive strength in 1/${PART_EMISSIVE_UNITS} units.
int sdfPartFlags(float f) { return int(f + 0.5) & 255; }
float sdfPartEmissive(float f) { return float(int(f + 0.5) / ${PART_EMISSIVE_SHIFT}) * ${(1 / PART_EMISSIVE_UNITS).toFixed(4)}; }
const int SDF_EMISSIVE_LEVEL = ${EMISSIVE_LEVEL};
`;

/** The chunk named 'sdf': primitives, combinators and the rig part evaluator. */
export const sdf = shapes + rig;

/**
 * Register the chunks with gl/shaders.js: registerSdfChunks(defineChunk).
 * @param {(name: string, source: string) => void} defineChunk
 */
export function registerSdfChunks(defineChunk) {
  defineChunk('sdf', sdf);
  defineChunk('sdf.shapes', shapes);
  defineChunk('sdf.rig', rig);
}

export default sdf;
