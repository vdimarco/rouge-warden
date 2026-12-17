// Sela Quickwick, the Lamplighter (BIBLE 4.2). Wickstorm follows refs/locked/ui-fx/fx-sela-wickstorm.webp:
// bolts fan out into a 60 degree cone with short flame trails and a hit spark; the engine shifts the
// bolts to candle gold #ffd36b (LOCKED.md). In a match the bolts are sim shots (hook wickBolt);
// `shot` parts make them only when the player runs without the sim (fx viewer, strips).
import { shotOrb } from '../draw.js';
import { burstRing } from '../common.js';

const GOLD = '#ffd36b';
const HIT_RING = ['#ffd27a', '#ffb02e', '#ff8a2a', '#d8602a'];
const BOLT = { r: 4, colors: ['#ffd27a', '#ffb02e', '#ff8a2a'], rim: '#7a1f24', streak: 30, trail: ['#ffd36b', '#ffb02e', '#ff8a2a', '#ff8a2a', '#d8602a', '#5a2e22'] };

export const SELA_FX = {
  // Q Fuse Bolt: a gold bolt; it sticks in the first enemy and pops 0.8 s later in radius 1.5.
  'sela.q': {
    id: 'sela.q',
    shot: 'sela.q:bolt',
    parts: [
      { t: 0, emit: 'spark', n: 6, at: 'origin', y: 1.0, dir: 'fwd' },
      { t: 0, dur: 0.15, at: 'origin', light: { color: GOLD, radius: 1.4, intensity: 1, steps: 3, y: 1 }, fade: 0.8 },
      { t: 0, shot: 'sela.q:bolt', length: 10 },
    ],
  },
  'sela.q:bolt': {
    id: 'sela.q:bolt', projectile: true, speed: 18, y: 1.0, impact: 'sela.q:hit',
    parts: [
      { t: 0, dur: 99, at: 'proj', draw: (pen, x, y, z, u, I) => shotOrb(pen, x, y, z, I, BOLT) },
      { t: 0, dur: 99, emit: 'trailGold', rate: 40, at: 'proj', dir: 'back' },
      { t: 0, dur: 99, at: 'proj', light: { color: GOLD, radius: 1.4, intensity: 1, steps: 3, y: 0 }, fade: 0 },
    ],
  },
  'sela.q:hit': {
    id: 'sela.q:hit',
    parts: [
      { t: 0, emit: 'spark', n: 8, at: 'target', y: 1.0 },
      { t: 0, dur: 0.8, at: 'target', y: 1.0, draw: (pen, x, y, z, u, I) => { // the lit fuse in the target
        if (Math.floor(I.t * 8) % 2 === 0) pen.bb(x, y, z, 0, 0, '#fff1c9', true, 2); else pen.bb(x, y, z, 0, 0, '#ff8a2a', true, 1);
      } },
      { t: 0, dur: 0.8, at: 'target', light: { color: GOLD, radius: 1.2, intensity: 0.9, steps: 3, flicker: 0.2 }, fade: 0 },
      { t: 0.8, dur: 0.06, at: 'target', draw: (pen, x, y, z) => pen.ring(x, y + 0.02, z, 1.5, '#fff1c9', true) },
      { t: 0.8, emit: 'emberRing', n: 22, at: 'target', y: 0.6, ring: 0.2, dir: 'out' },
      { t: 0.8, emit: 'smallSmoke', n: 4, at: 'target', y: 0.8, dir: 'up' },
      { t: 0.8, dur: 0.3, at: 'target', light: { color: '#ffd27a', radius: 2, intensity: 1.6, steps: 4 }, fade: 0.7 },
    ],
  },
  // W Flare: thrown, it burns 6 s and lights radius 6 (the light is the point of it).
  'sela.w': {
    id: 'sela.w',
    parts: [
      { t: 0, dur: 0.3, at: 'point', draw: (pen, x, y, z, u, I) => pen.orb(I.ox + (x - I.ox) * u, y + 1 + 3 * u * (1 - u) * 4, I.oz + (z - I.oz) * u, 1, ['#fff1c9', GOLD], null) },
      { t: 0.3, dur: 5.7, at: 'point', draw: (pen, x, y, z, u, I) => {
        const f = Math.floor(I.t * 12) % 3;
        pen.bb(x, y + 0.1, z, 0, 0, '#5a2e22'); pen.bb(x, y + 0.1, z, 0, 1, '#fff1c9', true); pen.bb(x, y + 0.1, z, 0, 2, f ? GOLD : '#fff1c9', true);
        if (f === 1) pen.bb(x, y + 0.1, z, 1, 2, '#ff8a2a', true); else if (f === 2) pen.bb(x, y + 0.1, z, -1, 3, '#ff8a2a', true);
      } },
      { t: 0.3, emit: 'spark', n: 12, at: 'point', y: 0.2, dir: 'up' },
      { t: 0.3, dur: 5.7, emit: 'flame', rate: 10, at: 'point', y: 0.25, dir: 'up' },
      { t: 0.3, dur: 5.7, emit: 'smallSmoke', rate: 2, at: 'point', y: 0.6, dir: 'up' },
      { t: 0.3, dur: 5.7, at: 'point', light: { color: GOLD, radius: 6, intensity: 1.3, steps: 4, flicker: 0.06 }, fadeIn: 0.05, fade: 0.08 },
      { t: 0.3, dur: 5.7, at: 'point', decal: { shape: 'ring', r: 6, color: 'side', alpha: 0.6, dotted: true } },
    ],
  },
  // E Quick Step: a 3.5 tile dash with a spark trail; the next attack's hand glows.
  'sela.e': {
    id: 'sela.e',
    parts: [
      { t: 0, emit: 'dust', n: 10, at: 'origin', y: 0.1, ring: 0.3, dir: 'out' },
      { t: 0, dur: 0.25, emit: 'trailGold', rate: 120, at: 'source', y: 0.8, spread: 0.3, dir: 'up' },
      { t: 0, dur: 0.25, emit: 'emberSpark', rate: 50, at: 'source', y: 0.4, dir: 'up' },
      { t: 0, dur: 3, at: 'source', y: 1.0, draw: (pen, x, y, z, u, I) => { if (Math.floor(I.t * 6) % 2 === 0) pen.bb(x, y, z, 3, 0, '#ffd27a', true); } },
      { t: 0, dur: 3, at: 'source', light: { color: GOLD, radius: 1.2, intensity: 0.7, steps: 3, y: 1 }, fade: 0.1 },
    ],
  },
  // R Wickstorm: a 2.5 s channel; ten gold bolts fan across a 60 degree cone.
  'sela.r': {
    id: 'sela.r', channel: true, shot: 'sela.r:bolt',
    parts: [
      { t: 0, dur: 0.3, at: 'origin', decal: { shape: 'cone', r: 8, spread: Math.PI / 6, color: 'side', alpha: 0.5, rim: true } },
      { t: 0, dur: 2.5, emit: 'emberSpark', rate: 14, at: 'source', y: 1.0, dir: 'fwd' },
      { t: 0, dur: 2.5, at: 'source', light: { color: GOLD, radius: 2.2, intensity: 1.2, steps: 4, y: 1, flicker: 0.12 }, fade: 0.1 },
      { t: 0.01, every: 0.23, count: 10, parts: [{ t: 0, shot: 'sela.r:bolt', fan: 60, length: 8 }] },
      { t: 0, shake: [1, 0.1] }, // the first volley (P4B: every ultimate shakes)
    ],
  },
  'sela.r:bolt': {
    id: 'sela.r:bolt', projectile: true, speed: 22, y: 1.0, impact: 'sela.r:hit',
    parts: [
      { t: 0, dur: 99, at: 'proj', draw: (pen, x, y, z, u, I) => shotOrb(pen, x, y, z, I, BOLT) },
      { t: 0, dur: 99, emit: 'trailGold', rate: 55, at: 'proj', dir: 'back' },
      { t: 0, dur: 99, at: 'proj', light: { color: GOLD, radius: 1.2, intensity: 0.9, steps: 3, y: 0 }, fade: 0 },
    ],
  },
  'sela.r:hit': {
    id: 'sela.r:hit',
    parts: [
      { t: 0, emit: 'hotFlash', n: 3, at: 'point', y: 1.0 },
      { t: 0, emit: 'spark', n: 12, at: 'point', y: 1.0, dir: null },
      { t: 0, dur: 0.25, at: 'point', y: 1.0, draw: (pen, x, y, z, u, I) => burstRing(pen, x, y, z, 0.8, u, I, HIT_RING) },
      { t: 0, dur: 0.18, at: 'point', light: { color: '#ffd27a', radius: 1.6, intensity: 1.5, steps: 3 }, fade: 0.7 },
    ],
  },
};
