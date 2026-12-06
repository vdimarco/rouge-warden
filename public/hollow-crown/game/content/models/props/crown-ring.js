// The broken Crown ring (Crownfall, A-01): a vast glass ring half buried, standing in the east-west
// plane over the river and the middle lane. Radius 7; its feet touch the ground near (57, 64) and
// (71, 64), where the level blocks the cells. Glows faintly from inside at night.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'crown-ring', kind: 'prop', displayHeight: 5.5, height: 5.5, materials: { glass: 'crystal', gold: 'metal' }, palette: PROP_PALETTE,
  parts: [
    { name: 'ring', op: 'torus', R: 7, r: 0.6, seg: 28, seg2: 6, at: [0, -1.5, 0], rot: [90, 0, 0], material: 'glass', color: '#6a4a9a', jitter: 0.05, seed: 9,
      paint: { pattern: 'noise', colors: ['#6a4a9a', '#9fb8ff'], scale: 0.9, threshold: 0.3 } },
    { name: 'inner', op: 'torus', R: 6.35, r: 0.18, seg: 28, seg2: 4, at: [0, -1.5, 0], rot: [90, 0, 0], material: 'glass', color: '#b07aff', emissive: 0.6 },
    { name: 'spike-a', op: 'cone', r: 0.35, h: 1.4, seg: 4, at: [0, 5.9, 0], material: 'gold', color: '#fff0c0' },
    { name: 'spike-b', op: 'cone', r: 0.3, h: 1.1, seg: 4, at: [-3.5, 4.6, 0], rot: [0, 0, 30], material: 'gold', color: '#fff0c0' },
    { name: 'spike-c', op: 'cone', r: 0.3, h: 1.1, seg: 4, at: [3.5, 4.6, 0], rot: [0, 0, -30], material: 'gold', color: '#fff0c0' },
    { name: 'shard-a', op: 'cone', r: 0.5, h: 1.2, seg: 4, at: [-6.2, 0.4, 1.2], rot: [20, 0, 10], material: 'glass', color: '#3c2a5a' },
    { name: 'shard-b', op: 'cone', r: 0.45, h: 1.0, seg: 4, at: [6.3, 0.35, -1.1], rot: [-15, 0, -12], material: 'glass', color: '#3c2a5a' },
  ],
};
