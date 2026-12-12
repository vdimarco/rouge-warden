// Veilwood Crownstone, the Bloomstone, from refs/structures/vei-heart.webp and vei-heart-stages.webp,
// BIBLE 7.1. A leaning teal-violet crystal shard held about one tile off the ground by a cradle of dark
// roots (NOTES: the sheet does not lift it; BIBLE does), roots spread over the ground, small teal
// mushrooms round the foot, and the strongest cool light of the map: a 4-step teal pool that pulses.
// Stages follow the stages sheet: cracks, then a fallen piece, then only the torn root cradle.
// The sheets are not locked, so IoU is reported only. Units: 1 = about 40 sheet px.
import { VEIL_PALETTE, MATS, shellParts } from './_common.js';
import { roots } from './_veil.js';

const LIFT = 1.6; // shard foot height (model units); x displayScale is about 1.3 tiles
const LEAN = -18; // degrees round z
const fx = (v) => +v.toFixed(3);
// a point on the shard axis at local height y, pushed out by d toward +z (the camera side)
const onShard = (y, d = 0, side = 0) => {
  const a = (-LEAN * Math.PI) / 180;
  return [fx(Math.sin(a) * y + side), fx(LIFT + Math.cos(a) * y), fx(d)];
};
const SHARD = [[0, 0], [0.9, 0.6], [1.05, 3.2], [0.72, 5.6], [0, 6.6]];
const SHARD33 = [[0, 0], [0.9, 0.6], [1.05, 3.2], [0.8, 4.6], [0.3, 4.9], [0, 5.0]];

