// Water pass (research/rendering.md 2.11). Flat water planes drawn after the light pass.
// The pass has no depth attachment; it tests scene depth itself so it can read it.
// Depth below the surface picks one of 4 color bands; a 1 px foam line sits on water pixels next
// to land: a neighbour whose scene is above the plane and whose G-buffer id is terrain (id 1), so
// the bridge, the ring and props in the river get no foam outline (CR-style R0b 5). Glints are stepped
// sparkle pixels keyed to world texels and stepped time; refraction offsets are whole texels.
import { COMMON_GLSL } from './common.glsl.js';

export const WATER_FS = COMMON_GLSL + `
in vec3 vNrm;
in vec3 vWorld;
in vec4 vCol;
in float vFlash;
flat in uvec2 vInfo;
uniform highp sampler2D uDepthTex;
uniform sampler2D uLitTex;
uniform sampler2D uNrmTex;     // G-buffer normal: a = object id
uniform int uFull;           // 1 = full water (refraction, glints), 0 = flat bands
layout(location = 0) out vec4 oLit;
layout(location = 1) out vec4 oInfo;  // band / 3, foam, 0 (b is the effects cover, see index.js), 1

// River ramp (BIBLE 10.1): shallow to deep, and foam.
const vec3 B0 = vec3(0.373, 0.659, 0.753); // #5fa8c0
const vec3 B1 = vec3(0.239, 0.506, 0.549); // #3d818c
const vec3 B2 = vec3(0.184, 0.416, 0.541); // #2f6a8a
const vec3 B3 = vec3(0.122, 0.227, 0.353); // #1f3a5a
const vec3 FOAM = vec3(0.910, 0.984, 1.0);  // #e8fbff
const int TERRAIN = 1;

// Depth (0..1) of the water plane y = h seen through low-res pixel q.
float planeDepth(ivec2 q, float h) {
  vec3 ro = worldAt(vec2(q) + 0.5, 0.0);
  vec3 rd = uCamFwd.xyz;
  vec3 P = ro + rd * ((h - ro.y) / rd.y);
  vec4 c = uViewProj * vec4(P, 1.0);
  return c.z / c.w * 0.5 + 0.5;
}

// Terrain above the water plane at q.
bool bank(ivec2 q, float h) {
  return texelFetch(uDepthTex, q, 0).r < planeDepth(q, h) - 2e-5 && int(texelFetch(uNrmTex, q, 0).a * 255.0 + 0.5) == TERRAIN;
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float scene = texelFetch(uDepthTex, p, 0).r;
  float self = gl_FragCoord.z;
  if (scene < self - 1e-6) discard;            // something stands in front of the water
  float h = vWorld.y;
  float along = scene >= 1.0 ? 99.0 : linDepth(scene - self);
  float below = along * uDepth.z;              // vertical depth under the surface
  int band = below < 0.3 ? 0 : below < 0.8 ? 1 : below < 1.6 ? 2 : 3;
  vec3 col = band == 0 ? B0 : band == 1 ? B1 : band == 2 ? B2 : B3;
  // Light the water like a surface facing up: ambient plus key, banded.
  vec3 key = uKey.rgb * uSunDir.w;
  // At night the light is low; a floor keeps the bands apart (3 or more read at night too).
  col *= max(uSky.rgb * 0.35 + key * (uSunDir.y > 0.3 ? 0.85 : 0.6) + 0.12, vec3(0.42));

  ivec2 a = anchored(p);
  float t = uTime.y;
  vec3 refr = vec3(0.0);
  if (uFull != 0) {
    // Whole-texel refraction offset from a stepped world-space wobble.
    float wob = hash21(floor(vWorld.xz * 2.0) + vec2(floor(t * 2.0), 0.0));
    ivec2 off = ivec2(wob < 0.33 ? -1 : wob < 0.66 ? 0 : 1, 0);
    ivec2 q = clampPix(p + off);
    if (texelFetch(uDepthTex, q, 0).r < self) q = p;
    refr = texelFetch(uLitTex, q, 0).rgb;
  } else {
    refr = texelFetch(uLitTex, p, 0).rgb;
  }
  float mixR = band == 0 ? 0.55 : band == 1 ? 0.3 : band == 2 ? 0.12 : 0.0;
  col = mix(col, refr, mixR);

  // Foam: this water pixel touches the bank (a 4-neighbour of terrain whose scene is above the plane).
  float foam = 0.0;
  ivec2 N[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
  for (int i = 0; i < 4; i++) {
    ivec2 q = clampPix(p + N[i]);
    if (bank(q, h)) foam = 1.0;
  }
  // A second, broken foam pixel steps along the shore over time.
  if (foam == 0.0 && uFull != 0) {
    for (int i = 0; i < 4; i++) {
      ivec2 q = clampPix(p + N[i] * 2);
      if (bayer4(a + ivec2(int(t * 4.0), 0)) < 0.35 && bank(q, h)) foam = 0.5;
    }
  }
  float glint = 0.0;
  if (uFull != 0 && band > 0 && foam == 0.0) {
    float g = hash21(floor(vWorld.xz * 7.0) + vec2(0.0, floor(t * 3.0) * 17.0));
    if (g > 0.994) glint = 1.0;
  }
  vec3 lightCol = key + uSky.rgb * 0.3;
  // Foam color follows the mood's light, with a floor so at night it stays clearly lighter than the
  // shallow band and the line keeps its read (CR-style R0b 5).
  if (foam > 0.0) col = FOAM * clamp(lightCol + 0.25, 0.55, 1.0);
  if (glint > 0.0) col = mix(col, FOAM, 0.8) * clamp(lightCol + 0.4, 0.0, 1.2);
  oLit = vec4(col, 1.0);
  oInfo = vec4(float(band) / 3.0, foam, 0.0, 1.0);
}`;
