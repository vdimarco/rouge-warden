// Iron lane lantern. A gold finial and a narrow brass collar catch sunlight.
// A darker hood and cup frame the warm glass. The level light sits at y 1.5.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'lamp-post', kind: 'prop', displayHeight: 2.15, materials: { iron: 'metal', glass: 'glass', stone: 'stone' }, palette: PROP_PALETTE,
  parts: [
    { name: 'foot', op: 'box', size: [0.4, 0.2, 0.4], at: [0, 0.1, 0], material: 'stone', color: '#48464c' },
    { name: 'post', op: 'cylinder', r: 0.06, h: 1.4, seg: 5, at: [0, 0.9, 0], material: 'iron', color: '#232e43' },
    { name: 'finial', op: 'cone', r: 0.19, h: 0.31, seg: 4, at: [0, 2.15, 0], material: 'iron', color: '#ffd27a' },
    { name: 'band', op: 'box', size: [0.17, 0.14, 0.17], at: [0, 1.42, 0], material: 'iron', color: '#e8a15a' },
    { name: 'cup', op: 'box', size: [0.41, 0.10, 0.41], at: [0, 1.6, 0], material: 'iron', color: '#232e43' },
    { name: 'wick', op: 'box', size: [0.2, 0.06, 0.2], at: [0, 1.67, 0], material: 'glass', color: '#9c4a2f', emissive: 0.5 },
    { name: 'core', op: 'box', size: [0.27, 0.30, 0.27], at: [0, 1.8, 0], material: 'glass', color: '#fff1c9', emissive: 1 },
    { name: 'cap', op: 'box', size: [0.4, 0.07, 0.4], at: [0, 1.97, 0], material: 'iron', color: '#6a4a30' },
  ],
};
