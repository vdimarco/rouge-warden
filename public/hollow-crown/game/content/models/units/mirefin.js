// Mirefin, the lantern eel camp monster (BIBLE 6.1), from refs/locked/units/mirefin-sheet.webp.
// A grey eel rising in an S from the river bed: a thick column with a pale belly rises from a coil and bends
// forward into a long fish head with cyan eyes; a fin crest runs down its back, small pectoral fins at the
// sides, and a lantern with a stepped halo hangs from its jaws on a cord. Rig units-2#mirefin (no foot
// planting: the thigh/shin/foot chains are pure pivots, the arm chains carry the fins).
// R1 rework (CR-style 16): the body is one tapering S-curve. Its centre line is a Catmull-Rom spline through
// the control points below (cut at the rig joints, one sweep per bone), fitted per view against the sheet
// with the viewer's IoU code (scratch coordinate descent). The halo is two crossed octagon cards in the
// darker lamp amber round the lantern, so it reads as a hard 2-step halo from every side.
import { limb } from './parts.js';
const INK = '#17162b', SKIN = '#8c939c', SKIN_D = '#6a7380', SKIN_L = '#9faaae', BELLY = '#d9c7ad', BELLY_D = '#a39288', FIN = '#c4a287', EYE = '#5ff2e0';
const LAMP = '#ffd98a', LAMP_D = '#e8a64a', BRASS = '#665558';
// centre line [x, z, y, radius], head end to tail tip
const P = {
  A: [-0.09, 0.08, 0.81, 0.15],
  B: [-0.01, 0.01, 0.59, 0.17],
  C: [-0.055, 0.075, 0.31, 0.19],
  D: [0.0875, 0.0675, 0.19, 0.16],
  E: [-0.03, -0.13, 0.16, 0.18],
  F: [0.15, -0.21, 0.14, 0.13],
  G: [0.09, -0.26, 0.24, 0.08],
  H: [-0.01, -0.09, 0.33, 0.06],
  T: [0.14, -0.17, 0.24, 0.04],
};
const HEAD = [0.26, 0.75, 0.13, 1.77, 1.04]; // z, y, radius, length scale, height scale
const SX = 0.97; // sideways squash of the body
const LAMPP = [0.19, 1.17, 0.03, 1.69]; // drop below the jaw, size, forward, halo size
const FINP = [0.04, 0.11, 0]; // crest height, tail fin size
const BELLYP = [0.51, 0.49]; // belly strip offset and radius (of the body radius)
const PEC = [0.17, 0.42, 0.03, 0.99]; // pectoral fin x, y, z, size
const RING = [...Array(10)].map((_, i) => [Math.cos(i * Math.PI / 5), Math.sin(i * Math.PI / 5)]);
const OCT = [...Array(8)].map((_, i) => [Math.cos((i + 0.5) * Math.PI / 4), Math.sin((i + 0.5) * Math.PI / 4)]);
const r4 = (v) => Math.round(v * 1e4) / 1e4;
// Catmull-Rom through the control points, n steps a span -> [x, y, z, r]
function spline(pts, n) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < n; s++) {
      const t = s / n, t2 = t * t, t3 = t2 * t;
      out.push(p1.map((_, k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
const N = 3, PTS = spline(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'T'].map((k) => { const [x, z, y, r] = P[k]; return [x, y, z, r]; }), N);
const parts = [];
// one sweep per bone: neck A-B, chest B-C, spine C-E, root (the coil) E-T; each overlaps its neighbours by a point
for (const [bone, a, b] of [['neck', 0, 1], ['chest', 1, 2], ['spine', 2, 4], ['root', 4, 8]]) {
  const seg = PTS.slice(Math.max(0, a * N - 1), Math.min(PTS.length, b * N + 2));
  const r0 = seg[0][3], r1 = seg[seg.length - 1][3];
  parts.push({ name: 'body_' + bone, op: 'sweep', shape: RING.map(([x, y]) => [r4(x * r0), r4(y * r0)]), path: seg.map((p) => [r4(p[0] * SX), r4(p[1]), r4(p[2])]), taper: [1, r4(r1 / r0)], bone, material: 'skin', color: SKIN });
  if (bone !== 'root') { // the pale belly down the front of the column
    const [bo, br] = BELLYP;
    parts.push({ name: 'belly_' + bone, op: 'sweep', shape: RING.map(([x, y]) => [r4(x * r0 * br), r4(y * r0 * br)]), path: seg.map((p) => [r4(p[0] * SX), r4(p[1]), r4(p[2] + p[3] * bo)]), taper: [1, r4(r1 / r0)], bone, material: 'skin', color: BELLY });
  }
}
const [hz, hy, hr, hl, hh] = HEAD;
parts.push(
  // the head is the dark grey of the sheet, so the lit 3/4 view keeps the sheet's main colour (R1 CR-style 16)
  { name: 'head', op: 'sphere', r: hr, level: 2, scale: [1, hh, hl], at: [0, hy, hz], bone: 'head', material: 'skin', color: SKIN_D },
  { name: 'eyeL', op: 'sphere', r: 0.03, level: 1, at: [r4(hr * 0.75), r4(hy + hr * 0.3), r4(hz + hr * 0.7)], bone: 'head', mirror: 'eyeR:head', material: 'eye', color: EYE, emissive: 0.9 },
  { name: 'jawLow', op: 'sphere', r: r4(hr * 0.85), level: 1, scale: [1, 0.5, 1.5], at: [0, r4(hy - hr * 0.6), r4(hz + 0.06)], bone: 'jaw', material: 'skin', color: BELLY },
);
// the lantern on its cord (weapon bone) and its stepped halo
const [ld, ls, lf, lh] = LAMPP, LZ = r4(hz + hr * 1.2 + lf), LY = r4(hy - hr * 0.6 - ld);
const HALO = OCT.map(([x, y]) => [r4(x * 0.07 * ls * lh), r4(y * 0.07 * ls * lh)]);
parts.push(
  limb('cord', [0, r4(hy - hr * 0.6), LZ], [0, r4(LY + 0.08 * ls), LZ], 0.012, { bone: 'weapon', material: 'brass', color: BRASS }),
  { name: 'lantern', op: 'cylinder', r: r4(0.07 * ls), h: r4(0.11 * ls), seg: 6, at: [0, LY, LZ], bone: 'weapon', material: 'lamp', color: LAMP, emissive: 1 },
  { name: 'lanternCap', op: 'cone', r: r4(0.065 * ls), h: r4(0.04 * ls), seg: 6, at: [0, r4(LY + 0.075 * ls), LZ], bone: 'weapon', material: 'brass', color: BRASS },
  { name: 'haloA', op: 'extrude', shape: HALO, depth: 0.01, at: [0, LY, r4(LZ - 0.005)], bone: 'weapon', material: 'lamp', color: LAMP_D, emissive: 0.8 },
  { name: 'haloB', op: 'extrude', shape: HALO, depth: 0.01, at: [-0.005, LY, LZ], rot: [0, 90, 0], bone: 'weapon', material: 'lamp', color: LAMP_D, emissive: 0.8 },
);
// the fin crest down the back of the column (A to C), the pectoral fins, the tail fin
const [fh, tf] = FINP;
const TOP = PTS.slice(0, 2 * N + 1).map((p) => [p[2] - p[3] * 0.9, p[1]]);
const CREST = [...TOP.map(([z, y]) => [r4(z + 0.03), r4(y)]), ...TOP.slice().reverse().map(([z, y], i, a) => [r4(z - fh * Math.sin(Math.PI * (a.length - 1 - i) / (a.length - 1))), r4(y)])];
const [px, py, pz, ps] = PEC, TAIL = PTS[PTS.length - 1];
parts.push(
  { name: 'backFin', op: 'extrude', shape: CREST, depth: 0.03, at: [0.015, 0, 0], rot: [0, -90, 0], bone: 'chest', material: 'fin', color: FIN },
  { name: 'finL', op: 'cone', r: r4(0.06 * ps), h: r4(0.08 * ps), seg: 4, at: [px, py, pz], rot: [0, 0, -70], scale: [1, 1, 0.35], bone: 'upperArmL', mirror: 'finR:upperArmR', material: 'fin', color: FIN },
  { name: 'finTipL', op: 'cone', r: r4(0.045 * ps), h: r4(0.1 * ps), seg: 4, at: [r4(px + 0.07 * ps), r4(py - 0.04 * ps), r4(pz - 0.02)], rot: [0, 0, -80], scale: [1, 1, 0.35], bone: 'foreArmL', mirror: 'finTipR:foreArmR', material: 'fin', color: BELLY_D },
  { name: 'finEndL', op: 'sphere', r: 0.02, level: 0, at: [r4(px + 0.1 * ps), r4(py - 0.06 * ps), r4(pz - 0.03)], bone: 'handL', mirror: 'finEndR:handR', material: 'fin', color: BELLY_D },
  { name: 'tailFin', op: 'cone', r: r4(tf * 0.6), h: r4(tf * 1.6), seg: 4, at: [r4(TAIL[0] * SX), r4(TAIL[1]), r4(TAIL[2] - tf * 0.5)], rot: [-100, 0, 0], scale: [0.4, 1, 1], bone: 'root', material: 'fin', color: FIN },
);
export default {
  id: 'mirefin',
  rig: 'units-2#mirefin',
  ref: {
    file: 'units/mirefin-sheet.webp', bg: '#6a7381', px: 3, pitch: 10, tol: 45,
    views: { front: [80, 160, 160, 270], threeQuarter: [262, 160, 240, 270], side: [522, 160, 240, 270], back: [770, 160, 165, 270] },
    // the ground shadows under each view (the viewer draws none)
    ignore: [[80, 417, 160, 15], [80, 400, 27, 20], [262, 417, 240, 15], [262, 398, 82, 22], [522, 417, 240, 15], [673, 398, 89, 22], [770, 417, 165, 15], [908, 398, 27, 22]],
    yaw: {front:  -1.28,  threeQuarter:  -84.52,  side:  53,  back:  182.02},
    // each sheet view is drawn on its own: small per-view turns of the body, head and lantern
    poses: {front:  {spine:  [-6,  6,  -3],  chest:  [6,  -6,  6],  neck:  [-4.5,  -6,  -9],  head:  [12,  0,  -6]},  side:  {root:  [0,  0,  3],  spine:  [0,  6,  4.5],  chest:  [3,  0,  0],  neck:  [0,  3,  -3],  head:  [3,  0,  18],  jaw:  [-3,  0,  0]},  back:  {root:  [0,  -6,  0],  spine:  [0,  12,  0],  chest:  [0,  -12,  6],  neck:  [0,  6,  -9],  head:  [0,  -6,  6]}},
  },
  kind: 'monster', height: 1, displayHeight: 2.45,
  // the coil is one stiff loop on the root
  pivots: ['thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'],
  materials: { skin: 'water', fin: 'cloth', eye: 'crystal', lamp: 'lava', brass: 'metal' },
  // the last two are the lantern-lit belly and the lit grey skin
  palette: [INK, SKIN_D, SKIN, SKIN_L, BELLY, BELLY_D, FIN, EYE, LAMP, LAMP_D, BRASS, '#f8e8d0', '#d0d8d8'],
  parts,
  sockets: {
    lantern: { bone: 'weapon', at: [0, LY, LZ] },
    // the light sits in front of the lantern so it lights the ground more than the eel
    glow: { bone: 'weapon', at: [0, r4(LY - 0.23), r4(LZ + 0.38)] },
    mouth: { bone: 'jaw', at: [0, r4(hy - hr * 0.6), r4(hz + hr * 1.2)] },
  },
  lights: [{ socket: 'glow', color: LAMP, radius: 1.5, intensity: 0.3, steps: 3, flicker: 0.1 }],
  variants: { team: {} },
};
