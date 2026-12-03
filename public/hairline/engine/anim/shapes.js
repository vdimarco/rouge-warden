// Shape DSL: rig parts and a pose to ShapeRecord[] (API.md section 2.2). Pure code: runs in node.
// Records go straight to renderer.drawShape. Bodies are drawn live. No sprites.
//
// Mapping notes:
//   capsule  w = length with both caps, h = thickness (renderer rule).
//   ellipse  circle if round, else a rounded box with full round ends.
//   sdfunion the items are drawn one by one (the renderer has no smooth union).
//   spikes   one triangle poly per spike.
//   3d parts are projected to the screen (x right, y up, depth z). Use buildSolid for the real 3d view.
//
// Speed rule (audit E6): everything that does not depend on the pose is made once per rig and biome
// in prepare(). That covers colour ramps, masks, bevels, per-bone lists and spike fans. A frame only
// does the bone math and makes one plain object per record. Ramp arrays are shared and frozen, so a
// caller must not edit them.
//
// Pooled calls (round 6): buildShapes(rig, pose, origin, opts, out) and buildLights(..., out) fill the
// array `out` and make nothing new once the pool has grown: the records, their point lists and their
// emissive objects are kept on `out.pool` and used again by the next call with the same array.
// Without `out` both work as before and return a new array of new records.

import { lerp, clamp } from './math.js';
import { mulberry32 } from '../core/rng.js';
import { buildTQ, lightsTQ } from './tq.js';
import { poolOf, blankRecord, blankLight } from './pool.js';

export { poolOf } from './pool.js';

const FLASH_HEX = '#ffffff';
const DEG = Math.PI / 180;
const HEX = /^#[0-9a-f]{6}$/i;
const ZERO = Object.freeze([0, 0, 0]);

// How a paramScale value turns into a size factor. Params not listed scale by their value.
const ONE = () => 1;
const SAME = (v) => v;
const SCALE_OF = {
  latch: (v) => 0.75 + 0.75 * v,
  flare: ONE,
  tailLen: ONE,
  gain: ONE,
  strike: ONE,
  squash: ONE,
};

// ---------------------------------------------------------------------------------------------
// Prepared data, made once per rig and biome.

const PREP = new WeakMap();      // rig -> Map(biome or '' -> Prepared)
const PALS = new WeakMap();      // rig -> Map(biome -> merged palette)

// Palette of a rig for a biome. A rig can carry `variants: { B1: { slot: hex } }` for biomes where its
// base colours are not in the palette (the hot carrier flies in B1 and in the B3 boss arena).
export function paletteOf(rig, biome) {
  const v = biome && rig.variants && rig.variants[biome];
  if (!v) return rig.palette;
  let m = PALS.get(rig);
  if (!m) PALS.set(rig, m = new Map());
  let p = m.get(biome);
  if (!p) m.set(biome, p = Object.freeze(Object.assign({}, rig.palette, v)));
  return p;
}

export function partActive(part, pose, opts) {
  if (!part.when) return true;
  if (opts && opts.states && opts.states.includes(part.when)) return true;
  return (pose.params[part.when] || 0) > 0.5;
}

// The colour ramp of a part, as the renderer takes it. Built once in prepare().
function makeLook(rig, part, pal, flash) {
  const hex = (s) => {
    const h = pal[s] || (HEX.test(s) ? s : null);
    if (!h) throw new Error('rig ' + rig.id + ': part ' + part.id + ' uses unknown colour ' + s);
    return h.toLowerCase();
  };
  const outline = part.outline || 'inherit';
  const mask = outline === 'none' ? 'none' : 'outline';
  const shift = part.mat.shift;
  if (flash) return Object.freeze({ palette: FLASH_HEX, ramp: null, mask, step: shift ? 128 : undefined });
  let list = part.mat.ramp.map(hex);
  const prependSlot = outline === 'none' ? null : outline === 'inherit' ? (rig.outlinePrepend ? 'OUT' : null) : outline;
  if (prependSlot) {
    const o = hex(prependSlot);
    if (list.length === 1) list = [o, list[0], list[0], list[0]]; else list = [o, ...list];
  }
  let palette = null, ramp = null;
  if (list.length === 1) palette = list[0];
  else {
    if (list.length === 2) list = [list[0], list[0], list[1], list[1]];
    ramp = Object.freeze(list.slice(0, 6));
  }
  return Object.freeze({ palette, ramp, mask, step: shift ? clamp(128 + shift * 36, 0, 255) : undefined });
}

