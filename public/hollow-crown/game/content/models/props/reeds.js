// Reeds (the Reedmarch, Shardfen, the Ford): a tuft of tall thin blades with seed heads.
import { PROP_PALETTE } from './_palette.js';
const blade = (name, x, z, h, rx, rz, color) => ({ name, op: 'cone', r: 0.06, h, seg: 3, at: [x, h / 2, z], rot: [rx, 0, rz], material: 'leaf', color });
export default {
  id: 'reeds', kind: 'prop', displayHeight: 1.6, materials: { leaf: 'foliage' }, palette: PROP_PALETTE,
  parts: [
    blade('b1', 0, 0, 1.6, 0, 4, '#86b641'), blade('b2', 0.25, 0.1, 1.3, 6, -8, '#4f8a48'), blade('b3', -0.2, 0.15, 1.4, -8, 10, '#9cca43'),
    blade('b4', 0.1, -0.25, 1.1, 12, 0, '#406d48'), blade('b5', -0.3, -0.2, 1.0, -10, -6, '#86b641'), blade('b6', 0.35, -0.15, 0.9, 4, -14, '#4f8a48'),
    { name: 'head', op: 'capsule', r: 0.05, h: 0.22, seg: 4, at: [0.05, 1.5, 0], material: 'leaf', color: '#6a4a30' },
  ],
};
