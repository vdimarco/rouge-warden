// Brick kiln (props-ruins; Kilnreach and Kilnmoor): a domed kiln with a glowing mouth.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'ruin-kiln', kind: 'prop', displayHeight: 2.0, materials: { brick: 'brick', fire: 'lava' }, palette: PROP_PALETTE,
  parts: [
    { name: 'dome', op: 'lathe', seg: 8, profile: [[0.95, 0], [0.95, 0.7], [0.75, 1.25], [0.35, 1.6], [0.25, 2.0], [0, 2.0]], material: 'brick', color: '#9c4a2f',
      paint: { pattern: 'bricks', colors: ['#9c4a2f', '#5a2e22'], scale: 0.3, rowHeight: 0.18, round: true, radius: 0.9 } },
    { name: 'mouth', op: 'box', size: [0.55, 0.45, 0.2], at: [0, 0.3, 0.88], material: 'fire', color: '#ff6a1f', emissive: 0.8 },
    { name: 'lip', op: 'box', size: [0.75, 0.12, 0.3], at: [0, 0.6, 0.9], material: 'brick', color: '#5a2e22' },
  ],
};
