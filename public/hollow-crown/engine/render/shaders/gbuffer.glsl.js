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
// reserved for the dark-base hint. The shader builds leaf strokes, flowers, inlaid mosaics
// and flagstones from that ramp on a world grid so a pan preserves their positions.
// Terrain with attr y = 0 keeps its vertex color.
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
// map holds every terrain cell's ramp (dark + 1, mid, light, material; 0 = no pattern: water, none).
// A ground pixel takes the ramp that wins the bilinear vote of the 4 cell centres round it (marching
// squares on a dual grid: the 0.5 contour of each material's share), at a point moved by smooth value
// noise and by a per-blade jitter. Paths and grass then meet in curves with blade-sized raggedness, not
// in half-tile stairs.
uniform sampler2D uGroundMap;
uniform sampler2D uGroundNoise;  // rg value noise, linear filter, repeat
uniform vec4 uGroundGrid;        // 1 / cell size, cells across, cells down, on (1) or off (0)
layout(location = 0) out vec4 oAlb;
layout(location = 1) out vec4 oNrm;

// Short, offset leaf marks gathered into broad drifts.
const float MARKS_X = 5.0, MARK_H = 5.0, MARK_SLOPE = -0.16;
// One texel per base pixel on Low and the classic grid. Thin cuts, single
// blades and the brightest leaf tips alias here, so draw broader groups.
bool coarseGrid() { return uPix.x <= 1.0; }
// Ground blend: noise lattice (tiles a noise texel), smooth warp and blade jitter (in cells).
const float BLEND_NOISE = 0.8, BLEND_WARP = 0.40, BLEND_JIT = 0.11, BLEND_SEED = 97.0;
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
uvec4 groundBlend(vec2 q, uvec4 own, out vec3 tint, out float cover) {
  tint = vec3(0.0); cover = 1.0;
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
  if (se > s) { k = e; s = se; }
  // Carry the neighbouring soil colour between individual blade and stone
  // strokes while keeping the winning material's bevels and brushwork.
  cover = s;
  // On the coarse grid this sub-cell tint aliases into lone dark pixels.
  if (coarseGrid()) return k;
  vec3 soil = uGroundCols[int(a.g)] * wa + uGroundCols[int(b.g)] * wb
            + uGroundCols[int(d.g)] * wd + uGroundCols[int(e.g)] * we;
  tint = soil - uGroundCols[int(k.g)];
  return k;
}
// Rows of worn flagstones. Measure the distance to a chamfered edge in
// world space so a single slab always keeps its seam, top and broken lip.
vec3 pave(vec2 p, vec3 stone, vec3 dark, vec3 light, float wear, bool clay) {
  vec2 q = p * (clay ? vec2(0.96, 1.72) : vec2(0.82, 1.44));
  q.y += (wear - 0.5) * 0.10;
  float row = floor(q.y);
  vec3 joint = markRand(vec2(row, 17.0), 83.0);
  q.x = q.x * (0.84 + joint.x * 0.32) + joint.y;
  vec3 block = markRand(floor(q), 61.0);
  vec2 uv = fract(q);
  vec2 d = min(uv, 1.0 - uv) * vec2(1.7, 1.0);
  // A broken corner or a wedge knocked out of one long edge. Carry the
  // bevel around the break so the pale facet has a dark joint beneath it.
  float corner = (d.x + d.y - 0.05 - 0.16 * block.z) * 0.7;
  float chip = (block.z < 0.5 ? uv.y : 1.0 - uv.y)
             + 1.9 * abs(uv.x - (0.19 + 0.62 * block.y)) - 0.21 * block.x;
  float e = min(min(d.x, d.y), min(corner, chip)) - wear * wear * 0.075;
  if (e < 0.04) return dark;
  if (e < 0.095 && (uv.y > 0.77 || uv.x > 0.89)) return mix(dark, stone, 0.36);
  if (!coarseGrid() && e < 0.13 && uv.y < 0.25 + 0.32 * block.z
      && (chip < 0.18 || uv.x < 0.23 + 0.6 * block.y) && wear < 0.73) return light;
  float tone = block.x + (0.5 - wear) * 0.36;
  return tone < 0.23 ? mix(stone, dark, 0.56) : tone > 0.82 ? mix(stone, light, 0.42) : stone;
}

