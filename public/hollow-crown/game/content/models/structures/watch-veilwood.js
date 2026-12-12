// Veilwood Watch (outer tower), BIBLE 7.1: the twisted Veilwood tree of the locked props sheet
// (refs/locked/structures/props-trees.webp, right tree; CR-style 17). A bare, twisted dark trunk with
// green moss winding up it, flared roots, branches that end in flat curls, and one teal crystal pod
// hanging from the right branch. No leaf crown. The pod glows and pulses.
// There is no locked Veilwood tower image, so IoU is reported only: `twisted` against the props tree,
// `threeQuarter` against the older tower sheet (vei-towers.webp, left tree).
// Units: 1 = about 40 sheet px. Shape numbers are read off the props sheet: x from the trunk foot
// (sheet x 905), y up from the root line (sheet y 395).
import { VEIL_PALETTE, MATS, shellParts } from './_common.js';
import { roots, curl, pod } from './_veil.js';

const fx = (v) => +v.toFixed(3);
const POD = [0.83, 2.2, 0.3];
// the trunk's spine: it leans left, then back, as it twists
const SPINE = [[0, 0.05, 0], [-0.05, 1.0, 0.05], [-0.2, 2.2, 0], [-0.12, 3.4, -0.05], [-0.05, 4.6, 0]];
const OCT = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [fx(0.48 * Math.cos((i * Math.PI) / 4)), fx(0.48 * Math.sin((i * Math.PI) / 4))]);
const spineX = (y) => {
  for (let i = 1; i < SPINE.length; i++) if (y <= SPINE[i][1]) {
    const a = SPINE[i - 1], b = SPINE[i], t = (y - a[1]) / (b[1] - a[1]);
    return a[0] + (b[0] - a[0]) * t;
  }
  return SPINE[SPINE.length - 1][0];
};
// a moss streak winding up the trunk (the green lines of the props tree)
function moss(name, a0, y0, y1) {
  const path = [];
  for (let k = 0; k <= 8; k++) {
    const t = k / 8, y = y0 + (y1 - y0) * t, a = ((a0 + 330 * t) * Math.PI) / 180, r = 0.48 * (1 - 0.55 * (y / 4.6)) + 0.03;
    path.push([fx(spineX(y) + Math.cos(a) * r), fx(y), fx(Math.sin(a) * r)]);
  }
  return { name, op: 'sweep', shape: [[-0.04, -0.04], [0.04, -0.04], [0.04, 0.04], [-0.04, 0.04]], path, material: 'moss', color: '#2f5a3a' };
}

const BRANCHES = [
  // the big left curl, sheet (862, 182): out left from the trunk, up and over, winding in
  curl('curlL', [-0.05, 4.1, 0], [-0.85, 4.3, 0.05], [-1.2, 4.95, 0.05], 0.55, -90, -1, 1.1, 0.13),
  // the top curl, sheet (892, 158): the trunk's own tip rises and rolls over to the left
  curl('curlTop', [-0.05, 4.5, 0], [0.12, 5.0, 0], [-0.35, 5.5, 0], 0.48, 0, 1, 1.1, 0.13),
  // top right: a thin branch up to a small curl, sheet (962, 140)
  curl('curlTR', [-0.02, 4.5, 0], [0.75, 5.2, 0], [1.3, 5.5, 0], 0.3, 180, -1, 1.1, 0.09),
  // right, sheet (973, 195)
  curl('curlR', [0.0, 3.7, 0], [0.9, 4.0, 0], [1.6, 4.2, 0], 0.45, 180, -1, 1.1, 0.11),
  // the pod branch, sheet (988, 228); the pod hangs from it at sheet x 943
  curl('curlPod', [0.0, 3.25, 0.05], [1.0, 3.6, 0.15], [1.95, 3.63, 0.15], 0.25, -90, 1, 1.0, 0.09),
  // low left, sheet (857, 260)
  curl('curlLL', [-0.15, 2.3, 0], [-0.85, 2.45, 0.05], [-1.35, 2.75, 0.1], 0.5, -90, -1, 1.1, 0.11),
];
const podParts = pod('pod', POD, 1.85, 0.48).map((p) => (p.name === 'podCord'
  ? { ...p, size: [0.05, 0.5, 0.05], at: [POD[0], fx(POD[1] + 0.925 + 0.25), POD[2]] } : p));

