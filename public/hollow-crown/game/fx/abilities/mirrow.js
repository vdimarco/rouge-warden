// Mirrow, the Duskmoth (BIBLE 4.4). Lampsnuffer follows refs/locked/ui-fx/fx-mirrow-lampsnuffer.webp:
// a violet dive streak with a teal trail, moth wings with teal eye spots that open over frames 2 to 4,
// a violet ring closing on the target's own pale teal light, violet and teal motes at the end.
import { R } from '../player.js';
import { mothWings, slash, streak } from '../draw.js';
import { hash2 } from '../pen.js';
import { rgbOf, rgbList } from '../rgb.js';

const TEAL = '#4fe0d0', VIOLET = '#b07aff', DUSK = '#3c2a5a', LILAC = '#8d74b8', PALE = '#c8fff4';
// Option objects made once (draw.js caches shapes on them; no garbage a frame).
const O0 = { angle: 110, colors: ['#e8e0d0', LILAC, '#6a4a9a'], lift: 1.0 };
const O1 = { angle: 110, colors: ['#e8e0d0', LILAC, '#6a4a9a'], lift: 0.7, thick: true };
const O2 = { head: PALE, body: VIOLET, dots: TEAL, edge: DUSK, tail: 0.7 };
const O3 = { head: '#e6e0ff', body: VIOLET, dots: TEAL, edge: '#6a4a9a', tail: 0.8 };

// The closing ring: a speckled dark violet band round a pale teal core (strip frames 5 and 6). A function
// of the effect's own stepped time, so each step is recorded once (pen.keyed).
const RING_TEAL = rgbOf(TEAL), RING_MID = rgbOf('#6a4a9a'), RING_DUSK = rgbOf(DUSK), CORE = rgbList([PALE, TEAL]);
function snuffShape(pen, x, y, z, u, f) {
  const r = 1.5 - 1.0 * u;
  const n = Math.ceil((Math.PI * 2 * r) / (pen.tw * 0.7));
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    for (let j = 0; j < 3; j++) {
      const h = hash2(k * 3 + j, f);
      if (h > 0.66) continue;
      const rr = r + (j - 1) * pen.tw * 1.4 + (h - 0.3) * pen.tw * 2;
      pen.bb(x + Math.cos(a) * rr, y, z, 0, Math.round(Math.sin(a) * rr / pen.tv * 0.6), h < 0.1 ? RING_TEAL : h < 0.35 ? RING_MID : RING_DUSK, h < 0.35 ? 1 : 0, h < 0.25 ? 2 : 1);
    }
  }
  // the target's light being snuffed: pale core shrinks
  pen.orb(x, y, z, u < 0.5 ? 2 : 1, CORE, null, 1);
}
const SNUFF = new Map();
function snuffRing(pen, x, y, z, u, I) {
  const f = Math.floor(I.t * 12);
  pen.keyed(SNUFF, f, x, y, z, snuffShape, Math.round(u * 8) / 8, f);
}

