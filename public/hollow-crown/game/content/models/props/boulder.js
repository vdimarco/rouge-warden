// Boulder (props-rocks): one faceted grey stone.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'boulder', kind: 'prop', displayHeight: 1.0, materials: { rock: 'stone' }, palette: PROP_PALETTE,
  parts: [
    { name: 'rock', op: 'sphere', r: 0.75, level: 1, scale: [1.2, 0.8, 1.0], at: [0, 0.45, 0], jitter: 0.12, seed: 7, material: 'rock', color: '#5d605c', smooth: false,
      paint: { pattern: 'noise', colors: ['#5d605c', '#48464c'], scale: 0.4 } },
  ],
};
