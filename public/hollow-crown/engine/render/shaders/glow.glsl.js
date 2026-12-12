// Glow (research/rendering.md 2.9; dual-Kawase after Marius Bjorge, "Bandwidth-Efficient
// Rendering", SIGGRAPH 2015). The seed is cut to half and quarter low res with a 2x2 max whose
// grid is anchored to the world (offset by the camera's texel parity), so the glow does not
// shimmer while panning. A Kawase pass softens each level and sets the halo strength step.
// The halo shape is a stepped max dilation of the seed at low res, at most 2 px (LOCKED.md "Glow"):
// a half-res mask says where it can be non-zero, and the composite takes the max there.
import { COMMON_GLSL } from './common.glsl.js';

// Downsample: src texel grid -> dst, offset o (0 or 1) = parity of the anchored grid.
export const GLOW_DOWN_FS = COMMON_GLSL + `
in vec2 vUv;
uniform sampler2D uSrc;
uniform ivec2 uOff;
out vec4 oCol;
void main() {
  ivec2 h = ivec2(gl_FragCoord.xy);
  ivec2 base = h * 2 - uOff;
  ivec2 sz = textureSize(uSrc, 0) - 1;
  vec4 m = vec4(0.0);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) m = max(m, texelFetch(uSrc, clamp(base + ivec2(x, y), ivec2(0), sz), 0));
  oCol = m;
}`;

// One Kawase step: the texel and its four diagonal neighbours (weights 4, 1, 1, 1, 1), read with
// texelFetch. The taps sit on texel centers, so linear filtering added nothing but float error: in
// SwiftShader the interpolated vUv was off center by a little, the blur changed by 1/255 with the
// camera's texel parity, the composite's 3-step halo strength flipped, and 3 halo pixels in the
// lane-dusk pan changed with no lit change (R2 CR-code 4, shimmer.e2e). Exact reads follow the world grid.
export const GLOW_KAWASE_FS = `
in vec2 vUv;
uniform sampler2D uSrc;
out vec4 oCol;
void main() {
  ivec2 h = ivec2(gl_FragCoord.xy);
  ivec2 sz = textureSize(uSrc, 0) - 1;
  vec4 c = texelFetch(uSrc, h, 0) * 4.0;
  c += texelFetch(uSrc, clamp(h + ivec2(-1, -1), ivec2(0), sz), 0);
  c += texelFetch(uSrc, clamp(h + ivec2(1, -1), ivec2(0), sz), 0);
  c += texelFetch(uSrc, clamp(h + ivec2(-1, 1), ivec2(0), sz), 0);
  c += texelFetch(uSrc, clamp(h + ivec2(1, 1), ivec2(0), sz), 0);
  oCol = c / 8.0;
}`;

// Halo mask at half res (CR-perf R0b 3): a 3 x 3 max over the 2x2-max seed. A half texel that is
// set has an emitter within 2 low-res pixels of some of its pixels; the composite only looks for the
// exact stepped halo there. A quarter of the pixels of the old two full-res 5-tap passes, in one pass.
export const GLOW_MASK_FS = `
in vec2 vUv;
uniform sampler2D uSrc;
out vec4 oCol;
void main() {
  ivec2 h = ivec2(gl_FragCoord.xy);
  ivec2 sz = textureSize(uSrc, 0) - 1;
  float m = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 s = texelFetch(uSrc, clamp(h + ivec2(x, y), ivec2(0), sz), 0).rgb;
    m = max(m, max(s.r, max(s.g, s.b)));
  }
  oCol = vec4(0.0, 0.0, 0.0, m > 0.004 ? 1.0 : 0.0);
}`;
