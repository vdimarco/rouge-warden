// Quill Thornshot, the Bramble Archer (BIBLE 4.16). R6, P6A. Darts are thin dark shafts with green glowing
// tips (streak); the long dart is a bigger green bolt. No ground fill except the side-coloured fan.
import { streak, shotOrb, wrap } from '../draw.js';

const TIP = '#8af06a', YEW = '#7a4a2a', FEATHER = '#1e1e2a', RED = '#b8302a';
const DART = { head: TIP, body: YEW, dots: RED, edge: FEATHER, tail: 0.5 };
const BOLT = { r: 3, colors: ['#c8ffb0', TIP, '#3a7a3a'], rim: FEATHER, streak: 4, trail: [TIP, '#3a7a3a', FEATHER] };
const FOCUS_C = [FEATHER, '#3a7a3a', TIP];
const FAN = [-18, -9, 0, 9, 18].map((a) => (a * Math.PI) / 180);

export const QUILL_FX = {
  // Q Thorn Volley: five darts fan out 7 tiles in a 40 degree cone.
  'quill.q': {
    id: 'quill.q',
    parts: [
      { t: 0, dur: 0.2, at: 'origin', light: { color: TIP, radius: 1.6, intensity: 0.9, steps: 3, y: 0.9 }, fade: 0.7 },
      { t: 0, dur: 0.25, at: 'origin', y: 0.9, draw: (pen, x, y, z, u, I) => {
        for (const a of FAN) {
          const c = Math.cos(a), s = Math.sin(a), dx = I.dx * c - I.dz * s, dz = I.dx * s + I.dz * c;
          streak(pen, I, x, y, z, x + dx * 7, y, z + dz * 7, u * 1.3, DART);
        }
      } },
      { t: 0, dur: 0.4, at: 'origin', decal: { shape: 'cone', r: 7, spread: (40 * Math.PI) / 360, color: 'side', alpha: 0.4, rim: true } },
      { t: 0, emit: 'leafGreen', n: 6, at: 'origin', y: 0.9, dir: 'fwd' },
    ],
  },
  // W Hunter's Focus: green rings round his feet while the focus lasts.
  'quill.w': {
    id: 'quill.w',
    parts: [
      { t: 0, dur: 4, at: 'source', draw: (pen, x, y, z, u, I) => wrap(pen, x, y, z, 0.5, I, FOCUS_C) },
      { t: 0, emit: 'leafGreen', n: 8, at: 'source', y: 1.2, dir: 'up' },
      { t: 0, dur: 4, at: 'source', light: { color: TIP, radius: 1.4, intensity: 0.6, steps: 3, y: 1 }, fade: 0.2 },
    ],
  },
  // E Vault: feathers where he leaves and dust where he lands.
  'quill.e': {
    id: 'quill.e',
    parts: [
      { t: 0, emit: 'leafGreen', n: 10, at: 'origin', y: 0.8, dir: 'up' },
      { t: 0, emit: 'dust', n: 8, at: 'origin', y: 0.1, ring: 0.3, dir: 'out' },
      { t: 0.2, emit: 'dust', n: 8, at: 'source', y: 0.1, ring: 0.3, dir: 'out' },
    ],
  },
  // R Heartwood Arrow: a big green bolt flies 20 tiles and stuns the first enemy hero.
  'quill.r': {
    id: 'quill.r', shot: 'quill.r:shot',
    parts: [
      { t: 0, emit: 'leafGreen', n: 10, at: 'origin', y: 0.9, dir: 'fwd' },
      { t: 0, shot: 'quill.r:shot', length: 20 },
      { t: 0, dur: 0.2, at: 'source', light: { color: TIP, radius: 2, intensity: 1.2, steps: 3, y: 0.9 }, fade: 0.7 },
      { t: 0, shake: [1, 0.08] },
    ],
  },
  'quill.r:shot': {
    id: 'quill.r:shot', projectile: true, speed: 24, y: 0.9, impact: 'quill.r:hit',
    parts: [
      { t: 0, dur: 99, at: 'proj', draw: (pen, x, y, z, u, I) => shotOrb(pen, x, y, z, I, BOLT) },
      { t: 0, dur: 99, emit: 'leafGreen', rate: 24, at: 'proj', dir: 'back' },
      { t: 0, dur: 99, at: 'proj', light: { color: TIP, radius: 1.4, intensity: 0.9, steps: 3, y: 0 }, fade: 0 },
    ],
  },
  'quill.r:hit': {
    id: 'quill.r:hit',
    parts: [
      { t: 0, emit: 'leafGreen', n: 14, at: 'target', y: 0.9, dir: 'out' },
      { t: 0, emit: 'leafGreen', n: 8, at: 'target', y: 1, dir: 'out' },
      { t: 0, dur: 0.2, at: 'target', light: { color: TIP, radius: 2.4, intensity: 1.4, steps: 3 }, fade: 0.7 },
    ],
  },
};
