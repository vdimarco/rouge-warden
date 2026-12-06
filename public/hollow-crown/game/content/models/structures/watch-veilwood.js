// Veilwood Watch (outer tower), from refs/structures/vei-towers.webp (left tree), BIBLE 7.1.
// A living dark tree on a ring of stones: twisted roots, a tapering trunk, a few branches, round dark
// leaf clumps, and one teal crystal pod hanging from a branch. The pod glows and pulses.
// The sheet is not locked (no locked Veilwood towers image), so its IoU is reported only.
// Units: 1 = about 40 sheet px.
import { VEIL_PALETTE, MATS, shellParts } from './_common.js';
import { stoneBase, roots, branch, canopy, pod } from './_veil.js';

const POD = [-1.0, 2.75, 0.2];
const leaves = canopy('leaf', [0.1, 5.4, 0], 1.35, 7, 0.78);
export default {
  id: 'watch-veilwood',
  ref: {
    file: 'structures/vei-towers.webp', locked: false, bg: '#313851', px: 3, pitch: 28, yaw: 0,
    // the tree and its stones; the two-step ground pool round it is a light, not mesh
    views: { threeQuarter: { rect: [135, 160, 190, 315], keep: [[135, 160, 190, 262], { e: [222, 440, 60, 30] }] } },
  },
  kind: 'structure', displayHeight: 5.0,
  materials: MATS,
  palette: VEIL_PALETTE,
  parts: [
    stoneBase(1.3, 0.35),
    ...roots(6, 1.5, 1.1),
    { name: 'trunk', op: 'lathe', seg: 6, profile: [[0.42, 0.3], [0.3, 1.6], [0.24, 3.4], [0.16, 5.0], [0, 5.6]], material: 'bark', color: '#2a1d1c',
      paint: { pattern: 'stripes', colors: ['#2a1d1c', '#3a2a20'], scale: 0.15 } },
    branch('branchL', 3.4, 165, 1.25, 0.55),
    branch('branchR', 4.0, 20, 1.3, 0.7),
    branch('branchB', 4.4, 110, 1.0, 0.8),
    branch('branchT', 4.6, -60, 1.0, 0.9),
    ...leaves,
    ...pod('pod', POD, 1.3, 0.42),
  ],
  sockets: { pod: { at: POD }, shot: { at: [0, 4.5, 0] } },
  lights: [
    { socket: 'pod', color: '#5ff2e0', radius: 4, intensity: 0.9, steps: 3, pulse: 2.6, pulseDepth: 0.4 },
  ],
  emitters: [{ socket: 'pod', fx: 'sporeSquare', rate: 0.6 }],
  // 66: leaf clumps drop and a branch snaps; 33: half the crown is gone and the pod cracks;
  // 0: a broken stump in its roots.
  stages: {
    66: [{ name: 'leaf2', hide: true }, { name: 'leaf5', hide: true }, { name: 'branchT', hide: true },
      { name: 'leafFall66', op: 'sphere', r: 0.35, seg: 6, at: [1.4, 0.3, 0.8], material: 'leaf', color: '#20342a' }],
    33: [{ name: 'leaf2', hide: true }, { name: 'leaf5', hide: true }, { name: 'branchT', hide: true }, { name: 'leaf0', hide: true },
      { name: 'leaf3', hide: true }, { name: 'leafTop', hide: true }, { name: 'branchB', hide: true },
      { name: 'pod', color: '#3d818c', emissive: 0.5 },
      { name: 'leafFall33', op: 'sphere', r: 0.4, seg: 6, at: [1.4, 0.3, 0.8], material: 'leaf', color: '#20342a' },
      { name: 'stick33', op: 'box', size: [1.1, 0.12, 0.12], at: [-1.2, 0.1, 1.0], rot: [0, 30, 0], material: 'bark', color: '#2a1d1c' }],
    0: [...leaves.map((p) => ({ name: p.name, hide: true })), ...['branchL', 'branchR', 'branchB', 'branchT', 'pod', 'podCord'].map((name) => ({ name, hide: true })),
      { name: 'trunk', profile: [[0.42, 0.3], [0.34, 1.3], [0.3, 1.9], [0.12, 1.5], [0, 1.4]] },
      { name: 'shard0', op: 'lathe', seg: 6, profile: [[0, 0], [0.2, 0.15], [0, 0.4]], at: [1.3, 0, 0.9], material: 'crystal', color: '#3d818c' },
      { name: 'log0', op: 'cylinder', r: 0.18, h: 1.6, seg: 6, at: [-1.0, 0.2, 1.0], rot: [0, 30, 90], material: 'bark', color: '#2a1d1c' }],
  },
  variants: { holdFast: shellParts('veilwood', 1.7, 7.0) },
};
