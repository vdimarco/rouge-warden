// Shape DSL: rig parts and a pose to ShapeRecord[] (API.md section 2.2). Pure code: runs in node.
// Records go straight to renderer.drawShape. Bodies are drawn live. No sprites.
//
// Mapping notes:
//   capsule  w = length with both caps, h = thickness (renderer rule).
//   ellipse  circle if round, else a rounded box with full round ends.
//   sdfunion the items are drawn one by one (the renderer has no smooth union).
//   spikes   one triangle poly per spike.
//   3d parts are projected to the screen (x right, y up, depth z). Use buildSolid for the real 3d view.

import { DEG, lerp, clamp } from './math.js';
import { toWorld } from './fk.js';
import { mulberry32 } from '../core/rng.js';

const FLASH_HEX = '#ffffff';

// How a paramScale value turns into a size factor. Params not listed scale by their value.
const SCALE_OF = {
  latch: (v) => 0.75 + 0.75 * v,
  flare: () => 1,
  tailLen: () => 1,
  gain: () => 1,
  strike: () => 1,
  squash: () => 1,
};

// Palette of a rig for a biome. A rig can carry `variants: { B1: { slot: hex } }` for biomes where its
// base colours are not in the palette (the hot carrier flies in B1 and in the B3 boss arena).
export function paletteOf(rig, biome) {
  const v = biome && rig.variants && rig.variants[biome];
  return v ? { ...rig.palette, ...v } : rig.palette;
}

export function partActive(part, pose, opts) {
  if (!part.when) return true;
  if (opts && opts.states && opts.states.includes(part.when)) return true;
  return (pose.params[part.when] || 0) > 0.5;
}

