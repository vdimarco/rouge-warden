// Ashfern. The copper tips spread over a lower skirt of green fronds.
// Leave a notch in each blade big enough to survive the game camera.
import { PROP_PALETTE } from './_palette.js';

const blade = [[0, 0], [0.15, 0.33], [0.07, 0.29], [0.14, 0.56], [0.04, 0.72],
  [0, 0.86], [-0.13, 0.57], [-0.06, 0.51], [-0.15, 0.35]];
const fronds = [
  [6, 68, 1.02, '#2d5837'], [97, 71, 0.9, '#4f8a48'], [177, 66, 1.06, '#406d48'],
  [256, 65, 0.91, '#21372c'], [315, 56, 0.81, '#4f8a48'],
  [49, 47, 0.86, '#c8703f'], [139, 38, 0.88, '#e8a15a'], [228, 47, 0.8, '#9c4a2f'],
  [294, 17, 0.72, '#ffb347'],
];
export default {
  id: 'fern', kind: 'prop', displayHeight: 0.6, materials: { leaf: 'foliage' }, palette: PROP_PALETTE,
  parts: fronds.map(([yaw, tilt, length, color], i) => ({
    name: 'frond' + i, op: 'extrude', shape: blade, depth: 0.035, scale: [1, length, 1],
    at: [0, 0.02, 0], rot: [-tilt, yaw, 0], material: 'leaf', color,
  })),
};
