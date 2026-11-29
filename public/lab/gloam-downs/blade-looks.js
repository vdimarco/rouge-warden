// Gloam Downs: each blade's own look, on the lamplighter and on the ground, and each off-hand's look on the ground (gloam-downs-hub
// design.md "Blade looks"). A look is a list of plain shapes in the blade's frame: d along the blade from the hand, s across it toward
// the back edge, k through its thickness (play.js BLADE: the hand, u, w and n). raster() turns the shapes into dots at one spacing, so
// the page (as splats on the lamplighter's bones) and the bake (the hall's blade rack, as dabs) draw the same shapes.
//
// How it rides the figure: a separate prop set on the hand's bone, the way splat and voxel games swap a held prop (the prop's points are
// stored once, on their own, and drawn with the hand bone's transform), not a re-bake of the figure. The Lamp blade is the baked one,
// moved at load onto a 'blade' bone that follows the right arm (play.js pose), so the strike can stretch it; the other blades are dots
// made here at load on that bone, and the Twin knives' second knife rides the lantern arm. Parked dots are at density 0 and off the
// bones, as pool.js parks a slot. No DOM; only play.js's numbers.
import { BLADE } from './play.js';
// the figure is sculpted standing at REST, facing +z (games/gloam-downs/lib/common.mjs REST; the checks hold the two together)
export const REST = [0, 80, 0];

const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// the shared colours every place has (slots 32 to 47, games/gloam-downs/lib/common.mjs): steel, dark iron, the grip and the haft
export const SHARED = { fire: [0x3a0f0c, 0x8a2814, 0xd2551c, 0xff9a32, 0xffd77a, 0xfff4cc], wisp: [0x2a6e6a, 0x8cf0cc, 0xeefff6], cloak: [0x1c0e14, 0x461a1e, 0x7a2a24], iron: [0x24222e, 0x5a5868], lamp: [0xffbe4a, 0xfff0b4] };
// a material: the shared ramp steps it is drawn in ([ramp, step]); steel is mostly the pale iron with a dither of the dark
const MAT = { steel: [['iron', 1], ['iron', 1], ['iron', 1], ['iron', 1], ['iron', 0]], dark: [['iron', 0]], grip: [['cloak', 0]], haft: [['cloak', 1], ['cloak', 0]], clay: [['cloak', 2], ['cloak', 1]], glass: [['wisp', 0]], ember: [['fire', 2]] };
/* The tier on the edge, as the HUD marks it (gear.css: none, a gold rim, a double gold rim): the colour of the lit edge, and the parts
   of it that show. plain: the lamp's amber on the tip alone (the Lamp blade as it always was); bright: gold, down the whole cutting
   edge, the edge that faces out of a swing and to the follow camera; blazing: the palest flame, down the cutting edge, the back edge
   and a lit line down the middle of each flat, so it shows from any side. Shape as well as colour, so a tier reads on a grey screen
   too. The lines are thicker than the blade (r about 0.02 m against its 0.035 m), so each face shows them */
export const TIER_EDGE = {
  plain: { colour: SHARED.lamp[0], step: ['lamp', 0], slot: 46, parts: ['tip'] },
  bright: { colour: SHARED.fire[4], step: ['fire', 4], slot: 36, parts: ['tip', 'edge'] },
  blazing: { colour: SHARED.lamp[1], step: ['lamp', 1], slot: 47, parts: ['tip', 'edge', 'more'] }
};
export const EDGE_PARTS = ['tip', 'edge', 'more'];
const edgeOf = tier => TIER_EDGE[tier] || TIER_EDGE.plain;

/* ---------------- the shapes ----------------
   box: { c: [d, s, k], h: [half along, half across, half through] }; ell: the same, an ellipsoid; line: { a, b: [d, s, k], r }, dots
   along a segment of radius r. m: the material (MAT), or an edge part: 'tip', 'edge', 'more' (lit, in the tier's colour) */
