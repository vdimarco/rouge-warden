// Giant trunk (Mossvault ring, Glowcap roots): a wide flared trunk with roots and moss.
import { PROP_PALETTE } from './_palette.js';

// Overlapping tufts leave a crescent of dark bark visible between them.
const moss = (name, at, scale, color) => ({
  name, op: 'sphere', r: 1, level: 1, at, scale, material: 'moss', color, jitter: 0.09,
  paint: { pattern: 'noise', colors: [color, color === '#2d5837' ? '#406d48' : '#2d5837'], scale: 0.55, threshold: 0.08 },
});

export default {
  id: 'root-trunk', kind: 'prop', displayHeight: 3.6, materials: { wood: 'wood', moss: 'moss' }, palette: PROP_PALETTE,
  parts: [
    { name: 'trunk', op: 'lathe', seg: 7, twist: 30, profile: [[1.3, 0], [0.8, 0.4], [0.7, 2.5], [0.8, 3.4], [0, 3.6]], material: 'wood', color: '#3a2a20',
      paint: { pattern: 'stripes', colors: ['#3a2a20', '#2a1d1c'], scale: 0.25, round: true, radius: 0.8 } },
    moss('crest', [-0.32, 3.43, -0.15], [0.67, 0.39, 0.69], '#2d5837'),
    moss('rim', [0.4, 3.3, -0.32], [0.51, 0.34, 0.55], '#21372c'),
    moss('tuft', [0.25, 3.45, 0.42], [0.48, 0.33, 0.49], '#406d48'),
    moss('trail', [-0.45, 3.16, 0.54], [0.36, 0.52, 0.36], '#21372c'),
    { name: 'root', op: 'sweep', shape: [[-0.38, 0], [-0.17, -0.39], [0.27, -0.31], [0.41, 0.12], [0, 0.36]],
      path: [[0.47, 1.02, 0.17], [0.95, 0.42, 0.25], [1.38, 0.15, 0.12], [1.79, 0.06, -0.13]],
      taper: [1, 0.14], material: 'wood', color: '#2a1d1c' },
  ],
};
