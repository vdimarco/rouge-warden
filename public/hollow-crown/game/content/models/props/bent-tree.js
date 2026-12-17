// Wind-bent tree (props-trees): a leaning trunk with one swept crown, for the Old Causeway and Kilnmoor.
// Graphics round 3 (track W): the swept crown is two leaf-cluster crowns (_canopy.js) along the sweep, not two
// flattened spheres (they read as flat green lozenges from the game camera).
import { PROP_PALETTE } from './_palette.js';
import { canopy } from './_canopy.js';
export default {
  id: 'bent-tree', kind: 'prop', displayHeight: 2.8, materials: { bark: 'wood', leaves: 'foliage' }, palette: PROP_PALETTE,
  parts: [
    { name: 'trunk', op: 'sweep', shape: [[0.14, 0], [0, 0.14], [-0.14, 0], [0, -0.14]], path: [[0, 0, 0], [0.1, 0.8, 0], [0.45, 1.5, 0], [0.9, 2.0, 0]], taper: [1.3, 0.6],
      material: 'bark', color: '#3a2a20' },
    ...canopy({ name: 'crown', at: [0.95, 2.15, 0], r: 0.8, squash: 0.7, colors: ['#21372c', '#2d5837', '#406d48'], side: 3, tops: 2, seed: 5 }),
    ...canopy({ name: 'crown-low', at: [0.3, 1.8, 0.2], r: 0.55, squash: 0.7, colors: ['#1a2a26', '#21372c', '#2d5837'], side: 2, tops: 1, seed: 6 }),
  ],
};
