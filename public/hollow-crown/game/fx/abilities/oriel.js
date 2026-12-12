// Oriel, the Glasswright (BIBLE 4.3). Prism Dome follows refs/locked/ui-fx/fx-oriel-prism-dome.webp:
// bead, ring, glass panes rise, faceted amber dome with dark leading, the dome breaks into shards.
// The engine draws the panes see-through (sparse glowing fill between dark leading lines).
import { R } from '../player.js';
import { shell, panes, beam, wrap, shotOrb } from '../draw.js';

const AMBER = '#f2b45a', WHITE = '#fff4d6', LEAD = '#5a2e22';
const DOME_T = R(4, 5, 6);
// Option objects made once (draw.js caches shapes on them; no garbage a frame).
const O0 = { lead: LEAD, pane: AMBER, glint: WHITE, merid: 6, lats: 1, density: 0.35 };
const O1 = { r: 2, colors: [WHITE, AMBER, '#e8a15a', '#c8703f'], rim: LEAD };
const O2 = { lead: LEAD, pane: AMBER, pane2: '#e8a15a', glint: WHITE };
const O3 = { lead: LEAD, pane: AMBER, pane2: '#e8a15a', glint: WHITE, jag: 3 };
const O4 = { lead: LEAD, pane: AMBER, glint: WHITE, pane2: '#e8a15a', base: '#ffd27a', merid: 10, lats: 2, density: 1 };
const O5 = Object.assign([LEAD, AMBER, WHITE], { glow: true });
const BEAD = ['#ffd27a', AMBER, '#e8a15a'], RING_O = { size: 2 }, RING_HOLD = {};
function ringShape(pen, x, y, z) {
  pen.ring(x, y + 0.02, z, 4, AMBER, true, RING_O);
  pen.ring(x, y + 0.02, z, 4 - pen.tw * 2, '#ffd27a', true);
  pen.ring(x, y + 0.01, z, 4 + pen.tw * 2, LEAD);
}
const groundRing = (pen, x, y, z) => pen.cached(RING_HOLD, 1, x, y, z, ringShape);

