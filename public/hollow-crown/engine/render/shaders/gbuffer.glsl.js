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
// one: the 4 cell centres round q hold one ramp, cell: their lower corner (then any point with that corner
// has the same ramp).
uvec4 groundBlend(vec2 q, uvec4 own, out bool one, out vec2 cell) {
  ivec2 lim = ivec2(uGroundGrid.yz) - 1;
  vec2 c = q - 0.5, i = floor(c), f = c - i;
  ivec2 i0 = clamp(ivec2(i), ivec2(0), lim), i1 = clamp(ivec2(i) + 1, ivec2(0), lim);
  uvec4 a = groundKey(i0, own), b = groundKey(ivec2(i1.x, i0.y), own), d = groundKey(ivec2(i0.x, i1.y), own), e = groundKey(i1, own);
  cell = i;
  one = a == b && a == d && a == e;
  if (one) return a;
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
// Ramp (dark + 1, mid, light, material) at world xz p for the mark at grid cell g: the ground blend vote at p
// moved by the smooth warp (wp: the warp noise, read at p or near it) and the mark's jitter; own off the
// ground map (the apron).
// one and cell as groundBlend (one is false off the map).
uvec4 groundRamp(vec2 p, vec2 g, vec2 wp, uvec4 own, out bool one, out vec2 cell) {
  vec2 q = p * uGroundGrid.x;
  one = false; cell = vec2(-9.0);
  if (q.x < 0.0 || q.y < 0.0 || q.x >= uGroundGrid.y || q.y >= uGroundGrid.z) return own;
  vec2 warp = (wp - 0.5) * 2.0 * BLEND_WARP + (markRand(g, BLEND_SEED).xy - 0.5) * 2.0 * BLEND_JIT;
  return groundBlend(q + warp, own, one, cell);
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

// Ground strokes at the texel rate (graphics round 4, track G fix; design.md "Ground strokes at the texel rate").
// At 'high' a classic mark is about 3 texels wide and MARK_H tall, so the ground read as a mosaic of slabs.
// The marks stay where they were, with the same lean, length, density, clumps and patches (groundStep on
// the same grid); only their drawing changes, at the texel rate:
// - a light blade gives the texels right of LIGHT_W to the mark beside it, so it is a 2-texel stroke, not a
//   3-texel slab (a boundary moves, so a row has no more colour changes: ground runs hold);
// - the clump and patch noise is read at the middle of the mark's column, so a clump or patch edge never cuts
//   one texel off the side of a mark (read at the mark's middle row too, day unit contrast on phones fell 1%);
// - the ground blend votes at the middle of the column too, and the texel a light blade gives up takes the
//   ramp of the mark it goes to, so a material edge runs along whole blades.
// Tried and cut: blades narrowing to a 1-texel point over their last row (isolated px up 0.02 to 0.05%),
// every clump mark a texel narrower, and one mark grid for every material (day unit contrast down).
// Source: Slynyrd Pixelblog 2 and 20 (thin blade strokes in clusters, no orphan px). 'fine' and Low keep the classic slabs (uPix.z = 0).
const float LIGHT_W = 2.0;   // texels across a light blade where a mark is wider (2.75 at 1080p, 2 at 844x390 DPR 3)
// Step (groundStep) of the mark at grid cell g; nz: the clump and patch noise at the middle of its column on
// this texel row.
int markAt(vec2 g, float seed, vec2 nz) {
  vec3 rnd = markRand(g, seed);
  return groundStep(rnd, nz.y + (rnd.z - 0.5) * PATCH_JIT < PATCH ? 1 : 0, nz.x);
}

void main() {
  vec3 n = normalize(gl_FrontFacing ? vNrm : -vNrm);
  vec3 col = vCol.rgb;
  uint mOut = vInfo.x;
  // The ground noise's change a texel across, found here in uniform control flow.
  vec2 dNx = dFdx(vNoise);
  if (vPat != 0u) {
    float tw = uCamFwd.w, zt = vWorld.z * uDepth.z / tw, gx = floor(vWorld.x * MARKS_X + zt * MARK_SLOPE);
    vec2 g = vec2(gx, floor((zt + MARK_H * hash21(vec2(gx, 91.0))) / MARK_H));
    // Soft patches (dark base) from value noise on a 3-tile lattice in world space, broken along the
    // mark grid, so a patch edge is a ragged line of marks, not a half-tile staircase of cells.
    // Ground blend: not on emissive ground (lava keeps its own cells) nor off the ground map (the apron).
    bool blend = uGroundGrid.w > 0.5 && vCol.a < 0.01;
    uvec4 k = uvec4(vPat & 255u, (vPat >> 8) & 255u, vPat >> 16, vInfo.x & 31u);
    int s;
    if (uPix.z > 0.5) {
      // At 'high' a mark takes the ramp voted at its column's middle, so a material edge runs along whole
      // blades and never cuts a texel off a mark (track G fix). The texel is its column's mark, or the next
      // column's where a light blade gave it up; that mark brings its own ramp.
      float w = 1.0 / (MARKS_X * tw), u = (vWorld.x * MARKS_X + zt * MARK_SLOPE - gx) * w;   // texels from the column's left side
      vec2 p = vec2((gx + 0.5 - zt * MARK_SLOPE) / MARKS_X, vWorld.z), wp = vec2(0.0), cell = vec2(0.0);
      uvec4 k0 = k;
      bool one = true;
      if (blend) { wp = texture(uGroundNoise, p / (BLEND_NOISE * 64.0)).rg; k = groundRamp(p, g, wp, k0, one, cell); }
      s = markAt(g, float(k.a), vNoise + dNx * (0.5 * w - u));
      if (s == 2 && u >= w - 1.0) {
        g = vec2(gx + 1.0, floor((zt + MARK_H * hash21(vec2(gx + 1.0, 91.0))) / MARK_H));
        // The next column's ramp: the same as this column's where all 4 cells round this vote hold one ramp
        // (a column is 1/8 cell), else a vote of its own (material edges).
        if (blend && !one) {
          p.x += 1.0 / MARKS_X;
          k = groundRamp(p, g, texture(uGroundNoise, p / (BLEND_NOISE * 64.0)).rg, k0, one, cell);
        }
        s = markAt(g, float(k.a), vNoise + dNx * (1.5 * w - u));
      }
    } else {
      bool one; vec2 cell;
      if (blend) k = groundRamp(vWorld.xz, g, texture(uGroundNoise, vWorld.xz / (BLEND_NOISE * 64.0)).rg, k, one, cell);
      vec3 rnd = markRand(g, float(k.a));
      float pn = vNoise.y + (rnd.z - 0.5) * PATCH_JIT;
      s = groundStep(rnd, pn < PATCH ? 1 : 0, vNoise.x);
    }
    uint pat = k.r | (k.g << 8) | (k.b << 16), matb = (vInfo.x & ~31u) | (k.a & 31u);
    col = uGroundCols[s == 0 ? int(pat & 255u) - 1 : s == 1 ? int((pat >> 8) & 255u) : int(pat >> 16)];
    mOut = matb;
  }
  oAlb = vec4(mix(col, vec3(1.0), vFlash), vCol.a);
  oNrm = vec4(octEncode(n), float(mOut) / 255.0, float(vInfo.y) / 255.0);
}`;

export const DEPTH_FS = `
void main() {}`;
