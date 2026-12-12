// Table sine, cosine, atan2 and angle wrap for the sim's hot loops, in a form that never boxes.
// V8 passes call arguments and return values as tagged values, so a fractional number that goes into
// or out of a call it did not inline becomes a new heap number. These functions take a Float64Array
// and an index: the input is read from S[o] (and S[o + 1]) and the result is written to S[o].
// Whether V8 inlines them or not, no number crosses the call.
//
// The tables are a copy of the builders in core/math.js (E1): the same + - * / and Math.sqrt steps in
// the same order, so the bits are the same, and so are sinT, cosT, atan2T and wrapAngle.
// qa/hollow-crown/sim.test.mjs checks every function against core on many inputs.
// Request to E1: export the two tables (or scratch forms like these) so this copy can go.
import { PI, TAU } from '../core/index.js';

const HALF_PI = 1.5707963267948966;
const N = 4096;

function sinSeries(x) {
  const x2 = x * x;
  let term = x, sum = x;
  for (let k = 1; k <= 11; k++) {
    term = (-term * x2) / ((2 * k) * (2 * k + 1));
    sum += term;
  }
  return sum;
}
function atanSeries(t) {
  let u = t / (1 + Math.sqrt(1 + t * t));
  u = u / (1 + Math.sqrt(1 + u * u));
  const u2 = u * u;
  let p = u, sum = u;
  for (let k = 1; k <= 14; k++) {
    p *= -u2;
    sum += p / (2 * k + 1);
  }
  return 4 * sum;
}

const SIN = new Float64Array(N + 1);
for (let i = 0; i <= N; i++) {
  const a = (i / N) * TAU;
  let v;
  if (a <= HALF_PI) v = sinSeries(a);
  else if (a <= 3 * HALF_PI) v = sinSeries(PI - a);
  else v = sinSeries(a - TAU);
  SIN[i] = v;
}
const ATAN = new Float64Array(N + 1);
for (let i = 0; i <= N; i++) ATAN[i] = atanSeries(i / N);
const SCALE = N / TAU;

// S[o] = sinT(S[o])
export function sinQ(S, o) {
  let x = S[o] * SCALE;
  x -= Math.floor(x / N) * N;
  const i = Math.floor(x);
  const f = x - i;
  S[o] = SIN[i] + (SIN[i + 1] - SIN[i]) * f;
}

// S[o] = cosT(S[o])
export function cosQ(S, o) {
  let x = (S[o] + HALF_PI) * SCALE;
  x -= Math.floor(x / N) * N;
  const i = Math.floor(x);
  const f = x - i;
  S[o] = SIN[i] + (SIN[i + 1] - SIN[i]) * f;
}

// S[o] = atan2T(S[o], S[o + 1]) (y first, as Math.atan2)
export function atan2Q(S, o) {
  const y = S[o], x = S[o + 1];
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y;
  if (ax === 0 && ay === 0) { S[o] = 0; return; }
  const swap = ay > ax;
  const t = (swap ? ax / ay : ay / ax) * N;
  const i = Math.floor(t);
  const r = i >= N ? ATAN[N] : ATAN[i] + (ATAN[i + 1] - ATAN[i]) * (t - i);
  let a = swap ? HALF_PI - r : r;
  if (x < 0) a = PI - a;
  S[o] = y < 0 ? -a : a;
}

// S[o] = wrapAngle(S[o]), to [-pi, pi)
export function wrapQ(S, o) {
  const a = S[o];
  S[o] = a - Math.floor((a + PI) / TAU) * TAU;
}
