// G-buffer pass (research/rendering.md 2.3): RT0 albedo + emissive, RT1 oct normal + material + id.
// Vertex: position f32x3, normal snorm8x4, color unorm8x4, attr u8x4 (material, bone0, bone1, weight1).
// Instance (24 floats): model matrix (16), id, flags, flash, boneRow, tint rgb, emissive add.
// Rigid-part skinning from the bone texture: 3 RGBA32F texels per bone (rows of a 4x3 matrix).
import { COMMON_GLSL } from './common.glsl.js';
import { DEFAULT_PALETTE } from '../palette.js';

// Ground material pattern (round R2, GFX-ground, research/R2-graphics.md change 2; after pixelcore
// surfaces.md 6 patternOf and light.md 13: the pattern is a function of the surface position, marks are
// 2 px and come in clumps, not speckle). A terrain vertex (object id 1) carries its ramp in its attr
// bytes: y = 1 + index of the dark step, z = mid step, w = light step, all in GROUND_TABLE; attr x bit 5
// is set when the cell's base step is the dark one. The fragment shader picks a step per mark on a
// world grid (1/8 tile wide, 8 texels tall and leaning 1 mark in 7 rows, R2b), so the marks hold still while the
// camera pans by whole texels. Terrain with attr y = 0 keeps its vertex color.
export const GROUND_TABLE = [...DEFAULT_PALETTE, '#2b1d1a', '#8f9a4e'];
// The table is a uniform array (set once by the G-buffer pass): a const array costs its whole
// initialisation in every shader call in SwiftShader.
export const GROUND_RGB = new Float32Array(GROUND_TABLE.flatMap((c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16) / 255)));
const GROUND_GLSL = 'uniform vec3 uGroundCols[' + GROUND_TABLE.length + '];\n';

export const MESH_VS = COMMON_GLSL + `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aNrm;
layout(location = 2) in vec4 aCol;
layout(location = 3) in uvec4 aAttr;
layout(location = 4) in vec4 iM0;
layout(location = 5) in vec4 iM1;
layout(location = 6) in vec4 iM2;
layout(location = 7) in vec4 iM3;
layout(location = 8) in vec4 iA;    // id, flags, flash, boneRow (-1 = none)
layout(location = 9) in vec4 iTint; // rgb multiply, emissive add
uniform highp sampler2D uBones;
uniform mat4 uVP;                   // only with SHADOW (the shadow pass passes its own)
out vec3 vNrm;
out vec3 vWorld;
out vec4 vCol;
out float vFlash;
flat out uvec2 vInfo;               // material byte, id
flat out uint vPat;                 // ground pattern: 0 = none, else (dark + 1) | mid << 8 | light << 16
out vec2 vNoise;                    // clump value (marks) and patch value, from world noise at the vertex
const float GROUND_SEED = 14.0;
// Value noise on a lattice of cell size s (world units).
float clump(vec2 g, float s, float seed) {
  vec2 q = g / s, i = floor(q), f = q - i;
  float a = hash21(i + seed), b = hash21(i + vec2(1.0, 0.0) + seed), c = hash21(i + vec2(0.0, 1.0) + seed), d = hash21(i + vec2(1.0) + seed);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

mat4 bone(int row, int b) {
  vec4 r0 = texelFetch(uBones, ivec2(b * 3, row), 0);
  vec4 r1 = texelFetch(uBones, ivec2(b * 3 + 1, row), 0);
  vec4 r2 = texelFetch(uBones, ivec2(b * 3 + 2, row), 0);
  return transpose(mat4(r0, r1, r2, vec4(0, 0, 0, 1)));
}

void main() {
  vec4 p = vec4(aPos, 1.0);
  vec3 n = aNrm.xyz;
  int row = int(iA.w);
  if (row >= 0) {
    mat4 m = bone(row, int(aAttr.y));
    float w1 = float(aAttr.w) / 255.0;
    if (w1 > 0.0) m = m * (1.0 - w1) + bone(row, int(aAttr.z)) * w1;
    p = m * p;
    n = mat3(m) * n;
  }
  mat4 M = mat4(iM0, iM1, iM2, iM3);
  vec4 w = M * p;
  vWorld = w.xyz;
  vNrm = normalize(mat3(M) * n);
  // Color alpha 255 = plain; lower alpha = emissive with strength 1 - a.
  vCol = vec4(aCol.rgb * iTint.rgb, clamp(1.0 - aCol.a + iTint.a, 0.0, 1.0));
  vFlash = iA.z;
  uint flags = uint(iA.y);
  uint mat = aAttr.x & 31u;
  if ((flags & 1u) != 0u) mat |= 128u; // unit outline
  if ((flags & 2u) != 0u) mat |= 64u;  // no outline
  vInfo = uvec2(mat, uint(iA.x) & 255u);
  vPat = 0u; vNoise = vec2(0.0);
#ifndef SHADOW
  // Ground pattern: the two noise values are found once per vertex (the fragment shader only hashes
  // its mark), which keeps the G-buffer cost low in software GL.
  // Ground blend (2026-12-14): one noise seed for every material, so the clumps and patches run on
  // across a material edge instead of changing at the cell's straight side.
  if (row < 0 && (uint(iA.x) & 255u) == 1u && aAttr.y > 0u) {
    float seed = GROUND_SEED;
    vPat = aAttr.y | (aAttr.z << 8) | (aAttr.w << 16);
    vNoise = vec2(clump(w.xz, 0.5, seed), clump(w.xz, 3.0, seed * 13.0 + 5.0));
  }
#endif
#ifdef SHADOW
  gl_Position = uVP * w;
#else
  gl_Position = pixelClip(w.xyz);
#endif
}`;

