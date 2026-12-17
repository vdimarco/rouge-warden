// Chimney stack (Kilnreach): a square brick stack with a dark top.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'chimney', kind: 'prop', displayHeight: 2.6, materials: { brick: 'brick' }, palette: PROP_PALETTE,
  parts: [
    { name: 'stack', op: 'box', size: [0.8, 2.4, 0.8], at: [0, 1.2, 0], material: 'brick', color: '#c8703f',
      paint: { pattern: 'bricks', colors: ['#c8703f', '#9c4a2f'], scale: 0.3, rowHeight: 0.18 } },
    { name: 'top', op: 'box', size: [0.95, 0.2, 0.95], at: [0, 2.5, 0], material: 'brick', color: '#5a2e22' },
  ],
};
