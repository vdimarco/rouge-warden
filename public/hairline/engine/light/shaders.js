// GLSL ES 3.00 sources for the light pass. Kept as strings. No build step.

export const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
out vec4 outColor;
`;

// Halo field, step 1: the seed. Full size. A lamp pixel (A2 alpha = glow strength k) writes its strength
// s = pow(k, 0.7) * (0.55 + 0.45 * share of lamp pixels in its 3 x 3 block). So a 1 px mote is weaker than
// a wide lamp of the same k, and its halo is smaller. The colour only gives the hue.
// Round 6 layout of the halo field (RGBA8):
//   R = strength v.   G, B = the hue as shares of r and g in r + g + b (G has 7 bits; its lowest bit is the
//   glowover flag of the lamp).   A = caster height for the key light (px * 4, as in the G-buffer): the higher
//   of the pixel's own height (0 for a noshadow shape) and the dynamic occluder over it. A is 0 when no key
//   light is on (uKeyOn.x = 0), and then the pass reads A1 only at lamp pixels.
export const FRAG_SEED = HEAD + `
uniform sampler2D uA2;
uniform sampler2D uA1;
uniform sampler2D uOcc;
uniform vec2 uSize;
uniform vec2 uKeyOn;        // x: 1 = a key light is on. y: 1 = the occluder map has entries.
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 e = texelFetch(uA2, p, 0);
  float m = max(e.r, max(e.g, e.b));
  bool lamp = m > 0.02 && e.a > 0.02;
  float hc = 0.0, over = 0.0;
  if (lamp || uKeyOn.x > 0.5) {
    vec4 a1 = texelFetch(uA1, p, 0);
    int fl = int(a1.a * 255.0 + 0.5);
    if (uKeyOn.x > 0.5) {
      if ((fl & 2) == 0) hc = a1.b;
      if (uKeyOn.y > 0.5) { vec2 o = texelFetch(uOcc, p, 0).rg; if (o.x > 0.5) hc = max(hc, o.y); }
    }
    if ((fl & 32) != 0) over = 1.0;
  }
  if (!lamp) { outColor = vec4(0.0, 0.0, 0.0, hc); return; }
  ivec2 mx = ivec2(uSize) - 1;
  float cnt = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    cnt += texelFetch(uA2, clamp(p + ivec2(i, j), ivec2(0), mx), 0).a > 0.1 ? 1.0 : 0.0;
  }
  float sum = e.r + e.g + e.b;
  outColor = vec4(pow(e.a, 0.7) * (0.55 + 0.05 * cnt), (floor(e.r / sum * 127.0 + 0.5) * 2.0 + over) / 255.0, e.g / sum, hc);
}`;

// Halo field, step 2: spread. Each pixel takes the best of itself and its 8 neighbours at uStride px,
// where a neighbour loses distance / uRadius on the way. Run with strides 4, 2, 1 the field is
// v(p) = max over lamp pixels of (s - distance / radius), exact on the axes and diagonals and at most
// about 1 px short between them. This is the max-plus form of the jump flooding passes of Rong and Tan
// ("Jump flooding in GPU", I3D 2006). The halo follows the lamp's outline at a fixed width, so a thin
// strip and a wide window both get clean rings (a blur gave a thin lamp almost no halo).
// The hue bytes travel with the winner. Alpha takes the plain maximum of the 9 reads, so after strides
// 4, 2, 1 it holds the highest caster within 7 px (Low, strides 2, 1: within 3 px). The key light march
// uses it to jump over open floor (round 6; no extra read here, the pass reads these 9 pixels anyway).
export const FRAG_SPREAD = HEAD + `
uniform sampler2D uSrc;
uniform vec2 uSize;
uniform float uStride;
uniform float uRadius;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 mx = ivec2(uSize) - 1;
  vec4 best = texelFetch(uSrc, p, 0);
  int st = int(uStride);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    if (i == 0 && j == 0) continue;
    ivec2 q = p + ivec2(i, j) * st;
    if (q.x < 0 || q.y < 0 || q.x > mx.x || q.y > mx.y) continue;
    vec4 c = texelFetch(uSrc, q, 0);
    best.a = max(best.a, c.a);
    float v = c.r - length(vec2(float(i), float(j))) * uStride / uRadius;
    if (v > best.r) { best.r = v; best.gb = c.gb; }
  }
  outColor = best;
}`;

// Main light pass. One full screen triangle. Reads the G-buffer, writes palette colours only.
// Round 4 rules (API.md "Round 4: render and light"):
//   - Ramp steps are flat. The Bayer band at a step boundary is at most uBandPx pixels wide.
//   - Light above 1 goes through a soft shoulder (uKnee). The lit colour never passes the top ramp step.
//   - A halo is flat rings (uGlowSteps, 2 by default), with no dither unless uGlowBand is set.
//   - Key light (plan): a height march toward the light. A shadow is 1 or 2 ramp colours darker, hard edged.
//   - Cone lights (side, plan): a beam in flat steps and a pool at its end.
export const FRAG_LIGHT = HEAD + `
#define MAXL 16
#define MAXC 4
#define SIDE 0
#define PLAN 1
#define SOLID 2
uniform sampler2D uA0;      // row, ramp step, material, coverage
uniform sampler2D uA1;      // normal xy, height, flag
uniform sampler2D uA2;      // emissive rgb, glow
uniform sampler2D uDepth;   // scene depth (solid view; cone beam plane)
uniform sampler2D uSdf;     // R16F room SDF in px
uniform sampler2D uOcc;     // RG8 dynamic occluders: covered, height*4
uniform sampler2D uRamp;    // 8 x 128 ramps
uniform sampler2D uLut;     // palette grade LUT
uniform sampler2D uBloom;   // halo field, full size: v, hue shares, highest caster near the pixel (see FRAG_SEED)
uniform sampler2D uShadowMap; // solid view, light 0
uniform sampler2D uSeed;    // the halo seed: its alpha is the caster height of each pixel (key light)
uniform vec2 uSize;
uniform vec2 uOrigin;       // world position of the top left render pixel
uniform int uView;
uniform int uSteps;
uniform int uAO;
uniform int uSoft;
uniform int uHasSdf;
uniform vec2 uSdfSize;      // cells
uniform float uSdfScale;    // px per cell
uniform float uWallH;       // wall height in px (plan view)
uniform vec3 uAmb;
uniform float uFloor;
uniform vec3 uRimCol;
uniform float uRimK;
uniform vec3 uBg;
uniform float uBloomK;
uniform float uSpread;      // colour dither before the palette lookup. 0 by default (flat colour).
uniform float uBand;        // dither band at a ramp step boundary, in steps (0.25 = a quarter step)
uniform float uBandPx;      // and at most this many pixels wide (2). Large = no pixel limit.
uniform float uKnee;        // soft shoulder for light above 1 (0 = straight line)
uniform float uGlowGain;    // scales the halo value (1 = as stored)
uniform float uGlowBand;    // dither band at a halo ring boundary, in rings (0 = hard rings)
uniform float uGlowSteps;   // number of halo rings (1..3)
uniform vec3 uGlowT;        // ring thresholds on the 0..1 halo scale: outer, inner, third
uniform int uLutSize;
uniform int uCount;
uniform int uShadowCount;
uniform vec4 uL0[MAXL];
uniform vec4 uL1[MAXL];
uniform vec4 uL2[MAXL];
uniform mat4 uInvVP;
uniform mat4 uVP;
uniform mat4 uLightVP;
uniform float uShadowBias;
uniform vec2 uShadowTexel;
// Key light. uKey0 = step toward the light per sample (px, x and y), height gained per sample, sample count (0 = off).
// uKey1 = colours darker (1 or 2), tip length in samples, bias px, 1 when the occluder map has entries.
uniform vec4 uKey0;
uniform vec4 uKey1;
uniform vec4 uKey2;         // x: samples the march may jump when no caster is near (0 = read every sample)
uniform vec3 uKeyDir;       // unit vector toward the light
uniform vec3 uKeyCol;       // colour times intensity
// Cone lights (lightmath.js packCones).
uniform int uConeCount;
uniform vec4 uC0[MAXC];
uniform vec4 uC1[MAXC];
uniform vec4 uC2[MAXC];
uniform vec4 uC3[MAXC];
uniform vec3 uCB[MAXC * 3];
uniform vec3 uCP[MAXC];
uniform vec3 uCS[MAXC];

