// World UI drawn at low res so it shares the pixel grid: health bars, mana strips, level numbers
// and damage numbers in a 3x5 font. Positions are projected on the CPU with the snapped
// view-projection and rounded to whole texels, so bars move with their units in the low-res image.
// Bar: { x, y, z, hp 0..1, mana 0..1 (optional), team:'ally'|'enemy'|'self' or color, w (px, default 14), level,
//   alpha (0..1, default 1; R5 P5E: bars of units in a teamfight crowd draw at 0.5),
//   name (optional, heroes; playtest "who the heroes are"): the hero's short name in capitals, drawn on an ink
//   plate over the bar in nameColor; short: the 3-letter form; prio: higher keeps the full name where plates
//   overlap; self: the player's own hero (gold plate frame and a gold marker over it) }
// Name labels are laid out after every bar is projected: by prio, each plate takes the first free place of
// full name, full name one plate higher, short name, short name higher; with none free it draws short at
// FADE_ALPHA. Every plate is kept inside the view. lastLabels() reads the layout of the last build.
// Number: { x, y, z, text (string or number), color, dx, dy (whole low-res px from the point, y up; default 0),
//   scale (1 or 2: glyph pixel size; default 1) }. Hit numbers (P3B) sit dy px above their unit's bar.
import { program, track } from '../gl/index.js';
import { hex } from '../core/color.js';
import { RECT_VS, RECT_FS } from './shaders/effects.glsl.js';
import { FRAME_BINDING } from './shaders/common.glsl.js';

export const RECT_FLOATS = 8;
// BIBLE 10 UI colors.
// Colors are Float32Arrays: reading a plain array of doubles from more than one place boxed each
// value (CR-perf R0b 9).
const rgb = (h) => Float32Array.from(hex(h));
const C = {
  ink: rgb('#0b0e24'), empty: rgb('#2a2230'), ally: rgb('#5fd85f'), enemy: rgb('#ff4b4b'), self: rgb('#ffe066'),
  mana: rgb('#4a8aff'), text: rgb('#f2ead8'), gold: rgb('#ffe066'),
};
// 3x5 glyphs, rows top to bottom, 3 bits each (4 = left).
export const FONT3X5 = {
  0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 3, 1, 7], 4: [5, 5, 7, 1, 1],
  5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 2, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7],
  '+': [0, 2, 7, 2, 0], '-': [0, 0, 7, 0, 0], '!': [2, 2, 2, 0, 2],
};
// Capitals for the hero name labels, 5 rows of '#' and '.'; 3 px wide but M and W (5) and N (4), so the
// names keep the bars' 3x5 pixel scale (BIBLE 13 numbers) and read at the default zoom.
const L5 = (s) => s.split(' ');
export const LETTERS3X5 = {
  A: L5('.#. #.# ### #.# #.#'), B: L5('##. #.# ##. #.# ##.'), C: L5('.## #.. #.. #.. .##'), D: L5('##. #.# #.# #.# ##.'),
  E: L5('### #.. ##. #.. ###'), F: L5('### #.. ##. #.. #..'), G: L5('.## #.. #.# #.# .##'), H: L5('#.# #.# ### #.# #.#'),
  I: L5('### .#. .#. .#. ###'), J: L5('..# ..# ..# #.# .#.'), K: L5('#.# #.# ##. #.# #.#'), L: L5('#.. #.. #.. #.. ###'),
  M: L5('#...# ##.## #.#.# #...# #...#'), N: L5('#..# ##.# #.## #..# #..#'), O: L5('.#. #.# #.# #.# .#.'),
  P: L5('##. #.# ##. #.. #..'), Q: L5('.#. #.# #.# ##. .##'), R: L5('##. #.# ##. #.# #.#'), S: L5('.## #.. .#. ..# ##.'),
  T: L5('### .#. .#. .#. .#.'), U: L5('#.# #.# #.# #.# ###'), V: L5('#.# #.# #.# #.# .#.'),
  W: L5('#...# #...# #.#.# ##.## #...#'), X: L5('#.# #.# .#. #.# #.#'), Y: L5('#.# #.# .#. .#. .#.'), Z: L5('### ..# .#. #.. ###'),
};
const letterW = (ch) => { const g = LETTERS3X5[ch]; return g ? g[0].length : 3; };
// Width of a label text in base px (1 px between letters). n: the letters drawn (the short form is a prefix).
export function labelWidth(t, n = t.length) {
  let w = 0;
  for (let i = 0; i < n && i < t.length; i++) w += letterW(t[i]) + 1;
  return Math.max(0, w - 1);
}
export const LABEL_H = 7, LABEL_GAP = 1, FADE_ALPHA = 0.4, SHORT_N = 3, MAX_LABELS = 32;

