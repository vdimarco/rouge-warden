// contract.glsl.js: the shared GLSL contract. Director-owned (lane TD). Read-only for other lanes.
// G-buffer pack/unpack, integer hash, value noise, bayer4, normal quantize, ramp lookup,
// coordinate and depth helpers, and the two uniform blocks. GLSL ES 3.00.
//
// How to use it:
//   - `registerContractChunks(defineChunk)` registers every piece under the names in CHUNK_NAMES.
//     The chunk named 'contract' is all of them in dependency order and is what most shaders include.
//   - A shader source is GLSL_VERSION + GLSL_PRECISION + chunks + its own code. `#version 300 es`
//     must be the first bytes of the final source.
//   - Shaders that write the G-buffer also include 'gbufferOut' (fragment stage only).
//
// Coordinate rule for every low-res target (576x352): texel (x, y) holds world pixel
// origin + (x, y), where origin = camInt - PAD. World y is down, so row 0 of a low-res
// texture is the TOP of the padded view. Nothing is flipped until the present pass, which
// flips once when it samples `scene` to the backbuffer. readPixels on a low-res target
// therefore returns rows top first.

import { INTERNAL_W, INTERNAL_H, LOW_W, LOW_H, PAD_X, PAD_Y, TILE, HEIGHT_SCALE, LIGHT_BANDS, RENDER } from '../../config.js';
import { GFLAG, GBUF, UBO, DEPTH_CLIP_SCALE, BAYER4, LAYER } from '../../contracts.js';

/** Format a number as a GLSL float literal. */
function f(n) { return Number.isInteger(n) ? n.toFixed(1) : String(n); }

export const GLSL_VERSION = '#version 300 es\n';

/** Precision for every type we use. `sampler2D` has a default; the others must be declared. */
export const GLSL_PRECISION = `precision highp float;
precision highp int;
precision highp sampler2D;
precision highp usampler2D;
precision highp isampler2D;
precision highp sampler3D;
precision highp sampler2DArray;
`;

/** Constants mirrored from config.js and contracts.js. */
export const constants = `
// ---- contract: constants ----
const float PV_PI = 3.14159265358979;
const float PV_TAU = 6.28318530717959;
const vec2  PV_INTERNAL = vec2(${f(INTERNAL_W)}, ${f(INTERNAL_H)});
const vec2  PV_LOW = vec2(${f(LOW_W)}, ${f(LOW_H)});
const vec2  PV_PAD = vec2(${f(PAD_X)}, ${f(PAD_Y)});
const float PV_TILE = ${f(TILE)};
const float PV_HEIGHT_SCALE = ${f(HEIGHT_SCALE)};
const int   PV_BANDS = ${LIGHT_BANDS};
const float PV_EMISSIVE_MAX = ${f(GBUF.EMISSIVE_MAX)};
const float PV_ENTITY_LIGHT_FLOOR = ${f(RENDER.entityLightFloor)};
const int GF_OCCLUDER = ${GFLAG.OCCLUDER};
const int GF_RECV_SHADOW = ${GFLAG.RECV_SHADOW};
const int GF_WET = ${GFLAG.WET};
const int GF_UNLIT = ${GFLAG.UNLIT};
const int GF_OUTLINE = ${GFLAG.OUTLINE};
const int GF_RIM = ${GFLAG.RIM};
const int LAYER_WALL_BACK = ${LAYER.WALL_BACK};
const int LAYER_DECOR_BACK = ${LAYER.DECOR_BACK};
const int LAYER_TERRAIN = ${LAYER.TERRAIN};
const int LAYER_PROP = ${LAYER.PROP};
const int LAYER_ENEMY = ${LAYER.ENEMY};
const int LAYER_PLAYER = ${LAYER.PLAYER};
const int LAYER_PICKUP = ${LAYER.PICKUP};
const int LAYER_DECOR_FRONT = ${LAYER.DECOR_FRONT};
`;

