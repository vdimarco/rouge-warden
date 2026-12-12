// Pell Sootstep, the Flue Runner (BIBLE 4.8). R5, P5A. No locked strip: soot is dark grey-violet
// squares, the coal is ember red; every ground area uses the side colour (P4B), so soot never reads as
// a team colour. Shapes come from the existing pen helpers (streak, slash, flameRing, wrap).
import { streak, slash, flameRing, wrap } from '../draw.js';

const COAL = '#ff6a3a', HOT = '#ffd27a', SOOT = '#433d4a';
const STREAK = { head: HOT, body: COAL, dots: SOOT, edge: '#1a171f', tail: 0.7 };
const SWEEP = { colors: [HOT, COAL, SOOT], angle: 300, lift: 0.5, thick: true };
const ROOT_C = ['#433d4a', '#c8402a', '#ffd27a'];

export const PELL_FX = {
  // Q Flue Dash: a coal streak down the line, soot behind.
  'pell.q': {
    id: 'pell.q',
    parts: [
      { t: 0, emit: 'dust', n: 10, at: 'origin', y: 0.1, ring: 0.3, dir: 'out' },
      { t: 0, dur: 0.3, at: 'origin', y: 0.8, draw: (pen, x, y, z, u, I) => streak(pen, I, x, y, z, x + I.dx * 5, y, z + I.dz * 5, u * 1.4, STREAK) },
      { t: 0, dur: 0.3, emit: 'smokeSquare', rate: 40, at: 'source', y: 0.6, spread: 0.3, dir: 'up' },
      { t: 0, dur: 0.3, emit: 'emberSpark', rate: 40, at: 'source', y: 0.8, dir: 'up' },
      { t: 0, dur: 0.3, at: 'source', light: { color: COAL, radius: 1.6, intensity: 1, steps: 3, y: 0.9 }, fade: 0.3 },
    ],
  },
  // W Soot Cloud: the brush spins, a ring of soot and coal sparks.
  'pell.w': {
    id: 'pell.w',
    parts: [
      { t: 0, dur: 0.25, at: 'source', draw: (pen, x, y, z, u, I) => slash(pen, x, y, z, 1.6, I, u, SWEEP) },
      { t: 0, emit: 'smokeSquare', n: 22, at: 'source', y: 0.4, ring: 2.2, spread: 0.4, dir: 'up' },
      { t: 0, emit: 'emberRing', n: 18, at: 'source', y: 0.5, ring: 0.4, dir: 'out' },
      { t: 0, dur: 0.4, at: 'source', decal: { shape: 'ring', r: 2.5, color: 'side', alpha: 0.8, dotted: true } },
      { t: 0, dur: 0.3, at: 'source', light: { color: COAL, radius: 2.6, intensity: 1.2, steps: 3 }, fade: 0.6 },
    ],
  },
  // E Rooftop Hop: a puff where he leaves and where he lands.
  'pell.e': {
    id: 'pell.e',
    parts: [
      { t: 0, emit: 'smokeSquare', n: 12, at: 'origin', y: 0.5, ring: 0.3, dir: 'up' },
      { t: 0, emit: 'emberSpark', n: 8, at: 'origin', y: 0.8, dir: 'up' },
      { t: 0.02, emit: 'dust', n: 10, at: 'source', y: 0.1, ring: 0.4, dir: 'out' },
      { t: 0.02, emit: 'smokeSquare', n: 6, at: 'source', y: 0.5, dir: 'up' },
      // R6 P6A fix: the coal sparks glow, so each puff brings a small stepped pool (fx.e2e check 3)
      { t: 0, dur: 0.2, at: 'origin', light: { color: COAL, radius: 1.2, intensity: 0.7, steps: 3, y: 0.8 }, fade: 0.6 },
      { t: 0.02, dur: 0.2, at: 'source', light: { color: COAL, radius: 1.2, intensity: 0.6, steps: 3, y: 0.5 }, fade: 0.6 },
    ],
  },
  // R Chimney Fall: a dotted side ring at the landing, a trail of soot in the air, then the drop.
  'pell.r': {
    id: 'pell.r',
    land: 'pell.r:land',
    parts: [
      { t: 0, dur: 0.55, at: 'point', decal: { shape: 'ring', r: 2, color: 'side', alpha: 0.9, dotted: true } },
      { t: 0, dur: 0.55, at: 'point', decal: { shape: 'circle', r: 2, color: 'side', alpha: 0.5, grow: [0.2, 1] } },
      { t: 0, dur: 0.5, emit: 'smokeSquare', rate: 40, at: 'source', y: 1.0, dir: 'up' },
      { t: 0, dur: 0.5, emit: 'trailEmber', rate: 50, at: 'source', y: 1.0, dir: 'up' },
      { t: 0, dur: 0.5, at: 'source', light: { color: COAL, radius: 1.4, intensity: 0.7, steps: 3, y: 1 }, fade: 0.3 },
      { t: 0.55, play: 'pell.r:land', at: 'point', solo: true },
    ],
  },
  'pell.r:land': {
    id: 'pell.r:land',
    parts: [
      { t: 0, dur: 0.06, at: 'point', draw: (pen, x, y, z) => { pen.ring(x, y + 0.02, z, 2, '#fff1c9', true); pen.ring(x, y + 0.02, z, 1.8, HOT, true); } },
      { t: 0, emit: 'hotFlash', n: 6, at: 'point', y: 0.5, spread: 0.3 },
      { t: 0, emit: 'smokeSquare', n: 26, at: 'point', y: 0.4, ring: 1.8, spread: 0.5, dir: 'up' },
      { t: 0, emit: 'coalBit', n: 16, at: 'point', y: 0.4, ring: 0.3, dir: 'out', lift: 0.8 },
      { ground: true, t: 0.03, dur: 0.6, at: 'point', draw: (pen, x, y, z, u, I) => flameRing(pen, x, y, z, 2, u, I, { height: 0.5 }) },
      { t: 0, dur: 0.6, at: 'point', draw: (pen, x, y, z, u, I) => wrap(pen, x, y, z, 0.9, I, ROOT_C) },
      { t: 0, dur: 0.3, at: 'point', light: { color: COAL, radius: 3, intensity: 1.8, steps: 4 }, fade: 0.8 },
      { t: 0, dur: 1.2, at: 'point', decal: { shape: 'scorch', r: 2, color: '#1a171f', alpha: 0.5 } },
      { t: 0, shake: [2, 0.15] },
    ],
  },
};
