// Ash tree (Ashfern Wood): pale grey trunk, a rounded grey-green crown with orange leaves.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'ash-tree', kind: 'prop', displayHeight: 3.2, materials: { bark: 'wood', leaves: 'foliage' }, palette: PROP_PALETTE,
  parts: [
    { name: 'trunk', op: 'lathe', seg: 6, profile: [[0.28, 0], [0.18, 0.2], [0.15, 1.4], [0.1, 1.9], [0, 1.95]], material: 'bark', color: '#979779',
      paint: { pattern: 'stripes', colors: ['#979779', '#5d605c'], scale: 0.1, round: true, radius: 0.2 } },
    { name: 'branch', op: 'cylinder', r: 0.06, r2: 0.04, h: 0.8, at: [0.25, 1.6, 0], rot: [0, 0, -40], material: 'bark', color: '#5d605c' },
    { name: 'crown', op: 'sphere', r: 1.0, level: 1, at: [0, 2.35, 0], scale: [1.1, 0.8, 1.1], jitter: 0.1, seed: 2, material: 'leaves', color: '#406d48',
      paint: { pattern: 'noise', colors: ['#406d48', '#c8703f'], scale: 0.5, threshold: 0.35 } },
  ],
};
