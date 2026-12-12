// Hesper Slagwright, the Foundry Keeper (BIBLE 4.9). R5, P5A. Slag is the molten ramp (lavaPool), the
// kiln ring a flame band (flameRing). Zone edges use the side colour (P4B): her art is warm orange, so
// for an enemy Hesper the outline round each pool is the enemy red-orange and for an ally it is teal.
import { lavaPool, flameRing, beam, wrap } from '../draw.js';

const MOLTEN = '#ffb02e', HOT = '#fff1c9', SLAG = '#e8702a';
const SLAG_COLS = ['#fff1c9', '#ffb02e', '#e8702a', '#9c4a2f', '#5a2e22'];
const BREAK = { core: HOT, edge: MOLTEN, dark: '#5a2e22' };
const ROOT_C = ['#5a2e22', SLAG, MOLTEN];
const R = (a, b, c) => [a, b, c];

export const HESPER_FX = {
  // Q Slag Pour: a gob of slag arcs to the point and spreads into a pool for 4 s.
  'hesper.q': {
    id: 'hesper.q',
    parts: [
      { t: 0, dur: 0.25, at: 'point', draw: (pen, x, y, z, u, I) => pen.orb(I.ox + (x - I.ox) * u, y + 1 + 2.4 * u * (1 - u) * 4, I.oz + (z - I.oz) * u, 2, [HOT, MOLTEN, SLAG], '#5a2e22') },
      { ground: true, t: 0.25, dur: 3.75, at: 'point', draw: (pen, x, y, z, u, I) => lavaPool(pen, x, y, z, 2, u, I, SLAG_COLS) },
      { t: 0.25, dur: 3.75, at: 'point', decal: { shape: 'ring', r: 2, color: 'side', alpha: 0.7, dotted: true } },
      { t: 0.25, emit: 'lava', n: 14, at: 'point', y: 0.2, ring: 0.6, dir: 'out', lift: 0.6 },
      { t: 0.25, dur: 3.75, emit: 'smallSmoke', rate: 3, at: 'point', y: 0.3, ring: 1.6, dir: 'up' },
      { t: 0.25, dur: 3.75, at: 'point', light: { color: SLAG, radius: 2.4, intensity: 1, steps: 3, flicker: 0.08 }, fade: 0.15 },
    ],
  },
  // W Kiln Ring: the ring glows for 0.8 s, then a flame band roots everything inside.
  'hesper.w': {
    id: 'hesper.w',
    parts: [
      { t: 0, dur: 0.8, at: 'point', decal: { shape: 'circle', r: 2.5, color: 'side', alpha: 0.5, grow: [0.2, 1], rim: true } },
      { t: 0, dur: 0.8, at: 'point', light: { color: MOLTEN, radius: 1.6, intensity: 0.7, steps: 3 }, fade: 0 },
      { t: 0.8, dur: 0.06, at: 'point', draw: (pen, x, y, z) => { pen.ring(x, y + 0.02, z, 2.5, HOT, true); pen.ring(x, y + 0.02, z, 2.3, MOLTEN, true); } },
      { ground: true, t: 0.8, dur: R(1.0, 1.25, 1.5), at: 'point', draw: (pen, x, y, z, u, I) => flameRing(pen, x, y, z, 2.5, u, I) },
      { t: 0.8, emit: 'emberRing', n: 26, at: 'point', y: 0.3, ring: 2.4, dir: 'out' },
      { t: 0.8, dur: 0.3, at: 'point', light: { color: MOLTEN, radius: 3.2, intensity: 1.6, steps: 4 }, fade: 0.7 },
    ],
  },
  'hesper.w:root': {
    id: 'hesper.w:root',
    parts: [
      { t: 0, dur: 1, at: 'target', draw: (pen, x, y, z, u, I) => wrap(pen, x, y, z, 0.6, I, ROOT_C) },
      // R6 P6A fix: the slag wrap glows, so it lights the feet it holds (fx.e2e check 3)
      { t: 0, dur: 0.3, at: 'target', light: { color: SLAG, radius: 1.2, intensity: 0.6, steps: 3, y: 0.4 }, fade: 0.8 },
    ],
  },
  // E Firebreak: a line of sparks and a bright beam down the 8-tile line.
  'hesper.e': {
    id: 'hesper.e',
    parts: [
      { t: 0, dur: 0.3, at: 'origin', y: 0.3, draw: (pen, x, y, z, u, I) => beam(pen, x, y, z, 8, I, u, BREAK) },
      { t: 0, dur: 0.6, at: 'origin', decal: { shape: 'line', r: 8, width: 1.6, color: 'side', alpha: 0.5, rim: true } },
      { t: 0, emit: 'spark', n: 24, at: 'origin', y: 0.4, dir: 'fwd', spread: 0.8 },
      { t: 0.05, emit: 'emberSpark', n: 20, at: 'origin', y: 0.6, dir: 'fwd' },
      { t: 0, dur: 0.25, at: 'origin', light: { color: MOLTEN, radius: 2, intensity: 1.2, steps: 3, y: 0.8 }, fade: 0.6 },
    ],
  },
  // R Foundry Floor: a wide slag floor with a flame rim.
  'hesper.r': {
    id: 'hesper.r',
    parts: [
      { t: 0, dur: 0.06, at: 'point', draw: (pen, x, y, z) => pen.ring(x, y + 0.02, z, 4.5, HOT, true) },
      { ground: true, t: 0, dur: R(5, 6, 7), at: 'point', draw: (pen, x, y, z, u, I) => lavaPool(pen, x, y, z, 4.5, u, I, SLAG_COLS) },
      { ground: true, t: 0, dur: R(5, 6, 7), at: 'point', draw: (pen, x, y, z, u, I) => flameRing(pen, x, y, z, 4.5, u, I, { height: 0.6 }) },
      { t: 0, dur: R(5, 6, 7), at: 'point', decal: { shape: 'ring', r: 4.5, color: 'side', alpha: 0.7, dotted: true } },
      { t: 0, emit: 'lava', n: 30, at: 'point', y: 0.2, ring: 2, dir: 'out', lift: 0.7 },
      { t: 0, dur: R(5, 6, 7), emit: 'smokeSquare', rate: 5, at: 'point', y: 0.4, ring: 4, dir: 'up' },
      { t: 0, dur: R(5, 6, 7), at: 'point', light: { color: SLAG, radius: 5, intensity: 1.3, steps: 4, flicker: 0.08 }, fade: 0.15 },
      { t: 0, shake: [1, 0.12] },
    ],
  },
};
