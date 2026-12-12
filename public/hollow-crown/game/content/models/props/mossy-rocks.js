// Mossy rock cluster (props-rocks): three stones with moss on top.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'mossy-rocks', kind: 'prop', displayHeight: 0.9, materials: { rock: 'stone', moss: 'moss' }, palette: PROP_PALETTE,
  parts: [
    { name: 'big', op: 'sphere', r: 0.6, level: 1, scale: [1.1, 0.8, 1], at: [0, 0.4, 0], jitter: 0.1, seed: 1, material: 'rock', color: '#48464c', smooth: false,
      bands: [{ y: [0.25, 1], color: '#406d48', material: 'moss' }] },
    { name: 'mid', op: 'sphere', r: 0.4, level: 1, at: [0.7, 0.25, 0.3], jitter: 0.08, seed: 2, material: 'rock', color: '#5d605c', smooth: false,
      bands: [{ y: [0.2, 1], color: '#2d5837', material: 'moss' }] },
    { name: 'small', op: 'sphere', r: 0.28, level: 1, at: [-0.55, 0.18, 0.45], jitter: 0.06, seed: 3, material: 'rock', color: '#48464c', smooth: false },
  ],
};
