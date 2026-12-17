// Composite on the low-res target (research/rendering.md 2.7 to 2.9).
// - Line width: unit lines (outline, rim) are LW = round(detail) texels wide (uPix.y, at most 2), so on the
//   fine grid they keep the classic on-screen thickness (one base texel). Scenery lines (trees, towers,
//   bridges, props, creases) are one texel on every grid: on fine they are half as thick as a unit's, so
//   heroes read before the scenery (playtest follow-up "who the heroes are": the wide night tree lines).
//   At 'high' (uPix.y 1, uPix.z 1; high-res pass 2026-12-14) unit lines are 1 texel, sized in device pixels
//   (Ben Golus, "The Quest for Very Wide Outlines": size the line in screen pixels, not in render texels),
//   and only the outer silhouette (outline 2, against another object or the sky) keeps the ink or team line.
//   A unit's own inner lines (outline 1: a near part over a far part of itself) are sel-out, its own colour
//   times SEL_OUT (Pedro Medeiros/Saint11 selout; Michal Dvorak, Pixel Logic), so the outline is no longer
//   darker and heavier than the figure inside it.
// - Outer outline, 1 px (LW px), near side only: a pixel is darkened when a 4-neighbour is clearly farther
//   (second difference of linear depth, so smooth slopes never trigger) or is another object with
//   a depth step. Color: the pixel's albedo darkened and pushed toward ink #0b0e24, never lighter
//   than the pixel or the far neighbour.
// - Unit flag: every unit pixel next to another id or the sky is outlined (full outline).
// - Creases (normal change over 40 deg, same object) get a faint darken. Not inside units (speckle)
//   and not on terrain: ground seams are not object edges, and a seam pixel that flips in a depth
//   tie must not flip a line next to it (CR-code R0b 2).
// - Rim: a 1 px key-colored line just inside the top silhouette edge (the pixel under a top outline
//   pixel), only where the surface faces the key light, never on terrain. It is one ramp step
//   lighter than the lit band at most (the palette pick of a slightly lighter color).
// - Glow halo: a half-res mask (glow pass) marks where an emitter is near; only there the composite
//   takes the stepped max of the seed over 5 x 5 (at most 2 px), scaled by the quantized Kawase
//   levels (sampled on their world-anchored grids). CR-perf R0b 3: the two full-res halo passes are gone.
//   R2 GFX-light (pixelcore light.md 7, bloom lands on the material): the glow is multiplied by the
//   receiving albedo (GLOW_LAND, plus a small GLOW_FLOOR), so it lights what it falls on and is
//   never a drawn disc. A halo pixel is then matched in its own material ramp.
// - Palette with ramps (see palette.js): a material pixel is matched inside the ramp of its albedo
//   (a halo pixel too), water inside the place's water ramp, and outlines,
//   effects and sky against all colors (outlines are ink by rule).
// - Light color (CR-style R0b 1): where a point light gives over about 40% of a pixel's lit value,
//   the pixel is matched in the ramp of that light (amber, teal, violet) instead of its material
//   ramp, so pools keep the light's color. Unlit and ambient pixels keep the material ramp lock
//   (no plaid). The light term comes from the pool map (poolmap.js), a 1/8-res world-anchored
//   map of the strongest light's ramp and the summed falloff.
// - Units (CR-style R0b 11): an interior unit pixel is lifted above ink before the pick, so the
//   outline stays the darkest pixel. No dither on units.
// - World-anchored 4x4 Bayer dither between the two nearest ramp colors, only in gradients, near the
//   midpoint. Keep units, leaves, lamp pools, water and silhouette edges solid.
//   LUT per place from the place-id map (border dithered by jittering the lookup position).
// - Output 2 carries the palette index, the place and a unit kind for the unit cleanup pass
//   (UNIT_CLEAN_FS), which turns lone unit pixels into a neighbour's color. CR-perf R0b 1: that loop
//   was 50 fetches and 4 picks per unit pixel here; it is now 5 fetches in its own pass.
import { COMMON_GLSL } from './common.glsl.js';
import { INFO_COL, HOME_TILE } from '../palette.js';
import { POOL_CELL } from '../poolmap.js';
import { MATERIALS } from '../../light/ramps.js';

// Pools take the light's ramp from this falloff sum inward (about the inner half of the rings, so the
// outer rings stay on the ground's ramp and the pool still reads as rings, not a painted disc).
export const POOL_INNER = 0.4;
// Glow on a material: lift = glow x (albedo x GLOW_LAND + GLOW_FLOOR). The floor keeps a little glow on
// near-black albedo (ink, deep shadow), where glow x albedo alone is nothing.
export const GLOW_LAND = 1.6, GLOW_FLOOR = 0.08;
// G6 ground pass: selective outline (sel-out) inside one foliage object. Where a foliage pixel's line falls
// only against the same object's foliage, it is the face darkened by SEL_OUT and matched in its own ramp.
export const SEL_OUT = 0.62;
// Ground colors under units (R2 GFX-units): a unit interior pixel whose palette color is also on a ground
// pixel among 16 taps (8 directions at 2 and 4 px) takes the nearest palette color that no tap has, in
// OKLab with SHARE_LIFT added to its L (a lit side reads better than a darker one) and SHARE_AB weight on a
// and b (keep the hue), within SHARE_MAX; below SHARE_FLOOR L (ink) never.
// R4 P4A (carry-over): night toe lift in the composite (see the pick).
export const NIGHT_TOE = 0.8, NIGHT_SHOULDER = 0.4;
// R4 P4A (carry-over): cool lights on the ground at dusk and day: the light over LIGHT_EDGE1 of the lit value
// (its ramp over LIGHT_FORCE), none under LIGHT_EDGE0, a hashed dither between (see the pick).
export const LIGHT_EDGE0 = 0.1, LIGHT_EDGE1 = 0.4, LIGHT_FORCE = 0.5;
export const SHARE_LIFT = 0.04, SHARE_AB = 1.5, SHARE_MAX = 0.16, SHARE_FLOOR = 0.3;

const PICK_GLSL = `
// sRGB to linear: a cubic fit (error under 0.002), cheaper than pow in software GL. The LUT keeps
// the exact curve; here it only ranks 2 to 4 candidates and gives the dither weight.
vec3 toLin(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
vec3 oklab(vec3 c) {
  vec3 l = toLin(c);
  vec3 lms = vec3(
    dot(l, vec3(0.4122214708, 0.5363325363, 0.0514459929)),
    dot(l, vec3(0.2119034982, 0.6806995451, 0.1073969566)),
    dot(l, vec3(0.0883024619, 0.2817188376, 0.6299787005)));
  lms = pow(max(lms, vec3(0.0)), vec3(1.0 / 3.0));
  return vec3(
    dot(lms, vec3(0.2104542553, 0.793617785, -0.0040720468)),
    dot(lms, vec3(1.9779984951, -2.428592205, 0.4505937099)),
    dot(lms, vec3(0.0259040371, 0.7827717662, -0.808675766)));
}`;

