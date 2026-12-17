// Ysolde Ashreader, the Ember Scribe (BIBLE 4.13). No sheet: built from the BIBLE text (R6, P6A).
// A tall, thin scribe in a long wine-red robe with a cream scarf, a deep charcoal hood with a pointed tip,
// ink-stained cuffs, a book of burnt pages hanging at her hip on a chain, and a long staff topped by a
// great quill whose nib holds a burning ember (her personal light). Silhouette: a pointed hood, a long
// straight robe, a tall staff with a feather blade on top (Oriel carries a short lens staff, Hesper a ladle).
// Rest pose = the bind pose of rig heroes-3#ysolde (Oriel's joints): arms hang, the weapon bone lies
// along +Z from the chest joint (0, 0.74, 0). The book rides the `apron` joint (0, 0.55, 0.14).
// Units are tiles (proportions.height 1.55).
const WINE = '#5a2030', WINE_D = '#3a1420', WINE_L = '#7a3040', CREAM = '#e8d8b0', HOOD = '#2a2030', HOOD_L = '#433848';
const INK = '#1a1622', SKIN = '#e0b898', PAGE = '#d8c8a0', BOOK = '#4a3020', WOOD = '#3a2a20', BRASS = '#b8862f', EMBER = '#ff7a3a';
export default {
  id: 'ysolde',
  rig: 'heroes-3#ysolde',
  ref: null,
  kind: 'hero', height: 1.55, displayHeight: 1.68,
  signature: WINE, // the robe: the largest mass
  pivots: ['root', 'spine', 'neck', 'thighL', 'thighR'],
  materials: { cloth: 'cloth', skin: 'skin', metal: 'metal', wood: 'wood', paper: 'cloth', glow: 'lava' },
  palette: ['#0b0e24', WINE, WINE_D, WINE_L, CREAM, '#a89870', HOOD, HOOD_L, INK, SKIN, '#a87a6a', PAGE, '#8a7a5a', BOOK, '#2a1a10',
    WOOD, BRASS, '#e0a846', EMBER, '#ffd27a', '#fff1c9'],
  parts: [
    // legs under the robe: dark hose, pointed shoes
    { name: 'shinL', op: 'capsule', r: 0.06, h: 0.26, seg: 6, at: [0.1, 0.24, 0], bone: 'shinL', mirror: 'shinR:shinR', material: 'cloth', color: INK },
    { name: 'shoeL', op: 'roundBox', size: [0.12, 0.08, 0.24], r: 0.03, seg: 1, at: [0.1, 0.05, 0.04], bone: 'footL', mirror: 'shoeR:footR', material: 'cloth', color: INK },
    // a long straight robe from the chest to the shins, a darker hem band, a cream scarf
    { name: 'robe', op: 'lathe', seg: 10, profile: [[0, 0.2], [0.26, 0.22], [0.24, 0.4], [0.21, 0.66], [0.23, 0.92], [0.17, 1.04], [0, 1.06]], bone: 'chest', material: 'cloth', color: WINE,
      bands: [{ y: [0.22, 0.3], color: WINE_D }, { y: [0.6, 0.63], color: BRASS, material: 'metal' }] },
    { name: 'scarf', op: 'torus', R: 0.15, r: 0.06, seg: 10, seg2: 5, at: [0, 1.02, 0.02], bone: 'chest', material: 'cloth', color: CREAM },
    { name: 'scarfTail', op: 'box', size: [0.08, 0.34, 0.03], at: [0.1, 0.84, 0.22], rot: [-8, 0, 8], bone: 'chest', material: 'cloth', color: CREAM },
    // arms: wine sleeves with wide ink-stained cuffs
    { name: 'upperArmL', op: 'capsule', r: 0.06, h: 0.15, seg: 6, at: [0.25, 0.86, 0], bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'cloth', color: WINE_L },
    { name: 'cuffL', op: 'cylinder', r: 0.07, r2: 0.1, h: 0.18, seg: 7, at: [0.25, 0.62, 0.01], bone: 'foreArmL', mirror: 'cuffR:foreArmR', material: 'cloth', color: WINE },
    { name: 'stainL', op: 'cylinder', r: 0.101, h: 0.03, seg: 7, at: [0.25, 0.54, 0.01], bone: 'foreArmL', mirror: 'stainR:foreArmR', material: 'cloth', color: INK },
    { name: 'handL', op: 'sphere', r: 0.06, level: 1, at: [0.25, 0.48, 0.02], bone: 'handL', mirror: 'handR:handR', material: 'skin', color: SKIN },
    // head: a pale face in a deep hood with a tall bent tip
    { name: 'face', op: 'sphere', r: 0.14, level: 2, at: [0, 1.2, 0.06], bone: 'head', material: 'skin', color: SKIN },
    { name: 'eyeL', op: 'box', size: [0.03, 0.02, 0.01], at: [0.05, 1.21, 0.19], bone: 'head', mirror: 'eyeR:head', material: 'cloth', color: INK },
    { name: 'hood', op: 'sphere', r: 0.2, level: 2, scale: [1, 1.05, 1.05], at: [0, 1.25, 0.0], bone: 'head', material: 'cloth', color: HOOD,
      bands: [{ y: [-0.03, 0.03], color: HOOD_L }] },
    { name: 'hoodTip', op: 'cone', r: 0.12, h: 0.34, seg: 6, at: [0, 1.5, -0.08], rot: [-28, 0, 0], bone: 'head', material: 'cloth', color: HOOD },
    // the book at her hip on a brass chain, burnt pages showing
    { name: 'chain', op: 'cylinder', r: 0.01, h: 0.16, seg: 4, at: [0.16, 0.6, 0.2], bone: 'apron', material: 'metal', color: BRASS },
    { name: 'book', op: 'roundBox', size: [0.2, 0.24, 0.08], r: 0.02, seg: 1, at: [0.17, 0.44, 0.22], rot: [0, 20, 0], bone: 'apron', material: 'paper', color: BOOK },
    { name: 'pages', op: 'box', size: [0.17, 0.21, 0.05], at: [0.19, 0.44, 0.23], rot: [0, 20, 0], bone: 'apron', material: 'paper', color: PAGE },
    // the quill staff: a dark pole, a brass collar, a tall feather blade, the ember at its nib
    { name: 'pole', op: 'cylinder', r: 0.024, h: 1.2, seg: 6, at: [0, 0.74, 0.6], rot: [90, 0, 0], bone: 'weapon', material: 'wood', color: WOOD },
    { name: 'collar', op: 'cylinder', r: 0.04, h: 0.06, seg: 6, at: [0, 0.74, 1.2], rot: [90, 0, 0], bone: 'weapon', material: 'metal', color: BRASS },
    { name: 'feather', op: 'extrude', shape: [[0, 0], [0.09, 0.08], [0.08, 0.3], [0.02, 0.44], [-0.04, 0.3], [-0.05, 0.08]], depth: 0.02, at: [0, 0.74, 1.24], rot: [90, 0, 0], bone: 'weapon', material: 'paper', color: CREAM },
    { name: 'vane', op: 'box', size: [0.012, 0.012, 0.42], at: [0.01, 0.74, 1.45], bone: 'weapon', material: 'paper', color: '#a89870' },
    { name: 'ember', op: 'sphere', r: 0.055, level: 1, at: [0, 0.74, 1.24], bone: 'weapon', material: 'glow', color: EMBER, emissive: 1 },
  ],
  sockets: {
    nib: { bone: 'weapon', at: [0, 0.76, 1.24] },
    book: { bone: 'apron', at: [0.17, 0.44, 0.27] },
  },
  lights: [{ socket: 'nib', color: '#ff7a3a', radius: 2.5, intensity: 0.8, steps: 3, flicker: 0.14 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