// Rect writer state, kept at module level so a frame allocates nothing (CR-perf R0a 3): rects go
// straight into a Float32Array that grows by doubling; digits are drawn from numbers without
// String(); projection writes into a reused pair. CR-perf R0b 9: the pair is a Float64Array (a plain
// array boxed each double it was given, about 7 KB a frame) and rect positions are whole numbers.
let wData = new Float32Array(256 * RECT_FLOATS), wN = 0;
// R5 P5E: rect alpha in a typed slot. A module `let` set to a fraction (0.5) boxed a heap number on each
// write (about 1.7 KB a frame in render.e2e); a Float32Array element stores the double unboxed.
const RA = new Float32Array(1); RA[0] = 1;
const P = new Float64Array(2);
const DIG = new Int8Array(12);
const RES = { data: wData, count: 0 };
const hexCache = new Map();
const colorOf = (c, fallback) => {
  if (!c) return fallback;
  if (typeof c !== 'string') {
    if (c instanceof Float32Array) return c;
    let v = hexCache.get(c);                        // a caller's [r, g, b]: one typed copy per array
    if (!v) { v = Float32Array.from(c); hexCache.set(c, v); }
    return v;
  }
  if (C[c]) return C[c];
  let v = hexCache.get(c);
  if (!v) { v = rgb(c); hexCache.set(c, v); }
  return v;
};
function grow() {
  const d = new Float32Array(wData.length * 2);
  d.set(wData);
  wData = d;
}
// Bars and numbers are laid out in base texels (size.js): each base texel is M texels, drawn from the
// anchor (OX, OY), so a finer target keeps their size on screen and their 1-texel ink edges grow with them.
let M = 1, OX = 0, OY = 0;
function rect(x, y, w, h, c) {
  if ((wN + 1) * RECT_FLOATS > wData.length) grow();
  const o = wN * RECT_FLOATS, D = wData;
  wN++;
  D[o] = x * M + OX; D[o + 1] = y * M + OY; D[o + 2] = w * M; D[o + 3] = h * M; D[o + 4] = c[0]; D[o + 5] = c[1]; D[o + 6] = c[2]; D[o + 7] = RA[0];
}

// Pure: build rects (camera.px: texels a base texel, default 1). project(x, y, z, out) -> out [px, py] low-res pixels, GL orientation (y up).
// (A project that ignores out and returns a new array also works.) project may also be a camera
// { m: view-projection (16 numbers, column-major), w, h: low-res size }: then the point is projected
// here, which allocates nothing (CR-perf R0b 9: passing a unit's x, y, z to a function boxed the
// three doubles, about 7 KB a frame for 200 bars).
// -> { data: Float32Array, count } (one reused object). data is the module's buffer; `out` is accepted for
// the old signature and ignored.
// Projection by a camera object into P, the same math as index.js projectLow.
// It takes the bar or number object, not its x, y, z: doubles passed to a call that is not inlined are
// boxed (heap numbers), loaded here they stay unboxed.
function projectCam(cam, o) {
  const m = cam.m, x = o.x, y = o.y, z = o.z;
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  P[0] = Math.floor((cx / cw * 0.5 + 0.5) * cam.w); P[1] = Math.floor((cy / cw * 0.5 + 0.5) * cam.h);
  return P;
}

// Projection by a function: its result is copied into P, so the rect code below reads P only (one
// array type at every load; with mixed types V8 boxed the positions again, about 6 KB a frame).
function projectFn(project, x, y, z) {
  const r = project(x, y, z, P);
  if (r !== P) { P[0] = r[0]; P[1] = r[1]; }
}