export const GBUFFER_FS = COMMON_GLSL + GROUND_GLSL + `
in vec3 vNrm;
in vec3 vWorld;
in vec4 vCol;
in float vFlash;
flat in uvec2 vInfo;
flat in uint vPat;
in vec2 vNoise;
// Ground blend across cell edges (2026-12-14, "too pixel" follow-up; design.md "Ground blend"). The ground
// map holds every terrain cell's ramp (dark + 1, mid, light, material; 0 = no pattern: water, lava, none).
// A ground pixel takes the ramp that wins the bilinear vote of the 4 cell centres round it (marching
// squares on a dual grid: the 0.5 contour of each material's share), at a point moved by smooth value
// noise and by a per-blade jitter. Paths and grass then meet in curves with blade-sized raggedness, not
// in half-tile stairs.
uniform sampler2D uGroundMap;
uniform sampler2D uGroundNoise;  // rg value noise, linear filter, repeat
uniform vec4 uGroundGrid;        // 1 / cell size, cells across, cells down, on (1) or off (0)
layout(location = 0) out vec4 oAlb;
layout(location = 1) out vec4 oNrm;

// Densities: base mid takes light blades (BLADE) and dark marks in clumps (DARK_LO + DARK_C x clump);
// base dark takes mid marks in clumps and fewer light blades.
// In dim light (dusk, night) the dark and mid steps light to one color, so the light blades grow in
// number with the dimness of the key: the grain keeps short runs at every mood, and the day ground stays calm.
const float BLADE = 0.2, BLADE_DIM = 0.1, DARK_LO = 0.38, DARK_C = 0.15, MID_LO = 0.45, MID_C = 0.15, BLADE_D = 0.1, BLADE_D_DIM = 0.1;
const float PATCH = 0.68, PATCH_JIT = 0.12;
// Marks across: 8 a tile (1.75 px at the game zoom, as the R1 grain strips), so the ground keeps its
// short row runs (R1 CR-style 1: mean run at most 3 px). Marks down: MARK_H texels.
// R2b (GFX-ground, R2-STYLE-5): 8-texel blades stacked into vertical streaks (rain, planks; ground
// anisotropy 1.3 to 1.9, A-01 0.98). Blades now lean: the mark column moves by MARK_SLOPE marks a texel
// row, so each blade is a tilted stroke (pixelcore surfaces.md 6, marks with a direction that is not the
// pixel grid). They lean left: a right lean (+0.15) cut the day light pools to 2 shades a ray in
// style.e2e. Anisotropy 1.08 to 1.38. Shorter blades (5 texels, slope 0.2: 0.97 to 1.2) failed the
// ground.e2e steps gate (25.6%), and wider blades (6 a tile) failed the grain run rule in places.e2e.
const float MARKS_X = 8.0, MARK_H = 8.0, MARK_SLOPE = -0.15;
// Ground blend: noise lattice (tiles a noise texel), smooth warp and blade jitter (in cells).
const float BLEND_NOISE = 0.8, BLEND_WARP = 0.5, BLEND_JIT = 0.25, BLEND_SEED = 97.0;
// Step of the ramp (0 dark, 1 mid, 2 light) for the mark at grid cell g. Marks are blades: 1 to 2 px wide and
// 8 px tall, each column of marks shifted by its own offset, so no row of joints lines up. Light blades
// are spread out (short runs along rows at every mood: in dim light the dark and mid steps light to one
// color, the light step does not); dark and mid marks come in clumps.
// One integer hash per mark gives its three random values (cheaper than three hashes in software GL).
vec3 markRand(vec2 g, float seed) {
  uvec2 q = uvec2(ivec2(g) + 32768);
  uint h = q.x * 1597334677u ^ q.y * 3812015801u ^ uint(seed) * 2246822519u;
  h = (h ^ (h >> 15)) * 2246822519u;
  h ^= h >> 13;
  h *= 3266489917u;
  h ^= h >> 16;
  return vec3(float(h & 1023u), float((h >> 10) & 1023u), float((h >> 20) & 1023u)) / 1023.0;
}
uvec4 groundKey(ivec2 i, uvec4 own) {
  uvec4 k = uvec4(texelFetch(uGroundMap, i, 0) * 255.0 + 0.5);
  return k.r == 0u ? own : k;
}
// Ramp of the ground pixel at world xz (in the ground map's cells), from the 4 cell centres round it.
uvec4 groundBlend(vec2 q, uvec4 own) {
  ivec2 lim = ivec2(uGroundGrid.yz) - 1;
  vec2 c = q - 0.5, i = floor(c), f = c - i;
  ivec2 i0 = clamp(ivec2(i), ivec2(0), lim), i1 = clamp(ivec2(i) + 1, ivec2(0), lim);
  uvec4 a = groundKey(i0, own), b = groundKey(ivec2(i1.x, i0.y), own), d = groundKey(ivec2(i0.x, i1.y), own), e = groundKey(i1, own);
  if (a == b && a == d && a == e) return a;
  float wa = (1.0 - f.x) * (1.0 - f.y), wb = f.x * (1.0 - f.y), wd = (1.0 - f.x) * f.y, we = f.x * f.y;
  float sa = wa + (b == a ? wb : 0.0) + (d == a ? wd : 0.0) + (e == a ? we : 0.0);
  float sb = wb + (a == b ? wa : 0.0) + (d == b ? wd : 0.0) + (e == b ? we : 0.0);
  float sd = wd + (a == d ? wa : 0.0) + (b == d ? wb : 0.0) + (e == d ? we : 0.0);
  float se = we + (a == e ? wa : 0.0) + (b == e ? wb : 0.0) + (d == e ? wd : 0.0);
  uvec4 k = a; float s = sa;
  if (sb > s) { k = b; s = sb; }
  if (sd > s) { k = d; s = sd; }
  if (se > s) { k = e; }
  return k;
}
int groundStep(vec3 rnd, int base, float c) {
  float dim = clamp((1.0 - uSunDir.w) / 0.4, 0.0, 1.0);
  float r = rnd.x, t = rnd.y;
  if (base == 1) {
    if (t < BLADE + BLADE_DIM * dim) return 2;
    return r < DARK_LO + DARK_C * c ? 0 : 1;
  }
  if (t < BLADE_D + BLADE_D_DIM * dim) return 2;
  return r < MID_LO + MID_C * c ? 1 : 0;
}
// Texel-rate detail (graphics round 3, track W, 2026-12-14; fix round after the critic; design.md "Ground detail
// at the texel rate"). At the 'high' pixel size (uPix.z) a second layer is drawn over the blade marks at one
// texel, on the world-anchored texel grid (anchored(): the camera pans by whole texels, so it holds still, as
// the Bayer dither). The first try moved single texels one step (7% of the ground) and read as speckle, so the
// layer now draws small whole shapes, every texel of them with a same-colour 4-neighbour (no lone pixels):
// green ground: tufts (2 or 3 blades a step lighter over a foot a step darker), in clumps (vNoise.x);
// earth (brown or grey soft ground): pebbles (a lit top over a shaded foot); paving: cracks (a stepped dark line) and pebbles.
// A shape takes its steps from the mark under its foot (markStep at the anchor texel, found through the
// screen derivatives of the world position), so it is one shape in one ramp, not cut by the marks. Shapes on
// a light mark are left out, pebbles keep their shaded foot there (a curved shadow under a top of the light step). Colours stay the place's own
// 3-step ramp. After t3ssel8r's 3D pixel-art grass (world-anchored blades on a texel grid), captainproton42's
// pixel grass demo (each texel decides from a hash of its cell) and Saint11's / Pixel Logic's grass tufts and
// texture clusters (shapes of 2 or more texels, a lit tip over a shaded foot, no lone pixels).
// Shapes are 5 x 4 bit masks, bit (y * 5 + x), y up: L lighter, D darker.
//   tuft A      tuft B      pebble A    pebble B    crack (D only)
//   ..L..       ...L.       .....       .....       .....
//   L.L.L       .L.L.       .....       .LL..       .....
//   L.L.L       .L.L.       LL...       LL.D.       ..DDD
//   .DDD.       .DDDD       DDD..       .DDD.       DDD..
const int TUFT_L0 = 0x256a0, TUFT_D0 = 0xe, TUFT_L1 = 0x42940, TUFT_D1 = 0x1e;
const int PEB_L0 = 0x60, PEB_D0 = 0x7, PEB_L1 = 0x1860, PEB_D1 = 0x10e;
const int CRACK_D = 0x387;
const float TUFT_LO = 0.35, TUFT_C = 0.5, PEBBLE_LO = 0.2, PEBBLE_C = 0.3, CRACK = 0.2, PAVE_PEBBLE = 0.14;
int markStep(vec3 w, float seed) {
  float tw = uCamFwd.w, zt = w.z * uDepth.z / tw, gx = floor(w.x * MARKS_X + zt * MARK_SLOPE);
  vec2 g = vec2(gx, floor((zt + MARK_H * hash21(vec2(gx, 91.0))) / MARK_H));
  vec3 rnd = markRand(g, seed);
  float pn = vNoise.y + (rnd.z - 0.5) * PATCH_JIT;
  return groundStep(rnd, pn < PATCH ? 1 : 0, vNoise.x);
}
int groundDetail(int s, uint m, vec3 mid, float seed, vec3 dwx, vec3 dwy) {
  // Paving (stone, brick, glass) takes cracks and pebbles; other soft ground takes tufts where its ramp is
  // green (grass is 'ground' or 'foliage' or 'moss' by place) and pebbles where it is earth.
  bool paved = m == 0u || m == 1u || m == 8u, green = mid.g > mid.r && mid.g >= mid.b;
  int kind = paved ? 2 : m == 3u || m == 7u ? -1 : green ? 0 : 1;
  if (kind < 0) return s;
  ivec2 a = anchored(ivec2(gl_FragCoord.xy));
  ivec2 cs = kind == 0 ? ivec2(7, 6) : ivec2(8, 6);
  ivec2 c = ivec2(floor(vec2(a) / vec2(cs))), o = a - c * cs;
  vec3 r = markRand(vec2(c), 211.0 + float(kind) * 6.0);
  int k = int(r.z * 1023.0);
  int lm = 0, dm = 0;
  if (kind == 0) {
    if (r.x >= TUFT_LO + TUFT_C * vNoise.x) return s;
    bool v = (k & 1) == 0; lm = v ? TUFT_L0 : TUFT_L1; dm = v ? TUFT_D0 : TUFT_D1;
  } else if (kind == 1) {
    if (r.x >= PEBBLE_LO + PEBBLE_C * vNoise.x) return s;
    bool v = (k & 1) == 0; lm = v ? PEB_L0 : PEB_L1; dm = v ? PEB_D0 : PEB_D1;
  } else {
    if (r.x < CRACK) { dm = CRACK_D; }
    else if (r.x < CRACK + PAVE_PEBBLE) { lm = PEB_L0; dm = PEB_D0; }
    else return s;
  }
  ivec2 t = o - ivec2((k >> 1) % (cs.x - 4), (k >> 4) % (cs.y - 3));
  if (t.x < 0 || t.y < 0 || t.x > 4 || t.y > 3) return s;
  int bit = 1 << (t.y * 5 + t.x);
  bool light = (lm & bit) != 0, dark = (dm & bit) != 0;
  if (!light && !dark) return s;
  // Steps from the mark under the shape's foot (texel (2, 0) of the shape).
  vec2 d = vec2(2 - t.x, -t.y);
  int sb = markStep(vWorld + dwx * d.x + dwy * d.y, seed);
  // On a light mark a tuft would show only its foot (a dash of speckle): left out. A pebble keeps its shaded
  // foot there, a small curved shadow under a lit top of the ground's own colour.
  if (sb == 2 && kind == 0) return s;
  return light ? min(sb + 1, 2) : max(sb - 1, 0);
}

void main() {
  vec3 n = normalize(gl_FrontFacing ? vNrm : -vNrm);
  vec3 col = vCol.rgb;
  uint mOut = vInfo.x;
  // Screen derivatives of the world position (texel to world), outside any branch (track W detail layer).
  vec3 dwx = dFdx(vWorld), dwy = dFdy(vWorld);
  if (vPat != 0u) {
    float tw = uCamFwd.w, zt = vWorld.z * uDepth.z / tw, gx = floor(vWorld.x * MARKS_X + zt * MARK_SLOPE);
    vec2 g = vec2(gx, floor((zt + MARK_H * hash21(vec2(gx, 91.0))) / MARK_H));
    // Soft patches (dark base) from value noise on a 3-tile lattice in world space, broken along the
    // mark grid, so a patch edge is a ragged line of marks, not a half-tile staircase of cells.
    uint pat = vPat, matb = vInfo.x;
    float seed = float(matb & 31u);
    // Ground blend: not on emissive ground (lava keeps its own cells) nor off the ground map (the apron).
    vec2 q = vWorld.xz * uGroundGrid.x;
    if (uGroundGrid.w > 0.5 && vCol.a < 0.01 && q.x >= 0.0 && q.y >= 0.0 && q.x < uGroundGrid.y && q.y < uGroundGrid.z) {
      vec2 warp = (texture(uGroundNoise, vWorld.xz / (BLEND_NOISE * 64.0)).rg - 0.5) * 2.0 * BLEND_WARP;
      warp += (markRand(g, BLEND_SEED).xy - 0.5) * 2.0 * BLEND_JIT;
      uvec4 own = uvec4(pat & 255u, (pat >> 8) & 255u, pat >> 16, matb & 31u);
      uvec4 k = groundBlend(q + warp, own);
      pat = k.r | (k.g << 8) | (k.b << 16);
      matb = (matb & ~31u) | (k.a & 31u);
      seed = float(k.a & 31u);
    }
    vec3 rnd = markRand(g, seed);
    float pn = vNoise.y + (rnd.z - 0.5) * PATCH_JIT;
    int s = groundStep(rnd, pn < PATCH ? 1 : 0, vNoise.x);
    if (uPix.z > 0.5) s = groundDetail(s, matb & 31u, uGroundCols[int((pat >> 8) & 255u)], seed, dwx, dwy);
    col = uGroundCols[s == 0 ? int(pat & 255u) - 1 : s == 1 ? int((pat >> 8) & 255u) : int(pat >> 16)];
    mOut = matb;
  }
  oAlb = vec4(mix(col, vec3(1.0), vFlash), vCol.a);
  oNrm = vec4(octEncode(n), float(mOut) / 255.0, float(vInfo.y) / 255.0);
}`;

export const DEPTH_FS = `
void main() {}`;
