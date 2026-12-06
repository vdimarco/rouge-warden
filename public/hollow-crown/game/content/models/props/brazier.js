// Brazier (Kilnreach): a bronze bowl of coals on three legs. The level light sits at y 1.2.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'brazier', kind: 'prop', displayHeight: 1.3, materials: { bronze: 'metal', fire: 'lava' }, palette: PROP_PALETTE,
  parts: [
    { name: 'stand', op: 'cylinder', r: 0.08, r2: 0.05, h: 0.8, seg: 5, at: [0, 0.4, 0], material: 'bronze', color: '#5a2e22' },
    { name: 'bowl', op: 'lathe', seg: 8, profile: [[0.1, 0.8], [0.45, 0.95], [0.5, 1.1], [0.42, 1.12]], material: 'bronze', color: '#9c4a2f', cap: false },
    { name: 'coals', op: 'cylinder', r: 0.42, h: 0.08, seg: 8, at: [0, 1.08, 0], material: 'fire', color: '#ff6a1f', emissive: 0.9 },
    { name: 'flame', op: 'cone', r: 0.25, h: 0.35, seg: 5, at: [0, 1.3, 0], material: 'fire', color: '#ffb347', emissive: 1 },
  ],
};
