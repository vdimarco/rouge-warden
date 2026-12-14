// Emberhold shop, from refs/locked/structures/emb-shop.webp: a tinker's covered wagon.
// Crimson canvas cover on an arched brass frame with dark iron hoops and a brass flame sigil, a plank
// and brick body with a door and windows at the front, four spoked wheels, hanging lanterns, clay pots
// on hooks, a small counter of wares and a goggled tinker beside it. The lantern pools on the ground
// in the sheet are lights here, not mesh.
// Units: 1 = about 40 sheet px. The wagon's long side runs along z, the door end faces +z.
import { EMBER_PALETTE, MATS, shellParts, archBand } from './_common.js';

const L = 4.6; // body length
const W = 2.8; // body width
const Y0 = 1.0, Y1 = 2.9; // body bottom and top
const CR = 1.55; // cover radius
const half = (r, n = 10) => {
  const s = [];
  for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI; s.push([+(r * Math.cos(t)).toFixed(4), +(r * Math.sin(t)).toFixed(4)]); }
  return s;
};

function wheel(k, x, z) {
  return [
    { name: `wheel${k}`, op: 'torus', R: 0.95, r: 0.12, seg: 12, seg2: 4, at: [x, 1.0, z], rot: [0, 0, 90], material: 'wood', color: '#5a2e22' },
    { name: `hub${k}`, op: 'cylinder', r: 0.2, h: 0.3, seg: 8, at: [x, 1.0, z], rot: [0, 0, 90], material: 'brass', color: '#b8862f' },
    { name: `spokes${k}`, op: 'box', size: [0.08, 1.85, 0.1], at: [x, 1.0, z], material: 'wood', color: '#8a5a3a' },
    { name: `spokes${k}b`, op: 'box', size: [0.08, 0.1, 1.85], at: [x, 1.0, z], material: 'wood', color: '#8a5a3a' },
  ];
}
function lantern(k, x, y, z) {
  return [
    { name: `lantern${k}`, op: 'box', size: [0.34, 0.48, 0.34], at: [x, y, z], material: 'glow', color: '#ffd27a', emissive: 1 },
    { name: `lanternCap${k}`, op: 'cone', r: 0.26, h: 0.18, seg: 4, at: [x, y + 0.33, z], material: 'brass', color: '#b8862f' },
    { name: `lanternArm${k}`, op: 'box', size: [0.08, 0.08, 0.45], at: [x, y + 0.5, z - Math.sign(z) * 0.2], material: 'iron', color: '#4a4f57' },
  ];
}

