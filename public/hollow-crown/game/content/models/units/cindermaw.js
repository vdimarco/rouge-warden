// Cindermaw, the boss (BIBLE 6), from refs/units/cindermaw-sheet.webp and cindermaw-ingame.webp (the
// sheet is not locked yet: the compare reports IoU only). A huge black panther-turtle: a domed shell of
// basalt plates with glowing lava seams, thick cracked legs, a black cat head in a mane of fire, a tail
// with a flame tip, and one pale curved crescent shard standing on the shell.
// Critic note: a single curved crescent shard, as in cindermaw-ingame.webp. Rig units#cindermaw.
import { limb } from './parts.js';
const INK = '#171421', ROCK = '#2a2838', ROCK_D = '#1e202f', ROCK_L = '#3d3a4c', LAVA = '#ff8a2a', LAVA_L = '#ffd27a', LAVA_D = '#be6b3c', EMBER = '#82301d';
const SHARD = '#ded4af', SHARD_D = '#c09b7f', SHARD_V = '#9a88d8', EYE = '#ffb347';
// the crescent: an arc in the YZ plane, thick at the base and thin at the tip
const arc = [];
for (let i = 0; i <= 12; i++) {
  const a = (250 - 230 * (i / 12)) * Math.PI / 180;
  arc.push([0, +(0.95 + Math.sin(a) * 0.27).toFixed(4), +(-0.2 + Math.cos(a) * 0.27).toFixed(4)]);
}
const MANE = [];
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2;
  MANE.push({ name: `mane${i}`, op: 'cone', r: 0.07, h: 0.2, seg: 4, at: [+(Math.cos(a) * 0.2).toFixed(3), +(0.58 + Math.sin(a) * 0.2).toFixed(3), 0.74], rot: [0, 0, +(-90 + (a * 180) / Math.PI).toFixed(1)],
    bone: 'mane', material: 'lava', color: i % 2 ? LAVA : LAVA_L, emissive: 0.9 });
}
const leg = (chain, z) => {
  const R = chain.map((b) => b.replace('L', 'R'));
  const p = [[0.3, 0.36, z], [0.32, 0.18, z + 0.02], [0.32, 0.06, z + 0.03]];
  // the mount: a short block from the leg's pivot (x 0.18, z +-0.448) out to the leg top, so the leg
  // stays on the body in the run (R1 CR-motion 9: chest to upperArmR opened 1.16 px)
  const pivot = [0.18, 0.32, Math.sign(z) * 0.448];
  return [
    limb(chain[0] + 'Mount', pivot, p[0], 0.1, { bone: chain[0], mirror: `${R[0]}Mount:${R[0]}`, material: 'rock', color: ROCK }),
    limb(chain[0] + 'Seg', p[0], p[1], 0.11, { bone: chain[0], mirror: `${R[0]}Seg:${R[0]}`, material: 'rock', color: ROCK, paint: { pattern: 'bricks', colors: [ROCK, LAVA_D], scale: 0.09 } }),
    limb(chain[1] + 'Seg', p[1], p[2], 0.09, { bone: chain[1], mirror: `${R[1]}Seg:${R[1]}`, material: 'rock', color: ROCK_D }),
    { name: chain[2] + 'Paw', op: 'roundBox', size: [0.17, 0.08, 0.2], r: 0.03, seg: 1, at: [0.32, 0.04, z + 0.06], bone: chain[2], mirror: `${R[2]}Paw:${R[2]}`, material: 'rock', color: ROCK_D },
  ];
};
export default {
  id: 'cindermaw',
  rig: 'units#cindermaw',
  ref: {
    file: 'units/cindermaw-sheet.webp', dir: '.', locked: false, bg: '#6a7381', px: 3, pitch: 10, tol: 80,
    views: { front: [50, 130, 175, 330], threeQuarter: [250, 125, 265, 325], side: [520, 125, 265, 325], back: [808, 130, 170, 350] },
    yaw: { front: 0, threeQuarter: -50, side: 90, back: 180 },
  },
  kind: 'boss', height: 1, displayHeight: 2.2,
  pivots: ['root', 'neck'],
  materials: { rock: 'stone', lava: 'lava', shard: 'crystal', eye: 'lava' },
  // the last four are the lit tones the lava light gives the rock and the shard
  palette: [INK, ROCK_D, ROCK, ROCK_L, LAVA, LAVA_L, LAVA_D, EMBER, SHARD, SHARD_D, SHARD_V, EYE, '#584850', '#f8f6d0', '#787868', '#887870'],
  parts: [
    // the shell: rear half on the spine, front half on the chest; lava seams between the plates
    { name: 'shellRear', op: 'sphere', r: 0.5, level: 2, scale: [0.9, 0.85, 0.75], at: [0, 0.42, -0.16], bone: 'spine', material: 'rock', color: ROCK,
      paint: { pattern: 'bricks', colors: [ROCK, LAVA_D], scale: 0.13 } },
    { name: 'shellFront', op: 'sphere', r: 0.48, level: 2, scale: [0.9, 0.82, 0.72], at: [0, 0.42, 0.18], bone: 'chest', material: 'rock', color: ROCK,
      paint: { pattern: 'bricks', colors: [ROCK, LAVA_D], scale: 0.13 } },
    { name: 'skirt', op: 'cylinder', r: 0.46, h: 0.06, seg: 14, at: [0, 0.34, 0], scale: [0.95, 1, 1.28], bone: 'spine', material: 'rock', color: ROCK_D },
    // head: a black cat head in a ring of fire
    { name: 'head', op: 'sphere', r: 0.17, level: 2, scale: [1, 0.95, 1.15], at: [0, 0.56, 0.86], bone: 'head', material: 'rock', color: ROCK_D },
    { name: 'muzzle', op: 'roundBox', size: [0.16, 0.1, 0.12], r: 0.04, seg: 1, at: [0, 0.51, 1.0], bone: 'jaw', material: 'rock', color: ROCK },
    { name: 'earL', op: 'cone', r: 0.05, h: 0.09, seg: 4, at: [0.11, 0.71, 0.82], rot: [0, 0, -20], bone: 'head', mirror: 'earR:head', material: 'rock', color: ROCK_D },
    { name: 'eyeL', op: 'box', size: [0.05, 0.025, 0.02], at: [0.07, 0.6, 1.02], bone: 'head', mirror: 'eyeR:head', material: 'eye', color: EYE, emissive: 1 },
    { name: 'neck', op: 'sphere', r: 0.2, level: 1, at: [0, 0.5, 0.66], bone: 'chest', material: 'rock', color: ROCK_D },
    ...MANE,
    // legs
    ...leg(['upperArmL', 'foreArmL', 'handL'], 0.38),
    ...leg(['thighL', 'shinL', 'footL'], -0.38),
    // tail with a flame tip
    limb('tail1', [0, 0.38, -0.5], [0, 0.4, -0.7], 0.05, { bone: 'tail1', material: 'rock', color: ROCK_D }),
    limb('tail2', [0, 0.4, -0.7], [0, 0.55, -0.82], 0.04, { bone: 'tail2', material: 'rock', color: ROCK_D }),
    { name: 'tailFlame', op: 'cone', r: 0.06, h: 0.16, seg: 5, at: [0, 0.66, -0.84], bone: 'tail2', material: 'lava', color: LAVA, emissive: 1 },
    // the single crescent shard
    { name: 'shard', op: 'sweep', shape: [[-0.07, -0.05], [0.07, -0.05], [0.07, 0.05], [-0.07, 0.05]], path: arc, taper: [1, 0.35], bone: 'shard', material: 'shard', color: SHARD,
      bands: [{ y: [0.6, 0.82], color: SHARD_V }] },
    // the weapon bone (the lunge point at the chest): a lava glow between the front legs
    { name: 'chestGlow', op: 'sphere', r: 0.09, level: 1, scale: [1.4, 0.8, 0.6], at: [0, 0.36, 0.58], bone: 'weapon', material: 'lava', color: LAVA_D, emissive: 0.6 },
  ],
  sockets: {
    maw: { bone: 'jaw', at: [0, 0.47, 1.08] },
    mane: { bone: 'mane', at: [0, 0.58, 0.8] },
    shardTip: { bone: 'shard', at: [0, 1.04, 0.05] },
    tail: { bone: 'tail2', at: [0, 0.72, -0.84] },
  },
  lights: [
    { socket: 'mane', color: LAVA, radius: 4, intensity: 1, steps: 4, flicker: 0.12 },
    { socket: 'tail', color: LAVA, radius: 1.5, intensity: 0.6, steps: 3, flicker: 0.2 },
  ],
  emitters: [{ socket: 'mane', fx: 'emberSquare', rate: 4 }],
  variants: { team: {} },
};
