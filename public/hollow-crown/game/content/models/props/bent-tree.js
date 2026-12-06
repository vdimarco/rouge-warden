// Wind-bent tree (props-trees): a leaning trunk with one swept crown, for the Old Causeway and Kilnmoor.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'bent-tree', kind: 'prop', displayHeight: 2.8, materials: { bark: 'wood', leaves: 'foliage' }, palette: PROP_PALETTE,
  parts: [
    { name: 'trunk', op: 'sweep', shape: [[0.14, 0], [0, 0.14], [-0.14, 0], [0, -0.14]], path: [[0, 0, 0], [0.1, 0.8, 0], [0.45, 1.5, 0], [0.9, 2.0, 0]], taper: [1.3, 0.6],
      material: 'bark', color: '#3a2a20' },
    { name: 'crown', op: 'sphere', r: 0.85, level: 1, at: [1.0, 2.15, 0], scale: [1.5, 0.6, 1.0], jitter: 0.08, seed: 5, material: 'leaves', color: '#2d5837',
      paint: { pattern: 'noise', colors: ['#2d5837', '#406d48'], scale: 0.45 } },
    { name: 'crown-low', op: 'sphere', r: 0.55, level: 1, at: [0.3, 1.75, 0.2], scale: [1.3, 0.6, 1.0], jitter: 0.06, seed: 6, material: 'leaves', color: '#20342a' },
  ],
};