const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
float bayer(ivec2 p) { return (BAYER[(p.y & 3) * 4 + (p.x & 3)] + 0.5) / 16.0; }
const vec3 LW = vec3(0.299, 0.587, 0.114);

float sdfAt(vec2 w) {
  if (uHasSdf == 0) return 4096.0;
  vec2 uv = w / (uSdfScale * uSdfSize);
  return textureLod(uSdf, uv, 0.0).r;
}
vec2 occAt(vec2 w) {
  ivec2 p = ivec2(floor(w - uOrigin));
  if (p.x < 0 || p.y < 0 || p.x >= int(uSize.x) || p.y >= int(uSize.y)) return vec2(0.0);
  return texelFetch(uOcc, p, 0).rg;
}

// Shadow by SDF march (Inigo Quilez, "soft shadows in raymarched SDFs", 2010: min(res, k*d/t)).
// Step: the SDF distance, but never less than what reaches the light in the steps left.
// Plan view: a wall blocks only if it is taller than the ray at that point. Side view: walls are tall.
float marchShadow(vec2 p, float h, vec3 lp, vec2 selfOcc) {
  vec2 dv = lp.xy - p;
  float D = length(dv);
  if (D < 4.0) return 1.0;
  vec2 dir = dv / D;
  float res = 1.0;
  float t = 3.0;
  float k = uSoft == 1 ? 10.0 : 64.0;
  float limit = D - 2.0;
  float d0 = sdfAt(p);      // a start inside a wall sees through its own wall
  bool left = d0 >= 0.0;
  for (int i = 0; i < 24; i++) {
    if (i >= uSteps || t >= limit) break;
    vec2 q = p + dir * t;
    float rayZ = h + (lp.z - h) * (t / D);
    float d = sdfAt(q);
    bool tall = (uView == SIDE) || (uWallH > rayZ);
    if (tall) {
      if (d >= 0.0) { left = true; res = min(res, k * d / t); }
      else if (left || d < d0 - 0.75) return 0.0;
    }
    float rest = (limit - t) / float(uSteps - i);
    t += max(d, rest);
  }
  // Dynamic blockers: sample the map along the ray. Hard edge.
  if (selfOcc.x < 0.5) {
    int m = min(uSteps, 12);
    for (int i = 0; i < 12; i++) {
      if (i >= m) break;
      float tt = 2.0 + (D - 4.0) * (float(i) + 0.5) / float(m);
      vec2 q = p + dir * tt;
      vec2 o = occAt(q);
      if (o.x > 0.5) {
        float rayZ = h + (lp.z - h) * (tt / D);
        float oh = o.y * 255.0 / 4.0;
        if (uView == SIDE || oh > rayZ) return 0.0;
      }
    }
  }
  return clamp(res, 0.0, 1.0);
}

