// Veilwood fountain (the base where heroes heal), from refs/locked/structures/vei-fountain.webp.
// A leaf-shaped pool with a rim of mossy stone blocks and a stone midrib, glowing lilies on the water,
// and an old trunk at the back where the lobes meet, whose three dark roots arch out over the pool and drip into it.
// More roots grip the ground at the sides. Units: 1 = about 40 sheet px. The pool is 9.5 long, about 6 tiles in the game (radius 3).
import { VEIL_PALETTE, MATS, shellParts } from './_common.js';

const fx = (v) => +v.toFixed(3);
// leaf outline (a teardrop) in (x, y) of the extrude shape; laid flat with rot [90, 0, 0] it lies in x, z
function leaf(len, half, n = 14) {
  const top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = -len / 2 + len * t;
    // a teardrop: a point at -x, a round end at +x
    const w = t < 0.62 ? half * Math.pow(t / 0.62, 0.8) : half * Math.sqrt(Math.max(0, 1 - ((t - 0.62) / 0.38) ** 2));
    top.push([fx(x), fx(w)]); if (i > 0 && i < n) bot.unshift([fx(x), fx(-w)]);
  }
  return [...top, ...bot];
}
// a root arching out from the top of the trunk and down over the pool
function arch(TRUNK, H, name, a, reach, drop) {
  const r = (a * Math.PI) / 180, c = Math.cos(r), s = -Math.sin(r);
  const pts = [[0, 3.6 * H], [0.5 * reach, 4.3 * H], [0.85 * reach, 3.9 * H], [reach, drop * H]];
  return { name, op: 'sweep', shape: [[-0.2, -0.17], [0.2, -0.17], [0.15, 0.17], [-0.15, 0.17]],
    path: pts.map(([d, y]) => [fx(TRUNK[0] + c * d), y, fx(TRUNK[2] + s * d)]), material: 'bark', color: '#10131f' };
}
function groundRoot(name, at, a, len) {
  const r = (a * Math.PI) / 180, c = Math.cos(r), s = -Math.sin(r);
  return { name, op: 'sweep', shape: [[-0.16, -0.13], [0.16, -0.13], [0.12, 0.13], [-0.12, 0.13]],
    path: [[at[0], 0.6, at[2]], [fx(at[0] + c * len * 0.5), 0.35, fx(at[2] + s * len * 0.5)], [fx(at[0] + c * len), 0.03, fx(at[2] + s * len)]], material: 'bark', color: '#10131f' };
}
const lily = (name, [x, , z]) => ({ name, op: 'cylinder', r: 0.3, h: 0.04, seg: 7, at: [x, 0.62, z], material: 'leaf', color: '#4f8a48', emissive: 0.5 });
const drip = (name, x, z, y0) => ({ name, op: 'box', size: [0.05, y0 - 0.6, 0.05], at: [x, fx((y0 + 0.6) / 2), z], material: 'water', color: '#5ff2e0', emissive: 1 });

const tip = (p) => p.path[p.path.length - 1];