export const COMPOSITE_FS = COMMON_GLSL + PICK_GLSL + `
in vec2 vUv;
uniform sampler2D uLitTex;
uniform sampler2D uAlb;
uniform sampler2D uNrm;
uniform highp sampler2D uDepthTex;
uniform sampler2D uSeed;
uniform sampler2D uHaloMask; // half res, world-anchored: a > 0 where an emitter is within 2 px
uniform sampler2D uGlowH;
uniform sampler2D uGlowQ;
uniform sampler2D uAtlas;
uniform sampler2D uPalCol;
uniform highp sampler2D uPalLab;
uniform sampler2D uPlace;
uniform sampler2D uInfo;   // water and effects info: r band, g foam, b effects cover, a water
uniform sampler2D uPool;   // 1/POOL_CELL res, world-anchored: r light ramp (255 none), g falloff sum, b light luma / 2
uniform ivec4 uOpt;        // outlines, glow levels 0..2, palette, dither
uniform vec4 uPlaceInfo;   // place map w, h (texels), world units per texel, dusk weight
uniform vec4 uPoolInfo;    // pool strength k, light share for the light ramp, unit floor luma, pool map on
layout(location = 0) out vec4 oCol;
layout(location = 1) out vec4 oEdge; // r outline (1 world, 0.5 unit), g rim, b crease, a halo
layout(location = 2) out vec4 oIdx;  // r palette index, g place, b unit kind (1 interior, 2 edge, 3 rim)

const int TERRAIN = 1;
const uint FOLIAGE = ${MATERIALS.foliage}u;
const float SEL_OUT = ${SEL_OUT.toFixed(3)};
// Dusk shadow ramp: ground colors under DUSK_L (OKLab L) take the violet ramp, lit by DUSK_LIFT first.
const float DUSK_L = 0.52, DUSK_LIFT = 1.4, DUSK_INK = 0.24, DUSK_TOP = 0.4;
const float POOL_INNER = ${POOL_INNER.toFixed(3)};
const float POOL_MID = 0.62, POOL_MID_K = 0.85, POOL_MID_SOFT = 0.08; // graphics round 2: the middle band of a warm floor pool
const float POOL_OUTER = 0.0, POOL_EDGE_SHARE = 0.08, POOL_EDGE_L = 0.11, POOL_SOFT = 0.23, POOL_EDGE_SOFT = 0.24, POOL_NIGHT_SOFT = 0.42;
// R3 P3E (M-DUSK): no gradient dither in the dark (cast shadows, fog of war, dusk and night ground). There
// the two ramp colors differ most in hue, so the Bayer cells read as a dot grid on a dark block. Dusk ground
// dithers with a hash, not the Bayer cell (see the pick below).
const float DITHER_DARK = 0.2;
// R4 P4A night lift: dark steps x (1 + NIGHT_TOE), lit steps x (1 - NIGHT_SHOULDER) (see the pick).
const float LIGHT_EDGE0 = ${LIGHT_EDGE0.toFixed(3)}, LIGHT_EDGE1 = ${LIGHT_EDGE1.toFixed(3)}, LIGHT_FORCE = ${LIGHT_FORCE.toFixed(3)};
const float NIGHT_TOE = ${NIGHT_TOE.toFixed(3)}, NIGHT_SHOULDER = ${NIGHT_SHOULDER.toFixed(3)};
const float GLOW_LAND = ${GLOW_LAND.toFixed(3)}, GLOW_FLOOR = ${GLOW_FLOOR.toFixed(3)};
const int PC = ${POOL_CELL};          // pool map cell (poolmap.js)
const int HOME_TILE = ${HOME_TILE};

float D(ivec2 q) { return texelFetch(uDepthTex, clampPix(q), 0).r; }
ivec2 fdiv(ivec2 a, int b) { return ivec2(floor(vec2(a) / float(b))); }
// Silky patches around a lantern instead of a ring of isolated pixels.
// The seed uses the integer world texel so the light edge stays put on a pan.
float softPatch(vec2 cell) {
  vec2 i = floor(cell), f = fract(cell);
  vec2 a = vec2(hash21(i), hash21(i + vec2(1.0, 0.0)));
  vec2 b = vec2(hash21(i + vec2(0.0, 1.0)), hash21(i + 1.0));
  float patchValue = mix(mix(a.x, a.y, f.x), mix(b.x, b.y, f.x), f.y);
  return clamp((patchValue - 0.5) * 1.52 + 0.5, 0.0, 1.0);
}
float poolBreakup(ivec2 anchor) {
  return softPatch(vec2(anchor) / (2.0 * max(1.0, uPix.x)));
}

// Two overlapping scales of blue mist, stretched across the valley.
// Both use the snapped world grid. Never sample hidden paths or light.
vec3 fogBank(ivec2 anchor, float night) {
  vec2 p = vec2(anchor) / (max(1.0, uPix.x) * vec2(33.0, 14.0));
  float mist = softPatch(p) + 0.36 * softPatch(3.7 * p + 0.13);
  return mist > 0.42 + 0.14 * night ? vec3(0.12, 0.225, 0.35) : vec3(0.10, 0.155, 0.22);
}
// Texel of a LUT tile for color c.
ivec2 lutAt(vec3 c, int place, int tile) {
  ivec3 q = ivec3(floor(clamp(c, 0.0, 1.0) * 31.0 + 0.5));
  return ivec2(tile * 256 + (q.b % 8) * 32 + q.r, place * 128 + (q.b / 8) * 32 + q.g);
}
int homeRamp(vec3 c, int place) { return int(texelFetch(uAtlas, lutAt(c, place, HOME_TILE), 0).r * 255.0 + 0.5); }

// Palette pick. ramp < 0: all colors (base tile, 4 candidates); else that ramp (2 candidates).
// exact: rank in OKLab even inside a ramp (water: its blues differ in hue as much as in lightness).
// Returns (best index, second index, t), t in 0..0.5 = how far toward the second (0 at a color).
vec3 pick(vec3 c, int place, int ramp, bool wantT, bool exact) {
  vec4 v;
  int n;
  if (ramp < 0) { v = texelFetch(uAtlas, lutAt(c, place, 0), 0) * 255.0 + 0.5; n = 4; }
  else {
    vec4 t = texelFetch(uAtlas, lutAt(c, place, 1 + ramp / 2), 0) * 255.0 + 0.5;
    v = (ramp & 1) == 0 ? t.xyxy : t.zwzw;
    n = 2;
  }
  int i1 = int(v.x), many = i1 >= 128 ? 1 : 0;
  i1 &= 127;
  int i2 = int(v.y);
  if (many == 0 && !wantT) return vec3(float(i1), float(i2), 0.0);
  if (ramp >= 0 && !exact) {
    // Inside one ramp the 2 colors differ mainly in lightness, so the pick and the dither weight use
    // lightness only: the cube root of linear luminance, about OKLab L, against the palette's L.
    // One pow instead of a full OKLab conversion (CR-perf R0b 2: the pow calls were most of the pick
    // in software GL).
    float lc = pow(max(dot(toLin(c), vec3(0.2126, 0.7152, 0.0722)), 0.0), 1.0 / 3.0);
    float L1 = texelFetch(uPalLab, ivec2(i1, place), 0).x, L2 = texelFetch(uPalLab, ivec2(i2, place), 0).x;
    // Two colors of about the same lightness (a hue step): lightness cannot weigh them, so keep the
    // LUT's nearest and do not dither (no speckle between them, e.g. deep water and ink).
    if (abs(L1 - L2) < 0.04) return vec3(float(i1), float(i2), 0.0);
    float d1 = abs(lc - L1), d2 = abs(lc - L2);
    if (many == 1 && d2 < d1) return vec3(float(i2), float(i1), d2 / max(d1 + d2, 1e-6)); // a LUT border cell
    return vec3(float(i1), float(i2), d1 / max(d1 + d2, 1e-6));
  }
  vec3 L = oklab(c);
  int b1 = -1, b2 = -1;
  float d1 = 1e9, d2 = 1e9;
  for (int k = 0; k < 4; k++) {
    if (k >= n) break;
    int i = k == 0 ? i1 : int(v[k]);
    if (i == b1 || i == b2) continue;
    float d = distance(L, texelFetch(uPalLab, ivec2(i, place), 0).xyz);
    if (d < d1) { d2 = d1; b2 = b1; d1 = d; b1 = i; }
    else if (d < d2) { d2 = d; b2 = i; }
  }
  if (b2 < 0) { b2 = i2; d2 = distance(L, texelFetch(uPalLab, ivec2(i2, place), 0).xyz); }
  return vec3(float(b1), float(b2), d1 / max(d1 + d2, 1e-6));
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 litPx = texelFetch(uLitTex, p, 0);   // a: 1 - the point lights' share (R4 P4A reads it below)
  vec3 c = litPx.rgb;
  float dc = D(p);
  bool bg = dc >= 1.0;
  vec4 edge = vec4(0.0);
  vec4 nm = texelFetch(uNrm, p, 0);
  uint matb = uint(nm.b * 255.0 + 0.5);
  int id = int(nm.a * 255.0 + 0.5);
  bool unit = !bg && (matb & 128u) != 0u;
  int outline = 0;
  bool rim = false, idEdge = false, selOut = false;
  vec3 alb = bg ? vec3(0.0) : texelFetch(uAlb, p, 0).rgb;   // fetched once (CR-perf R0b 2.4)
  vec3 lit0 = c;
  vec3 wc = worldAt(vec2(p) + 0.5, bg ? 0.5 : dc);          // once, for creases and the place

  int LW = unit ? clamp(int(uPix.y + 0.5), 1, 2) : 1;
  if (uOpt.x != 0 && !bg) {
    bool noLine = (matb & 64u) != 0u;
    bool creases = !unit && id != TERRAIN;
    float lc = linDepth(dc);
    float farL = 10.0;
    int crease = 0;
    int upId = -1;
    // The 4 neighbours, unrolled (GI R1: the loop over arrays with dynamic indices was about half of
    // this pass in SwiftShader). Order: +x, -x, +y (up), -y; each is compared with its opposite.
    // Line width (pixel-size follow-up): the neighbours are LW texels away, LW = round(detail) (uPix.y), so
    // the outline, the rim and the creases are LW texels wide: on the fine grid (2 texels a base texel) they
    // keep the on-screen thickness of the classic 1-texel line. Every pixel within LW of an edge sees across it.
    ivec2 q0 = clampPix(p + ivec2(LW, 0)), q1 = clampPix(p + ivec2(-LW, 0)), q2 = clampPix(p + ivec2(0, LW)), q3 = clampPix(p + ivec2(0, -LW));
    vec4 dq = vec4(texelFetch(uDepthTex, q0, 0).r, texelFetch(uDepthTex, q1, 0).r, texelFetch(uDepthTex, q2, 0).r, texelFetch(uDepthTex, q3, 0).r);
    vec4 lq = dq * (uDepth.y - uDepth.x);                // linDepth of each
    vec4 lo = lq.yxwz;                                    // of its opposite
    bvec4 bgq = greaterThanEqual(dq, vec4(1.0));
    bvec4 farther = bvec4(bgq.x || (lq.x - lc > 0.3 && lq.x - (2.0 * lc - lo.x) > 0.3), bgq.y || (lq.y - lc > 0.3 && lq.y - (2.0 * lc - lo.y) > 0.3),
                          bgq.z || (lq.z - lc > 0.3 && lq.z - (2.0 * lc - lo.z) > 0.3), bgq.w || (lq.w - lc > 0.3 && lq.w - (2.0 * lc - lo.w) > 0.3));
    vec4 n0 = texelFetch(uNrm, q0, 0), n1 = texelFetch(uNrm, q1, 0), n2 = texelFetch(uNrm, q2, 0), n3 = texelFetch(uNrm, q3, 0);
    ivec4 idq = ivec4(vec4(n0.a, n1.a, n2.a, n3.a) * 255.0 + 0.5);
    bvec4 other = bvec4(bgq.x || idq.x != id, bgq.y || idq.y != id, bgq.z || idq.z != id, bgq.w || idq.w != id);
    bvec4 self = bvec4(q0 == p, q1 == p, q2 == p, q3 == p);   // clamped at the frame edge: no neighbour
    other = bvec4(other.x && !self.x, other.y && !self.y, other.z && !self.z, other.w && !self.w);
    idEdge = any(other);
    if (!self.z && !bgq.z) upId = idq.z;
    // a unit pixel next to another object or the sky: full outline (2); else the near-side line (1)
    bvec4 hit2 = unit ? other : bvec4(false);
    bvec4 idStep = bvec4(!bgq.x && idq.x != id && lq.x - lc > 0.02, !bgq.y && idq.y != id && lq.y - lc > 0.02,
                         !bgq.z && idq.z != id && lq.z - lc > 0.02, !bgq.w && idq.w != id && lq.w - lc > 0.02);
    bvec4 hit1 = noLine ? bvec4(false) : bvec4((farther.x || idStep.x) && !self.x, (farther.y || idStep.y) && !self.y,
                                               (farther.z || idStep.z) && !self.z, (farther.w || idStep.w) && !self.w);
    bvec4 hit = bvec4(hit1.x || hit2.x, hit1.y || hit2.y, hit1.z || hit2.z, hit1.w || hit2.w);
    outline = any(hit2) ? 2 : any(hit1) ? 1 : 0;
    // A wide line (LW 2) looks 2 texels across, so a unit part 1 to 3 texels thin (a blade, a staff) can see
    // its own id on the far side; its touching silhouette pixels still take the unit outline.
    if (unit && LW > 1 && outline < 2) {
      for (int k = 0; k < 4; k++) {
        ivec2 qn = clampPix(p + (k == 0 ? ivec2(1, 0) : k == 1 ? ivec2(-1, 0) : k == 2 ? ivec2(0, 1) : ivec2(0, -1)));
        if (qn == p) continue;
        float dn = texelFetch(uDepthTex, qn, 0).r;
        if (dn >= 1.0 || int(texelFetch(uNrm, qn, 0).a * 255.0 + 0.5) != id) {
          outline = 2; hit.x = true; farL = min(farL, luma(texelFetch(uLitTex, qn, 0).rgb));
        }
      }
    }
    // High-res sel-out (uPix.z): a unit's inner line takes its own colour one step down, not ink.
    if (unit && outline == 1 && uPix.z > 0.5) { outline = 0; selOut = true; c *= SEL_OUT; edge.b = 1.0; hit = bvec4(false); }
    if (outline > 0) {
      // the darkest lit neighbour across the line caps the outline color
      if (hit.x) farL = min(farL, luma(texelFetch(uLitTex, q0, 0).rgb));
      if (hit.y) farL = min(farL, luma(texelFetch(uLitTex, q1, 0).rgb));
      if (hit.z) farL = min(farL, luma(texelFetch(uLitTex, q2, 0).rgb));
      if (hit.w) farL = min(farL, luma(texelFetch(uLitTex, q3, 0).rgb));
    } else if (creases) {
      // creases: a normal change over 40 deg on the same object, convex side only
      vec3 n = octDecode(nm.rg);
      if (!self.x && !other.x && !hit.x) { vec3 m = octDecode(n0.rg); if (dot(n, m) < 0.766 && dot(m - n, worldAt(vec2(q0) + 0.5, dq.x) - wc) <= 0.0) crease = 1; }
      if (!self.y && !other.y && !hit.y) { vec3 m = octDecode(n1.rg); if (dot(n, m) < 0.766 && dot(m - n, worldAt(vec2(q1) + 0.5, dq.y) - wc) <= 0.0) crease = 1; }
      if (!self.z && !other.z && !hit.z) { vec3 m = octDecode(n2.rg); if (dot(n, m) < 0.766 && dot(m - n, worldAt(vec2(q2) + 0.5, dq.z) - wc) <= 0.0) crease = 1; }
      if (!self.w && !other.w && !hit.w) { vec3 m = octDecode(n3.rg); if (dot(n, m) < 0.766 && dot(m - n, worldAt(vec2(q3) + 0.5, dq.w) - wc) <= 0.0) crease = 1; }
    }
    float dn2 = dq.z;
    // Sel-out (G6): a world line on foliage whose every far neighbour is foliage of the same object (a
    // pine's own lower tier) is drawn in the foliage's own dark step, so the tiers of one tree part by
    // shade; lines between trees and against the ground stay ink, so each tree keeps its silhouette.
    if (outline == 1 && !unit && (matb & 31u) == FOLIAGE) {
      uvec4 mq = uvec4(vec4(n0.b, n1.b, n2.b, n3.b) * 255.0 + 0.5) & uvec4(159u);
      bool fol = (!hit.x || (!other.x && mq.x == FOLIAGE)) && (!hit.y || (!other.y && mq.y == FOLIAGE))
              && (!hit.z || (!other.z && mq.z == FOLIAGE)) && (!hit.w || (!other.w && mq.w == FOLIAGE));
      if (fol) { outline = 0; selOut = true; c *= SEL_OUT; edge.b = 1.0; }
    }
    if (outline > 0) {
      vec3 oc = mix(alb * 0.3, INK, outline == 2 ? 0.8 : 0.6);
      float cap = min(luma(c), farL) * 0.85;
      float lo = luma(oc);
      if (lo > cap) oc *= cap / max(lo, 1e-4);
      c = oc;
      edge.r = outline == 2 ? 0.5 : 1.0;
    } else {
      // Rim: the pixel above is this object's top silhouette pixel (its own upper neighbour is the
      // sky or a farther object), and this surface faces the key light. Never on terrain.
      if (id != TERRAIN && upId == id && uSunDir.w > 0.05 && dot(octDecode(nm.rg), normalize(uSunDir.xyz)) > 0.25) {
        // The edge is LW + 1 to 2 LW texels up (the outline is LW texels wide), so the rim is LW texels too.
        for (int k = LW + 1; k <= 2 * LW; k++) {
          ivec2 qq = p + ivec2(0, k);
          float d2 = D(qq);
          if (d2 >= 1.0 || linDepth(d2) - linDepth(dn2) > 0.3) {
            int id2 = int(texelFetch(uNrm, clampPix(qq), 0).a * 255.0 + 0.5);
            if (d2 >= 1.0 || id2 != id) rim = true;
          }
        }
      }
      if (selOut) {
      } else if (rim) {
        c = unit ? c * 1.24 + uKey.rgb * 0.11 : c * 1.18 + uKey.rgb * uSunDir.w * 0.06;
        edge.g = 1.0;
      } else if (crease == 1) {
        c *= 0.8;
        edge.b = 1.0;
      }
    }
  }

  // Glow halo. An emitter pixel keeps its own color; units keep clean shapes.
  bool halo = false;
  if (uOpt.y > 0 && outline == 0 && !unit) {
    ivec2 A = anchored(p), cam = ivec2(uCam.xy);
    ivec2 hq = clamp(fdiv(A, 2) - fdiv(cam, 2), ivec2(0), textureSize(uHaloMask, 0) - 1);
    vec3 own = texelFetch(uSeed, p, 0).rgb;
    if (texelFetch(uHaloMask, hq, 0).a > 0.0 && max(own.r, max(own.g, own.b)) <= 0.004) {
      // Stepped max of the seed: weight 1, 0.55, 0.28 by distance on each axis (at most 2 px).
      vec3 m = vec3(0.0);
      for (int dy = -2; dy <= 2; dy++) for (int dx = -2; dx <= 2; dx++) {
        vec4 s = texelFetch(uSeed, clampPix(p + ivec2(dx, dy)), 0);
        float w = (dx == 0 ? 1.0 : abs(dx) == 1 ? 0.55 : 0.28) * (dy == 0 ? 1.0 : abs(dy) == 1 ? 0.55 : 0.28);
        if (s.a > 0.02) m = max(m, s.rgb * w);
      }
      if (max(m.r, max(m.g, m.b)) > 0.004) {
        vec4 g = texelFetch(uGlowH, clamp(fdiv(A, 2) - fdiv(cam, 2), ivec2(0), textureSize(uGlowH, 0) - 1), 0);
        if (uOpt.y > 1) g = max(g, texelFetch(uGlowQ, clamp(fdiv(A, 4) - fdiv(cam, 4), ivec2(0), textureSize(uGlowQ, 0) - 1), 0));
        float k = clamp(ceil(luma(g.rgb) * 6.0) / 3.0, 1.0 / 3.0, 1.0); // 3 steps
        // R2 GFX-light: the glow lands on the material (pixelcore light.md 7, bloom.land: glow x albedo).
        // The surface round an emitter brightens in its own hue and is matched in its own ramp below,
        // never in the emitter's ramp: a drawn violet or magenta halo line on grey stone (the Crown
        // ring and bridge edges, R2-CR-game-7) is gone. The 2 px reach stays (LOCKED "Glow").
        vec3 ch = c + m * k * (alb * GLOW_LAND + GLOW_FLOOR);
        if (luma(ch) > luma(c) + 0.004) {
          c = ch;
          halo = true;
          edge.a = 1.0;
        }
      }
    }
  }

  // Glow alpha under 0.5 marks fog (unknown 0, explored 1/255). Water
  // replaces the lit ground but keeps its team visibility. Outside vision
  // conceal ripples and reflections, preserving only explored banks and depth.
  vec4 info = texelFetch(uInfo, p, 0);
  bool fx = info.b > 0.3;
  bool water = !fx && info.a > 0.5;
  float seedA = texelFetch(uSeed, p, 0).a;
  bool fogPx = !bg && seedA < 0.5, unknownPx = fogPx && seedA < 0.5 / 255.0;
  if (water && fogPx) {
    c = unknownPx ? vec3(0.09, 0.155, 0.225) : info.r < 0.1 ? vec3(0.19, 0.34, 0.44) : vec3(0.12, 0.22, 0.36);
  }
  float kind = 0.0;
  if (uOpt.z != 0) {
    ivec2 A = anchored(p);
    float b = bayer4(A);
    vec2 jit = (vec2(b, bayer4(A + ivec2(2, 1))) - 0.5) * 0.9;
    ivec2 cell = ivec2(floor((wc.xz + jit) / uPlaceInfo.z));
    int place = int(texelFetch(uPlace, clamp(cell, ivec2(0), ivec2(uPlaceInfo.xy) - 1), 0).r * 255.0 + 0.5);
    int ramp = -1;
    bool lit = false;   // picked in a light's ramp
    float nightW = uTime.w - 2.0 * step(1.5, uTime.w);
    bool edgeLit = false;   // ... on a pool's outer ring
    int lrW = 255;          // the pool map's light ramp here (255 none)
    bool midBand = false;   // ... in the middle band of a warm floor pool (graphics round 2)
    if (water) {
      ramp = unknownPx ? homeRamp(c, place) : int(texelFetch(uPalLab, ivec2(${INFO_COL}, place), 0).x + 0.5);
    } else if (!bg && !fx && outline == 0) {
      // Unseen ground follows the mist. Sampling its albedo here would reveal
      // the path and blade pattern beneath it.
      if (unknownPx) {
        if (id == TERRAIN) c = fogBank(A, nightW);
        ramp = homeRamp(id == TERRAIN ? c : vec3(0.10, 0.155, 0.22), place);
      } else ramp = homeRamp(alb, place);
      // Painted leaf highlights can approach the UI yellow. Keep the whole
      // crown in a single natural ramp, including the underside in the fog.
      bool canopy = !unit && id != TERRAIN && (matb & 31u) == FOLIAGE;
      if (canopy && !unknownPx) {
        vec3 leaf = alb.r > 1.15 * alb.g ? vec3(0.78, 0.44, 0.25) : vec3(0.25, 0.43, 0.28);
        ramp = homeRamp(fogPx ? vec3(0.09, 0.15, 0.23) : leaf, place);
      } else if (fogPx) {
      } else if (unit) {
        // Units: never ink inside, so the outline stays the darkest pixel (CR-style R0b 11).
        float l = luma(c);
        if (l < uPoolInfo.z) c = l > 1e-3 ? c * (uPoolInfo.z / l) : vec3(uPoolInfo.z);
      } else if (uPoolInfo.w > 0.5) {
        // Light color: the strongest light's ramp where its pool gives over uPoolInfo.y of the lit value.
        ivec2 cam = ivec2(uCam.xy);
        ivec2 sz = textureSize(uPool, 0);
        int lr = int(texelFetch(uPool, clamp(fdiv(A, PC) - fdiv(cam, PC) + 1, ivec2(0), sz - 1), 0).r * 255.0 + 0.5);
        lrW = lr;
        if (lr < 255) {
          vec2 t = (vec2(A) + 0.5) / float(PC) - vec2(fdiv(cam, PC)) + 1.0;   // world-anchored, so static pixels keep their weights
          vec4 pm = texture(uPool, t / vec2(sz));
          float poolL = luma(alb * 0.8 + 0.2) * pm.b * 2.0 * (0.15 + 0.85 * pm.g) * uPoolInfo.x;
          // Inner rings only (falloff sum over POOL_INNER), where the light gives over uPoolInfo.y of
          // the lit value, and where it really arrived (fog of war or a shadow leaves c darker).
          float lc = luma(c);
          // P5C (R5): the inner edge is a world-anchored dither over POOL_SOFT of falloff, so the light's ramp
          // fades into the ground's and a pool reads as light, not a flat stain with a hard rim.
          // Night light trails into finer grain as the unlit grass gets darker.
          float grain = hash21(floor(vec2(A) / max(1.0, floor(uPix.x + 0.5))));
          float hp = mix(poolBreakup(A), grain, nightW);
          float softness = mix(POOL_EDGE_SOFT, POOL_NIGHT_SOFT, nightW);
          if (pm.g >= POOL_INNER + hp * POOL_SOFT * 0.5 && poolL > uPoolInfo.y * lc && lc > 0.6 * poolL) {
            ramp = lr; lit = true;
            // Graphics round 2 (night pools at 'high'): the inner rings of a warm floor pool are split by the
            // falloff into a bright core and a middle band one ramp step down (c x POOL_MID_K before the
            // pick), with one world-anchored dithered edge (the same hash over POOL_MID_SOFT of falloff). The
            // light pass's 2/3 and full rings were about 0.8 apart in value, so both took the same ramp colour
            // and the middle step showed only as 1-texel dither specks: 2 shades a ray. Stepped light in
            // bands set by the falloff, as t3ssel8r's stepped lighting and Obra Dinn's world-anchored dither.
            midBand = id == TERRAIN && lit0.r > lit0.b && pm.g < POOL_MID + (hp - 0.5) * POOL_MID_SOFT;
          }
          // R3 P3E (M-LAMPS falloff): the outer ring of a floor pool, where the lamp gave at least
          // POOL_EDGE_SHARE of the lit value (light pass alpha), is matched in the light's ramp too. In the
          // ground's own ramp it was one lighter step of grass: a lime-green halo round every amber pool.
          // Warm pools only (lamps, torches, fire bowls; lit red over blue), and the pick must keep the lit
          // lightness (POOL_EDGE_L), or the ground keeps its ramp: a cool light ramp with no dark step
          // (violet and teal spell lights) put a flat bright blue disc there.
          // P5C (R5): the rim is dithered too: the pick's share threshold moves with the same hash over
          // POOL_EDGE_SOFT, so the pool's edge falls off in scattered pixels instead of a hard circle.
          else if (id == TERRAIN && pm.g > POOL_OUTER && lit0.r > lit0.b && 1.0 - texelFetch(uLitTex, p, 0).a >= POOL_EDGE_SHARE + hp * softness) { ramp = lr; lit = true; edgeLit = true; }
        }
      }
    }
    // R4 P4A (carry-over, light banding): a cool light on the ground (enemy unit lights, spell lights; teal
    // and violet) gave hard bands: a flat disc of one light-ramp color where the pool map said "light" but
    // the light pass had not lifted the pixel, or a lime disc where a violet light lifted dark ground up the
    // ground's own green ramp. Now the light pass decides: where the light gives over LIGHT_EDGE1 of the lit
    // value (light pass alpha) the pixel takes the light's ramp; under LIGHT_EDGE0 it shows the ground
    // without the light; between, a world-anchored dither blends the two, so the disc
    // edge is a short dithered falloff, not a band. The light's ramp is forced only over LIGHT_FORCE. Warm lamp
    // pools keep their stepped rings (P3E); water keeps its ramp. Off at night: the navy ground has no lime
    // step, and the teal rings keep their steps.
    // uTime.w: the mood's night weight, plus 2 when the pool map holds the lights for the night lift's mask
    // only (lights switched off in the debug flags; fillFrame).
    bool liftMask = uTime.w > 1.5 || uPoolInfo.w > 0.5;
    if (nightW < 0.5 && !bg && !unit && !water && !fx && outline == 0 && id == TERRAIN && lit0.b >= lit0.r) {
      float sh = 1.0 - litPx.a;
      float hb = poolBreakup(A);
      if (hb >= clamp((sh - LIGHT_EDGE0) / (LIGHT_EDGE1 - LIGHT_EDGE0), 0.0, 1.0)) {
        c *= 1.0 - sh;
        if (lit) { ramp = homeRamp(alb, place); lit = false; edgeLit = false; }
      } else if (!lit && lrW < 255 && sh > LIGHT_FORCE) { ramp = lrW; lit = true; }
    }
    // Dither only in gradients (a neighbour's lit color differs), never on units, rims, outlines or
    // at the edge of a surface: flat areas and small parts stay one color.
    bool grad = false;
    if (uOpt.w != 0 && !lit && (matb & 31u) != FOLIAGE && !fogPx && !water && !unit && !idEdge && !rim && !selOut && outline == 0 && luma(lit0) > DITHER_DARK) {
      for (int k = 0; k < 4; k++) {
        ivec2 o = ivec2(k == 0 ? 1 : k == 1 ? -1 : 0, k == 2 ? 1 : k == 3 ? -1 : 0);
        vec3 dl = abs(texelFetch(uLitTex, clampPix(p + o), 0).rgb - lit0);
        if (max(dl.r, max(dl.g, dl.b)) > 1.5 / 255.0) grad = true;
      }
    }
    // R4 P4A (carry-over, night lift): at night the dark steps of the world (luma about 0.09 to 0.16, the
    // navy ground that filled most of the frame) are raised by up to 1 + NIGHT_TOE before the pick, and the
    // lit steps over about 0.3 are lowered by up to NIGHT_SHOULDER, so the frame is no longer mostly
    // near-black and its mean stays where it was (dusk stays lighter than night). Ink, unexplored fog
    // (under 0.07), pool cells and pixels a point light reaches (light pass alpha) keep their values, so
    // pools stay the brightest and fog stays dark. Units, outlines and light-ramp pixels are not touched.
    // uTime.w is the mood's night weight (fillFrame).
    // The mask (the pool cell and its 4 neighbours) reads the pool map whether or not the lights are drawn,
    // so the ground round a lamp is the same with its light on and off (R4 P4A fix: with the lights off the
    // whole ground was lifted, lamp edges included, and the lifted navy read as green under the warm ring).
    if (nightW > 0.0 && !(water && fogPx) && !bg && !unit && !lit && !fx && outline == 0 && lrW == 255 && litPx.a > 0.997 && !unknownPx) {
      // Not within a pool cell of a light either, so the ground at a pool's edge keeps its dark step and
      // the pool's rays keep their shades. Two bilinear taps of the falloff (g), half a cell to each side,
      // cover the pixel's cell and its 4 neighbours (and 2 diagonals): g > 0 there means a light reaches.
      // Fog of war (the light pass leaves the glow seed's alpha at 0 there) shows no pool, so it lifts
      // everywhere: the pool cells no longer cut dark half-tile blocks into the night fog (2026-12-14).
      bool nearPool = false;
      if (liftMask && !fogPx) {
        vec2 t = (vec2(A) + 0.5) / float(PC) - vec2(fdiv(ivec2(uCam.xy), PC)) + 1.0, isz = 1.0 / vec2(textureSize(uPool, 0));
        nearPool = texture(uPool, (t - 0.5) * isz).g + texture(uPool, (t + 0.5) * isz).g > 0.0;
      }
      if (!nearPool) {
        float lt = luma(c);
        float toe = smoothstep(0.07, 0.09, lt) * (1.0 - smoothstep(0.13, 0.2, lt));
        c *= 1.0 + nightW * (NIGHT_TOE * toe - NIGHT_SHOULDER * smoothstep(0.2, 0.35, lt));
      }
    }
    // At moonrise a cast ground shadow falls below the bottom step of the
    // material ramp. Use the cool ink ramp there so the silhouette survives.
    if (nightW > 0.5 && !water && !unit && !fx && !fogPx && !lit && outline == 0 && id == TERRAIN && litPx.a > 0.997 && luma(c) < 0.075) {
      ramp = homeRamp(vec3(0.09, 0.155, 0.225), place);
    }
    if (midBand && lit) c *= POOL_MID_K;
    vec3 r = pick(clamp(c, 0.0, 1.0), place, ramp, grad, water);
    // The middle band only steps down inside the light's ramp: where the ramp has no colour near the darker
    // value (the pick below would fall back to the ground's ramp, a green fleck on a warm pool), it keeps
    // the core's pick.
    if (midBand && lit && luma(texelFetch(uPalCol, ivec2(int(r.x), place), 0).rgb) < luma(c) - 0.05) {
      c /= POOL_MID_K;
      r = pick(clamp(c, 0.0, 1.0), place, ramp, grad, water);
    }
    // A light never darkens: when the light ramp's pick is clearly darker than the lit color, the
    // pixel keeps its material ramp (CR-style R0b 10).
    if (lit && luma(texelFetch(uPalCol, ivec2(int(r.x), place), 0).rgb) < luma(c) - 0.05) r = pick(clamp(c, 0.0, 1.0), place, homeRamp(alb, place), grad, false);
    else if (edgeLit && abs(luma(texelFetch(uPalCol, ivec2(int(r.x), place), 0).rgb) - luma(c)) > POOL_EDGE_L) { r = pick(clamp(c, 0.0, 1.0), place, homeRamp(alb, place), grad, false); lit = false; }
    // The outer ring takes the darker of the two nearest light-ramp colors and no dither, so it is its own
    // step below the inner rings (else it merged with the next ring: 2 shades a ray).
    else if (edgeLit && texelFetch(uPalLab, ivec2(int(r.y), place), 0).x < texelFetch(uPalLab, ivec2(int(r.x), place), 0).x) r = vec3(r.y, r.x, 0.0);
    else if (edgeLit) r.z = 0.0;
    // Dusk shadow ramp (R2b GFX-light, R2-STYLE-2; pixelcore light.md 10 "dim darks snap to a cool hue"
    // and light.md 4 mood recipes): at dusk the dark steps of the ground are matched in the place's
    // violet ramp, not in the green or stone ramp. Lamp pools, water, units and props keep their ramps.
    // The swap is per picked color, so a run of one color stays one run. In the 20 s blend the
    // world-anchored Bayer value lets the dusk weight in a little at a time.
    if (uPlaceInfo.w > 0.0 && !unknownPx && !water && ramp >= 0 && !lit && !fx && !unit && outline == 0 && id == TERRAIN && b < uPlaceInfo.w) {
      int vr = int(texelFetch(uPalLab, ivec2(${INFO_COL}, place), 0).z + 0.5);
      float lh = texelFetch(uPalLab, ivec2(int(r.x), place), 0).x;
      if (vr < 255 && vr != ramp && lh > DUSK_INK && lh < DUSK_L) {
        vec3 rv = pick(clamp(c * DUSK_LIFT, 0.0, 1.0), place, vr, false, false);
        // Never the ink tail: a dark mark takes the ramp's next step, so marks and ground merge, not ink specks.
        if (texelFetch(uPalLab, ivec2(int(rv.x), place), 0).x <= DUSK_INK) rv = vec3(rv.y, rv.x, 0.0);
        float lv = texelFetch(uPalLab, ivec2(int(rv.x), place), 0).x;
        if (lv > DUSK_INK && lv < DUSK_TOP) r = rv;
      }
    }
    int sel = int(r.x);
    // R3 P3E (M-DUSK): at dusk the threshold is a world-anchored hash, not the Bayer cell. Next to
    // the violet shadow ramp the Bayer cells read as a grid of violet dots; the hash breaks runs the same
    // way with no grid.
    float bt = uPlaceInfo.w > 0.0 ? hash21(vec2(fdiv(A, max(2, int(uPix.x + 0.5))))) : b;
    if (grad && r.z > 0.4 && bt < (r.z - 0.4) * 5.0) sel = int(r.y); // only near the midpoint
    c = texelFetch(uPalCol, ivec2(sel, place), 0).rgb;
    // Unit kind for the cleanup pass: 1 interior, 2 outline (no match), 3 rim (a match; a lone rim
    // pixel changes like an interior one). Effects on a unit are no unit pixel.
    if (unit && !fx) kind = outline > 0 ? 2.0 : rim ? 3.0 : uOpt.x != 0 ? 1.0 : 0.0;
    // a: the edge mask packed in bits (r 0, 0.5 or 1 in bits 0-1, g bit 2, b bit 3, a bit 4), so the unit
    // cleanup can write both final targets from this index alone (R2 GFX-light: it runs on unit boxes only).
    // Bit 5: a ground pixel (terrain, not a unit), for the unit cleanup's ground-color test (R2 GFX-units).
    float ecode = (edge.r > 0.75 ? 2.0 : edge.r > 0.25 ? 1.0 : 0.0) + (edge.g > 0.5 ? 4.0 : 0.0) + (edge.b > 0.5 ? 8.0 : 0.0) + (edge.a > 0.5 ? 16.0 : 0.0)
                + (!bg && !unit && id == TERRAIN ? 32.0 : 0.0);
    oIdx = vec4(float(sel) / 255.0, float(place) / 255.0, kind / 255.0, ecode / 255.0);
  } else {
    oIdx = vec4(0.0);
  }
  oCol = vec4(clamp(c, 0.0, 1.0), 1.0);
  oEdge = edge;
}`;

