// Mirefin, the lantern eel camp monster (BIBLE 6.1), from refs/locked/units/mirefin-sheet.webp.
// A grey eel rising in an S from a coiled tail, a pale belly, a pale fin crest down its back, cyan
// eyes, and a small glowing lantern hanging from its jaws on a cord. Rig units-2#mirefin (no foot
// planting: the coil is one loop on the root, the thigh/shin/foot chains are pure pivots, the arm
// chains the fins).
import { limb } from './parts.js';
const INK = '#17162b', SKIN = '#8c939c', SKIN_D = '#434b5e', SKIN_L = '#9faaae', BELLY = '#d9c7ad', BELLY_D = '#a39288', FIN = '#c4a287', EYE = '#5ff2e0';
const LAMP = '#ffd98a', LAMP_D = '#e8a64a', BRASS = '#665558';
// the eel's round cross-section, and its centre line as one S: a spiral coil on the river bed that
// rises in front and arches back to the head (cut in three so each piece rides its own bone)
const RING = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
const tube = (r) => RING.map(([x, y]) => [x * r, y * r]);
const COIL = { y: 0.22, z: -0.14 };
const coilPath = [-60, -100, -140, -180, -220, -260, -300, -335].map((d, i) => {
  const a = d * Math.PI / 180, R = 0.19 - i * 0.012;
  return [-0.012 * i, COIL.y + R * Math.sin(a), COIL.z + R * Math.cos(a)];
});
const tubePart = (name, path, r, taper, bone, color = SKIN) => ({ name, op: 'sweep', shape: tube(r), path, taper, bone, material: 'skin', color });
const body = (name, a, b, r, bone, belly = true) => [
  limb(name, a, b, r, { bone, material: 'skin', color: SKIN }),
  ...(belly ? [limb(name + 'Belly', [a[0], a[1], a[2] + r * 0.5], [b[0], b[1], b[2] + r * 0.5], r * 0.55, { bone, material: 'skin', color: BELLY })] : []),
];
export default {
  id: 'mirefin',
  rig: 'units-2#mirefin',
  ref: {
    file: 'units/mirefin-sheet.webp', bg: '#6a7381', px: 3, pitch: 10, tol: 45,
    views: { front: [80, 160, 160, 270], threeQuarter: [262, 160, 240, 270], side: [522, 160, 240, 270], back: [770, 160, 165, 270] },
    yaw: { front: -20, threeQuarter: -85, side: 65, back: 190 },
    pose: { chest: [8, 0, 0], neck: [10, 0, 0], head: [10, 0, 0] },
  },
  kind: 'monster', height: 1, displayHeight: 2.6,
  // the coil is one stiff loop on the root; the coil chains only sway the tail with it
  pivots: ['thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'],
  materials: { skin: 'water', fin: 'cloth', eye: 'crystal', lamp: 'lava', brass: 'metal' },
  // the last two are the lantern-lit belly and the lit grey skin
  palette: [INK, SKIN_D, SKIN, SKIN_L, BELLY, BELLY_D, FIN, EYE, LAMP, LAMP_D, BRASS, '#f8e8d0', '#d0d8d8'],
  parts: [
    // the rising body and the coil, with a pale belly strip in front
    tubePart('bodyLow', [coilPath[0], [0, 0.17, 0.05], [0, 0.3, 0.08], [0, 0.42, 0.05]], 0.145, [1, 1], 'spine'),
    tubePart('bodyMid', [[0, 0.42, 0.05], [0, 0.53, 0.0], [0, 0.62, -0.05]], 0.14, [1, 0.95], 'chest'),
    tubePart('bodyTop', [[0, 0.62, -0.05], [0, 0.7, -0.03], [0, 0.76, 0.04]], 0.13, [1, 1], 'neck'),
    limb('bellyLow', [0, 0.17, 0.14], [0, 0.42, 0.14], 0.085, { bone: 'spine', material: 'skin', color: BELLY }),
    limb('bellyMid', [0, 0.42, 0.14], [0, 0.6, 0.04], 0.08, { bone: 'chest', material: 'skin', color: BELLY }),
    tubePart('coil', coilPath, 0.145, [1, 0.4], 'root'),
    { name: 'tailFin', op: 'cone', r: 0.08, h: 0.16, seg: 4, at: [coilPath[7][0] - 0.02, coilPath[7][1], coilPath[7][2] - 0.02], rot: [-100, 0, 0], scale: [0.4, 1, 1], bone: 'root', material: 'fin', color: FIN },
    // head: a long fish skull with cyan eyes and a crest; lower jaw on the jaw bone
    { name: 'head', op: 'sphere', r: 0.13, level: 2, scale: [1, 0.8, 2.2], at: [0, 0.8, 0.18], bone: 'head', material: 'skin', color: SKIN_L },
    { name: 'eyeL', op: 'sphere', r: 0.03, level: 1, at: [0.1, 0.83, 0.3], bone: 'head', mirror: 'eyeR:head', material: 'eye', color: EYE, emissive: 0.9 },
    { name: 'crest', op: 'cone', r: 0.05, h: 0.13, seg: 4, at: [0, 0.91, 0.12], rot: [-20, 0, 0], scale: [0.4, 1, 1], bone: 'head', material: 'fin', color: FIN },
    { name: 'jawLow', op: 'sphere', r: 0.11, level: 1, scale: [1, 0.5, 1.5], at: [0, 0.7, 0.26], bone: 'jaw', material: 'skin', color: BELLY },
    // back fin down the neck and body
    { name: 'backFin', op: 'extrude', shape: [[0, 0], [0.06, 0.04], [0.1, 0.2], [0.08, 0.36], [0.02, 0.44], [0, 0.4]], depth: 0.025, at: [-0.013, 0.39, -0.12], rot: [0, -90, 0], bone: 'chest', material: 'fin', color: FIN },
    // pectoral fins (arm chains)
    { name: 'finL', op: 'cone', r: 0.06, h: 0.06, seg: 4, at: [0.16, 0.41, 0.04], rot: [0, 0, -70], scale: [1, 1, 0.35], bone: 'upperArmL', mirror: 'finR:upperArmR', material: 'fin', color: FIN },
    { name: 'finTipL', op: 'cone', r: 0.04, h: 0.08, seg: 4, at: [0.23, 0.37, 0.02], rot: [0, 0, -80], scale: [1, 1, 0.35], bone: 'foreArmL', mirror: 'finTipR:foreArmR', material: 'fin', color: BELLY_D },
    { name: 'finEndL', op: 'sphere', r: 0.02, level: 0, at: [0.25, 0.35, 0.01], bone: 'handL', mirror: 'finEndR:handR', material: 'fin', color: BELLY_D },
    // the lantern on its cord (weapon bone)
    limb('cord', [0, 0.69, 0.4], [0, 0.6, 0.42], 0.012, { bone: 'weapon', material: 'brass', color: BRASS }),
    { name: 'lantern', op: 'cylinder', r: 0.07, h: 0.11, seg: 6, at: [0, 0.53, 0.42], bone: 'weapon', material: 'lamp', color: LAMP, emissive: 1 },
    { name: 'lanternCap', op: 'cone', r: 0.065, h: 0.04, seg: 6, at: [0, 0.61, 0.42], bone: 'weapon', material: 'brass', color: BRASS },
  ],
  sockets: {
    lantern: { bone: 'weapon', at: [0, 0.53, 0.42] },
    // the light sits in front of the lantern so it lights the ground more than the eel
    glow: { bone: 'weapon', at: [0, 0.3, 0.8] },
    mouth: { bone: 'jaw', at: [0, 0.7, 0.4] },
  },
  lights: [{ socket: 'glow', color: LAMP, radius: 1.5, intensity: 0.3, steps: 3, flicker: 0.1 }],
  variants: { team: {} },
};