// o: the fitted shape numbers (kept as a factory so the fit can vary them). L, W: leaf length and half
// width; T: trunk foot; H: arch height scale; R: arch reach scale.
export function make(o = {}) {
  const { L = 9.5, W = 4.3, T = [0.2, 0, -0.8], H = 1.5, R = 1, A = [180, -50, 15], B = -40, pitch = 26, yaw = -15 } = o;
  // B: the basin turned round y (degrees), against the trunk and roots
  const cb = Math.cos((B * Math.PI) / 180), sb = Math.sin((B * Math.PI) / 180);
  const turn = (pts) => pts.map(([x, y]) => [fx(x * cb - y * sb), fx(x * sb + y * cb)]);
  const at2 = (x, y, z) => [fx(x * cb + z * sb), y, fx(-x * sb + z * cb)];
  const TRUNK = T;
  const ARCHES = [arch(TRUNK, H, 'archA', A[0], 3.4 * R, 2.6), arch(TRUNK, H, 'archB', A[1], 2.6 * R, 2.4), arch(TRUNK, H, 'archC', A[2], 3.2 * R, 2.2)];
  return {
  id: 'fountain-veilwood',
  ref: {
    file: 'structures/vei-fountain.webp', bg: '#1e2139', px: 3, pitch, yaw,
    // the pool, its rim and roots; the large teal ground glow round it is the light, not mesh
    views: { threeQuarter: { rect: [325, 125, 355, 315],
      keep: [{ p: [[345, 372], [352, 350], [380, 290], [420, 265], [455, 252], [485, 270], [520, 280], [560, 262], [625, 262], [640, 330], [675, 385], [640, 425], [580, 430], [480, 440], [440, 428], [350, 415], [330, 385]] },
        { p: [[385, 190], [390, 150], [420, 135], [470, 130], [520, 128], [565, 138], [600, 160], [630, 175], [665, 205], [670, 290], [620, 290], [600, 240], [560, 230], [530, 290], [470, 290], [450, 270], [420, 270], [395, 200]] }] } },
  },
  kind: 'structure', displayHeight: 4.8, // 4.0 before the fountain playtest ("more obvious"): drawn 1.2 times larger
  screenHeight: null, // no game camera height target (none in BUILD_PLAN G2c)
  materials: MATS,
  palette: VEIL_PALETTE,
  parts: [
    { name: 'rim', op: 'extrude', shape: turn(leaf(L, W)), depth: 0.6, at: [0, 0.3, 0], rot: [90, 0, 0], material: 'stone', color: '#48464c',
      paint: { pattern: 'bricks', colors: ['#48464c', '#5d605c', '#406d48'], scale: 0.45, rowHeight: 0.3 } },
    { name: 'water', op: 'extrude', shape: turn(leaf(L - 0.9, W - 0.45)), depth: 0.04, at: [0, 0.6, 0], rot: [90, 0, 0], material: 'water', color: '#3d818c', emissive: 0.4 },
    { name: 'midrib', op: 'box', size: [L * 0.62, 0.22, 0.32], at: at2(-0.4, 0.68, 0.1), rot: [0, -8 - B, 0], material: 'stone', color: '#5d605c' },
    { name: 'trunk', op: 'lathe', seg: 7, profile: [[0.7, 0], [0.55, 0.8], [0.45, 2.4 * H], [0.5, 3.6 * H], [0, 3.8 * H]], at: TRUNK, material: 'bark', color: '#10131f',
      paint: { pattern: 'stripes', colors: ['#10131f', '#23304a'], scale: 0.2 } },
    { name: 'hollow', op: 'box', size: [0.5, 0.6, 0.1], at: [TRUNK[0], 0.75, TRUNK[2] + 0.58], material: 'bark', color: '#0b0e24' },
    ...ARCHES,
    ...ARCHES.map((p, i) => drip(`drip${i}`, tip(p)[0], tip(p)[2], tip(p)[1])),
    groundRoot('rootA', [3.0, 0, 0.1], -20, 1.8), groundRoot('rootB', [2.9, 0, -0.9], 40, 1.6),
    groundRoot('rootC', [-2.2, 0, 1.2], 200, 1.4), groundRoot('rootD', [0.6, 0, 2.0], -100, 1.5), groundRoot('rootE', [1.8, 0, 1.6], -70, 1.4),
    lily('lilyA', at2(-2.0, 0, 0.2)), lily('lilyB', at2(-0.9, 0, -0.8)), lily('lilyC', at2(0.3, 0, 0.9)), lily('lilyD', at2(1.3, 0, 0.4)),
  ],
  sockets: { water: { at: [0, 0.65, 0] }, trunk: { at: [TRUNK[0], 3.0, TRUNK[2]] } },
  lights: [
    { socket: 'water', color: '#5ff2e0', radius: 5, intensity: 0.8, steps: 3, pulse: 4, pulseDepth: 0.25 },
  ],
  emitters: [{ socket: 'water', fx: 'sporeSquare', rate: 1 }],
  // The fountain is not attacked in play; stages kept for the shared contract: a root breaks and stops
  // dripping, then the water dims and lilies wilt, then a dry cracked basin.
  stages: {
    66: [{ name: 'drip2', hide: true }, { name: 'archC', path: ARCHES[2].path.slice(0, 3) }],
    33: [{ name: 'drip2', hide: true }, { name: 'drip1', hide: true }, { name: 'archC', path: ARCHES[2].path.slice(0, 2).concat([[2.6, 3.4, -1.0]]) },
      { name: 'lilyA', hide: true }, { name: 'lilyC', hide: true }, { name: 'water', color: '#23304a', emissive: 0.1 }],
    0: [...['drip0', 'drip1', 'drip2', 'lilyA', 'lilyB', 'lilyC', 'lilyD', 'water', 'archB', 'archC'].map((name) => ({ name, hide: true })),
      { name: 'archA', path: ARCHES[0].path.slice(0, 2) },
      { name: 'rootFallen', op: 'cylinder', r: 0.18, h: 2.4, seg: 6, at: [-0.6, 0.75, -0.2], rot: [0, 25, 90], material: 'bark', color: '#10131f' }],
  },
  variants: { holdFast: shellParts('veilwood', 4.4, 6.6) },
};
}
export default make();
