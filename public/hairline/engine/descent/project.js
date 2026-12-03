// Projection and the shape painter. Pure. Runs in node.
// World axes: x right, y toward the camera in side view (down the screen in plan view), z up. Units: nm.
// Camera: yaw about z, then pitch. Pitch 0 = side view, 90 deg = plan view, 30 deg with yaw 45 = 2:1 dimetric.
import { SCREEN } from './scale.js';
import { ramp, shadeOf, SH } from './colors.js';

export function makeCam(st) {
  return {
    s: st.s, ax: st.ax, ay: st.ay,
    cy: Math.cos(st.yaw), sy: Math.sin(st.yaw),
    cp: Math.cos(st.pitch), sp: Math.sin(st.pitch),
    pitch: st.pitch, yaw: st.yaw, pal: st.pal,
  };
}

// World point to screen. Returns [sx, sy, w]. w = depth toward the camera (larger is nearer).
export function project(cam, x, y, z) {
  const xr = x * cam.cy - y * cam.sy;
  const yr = x * cam.sy + y * cam.cy;
  return [cam.ax + xr / cam.s, cam.ay + (-z * cam.cp + yr * cam.sp) / cam.s, z * cam.sp + yr * cam.cp];
}

// Normal to camera depth. Positive means the face looks at the camera.
export function facing(cam, nx, ny, nz) {
  const yr = nx * cam.sy + ny * cam.cy;
  return nz * cam.sp + yr * cam.cp;
}

// World window (bounding box in x,y) that can reach the screen, for z between zlo and zhi.
// Used to limit tiled content. The pitch is clamped so the plane never goes edge-on.
export function windowFor(cam, zlo, zhi, margin = 1.25) {
  const sp = Math.max(cam.sp, 0.45);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const z of [zlo, zhi]) {
    for (const [px, py] of [[0, 0], [SCREEN.w, 0], [0, SCREEN.h], [SCREEN.w, SCREEN.h]]) {
      const xr = (px - cam.ax) * cam.s;
      const yr = ((py - cam.ay) * cam.s + z * cam.cp) / sp;
      const x = xr * cam.cy + yr * cam.sy;
      const y = -xr * cam.sy + yr * cam.cy;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2 * margin, hy = (y1 - y0) / 2 * margin;
  return { x0: cx - hx, x1: cx + hx, y0: cy - hy, y1: cy + hy };
}

// Clip a polygon (flat array) to a rectangle. Sutherland-Hodgman. Returns flat array.
function clipPoly(pts, x0, y0, x1, y1) {
  let out = pts;
  const edges = [
    [(x, y) => x >= x0, (ax, ay, bx, by) => [x0, ay + (by - ay) * (x0 - ax) / (bx - ax)]],
    [(x, y) => x <= x1, (ax, ay, bx, by) => [x1, ay + (by - ay) * (x1 - ax) / (bx - ax)]],
    [(x, y) => y >= y0, (ax, ay, bx, by) => [ax + (bx - ax) * (y0 - ay) / (by - ay), y0]],
    [(x, y) => y <= y1, (ax, ay, bx, by) => [ax + (bx - ax) * (y1 - ay) / (by - ay), y1]],
  ];
  for (const [inside, cut] of edges) {
    const inp = out; out = [];
    const n = inp.length / 2;
    if (!n) break;
    for (let i = 0; i < n; i++) {
      const ax = inp[i * 2], ay = inp[i * 2 + 1];
      const j = (i + 1) % n;
      const bx = inp[j * 2], by = inp[j * 2 + 1];
      const ia = inside(ax, ay), ib = inside(bx, by);
      if (ia) { out.push(ax, ay); if (!ib) out.push(...cut(ax, ay, bx, by)); }
      else if (ib) { out.push(...cut(ax, ay, bx, by), bx, by); }
    }
  }
  return out;
}

const FACES = [
  { n: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },    // top
  { n: [0, 1, 0], v: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]] },    // +y face
  { n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },   // -y face
  { n: [1, 0, 0], v: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },    // +x face
  { n: [-1, 0, 0], v: [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]] },   // -x face
  { n: [0, 0, -1], v: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] },   // bottom
];

const PAD = 6;                       // clip margin in px
const R = Math.round;