export const ORIEL_FX = {
  // Q Lens Beam: 0.5 s focus on the bead (windup, from castStart), then a beam 9 long.
  'oriel.q:windup': {
    id: 'oriel.q:windup', windup: true,
    parts: [
      { t: 0, dur: 0.5, emit: 'gold', rate: 30, at: 'source', y: 1.6, ring: 0.8, dir: 'up' },
      { t: 0, dur: 0.5, at: 'source', y: 1.5, draw: (pen, x, y, z, u) => pen.orb(x + 0.3, y, z, u < 0.5 ? 1 : 2, [WHITE, AMBER, '#e8a15a'], null) },
      { t: 0, dur: 0.5, at: 'source', light: { color: WHITE, radius: 1.5, intensity: 1, steps: 3, y: 1.5 }, fadeIn: 0.8, fade: 0 },
    ],
  },
  'oriel.q': {
    id: 'oriel.q',
    parts: [
      { t: 0, dur: 0.3, at: 'origin', y: 1.1, draw: (pen, x, y, z, u, I) => beam(pen, x, y, z, 9, I, u, { core: WHITE, edge: AMBER, dark: '#9c4a2f' }) },
      { t: 0, dur: 0.3, at: 'origin', decal: { shape: 'line', r: 9, width: 1, color: 'side', alpha: 0.5, rim: true } },
      { t: 0, emit: 'gold', n: 20, at: 'origin', y: 1.1, cone: { angle: 8, length: 9 }, dir: 'up' },
      { t: 0, dur: 0.3, at: 'origin', light: { color: WHITE, radius: 2.4, intensity: 1.6, steps: 4, y: 1.1 }, fade: 0.6 },
      { t: 0, dur: 0.3, at: 'point', light: { color: AMBER, radius: 2.4, intensity: 1.2, steps: 3, y: 1.1 }, fade: 0.6 },
    ],
  },
  // W Glass Bulwark: a small glass shell on the ally for 4 s; it breaks into shards (radius 2).
  'oriel.w': {
    id: 'oriel.w',
    parts: [
      { t: 0, emit: 'gold', n: 14, at: 'target', y: 0.4, ring: 0.8, dir: 'up' },
      { t: 0, dur: 4, at: 'target', draw: (pen, x, y, z, u, I) => shell(pen, x, y, z, 0.9, 2.3, I, O0) },
      { t: 0, dur: 4, at: 'target', light: { color: AMBER, radius: 1.8, intensity: 0.9, steps: 3, y: 1.2 }, fade: 0.05 },
      { t: 4, emit: 'shardAmber', n: 26, at: 'target', y: 1.0, ring: 0.8, dir: 'out', lift: 0.6 },
      { t: 4, dur: 0.2, at: 'target', light: { color: WHITE, radius: 2.2, intensity: 1.4, steps: 4 }, fade: 0.8 },
    ],
  },
  // E Molten Bead: an arcing glob of hot glass; roots enemies in radius 1.5.
  'oriel.e': {
    id: 'oriel.e', shot: 'oriel.e:bolt',
    parts: [{ t: 0, emit: 'gold', n: 6, at: 'origin', y: 1.4 }, { t: 0, shot: 'oriel.e:bolt' },
      { t: 0, dur: 0.15, at: 'origin', light: { color: AMBER, radius: 1.4, intensity: 1, steps: 3, y: 1.4 }, fade: 0.8 }],
  },
  'oriel.e:bolt': {
    id: 'oriel.e:bolt', projectile: true, speed: 16, arc: 2.2, y: 1.2, impact: 'oriel.e:hit',
    parts: [
      { t: 0, dur: 99, at: 'proj', draw: (pen, x, y, z, u, I) => shotOrb(pen, x, y, z, I, O1) },
      { t: 0, dur: 99, emit: 'trailEmber', rate: 30, at: 'proj', dir: 'back' },
      { t: 0, dur: 99, at: 'proj', light: { color: AMBER, radius: 1.6, intensity: 1, steps: 3, y: 0 }, fade: 0 },
    ],
  },
  'oriel.e:hit': {
    id: 'oriel.e:hit',
    parts: [
      { t: 0, emit: 'shardAmber', n: 18, at: 'point', y: 0.3, ring: 0.3, dir: 'out' },
      { t: 0, dur: 0.06, at: 'point', draw: (pen, x, y, z) => pen.ring(x, y + 0.02, z, 1.5, WHITE, true) },
      { t: 0, dur: 1.3, at: 'point', draw: (pen, x, y, z, u, I) => wrap(pen, x, y, z, 1.1, I, O5) },
      { t: 0, dur: 1.3, at: 'point', decal: { shape: 'circle', r: 1.5, color: 'side', alpha: 0.5, rim: true } },
      { t: 0, dur: 1.3, at: 'point', light: { color: AMBER, radius: 2, intensity: 1.1, steps: 3 }, fade: 0.3 },
    ],
  },
  // R Prism Dome: bead, ring, panes rise, the dome closes and stands 4 / 5 / 6 s, then shatters.
  'oriel.r': {
    id: 'oriel.r',
    parts: [
      { t: 0, dur: 0.3, at: 'point', y: 0.5, draw: (pen, x, y, z) => pen.orb(x, y, z, 3, BEAD, LEAD) },
      // the ground ring (3 rows) before the dome closes and after it breaks (the shell draws its own)
      { t: 0, dur: R(4.8, 5.8, 6.8), at: 'point', draw: (pen, x, y, z, u, I) => { if (I.t < 0.8 || I.t >= I.def.domeEnd(I)) groundRing(pen, x, y, z); } },
      { ground: true, t: 0.2, dur: 0.35, at: 'point', draw: (pen, x, y, z, u, I) => panes(pen, x, y, z, 4, 4.6 * Math.min(1, u * 1.4), I, O2) },
      { ground: true, t: 0.55, dur: 0.25, at: 'point', draw: (pen, x, y, z, u, I) => panes(pen, x, y, z, 4 - u * 0.6, 4.6 - u * 0.8, I, O3) },
      { t: 0.55, emit: 'gold', n: 20, at: 'point', y: 2.4, ring: 3.2, dir: 'up' },
      { t: 0.8, shake: [1, 0.12] }, // the dome closes (P4B: every ultimate shakes)
      { t: 0.8, dur: R(3.2, 4.2, 5.2), at: 'point', draw: (pen, x, y, z, u, I) => shell(pen, x, y, z, 4, 4.4, I, O4) },
      { t: 0.8, dur: R(3.2, 4.2, 5.2), emit: 'gold', rate: 10, at: 'point', y: 2.6, spread: 2.5, dir: 'up' },
      { t: 1, every: 1, count: 6, parts: [{ t: 0, dur: 0.12, at: 'point', draw: (pen, x, y, z, u, I) => { if (I.t < I.def.domeEnd(I)) pen.ring(x, y + 0.03, z, 3.6, WHITE, true, { dotted: 4 }); } }] },
      { t: 0, dur: DOME_T, at: 'point', light: { color: WHITE, radius: 4.2, intensity: 1.2, steps: 4, y: 1.2 }, fadeIn: 0.05, fade: 0.05 },
      { t: 0, dur: DOME_T, at: 'point', decal: { shape: 'circle', r: 4, color: 'side', alpha: 0.45, rim: true } },
      // the break: shards fly from the dome and settle in the ring
      { t: 4, emit: 'shardAmber', n: R(60, 0, 0), at: 'point', y: 2, ring: 3, dir: 'out', lift: 0.8 },
      { t: 5, emit: 'shardAmber', n: R(0, 60, 0), at: 'point', y: 2, ring: 3, dir: 'out', lift: 0.8 },
      { t: 6, emit: 'shardAmber', n: R(0, 0, 60), at: 'point', y: 2, ring: 3, dir: 'out', lift: 0.8 },
    ],
    domeEnd: (I) => [4, 5, 6][Math.min(3, Math.max(1, I.rank)) - 1],
  },
};
