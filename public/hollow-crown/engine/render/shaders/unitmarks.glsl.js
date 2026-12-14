// Unit marks (R4 P4A, M-SIZE): team outlines and the hidden-hero outline, drawn after the unit cleanup over
// the units' screen boxes. See engine/render/unitmarks.js for the rules and the sources.
import { MESH_VS } from './gbuffer.glsl.js';
import { COMMON_GLSL } from './common.glsl.js';
import { MAX_CLEAN_RECTS } from './composite.glsl.js';

export const MAX_HERO_PROXY = 16;   // heroes drawn as capsules on Low

// Team codes in the team table (r): 1 ally, 2 enemy, 3 the player's own hero. g: 1 for a hero.
// Hero pass: the hero meshes again, into their own id and depth target (MESH_VS, read only; the G-buffer
// shader is not changed). r = the object id, as the G-buffer's normal alpha.
export const HERO_VS = MESH_VS;
export const HERO_FS = `
flat in uvec2 vInfo;
out vec4 oId;
void main() { oId = vec4(float(vInfo.y) / 255.0, 0.0, 0.0, 1.0); }`;

// Quads from a uniform array of boxes (x0, y0, x1, y1 low-res px; x0 may carry an id in steps of 4096, as
// the unit cleanup's boxes do).
export const MARKS_VS = `
uniform vec4 uRects[${MAX_CLEAN_RECTS}];
uniform vec2 uSize;
void main() {
  int q = gl_VertexID / 6, k = gl_VertexID - q * 6;
  vec4 r = uRects[q];
  r.x -= floor(r.x / 4096.0) * 4096.0;
  vec2 c = vec2(k == 1 || k == 2 || k == 4 ? r.z : r.x, k == 2 || k == 4 || k == 5 ? r.w : r.y);
  gl_Position = vec4(c / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;

export const MARKS_FS = COMMON_GLSL + `
uniform sampler2D uNrm;               // G-buffer normal: b material byte (128 unit), a object id
uniform highp sampler2D uDepthTex;    // scene depth
uniform sampler2D uEdge;              // final edges: r 0.5 on a unit outline pixel
uniform sampler2D uTeam;              // 256 x 1: r team code * (1/255), g hero
uniform sampler2D uHeroId;            // hero pass id
uniform highp sampler2D uHeroDepth;   // hero pass depth
uniform vec3 uRim[3];                 // team outline colors: ally, enemy, self
uniform vec3 uRimD[2];                // their darker step: ally, enemy
uniform sampler2D uLit;               // lit colour before the palette pick (the composite's input)
uniform int uHasLit;
uniform sampler2D uIdx;               // the composite's palette index (r index, g place): its final colour
uniform sampler2D uPalCol;            // palette colours (x index, y place)
uniform int uHasIdx;
uniform vec3 uHid[4];                 // hidden outline colors: no team, ally, enemy, self
uniform ivec3 uOn;                    // team outline on, hidden outline (0 off, 1 hero pass, 2 proxy on Low), hero night halo on
// Low (R4 P4A fix, perf): no hero pass. Each hero is a capsule on the low-res grid: uHB (centre x, feet y,
// radius, height; low-res px, y up), uHI (window depth of the body's front, team code, object id).
uniform vec4 uHB[${MAX_HERO_PROXY}];
uniform vec4 uHI[${MAX_HERO_PROXY}];
uniform int uHN;
out vec4 oCol;
ivec2 sz;
// Margins in OKLab L (Ottosson 2020): the line at least RIM_IN darker than the inside and at most RIM_OUT
// lighter than the outside (render.e2e asks 0.005 and 0.02 on the final image).
const float RIM_IN = 0.02, RIM_OUT = 0.01;
float lumaOf(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  vec3 q = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); // sRGB to linear
  float l = 0.4122214708 * q.r + 0.5363325363 * q.g + 0.0514459929 * q.b;
  float m = 0.2119034982 * q.r + 0.6806995451 * q.g + 0.1073969566 * q.b;
  float s = 0.0883024619 * q.r + 0.2817188376 * q.g + 0.6299787005 * q.b;
  return 0.2104542553 * pow(l, 1.0 / 3.0) + 0.793617785 * pow(m, 1.0 / 3.0) - 0.0040720468 * pow(s, 1.0 / 3.0);
}
// The colour the composite (with its palette pick) left at q: the outline rule is judged on that.
vec3 finalAt(ivec2 q) {
  if (uHasIdx != 0) { vec4 v = texelFetch(uIdx, q, 0); return texelFetch(uPalCol, ivec2(int(v.r * 255.0 + 0.5), int(v.g * 255.0 + 0.5)), 0).rgb; }
  return texelFetch(uLit, q, 0).rgb;
}
int heroAt(ivec2 q) { return int(texelFetch(uHeroId, clamp(q, ivec2(0), sz), 0).r * 255.0 + 0.5); }
bool inCap(ivec2 q, vec4 b) {
  vec2 c = vec2(q) + 0.5;
  float y0 = b.y + b.z, y1 = max(y0, b.y + b.w - b.z), dy = c.y - clamp(c.y, y0, y1), dx = c.x - b.x;
  return dx * dx + dy * dy <= b.z * b.z;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  sz = textureSize(uNrm, 0) - 1;
  // Line width as the composite's outline (LW = uPix.y: round(detail) texels, at most 2; 1 at 'high'): the Low capsule edge and
  // the night halo keep the classic on-screen thickness on the fine grid. The dashed hidden-hero edge stays
  // one texel (it once drew after the name plates and a wider dash crossed the hero's own label; the plates now draw after this pass).
  int LW = clamp(int(uPix.y + 0.5), 1, 2);
  vec4 nm = texelFetch(uNrm, p, 0);
  int id = int(nm.a * 255.0 + 0.5);
  bool unit = (uint(nm.b * 255.0 + 0.5) & 128u) != 0u;
  // Hidden hero on Low: the edge of a hero's capsule where the scene in front is not a unit.
  if (uOn.y == 2 && !unit) {
    float ds = texelFetch(uDepthTex, p, 0).r;
    for (int k = 0; k < ${MAX_HERO_PROXY}; k++) {
      if (k >= uHN) break;
      vec4 b = uHB[k], hi = uHI[k];
      if (ds >= hi.x || !inCap(p, b)) continue;
      if (inCap(p + ivec2(LW, 0), b) && inCap(p - ivec2(LW, 0), b) && inCap(p + ivec2(0, LW), b) && inCap(p - ivec2(0, LW), b)) continue;
      ivec2 A = anchored(p);
      oCol = vec4(((A.x + A.y) & 1) == 0 ? uHid[clamp(int(hi.y + 0.5), 0, 3)] : INK, 1.0);
      return;
    }
  }
  // Hidden hero: the hero pass has a hero here, the scene has something else in front that is not a unit,
  // and a 4-neighbour is not this hero (the inner edge of the hidden part of its silhouette).
  if (uOn.y == 1) {
    int h = heroAt(p);
    if (h > 0 && h != id && !unit) {
      float dh = texelFetch(uHeroDepth, p, 0).r, ds = texelFetch(uDepthTex, p, 0).r;
      if (ds < dh && (heroAt(p + ivec2(1, 0)) != h || heroAt(p + ivec2(-1, 0)) != h || heroAt(p + ivec2(0, 1)) != h || heroAt(p + ivec2(0, -1)) != h)) {
        // Dashed: every other pixel (world-anchored, so it does not crawl while the camera pans) is ink, so
        // the line reads on a lit wall of its own color as well as on a dark one.
        ivec2 A = anchored(p);
        int t = int(texelFetch(uTeam, ivec2(h, 0), 0).r * 255.0 + 0.5);
        oCol = vec4(((A.x + A.y) & 1) == 0 ? uHid[clamp(t, 0, 3)] : INK, 1.0);
        return;
      }
    }
  }
  // Team outline: a unit's own outline pixel (edges r 0.5) in its team color.
  if (uOn.x != 0 && unit) {
    float e = texelFetch(uEdge, p, 0).r;
    if (e > 0.25 && e < 0.75) {
      int t = int(texelFetch(uTeam, ivec2(id, 0), 0).r * 255.0 + 0.5);
      if (t == 1 || t == 2) {
        // The line stays darker than the unit's inside (LW texels in, away from the outside neighbour) and not
        // lighter than the outside: else its darker step, else ink (track U; render.e2e outline rule, which
        // the fixed team colour failed on dark creep bodies at dusk: lane-dusk 71%).
        vec3 tc = uRim[t - 1];
        if (uHasLit != 0) {
          ivec2 D4[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
          bool found = false;
          for (int j = 1; j <= 2 && !found; j++) for (int k = 0; k < 4; k++) {
            if (j > LW) break;
            ivec2 qo = clamp(p + D4[k] * j, ivec2(0), sz);
            vec4 qn = texelFetch(uNrm, qo, 0);
            if (qo == p || int(qn.a * 255.0 + 0.5) == id) continue;
            // the outside is j texels away: the inside is the first texel past the LW-wide line
            ivec2 qi = clamp(p - D4[k] * (LW + 1 - j), ivec2(0), sz);
            float li = lumaOf(finalAt(qi)), lo = lumaOf(finalAt(qo));
            float lim = min(li - RIM_IN, lo + RIM_OUT);
            if (lumaOf(tc) > lim) tc = lumaOf(uRimD[t - 1]) <= lim ? uRimD[t - 1] : INK;
            found = true;
            break;
          }
        }
        oCol = vec4(tc, 1.0); return;
      }
    }
  }
  // Hero night halo (playtest, hero readability): at night a pixel just outside a hero's silhouette (not a
  // unit, a 4-neighbour is a hero's unit pixel) takes the hero's bar color, so the hero's shape reads on the
  // dark ground. Creeps get none.
  if (uOn.z != 0 && !unit) {
    ivec2 D[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
    for (int k = 0; k < 4 * LW; k++) {
      vec4 q = texelFetch(uNrm, clamp(p + D[k & 3] * (1 + (k >> 2)), ivec2(0), sz), 0);
      if ((uint(q.b * 255.0 + 0.5) & 128u) == 0u) continue;
      vec4 tm = texelFetch(uTeam, ivec2(int(q.a * 255.0 + 0.5), 0), 0);
      if (tm.g < 0.5) continue;
      int t = int(tm.r * 255.0 + 0.5);
      if (t >= 1 && t <= 3) { oCol = vec4(uHid[t], 1.0); return; }
    }
  }
  // Outer ink at 'high' (graphics round 2; uPix.z): the unit line is 1 texel there (the team colour on the
  // unit's own silhouette pixels), so a pixel just outside a unit (not a unit, a 4-neighbour is a unit pixel
  // nearer than it) takes ink. The silhouette is then a team line inside an ink line, 2 texels in all, as the
  // double outline of Pixel Logic (Michal Dvorak, 2018) and Saint11's outline notes, and as Ben Golus sizes
  // a line in screen pixels: about 4 device px at 1080p, where the 1-texel line alone was 2.
  if (uPix.z > 0.5 && !unit) {
    float ds = texelFetch(uDepthTex, p, 0).r;
    ivec2 E[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
    for (int k = 0; k < 4; k++) {
      ivec2 qn = clamp(p + E[k], ivec2(0), sz);
      vec4 q = texelFetch(uNrm, qn, 0);
      if ((uint(q.b * 255.0 + 0.5) & 128u) == 0u) continue;
      if (texelFetch(uDepthTex, qn, 0).r < ds) { oCol = vec4(INK, 1.0); return; }
    }
  }
  discard;
}`;