// A capsule that is drawn once per bone points along each bone's rest `dir`.
// The capsule a->b is the pattern. It is turned about the bone pivot by the angle between its own
// axis and the bone dir.
function turnToDir(prim, bone) {
  if (!bone.dir || !prim.a || !prim.b) return prim;
  const base = Math.atan2(prim.b[1] - prim.a[1], prim.b[0] - prim.a[0]);
  const t = Math.atan2(bone.dir[1], bone.dir[0]) - base;
  if (Math.abs(t) < 1e-9) return prim;
  const c = Math.cos(t), s = Math.sin(t);
  const rot = (p) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
  return Object.assign({}, prim, { a: rot(prim.a), b: rot(prim.b) });
}

// Bones whose id matches a pattern with one `*` (for example "ray*"). No regex.
function bonesLike(rig, pattern) {
  const star = pattern.indexOf('*');
  const head = star < 0 ? pattern : pattern.slice(0, star), tail = star < 0 ? '' : pattern.slice(star + 1);
  return rig.bones.filter((b) => (star < 0 ? b.id === pattern : b.id.length >= head.length + tail.length && b.id.startsWith(head) && b.id.endsWith(tail)));
}

// The fan of a spikes primitive: angle and length factor per spike. The seed fixes it.
function spikeFan(prim) {
  const rnd = mulberry32(prim.seed ?? 1);
  const cos = new Float64Array(prim.n), sin = new Float64Array(prim.n), lf = new Float64Array(prim.n);
  for (let i = 0; i < prim.n; i++) {
    const a = (i / prim.n) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
    lf[i] = 0.85 + rnd() * 0.3;
    cos[i] = Math.cos(a); sin[i] = Math.sin(a);
  }
  return { cos, sin, lf };
}

function prepare(rig, biome) {
  let m = PREP.get(rig);
  if (!m) PREP.set(rig, m = new Map());
  const key = biome || '';
  let P = m.get(key);
  if (P) return P;
  const pal = paletteOf(rig, biome);
  const parts = rig.parts.map((part) => {
    const prim = part.prim;
    const e = part.emissive;
    const dynK = !!e && (e.kLatch !== undefined || part.paramScale === 'gain');
    const color = e ? pal[e.slot].toLowerCase() : null;
    const L = e && e.light;
    return {
      part, prim, id: part.id, bone: part.bone, at: part.at || null, z: part.z || 0, zb: part.zb || 0,
      look: makeLook(rig, part, pal, false), flash: makeLook(rig, part, pal, true),
      normalMode: part.bevel ? part.bevel.mode : 'sdf',
      bevel: part.bevel && part.bevel.px !== undefined ? part.bevel.px : 1,
      bevelSolid: part.bevel || Object.freeze({ mode: 'sdf', px: 1 }),
      scaleOf: part.paramScale ? (SCALE_OF[part.paramScale] || SAME) : null, scaleParam: part.paramScale || null,
      when: part.when || null,
      emis: e ? { color, k: e.k ?? 1, kLatch: e.kLatch, gain: part.paramScale === 'gain', dyn: dynK, fixed: dynK ? null : Object.freeze({ color, k: e.k ?? 1 }) } : null,
      light: L ? { color: pal[L.color].toLowerCase(), radius: L.radius, k: L.k ?? 0.5, shadow: !!L.shadow, id: rig.id + '.' + part.id, latch: part.paramScale === 'latch' } : null,
      chain: rig.chainOfPart.get(part.id) || null,
      perBone: prim.perBone ? bonesLike(rig, prim.perBone).map((b) => ({ id: b.id, prim: turnToDir(prim, b) })) : null,
      repeat: prim.t === 'sdfunion' && prim.repeatBones ? prim.repeatBones : null,
      fan: prim.t === 'spikes' ? spikeFan(prim) : null,
      masks: null,
    };
  });
  for (const p of parts) p.masks = p.look.mask === 'outline' ? Object.freeze(['outline', 'occluder']) : null;
  P = { parts, pal };
  m.set(key, P);
  return P;
}

// Resolve the colour ramp of a part to what the renderer takes. Kept for tools. It reads the prepared data.
export function partLook(rig, part, opts = {}) {
  const P = prepare(rig, opts.biome);
  const pp = P.parts[rig.parts.indexOf(part)] || null;
  const L = pp ? (opts.flash ? pp.flash : pp.look) : makeLook(rig, part, P.pal, !!opts.flash);
  const out = { mask: L.mask };
  if (L.palette) out.palette = L.palette; else out.ramp = L.ramp;
  if (L.step !== undefined && !opts.flash) out.step = L.step;
  return out;
}

