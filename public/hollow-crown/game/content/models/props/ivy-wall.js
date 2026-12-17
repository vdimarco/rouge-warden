// A low remnant of brickwork under hanging ivy. Stepped, cracked coping breaks
// up the sunlit top edge where the wall peeks through the forest.
import { PROP_PALETTE } from './_palette.js';

const brick = (name, shape, depth, color) => ({
  name, op: 'extrude', shape, depth, bevel: 0.055, material: 'brick', color,
});
const ivy = (name, at, scale, color) => ({
  name, op: 'sphere', r: 1, level: 0, at, scale, material: 'ivy', color, smooth: false,
});

export default {
  id: 'ivy-wall', kind: 'prop', displayHeight: 1.9, materials: { brick: 'brick', ivy: 'foliage' }, palette: PROP_PALETTE,
  parts: [
    brick('base', [[-1.2, 0], [1.2, 0], [1.15, 0.86], [-1.18, 0.92]], 0.56, '#5a2e22'),
    brick('left', [[-1.17, 0.91], [-0.24, 0.89], [-0.31, 1.47], [-1.1, 1.54]], 0.52, '#9c4a2f'),
    brick('right', [[-0.25, 0.89], [1.16, 0.84], [1.07, 1.13], [0.63, 1.18], [0.52, 1.42], [-0.31, 1.47]], 0.49, '#5a2e22'),
    brick('cap', [[-1.16, 1.52], [-0.5, 1.47], [-0.38, 1.84], [-0.91, 1.92], [-1.15, 1.82]], 0.56, '#5a2e22'),
    brick('chip', [[-0.5, 1.48], [0.2, 1.43], [0.11, 1.63], [-0.4, 1.83]], 0.46, '#9c4a2f'),
    ivy('crest', [-0.62, 1.82, 0], [0.53, 0.25, 0.45], '#406d48'),
    ivy('trail', [-0.8, 1.33, 0.23], [0.31, 0.72, 0.19], '#2d5837'),
    ivy('back', [-0.43, 1.4, -0.28], [0.29, 0.57, 0.17], '#21372c'),
    ivy('edge', [0.76, 1.1, 0], [0.38, 0.32, 0.4], '#2d5837'),
  ],
};
