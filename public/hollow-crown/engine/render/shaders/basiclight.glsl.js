// Stand-in light pass, used only until engine/light (E3) is attached with setLighting().
// Sun n.l in 3 bands (a 4th highlight band on metal, glass, crystal, water), hue-shifted shadow
// band, banded hemisphere ambient, point lights with falloff in 3 or 4 stepped rings
// (research/rendering.md 2.4). No shadow map. Writes lit color and the glow seed.
import { COMMON_GLSL } from './common.glsl.js';

export const BASICLIGHT_FS = COMMON_GLSL + `
in vec2 vUv;
uniform sampler2D uAlb;
uniform sampler2D uNrm;
uniform highp sampler2D uDepthTex;
uniform highp sampler2D uLights;   // 2 texels per light: (x, y, z, radius), (r, g, b premultiplied, steps)
uniform int uLightCount;
uniform int uLightsOn;
layout(location = 0) out vec4 oLit;
layout(location = 1) out vec4 oSeed;

// Material ids of engine/light ramps.js order: stone 0, brick 1, clay 2, wood 3, cloth 4, moss 5,
// foliage 6, metal 7, glass 8, crystal 9, water 10, skin 11, fur 12, lava 13, ground 14.
bool shiny(uint m) { return m == 7u || m == 8u || m == 9u || m == 10u; }

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float d = texelFetch(uDepthTex, p, 0).r;
  if (d >= 1.0) { oLit = vec4(INK, 1.0); oSeed = vec4(0.0); return; }
  vec4 alb = texelFetch(uAlb, p, 0);
  vec4 nm = texelFetch(uNrm, p, 0);
  vec3 n = octDecode(nm.rg);
  uint mat = uint(nm.b * 255.0 + 0.5) & 31u;
  vec3 w = worldAt(vec2(p) + 0.5, d);
  vec3 L = normalize(uSunDir.xyz);
  float ndl = dot(n, L);
  float band = ndl < 0.12 ? 0.0 : ndl < 0.55 ? 0.55 : 1.0;
  if (shiny(mat) && ndl > 0.92) band = 1.35;
  // Ambient: sky above, ground below, two steps.
  vec3 amb = n.y > 0.35 ? uSky.rgb : uGround.rgb;
  vec3 key = uKey.rgb * uSunDir.w;
  vec3 light = amb * 0.45 + key * band;
  vec3 c = alb.rgb * light;
  // Shadow band: hue moves toward the mood's shadow tint; lit band warms slightly.
  if (band == 0.0) c = mix(c, uShadowTint.rgb * (0.4 + luma(alb.rgb)), 0.35);
  else c *= mix(vec3(1.0), vec3(1.06, 1.0, 0.92), band * 0.5);
  if (uLightsOn != 0) {
    for (int i = 0; i < uLightCount; i++) {
      vec4 a = texelFetch(uLights, ivec2(i * 2, 0), 0);
      vec4 b = texelFetch(uLights, ivec2(i * 2 + 1, 0), 0);
      vec3 dv = a.xyz - w;
      float dist = length(dv);
      if (dist >= a.w) continue;
      float steps = max(b.w, 3.0);
      float att = ceil((1.0 - dist / a.w) * steps) / steps; // stepped rings
      att *= att;
      float ln = dot(n, dv / max(dist, 1e-4));
      float lb = ln < 0.0 ? 0.25 : ln < 0.5 ? 0.6 : 1.0;
      c += alb.rgb * b.rgb * att * lb;
    }
  }
  c += alb.rgb * alb.a * 1.2;
  oLit = vec4(c, 1.0);
  // This fallback has no fog. The seed alpha tells water and the composite that all ground is visible.
  oSeed = vec4(alb.rgb * alb.a, 1.0);
}`;
