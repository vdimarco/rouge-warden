// Plank bridge (props-ruins; the Reedmarch at the river): planks on posts, rope rails.
// R4 P4F (M-SURFACES): the deck is one box per plank in 4 shades with dark gaps (./_planks.js).
import { PROP_PALETTE } from './_palette.js';
import { planks } from './_planks.js';
export default {
  id: 'plank-bridge', kind: 'prop', displayHeight: 0.8, materials: { wood: 'wood', rope: 'cloth' }, palette: PROP_PALETTE,
  parts: [
    ...planks({ length: 9, width: 3.6, plank: 0.42, colors: ['#6a4a30', '#3a2a20', '#6a6458', '#9c4a2f'], weights: [4, 3, 2, 1], seed: 23, thick: 0.06 }),
    { name: 'rail-n', op: 'box', size: [9, 0.07, 0.07], at: [0, 0.7, -1.8], material: 'rope', color: '#979779' },
    { name: 'rail-s', op: 'box', size: [9, 0.07, 0.07], at: [0, 0.7, 1.8], material: 'rope', color: '#979779' },
    { name: 'post-a', op: 'cylinder', r: 0.1, h: 0.8, seg: 5, at: [-4.3, 0.4, -1.8], material: 'wood', color: '#3a2a20' },
    { name: 'post-b', op: 'cylinder', r: 0.1, h: 0.8, seg: 5, at: [4.3, 0.4, -1.8], material: 'wood', color: '#3a2a20' },
    { name: 'post-c', op: 'cylinder', r: 0.1, h: 0.8, seg: 5, at: [-4.3, 0.4, 1.8], material: 'wood', color: '#3a2a20' },
    { name: 'post-d', op: 'cylinder', r: 0.1, h: 0.8, seg: 5, at: [4.3, 0.4, 1.8], material: 'wood', color: '#3a2a20' },
  ],
};