/** The two std140 uniform blocks. vec4 members only. Slot order is contracts.UBO. */
export const ubo = `
// ---- contract: uniform blocks ----
layout(std140) uniform ${UBO.FRAME.name} {
  vec4 uView;     // camIntX, camIntY, camFracX, camFracY
  vec4 uOrigin;   // low-res origin world px x, y (camInt - PAD), 1 / LOW_W, 1 / LOW_H
  vec4 uSize;     // INTERNAL_W, INTERNAL_H, LOW_W, LOW_H
  vec4 uPad;      // PAD_X, PAD_Y, zoom, TILE
  vec4 uTime;     // tick, seconds, render alpha, frame index
  vec4 uBack;     // backW, backH, present scale, visible light count
  vec4 uQuality;  // shadow steps, shadow taps, GI tier (0 flood, 1 cascades), bloom mips
  vec4 uDebug;    // debug view id, 3 spare
};
layout(std140) uniform ${UBO.BIOME.name} {
  vec4 uAmbient;     // rgb ambient light, a ambient floor
  vec4 uVoid;        // rgb void colour, a outline mix toward void
  vec4 uFogColor;    // rgb fog colour, a density
  vec4 uFogParams;   // height falloff, noise scale, scroll x, scroll y
  vec4 uHazeTop;     // rgb sky haze top, a bloom strength
  vec4 uHazeBottom;  // rgb sky haze bottom, a bloom threshold
  vec4 uTint;        // rgb grade tint, a tint amount
  vec4 uWeather;     // rain amount, rain angle, wetness, wind x
};
`;

/** World <-> low-res target <-> clip space, and depth. Needs 'ubo'. */
export const space = `
// ---- contract: coordinates and depth ----
// These take gl_FragCoord.xy as an argument so the chunk also compiles in the vertex stage.
// World pixel under a fragment of a low-res target (integer, y down): pvWorldPx(gl_FragCoord.xy).
ivec2 pvWorldPx(vec2 fragCoord) { return ivec2(floor(fragCoord)) + ivec2(uOrigin.xy); }
// World pixel centre under a fragment (x.5, y.5): pvWorld(gl_FragCoord.xy).
vec2 pvWorld(vec2 fragCoord) { return floor(fragCoord) + 0.5 + uOrigin.xy; }
// World px -> low-res texel coordinate (continuous; texel centre is +0.5).
vec2 pvWorldToLow(vec2 worldPx) { return worldPx - uOrigin.xy; }
// World px -> low-res uv in 0..1.
vec2 pvWorldToUv(vec2 worldPx) { return (worldPx - uOrigin.xy) * uOrigin.zw; }
// World px -> clip xy for a low-res target. No y flip: row 0 is the top of the view.
vec2 pvWorldToClip(vec2 worldPx) { return (worldPx - uOrigin.xy) * uOrigin.zw * 2.0 - 1.0; }
// Low-res texel of the first visible view pixel is PV_PAD; the view is PV_INTERNAL wide.
bool pvInView(vec2 lowPx) { return all(greaterThanEqual(lowPx, PV_PAD)) && all(lessThan(lowPx, PV_PAD + PV_INTERNAL)); }
// Instance depth z = layer / 64 + sortKey (larger = nearer) -> clip z. Depth test is LEQUAL.
float pvClipZ(float z) { return 1.0 - ${f(DEPTH_CLIP_SCALE)} * z; }
float pvLayerZ(int layer, float sortKey) { return float(layer) * (1.0 / 64.0) + sortKey; }
`;

/** Integer hash. Bit-identical to contracts.js hashU32 / hash2i / hash3i / hashToFloat. */
export const hash = `
// ---- contract: integer hash ----
uint pvHashU(uint x) {
  x ^= x >> 16; x *= 0x7feb352du;
  x ^= x >> 15; x *= 0x846ca68bu;
  x ^= x >> 16;
  return x;
}
uint pvHash2(ivec2 p) { return pvHashU(uint(p.x) ^ pvHashU(uint(p.y) + 0x9e3779b9u)); }
uint pvHash3(ivec3 p) { return pvHashU(uint(p.x) ^ pvHashU((uint(p.y) ^ pvHashU(uint(p.z) + 0x9e3779b9u)) + 0x85ebca6bu)); }
// u32 -> [0, 1) from the top 24 bits (exact in a 32-bit float).
float pvHash01(uint h) { return float(h >> 8) * (1.0 / 16777216.0); }
float pvRand2(ivec2 p) { return pvHash01(pvHash2(p)); }
float pvRand3(ivec3 p) { return pvHash01(pvHash3(p)); }
// Two independent values from one cell.
vec2 pvRand2x2(ivec2 p) { uint h = pvHash2(p); return vec2(pvHash01(h), pvHash01(pvHashU(h ^ 0x68bc21ebu))); }
`;