// One bar (or one number) at the point in P.
// P (texels) -> P in base texels, the remainder in OX, OY.
function toBase() {
  if (M === 1) { OX = 0; OY = 0; return; }
  const ax = P[0], ay = P[1];
  P[0] = Math.round(ax / M); P[1] = Math.round(ay / M);
  OX = ax - P[0] * M; OY = ay - P[1] * M;
}
function barAt(b) {
  toBase();
  const w = (b.w || 14) | 0, h = 2;
  const x = Math.round(P[0] - w / 2) | 0, y = Math.round(P[1]) | 0;
  const col = colorOf(b.team, C.ally);
  const hasMana = b.mana !== undefined;
  RA[0] = b.alpha === undefined ? 1 : b.alpha;
  const fh = h + (hasMana ? 1 : 0);
  rect(x - 1, y - 1 - (hasMana ? 1 : 0), w + 2, fh + 2, C.ink);
  rect(x, y, w, h, C.empty);
  const fill = Math.max(0, Math.min(w, Math.round((b.hp ?? 1) * w))) | 0;
  if (fill) rect(x, y, fill, h, col);
  if (hasMana) {
    rect(x, y - 1, w, 1, C.empty);
    const m = Math.max(0, Math.min(w, Math.round(b.mana * w))) | 0;
    if (m) rect(x, y - 1, m, 1, C.mana);
  }
  if (b.level !== undefined) glyphs(b.level, x - 5, y - 1 - (hasMana ? 1 : 0), C.text);
  RA[0] = 1;
}
function numberAt(n) {
  toBase();
  const c = colorOf(n.color, C.text);
  const len = textLength(n.text);
  const sc = n.scale === 2 ? 2 : 1;
  const x = Math.round(P[0] - (len * 4 - 1) * sc / 2 + (n.dx || 0)) | 0, y = Math.round(P[1] + (n.dy || 0)) | 0;
  gScale = sc;
  glyphs(n.text, x + 1, y - 1, C.ink); // 1 px ink shadow
  glyphs(n.text, x, y, c);
  gScale = 1;
}

