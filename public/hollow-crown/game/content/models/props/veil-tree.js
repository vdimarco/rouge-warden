// Veil tree (Veilwood): dark trunk with drooping teal-green veils of leaves.
// Graphics round 3 (track W): the dome had one value, so it read as a flat striped disc. Now the veils have a
// dark under-hem band, and three lit leaf clusters (_canopy.js colours) sit on the crown, so the top is lit and
// the hem shaded at every mood.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'veil-tree', kind: 'prop', displayHeight: 3.3, materials: { bark: 'wood', leaves: 'foliage' }, palette: PROP_PALETTE,
  parts: [
    { name: 'trunk', op: 'lathe', seg: 6, twist: 25, profile: [[0.35, 0], [0.2, 0.3], [0.17, 1.8], [0, 2.4]], material: 'bark', color: '#2a1d1c' },
    { name: 'crown', op: 'lathe', seg: 8, jitter: 0.06, seed: 4, material: 'leaves', color: '#21372c',
      profile: [[0.5, 1.0], [1.15, 1.2], [1.25, 1.7], [1.05, 2.4], [0.7, 2.9], [0, 3.3]],
      paint: { pattern: 'stripes', colors: ['#21372c', '#3d818c'], scale: 0.35, round: true, radius: 1 },
      bands: [{ y: [0.95, 1.45], color: '#1a2a26' }] },
    { name: 'top-a', op: 'sphere', r: 0.5, level: 0, at: [0.35, 3.0, 0.1], scale: [1, 0.75, 1], jitter: 0.05, seed: 7, material: 'leaves', color: '#3d818c' },
    { name: 'top-b', op: 'sphere', r: 0.42, level: 0, at: [-0.3, 2.85, 0.3], scale: [1, 0.75, 1], jitter: 0.05, seed: 8, material: 'leaves', color: '#3d818c' },
    { name: 'top-c', op: 'sphere', r: 0.45, level: 0, at: [0, 2.8, -0.4], scale: [1, 0.75, 1], jitter: 0.05, seed: 9, material: 'leaves', color: '#3d818c' },
  ],
};
