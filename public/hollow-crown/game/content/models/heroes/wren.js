// Wren, Choir of Shards (BIBLE 4.6). Look from refs/locked/heroes-2/wren-closeup.webp (front, in the
// lane) and the BIBLE text: tall and narrow, a deep blue hooded coat open over a white inner robe, a
// bell-shaped robe that reaches the ground and hides the feet (she glides), white sleeves, a staff with
// a two-prong crystal tuning fork on top, and three small cyan shards orbiting above the hood.
// The closeup shows her feet; the BIBLE wins: the hem touches the ground and no feet are built.
// Rest pose = turnaround stance (rig heroes-2#wren, sheet rest: all zeros), staff upright in the right
// hand. Units are tiles, proportions.height 1.6 (hood top); the fork reaches 1.84, the shards 1.7.
// The closeup stands on busy paving, so the reference outline is a hand-traced polygon (`shapes`,
// sheet px). The legs only drive the robe skin in the rig; here the robe is rigid, so they are pivots.
// The rig holds the staff by IK: the right hand joint goes to the weapon origin (rig grip handR 0), so
// the staff runs through the weapon origin (x -0.17, z 0.12) and the right hand ball sits on the hand
// joint; the right arm follows its bones (R1 fix, critic R1 CR-motion 8: the hand was 2.4 to 4.7 px off).
const COAT = '#313867', COAT_D = '#182044', COAT_L = '#39396d', TRIM = '#635194', WHITE = '#bcc8d4', ICE = '#e6f4ff';
const SKIN = '#c8977a', HAIR = '#6a4a3a', WOOD = '#4a3328', CYAN = '#6fe6ff';
const SX = -0.17, SY = 0.96, SZ = 0.12; // the grip = the weapon origin (chest joint + rig offset)
const LEAN = 10, PRONG = 0.36; // staff lean out (deg, about Z) and prong length
// a point on the staff: s along the staff from the grip (up +), o across it (+ toward the body)
const st = (s, o = 0) => { const a = (LEAN * Math.PI) / 180; return [+(SX - s * Math.sin(a) + o * Math.cos(a)).toFixed(4), +(SY + s * Math.cos(a) + o * Math.sin(a)).toFixed(4), SZ]; };
const shard = (k) => {
  const a = (k * 120 * Math.PI) / 180;
  return { name: `shard${k + 1}`, op: 'sphere', r: 1, level: 0, scale: [0.032, 0.065, 0.032], at: [+(0.22 * Math.sin(a)).toFixed(3), 1.68, +(0.04 + 0.22 * Math.cos(a)).toFixed(3)], rot: [0, k * 40, 12], bone: 'halo', material: 'crystal', color: CYAN, emissive: 1 };
};
const shardAt = (k) => { const a = (k * 120 * Math.PI) / 180; return [+(0.22 * Math.sin(a)).toFixed(3), 1.68, +(0.04 + 0.22 * Math.cos(a)).toFixed(3)]; };
export default {
  id: 'wren',
  rig: 'heroes-2#wren',
  ref: {
    file: 'heroes-2/wren-closeup.webp', bg: '#2a3050', px: 2, pitch: 22.5, iouPass: 0.75, clip: 'idle',
    views: { front: [452, 184, 92, 212] }, yaw: { front: -8 }, // yaw fitted on IoU
    shapes: {
      front: [
        [[503.8, 215], [511.2, 217.5], [516.2, 223.8], [519.5, 233.8], [520.5, 245], [521.2, 255], [527.5, 260], [532, 266.2], [534.5, 275], [536.2, 290], [537.5, 305], [538.8, 316.2], [538, 321.2], [533, 321.2], [533, 335], [536.2, 355], [539.5, 375], [540, 380], [530, 383.8], [529.5, 392.5], [515, 392.5], [513.8, 383.8], [502.5, 383.8], [498, 392.5], [484.5, 392.5], [485, 382.5], [475, 380], [477.5, 360], [480, 340], [481.2, 320], [482, 297.5], [479.5, 290], [472.5, 290.5], [463.8, 287.5], [462.5, 281.2], [470, 278.8], [480, 272.5], [488.8, 262.5], [493.8, 258.8], [493, 245], [492, 230], [495.5, 221.2]],
        [[456, 188], [460.5, 188], [460.5, 230], [456, 230]],
        [[474.5, 188], [479, 188], [479, 230], [474.5, 230]],
        [[456, 226.2], [479, 226.2], [472.5, 236.2], [462.5, 236.2]],
        [[465, 235], [470, 235], [470, 387.5], [465, 387.5]],
      ],
    },
  },
  kind: 'hero', height: 1.6, displayHeight: 1.52,
  pivots: ['root', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'],
  floating: ['halo'], // the shards orbit free of the head
  materials: { cloth: 'cloth', skin: 'skin', wood: 'wood', crystal: 'crystal' },
  palette: ['#0b0e24', '#10131f', COAT_D, COAT, COAT_L, '#2e2b58', '#1a1f40', '#4a5284', TRIM, '#352d5c', '#826db6', '#b07aff',
    WHITE, '#cbd6e0', ICE, '#99abb9', '#6c768b', '#f5ffff', '#1f2a4a', SKIN, '#6a534c', '#f1ba99', HAIR, WOOD, '#271c19', '#664c3f', CYAN, '#c8fff4'],
  parts: [
    // bell robe: the coat skirt to the ground, a violet hem
    { name: 'skirt', op: 'lathe', seg: 12, profile: [[0, 0.01], [0.29, 0.01], [0.285, 0.07], [0.24, 0.3], [0.228, 0.55], [0.192, 0.76], [0, 0.78]], bone: 'spine', material: 'cloth', color: COAT,
      bands: [{ y: [0, 0.06], color: TRIM }] },
    // the white inner robe showing down the open front (front panel), and the back of the bell
    { name: 'robeFront', op: 'extrude', shape: [[-0.08, 0.36], [-0.15, -0.36], [0.15, -0.36], [0.08, 0.36]], depth: 0.03, at: [0, 0.39, 0.255], rot: [-7, 0, 0], bone: 'robeF', material: 'cloth', color: WHITE },
    { name: 'robeBack', op: 'extrude', shape: [[-0.13, 0.36], [-0.25, -0.36], [0.25, -0.36], [0.13, 0.36]], depth: 0.04, at: [0, 0.39, -0.2], rot: [10, 0, 0], bone: 'robeB', material: 'cloth', color: COAT_D },
    // body: coat torso with the white robe in front, a capelet on the shoulders
    { name: 'torso', op: 'lathe', seg: 10, profile: [[0, 0.72], [0.165, 0.74], [0.15, 0.92], [0.17, 1.06], [0, 1.12]], bone: 'chest', material: 'cloth', color: COAT },
    { name: 'chestWhite', op: 'extrude', shape: [[-0.05, 0.18], [-0.07, -0.18], [0.07, -0.18], [0.05, 0.18]], depth: 0.03, at: [0, 0.92, 0.158], bone: 'chest', material: 'cloth', color: WHITE },
    { name: 'capelet', op: 'cone', r: 0.21, h: 0.17, seg: 10, at: [0, 1.17, 0.01], bone: 'neck', material: 'cloth', color: COAT_L, bands: [{ y: [-0.09, -0.06], color: TRIM }] },
    // hood with the face inside, a little hair
    { name: 'hood', op: 'sphere', r: 0.135, level: 2, scale: [0.8, 0.944, 0.864], at: [0, 1.39, -0.025], bone: 'head', material: 'cloth', color: COAT },
    { name: 'hoodRim', op: 'torus', R: 0.085, r: 0.02, seg: 10, seg2: 4, scale: [1, 1.25, 1], at: [0, 1.37, 0.1], rot: [80, 0, 0], bone: 'head', material: 'cloth', color: TRIM },
    { name: 'face', op: 'sphere', r: 0.08, level: 1, scale: [0.95, 1.1, 0.5], at: [0, 1.36, 0.105], bone: 'head', material: 'skin', color: SKIN },
    { name: 'hair', op: 'sphere', r: 0.085, level: 1, scale: [1.05, 0.5, 0.6], at: [0, 1.43, 0.09], bone: 'head', material: 'cloth', color: HAIR },
    // arms: white sleeves with violet cuffs
    { name: 'upperArmL', op: 'capsule', r: 0.055, h: 0.2, seg: 6, at: [0.16, 0.96, 0], rot: [0, 0, 10], bone: 'upperArmL', material: 'cloth', color: WHITE },
    { name: 'foreArmL', op: 'capsule', r: 0.065, h: 0.18, seg: 6, at: [0.195, 0.71, 0.01], rot: [0, 0, 8], bone: 'foreArmL', material: 'cloth', color: WHITE },
    { name: 'cuffL', op: 'torus', R: 0.06, r: 0.02, seg: 8, seg2: 4, at: [0.205, 0.6, 0.01], bone: 'foreArmL', material: 'cloth', color: TRIM },
    { name: 'handL', op: 'sphere', r: 0.04, level: 1, at: [0.21, 0.55, 0.02], bone: 'handL', material: 'skin', color: SKIN },
    // right arm along its bones: shoulder (-0.15, 1.1, 0), elbow (-0.15, 0.84, 0.1), hand (-0.15, 0.94, 0.3)
    { name: 'upperArmR', op: 'capsule', r: 0.055, h: 0.2, seg: 6, at: [-0.155, 0.97, 0.05], rot: [-21, 0, 0], bone: 'upperArmR', material: 'cloth', color: WHITE },
    { name: 'foreArmR', op: 'capsule', r: 0.058, h: 0.14, seg: 6, at: [-0.15, 0.89, 0.2], rot: [63, 0, 0], bone: 'foreArmR', material: 'cloth', color: WHITE },
    { name: 'handR', op: 'sphere', r: 0.05, level: 1, at: [-0.15, 0.94, 0.3], bone: 'handR', material: 'skin', color: SKIN },
    // the tuning-fork staff: a wooden shaft, a crystal fork with two prongs, a bead between them
    // the tuning-fork staff: a wooden shaft, a crystal fork with two prongs, a bead between them. The staff
    // runs through the grip (the weapon origin) and leans out by LEAN, so the fork stands where the
    // closeup draws it (x -0.35) while the hand holds the shaft.
    { name: 'shaft', op: 'cylinder', r: 0.02, h: 1.42, seg: 5, at: st(-0.205), rot: [0, 0, LEAN], bone: 'weapon', material: 'wood', color: WOOD },
    { name: 'forkBase', op: 'cylinder', r: 0.012, r2: 0.05, h: 0.08, seg: 6, at: st(0.48), rot: [0, 0, LEAN], bone: 'weapon', material: 'crystal', color: CYAN, emissive: 0.8 },
    { name: 'forkBar', op: 'box', size: [0.21, 0.04, 0.04], at: st(0.52), rot: [0, 0, LEAN], bone: 'weapon', material: 'crystal', color: CYAN, emissive: 0.8 },
    { name: 'prongL', op: 'box', size: [0.04, PRONG, 0.04], at: st(0.54 + PRONG / 2, 0.085), rot: [0, 0, LEAN], bone: 'weapon', material: 'crystal', color: CYAN, emissive: 0.8 },
    { name: 'prongR', op: 'box', size: [0.04, PRONG, 0.04], at: st(0.54 + PRONG / 2, -0.085), rot: [0, 0, LEAN], bone: 'weapon', material: 'crystal', color: CYAN, emissive: 0.8 },
    { name: 'bead', op: 'sphere', r: 0.035, level: 1, at: st(0.57), bone: 'weapon', material: 'crystal', color: '#c8fff4', emissive: 1 },
    // three shards orbiting above the hood (the halo bone spins them)
    shard(0), shard(1), shard(2),
  ],
  sockets: {
    shard1: { bone: 'halo', at: shardAt(0) },
    shard2: { bone: 'halo', at: shardAt(1) },
    shard3: { bone: 'halo', at: shardAt(2) },
    prongs: { bone: 'weapon', at: st(0.56 + PRONG) },
  },
  lights: [
    { socket: 'shard1', color: '#6fe6ff', radius: 1.5, intensity: 0.5, steps: 3 },
    { socket: 'shard2', color: '#6fe6ff', radius: 1.5, intensity: 0.5, steps: 3 },
    { socket: 'shard3', color: '#6fe6ff', radius: 1.5, intensity: 0.5, steps: 3 },
  ],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
