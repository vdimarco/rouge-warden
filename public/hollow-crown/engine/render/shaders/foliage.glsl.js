// Grass blades into the G-buffer (research/rendering.md 2.12; t3ssel8r: blades use the terrain
// normal so the field shades as one surface). One triangle per blade from gl_VertexID.
// Wind sway and trample bend are rounded to whole texels at the tip, so blades never shimmer.
import { COMMON_GLSL } from './common.glsl.js';

export const GRASS_VS = COMMON_GLSL + `
layout(location = 0) in vec4 iA;   // x, y, z, height
layout(location = 1) in vec4 iB;   // terrain normal xyz, phase
layout(location = 2) in vec4 iC;   // rgb, 0
uniform sampler2D uTrample;        // R8 over the map, 1 where units stand
uniform vec4 uTrampleInfo;         // map w, h in world units, wind strength, 0
out vec3 vNrm;
out vec3 vCol;
void main() {
  int v = gl_VertexID;
  float t = uCamFwd.w;
  vec3 base = iA.xyz;
  float tr = texture(uTrample, base.xz / uTrampleInfo.xy).r;
  float h = iA.w * (1.0 - 0.6 * tr);
  float sway = sin(uTime.x * 1.7 + base.x * 0.35 + base.z * 0.21 + iB.w) * 0.12 * uTrampleInfo.z + tr * 0.15;
  sway = floor(sway / t + 0.5) * t;
  vec3 w = v == 0 ? base - vec3(t * 0.75, 0.0, 0.0) : v == 1 ? base + vec3(t * 0.75, 0.0, 0.0) : base + vec3(sway, h, 0.0);
  vNrm = normalize(iB.xyz);
  vCol = iC.rgb * (v == 2 ? 1.0 : 0.82);
  gl_Position = pixelClip(w);
}`;

export const GRASS_FS = COMMON_GLSL + `
in vec3 vNrm;
in vec3 vCol;
layout(location = 0) out vec4 oAlb;
layout(location = 1) out vec4 oNrm;
void main() {
  oAlb = vec4(vCol, 0.0);
  oNrm = vec4(octEncode(vNrm), float(6u | 64u) / 255.0, 1.0 / 255.0); // foliage, no outline, terrain id 1
}`;
