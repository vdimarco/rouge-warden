// Ruined arch (props-ruins): two stone piers and a broken lintel.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'ruin-arch', kind: 'prop', displayHeight: 2.6, materials: { stone: 'stone', moss: 'moss' }, palette: PROP_PALETTE,
  parts: [
    { name: 'pier-l', op: 'box', size: [0.55, 2.3, 0.6], at: [-1.0, 1.15, 0], material: 'stone', color: '#5d605c',
      paint: { pattern: 'bricks', colors: ['#5d605c', '#48464c'], scale: 0.4, rowHeight: 0.3 } },
    { name: 'pier-r', op: 'box', size: [0.55, 1.6, 0.6], at: [1.0, 0.8, 0], rot: [0, 0, 4], material: 'stone', color: '#5d605c',
      paint: { pattern: 'bricks', colors: ['#5d605c', '#48464c'], scale: 0.4, rowHeight: 0.3 } },
    { name: 'lintel', op: 'box', size: [1.6, 0.35, 0.6], at: [-0.45, 2.45, 0], rot: [0, 0, -8], material: 'stone', color: '#8e8a86' },
    { name: 'fallen', op: 'box', size: [0.7, 0.35, 0.55], at: [1.4, 0.18, 0.6], rot: [0, 30, 0], material: 'stone', color: '#48464c' },
    { name: 'moss', op: 'box', size: [0.6, 0.12, 0.65], at: [-1.0, 2.33, 0], material: 'moss', color: '#406d48' },
  ],
};
