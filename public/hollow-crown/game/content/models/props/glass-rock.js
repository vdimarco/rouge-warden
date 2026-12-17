// Black glass rock (props-rocks; the Crownscar and the Cinder Hollow): sharp dark shards.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'glass-rock', kind: 'prop', displayHeight: 1.2, materials: { glass: 'glass' }, palette: PROP_PALETTE,
  parts: [
    { name: 'shard-a', op: 'cone', r: 0.45, h: 1.2, seg: 4, at: [0, 0.55, 0], rot: [8, 20, 6], material: 'glass', color: '#151c33' },
    { name: 'shard-b', op: 'cone', r: 0.3, h: 0.8, seg: 4, at: [0.45, 0.35, 0.2], rot: [0, 50, -25], material: 'glass', color: '#241c34' },
    { name: 'shard-c', op: 'cone', r: 0.25, h: 0.6, seg: 3, at: [-0.4, 0.25, 0.25], rot: [20, 10, 30], material: 'glass', color: '#352f41' },
    { name: 'base', op: 'sphere', r: 0.5, level: 0, scale: [1.2, 0.4, 1], at: [0, 0.1, 0], material: 'glass', color: '#151c33' },
  ],
};