// Name labels (typed state, no allocation a frame): per label its bar, anchor (base px, GL y up), the
// texel remainder, width full and short, and the layout result (x, y bottom-left, n letters, alpha).
const LB = new Int32Array(MAX_LABELS), LX = new Float64Array(MAX_LABELS), LY = new Float64Array(MAX_LABELS);
const LOX = new Float64Array(MAX_LABELS), LOY = new Float64Array(MAX_LABELS), LW = new Float64Array(MAX_LABELS), LS = new Float64Array(MAX_LABELS);
const LP = new Float64Array(MAX_LABELS), ORD = new Int32Array(MAX_LABELS);
const RX = new Float64Array(MAX_LABELS), RY = new Float64Array(MAX_LABELS), RW = new Float64Array(MAX_LABELS), RN = new Int32Array(MAX_LABELS), RA2 = new Float32Array(MAX_LABELS);
let lN = 0, vW = 0, vH = 0;
// LU: base px a label pixel (camera.lpx texels a label pixel / M; at least 1): names stay 12 css px tall or
// more on phones, where a base px is small (renderer: uiCam.lpx).
let LU = 1;
// The last build's labels, for checks: [{ text, n, x, y, w, h (texels, GL y up, the plate), alpha, self, color }].
const LAST = [];
export function lastLabels() { return LAST; }
// A unit whose bar is off the view gets no label (a plate kept at the edge would point at nobody).
function noteLabel(b) {
  if (lN >= MAX_LABELS || P[0] < 0 || P[1] < 0 || P[0] > vW / M || P[1] > vH / M) return false;
  const k = lN++;
  LB[k] = -1; LX[k] = P[0]; LY[k] = P[1]; LOX[k] = OX; LOY[k] = OY;
  LW[k] = labelWidth(b.name) * LU; LS[k] = labelWidth(b.name, SHORT_N) * LU; LP[k] = b.prio || 0;
  return true;
}
// A plate (x, y bottom-left, w + 2 LU by LABEL_H LU, base px) overlaps a placed one (1 px apart at least)?
function busy(x, y, w, upto) {
  const pw = 2 * LU, ph = LABEL_H * LU;
  for (let j = 0; j < upto; j++) {
    const k = ORD[j];
    if (RN[k] === 0) continue;
    if (x <= RX[k] + RW[k] + pw && RX[k] <= x + w + pw && y <= RY[k] + ph && RY[k] <= y + ph) return true;
  }
  return false;
}
const clampI = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
// Candidate places of a plate, tried in order: centred, half a plate left, half right, one plate higher;
// first with the full name, then with the short one.
const TRY_DX = [0, -0.5, 0.5, 0], TRY_UP = [0, 0, 0, 1];
// A whole number of texels (label pixels are LU base px; positions snap so letters keep whole texels).
const snap = (v) => Math.round(v / LU) * LU;
function layLabels() {
  for (let k = 0; k < lN; k++) ORD[k] = k;
  for (let a = 1; a < lN; a++) { const v = ORD[a]; let b = a - 1; while (b >= 0 && LP[ORD[b]] < LP[v]) { ORD[b + 1] = ORD[b]; b--; } ORD[b + 1] = v; }
  const pw = 2 * LU, ph = LABEL_H * LU, gap = LABEL_GAP * LU;
  const maxX = Math.floor(vW / M) - 2, maxY = Math.floor(vH / M) - 2 - ph;
  for (let j = 0; j < lN; j++) {
    const k = ORD[j];
    RN[k] = 0;
    let placed = false;
    for (let t = 0; t < 8 && !placed; t++) {
      const short = t >= 4, w = short ? LS[k] : LW[k], c = t & 3;
      const x = snap(clampI(LX[k] - (w + pw) / 2 + TRY_DX[c] * (w + pw + gap), 2, maxX - w - pw));
      const y = snap(clampI(Math.round(LY[k]) + 4 + TRY_UP[c] * (ph + gap), 2, maxY));
      if (busy(x, y, w, j)) continue;
      RX[k] = x; RY[k] = y; RW[k] = w; RN[k] = short ? -SHORT_N : 1; RA2[k] = 1; placed = true;
    }
    if (!placed) {
      const w = LS[k];
      RX[k] = snap(clampI(LX[k] - (w + pw) / 2, 2, maxX - w - pw)); RY[k] = snap(clampI(Math.round(LY[k]) + 4, 2, maxY)); RW[k] = w; RN[k] = -SHORT_N; RA2[k] = FADE_ALPHA;
    }
  }
}
function drawLetters(t, n, x, y, c) {
  let cx = x;
  for (let i = 0; i < n && i < t.length; i++) {
    const g = LETTERS3X5[t[i]];
    if (g) for (let row = 0; row < 5; row++) { const r = g[row]; for (let col = 0; col < r.length; col++) if (r.charCodeAt(col) === 35) rect(cx + col * LU, y + (4 - row) * LU, LU, LU, c); }
    cx += ((g ? g[0].length : 3) + 1) * LU;
  }
}
function drawLabels(bars) {
  LAST.length = 0;
  const u = LU, ph = LABEL_H * u;
  for (let k = 0; k < lN; k++) {
    const b = bars[LB[k]], n = RN[k] < 0 ? -RN[k] : b.name.length, x = RX[k], y = RY[k], w = RW[k], pw = w + 2 * u;
    OX = LOX[k]; OY = LOY[k];
    RA[0] = RA2[k] * (b.alpha === undefined ? 1 : Math.max(0.6, b.alpha));
    const col = colorOf(b.nameColor, C.text);
    rect(x, y, pw, ph, C.ink);
    if (b.self) {
      // the player's own hero: a gold frame round the plate and a gold marker (5 x 3, pointing down) over it
      rect(x - u, y - u, pw + 2 * u, u, C.gold); rect(x - u, y + ph, pw + 2 * u, u, C.gold);
      rect(x - u, y, u, ph, C.gold); rect(x + pw, y, u, ph, C.gold);
      const mx = x + snap(pw / 2) - u / 2, top = y + ph + u;
      rect(mx - 3 * u, top + 2 * u, 7 * u, u, C.ink); rect(mx - 2 * u, top + 3 * u, 5 * u, u, C.ink);
      rect(mx - 2 * u, top + 2 * u, 5 * u, u, C.gold); rect(mx - u, top + u, 3 * u, u, C.gold); rect(mx, top, u, u, C.gold);
    }
    drawLetters(b.name, n, x + u, y + u, col);
    RA[0] = 1;
    if (LAST.length < MAX_LABELS) {
      // checks only: one record per label (the strings already exist; the record is reused)
      const r = LAST_POOL[LAST.length] || (LAST_POOL[LAST.length] = { text: '', n: 0, x: 0, y: 0, w: 0, h: 0, alpha: 1, self: false, color: null });
      r.text = b.name; r.n = n; r.x = x * M + OX; r.y = y * M + OY; r.w = pw * M; r.h = ph * M; r.alpha = RA2[k]; r.self = !!b.self; r.color = b.nameColor;
      LAST.push(r);
    }
  }
}
const LAST_POOL = [];

