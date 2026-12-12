// render/fxdraw.js: the forward FX pass. Lane M. Spec: CONTRACTS section 3 "Lane M", SYNTHESIS G5.
//
// Draws into `scene` after the composite, with the G-buffer depth attached read-only (G18):
//   1. rain: one full-screen pass, three hashed streak layers and surface splashes, no state
//   2. everything else: one instanced draw of the batcher's FX region, submitted back to front
//      (glows, slash ribbons, beams, telegraphs, particles, flames, glitch dashes, star bursts,
//      floating text)
// Pixels are hard-edged and take their colour from the ramp texture, so every FX pixel is a
// palette entry. The only soft things are the dithered glow discs, which blend additively.
//
// Outputs: location 0 is the scene colour. Location 1 is an emissive value in the g2 layout
// (rgb, strength / 8) so that lane C can attach g2 as a second colour attachment of the FX
// framebuffer and FX pixels bloom. With a single attachment the second output is ignored.
// Blend is premultiplied, (ONE, ONE_MINUS_SRC_ALPHA): solid pixels write alpha 1, additive pixels
// alpha 0. flush() puts back the state the frame graph gives an 'fx' drawer (depth test on,
// LEQUAL, blend on with the frame graph's separate function), so a later drawer is not affected.
//
// How the instance record (contracts.INST) is used here:
//   KIND           INST_KIND.PARTICLE .. TELEGRAPH, plus FX_KIND.GLOW and FX_KIND.STAR (this file)
//   PIVOT, AXIS_X/Y, SCALE_Y   geometry, by kind:
//     rect      (PARTICLE dot, DECAL, GLITCH, FLOAT_TEXT)  pivot = top-left, AXIS_X = w, SCALE_Y = h
//     segment   (PARTICLE streak with RESERVED = 1, BEAM)  pivot = start, AXIS = vector to the end, SCALE_Y = width
//     centred   (GLOW, STAR, TELEGRAPH)                    pivot = centre, AXIS_X = radius
//     TRAIL     pivot = blade base, pivot + AXIS = blade tip of one sample; PARAM0..3 = offsets to the
//               next sample's base and tip, 1/16 px, biased 32768
//     FLAME     pivot = base centre, AXIS = unit direction the flame points * its height, SCALE_Y = width
//   RAMP, SHADE    ramp id, ramp level 0..7 (TRAIL: SHADE and FLAGS = age * 255 at the two samples)
//   EMISSIVE       strength for output 1, 255 = full
//   FLAGS          fade: the pixel is dropped where fade / 255 > bayer threshold (0 = solid)
//   PARAM0..3      FLOAT_TEXT: the 63 glyph bits. STAR: ray count, phase. TELEGRAPH: a0, a1. FLAME: seed.

import { BATCH, INST, INST_KIND, LAYER, LAYER_COUNT, DEPTH_SORT_RANGE, depthZ } from '../contracts.js';
import { FX, INTERNAL_W, INTERNAL_H, PAD_X, PAD_Y, TILE as TILE_PX, BATCH_REGION } from '../config.js';
import { FULLSCREEN_VS, drawFullscreen } from '../gl/fullscreen.js';
import { PARTICLE, PFLAG } from '../game/particles.js';
import { FONT_CHARS, FLASH, FLAME_SIZE } from '../game/vfx.js';
import { unwrapTexture } from './palette.js';

export const FX_PROGRAM = 'fx';
export const FX_RAIN_PROGRAM = 'fxRain';
/** INST.KIND values this drawer adds inside the FX range (32..63) of contracts.INST_KIND. */
export const FX_KIND = Object.freeze({ GLOW: 48, STAR: 49 });
/** Width in tile columns of the rain column-height texture. Rooms are at most 90 tiles wide. */
export const RAIN_COLS_MAX = 256;

// ---------------------------------------------------------------------------------------------
// The combat font: 7 x 9 bitmaps, drawn with a 1 px dark outline (G5, G18). Chunky 2 px strokes.
// ---------------------------------------------------------------------------------------------

