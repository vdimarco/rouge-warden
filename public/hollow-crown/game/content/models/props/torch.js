// Torch (Kilnreach ramps): a pole with a burning head.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'torch', kind: 'prop', displayHeight: 1.6, materials: { wood: 'wood', fire: 'lava' }, palette: PROP_PALETTE,
  parts: [
    { name: 'pole', op: 'cylinder', r: 0.06, r2: 0.05, h: 1.3, seg: 5, at: [0, 0.65, 0], material: 'wood', color: '#3a2a20' },
    { name: 'wrap', op: 'cylinder', r: 0.1, h: 0.18, seg: 6, at: [0, 1.32, 0], material: 'wood', color: '#5a2e22' },
    { name: 'flame', op: 'cone', r: 0.12, h: 0.3, seg: 5, at: [0, 1.55, 0], material: 'fire', color: '#ffb02e', emissive: 1 },
  ],
};
