// Veilwood Gate (the base wall's gate), from refs/structures/vei-gate.webp, BIBLE 7.1.
// Two dark trees bend toward each other and knot overhead into a root arch with teal veins. A paved
// road runs through it along the lane (z), so units walk under it. Three violet seed-pod lanterns hang
// inside the arch, high enough to clear the road, and a violet banner with a teal crescent hangs from
// a branch beside it. The pods pulse.
// The sheet is not locked, so its IoU is reported only. Units: 1 = about 40 sheet px.
import { VEIL_PALETTE, MATS, shellParts } from './_common.js';
import { pod } from './_veil.js';

const X = 2.4; // trunk feet at x = +-X
const fx = (v) => +v.toFixed(3);
// one half of the arch, from the foot at side s (-1 left, +1 right) up to the knot at the top
const half = (s) => [[X, 0, 0], [2.3, 1.6, 0], [2.15, 3.0, 0], [1.6, 4.3, 0], [0.7, 5.1, 0], [0, 5.3, 0]].map(([x, y, z]) => [fx(s * x), y, z]);
const TRUNK = [[-0.38, -0.34], [0.38, -0.34], [0.3, 0.34], [-0.3, 0.34]];
const VEIN = [[-0.04, -0.04], [0.04, -0.04], [0.04, 0.04], [-0.04, 0.04]];
const veinPath = (s, dz) => half(s).slice(0, 5).map(([x, y]) => [fx(x * 0.98), y, dz]);

// roots at one foot, all pointing away from the road
function feet(s) {
  const out = [], side = s < 0 ? 'L' : 'R';
  const angles = s < 0 ? [110, 150, 185, 215, 250] : [-70, -30, 5, 35, 70];
  angles.forEach((a, i) => {
    const r = (a * Math.PI) / 180, c = Math.cos(r), sn = -Math.sin(r), len = 1.2 + 0.2 * (i % 3);
    const path = [[0, 0.9, 0], [0.5 * len * c, 0.4, 0.5 * len * sn], [len * c, 0.04, len * sn]].map(([x, y, z]) => [fx(s * X + x), y, fx(z)]);
    out.push({ name: `root${side}${i}`, op: 'sweep', shape: [[-0.12, -0.1], [0.12, -0.1], [0.09, 0.1], [-0.09, 0.1]], path, material: 'bark', color: '#2a1d1c' });
  });
  out.push({ name: `stone${side}`, op: 'box', size: [0.4, 0.6, 0.4], at: [fx(s * (X + 0.3)), 0.3, 1.0], rot: [0, 20, 0], material: 'stone', color: '#5d605c' });
  out.push({ name: `stone${side}b`, op: 'box', size: [0.35, 0.45, 0.35], at: [fx(s * (X + 0.2)), 0.22, -1.1], rot: [0, -15, 0], material: 'stone', color: '#8a8f96' });
  return out;
}
// twigs over the knot
const twig = (name, from, to) => ({ name, op: 'sweep', shape: [[-0.09, -0.09], [0.09, -0.09], [0.07, 0.09], [-0.07, 0.09]], path: [from, [fx((from[0] + to[0]) / 2), fx((from[1] + to[1]) / 2 + 0.2), 0], to], material: 'bark', color: '#2a1d1c' });

const P1 = [-0.85, 3.75, 0.25], P2 = [0.1, 4.25, -0.2], P3 = [0.95, 3.6, 0.1];
// violet pods: reuse the pod shape, then recolour
const violet = (parts) => parts.map((p) => (p.material === 'crystal' ? { ...p, color: '#b07aff', paint: { pattern: 'stripes', colors: ['#b07aff', '#b07aff', '#6a4a9a'], scale: 0.18 } } : p));

