// Plank road (props-bridges; the Reedmarch): a flat run of planks on the marsh, local x along the road.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'plank-road', kind: 'prop', displayHeight: 0.08, materials: { wood: 'wood' }, palette: PROP_PALETTE,
  parts: [
    { name: 'planks', op: 'box', size: [7.6, 0.08, 2.2], at: [0, 0.04, 0], material: 'wood', color: '#6a4a30',
      paint: { pattern: 'planks', colors: ['#6a4a30', '#3a2a20'], scale: 0.35, odd: 0.35 } },
  ],
};