// ---------------------------------------------------------------------------------------------
// The draw state of one buildShapes call. One object, reused, so a frame makes no helper objects.

const S = {
  rig: null, pose: null, out: null, pool: null, n: 0, emisDyn: false, emisCol: null, emisK: 0, view: 'side', is3: false,
  ox: 0, oy: 0, f: 1, sqx: 1, sqy: 1, lean: 0.33, cph: 1, sph: 0, cyaw: 1, syaw: 0,
  zBase: 100, flashOn: false, occ: false, npt: 0,
  pp: null, look: null, sc: 1, emis: null, mask: 'none',
};
// Scratch vectors. Each helper says which ones it writes.
const A3 = [0, 0, 0], B3 = [0, 0, 0], C3 = [0, 0, 0], W3 = [0, 0, 0];

// Point in a bone frame to the rig frame. Writes `o`.
function tw(o, wb, px, py, pz) {
  if (S.is3) {
    const m = wb.m;
    o[0] = wb.x + m[0] * px + m[1] * py + m[2] * pz;
    o[1] = wb.y + m[3] * px + m[4] * py + m[5] * pz;
    o[2] = wb.z + m[6] * px + m[7] * py + m[8] * pz;
    return o;
  }
  const c = Math.cos(wb.rot * DEG), s = Math.sin(wb.rot * DEG);
  o[0] = wb.x + c * px - s * py; o[1] = wb.y + s * px + c * py; o[2] = (wb.z || 0) + pz;
  return o;
}

// Rig point to screen [X, Y, depth]. Writes `o`. `o` may be the same array as the input.
function toScreen(o, x, y, z) {
  if (S.view === 'side') { o[0] = S.ox + S.f * x * S.sqx; o[1] = S.oy - y * S.sqy; o[2] = 0; } else if (S.view === 'top') {
    o[0] = S.ox + x * S.cph - y * S.sph; o[1] = S.oy + x * S.sph + y * S.cph - z * S.lean; o[2] = z;
  } else { o[0] = S.ox + x * S.cyaw + z * S.syaw; o[1] = S.oy - y; o[2] = z * S.cyaw - x * S.syaw; }
  return o;
}
// Rig direction (dx,dy) to a screen vector. Writes `o`.
function dirScreen(o, dx, dy) {
  if (S.view === 'side') { o[0] = S.f * dx * S.sqx; o[1] = 0 - dy * S.sqy; } else if (S.view === 'top') {
    o[0] = dx * S.cph - dy * S.sph; o[1] = dx * S.sph + dy * S.cph;
  } else { o[0] = dx * S.cyaw; o[1] = 0 - dy; }
  return o;
}

function setSpace(rig, pose, origin, opts) {
  const p = pose.params;
  S.rig = rig; S.pose = pose; S.view = rig.view; S.is3 = rig.view === '3d';
  S.f = opts.facing ?? pose.facing ?? (S.view === 'side' ? 1 : 0);
  S.sqx = (p.squashX ?? 1) * (opts.squash ? opts.squash.x : 1);
  S.sqy = (p.squashY ?? 1) * (opts.squash ? opts.squash.y : 1);
  S.lean = p.leanPx ?? 0.33;
  S.ox = origin.x; S.oy = origin.y;
  const ph = S.view === 'top' ? S.f * Math.PI / 4 : 0;
  S.cph = Math.cos(ph); S.sph = Math.sin(ph);
  // 3d rigs can be turned about the y axis. yaw 0 shows the back (the model faces -z), 180 the face.
  const yaw = S.is3 ? (opts.yaw || 0) * DEG : 0;
  S.cyaw = Math.cos(yaw); S.syaw = Math.sin(yaw);
}

function nextRecord() {
  const pool = S.pool, i = S.n++;
  let o = pool[i];
  if (!o) pool[i] = o = blankRecord();
  S.out[i] = o;
  return o;
}
const PT = [];                     // the points of the poly being built
const SPK = [0, 0, 0, 0, 0, 0];    // one spike triangle

