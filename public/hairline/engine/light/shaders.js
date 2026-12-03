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

// Step 1: emissive extract at half size. A2 = emissive colour, alpha = glow strength k.
// The strongest of the four pixels is kept (not the mean), so a 1 px lamp keeps its strength and its hue.
// The halo strength is pow(k, 0.7) and does not depend on how dark the lamp colour is, so a small
// dim lamp still glows. The colour only gives the hue.
export const FRAG_EXTRACT = HEAD + `
uniform sampler2D uA2;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) * 2;
  vec3 best = vec3(0.0);
  float bs = 0.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    vec4 e = texelFetch(uA2, p + ivec2(i, j), 0);
    float m = max(e.r, max(e.g, e.b));
    if (m > 0.02 && e.a > bs) { bs = e.a; best = e.rgb / m; }
  }
  outColor = vec4(best * pow(bs, 0.7), 1.0);
}`;

// Dual filter, down: 5 taps (Marius Bjorge, ARM, "Bandwidth-efficient rendering", SIGGRAPH 2015).
export const FRAG_DOWN = HEAD + `
uniform sampler2D uSrc;
uniform vec2 uTexel; // 1 / source size
void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0) * uTexel;
  vec3 c = texture(uSrc, uv).rgb * 4.0;
  c += texture(uSrc, uv + vec2(-1.0, -1.0) * uTexel).rgb;
  c += texture(uSrc, uv + vec2( 1.0, -1.0) * uTexel).rgb;
  c += texture(uSrc, uv + vec2(-1.0,  1.0) * uTexel).rgb;
  c += texture(uSrc, uv + vec2( 1.0,  1.0) * uTexel).rgb;
  outColor = vec4(c * 0.125, 1.0);
}`;

// Dual filter, up: 8 taps. The coarse level counts half and the finer level (uAdd) counts in full,
// so the halo is tight: a hot ring at the lamp and a short tail. Result: lv0 + lv1/2 + lv2/4.
export const FRAG_UP = HEAD + `
uniform sampler2D uSrc;
uniform sampler2D uAdd;
uniform vec2 uTexel; // 1 / source size (the smaller one)
uniform vec2 uAddTexel;
void main() {
  vec2 uv = gl_FragCoord.xy * 0.5 * uTexel;
  vec2 t = uTexel;
  vec3 c = texture(uSrc, uv + vec2(-2.0, 0.0) * t).rgb;
  c += texture(uSrc, uv + vec2(-1.0,  1.0) * t).rgb * 2.0;
  c += texture(uSrc, uv + vec2( 0.0,  2.0) * t).rgb;
  c += texture(uSrc, uv + vec2( 1.0,  1.0) * t).rgb * 2.0;
  c += texture(uSrc, uv + vec2( 2.0,  0.0) * t).rgb;
  c += texture(uSrc, uv + vec2( 1.0, -1.0) * t).rgb * 2.0;
  c += texture(uSrc, uv + vec2( 0.0, -2.0) * t).rgb;
  c += texture(uSrc, uv + vec2(-1.0, -1.0) * t).rgb * 2.0;
  c *= (1.0 / 12.0);
  vec3 a = texelFetch(uAdd, ivec2(gl_FragCoord.xy), 0).rgb;
  outColor = vec4(c * 0.5 + a, 1.0);
}`;