// Brass diamonds in Emberhold, opal petals around the Bloomstone.
// These inlays share the floor lighting and never glow through the fog.
vec3 plaza(vec2 v, vec3 stone, bool bloom) {
  float r = length(v);
  float band = abs(r - 4.5);
  if (bloom) {
    if (abs(band - 0.78) < 0.1 || abs(band - 0.59) < 0.05) return vec3(0.26, 0.54, 0.62);
    if (band > 0.54) return stone;
    float a = abs(fract(atan(v.y, v.x) * 2.546479 + 0.5) - 0.5);
    if (a * a + band * 0.33 < 0.16) return vec3(0.47, 0.37, 0.68);
    return vec3(0.10, 0.10, 0.22);
  }
  if (band < 0.12 || abs(band - 0.76) < 0.08) return vec3(0.28, 0.15, 0.14);
  if (abs(band - 0.62) < 0.08) return vec3(0.60, 0.38, 0.18);
  if (band < 0.58) {
    float a = abs(fract(atan(v.y, v.x) * 3.8197186 + 0.5) - 0.5);
    if (a + band * 0.84 < 0.43) return vec3(0.72, 0.43, 0.22);
    return vec3(0.23, 0.15, 0.16);
  }
  return stone;
}

// Compress the middle values into a quiet carpet. Short folded strokes
// sit along clusters of light rather than covering every patch of ground.
vec3 meadow(vec3 dark, vec3 mid, vec3 bright, vec3 rnd, vec2 patchNoise, vec2 stroke) {
  float field = patchNoise.y + (patchNoise.x - 0.5) * 0.36 + (rnd.z - 0.5) * 0.095;
  vec3 turf = field > 0.65 ? dark : field > 0.48 ? mix(dark, mid, 0.32) : mid;
  if (coarseGrid()) return patchNoise.x < 0.21 ? mix(mid, bright, 0.48) : turf;
  if (patchNoise.x < 0.34 && rnd.x > 0.38)
    return mix(mid, bright, rnd.y < 0.17 ? 0.88 : 0.33);
  if (rnd.y < 0.14 && patchNoise.x > 0.55 && stroke.y > 0.27 + abs(stroke.x - 0.5))
    return dark;
  if (rnd.z > 0.89 && field < 0.58 && stroke.x < 0.68 && stroke.y < 0.5)
    return bright;
  return turf;
}

// Packed earth with little outcrops of slate. The long facets sit on a
// shared contact shadow so they read as clusters even on the coarse grid.
vec3 trail(vec2 p, vec3 dark, vec3 mid, vec3 light, float tint) {
  vec3 soil = tint < 0.26 ? mix(mid, light, 0.68) : tint > 0.64 ? dark
            : tint > 0.46 ? mix(mid, dark, 0.50) : mid;
  vec2 q = p * vec2(0.83, 0.9);
  q.x += 0.37 * q.y;
  vec3 r = markRand(floor(q), 142.0);
  if (r.x < 0.60) return soil;
  vec2 d = fract(q) - 0.5 + (r.yz - 0.5) * 0.36;
  if (r.y < 0.5) d.x = -d.x;
  d.y += (r.z - 0.5) * 0.94 * d.x;
  float facet = min(abs(d.x) + 1.2 * abs(d.y),
                    1.6 * abs(d.x - 0.17) + 1.8 * abs(d.y - 0.13));
  float radius = 0.12 + 0.11 * r.z;
  if (facet < radius - 0.06) return d.y < 0.0 ? vec3(0.49, 0.39, 0.33) : mix(dark, mid, 0.36);
  if (facet < radius) return dark * 0.78;
  return soil;
}

