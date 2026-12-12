// Lisle Mistcaller, the Fog Warden (BIBLE 4.17). R6, P6A. Marsh blue and slate grey: mist is slate
// smoke squares inside a side ring (no white fill, problem 8), water is slate rings (plain pen rings:
// the cyan soundRing reads as the ally colour).
import { wrap, shell } from '../draw.js';
import { burstRing } from '../common.js';

const WATER = '#9ad8ff', SLATE = '#3a4a5c', DEEP = '#26323e', REED = '#9a8a5a';
const PULL = [WATER, '#56687a', SLATE, DEEP];
const DRIFT = { lead: DEEP, pane: SLATE, pane2: '#56687a', glint: WATER, merid: 6, lats: 2, density: 0.5, spin: 0.6 };
const REED_C = [DEEP, REED, WATER];

export const LISLE_FX = {
  // Q Mist Bank: slate mist hangs in a side ring for 4 s.
  'lisle.q': {
    id: 'lisle.q',
    parts: [
      { t: 0, dur: 4, at: 'point', decal: { shape: 'ring', r: 2.5, color: 'side', alpha: 0.8, dotted: true } },
      { t: 0, dur: 4, at: 'point', decal: { shape: 'circle', r: 2.3, color: DEEP, alpha: 0.35 } },
      { t: 0, dur: 4, emit: 'smokeSquare', rate: 10, at: 'point', y: 0.3, ring: 2.2, dir: 'up' },
      { t: 0, dur: 4, emit: 'water', rate: 4, at: 'point', y: 0.4, ring: 2, dir: 'up' },
    ],
  },
  // W Undertow: a side ring for 0.6 s, then the water pulls inward.
  'lisle.w': {
    id: 'lisle.w',
    parts: [
      { t: 0, dur: 0.6, at: 'point', decal: { shape: 'circle', r: 2, color: 'side', alpha: 0.5, grow: [0.2, 1], rim: true } },
      { t: 0, dur: 0.9, at: 'point', decal: { shape: 'ring', r: 2, color: 'side', alpha: 0.8, dotted: true } },
      { t: 0.6, dur: 0.3, at: 'point', y: 0.2, draw: (pen, x, y, z, u, I) => burstRing(pen, x, y, z, 2 * (1 - u * 0.7), u, I, PULL) },
      { t: 0.6, emit: 'water', n: 16, at: 'point', y: 0.3, ring: 2, dir: 'down' },
      { t: 0.6, dur: 0.25, at: 'point', light: { color: WATER, radius: 2.4, intensity: 1.1, steps: 3 }, fade: 0.7 },
    ],
  },
  // E Drift: a mist shell opens round the ally and clears what held it.
  'lisle.e': {
    id: 'lisle.e',
    parts: [
      { t: 0, dur: 0.5, at: 'target', light: { color: WATER, radius: 1.6, intensity: 0.8, steps: 3, y: 1 }, fade: 0.5 },
      { t: 0, dur: 0.5, at: 'target', draw: (pen, x, y, z, u, I) => shell(pen, x, y, z, 0.6, 1.4 * (1 - u), I, DRIFT) },
      { t: 0, dur: 3, at: 'target', draw: (pen, x, y, z, u, I) => wrap(pen, x, y, z, 0.5, I, REED_C) },
      { t: 0, emit: 'water', n: 14, at: 'target', y: 0.6, ring: 0.4, dir: 'up' },
      { t: 0, dur: 3, emit: 'smallSmoke', rate: 4, at: 'target', y: 0.3, dir: 'up' },
    ],
  },
  // R Drowned Hollow: a wide water band rolls round radius 4 for the zone's time.
  'lisle.r': {
    id: 'lisle.r',
    parts: [
      { t: 0, dur: 5, at: 'point', decal: { shape: 'ring', r: 4, color: 'side', alpha: 0.9, dotted: true } },
      { t: 0, dur: 5, at: 'point', decal: { shape: 'circle', r: 3.8, color: DEEP, alpha: 0.35 } },
      { ground: true, t: 0, dur: 5, at: 'point', draw: (pen, x, y, z, u, I) => { const w = 0.3 + 0.3 * Math.abs(Math.sin(I.t * Math.PI)); pen.ring(x, y + 0.02, z, 3.7, SLATE, false); pen.ring(x, y + 0.02, z, 3.7 - w, '#56687a', false); pen.ring(x, y + 0.02, z, 2.2 + w, DEEP, false); } },
      { t: 0, dur: 5, emit: 'smokeSquare', rate: 12, at: 'point', y: 0.3, ring: 3.6, dir: 'up' },
      { t: 0, dur: 5, at: 'point', light: { color: WATER, radius: 4, intensity: 0.8, steps: 4 }, fade: 0.15 },
      { t: 0, shake: [1, 0.1] },
    ],
  },
};