/** Value noise on the integer lattice, world-anchored. Needs 'hash'. */
export const noise = `
// ---- contract: value noise ----
// 2D value noise in [0, 1). p is in lattice units (divide world px by the cell size first).
float pvValueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 t = p - i;
  ivec2 c = ivec2(i);
  vec2 u = t * t * (3.0 - 2.0 * t);
  float a = pvRand2(c);
  float b = pvRand2(c + ivec2(1, 0));
  float d = pvRand2(c + ivec2(0, 1));
  float e = pvRand2(c + ivec2(1, 1));
  return mix(mix(a, b, u.x), mix(d, e, u.x), u.y);
}
// Same, with an integer third coordinate (time step or layer) and no blending across it.
float pvValueNoise3(vec2 p, int z) {
  vec2 i = floor(p);
  vec2 t = p - i;
  ivec2 c = ivec2(i);
  vec2 u = t * t * (3.0 - 2.0 * t);
  float a = pvRand3(ivec3(c, z));
  float b = pvRand3(ivec3(c + ivec2(1, 0), z));
  float d = pvRand3(ivec3(c + ivec2(0, 1), z));
  float e = pvRand3(ivec3(c + ivec2(1, 1), z));
  return mix(mix(a, b, u.x), mix(d, e, u.x), u.y);
}
// Two octaves, in [0, 1). The fog density function of section 1.4 item 6.
float pvValueNoise2Oct(vec2 p) {
  return pvValueNoise(p) * 0.6667 + pvValueNoise(p * 2.0 + vec2(17.0, 31.0)) * 0.3333;
}
`;

/** Ordered dither. Bit-identical to contracts.js bayer4. */
export const bayer = `
// ---- contract: bayer4 ----
const float PV_BAYER4[16] = float[16](${BAYER4.map((v) => f(v)).join(', ')});
// Threshold in (0, 1) for a WORLD pixel (never a screen pixel), so dither does not swim.
float pvBayer4(ivec2 worldPx) {
  return (PV_BAYER4[((worldPx.y & 3) << 2) | (worldPx.x & 3)] + 0.5) * (1.0 / 16.0);
}
`;

/** Normal quantization: 16 azimuth x 4 elevation rings plus a facing cap. Same as contracts.js quantizeNormal. */
export const normal = `
// ---- contract: normals ----
// n: x right, y up, z toward the viewer. Returns a unit vector from a fixed set of 65.
// Robust by construction (round-1 fix), so every G-buffer writer may pass a raw shape normal:
//   - a zero-length vector, and a vector with no xy part, give the facing cap (0, 0, 1);
//     GLSL ES leaves normalize(vec3(0)) and atan(0, 0) to the driver;
//   - |n.y| < 1e-5 is read as +1e-5: an axis-aligned edge has n.y = +0 or -0, and atan(-0, x < 0)
//     lands in the +x azimuth bin on SwiftShader, which mirrored the normal of left-facing edges.
vec3 pvQuantizeNormal(vec3 n) {
  if (!(dot(n, n) > 1e-12)) return vec3(0.0, 0.0, 1.0);
  n = normalize(n);
  float r = length(n.xy);
  if (r < 1e-6) return vec3(0.0, 0.0, 1.0);
  float el = atan(max(n.z, 0.0), r);
  float ei = floor(el * (8.0 / PV_PI) + 0.5);          // 0..4, 22.5 degree steps
  if (ei >= 4.0) return vec3(0.0, 0.0, 1.0);
  float ay = abs(n.y) < 1e-5 ? 1e-5 : n.y;
  float a = floor(atan(ay, n.x) * (8.0 / PV_PI) + 0.5) * (PV_PI / 8.0);
  float e = ei * (PV_PI / 8.0);
  // normalize: some GPUs (SwiftShader) have sin/cos errors near 1e-4.
  return normalize(vec3(cos(a) * cos(e), sin(a) * cos(e), sin(e)));
}
// The bevel rule of section 1.5. d = signed distance (negative inside), g = unit gradient of d
// in world space with y DOWN, w = bevel width px. Returns xyz = normal (y up), w = height above base px.
vec4 pvBevel(float d, vec2 g, float w) {
  float s = clamp(1.0 + d / max(w, 1e-4), 0.0, 1.0);
  float c = sqrt(max(1.0 - s * s, 0.0));
  return vec4(g.x * s, -g.y * s, c, w * c);
}
`;