const W = BLADE.wide, L = BLADE.len;
const ring = (d, r, n, rr, m, from = 0, to = 1) => Array.from({ length: n }, (_, i) => {
  const a0 = (from + (to - from) * (i / n)) * Math.PI * 2, a1 = (from + (to - from) * ((i + 1) / n)) * Math.PI * 2;
  return { t: 'line', a: [d, Math.cos(a0) * r, Math.sin(a0) * r], b: [d, Math.cos(a1) * r, Math.sin(a1) * r], r: rr, m };
});
// the lit line down the middle of each flat (blazing): two lines, one on each face, a little off the steel
const spine = (a, b, t, r = 0.012) => [-1, 1].map(sg => ({ t: 'line', a: [a, 0, sg * (t / 2 + 0.006)], b: [b, 0, sg * (t / 2 + 0.006)], r, m: 'more' }));
export const LOOKS = {
  // the Lamp blade: the baked cleaver (lib/common.mjs). Here only the edges that a better tier adds; the tip's edge is the baked rim
  lamp: {
    tip: BLADE.tip, baked: true, res: 0.02,
    shapes: [
      { t: 'line', a: [0.15, -W * 0.5 - 0.01, 0], b: [0.09 + L * 0.96, -W * 0.62 - 0.008, 0], r: 0.02, m: 'edge' },
      { t: 'line', a: [0.15, W * 0.5 + 0.01, 0], b: [0.52, W * 0.62 + 0.008, 0], r: 0.016, m: 'more' },
      ...spine(0.2, 0.09 + L * 0.9, BLADE.thick)
    ]
  },
  // the Hook blade: long and narrow, with a hook that turns back toward the cutting edge at the tip
  hook: {
    tip: 1.5, res: 0.026,
    shapes: [
      { t: 'box', c: [0.07, 0, 0], h: [0.022, 0.1, 0.03], m: 'dark' },
      { t: 'box', c: [0.7, 0, 0], h: [0.61, 0.062, 0.016], m: 'steel' },
      // the hook: big enough to read from behind and from the side, as thick as the guard
      { t: 'line', a: [1.28, -0.01, 0], b: [1.44, -0.1, 0], r: 0.046, m: 'steel' },
      { t: 'line', a: [1.44, -0.1, 0], b: [1.49, -0.25, 0], r: 0.044, m: 'steel' },
      { t: 'line', a: [1.49, -0.25, 0], b: [1.39, -0.38, 0], r: 0.04, m: 'steel' },
      { t: 'line', a: [1.39, -0.38, 0], b: [1.24, -0.4, 0], r: 0.036, m: 'steel' },
      { t: 'line', a: [0.95, 0.075, 0], b: [1.3, 0.075, 0], r: 0.018, m: 'tip' },
      { t: 'line', a: [0.14, -0.075, 0], b: [1.26, -0.075, 0], r: 0.02, m: 'edge' },
      { t: 'line', a: [1.38, -0.12, 0], b: [1.42, -0.25, 0], r: 0.018, m: 'edge' },
      { t: 'line', a: [1.42, -0.25, 0], b: [1.34, -0.33, 0], r: 0.018, m: 'edge' },
      { t: 'line', a: [0.14, 0.075, 0], b: [0.95, 0.075, 0], r: 0.016, m: 'more' },
      ...spine(0.16, 1.24, 0.032)
    ]
  },
  // the Twin knives: two short knives, one in each hand; the second rides the lantern arm (left)
  twin: {
    tip: 0.8, res: 0.024,
    shapes: [
      { t: 'box', c: [0.065, 0, 0], h: [0.016, 0.07, 0.024], m: 'dark' },
      { t: 'box', c: [0.37, 0, 0], h: [0.28, 0.046, 0.014], m: 'steel' },
      { t: 'ell', c: [0.68, 0.005, 0], h: [0.11, 0.04, 0.014], m: 'steel' },
      { t: 'line', a: [0.48, 0.055, 0], b: [0.74, 0.035, 0], r: 0.016, m: 'tip' },
      { t: 'line', a: [0.12, -0.055, 0], b: [0.74, -0.03, 0], r: 0.018, m: 'edge' },
      { t: 'line', a: [0.12, 0.055, 0], b: [0.48, 0.055, 0], r: 0.014, m: 'more' },
      ...spine(0.14, 0.7, 0.028, 0.01)
    ],
    // the left knife: the same shapes in the lantern hand, held point back along the forearm (a reverse grip), clear of the lantern
    left: true
  },
  // the Bell maul: a long haft and a heavy bell-shaped head, its lip the striking edge
  bell: {
    tip: 1.3, res: 0.03,
    shapes: [
      { t: 'line', a: [-0.06, 0, 0], b: [0.98, 0, 0], r: 0.03, m: 'haft' },
      { t: 'box', c: [0.08, 0, 0], h: [0.03, 0.05, 0.05], m: 'dark' },
      { t: 'box', c: [0.94, 0, 0], h: [0.03, 0.06, 0.06], m: 'dark' },
      { t: 'ell', c: [1.1, 0, 0], h: [0.16, 0.14, 0.14], m: 'steel' },
      { t: 'ell', c: [1.24, 0, 0], h: [0.05, 0.17, 0.17], m: 'steel' },
      ...ring(1.27, 0.168, 6, 0.02, 'tip', -0.12, 0.12),
      ...ring(1.27, 0.168, 14, 0.02, 'edge', 0.12, 0.88),
      ...ring(0.99, 0.11, 12, 0.016, 'more'),
      { t: 'ell', c: [1.29, 0, 0], h: [0.012, 0.09, 0.09], m: 'more' }
    ]
  }
};
export const LOOK_IDS = Object.keys(LOOKS);
// the left hand (the lantern hand) in the figure's rest frame from the feet, and the left knife's frame there
export const LEFT = (() => {
  const hand = [0.42, 0.58, 0.2], u = nrm([0.3, 0.3, -0.9]), w0 = nrm(crs(u, [0, 1, 0])), n = crs(w0, u);
  return { hand, u, w: w0, n };
})();
export const RIGHT = { hand: BLADE.hand, u: BLADE.u, w: BLADE.w, n: BLADE.n };