export default {
  id: 'watch-veilwood',
  ref: {
    file: 'structures/vei-towers.webp', locked: false, bg: '#313851', px: 3, pitch: 28, yaw: 0,
    views: {
      // the twisted Veilwood tree of the locked props sheet (CR-style 17); the soft shadow to its right is left out
      twisted: { file: 'locked/structures/props-trees.webp', bg: '#303347', rect: [835, 132, 170, 265], keep: [[835, 132, 170, 215], { e: [900, 372, 52, 22] }] },
      // the older tower sheet (left tree), kept for comparison
      threeQuarter: { rect: [135, 160, 190, 315], keep: [[135, 160, 190, 262], { e: [222, 440, 60, 30] }] },
    },
  },
  kind: 'structure', displayHeight: 6.0,
  materials: MATS,
  palette: VEIL_PALETTE,
  parts: [
    ...roots(7, 1.1, 0.9, 'root', { w: 0.16 }),
    { name: 'trunk', op: 'sweep', shape: OCT, path: SPINE, taper: [1, 0.4], twist: 300, material: 'bark', color: '#2a1d1c',
      paint: { pattern: 'stripes', colors: ['#2a1d1c', '#3a2a20'], scale: 0.15 } },
    moss('mossA', 0, 0.4, 4.2), moss('mossB', 180, 0.8, 4.4),
    ...BRANCHES,
    ...podParts,
  ],
  sockets: { pod: { at: POD }, shot: { at: [0, 4.4, 0] } },
  lights: [
    { socket: 'pod', color: '#5ff2e0', radius: 4, intensity: 0.9, steps: 3, pulse: 2.6, pulseDepth: 0.4 },
  ],
  emitters: [{ socket: 'pod', fx: 'sporeSquare', rate: 0.6 }],
  // 66: the top-right curl snaps and lies by the roots; 33: the upper curls are gone, a moss streak dies
  // and the pod cracks; 0: a broken twisted stump in its roots.
  stages: {
    66: [{ name: 'curlTR', hide: true },
      { name: 'stick66', op: 'box', size: [0.9, 0.1, 0.1], at: [1.3, 0.08, 0.9], rot: [0, -25, 0], material: 'bark', color: '#2a1d1c' }],
    33: [{ name: 'curlTR', hide: true }, { name: 'curlTop', hide: true }, { name: 'curlL', hide: true }, { name: 'mossB', hide: true },
      { name: 'pod', color: '#3d818c', emissive: 0.5 },
      { name: 'stick33', op: 'box', size: [1.1, 0.12, 0.12], at: [-1.2, 0.1, 1.0], rot: [0, 30, 0], material: 'bark', color: '#2a1d1c' },
      { name: 'stick66b', op: 'box', size: [0.9, 0.1, 0.1], at: [1.3, 0.08, 0.9], rot: [0, -25, 0], material: 'bark', color: '#2a1d1c' }],
    0: [...BRANCHES.map((p) => ({ name: p.name, hide: true })), ...['pod', 'podCord', 'mossB'].map((name) => ({ name, hide: true })),
      { name: 'trunk', path: SPINE.slice(0, 3), taper: [1, 0.75] },
      { name: 'mossA', path: moss('m', 0, 0.4, 1.9).path },
      { name: 'shard0', op: 'lathe', seg: 6, profile: [[0, 0], [0.2, 0.15], [0, 0.4]], at: [1.3, 0, 0.9], material: 'crystal', color: '#3d818c' },
      { name: 'log0', op: 'cylinder', r: 0.18, h: 1.6, seg: 6, at: [-1.0, 0.2, 1.0], rot: [0, 30, 90], material: 'bark', color: '#2a1d1c' }],
  },
  variants: { holdFast: shellParts('veilwood', 2.1, 6.8) },
};
