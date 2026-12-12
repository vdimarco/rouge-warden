// Model recipes (ARCHITECTURE 4.1): data in, mesh out. Pure: runs in node.
// buildRecipe(recipe, { seed, lod, rig, rigs, recipes, stage, variant })
//   -> { mesh, parts, sockets, lights, emitters, bounds, displayHeight, displayScale, params }
// validateRecipe(recipe, { rig, rigs, recipes }) -> errors[]
// Part positions (`at`) are model space at the rest pose; each part is rigid on its bone, so the
// engine skins with bone matrices relative to that rest pose. The mesh stays in model units:
// multiply by displayScale (displayHeight / model height) to get tiles.
import { m4, hashSeed } from '../core/index.js';
import { MATERIALS } from '../light/ramps.js'; // pure file: keeps engine/mesh free of GPU modules
import * as B from './build.js';
import { lathe } from './lathe.js';
import { extrude, sweep } from './extrude.js';
import { meshSdf } from './sdf.js';
import { createVoxels, greedyMesh } from './voxel.js';
import { createNoise } from './noise.js';

export const OPS = ['box', 'roundBox', 'cylinder', 'cone', 'sphere', 'capsule', 'torus', 'wedge', 'lathe', 'extrude', 'sweep', 'sdf', 'voxels', 'ref'];
export const TRI_BUDGET = { hero: 6000, creep: 2000, monster: 6000, structure: 12000, boss: 12000, prop: 4000 };
const PATTERNS = ['bands', 'bricks', 'planks', 'noise', 'stripes'];

// ---------- helpers ----------
const lc = (c) => (typeof c === 'string' ? c.toLowerCase() : c);
function stable(v) {
  if (typeof v === 'function') return 'fn:' + v.toString();
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => k + ':' + stable(v[k])).join(',') + '}';
  return JSON.stringify(v);
}

// Joint names from a rig: names array, { joints: [{ name }] }, or a pose-table unit ({ rig: { joints } }).
export function rigJoints(rig) {
  if (!rig) return null;
  if (Array.isArray(rig)) return rig.map((j) => (typeof j === 'string' ? j : j.name));
  if (rig.rig) return rigJoints(rig.rig);
  if (rig.joints) return rig.joints.map((j) => (typeof j === 'string' ? j : j.name));
  return null;
}
function rigFor(recipe, opts) {
  if (opts.rig) return opts.rig;
  if (recipe.rig && opts.rigs) return opts.rigs[recipe.rig] || null;
  return null;
}

function materialId(recipe, key) {
  if (key == null) return MATERIALS[recipe.defaultMaterial || 'stone'];
  const name = (recipe.materials && recipe.materials[key]) || key;
  return MATERIALS[name];
}

// Stage and variant overrides: [{ name, ...fields }] merge into the part of that name;
// { hide: true } drops it; an override with an op and a new name adds a part.
function resolveParts(recipe, opts) {
  let parts = (recipe.parts || []).map((p) => ({ ...p }));
  const apply = (list) => {
    if (!Array.isArray(list)) return;
    for (const o of list) {
      const i = parts.findIndex((p) => p.name === o.name);
      if (i < 0) { if (o.op) parts.push({ ...o }); continue; }
      if (o.hide) parts.splice(i, 1); else parts[i] = { ...parts[i], ...o };
    }
  };
  if (opts.stage != null && recipe.stages) apply(recipe.stages[opts.stage]);
  if (opts.variant && recipe.variants) apply(recipe.variants[opts.variant]);
  // Mirror twins: 'legR:thighR' makes legR on bone thighR, mirrored across X.
  const out = [];
  for (const p of parts) {
    out.push(p);
    if (p.mirror) {
      const [name, bone] = String(p.mirror).split(':');
      out.push({ ...p, name: name || p.name + 'Mirror', bone: bone || p.bone, mirror: undefined, mirrored: true });
    }
  }
  return out;
}

const scaled = (v, lod, min = 3) => Math.max(min, Math.round(v / 2 ** lod));

