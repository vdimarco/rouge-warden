// Veil tree (Veilwood): dark trunk with drooping teal-green veils of leaves.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'veil-tree', kind: 'prop', displayHeight: 3.3, materials: { bark: 'wood', leaves: 'foliage' }, palette: PROP_PALETTE,
  parts: [
    { name: 'trunk', op: 'lathe', seg: 6, twist: 25, profile: [[0.35, 0], [0.2, 0.3], [0.17, 1.8], [0, 2.4]], material: 'bark', color: '#2a1d1c' },
    { name: 'crown', op: 'lathe', seg: 8, jitter: 0.06, seed: 4, material: 'leaves', color: '#20342a',
      profile: [[0.5, 1.0], [1.15, 1.2], [1.25, 1.7], [1.05, 2.4], [0.7, 2.9], [0, 3.3]],
      paint: { pattern: 'stripes', colors: ['#20342a', '#3d818c'], scale: 0.35, round: true, radius: 1 } },
  ],
};
