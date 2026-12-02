// core/rng.js: seeded PRNG streams. Lane B.
// Generator: xoshiro128** (Blackman, Vigna). State is 4 x u32 in a Uint32Array per stream.
// Streams are independent: drawing from 'fx' never changes what 'level' returns, so effects
// cannot change level generation for a seed.
// The integer hashes are the ones in contracts.js (same bits as GLSL pvHash*); re-exported here.

import { hashU32, hash2i, hash3i, hashToFloat, RNG_STREAMS } from '../contracts.js';

export { hashU32, hash2i, hash3i, hashToFloat };

/** Words of state per stream. `stream.save(out)` and `stream.load(src)` use exactly this many. */
export const STREAM_STATE_WORDS = 4;

/** FNV-1a over the UTF-16 code units of a string, as u32. Used to derive a stream from its name. */
export function hashString(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * @typedef {object} Stream
 * @property {Uint32Array} s            state, 4 words
 * @property {() => number} u32         uniform integer in [0, 2^32)
 * @property {() => number} float       uniform in [0, 1), 24 bits
 * @property {(lo:number, hi:number) => number} range   uniform in [lo, hi)
 * @property {(n:number) => number} int   uniform integer in [0, n); 0 when n <= 0
 * @property {(p:number) => boolean} chance   true with probability p
 * @property {<T>(arr:T[]) => T} pick   one element; undefined for an empty array
 * @property {(arr:any[]) => void} shuffle   in place, Fisher-Yates
 * @property {(out:Uint32Array, off?:number) => void} save
 * @property {(src:ArrayLike<number>, off?:number) => void} load
 * @property {(seed:number) => void} reseed
 */

/**
 * One xoshiro128** stream seeded from a u32.
 * @param {number} seed
 * @returns {Stream}
 */
export function createStream(seed) {
  const s = new Uint32Array(STREAM_STATE_WORDS);

  function reseed(seedValue) {
    // splitmix32 fills the state; it never yields four zero words for any seed in practice,
    // and the guard below covers the one case xoshiro cannot leave.
    let z = seedValue >>> 0;
    for (let i = 0; i < 4; i++) {
      z = (z + 0x9e3779b9) >>> 0;
      let r = z;
      r = Math.imul(r ^ (r >>> 16), 0x85ebca6b);
      r = Math.imul(r ^ (r >>> 13), 0xc2b2ae35);
      s[i] = (r ^ (r >>> 16)) >>> 0;
    }
    if ((s[0] | s[1] | s[2] | s[3]) === 0) s[0] = 0x9e3779b9;
  }

  function u32() {
    const s1 = s[1];
    const m = Math.imul(s1, 5);
    const result = Math.imul((m << 7) | (m >>> 25), 9) >>> 0;
    const t = s1 << 9;
    s[2] ^= s[0];
    s[3] ^= s1;
    s[1] ^= s[2];
    s[0] ^= s[3];
    s[2] ^= t;
    const s3 = s[3];
    s[3] = (s3 << 11) | (s3 >>> 21);
    return result;
  }

  function float() { return (u32() >>> 8) * (1 / 16777216); }

  function range(lo, hi) { return lo + (hi - lo) * float(); }

  function int(n) {
    if (!(n > 0)) return 0;
    // u32 * n is exact in a double for n < 2^21, which covers every use here.
    return Math.floor(u32() * n * (1 / 4294967296));
  }

  function chance(p) { return float() < p; }

  function pick(arr) { return arr[int(arr.length)]; }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = int(i + 1);
      const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
  }

  function save(out, off = 0) { out[off] = s[0]; out[off + 1] = s[1]; out[off + 2] = s[2]; out[off + 3] = s[3]; }

  function load(src, off = 0) {
    s[0] = src[off]; s[1] = src[off + 1]; s[2] = src[off + 2]; s[3] = src[off + 3];
    if ((s[0] | s[1] | s[2] | s[3]) === 0) s[0] = 0x9e3779b9;
  }

  reseed(seed);
  return { s, u32, float, range, int, chance, pick, shuffle, save, load, reseed };
}

/**
 * @typedef {object} Rng
 * @property {number} seed
 * @property {(name:string) => Stream} stream
 * @property {(seed:number) => void} reseed      reseeds every existing stream
 * @property {() => {seed:number, streams:{[name:string]: number[]}}} serialize   for pv.run (allocates; not a hot path)
 * @property {(obj:{seed:number, streams:{[name:string]: number[]}}) => void} restore
 */

/**
 * A set of named streams derived from one seed. The five standard streams
 * (contracts.RNG_STREAMS) exist from the start; any other name is created on first use.
 * @param {number} seed
 * @returns {Rng}
 */
export function createRng(seed) {
  /** @type {Map<string, Stream>} */
  const streams = new Map();

  function streamSeed(name) { return hash2i(rng.seed | 0, hashString(name) | 0); }

  function stream(name) {
    let st = streams.get(name);
    if (st === undefined) {
      st = createStream(streamSeed(name));
      streams.set(name, st);
    }
    return st;
  }

  function reseed(newSeed) {
    rng.seed = newSeed >>> 0;
    for (const [name, st] of streams) st.reseed(streamSeed(name));
  }

  function serialize() {
    /** @type {{[name:string]: number[]}} */
    const out = {};
    for (const [name, st] of streams) out[name] = [st.s[0], st.s[1], st.s[2], st.s[3]];
    return { seed: rng.seed, streams: out };
  }

  function restore(obj) {
    reseed(obj.seed);
    const saved = obj.streams || {};
    for (const name of Object.keys(saved)) {
      const a = saved[name];
      if (Array.isArray(a) && a.length === STREAM_STATE_WORDS) stream(name).load(a);
    }
  }

  const rng = { seed: seed >>> 0, stream, reseed, serialize, restore };
  for (let i = 0; i < RNG_STREAMS.length; i++) stream(RNG_STREAMS[i]);
  return rng;
}
