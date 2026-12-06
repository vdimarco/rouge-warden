// Lamp post (props-ruins, A-01): an iron post with a lantern head. The level light sits at y 1.5.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'lamp-post', kind: 'prop', displayHeight: 1.9, materials: { iron: 'metal', glass: 'glass', stone: 'stone' }, palette: PROP_PALETTE,
  parts: [
    { name: 'foot', op: 'box', size: [0.4, 0.2, 0.4], at: [0, 0.1, 0], material: 'stone', color: '#48464c' },
    { name: 'post', op: 'cylinder', r: 0.06, h: 1.3, seg: 5, at: [0, 0.85, 0], material: 'iron', color: '#232e43' },
    { name: 'head', op: 'box', size: [0.3, 0.32, 0.3], at: [0, 1.55, 0], material: 'glass', color: '#ffd27a', emissive: 0.9 },
    { name: 'hood', op: 'cone', r: 0.28, h: 0.22, seg: 4, at: [0, 1.82, 0], rot: [0, 45, 0], material: 'iron', color: '#232e43' },
  ],
};
