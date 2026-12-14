// Veilwood shop, from refs/locked/structures/vei-shop.webp: the seedtrader's hollow stump and the
// beetle shopkeeper. A wide hollow stump on spreading roots, its rim ragged and mossy teal, with an oval
// hole in the front holding shelves of glowing jars (teal and violet), teal fungus round the foot, and
// beside it a round brown beetle with antennae, big dark eyes and a violet scarf.
// Units: 1 = about 70 sheet px (this sheet is drawn larger than the others). Kept as a factory so the
// fit can vary the shape numbers.
import { VEIL_PALETTE, MATS, shellParts } from './_common.js';
import { roots } from './_veil.js';

const fx = (v) => +v.toFixed(3);
function shroom(name, x, z, h, r) {
  return [
    { name: `${name}Stem`, op: 'cylinder', r: fx(r * 0.3), h, seg: 5, at: [x, fx(h / 2), z], material: 'moss', color: '#8a8f96' },
    { name, op: 'lathe', seg: 7, profile: [[r, 0], [fx(r * 0.9), 0.1], [fx(r * 0.45), fx(r * 0.55)], [0, fx(r * 0.6)]], at: [x, h, z], material: 'crystal', color: '#5ff2e0', emissive: 0.7 },
  ];
}
// the shelf hole: a flat oval on the stump front
const OVAL = Array.from({ length: 12 }, (_, i) => [fx(0.55 * Math.cos((i / 12) * Math.PI * 2)), fx(0.75 * Math.sin((i / 12) * Math.PI * 2))]);
const jar = (name, x, y, z, color) => ({ name, op: 'cylinder', r: 0.11, h: 0.22, seg: 6, at: [x, y, z], material: 'glass', color, emissive: 0.8 });

