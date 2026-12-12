// Bush: a low round shrub.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'bush', kind: 'prop', displayHeight: 0.9, materials: { leaves: 'foliage' }, palette: PROP_PALETTE,
  parts: [
    { name: 'a', op: 'sphere', r: 0.55, level: 1, at: [0, 0.45, 0], scale: [1.2, 0.85, 1], jitter: 0.07, seed: 1, material: 'leaves', color: '#2d5837',
      paint: { pattern: 'noise', colors: ['#2d5837', '#406d48'], scale: 0.3 } },
    { name: 'b', op: 'sphere', r: 0.38, level: 1, at: [0.5, 0.3, 0.2], jitter: 0.05, seed: 2, material: 'leaves', color: '#21372c' },
  ],
};
