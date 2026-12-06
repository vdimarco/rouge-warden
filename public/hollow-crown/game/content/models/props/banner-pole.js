// Banner pole (Kilnreach, the Old Causeway): a tall pole with a crimson cloth banner.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'banner-pole', kind: 'prop', displayHeight: 2.8, materials: { wood: 'wood', cloth: 'cloth' }, palette: PROP_PALETTE,
  parts: [
    { name: 'pole', op: 'cylinder', r: 0.06, h: 2.8, seg: 5, at: [0, 1.4, 0], material: 'wood', color: '#3a2a20' },
    { name: 'bar', op: 'box', size: [0.8, 0.06, 0.06], at: [0.3, 2.6, 0], material: 'wood', color: '#3a2a20' },
    { name: 'banner', op: 'box', size: [0.6, 1.1, 0.04], at: [0.35, 2.0, 0], material: 'cloth', color: '#7a1f24',
      bands: [{ y: [-0.1, 0.05], color: '#ffb347' }] },
  ],
};
