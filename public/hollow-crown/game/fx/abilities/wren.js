// Wren, Choir of Shards (BIBLE 4.6). Grand Chord follows refs/locked/ui-fx/fx-wren-grand-chord.webp:
// a flat ground ring in 50 degree perspective, orbiting cyan shards, a violet band, shards fly out.
// The strip shows one pulse; the game plays three, 0.66 s apart, and the third (the stun) adds a hard
// cream flash ring (LOCKED.md).
import { soundRing, orbitShards, shell } from '../draw.js';
import { SIDE } from '../player.js';

const THICK = { size: 3 }, DOT3 = { dotted: 3 };
const CYAN = '#5ff2e0', VIOLET = '#b07aff', ICE = '#e6f4ff', DEEP = '#3d818c', CREAM = '#fff1c9';
// Option objects made once (draw.js caches shapes on them; no garbage a frame).
const O0 = { lead: DEEP, pane: CYAN, glint: ICE, merid: 6, lats: 1, density: 0.35, spin: 0.6 };
// Wren's ground rings are cyan, close to the ally teal. For an enemy Wren (I.ally false) the warning
// and area rings take the enemy side colour, so her art does not read as an ally spell (P4B, R4 fix).
const tele = (I) => (I && I.ally === false ? SIDE.enemy : CYAN);

// One Grand Chord pulse at time t0 (radius 5): the ring lands, the violet band fills, shards fly out.
function pulse(t0, last) {
  const parts = [
    { t: t0, dur: 0.12, at: 'point', draw: (pen, x, y, z, u, I) => pen.ring(x, y + 0.02, z, 5 + u * 0.4, tele(I), true, THICK) },
    { ground: true, t: t0 + 0.1, dur: 0.45, at: 'point', draw: (pen, x, y, z, u, I) => soundRing(pen, x, y, z, 5, 1.6 * Math.min(1, u * 2.5), I) },
    { t: t0 + 0.12, emit: 'sparkViolet', n: 24, at: 'point', y: 0.3, ring: 4.6, dir: 'out', lift: 0.5 },
    { t: t0 + 0.12, emit: 'shardTeal', n: 16, at: 'point', y: 0.4, ring: 4.8, dir: 'out', lift: 0.6 },
    { t: t0, dur: 0.4, at: 'point', light: { color: CYAN, radius: 5.4, intensity: 1.1, steps: 4 }, fade: 0.6 },
  ];
  if (last) {
    parts.push({ t: t0 + 0.05, dur: 0.08, at: 'point', draw: (pen, x, y, z) => { pen.ring(x, y + 0.03, z, 5.2, CREAM, true); pen.ring(x, y + 0.03, z, 4.9, CREAM, true); } });
    parts.push({ t: t0 + 0.05, dur: 0.25, at: 'point', light: { color: CREAM, radius: 5.6, intensity: 1.8, steps: 4 }, fade: 0.8 });
    parts.push({ t: t0 + 0.05, shake: [1, 0.12] });
  }
  return parts;
}

const SHARD = (pen, x, y, z, u, I) => {
  pen.diamond(x, y, z, 7, CYAN, DEEP);
  pen.bb(x, y, z, 0, 0, ICE, true);
};