// One part's geometry in part space (before at / rot / scale).
function geometry(p, ctx) {
  const lod = ctx.lod;
  switch (p.op) {
    case 'box': return B.box(...size3(p));
    case 'roundBox': { const s = size3(p); return B.roundBox(s[0], s[1], s[2], p.r ?? 0.05, Math.max(1, (p.seg ?? 2) - lod)); }
    case 'cylinder': {
      const seg = scaled(p.seg ?? 8, lod), prof = [[p.r, -p.h / 2], [p.r2 ?? p.r, p.h / 2]];
      return lathe(refineProfile(p, prof, lod), seg, { offset: p.offset || 0, split: splitFor(p, prof, seg, lod) });
    }
    case 'cone': {
      const seg = scaled(p.seg ?? 8, lod), prof = [[p.r, -p.h / 2], [0, p.h / 2]];
      return lathe(refineProfile(p, prof, lod), seg, { offset: p.offset || 0, split: splitFor(p, prof, seg, lod) });
    }
    case 'sphere': return B.sphere(p.r, Math.max(0, (p.level ?? 1) - lod));
    case 'capsule': return B.capsule(p.r, p.h, scaled(p.seg ?? 8, lod, 4));
    case 'torus': return B.torus(p.R, p.r, scaled(p.seg ?? 12, lod), scaled(p.seg2 ?? 6, lod));
    case 'wedge': return B.wedge(...size3(p));
    case 'lathe': {
      const seg = scaled(p.seg ?? 8, lod);
      return lathe(refineProfile(p, p.profile, lod), seg, { cap: p.cap !== false, twist: p.twist || 0, offset: p.offset || 0, split: splitFor(p, p.profile, seg, lod) });
    }
    case 'extrude': return extrude(p.shape, p.depth, { bevel: p.bevel || 0, steps: p.steps || 1 });
    case 'sweep': {
      const sc = Array.isArray(p.taper) ? (t) => p.taper[0] + (p.taper[1] - p.taper[0]) * t : null;
      const tw = p.twist ? (t) => p.twist * t : null;
      return sweep(p.shape, p.path, { scale: sc, twist: tw, cap: p.cap !== false });
    }
    case 'sdf': return meshSdf(p.node, p.bounds || null, (p.voxel ?? 0.05) * (1 + 0.6 * lod), { decimate: p.decimate || 0 });
    case 'voxels': {
      const L = p.layers, h = L.length, d = L[0].length, w = Math.max(...L.flat().map((r) => r.length)), v = createVoxels(w, h, d);
      for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < (L[y][z] || '').length; x++) {
        const ch = L[y][z][x];
        if (ch !== '.' && ch !== ' ' && p.keys[ch]) v.set(x, y, z, p.keys[ch], ctx.material);
      }
      const s = p.size ?? 0.1;
      return greedyMesh(v, { size: s, origin: [(-w * s) / 2, (-h * s) / 2, (-d * s) / 2] });
    }
    case 'ref': {
      const sub = ctx.recipes && ctx.recipes[p.recipe];
      if (!sub) throw new Error(`ref: recipe "${p.recipe}" not found`);
      return buildRecipe(sub, { seed: ctx.seed, lod, recipes: ctx.recipes }).mesh;
    }
    default: throw new Error(`unknown op "${p.op}" in part "${p.name}"`);
  }
}
// Lathe rows for paint: cut the profile at every band edge and at the pattern's row lines, so each
// quad lies inside one band or one brick row (straight lines between the given points keep the outline).
const MAX_ROWS = 40;
function refineProfile(p, prof, lod) {
  const cuts = [];
  for (const bd of p.bands || []) cuts.push(bd.y[0], bd.y[1]);
  const pt = p.paint, ys = prof.map((q) => q[1]), lo = Math.min(...ys), hi = Math.max(...ys);
  if (pt && lod < 2) {
    const sc = pt.scale || 0.2;
    const step = pt.pattern === 'bricks' ? pt.rowHeight || sc * 0.5 : pt.pattern === 'bands' ? sc : pt.pattern === 'noise' ? sc : 0;
    if (step > 0 && (hi - lo) / step <= MAX_ROWS) for (let y = Math.ceil(lo / step) * step; y < hi; y += step) cuts.push(+y.toFixed(6));
  }
  if (!cuts.length) return prof;
  const out = [prof[0]];
  for (let k = 1; k < prof.length; k++) {
    const [r0, y0] = prof[k - 1], [r1, y1] = prof[k], a = Math.min(y0, y1), b = Math.max(y0, y1);
    if (b - a > 1e-6) {
      const inside = [...new Set(cuts)].filter((y) => y > a + 1e-4 && y < b - 1e-4).sort((u, v) => (y1 > y0 ? u - v : v - u));
      for (const y of inside) { const t = (y - y0) / (y1 - y0); out.push([r0 + (r1 - r0) * t, y]); }
    }
    out.push(prof[k]);
  }
  return out;
}
// Columns per facet for patterns that run around the part (stripes, bricks, noise), at most 4.
function splitFor(p, prof, seg, lod) {
  const pt = p.paint;
  if (!pt || lod > 0 || !['stripes', 'bricks', 'noise'].includes(pt.pattern)) return 1;
  const rmax = Math.max(...prof.map((q) => q[0])), sc = pt.scale || 0.2;
  const arc = ((2 * Math.PI) / seg) * (pt.round && pt.pattern !== 'noise' ? pt.radius || 0.5 : rmax);
  return Math.max(1, Math.min(4, Math.round(arc / sc)));
}