function pushPooled(type, x, y, w, h, r, rot, pts, depth, zOff) {
  const pp = S.pp, L = S.look;
  const o = nextRecord();
  o.type = type; o.x = x; o.y = y;
  o.w = undefined; o.h = undefined; o.r = undefined; o.rot = undefined; o.pts = undefined;
  if (type === 'poly') {
    const n = S.npt;
    let own = o.ptsOwn;
    if (!own || own.length !== n) own = o.ptsOwn = new Array(n);   // a part keeps its point count, so this runs once
    for (let i = 0; i < n; i++) own[i] = pts[i];
    o.pts = own;
  } else {
    o.w = w;
    if (type !== 'circle') o.h = h;
    if (type === 'rbox') o.r = r;
    if (rot !== undefined && (type === 'rbox' || type === 'capsule')) o.rot = rot;
  }
  if (L.palette) { o.palette = L.palette; o.ramp = undefined; } else { o.ramp = L.ramp; o.palette = undefined; }
  o.step = L.step;
  o.normalMode = pp.normalMode; o.bevel = pp.bevel; o.id = pp.id;
  if (S.emisDyn) {
    const e = o.emisOwn || (o.emisOwn = { color: '', k: 0 });
    e.color = S.emisCol; e.k = S.emisK; o.emissive = e;
  } else o.emissive = S.emis || undefined;
  o.mask = S.mask;
  o.z = S.is3 ? S.zBase + Math.round(depth * 2) + pp.zb : S.zBase + pp.z + zOff;
  o.height = undefined; o.material = undefined; o.flip = undefined;
}

// One record. The field set is fixed. `pts` is only on a poly.
function push(type, x, y, w, h, r, rot, pts, depth, zOff) {
  if (S.pool) { pushPooled(type, x, y, w, h, r, rot, pts, depth, zOff); return; }
  const pp = S.pp, L = S.look;
  const o = { type, x, y };
  if (type === 'poly') o.pts = pts.slice(0, S.npt);
  else {
    o.w = w;
    if (type !== 'circle') o.h = h;
    if (type === 'rbox') o.r = r;
    if (rot !== undefined && (type === 'rbox' || type === 'capsule')) o.rot = rot;
  }
  if (L.palette) o.palette = L.palette; else o.ramp = L.ramp;
  if (L.step !== undefined) o.step = L.step;
  o.normalMode = pp.normalMode; o.bevel = pp.bevel; o.id = pp.id;
  if (S.emis) o.emissive = S.emis;
  o.mask = S.mask;
  o.z = S.is3 ? S.zBase + Math.round(depth * 2) + pp.zb : S.zBase + pp.z + zOff;
  S.out.push(o);
}

function emissiveK(e, pose) {
  let k = e.k;
  if (e.kLatch !== undefined) k = lerp(k, e.kLatch, pose.params.latch ?? 0);
  if (e.gain) k *= 0.2 + 0.8 * (pose.params.gain ?? 0);
  return k;
}
function emissiveNow(pp, pose) {
  const e = pp.emis;
  if (!e) return null;
  if (!e.dyn) return e.fixed;
  return { color: e.color, k: emissiveK(e, pose) };
}

// out (optional, round 6): an array to fill. Its records are reused by the next call with the same array
// (see the note at the top). Use the records before that next call. Returns out, or a new array.
export function buildShapes(rig, pose, origin, opts = {}, out = null) {
  const P = prepare(rig, opts.biome);
  if (rig.src.draw === 'tq') return buildTQ(P, rig, pose, origin, opts, out);   // the plan view hero: one pose per facing (tq.js)
  setSpace(rig, pose, origin, opts);
  S.zBase = opts.zBase ?? 100;
  S.flashOn = !!opts.flash; S.occ = !!opts.occluder;
  S.pool = out ? poolOf(out) : null; S.n = 0;
  out = S.out = out || [];
  const parts = P.parts;
  for (let pi = 0; pi < parts.length; pi++) {
    const pp = parts[pi];
    if (pp.when && !partActive(pp.part, pose, opts)) continue;
    S.pp = pp;
    S.look = S.flashOn ? pp.flash : pp.look;
    S.emisDyn = false;
    if (S.flashOn || !pp.emis) S.emis = null;
    else if (!S.pool || !pp.emis.dyn) S.emis = emissiveNow(pp, pose);
    else { S.emis = null; S.emisDyn = true; S.emisCol = pp.emis.color; S.emisK = emissiveK(pp.emis, pose); }
    S.sc = pp.scaleOf ? pp.scaleOf(pose.params[pp.scaleParam] ?? 1) : 1;
    S.mask = S.occ && pp.masks ? pp.masks : S.look.mask;
    const wb = pose.bones[pp.bone];
    if (pp.perBone) {
      for (let k = 0; k < pp.perBone.length; k++) { const pb = pp.perBone[k]; drawPrim(pb.prim, pose.bones[pb.id], pp.at, pb.id); }
    } else if (pp.repeat) {
      for (let k = 0; k < pp.repeat.length; k++) drawPrim(pp.prim, pose.bones[pp.repeat[k]], pp.at, pp.repeat[k]);
    } else if (pp.chain && pp.chain.kind === 'verlet' && pose.chains[pp.chain.id]) {
      drawChainPart(pp.chain, pose.chains[pp.chain.id], wb);
    } else {
      drawPrim(pp.prim, wb, pp.at, null);
    }
  }
  if (S.pool) out.length = S.n;
  S.out = null; S.pool = null; S.rig = null; S.pose = null; S.pp = null;
  return out;
}