// The painter collects items, sorts them (layer, then depth) and makes ShapeRecords.
export class Painter {
  // clip: a world rectangle { x0, x1, y0, y1 } (nm). While it is set, boxes are cut to it and other items are
  //   dropped when they reach outside. world.js uses it to draw the next world inside the window.
  // floorZ: the z (nm) that counts as the floor for the key light. A box that rises above it gets a `height` in px
  //   (0 to 63) once the camera looks down on it, so the lighting module throws a hard shadow from it.
  constructor(cam) { this.cam = cam; this.items = []; this.shapes = []; this.count = 0; this.clip = null; this.floorZ = null; }

  // Box item. b = { x0,x1,y0,y1,z0,z1, mat, layer, emissive, shade }
  box(b) {
    const src = b, c = this.clip;
    if (c) {
      if (b.x1 <= c.x0 || b.x0 >= c.x1 || b.y1 <= c.y0 || b.y0 >= c.y1) return;
      if (b.x0 < c.x0 || b.x1 > c.x1 || b.y0 < c.y0 || b.y1 > c.y1) {
        b = { ...b, x0: Math.max(b.x0, c.x0), x1: Math.min(b.x1, c.x1), y0: Math.max(b.y0, c.y0), y1: Math.min(b.y1, c.y1) };
      }
    }
    if (this.floorZ !== null && b.cast !== false && this.cam.sp > 0.5 && b.z1 > this.floorZ) {
      const h = Math.min(63, (b.z1 - this.floorZ) / this.cam.s);
      if (h >= 1) { if (b === src) b = { ...b }; b.height = h; }
    }
    this.items.push({ t: 'box', b, layer: b.layer || 0 });
  }
  _in(x, y) { const c = this.clip; return !c || (x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1); }
  // Polygon in 3D. pts = [x,y,z,...] (3..8 points), n = normal, mat, layer, outline
  poly(pts, n, mat, layer = 0, opt = {}) {
    if (this.clip) for (let i = 0; i < pts.length; i += 3) if (!this._in(pts[i], pts[i + 1])) return;
    this.items.push({ t: 'poly', pts, n, mat, layer, opt });
  }
  // Sphere (lit atom). x,y,z centre, r radius (nm)
  sphere(x, y, z, r, mat, layer = 0, opt = {}) { if (this._in(x, y)) this.items.push({ t: 'sph', x, y, z, r, mat, layer, opt }); }
  // Capsule between two 3D points. width in nm.
  cap(a, b, wNm, mat, layer = 0, opt = {}) { if (this._in(a[0], a[1]) && this._in(b[0], b[1])) this.items.push({ t: 'cap', a, b, wNm, mat, layer, opt }); }
  // Raw shape already in screen space (hero, HUD)
  raw(shape, layer = 0) { this.items.push({ t: 'raw', shape, layer }); }

  _depth(it) {
    const c = this.cam;
    if (it.t === 'box') { const b = it.b; return project(c, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2)[2]; }
    if (it.t === 'poly') { let w = 0; const n = it.pts.length / 3; for (let i = 0; i < n; i++) w += project(c, it.pts[i * 3], it.pts[i * 3 + 1], it.pts[i * 3 + 2])[2]; return w / n; }
    if (it.t === 'sph') return project(c, it.x, it.y, it.z)[2];
    if (it.t === 'cap') return (project(c, ...it.a)[2] + project(c, ...it.b)[2]) / 2;
    return 0;
  }

  flush(zBase = 0) {
    const c = this.cam;
    for (const it of this.items) it.w = this._depth(it);
    this.items.sort((a, b) => a.layer - b.layer || a.w - b.w);
    for (const it of this.items) {
      if (it.t === 'box') this._box(it.b);
      else if (it.t === 'poly') this._poly(it);
      else if (it.t === 'sph') this._sphere(it);
      else if (it.t === 'cap') this._cap(it);
      else this._push(it.shape);
    }
    let z = zBase;
    for (const s of this.shapes) s.z = z++;
    return this.shapes;
  }

  _push(s) { this.shapes.push(s); this.count++; }