export const MIRROW_FX = {
  // Q Dust Veil: the wings shake out a cloud of dust (radius 3); she fades into it.
  'mirrow.q': {
    id: 'mirrow.q',
    parts: [
      { t: 0, emit: 'dustViolet', n: 40, at: 'origin', y: 0.8, ring: 0.4, spread: 2.4, dir: 'out', lift: 0.3 },
      { t: 0, emit: 'moteViolet', n: 14, at: 'origin', y: 1.0, spread: 2.5, dir: 'up' },
      { t: 0, dur: 0.3, at: 'origin', draw: (pen, x, y, z, u) => pen.ring(x, y + 0.02, z, 1 + 2 * u, u < 0.5 ? VIOLET : '#6a4a9a', true, { dotted: u < 0.5 ? 0 : 3 }) },
      { t: 0, dur: 2, at: 'origin', decal: { shape: 'circle', r: 3, color: 'side', alpha: 0.45, fade: true, rim: true } },
      { t: 0, dur: 0.5, at: 'origin', light: { color: VIOLET, radius: 2.4, intensity: 0.8, steps: 3 }, fade: 0.6 },
      // hidden: a few dim motes trail her while she is veiled
      { t: 0.2, dur: R(1.5, 2, 2.5), emit: 'moteViolet', rate: 5, at: 'source', y: 1.0, spread: 0.4, dir: 'up' },
    ],
  },
  // W Hook Rend: two quick slashes; the second leaves a bleed (4 s).
  'mirrow.w': {
    id: 'mirrow.w',
    parts: [
      { t: 0, dur: 0.12, at: 'target', draw: (pen, x, y, z, u, I) => slash(pen, x, y, z, 0.8, I, u, O0) },
      { t: 0, emit: 'sparkViolet', n: 8, at: 'target', y: 1.0 },
      { t: 0.25, dur: 0.12, at: 'target', draw: (pen, x, y, z, u, I) => slash(pen, x, y, z, 0.8, I, 1 - u, O1) },
      { t: 0.25, emit: 'sparkViolet', n: 10, at: 'target', y: 0.8 },
      { t: 0.25, dur: 4, emit: 'bleed', rate: 4, at: 'target', y: 0.9, dir: 'down' },
      { t: 0, dur: 0.4, at: 'target', light: { color: VIOLET, radius: 1.4, intensity: 0.9, steps: 3 }, fade: 0.6 },
    ],
  },
  // E Moth Flit: she breaks into moths at the start and gathers at the point.
  'mirrow.e': {
    id: 'mirrow.e',
    parts: [
      { t: 0, emit: 'moteViolet', n: 18, at: 'origin', y: 1.0, spread: 0.6 },
      { t: 0, emit: 'mote', n: 6, at: 'origin', y: 1.2, spread: 0.6 },
      { t: 0, dur: 0.15, at: 'origin', draw: (pen, x, y, z, u, I) => streak(pen, I, x, y + 1, z, I.px, I.oy + 1, I.pz, u, O2) },
      { t: 0.1, emit: 'moteViolet', n: 14, at: 'point', y: 1.0, spread: 0.5, dir: 'down' },
      { t: 0.1, emit: 'dust', n: 6, at: 'point', y: 0.1, ring: 0.3, dir: 'out' },
      { t: 0, dur: 0.3, at: 'origin', light: { color: VIOLET, radius: 1.6, intensity: 0.8, steps: 3 }, fade: 0.7 },
      { t: 0.1, dur: 0.3, at: 'point', light: { color: TEAL, radius: 1.6, intensity: 0.8, steps: 3 }, fade: 0.7 },
    ],
  },
  // (the strip in fx.e2e plays the windup, then the cast 0.24 s later, as the sim does)
  // R Lampsnuffer. The sim blinks and deals the damage on the cast tick (no delay op), so the impact is at
  // t = 0 of `mirrow.r` (CR-motion R1 finding 5): the dive streak plays in the windup, from castStart
  // to the cast (0.23 s), then the wings open on the target at the cast (to 0.45 s), the ring closes
  // (to 0.85 s), motes.
  'mirrow.r:windup': {
    id: 'mirrow.r:windup', windup: true,
    parts: [
      { t: 0, dur: 0.24, at: 'target', draw: (pen, x, y, z, u, I) => streak(pen, I, I.ox, I.oy + 2.6, I.oz, x, y + 1.4, z, u * 1.4, O3) },
      { t: 0, dur: 0.24, emit: 'trailTeal', rate: 80, at: 'source', y: 1.2, dir: 'up' },
      { t: 0, dur: 0.24, at: 'source', light: { color: VIOLET, radius: 1.6, intensity: 0.9, steps: 3, y: 1.4 }, fade: 0 },
    ],
  },
  'mirrow.r': {
    id: 'mirrow.r',
    parts: [
      { t: 0, dur: 0.45, at: 'target', y: 1.6, draw: (pen, x, y, z, u, I) => mothWings(pen, x, y, z, Math.min(1, u * 1.5), I) },
      { t: 0, emit: 'moteViolet', n: 10, at: 'target', y: 1.6, spread: 0.8 },
      { t: 0, emit: 'sparkViolet', n: 10, at: 'target', y: 1.4 },
      { t: 0, shake: [1, 0.1] },
      { t: 0.45, dur: 0.4, at: 'target', y: 1.2, draw: (pen, x, y, z, u, I) => snuffRing(pen, x, y, z, u, I) },
      { t: 0.45, emit: 'sparkTeal', n: 8, at: 'target', y: 1.2 },
      { t: 0.85, emit: 'moteViolet', n: 22, at: 'target', y: 1.2, spread: 0.7 },
      { t: 0.85, emit: 'mote', n: 12, at: 'target', y: 1.2, spread: 0.7 },
      { t: 0, dur: 0.85, at: 'target', light: { color: TEAL, radius: 2.2, intensity: 1.1, steps: 4, y: 1.4 }, fadeIn: 0.1, fade: 0.5 },
      { t: 0, dur: 0.45, at: 'target', light: { color: VIOLET, radius: 1.6, intensity: 0.9, steps: 3, y: 1.6 }, fade: 0.5 },
    ],
  },
};
