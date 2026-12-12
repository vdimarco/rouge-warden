// Upscale (research/rendering.md 2.1, 2.2): nearest from the low-res image to the canvas, shifted by
// the camera remainder (frac * S device pixels), margin cropped.
// Device pixel x maps to low-res texel floor(x / S + frac + margin).
export const UPSCALE_FS = `
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec4 uUp;   // S, frac x, frac y, margin
out vec4 oCol;
void main() {
  vec2 lc = gl_FragCoord.xy / uUp.x + uUp.yz + uUp.w;
  ivec2 t = clamp(ivec2(floor(lc)), ivec2(0), textureSize(uSrc, 0) - 1);
  oCol = vec4(texelFetch(uSrc, t, 0).rgb, 1.0);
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
