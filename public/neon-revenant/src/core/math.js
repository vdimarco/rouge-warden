// core/math.js: scalar helpers. Lane B. No allocation anywhere in this file.

export const PI = Math.PI;
export const TAU = Math.PI * 2;

/** Clamp v to [lo, hi]. */
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/** Clamp v to [0, 1]. */
export function saturate(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

/** Linear interpolation. */
export function lerp(a, b, t) { return a + (b - a) * t; }

/** Inverse of lerp; 0 when a === b. */
export function invLerp(a, b, v) { return a === b ? 0 : (v - a) / (b - a); }

/** Map v from [a0, a1] to [b0, b1], clamped. */
export function remap(v, a0, a1, b0, b1) { return b0 + (b1 - b0) * saturate(invLerp(a0, a1, v)); }

/** -1, 0 or 1. */
export function sign(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }

/** Hermite step, 0 at e0 and 1 at e1. */
export function smoothstep(e0, e1, v) {
  const t = saturate(invLerp(e0, e1, v));
  return t * t * (3 - 2 * t);
}

/**
 * Move v toward target by at most maxDelta (>= 0). Never overshoots.
 * The standard accel/decel step: vx = approach(vx, wish, accel * dt).
 */
export function approach(v, target, maxDelta) {
  if (v < target) { v += maxDelta; return v > target ? target : v; }
  if (v > target) { v -= maxDelta; return v < target ? target : v; }
  return target;
}

/**
 * Frame-rate independent exponential smoothing: closes the fraction 1 - exp(-k * dt)
 * of the gap. k is in 1/s; k = 0 does nothing, large k snaps.
 */
export function damp(cur, target, k, dt) {
  return cur + (target - cur) * (1 - Math.exp(-k * dt));
}

/** Wrap an angle to [-PI, PI). */
export function wrapAngle(a) {
  a = (a + PI) % TAU;
  if (a < 0) a += TAU;
  return a - PI;
}

/** Signed shortest difference b - a, in [-PI, PI). */
export function angleDelta(a, b) { return wrapAngle(b - a); }

/** Interpolate from a to b along the shortest arc. The result is not wrapped. */
export function angleLerp(a, b, t) { return a + wrapAngle(b - a) * t; }

/** Move angle a toward b along the shortest arc by at most maxDelta. */
export function angleApproach(a, b, maxDelta) {
  const d = wrapAngle(b - a);
  if (d > maxDelta) return a + maxDelta;
  if (d < -maxDelta) return a - maxDelta;
  return a + d;
}

/** Round half away from zero (Math.round rounds -0.5 to -0). Use for pixel snapping. */
export function roundPx(v) { return v < 0 ? -Math.floor(-v + 0.5) : Math.floor(v + 0.5); }

/** Seconds to whole ticks at 60 Hz, at least 0. */
export function secToTicks(seconds) { const t = Math.round(seconds * 60); return t > 0 ? t : 0; }