/* ---------------- off-hands on the ground ----------------
   In a frame on the ground: x across, y up, z ahead, the origin on the floor. 'tip' is the lit rim in the tier's colour */
const disc = (y, r, n, rr, m, tilt = 0) => Array.from({ length: n }, (_, i) => {
  const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
  const p = a => [Math.cos(a) * r, y + Math.sin(a) * r * Math.sin(tilt), Math.sin(a) * r * Math.cos(tilt)];
  return { t: 'line', a: p(a0), b: p(a1), r: rr, m };
});
export const OFF_LOOKS = {
  buckler: { res: 0.026, shapes: [{ t: 'ell', c: [0, 0.2, 0], h: [0.2, 0.2, 0.035], m: 'steel' }, { t: 'ell', c: [0, 0.2, 0.03], h: [0.06, 0.06, 0.03], m: 'dark' }, ...disc(0.2, 0.2, 14, 0.014, 'tip', Math.PI / 2)] },
  cuff: { res: 0.024, shapes: [...disc(0.05, 0.13, 12, 0.035, 'steel'), ...disc(0.09, 0.13, 12, 0.012, 'tip')] },
  sling: { res: 0.024, shapes: [{ t: 'line', a: [-0.3, 0.02, -0.1], b: [0, 0.03, 0.05], r: 0.014, m: 'haft' }, { t: 'line', a: [0, 0.03, 0.05], b: [0.3, 0.02, -0.08], r: 0.014, m: 'haft' }, { t: 'ell', c: [0, 0.06, 0.06], h: [0.07, 0.06, 0.07], m: 'dark' }, { t: 'line', a: [-0.04, 0.12, 0.06], b: [0.04, 0.12, 0.06], r: 0.012, m: 'tip' }] },
  pot: { res: 0.026, shapes: [{ t: 'ell', c: [0, 0.15, 0], h: [0.15, 0.15, 0.15], m: 'clay' }, { t: 'box', c: [0, 0.32, 0], h: [0.06, 0.04, 0.06], m: 'dark' }, { t: 'ell', c: [0, 0.38, 0], h: [0.03, 0.04, 0.03], m: 'ember' }, ...disc(0.3, 0.07, 8, 0.012, 'tip')] },
  chain: { res: 0.02, shapes: [...[0, 1, 2, 3, 4, 5].flatMap(i => disc(0.03, 0.05, 6, 0.014, i % 2 ? 'dark' : 'steel', 0).map(p => ({ ...p, a: [p.a[0] + (i - 2.5) * 0.09, p.a[1], p.a[2]], b: [p.b[0] + (i - 2.5) * 0.09, p.b[1], p.b[2]] }))), { t: 'line', a: [0.3, 0.05, 0], b: [0.36, 0.05, 0], r: 0.016, m: 'tip' }] },
  shade: { res: 0.024, shapes: [{ t: 'box', c: [0, 0.12, 0], h: [0.09, 0.12, 0.09], m: 'dark' }, { t: 'ell', c: [0, 0.27, 0], h: [0.12, 0.05, 0.12], m: 'dark' }, { t: 'ell', c: [0, 0.12, 0.08], h: [0.06, 0.07, 0.02], m: 'glass' }, ...disc(0.27, 0.12, 10, 0.012, 'tip')] }
};

