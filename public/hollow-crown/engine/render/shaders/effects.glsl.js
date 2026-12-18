// Effects pass shaders (research/rendering.md 2.13): particles, ground decals, world UI rects.
// Every effect also writes its cover into the b channel of the water and effects info target
// (oInfo), so the composite matches effect pixels against all palette colors, not a material ramp.
import { COMMON_GLSL } from './common.glsl.js';

// Particles: one quad per particle, size in whole texels, corner snapped to the texel grid.
export const PARTICLE_VS = COMMON_GLSL + `
layout(location = 0) in vec4 iPos;   // x, y, z, size in base texels (times the detail)
layout(location = 1) in vec4 iCol;   // rgb, glow (additive particles feed the glow seed)
out vec4 vCol;
void main() {
  int v = gl_VertexID;
  vec2 corner = vec2((v == 1 || v == 2 || v == 4) ? 1.0 : 0.0, (v == 2 || v == 4 || v == 5) ? 1.0 : 0.0);
  vec4 c = uViewProj * vec4(iPos.xyz, 1.0);
  float sz = max(1.0, floor(iPos.w * uPix.x + 0.5)); // size in base texels -> texels (size.js detail)
  vec2 pix = floor((c.xy / c.w * 0.5 + 0.5) * uLow.xy - sz * 0.5 + 0.5);
  vec2 q = pix + corner * sz;
  gl_Position = vec4(q * uLow.zw * 2.0 - 1.0, c.z / c.w, 1.0);
  vCol = iCol;
}`;
export const PARTICLE_FS = `
in vec4 vCol;
layout(location = 0) out vec4 oLit;
layout(location = 1) out vec4 oSeed;
layout(location = 2) out vec4 oInfo;
void main() {
  oLit = vec4(vCol.rgb, 1.0);
  oSeed = vec4(vCol.rgb * vCol.a, vCol.a);
  oInfo = vec4(0.0, 0.0, 1.0, 0.0);
}`;

