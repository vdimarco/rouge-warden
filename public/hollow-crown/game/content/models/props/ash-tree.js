// Amber ash. A pale forked trunk, copper under-leaves and yellow upper tufts.
import { PROP_PALETTE } from './_palette.js';
import { canopy } from './_canopy.js';
export default {
  id: 'ash-tree', kind: 'prop', displayHeight: 3.2, materials: { bark: 'wood', leaves: 'foliage' }, palette: PROP_PALETTE,
  parts: [
    { name: 'trunk', op: 'lathe', seg: 6, profile: [[0.28, 0], [0.18, 0.2], [0.15, 1.4], [0.1, 1.9], [0, 1.95]], material: 'bark', color: '#979779',
      paint: { pattern: 'stripes', colors: ['#979779', '#5d605c'], scale: 0.1, round: true, radius: 0.2 } },
    { name: 'branch', op: 'cylinder', r: 0.06, r2: 0.04, h: 0.8, at: [0.25, 1.6, 0], rot: [0, 0, -40], material: 'bark', color: '#5d605c' },
    { name: 'fork', op: 'cylinder', r: 0.09, r2: 0.04, h: 0.95, at: [-0.24, 1.55, 0], rot: [12, 0, 37], material: 'bark', color: '#6a4a30' },
    ...canopy({ name: 'crown', at: [0, 2.35, 0], r: 1.13, squash: 0.81, colors: ['#6a4a30', '#c8703f', '#ffb347'], accent: '#e8a15a', side: 5, tops: 3, seed: 2 }),
  ],
};
