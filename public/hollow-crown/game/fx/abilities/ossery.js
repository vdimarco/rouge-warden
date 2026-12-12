// Ossery, the Seed Mortar (BIBLE 4.11). R5, P5A. Seeds are amber shells with a teal glow (shotOrb);
// burrs are short spikes on the ground (wrap); Thornfall drops five volleys inside a side-coloured ring.
import { shotOrb, wrap, rootRing } from '../draw.js';
import { burstRing } from '../common.js';

const SEED = '#d8a040', GLOW = '#7af2c0', TEAL = '#5ff2e0', BARK = '#3a2a20';
const POD = { r: 3, colors: ['#f2c46a', SEED, '#9c6a2a'], rim: BARK, streak: 0 };
const BURST = ['#f2c46a', SEED, '#7af2c0', '#2f5a55'];
const BURR_C = [BARK, '#5a4433', SEED];

// A volley: a pod falls on a spot inside the circle (hash of the volley and the slot), then bursts.
function volley(k) {
  const parts = [];
  for (let j = 0; j < 5; j++) {
    const a = (j * 72 + k * 31) * Math.PI / 180, r = j === 0 ? 0 : 2.6;
    const dx = Math.cos(a) * r, dz = Math.sin(a) * r, t0 = 1.0 + k * 0.3;
    parts.push({ t: t0 - 0.25, dur: 0.25, at: 'point', draw: (pen, x, y, z, u, I) => shotOrb(pen, x + dx, y + 0.3 + 4 * (1 - u), z + dz, I, POD) });
    parts.push({ t: t0, dur: 0.2, at: 'point', draw: (pen, x, y, z, u, I) => burstRing(pen, x + dx, y + 0.3, z + dz, 1.1, u, I, BURST) });
  }
  parts.push({ t: 1.0 + k * 0.3, emit: 'sparkStone', n: 14, at: 'point', y: 0.3, ring: 3, dir: 'out', lift: 0.6 });
  parts.push({ t: 1.0 + k * 0.3, shake: [1, 0.08] });
  return parts;
}

export const OSSERY_FX = {
  // Q Seed Lob: a pod arcs to the point and bursts in radius 1.8.
  'ossery.q': {
    id: 'ossery.q', shot: 'ossery.q:pod',
    parts: [
      { t: 0, shot: 'ossery.q:pod', length: 11 },
      { t: 0, emit: 'smallSmoke', n: 6, at: 'source', y: 1.6, dir: 'up' },
      { t: 0, emit: 'sparkTeal', n: 6, at: 'source', y: 1.6, dir: 'up' },
      { t: 0, dur: 0.15, at: 'source', light: { color: GLOW, radius: 1.6, intensity: 1, steps: 3, y: 1.6 }, fade: 0.8 },
    ],
  },
  'ossery.q:pod': {
    id: 'ossery.q:pod', projectile: true, speed: 14, y: 1.4, arc: 2.5, impact: 'ossery.q:hit',
    parts: [
      { t: 0, dur: 99, at: 'proj', draw: (pen, x, y, z, u, I) => shotOrb(pen, x, y, z, I, POD) },
      { t: 0, dur: 99, emit: 'trailTeal', rate: 20, at: 'proj', dir: 'back' },
      // R6 P6A fix: the pod and its teal trail glow, so the pod carries a small pool (fx.e2e check 3)
      { t: 0, dur: 99, at: 'proj', light: { color: SEED, radius: 1.2, intensity: 0.7, steps: 3, y: 0 }, fade: 0 },
    ],
  },
  'ossery.q:hit': {
    id: 'ossery.q:hit',
    parts: [
      { t: 0, dur: 0.25, at: 'point', y: 0.3, draw: (pen, x, y, z, u, I) => burstRing(pen, x, y, z, 1.8, u, I, BURST) },
      { t: 0, emit: 'sparkStone', n: 12, at: 'point', y: 0.3, dir: 'out', lift: 0.6 },
      { t: 0, emit: 'leafGreen', n: 8, at: 'point', y: 0.4, dir: 'out', lift: 0.6 },
      { t: 0, dur: 0.2, at: 'point', light: { color: GLOW, radius: 2.2, intensity: 1.4, steps: 3 }, fade: 0.7 },
    ],
  },
  // W Burr Field: burrs sprout for 5 s inside a side ring.
  'ossery.w': {
    id: 'ossery.w',
    parts: [
      { t: 0, dur: 5, at: 'point', decal: { shape: 'ring', r: 2.5, color: 'side', alpha: 0.7, dotted: true } },
      { ground: true, t: 0, dur: 5, at: 'point', draw: (pen, x, y, z, u, I) => rootRing(pen, x, y, z, 2.3, Math.min(1, u * 8), I) },
      { t: 0, dur: 5, at: 'point', draw: (pen, x, y, z, u, I) => wrap(pen, x, y, z, 1.2, I, BURR_C) },
      { t: 0, emit: 'leafGreen', n: 14, at: 'point', y: 0.3, ring: 2, dir: 'up' },
      // R6 P6A fix: the burrs glow, so the sprouting brings a short stepped pool (fx.e2e check 3); a 5 s pool
      // lit the ground round other casts' marks and cost a phone spell-read frame its side colour
      { t: 0, dur: 0.3, at: 'point', light: { color: SEED, radius: 1.6, intensity: 0.6, steps: 3, y: 0.3 }, fade: 0.8 },
    ],
  },
  // E Dig In: dirt flies, a ring of roots holds the legs for 5 s.
  'ossery.e': {
    id: 'ossery.e',
    parts: [
      { t: 0, emit: 'dust', n: 18, at: 'source', y: 0.1, ring: 0.6, dir: 'out' },
      { t: 0, emit: 'bark', n: 8, at: 'source', y: 0.3, ring: 0.6, dir: 'out', lift: 0.5 },
      { t: 0, dur: 5, at: 'source', draw: (pen, x, y, z, u, I) => wrap(pen, x, y, z, 0.9, I, BURR_C) },
      { t: 0, dur: 5, at: 'source', light: { color: GLOW, radius: 1.4, intensity: 0.6, steps: 3, y: 1.6 }, fade: 0.1 },
    ],
  },
  // R Thornfall: a side ring marks the ground for 1 s, then five volleys land 0.3 s apart.
  'ossery.r': {
    id: 'ossery.r',
    parts: [
      { t: 0, dur: 2.3, at: 'point', decal: { shape: 'ring', r: 4, color: 'side', alpha: 0.9, dotted: true } },
      { t: 0, dur: 1.0, at: 'point', decal: { shape: 'circle', r: 4, color: 'side', alpha: 0.5, grow: [0.2, 1] } },
      { t: 0, emit: 'smallSmoke', n: 10, at: 'source', y: 1.6, dir: 'up' },
      { t: 0, dur: 0.5, emit: 'sparkTeal', rate: 30, at: 'source', y: 1.6, dir: 'up' },
      ...volley(0), ...volley(1), ...volley(2), ...volley(3), ...volley(4),
      { t: 1.0, dur: 1.4, at: 'point', light: { color: GLOW, radius: 4.4, intensity: 1.2, steps: 4, flicker: 0.15 }, fade: 0.2 },
      { t: 1.0, dur: 3, at: 'point', decal: { shape: 'scorch', r: 4, color: BARK, alpha: 0.4 } },
    ],
  },
};
void TEAL;