// Decals: a ground quad around the decal; each pixel tests the scene point under it (from the depth
// texture), so the mark follows the terrain. Shapes: 0 ring, 1 filled circle, 2 cone, 3 line,
// 4 scorch, 5 feet ring. Rings and edges are 1 px; fills are stepped and dithered, never smooth.
export const DECAL_VS = COMMON_GLSL + `
layout(location = 0) in vec4 iA;   // x, y, z, radius (line: length)
layout(location = 1) in vec4 iB;   // dir x, dir z, inner radius or spread (cos), width
layout(location = 2) in vec4 iC;   // r, g, b, alpha
layout(location = 3) in vec4 iD;   // shape, dotted, flat plane, 0
out vec2 vLocal;
flat out vec4 vA;
flat out vec4 vB;
flat out vec4 vC;
flat out vec4 vD;
void main() {
  int v = gl_VertexID;
  vec2 corner = vec2((v == 1 || v == 2 || v == 4) ? 1.0 : -1.0, (v == 2 || v == 4 || v == 5) ? 1.0 : -1.0);
  float R = iA.w + (iD.x == 6.0 ? 0.32 : 1.0);
  vec3 w = vec3(iA.x + corner.x * R, iA.y, iA.z + corner.y * R);
  gl_Position = uViewProj * vec4(w, 1.0);
  gl_Position.z = -gl_Position.w; // never clipped by depth; the fragment tests the scene itself
  vA = iA; vB = iB; vC = iC; vD = iD;
  vLocal = corner * R;
}`;
export const DECAL_FS = COMMON_GLSL + `
in vec2 vLocal;
flat in vec4 vA;
flat in vec4 vB;
flat in vec4 vC;
flat in vec4 vD;
uniform highp sampler2D uDepthTex;
uniform sampler2D uNrmTex;   // G-buffer normal: b material byte (bit 7 = unit)
uniform int uSkipUnits;
layout(location = 0) out vec4 oCol;
layout(location = 1) out vec4 oInfo;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float d = texelFetch(uDepthTex, p, 0).r;
  if (d >= 1.0) discard;
  // Ground marks stay on the ground: never over a unit's feet or legs (R2 GFX-units; the player mark's ink
  // ring was painting the hero's feet, so the outline there met ink inside the unit).
  if (uSkipUnits != 0 && (int(texelFetch(uNrmTex, p, 0).b * 255.0 + 0.5) & 128) != 0) discard;
  vec3 w = worldAt(vec2(p) + 0.5, d);
  if (abs(w.y - vA.y) > 2.5) discard;
  // Water writes colour but not depth. Sample a well ring on its own
  // horizontal plane, not on the uneven river bed below it. Still keep
  // steps, arches and other props in front of the ring.
  bool flatPlane = vD.z > 0.5;
  if (flatPlane && w.y > vA.y + 0.02) discard;
  vec2 l = flatPlane ? vLocal : w.xz - vA.xz;
  float r = vA.w, dist = length(l);
  float tw = uCamFwd.w * 0.9;           // one texel in world units
  int shape = int(vD.x + 0.5);
  float a = 0.0;
  ivec2 an = anchored(p);
  float bay = bayer4(an);
  if (shape == 6) {
    // Two short bands beneath the feet. Leave cliffs, trees and other
    // models in front of the fighter untouched.
    if (dist > r || abs(w.y - vA.y) > 0.25 || int(texelFetch(uNrmTex, p, 0).a * 255.0 + 0.5) != 1) discard;
    a = dist < 0.68 * r ? 1.0 : 0.58;
  } else if (shape == 0 || shape == 5) {
    if (abs(dist - r) < tw) {
      a = 1.0;
      if (vD.y > 0.5) { float seg = floor(atan(l.y, l.x) * r / (tw * 2.0)); if (mod(seg, 2.0) > 0.5) a = 0.0; }
    }
  } else if (shape == 1) {
    if (dist < r) a = abs(dist - r) < tw ? 1.0 : (bay < 0.5 ? 0.45 : 0.0);
  } else if (shape == 2) {
    vec2 dir = normalize(vB.xy);
    float cs = dot(l, dir) / max(dist, 1e-4);
    if (dist < r && cs > vB.z) {
      bool edge = abs(dist - r) < tw || (cs - vB.z) * dist < tw;
      a = edge ? 1.0 : (bay < 0.5 ? 0.45 : 0.0);
    }
  } else if (shape == 3) {
    vec2 dir = normalize(vB.xy);
    float along = dot(l, dir), side = dot(l, vec2(-dir.y, dir.x));
    float hw = vB.w * 0.5;
    if (along > 0.0 && along < r && abs(side) < hw) {
      bool edge = abs(abs(side) - hw) < tw || r - along < tw;
      a = edge ? 1.0 : (bay < 0.5 ? 0.45 : 0.0);
    }
  } else if (shape == 4) {
    if (dist < r) {
      float n = hash21(floor(w.xz * 7.0));
      a = n < 1.0 - dist / r ? 1.0 : 0.0;
    }
  }
  a *= vC.a;
  if (a <= 0.0) discard;
  oCol = vec4(vC.rgb, a);
  oInfo = vec4(0.0, 0.0, 1.0, a);
}`;

// World UI: solid rects in low-res pixels (bars, 3x5 digits), already snapped on the CPU.
export const RECT_VS = COMMON_GLSL + `
layout(location = 0) in vec4 iR;   // x, y (bottom-left, low-res pixels), w, h
layout(location = 1) in vec4 iC;   // rgba
out vec4 vCol;
void main() {
  int v = gl_VertexID;
  vec2 corner = vec2((v == 1 || v == 2 || v == 4) ? 1.0 : 0.0, (v == 2 || v == 4 || v == 5) ? 1.0 : 0.0);
  vec2 q = iR.xy + corner * iR.zw;
  gl_Position = vec4(q * uLow.zw * 2.0 - 1.0, 0.0, 1.0);
  vCol = iC;
}`;
export const RECT_FS = `
in vec4 vCol;
layout(location = 0) out vec4 oCol;
layout(location = 1) out vec4 oInfo;
void main() { oCol = vCol; oInfo = vec4(0.0, 0.0, 1.0, vCol.a); }`;
