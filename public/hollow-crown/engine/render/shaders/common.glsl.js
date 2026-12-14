// Shared GLSL: the per-frame block, normal packing, the world-anchored Bayer matrix and helpers.
// Frame block layout must match FRAME_LAYOUT (index.js uses it with engine/gl ubo()).
export const FRAME_LAYOUT = [
  ['uViewProj', 'mat4'], ['uInvViewProj', 'mat4'],
  ['uTexelView', 'mat4'],  // view in texel units, no x/y translation
  ['uLow', 'vec4'],        // low-res w, h, 1/w, 1/h (with margin)
  ['uCam', 'vec4'],        // snapped camera texel x, y (whole numbers), frac x, y
  ['uCamFwd', 'vec4'],     // view direction xyz, texelWorld
  ['uSunDir', 'vec4'],     // direction toward the sun/moon xyz, key intensity
  ['uKey', 'vec4'],        // key color rgb, isNight
  ['uSky', 'vec4'], ['uGround', 'vec4'], ['uShadowTint', 'vec4'], ['uHaze', 'vec4'],
  ['uTime', 'vec4'],       // seconds, seconds stepped to 1/8 s, frame dt, 0
  ['uDepth', 'vec4'],      // near, far, pitch sin, pitch cos
  ['uPix', 'vec4'],        // detail (texels a base texel, size.js), unit line width in texels (size.js line), 1 at 'high' (size.js thin), 0
];
export const FRAME_BINDING = 0;

export const FRAME_GLSL = `
layout(std140) uniform Frame {
  mat4 uViewProj; mat4 uInvViewProj; mat4 uTexelView;
  vec4 uLow; vec4 uCam; vec4 uCamFwd; vec4 uSunDir; vec4 uKey;
  vec4 uSky; vec4 uGround; vec4 uShadowTint; vec4 uHaze; vec4 uTime; vec4 uDepth; vec4 uPix;
};
`;

export const COMMON_GLSL = FRAME_GLSL + `
const vec3 INK = vec3(0.0431, 0.0549, 0.1412); // #0b0e24

// Octahedral normal packing (Cigolle et al., JCGT 2014).
vec2 octWrap(vec2 v) { return (1.0 - abs(v.yx)) * vec2(v.x >= 0.0 ? 1.0 : -1.0, v.y >= 0.0 ? 1.0 : -1.0); }
vec2 octEncode(vec3 n) {
  n /= (abs(n.x) + abs(n.y) + abs(n.z));
  vec2 e = n.z >= 0.0 ? n.xy : octWrap(n.xy);
  return e * 0.5 + 0.5;
}
vec3 octDecode(vec2 f) {
  f = f * 2.0 - 1.0;
  vec3 n = vec3(f.x, f.y, 1.0 - abs(f.x) - abs(f.y));
  float t = clamp(-n.z, 0.0, 1.0);
  n.x += n.x >= 0.0 ? -t : t;
  n.y += n.y >= 0.0 ? -t : t;
  return normalize(n);
}

// Pixel coordinate anchored to the world: static things keep the same value while the camera pans.
ivec2 anchored(ivec2 p) { return p + ivec2(uCam.xy); }

// 4x4 Bayer threshold in 0..1 (Obra Dinn lesson: index from world-anchored pixels).
float bayer4(ivec2 a) {
  int x = a.x & 3, y = a.y & 3;
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(m[y * 4 + x]) + 0.5) / 16.0;
}

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

// World position of a low-res pixel centre at depth d (0..1).
vec3 worldAt(vec2 pix, float d) {
  vec4 w = uInvViewProj * vec4(pix * uLow.zw * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return w.xyz / w.w;
}
// Distance from the near plane in world units (ortho depth is linear).
float linDepth(float d) { return d * (uDepth.y - uDepth.x); }

ivec2 clampPix(ivec2 p) { return clamp(p, ivec2(0), ivec2(uLow.xy) - 1); }

// Clip position of a world point for the low-res camera, pixel-stable: camera-space x/y in texels
// are rounded to 1/16 texel before the whole-texel camera position is subtracted. Every step is
// exact in float, and the 1/16 grid is coarser than any rasterizer's subpixel grid (GL requires at
// least 4 subpixel bits), so a static vertex hits the same subpixel spot every frame.
vec4 pixelClip(vec3 w) {
  vec4 v = uTexelView * vec4(w, 1.0);
  vec2 xy = floor(v.xy * 16.0 + 0.5) / 16.0 - uCam.xy;
  float n = uDepth.x, f = uDepth.y;
  return vec4(xy * 2.0 * uLow.zw, (-2.0 * v.z - (f + n)) / (f - n), 1.0);
}

// Small integer hash for stepped sparkle.
float hash21(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p)) + 32768);
  uint h = q.x * 1597334677u ^ q.y * 3812015801u;
  h = (h ^ (h >> 15)) * 2246822519u;
  h ^= h >> 13;
  return float(h & 65535u) / 65535.0;
}
`;