// Resolve the colour ramp of a part to what the renderer takes.
export function partLook(rig, part, opts = {}) {
  const pal = paletteOf(rig, opts.biome);
  const hex = (s) => {
    const h = pal[s] || (/^#[0-9a-f]{6}$/i.test(s) ? s : null);
    if (!h) throw new Error('rig ' + rig.id + ': part ' + part.id + ' uses unknown colour ' + s);
    return h.toLowerCase();
  };
  const outline = part.outline || 'inherit';
  const mask = outline === 'none' ? 'none' : 'outline';
  if (opts.flash) return { palette: FLASH_HEX, mask };
  let list = part.mat.ramp.map(hex);
  const prependSlot = outline === 'none' ? null : outline === 'inherit' ? (rig.outlinePrepend ? 'OUT' : null) : outline;
  if (prependSlot) {
    const o = hex(prependSlot);
    if (list.length === 1) list = [o, list[0], list[0], list[0]]; else list = [o, ...list];
  }
  const out = { mask };
  if (list.length === 1) out.palette = list[0];
  else {
    if (list.length === 2) list = [list[0], list[0], list[1], list[1]];
    out.ramp = list.slice(0, 6);
  }
  if (part.mat.shift) out.step = clamp(128 + part.mat.shift * 36, 0, 255);
  return out;
}

function addAt(a, at) { return at ? [a[0] + at[0], a[1] + at[1], (a[2] || 0) + (at[2] || 0)] : [a[0], a[1], a[2] || 0]; }

// Build the screen transform for a rig view.
function makeSpace(rig, pose, origin, opts) {
  const p = pose.params;
  const view = rig.view;
  const f = opts.facing ?? pose.facing ?? (view === 'side' ? 1 : 0);
  const sqx = (p.squashX ?? 1) * (opts.squash ? opts.squash.x : 1);
  const sqy = (p.squashY ?? 1) * (opts.squash ? opts.squash.y : 1);
  const lean = p.leanPx ?? 0.33;
  const ox = origin.x, oy = origin.y;
  const ph = view === 'top' ? f * Math.PI / 4 : 0;
  const cph = Math.cos(ph), sph = Math.sin(ph);
  const sp = {
    view, f, sqx, sqy,
    // Rig point to screen [X, Y, depth].
    pt(x, y, z = 0) {
      if (view === 'side') return [ox + f * x * sqx, oy - y * sqy, 0];
      if (view === 'top') return [ox + x * cph - y * sph, oy + x * sph + y * cph - z * lean, z];
      return [ox + x, oy - y, z];
    },
    // Rig direction (dx,dy) to a screen angle, clockwise on screen (radians).
    ang(dx, dy) {
      const a = sp.pt(dx, dy, 0), o = sp.pt(0, 0, 0);
      return Math.atan2(a[1] - o[1], a[0] - o[0]);
    },
    // Scale of a w x h box turned by screen angle a.
    box(w, h, a) {
      const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
      if (view === 'side') return [w * Math.hypot(c * sqx, s * sqy), h * Math.hypot(s * sqx, c * sqy)];
      return [w, h];
    },
  };
  return sp;
}

export function buildShapes(rig, pose, origin, opts = {}) {
  const sp = makeSpace(rig, pose, origin, opts);
  const zBase = opts.zBase ?? 100;
  const out = [];
  const is3 = rig.view === '3d';
  const rigFlip = sp.view === 'side' && sp.f < 0;

  for (const part of rig.parts) {
    if (!partActive(part, pose, opts)) continue;
    const look = partLook(rig, part, opts);
    const emis = emissiveOf(rig, part, pose, opts.biome);
    const sc = part.paramScale ? (SCALE_OF[part.paramScale] || ((v) => v))(pose.params[part.paramScale] ?? 1) : 1;
    const base = { ...look, normalMode: part.bevel ? part.bevel.mode : 'sdf', bevel: part.bevel && part.bevel.px !== undefined ? part.bevel.px : 1, id: part.id };
    if (emis && !opts.flash) base.emissive = emis;
    if (opts.occluder && look.mask === 'outline') base.mask = ['outline', 'occluder'];
    if (rigFlip) base.flip = undefined;
    const ctx = { rig, pose, sp, part, base, sc, zBase, out, opts, is3 };
    const chain = rig.chainOfPart.get(part.id);
    const bone = rig.bones[rig.index.get(part.bone)];
    const wb = pose.bones[part.bone];
    const prim = part.prim;
    if (prim.perBone) {
      const re = new RegExp('^' + prim.perBone.replace('*', '.*') + '$');
      for (const b of rig.bones) if (re.test(b.id)) drawPrim(ctx, turnToDir(prim, b), pose.bones[b.id], part.at, b.id);
    } else if (prim.t === 'sdfunion' && prim.repeatBones) {
      for (const id of prim.repeatBones) drawPrim(ctx, prim, pose.bones[id], part.at);
    } else if (chain && chain.kind === 'verlet' && pose.chains[chain.id]) {
      drawChainPart(ctx, chain, pose.chains[chain.id], wb);
    } else {
      drawPrim(ctx, prim, wb, part.at);
    }
    void bone;
  }
  return out;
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
  return { ...prim, a: rot(prim.a), b: rot(prim.b) };
}

function emissiveOf(rig, part, pose, biome) {
  const e = part.emissive;
  if (!e) return null;
  let k = e.k ?? 1;
  if (e.kLatch !== undefined) k = lerp(k, e.kLatch, pose.params.latch ?? 0);
  if (part.paramScale === 'gain') k *= 0.2 + 0.8 * (pose.params.gain ?? 0);
  const color = paletteOf(rig, biome)[e.slot];
  return { color: color.toLowerCase(), k };
}

function rec(ctx, o, depth) {
  const r = { ...ctx.base, ...o };
  r.z = ctx.is3 ? ctx.zBase + Math.round(depth * 2) : ctx.zBase + ctx.part.z + (o.zOff || 0);
  delete r.zOff;
  if (r.flip === undefined) delete r.flip;
  if (ctx.part.mat.shift && r.step === undefined) r.step = 128;
  ctx.out.push(r);
}

// Point in a bone frame, to screen.
function sPoint(ctx, wb, p) {
  const w = toWorld(ctx.rig, wb, p[0], p[1], p[2] || 0);
  return ctx.sp.pt(w[0], w[1], w[2]);
}

// World (rig) direction of the bone local x axis in the plane.
function boneAxis(ctx, wb, lx, ly) {
  const o = toWorld(ctx.rig, wb, 0, 0, 0), a = toWorld(ctx.rig, wb, lx, ly, 0);
  return [a[0] - o[0], a[1] - o[1]];
}

function drawPrim(ctx, prim, wb, at, boneId) {
  const { sp, sc } = ctx;
  switch (prim.t) {
    case 'capsule': case 'capsule3': {
      const r = (prim.r ?? 1) * sc;
      let a = addAt(prim.a || [0, 0], at), b = addAt(prim.b || [0, 0], at);
      if (prim.bLenStrike !== undefined) {
        const k = ctx.pose.params.strike ?? 0;
        const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
        const nl = lerp(l, prim.bLenStrike - Math.hypot(a[0], a[1]) + l, k);
        b = [a[0] + dx / l * nl, a[1] + dy / l * nl, 0];
      }
      segment(ctx, wb, a, b, r);
      break;
    }
    case 'rbox': {
      const c = addAt([0, 0], at);
      const w = prim.size[0] * sc, h = prim.size[1] * sc;
      boxAt(ctx, wb, c, w, h, prim.r ?? 0);
      break;
    }
    case 'ellipse': {
      const rx = prim.r[0] * sc, ry = prim.r[1] * sc;
      const list = prim.copies ? prim.copies : [[0, 0]];
      for (const off of list) {
        const c = addAt([off[0], off[1]], at);
        if (Math.abs(rx - ry) < 1e-6) circleAt(ctx, wb, c, rx * 2);
        else boxAt(ctx, wb, c, rx * 2, ry * 2, Math.min(rx, ry));
      }
      break;
    }
    case 'ring': {
      const c = addAt([0, 0], at);
      const s = sPoint(ctx, wb, c);
      rec(ctx, { type: 'ring', x: s[0], y: s[1], w: prim.r * 2 * sc, h: prim.w * sc }, s[2]);
      break;
    }
    case 'poly': {
      polyAt(ctx, wb, addAt([0, 0], at), prim.pts, 0);
      break;
    }
    case 'spikes': {
      const flare = ctx.pose.params.flare ?? 0;
      const len = lerp(prim.len, prim.lenFlare ?? prim.len, flare);
      const rnd = mulberry32(prim.seed ?? 1);
      for (let i = 0; i < prim.n; i++) {
        const a = (i / prim.n) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
        const l = len * (0.85 + rnd() * 0.3);
        const c = Math.cos(a), s = Math.sin(a);
        const r0 = prim.r0, hw = prim.w / 2;
        // Triangle: base on the circle, tip out.
        const pts = [r0 * c - hw * s, r0 * s + hw * c, r0 * c + hw * s, r0 * s - hw * c, (r0 + l) * c, (r0 + l) * s];
        polyAt(ctx, wb, addAt([0, 0], at), pts, 0);
      }
      break;
    }
    case 'sdfunion': {
      for (const it of prim.items) {
        const itAt = it.at ? addAt(it.at, at) : at;
        drawPrim(ctx, { ...it, r: it.r }, wb, itAt);
      }
      break;
    }
    case 'box3': {
      box3(ctx, wb, addAt([0, 0], at), prim.size);
      break;
    }
    case 'cyl': {
      const c = addAt([0, 0], at);
      const r = prim.r * sc, h = prim.h;
      // Seen from the side: a box 2r wide and h tall, along the bone y axis.
      boxAt(ctx, wb, c, r * 2, h, Math.min(r, 2), 'y');
      break;
    }
    case 'sphere': {
      const c = addAt([0, 0], at);
      circleAt(ctx, wb, c, prim.r * 2 * sc);
      break;
    }
    case 'torus': {
      const c = addAt([0, 0], at);
      const s = sPoint(ctx, wb, c);
      rec(ctx, { type: 'ring', x: s[0], y: s[1], w: prim.R * 2 * sc, h: Math.max(1, prim.r * 2) }, s[2]);
      break;
    }
    case 'trail': {
      // Without a chain: a straight tail along the bone axis.
      const n = prim.n;
      for (let i = 0; i < n; i++) {
        const k = i / Math.max(1, n - 1);
        circleAt(ctx, wb, addAt([0, 0, i * 2], at), lerp(prim.r0, prim.r1, k) * 2);
      }
      break;
    }
    default:
      throw new Error('shapes: unknown primitive ' + prim.t + ' in part ' + ctx.part.id + (boneId ? ' (' + boneId + ')' : ''));
  }
}

function segment(ctx, wb, a, b, r) {
  const sa = sPoint(ctx, wb, a), sb = sPoint(ctx, wb, b);
  const dx = sb[0] - sa[0], dy = sb[1] - sa[1];
  const len = Math.hypot(dx, dy);
  const mx = (sa[0] + sb[0]) / 2, my = (sa[1] + sb[1]) / 2, md = (sa[2] + sb[2]) / 2;
  const t = Math.max(0.5, r * 2 * (ctx.sp.view === 'side' ? Math.min(ctx.sp.sqx, 1.5) : 1));
  if (len < 1e-6) rec(ctx, { type: 'circle', x: mx, y: my, w: t }, md);
  else rec(ctx, { type: 'capsule', x: mx, y: my, w: len + t, h: t, rot: Math.atan2(dy, dx) }, md);
}

function circleAt(ctx, wb, c, d) {
  const s = sPoint(ctx, wb, c);
  const k = ctx.sp.view === 'side' ? (ctx.sp.sqx + ctx.sp.sqy) / 2 : 1;
  rec(ctx, { type: 'circle', x: s[0], y: s[1], w: d * k }, s[2]);
}

// axis 'x' (default): w is along the bone x axis. 'y': w is across, h is along the bone y axis.
function boxAt(ctx, wb, c, w, h, r) {
  const s = sPoint(ctx, wb, c);
  const ax = boneAxis(ctx, wb, 1, 0);
  const a = ctx.sp.ang(ax[0], ax[1]);
  const [sw, sh] = ctx.sp.box(w, h, a);
  rec(ctx, { type: 'rbox', x: s[0], y: s[1], w: sw, h: sh, r, rot: a }, s[2]);
}

function polyAt(ctx, wb, c, pts, _r) {
  const s = sPoint(ctx, wb, c);
  const ax = boneAxis(ctx, wb, 1, 0), ay = boneAxis(ctx, wb, 0, 1);
  const out = [];
  for (let i = 0; i < pts.length; i += 2) {
    // Local point to rig vector using the bone axes, then to a screen vector.
    const vx = ax[0] * pts[i] + ay[0] * pts[i + 1], vy = ax[1] * pts[i] + ay[1] * pts[i + 1];
    const o = ctx.sp.pt(0, 0, 0), q = ctx.sp.pt(vx, vy, 0);
    out.push(q[0] - o[0], q[1] - o[1]);
  }
  rec(ctx, { type: 'poly', x: s[0], y: s[1], pts: out }, s[2]);
  void _r;
}

// 3d box projected to the screen. Uses the bounding box of the turned box.
function box3(ctx, wb, c, size) {
  const s = sPoint(ctx, wb, c);
  const m = wb.m;
  const hx = size[0] / 2, hy = size[1] / 2, hz = size[2] / 2;
  const w = 2 * (Math.abs(m[0]) * hx + Math.abs(m[1]) * hy + Math.abs(m[2]) * hz);
  const h = 2 * (Math.abs(m[3]) * hx + Math.abs(m[4]) * hy + Math.abs(m[5]) * hz);
  rec(ctx, { type: 'rbox', x: s[0], y: s[1], w, h, r: Math.min(ctx.part.prim.r ?? 0, 2) }, s[2]);
}

// A part driven by a Verlet chain: capsules along the points, the rest at the last point.
function drawChainPart(ctx, chain, pts, wb) {
  const { part, sp } = ctx;
  const prim = part.prim;
  const z = wb.z || 0;
  const S = (p) => sp.pt(p.x, p.y, z);
  if (prim.t === 'capsule' || prim.t === 'capsule3') {
    const len = Math.hypot((prim.b[0] - prim.a[0]), (prim.b[1] - prim.a[1]));
    const m = Math.max(1, Math.min(pts.length - 1, Math.round(len / chain.stick)));
    for (let i = 0; i < m; i++) {
      const a = S(pts[i]), b = S(pts[i + 1]);
      const t = Math.max(0.5, (prim.r ?? 0.5) * 2);
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      rec(ctx, { type: 'capsule', x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, w: l + t, h: t, rot: Math.atan2(dy, dx) }, a[2]);
    }
  } else if (prim.t === 'trail') {
    const shown = Math.max(1, Math.ceil(pts.length * (ctx.pose.params.tailLen ?? 1)));
    for (let i = 0; i < shown; i++) {
      const k = i / Math.max(1, pts.length - 1);
      const s = S(pts[i]);
      rec(ctx, { type: 'circle', x: s[0], y: s[1], w: lerp(prim.r0, prim.r1, k) * 2 }, s[2] - i * 0.01);
    }
  } else {
    // Tip parts sit on the last point.
    const s = S(pts[pts.length - 1]);
    const r = prim.r ? (Array.isArray(prim.r) ? prim.r[0] : prim.r) : 1;
    if (prim.t === 'ellipse' || prim.t === 'sphere') rec(ctx, { type: 'circle', x: s[0], y: s[1], w: r * 2 }, s[2]);
    else rec(ctx, { type: 'circle', x: s[0], y: s[1], w: 2 }, s[2]);
  }
}

// Lights from emissive parts that carry a `light` block. Light format is API.md section 3.
export function buildLights(rig, pose, origin, opts = {}) {
  const sp = makeSpace(rig, pose, origin, opts);
  const out = [];
  for (const part of rig.parts) {
    const L = part.emissive && part.emissive.light;
    if (!L || !partActive(part, pose, opts)) continue;
    const wb = pose.bones[part.bone];
    let p = toWorld(rig, wb, (part.at || [0, 0])[0], (part.at || [0, 0])[1], (part.at || [0, 0, 0])[2] || 0);
    const chain = rig.chainOfPart.get(part.id);
    if (chain && chain.kind === 'verlet' && pose.chains[chain.id]) {
      const e = pose.chains[chain.id].at(-1);
      p = [e.x, e.y, wb.z || 0];
    }
    const s = sp.pt(p[0], p[1], p[2]);
    let k = L.k ?? 0.5;
    if (part.paramScale === 'latch') k *= pose.params.latch ?? 0;
    out.push({
      x: s[0], y: s[1], z: sp.view === 'side' ? 0 : (sp.view === 'top' ? p[2] : p[2]),
      color: paletteOf(rig, opts.biome)[L.color].toLowerCase(), radius: L.radius, intensity: k,
      shadow: !!L.shadow, kind: 'point', id: rig.id + '.' + part.id,
    });
  }
  return out;
}

// Real 3d output for the solid view: primitives in world space (x right, y up, z toward viewer).
// { kind, id, center:[x,y,z], m:[9] turn, size|r|h|R, ramp, emissive, outline }
export function buildSolid(rig, pose, origin, opts = {}) {
  if (rig.view !== '3d') throw new Error('buildSolid needs a 3d rig');
  const out = [];
  const ox = origin.x || 0, oy = origin.y || 0, oz = origin.z || 0;
  for (const part of rig.parts) {
    if (!partActive(part, pose, opts)) continue;
    const wb = pose.bones[part.bone];
    const look = partLook(rig, part, opts);
    const emis = emissiveOf(rig, part, pose, opts.biome);
    const sc = part.paramScale ? (SCALE_OF[part.paramScale] || ((v) => v))(pose.params[part.paramScale] ?? 1) : 1;
    const common = { id: part.id, ramp: look.ramp || [look.palette], mask: look.mask, bevel: part.bevel || { mode: 'sdf', px: 1 }, emissive: emis, m: wb.m };
    const place = (p, extra) => {
      const w = toWorld(rig, wb, p[0], p[1], p[2] || 0);
      out.push({ ...common, ...extra, center: [ox + w[0], oy + w[1], oz + w[2]] });
    };
    const prim = part.prim;
    const items = prim.t === 'sdfunion' ? prim.items.map((it) => ({ ...it, at: addAt(it.at || [0, 0, 0], part.at) })) : [{ ...prim, at: addAt([0, 0, 0], part.at) }];
    const bonesList = prim.repeatBones || [part.bone];
    for (const bid of bonesList) {
      const wbb = pose.bones[bid];
      for (const it of items) {
        const copies = it.copies || [[0, 0, 0]];
        for (const cp of copies) {
          const at = [it.at[0] + cp[0], it.at[1] + cp[1], it.at[2] + (cp[2] || 0)];
          const w = toWorld(rig, wbb, at[0], at[1], at[2]);
          const rec2 = { ...common, m: wbb.m, id: part.id, kind: it.t, center: [ox + w[0], oy + w[1], oz + w[2]] };
          if (it.t === 'box3') rec2.size = it.size.map((v) => v * sc);
          else if (it.t === 'cyl') { rec2.r = it.r * sc; rec2.h = it.h; } else if (it.t === 'sphere') rec2.r = it.r * sc;
          else if (it.t === 'torus') { rec2.R = it.R * sc; rec2.r = it.r; } else if (it.t === 'capsule3') {
            const wa = toWorld(rig, wbb, ...addAt(it.a, part.at)), wb2 = toWorld(rig, wbb, ...addAt(it.b, part.at));
            rec2.a = [ox + wa[0], oy + wa[1], oz + wa[2]]; rec2.b = [ox + wb2[0], oy + wb2[1], oz + wb2[2]]; rec2.r = it.r * sc;
          } else rec2.kind = it.t;
          out.push(rec2);
        }
      }
    }
    void place;
  }
  return out;
}

// Bounds of a record list on the screen: { x0, y0, x1, y1 } using each shape's turned box.
export function recordBounds(list) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of list) {
    let ex, ey;
    if (r.type === 'poly') {
      ex = 0; ey = 0;
      for (let i = 0; i < r.pts.length; i += 2) {
        x0 = Math.min(x0, r.x + r.pts[i]); x1 = Math.max(x1, r.x + r.pts[i]);
        y0 = Math.min(y0, r.y + r.pts[i + 1]); y1 = Math.max(y1, r.y + r.pts[i + 1]);
      }
      continue;
    }
    const w = r.w, h = r.type === 'circle' ? r.w : r.h;
    const a = r.rot || 0;
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    if (r.type === 'ring') { ex = w / 2; ey = w / 2; } else if (r.type === 'circle') { ex = w / 2; ey = w / 2; } else { ex = (w * c + h * s) / 2; ey = (w * s + h * c) / 2; }
    if (r.type === 'rbox' || r.type === 'capsule') {
      // Rounded corners make the true bound smaller for a turned box. Keep the exact box for axis-aligned.
      if (Math.abs(Math.sin(2 * a)) > 1e-6 && r.type === 'capsule') { const rr = h / 2, hl = w / 2 - rr; ex = hl * c + rr; ey = hl * s + rr; }
    }
    x0 = Math.min(x0, r.x - ex); x1 = Math.max(x1, r.x + ex);
    y0 = Math.min(y0, r.y - ey); y1 = Math.max(y1, r.y + ey);
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
