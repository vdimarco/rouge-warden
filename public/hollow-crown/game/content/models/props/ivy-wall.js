// Ivy wall (props-ruins; Kilnmoor Ruins): a broken brick wall with ivy hanging down.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'ivy-wall', kind: 'prop', displayHeight: 1.9, materials: { brick: 'brick', ivy: 'foliage' }, palette: PROP_PALETTE,
  parts: [
    { name: 'wall', op: 'box', size: [2.4, 1.6, 0.5], at: [0, 0.8, 0], material: 'brick', color: '#9c4a2f',
      paint: { pattern: 'bricks', colors: ['#9c4a2f', '#5a2e22'], scale: 0.35, rowHeight: 0.2 } },
    { name: 'top', op: 'box', size: [1.2, 0.4, 0.5], at: [-0.5, 1.75, 0], material: 'brick', color: '#c8703f',
      paint: { pattern: 'bricks', colors: ['#c8703f', '#9c4a2f'], scale: 0.35, rowHeight: 0.2 } },
    { name: 'ivy-a', op: 'box', size: [0.7, 1.2, 0.56], at: [-0.6, 1.2, 0], jitter: 0.05, material: 'ivy', color: '#2d5837',
      paint: { pattern: 'noise', colors: ['#2d5837', '#406d48'], scale: 0.2 } },
    { name: 'ivy-b', op: 'box', size: [0.5, 0.8, 0.56], at: [0.8, 0.7, 0], jitter: 0.05, material: 'ivy', color: '#21372c' },
  ],
};