export const WREN_FX = {
  // Q Resonant Shard: a crystal shard flies through all enemies on the line and marks them.
  'wren.q': {
    id: 'wren.q', shot: 'wren.q:shot',
    parts: [{ t: 0, emit: 'mote', n: 6, at: 'origin', y: 1.4, dir: 'fwd' }, { t: 0, shot: 'wren.q:shot', length: 11 },
      { t: 0, dur: 0.15, at: 'origin', light: { color: CYAN, radius: 1.4, intensity: 1, steps: 3, y: 1.4 }, fade: 0.8 }],
  },
  'wren.q:shot': {
    id: 'wren.q:shot', projectile: true, pierce: true, speed: 18, y: 1.1, impact: 'wren.q:hit',
    parts: [
      { t: 0, dur: 99, at: 'proj', draw: SHARD },
      { t: 0, dur: 99, emit: 'trailViolet', rate: 40, at: 'proj', dir: 'back' },
      { t: 0, dur: 99, emit: 'trailTeal', rate: 20, at: 'proj', dir: 'back' },
      { t: 0, dur: 99, at: 'proj', light: { color: CYAN, radius: 1.3, intensity: 0.9, steps: 3, y: 0 }, fade: 0 },
    ],
  },
  // A hit marks the enemy Resonating for 3 s: a small violet note ring at its feet.
  'wren.q:hit': {
    id: 'wren.q:hit',
    parts: [
      { t: 0, emit: 'sparkTeal', n: 8, at: 'target', y: 1.0 },
      { t: 0, dur: 3, at: 'target', draw: (pen, x, y, z, u, I) => {
        const on = Math.floor(I.t * 6) % 3 !== 2;
        pen.ring(x, y + 0.02, z, 0.6, on ? VIOLET : '#6a4a9a', on, { dotted: 2 });
      } },
      { t: 0, dur: 0.3, at: 'target', light: { color: CYAN, radius: 1.4, intensity: 1, steps: 3 }, fade: 0.7 },
    ],
  },
  // W Echo Note: a thin ring warns 0.6 s, then the sound ring lands (radius 2.2).
  'wren.w': {
    id: 'wren.w',
    parts: [
      { t: 0, dur: 0.6, at: 'point', draw: (pen, x, y, z, u, I) => {
        pen.ring(x, y + 0.02, z, 2.2, tele(I), true, DOT3);
        pen.diamond(x, y + 0.6 + Math.round(Math.sin(I.t * 8)) * pen.tv, z, 5, CYAN, DEEP);
      } },
      { t: 0, dur: 0.6, at: 'point', decal: { shape: 'circle', r: 2.2, color: 'side', alpha: 0.5, grow: [0.2, 1], rim: true } },
      { t: 0, dur: 0.6, at: 'point', light: { color: CYAN, radius: 1.2, intensity: 0.6, steps: 3 }, fade: 0 },
      { ground: true, t: 0.6, dur: 0.35, at: 'point', draw: (pen, x, y, z, u, I) => soundRing(pen, x, y, z, 2.2, 0.8 * Math.min(1, u * 3), I) },
      { t: 0.6, emit: 'sparkViolet', n: 14, at: 'point', y: 0.3, ring: 2, dir: 'out', lift: 0.5 },
      { t: 0.6, emit: 'shardTeal', n: 8, at: 'point', y: 0.4, ring: 2.1, dir: 'out' },
      { t: 0.6, dur: 0.3, at: 'point', light: { color: CYAN, radius: 2.8, intensity: 1.3, steps: 4 }, fade: 0.7 },
    ],
  },
  // E Shatterward: a crystal shell for 2.5 s, then it bursts (radius 2) into shards.
  'wren.e': {
    id: 'wren.e',
    parts: [
      { t: 0, emit: 'mote', n: 12, at: 'source', y: 0.4, ring: 0.8, dir: 'up' },
      { t: 0, dur: 2.5, at: 'source', draw: (pen, x, y, z, u, I) => shell(pen, x, y, z, 0.9, 2.5, I, O0) },
      { t: 0, dur: 2.5, at: 'source', light: { color: CYAN, radius: 1.8, intensity: 0.9, steps: 3, y: 1.2 }, fade: 0.05 },
      { t: 2.5, emit: 'shardTeal', n: 30, at: 'source', y: 1.0, ring: 0.8, dir: 'out', lift: 0.5 },
      { t: 2.5, dur: 0.06, at: 'source', draw: (pen, x, y, z) => pen.ring(x, y + 0.02, z, 2, ICE, true) },
      { t: 2.56, dur: 0.25, at: 'source', draw: (pen, x, y, z, u) => pen.ring(x, y + 0.02, z, 2, CYAN, true, { dotted: 3 }) },
      { t: 2.5, dur: 0.25, at: 'source', light: { color: ICE, radius: 2.4, intensity: 1.4, steps: 4 }, fade: 0.8 },
    ],
  },
  // R Grand Chord: three orbiting shards over the ring for the 2 s channel, three pulses.
  'wren.r': {
    id: 'wren.r', channel: true,
    parts: [
      { t: 0, dur: 2.1, at: 'point', draw: (pen, x, y, z, u, I) => { pen.ring(x, y + 0.02, z, 5 + pen.tw * 2, tele(I), true, THICK); orbitShards(pen, x, y, z, 4.4, I, 3, 1.3); } },
      { t: 0, dur: 2.1, at: 'point', decal: { shape: 'circle', r: 5, color: 'side', alpha: 0.45, rim: true } },
      { t: 0, dur: 2.1, emit: 'mote', rate: 10, at: 'source', y: 1.6, spread: 0.5, dir: 'up' },
      { t: 0, dur: 2.1, at: 'source', light: { color: CYAN, radius: 1.6, intensity: 0.8, steps: 3, y: 1.6 }, fade: 0.1 },
      ...pulse(0.66, false), ...pulse(1.32, false), ...pulse(1.98, true),
    ],
  },
  // Trait Resonance: every 4th cast refunds mana; a small chime ring.
  'wren.trait': {
    id: 'wren.trait',
    parts: [
      { t: 0, dur: 0.3, at: 'source', y: 2.0, draw: (pen, x, y, z, u) => pen.ring(x, y, z, 0.4 + u * 0.4, CYAN, true, { dotted: 2 }) },
      { t: 0, emit: 'mote', n: 6, at: 'source', y: 2.0 },
      { t: 0, dur: 0.3, at: 'source', light: { color: CYAN, radius: 1.2, intensity: 0.7, steps: 3, y: 2 }, fade: 0.7 },
    ],
  },
};