// Unit cleanup (CR-style R0a 7, R0b 13; CR-perf R0b 1). Runs after the composite, which wrote the final
// color and edges and, in a third target, the palette index, place, unit kind and packed edges of every
// pixel. R2 GFX-light (research change 1, R1-perf-2): it draws only over the screen boxes of the units
// (UNIT_CLEAN_VS, one draw of quads from a uniform array), not a full-screen copy, and it rebuilds the
// color (palette index) and edges (packed bits) from the index target. It changes only unit interior and rim pixels:
// - a lone pixel, whose color differs from all 4 neighbours (small faceted parts banded by the
//   light), takes a neighbour's color: the one two neighbours share, else the darkest inner
//   neighbour whose color is shared with one of its own neighbours, else the darkest of its own and
//   its inner neighbours' colors, so two lone pixels side by side never swap. A lone rim pixel (a
//   rim on a 1 px wide top) is treated the same way;
// - a one-pixel dot with outline on all four sides would read as a speck: it joins the outline
//   (the darkest outline color around it).
// Outline neighbours (kind 2) are no match. The usual pixel-art cleanup of orphan pixels.
// - R2 GFX-units: in a unit's own box, a color that the ground round the box also has moves to a near
//   palette color that the ground has not (see unshare), so a unit does not melt into its ground.
export const MAX_CLEAN_RECTS = 128;
// Quads from a uniform array of rectangles (x0, y0, x1, y1 in low-res px), 6 vertices each.
// A rectangle's x0 carries the unit's object id + 1 in steps of 4096 (0: no id, the full-frame box).
export const UNIT_CLEAN_VS = `
uniform vec4 uRects[${MAX_CLEAN_RECTS}];
uniform vec2 uSize;
uniform sampler2D uNrm;
uniform sampler2D uIdx;
uniform highp sampler2D uPalLab;
flat out int vId;
flat out vec4 vBox;
flat out uvec2 vMask;   // ground colors round and under the unit (ringMask)
flat out float vLift;   // +1: the unit is lighter than its ground, -1 darker, 0 unknown
ivec2 sz;
vec4 at(ivec2 q) { return texelFetch(uIdx, clamp(q, ivec2(0), sz), 0); }
int ik(float v) { return int(v * 255.0 + 0.5); }
bool innerK(int k) { return k == 1 || k == 3; }
float labL(int i, int place) { return texelFetch(uPalLab, ivec2(i, place), 0).x; }
// The ground colors round and under a unit, as a 64-bit mask: RING taps on the box's border and a
// GRID x GRID grid inside it (ground between the legs and in the unit's own small light pool). One set for
// the whole unit, made once per box vertex (the vertex shader), not once per pixel (CR-perf).
const int RING = 28, GRID = 7;
void ringMask() {
  uvec2 mask = uvec2(0u);
  float sl = 0.0, n = 0.0, ul = 0.0, un = 0.0;
  // Exclude the movement margin. Only the surface close to the body
  // should influence the unit's ramp as it approaches the screen edge.
  vec2 b0 = vBox.xy, b1 = vBox.zw - 1.0;
  vec2 padding = floor((b1 - b0) * 0.2);
  b0 += padding;
  b1 -= padding;
  for (int k = 0; k < RING + GRID * GRID; k++) {
    ivec2 q;
    if (k < RING) {
      int s = k / (RING / 4), j = k - s * (RING / 4);
      float f = (float(j) + 0.5) / float(RING / 4);
      q = ivec2(s == 0 ? vec2(mix(b0.x, b1.x, f), b0.y) : s == 1 ? vec2(mix(b0.x, b1.x, f), b1.y)
              : s == 2 ? vec2(b0.x, mix(b0.y, b1.y, f)) : vec2(b1.x, mix(b0.y, b1.y, f)));
    } else {
      int g = k - RING, gy = g / GRID, gx = g - gy * GRID;
      q = ivec2(mix(b0, b1, (vec2(gx, gy) + 0.5) / float(GRID)));
    }
    vec4 t = at(q);
    int place = ik(t.g);
    if ((ik(t.a) & 32) == 0) {
      // this unit's own pixels on the grid give its mean L
      if (k >= RING && innerK(ik(t.b)) && int(texelFetch(uNrm, clamp(q, ivec2(0), sz), 0).a * 255.0 + 0.5) == vId) { ul += labL(ik(t.r), place); un += 1.0; }
      continue;
    }
    int g = ik(t.r);
    if (g < 32) mask.x |= 1u << uint(g); else mask.y |= 1u << uint(g - 32);
    sl += labL(g, place); n += 1.0;
  }
  float groundL = n > 0.0 ? sl / n : -1.0;
  vMask = mask;
  vLift = n > 0.0 && un > 0.0 ? (ul / un >= groundL ? 1.0 : -1.0) : 0.0;
}
void main() {
  int q = gl_VertexID / 6, k = gl_VertexID - q * 6;
  vec4 r = uRects[q];
  float idp = floor(abs(r.x) / 4096.0);
  r.x = sign(r.x) * (abs(r.x) - idp * 4096.0);
  vId = int(idp) - 1;
  vBox = r;
  vMask = uvec2(0u); vLift = 0.0;
  if (vId >= 0) { sz = textureSize(uIdx, 0) - 1; ringMask(); }
  vec2 c = vec2(k == 1 || k == 2 || k == 4 ? r.z : r.x, k == 2 || k == 4 || k == 5 ? r.w : r.y);
  gl_Position = vec4(c / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;

export const UNIT_CLEAN_FS = `
flat in int vId;
flat in vec4 vBox;
flat in uvec2 vMask;
flat in float vLift;
uniform sampler2D uNrm;
uniform sampler2D uIdx;
uniform sampler2D uPalCol;
uniform highp sampler2D uPalLab;
layout(location = 0) out vec4 oCol;
layout(location = 1) out vec4 oEdge;
const float SHARE_LIFT = ${SHARE_LIFT.toFixed(3)}, SHARE_AB = ${SHARE_AB.toFixed(3)}, SHARE_MAX = ${SHARE_MAX.toFixed(3)}, SHARE_FLOOR = ${SHARE_FLOOR.toFixed(3)};
const int NCOL = ${INFO_COL};
ivec2 sz;
vec4 at(ivec2 q) { return texelFetch(uIdx, clamp(q, ivec2(0), sz), 0); }
int ik(float v) { return int(v * 255.0 + 0.5); }
bool innerK(int k) { return k == 1 || k == 3; }
float labL(int i, int place) { return texelFetch(uPalLab, ivec2(i, place), 0).x; }
// The neighbour at q (color i) keeps its color: one of its other neighbours (not back toward p)
// is an inner unit pixel of the same color.
bool stable(ivec2 q, ivec2 back, int i) {
  for (int j = 0; j < 4; j++) {
    ivec2 o = j == 0 ? ivec2(1, 0) : j == 1 ? ivec2(-1, 0) : j == 2 ? ivec2(0, 1) : ivec2(0, -1);
    if (o == back) continue;
    vec4 n2 = at(q + o);
    if (innerK(ik(n2.b)) && ik(n2.r) == i) return true;
  }
  return false;
}
// Lone pixel fix (see above). -> the color this pixel takes (me when it is not lone).
int unlone(ivec2 p, int me, int place, int myk) {
  vec4 a = at(p + ivec2(1, 0)), b = at(p + ivec2(-1, 0)), c = at(p + ivec2(0, 1)), d = at(p + ivec2(0, -1));
  ivec4 nx = ivec4(ik(a.r), ik(b.r), ik(c.r), ik(d.r));
  ivec4 nk = ivec4(ik(a.b), ik(b.b), ik(c.b), ik(d.b));
  bvec4 inner = bvec4(innerK(nk.x), innerK(nk.y), innerK(nk.z), innerK(nk.w));
  bvec4 same = equal(nx, ivec4(me));
  if ((inner.x && same.x) || (inner.y && same.y) || (inner.z && same.z) || (inner.w && same.w)) return me;
  int sel = me;
  if (all(equal(nk, ivec4(2)))) {
    // A one-pixel dot inside the outline joins it (the darkest outline color around it).
    float dl = 9.0;
    for (int k = 0; k < 4; k++) { float l = labL(nx[k], place); if (l < dl) { dl = l; sel = nx[k]; } }
    oEdge.r = 0.5;
    return sel;
  }
  // A stable neighbour (one that keeps its color: it has a same-color inner neighbour other than p) gives
  // its color, so p is not lone after the pass. Two stable neighbours of one color win; else the darkest.
  // (R2 GFX-units: the old first rule took a color that two lone neighbours shared, and both of them could
  // change in the same pass, so p stayed lone.)
  int m = -1;
  bvec4 st = bvec4(inner.x && stable(p + ivec2(1, 0), ivec2(-1, 0), nx.x), inner.y && stable(p + ivec2(-1, 0), ivec2(1, 0), nx.y),
                   inner.z && stable(p + ivec2(0, 1), ivec2(0, -1), nx.z), inner.w && stable(p + ivec2(0, -1), ivec2(0, 1), nx.w));
  if (st.x && st.y && nx.x == nx.y) m = nx.x;
  else if (st.x && st.z && nx.x == nx.z) m = nx.x;
  else if (st.x && st.w && nx.x == nx.w) m = nx.x;
  else if (st.y && st.z && nx.y == nx.z) m = nx.y;
  else if (st.y && st.w && nx.y == nx.w) m = nx.y;
  else if (st.z && st.w && nx.z == nx.w) m = nx.z;
  if (m < 0) {
    float sl = 9.0;
    for (int k = 0; k < 4; k++) if (st[k]) { float l = labL(nx[k], place); if (l < sl) { sl = l; m = nx[k]; } }
  }
  if (m < 0) {
    // All lone: the darkest of this pixel and its inner neighbours (the same rule on both sides of
    // a pair of lone pixels gives them one color, no swap).
    float bl = labL(sel, place);
    m = sel;
    for (int k = 0; k < 4; k++) if (inner[k]) { float l = labL(nx[k], place); if (l < bl) { bl = l; m = nx[k]; } }
  }
  if (myk == 3) oEdge.g = 0.0;                 // a lone rim dot is no rim line
  return m;
}
// Ground colors under units (R2 GFX-units; pixelcore surfaces.md 7: a thing keeps its own ramp and does
// not take the color of the ground or the pool round it). The vertex shader puts the ground colors round
// and under the unit's box in a 64-bit mask (vMask). When sel is one of them, the pixel takes the nearest
// palette color (OKLab, L moved by SHARE_LIFT away from the ground, a and b weighed by SHARE_AB) that is in
// no tap, not ink, within SHARE_MAX. One mask for the whole unit, so a patch of one color moves as one.
// The full-frame box (a dense fight) skips this step (CR-perf: per-pixel taps cost 4 to 5 ms in SwiftShader).
float liftDir;   // +1: the unit is lighter than its ground (swaps go lighter), -1 darker, 0 unknown
bool inMask(uvec2 m, int i) { return ((i < 32 ? m.x >> uint(i) : m.y >> uint(i - 32)) & 1u) != 0u; }
// The nearest palette color to sel (OKLab, L lifted by SHARE_LIFT, a and b weighed by SHARE_AB) that is
// not in the mask and not ink, within SHARE_MAX; else sel.
int swapColor(int sel, int place, uvec2 mask) {
  vec3 mel = texelFetch(uPalLab, ivec2(sel, place), 0).xyz;
  // Away from the ground's mean L when it is known (a unit lighter than its ground gets lighter).
  vec3 want = mel + vec3(liftDir < 0.0 ? -SHARE_LIFT : SHARE_LIFT, 0.0, 0.0);
  float bd = SHARE_MAX;
  int best = sel;
  vec3 prev = vec3(-9.0);
  for (int i = 0; i < NCOL; i++) {
    vec3 q = texelFetch(uPalLab, ivec2(i, place), 0).xyz;
    if (q == prev) break;                        // the padding repeats the last color
    prev = q;
    if (i == sel || q.x < SHARE_FLOOR || inMask(mask, i)) continue;
    if (liftDir != 0.0 && (q.x - mel.x) * liftDir < 0.0) continue;   // never toward the ground's L
    float dd = length((q - want) * vec3(1.0, SHARE_AB, SHARE_AB));
    if (dd < bd) { bd = dd; best = i; }
  }
  return best;
}
int unshare(int sel, int place) {
  liftDir = vLift;
  return inMask(vMask, sel) ? swapColor(sel, place, vMask) : sel;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 v = texelFetch(uIdx, p, 0);
  // The composite's own color and edges, rebuilt from the index target.
  int e = ik(v.a);
  oCol = vec4(texelFetch(uPalCol, ivec2(ik(v.r), ik(v.g)), 0).rgb, 1.0);
  oEdge = vec4(float(e & 3) * 0.5, float((e >> 2) & 1), float((e >> 3) & 1), float((e >> 4) & 1));
  int myk = ik(v.b);
  // In a unit's box only that unit's pixels are its own; the others keep what the composite (or their own
  // box) wrote.
  if (vId >= 0 && int(texelFetch(uNrm, p, 0).a * 255.0 + 0.5) != vId) discard;
  if (myk != 1 && myk != 3) return;             // not a unit interior or rim pixel (most pixels)
  sz = textureSize(uIdx, 0) - 1;
  int me = ik(v.r), place = ik(v.g);
  int sel = unlone(p, me, place, myk);
  if (oEdge.r == 0.0 && vId >= 0) sel = unshare(sel, place);
  if (sel != me) oCol = vec4(texelFetch(uPalCol, ivec2(sel, place), 0).rgb, 1.0);
}`;
