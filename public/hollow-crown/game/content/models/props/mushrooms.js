// Glow mushrooms (Mossvault, Glowcap Hollow): a cluster of small glowing caps.
import { PROP_PALETTE } from './_palette.js';
const cap = (name, x, z, s, color) => [
  { name: name + '-stem', op: 'cylinder', r: 0.05 * s, h: 0.3 * s, seg: 4, at: [x, 0.15 * s, z], material: 'stem', color: '#bdb6a8' },
  { name: name + '-cap', op: 'lathe', seg: 6, profile: [[0.2 * s, 0.28 * s], [0.18 * s, 0.36 * s], [0, 0.42 * s]], at: [x, 0, z], material: 'cap', color, emissive: 0.6 },
];
export default {
  id: 'mushrooms', kind: 'prop', displayHeight: 0.55, materials: { stem: 'clay', cap: 'crystal' }, palette: PROP_PALETTE,
  parts: [...cap('a', 0, 0, 1.3, '#7dffb0'), ...cap('b', 0.3, 0.15, 1, '#5ff2e0'), ...cap('c', -0.25, 0.2, 0.8, '#7dffb0'), ...cap('d', 0.05, -0.3, 0.9, '#ff7ad8')],
};
