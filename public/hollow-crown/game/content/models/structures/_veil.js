// Veilwood building parts (package G2c): the living tree towers, their crystal pods, roots and stone
// base. Pure data helpers; each returns a list of recipe parts. Units are model units (1 = about 40 sheet px).
const deg = (a) => (a * Math.PI) / 180;
const fx = (v) => +v.toFixed(3);

// Flat stone ring the trees stand on.
export function stoneBase(r = 1.3, h = 0.35, name = 'base') {
  return { name, op: 'lathe', seg: 8, profile: [[r, 0], [r, h * 0.8], [r * 0.9, h], [0, h]], material: 'stone', color: '#48464c',
    paint: { pattern: 'noise', colors: ['#48464c', '#352f41', '#5d605c'], scale: 0.35 }, smooth: false };
}

// n roots from the trunk foot out over the base and down to the ground, a little twisted.
export function roots(n, reach, top = 1.0, prefix = 'root', o = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (360 / n) * i + (o.turn || 0), k = 0.85 + 0.3 * ((i * 37) % 5) / 4;
    const path = [[0.25, top, 0], [0.55 * reach * k, top * 0.55, 0.12], [0.85 * reach * k, top * 0.2, -0.1], [reach * k, 0.03, 0.05]];
    const w = o.w || 0.13;
    out.push({ name: `${prefix}${i}`, op: 'sweep', shape: [[-w, -w * 0.85], [w, -w * 0.85], [w * 0.77, w * 0.85], [-w * 0.77, w * 0.85]],
      path: path.map(([x, y, z]) => [fx(x), fx(y), fx(z)]), rot: [0, a, 0], material: 'bark', color: o.color || '#2a1d1c' });
  }
  return out;
}

// A branch: a sweep from the trunk at height y, out at angle a (degrees round y) to length len, rising by up.
export function branch(name, y, a, len, up, w = 0.1) {
  const c = Math.cos(deg(a)), s = -Math.sin(deg(a));
  const path = [[0, y, 0], [0.45 * len * c, y + up * 0.55, 0.45 * len * s], [len * c, y + up, len * s]].map((p) => p.map(fx));
  return { name, op: 'sweep', shape: [[-w, -w], [w, -w], [w * 0.7, w], [-w * 0.7, w]], path, material: 'bark', color: '#2a1d1c' };
}

// Leaf clumps: a ring of dark spheres round a centre, two layers, with a top clump. A fixed pattern, so
// the shape is the same every build.
export function canopy(prefix, c, r, n = 7, s = 0.75) {
  const out = [];
  const tone = ['#20342a', '#232e43', '#2f5a3a'];
  for (let i = 0; i < n; i++) {
    const a = deg((360 / n) * i + 15), k = i % 2 ? 1 : 0.8;
    out.push({ name: `${prefix}${i}`, op: 'sphere', r: fx(s * (0.85 + 0.3 * (i % 3) / 2)), seg: 7,
      at: [fx(c[0] + Math.cos(a) * r * k), fx(c[1] + (i % 2 ? 0.3 : -0.25)), fx(c[2] + Math.sin(a) * r * k)], material: 'leaf', color: tone[i % 3] });
  }
  out.push({ name: `${prefix}Top`, op: 'sphere', r: fx(s * 1.15), seg: 8, at: [c[0], fx(c[1] + 0.55), c[2]], material: 'leaf', color: '#20342a' });
  return out;
}

// A hanging teal crystal pod (hexagonal, pointed at both ends) on a short cord. at: the pod centre.
export function pod(name, at, h = 1.1, r = 0.36) {
  return [
    { name, op: 'lathe', seg: 6, profile: [[0, -h / 2], [r, -h * 0.25], [r, h * 0.25], [0, h / 2]], at, material: 'crystal', color: '#5ff2e0', emissive: 0.9,
      paint: { pattern: 'stripes', colors: ['#5ff2e0', '#5ff2e0', '#3d818c'], scale: 0.18 } },
    { name: `${name}Cord`, op: 'box', size: [0.05, 0.5, 0.05], at: [at[0], fx(at[1] + h / 2 + 0.25), at[2]], material: 'bark', color: '#2a1d1c' },
  ];
}

// A thin glowing vein up the trunk (Keep, Spire, Gate).
export function vein(name, a, y0, y1, r0, r1) {
  const c = Math.cos(deg(a)), s = -Math.sin(deg(a)), path = [];
  for (let k = 0; k <= 4; k++) {
    const t = k / 4, r = r0 + (r1 - r0) * t + 0.03, w = 0.25 * Math.sin(t * Math.PI * 2);
    path.push([fx(r * c - w * s), fx(y0 + (y1 - y0) * t), fx(r * s + w * c)]);
  }
  return { name, op: 'sweep', shape: [[-0.04, -0.04], [0.04, -0.04], [0.04, 0.04], [-0.04, 0.04]], path, material: 'crystal', color: '#5ff2e0', emissive: 1 };
}

// A curling branch of the twisted Veilwood tree (refs/locked/structures/props-trees.webp, right tree):
// a sweep from `from` through `via` into a flat spiral round centre c (x, y; in the plane z = c[2]).
// r: the spiral's start radius, a0: its start angle in degrees, dir: 1 = counter-clockwise, -1 = clockwise,
// turns: how far it winds. The spiral shrinks to (1 - shrink) of r, and the branch tapers to taper[1].
export function curl(name, from, via, c, r, a0, dir = 1, turns = 1.1, w = 0.09, taper = [1, 0.45], shrink = 0.5) {
  const path = [from, via];
  const n = Math.max(5, Math.round(turns * 9));
  for (let k = 0; k <= n; k++) {
    const t = k / n, a = deg(a0 + dir * 360 * turns * t), rr = r * (1 - shrink * t);
    path.push([c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr, c[2]]);
  }
  return { name, op: 'sweep', shape: [[-w, -w], [w, -w], [w * 0.7, w], [-w * 0.7, w]], path: path.map((p) => p.map(fx)), taper, material: 'bark', color: '#2a1d1c' };
}