  _emitPoly(sp, mat, shade, opt = {}) {
    // sp = flat screen points. Clip, round, drop empty shapes.
    let pts = clipPoly(sp, -PAD, -PAD, SCREEN.w + PAD, SCREEN.h + PAD);
    if (pts.length < 6) return;
    const n = pts.length / 2;
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (let i = 0; i < n; i++) {
      pts[i * 2] = R(pts[i * 2]); pts[i * 2 + 1] = R(pts[i * 2 + 1]);
      minx = Math.min(minx, pts[i * 2]); maxx = Math.max(maxx, pts[i * 2]);
      miny = Math.min(miny, pts[i * 2 + 1]); maxy = Math.max(maxy, pts[i * 2 + 1]);
    }
    const w = maxx - minx, h = maxy - miny;
    if (w < 1 && h < 1) return;
    const rp = ramp(mat, this.cam.pal);
    const col = rp[Math.max(0, Math.min(3, shade))];
    const mask = opt.outline && Math.min(w, h) >= (opt.minOutline || 5) ? 'outline' : 'none';
    // emissive { ramp: n, k }: the glow is step n of the material's ramp in the palette of this frame.
    const em = opt.emissive ? (opt.emissive.ramp !== undefined ? { color: rp[opt.emissive.ramp], k: opt.emissive.k } : opt.emissive) : null;
    // The colour is exact: the ramp is this one colour, so the light pass cannot move it (the renderer picks a ramp
    // step from the light, and round 3 lost every shade of the painter that way). A face that takes the key
    // shadow (opt.receive) has the two darker steps under its colour, and step 255 puts full light on the top one.
    const sh = Math.max(0, Math.min(3, shade));
    const rmp = opt.receive && sh > 0 ? [rp[Math.max(0, sh - 2)], rp[sh - 1], col] : [col, col, col];
    const hgt = opt.height ? Math.round(opt.height) : 0;
    // Axis aligned rectangle: use rbox.
    if (n === 4 && isRect(pts)) {
      const rec = { type: 'rbox', x: (minx + maxx) / 2, y: (miny + maxy) / 2, w: Math.max(1, w), h: Math.max(1, h), r: 0, rot: 0,
        palette: col, ramp: rmp, step: 255, normalMode: 'flat', bevel: 0, emissive: em, z: 0, mask };
      if (hgt) rec.height = hgt;
      this._push(rec);
      return;
    }
    const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
    const rel = [];
    for (let i = 0; i < n; i++) rel.push(pts[i * 2] - cx, pts[i * 2 + 1] - cy);
    if (n > 8) { // renderer allows 8 points: keep every other point of the long tail
      const keep = []; const step = n / 8;
      for (let i = 0; i < 8; i++) { const k = Math.floor(i * step); keep.push(rel[k * 2], rel[k * 2 + 1]); }
      const rec = { type: 'poly', x: cx, y: cy, w, h, pts: keep, palette: col, ramp: rmp, step: 255, normalMode: 'flat', emissive: em, z: 0, mask };
      if (hgt) rec.height = hgt;
      this._push(rec);
      return;
    }
    const rec = { type: 'poly', x: cx, y: cy, w, h, pts: rel, palette: col, ramp: rmp, step: 255, normalMode: 'flat', emissive: em, z: 0, mask };
    if (hgt) rec.height = hgt;
    this._push(rec);
  }

  _box(b) {
    const c = this.cam;
    // Cheap reject by the projected bounds of the 8 corners.
    const P = [];
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (let i = 0; i < 8; i++) {
      const p = project(c, i & 1 ? b.x1 : b.x0, i & 2 ? b.y1 : b.y0, i & 4 ? b.z1 : b.z0);
      P.push(p);
      if (p[0] < minx) minx = p[0]; if (p[0] > maxx) maxx = p[0];
      if (p[1] < miny) miny = p[1]; if (p[1] > maxy) maxy = p[1];
    }
    if (maxx < -PAD || minx > SCREEN.w + PAD || maxy < -PAD || miny > SCREEN.h + PAD) return;
    if (maxx - minx < 0.6 && maxy - miny < 0.6) return;
    const dx = b.x1 - b.x0, dy = b.y1 - b.y0, dz = b.z1 - b.z0;
    // Order faces far to near by depth of the face centre.
    const vis = [];
    for (const f of FACES) {
      if (facing(c, f.n[0], f.n[1], f.n[2]) <= 1e-4) continue;
      vis.push(f);
    }
    for (const f of vis) {
      const sp = [];
      for (const v of f.v) {
        const p = project(c, b.x0 + v[0] * dx, b.y0 + v[1] * dy, b.z0 + v[2] * dz);
        sp.push(p[0], p[1]);
      }
      const shade = b.shade !== undefined ? b.shade : shadeOf(f.n);
      const hi = f.n[2] === 1 && b.topShade !== undefined ? b.topShade : shade;
      this._emitPoly(sp, b.mat, hi, { outline: b.outline !== false, emissive: b.emissive, minOutline: b.minOutline, height: b.height, receive: b.receive && f.n[2] === 1 });
    }
  }

