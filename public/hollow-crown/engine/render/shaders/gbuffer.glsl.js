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
  if (row < 0 && (uint(iA.x) & 255u) == 1u && aAttr.y > 0u) {
    float seed = float(aAttr.x & 31u);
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

void main() {
  vec3 n = normalize(gl_FrontFacing ? vNrm : -vNrm);
  vec3 col = vCol.rgb;
  if (vPat != 0u) {
    float tw = uCamFwd.w, zt = vWorld.z * uDepth.z / tw, gx = floor(vWorld.x * MARKS_X + zt * MARK_SLOPE);
    vec2 g = vec2(gx, floor((zt + MARK_H * hash21(vec2(gx, 91.0))) / MARK_H));
    // Soft patches (dark base) from value noise on a 3-tile lattice in world space, broken along the
    // mark grid, so a patch edge is a ragged line of marks, not a half-tile staircase of cells.
    float seed = float(vInfo.x & 31u);
    vec3 rnd = markRand(g, seed);
    float pn = vNoise.y + (rnd.z - 0.5) * PATCH_JIT;
    int s = groundStep(rnd, pn < PATCH ? 1 : 0, vNoise.x);
    col = uGroundCols[s == 0 ? int(vPat & 255u) - 1 : s == 1 ? int((vPat >> 8) & 255u) : int(vPat >> 16)];
  }
  oAlb = vec4(mix(col, vec3(1.0), vFlash), vCol.a);
  oNrm = vec4(octEncode(n), float(vInfo.x) / 255.0, float(vInfo.y) / 255.0);
}`;

export const DEPTH_FS = `
void main() {}`;
