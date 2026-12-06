// Root bridge (props-bridges; Mossvault): one great root arching over the ground with moss on top.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'root-bridge', kind: 'prop', displayHeight: 2.0, materials: { wood: 'wood', moss: 'moss' }, palette: PROP_PALETTE,
  parts: [
    { name: 'root', op: 'sweep', shape: [[0.35, 0], [0, 0.3], [-0.35, 0], [0, -0.3]], path: [[-4, 0, 0], [-2.5, 1.5, 0], [0, 2.0, 0], [2.5, 1.5, 0], [4, 0, 0]], taper: [1.4, 0.9],
      material: 'wood', color: '#3a2a20' },
    { name: 'moss', op: 'box', size: [2.4, 0.15, 0.7], at: [0, 2.2, 0], material: 'moss', color: '#406d48' },
  ],
};
