// Ysolde Ashreader, the Ember Scribe (BIBLE 4.13). R6, P6A. Ink is dark violet-black, the burn is ember
// orange; burning words are small orange squares (`ember` sparks). Ground areas use the side colour
// (P4B) and stay rings and dark ink, with no bright fill (problem 8).
import { shotOrb, wrap, emberCrown } from '../draw.js';
import { burstRing } from '../common.js';

const INK = '#2a1e30', EMBER = '#ff7a3a', HOT = '#ffd27a', WINE = '#7a3040';
const WORD = { r: 2, colors: [HOT, EMBER, WINE], rim: INK, streak: 3, trail: [EMBER, WINE, INK] };
const BURST = [HOT, EMBER, WINE, INK];
const SEAL_C = [INK, WINE, EMBER];
const MARK_C = [WINE, EMBER, HOT];

export const YSOLDE_FX = {
  // Q Cinder Script: a burning word flies 10 tiles and bursts on the first enemy.
  'ysolde.q': {
    id: 'ysolde.q', shot: 'ysolde.q:shot',
    parts: [
      { t: 0, emit: 'ember', n: 8, at: 'origin', y: 1.2, dir: 'fwd' },
      { t: 0, shot: 'ysolde.q:shot', length: 10 },
      { t: 0, dur: 0.15, at: 'source', light: { color: EMBER, radius: 1.6, intensity: 1, steps: 3, y: 1.2 }, fade: 0.8 },
    ],
  },
  'ysolde.q:shot': {
    id: 'ysolde.q:shot', projectile: true, speed: 17, y: 1.1, impact: 'ysolde.q:hit',
    parts: [
      { t: 0, dur: 99, at: 'proj', draw: (pen, x, y, z, u, I) => shotOrb(pen, x, y, z, I, WORD) },
      { t: 0, dur: 99, emit: 'trailEmber', rate: 30, at: 'proj', dir: 'back' },
      { t: 0, dur: 99, at: 'proj', light: { color: EMBER, radius: 1.2, intensity: 0.8, steps: 3, y: 0 }, fade: 0 },
    ],
  },
  'ysolde.q:hit': {
    id: 'ysolde.q:hit',
    parts: [
      { t: 0, dur: 0.2, at: 'target', light: { color: EMBER, radius: 1.6, intensity: 1.1, steps: 3, y: 0.8 }, fade: 0.7 },
      { t: 0, dur: 0.2, at: 'target', y: 0.8, draw: (pen, x, y, z, u, I) => burstRing(pen, x, y, z, 0.8, u, I, BURST) },
      { t: 0, emit: 'ember', n: 12, at: 'target', y: 0.8, dir: 'out' },
    ],
  },
  // W Hush Seal: an ink ring for 0.5 s, then the seal closes and silences inside radius 2.
  'ysolde.w': {
    id: 'ysolde.w',
    parts: [
      { t: 0, dur: 0.5, at: 'point', decal: { shape: 'circle', r: 2, color: 'side', alpha: 0.5, grow: [0.2, 1], rim: true } },
      { t: 0, dur: 0.9, at: 'point', decal: { shape: 'ring', r: 2, color: 'side', alpha: 0.8, dotted: true } },
      { t: 0.5, dur: 0.25, at: 'point', y: 0.2, draw: (pen, x, y, z, u, I) => burstRing(pen, x, y, z, 2, u, I, BURST) },
      { t: 0.5, dur: 0.6, at: 'point', draw: (pen, x, y, z, u, I) => wrap(pen, x, y, z, 1.4, I, SEAL_C) },
      { t: 0.5, emit: 'ember', n: 16, at: 'point', y: 0.4, ring: 1.8, dir: 'up' },
      { t: 0.5, dur: 0.25, at: 'point', light: { color: EMBER, radius: 2.6, intensity: 1.3, steps: 3 }, fade: 0.7 },
    ],
  },
  // E Ember Mark: a burning ink crown over the marked hero for 4 s.
  'ysolde.e': {
    id: 'ysolde.e',
    parts: [
      { t: 0, dur: 4, at: 'target', light: { color: EMBER, radius: 1.2, intensity: 0.6, steps: 3, y: 2 }, fade: 0.2 },
      { t: 0, emit: 'ember', n: 10, at: 'target', y: 1.2, dir: 'up' },
      { t: 0, dur: 4, at: 'target', y: 2.1, draw: (pen, x, y, z, u, I) => emberCrown(pen, x, y, z, I) },
      { t: 0, dur: 4, at: 'target', draw: (pen, x, y, z, u, I) => wrap(pen, x, y, z, 0.5, I, MARK_C) },
    ],
  },
  // R Burning Page: an ink ring for 0.8 s, then three burning pages fall 0.6 s apart.
  'ysolde.r': {
    id: 'ysolde.r',
    parts: [
      { t: 0, dur: 2.2, at: 'point', decal: { shape: 'ring', r: 3.5, color: 'side', alpha: 0.9, dotted: true } },
      { t: 0, dur: 0.8, at: 'point', decal: { shape: 'circle', r: 3.5, color: 'side', alpha: 0.5, grow: [0.2, 1] } },
      ...[0, 1, 2].flatMap((k) => [
        { t: 0.8 + k * 0.6, dur: 0.3, at: 'point', y: 0.2, draw: (pen, x, y, z, u, I) => burstRing(pen, x, y, z, 3.5, u, I, BURST) },
        { t: 0.8 + k * 0.6, emit: 'ember', n: 20, at: 'point', y: 1.6, ring: 3, dir: 'up' },
        { t: 0.8 + k * 0.6, shake: [1, 0.1] },
      ]),
      { t: 0.8, dur: 1.5, at: 'point', light: { color: EMBER, radius: 4, intensity: 1.2, steps: 4, flicker: 0.12 }, fade: 0.2 },
      { t: 0.8, dur: 3, at: 'point', decal: { shape: 'scorch', r: 3.5, color: INK, alpha: 0.4 } },
    ],
  },
};