function drawPrim(prim, wb, at, boneId) {
  const sc = S.sc;
  const ax = at ? at[0] : 0, ay = at ? at[1] : 0, az = at ? (at[2] || 0) : 0;
  switch (prim.t) {
    case 'capsule': case 'capsule3': {
      const r = (prim.r ?? 1) * sc;
      const a = prim.a || ZERO, b = prim.b || ZERO;
      const a0 = a[0] + ax, a1 = a[1] + ay, a2 = (a[2] || 0) + az;
      let b0 = b[0] + ax, b1 = b[1] + ay, b2 = (b[2] || 0) + az;
      if (prim.bLenStrike !== undefined) {
        const k = S.pose.params.strike ?? 0;
        const dx = b0 - a0, dy = b1 - a1, l = Math.hypot(dx, dy) || 1;
        const nl = lerp(l, prim.bLenStrike - Math.hypot(a0, a1) + l, k);
        b0 = a0 + dx / l * nl; b1 = a1 + dy / l * nl; b2 = 0;
      }
      segment(wb, a0, a1, a2, b0, b1, b2, r);
      break;
    }
    case 'rbox':
      boxAt(wb, ax, ay, az, prim.size[0] * sc, prim.size[1] * sc, prim.r ?? 0);
      break;
    case 'ellipse': {
      const rx = prim.r[0] * sc, ry = prim.r[1] * sc;
      const round = Math.abs(rx - ry) < 1e-6;
      const n = prim.copies ? prim.copies.length : 1;
      for (let i = 0; i < n; i++) {
        const off = prim.copies ? prim.copies[i] : ZERO;
        if (round) circleAt(wb, off[0] + ax, off[1] + ay, az, rx * 2);
        else boxAt(wb, off[0] + ax, off[1] + ay, az, rx * 2, ry * 2, Math.min(rx, ry));
      }
      break;
    }
    case 'ring': {
      tw(W3, wb, ax, ay, az); toScreen(A3, W3[0], W3[1], W3[2]);
      push('ring', A3[0], A3[1], prim.r * 2 * sc, prim.w * sc, 0, 0, null, A3[2], 0);
      break;
    }
    case 'poly':
      polyAt(wb, ax, ay, az, prim.pts);
      break;
    case 'spikes': {
      const fan = S.pp.fan;
      const len = lerp(prim.len, prim.lenFlare ?? prim.len, S.pose.params.flare ?? 0);
      const r0 = prim.r0, hw = prim.w / 2;
      for (let i = 0; i < prim.n; i++) {
        const c = fan.cos[i], s = fan.sin[i], l = len * fan.lf[i];
        // Triangle: base on the circle, tip out.
        SPK[0] = r0 * c - hw * s; SPK[1] = r0 * s + hw * c; SPK[2] = r0 * c + hw * s; SPK[3] = r0 * s - hw * c; SPK[4] = (r0 + l) * c; SPK[5] = (r0 + l) * s;
        polyAt(wb, ax, ay, az, SPK);
      }
      break;
    }
    case 'sdfunion':
      for (let k = 0; k < prim.items.length; k++) {
        const it = prim.items[k];
        if (it.at) { IT[0] = it.at[0] + ax; IT[1] = it.at[1] + ay; IT[2] = (it.at[2] || 0) + az; drawPrim(it, wb, IT, boneId); } else drawPrim(it, wb, at, boneId);
      }
      break;
    case 'box3':
      if (prim.copies) for (let k = 0; k < prim.copies.length; k++) { const cp = prim.copies[k]; box3(wb, ax + cp[0], ay + cp[1], az + (cp[2] || 0), prim.size, prim.r ?? 0); }
      else box3(wb, ax, ay, az, prim.size, prim.r ?? 0);
      break;
    case 'cyl': {
      const r = prim.r * sc;
      // Seen from the side: a box 2r wide and h tall, along the bone y axis.
      boxAt(wb, ax, ay, az, r * 2, prim.h, Math.min(r, 2));
      break;
    }
    case 'sphere':
      circleAt(wb, ax, ay, az, prim.r * 2 * sc);
      break;
    case 'torus': {
      tw(W3, wb, ax, ay, az); toScreen(A3, W3[0], W3[1], W3[2]);
      push('ring', A3[0], A3[1], prim.R * 2 * sc, Math.max(1, prim.r * 2), 0, 0, null, A3[2], 0);
      break;
    }
    case 'trail': {
      // Without a chain: a straight tail along the bone axis.
      const n = prim.n;
      for (let i = 0; i < n; i++) circleAt(wb, ax, ay, az + i * 2, lerp(prim.r0, prim.r1, i / Math.max(1, n - 1)) * 2);
      break;
    }
    default:
      throw new Error('shapes: unknown primitive ' + prim.t + ' in part ' + S.pp.id + (boneId ? ' (' + boneId + ')' : ''));
  }
}
// Scratch for the offset of an sdfunion item. drawPrim reads `at` before it draws, so reuse is safe.
const IT = [0, 0, 0];

