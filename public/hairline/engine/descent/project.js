// Projection and the shape painter. Pure. Runs in node.
// World axes: x right, y toward the camera in side view (down the screen in plan view), z up. Units: nm.
// Camera: yaw about z, then pitch. Pitch 0 = side view, 90 deg = plan view, 30 deg with yaw 45 = 2:1 dimetric.
//
// Round 5: no per-frame garbage. The painter keeps its items in typed arrays that grow once, sorts them with its
// own merge sort, and writes ShapeRecords into an Arena. A pooled arena hands out the same records every frame
// (the play path: descent.run). A fresh arena makes new ones (descent.frame(t): a snapshot that a caller may keep).
// Ramps and emissive objects are shared, frozen and made once per colour.
import { SCREEN } from './scale.js';
import { ramp, shadeOf, SH } from './colors.js';

// ---------------------------------------------------------------- shared small objects
const flat3 = new Map();
// The ramp of a flat colour: [c, c, c]. The light pass picks a ramp step, so one colour three times cannot move.
export function flatRamp(c) { let r = flat3.get(c); if (!r) { r = Object.freeze([c, c, c]); flat3.set(c, r); } return r; }
const ramp3 = new Map();
export function rampOf(a, b, c) {
  let m1 = ramp3.get(c); if (!m1) { m1 = new Map(); ramp3.set(c, m1); }
  let m2 = m1.get(b); if (!m2) { m2 = new Map(); m1.set(b, m2); }
  let r = m2.get(a); if (!r) { r = Object.freeze([a, b, c]); m2.set(a, r); }
  return r;
}
const emisMap = new Map();
export function emis(color, k) {
  let m = emisMap.get(color); if (!m) { m = new Map(); emisMap.set(color, m); }
  let e = m.get(k); if (!e) { e = Object.freeze({ color, k }); m.set(k, e); }
  return e;
}

// ---------------------------------------------------------------- the record arena
function blank() {
  return { type: 'rbox', x: 0, y: 0, w: 1, h: 1, r: 0, rot: 0, pts: undefined, palette: '', ramp: null, step: undefined, normalMode: 'flat', bevel: 0,
    emissive: null, z: 0, mask: 'none', height: undefined, id: undefined, material: undefined };
}
// The shape list of the pooled play path. An array whose length is set to 0 gives its store back to the engine and
// grows it again push by push: about 16 bytes of garbage a record, on every frame. A Bag keeps its store: push
// writes at its own count n, build() sets n to 0 at the start of a frame and the length to n at the end.
export class Bag extends Array {
  static get [Symbol.species]() { return Array; }
  constructor() { super(); this.n = 0; }
  push(r) { this[this.n++] = r; return this.n; }
}
// How many shapes a list holds while it is being filled (an Array or a Bag).
export function count(a) { return a.n === undefined ? a.length : a.n; }

export class Arena {
  constructor(pooled = false) { this.pooled = pooled; this.recs = []; this.ptsOf = []; this.n = 0; this.ptsMade = 0; }
  reset() { this.n = 0; }
  // A record with every field at its default. The caller sets what it needs.
  rec() {
    if (!this.pooled) return blank();
    let r = this.recs[this.n];
    if (!r) { r = blank(); this.recs.push(r); this.ptsOf.push([]); }
    else {
      r.type = 'rbox'; r.r = 0; r.rot = 0; r.pts = undefined; r.step = undefined; r.normalMode = 'flat'; r.bevel = 0; r.emissive = null; r.z = 0; r.mask = 'none';
      r.height = undefined; r.id = undefined; r.material = undefined;
    }
    this.n++;
    return r;
  }
  // The point array of the record handed out last, n numbers long.
  pts(rec, n) {
    let p;
    if (!this.pooled) p = new Array(n);
    else {
      // One array for each length this record has had (6 to 16 numbers): setting the length of one array up and
      // down makes the engine cut and grow its store, which is garbage on every frame.
      const by = this.ptsOf[this.n - 1];
      p = by[n];
      if (!p) { p = by[n] = new Array(n).fill(0.5); this.ptsMade++; }
    }
    rec.pts = p; rec.type = 'poly';
    return p;
  }
  // A flat screen rectangle (HUD, far layer).
  rect(x, y, w, h, color, r = 0, emissive = null) {
    const s = this.rec();
    s.x = x + w / 2; s.y = y + h / 2; s.w = w; s.h = h; s.r = r; s.palette = color; s.ramp = flatRamp(color); s.emissive = emissive;
    return s;
  }
}
const FRESH = new Arena(false);
// Make a screen-space rectangle shape (a new record: tools and tests).
export function rect(x, y, w, h, palette, extra = {}) {
  const s = FRESH.rect(x, y, w, h, palette, extra.r || 0, extra.emissive || null);
  if (extra.mask) s.mask = extra.mask;
  return s;
}