// Shading: curved parts get smooth normals inside each part, so the 3 light bands follow the form
// (no facet patches). Creases sharper than the angle stay hard (caps, tier edges, box corners).
// `smooth: false` keeps flat facets; a number sets the crease angle in degrees.
const CURVED = new Set(['lathe', 'cylinder', 'cone', 'capsule', 'sphere', 'torus', 'sdf']);
export const SMOOTH_ANGLE = 50;
const smoothAngle = (p) => (p.smooth === false ? 0 : typeof p.smooth === 'number' ? p.smooth : p.smooth === true || CURVED.has(p.op) ? SMOOTH_ANGLE : 0);

function size3(p) { const s = p.size; return Array.isArray(s) ? s : [s ?? 1, s ?? 1, s ?? 1]; }

// Paint patterns, one color per face (crisp pixel clusters). Coordinates in part space.
function painter(p, ctx) {
  const pt = p.paint, cols = pt.colors || [p.color], sc = pt.scale || 0.2, noise = createNoise(ctx.seed + 17);
  const pick = (k) => cols[((k % cols.length) + cols.length) % cols.length];
  const around = (q) => Math.atan2(q[0], q[2]) * (pt.radius || 0.5); // arc length on a round part
  switch (pt.pattern) {
    case 'bands': return (q) => pick(Math.floor(q[1] / sc));
    case 'stripes': return (q, n) => pick(Math.floor((Math.abs(n[1]) > 0.9 ? q[0] : pt.round ? around(q) : q[0] + q[2]) / sc));
    case 'planks': return (q) => (B.hash3(Math.floor(q[0] / sc), 0, 0, ctx.seed) < (pt.odd ?? 0.3) ? pick(1) : pick(0));
    case 'noise': return (q) => (noise.fbm3(q[0] / sc, q[1] / sc, q[2] / sc, 2) > (pt.threshold ?? 0.2) ? pick(1) : pick(0));
    case 'bricks': return (q, n) => {
      const h = pt.rowHeight || sc * 0.5, row = Math.floor(q[1] / h);
      const u = (pt.round ? around(q) : Math.abs(n[0]) > Math.abs(n[2]) ? q[2] : q[0]) / sc + (row % 2 ? 0.5 : 0);
      const brick = Math.floor(u);
      return B.hash3(brick, row, 0, ctx.seed + 5) < (pt.odd ?? 0.25) ? pick(1) : pick(0);
    };
    default: throw new Error(`unknown paint pattern "${pt.pattern}"`);
  }
}

function partMatrix(p) {
  const d = Math.PI / 180, r = p.rot || [0, 0, 0];
  const m = m4.fromEuler(m4.create(), r[0] * d, r[1] * d, r[2] * d);
  const s = p.scale == null ? [1, 1, 1] : Array.isArray(p.scale) ? p.scale : [p.scale, p.scale, p.scale];
  m4.scale(m, m, s);
  const at = p.at || [0, 0, 0];
  m[12] = at[0]; m[13] = at[1]; m[14] = at[2];
  return m;
}

// ---------- build ----------
const CACHE = new Map();