function segment(wb, a0, a1, a2, b0, b1, b2, r) {
  tw(W3, wb, a0, a1, a2); toScreen(A3, W3[0], W3[1], W3[2]);
  tw(W3, wb, b0, b1, b2); toScreen(B3, W3[0], W3[1], W3[2]);
  const dx = B3[0] - A3[0], dy = B3[1] - A3[1];
  const len = Math.hypot(dx, dy);
  const mx = (A3[0] + B3[0]) / 2, my = (A3[1] + B3[1]) / 2, md = (A3[2] + B3[2]) / 2;
  const t = Math.max(0.5, r * 2 * (S.view === 'side' ? Math.min(S.sqx, 1.5) : 1));
  if (len < 1e-6) push('circle', mx, my, t, 0, 0, 0, null, md, 0);
  else push('capsule', mx, my, len + t, t, 0, Math.atan2(dy, dx), null, md, 0);
}

function circleAt(wb, cx, cy, cz, d) {
  tw(W3, wb, cx, cy, cz); toScreen(A3, W3[0], W3[1], W3[2]);
  const k = S.view === 'side' ? (S.sqx + S.sqy) / 2 : 1;
  push('circle', A3[0], A3[1], d * k, 0, 0, 0, null, A3[2], 0);
}

// Screen angle of the bone x axis (clockwise on screen, radians). Uses C3.
function boneAngle(wb) {
  // The bone x axis in the rig plane, then to the screen.
  let dx, dy;
  if (S.is3) { dx = wb.m[0]; dy = wb.m[3]; } else { dx = Math.cos(wb.rot * DEG); dy = Math.sin(wb.rot * DEG); }
  dirScreen(C3, dx, dy);
  return Math.atan2(C3[1], C3[0]);
}

// w is along the bone x axis, h along the bone y axis.
function boxAt(wb, cx, cy, cz, w, h, r) {
  tw(W3, wb, cx, cy, cz); toScreen(A3, W3[0], W3[1], W3[2]);
  const a = boneAngle(wb);
  let sw = w, sh = h;
  if (S.view === 'side') {
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    sw = w * Math.hypot(c * S.sqx, s * S.sqy); sh = h * Math.hypot(s * S.sqx, c * S.sqy);
  }
  push('rbox', A3[0], A3[1], sw, sh, r, a, null, A3[2], 0);
}

function polyAt(wb, cx, cy, cz, pts) {
  tw(W3, wb, cx, cy, cz); toScreen(A3, W3[0], W3[1], W3[2]);
  // The bone axes in the rig plane.
  let x0, x1, y0, y1;
  if (S.is3) { x0 = wb.m[0]; x1 = wb.m[3]; y0 = wb.m[1]; y1 = wb.m[4]; } else {
    const c = Math.cos(wb.rot * DEG), s = Math.sin(wb.rot * DEG);
    x0 = c; x1 = s; y0 = -s; y1 = c;
  }
  const n = pts.length;
  while (PT.length < n) PT.push(0);
  for (let i = 0; i < n; i += 2) {
    // Local point to a rig vector using the bone axes, then to a screen vector.
    dirScreen(C3, x0 * pts[i] + y0 * pts[i + 1], x1 * pts[i] + y1 * pts[i + 1]);
    PT[i] = C3[0]; PT[i + 1] = C3[1];
  }
  S.npt = n;
  push('poly', A3[0], A3[1], 0, 0, 0, 0, PT, A3[2], 0);
}