// Little drifts of buttercups and paired leaves on the same world grid.
vec3 buttercups(vec2 p, vec3 turf) {
  vec2 q = p * 0.78;
  vec3 r = markRand(floor(q), 131.0);
  if (r.x < (coarseGrid() ? 0.80 : 0.47)) return turf;
  vec2 d = fract(q) - 0.5 + (r.yz - 0.5) * 0.38;
  if (r.y > 0.5) d.x = -d.x;
  // A pair of pointed leaves with a shaded underside, even where the
  // flowers are absent. The two tips reach slightly different heights.
  float leaf = abs(d.x) + 2.3 * abs(d.y + abs(d.x) * 0.94 - 0.12 + d.x * 0.17);
  if (leaf < 0.22) turf = d.y > 0.028 ? vec3(0.08, 0.19, 0.16) : vec3(0.36, 0.55, 0.25);
  if (r.x < 0.80) return turf;
  vec2 a = d - vec2(0.02, -0.105);
  vec2 b = d - vec2(-0.15, 0.06);
  vec2 c = d - vec2(0.16, 0.10);
  float petal = min(dot(a, a), min(dot(b, b) * 1.25, dot(c, c) * 1.5));
  if (petal < 0.0045) return vec3(0.91, 0.61, 0.25);
  if (petal < 0.008) return vec3(0.64, 0.33, 0.17);
  return turf;
}

