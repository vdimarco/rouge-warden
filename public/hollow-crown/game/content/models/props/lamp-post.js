// A six-sided lane lantern. The iron foot flares over the road, then tapers
// to the brass collar. The glass has a short hot band inside the amber panes.
import { PROP_PALETTE } from './_palette.js';

export default {
  id: 'lamp-post', kind: 'prop', displayHeight: 2.15, materials: { iron: 'metal', glass: 'glass', stone: 'stone' }, palette: PROP_PALETTE,
  parts: [
    { name: 'foot', op: 'cylinder', r: 0.33, r2: 0.24, h: 0.20, seg: 4, at: [0, 0.10, 0], material: 'stone', color: '#48464c' },
    { name: 'post', op: 'lathe', seg: 5, cap: false, profile: [
      [0.18, 0.19], [0.13, 0.39], [0.085, 0.45], [0.075, 1.32], [0.13, 1.44], [0.13, 1.5],
    ], material: 'iron', color: '#232e43', bands: [
      { y: [0.39, 0.45], color: '#c8703f' },
      { y: [1.32, 1.44], color: '#9c4a2f' },
    ] },
    { name: 'lantern', op: 'lathe', seg: 6, smooth: false, profile: [
      [0.12, 1.49], [0.26, 1.57], [0.17, 1.65], [0.17, 1.80], [0.18, 1.96],
      [0.24, 2.00], [0.24, 2.07], [0.08, 2.19], [0, 2.305],
    ], material: 'iron', color: '#232e43', bands: [
      { y: [1.57, 1.65], color: '#6a4a30' },
      { y: [1.65, 1.80], material: 'glass', color: '#fff1c9', emissive: 1 },
      { y: [1.80, 1.96], material: 'glass', color: '#c8703f', emissive: 0.85 },
      { y: [1.96, 2.00], color: '#6a4a30' },
      { y: [2.19, 2.305], color: '#c8703f' },
    ] },
  ],
};