export default {
  id: 'shop-emberhold',
  ref: {
    file: 'structures/emb-shop.webp', bg: '#33394b', px: 3, pitch: 26, yaw: -40,
    // the three lantern pools on the ground are painted over (they are lights, not mesh)
    views: { threeQuarter: { rect: [325, 95, 395, 370], ignore: [[318, 390, 58, 34], [436, 446, 60, 30], [645, 320, 18, 32]] } },
  },
  kind: 'structure', displayHeight: 3.4, // 2.8 before the shop follow-up ("players must see where the shop is")
  screenHeight: null, // no game camera height target (none in BUILD_PLAN G2c)
  materials: MATS,
  palette: EMBER_PALETTE,
  parts: [
    { name: 'chassis', op: 'box', size: [W + 0.2, 0.22, L + 0.3], at: [0, Y0 - 0.05, 0], material: 'brass', color: '#b8862f' },
    { name: 'body', op: 'box', size: [W, Y1 - Y0, L], at: [0, (Y0 + Y1) / 2, 0], material: 'wood', color: '#9c4a2f',
      paint: { pattern: 'bricks', colors: ['#9c4a2f', '#7a1f24'], scale: 0.3, rowHeight: 0.18 } },
    { name: 'rail', op: 'box', size: [W + 0.12, 0.16, L + 0.12], at: [0, Y1, 0], material: 'brass', color: '#b8862f' },
    { name: 'cover', op: 'extrude', shape: half(CR), depth: L - 0.2, at: [0, Y1, 0], material: 'cloth', color: '#7a1f24' },
    { name: 'frontArch', op: 'extrude', shape: archBand(CR - 0.05, CR + 0.15, 0, false, 10), depth: 0.2, at: [0, Y1, L / 2 - 0.05], material: 'brass', color: '#e8a15a' },
    { name: 'backArch', op: 'extrude', shape: archBand(CR - 0.05, CR + 0.15, 0, false, 10), depth: 0.2, at: [0, Y1, -L / 2 + 0.05], material: 'brass', color: '#b8862f' },
    { name: 'frontWall', op: 'extrude', shape: half(CR - 0.05), depth: 0.1, at: [0, Y1, L / 2 - 0.1], material: 'wood', color: '#8a5a3a',
      paint: { pattern: 'stripes', colors: ['#8a5a3a', '#5a2e22'], scale: 0.2 } },
    { name: 'hoopA', op: 'extrude', shape: archBand(CR, CR + 0.1, 0, false, 10), depth: 0.18, at: [0, Y1, 0.9], material: 'iron', color: '#4a4f57' },
    { name: 'hoopB', op: 'extrude', shape: archBand(CR, CR + 0.1, 0, false, 10), depth: 0.18, at: [0, Y1, -0.9], material: 'iron', color: '#4a4f57' },
    { name: 'sigil', op: 'torus', R: 0.3, r: 0.06, seg: 10, seg2: 4, at: [0.95, Y1 + 1.15, 0], rot: [0, 0, 55], material: 'brass', color: '#e8a15a' },
    { name: 'door', op: 'box', size: [0.8, 1.4, 0.08], at: [-0.45, Y0 + 0.75, L / 2 + 0.02], material: 'wood', color: '#2b1d1a' },
    { name: 'doorFrame', op: 'box', size: [1.0, 0.1, 0.1], at: [-0.45, Y0 + 1.5, L / 2 + 0.04], material: 'brass', color: '#b8862f' },
    { name: 'step', op: 'box', size: [1.1, 0.12, 0.6], at: [-0.45, 0.6, L / 2 + 0.35], material: 'wood', color: '#8a5a3a' },
    { name: 'window', op: 'box', size: [0.08, 0.55, 0.7], at: [W / 2 + 0.03, Y0 + 1.15, -0.5], material: 'glow', color: '#e8a15a', emissive: 0.5 },
    { name: 'windowFrame', op: 'box', size: [0.06, 0.7, 0.86], at: [W / 2 + 0.01, Y0 + 1.15, -0.5], material: 'brass', color: '#b8862f' },
    ...wheel('FL', -W / 2 - 0.12, L / 2 - 1.0), ...wheel('FR', W / 2 + 0.12, L / 2 - 1.0),
    ...wheel('BL', -W / 2 - 0.12, -L / 2 + 1.0), ...wheel('BR', W / 2 + 0.12, -L / 2 + 1.0),
    ...lantern('A', -W / 2 - 0.35, 2.3, L / 2 + 0.1), ...lantern('B', W / 2 + 0.35, 2.1, L / 2 + 0.1), ...lantern('C', W / 2 + 0.35, 2.9, -L / 2 - 0.1),
    { name: 'potA', op: 'sphere', r: 0.3, seg: 8, at: [W / 2 + 0.3, 2.3, 0.9], material: 'clay', color: '#9c4a2f' },
    { name: 'potB', op: 'sphere', r: 0.27, seg: 8, at: [W / 2 + 0.3, 2.35, 0.2], material: 'clay', color: '#9c4a2f' },
    { name: 'potC', op: 'sphere', r: 0.3, seg: 8, at: [W / 2 + 0.3, 2.3, -1.6], material: 'clay', color: '#c8703f' },
    // the counter of wares and the tinker beside it
    { name: 'counter', op: 'box', size: [0.9, 0.7, 1.4], at: [W / 2 + 1.4, 0.35, 0.4], material: 'wood', color: '#5a2e22' },
    { name: 'counterTop', op: 'box', size: [1.0, 0.1, 1.5], at: [W / 2 + 1.4, 0.74, 0.4], material: 'wood', color: '#9c4a2f' },
    { name: 'wares', op: 'box', size: [0.3, 0.3, 0.9], at: [W / 2 + 1.4, 0.94, 0.4], material: 'glass', color: '#5fa8c0' },
    { name: 'tinkerLegs', op: 'box', size: [0.34, 0.5, 0.26], at: [W / 2 + 1.7, 0.25, -1.1], material: 'cloth', color: '#352f41' },
    { name: 'tinker', op: 'lathe', seg: 8, profile: [[0.3, 0.5], [0.32, 0.9], [0.24, 1.1], [0, 1.12]], at: [W / 2 + 1.7, 0, -1.1], material: 'cloth', color: '#7a1f24' },
    { name: 'tinkerHead', op: 'sphere', r: 0.24, seg: 8, at: [W / 2 + 1.7, 1.3, -1.1], material: 'skin', color: '#c8703f' },
    { name: 'goggles', op: 'torus', R: 0.1, r: 0.04, seg: 8, seg2: 4, at: [W / 2 + 1.75, 1.34, -0.95], rot: [90, 0, 0], material: 'brass', color: '#ffb347' },
  ],
  sockets: {
    lanternA: { at: [-W / 2 - 0.35, 2.3, L / 2 + 0.1] }, lanternB: { at: [W / 2 + 0.35, 2.1, L / 2 + 0.1] },
    lanternC: { at: [W / 2 + 0.35, 2.9, -L / 2 - 0.1] }, counter: { at: [W / 2 + 1.4, 1.0, 0.4] },
  },
  lights: [
    { socket: 'lanternA', color: '#ffb347', radius: 2, intensity: 0.8, steps: 3, flicker: 0.1 },
    { socket: 'lanternB', color: '#ffb347', radius: 2, intensity: 0.8, steps: 3, flicker: 0.1 },
    { socket: 'lanternC', color: '#ffb347', radius: 2, intensity: 0.8, steps: 3, flicker: 0.1 },
  ],
  // The shop is not attacked in play; the stages are kept for the shared contract: a lantern out,
  // then a torn cover and a fallen wheel, then a burnt wreck.
  stages: {
    66: [{ name: 'lanternC', hide: true }, { name: 'lanternCapC', hide: true }, { name: 'potB', hide: true }],
    33: [{ name: 'lanternC', hide: true }, { name: 'lanternCapC', hide: true }, { name: 'potB', hide: true }, { name: 'lanternA', hide: true },
      { name: 'cover', shape: half(CR, 6), depth: L * 0.6, at: [0, Y1, -L * 0.2] }, { name: 'hoopA', hide: true },
      { name: 'wheelBR', at: [W / 2 + 0.7, 0.12, -L / 2 + 1.4], rot: [0, 0, 0] }, { name: 'spokesBR', hide: true }, { name: 'spokesBRb', hide: true }, { name: 'hubBR', hide: true }],
    0: [...['cover', 'hoopA', 'frontArch', 'frontWall', 'sigil', 'potA', 'potB', 'potC', 'wares', 'tinker', 'tinkerHead', 'tinkerLegs', 'goggles', 'window']
      .map((name) => ({ name, hide: true })),
    ...['A', 'B', 'C'].flatMap((k) => [{ name: `lantern${k}`, hide: true }, { name: `lanternCap${k}`, hide: true }]),
    { name: 'body', size: [W, 1.0, L], at: [0, Y0 + 0.5, 0], color: '#2b1d1a' },
    { name: 'rail', hide: true },
    { name: 'wheelBR', at: [W / 2 + 0.7, 0.12, -L / 2 + 1.4], rot: [0, 0, 0] }, { name: 'spokesBR', hide: true }, { name: 'spokesBRb', hide: true }, { name: 'hubBR', hide: true }],
  },
  variants: { holdFast: shellParts('emberhold', 3.2, 4.8) },
};