/* ---------------- dots ----------------
   raster(shapes, res): each shape's dots in its own coordinates [d, s, k] (or [x, y, z] for an off-hand): a box or an ellipsoid as a
   shell one spacing deep on a grid, a line as dots along it. -> [{ p, m, size }] */
const sdBox = (q, h) => { const a = [Math.abs(q[0]) - h[0], Math.abs(q[1]) - h[1], Math.abs(q[2]) - h[2]]; return Math.min(Math.max(a[0], a[1], a[2]), 0) + Math.hypot(Math.max(a[0], 0), Math.max(a[1], 0), Math.max(a[2], 0)); };
const sdEll = (q, h) => { const k0 = Math.hypot(q[0] / h[0], q[1] / h[1], q[2] / h[2]); return (k0 - 1) * Math.min(h[0], h[1], h[2]); };
export function raster(shapes, res) {
  const out = [], solid = shapes.filter(s => s.t !== 'line');
  const sd = p => Math.min(...solid.map(s => (s.t === 'box' ? sdBox : sdEll)([p[0] - s.c[0], p[1] - s.c[1], p[2] - s.c[2]], s.h)));
  for (const s of solid) {
    // a side thinner than the spacing is one layer of dots, at its middle
    const n = s.h.map(h => (2 * h < res ? 0 : Math.max(1, Math.round((2 * h) / res))));
    for (let i = 0; i <= n[0]; i++) for (let j = 0; j <= n[1]; j++) for (let k = 0; k <= n[2]; k++) {
      const at = (c, x, m) => (m ? s.c[c] - s.h[c] + (2 * s.h[c] * x) / m : s.c[c]), p = [at(0, i, n[0]), at(1, j, n[1]), at(2, k, n[2])];
      const own = (s.t === 'box' ? sdBox : sdEll)([p[0] - s.c[0], p[1] - s.c[1], p[2] - s.c[2]], s.h);
      // in this shape, near its surface, and not inside another shape: each dot once, on the union's skin
      if (own > res * 0.05 || (own < -res * 0.75 && n.every(m => m > 0)) || sd(p) < own - 1e-9) continue;
      out.push({ p, m: s.m, size: res * 0.8 });
    }
  }
  for (const s of shapes) {
    if (s.t !== 'line') continue;
    const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]), n = Math.max(1, Math.ceil(len / (Math.min(res, s.r * 2) * 0.8)));
    for (let i = 0; i <= n; i++) { const f = i / n; out.push({ p: [0, 1, 2].map(c => s.a[c] + (s.b[c] - s.a[c]) * f), m: s.m, size: Math.max(s.r, res * 0.4) }); }
  }
  return out;
}
// a dot in the blade's frame to the figure's rest frame (from the feet at REST), in the right hand or the left
export const inHand = (q, F = RIGHT) => [0, 1, 2].map(c => REST[c] + F.hand[c] + F.u[c] * q[0] + F.w[c] * q[1] + F.n[c] * q[2]);
// the dots of a look in the rest frame: [{ p, m, size, hand: 'R' | 'L' }]
export function lookDots(id, res) {
  const L0 = LOOKS[id];
  const dots = raster(L0.shapes, res ?? L0.res);
  const out = dots.map(d => ({ ...d, p: inHand(d.p), hand: 'R' }));
  if (L0.left) out.push(...dots.map(d => ({ ...d, p: inHand(d.p, LEFT), hand: 'L' })));
  return out;
}
// the material's colour at a dot (steel is mostly the pale iron with a dither of the dark), and an edge's colour by the tier
const hashOf = p => { const x = Math.sin(p[0] * 127.1 + p[1] * 311.7 + p[2] * 74.7) * 43758.5453; return x - Math.floor(x); };
export function stepOf(m, p, tier = 'plain') {
  if (EDGE_PARTS.includes(m)) return edgeOf(tier).step;
  const r = MAT[m] || MAT.steel;
  return r[Math.floor(hashOf(p) * r.length) % r.length];
}
export const colourOf = (m, p, tier = 'plain') => { const [ramp, k] = stepOf(m, p, tier); return SHARED[ramp][k]; };
export const shownPart = (m, tier) => !EDGE_PARTS.includes(m) || edgeOf(tier).parts.includes(m);

