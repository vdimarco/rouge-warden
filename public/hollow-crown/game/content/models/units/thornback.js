// Thornback, the quilled boar camp monster (BIBLE 6), from refs/locked/units/thornback-sheet.webp.
// A dark bristly boar with a crest of orange quills over its back, red eyes, a pink snout and two
// pale tusks. Rig units#thornback (quadruped stand-in layout: front legs on the arm chain, hind legs
// on the leg chain, the quills bone raises the crest when it charges).
import { limb, LINE } from './parts.js';
const INK = '#241427', HIDE = '#3f2b3c', HIDE_D = '#2d1c30', HIDE_L = '#564049', QUILL = '#c1825e', QUILL_L = '#dcae7e', QUILL_D = '#a55e4a';
const SNOUT = '#a55e4a', TUSK = '#dcae7e', EYE = '#e0303a';
// the lit tones the studio light gives the hide and the quill tips
const HIDE_S = '#706048', QUILL_S = '#f6bd78';
// amber quill tips (LOCKED.md "thornback-sheet": amber quill tips; R1 CR-style 16)
const AMBER = '#e8a15a';
// the quill coat: short cones over the top and sides of the body, leaning back
const quills = [], QL = [0.1, 0.15], TIP = -0.1;
let k = 0;
for (const [z, bone, R] of [[0.44, 'quills', 0.33], [0.3, 'quills', 0.38], [0.16, 'quills', 0.4], [0.02, 'spine', 0.4], [-0.12, 'spine', 0.4], [-0.26, 'spine', 0.38], [-0.4, 'spine', 0.32]]) {
  const n = 8;
  for (let i = 0; i < n; i++) {
    const deg = -105 + (210 * i) / (n - 1) + ((k % 2) ? 6 : -6), a = deg * Math.PI / 180, lift = Math.cos(a);
    const x = Math.sin(a) * R * 1.05, y = 0.6 + Math.cos(a) * R;
    const len = QL[0] + QL[1] * Math.max(0, lift) + ((k * 7) % 3) * 0.015;
    // a cone runs from y -h/2 (base) to h/2 (tip); the outer part of each quill is the amber tip
    quills.push({ name: `quill${k++}`, op: 'cone', r: 0.045, h: len, seg: 4, at: [x, y, z], rot: [-40 * Math.max(0.3, lift), 0, -deg], bone,
      material: 'quill', color: lift > 0 ? QUILL : QUILL_D, bands: [{ y: [len * TIP, len], color: AMBER }] });
  }
}
const leg = (chain, top, z) => {
  const R = chain.map((b) => b.replace('L', 'R'));
  const p = [[0.19, top, z], [0.2, 0.16, z + 0.01], [0.2, 0.05, z + 0.02]];
  return [
    limb(chain[0] + 'Seg', p[0], p[1], 0.09, { bone: chain[0], mirror: `${R[0]}Seg:${R[0]}`, material: 'hide', color: HIDE }),
    limb(chain[1] + 'Seg', p[1], p[2], 0.07, { bone: chain[1], mirror: `${R[1]}Seg:${R[1]}`, material: 'hide', color: HIDE }),
    { name: chain[2] + 'Hoof', op: 'roundBox', size: [0.12, 0.06, 0.12], r: 0.02, seg: 1, at: [0.2, 0.03, z + 0.04], bone: chain[2], mirror: `${R[2]}Hoof:${R[2]}`, material: 'hide', color: INK },
  ];
};
export default {
  id: 'thornback',
  rig: 'units#thornback',
  ref: {
    file: 'units/thornback-sheet.webp', bg: '#6a7381', px: 3, pitch: 10, tol: 70,
    views: { front: [60, 155, 180, 260], threeQuarter: [245, 155, 260, 255], side: [513, 155, 262, 255], back: [790, 155, 175, 260] },
    yaw: { front: 0, threeQuarter: -30, side: 40, back: 180 },
    poses: { back: { root: [-6, 0, 0], thighL: [0, 0, -8], quills: [24, 0, 0], thighR: [0, 0, 8] } },
    pose: { neck: [8, 0, 0], root: [5, 0, 0] },
  },
  kind: 'monster', height: 1, displayHeight: 1.2,
  pivots: ['root', 'neck'],
  materials: { hide: 'fur', quill: 'wood', snout: 'skin', tusk: 'stone', eye: 'lava' },
  palette: [INK, HIDE_D, HIDE, HIDE_L, QUILL, QUILL_L, QUILL_D, TUSK, EYE, HIDE_S, QUILL_S, AMBER, LINE],
  parts: [
    // body: rump on the spine, shoulders on the chest
    { name: 'rump', op: 'sphere', r: 0.36, level: 2, scale: [1.11, 1.3, 1.02], at: [0, 0.56, -0.24], bone: 'spine', material: 'hide', color: HIDE_L },
    { name: 'shoulders', op: 'sphere', r: 0.38, level: 2, scale: [0.97, 1.24, 1], at: [0, 0.56, 0.2], bone: 'chest', material: 'hide', color: HIDE_L },
    // head: wedge-like skull, ears, red eyes, snout disc, tusks on the jaw
    { name: 'head', op: 'sphere', r: 0.21, level: 2, scale: [1.05, 0.95, 1.1], at: [0, 0.52, 0.64], bone: 'head', material: 'hide', color: HIDE_L },
    { name: 'earL', op: 'cone', r: 0.05, h: 0.1, seg: 4, at: [0.15, 0.76, 0.6], rot: [-15, 0, -25], bone: 'head', mirror: 'earR:head', material: 'hide', color: HIDE_D },
    { name: 'eyeL', op: 'box', size: [0.04, 0.03, 0.02], at: [0.1, 0.62, 0.84], bone: 'head', mirror: 'eyeR:head', material: 'eye', color: EYE, emissive: 0.7 },
    { name: 'snout', op: 'cylinder', r: 0.1, r2: 0.09, h: 0.1, seg: 8, at: [0, 0.5, 0.88], rot: [90, 0, 0], bone: 'weapon', material: 'snout', color: SNOUT },
    { name: 'jawBlock', op: 'box', size: [0.2, 0.07, 0.14], at: [0, 0.42, 0.8], bone: 'jaw', material: 'hide', color: HIDE_D },
    { name: 'tuskL', op: 'cone', r: 0.03, h: 0.15, seg: 5, at: [0.13, 0.5, 0.86], rot: [-10, 0, -30], bone: 'jaw', mirror: 'tuskR:jaw', material: 'tusk', color: TUSK },
    // legs
    ...leg(['upperArmL', 'foreArmL', 'handL'], 0.36, 0.36),
    ...leg(['thighL', 'shinL', 'footL'], 0.36, -0.36),
    // tail tuft
    limb('tail', [0, 0.55, -0.56], [0, 0.46, -0.66], 0.03, { bone: 'tail', material: 'hide', color: HIDE_D }),
    ...quills,
  ],
  sockets: {
    tusks: { bone: 'jaw', at: [0, 0.47, 0.9] },
    back: { bone: 'quills', at: [0, 0.9, 0.2] },
  },
  variants: { team: {} },
};