export function buildRecipe(recipe, opts = {}) {
  const seed = opts.seed ?? 0, lod = opts.lod ?? 0, rig = rigFor(recipe, opts), joints = rigJoints(rig);
  const key = stable(recipe) + '|' + seed + '|' + lod + '|' + opts.stage + '|' + opts.variant + '|' + (joints ? joints.join(',') : '');
  const hit = CACHE.get(key);
  if (hit) return hit;
  const parts = resolveParts(recipe, opts), meshes = [], info = [];
  const boneIndex = (name) => (joints && name ? Math.max(0, joints.indexOf(name)) : 0);
  let first = 0;
  for (const p of parts) {
    const pseed = (seed ^ hashSeed(p.name || '') ^ (p.seed || 0)) >>> 0;
    const ctx = { seed: pseed, lod, recipes: opts.recipes, material: materialId(recipe, p.material) };
    let g = geometry(p, ctx);
    if ((p.op !== 'ref' && p.op !== 'voxels') || p.color) {
      B.setColor(g, p.color || '#ffffff', p.emissive ? Math.round(255 * (1 - p.emissive)) : 255);
      B.setMaterial(g, ctx.material ?? 0);
    }
    if (p.paint) g = B.paint(g, painter(p, ctx), { perFace: true });
    if (p.bands) {
      g = B.paint(g, (q) => {
        for (const bd of p.bands) if (q[1] >= bd.y[0] && q[1] <= bd.y[1]) return bd.color;
        return null;
      }, { perFace: true });
      for (const bd of p.bands) if (bd.material) markBand(g, bd, materialId(recipe, bd.material));
      if (p.bands.some((bd) => bd.emissive)) markBandEmissive(g, p.bands);
    }
    if (p.jitter) g = B.jitter(g, pseed, p.jitter);
    const sm = smoothAngle(p);
    if (sm) g = B.smoothNormals(g, sm);
    g = B.transform(g, partMatrix(p));
    if (p.mirrored) g = B.mirror(g, 'x');
    if (p.bones && p.op === 'sweep') softWeights(g, p, boneIndex);
    else B.setBone(g, boneIndex(p.bone));
    meshes.push(g);
    const count = g.indices.length;
    info.push({ name: p.name, op: p.op, bone: p.bone || null, boneIndex: boneIndex(p.bone), first, count, tris: count / 3, mirrored: !!p.mirrored });
    first += count;
  }
  const mesh = B.merge(meshes);
  const bb = B.bounds(mesh);
  const sockets = {};
  for (const [name, s] of Object.entries(recipe.sockets || {})) sockets[name] = { bone: s.bone || null, boneIndex: boneIndex(s.bone), at: (s.at || [0, 0, 0]).slice() };
  const place = (o) => { const s = o.socket && sockets[o.socket]; return { ...o, at: s ? s.at.slice() : (o.at || [0, 0, 0]).slice(), bone: s ? s.bone : o.bone || null, boneIndex: s ? s.boneIndex : boneIndex(o.bone) }; };
  const height = recipe.height ?? (rig && rig.proportions ? rig.proportions.height : null) ?? bb.size[1];
  const out = {
    id: recipe.id, mesh, parts: info, sockets,
    lights: (recipe.lights || []).map(place), emitters: (recipe.emitters || []).map(place),
    bounds: bb, height, displayHeight: recipe.displayHeight ?? height, displayScale: (recipe.displayHeight ?? height) / (height || 1),
    params: opts.variant && recipe.variants && recipe.variants.team && recipe.variants.team[opts.variant] ? recipe.variants.team[opts.variant] : {},
  };
  if (CACHE.size > 256) CACHE.clear();
  CACHE.set(key, out);
  return out;
}

// Bands may also set the material (e.g. brass hoops on clay) and glow.
// Same per-polygon centre test as the band colors (g is flat after paint).
function markBand(g, bd, mat) {
  const hit = B.polyMask(g, (q) => q[1] >= bd.y[0] && q[1] <= bd.y[1]);
  for (let t = 0; t < hit.length; t++) if (hit[t]) for (let k = 0; k < 3; k++) g.attrs[(t * 3 + k) * 4] = mat;
}
function markBandEmissive(g, bands) {
  for (const bd of bands) {
    if (!bd.emissive) continue;
    const hit = B.polyMask(g, (q) => q[1] >= bd.y[0] && q[1] <= bd.y[1]), a = Math.round(255 * (1 - bd.emissive));
    for (let t = 0; t < hit.length; t++) if (hit[t]) for (let k = 0; k < 3; k++) g.colors[(t * 3 + k) * 4 + 3] = a;
  }
}
// Soft strip: weight from the first path point (bone a) to the last (bone b).
function softWeights(g, p, boneIndex) {
  const a = boneIndex(p.bones[0]), b = boneIndex(p.bones[1]);
  const m = partMatrix(p), s = p.path[0], e = p.path[p.path.length - 1];
  const S = [m[0] * s[0] + m[4] * s[1] + m[8] * s[2] + m[12], m[1] * s[0] + m[5] * s[1] + m[9] * s[2] + m[13], m[2] * s[0] + m[6] * s[1] + m[10] * s[2] + m[14]];
  const E = [m[0] * e[0] + m[4] * e[1] + m[8] * e[2] + m[12], m[1] * e[0] + m[5] * e[1] + m[9] * e[2] + m[13], m[2] * e[0] + m[6] * e[1] + m[10] * e[2] + m[14]];
  const d = [E[0] - S[0], E[1] - S[1], E[2] - S[2]], dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
  for (let v = 0; v < g.positions.length / 3; v++) {
    const t = ((g.positions[v * 3] - S[0]) * d[0] + (g.positions[v * 3 + 1] - S[1]) * d[1] + (g.positions[v * 3 + 2] - S[2]) * d[2]) / dd;
    g.attrs[v * 4 + 1] = a; g.attrs[v * 4 + 2] = b; g.attrs[v * 4 + 3] = Math.round(Math.min(1, Math.max(0, t)) * 255);
  }
}