/* ---------------- in the page ----------------
   makeLooks(world, meta, o): appends the looks' dots after the place's splats (call it after life.js and before pool.js), adds the
   bones 'blade' and one a ground slot to meta.bones, and returns:
   - hold(item, rows): the held blade { id, tier } shows (null: the Lamp blade, plain); only a change writes rows
   - lay(list, rows): the gear lying in the place, [{ kind: 'blade' | 'offhand', id, tier, x, y, z }]: each in a slot of its look, stuck
     in the ground (a blade, tip down) or lying on it (an off-hand); -> the items that found no slot (the fight draws those as glows)
   - pose(bones): writes the ground slots' bones (the 'blade' bone is play.js pose's)
   - ranges(): the splat ranges that ride the bones now (the held look's and the lying slots'); pool.js and main.js put them on
   - fade(all, rows): the figure's fade leaves the held look out too when it leaves out the whole figure
   - view(): for the checks */
export const GROUND = { blade: 2, offhand: 2, tilt: 0.3, bury: 0.24, res: 1.8 };
const pack = c => ((c >> 16) & 255) + ((c >> 8) & 255) * 256 + (c & 255) * 65536;
const KIND = 12, EM = 32;
export function makeLooks(world, meta, o = {}) {
  const bones = meta.bones, names = bones.names, pivots = bones.pivots;
  const iR = names.indexOf('armR'), iL = names.indexOf('armL');
  const rest = [REST[0] + BLADE.hand[0], REST[1] + BLADE.hand[1], REST[2] + BLADE.hand[2]];
  const iBlade = names.length;
  names.push('blade'); pivots.push(rest.slice());
  // the ground slots: one bone each
  const groundSlots = [];
  for (const id of LOOK_IDS) for (let k = 0; k < GROUND.blade; k++) groundSlots.push({ kind: 'blade', id });
  for (const id of Object.keys(OFF_LOOKS)) for (let k = 0; k < GROUND.offhand; k++) groundSlots.push({ kind: 'offhand', id });
  for (const g of groundSlots) { g.bone = names.length; names.push(`ground:${g.kind}:${g.id}`); pivots.push([0, 0, 0]); }
  // the baked Lamp blade: the guard, the blade and its rim (iron or lamp colours on the right arm, past the grip), onto the blade bone
  const D0 = world.data, base = BLADE.hand, u = BLADE.u, baked = [], rim = [];
  const ironLamp = new Set([...SHARED.iron, ...SHARED.lamp].map(pack));
  for (let i = bones.first; i < bones.end; i++) {
    const q = i * 16;
    if (D0[q + 12] !== iR || !ironLamp.has(D0[q + 7])) continue;
    const d = dot([D0[q] - REST[0] - base[0], D0[q + 1] - REST[1] - base[1], D0[q + 2] - REST[2] - base[2]], u);
    if (d <= 0.03) continue;
    D0[q + 12] = iBlade;
    baked.push({ i, dens: D0[q + 3] });
    if (D0[q + 7] === pack(SHARED.lamp[0])) rim.push(i);
  }
  // the dots: each look's block (the held one), then each ground slot's
  const blocks = [];
  let count = world.count;
  const add = dots => {
    const first = count;
    count += dots.length;
    return { first, end: count, dots };
  };
  const held = {};
  for (const id of LOOK_IDS) held[id] = add(lookDots(id).map(d => ({ ...d, bone: d.hand === 'L' ? iL : iBlade })));
  for (const g of groundSlots) {
    let dots;
    if (g.kind === 'blade') {
      const L0 = LOOKS[g.id], res = L0.res * GROUND.res, r = raster(L0.shapes, res);
      // the Twin knives lie as two knives side by side
      dots = r.map(d => ({ ...d, p: inHand(d.p) }));
      if (L0.left) dots.push(...r.map(d => ({ ...d, p: inHand([d.p[0] - 0.06, d.p[1] + 0.2, d.p[2] + 0.02]) })));
      // and the Lamp blade, baked on the figure, lies here in dots of the same shape: its guard, its blade and its rim
      if (g.id === 'lamp') dots.push(...raster(LAMP_SHAPES, res).map(d => ({ ...d, p: inHand(d.p) })));
    } else dots = raster(OFF_LOOKS[g.id].shapes, OFF_LOOKS[g.id].res * GROUND.res).map(d => ({ ...d, p: d.p.slice() }));
    Object.assign(g, add(dots.map(d => ({ ...d, bone: g.bone }))));
    g.item = null;
    blocks.push(g);
  }
  // write the rows: parked (density 0), boned, their own colours
  const data = new Float32Array(count * 16);
  data.set(D0.subarray(0, world.count * 16));
  const writeBlock = (b, tier) => {
    b.dots.forEach((d, j) => {
      const q = (b.first + j) * 16, s2 = d.size * d.size, edge = EDGE_PARTS.includes(d.m);
      data[q] = d.p[0]; data[q + 1] = d.p[1]; data[q + 2] = d.p[2]; data[q + 3] = 0;
      data[q + 4] = s2; data[q + 5] = 0; data[q + 6] = 0; data[q + 7] = pack(colourOf(d.m, d.p, tier));
      data[q + 8] = s2; data[q + 9] = 0; data[q + 10] = s2; data[q + 11] = KIND + (edge ? EM : 0);
      data[q + 12] = d.bone; data[q + 13] = 0; data[q + 14] = 0; data[q + 15] = 0;
    });
  };
  for (const id of LOOK_IDS) writeBlock(held[id], 'plain');
  for (const g of blocks) writeBlock(g, 'plain');
  world.data = data;
  world.count = count;
  if (world.anim) {
    const nb = new Float32Array(12 * names.length);
    nb.set(world.anim.bones.subarray(0, Math.min(world.anim.bones.length, nb.length)));
    world.anim.bones = nb;
  }
  const rowsOf = (first, end, set) => { for (let r = first >> 9; r <= (end - 1) >> 9; r++) set?.add(r); };
  // a block shown (each dot's density, by its edge part and the tier) or parked
  // (the pool copies the data into a bigger array after this: every write reads world.data as it is then)
  const show = (b, on, tier, set) => {
    const data = world.data;
    b.dots.forEach((d, j) => {
      const q = (b.first + j) * 16;
      data[q + 3] = on && shownPart(d.m, tier) ? 3 : 0;
      if (EDGE_PARTS.includes(d.m)) data[q + 7] = pack(colourOf(d.m, d.p, tier));
    });
    rowsOf(b.first, b.end, set);
  };
  let holding = null, holdTier = null, faded = false;
  const api = {
    blade: iBlade, held, ground: blocks, bakedCount: baked.length,
    hold(item, set) {
      const id = item && LOOKS[item.id] ? item.id : 'lamp', tier = TIER_EDGE[item?.tier] ? item.tier : 'plain';
      if (id === holding && tier === holdTier) return false;
      if (holding) show(held[holding], false, holdTier, set);
      holding = id; holdTier = tier;
      // the baked Lamp blade: shown only while it is held, its rim in the tier's colour
      for (const b of baked) world.data[b.i * 16 + 3] = id === 'lamp' && !faded ? b.dens : 0;
      for (const i of rim) world.data[i * 16 + 7] = pack(edgeOf(tier).colour);
      rowsOf(bones.first, bones.end, set);
      show(held[id], !faded, tier, set);
      bones.look = { id, tip: LOOKS[id].tip, tier };
      o.onBoned?.();
      return true;
    },
    lay(list, set) {
      const left = [], want = new Map();
      for (const it of list || []) {
        const free = blocks.find(g => g.kind === it.kind && g.id === it.id && !want.has(g));
        if (!free) { left.push(it); continue; }
        want.set(free, it);
      }
      let changed = false;
      for (const g of blocks) {
        const it = want.get(g) || null, was = g.item;
        const same = it && was && it.x === was.x && it.y === was.y && it.z === was.z && it.tier === was.tier;
        if (same || (!it && !was)) { if (it) g.item = it; continue; }
        changed = true;
        g.item = it;
        show(g, !!it, it?.tier || 'plain', set);
      }
      if (changed) o.onBoned?.();
      return left;
    },
    pose(out) {
      for (const g of blocks) {
        const ob = 12 * g.bone;
        if (!g.item) { out.fill(0, ob, ob + 9); out[ob + 9] = 0; out[ob + 10] = -500; out[ob + 11] = 0; continue; }
        const it = g.item, yaw = it.yaw ?? ((it.x * 1.7 + it.z * 2.3) % (Math.PI * 2));
        let A, t;
        if (g.kind === 'blade') {
          // stuck in the ground tip down, leaning GROUND.tilt off upright, its flat across the way it leans
          const tl = GROUND.tilt, D = [Math.sin(tl) * Math.sin(yaw), -Math.cos(tl), Math.sin(tl) * Math.cos(yaw)], E = [Math.cos(yaw), 0, -Math.sin(yaw)], N = crs(E, D);
          const n = BLADE.n, w = BLADE.w;
          A = [0, 1, 2].flatMap(r => [0, 1, 2].map(c => D[r] * u[c] + E[r] * w[c] + N[r] * n[c]));
          const tip = LOOKS[g.id].tip, P = [it.x - D[0] * (tip - GROUND.bury), it.y - D[1] * (tip - GROUND.bury), it.z - D[2] * (tip - GROUND.bury)];
          const ah = [0, 1, 2].map(r => A[r * 3] * rest[0] + A[r * 3 + 1] * rest[1] + A[r * 3 + 2] * rest[2]);
          t = [P[0] - ah[0], P[1] - ah[1], P[2] - ah[2]];
        } else {
          const c = Math.cos(yaw), s = Math.sin(yaw);
          A = [c, 0, s, 0, 1, 0, -s, 0, c];
          t = [it.x, it.y, it.z];
        }
        for (let k = 0; k < 9; k++) out[ob + k] = A[k];
        out[ob + 9] = t[0]; out[ob + 10] = t[1]; out[ob + 11] = t[2];
      }
    },
    // the gear lying in its own look now: [{ kind, id, tier, colour, x, y, z }] (the fight lays its glow round it)
    lying: () => blocks.filter(g => g.item).map(g => ({ kind: g.kind, id: g.id, tier: g.item.tier || 'plain', colour: g.item.colour, x: g.item.x, y: g.item.y, z: g.item.z })),
    ranges() {
      const r = [];
      if (holding && held[holding].end > held[holding].first) r.push([held[holding].first, held[holding].end]);
      for (const g of blocks) if (g.item) r.push([g.first, g.end]);
      return r;
    },
    fade(all, set) {
      if (all === faded || !holding) { faded = all; return; }
      faded = all;
      const id = holding, tier = holdTier;
      holding = null;
      api.hold({ id, tier }, set);
    },
    view: () => ({ holding, tier: holdTier, baked: baked.length, rim: rim.length, held: Object.fromEntries(LOOK_IDS.map(id => [id, held[id].end - held[id].first])), lying: blocks.filter(g => g.item).map(g => ({ kind: g.kind, id: g.id, tier: g.item.tier })), count: count - (blocks[0]?.first ?? count) })
  };
  return api;
}
// the Lamp blade's own shapes, as lib/common.mjs sculpts it (for its look on the ground and on the hall's rack)
export const LAMP_SHAPES = [
  { t: 'box', c: [0.07, 0, 0], h: [0.035, 0.13, 0.04], m: 'dark' },
  { t: 'box', c: [0.09 + L / 2, 0, 0], h: [L / 2, W / 2, BLADE.thick / 2], m: 'steel' },
  { t: 'box', c: [0.09 + L * 0.72, 0, 0], h: [L * 0.24, W * 0.62, BLADE.thick / 2], m: 'steel' },
  { t: 'line', a: [0.09 + L * 0.5, W * 0.62 + 0.006, 0], b: [0.09 + L * 0.95, W * 0.62 + 0.006, 0], r: 0.012, m: 'tip' },
  ...LOOKS.lamp.shapes
];
// a look's shapes as the rack and the ground show them (the Lamp blade's with its baked body)
export const shapesOf = id => (id === 'lamp' ? LAMP_SHAPES : LOOKS[id].shapes);
