// Gorrum, the Rootfist (BIBLE 4.5). Elder Rising follows refs/locked/ui-fx/fx-gorrum-elder-rising.webp:
// a root ring round an empty centre with teal cracks, a rising leaf column, motes; the roots grow
// from the first frame (LOCKED.md).
import { R } from '../player.js';
import { rootRing, wrap } from '../draw.js';
import { hash2 } from '../pen.js';

const TEAL = '#5ff2e0', DEEP = '#3d818c', BARK = '#6a4a30', DARK = '#3a2a20', MOSS = '#4f8a48';
const O0 = Object.assign([DARK, BARK, TEAL], { glow: false }); // made once (no garbage a frame)
const ROOTS = [DARK, BARK, '#8a8f96'];

// Roots racing along the ground: bent spikes behind the head, the newest tallest.
function rootRun(pen, x, y, z, I) {
  const n = 10;
  for (let k = 0; k < n; k++) {
    const back = k * 0.35, px = x - I.vx * back, pz = z - I.vz * back, h = Math.max(0, 0.55 - k * 0.05);
    if (h <= 0) continue;
    const s = hash2(k, 3) - 0.5;
    pen.line(px - I.vz * s * 0.4, y, pz + I.vx * s * 0.4, px + I.vx * 0.15, y + h, pz + I.vz * 0.15, (t) => (t < 0.5 ? DARK : t < 0.9 ? BARK : TEAL), false);
  }
}

// Ground cracks with a teal glow from a centre out to r (Stonefall Slam).
function cracks(pen, x, y, z, r, u, I) {
  for (let c = 0; c < 8; c++) {
    let a = (c / 8) * Math.PI * 2 + 0.2, d = 0.4, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    const len = r * Math.min(1, u * 3);
    while (d < len) {
      a += (hash2(c, Math.round(d * 10)) - 0.5) * 0.9; d += 0.35;
      const nx = x + Math.cos(a) * d, nz = z + Math.sin(a) * d;
      pen.line(px, y + 0.01, pz, nx, y + 0.01, nz, u < 0.6 ? TEAL : DEEP, u < 0.6);
      px = nx; pz = nz;
    }
  }
}

