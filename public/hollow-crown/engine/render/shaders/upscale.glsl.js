// Upscale (research/rendering.md 2.1, 2.2): from the low-res image to the canvas, shifted by the camera
// remainder (frac * S device pixels), margin cropped. Device pixel x maps to low-res texel coordinate
// x / S + frac + margin.
// Sharp-bilinear (libretro glsl-shaders interpolation/sharp-bilinear, Themaister; the same idea as
// t3ssel8r's pixel-art filtering): inside each texel the colour is flat; only the last device pixel
// across a texel edge blends the two texels, by how much of it each one covers. A whole-number scale
// with no sub-texel shift is the old nearest pick exactly; a scale like 2.5, or the camera's sub-texel
// shift, moves edges by fractions of a device pixel, so texels keep one size (no 2-3-2-3 rows) and a
// pan glides instead of stepping. The four taps are texelFetch (the source stays NEAREST).
export const UPSCALE_FS = `
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec4 uUp;   // S, frac x, frac y, margin
out vec4 oCol;
void main() {
  vec2 lc = gl_FragCoord.xy / uUp.x + uUp.yz + uUp.w;
  vec2 cell = floor(lc), f = lc - cell;
  // the half device pixel round the texel edge, in texels
  float r = 0.5 / uUp.x;
  vec2 w = clamp((f - 1.0 + r) / (2.0 * r), 0.0, 1.0) - clamp((r - f) / (2.0 * r), 0.0, 1.0);
  // w < 0: blend toward the texel before; w > 0: toward the next
  ivec2 hi = textureSize(uSrc, 0) - 1;
  ivec2 t = clamp(ivec2(cell), ivec2(0), hi);
  ivec2 o = ivec2(w.x < 0.0 ? -1 : 1, w.y < 0.0 ? -1 : 1);
  vec2 a = abs(w);
  ivec2 tx = clamp(t + ivec2(o.x, 0), ivec2(0), hi), ty = clamp(t + ivec2(0, o.y), ivec2(0), hi), txy = clamp(t + o, ivec2(0), hi);
  vec3 c = mix(mix(texelFetch(uSrc, t, 0).rgb, texelFetch(uSrc, tx, 0).rgb, a.x),
               mix(texelFetch(uSrc, ty, 0).rgb, texelFetch(uSrc, txy, 0).rgb, a.x), a.y);
  oCol = vec4(c, 1.0);
}`;

// Pass views for setDebug({ pass }) and readPass(). mode picks how the source is shown.
// 0 copy, 1 normal (rg) with material/id hidden, 2 id hash colors, 3 depth packed 24 bit,
// 4 depth gray, 6 material hash colors.
export const VIEW_FS = `
in vec2 vUv;
uniform sampler2D uSrc;
uniform highp sampler2D uDepthSrc;
uniform int uMode;
out vec4 oCol;
vec3 hashColor(uint v) {
  uint h = v * 2654435761u;
  return vec3(float((h >> 8) & 255u), float((h >> 16) & 255u), float((h >> 24) & 255u)) / 255.0;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(uSrc, p, 0);
  oCol = vec4(s.rgb, 1.0);
  if (uMode == 1) oCol = vec4(s.rg, 0.5, 1.0);
  else if (uMode == 2) oCol = vec4(hashColor(uint(s.a * 255.0 + 0.5)), 1.0);
  else if (uMode == 6) oCol = vec4(hashColor(uint(s.b * 255.0 + 0.5) & 31u), 1.0);
  else if (uMode == 3 || uMode == 4) {
    float d = texelFetch(uDepthSrc, p, 0).r;
    if (uMode == 4) { oCol = vec4(vec3(1.0 - d), 1.0); return; }
    uint v = uint(d * 16777215.0 + 0.5);
    oCol = vec4(float(v >> 16) / 255.0, float((v >> 8) & 255u) / 255.0, float(v & 255u) / 255.0, 1.0);
  }
}`;
