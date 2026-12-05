// GLSL sources. WebGL2 (ES 3.00). Nearest filter, no blending, no MSAA.

export const SHAPE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 i0;
layout(location=2) in vec4 i1;
layout(location=3) in vec4 i2;
layout(location=4) in vec4 i3;
layout(location=5) in vec4 i4;
layout(location=6) in vec4 p0;
layout(location=7) in vec4 p1;
layout(location=8) in vec4 p2;
layout(location=9) in vec4 p3;
uniform vec2 uCam;     // snapped camera, whole px
uniform float uZoom;   // whole number
uniform vec2 uSize;
flat out vec4 fA;      // centre x,y (screen px), w, h (screen px)
flat out vec4 fB;      // r, rot, bevel, z
flat out vec4 fC;      // type, row, step, flags
flat out vec4 fD;      // emissive rgb, k
flat out vec4 fE;      // height, material, 0, 0
flat out vec4 fP0; flat out vec4 fP1; flat out vec4 fP2; flat out vec4 fP3;
float snap1(float v, float size) {
  bool odd = mod(floor(size + 0.5), 2.0) == 1.0;
  return odd ? floor(v) + 0.5 : floor(v + 0.5);
}
void main() {
  float w = i0.z * uZoom, h = i0.w * uZoom;
  float rot = i1.y;
  int type = int(i2.x + 0.5);
  // Half size of the quad in the shape's own frame, plus 1 px. A thin long shape gets a thin long quad
  // (round 6; it was a square round the diagonal, so a 400 x 2 strip ran the shape maths on 400 x 400 pixels).
  vec2 he;
  if (type == 1 || type == 4) he = vec2(w, h) * 0.5;        // rounded box; poly (the box of its points)
  else if (type == 0) he = vec2(max(w, h), h) * 0.5;        // capsule: w = length, h = thickness
  else he = vec2(w) * 0.5;                                  // ring, circle: w = diameter
  he += 1.0;
  float sw = w, sh = h;
  float q = floor(rot / 0.2617993878 + 0.5);               // 15 degree steps
  if (abs(mod(q, 12.0)) == 6.0) { sw = h; sh = w; }        // 90 degree turn swaps axes
  vec2 c = (i0.xy - uCam - uSize * 0.5) * uZoom + uSize * 0.5;
  // The centre is snapped by the parity of the size, so the edges of a box land on pixel edges.
  // A poly has no such size: its points are offsets from the centre. Its centre goes to the nearest half px,
  // so a centre given on a whole or a half px stays where it is and the points land where they are given.
  if (type == 4) c = floor(c * 2.0 + 0.5) * 0.5;
  else c = vec2(snap1(c.x, sw), snap1(c.y, sh));
  float cs = cos(rot), sn = sin(rot);
  vec2 lc = aCorner * he;
  vec2 s = c + vec2(cs * lc.x - sn * lc.y, sn * lc.x + cs * lc.y);
  float z = clamp(i1.w, -2000.0, 2000.0);
  gl_Position = vec4(s.x / uSize.x * 2.0 - 1.0, s.y / uSize.y * 2.0 - 1.0, (0.5 - z / 4096.0) * 2.0 - 1.0, 1.0);
  fA = vec4(c, i0.zw * uZoom); fB = i1; fC = i2; fD = i3; fE = i4;
  fP0 = p0; fP1 = p1; fP2 = p2; fP3 = p3;
}`;

export const SHAPE_FS = `#version 300 es
precision highp float;
precision highp int;
flat in vec4 fA; flat in vec4 fB; flat in vec4 fC; flat in vec4 fD; flat in vec4 fE;
flat in vec4 fP0; flat in vec4 fP1; flat in vec4 fP2; flat in vec4 fP3;
uniform vec2 uSize;
uniform float uZoom;
layout(location=0) out vec4 o0;
layout(location=1) out vec4 o1;
layout(location=2) out vec4 o2;
vec2 gP[8];
int gN;
float sdPoly(vec2 p) {
  float d = dot(p - gP[0], p - gP[0]);
  float s = 1.0;
  for (int i = 0, j = gN - 1; i < gN; j = i, i++) {
    vec2 e = gP[j] - gP[i];
    vec2 w = p - gP[i];
    vec2 b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= gP[i].y, p.y < gP[j].y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
  }
  return s * sqrt(d);
}
float sdf(vec2 p, int type, vec2 wh, float r) {
  if (type == 0) {            // capsule: w = length, h = thickness
    float a = max(wh.x * 0.5 - wh.y * 0.5, 0.0);
    return length(vec2(max(abs(p.x) - a, 0.0), p.y)) - wh.y * 0.5;
  } else if (type == 1) {     // rounded box
    float rr = min(r, min(wh.x, wh.y) * 0.5);
    vec2 q = abs(p) - (wh * 0.5 - rr);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rr;
  } else if (type == 2) {     // ring: w = outer diameter, h = thickness
    return abs(length(p) - (wh.x * 0.5 - wh.y * 0.5)) - wh.y * 0.5;
  } else if (type == 3) {     // circle
    return length(p) - wh.x * 0.5;
  }
  return sdPoly(p);
}
void main() {
  vec2 P = gl_FragCoord.xy;
  int type = int(fC.x + 0.5);
  int flags = int(fC.w + 0.5);
  int nm = flags & 3;
  int mask = ((flags >> 2) & 31) | (((flags >> 13) & 3) << 5);
  vec2 fl = vec2(((flags >> 7) & 1) == 1 ? -1.0 : 1.0, ((flags >> 8) & 1) == 1 ? -1.0 : 1.0);
  gN = (flags >> 9) & 15;
  gP[0] = fP0.xy * uZoom; gP[1] = fP0.zw * uZoom; gP[2] = fP1.xy * uZoom; gP[3] = fP1.zw * uZoom;
  gP[4] = fP2.xy * uZoom; gP[5] = fP2.zw * uZoom; gP[6] = fP3.xy * uZoom; gP[7] = fP3.zw * uZoom;
  float cs = cos(fB.y), sn = sin(fB.y);
  mat2 Rm = mat2(cs, sn, -sn, cs);               // local to screen (columns)
  vec2 p = P - fA.xy;
  vec2 lp = (transpose(Rm) * p) * fl;
  float r = fB.x * uZoom;
  float d = sdf(lp, type, fA.zw, r);
  if (d > -0.001) discard;
  float bev = max(fB.z * uZoom, 0.5);
  vec2 n2 = vec2(0.0);
  // The normal is flat away from the edge (sdf: past the bevel; edge: past the edge band). Only pixels near
  // the edge need the gradient, which is four more evaluations of the shape (round 6: same output, less work).
  if ((nm == 0 && -d < bev) || (nm == 1 && -d < min(1.5 * uZoom, bev + 0.5))) {
    float e = 0.5;
    vec2 g = vec2(sdf(lp + vec2(e, 0.0), type, fA.zw, r) - sdf(lp - vec2(e, 0.0), type, fA.zw, r),
                  sdf(lp + vec2(0.0, e), type, fA.zw, r) - sdf(lp - vec2(0.0, e), type, fA.zw, r));
    float gl2 = length(g);
    if (gl2 > 1e-4) {
      g /= gl2;
      g = Rm * (g * fl);
      if (nm == 0) n2 = g * (1.0 - clamp(-d / bev, 0.0, 1.0)) * 0.85;
      else n2 = g * 0.8;
    }
  }
  float hgt = clamp((fE.x + clamp(-d, 0.0, bev)) * 4.0 / 255.0, 0.0, 1.0);
  o0 = vec4(fC.y / 255.0, fC.z / 255.0, fE.y / 255.0, 1.0);
  o1 = vec4(n2 * 0.5 + 0.5, hgt, float(mask | 128) / 255.0);   // bit 7: normal z is positive (the light module reads it)
  o2 = vec4(fD.rgb, fD.a);
}`;

export const FULL_VS = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// Built-in light pass. Used when no lighting module is set. Writes light colour / 2 (RGBA8).
export const LIGHT_FS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D tA0; uniform sampler2D tA1; uniform sampler2D tA2;
uniform vec2 uSize;
uniform int uView;
uniform int uN;
uniform vec4 uLPos[16];    // x, y (screen px), z (height px), radius
uniform vec4 uLCol[16];    // rgb * intensity
uniform vec3 uAmbient;
uniform vec3 uRimColor;
uniform float uRimK;
uniform int uQuality;
out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  vec4 A0 = texelFetch(tA0, t, 0);
  if (A0.a < 0.5) { o = vec4(0.0); return; }
  vec4 A1 = texelFetch(tA1, t, 0);
  vec3 n; n.xy = A1.xy * 2.0 - 1.0; n.z = sqrt(max(1.0 - dot(n.xy, n.xy), 0.0));
  float ph = A1.z * 255.0 / 4.0;
  vec2 P = vec2(float(t.x) + 0.5, float(t.y) + 0.5);
  vec3 acc = uAmbient;
  for (int i = 0; i < 16; i++) {
    if (i >= uN) break;
    vec3 L = vec3(uLPos[i].xy - P, uLPos[i].z - ph);
    float d = max(length(L), 0.001);
    float att = clamp(1.0 - d / uLPos[i].w, 0.0, 1.0);
    att *= att;
    acc += uLCol[i].rgb * att * max(dot(n, L / d), 0.0);
  }
  int flags = int(A1.w * 255.0 + 0.5);
  if ((flags & 1) == 1) {
    vec2 rd = normalize(vec2(0.6, -0.8));
    acc += uRimColor * uRimK * pow(1.0 - n.z, 3.0) * max(dot(n.xy, rd), 0.0);
  }
  int taps = uQuality == 0 ? 4 : 8;
  for (int k = 0; k < 8; k++) {
    if (k >= taps) break;
    float a = float(k) * 0.7853981634;
    vec2 dir = vec2(cos(a), sin(a));
    for (int s = 1; s <= 2; s++) {
      ivec2 q = clamp(t + ivec2(dir * float(s * 3) + 0.5 * sign(dir)), ivec2(0), ivec2(uSize) - 1);
      vec4 e = texelFetch(tA2, q, 0);
      acc += e.rgb * e.a * (s == 1 ? 0.07 : 0.04);
    }
  }
  o = vec4(min(acc, 2.0) * 0.5, 1.0);
}`;

