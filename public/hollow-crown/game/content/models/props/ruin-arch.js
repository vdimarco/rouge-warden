// Broken roadside arch. The top stones curve inwards on one surviving pier.
// These ruins turn in every direction on the map, so both faces have chipped edges.
import { PROP_PALETTE } from './_palette.js';

const stone = (name, shape, depth, color) => ({
  name, op: 'extrude', shape, depth, bevel: 0.055, material: 'stone', color,
});
const moss = (name, at, scale) => ({
  name, op: 'sphere', r: 1, level: 0, at, scale, material: 'moss', color: '#2d5837', smooth: false,
});

export default {
  id: 'ruin-arch', kind: 'prop', displayHeight: 2.6, materials: { stone: 'stone', moss: 'moss' }, palette: PROP_PALETTE,
  parts: [
    stone('foot-l', [[-1.35, 0], [-0.63, 0], [-0.69, 0.58], [-1.28, 0.54]], 0.72, '#48464c'),
    stone('pier-l', [[-1.27, 0.53], [-0.7, 0.57], [-0.75, 1.42], [-1.25, 1.42]], 0.59, '#5d605c'),
    stone('spring', [[-1.31, 1.41], [-0.68, 1.41], [-0.66, 1.73], [-1.19, 1.94]], 0.69, '#48464c'),
    stone('arch', [[-1.2, 1.93], [-0.67, 1.72], [-0.46, 1.98], [-0.75, 2.43], [-1.04, 2.22]], 0.61, '#5d605c'),
    stone('break', [[-0.76, 2.42], [-0.47, 1.97], [-0.1, 2.1], [-0.22, 2.27], [-0.08, 2.56], [-0.39, 2.6]], 0.65, '#48464c'),
    stone('foot-r', [[0.66, 0], [1.35, 0], [1.28, 0.67], [0.7, 0.59]], 0.7, '#48464c'),
    stone('pier-r', [[0.69, 0.58], [1.28, 0.66], [1.16, 1.4], [0.93, 1.28], [0.68, 1.53]], 0.56, '#5d605c'),
    moss('moss-l', [-0.78, 2.32, 0], [0.4, 0.23, 0.47]),
    moss('moss-r', [0.91, 1.35, -0.04], [0.33, 0.19, 0.37]),
    { name: 'fallen', op: 'sphere', r: 0.42, level: 0, scale: [1, 0.74, 0.92], at: [1.32, 0.17, 0.51],
      material: 'stone', color: '#48464c', smooth: false },
  ],
};