float aoAt(vec2 p) {
  if (uAO == 0 || uHasSdf == 0) return 1.0;
  float occ = 0.0;
  for (int i = 0; i < 6; i++) {
    if (i >= uAO) break;
    float a = float(i) * 2.399963 + 0.7;
    float r = 3.0 + float(i) * 2.5;
    float d = sdfAt(p + vec2(cos(a), sin(a)) * r);
    occ += clamp(1.0 - d / r, 0.0, 1.0);
  }
  return 1.0 - 0.65 * occ / float(uAO);
}

// Key light shadow. Walk toward the light over the caster heights (the alpha of the halo seed: the G-buffer
// height of a shape that casts, or the dynamic occluder over it, whichever is higher).
// A sample that is higher than the ray shadows this pixel. The walk moves whole pixels, so the edge is hard.
// Returns 0 (lit), 1 (one colour darker: the tip of the shadow, or uKey1.x = 1) or 2.
// Screen space height shadows are the common trick of top-down pixel games (a height map and a light
// direction; see API.md for the source note). A shape with the noshadow mask (bit 1) casts none.
// Round 6: up to 40 samples, one per pixel. The alpha of the halo field holds the highest caster within
// 7 px (3 px on Low). It is read uKey2.x samples ahead: where it is under the ray at the current sample, the
// 2 * uKey2.x + 1 samples around the read are clear (the ray only rises), so the walk jumps over them: open
// floor costs 3 reads for 40 px. Near a caster it reads 4 heights
// in a row, then asks again. It stops as soon as the darkest level is certain. lightmath.js
// keyShadowLevelFast is the same walk in JS; the tests compare it with the plain one.
float keyShadow(ivec2 px, float h) {
  int n = int(uKey0.w);
  int skip = int(uKey2.x);
  float lim = uKey1.x > 1.5 ? uKey1.y : 0.0;
  float hb = h + uKey1.z;
  float best = 0.0;
  ivec2 mx = ivec2(uSize) - 1;
  int i = 1, left = 0;
  for (int it = 0; it < 40; it++) {
    if (i > n) break;
    ivec2 q = px + ivec2(floor(uKey0.xy * float(i) + 0.5));
    if (q.x < 0 || q.y < 0 || q.x > mx.x || q.y > mx.y) break;
    if (skip > 0 && left == 0) {
      // One read in the middle of the next 2 * skip + 1 samples covers them all.
      ivec2 qc = px + ivec2(floor(uKey0.xy * float(i + skip) + 0.5));
      if (qc.x >= 0 && qc.y >= 0 && qc.x <= mx.x && qc.y <= mx.y
        && texelFetch(uBloom, qc, 0).a * 63.75 - hb <= uKey0.z * float(i)) { i += 2 * skip + 1; continue; }
      left = 4;
    }
    if (left > 0) left--;
    best = max(best, (texelFetch(uSeed, q, 0).a * 63.75 - hb) / uKey0.z - float(i));
    if (best > 0.0 && best >= lim) break;
    i++;
  }
  if (best <= 0.0) return 0.0;
  return (uKey1.x > 1.5 && best >= uKey1.y) ? 2.0 : 1.0;
}

