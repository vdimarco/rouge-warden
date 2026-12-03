// Hop data and the time maths of the descent. Pure. Runs in node.
// One hop = one shrink. Each hop has a log-scale zoom (nm per px), a camera pitch and yaw,
// and two palettes (before and after the exposure flash).
import { TIERS, SCALE } from './scale.js';

const rad = (d) => d * Math.PI / 180;
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Hop table. "view" names are the engine view ids. Source of every number: SCALE.md section 3.
export const HOPS = Object.freeze([
  {
    id: 'side-plan', from: 'side', to: 'plan', tierFrom: 'A', tierTo: 'B',
    title: 'TIER A > TIER B', sub: 'PACKAGE TO DIE', card: 'Tier B: plan view',
    dive: 'bond pad',                         // the feature the camera dives into
    s0: TIERS.A.nmPerPx, s1: TIERS.B.nmPerPx,  // 100 nm/px to 5 nm/px
    heroNm: [TIERS.A.heroNm, TIERS.B.heroNm],
    pal: ['B1', 'B2'],
    pitch: [0, 90], yaw: [0, 0], tilt: [0.30, 0.64],   // pitch 0 = side, 90 = plan
    flash: 0.56, ay: [176, 140],
    counter: { unitNm: SCALE.pitchNm, noun: 'WIRE PITCHES ACROSS' },
    fact: { text: '2,300 WIRE PITCHES FIT ACROSS A HAIR', ratio: 'hairPerPitch' },
    heroW: [20, 20],
  },
  {
    id: 'plan-solid', from: 'plan', to: 'solid', tierFrom: 'B', tierTo: 'C',
    title: 'TIER B > TIER C', sub: 'DIE TO TRANSISTOR', card: 'Tier C: transistor',
    dive: 'gate',
    s0: TIERS.B.nmPerPx, s1: TIERS.C.nmPerPx,  // 5 nm/px to 0.4167 nm/px
    heroNm: [TIERS.B.heroNm, TIERS.C.heroNm],
    pal: ['B2', 'B3'],
    pitch: [90, 30], yaw: [0, 45], tilt: [0.20, 0.62],
    flash: 0.66, ay: [140, 108],
    counter: { unitNm: SCALE.gatePitchNm, noun: 'GATE PITCHES ACROSS' },
    fact: { text: '129,000 SILICON CELLS FIT ACROSS A HAIR', ratio: 'hairPerCell' },
    heroW: [20, 24],
  },
  {
    id: 'solid-lattice', from: 'solid', to: 'lattice', tierFrom: 'C', tierTo: 'D',
    title: 'TIER C > TIER D', sub: 'TRANSISTOR TO LATTICE (STUB)', card: 'Tier D: lattice',
    dive: 'fin',
    s0: TIERS.C.nmPerPx, s1: TIERS.D.nmPerPx,  // 0.4167 nm/px to 0.05 nm/px
    heroNm: [TIERS.C.heroNm, TIERS.D.heroNm],
    pal: ['B3', 'B3'],
    pitch: [30, 55], yaw: [45, 20], tilt: [0.55, 1.0],
    flash: 0.78, ay: [108, 150],
    counter: { unitNm: SCALE.siCellNm, noun: 'SILICON CELLS ACROSS' },
    fact: { text: '28 CELLS SPAN A 15 nm GATE', ratio: 'gateInCells' },
    heroW: [24, 24],
  },
]);

const VIEW_RANK = { side: 0, plan: 1, solid: 2, lattice: 3 };

// Choose the hops for a view change. Going up the ladder plays the hops in reverse.
export function hopsFor(fromView, toView) {
  const a = VIEW_RANK[fromView], b = VIEW_RANK[toView];
  if (a === undefined || b === undefined) throw new Error('descent: unknown view ' + fromView + ' > ' + toView);
  if (a === b) return { hops: [], reverse: false };
  const lo = Math.min(a, b), hi = Math.max(a, b);
  const hops = HOPS.slice(lo, hi);
  return { hops, reverse: a > b };
}

// Zoom easing. Mostly linear in log scale, a little soft at both ends. Strictly rising.
export function easeLog(u) { return 0.72 * u + 0.28 * (u * u * (3 - 2 * u)); }

// Split global t (0..1) over n hops. Returns { index, u }.
export function split(t, n) {
  const x = clamp01(t) * n;
  const index = Math.min(n - 1, Math.floor(x));
  return { index, u: x - index };
}

// State of one hop at local time u (0..1).
export function hopState(hop, u) {
  u = clamp01(u);
  const e = easeLog(u);
  const s = hop.s0 * Math.pow(hop.s1 / hop.s0, e);       // nm per px, log interpolation
  const p = smooth(hop.tilt[0], hop.tilt[1], u);          // tilt progress
  const pitch = rad(lerp(hop.pitch[0], hop.pitch[1], p));
  const yaw = rad(lerp(hop.yaw[0], hop.yaw[1], p));
  const fw = 0.05;
  const flash = Math.max(0, 1 - Math.abs(u - hop.flash) / fw);
  const heroNm = Math.exp(lerp(Math.log(hop.heroNm[0]), Math.log(hop.heroNm[1]), e));
  return {
    u, e, s, pitch, yaw, tiltP: p,
    decades: Math.log10(hop.s0 / s),
    ax: 240, ay: lerp(hop.ay[0], hop.ay[1], p),
    flash, palIdx: u >= hop.flash ? 1 : 0,
    pal: hop.pal[u >= hop.flash ? 1 : 0],
    heroNm, heroW: lerp(hop.heroW[0], hop.heroW[1], p),
    heroView: u >= hop.flash ? hop.to : hop.from,           // the hero rig changes under the flash
    lift: smooth(0.12, 0.55, u),
    post: u >= hop.flash,                                  // content after the flash
  };
}

// Total zoom of a hop in decades.
export const decadesOf = (hop) => Math.log10(hop.s0 / hop.s1);