/** G-buffer pack and unpack. Needs 'constants' and 'normal'. */
export const gbuffer = `
// ---- contract: G-buffer ----
// g0 material: r ramp id, g base shade + 128, b dither, a packed entity id (0 = terrain)
// g1 shape:    r n.x * 0.5 + 0.5, g n.y * 0.5 + 0.5, b height / HEIGHT_SCALE, a GFLAG bits
// g2 emissive: rgb colour, a strength / PV_EMISSIVE_MAX
vec4 pvPackG0(int ramp, int shade, float dither, int entityId) {
  return vec4(float(ramp), float(clamp(shade + ${GBUF.SHADE_BIAS}, 0, 255)), floor(clamp(dither, 0.0, 1.0) * 255.0 + 0.5), float(entityId)) * (1.0 / 255.0);
}
// n is quantized here, so callers pass the raw shape normal. heightPx is clamped to 0..HEIGHT_SCALE.
vec4 pvPackG1(vec3 n, float heightPx, int flags) {
  vec3 q = pvQuantizeNormal(n);
  return vec4(q.xy * 0.5 + 0.5, clamp(heightPx / PV_HEIGHT_SCALE, 0.0, 1.0), float(flags) * (1.0 / 255.0));
}
vec4 pvPackG2(vec3 emissive, float strength) {
  return vec4(clamp(emissive, 0.0, 1.0), clamp(strength / PV_EMISSIVE_MAX, 0.0, 1.0));
}
vec4 pvNoEmissive() { return vec4(0.0); }

int   pvRampId(vec4 g0)   { return int(g0.r * 255.0 + 0.5); }
int   pvShade(vec4 g0)    { return int(g0.g * 255.0 + 0.5) - ${GBUF.SHADE_BIAS}; }
float pvDither(vec4 g0)   { return g0.b; }
int   pvEntityId(vec4 g0) { return int(g0.a * 255.0 + 0.5); }
vec3  pvNormal(vec4 g1) {
  vec2 xy = g1.rg * 2.0 - 1.0;
  return vec3(xy, sqrt(max(1.0 - dot(xy, xy), 0.0)));
}
float pvHeightPx(vec4 g1) { return g1.b * PV_HEIGHT_SCALE; }
int   pvFlags(vec4 g1)    { return int(g1.a * 255.0 + 0.5); }
bool  pvHasFlag(vec4 g1, int bit) { return (pvFlags(g1) & bit) != 0; }
vec3  pvEmissive(vec4 g2) { return g2.rgb * (g2.a * PV_EMISSIVE_MAX); }
// g0.a for an entity id: 1 + (id % 255); any negative id gives 0, the terrain id (% with a
// negative operand is left to the driver in GLSL ES 3.00). Same as contracts.js packEntityId.
int   pvPackEntityId(int entityId) { return entityId < 0 ? 0 : 1 + (entityId % 255); }
`;

/** Fragment outputs for G-buffer writers. Fragment stage only. */
export const gbufferOut = `
// ---- contract: G-buffer outputs ----
layout(location = 0) out vec4 oG0;
layout(location = 1) out vec4 oG1;
layout(location = 2) out vec4 oG2;
`;

