// Brannoc, the Kilnwarden (BIBLE 4.1). Furnace Drop follows refs/locked/ui-fx/fx-brannoc-furnace-drop.webp:
// falling ember, hit spark, ring of burning ground, square smoke puffs, plus a 1-frame ring flash.
// t = 0 is the sim cast (the cast point is over); Furnace Drop's landing plays on the sim `land` event.
import { R } from '../player.js';
import { flameRing, shotOrb, lavaPool } from '../draw.js';

const KILN = '#ff8a2a';
const FALL = { r: 3, colors: ['#ffd27a', '#ff8a2a', '#d8602a'], rim: '#7a1f24' };
const FALL_TRAIL = ['#ffd27a', '#ff8a2a', '#d8602a', '#9c4a2f'];

export const BRANNOC_FX = {
  // Q Shovelful of Coals: coals arc to the point, a stepped telegraph for 0.4 s, then they burst and burn.
  'brannoc.q': {
    id: 'brannoc.q',
    parts: [
      { t: 0, emit: 'coalBit', n: 6, at: 'origin', y: 1.0, dir: 'fwd' },
      { t: 0, dur: 0.4, at: 'point', decal: { shape: 'circle', r: 2.5, color: 'side', alpha: 0.5, grow: [0.4, 1], rim: true } },
      { t: 0, dur: 0.4, at: 'point', draw: (pen, x, y, z, u, I) => { // three coals in flight
        for (let k = 0; k < 3; k++) {
          const ox = I.ox + (x - I.ox) * u + (k - 1) * 0.5, oz = I.oz + (z - I.oz) * u + ((k * 7) % 3 - 1) * 0.4;
          pen.orb(ox, y + 1 + 2.2 * 4 * u * (1 - u), oz, 1, ['#fff1c9', '#ffd27a', '#ff8a2a'], '#5a2e22');
        }
      } },
      { t: 0, dur: 0.4, at: 'point', light: { color: KILN, radius: 1.5, intensity: 0.8, steps: 3 }, fade: 0 },
      { t: 0.4, emit: 'spark', n: 18, at: 'point', y: 0.2, ring: 0.3, spread: 1.6, dir: 'out' },
      { t: 0.4, emit: 'ember', n: 16, at: 'point', y: 0.1, spread: 2.4, dir: 'up' },
      { t: 0.4, emit: 'smokeSquare', n: 5, at: 'point', y: 0.3, spread: 2, dir: 'up' },
      { t: 0.4, dur: 3, emit: 'flame', rate: 18, at: 'point', y: 0.05, spread: 2.3, dir: 'up' },
      { ground: true, t: 0.4, dur: 3, at: 'point', draw: (pen, x, y, z, u, I) => lavaPool(pen, x, y, z, 2.3, u, I, ['#ffd27a', '#ff8a2a', '#c8703f', '#5a2e22']) },
      { t: 0.4, dur: 3, at: 'point', light: { color: KILN, radius: 3.2, intensity: 1.3, steps: 4, flicker: 0.08 }, fade: 0.3 },
      { t: 0.4, dur: 3, at: 'point', decal: { shape: 'scorch', r: 2.5, color: '#2b1d1a', alpha: 0.5 } },
      { t: 0.4, shake: [1, 0.12] },
    ],
  },
  // W Bellows Blast: the kiln pumps a 90 degree cone of hot air, smoke and sparks.
  'brannoc.w': {
    id: 'brannoc.w',
    parts: [
      { t: 0, dur: 0.25, at: 'origin', decal: { shape: 'cone', r: 4, spread: Math.PI / 4, color: 'side', alpha: 0.5, grow: [0.3, 1], rim: true } },
      { t: 0, emit: 'smokeSquare', n: 14, at: 'origin', y: 0.6, cone: { angle: 90, length: 1.5 }, dir: 'fwd' },
      { t: 0, emit: 'spark', n: 22, at: 'origin', y: 0.7, cone: { angle: 90, length: 1.2 }, dir: 'fwd' },
      { t: 0, dur: 0.35, emit: 'ember', rate: 70, at: 'origin', y: 0.6, cone: { angle: 90, length: 3.8 }, dir: 'fwd' },
      { t: 0, dur: 0.35, at: 'origin', y: 0, light: { color: KILN, radius: 3, intensity: 1.4, steps: 4, y: 1.0 }, fade: 0.6 },
      { t: 0, shake: [1, 0.1] },
    ],
  },
  // E Banked Heat: the stored heat bursts in radius 2 (rules event `heatBurst`).
  'brannoc.e': {
    id: 'brannoc.e',
    parts: [
      { t: 0, dur: 0.06, at: 'source', draw: (pen, x, y, z) => pen.ring(x, y + 0.02, z, 2, '#fff1c9', true) },
      { t: 0.06, dur: 0.25, at: 'source', draw: (pen, x, y, z, u) => pen.ring(x, y + 0.02, z, 1.2 + 0.8 * u, u < 0.5 ? '#ffd27a' : '#c8703f', true, { dotted: u < 0.5 ? 0 : 3 }) },
      { t: 0, emit: 'emberRing', n: 26, at: 'source', y: 0.4, ring: 0.4, dir: 'out' },
      { t: 0, emit: 'hotFlash', n: 6, at: 'source', y: 1.0 },
      { t: 0, dur: 0.5, at: 'source', light: { color: '#ffd27a', radius: 2.6, intensity: 1.6, steps: 4 }, fade: 0.6 },
      { t: 0, shake: [1, 0.12] },
    ],
  },
  // R Furnace Drop, cast: dust at take-off, a stepped ring where he will land, an ember trail in flight.
  'brannoc.r': {
    id: 'brannoc.r',
    land: 'brannoc.r:land',
    parts: [
      { t: 0, emit: 'dust', n: 12, at: 'origin', y: 0.1, ring: 0.5, dir: 'out' },
      { t: 0, dur: 0.6, at: 'point', decal: { shape: 'ring', r: 3.5, color: 'side', alpha: 0.9, dotted: true } },
      { t: 0, dur: 0.6, at: 'point', decal: { shape: 'circle', r: 3.5, color: 'side', alpha: 0.5, grow: [0.2, 1] } },
      { t: 0, dur: 0.6, emit: 'trailEmber', rate: 60, at: 'source', y: 1.2, dir: 'up' },
      { t: 0, dur: 0.6, at: 'source', light: { color: KILN, radius: 2.4, intensity: 1.2, steps: 3, y: 1.2 }, fade: 0 },
      { t: 0.6, play: 'brannoc.r:land', at: 'point', solo: true }, // in a match the sim `land` event plays it
      // the falling ember seen in the strip's first frame
      { t: 0.3, dur: 0.3, at: 'point', draw: (pen, x, y, z, u, I) => {
        const k = 1 - u, hx = x + 2.4 * k, hy = y + 0.4 + 4.2 * k;
        I.vx = -0.5; I.vz = 0;
        // a solid streak of 3 px blocks (1 px lines read dark under the engine's outline)
        for (let j = 1; j <= 14; j++) {
          const t = j / 14;
          pen.px(hx + 1.6 * t, hy + 2.8 * t, z, FALL_TRAIL[Math.min(3, Math.floor(t * 4))], 1, t < 0.6 ? 3 : 2);
        }
        shotOrb(pen, hx, hy, z, I, FALL);
      } },
    ],
  },
  // Furnace Drop landing: hit spark, flash ring, burning ring for 3 s, square smoke puffs.
  'brannoc.r:land': {
    id: 'brannoc.r:land',
    parts: [
      { t: 0, dur: 0.05, at: 'point', draw: (pen, x, y, z) => { pen.ring(x, y + 0.02, z, 3.5, '#fff1c9', true); pen.ring(x, y + 0.02, z, 3.3, '#ffd27a', true); } },
      { t: 0, emit: 'hotFlash', n: 10, at: 'point', y: 0.5, spread: 0.4 },
      { t: 0, emit: 'spark', n: 30, at: 'point', y: 0.4, ring: 0.2, spread: 0.6, dir: 'out', lift: 0.7 },
      { t: 0, emit: 'ember', n: 24, at: 'point', y: 0.3, ring: 3.5, spread: 0.3, dir: 'up' },
      { ground: true, t: 0.03, dur: R(3, 3, 3), at: 'point', draw: (pen, x, y, z, u, I) => flameRing(pen, x, y, z, 3.5, u, I) },
      { t: 0.05, emit: 'smokeSquare', n: 12, at: 'point', y: 0.5, ring: 3.3, spread: 0.6, dir: 'up' },
      { t: 0.5, emit: 'smokeSquare', n: 8, at: 'point', y: 0.5, ring: 3.3, spread: 0.6, dir: 'up' },
      { t: 0.1, dur: 2.9, emit: 'smokeSquare', rate: 7, at: 'point', y: 0.4, ring: 3.4, spread: 0.3, dir: 'up' },
      { t: 0, dur: 3, emit: 'ember', rate: 16, at: 'point', y: 0.4, ring: 3.5, spread: 0.2, dir: 'up' },
      { t: 0, dur: 0.25, at: 'point', light: { color: '#fff1c9', radius: 3, intensity: 2, steps: 4 }, fade: 0.8 },
      { t: 0, dur: 3, at: 'point', light: { color: KILN, radius: 4.6, intensity: 1.5, steps: 4, flicker: 0.1 }, fade: 0.25 },
      { t: 0, dur: 3, at: 'point', decal: { shape: 'scorch', r: 3.5, color: '#2b1d1a', alpha: 0.5 } },
      { t: 0, shake: [2, 0.2] },
    ],
  },
};
