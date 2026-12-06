// Stone bridge (props-bridges; the Old Causeway at the river): a low deck between parapets, one span
// collapsed. Long axis is local x (yaw it along the lane).
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'stone-bridge', kind: 'prop', displayHeight: 0.9, materials: { stone: 'stone' }, palette: PROP_PALETTE,
  parts: [
    { name: 'deck', op: 'box', size: [9, 0.12, 4.4], at: [0, 0.06, 0], material: 'stone', color: '#5d605c',
      paint: { pattern: 'bricks', colors: ['#5d605c', '#48464c'], scale: 0.7, rowHeight: 0.5 } },
    { name: 'parapet-n', op: 'box', size: [9, 0.6, 0.4], at: [0, 0.4, -2.2], material: 'stone', color: '#8e8a86',
      paint: { pattern: 'bricks', colors: ['#8e8a86', '#5d605c'], scale: 0.5, rowHeight: 0.3 } },
    { name: 'parapet-s', op: 'box', size: [5, 0.6, 0.4], at: [-2, 0.4, 2.2], material: 'stone', color: '#8e8a86',
      paint: { pattern: 'bricks', colors: ['#8e8a86', '#5d605c'], scale: 0.5, rowHeight: 0.3 } },
    { name: 'broken', op: 'box', size: [1.2, 0.3, 0.4], at: [2.2, 0.15, 2.4], rot: [0, 15, 10], material: 'stone', color: '#5d605c' },
    { name: 'post-a', op: 'box', size: [0.55, 0.9, 0.55], at: [-4.4, 0.45, -2.2], material: 'stone', color: '#48464c' },
    { name: 'post-b', op: 'box', size: [0.55, 0.9, 0.55], at: [4.4, 0.45, -2.2], material: 'stone', color: '#48464c' },
  ],
};
