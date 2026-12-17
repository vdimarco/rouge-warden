// Dead tree (props-trees): bare twisted trunk with forked branches.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'dead-tree', kind: 'prop', displayHeight: 2.6, materials: { bark: 'wood' }, palette: PROP_PALETTE,
  parts: [
    { name: 'trunk', op: 'lathe', seg: 5, twist: 40, profile: [[0.25, 0], [0.15, 0.25], [0.12, 1.4], [0.06, 2.0], [0, 2.1]], material: 'bark', color: '#3a2a20',
      paint: { pattern: 'stripes', colors: ['#3a2a20', '#48464c'], scale: 0.12, round: true, radius: 0.15 } },
    { name: 'branch-a', op: 'cylinder', r: 0.07, r2: 0.02, h: 1.0, at: [0.35, 1.7, 0], rot: [0, 0, -50], material: 'bark', color: '#48464c' },
    { name: 'branch-b', op: 'cylinder', r: 0.06, r2: 0.02, h: 0.8, at: [-0.25, 1.4, 0.15], rot: [20, 0, 45], material: 'bark', color: '#3a2a20' },
    { name: 'branch-c', op: 'cylinder', r: 0.05, r2: 0.02, h: 0.6, at: [0, 2.1, -0.2], rot: [-35, 0, 0], material: 'bark', color: '#48464c' },
  ],
};
