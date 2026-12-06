// Seeded random streams: sfc32 (Chris Doty-Humphrey, PractRand) seeded by splitmix32.
// Each named stream has its own state, so drawing from 'fx' never changes 'sim'.
// Only 32-bit integer math (Math.imul, >>>), so results match in every JS engine.

// FNV-1a, 32 bit.
export function hashSeed(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function splitmix32(st) {
  st[0] = (st[0] + 0x9e3779b9) | 0;
  let z = st[0];
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
  return (z ^ (z >>> 16)) >>> 0;
}

function makeStream(seed) {
  const s = new Uint32Array(4);
  const sm = new Int32Array([seed | 0]);
  for (let i = 0; i < 4; i++) s[i] = splitmix32(sm);
  const next = () => {
    const a = s[0], b = s[1], c = s[2], d = s[3];
    const t = (((a + b) >>> 0) + d) >>> 0;
    s[3] = (d + 1) >>> 0;
    s[0] = b ^ (b >>> 9);
    s[1] = (c + (c << 3)) >>> 0;
    const r = (c << 21) | (c >>> 11);
    s[2] = (r + t) >>> 0;
    return t;
  };
  for (let i = 0; i < 12; i++) next(); // warm up
  const float = () => next() / 4294967296;
  return {
    next,
    float,
    int(a, b) { return a + Math.floor(float() * (b - a + 1)); }, // inclusive
    range(a, b) { return a + float() * (b - a); },
    pick(arr) { return arr[Math.floor(float() * arr.length)]; },
    chance(p) { return float() < p; },
    state() { return [s[0], s[1], s[2], s[3]]; },
    restore(st) { s[0] = st[0]; s[1] = st[1]; s[2] = st[2]; s[3] = st[3]; },
  };
}

export function createRng(seed) {
  const base = seed >>> 0;
  const streams = new Map();
  return {
    seed: base,
    stream(name) {
      let st = streams.get(name);
      if (!st) {
        const m = new Int32Array([(base ^ hashSeed(name)) | 0]);
        st = makeStream(splitmix32(m) ^ Math.imul(base, 0x27d4eb2d));
        streams.set(name, st);
      }
      return st;
    },
  };
}

// Pseudo-random distribution: the chance grows by C after each miss and resets on a hit,
// so the long-run rate is p but streaks are rare. C is found once per p by bisection.
const prdC = new Map();
function rateFor(c) {
  // Expected rate of the process with step c: 1 / expected tries to a hit.
  let pNot = 1, tries = 0;
  for (let n = 1; n <= 10000; n++) {
    const pn = Math.min(1, c * n);
    tries += n * pNot * pn;
    pNot *= 1 - pn;
    if (pn >= 1 || pNot < 1e-15) break;
  }
  return 1 / tries;
}
function cFor(p) {
  let c = prdC.get(p);
  if (c !== undefined) return c;
  let lo = 0, hi = p;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (rateFor(mid) < p) lo = mid; else hi = mid;
  }
  c = (lo + hi) / 2;
  prdC.set(p, c);
  return c;
}
export function prdChance(p, misses) {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  return Math.min(1, cFor(p) * (misses + 1));
}
