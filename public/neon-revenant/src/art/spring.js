// art/spring.js: closed-form critically damped springs. Lane G. No allocation.
//
// A spring is two floats in a caller-owned array: state[i] = value, state[i + 1] = velocity.
// The step is the exact solution of x'' = -w^2 (x - target) - 2 w x' with w = 2 / smoothTime,
// so it never overshoots a fixed target, is stable for any dt, and two half steps equal one
// whole step.

const PI = Math.PI, TAU = Math.PI * 2;

/**
 * Advance the spring at state[i], state[i + 1] toward `target`.
 * @param {Float32Array|Float64Array} state
 * @param {number} i index of the value; the velocity is at i + 1
 * @param {number} target
 * @param {number} smoothTime seconds; about the time to close 85% of the gap. <= 0 snaps.
 * @param {number} dt seconds
 * @returns {number} the new value
 */
export function springDamp(state, i, target, smoothTime, dt) {
  if (!(smoothTime > 1e-5)) { state[i] = target; state[i + 1] = 0; return target; }
  if (!(dt > 0)) return state[i];
  const w = 2 / smoothTime;
  const e = Math.exp(-w * dt);
  const d = state[i] - target;
  const j = state[i + 1] + w * d;
  const x = target + (d + j * dt) * e;
  state[i] = x;
  state[i + 1] = (state[i + 1] - w * j * dt) * e;
  return state[i];   // the stored value (float32 in a Float32Array), so a dt = 0 call returns the same number
}

/** Same as springDamp for an angle: goes the short way round. The value is not wrapped. */
export function springDampAngle(state, i, target, smoothTime, dt) {
  let d = (target - state[i] + PI) % TAU;
  if (d < 0) d += TAU;
  return springDamp(state, i, state[i] + d - PI, smoothTime, dt);
}

/** Add an impulse to the velocity of the spring at i. */
export function springKick(state, i, velocity) { state[i + 1] += velocity; }