// ---------- validate ----------
export function validateRecipe(recipe, opts = {}) {
  const errors = [];
  if (!recipe || typeof recipe !== 'object') return ['recipe is not an object'];
  if (!recipe.id) errors.push('recipe has no id');
  const palette = new Set((recipe.palette || []).map(lc));
  if (!palette.size) errors.push('recipe has no palette');
  const rig = rigFor(recipe, opts), joints = rigJoints(rig);
  const checkColor = (c, where) => { if (typeof c !== 'string' || !palette.has(lc(c))) errors.push(`${where}: color ${c} is not in the recipe palette`); };
  const checkBone = (b, where) => { if (joints && b && !joints.includes(b)) errors.push(`${where}: bone "${b}" is not in rig ${recipe.rig || ''}`); };
  const checkMat = (m, where) => { if (m != null && materialId(recipe, m) === undefined) errors.push(`${where}: unknown material "${m}"`); };
  const all = [...(recipe.parts || [])];
  for (const key of Object.keys(recipe.stages || {})) for (const o of recipe.stages[key] || []) if (o.op) all.push(o);
  for (const v of Object.values(recipe.variants || {})) if (Array.isArray(v)) for (const o of v) { if (o.op) all.push(o); else if (o.color) checkColor(o.color, `variant part "${o.name}"`); }
  const names = new Set();
  for (const p of all) {
    const where = `part "${p.name || '?'}"`;
    if (!p.name) errors.push('a part has no name');
    else if (names.has(p.name)) errors.push(`${where}: name used twice`);
    names.add(p.name);
    if (!OPS.includes(p.op)) { errors.push(`${where}: unknown op "${p.op}"`); continue; }
    if (p.op === 'ref') { if (!opts.recipes || !opts.recipes[p.recipe]) errors.push(`${where}: ref recipe "${p.recipe}" not found`); }
    else if (p.op === 'voxels') { for (const c of Object.values(p.keys || {})) checkColor(c, where + ' voxel key'); }
    else checkColor(p.color, where);
    checkBone(p.bone, where);
    if (p.mirror) checkBone(String(p.mirror).split(':')[1], where + ' mirror');
    if (p.bones) for (const b of p.bones) checkBone(b, where + ' soft strip');
    checkMat(p.material, where);
    for (const bd of p.bands || []) { checkColor(bd.color, where + ' band'); checkMat(bd.material, where + ' band'); }
    if (p.paint) {
      if (!PATTERNS.includes(p.paint.pattern)) errors.push(`${where}: unknown paint pattern "${p.paint.pattern}"`);
      for (const c of p.paint.colors || []) checkColor(c, where + ' paint');
    }
  }
  for (const [n, s] of Object.entries(recipe.sockets || {})) checkBone(s.bone, `socket "${n}"`);
  for (const l of recipe.lights || []) if (l.socket && !(recipe.sockets || {})[l.socket]) errors.push(`light: socket "${l.socket}" not found`);
  if (!errors.length) {
    try {
      const r = buildRecipe(recipe, { ...opts, rig });
      const budget = TRI_BUDGET[recipe.kind];
      const t = r.mesh.indices.length / 3;
      if (budget && t > budget) errors.push(`${t} triangles, over the ${recipe.kind} budget of ${budget}`);
    } catch (e) { errors.push('build failed: ' + e.message); }
  }
  return errors;
}