/** Ramp lookup and the single light quantizer. Needs 'constants' and 'bayer'. */
export const ramp = `
// ---- contract: ramps ----
// Ramp texture: 8 x 256 RGBA8, NEAREST. x = level (0 dark .. 7 light), y = ramp id.
vec3 pvRamp(sampler2D rampTex, int rampId, int level) {
  return texelFetch(rampTex, ivec2(clamp(level, 0, PV_BANDS - 1), rampId), 0).rgb;
}
// Reinhard-compress accumulated light (scalar luminance, linear, unbounded) to 0..1.
float pvCompress(float l) { return l / (1.0 + l); }
// Section 1.4 item 7. light = direct + gi * ao + ambientFloor, as luminance.
// dither is g0.b (0..1), shade is the signed base shade in levels.
int pvLightLevel(float light, ivec2 worldPx, float dither, int shade) {
  float m = pvCompress(max(light, 0.0));
  float v = m * float(PV_BANDS - 1) + (pvBayer4(worldPx) - 0.5) * dither + float(shade) + 0.5;
  return int(clamp(floor(v), 0.0, float(PV_BANDS - 1)));
}
// Entities never light below ENTITY_LIGHT_FLOOR of their ramp (section 1.4 item 10).
int pvEntityFloor(int level) { return max(level, int(ceil(PV_ENTITY_LIGHT_FLOOR * float(PV_BANDS - 1) - 0.5))); }
float pvLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

/** 16-bit values in two 8-bit channels, for the no-float path (JFA, SDF, shadow atlas). */
export const pack16 = `
// ---- contract: 16-bit packing ----
// v in [0, 1) -> two bytes, high then low.
vec2 pvPack16(float v) {
  float s = floor(clamp(v, 0.0, 0.9999847) * 65536.0);
  float hi = floor(s / 256.0);
  return vec2(hi, s - hi * 256.0) * (1.0 / 255.0);
}
float pvUnpack16(vec2 b) {
  return (floor(b.x * 255.0 + 0.5) * 256.0 + floor(b.y * 255.0 + 0.5)) * (1.0 / 65536.0);
}
// Signed distance in px, range -512..512, to and from [0, 1).
float pvEncodeDist(float d) { return clamp(d * (1.0 / 1024.0) + 0.5, 0.0, 0.9999847); }
float pvDecodeDist(float v) { return (v - 0.5) * 1024.0; }
`;

/** Chunk names in dependency order. 'gbufferOut' is separate because only G-buffer writers want it. */
export const CHUNK_NAMES = Object.freeze(['constants', 'ubo', 'space', 'hash', 'noise', 'bayer', 'normal', 'gbuffer', 'ramp', 'pack16']);

/** Pieces that do not reference the uniform blocks; safe in a shader that declares neither. */
export const PURE_CHUNK_NAMES = Object.freeze(['constants', 'hash', 'noise', 'bayer', 'normal', 'gbuffer', 'ramp', 'pack16']);

const pieces = { constants, ubo, space, hash, noise, bayer, normal, gbuffer, ramp, pack16, gbufferOut };

/** Everything except the outputs, in order. This is the chunk named 'contract'. */
export const contract = CHUNK_NAMES.map((n) => pieces[n]).join('');

/** Everything that needs no uniform block. This is the chunk named 'contractPure'. */
export const contractPure = PURE_CHUNK_NAMES.map((n) => pieces[n]).join('');

/**
 * Register every piece with gl/shaders.js: `registerContractChunks(defineChunk)`.
 * Registers 'contract', 'contractPure', 'gbufferOut' and each piece as 'contract.<name>'.
 * @param {(name: string, source: string) => void} defineChunk
 */
export function registerContractChunks(defineChunk) {
  defineChunk('contract', contract);
  defineChunk('contractPure', contractPure);
  defineChunk('gbufferOut', gbufferOut);
  for (const n of CHUNK_NAMES) defineChunk('contract.' + n, pieces[n]);
}

export default contract;