export const GORRUM_FX = {
  // Q Root Snare: roots race 8 tiles along the ground; the first hero hit is wrapped and dragged.
  'gorrum.q': {
    id: 'gorrum.q', shot: 'gorrum.q:shot',
    parts: [
      { t: 0, emit: 'dust', n: 8, at: 'origin', y: 0.1, dir: 'fwd' },
      { t: 0, shot: 'gorrum.q:shot', length: 8 },
    ],
  },
  'gorrum.q:shot': {
    id: 'gorrum.q:shot', projectile: true, speed: 16, y: 0, impact: 'gorrum.q:hit',
    parts: [
      { t: 0, dur: 99, at: 'proj', draw: (pen, x, y, z, u, I) => rootRun(pen, x, y, z, I) },
      { t: 0, dur: 99, emit: 'trailRoot', rate: 30, at: 'proj', y: 0.05 },
      { t: 0, dur: 99, emit: 'dust', rate: 14, at: 'proj', y: 0.05, dir: 'up' },
      { t: 0, dur: 99, at: 'proj', light: { color: TEAL, radius: 1.2, intensity: 0.7, steps: 3, y: 0.4 }, fade: 0 },
    ],
  },
  'gorrum.q:hit': {
    id: 'gorrum.q:hit',
    parts: [
      { t: 0, emit: 'bark', n: 10, at: 'target', y: 0.4, dir: 'up' },
      { t: 0, emit: 'mote', n: 8, at: 'target', y: 0.6 },
      { t: 0, dur: R(1.0, 1.3, 1.6), at: 'target', draw: (pen, x, y, z, u, I) => wrap(pen, x, y, z, 0.55, I, O0) },
      { t: 0, dur: R(1.0, 1.3, 1.6), at: 'target', light: { color: TEAL, radius: 1.4, intensity: 0.8, steps: 3 }, fade: 0.3 },
    ],
  },
  // W Stonefall Slam: both fists hit; a dust ring (radius 2.8), stone chips and glowing cracks.
  'gorrum.w': {
    id: 'gorrum.w',
    parts: [
      { t: 0, dur: 0.08, at: 'origin', draw: (pen, x, y, z) => pen.ring(x, y + 0.02, z, 2.8, '#e8e0d0', false) },
      { t: 0.05, dur: 0.35, at: 'origin', draw: (pen, x, y, z, u) => pen.ring(x, y + 0.02, z, 1 + 1.8 * u, u < 0.5 ? '#bdb6a8' : '#8a8f96', false, { dotted: u < 0.5 ? 0 : 3 }) },
      { t: 0, dur: 1.2, at: 'origin', draw: (pen, x, y, z, u, I) => cracks(pen, x, y, z, 2.6, u, I) },
      { t: 0, emit: 'dust', n: 36, at: 'origin', y: 0.1, ring: 0.6, spread: 2, dir: 'out' },
      { t: 0, emit: 'sparkStone', n: 20, at: 'origin', y: 0.2, ring: 0.6, dir: 'up' },
      { t: 0, emit: 'shardStone', n: 12, at: 'origin', y: 0.2, ring: 1.2, spread: 1.4, dir: 'up' },
      { t: 0, dur: 1.5, at: 'origin', decal: { shape: 'circle', r: 2.8, color: 'side', alpha: 0.5, fade: true, rim: true } },
      { t: 0, dur: 0.6, at: 'origin', light: { color: TEAL, radius: 2.8, intensity: 1, steps: 3 }, fade: 0.7 },
      { t: 0, shake: [2, 0.15] },
    ],
  },
  // E Overgrowth (toggle): moss and leaves rise round him while it is on. createFx stops it on the toggle off.
  'gorrum.e': {
    id: 'gorrum.e', toggle: true,
    parts: [
      { t: 0, emit: 'leafGreen', n: 10, at: 'source', y: 0.4, ring: 0.6, dir: 'up' },
      { t: 0, dur: 600, emit: 'leafGreen', rate: 3, at: 'source', y: 0.3, ring: 0.7, dir: 'up' },
      { t: 0, dur: 600, emit: 'mote', rate: 3, at: 'source', y: 0.6, ring: 0.6, dir: 'up' },
      { t: 0, dur: 600, at: 'source', draw: (pen, x, y, z, u, I) => {
        const f = Math.floor(I.t * 4);
        pen.ring(x, y + 0.02, z, 0.8, (a, k) => ((k + f) % 4 === 0 ? TEAL : k % 2 ? MOSS : null), false);
      } },
      { t: 0, dur: 600, at: 'source', light: { color: TEAL, radius: 1.4, intensity: 0.5, steps: 3, pulse: 0.5 }, fade: 0 },
    ],
  },
  // R Elder Rising: the root ring and the leaf column (about 1.6 s), then a cracked glow under him
  // for 8 / 10 / 12 s.
  'gorrum.r': {
    id: 'gorrum.r',
    parts: [
      { ground: true, t: 0, dur: 1.6, at: 'origin', draw: (pen, x, y, z, u, I) => rootRing(pen, x, y, z, 2.4, Math.min(1, 0.25 + u * 3), I) },
      { t: 0, emit: 'mote', n: 18, at: 'origin', y: 0.3, ring: 2.4, dir: 'up' },
      { t: 0.35, dur: 0.6, emit: 'leaf', rate: 120, at: 'origin', y: 0.3, spread: 1.4, dir: 'up' },
      { t: 0.95, emit: 'mote', n: 40, at: 'origin', y: 1.0, ring: 1.2, spread: 2, dir: 'out', lift: 0.3 },
      { t: 0, dur: 1.6, at: 'origin', decal: { shape: 'circle', r: 2.4, color: '#10131f', alpha: 0.4 } },
      { t: 0, dur: 1.6, at: 'origin', light: { color: TEAL, radius: 3.2, intensity: 1.3, steps: 4 }, fadeIn: 0.1, fade: 0.3 },
      { t: 0.35, shake: [1, 0.15] },
      { t: 1.2, dur: R(6.8, 8.8, 10.8), at: 'source', draw: (pen, x, y, z, u, I) => {
        pen.ring(x, y + 0.02, z, 1.1, (a, k) => (k % 3 ? TEAL : DEEP), true, { dotted: 3 });
      } },
      { t: 1.2, dur: R(6.8, 8.8, 10.8), emit: 'mote', rate: 4, at: 'source', y: 0.5, ring: 0.9, dir: 'up' },
      { t: 1.2, dur: R(6.8, 8.8, 10.8), at: 'source', light: { color: TEAL, radius: 2, intensity: 0.7, steps: 3, pulse: 0.5 }, fade: 0.1 },
    ],
  },
};
