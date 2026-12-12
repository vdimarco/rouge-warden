// Lantern pod (Mossvault): a hanging seed pod that glows violet, on a curved stalk.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'pod-lantern', kind: 'prop', displayHeight: 2.6, materials: { wood: 'wood', pod: 'crystal' }, palette: PROP_PALETTE,
  parts: [
    { name: 'stalk', op: 'sweep', shape: [[0.07, 0], [0, 0.07], [-0.07, 0], [0, -0.07]], path: [[0, 0, 0], [0, 1.6, 0], [0.3, 2.5, 0], [0.7, 2.6, 0]], material: 'wood', color: '#3a2a20' },
    { name: 'pod', op: 'lathe', seg: 6, profile: [[0, 1.75], [0.2, 1.9], [0.24, 2.15], [0.1, 2.35], [0, 2.4]], at: [0.75, 0, 0], material: 'pod', color: '#b07aff', emissive: 0.8,
      bands: [{ y: [1.75, 1.95], color: '#6a4a9a' }] },
  ],
};
