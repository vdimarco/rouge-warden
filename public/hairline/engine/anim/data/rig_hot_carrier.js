// Rig data hot_carrier (hairline.rig/1), round 6. Locked image: refs/locked/enemy_hot_carrier.jpg, with the
// "known flaw" note of LOCKED.md: a hot orange-white ball with a short bright tail, not flames.
// The rig is drawn flying to +x: a round head of 8 px at the origin and a straight tail of 13 px behind it, in three
// flat steps. views/actors.js turns the whole drawing to the direction of motion, in the projection of each view, so
// one rig serves the side, plan and solid rooms. In the wind-up the head pulls back and a bright ring flares.
import { bone, part, circle, box, ring, poly } from './_enemy_common.js';

export default {
  schema: 'hairline.rig/1', id: 'hot_carrier', view: 'side', axes: 'x is the direction of flight, y up, origin at the head centre', size: [18, 8],
  palette: { OUT: '#6a1a6a', H_1: '#6a1a6a', H_2: '#ff7a2a', H_3: '#ffc46a', H_4: '#fff0c0', W: '#ffffff', FLASH: '#ffffff' },
  // B1: the red-orange of a hot spot, amber, pale gold, white.
  variants: { B1: { OUT: '#3a1d10', H_1: '#ff5a2a', H_2: '#ffb23d', H_3: '#ffd08a', H_4: '#fff3c8' } },
  params: [{ id: 'flare', def: 0, min: 0, max: 1 }],
  bones: [
    bone('root', null, [0, 0]),
    bone('ball', 'root', [0, 0], { len: 4, dir: [1, 0] }),
    bone('core', 'ball', [0, 0], { len: 2, dir: [1, 0], lim: [-360, 360] }),
    bone('tail', 'ball', [-3, 0], { len: 12.6, dir: [-1, 0], ik: 'fabrik' }),
  ],
  parts: [
    // The tail: three flat steps, each shorter and brighter. Straight edges, no flame shapes.
    part('tail1', 'ball', poly(1, 4, -11, 1.5, -14, 0, -11, -1.5, 1, -4), 1, ['H_1'], { glow: 0.4, outline: 'OUT' }),
    part('tail2', 'ball', poly(1, 3, -8, 1, -10, 0, -8, -1, 1, -3), 2, ['H_2'], { glow: 0.4 }),
    part('tail3', 'ball', poly(1, 2, -5, 0.5, -6, 0, -5, -0.5, 1, -2), 3, ['H_3'], { glow: 0.4 }),
    // A spark at the end of the tail. It rides a short Verlet chain, so it lags when the carrier turns.
    part('ember', 'tail', circle(0.5), 4, ['H_3'], { glow: 0.4 }),
    part('flareRing', 'ball', ring(6.5, 1), 5, ['H_4'], { glow: 0.4, when: 'flare' }),
    part('ball', 'ball', circle(4), 6, ['H_2', 'H_3', 'H_4'], { bevel: 2, glow: 1, glowSlot: 'H_3', outline: 'OUT', light: { color: 'H_2', radius: 24, k: 0.8, shadow: true } }),
    part('core', 'core', circle(2), 7, ['H_4'], { glow: 1.4 }),
    part('spark', 'core', box(2, 2), 8, ['W'], { glow: 1.4 }),
  ],
  chains: [{ id: 'tailChain', kind: 'verlet', root: 'tail', n: 7, stick: 2.1, iters: 6, damp: 0.97, gravity: 0, parts: ['ember'], stiff: 0.05, restDir: [-1, 0] }],
  boxes: {
    hurt: [{ id: 'ball', shape: 'circle', bone: 'ball', at: [0, 0], r: 5, state: 'always' }],
    hit: [{ id: 'touch', shape: 'circle', bone: 'ball', at: [0, 0], r: 5.5, state: 'always', dmg: 1 }],
  },
  clips: [], biomes: ['B3'], role: 'enemy',
};
