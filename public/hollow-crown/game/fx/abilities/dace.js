// Dace Kettleback, the Boiler Gunner (BIBLE 4.14). R6, P6A. Copper shells, grey steam squares
// (smokeSquare) and a hot yellow muzzle. The steam vent is grey puffs in a side ring, not a white fill
// (problem 8). Ground areas use the side colour (P4B).
import { shotOrb, streak } from '../draw.js';
import { burstRing } from '../common.js';

const COPPER = '#b8762f', HOT = '#ffd080', IRON = '#2b2b33', STEAM = '#8a8890';
const SHELL = { r: 3, colors: [HOT, COPPER, '#7a4a20'], rim: IRON, streak: 0 };
const BURST = [HOT, COPPER, STEAM, IRON];
const JET = { head: HOT, body: STEAM, dots: COPPER, edge: IRON, tail: 0.8 };

export const DACE_FX = {
  // Q Boiler Shell: a copper shell lobs to the point and bursts, knocking enemies out.
  'dace.q': {
    id: 'dace.q', shot: 'dace.q:shell',
    parts: [
      { t: 0, shot: 'dace.q:shell', length: 10 },
      { t: 0, emit: 'smokeSquare', n: 8, at: 'origin', y: 0.9, dir: 'fwd' },
      { t: 0, dur: 0.12, at: 'source', light: { color: HOT, radius: 1.6, intensity: 1.2, steps: 3, y: 0.9 }, fade: 0.8 },
    ],
  },
  'dace.q:shell': {
    id: 'dace.q:shell', projectile: true, speed: 15, y: 0.9, arc: 2.2, impact: 'dace.q:hit',
    parts: [
      { t: 0, dur: 99, at: 'proj', light: { color: HOT, radius: 1.2, intensity: 0.8, steps: 3, y: 0 }, fade: 0 },
      { t: 0, dur: 99, at: 'proj', draw: (pen, x, y, z, u, I) => shotOrb(pen, x, y, z, I, SHELL) },
      { t: 0, dur: 99, emit: 'smallSmoke', rate: 20, at: 'proj', dir: 'back' },
    ],
  },
  'dace.q:hit': {
    id: 'dace.q:hit',
    parts: [
      { t: 0, dur: 0.25, at: 'point', y: 0.3, draw: (pen, x, y, z, u, I) => burstRing(pen, x, y, z, 1.8, u, I, BURST) },
      { t: 0, emit: 'smokeSquare', n: 14, at: 'point', y: 0.4, ring: 1.2, dir: 'out' },
      { t: 0, emit: 'spark', n: 10, at: 'point', y: 0.4, dir: 'out', lift: 0.6 },
      { t: 0, dur: 0.2, at: 'point', light: { color: HOT, radius: 2.2, intensity: 1.4, steps: 3 }, fade: 0.7 },
      { t: 0, shake: [1, 0.1] },
    ],
  },
  // W Steam Vent: grey steam rises inside a side ring for 4 s.
  'dace.w': {
    id: 'dace.w',
    parts: [
      { t: 0, dur: 4, at: 'point', decal: { shape: 'ring', r: 2.5, color: 'side', alpha: 0.8, dotted: true } },
      { t: 0, dur: 4, at: 'point', decal: { shape: 'circle', r: 2.3, color: IRON, alpha: 0.3 } },
      { t: 0, dur: 4, emit: 'smokeSquare', rate: 12, at: 'point', y: 0.3, ring: 2.2, dir: 'up' },
      { t: 0, dur: 4, emit: 'smallSmoke', rate: 6, at: 'point', y: 0.5, ring: 1.2, dir: 'up' },
      { t: 0, dur: 4, at: 'point', light: { color: COPPER, radius: 2.2, intensity: 0.6, steps: 3, flicker: 0.1 }, fade: 0.15 },
    ],
  },
  // E Pressure Jump: a jet of steam behind him down the dash, a slowing puff where he lands.
  'dace.e': {
    id: 'dace.e',
    parts: [
      { t: 0, dur: 0.3, at: 'source', light: { color: HOT, radius: 1.4, intensity: 0.8, steps: 3, y: 0.6 }, fade: 0.5 },
      { t: 0, dur: 0.3, at: 'origin', y: 0.6, draw: (pen, x, y, z, u, I) => streak(pen, I, x, y, z, x + I.dx * 5, y, z + I.dz * 5, u * 1.4, JET) },
      { t: 0, dur: 0.3, emit: 'smokeSquare', rate: 40, at: 'source', y: 0.6, dir: 'up' },
      { t: 0.3, dur: 0.6, at: 'source', decal: { shape: 'ring', r: 2, color: 'side', alpha: 0.8, dotted: true } },
      { t: 0.3, emit: 'smokeSquare', n: 16, at: 'source', y: 0.3, ring: 1.6, dir: 'out' },
    ],
  },
  // R Long Kettle: a side target ring for 1.2 s, then a falling shell bursts in radius 2.5.
  'dace.r': {
    id: 'dace.r',
    parts: [
      { t: 0, dur: 1.5, at: 'point', decal: { shape: 'ring', r: 2.5, color: 'side', alpha: 0.9, dotted: true } },
      { t: 0, dur: 1.2, at: 'point', decal: { shape: 'circle', r: 2.5, color: 'side', alpha: 0.5, grow: [0.2, 1] } },
      { t: 0, emit: 'smokeSquare', n: 12, at: 'source', y: 1.2, dir: 'up' },
      { t: 0.9, dur: 0.3, at: 'point', draw: (pen, x, y, z, u, I) => shotOrb(pen, x, y + 0.3 + 5 * (1 - u), z, I, SHELL) },
      { t: 1.2, dur: 0.3, at: 'point', y: 0.3, draw: (pen, x, y, z, u, I) => burstRing(pen, x, y, z, 2.5, u, I, BURST) },
      { t: 1.2, emit: 'smokeSquare', n: 26, at: 'point', y: 0.4, ring: 2, dir: 'out', lift: 0.5 },
      { t: 1.2, emit: 'coalBit', n: 14, at: 'point', y: 0.4, dir: 'out', lift: 0.8 },
      { t: 1.2, dur: 0.3, at: 'point', light: { color: HOT, radius: 3.4, intensity: 1.8, steps: 4 }, fade: 0.8 },
      { t: 1.2, dur: 2, at: 'point', decal: { shape: 'scorch', r: 2.5, color: IRON, alpha: 0.45 } },
      { t: 1.2, shake: [2, 0.16] },
    ],
  },
};