// 3d box projected to the screen. Uses the bounding box of the turned box.
function box3(wb, cx, cy, cz, size, r) {
  tw(W3, wb, cx, cy, cz); toScreen(A3, W3[0], W3[1], W3[2]);
  const m = wb.m;
  const hx = size[0] / 2, hy = size[1] / 2, hz = size[2] / 2;
  // Row 0 of yaw * m gives the screen x extent.
  const r0 = S.cyaw * m[0] + S.syaw * m[6], r1 = S.cyaw * m[1] + S.syaw * m[7], r2 = S.cyaw * m[2] + S.syaw * m[8];
  const w = 2 * (Math.abs(r0) * hx + Math.abs(r1) * hy + Math.abs(r2) * hz);
  const h = 2 * (Math.abs(m[3]) * hx + Math.abs(m[4]) * hy + Math.abs(m[5]) * hz);
  push('rbox', A3[0], A3[1], w, h, Math.min(r, 2), undefined, null, A3[2], 0);
}

// A part driven by a Verlet chain: capsules along the points, the rest at the last point.
function drawChainPart(chain, pts, wb) {
  const prim = S.pp.prim;
  const z = wb.z || 0;
  if (prim.t === 'capsule' || prim.t === 'capsule3') {
    const len = Math.hypot((prim.b[0] - prim.a[0]), (prim.b[1] - prim.a[1]));
    const m = Math.max(1, Math.min(pts.length - 1, Math.round(len / chain.stick)));
    const t = Math.max(0.5, (prim.r ?? 0.5) * 2);
    for (let i = 0; i < m; i++) {
      toScreen(A3, pts[i].x, pts[i].y, z); toScreen(B3, pts[i + 1].x, pts[i + 1].y, z);
      const dx = B3[0] - A3[0], dy = B3[1] - A3[1], l = Math.hypot(dx, dy);
      push('capsule', (A3[0] + B3[0]) / 2, (A3[1] + B3[1]) / 2, l + t, t, 0, Math.atan2(dy, dx), null, A3[2], 0);
    }
  } else if (prim.t === 'trail') {
    const shown = Math.max(1, Math.ceil(pts.length * (S.pose.params.tailLen ?? 1)));
    for (let i = 0; i < shown; i++) {
      const k = i / Math.max(1, pts.length - 1);
      toScreen(A3, pts[i].x, pts[i].y, z);
      push('circle', A3[0], A3[1], lerp(prim.r0, prim.r1, k) * 2, 0, 0, 0, null, A3[2] - i * 0.01, 0);
    }
  } else {
    // Tip parts sit on the last point.
    const e = pts[pts.length - 1];
    toScreen(A3, e.x, e.y, z);
    const r = prim.r ? (Array.isArray(prim.r) ? prim.r[0] : prim.r) : 1;
    const round = prim.t === 'ellipse' || prim.t === 'sphere';
    push('circle', A3[0], A3[1], round ? r * 2 : 2, 0, 0, 0, null, A3[2], 0);
  }
}

// Lights from emissive parts that carry a `light` block. Light format is API.md section 3.
// out (optional, round 6): an array to fill; its light objects are reused by the next call with the same array.
export function buildLights(rig, pose, origin, opts = {}, out = null) {
  const P = prepare(rig, opts.biome);
  if (rig.src.draw === 'tq') return lightsTQ(P, rig, pose, origin, opts, out);
  setSpace(rig, pose, origin, opts);
  const pool = out ? poolOf(out) : null;
  let n = 0;
  if (!out) out = [];
  for (let pi = 0; pi < P.parts.length; pi++) {
    const pp = P.parts[pi];
    const L = pp.light;
    if (!L || (pp.when && !partActive(pp.part, pose, opts))) continue;
    const wb = pose.bones[pp.bone];
    const at = pp.at || ZERO;
    tw(W3, wb, at[0], at[1], at[2] || 0);
    const chain = pp.chain;
    if (chain && chain.kind === 'verlet' && pose.chains[chain.id]) {
      const pts = pose.chains[chain.id], e = pts[pts.length - 1];
      W3[0] = e.x; W3[1] = e.y; W3[2] = wb.z || 0;
    }
    toScreen(A3, W3[0], W3[1], W3[2]);
    let k = L.k;
    if (L.latch) k *= pose.params.latch ?? 0;
    if (!pool) { out.push({ x: A3[0], y: A3[1], z: S.view === 'side' ? 0 : A3[2], color: L.color, radius: L.radius, intensity: k, shadow: L.shadow, kind: 'point', id: L.id }); continue; }
    const o = pool[n] || (pool[n] = blankLight());
    o.x = A3[0]; o.y = A3[1]; o.z = S.view === 'side' ? 0 : A3[2]; o.color = L.color; o.radius = L.radius; o.intensity = k; o.shadow = L.shadow; o.kind = 'point'; o.id = L.id;
    out[n++] = o;
  }
  if (pool) out.length = n;
  S.rig = null; S.pose = null;
  return out;
}

