// Orange fern (Ashfern Wood): fronds fanned out round a centre.
import { PROP_PALETTE } from './_palette.js';
const frond = (k) => ({ name: 'f' + k, op: 'box', size: [0.9, 0.04, 0.22], at: [Math.cos((k * 72 * Math.PI) / 180) * 0.4, 0.3, -Math.sin((k * 72 * Math.PI) / 180) * 0.4],
  rot: [0, k * 72, 30], material: 'leaf', color: k % 2 ? '#c8703f' : '#e8a15a' });
export default {
  id: 'fern', kind: 'prop', displayHeight: 0.6, materials: { leaf: 'foliage' }, palette: PROP_PALETTE,
  parts: [0, 1, 2, 3, 4].map(frond),
};