export default {
  id: 'gate-veilwood',
  ref: {
    file: 'structures/vei-gate.webp', locked: false, bg: '#222649', px: 3, pitch: 40, yaw: 30,
    // the arch, its roots and the road; the violet ground pool is a light, not mesh
    views: { threeQuarter: { rect: [370, 65, 320, 375], keep: [[370, 65, 320, 225], { p: [[372, 290], [480, 290], [600, 345], [690, 365], [690, 432], [600, 436], [530, 402], [430, 368], [372, 335]] }] } },
  },
  kind: 'structure', displayHeight: 5.2,
  screenHeight: null, // no game camera height target (none in BUILD_PLAN G2c)
  // the lane opening, centred on x = 0, through the whole depth (checked by the test)
  passage: { w: 3.1, h: 2.6 },
  materials: MATS,
  palette: VEIL_PALETTE,
  parts: [
    { name: 'road', op: 'box', size: [3.0, 0.08, 4.6], at: [0, 0.04, 0], material: 'stone', color: '#48464c',
      paint: { pattern: 'bricks', colors: ['#48464c', '#5d605c', '#352f41'], scale: 0.45, rowHeight: 0.45 } },
    { name: 'trunkL', op: 'sweep', shape: TRUNK, path: half(-1), material: 'bark', color: '#3a2a20' },
    { name: 'trunkR', op: 'sweep', shape: TRUNK, path: half(1), material: 'bark', color: '#3a2a20' },
    { name: 'knot', op: 'sphere', r: 0.5, seg: 7, at: [0, 5.25, 0], material: 'bark', color: '#2a1d1c' },
    { name: 'veinL', op: 'sweep', shape: VEIN, path: veinPath(-1, 0.34), material: 'crystal', color: '#5ff2e0', emissive: 1 },
    { name: 'veinR', op: 'sweep', shape: VEIN, path: veinPath(1, 0.34), material: 'crystal', color: '#5ff2e0', emissive: 1 },
    ...feet(-1), ...feet(1),
    twig('twigA', [-1.2, 4.7, 0], [-1.9, 6.4, 0]), twig('twigB', [-0.4, 5.2, 0], [-0.6, 6.9, 0]),
    twig('twigC', [0.7, 5.0, 0], [1.3, 6.6, 0]), twig('twigD', [1.6, 4.3, 0], [2.6, 5.3, 0]),
    ...violet(pod('pod1', P1, 1.0, 0.32)), ...violet(pod('pod2', P2, 0.9, 0.28)), ...violet(pod('pod3', P3, 1.0, 0.32)),
    // banner on an arm off the right tree, outside the road
    { name: 'bannerArm', op: 'box', size: [1.0, 0.1, 0.1], at: [2.75, 4.1, 0.2], material: 'bark', color: '#2a1d1c' },
    { name: 'banner', op: 'extrude', shape: [[-0.32, 0], [0.32, 0], [0.32, -1.9], [0, -2.15], [-0.32, -1.9]], depth: 0.06, at: [3.0, 4.05, 0.3], material: 'cloth', color: '#3c2a5a' },
    { name: 'crescent', op: 'extrude', shape: [[0, 0.32], [-0.2, 0.2], [-0.26, 0], [-0.2, -0.2], [0, -0.32], [-0.1, -0.15], [-0.13, 0], [-0.1, 0.15]], depth: 0.04, at: [3.04, 3.0, 0.36],
      material: 'crystal', color: '#5ff2e0', emissive: 0.8 },
  ],
  sockets: {
    pod1: { at: P1 }, pod2: { at: P2 }, pod3: { at: P3 },
    arch: { at: [0, 0.8, 1.5] }, archBack: { at: [0, 0.8, -1.5] }, spawn: { at: [0, 0, 3.2] },
  },
  lights: [
    { socket: 'pod2', color: '#b07aff', radius: 5, intensity: 0.9, steps: 3, pulse: 3, pulseDepth: 0.35 },
    { socket: 'pod1', color: '#b07aff', radius: 2.5, intensity: 0.6, steps: 3, pulse: 2.4, pulseDepth: 0.35 },
  ],
  emitters: [{ socket: 'pod2', fx: 'sporeSquare', rate: 0.6 }],
  // 66: a twig breaks, a pod goes dark; 33: the banner falls, a pod drops onto the road side, the
  // veins dim; 0: the knot splits and the two trees stand apart as broken stumps.
  stages: {
    66: [{ name: 'twigB', hide: true }, { name: 'pod3', color: '#3c2a5a', emissive: 0.2 },
      { name: 'twig66', op: 'box', size: [1.0, 0.12, 0.12], at: [-3.0, 0.08, 1.6], rot: [0, 30, 0], material: 'bark', color: '#2a1d1c' }],
    33: [{ name: 'twigB', hide: true }, { name: 'twigC', hide: true }, { name: 'banner', hide: true }, { name: 'crescent', hide: true },
      { name: 'pod3', hide: true }, { name: 'pod3Cord', hide: true }, { name: 'veinL', emissive: 0.4 }, { name: 'veinR', emissive: 0.4 },
      { name: 'bannerDown', op: 'box', size: [0.65, 0.05, 1.6], at: [3.2, 0.04, 1.2], rot: [0, 20, 0], material: 'cloth', color: '#3c2a5a' },
      { name: 'podDown', op: 'lathe', seg: 6, profile: [[0, -0.5], [0.32, -0.25], [0.32, 0.25], [0, 0.5]], at: [3.1, 0.3, -1.4], rot: [0, 0, 80], material: 'crystal', color: '#6a4a9a' }],
    0: [...['knot', 'twigA', 'twigB', 'twigC', 'twigD', 'banner', 'crescent', 'bannerArm', 'veinL', 'veinR', 'pod1', 'pod1Cord', 'pod2', 'pod2Cord', 'pod3', 'pod3Cord']
      .map((name) => ({ name, hide: true })),
    { name: 'trunkL', path: half(-1).slice(0, 3) }, { name: 'trunkR', path: half(1).slice(0, 2).concat([[2.0, 2.2, 0.3]]) },
    { name: 'logDown', op: 'cylinder', r: 0.3, h: 2.6, seg: 6, at: [-3.4, 0.3, 0.6], rot: [0, 70, 90], material: 'bark', color: '#3a2a20' }],
  },
  variants: { holdFast: shellParts('veilwood', 3.0, 5.8) },
};
