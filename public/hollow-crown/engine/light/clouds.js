// Scrolling cloud shadows in world space (Day and Dawn, BIBLE 9.1). Banded: a point is either under a
// cloud or not, so the sun term drops one band, never a soft gradient.
// The light pass includes CLOUDS_GLSL and calls cloudMask(worldXZ).

export const CLOUD_DEFAULTS = Object.freeze({ scale: 0.045, wind: [0.55, 0.25], coverage: 0.62, dim: 0.35 });

// uClouds = (scale, offsetX, offsetZ, coverage); uCloudDim = how much of the sun a cloud takes (0 = off).
export const CLOUDS_GLSL = `
uniform vec4 uClouds;
uniform float uCloudDim;
float cloudHash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float cloudNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = cloudHash(i), b = cloudHash(i + vec2(1.0, 0.0)), c = cloudHash(i + vec2(0.0, 1.0)), d = cloudHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
// 1 in sun, 1 - uCloudDim under a cloud.
float cloudMask(vec2 xz) {
  if (uCloudDim <= 0.0) return 1.0;
  vec2 p = xz * uClouds.x + uClouds.yz;
  float n = 0.65 * cloudNoise(p) + 0.35 * cloudNoise(p * 2.3 + 7.1);
  return n > uClouds.w ? 1.0 - uCloudDim : 1.0;
}`;

// createClouds(opts) -> { uniforms(time, strength) -> Float32Array(4), dim(strength) }
// Hash after Dave Hoskins, "Hash without Sine" (shadertoy 4djSRW): no sin, so it stays stable on phones.
export function createClouds(opts = {}) {
  const c = Object.assign({}, CLOUD_DEFAULTS, opts);
  const u = new Float32Array(4);
  return {
    params: c,
    uniforms(time) {
      u[0] = c.scale; u[1] = time * c.wind[0] * c.scale; u[2] = time * c.wind[1] * c.scale; u[3] = c.coverage;
      return u;
    },
    dim(strength) { return c.dim * Math.max(0, Math.min(1, strength)); },
  };
}
