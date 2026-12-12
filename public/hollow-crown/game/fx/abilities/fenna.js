// Fenna, the Silk Mender (BIBLE 4.10). R5, P5A. Silk is cream white and pale teal; heals rise as motes,
// the cocoon is a wound shell round the ally (draw.js shell), the shroud a wide sound-ring band in silk
// colours. Ground areas use the side colour (P4B).
import { shell, soundRing, wrap, streak } from '../draw.js';

const SILK = '#e8e6d8', GLOW = '#c8fff4', TEAL = '#5ff2e0', MOSS = '#4f8a48';
const THREAD = { head: GLOW, body: SILK, dots: TEAL, edge: '#2c5846', tail: 1 };
const COCOON = { lead: '#b4b0a0', pane: SILK, pane2: '#f5f3e8', glint: GLOW, merid: 7, lats: 3, density: 0.75, spin: 0.4 };
const SNARE_C = ['#b4b0a0', SILK, GLOW];
const SHROUD = { colors: [SILK, GLOW, TEAL] };

export const FENNA_FX = {
  // Q Mending Thread: a thread from Fenna to the ally, motes rise on it for 4 s.
  'fenna.q': {
    id: 'fenna.q',
    parts: [
      { t: 0, dur: 0.3, at: 'origin', y: 1.2, draw: (pen, x, y, z, u, I) => { const tx = I.px, tz = I.pz; streak(pen, I, x, y, z, tx, y, tz, u * 1.5, THREAD); } },
      { t: 0.1, emit: 'mote', n: 14, at: 'target', y: 0.6, ring: 0.4, dir: 'up' },
      { t: 0.1, dur: 4, emit: 'mote', rate: 4, at: 'target', y: 0.4, ring: 0.3, dir: 'up' },
      { t: 0.1, dur: 0.4, at: 'target', light: { color: GLOW, radius: 1.8, intensity: 1, steps: 3, y: 1 }, fade: 0.6 },
    ],
  },
  // W Snare Silk: a silk ball flies; on a hit, threads wrap the feet.
  'fenna.w': {
    id: 'fenna.w', shot: 'fenna.w:shot',
    parts: [
      { t: 0, emit: 'mote', n: 6, at: 'origin', y: 1.2, dir: 'fwd' },
      { t: 0, shot: 'fenna.w:shot', length: 9 },
      // R6 P6A fix: the glowing motes bring a small stepped pool (fx.e2e check 3)
      { t: 0, dur: 0.15, at: 'origin', light: { color: GLOW, radius: 1.2, intensity: 0.7, steps: 3, y: 1.2 }, fade: 0.8 },
    ],
  },
  'fenna.w:shot': {
    id: 'fenna.w:shot', projectile: true, speed: 16, y: 1.0, impact: 'fenna.w:hit',
    parts: [
      { t: 0, dur: 99, at: 'proj', draw: (pen, x, y, z) => pen.orb(x, y, z, 2, [GLOW, SILK, '#b4b0a0'], '#2c5846') },
      { t: 0, dur: 99, emit: 'trailTeal', rate: 30, at: 'proj', dir: 'back' },
      { t: 0, dur: 99, at: 'proj', light: { color: GLOW, radius: 1.2, intensity: 0.8, steps: 3, y: 0 }, fade: 0 },
    ],
  },
  'fenna.w:hit': {
    id: 'fenna.w:hit',
    parts: [
      { t: 0, emit: 'sparkTeal', n: 10, at: 'target', y: 0.8 },
      { t: 0, dur: 1.25, at: 'target', draw: (pen, x, y, z, u, I) => wrap(pen, x, y, z, 0.55, I, SNARE_C) },
      { t: 0, dur: 1.25, at: 'target', light: { color: GLOW, radius: 1.2, intensity: 0.6, steps: 3, y: 0.4 }, fade: 0.5 },
    ],
  },
  // E Cocoon: a silk shell wraps the ally for 1.25 s, then opens with a burst of motes.
  'fenna.e': {
    id: 'fenna.e',
    parts: [
      { t: 0, dur: 1.25, at: 'target', draw: (pen, x, y, z, u, I) => shell(pen, x, y, z, 0.6, 1.5 * Math.min(1, u * 6), I, COCOON) },
      { t: 0, dur: 1.25, at: 'target', decal: { shape: 'ring', r: 0.9, color: 'side', alpha: 0.9, dotted: true } },
      { t: 0, dur: 1.25, at: 'target', light: { color: GLOW, radius: 2, intensity: 1, steps: 3, y: 1 }, fade: 0.2 },
      { t: 1.25, emit: 'mote', n: 24, at: 'target', y: 0.8, ring: 0.5, dir: 'out', lift: 0.6 },
    ],
  },
  // R Shroud Weave: a 2 s channel; a silk band pulses round Fenna (radius 6) every 0.5 s.
  'fenna.r': {
    id: 'fenna.r', channel: true,
    parts: [
      { t: 0, dur: 2, at: 'source', decal: { shape: 'ring', r: 6, color: 'side', alpha: 0.7, dotted: true } },
      { ground: true, t: 0, dur: 2, at: 'source', draw: (pen, x, y, z, u, I) => soundRing(pen, x, y, z, 6, 0.6 + 0.6 * Math.abs(Math.sin(I.t * Math.PI * 2)), I, SHROUD) },
      { t: 0, dur: 2, emit: 'mote', rate: 30, at: 'source', y: 0.3, ring: 5.5, dir: 'up' },
      { t: 0, dur: 2, emit: 'leaf', rate: 6, at: 'source', y: 1.6, dir: 'up' },
      { t: 0, dur: 2, at: 'source', light: { color: GLOW, radius: 5, intensity: 1, steps: 4, y: 1 }, fade: 0.1 },
      { t: 0, shake: [1, 0.1] },
    ],
  },
};