// a cradle root: from the ground up round the shard, ending in a twig above its waist
function cradle(name, a, h, reach) {
  const r = (a * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const path = [[1.6 * c, 0.1, 1.6 * s], [1.15 * c, 1.0, 1.15 * s], [1.1 * c + 0.2, 2.4, 1.1 * s], [1.0 * c + 0.45, h, 1.0 * s], [reach * c + 0.6, h + 1.0, reach * s]];
  return { name, op: 'sweep', shape: [[-0.15, -0.13], [0.15, -0.13], [0.11, 0.13], [-0.11, 0.13]], path: path.map((p) => p.map(fx)), material: 'bark', color: '#111930' };
}
function shroom(name, x, z, h = 0.35) {
  return [
    { name: `${name}Stem`, op: 'cylinder', r: 0.06, h, seg: 5, at: [x, h / 2, z], material: 'moss', color: '#c8fff4' },
    { name, op: 'lathe', seg: 7, profile: [[0.22, 0], [0.2, 0.08], [0.1, 0.16], [0, 0.18]], at: [x, h, z], material: 'crystal', color: '#5ff2e0', emissive: 0.9 },
  ];
}
const crack = (name, y, side) => ({ name, op: 'box', size: [0.55, 0.06, 0.05], at: onShard(y, 1.02, side), rot: [0, 0, LEAN + 25], material: 'crystal', color: '#3c2a5a' });

// a broken forked tip on a torn root: two short twigs out and up from point p, turned by a degrees
function twig(name, p, a, len) {
  const r = (a * Math.PI) / 180, c = Math.cos(r), sn = Math.sin(r);
  const path = [p, [p[0] + 0.35 * len * c, p[1] + 0.6 * len, p[2] + 0.35 * len * sn], [p[0] + 0.55 * len * c + 0.25 * len * sn, p[1] + len, p[2] + 0.55 * len * sn - 0.25 * len * c]];
  return { name, op: 'sweep', shape: [[-0.08, -0.07], [0.08, -0.07], [0.06, 0.07], [-0.06, 0.07]], path: path.map((q) => q.map(fx)), taper: [1, 0.5], material: 'bark', color: '#111930' };
}
// a torn upright root of the dead cradle: up from the ground at radius r, leaning in, to height h
const tornTop = (a, h, r) => { const t = (a * Math.PI) / 180; return [fx(1.7 * r * Math.cos(t)), fx(h), fx(1.7 * r * Math.sin(t))]; };
function torn(name, a, h, r) {
  const t = (a * Math.PI) / 180, c = Math.cos(t), sn = Math.sin(t);
  const path = [[1.5 * r * c, 0.1, 1.5 * r * sn], [1.05 * r * c, h * 0.35, 1.05 * r * sn], [1.25 * r * c, h * 0.7, 1.25 * r * sn], tornTop(a, h, r)];
  return { name, op: 'sweep', shape: [[-0.2, -0.17], [0.2, -0.17], [0.15, 0.17], [-0.15, 0.17]], path: path.map((q) => q.map(fx)), taper: [1, 0.55], material: 'bark', color: '#111930' };
}
const TORN = [['tornA', 160, 3.6, 1.3], ['tornB', 80, 4.2, 1.2], ['tornC', 0, 3.2, 1.4], ['tornD', 240, 3.9, 1.25]];
const SHROOMS = [['shroomA', -1.9, 1.2], ['shroomB', -1.4, 1.9], ['shroomC', -0.6, 2.2], ['shroomD', 1.7, 1.5], ['shroomE', -2.3, -0.6]];
const CRADLE = [cradle('cradleA', 200, 4.3, 1.6), cradle('cradleB', 120, 4.8, 1.4), cradle('cradleC', 40, 4.0, 1.7), cradle('cradleD', -60, 4.6, 1.5), cradle('cradleE', 280, 3.6, 1.8)];
const CRADLE_A = [200, 120, 40, -60, 280];
// the dead cradle: each cradle root from the ground up and out to radius `top` at height h
const DEAD = CRADLE.map((p, i) => {
  const r = (CRADLE_A[i] * Math.PI) / 180, c = Math.cos(r), sn = Math.sin(r), h = 4.0 + 0.5 * ((i * 3) % 4) / 3, top = 2.8 + 0.3 * (i % 2);
  return [p.name, [[2.0 * c, 0.1, 2.0 * sn], [1.4 * c, 1.0, 1.4 * sn], [1.9 * c, 2.3, 1.9 * sn], [(0.5 * (1.9 + top)) * c, h * 0.8, (0.5 * (1.9 + top)) * sn], [top * c, h, top * sn]].map((q) => q.map(fx))];
});

export default {
  id: 'crownstone-veilwood',
  ref: {
    file: 'structures/vei-heart.webp', locked: false, bg: '#141a33', px: 3, pitch: 28, yaw: 0,
    // the shard and its roots; the big teal ground pool is the light, not mesh
    views: { threeQuarter: { rect: [380, 68, 300, 380], keep: [[380, 68, 300, 232], { p: [[390, 300], [670, 300], [665, 360], [590, 425], [520, 445], [470, 435], [395, 385]] }] } },
    stageViews: {
      66: { file: 'structures/vei-heart-stages.webp', rect: [300, 160, 205, 215], keep: [[300, 160, 205, 140], { e: [400, 330, 80, 40] }] },
      33: { file: 'structures/vei-heart-stages.webp', rect: [550, 160, 205, 215], keep: [[550, 160, 205, 140], { e: [648, 330, 80, 40] }] },
      // dead: only the torn root cradle. Its dark roots match the sheet's vignetted background, so the mask
      // is a hand-traced silhouette of the roots (solid), without the glowing pool round them (a light, not
      // mesh). The critic's R1 mask (rect + pool ellipse) was mostly the pool: 0.132 for the old stump.
      0: { file: 'structures/vei-heart-stages.webp', rect: [785, 195, 205, 190], solid: true,
        keep: [{ p: [[795, 342], [808, 330], [815, 307], [832, 290], [835, 273], [827, 250], [817, 233], [807, 222], [813, 220], [825, 237], [827, 215], [833, 217], [835, 243], [843, 260], [847, 212], [852, 213], [853, 257], [863, 268], [868, 208], [882, 208], [882, 257], [895, 247], [900, 253], [905, 270], [913, 253], [920, 203], [927, 207], [925, 247], [932, 267], [938, 250], [940, 222], [948, 225], [952, 233], [965, 220], [968, 223], [958, 247], [952, 273], [958, 290], [972, 307], [982, 333], [972, 340], [952, 350], [942, 363], [925, 372], [902, 377], [885, 382], [868, 377], [835, 370], [822, 363], [802, 347]] }] },
    },
  },
  kind: 'structure', displayHeight: 6.7,
  // game camera height target in px (about 90, BUILD_PLAN G2c); compare.mjs reads it once E4 adds recipe targets
  screenHeight: [85, 95],
  materials: MATS,
  palette: VEIL_PALETTE,
  parts: [
    { name: 'mound', op: 'lathe', seg: 10, profile: [[2.3, 0], [2.0, 0.35], [1.4, 0.9], [1.0, 1.5], [0, 1.65]], jitter: 0.12, smooth: false, material: 'bark', color: '#111930',
      paint: { pattern: 'noise', colors: ['#111930', '#10131f', '#23304a'], scale: 0.35 } },
    ...roots(10, 3.0, 1.2, 'root', { color: '#111930' }),
    { name: 'shard', op: 'lathe', seg: 6, profile: SHARD, at: [0, LIFT, 0], rot: [0, 0, LEAN], material: 'crystal', color: '#5ff2e0', emissive: 0.85, smooth: false,
      paint: { pattern: 'stripes', colors: ['#5ff2e0', '#b07aff', '#5ff2e0', '#6a4a9a'], scale: 0.7 } },
    ...CRADLE,
    ...SHROOMS.flatMap(([n, x, z]) => shroom(n, x, z)),
  ],
  sockets: { core: { at: onShard(2.5) }, shroom: { at: [-1.4, 0.4, 1.9] } },
  lights: [
    { socket: 'core', color: '#5ff2e0', radius: 14, intensity: 1.2, steps: 4, pulse: 4, pulseDepth: 0.2 },
    { socket: 'shroom', color: '#5ff2e0', radius: 2, intensity: 0.5, steps: 3, pulse: 2.2, pulseDepth: 0.3 },
  ],
  emitters: [{ socket: 'core', fx: 'sporeSquare', rate: 1.5 }],
  stages: {
    66: [crack('crack66a', 3.2, 0), crack('crack66b', 4.4, 0.1), crack('crack66c', 1.6, -0.1), { name: 'shroomE', hide: true }, { name: 'shroomEStem', hide: true }],
    33: [crack('crack33a', 3.2, 0), crack('crack33b', 1.6, -0.1), crack('crack33c', 2.4, 0.15),
      { name: 'shard', profile: SHARD33 }, { name: 'shroomE', hide: true }, { name: 'shroomEStem', hide: true }, { name: 'shroomB', hide: true }, { name: 'shroomBStem', hide: true },
      // the broken top lies by the foot
      { name: 'piece33', op: 'lathe', seg: 6, profile: [[0, 0], [0.55, 0.4], [0.4, 1.4], [0, 1.9]], at: [-1.6, 0.15, 1.6], rot: [0, 0, -12], material: 'crystal', color: '#5ff2e0', emissive: 0.6 }],
    // 0: the shard is gone; the torn root cradle stays standing (stages sheet, CR-style 17): the cradle
    // roots keep their full height with broken forked tips, more torn roots stand in the ring, and
    // splinters and grit lie round a low mound.
    0: [{ name: 'shard', hide: true }, ...SHROOMS.flatMap(([n]) => [{ name: n, hide: true }, { name: `${n}Stem`, hide: true }]),
      { name: 'mound', profile: [[2.3, 0], [2.0, 0.3], [1.3, 0.7], [0.6, 0.6], [0, 0.4]] },
      // with the shard gone the cradle roots splay out, as on the stages sheet
      ...DEAD.map(([n, path]) => ({ name: n, path, shape: [[-0.24, -0.2], [0.24, -0.2], [0.18, 0.2], [-0.18, 0.2]], taper: [1, 0.55] })),
      ...DEAD.map(([, path], i) => twig(`twig${i}`, path[path.length - 1], CRADLE_A[i] + 30, 0.9)),
      ...TORN.flatMap(([n, a, h, r]) => [torn(n, a, h, r), twig(`${n}Twig`, tornTop(a, h, r), a + 40, 0.6)]),
      ...roots(8, 3.7, 1.5, 'deadRoot', { color: '#111930', turn: 22, w: 0.17 }),
      { name: 'splinterA', op: 'box', size: [0.15, 1.2, 0.15], at: [-0.5, 1.0, -0.4], rot: [0, 0, 20], material: 'bark', color: '#111930' },
      { name: 'splinterB', op: 'box', size: [0.15, 1.5, 0.15], at: [0.6, 1.1, -0.6], rot: [0, 0, -15], material: 'bark', color: '#111930' },
      { name: 'grit0', op: 'box', size: [0.3, 0.15, 0.25], at: [2.4, 0.08, 0.9], material: 'bark', color: '#10131f' },
      { name: 'grit1', op: 'box', size: [0.25, 0.12, 0.2], at: [-2.5, 0.06, 1.1], material: 'bark', color: '#10131f' },
      { name: 'grit2', op: 'box', size: [0.28, 0.14, 0.22], at: [-1.8, 0.07, 2.3], rot: [0, 30, 0], material: 'bark', color: '#10131f' },
      { name: 'grit3', op: 'box', size: [0.22, 0.12, 0.2], at: [1.2, 0.06, 2.5], rot: [0, -20, 0], material: 'bark', color: '#10131f' }],
  },
  variants: { holdFast: shellParts('veilwood', 3.0, 8.0) },
};