// Resolve: outline from depth, ramp step from light, Bayer 4x4 dither, snap to palette.
export const RESOLVE_FS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D tA0; uniform sampler2D tA1; uniform sampler2D tA2;
uniform sampler2D tDepth; uniform sampler2D tLight;
uniform sampler2D tRamp; uniform sampler2D tPal;
uniform vec2 uSize;
uniform int uPalN;
uniform int uView;        // 0 side, 1 plan, 2 solid
uniform ivec2 uCam;       // used by the world-space dither in solid view
uniform vec3 uClear;
uniform int uOutline;
uniform int uLit;         // 1: tLight already holds final palette colours (lighting module)
uniform float uBand;      // dither band at a ramp step boundary, in steps (0.25 = a quarter step)
out vec4 o;
const int B4[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
const float DEPS = 0.2 / 4096.0;   // a z step of 0.25 or more is a depth jump
vec3 snapPal(vec3 c) {
  vec3 best = vec3(0.0); float bd = 1e9;
  for (int i = 0; i < 64; i++) {
    if (i >= uPalN) break;
    vec3 p = texelFetch(tPal, ivec2(i, 0), 0).rgb;
    vec3 d = c - p;
    float dd = 0.3 * d.r * d.r + 0.59 * d.g * d.g + 0.11 * d.b * d.b;
    if (dd < bd) { bd = dd; best = p; }
  }
  return best;
}
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  ivec2 mx = ivec2(uSize) - 1;
  vec4 A0 = texelFetch(tA0, t, 0);
  float dC = texelFetch(tDepth, t, 0).r;
  bool cover = A0.a > 0.5;
  ivec2 offs[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
  // Outline rule. This pixel becomes outline when a 4-neighbour has the outline flag and
  //   (a) is nearer than this pixel (any z step of 0.25 or more), or
  //   (b) is at the same depth, and its material id is higher than this pixel's (two pieces at one z).
  // The line is drawn on the farther (or lower id) pixel, in ramp[0] of the outlined neighbour.
  float bestD = 2.0; int outRow = -1;
  if (uOutline == 1) {
    int mat = cover ? int(A0.b * 255.0 + 0.5) : -1;
    for (int k = 0; k < 4; k++) {
      ivec2 q = clamp(t + offs[k], ivec2(0), mx);
      vec4 nA0 = texelFetch(tA0, q, 0);
      if (nA0.a < 0.5) continue;
      int nf = int(texelFetch(tA1, q, 0).w * 255.0 + 0.5);
      if ((nf & 1) == 0) continue;
      float nd = texelFetch(tDepth, q, 0).r;
      bool nearer = nd < dC - DEPS;
      bool piece = cover && abs(nd - dC) <= DEPS && int(nA0.b * 255.0 + 0.5) > mat;
      if ((nearer || piece) && nd < bestD) { bestD = nd; outRow = int(nA0.r * 255.0 + 0.5); }
    }
  }
  if (outRow >= 0) { o = vec4(texelFetch(tRamp, ivec2(0, outRow), 0).rgb, 1.0); return; }
  if (uLit == 1) { o = vec4(texelFetch(tLight, t, 0).rgb, 1.0); return; }
  if (!cover) { o = vec4(uClear, 1.0); return; }
  vec4 A1 = texelFetch(tA1, t, 0);
  vec4 A2 = texelFetch(tA2, t, 0);
  vec3 Lc = texelFetch(tLight, t, 0).rgb * 2.0;
  float lum = dot(Lc, vec3(0.3, 0.59, 0.11));
  int fl = int(A1.w * 255.0 + 0.5);
  // Normal jump with no depth jump: 1 px highlight on a convex edge that faces the light side.
  if (uOutline == 1 && (fl & 1) == 1) {
    vec2 n = A1.xy * 2.0 - 1.0;
    for (int k = 0; k < 4; k++) {
      ivec2 q = clamp(t + offs[k], ivec2(0), mx);
      if (abs(texelFetch(tDepth, q, 0).r - dC) < DEPS && texelFetch(tA0, q, 0).a > 0.5) {
        vec2 nn = texelFetch(tA1, q, 0).xy * 2.0 - 1.0;
        if (dot(n - nn, vec2(float(offs[k].x), float(offs[k].y))) < -0.45 && dot(n, vec2(-0.7, -0.7)) > 0.2) lum += 0.25;
      }
    }
  }
  float idxF = (lum + (A0.g - 0.502)) * 7.0;
  ivec2 dp = (uView == 2) ? t + uCam : t;
  float th = (float(B4[(dp.x & 3) + 4 * (dp.y & 3)]) + 0.5) / 16.0;
  // Flat steps. The Bayer pattern only shows inside a band of uBand steps around a step boundary.
  int idx = int(clamp(floor(idxF + 0.5 + (th - 0.5) * uBand), 0.0, 7.0));
  int row = int(A0.r * 255.0 + 0.5);
  vec3 col = texelFetch(tRamp, ivec2(idx, row), 0).rgb;
  float mxc = max(max(Lc.r, Lc.g), max(Lc.b, 0.001));
  vec3 chroma = Lc / mxc;
  float tint = max(max(abs(chroma.r - chroma.g), abs(chroma.g - chroma.b)), abs(chroma.r - chroma.b));
  bool emi = A2.a > 0.02;
  if (emi || tint > 0.04) {
    vec3 c2 = col * mix(vec3(1.0), chroma, 0.6);
    if (emi) c2 = mix(c2, A2.rgb, A2.a);
    col = snapPal(c2);
  }
  o = vec4(col, 1.0);
}`;

// Transition: dither dissolve between a snapshot and the live frame, integer zoom, exposure flash.
export const TRANS_FS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D tLive; uniform sampler2D tSnap; uniform sampler2D tPal;
uniform vec2 uSize;
uniform float uT;          // 0 = snapshot, 1 = live
uniform float uZoomSnap;   // whole number
uniform float uZoomLive;   // whole number
uniform float uFlash;      // 0..1
uniform vec3 uFlashCol;
uniform int uPalN;
out vec4 o;
const int B4[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
vec3 snapPal(vec3 c) {
  vec3 best = vec3(0.0); float bd = 1e9;
  for (int i = 0; i < 64; i++) {
    if (i >= uPalN) break;
    vec3 p = texelFetch(tPal, ivec2(i, 0), 0).rgb;
    vec3 d = c - p;
    float dd = 0.3 * d.r * d.r + 0.59 * d.g * d.g + 0.11 * d.b * d.b;
    if (dd < bd) { bd = dd; best = p; }
  }
  return best;
}
vec3 zoomFetch(sampler2D s, ivec2 t, float z) {
  vec2 half_ = uSize * 0.5;
  vec2 tp = vec2(float(t.x) + 0.5, float(t.y) + 0.5);
  vec2 sp = floor((tp - half_) / z + half_);
  ivec2 q = clamp(ivec2(sp), ivec2(0), ivec2(uSize) - 1);
  return texelFetch(s, q, 0).rgb;
}
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  int bx = t.x & 3, by = t.y & 3;
  float th = (float(B4[bx + 4 * by]) + 0.5) / 16.0;
  vec3 col = (uT > th) ? zoomFetch(tLive, t, uZoomLive) : zoomFetch(tSnap, t, uZoomSnap);
  if (uFlash > 0.001) col = snapPal(mix(col, uFlashCol, uFlash));
  o = vec4(col, 1.0);
}`;

export const BLIT_FS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D tSrc;
uniform vec2 uSize;        // 480, 270
uniform vec4 uView;        // viewport x, y, w, h in device px (bottom-up)
uniform float uScale;
uniform vec2 uShift;       // device px, bottom-up
uniform vec3 uBar;
out vec4 o;
void main() {
  vec2 d = floor(gl_FragCoord.xy) - uView.xy;
  if (d.x < 0.0 || d.y < 0.0 || d.x >= uView.z || d.y >= uView.w) { o = vec4(uBar, 1.0); return; }
  vec2 s = floor((d - uShift) / uScale);
  ivec2 q = clamp(ivec2(s.x, uSize.y - 1.0 - s.y), ivec2(0), ivec2(uSize) - 1);
  o = vec4(texelFetch(tSrc, q, 0).rgb, 1.0);
}`;
