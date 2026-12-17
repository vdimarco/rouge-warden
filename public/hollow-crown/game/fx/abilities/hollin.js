// Hollin Barkward, the Moss Shell (BIBLE 4.15). R6, P6A. Holly green leaves, red berries and grey
// birch bark; roots and hedges are the existing root shapes (rootRing, wrap) in holly colours. Ground
// areas use the side colour (P4B).
import { rootRing, wrap, slash, shell } from '../draw.js';

const LEAF = '#2c5a3a', LEAF_L = '#4a7a4c', BERRY = '#c8302a', BIRCH = '#8a9080';
const ROOT_C = ['#3a2a20', LEAF, BERRY];
const SPIN = { colors: [BERRY, LEAF_L, LEAF], angle: 360, lift: 0.4, thick: true };
const BARK = { lead: '#3c4238', pane: BIRCH, pane2: '#a8ac9c', glint: BERRY, merid: 6, lats: 3, density: 0.6, spin: 0.2 };

export const HOLLIN_FX = {
  // Q Root Line: a row of roots bursts up along 7 tiles and holds who it hits.
  'hollin.q': {
    id: 'hollin.q',
    parts: [
      { t: 0, dur: 0.4, at: 'origin', light: { color: BERRY, radius: 2, intensity: 0.8, steps: 3 }, fade: 0.6 },
      { t: 0, dur: 0.6, at: 'origin', decal: { shape: 'line', r: 7, width: 1.4, color: 'side', alpha: 0.5, rim: true } },
      ...[1, 2.5, 4, 5.5, 7].map((d, k) => ({ t: 0.04 * k, dur: 0.6, at: 'origin', draw: (pen, x, y, z, u, I) => wrap(pen, x + I.dx * d, y, z + I.dz * d, 0.5, I, ROOT_C) })),
      { t: 0, emit: 'leafGreen', n: 14, at: 'origin', y: 0.3, dir: 'fwd', spread: 0.4 },
      { t: 0, emit: 'dust', n: 10, at: 'origin', y: 0.1, dir: 'fwd' },
    ],
  },
  // W Bark Skin: a birch shell wraps the ally for the shield's 4 s.
  'hollin.w': {
    id: 'hollin.w',
    parts: [
      { t: 0, dur: 0.4, at: 'target', light: { color: BERRY, radius: 1.4, intensity: 0.7, steps: 3, y: 1 }, fade: 0.6 },
      { t: 0, dur: 0.6, at: 'target', draw: (pen, x, y, z, u, I) => shell(pen, x, y, z, 0.6, 1.4 * Math.min(1, u * 4), I, BARK) },
      { t: 0, dur: 4, at: 'target', decal: { shape: 'ring', r: 0.9, color: 'side', alpha: 0.9, dotted: true } },
      { t: 0, emit: 'bark', n: 10, at: 'target', y: 0.8, ring: 0.5, dir: 'out' },
      { t: 0, emit: 'leafGreen', n: 8, at: 'target', y: 1, dir: 'up' },
    ],
  },
  // E Shell Spin: he spins, a ring of holly cuts round him in radius 2.4.
  'hollin.e': {
    id: 'hollin.e',
    parts: [
      { t: 0, dur: 0.3, at: 'source', light: { color: BERRY, radius: 2.4, intensity: 0.9, steps: 3 }, fade: 0.6 },
      { t: 0, dur: 0.25, at: 'source', draw: (pen, x, y, z, u, I) => slash(pen, x, y, z, 1.8, I, u, SPIN) },
      { t: 0, dur: 0.4, at: 'source', decal: { shape: 'ring', r: 2.4, color: 'side', alpha: 0.8, dotted: true } },
      { t: 0, emit: 'leafGreen', n: 20, at: 'source', y: 0.5, ring: 1.6, dir: 'out' },
      { t: 0, emit: 'bleed', n: 6, at: 'source', y: 0.6, ring: 1.2, dir: 'out' },
    ],
  },
  // R Grove Hold: a side ring for 0.6 s, then a ring of roots bursts up and holds everyone inside.
  'hollin.r': {
    id: 'hollin.r',
    parts: [
      { t: 0.6, dur: 1.8, at: 'point', light: { color: BERRY, radius: 3.6, intensity: 0.9, steps: 4 }, fade: 0.2 },
      { t: 0, dur: 2.4, at: 'point', decal: { shape: 'ring', r: 3.5, color: 'side', alpha: 0.9, dotted: true } },
      { t: 0, dur: 0.6, at: 'point', decal: { shape: 'circle', r: 3.5, color: 'side', alpha: 0.5, grow: [0.2, 1] } },
      { ground: true, t: 0.6, dur: 1.8, at: 'point', draw: (pen, x, y, z, u, I) => rootRing(pen, x, y, z, 3.3, Math.min(1, u * 6), I) },
      { t: 0.6, dur: 1.8, at: 'point', draw: (pen, x, y, z, u, I) => wrap(pen, x, y, z, 1.4, I, ROOT_C) },
      { t: 0.6, emit: 'leafGreen', n: 24, at: 'point', y: 0.4, ring: 3, dir: 'up' },
      { t: 0.6, emit: 'dust', n: 16, at: 'point', y: 0.1, ring: 3, dir: 'out' },
      { t: 0.6, shake: [2, 0.14] },
    ],
  },
};
