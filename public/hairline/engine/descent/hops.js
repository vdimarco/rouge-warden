// Hop data and the time maths of the descent. Pure. Runs in node.
// One hop = one shrink. Each hop has a log-scale zoom (nm per px), a camera pitch and yaw,
// and two palettes (before and after the swap).
// Round 4: there is no exposure flash. At hop.swap the palette changes, and round it (SWAP_HALF on each side) the
// hero is re-printed part by part from the old rig to the new one. Before it, the next world shows through a
// window under the hero that opens until it fills the screen (hops with a window: true).
import { TIERS, SCALE, LEAD_IN } from './scale.js';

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
    pal: ['B1', 'B1'],
    pitch: [0, 90], yaw: [0, 0], tilt: [0.30, 0.64],   // pitch 0 = side, 90 = plan
    // The end anchor: port P1 of the plan room (views/common.js PORTS.plan, 96,136) on the screen. The plan camera
    // is at y 1 and the rig origin is 2 px under the anchor, so the anchor is (96, 136 - 1 - 2).
    swap: 0.56, window: true, print: true, ax: [240, 96], ay: [176, 133],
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
    pal: ['B1', 'B1'],
    pitch: [90, 30], yaw: [0, 45], tilt: [0.20, 0.62],
    // Start: port P2 of the plan room (392,204). End: the feet of the hero on port P2 of the solid room (world
    // 14,0,150) with the camera of views/solid.js solidCamera: (102, 253). A test checks both against the views.
    swap: 0.66, window: true, print: true, ax: [392, 102], ay: [201, 253],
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
    pal: ['B1', 'B3'],
    pitch: [30, 55], yaw: [45, 20], tilt: [0.55, 1.0],
    swap: 0.78, window: true, ax: [102, 102], ay: [253, 253],
    counter: { unitNm: SCALE.siCellNm, noun: 'SILICON CELLS ACROSS' },
    fact: { text: '28 CELLS SPAN A 15 nm GATE', ratio: 'gateInCells' },
    heroW: [24, 24],
  },
]);

// The lead-in shot (DECISIONS A5). Not a hop: no shrink, no view change, no palette change. The camera zooms from
// the cut end of a 70 um hair to tier A. The carrier is 2.0 um all the way, so it grows on the screen.
export const LEAD = Object.freeze({
  id: 'lead-in', lead: true, from: 'side', to: 'side', tierFrom: 'A', tierTo: 'A',
  title: 'HAIR > TIER A', sub: 'HAIR TO PACKAGE', card: null,
  dive: 'bond pad',
  s0: LEAD_IN.nmPerPx, s1: TIERS.A.nmPerPx,   // 400 nm/px to 100 nm/px
  heroNm: [TIERS.A.heroNm, TIERS.A.heroNm],
  pal: ['B1', 'B1'],
  pitch: [0, 0], yaw: [0, 0], tilt: [0, 1],
  swap: 2, window: false, ax: [240, 240], ay: [176, 176],      // swap 2: never
  counter: { unitNm: SCALE.hairNm, noun: 'HAIRS ACROSS' },
  fact: { text: '143 HAIRS FIT ACROSS A 10 mm DIE', ratio: 'hairPerDie' },
  heroW: [TIERS.A.heroNm / LEAD_IN.nmPerPx, 20],
});

// Half length of the hero re-print, in hop time. The swap of a hop runs from swap - SWAP_HALF to swap + SWAP_HALF.
export const SWAP_HALF = 0.07;
// The window opens over this much hop time and is full screen WINDOW_FULL before the swap.
export const WINDOW_OPEN = 0.17, WINDOW_FULL = 0.015;
// The cross-print at the end of a hop with print: true: the last 20 ticks of a 180 tick hop.
export const PRINT = 20 / 180;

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

// Split global t (0..1) over segments with weights (seconds). Returns { index, u }. u runs 0..1 inside the segment.
export function splitWeighted(t, weights) {
  let total = 0; for (const w of weights) total += w;
  let x = clamp01(t) * total;
  for (let i = 0; i < weights.length; i++) {
    if (x < weights[i] || i === weights.length - 1) return { index: i, u: clamp01(x / weights[i]) };
    x -= weights[i];
  }
  return { index: 0, u: 0 };
}

// Split global t (0..1) over n hops. Returns { index, u }.
export function split(t, n) {
  const x = clamp01(t) * n;
  const index = Math.min(n - 1, Math.floor(x));
  return { index, u: x - index };
}

// State of one hop at local time u (0..1). start: { ax, ay } replaces the start anchor of the hop (a chained
// route starts a hop where the hop before it ended). out: an object to fill (the play path reuses one).
export function hopState(hop, u, start = null, out = {}) {
  u = clamp01(u);
  const ax0 = start ? start.ax : hop.ax[0], ay0 = start ? start.ay : hop.ay[0];
  const e = easeLog(u);
  const s = hop.s0 * Math.pow(hop.s1 / hop.s0, e);       // nm per px, log interpolation
  const p = smooth(hop.tilt[0], hop.tilt[1], u);          // tilt progress
  const pitch = rad(lerp(hop.pitch[0], hop.pitch[1], p));
  const yaw = rad(lerp(hop.yaw[0], hop.yaw[1], p));
  const post = u >= hop.swap;
  // Hero re-print: 0 = the old rig, 1 = the new rig. It is 0.5 at the swap.
  const swapQ = hop.lead ? 0 : clamp01((u - (hop.swap - SWAP_HALF)) / (2 * SWAP_HALF));
  // Window: 0 = the size of the next screen, 1 = it fills this screen. Only before the swap.
  const windowOpen = hop.window && !post ? smooth(hop.swap - WINDOW_OPEN, hop.swap - WINDOW_FULL, u) : 0;
  const heroNm = Math.exp(lerp(Math.log(hop.heroNm[0]), Math.log(hop.heroNm[1]), e));
  const o = out;
  o.u = u; o.e = e; o.s = s; o.pitch = pitch; o.yaw = yaw; o.tiltP = p;
  o.decades = Math.log10(hop.s0 / s);
  o.ax = Math.round(lerp(ax0, hop.ax[1], p)); o.ay = Math.round(lerp(ay0, hop.ay[1], p));   // whole px: the hero and the world move together
  o.ax0 = ax0; o.ay0 = ay0; o.ax1 = hop.ax[1]; o.ay1 = hop.ay[1];
  o.palIdx = post ? 1 : 0;
  o.pal = hop.pal[post ? 1 : 0];
  o.heroNm = heroNm; o.heroW = hop.lead ? hop.heroNm[0] / s : lerp(hop.heroW[0], hop.heroW[1], p);
  o.heroView = post ? hop.to : hop.from;                   // the rig that owns the hero box (width, anchor)
  o.heroFrom = hop.from; o.heroTo = hop.to; o.swapQ = swapQ; // both rigs are drawn while 0 < swapQ < 1
  o.heroScale = hop.lead ? hop.heroNm[0] / s / 20 : 1;     // lead-in only: the 2.0 um carrier, to scale (20 px = 1)
  o.lift = smooth(0.12, 0.55, u);
  o.post = post;                                           // content after the swap
  o.lead = !!hop.lead; o.window = !!hop.window && !post; o.windowOpen = windowOpen;
  // Cross-print: 0 until the last PRINT of the hop, 1 at its end.
  o.printQ = hop.print ? clamp01((u - (1 - PRINT)) / PRINT) : 0;
  return o;
}

// Total zoom of a hop in decades.
export const decadesOf = (hop) => Math.log10(hop.s0 / hop.s1);