  _poly(it) {
    const c = this.cam;
    if (it.n && facing(c, it.n[0], it.n[1], it.n[2]) <= 1e-4) return;
    const sp = [];
    const n = it.pts.length / 3;
    for (let i = 0; i < n; i++) { const p = project(c, it.pts[i * 3], it.pts[i * 3 + 1], it.pts[i * 3 + 2]); sp.push(p[0], p[1]); }
    const shade = it.opt.shade !== undefined ? it.opt.shade : shadeOf(it.n || [0, 0, 1]);
    this._emitPoly(sp, it.mat, shade, it.opt);
  }

  _sphere(it) {
    const c = this.cam;
    const p = project(c, it.x, it.y, it.z);
    const d = 2 * it.r / c.s;
    if (d < 1.2 || p[0] < -d || p[0] > SCREEN.w + d || p[1] < -d || p[1] > SCREEN.h + d) return;
    const rp = ramp(it.mat, c.pal);
    this._push({ type: 'circle', x: R(p[0]), y: R(p[1]), w: Math.max(2, R(d)), h: Math.max(2, R(d)), r: 0, rot: 0,
      palette: rp[it.opt.shade === undefined ? 2 : it.opt.shade], ramp: rp.slice(0, 4), normalMode: it.opt.flat ? 'flat' : 'sdf', bevel: it.opt.flat ? 0 : Math.max(1, d / 3),
      emissive: it.opt.emissive || null, z: 0, mask: it.opt.outline ? 'outline' : 'none' });
  }

  _cap(it) {
    const c = this.cam;
    const a = project(c, ...it.a), b = project(c, ...it.b);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const th = Math.max(1, R(it.wNm / c.s));
    if (len < 1) return;
    if ((a[0] < -20 && b[0] < -20) || (a[0] > SCREEN.w + 20 && b[0] > SCREEN.w + 20) || (a[1] < -20 && b[1] < -20) || (a[1] > SCREEN.h + 20 && b[1] > SCREEN.h + 20)) return;
    const rp = ramp(it.mat, c.pal);
    this._push({ type: 'capsule', x: R((a[0] + b[0]) / 2), y: R((a[1] + b[1]) / 2), w: Math.max(1, R(len)), h: th, r: 0,
      rot: Math.atan2(b[1] - a[1], b[0] - a[0]), palette: rp[it.opt.shade === undefined ? 1 : it.opt.shade],
      ramp: [rp[it.opt.shade === undefined ? 1 : it.opt.shade], rp[it.opt.shade === undefined ? 1 : it.opt.shade], rp[it.opt.shade === undefined ? 1 : it.opt.shade]],
      normalMode: 'flat', bevel: 0, emissive: null, z: 0, mask: 'none' });
  }
}

function isRect(p) {
  // p = flat 4 points. True when the shape is an axis aligned rectangle.
  const xs = new Set([p[0], p[2], p[4], p[6]]), ys = new Set([p[1], p[3], p[5], p[7]]);
  return xs.size <= 2 && ys.size <= 2;
}

// Make a screen-space rectangle shape (HUD, flash, backdrop).
export function rect(x, y, w, h, palette, extra = {}) {
  return { type: 'rbox', x: x + w / 2, y: y + h / 2, w, h, r: extra.r || 0, rot: 0, palette, ramp: [palette, palette, palette], normalMode: 'flat', bevel: 0,
    emissive: extra.emissive || null, z: 0, mask: extra.mask || 'none' };
}
export { SH };