// Main light pass. One full screen triangle. Reads the G-buffer, writes palette colours only.
export const FRAG_LIGHT = HEAD + `
#define MAXL 16
#define SIDE 0
#define PLAN 1
#define SOLID 2
uniform sampler2D uA0;      // row, ramp step, material, coverage
uniform sampler2D uA1;      // normal xy, height, flag
uniform sampler2D uA2;      // emissive rgb, glow
uniform sampler2D uDepth;   // solid view only
uniform sampler2D uSdf;     // R16F room SDF in px
uniform sampler2D uOcc;     // RG8 dynamic occluders: covered, height*4
uniform sampler2D uRamp;    // 8 x 64 ramps
uniform sampler2D uLut;     // palette grade LUT
uniform sampler2D uBloom;   // half size bloom
uniform sampler2D uShadowMap; // solid view, light 0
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
uniform float uGlowGain;    // halo strength to band scale
uniform float uGlowBand;    // dither band at a halo band boundary, in bands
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

const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
float bayer(ivec2 p) { return (BAYER[(p.y & 3) * 4 + (p.x & 3)] + 0.5) / 16.0; }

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
  vec3 bloom = textureLod(uBloom, (vec2(px) + 0.5) / uSize, 0.0).rgb * uBloomK;
  float glow = a2.a;
  ivec2 dpos = px;
  vec3 col;

  if (a0.a < 0.5) {
    // Empty pixel. Show the clear colour plus the halo of neighbours.
    col = uBg + a2.rgb * glow;
  } else {
    float row = floor(a0.r * 255.0 + 0.5);
    float base = floor(a0.g * 255.0 / 32.0);
    vec3 N;
    N.xy = a1.rg * 2.0 - 1.0;
    float nz2 = max(0.0, 1.0 - dot(N.xy, N.xy));
    N.z = sqrt(nz2) * (a1.a > 0.25 ? 1.0 : -1.0);
    float h = a1.b * 255.0 / 4.0;
    vec3 P;
    vec3 Lc = vec3(0.0);
    float ao = 1.0;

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
      vec2 w = uOrigin + vec2(px) + 0.5;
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
    }
    Lc += uAmb * ao;
    float f = dot(Lc, vec3(0.299, 0.587, 0.114));
    vec3 tint = clamp(Lc / max(f, 0.001), 0.0, 2.5);
    float s = base + (f - 1.0) * 3.5;
    // Flat steps. The Bayer pattern only shows inside a band of uBand steps around a step boundary.
    float b = bayer(dpos);
    int stp = int(clamp(floor(s + 0.5 + (b - 0.5) * uBand), 0.0, 7.0));
    vec3 albedo = texelFetch(uRamp, ivec2(int(base), int(row)), 0).rgb;
    vec3 c = texelFetch(uRamp, ivec2(stp, int(row)), 0).rgb;
    // Tint by the light colour, then put the brightness of the ramp step back. A warm light on a cool
    // surface must not come out darker than the step it picked.
    const vec3 LW = vec3(0.299, 0.587, 0.114);
    float l0 = dot(c, LW);
    c *= mix(vec3(1.0), tint, 0.5);
    c *= clamp(l0 / max(dot(c, LW), 0.0001), 0.5, 2.0);
    c = max(c, albedo * uFloor);
    float rim = pow(1.0 - clamp(N.z, 0.0, 1.0), 2.0) * uRimK;
    c += uRimCol * rim;
    c = max(c, a2.rgb * glow) + a2.rgb * glow * 0.15;
    col = c;
  }
  float b2 = bayer(dpos);
  vec3 q = lutQuant(col + (b2 - 0.5) * uSpread);
  // Halo. The bloom value picks a band (0..3). A band is a palette colour of the lamp's own hue,
  // so a cyan lamp gives a cyan halo on any surface. It is never added to the surface colour.
  float g = max(bloom.r, max(bloom.g, bloom.b));
  int flg = int(a1.a * 255.0 + 0.5);
  // A lamp pixel keeps its own colour. A shape with the noglow mask (bit 3) is never covered by a halo.
  if (g > 0.004 && glow < 0.25 && (a0.a < 0.5 || (flg & 8) == 0)) {
    vec3 hue = bloom / g;
    float lv = floor(min(g * uGlowGain, 1.0) * 3.0 + 0.5 + (b2 - 0.5) * uGlowBand);
    if (lv >= 1.0) {
      const vec3 LG = vec3(0.299, 0.587, 0.114);
      float lq = dot(q, LG);
      vec3 gc = lutQuant(hue * (lv < 1.5 ? 0.45 : (lv < 2.5 ? 0.72 : 1.0)));
      // On a surface that is already as bright as this band, use the next band up (one step at most),
      // so a lamp on a lit wall still has a halo.
      if (dot(gc, LG) <= lq && lv < 2.5) gc = lutQuant(hue * (lv < 1.5 ? 0.72 : 1.0));
      if (dot(gc, LG) > lq) q = gc;
    }
  }
  outColor = vec4(q, 1.0);
}`;