export const GLYPH_W = 7, GLYPH_H = 9, GLYPH_ADVANCE = 8;
const G = {
  '0': ['.#####.', '##...##', '##..###', '##.####', '####.##', '###..##', '##...##', '##...##', '.#####.'],
  '1': ['..###..', '.####..', '...##..', '...##..', '...##..', '...##..', '...##..', '...##..', '.######'],
  '2': ['.#####.', '##...##', '.....##', '....###', '..####.', '.###...', '###....', '##.....', '#######'],
  '3': ['.#####.', '##...##', '.....##', '.....##', '..####.', '.....##', '.....##', '##...##', '.#####.'],
  '4': ['....###', '...####', '..##.##', '.##..##', '##...##', '#######', '.....##', '.....##', '.....##'],
  '5': ['#######', '##.....', '##.....', '######.', '.....##', '.....##', '.....##', '##...##', '.#####.'],
  '6': ['.#####.', '##...##', '##.....', '##.....', '######.', '##...##', '##...##', '##...##', '.#####.'],
  '7': ['#######', '.....##', '....###', '....##.', '...##..', '...##..', '..##...', '..##...', '..##...'],
  '8': ['.#####.', '##...##', '##...##', '##...##', '.#####.', '##...##', '##...##', '##...##', '.#####.'],
  '9': ['.#####.', '##...##', '##...##', '##...##', '.######', '.....##', '.....##', '##...##', '.#####.'],
  A: ['.#####.', '##...##', '##...##', '##...##', '#######', '##...##', '##...##', '##...##', '##...##'],
  B: ['######.', '##...##', '##...##', '##...##', '######.', '##...##', '##...##', '##...##', '######.'],
  C: ['.#####.', '##...##', '##.....', '##.....', '##.....', '##.....', '##.....', '##...##', '.#####.'],
  D: ['#####..', '##..##.', '##...##', '##...##', '##...##', '##...##', '##...##', '##..##.', '#####..'],
  E: ['#######', '##.....', '##.....', '##.....', '#####..', '##.....', '##.....', '##.....', '#######'],
  F: ['#######', '##.....', '##.....', '##.....', '#####..', '##.....', '##.....', '##.....', '##.....'],
  G: ['.#####.', '##...##', '##.....', '##.....', '##.####', '##...##', '##...##', '##...##', '.#####.'],
  H: ['##...##', '##...##', '##...##', '##...##', '#######', '##...##', '##...##', '##...##', '##...##'],
  I: ['#######', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '#######'],
  J: ['....###', '.....##', '.....##', '.....##', '.....##', '.....##', '##...##', '##...##', '.#####.'],
  K: ['##...##', '##..##.', '##.##..', '####...', '###....', '####...', '##.##..', '##..##.', '##...##'],
  L: ['##.....', '##.....', '##.....', '##.....', '##.....', '##.....', '##.....', '##.....', '#######'],
  M: ['##...##', '###.###', '#######', '##.#.##', '##...##', '##...##', '##...##', '##...##', '##...##'],
  N: ['##...##', '###..##', '####.##', '##.####', '##..###', '##...##', '##...##', '##...##', '##...##'],
  O: ['.#####.', '##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '.#####.'],
  P: ['######.', '##...##', '##...##', '##...##', '######.', '##.....', '##.....', '##.....', '##.....'],
  Q: ['.#####.', '##...##', '##...##', '##...##', '##...##', '##...##', '##.#.##', '##..##.', '.###.##'],
  R: ['######.', '##...##', '##...##', '##...##', '######.', '##.##..', '##..##.', '##...##', '##...##'],
  S: ['.#####.', '##...##', '##.....', '###....', '.#####.', '....###', '.....##', '##...##', '.#####.'],
  T: ['#######', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..'],
  U: ['##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '.#####.'],
  V: ['##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '.##.##.', '..###..', '...#...'],
  W: ['##...##', '##...##', '##...##', '##...##', '##...##', '##.#.##', '#######', '###.###', '##...##'],
  X: ['##...##', '##...##', '.##.##.', '..###..', '..###..', '..###..', '.##.##.', '##...##', '##...##'],
  Y: ['##...##', '##...##', '.##.##.', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..'],
  Z: ['#######', '.....##', '....##.', '...##..', '..##...', '.##....', '##.....', '##.....', '#######'],
  '!': ['..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '.......', '..###..', '..###..'],
  '?': ['.#####.', '##...##', '.....##', '....##.', '...##..', '...##..', '.......', '...##..', '...##..'],
  '+': ['.......', '...##..', '...##..', '.######', '.######', '...##..', '...##..', '.......', '.......'],
  '-': ['.......', '.......', '.......', '.#####.', '.#####.', '.......', '.......', '.......', '.......'],
  '.': ['.......', '.......', '.......', '.......', '.......', '.......', '.......', '..##...', '..##...'],
  ':': ['.......', '.......', '..##...', '..##...', '.......', '.......', '..##...', '..##...', '.......'],
  '%': ['##...##', '##..##.', '....##.', '...##..', '..###..', '..##...', '.##....', '.##..##', '##...##'],
  '/': ['.....##', '....##.', '....##.', '...##..', '...##..', '..##...', '..##...', '.##....', '##.....'],
  "'": ['...##..', '...##..', '..##...', '.......', '.......', '.......', '.......', '.......', '.......'],
  ' ': ['.......', '.......', '.......', '.......', '.......', '.......', '.......', '.......', '.......'],
};
/** Glyph bits, 4 u16 per glyph code: bit (row * 7 + col), least significant bit first. */
export const GLYPH_BITS = new Uint16Array(FONT_CHARS.length * 4);
for (let g = 0; g < FONT_CHARS.length; g++) {
  const rows = G[FONT_CHARS[g]];
  if (!rows || rows.length !== GLYPH_H) throw new Error(`fxdraw: font glyph '${FONT_CHARS[g]}' is missing or not ${GLYPH_H} rows`);
  for (let r = 0; r < GLYPH_H; r++) {
    if (rows[r].length !== GLYPH_W) throw new Error(`fxdraw: font glyph '${FONT_CHARS[g]}' row ${r} is not ${GLYPH_W} wide`);
    for (let c = 0; c < GLYPH_W; c++) {
      if (rows[r].charCodeAt(c) !== 35) continue;
      const bit = r * GLYPH_W + c;
      GLYPH_BITS[g * 4 + (bit >> 4)] |= 1 << (bit & 15);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Shaders
// ---------------------------------------------------------------------------------------------

const K = INST_KIND;
/** Offset and gain on the G5 flame noise. The bare formula leaves a 4 px blob; the hero sheet's flame fills its patch. */
const FLAME_BIAS = 0.42, FLAME_GAIN = 1.25;
/**
 * Flame colour steps: orange from the first, yellow from the second, hot white from the third.
 * Round-2 style 6g asked for [0.22, 0.52, 0.82] in config.FX.flameThresholds; that file is the
 * director's, so the values live here until it follows (target: 45% orange, 40% yellow, 15% white).
 */
const FLAME_T = [0.22, 0.5, 0.86];
/** Seconds after which the rain clock wraps (61440 ticks): keeps the float uniform exact (round-2 code finding 10). */
const RAIN_WRAP_TICKS = 61440;
const f1 = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));

/** Vertex stage body. Goes after the 'contract' chunk. */
export const FX_VS = `
// ---- fx: vertex ----
layout(location=0) in vec2  aCorner;
layout(location=1) in vec2  aPivot;
layout(location=2) in vec2  aAxisX;
layout(location=3) in vec2  aScaleDepth;
layout(location=4) in uvec4 aParam;
layout(location=5) in uvec4 aMat;
layout(location=6) in uvec4 aMeta;
flat out vec4 vGeo;     // pivot.xy, dir.xy
flat out vec4 vGeo2;    // length, height, raw axis y, 0
flat out ivec4 vParam;
flat out ivec4 vMat;
flat out ivec4 vMeta;
out vec2 vUV;
void main() {
  int kind = int(aMeta.x);
  float len = length(aAxisX);
  vec2 dir = len > 1e-4 ? aAxisX / len : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float h = aScaleDepth.x;
  vec2 world;
  if (kind == ${K.TRAIL}) {
    vec2 p0 = aPivot, p1 = aPivot + aAxisX;
    vec2 p2 = p0 + (vec2(aParam.xy) - 32768.0) / 16.0;
    vec2 p3 = p1 + (vec2(aParam.zw) - 32768.0) / 16.0;
    world = mix(mix(p0, p1, aCorner.x), mix(p2, p3, aCorner.x), aCorner.y);
  } else if (kind == ${K.FLAME}) {
    // dir = the way the flame points, len = its height, h = its width.
    world = aPivot + dir * (aCorner.y * (len + 5.0) - 2.0) + nrm * ((aCorner.x - 0.5) * (h + 4.0));
  } else if (kind == ${FX_KIND.GLOW} || kind == ${FX_KIND.STAR} || kind == ${K.TELEGRAPH}) {
    dir = vec2(1.0, 0.0); len = abs(aAxisX.x);
    world = aPivot + (aCorner * 2.0 - 1.0) * (len + 2.0);
  } else if (kind == ${K.BEAM} || (kind == ${K.PARTICLE} && aMeta.w == 1u)) {
    world = aPivot + dir * (aCorner.x * (len + 6.0) - 3.0) + nrm * ((aCorner.y - 0.5) * (h + 6.0));
  } else {
    dir = vec2(1.0, 0.0); len = abs(aAxisX.x);
    world = aPivot + aCorner * vec2(len, h);
  }
  vGeo = vec4(aPivot, dir);
  vGeo2 = vec4(len, h, aAxisX.y, 0.0);
  vParam = ivec4(aParam); vMat = ivec4(aMat); vMeta = ivec4(aMeta);
  vUV = aCorner;
  gl_Position = vec4(pvWorldToClip(world), pvClipZ(aScaleDepth.y), 1.0);
}
`;

/** Fragment stage body. Goes after the 'contract' chunk. */
export const FX_FS = `
// ---- fx: fragment ----
uniform sampler2D uRampTex;
flat in vec4 vGeo;
flat in vec4 vGeo2;
flat in ivec4 vParam;
flat in ivec4 vMat;
flat in ivec4 vMeta;
in vec2 vUV;
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oEmissive;

void fxSolid(int ramp, int level, float em) {
  vec3 c = pvRamp(uRampTex, ramp, clamp(level, 0, PV_BANDS - 1));
  oColor = vec4(c, 1.0);
  oEmissive = vec4(c * em, 1.0);
}
bool fxGlyphBit(int gx, int gy) {
  if (gx < 0 || gx >= ${GLYPH_W} || gy < 0 || gy >= ${GLYPH_H}) return false;
  int bit = gy * ${GLYPH_W} + gx;
  return ((vParam[bit >> 4] >> (bit & 15)) & 1) != 0;
}
void main() {
  vec2 wp = pvWorld(gl_FragCoord.xy);
  ivec2 wpi = pvWorldPx(gl_FragCoord.xy);
  vec2 rel = wp - vGeo.xy;
  vec2 dir = vGeo.zw;
  float lx = dot(rel, dir), ly = dot(rel, vec2(-dir.y, dir.x));
  float len = vGeo2.x, h = vGeo2.y;
  int kind = vMeta.x, ramp = vMat.x, level = vMat.y;
  float em = float(vMat.z) / 255.0;
  float bay = pvBayer4(wpi);
  // A 1 px line: one pixel per step along the major axis.
  float major = max(abs(dir.x), abs(dir.y));

  if (kind == ${K.TRAIL}) {
    float v = vUV.x;
    float age = mix(float(vMat.y), float(vMat.w), vUV.y) / 255.0;
    // Thins from the inner edge as it ages, so the ribbon collapses toward the blade tip's path.
    float cut = age * 0.85;
    if (v < cut) discard;
    float t = (v - cut) / max(1.0 - cut, 1e-3);          // 0 at the inner edge, 1 at the blade tip
    // Orange ribbon, a yellow band inside it and a hot core 30% of the width wide (round-2
    // style 8d). The core cools first, then the yellow; the last quarter of its age is dark orange.
    float c = abs(t - 0.6);
    int lv = 3;
    if (c < 0.24 && age < 0.7) lv = 5;
    if (c < 0.15 && age < 0.45) lv = 7;
    if (age > 0.75) lv = 2;
    if (age > 0.55 && (age - 0.55) / 0.45 > bay) discard;
    fxSolid(ramp, lv, 1.0);
    return;
  }
  if (float(vMat.w) / 255.0 > bay) discard;

  if (kind == ${K.FLAME}) {
    // Flame space: yu = px along the flame from its base, x = px across it. The flame points
    // along dir (up at rest, leaning away from the carrier's motion); len is its height, h its
    // width. Every pixel is evaluated at its centre, so the shape is hard-edged.
    float w = h * 0.5;
    float yu = lx + 0.5, x = ly;
    if (yu < 0.0 || yu >= len + 2.0 || abs(x) >= w + 1.0) discard;
    float frame = floor(uTime.y * ${f1(FX.flameHz)});
    float seed = float(vParam.x) * 7.3;
    // Tongues: the flame's height changes from column to column (about 2.5 px per tongue, so 3
    // to 5 across the head) and the columns re-roll at the flame rate while they drift sideways.
    float tongue = smoothstep(0.25, 0.75, pvValueNoise(vec2(x * 0.7 + seed + frame * 0.23, frame * 0.61 + 3.1)));
    float tongue2 = pvValueNoise(vec2(x * 1.3 - seed - frame * 0.31, frame * 0.37 + 9.7));
    float xe = x / w;
    float hx = len * (0.3 + 0.42 * tongue + 0.28 * tongue2) * (1.0 - 0.4 * xe * xe);
    float yn = yu / max(hx, 1.0);
    float ax = abs(x) / (w * (1.0 - 0.18 * min(yn, 1.0)));
    float n = pvValueNoise(vec2(x * 0.5 + seed, yu * 0.4 - frame * 0.9));
    // G5 shape (noise times a vertical and a horizontal falloff); the horizontal falloff is
    // squared so the base is as wide as the skull, and the noise only breaks up the upper half.
    float v = (${f1(FLAME_BIAS)} + n * ${f1(FLAME_GAIN)} * (0.35 + 0.65 * min(yn, 1.0))) * (1.0 - yn * yn) * (1.0 - ax * ax);
    if (ax >= 1.0 || yn >= 1.0 || v < ${f1(FLAME_T[0])}) {
      // Loose sparks above the tongues: single orange pixels, re-rolled with the flame.
      if (yu > len * 0.45 && yu < len + 2.0 && abs(x) < w * 0.8 && pvRand3(ivec3(wpi - ivec2(floor(vGeo.xy)), int(frame) + vParam.x)) > 0.955) { fxSolid(ramp, 3, 1.0); return; }
      discard;
    }
    fxSolid(ramp, v >= ${f1(FLAME_T[2])} ? 7 : (v >= ${f1(FLAME_T[1])} ? 5 : 3), 1.0);
    return;
  }
  if (kind == ${FX_KIND.GLOW}) {
    float r = length(rel) / max(len, 1.0);
    if (r >= 1.0) discard;
    float i = (1.0 - r) * (1.0 - r) * float(level) / 7.0;
    float q = floor(i * 4.0 + bay) / 4.0;
    if (q <= 0.0) discard;
    oColor = vec4(pvRamp(uRampTex, ramp, 4) * q * 0.55, 0.0);
    oEmissive = vec4(0.0);
    return;
  }
  if (kind == ${FX_KIND.STAR}) {
    float r = length(rel);
    if (r >= len) discard;
    float core = max(1.2, len * 0.24);
    float seg = PV_TAU / float(max(vParam.x, 2));
    float ang = atan(rel.y, rel.x) + float(vParam.y) * (PV_TAU / 65536.0);
    float k = floor(ang / seg + 0.5);
    float da = ang - k * seg;
    float rl = mod(k, 2.0) < 0.5 ? len : len * 0.62;
    bool ray = r < rl && abs(r * sin(da)) < max(0.5, core * 0.75 * (1.0 - r / rl));
    int lv;
    if (r < core) lv = 7; else if (ray) lv = r < rl * 0.55 ? 6 : 5; else discard;
    fxSolid(ramp, lv - (7 - level), 1.0);
    return;
  }
  if (kind == ${K.TELEGRAPH}) {
    float r = length(rel);
    if (abs(r - len) >= 0.75) discard;
    float ang = atan(rel.y, rel.x);
    float a0 = float(vParam.x) * (PV_TAU / 65536.0), a1 = float(vParam.y) * (PV_TAU / 65536.0);
    float t = mod(ang - a0, PV_TAU);
    if (t > mod(a1 - a0, PV_TAU) + 1e-3) discard;
    if (mod(t * len, 6.0) >= 4.0) discard;
    fxSolid(ramp, level, em);
    return;
  }
  if (kind == ${K.BEAM}) {
    if (lx < 0.0 || lx > len) discard;
    float a = abs(ly);
    float hw = max(h, 1.0) * 0.5 * major;
    if (a < hw) { fxSolid(ramp, level, em); return; }
    if (h < 2.0 || a >= hw + major || bay < 0.5) discard;
    oColor = vec4(pvRamp(uRampTex, ramp, 5) * 0.6, 0.0);   // dithered 1 px fringe
    oEmissive = vec4(0.0);
    return;
  }
  if (kind == ${K.PARTICLE} && vMeta.w == 1) {            // streak
    if (lx < 0.0 || lx > len || abs(ly) >= 0.5 * major) discard;
    fxSolid(ramp, lx > len - 1.6 ? level + 2 : level, em);
    return;
  }
  if (kind == ${K.FLOAT_TEXT}) {
    float s = max(vGeo2.z, 1.0);                          // integer scale
    ivec2 g = ivec2(floor(rel / s)) - 1;
    if (fxGlyphBit(g.x, g.y)) { fxSolid(ramp, g.y < 4 ? level + 1 : level, em); return; }
    bool edge = false;
    for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) edge = edge || fxGlyphBit(g.x + dx, g.y + dy);
    if (!edge) discard;
    oColor = vec4(pvRamp(uRampTex, 0, 0), 1.0);           // outline: the void colour
    oEmissive = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  // rect: PARTICLE dot, DECAL, GLITCH
  if (lx < 0.0 || lx >= len || ly < 0.0 || ly >= h) discard;
  fxSolid(ramp, level, em);
}
`;

/** Rain: full-screen, additive. Goes after the 'contract' chunk. */
export const FX_RAIN_FS = `
// ---- fx: rain (G5) ----
uniform vec4 uRain;        // amount 0..1, tan(angle from vertical), seconds, splash rate
uniform vec4 uRainCol;     // column count (0 = none), column width px, base brightness, fog-light gain
uniform highp usampler2D uRainColTex;
uniform sampler2D uFogLight;
uniform float uFogOn;
uniform float uRainIce;    // frozen rain 0..1: the drops stop (the clock is held) and turn bright ice blue
in vec2 vUv;
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oEmissive;
float rainTop(float wx) {
  int c = int(floor(wx / uRainCol.y));
  if (c < 0 || c >= int(uRainCol.x)) return 0.0;
  uvec4 t = texelFetch(uRainColTex, ivec2(c, 0), 0);
  return float(t.r + t.g * 256u);
}
void main() {
  vec2 wp = pvWorld(gl_FragCoord.xy);
  float top = rainTop(wp.x);
  float a = 0.0;
  if (wp.y < top) {
    float u = wp.x - wp.y * uRain.y;                      // constant along a streak
    for (int l = 0; l < ${FX.rainLayers}; l++) {
      float fl = float(l);
      float spacing = 13.0 - fl * 3.0;                    // far layer sparse and dim, near layer denser
      float cell = floor(u / spacing);
      int ci = int(cell);
      float speed = mix(${f1(FX.rainSpeedMin)}, ${f1(FX.rainSpeedMax)}, (fl + pvRand3(ivec3(ci, l, 17))) / ${f1(FX.rainLayers)});
      float period = 96.0 + 96.0 * pvRand3(ivec3(ci, l, 29));
      float s = wp.y - speed * uRain.z + period * pvRand3(ivec3(ci, l, 41));
      float cyc = floor(s / period);
      float m = s - cyc * period;
      ivec3 key = ivec3(ci * 4 + l, int(cyc), 53);
      if (pvRand3(key) > uRain.x) continue;
      float off = floor(pvRand3(ivec3(key.xy, 71)) * spacing);
      float slen = mix(${f1(FX.rainLenMin)}, ${f1(FX.rainLenMax)}, pvRand3(ivec3(key.xy, 89)));
      if (floor(u - cell * spacing) == off && m < slen) a = max(a, 0.3 + 0.15 * fl);
    }
  }
  // Splashes: a 1 px dot on the surface for one step, then two pixels up and out for the next.
  float dy = top - wp.y;
  if (top > 0.0 && dy > 0.0 && dy < 2.0 && uRain.w > 0.0) {
    int tq = int(floor(uRain.z * 20.0));
    int xi = int(floor(wp.x));
    float p = uRain.w * uRain.x;
    if (dy < 1.0 && pvRand3(ivec3(xi, tq, 97)) < p) a = max(a, 1.0);
    if (dy > 1.0 && (pvRand3(ivec3(xi - 1, tq - 1, 97)) < p || pvRand3(ivec3(xi + 1, tq - 1, 97)) < p)) a = max(a, 0.8);
  }
  if (a <= 0.0) discard;
  vec3 fog = uFogOn > 0.5 ? texture(uFogLight, gl_FragCoord.xy / PV_LOW).rgb : vec3(0.0);
  vec3 c = fog * uRainCol.w + vec3(0.72, 0.86, 1.0) * uRainCol.z;
  c = mix(c, vec3(0.62, 0.95, 1.0), uRainIce * 0.85);
  oColor = vec4(c * a * (1.0 + uRainIce), 0.0);
  oEmissive = vec4(vec3(0.35, 0.85, 1.0) * a * uRainIce, 0.0);
}
`;

/** Program definitions for createProgramSet: 'fx' (instanced) and 'fxRain' (full-screen). */
export function fxProgramDefs() {
  return [
    { name: FX_PROGRAM, vs: ['contract', FX_VS], fs: ['contract', FX_FS], uniforms: ['uRampTex'], blocks: ['Frame'] },
    { name: FX_RAIN_PROGRAM, vs: [FULLSCREEN_VS], fs: ['contract', FX_RAIN_FS], uniforms: ['uRain', 'uRainCol', 'uRainColTex', 'uFogLight', 'uFogOn', 'uRainIce'], blocks: ['Frame'] },
  ];
}

// ---------------------------------------------------------------------------------------------
// The drawer
// ---------------------------------------------------------------------------------------------

/** Share of the FX region particles may use; the rest is kept for ribbons, beams and text. */
const PARTICLE_BUDGET = 0.8;
const TOP = DEPTH_SORT_RANGE * 0.999;
const RAIN_TAN = Math.tan(FX.rainAngle);

/**
 * @param {{gl: WebGL2RenderingContext}} ctx
 * @param {object} registry gl/resources.js registry
 * @param {{use: (name:string) => {u: object}}} programs a program set that contains fxProgramDefs()
 * @param {object} batcher gl/batch.js batcher
 * @param {{units?: [number, number, number], rainBase?: number, rainSplash?: number}} [opts]
 *        units = texture units for the ramp, rain column and fog-light textures (default 0, 1, 2).
 * @returns {FxDraw}
 */
export function createFxDraw(ctx, registry, programs, batcher, opts) {
  const o = opts || {};
  const units = o.units || [0, 1, 2];
  const colBytes = new Uint8Array(RAIN_COLS_MAX * 4);
  const colTex = registry.textureData('fx.rainCols', RAIN_COLS_MAX, 1, 'RGBA8UI');
  let colVersion = -1, colCount = 0, colGl = null, colRain = null, colHeights = null;
  let rampTex = null, fogTex = null;
  // Doubles that change per frame live in typed arrays: a closure variable holding a double, or
  // a double passed to gl.uniform4f, allocates a heap number each time (round-2 code finding 2).
  //   V = view rectangle in world px (x0, y0, x1, y1), rain amount, hero offset x, y
  //   G = geometry of the record put() writes next: pivot x, y, axis x, y, scale y, depth
  const V = new Float32Array(7), G = new Float32Array(6);
  const V_RAIN = 4, V_OX = 5, V_OY = 6;
  const uRainVec = new Float32Array(4), uRainColVec = new Float32Array(4);
  let rainClock = -1, rainIce = 0;
  /** depthZ(layer, TOP) per contracts.LAYER, so the particle loop calls nothing. */
  const layerZ = new Float32Array(LAYER_COUNT);
  for (let l = 0; l < LAYER_COUNT; l++) layerZ[l] = depthZ(l, TOP);
  const stats = { instances: 0, dropped: 0, particles: 0, overBudget: 0, draws: 0 };
  const particleCap = Math.floor((batcher.regionSize ? batcher.regionSize[BATCH.FX] : BATCH_REGION.fx) * PARTICLE_BUDGET);

  const f32 = batcher.f32, u16 = batcher.u16, u8 = batcher.u8;
  /**
   * Write one FX record. The six floats (pivot x, y, axis x, y, scale y, depth) come from G,
   * which the caller fills first; the arguments are small integers only. Returns the record's
   * byte offset or -1.
   */
  function put(kind, ramp, level, em, fade, sub) {
    const i = batcher.push(BATCH.FX);
    if (i < 0) { stats.dropped++; return -1; }
    f32[(i + INST.PIVOT_X) >> 2] = G[0];
    f32[(i + INST.PIVOT_Y) >> 2] = G[1];
    f32[(i + INST.AXIS_X) >> 2] = G[2];
    f32[(i + INST.AXIS_Y) >> 2] = G[3];
    f32[(i + INST.SCALE_Y) >> 2] = G[4];
    f32[(i + INST.DEPTH) >> 2] = G[5];
    u8[i + INST.RAMP] = ramp;
    u8[i + INST.SHADE] = level < 0 ? 0 : level > 7 ? 7 : level;
    u8[i + INST.EMISSIVE] = em;
    u8[i + INST.FLAGS] = fade < 0 ? 0 : fade > 255 ? 255 : fade;
    u8[i + INST.KIND] = kind;
    u8[i + INST.RESERVED] = sub;
    stats.instances++;
    return i;
  }

  function submitFlashes(fl, which, z) {
    for (let i = 0; i < fl.count; i++) {
      if (fl.kind[i] !== which) continue;
      const x = fl.x[i], y = fl.y[i], r = fl.radius[i];
      if (x + r < V[0] || x - r > V[2] || y + r < V[1] || y - r > V[3]) continue;
      const t = 1 - fl.life[i] / fl.ticks[i];                 // 0 new .. 1 gone
      G[0] = Math.round(x) + 0.5; G[1] = Math.round(y) + 0.5; G[3] = 0; G[4] = 0; G[5] = z;
      if (which === FLASH.GLOW) {
        G[2] = r * (0.7 + 0.3 * t);
        put(FX_KIND.GLOW, fl.ramp[i], Math.round(7 * (1 - t * t)), 0, 0, 0);
      } else {
        // Pops to full size in the first third, then the rays shrink and the level cools.
        G[2] = r * (t < 0.3 ? 0.6 + t * 1.33 : 1 - (t - 0.3) * 0.5);
        const o2 = put(FX_KIND.STAR, fl.ramp[i], t > 0.6 ? 6 : 7, 255, 0, 0);
        if (o2 >= 0) { u16[(o2 + INST.PARAM0) >> 1] = fl.rays[i] || 4; u16[(o2 + INST.PARAM1) >> 1] = (fl.phase[i] * 65535) | 0; }
      }
    }
  }

  function submitParticles(particles) {
    const s = particles.soa;
    let used = 0, i = 0;
    for (; i < s.count && used < particleCap; i++) {
      const x = s.x[i], y = s.y[i];
      if (x < V[0] || x > V[2] || y < V[1] || y > V[3]) continue;
      const fl = s.flags[i], kind = s.kind[i];
      const t = 1 - s.life[i] / s.maxLife[i];
      const resting = (fl & PFLAG.RESTING) !== 0;
      let level = resting ? s.lv1[i] : Math.round(s.lv0[i] + (s.lv1[i] - s.lv0[i]) * t);
      const em = (fl & PFLAG.EMISSIVE) ? (resting ? 60 : 220) : 0;
      G[5] = layerZ[s.layer[i] & 7];
      let fade = 0;
      if (kind === PARTICLE.SMOKE) fade = 70 + t * 170;
      else if (resting) fade = t > 0.6 ? (t - 0.6) * 600 : 0;
      else if (t > 0.75) fade = (t - 0.75) * 700;
      if (kind === PARTICLE.EMBER && ((s.seed[i] + (s.life[i] * 20 | 0)) & 3) === 0) level -= 2;   // flicker
      if ((fl & PFLAG.STREAK) && !resting) {
        const vx = s.vx[i], vy = s.vy[i];
        const sp = Math.sqrt(vx * vx + vy * vy);
        if (sp > 45) {
          let tail = sp * 0.04;
          if (tail > 10) tail = 10; else if (tail < 2) tail = 2;
          const k = tail / sp;
          G[0] = x - vx * k; G[1] = y - vy * k; G[2] = vx * k; G[3] = vy * k; G[4] = 1;
          put(K.PARTICLE, s.ramp[i], level - 2, em, fade, 1);
          used++;
          continue;
        }
      }
      const size = s.size[i] || 1;
      const grow = kind === PARTICLE.SMOKE ? (t > 0.5 ? 1 : 0) : 0;
      G[0] = Math.round(x - size * 0.5); G[1] = Math.round(y - size * 0.5); G[2] = size + grow; G[3] = 0; G[4] = size + grow;
      put(kind === PARTICLE.DEBRIS && resting ? K.DECAL : K.PARTICLE, s.ramp[i], level, em, fade, 0);
      used++;
    }
    stats.particles = used;
    // Particles the budget cut off (on screen or not): they vanish, so count them (round-2 code finding 9).
    stats.overBudget = s.count - i;
    stats.dropped += stats.overBudget;
  }

  function submitTrails(tr) {
    const S4 = tr.samples * 4;
    G[4] = 0; G[5] = layerZ[LAYER.PICKUP];
    for (let i = 0; i < tr.count; i++) {
      const n = tr.n[i], base = i * S4;
      const lin = 1 - tr.life[i] / tr.ticks[i];
      const a = lin * lin;                                 // stays hot for most of its life, then goes fast
      for (let k = 0; k < n - 1; k++) {
        const p = base + k * 4;
        const bx = tr.pts[p], by = tr.pts[p + 1], tx = tr.pts[p + 2], ty = tr.pts[p + 3];
        // Older samples (low k) are further along in age, so the ribbon tapers toward its tail.
        let a0 = a + (1 - k / (n - 1)) * 0.6 * (0.35 + 0.65 * a);
        let a1 = a + (1 - (k + 1) / (n - 1)) * 0.6 * (0.35 + 0.65 * a);
        if (a0 > 1) a0 = 1;
        if (a1 > 1) a1 = 1;
        G[0] = bx; G[1] = by; G[2] = tx - bx; G[3] = ty - by;
        const o2 = put(K.TRAIL, tr.ramp[i], 0, 255, Math.round(a1 * 255), 0);
        if (o2 < 0) return;
        u8[o2 + INST.SHADE] = Math.round(a0 * 255);        // put() clamps SHADE to a ramp level; a trail stores an age there
        u16[(o2 + INST.PARAM0) >> 1] = 32768 + Math.round((tr.pts[p + 4] - bx) * 16);
        u16[(o2 + INST.PARAM1) >> 1] = 32768 + Math.round((tr.pts[p + 5] - by) * 16);
        u16[(o2 + INST.PARAM2) >> 1] = 32768 + Math.round((tr.pts[p + 6] - tx) * 16);
        u16[(o2 + INST.PARAM3) >> 1] = 32768 + Math.round((tr.pts[p + 7] - ty) * 16);
      }
    }
  }

  function submitBeams(b) {
    G[5] = layerZ[LAYER.PICKUP];
    for (let i = 0; i < b.count; i++) {
      const w = b.width[i];
      const t = 1 - b.life[i] / b.ticks[i];
      // Pixel centres, so a horizontal or vertical beam covers whole rows or columns.
      const x0 = Math.floor(b.x0[i]) + 0.5, y0 = Math.floor(b.y0[i]) + (w >= 2 ? 0 : 0.5);
      const x1 = Math.floor(b.x1[i]) + 0.5, y1 = Math.floor(b.y1[i]) + (w >= 2 ? 0 : 0.5);
      G[0] = x0; G[1] = y0; G[2] = x1 - x0; G[3] = y1 - y0;
      if (w >= FX.beamWidth) { G[4] = w; put(K.BEAM, b.ramp[i], t > 0.5 ? 5 : 6, 255, 0, 0); }
      else { G[4] = 1; put(K.BEAM, b.ramp[i], 3, 90, 0, 0); }
    }
  }

  function submitTelegraphs(tg, ramp) {
    const k = 65536 / (Math.PI * 2);
    G[3] = 0; G[4] = 0; G[5] = layerZ[LAYER.PICKUP];
    for (let i = 0; i < tg.count; i++) {
      const t = 1 - tg.life[i] / tg.ticks[i];
      G[0] = Math.round(tg.x[i]) + 0.5; G[1] = Math.round(tg.y[i]) + 0.5; G[2] = tg.radius[i];
      const o2 = put(K.TELEGRAPH, ramp, t > 0.7 ? 6 : 4, 160, 0, 0);
      if (o2 < 0) return;
      const tau = Math.PI * 2;
      u16[(o2 + INST.PARAM0) >> 1] = (((tg.a0[i] % tau) + tau) % tau) * k;
      u16[(o2 + INST.PARAM1) >> 1] = (((tg.a1[i] % tau) + tau) % tau) * k;
    }
  }

  function submitFlames(fm) {
    for (let i = 0; i < fm.count; i++) {
      const k = fm.kind[i];
      const w = FLAME_SIZE[k * 2], h = FLAME_SIZE[k * 2 + 1];
      // Behind the player rig (the top of LAYER.ENEMY), so the skull stays readable under the flame.
      G[5] = layerZ[k === 0 ? LAYER.ENEMY : LAYER.PROP];
      // The hero's flame takes the rig's render offset, so it sits on the skull when the rig is
      // drawn between two ticks (round-2 code finding 1).
      G[0] = Math.round(fm.x[i] + (k === 0 ? V[V_OX] : 0)) + 0.5; G[1] = Math.round(fm.y[i] + (k === 0 ? V[V_OY] : 0)) + 0.5;
      const hl = h * fm.len[i];
      G[2] = fm.dx[i] * hl; G[3] = fm.dy[i] * hl; G[4] = w;
      const o2 = put(K.FLAME, fm.ramp[i], 5, 255, 0, 0);
      if (o2 >= 0) u16[(o2 + INST.PARAM0) >> 1] = i;
    }
  }

  function submitDashes(d) {
    G[3] = 0; G[4] = 1; G[5] = layerZ[LAYER.PICKUP];
    for (let i = 0; i < d.count; i++) {
      const life = d.life[i];
      // Shrinks from the tail as it dies; flickers out in its last ticks.
      const len = life < 3 ? Math.max(2, d.len[i] * life / 3) : d.len[i];
      G[0] = d.x[i]; G[1] = d.y[i]; G[2] = Math.round(len);
      put(K.GLITCH, d.ramp[i], life > FX.glitchLife * 0.5 ? 6 : 5, 200, life < 2 ? 128 : 0, 0);
    }
  }

  function submitFloats(ft, layer) {
    G[5] = layerZ[layer & 7];
    for (let i = 0; i < ft.count; i++) {
      const n = ft.len[i];
      if (n === 0) continue;
      const s = ft.scale[i] || 1;
      const t = 1 - ft.life[i] / ft.ticks[i];
      const rise = FX.floatRise * (1 - (1 - t) * (1 - t));       // ease out
      const wpx = (n * GLYPH_ADVANCE + 1) * s;
      const x = Math.round(ft.x[i] - wpx * 0.5), y = Math.round(ft.y[i] - rise - (GLYPH_H + 2) * s);
      if (x > V[2] || x + wpx < V[0] || y > V[3] || y + (GLYPH_H + 2) * s < V[1]) continue;
      const fade = t > 0.8 ? (t - 0.8) * 1200 : 0;
      // The first two ticks flash a level brighter: the pop of a fresh number.
      const level = t < 0.06 ? 6 : 5;
      for (let c = 0; c < n; c++) {
        const g = ft.glyphs[i * ft.maxLen + c];
        if (g === FONT_CHARS.length - 1) continue;         // space
        G[0] = x + c * GLYPH_ADVANCE * s; G[1] = y; G[2] = (GLYPH_W + 2) * s; G[3] = 0; G[4] = (GLYPH_H + 2) * s;
        const o2 = put(K.FLOAT_TEXT, ft.ramp[i], level, 110, fade, 0);
        if (o2 < 0) return;
        f32[(o2 + INST.AXIS_Y) >> 2] = s;                  // read as vGeo2.z; the rect path ignores the axis direction
        u16[(o2 + INST.PARAM0) >> 1] = GLYPH_BITS[g * 4];
        u16[(o2 + INST.PARAM1) >> 1] = GLYPH_BITS[g * 4 + 1];
        u16[(o2 + INST.PARAM2) >> 1] = GLYPH_BITS[g * 4 + 2];
        u16[(o2 + INST.PARAM3) >> 1] = GLYPH_BITS[g * 4 + 3];
      }
    }
  }

  function syncRain(rain) {
    V[V_RAIN] = rain ? rain.amount : 0;
    rainClock = rain && rain.clock >= 0 ? rain.clock : -1; rainIce = rain ? rain.ice || 0 : 0;   // frozen rain
    // A new vfx object starts its own version count, so the object and the array are compared
    // too: a new room never keeps the old room's columns (round-2 code finding 3).
    if (!rain || rain === colRain && rain.heights === colHeights && rain.version === colVersion && colGl === colTex.obj) return;
    colRain = rain; colHeights = rain.heights; colVersion = rain.version; colGl = colTex.obj;
    const hgt = rain.heights;
    colCount = hgt ? Math.min(hgt.length, RAIN_COLS_MAX) : 0;
    colBytes.fill(0);
    for (let c = 0; c < colCount; c++) { colBytes[c * 4] = hgt[c] & 255; colBytes[c * 4 + 1] = hgt[c] >> 8; }
    colTex.set(colBytes);
  }

  const fxDraw = {
    stats,

    /** Ramp texture (palette.rampTex). Required before the first flush. */
    setRampTexture(tex) { rampTex = tex; },
    /** Lane D's fog-light texture, or null. Rain streaks take 50% of it so they brighten in light cones. */
    setFogLight(tex) { fogTex = tex; },

    /**
     * Push this frame's FX records into the batcher's FX region, back to front. Call between
     * batcher.begin() and batcher.upload(). `vfx` is the object from game/vfx.js createVfx()
     * (it holds the ribbons, beams, text and so on); either argument may be null.
     * (heroOx, heroOy): where the hero rig is drawn this frame minus where the sim has it this
     * tick, in px (0 when the frame shows the current tick). The hero's head flame moves by it.
     */
    submit(view, particles, vfx, heroOx, heroOy) {
      stats.instances = 0; stats.dropped = 0; stats.particles = 0; stats.overBudget = 0;
      V[0] = view.camIntX - PAD_X - 16; V[1] = view.camIntY - PAD_Y - 16;
      V[2] = view.camIntX + INTERNAL_W + PAD_X + 16; V[3] = view.camIntY + INTERNAL_H + PAD_Y + 16;
      V[V_OX] = heroOx || 0; V[V_OY] = heroOy || 0;
      const front = layerZ[LAYER.PICKUP];
      if (vfx) {
        syncRain(vfx.rain);
        submitFlashes(vfx.flashes, FLASH.GLOW, front);
        submitFlames(vfx.flames);
        submitTrails(vfx.trails);
        submitBeams(vfx.beams);
        submitTelegraphs(vfx.telegraphs, vfx.ramps.danger_red);
      } else V[V_RAIN] = 0;
      if (particles) submitParticles(particles);
      if (vfx) {
        submitDashes(vfx.dashes);
        submitFlashes(vfx.flashes, FLASH.STAR, front);
        submitFloats(vfx.floats, vfx.textLayer);
      }
    },

    /**
     * Draw what submit() pushed. Call inside the 'fx' pass with the scene framebuffer bound
     * (G-buffer depth attached), after batcher.upload(). Sets its own blend and depth state and
     * ends with the state the frame graph hands an 'fx' drawer: depth test on (LEQUAL), depth
     * mask off, blend on with (SRC_ALPHA, ONE_MINUS_SRC_ALPHA, ONE, ONE_MINUS_SRC_ALPHA).
     */
    flush(view) { // eslint-disable-line no-unused-vars
      const gl = ctx.gl;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      stats.draws = 0;
      if (V[V_RAIN] > 0 && colCount > 0) {
        gl.disable(gl.DEPTH_TEST);
        const p = programs.use(FX_RAIN_PROGRAM);
        gl.activeTexture(gl.TEXTURE0 + units[1]); gl.bindTexture(gl.TEXTURE_2D, colTex.obj);
        gl.activeTexture(gl.TEXTURE0 + units[2]); gl.bindTexture(gl.TEXTURE_2D, fogTex ? unwrapTexture(fogTex) : null);
        gl.uniform1i(p.u.uRainColTex, units[1]);
        gl.uniform1i(p.u.uFogLight, units[2]);
        gl.uniform1f(p.u.uFogOn, fogTex ? 1 : 0);
        uRainVec[0] = V[V_RAIN]; uRainVec[1] = RAIN_TAN;
        // Frozen rain: the rain keeps its own clock (held while frozen), and the drops turn to bright ice.
        uRainVec[2] = rainClock >= 0 ? (rainClock % RAIN_WRAP_TICKS) / 60 : ((view.tick % RAIN_WRAP_TICKS) + (view.alpha || 0)) / 60;
        gl.uniform1f(p.u.uRainIce, rainIce);
        uRainVec[3] = o.rainSplash === undefined ? 0.03 : o.rainSplash;
        uRainColVec[0] = colCount; uRainColVec[1] = TILE_PX;
        uRainColVec[2] = o.rainBase === undefined ? FX.rainBase : o.rainBase; uRainColVec[3] = FX.rainFogGain;
        gl.uniform4fv(p.u.uRain, uRainVec);
        gl.uniform4fv(p.u.uRainCol, uRainColVec);
        drawFullscreen(ctx);
        stats.draws++;
      }
      if (batcher.count(BATCH.FX) > 0) {
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        const p = programs.use(FX_PROGRAM);
        gl.activeTexture(gl.TEXTURE0 + units[0]); gl.bindTexture(gl.TEXTURE_2D, rampTex ? unwrapTexture(rampTex) : null);
        gl.uniform1i(p.u.uRampTex, units[0]);
        batcher.draw(BATCH.FX, p);
        stats.draws++;
      }
      gl.activeTexture(gl.TEXTURE0);
      // Hand the pass back as the frame graph set it up (round-2 code finding 6).
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    },

    /**
     * CONTRACTS form: submit, upload and draw in one call. `trails` is the vfx object; `decals`
     * is unused (resting particles are the decals). Use submit() + flush() when the frame has
     * one shared batcher.upload().
     */
    draw(view, particles, trails, decals) { // eslint-disable-line no-unused-vars
      fxDraw.submit(view, particles, trails);
      batcher.upload();
      fxDraw.flush(view);
    },
  };
  return fxDraw;
}