export function buildWorldUI(bars, numbers, project, out) {
  wN = 0; lN = 0;
  const cam = typeof project === 'function' ? null : project;
  M = cam && cam.px > 1 ? cam.px | 0 : 1;
  vW = cam ? cam.w : 1e6; vH = cam ? cam.h : 1e6;
  LU = cam && cam.lpx > M ? cam.lpx / M : 1;
  if (bars) for (let k = 0; k < bars.length; k++) {
    const b = bars[k];
    if (cam) projectCam(cam, b); else projectFn(project, b.x, b.y, b.z);
    barAt(b);
    if (b.name && noteLabel(b)) LB[lN - 1] = k;
  }
  if (lN) { layLabels(); drawLabels(bars); } else LAST.length = 0;
  if (numbers) for (let k = 0; k < numbers.length; k++) {
    const n = numbers[k];
    if (cam) projectCam(cam, n); else projectFn(project, n.x, n.y, n.z);
    numberAt(n);
  }
  RES.data = wData; RES.count = wN;
  return RES;
}

// Glyph rows of one character (number 0..9 or a font key).
function glyph(ch) { return FONT3X5[ch]; }
let gScale = 1; // glyph pixel size (numbers with scale 2)
function drawGlyph(g, x, y, c) {
  const k = gScale;
  if (g) for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) {
    if (g[row] & (4 >> col)) rect(x + col * k, y + (4 - row) * k, k, k, c);
  }
}
// Digits of a whole number into DIG (most significant first), with a leading '-' marker (-1).
function digits(v) {
  let n = 0;
  let a = Math.round(v);
  const neg = a < 0;
  if (neg) a = -a;
  do { DIG[n++] = a % 10; a = Math.floor(a / 10); } while (a > 0 && n < 11);
  if (neg) DIG[n++] = -1;
  // reverse
  for (let i = 0, j = n - 1; i < j; i++, j--) { const t = DIG[i]; DIG[i] = DIG[j]; DIG[j] = t; }
  return n;
}
function textLength(t) { return typeof t === 'number' ? digits(t) : String(t).length; }
// Draw a string or number; (x, y) is the bottom-left of the glyph box.
function glyphs(t, x, y, c) {
  if (typeof t === 'number') {
    const n = digits(t);
    for (let i = 0; i < n; i++) drawGlyph(glyph(DIG[i] < 0 ? '-' : DIG[i]), x + i * 4 * gScale, y, c);
    return;
  }
  const s = typeof t === 'string' ? t : String(t);
  for (let i = 0; i < s.length; i++) drawGlyph(glyph(s[i]), x + i * 4 * gScale, y, c);
}

export function createWorldUIPass(gl) {
  let prog, vao, buf, cap = 0;
  return {
    build() {
      prog = program(gl, RECT_VS, RECT_FS, { name: 'worldui' });
      prog.block('Frame', FRAME_BINDING);
      buf = track(gl, 'buffer', gl.createBuffer());
      cap = 0;
      vao = track(gl, 'vao', gl.createVertexArray());
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      for (let k = 0; k < 2; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, RECT_FLOATS * 4, k * 16); gl.vertexAttribDivisor(k, 1); }
      gl.bindVertexArray(null);
    },
    draw(bars, numbers, project, stats) {
      if ((!bars || !bars.length) && (!numbers || !numbers.length)) return;
      const r = buildWorldUI(bars, numbers, project);
      if (!r.count) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      if (r.data.byteLength > cap) { cap = r.data.byteLength; gl.bufferData(gl.ARRAY_BUFFER, cap, gl.DYNAMIC_DRAW); }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, r.data, 0, r.count * RECT_FLOATS);
      gl.useProgram(prog.prog);
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, r.count);
      gl.bindVertexArray(null);
      if (stats) stats.draws++;
    },
  };
}
