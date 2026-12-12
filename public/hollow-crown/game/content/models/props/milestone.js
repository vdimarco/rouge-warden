// Toppled milestone (props-ruins; the Old Causeway): a carved post with a rune band.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'milestone', kind: 'prop', displayHeight: 1.1, materials: { stone: 'stone' }, palette: PROP_PALETTE,
  parts: [
    { name: 'post', op: 'roundBox', size: [0.45, 1.1, 0.35], r: 0.08, at: [0, 0.5, 0], rot: [0, 0, 12], material: 'stone', color: '#8e8a86',
      bands: [{ y: [0.2, 0.3], color: '#5d605c' }] },
    { name: 'cap', op: 'cone', r: 0.32, h: 0.25, seg: 4, at: [-0.12, 1.12, 0], rot: [0, 45, 12], material: 'stone', color: '#5d605c' },
    { name: 'foot', op: 'box', size: [0.7, 0.15, 0.55], at: [0, 0.07, 0], material: 'stone', color: '#48464c' },
  ],
};
