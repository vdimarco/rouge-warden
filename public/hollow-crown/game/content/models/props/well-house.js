// Well-house (Wellstone Ford): a round stone well under a little roof on posts, with a lantern.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'well-house', kind: 'prop', displayHeight: 2.4, materials: { stone: 'stone', wood: 'wood', glass: 'glass' }, palette: PROP_PALETTE,
  parts: [
    { name: 'well', op: 'lathe', seg: 8, profile: [[0.9, 0], [0.9, 0.7], [0.7, 0.7], [0.7, 0.4], [0, 0.4]], material: 'stone', color: '#8e8a86',
      paint: { pattern: 'bricks', colors: ['#8e8a86', '#5d605c'], scale: 0.35, rowHeight: 0.2, round: true, radius: 0.9 } },
    { name: 'post-l', op: 'box', size: [0.14, 1.6, 0.14], at: [-0.8, 1.5, 0], material: 'wood', color: '#3a2a20' },
    { name: 'post-r', op: 'box', size: [0.14, 1.6, 0.14], at: [0.8, 1.5, 0], material: 'wood', color: '#3a2a20' },
    { name: 'roof', op: 'cone', r: 1.35, h: 0.8, seg: 4, at: [0, 2.6, 0], rot: [0, 45, 0], material: 'wood', color: '#5a2e22',
      paint: { pattern: 'planks', colors: ['#5a2e22', '#3a2a20'], scale: 0.25 } },
    { name: 'lantern', op: 'box', size: [0.25, 0.3, 0.25], at: [0, 1.9, 0], material: 'glass', color: '#ffd27a', emissive: 0.9 },
  ],
};
