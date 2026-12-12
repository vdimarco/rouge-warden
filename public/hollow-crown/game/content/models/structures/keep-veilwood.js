// Veilwood Keep (inner tower), from refs/structures/vei-towers.webp (middle tree), BIBLE 7.1.
// A bigger living tree than the Watch: wider roots on a ring of stones, teal veins glowing up the
// trunk, a broad crown of dark leaf clumps, and two teal crystal pods hanging left and right. Both
// pods pulse, out of step. The sheet is not locked, so its IoU is reported only.
// Units: 1 = about 40 sheet px.
import { VEIL_PALETTE, MATS, shellParts } from './_common.js';
import { stoneBase, roots, branch, canopy, pod, vein } from './_veil.js';

const POD1 = [-1.4, 3.2, 0.2], POD2 = [1.3, 3.3, -0.1];
const leaves = [...canopy('leaf', [0, 6.6, 0], 1.8, 9, 0.8), ...canopy('leafB', [0, 6.0, 0], 2.3, 7, 0.6)];
export default {
  id: 'keep-veilwood',
  ref: {
    file: 'structures/vei-towers.webp', locked: false, bg: '#313851', px: 3, pitch: 28, yaw: 0,
    // the tree and its stones; the ground pool round it is a light, not mesh
    views: { threeQuarter: { rect: [395, 85, 240, 390], keep: [[395, 85, 240, 320], { e: [510, 440, 78, 32] }] } },
  },
  kind: 'structure', displayHeight: 5.1,
  materials: MATS,
  palette: VEIL_PALETTE,
  parts: [
    stoneBase(1.7, 0.4),
    ...roots(7, 2.0, 1.3),
    { name: 'trunk', op: 'lathe', seg: 6, profile: [[0.55, 0.35], [0.4, 2.0], [0.32, 4.2], [0.2, 6.2], [0, 7.0]], material: 'bark', color: '#2a1d1c',
      paint: { pattern: 'stripes', colors: ['#2a1d1c', '#3a2a20'], scale: 0.15 } },
    vein('veinA', 60, 0.5, 5.2, 0.5, 0.25), vein('veinB', 200, 0.5, 4.6, 0.5, 0.28), vein('veinC', 300, 1.0, 5.6, 0.45, 0.22),
    branch('branchL', 4.0, 175, 1.6, 0.6), branch('branchR', 4.2, 0, 1.5, 0.6),
    branch('branchB', 5.0, 120, 1.4, 1.0), branch('branchF', 5.2, -70, 1.3, 1.0), branch('branchT', 5.6, 40, 1.4, 1.1),
    ...leaves,
    ...pod('pod1', POD1, 1.5, 0.45),
    ...pod('pod2', POD2, 1.5, 0.45),
  ],
  sockets: { pod1: { at: POD1 }, pod2: { at: POD2 }, shot: { at: [0, 5.2, 0] } },
  lights: [
    { socket: 'pod1', color: '#5ff2e0', radius: 4, intensity: 0.9, steps: 3, pulse: 2.6, pulseDepth: 0.4 },
    { socket: 'pod2', color: '#5ff2e0', radius: 4, intensity: 0.9, steps: 3, pulse: 3.1, pulseDepth: 0.4 },
  ],
  emitters: [{ socket: 'pod1', fx: 'sporeSquare', rate: 0.5 }, { socket: 'pod2', fx: 'sporeSquare', rate: 0.5 }],
  // 66: clumps drop, a vein goes dark; 33: half the crown is gone, one pod falls and cracks on the
  // ground; 0: a split stump in its roots.
  stages: {
    66: [{ name: 'leaf1', hide: true }, { name: 'leaf6', hide: true }, { name: 'leafB3', hide: true }, { name: 'veinC', hide: true },
      { name: 'leafFall66', op: 'sphere', r: 0.4, seg: 6, at: [1.9, 0.35, 1.0], material: 'leaf', color: '#21372c' }],
    33: [{ name: 'leaf1', hide: true }, { name: 'leaf6', hide: true }, { name: 'leafB3', hide: true }, { name: 'veinC', hide: true },
      { name: 'leaf0', hide: true }, { name: 'leaf3', hide: true }, { name: 'leaf4', hide: true }, { name: 'leafTop', hide: true }, { name: 'leafB0', hide: true },
      { name: 'branchT', hide: true }, { name: 'veinB', hide: true }, { name: 'pod2Cord', hide: true },
      { name: 'pod2', at: [1.9, 0.3, 0.6], rot: [0, 0, 70], color: '#3d818c', emissive: 0.4 },
      { name: 'stick33', op: 'box', size: [1.3, 0.14, 0.14], at: [-1.5, 0.1, 1.2], rot: [0, 30, 0], material: 'bark', color: '#2a1d1c' }],
    0: [...leaves.map((p) => ({ name: p.name, hide: true })),
      ...['branchL', 'branchR', 'branchB', 'branchF', 'branchT', 'veinA', 'veinB', 'veinC', 'pod1', 'pod1Cord', 'pod2', 'pod2Cord'].map((name) => ({ name, hide: true })),
      { name: 'trunk', profile: [[0.55, 0.35], [0.45, 1.6], [0.4, 2.4], [0.15, 1.9], [0, 1.7]] },
      { name: 'shard0', op: 'lathe', seg: 6, profile: [[0, 0], [0.25, 0.18], [0, 0.5]], at: [1.7, 0, 1.0], material: 'crystal', color: '#3d818c' },
      { name: 'log0', op: 'cylinder', r: 0.22, h: 2.2, seg: 6, at: [-1.4, 0.24, 1.2], rot: [0, 30, 90], material: 'bark', color: '#2a1d1c' }],
  },
  variants: { holdFast: shellParts('veilwood', 2.2, 8.4) },
};