export function make(o = {}) {
  const { R = 1.2, H = 3.2, BX = 3.2, BS = 1, RR = 0.9, RW = 0.2, FL = 0.6, TOP = 0.1, pitch = 28, yaw = 10 } = o;
  const F = R * 0.95; // front face of the stump (z)
  const beetle = (x) => [
    { name: 'beetle', op: 'lathe', seg: 10, profile: [[0, 0.25], [0.7, 0.45], [0.85, 0.95], [0.7, 1.45], [0, 1.6]].map(([a, b]) => [fx(a * BS), fx(b * BS)]), at: [x, 0, 0.6],
      material: 'bark', color: '#3a2a20', paint: { pattern: 'stripes', colors: ['#3a2a20', '#2a1d1c'], scale: 0.25 } },
    { name: 'beetleHead', op: 'sphere', r: fx(0.48 * BS), seg: 8, at: [x, fx(1.75 * BS), 0.75], material: 'bark', color: '#6a4a30' },
    { name: 'eyeL', op: 'sphere', r: fx(0.13 * BS), seg: 6, at: [fx(x - 0.2 * BS), fx(1.8 * BS), fx(0.75 + 0.42 * BS)], material: 'glass', color: '#0b0e24' },
    { name: 'eyeR', op: 'sphere', r: fx(0.13 * BS), seg: 6, at: [fx(x + 0.2 * BS), fx(1.8 * BS), fx(0.75 + 0.42 * BS)], material: 'glass', color: '#0b0e24' },
    { name: 'antennaL', op: 'sweep', shape: [[-0.04, -0.04], [0.04, -0.04], [0.04, 0.04], [-0.04, 0.04]],
      path: [[fx(x - 0.15 * BS), fx(2.15 * BS), 0.75], [fx(x - 0.3 * BS), fx(2.65 * BS), 0.7], [fx(x - 0.15 * BS), fx(2.85 * BS), 0.8]], material: 'bark', color: '#3a2a20' },
    { name: 'antennaR', op: 'sweep', shape: [[-0.04, -0.04], [0.04, -0.04], [0.04, 0.04], [-0.04, 0.04]],
      path: [[fx(x + 0.15 * BS), fx(2.15 * BS), 0.75], [fx(x + 0.35 * BS), fx(2.6 * BS), 0.7], [fx(x + 0.5 * BS), fx(2.7 * BS), 0.8]], material: 'bark', color: '#3a2a20' },
    { name: 'scarf', op: 'torus', R: fx(0.5 * BS), r: fx(0.13 * BS), seg: 10, seg2: 4, at: [x, fx(1.4 * BS), 0.65], material: 'cloth', color: '#6a4a9a' },
    { name: 'scarfTail', op: 'box', size: [fx(0.9 * BS), fx(0.2 * BS), 0.1], at: [fx(x + 0.85 * BS), fx(1.3 * BS), 0.7], rot: [0, 0, -15], material: 'cloth', color: '#6a4a9a' },
    { name: 'scarfEnd', op: 'box', size: [fx(0.22 * BS), fx(0.55 * BS), 0.1], at: [fx(x - 0.2 * BS), fx(1.05 * BS), fx(0.65 + 0.5 * BS)], material: 'cloth', color: '#6a4a9a' },
    { name: 'legs', op: 'box', size: [fx(1.0 * BS), 0.3, 0.5], at: [x, 0.15, 0.6], material: 'bark', color: '#3a2a20' },
    { name: 'armL', op: 'box', size: [0.4, 0.12, 0.12], at: [fx(x - 0.85 * BS), fx(1.0 * BS), 0.7], rot: [0, 0, 35], material: 'bark', color: '#3a2a20' },
  ];
  return {
    id: 'shop-veilwood',
    ref: {
      file: 'structures/vei-shop.webp', bg: '#33364c', px: 3, pitch, yaw,
      // the stump (the largest shape); the beetle stands apart, so the mask leaves it out on both sides
      views: { threeQuarter: { rect: [25, 115, 460, 450] } },
    },
    kind: 'structure', displayHeight: 3.4, // 2.8 before the shop follow-up ("players must see where the shop is")
    screenHeight: null, // no game camera height target (none in BUILD_PLAN G2c)
    materials: MATS,
    palette: VEIL_PALETTE,
    parts: [
      ...roots(7, R + RR, 1.3, 'root', { color: '#3a2a20', turn: 10, w: RW }),
      { name: 'stump', op: 'lathe', seg: 10, profile: [[R + FL, 0], [R + FL * 0.25, 0.6], [R, 1.4], [R + TOP * 0.5, H - 0.2], [R + TOP, H], [R + TOP - 0.25, H + 0.05], [R - 0.3, H - 0.5], [0, H - 0.6]],
        jitter: 0.06, smooth: false, material: 'bark', color: '#3a2a20', paint: { pattern: 'stripes', colors: ['#3a2a20', '#2a1d1c', '#3a2a20'], scale: 0.22 } },
      { name: 'rimMoss', op: 'torus', R: R - 0.08, r: 0.14, seg: 12, seg2: 4, at: [0, H, 0], material: 'moss', color: '#3d818c' },
      { name: 'hole', op: 'extrude', shape: OVAL, depth: 0.12, at: [-0.25, 1.5, F + 0.0], material: 'bark', color: '#2a1d1c' },
      { name: 'holeRim', op: 'extrude', shape: OVAL.map(([x, y]) => [fx(x * 1.12), fx(y * 1.08)]), depth: 0.08, at: [-0.25, 1.5, F - 0.04], material: 'moss', color: '#3d818c' },
      { name: 'shelfA', op: 'box', size: [1.0, 0.07, 0.3], at: [-0.25, 1.2, F + 0.02], rot: [0, 0, -12], material: 'wood', color: '#6a4a30' },
      { name: 'shelfB', op: 'box', size: [1.0, 0.07, 0.3], at: [-0.25, 1.65, F + 0.02], rot: [0, 0, -12], material: 'wood', color: '#6a4a30' },
      jar('jarA', -0.55, 1.4, F + 0.06, '#5ff2e0'), jar('jarB', -0.2, 1.36, F + 0.08, '#b07aff'), jar('jarC', 0.1, 1.3, F + 0.06, '#b07aff'),
      jar('jarD', -0.5, 1.86, F + 0.06, '#5ff2e0'), jar('jarE', -0.15, 1.82, F + 0.06, '#5ff2e0'), jar('jarF', -0.4, 1.0, F + 0.06, '#b07aff'),
      { name: 'mossA', op: 'box', size: [0.3, 0.25, 0.06], at: [0.75, 2.3, F + 0.02], rot: [0, 25, 0], material: 'moss', color: '#3d818c' },
      ...shroom('shroomA', R + 0.6, 0.6, 1.0, 0.32), ...shroom('shroomB', -R - 0.6, 0.8, 0.45, 0.26), ...shroom('shroomC', -0.2, R + 0.8, 0.3, 0.22),
      ...beetle(BX),
    ],
    sockets: { jars: { at: [-0.25, 1.5, F + 0.3] }, fungus: { at: [R + 0.6, 1.0, 0.6] }, keeper: { at: [BX, 1.8, 0.8] } },
    lights: [
      { socket: 'jars', color: '#b07aff', radius: 2.5, intensity: 0.7, steps: 3, pulse: 3, pulseDepth: 0.3 },
      { socket: 'fungus', color: '#5ff2e0', radius: 2, intensity: 0.5, steps: 3, pulse: 2.4, pulseDepth: 0.3 },
    ],
    emitters: [{ socket: 'fungus', fx: 'sporeSquare', rate: 0.5 }],
    // The shop is not attacked in play; stages kept for the shared contract: jars fall, then the rim
    // splits and the fungus fades, then a burnt split stump.
    stages: {
      66: [{ name: 'jarD', hide: true }, { name: 'jarE', hide: true }, { name: 'jarDown66', op: 'cylinder', r: 0.11, h: 0.22, seg: 6, at: [0.4, 0.11, F + 0.7], rot: [90, 0, 0], material: 'glass', color: '#5ff2e0' }],
      33: [...['jarD', 'jarE', 'jarA', 'shelfB', 'rimMoss', 'shroomA', 'shroomAStem'].map((name) => ({ name, hide: true })),
        { name: 'stump', profile: [[R + 0.45, 0], [R + 0.1, 0.6], [R, 1.4], [R - 0.05, H - 0.8], [R - 0.3, H - 0.6], [0, H - 1.0]] }],
      0: [...['jarA', 'jarB', 'jarC', 'jarD', 'jarE', 'jarF', 'shelfA', 'shelfB', 'rimMoss', 'mossA', 'shroomA', 'shroomAStem', 'shroomB', 'shroomBStem', 'shroomC', 'shroomCStem', 'hole', 'holeRim',
        'beetle', 'beetleHead', 'eyeL', 'eyeR', 'antennaL', 'antennaR', 'scarf', 'scarfTail', 'scarfEnd', 'legs', 'armL'].map((name) => ({ name, hide: true })),
      { name: 'stump', profile: [[R + 0.45, 0], [R + 0.1, 0.5], [R, 1.0], [R - 0.3, 1.1], [0, 0.8]], color: '#2a1d1c' },
      { name: 'splinter', op: 'box', size: [0.25, 1.4, 0.2], at: [0.6, 1.2, -0.5], rot: [0, 0, -10], material: 'bark', color: '#2a1d1c' }],
    },
    variants: { holdFast: shellParts('veilwood', 2.4, 3.6) },
  };
}
export default make();
