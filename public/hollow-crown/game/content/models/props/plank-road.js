// Plank road (props-bridges; the Reedmarch): a run of boards on the marsh, local x along the road.
// R4 P4F (M-SURFACES): one box per plank in 4 shades with dark gaps (./_planks.js), not one painted box.
import { PROP_PALETTE } from './_palette.js';
import { planks } from './_planks.js';
export default {
  id: 'plank-road', kind: 'prop', displayHeight: 0.19, materials: { wood: 'wood' }, palette: PROP_PALETTE,
  parts: planks({ length: 7.6, width: 2.2, colors: ['#6a4a30', '#3a2a20', '#6a6458', '#9c4a2f'], weights: [4, 3, 2, 1], seed: 11 }),
};