vec3 lutQuant(vec3 c) {
  float m = float(uLutSize - 1);
  ivec3 q = ivec3(sqrt(clamp(c, 0.0, 1.0)) * m + 0.5); // cells are finer in the darks (grade.js)
  return texelFetch(uLut, ivec2(q.r + q.b * uLutSize, q.g), 0).rgb;
}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec4 a0 = texelFetch(uA0, px, 0);
  vec4 a1 = texelFetch(uA1, px, 0);
  vec4 a2 = texelFetch(uA2, px, 0);
  vec4 hf = texelFetch(uBloom, px, 0);      // halo field: strength, hue shares (with the glowover flag), caster height
  float g = hf.r * uBloomK;
  float glow = a2.a;
  ivec2 dpos = px;
  bool cover = a0.a >= 0.5;
  int flg = int(a1.a * 255.0 + 0.5);
  float row = floor(a0.r * 255.0 + 0.5);
  float base = floor(a0.g * 255.0 / 32.0);
  vec3 N;
  N.xy = a1.rg * 2.0 - 1.0;
  N.z = sqrt(max(0.0, 1.0 - dot(N.xy, N.xy))) * (a1.a > 0.25 ? 1.0 : -1.0);
  float h = a1.b * 255.0 / 4.0;
  vec2 w = uOrigin + vec2(px) + 0.5;
  vec3 Lc = vec3(0.0);
  float ao = 1.0;
  float drop = 0.0;           // key shadow: ramp colours darker
  vec3 beamCol = vec3(0.0);   // cone beam colour for this pixel (0 = none)
  float beamL = 0.0;

  // Cone lights: the beam (flat steps) and the pool at its end. Side and plan only.
  if (uView != SOLID && uConeCount > 0) {
    float dep = cover ? texelFetch(uDepth, px, 0).r : 1.0;
    float bb = bayer(px);
    for (int i = 0; i < MAXC; i++) {
      if (i >= uConeCount) break;
      vec2 ax = uC0[i].zw;
      vec2 d = w - uC0[i].xy;
      float t = dot(d, ax);
      float perp = abs(dot(d, vec2(-ax.y, ax.x)));
      float t0 = uC1[i].y, t1 = uC1[i].z;
      bool front = cover && dep < uC2[i].x;          // nearer than the beam plane: lit, not covered
      float ndl = clamp((dot(N, normalize(vec3(-ax * 0.8, 0.6))) + 0.25) / 1.25, 0.0, 1.0);
      if (t > t0 && t < t1) {
        float hw = t * uC1[i].x;
        if (perp < hw) {
          float e = 1.0 - perp / hw;
          float a = 1.0 - uC1[i].w * (t - t0) / (t1 - t0);
          float v = a * min(1.0, e * uC2[i].w);
          float ns = uC2[i].y;
          float lv = clamp(floor(v * ns + 1.0 + (bb - 0.5) * uGlowBand), 1.0, ns);
          if (front) Lc += uCS[i] * uC2[i].z * (lv / ns) * ndl;
          else {
            vec3 bc = uCB[i * 3 + int(lv) - 1];
            float bl = dot(bc, LW);
            if (bl > beamL) { beamL = bl; beamCol = bc; }
          }
        }
      }
      if (front && uC3[i].z > 0.0) {
        vec2 pd = vec2(perp / uC3[i].x, (t - t1) / uC3[i].y);
        float d2 = dot(pd, pd);
        if (d2 < 1.0) { float att = 1.0 - d2; Lc += uCP[i] * uC3[i].z * att * att * ndl; }
      }
    }
  }

  if (cover) {
    vec3 P;
    if (uView == SOLID) {
      float dep = texelFetch(uDepth, px, 0).r;
      vec4 ndc = vec4((vec2(px) + 0.5) / uSize * 2.0 - 1.0, dep * 2.0 - 1.0, 1.0);
      ndc.y = -ndc.y;
      vec4 wp = uInvVP * ndc;
      P = wp.xyz / wp.w;
      dpos = ivec2(floor(P.x), floor(P.z + P.y));
      for (int i = 0; i < MAXL; i++) {
        if (i >= uCount) break;
        vec3 lp = uL0[i].xyz;
        float R = uL0[i].w;
        vec3 Lv = lp - P;
        float d = length(Lv);
        if (d >= R) continue;
        vec3 Ld = Lv / d;
        float att = 1.0 - (d * d) / (R * R); att *= att;
        float ndl = clamp((dot(N, Ld) + 0.25) / 1.25, 0.0, 1.0);
        float spot = 1.0;
        if (uL2[i].w > 0.5) {
          float cd = dot(normalize(vec2(-Ld.x, -Ld.z)), uL2[i].xy);
          spot = smoothstep(uL2[i].z, min(1.0, uL2[i].z + 0.12), cd);
        }
        float sh = 1.0;
        if (uL1[i].w > 0.5) {
          // Contact shadow: a few steps toward the light, compared with the scene depth.
          for (int s = 1; s <= 6; s++) {
            vec3 q = P + Ld * (float(s) * 1.5) + N * 0.5;
            vec4 cq = uVP * vec4(q, 1.0);
            vec3 nq = cq.xyz / cq.w;
            vec2 suv = vec2(nq.x * 0.5 + 0.5, 0.5 - nq.y * 0.5);
            if (suv.x < 0.0 || suv.y < 0.0 || suv.x >= 1.0 || suv.y >= 1.0) break;
            float sd = texelFetch(uDepth, ivec2(suv * uSize), 0).r;
            if (sd < nq.z * 0.5 + 0.5 - 0.0015 && sd < 0.9999) { sh = 0.0; break; }
          }
          if (i == 0) {
            // One shadow map, for the first shadowed light. 3 x 3 compare.
            vec4 lc = uLightVP * vec4(P + N * 0.4, 1.0);
            vec3 ln = lc.xyz / lc.w * 0.5 + 0.5;
            if (ln.x > 0.0 && ln.y > 0.0 && ln.x < 1.0 && ln.y < 1.0 && ln.z < 1.0) {
              float lit = 0.0;
              for (int j = -1; j <= 1; j++) for (int k2 = -1; k2 <= 1; k2++) {
                float md = textureLod(uShadowMap, ln.xy + vec2(float(k2), float(j)) * uShadowTexel, 0.0).r;
                lit += (ln.z - uShadowBias <= md) ? 1.0 : 0.0;
              }
              sh = min(sh, lit / 9.0);
            }
          }
        }
        Lc += uL1[i].rgb * att * ndl * spot * sh;
      }
    } else {
      P = vec3(w, h);
      // Start the ray outside a wall surface: push out along the normal.
      vec2 ps = w + N.xy * 3.0;
      vec2 selfOcc = occAt(w);
      ao = aoAt(ps);
      for (int i = 0; i < MAXL; i++) {
        if (i >= uCount) break;
        vec3 lp = uL0[i].xyz;
        float R = uL0[i].w;
        if (uView == SIDE) lp.z += R * 0.3; // side lamps sit in front of the wall
        vec3 Lv = lp - P;
        float d = length(Lv);
        if (d >= R) continue;
        vec3 Ld = Lv / d;
        float att = 1.0 - (d * d) / (R * R); att *= att;
        float ndl = clamp((dot(N, Ld) + 0.25) / 1.25, 0.0, 1.0);
        float spot = 1.0;
        if (uL2[i].w > 0.5) {
          vec2 dd = normalize(w - uL0[i].xy);
          spot = smoothstep(uL2[i].z, min(1.0, uL2[i].z + 0.12), dot(dd, uL2[i].xy));
        }
        float sh = 1.0;
        if (i < uShadowCount) sh = marchShadow(ps, h, lp, selfOcc);
        Lc += uL1[i].rgb * att * ndl * spot * sh * mix(1.0, ao, 0.35);
      }
      if (uKey0.w > 0.5) {
        Lc += uKeyCol * clamp((dot(N, uKeyDir) + 0.25) / 1.25, 0.0, 1.0);
        // A noshadow shape takes no shadow, unless it also has the receive mask (bit 4): the hero under a wall shadow.
        if (((flg & 2) == 0 || (flg & 16) != 0) && glow < 0.25) {
          // A pixel under a dynamic occluder stands at the occluder's height: it does not shadow itself.
          float hk = h;
          if (uKey1.w > 0.5 && selfOcc.x > 0.5) hk = max(hk, selfOcc.y * 63.75);
          drop = keyShadow(px, hk);
        }
      }
    }
    Lc += uAmb * ao;
  }
  float f = dot(Lc, LW);
  // Soft shoulder: light above 1 is compressed, so a shape under a strong lamp keeps its shading.
  float e = f - 1.0;
  if (e > 0.0) e = e / (1.0 + uKnee * e);
  float s = cover ? base + e * 3.5 : 0.0;
  // Flat steps. The Bayer pattern only shows inside a band of uBand steps around a step boundary, and the
  // band is never wider than uBandPx pixels: where the light changes slowly the band shrinks with it
  // (screen space derivative of the light value; the idea is the one used for anti-aliased step edges).
  // The slope is taken from the light value, not from the step, so a thin shape on a floor (a trace, a seam)
  // gets the same narrow band as the floor round it.
  float band = min(uBand, uBandPx * 3.5 * fwidth(e));
  float gx = min(g * uGlowGain, 1.0);
  float gring = max(uGlowT.y - uGlowT.x, 0.01);
  float gband = min(uGlowBand, uBandPx * fwidth(gx) / gring);
  vec3 col;

  if (!cover) {
    // Empty pixel. Show the clear colour plus the halo of neighbours.
    col = uBg + a2.rgb * glow;
  } else {
    vec3 tint = clamp(Lc / max(f, 0.001), 0.0, 2.5);
    float b = bayer(dpos);
    int stp = int(clamp(floor(s + 0.5 + (b - 0.5) * band), 0.0, 7.0));
    int irow = int(row);
    vec3 albedo = texelFetch(uRamp, ivec2(int(base), irow), 0).rgb;
    vec3 c = texelFetch(uRamp, ivec2(stp, irow), 0).rgb;
    // Key shadow: go down the ramp by whole colours (a short ramp repeats a colour over several steps).
    for (int k = 0; k < 2; k++) {
      if (float(k) >= drop) break;
      vec3 c0 = c;
      for (int j = 0; j < 4; j++) {
        if (stp == 0) break;
        stp--;
        c = texelFetch(uRamp, ivec2(stp, irow), 0).rgb;
        if (c != c0) break;
      }
    }
    // The lit colour never passes the top ramp step of the material (no clip to white).
    vec3 cap = max(texelFetch(uRamp, ivec2(7, irow), 0).rgb, c);
    // Tint by the light colour, then put the brightness of the ramp step back. A warm light on a cool
    // surface must not come out darker than the step it picked.
    float l0 = dot(c, LW);
    c *= mix(vec3(1.0), tint, 0.5);
    c *= clamp(l0 / max(dot(c, LW), 0.0001), 0.5, 2.0);
    c = max(c, albedo * uFloor);
    float rim = pow(1.0 - clamp(N.z, 0.0, 1.0), 2.0) * uRimK;
    c += uRimCol * rim;
    c = min(c, cap);
    // A lamp pixel shows its own colour, and no more than that.
    vec3 em = a2.rgb * glow;
    c = min(max(c, em) + em * 0.15, max(cap, a2.rgb));
    col = c;
  }
  float b2 = bayer(dpos);
  vec3 q = lutQuant(col + (b2 - 0.5) * uSpread);
  // A lamp pixel keeps its own colour. A shape with the noglow mask (bit 3) is never covered by a beam or a halo.
  bool open = glow < 0.25 && (!cover || (flg & 8) == 0);
  // Cone beam. A flat palette colour per step. It only shows where it is brighter than the surface.
  if (beamL > 0.0 && open) {
    vec3 bc = lutQuant(beamCol);
    if (dot(bc, LW) > dot(q, LW)) q = bc;
  }
  // Halo. The halo value picks a ring (0..uGlowSteps). A ring is a palette colour of the lamp's own hue,
  // so a cyan lamp gives a cyan halo on any surface. It is never added to the surface colour.
  if (g > 0.004 && glow < 0.25) {
    int hg = int(hf.g * 255.0 + 0.5);
    // A lamp with the glowover mask also shows its halo on a noglow shape (round 6).
    bool over = cover && (flg & 8) != 0;
    if (!over || (hg & 1) == 1) {
      vec3 hue = vec3(float(hg >> 1) / 127.0, hf.b, 0.0);
      hue.b = max(1.0 - hue.r - hue.g, 0.0);
      hue /= max(max(hue.r, hue.g), max(hue.b, 0.001));
      float gd = gx + (b2 - 0.5) * gband * gring;
      float lv = min(step(uGlowT.x, gd) + step(uGlowT.y, gd) + step(uGlowT.z, gd), uGlowSteps);
      if (lv >= 1.0) {
        float lq = dot(q, LW);
        vec3 gc = lutQuant(hue * (lv < 1.5 ? 0.45 : (lv < 2.5 ? 0.72 : 1.0)));
        // On a surface that is already as bright as this ring, use the next tone up (one step at most),
        // so a lamp on a lit wall still has a halo.
        if (dot(gc, LW) <= lq && lv < 2.5) gc = lutQuant(hue * (lv < 1.5 ? 0.72 : 1.0));
        // On a noglow shape (glowover) the ring is drawn in that upper tone whatever the surface: the body is
        // often brighter than any ring, and the ring must still read.
        if (dot(gc, LW) > lq || over) q = gc;
      }
    }
  }
  outColor = vec4(q, 1.0);
}`;