// ---------------------------------------------------------------- camera
export function makeCam(st, cam = {}) {
  cam.s = st.s; cam.ax = st.ax; cam.ay = st.ay;
  cam.cy = Math.cos(st.yaw); cam.sy = Math.sin(st.yaw);
  cam.cp = Math.cos(st.pitch); cam.sp = Math.sin(st.pitch);
  cam.pitch = st.pitch; cam.yaw = st.yaw; cam.pal = st.pal;
  return cam;
}

// World point to screen. Returns [sx, sy, w] in `out`. w = depth toward the camera (larger is nearer).
const PR = [0, 0, 0];
export function project(cam, x, y, z, out = PR) {
  const xr = x * cam.cy - y * cam.sy;
  const yr = x * cam.sy + y * cam.cy;
  out[0] = cam.ax + xr / cam.s; out[1] = cam.ay + (-z * cam.cp + yr * cam.sp) / cam.s; out[2] = z * cam.sp + yr * cam.cp;
  return out;
}

// Normal to camera depth. Positive means the face looks at the camera.
export function facing(cam, nx, ny, nz) {
  const yr = nx * cam.sy + ny * cam.cy;
  return nz * cam.sp + yr * cam.cp;
}

// World window (bounding box in x,y) that can reach the screen, for z between zlo and zhi.
// Used to limit tiled content. The pitch is clamped so the plane never goes edge-on. `out` is reused.
const WIN = { x0: 0, x1: 0, y0: 0, y1: 0 };
export function windowFor(cam, zlo, zhi, margin = 1.25, out = WIN) {
  const sp = Math.max(cam.sp, 0.45);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let zi = 0; zi < 2; zi++) {
    const z = zi ? zhi : zlo;
    for (let c = 0; c < 4; c++) {
      const px = c & 1 ? SCREEN.w : 0, py = c & 2 ? SCREEN.h : 0;
      const xr = (px - cam.ax) * cam.s;
      const yr = ((py - cam.ay) * cam.s + z * cam.cp) / sp;
      const x = xr * cam.cy + yr * cam.sy;
      const y = -xr * cam.sy + yr * cam.cy;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2 * margin, hy = (y1 - y0) / 2 * margin;
  out.x0 = cx - hx; out.x1 = cx + hx; out.y0 = cy - hy; out.y1 = cy + hy;
  return out;
}

// Clip a polygon (n points in `a`, flat) to a rectangle. Sutherland-Hodgman between two scratch buffers.
// Returns the count; the result is in CLIP_OUT.
const CA = new Float64Array(64), CB = new Float64Array(64);
let CLIP_OUT = CA;
function clipPoly(src, n, x0, y0, x1, y1) {
  let inp = src, out = CA;
  for (let e = 0; e < 4; e++) {
    let m = 0;
    for (let i = 0; i < n; i++) {
      const ax = inp[i * 2], ay = inp[i * 2 + 1];
      const j = i + 1 === n ? 0 : i + 1;
      const bx = inp[j * 2], by = inp[j * 2 + 1];
      const ia = e === 0 ? ax >= x0 : e === 1 ? ax <= x1 : e === 2 ? ay >= y0 : ay <= y1;
      const ib = e === 0 ? bx >= x0 : e === 1 ? bx <= x1 : e === 2 ? by >= y0 : by <= y1;
      if (ia) { out[m * 2] = ax; out[m * 2 + 1] = ay; m++; }
      if (ia !== ib) {
        if (e < 2) { const X = e === 0 ? x0 : x1; out[m * 2] = X; out[m * 2 + 1] = ay + (by - ay) * (X - ax) / (bx - ax); }
        else { const Y = e === 2 ? y0 : y1; out[m * 2] = ax + (bx - ax) * (Y - ay) / (by - ay); out[m * 2 + 1] = Y; }
        m++;
      }
    }
    n = m; inp = out; out = out === CA ? CB : CA;
    if (!n) break;
  }
  CLIP_OUT = inp;
  return n;
}

// Corner tables of the six faces of a box: 4 corners each, as bits (1 = x1, 2 = y1, 4 = z1).
const FACE_N = [[0, 0, 1], [0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, -1]];
const FACE_C = [[4, 5, 7, 6], [2, 3, 7, 6], [0, 1, 5, 4], [1, 3, 7, 5], [0, 2, 6, 4], [0, 1, 3, 2]];
const FACE_SH = FACE_N.map((n) => shadeOf(n));

const PAD = 6;                       // clip margin in px
const R = Math.round;
const BOX = 1, POLY = 2, SPH = 3, CAP = 4;
// Option presets of the painter calls. A caller keeps its presets in module constants, so a call allocates nothing.
//   box:  { shade, topShade, yShade (+y face), xShade (+x face), outline = true, minOutline = 5, cast = true, receive, emisRamp, emisK }
//   poly: { ny = 0 (1: the polygon lies in a plane y = const and faces the camera of the side view), outline, minOutline, receive }
//   sphere: { flat, outline, emisColor, emisK }
export const NO = Object.freeze({});

// The painter collects items, sorts them (layer, then depth) and makes ShapeRecords.
export class Painter {
  // clip: a world rectangle { x0, x1, y0, y1 } (nm). While it is set, boxes are cut to it and other items are
  //   dropped when they reach outside. world.js uses it to draw the next world inside the window.
  // floorZ: the z (nm) that counts as the floor for the key light. A box that rises above it gets a `height` in px
  //   (0 to 63) once the camera looks down on it, so the lighting module throws a hard shadow from it.
  constructor() {
    this.cam = null; this.clip = null; this.floorZ = null; this.count = 0;
    this.cap_ = 0; this.dn = 0; this.eh = 0.5; this.eh = 0; this.cur = 0; this.k = 0;
    this._grow(2048); this.D = new Float64Array(2048 * 12);
    this.sp = new Float64Array(64);
  }
  _grow(n) {
    const copy = (T, old) => { const a = new T(n); if (old) a.set(old); return a; };
    this.kind = copy(Uint8Array, this.kind); this.layer = copy(Float32Array, this.layer); this.depth = copy(Float64Array, this.depth);
    this.off = copy(Int32Array, this.off); this.np = copy(Uint8Array, this.np); this.shade = copy(Int8Array, this.shade); this.hgt = copy(Float32Array, this.hgt);
    this.order = new Int32Array(n); this.tmp = new Int32Array(n);
    const mat = this.mat || [], opt = this.opt || []; mat.length = n; opt.length = n; this.mat = mat; this.opt = opt;
    this.cap_ = n;
  }
  begin(cam) { this.cam = cam; this.count = 0; this.dn = 0; this.clip = null; this.floorZ = null; }
  _item(kind, layer, mat, shade, opt, nd) {
    if (this.count === this.cap_) this._grow(this.cap_ * 2);
    if (this.dn + nd > this.D.length) { const d = new Float64Array(this.D.length * 2); d.set(this.D); this.D = d; }
    const i = this.count++;
    this.kind[i] = kind; this.layer[i] = layer; this.mat[i] = mat; this.shade[i] = shade; this.opt[i] = opt || NO; this.off[i] = this.dn; this.np[i] = 0; this.hgt[i] = 0;
    this.dn += nd;
    return i;
  }
  _in(x, y) { const c = this.clip; return !c || (x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1); }

  box(x0, x1, y0, y1, z0, z1, mat, layer, o) {
    const c = this.clip, cam = this.cam;
    if (c) {
      if (x1 <= c.x0 || x0 >= c.x1 || y1 <= c.y0 || y0 >= c.y1) return;
      if (x0 < c.x0) x0 = c.x0; if (x1 > c.x1) x1 = c.x1; if (y0 < c.y0) y0 = c.y0; if (y1 > c.y1) y1 = c.y1;
    }
    o = o || NO;
    const i = this._item(BOX, layer, mat, 0, o, 6), D = this.D, k = this.off[i];
    D[k] = x0; D[k + 1] = x1; D[k + 2] = y0; D[k + 3] = y1; D[k + 4] = z0; D[k + 5] = z1;
    if (this.floorZ !== null && o.cast !== false && cam.sp > 0.49 && z1 > this.floorZ) {
      const h = Math.min(63, (z1 - this.floorZ) / cam.s);
      if (h >= 1) this.hgt[i] = h;
    }
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    this.depth[i] = (z0 + z1) / 2 * cam.sp + (mx * cam.sy + my * cam.cy) * cam.cp;
  }
  // The same box and sphere for a loop over thousands of marks, with no number passed through a call (a fraction
  // passed to a call that is not inlined is boxed: six boxed numbers a box). boxBegin returns the place k in P.D:
  // the caller writes x0, x1, y0, y1, z0, z1 at D[k..k+5] (read P.D after boxBegin, it can grow) and calls boxEnd.
  // sphBegin: x, y, z, r at D[k..k+3], then sphEnd. The clip, the key shadow height and the depth are as in box/sphere.
  boxBegin(mat, layer, o) { const i = this._item(BOX, layer, mat, 0, o || NO, 6); this.cur = i; return this.off[i]; }
  boxEnd() {
    const i = this.cur, D = this.D, k = this.off[i], c = this.clip, cam = this.cam, o = this.opt[i];
    if (c) {
      if (D[k + 1] <= c.x0 || D[k] >= c.x1 || D[k + 3] <= c.y0 || D[k + 2] >= c.y1) { this.count--; this.dn = k; return; }
      if (D[k] < c.x0) D[k] = c.x0; if (D[k + 1] > c.x1) D[k + 1] = c.x1; if (D[k + 2] < c.y0) D[k + 2] = c.y0; if (D[k + 3] > c.y1) D[k + 3] = c.y1;
    }
    const z1 = D[k + 5];
    if (this.floorZ !== null && o.cast !== false && cam.sp > 0.49 && z1 > this.floorZ) {
      const h = Math.min(63, (z1 - this.floorZ) / cam.s);
      if (h >= 1) this.hgt[i] = h;
    }
    this.depth[i] = (D[k + 4] + z1) / 2 * cam.sp + ((D[k] + D[k + 1]) / 2 * cam.sy + (D[k + 2] + D[k + 3]) / 2 * cam.cy) * cam.cp;
  }
  sphBegin(mat, layer, shade, o) { const i = this._item(SPH, layer, mat, shade, o, 4); this.cur = i; return this.off[i]; }
  sphEnd() {
    const i = this.cur, D = this.D, k = this.off[i], c = this.clip, cam = this.cam;
    if (c && !(D[k] >= c.x0 && D[k] <= c.x1 && D[k + 1] >= c.y0 && D[k + 1] <= c.y1)) { this.count--; this.dn = k; return; }
    this.depth[i] = D[k + 2] * cam.sp + (D[k] * cam.sy + D[k + 1] * cam.cy) * cam.cp;
  }
  // A quad the same way: quadBegin returns k, the caller writes the four corners (x, y, z each) at D[k..k+11], then quadEnd.
  quadBegin(mat, layer, shade, o) { const i = this._item(POLY, layer, mat, shade, o, 24); this.cur = i; return this.off[i]; }
  quadEnd() {
    const i = this.cur, D = this.D, k = this.off[i], cam = this.cam, c = this.clip;
    let w = 0;
    for (let q = 0; q < 12; q += 3) {
      const x = D[k + q], y = D[k + q + 1];
      if (c && !(x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1)) { this.count--; this.dn = k; return; }
      w += D[k + q + 2] * cam.sp + (x * cam.sy + y * cam.cy) * cam.cp;
    }
    this.np[i] = 4; this.depth[i] = w / 4;
  }
  // A polygon in 3D: begin, 3 to 8 points, end.
  polyBegin(mat, layer, shade, o) { this.cur = this._item(POLY, layer, mat, shade, o, 24); this.curOk = true; this.curW = 0; }
  v(x, y, z) {
    const i = this.cur, n = this.np[i];
    if (n >= 8) return;
    if (!this._in(x, y)) this.curOk = false;
    const D = this.D, k = this.off[i] + n * 3, cam = this.cam;
    D[k] = x; D[k + 1] = y; D[k + 2] = z; this.np[i] = n + 1;
    this.curW += z * cam.sp + (x * cam.sy + y * cam.cy) * cam.cp;
  }
  polyEnd() {
    const i = this.cur, n = this.np[i];
    if (!this.curOk || n < 3) { this.count--; this.dn = this.off[i]; return; }
    this.depth[i] = this.curW / n;
  }
  quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, mat, layer, shade, o) {
    this.polyBegin(mat, layer, shade, o); this.v(ax, ay, az); this.v(bx, by, bz); this.v(cx, cy, cz); this.v(dx, dy, dz); this.polyEnd();
  }
  // Sphere (lit atom) or a flat disc (o.flat). x,y,z centre, r radius (nm).
  sphere(x, y, z, r, mat, layer, shade, o) {
    if (!this._in(x, y)) return;
    const i = this._item(SPH, layer, mat, shade, o, 4), D = this.D, k = this.off[i], cam = this.cam;
    D[k] = x; D[k + 1] = y; D[k + 2] = z; D[k + 3] = r;
    this.depth[i] = z * cam.sp + (x * cam.sy + y * cam.cy) * cam.cp;
  }
  // Capsule between two 3D points. width in nm.
  cap(ax, ay, az, bx, by, bz, wNm, mat, layer, shade, o) {
    if (!this._in(ax, ay) || !this._in(bx, by)) return;
    const i = this._item(CAP, layer, mat, shade, o, 7), D = this.D, k = this.off[i], cam = this.cam;
    D[k] = ax; D[k + 1] = ay; D[k + 2] = az; D[k + 3] = bx; D[k + 4] = by; D[k + 5] = bz; D[k + 6] = wNm;
    this.depth[i] = ((az + bz) * cam.sp + ((ax + bx) * cam.sy + (ay + by) * cam.cy) * cam.cp) / 2;
  }

  _less(a, b) { const la = this.layer[a], lb = this.layer[b]; return la < lb || (la === lb && this.depth[a] <= this.depth[b]); }
  _sort() {
    const n = this.count; let a = this.order, b = this.tmp;
    for (let i = 0; i < n; i++) a[i] = i;
    for (let w = 1; w < n; w *= 2) {
      for (let lo = 0; lo < n; lo += 2 * w) {
        const mid = Math.min(lo + w, n), hi = Math.min(lo + 2 * w, n);
        let i = lo, j = mid, k = lo;
        while (i < mid && j < hi) b[k++] = this._less(a[i], a[j]) ? a[i++] : a[j++];
        while (i < mid) b[k++] = a[i++];
        while (j < hi) b[k++] = a[j++];
      }
      const t = a; a = b; b = t;
    }
    this.order = a; this.tmp = b;
  }

  // Sort and write the records into `out` (an array) from `arena`. Returns the number written.
  flush(arena, out) {
    this.arena = arena; this.out = out;
    const before = count(out);
    this._sort();
    for (let q = 0; q < this.count; q++) {
      const i = this.order[q], k = this.kind[i];
      if (k === BOX) this._box(i); else if (k === POLY) this._poly(i); else if (k === SPH) this._sphere(i); else this._cap(i);
    }
    return count(out) - before;
  }

  // sp = this.sp, n screen points. Clip, round, drop empty shapes.
  // The height in px comes in this.eh, not as an argument: a fraction passed to a call that is not inlined is a
  // boxed number, one piece of garbage a record.
  _emit(n, mat, shade, o, receive, outline) {
    const hgt = this.eh;
    n = clipPoly(this.sp, n, -PAD, -PAD, SCREEN.w + PAD, SCREEN.h + PAD);
    if (n < 3) return;
    const pts = CLIP_OUT;
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (let i = 0; i < n; i++) {
      const x = pts[i * 2] = R(pts[i * 2]), y = pts[i * 2 + 1] = R(pts[i * 2 + 1]);
      if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
    const w = maxx - minx, h = maxy - miny;
    if (w < 1 && h < 1) return;
    const rp = ramp(mat, this.cam.pal);
    const sh = shade < 0 ? 0 : shade > 3 ? 3 : shade;
    const col = rp[sh];
    const rec = this.arena.rec();
    rec.mask = outline && Math.min(w, h) >= (o.minOutline || 5) ? 'outline' : 'none';
    // emisRamp n: the glow is step n of the material's ramp in the palette of this frame.
    rec.emissive = o.emisRamp !== undefined ? emis(rp[o.emisRamp], o.emisK) : null;
    // The colour is exact: the ramp is this one colour, so the light pass cannot move it. A face that takes the key
    // shadow (receive) has the two darker steps under its colour, and step 255 puts full light on the top one.
    rec.palette = col; rec.ramp = receive && sh > 0 ? rampOf(rp[Math.max(0, sh - 2)], rp[sh - 1], col) : flatRamp(col); rec.step = 255;
    if (hgt >= 1) rec.height = R(hgt);
    rec.x = (minx + maxx) / 2; rec.y = (miny + maxy) / 2;
    // Axis aligned rectangle: use rbox.
    if (n === 4 && isRect(pts)) { rec.w = Math.max(1, w); rec.h = Math.max(1, h); this.out.push(rec); return; }
    rec.w = w; rec.h = h;
    const m = n > 8 ? 8 : n, p = this.arena.pts(rec, m * 2), step = n / m;
    for (let i = 0; i < m; i++) { const k = n > 8 ? Math.floor(i * step) : i; p[i * 2] = pts[k * 2] - rec.x; p[i * 2 + 1] = pts[k * 2 + 1] - rec.y; }
    this.out.push(rec);
  }

  _box(i) {
    const c = this.cam, D = this.D, k = this.off[i], o = this.opt[i];
    const x0 = D[k], x1 = D[k + 1], y0 = D[k + 2], y1 = D[k + 3], z0 = D[k + 4], z1 = D[k + 5];
    // Cheap reject by the projected bounds of the 8 corners.
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (let q = 0; q < 8; q++) {
      const x = q & 1 ? x1 : x0, y = q & 2 ? y1 : y0, z = q & 4 ? z1 : z0;
      const px = c.ax + (x * c.cy - y * c.sy) / c.s, py = c.ay + (-z * c.cp + (x * c.sy + y * c.cy) * c.sp) / c.s;
      if (px < minx) minx = px; if (px > maxx) maxx = px; if (py < miny) miny = py; if (py > maxy) maxy = py;
    }
    if (maxx < -PAD || minx > SCREEN.w + PAD || maxy < -PAD || miny > SCREEN.h + PAD) return;
    if (maxx - minx < 0.6 && maxy - miny < 0.6) return;
    const sp = this.sp, mat = this.mat[i], hgt = this.hgt[i];
    // A box thinner than a third of a px is a flat mark: only its top face is drawn.
    const nf = (z1 - z0) / c.s < 0.34 ? 1 : 6;
    for (let f = 0; f < nf; f++) {
      const n = FACE_N[f];
      if (facing(c, n[0], n[1], n[2]) <= 1e-4) continue;
      const fc = FACE_C[f];
      for (let q = 0; q < 4; q++) {
        const b = fc[q], x = b & 1 ? x1 : x0, y = b & 2 ? y1 : y0, z = b & 4 ? z1 : z0;
        sp[q * 2] = c.ax + (x * c.cy - y * c.sy) / c.s; sp[q * 2 + 1] = c.ay + (-z * c.cp + (x * c.sy + y * c.cy) * c.sp) / c.s;
      }
      let shade = o.shade !== undefined ? o.shade : FACE_SH[f];
      if (f === 0 && o.topShade !== undefined) shade = o.topShade;
      else if (f === 1 && o.yShade !== undefined) shade = o.yShade;
      else if (f === 3 && o.xShade !== undefined) shade = o.xShade;
      this.eh = hgt; this._emit(4, mat, shade, o, !!o.receive && f === 0, o.outline !== false);
    }
  }

  _poly(i) {
    const c = this.cam, D = this.D, k = this.off[i], o = this.opt[i], n = this.np[i];
    if (o.ny ? c.cp <= 1e-4 : c.sp <= 1e-4) return;
    const sp = this.sp;
    for (let q = 0; q < n; q++) {
      const x = D[k + q * 3], y = D[k + q * 3 + 1], z = D[k + q * 3 + 2];
      sp[q * 2] = c.ax + (x * c.cy - y * c.sy) / c.s; sp[q * 2 + 1] = c.ay + (-z * c.cp + (x * c.sy + y * c.cy) * c.sp) / c.s;
    }
    this.eh = 0; this._emit(n, this.mat[i], this.shade[i], o, !!o.receive, !!o.outline);
  }

  _sphere(i) {
    const c = this.cam, D = this.D, k = this.off[i], o = this.opt[i];
    const p = project(c, D[k], D[k + 1], D[k + 2]);
    const d = 2 * D[k + 3] / c.s;
    if (d < 1.2 || p[0] < -d || p[0] > SCREEN.w + d || p[1] < -d || p[1] > SCREEN.h + d) return;
    const rp = ramp(this.mat[i], c.pal), rec = this.arena.rec();
    rec.type = 'circle'; rec.x = R(p[0]); rec.y = R(p[1]); rec.w = rec.h = Math.max(2, R(d));
    rec.palette = rp[this.shade[i]];
    if (o.flat) rec.ramp = flatRamp(rec.palette); else { rec.ramp = rp; rec.normalMode = 'sdf'; rec.bevel = Math.max(1, d / 3); }
    rec.emissive = o.emisColor ? emis(o.emisColor, o.emisK) : null;
    rec.mask = o.outline ? 'outline' : 'none';
    this.out.push(rec);
  }

  _cap(i) {
    const c = this.cam, D = this.D, k = this.off[i], o = this.opt[i];
    const a = project(c, D[k], D[k + 1], D[k + 2]); const ax = a[0], ay = a[1];
    const b = project(c, D[k + 3], D[k + 4], D[k + 5]); const bx = b[0], by = b[1];
    const len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    const th = Math.max(1, R(D[k + 6] / c.s));
    if (len < 1) return;
    if ((ax < -20 && bx < -20) || (ax > SCREEN.w + 20 && bx > SCREEN.w + 20) || (ay < -20 && by < -20) || (ay > SCREEN.h + 20 && by > SCREEN.h + 20)) return;
    const rp = ramp(this.mat[i], c.pal), col = rp[this.shade[i]], rec = this.arena.rec();
    rec.type = 'capsule'; rec.x = R((ax + bx) / 2); rec.y = R((ay + by) / 2); rec.w = Math.max(1, R(len)); rec.h = th;
    rec.rot = Math.atan2(by - ay, bx - ax); rec.palette = col; rec.ramp = flatRamp(col);
    rec.emissive = o.emisRamp !== undefined ? emis(rp[o.emisRamp], o.emisK) : null;
    this.out.push(rec);
  }
}

function isRect(p) {
  // p = 4 points, flat. True when the shape is an axis aligned rectangle.
  const x0 = p[0], y0 = p[1];
  // Each side runs along one axis: two corners that follow each other share x or y, and not both.
  for (let i = 0; i < 4; i++) { const j = (i + 1) & 3; if ((p[i * 2] === p[j * 2]) === (p[i * 2 + 1] === p[j * 2 + 1])) return false; }
  let x1 = x0, y1 = y0;
  for (let i = 1; i < 4; i++) {
    const x = p[i * 2], y = p[i * 2 + 1];
    if (x !== x0) { if (x1 !== x0 && x !== x1) return false; x1 = x; }
    if (y !== y0) { if (y1 !== y0 && y !== y1) return false; y1 = y; }
  }
  return true;
}
export { SH };
