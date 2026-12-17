// Utility AI: each option scores the product of its considerations, each an input mapped through a
// response curve to 0..1. Scores get the make-up factor for the number of considerations, and the
// current option gets a hysteresis bonus (default +15%) so bots do not flip every think.
// Sources: Dave Mark and Kevin Dill, "Improving AI Decision Modeling Through Utility Theory" (GDC 2010);
// Dave Mark, "Building a Better Centaur: AI at Massive Scale" (GDC 2015), Infinite Axis Utility System.
import { cosT } from '../core/index.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// exp() from + - * / only, so curves give the same bits in every JS engine (replays).
const LN2 = 0.6931471805599453;
function expD(x) {
  if (x > 700) x = 700; else if (x < -700) x = -700;
  const k = Math.round(x / LN2);
  const r = x - k * LN2;
  // Taylor series on |r| <= 0.35
  let term = 1, sum = 1;
  for (let n = 1; n < 18; n++) { term = term * r / n; sum += term; }
  let p = 1, b = 2, e = k < 0 ? -k : k;
  while (e > 0) { if (e & 1) p *= b; b *= b; e >>= 1; }
  return k < 0 ? sum / p : sum * p;
}

// type: linear { m, b } | quad { k } (x^k) | logistic { k, x0 } | step { at } | sine {} (smooth 0..1)
export function curve(type, p = {}) {
  switch (type) {
    case 'linear': { const m = p.m === undefined ? 1 : p.m, b = p.b || 0; return (x) => clamp01(m * x + b); }
    case 'quad': {
      const k = p.k === undefined ? 2 : p.k;
      return (x) => { x = clamp01(x); let v = 1; for (let i = 0; i < k; i++) v *= x; return clamp01(v); };
    }
    case 'logistic': { const k = p.k === undefined ? 10 : p.k, x0 = p.x0 === undefined ? 0.5 : p.x0; return (x) => clamp01(1 / (1 + expD(-k * (x - x0)))); }
    case 'step': { const at = p.at === undefined ? 0.5 : p.at; return (x) => (x >= at ? 1 : 0); }
    case 'sine': return (x) => clamp01(0.5 - 0.5 * cosT(clamp01(x) * Math.PI));
  }
  throw new Error('unknown curve ' + type);
}

// profile: { hysteresis = 0.15, options: [{ name, weight = 1, considerations: [{ input(ctx, self, bb) -> 0..1, curve }] }] }
export function createBrain(profile) {
  const options = profile.options.map((o) => ({
    name: o.name, weight: o.weight === undefined ? 1 : o.weight, considerations: o.considerations || [], data: o,
  }));
  return {
    options,
    scores: new Float64Array(options.length),
    hysteresis: profile.hysteresis === undefined ? 0.15 : profile.hysteresis,
    current: null, currentIndex: -1,
  };
}

// Score every option and keep the best (ties: the first). Returns the chosen option.
export function scoreOptions(brain, ctx, self, bb) {
  const opts = brain.options;
  let best = -1, bestScore = -1;
  for (let k = 0; k < opts.length; k++) {
    const o = opts[k], cs = o.considerations, n = cs.length;
    const mod = n > 0 ? 1 - 1 / n : 0;
    let score = o.weight;
    for (let c = 0; c < n && score > 0; c++) {
      let v = clamp01(cs[c].curve(cs[c].input(ctx, self, bb)));
      v += (1 - v) * mod * v;
      score *= v;
    }
    brain.scores[k] = score;
    if (k === brain.currentIndex) score *= 1 + brain.hysteresis;
    if (score > bestScore) { bestScore = score; best = k; }
  }
  brain.currentIndex = best;
  brain.current = best >= 0 ? opts[best].name : null;
  return best >= 0 ? opts[best] : null;
}
