// Seeded random numbers. mulberry32. Same seed, same stream, on every machine.
// Test vector: seed 1 gives 0.6270739406, 0.0027357212, 0.5274470400.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Hash a string to a 32-bit seed (FNV-1a). Use it for lot ids.
export function hashSeed(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

// Make a generator object. Use one per purpose (rooms, loot, fx).
// reseed(seed) restarts the stream in place, so every holder of this object sees the new stream.
export function createRng(seed) {
  const toSeed = (v) => (typeof v === 'string' ? hashSeed(v) : v >>> 0);
  let gen = mulberry32(toSeed(seed));
  const next = () => gen();
  return {
    seed: toSeed(seed),
    next,
    float: next,
    // Same as a new createRng(seed), but keeps this object. Returns it.
    reseed(v) { this.seed = toSeed(v); gen = mulberry32(this.seed); return this; },
    range(lo, hi) { return lo + (hi - lo) * next(); },
    int(lo, hi) { return lo + Math.floor((hi - lo + 1) * next()); }, // both ends included
    chance(p) { return next() < p; },
    pick(arr) { return arr[Math.floor(next() * arr.length)]; },
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    },
    // Child generator. Does not disturb this stream beyond one draw.
    fork() { return createRng((next() * 4294967296) >>> 0); },
  };
}