void main() {
  vec3 n = normalize(gl_FrontFacing ? vNrm : -vNrm);
  vec3 col = vCol.rgb;
  uint mOut = vInfo.x;
  float emit = vCol.a;
  if (vPat != 0u) {
    float zt = vWorld.z * uDepth.z / uCamFwd.w;
    float gx = vWorld.x * MARKS_X + zt * MARK_SLOPE + vNoise.x * 1.6;
    vec2 mark = vec2(gx, zt / MARK_H + hash21(vec2(floor(gx), 91.0)));
    vec2 g = floor(mark);
    // Soft patches (dark base) from value noise on a 3-tile lattice in world space, broken along the
    // mark grid, so a patch edge is a ragged line of marks, not a half-tile staircase of cells.
    uint pat = vPat, matb = vInfo.x;
    float seed = float(matb & 31u);
    // Blend the ground up to the apron. Emission follows the warped lava edge.
    vec3 tint = vec3(0.0);
    float cover = 1.0;
    vec2 q = vWorld.xz * uGroundGrid.x;
    float grit = vNoise.x;
    // Vertical plateau faces have their own stone ramp. Looking up the top
    // material there would stretch a single strip of grass down the wall.
    bool cliff = abs(n.y) < 0.1;
    if (!cliff && uGroundGrid.w > 0.5 && q.x >= 0.0 && q.y >= 0.0 && q.x < uGroundGrid.y && q.y < uGroundGrid.z) {
      vec2 grain = texture(uGroundNoise, vWorld.xz / (BLEND_NOISE * 64.0)).rg;
      grit = grain.r;
      vec2 warp = (grain - 0.5) * 2.0 * BLEND_WARP;
      warp += (markRand(g, BLEND_SEED).xy - 0.5) * 2.0 * BLEND_JIT;
      uvec4 own = uvec4(pat & 255u, (pat >> 8) & 255u, pat >> 16, matb & 31u);
      uvec4 k = groundBlend(q + warp, own, tint, cover);
      pat = k.r | (k.g << 8) | (k.b << 16);
      matb = (matb & ~31u) | (k.a & 31u);
      seed = float(k.a & 31u);
    }
    vec3 rnd = markRand(g, seed);
    vec3 dark = uGroundCols[int(pat & 255u) - 1];
    vec3 mid = uGroundCols[int((pat >> 8) & 255u)];
    vec3 high = uGroundCols[int(pat >> 16)];
    uint mat = matb & 31u;
    if (mat == 13u) {
      // A hot centre and a cooling crust along the edge of the fissure.
      float heat = cover + (grit - 0.5) * 0.38 + (rnd.y - 0.5) * 0.17;
      col = heat < 0.64 ? dark : heat < 0.94 ? mid : mix(mid, high, 0.48);
    } else if (mat == 0u || mat == 1u || mat == 2u || mat == 8u) {
      // Stone, brick, clay or the black glass in Crownscar. Run the central
      // causeway along its diagonal and the two outer lanes along their axes.
      vec2 pos = vWorld.xz;
      // Project the same worn stone courses down the sides of the plateau.
      if (cliff) pos = vec2(pos.x + pos.y, -vWorld.y);
      else if (mat == 8u || (mat == 0u && abs(pos.x + pos.y - 128.0) < 12.0))
        pos = vec2(pos.x - pos.y, pos.x + pos.y) * 0.70710678;
      col = pave(pos, mid, dark, high, vNoise.x, mat == 2u);
      if (mat == 2u) col = plaza(vWorld.xz - vec2(14.0, 114.0), col, false);
    } else if (mat == 5u && distance(vWorld.xz, vec2(114.0, 14.0)) < 5.5) {
      vec2 v = vWorld.xz - vec2(114.0, 14.0);
      vec3 stone = pave(v, vec3(0.21, 0.17, 0.32), vec3(0.15, 0.11, 0.22), vec3(0.39, 0.35, 0.56), vNoise.x, false);
      col = plaza(v, stone, true);
      matb = matb & ~31u;
    } else if (mat == 14u && mid.r > mid.g) {
      // Reuse the material blend noise to break up the terrain triangles.
      float soilTone = dot(vNoise, vec2(0.21, 0.37)) + grit * 0.42 + (rnd.y - 0.5) * 0.11;
      col = trail(vWorld.xz, dark, mid, high, soilTone);
    } else {
      col = meadow(dark, mid, high, rnd, vNoise, fract(mark));
      if (mid.g > mid.r && mid.g > mid.b && vNoise.y < 0.66)
        col = buttercups(vWorld.xz, col);
    }
    col += tint * 0.86;
    emit = mat == 13u ? 0.35 * smoothstep(0.44, 0.82, cover) : 0.0;
    mOut = matb;
  } else if ((mOut & 159u) == 6u && vInfo.y >= 11u && vInfo.y < 140u) {
    // Tufts on the lit shoulders of a canopy. A cluster spans several
    // pixels and breaks at a different height on each row of branches.
    vec2 q = vec2(vWorld.x + 0.38 * vWorld.z, vWorld.z - 0.64 * vWorld.y);
    vec3 cl = markRand(floor(q * vec2(2.1, 2.7)), 71.0);
    vec3 tuft = markRand(floor(q * (coarseGrid() ? vec2(3.0, 4.0) : vec2(5.5, 8.5))), 5.0);
    float leaf = cl.x * 0.58 + tuft.y * 0.42;
    if (leaf > 0.62 && n.y > 0.36) col *= vec3(1.26, 1.29, 1.0);
    if (leaf < 0.25) col *= vec3(0.79, 0.81, 0.86);
    if (!coarseGrid() && leaf > 0.78 && n.y > 0.53) col = col.r > col.g ? vec3(1.0, 0.76, 0.31) : vec3(0.48, 0.67, 0.31);
  }
  // Let the impact light lift a fighter without wiping out the pigment
  // that distinguishes a scarf, a cloak and a helmet during the flash.
  vec3 flash = (mOut & 128u) == 0u ? vec3(1.0) : mix(col, vec3(1.0, 0.93, 0.79), 0.63);
  oAlb = vec4(mix(col, flash, vFlash), emit);
  oNrm = vec4(octEncode(n), float(mOut) / 255.0, float(vInfo.y) / 255.0);
}`;

export const DEPTH_FS = `
void main() {}`;