// Real 3d output for the solid view: primitives in world space (x right, y up, z toward viewer).
// { kind, id, center:[x,y,z], m:[9] turn, size|r|h|R, ramp, emissive, outline }
export function buildSolid(rig, pose, origin, opts = {}) {
  if (rig.view !== '3d') throw new Error('buildSolid needs a 3d rig');
  const P = prepare(rig, opts.biome);
  S.is3 = true; S.view = '3d';
  const out = [];
  const ox = origin.x || 0, oy = origin.y || 0, oz = origin.z || 0;
  for (const pp of P.parts) {
    if (pp.when && !partActive(pp.part, pose, opts)) continue;
    const look = opts.flash ? pp.flash : pp.look;
    const ramp = look.ramp || [look.palette];
    const emis = emissiveNow(pp, pose);
    const sc = pp.scaleOf ? pp.scaleOf(pose.params[pp.scaleParam] ?? 1) : 1;
    const prim = pp.prim;
    const pa = pp.at || ZERO;
    const one = (wbb, it, ia) => {
      const b0 = (ia ? ia[0] : 0) + pa[0], b1 = (ia ? ia[1] : 0) + pa[1], b2 = (ia ? (ia[2] || 0) : 0) + (pa[2] || 0);
      const n = it.copies ? it.copies.length : 1;
      for (let i = 0; i < n; i++) {
        const cp = it.copies ? it.copies[i] : ZERO;
        tw(W3, wbb, b0 + cp[0], b1 + cp[1], b2 + (cp[2] || 0));
        const rec = { id: pp.id, ramp, mask: look.mask, bevel: pp.bevelSolid, emissive: emis, m: wbb.m, kind: it.t, center: [ox + W3[0], oy + W3[1], oz + W3[2]] };
        if (it.t === 'box3') rec.size = [it.size[0] * sc, it.size[1] * sc, it.size[2] * sc];
        else if (it.t === 'cyl') { rec.r = it.r * sc; rec.h = it.h; } else if (it.t === 'sphere') rec.r = it.r * sc;
        else if (it.t === 'torus') { rec.R = it.R * sc; rec.r = it.r; } else if (it.t === 'capsule3') {
          tw(W3, wbb, it.a[0] + pa[0], it.a[1] + pa[1], (it.a[2] || 0) + (pa[2] || 0));
          rec.a = [ox + W3[0], oy + W3[1], oz + W3[2]];
          tw(W3, wbb, it.b[0] + pa[0], it.b[1] + pa[1], (it.b[2] || 0) + (pa[2] || 0));
          rec.b = [ox + W3[0], oy + W3[1], oz + W3[2]];
          rec.r = it.r * sc;
        }
        out.push(rec);
      }
    };
    const bonesList = prim.repeatBones || UPB;
    for (let bi = 0; bi < bonesList.length; bi++) {
      const wbb = pose.bones[prim.repeatBones ? bonesList[bi] : pp.bone];
      if (prim.t === 'sdfunion') for (const it of prim.items) one(wbb, it, it.at || null);
      else one(wbb, prim, null);
    }
  }
  return out;
}
const UPB = Object.freeze([null]);

// Bounds of a record list on the screen: { x0, y0, x1, y1 } using each shape's turned box.
export function recordBounds(list) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of list) {
    let ex, ey;
    if (r.type === 'poly') {
      for (let i = 0; i < r.pts.length; i += 2) {
        x0 = Math.min(x0, r.x + r.pts[i]); x1 = Math.max(x1, r.x + r.pts[i]);
        y0 = Math.min(y0, r.y + r.pts[i + 1]); y1 = Math.max(y1, r.y + r.pts[i + 1]);
      }
      continue;
    }
    const w = r.w, h = r.type === 'circle' ? r.w : r.h;
    const a = r.rot || 0;
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    if (r.type === 'ring' || r.type === 'circle') { ex = w / 2; ey = w / 2; } else { ex = (w * c + h * s) / 2; ey = (w * s + h * c) / 2; }
    // Round ends make the true bound of a turned capsule smaller than its box.
    if (r.type === 'capsule' && Math.abs(Math.sin(2 * a)) > 1e-6) { const rr = h / 2, hl = w / 2 - rr; ex = hl * c + rr; ey = hl * s + rr; }
    x0 = Math.min(x0, r.x - ex); x1 = Math.max(x1, r.x + ex);
    y0 = Math.min(y0, r.y - ey); y1 = Math.max(y1, r.y + ey);
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
