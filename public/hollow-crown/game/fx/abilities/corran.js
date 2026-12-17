// Corran Bellhammer, the Anvil Bell (BIBLE 4.12). R6, P6A. Bell bronze and ember orange; every
// strike is a ring of sound in bronze (plain pen rings, not the violet and cyan soundRing, which reads
// as a team colour), so his areas read as rings, not fills. Ground areas use the side colour (P4B).
// No near-white fills: the brightest pixel is a thin gold edge (problem 8).
import { slash, streak, wrap } from '../draw.js';
import { burstRing } from '../common.js';

const BRONZE = '#c8862f', GOLD = '#ffd27a', EMBER = '#ff8a2a', DARK = '#4a2a18';
const TOLL = { colors: [GOLD, BRONZE, DARK], angle: 70, lift: 0.5, thick: true };
const RUSH = { head: GOLD, body: BRONZE, dots: EMBER, edge: DARK, tail: 0.7 };
const RING_C = ['#9c6a2a', BRONZE, GOLD, DARK];
const ANVIL_C = [DARK, BRONZE, GOLD];

export const CORRAN_FX = {
  // Q Toll Strike: a bronze sound fan rolls out 3.5 tiles in front of him.
  'corran.q': {
    id: 'corran.q',
    parts: [
      { t: 0, dur: 0.25, at: 'source', draw: (pen, x, y, z, u, I) => { slash(pen, x, y, z, 1.6, I, u, TOLL); slash(pen, x, y, z, 2.6, I, Math.max(0, u - 0.2), TOLL); slash(pen, x, y, z, 3.4, I, Math.max(0, u - 0.4), TOLL); } },
      { t: 0, dur: 0.4, at: 'source', decal: { shape: 'cone', r: 3.5, spread: (70 * Math.PI) / 360, color: 'side', alpha: 0.45, rim: true } },
      { t: 0, emit: 'emberSpark', n: 12, at: 'source', y: 0.8, dir: 'fwd', spread: 0.6 },
      { t: 0, dur: 0.2, at: 'source', light: { color: EMBER, radius: 2.2, intensity: 1.2, steps: 3, y: 0.9 }, fade: 0.6 },
    ],
  },
  // W Anvil Ward: a bronze shell of rings wraps him while the shield holds.
  'corran.w': {
    id: 'corran.w',
    parts: [
      { t: 0, dur: 3, at: 'source', draw: (pen, x, y, z, u, I) => wrap(pen, x, y, z, 0.8, I, ANVIL_C) },
      { t: 0, dur: 3, at: 'source', decal: { shape: 'ring', r: 1.1, color: 'side', alpha: 0.8, dotted: true } },
      { t: 0, emit: 'gold', n: 10, at: 'source', y: 1, ring: 0.6, dir: 'up' },
      { t: 0, dur: 3, at: 'source', light: { color: BRONZE, radius: 1.6, intensity: 0.6, steps: 3, y: 1 }, fade: 0.2 },
    ],
  },
  // E Bell Rush: a bronze streak down the 5-tile dash, then a stun ring where he stops.
  'corran.e': {
    id: 'corran.e',
    parts: [
      { t: 0.3, dur: 0.25, at: 'source', light: { color: EMBER, radius: 2, intensity: 1.2, steps: 3 }, fade: 0.7 },
      { t: 0, emit: 'dust', n: 10, at: 'origin', y: 0.1, ring: 0.3, dir: 'out' },
      { t: 0, dur: 0.3, at: 'origin', y: 0.8, draw: (pen, x, y, z, u, I) => streak(pen, I, x, y, z, x + I.dx * 5, y, z + I.dz * 5, u * 1.4, RUSH) },
      { t: 0.3, dur: 0.25, at: 'source', y: 0.2, draw: (pen, x, y, z, u, I) => burstRing(pen, x, y, z, 1.8, u, I, RING_C) },
      { t: 0.3, emit: 'sparkStone', n: 12, at: 'source', y: 0.3, ring: 1.4, dir: 'out' },
      { t: 0.3, shake: [1, 0.1] },
    ],
  },
  // R Great Peal: three bronze sound rings run out to radius 4; everyone inside is stunned.
  'corran.r': {
    id: 'corran.r',
    parts: [
      { t: 0, dur: 0.6, at: 'source', decal: { shape: 'ring', r: 4, color: 'side', alpha: 0.9, dotted: true } },
      { ground: true, t: 0, dur: 0.5, at: 'source', draw: (pen, x, y, z, u) => { const r = 1 + 3 * Math.min(1, u * 1.3); pen.ring(x, y + 0.02, z, r, BRONZE, true); pen.ring(x, y + 0.02, z, r - 0.2, DARK, false); pen.ring(x, y + 0.02, z, r * 0.6, GOLD, true); } },
      { t: 0, dur: 0.3, at: 'source', y: 0.2, draw: (pen, x, y, z, u, I) => burstRing(pen, x, y, z, 4, u, I, RING_C) },
      { t: 0, emit: 'emberRing', n: 24, at: 'source', y: 0.4, ring: 3.6, dir: 'out' },
      { t: 0, emit: 'gold', n: 14, at: 'source', y: 1.4, dir: 'up' },
      { t: 0, dur: 0.3, at: 'source', light: { color: EMBER, radius: 4.4, intensity: 1.6, steps: 4 }, fade: 0.7 },
      { t: 0, shake: [2, 0.18] },
    ],
  },
};
