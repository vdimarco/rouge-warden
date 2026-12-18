// World UI drawn at low res so it shares the pixel grid: health bars, mana strips, level numbers
// and damage numbers in a 3x5 font. Positions are projected on the CPU with the snapped
// view-projection and rounded to whole texels, so bars move with their units in the low-res image.
// Bar: { x, y, z, hp 0..1, mana 0..1 (optional), team:'ally'|'enemy'|'self' or color, w (px, default 14), level,
//   alpha (0..1, default 1; R5 P5E: bars of units in a teamfight crowd draw at 0.5),
//   name (optional, heroes; playtest "who the heroes are"): the hero's short name in capitals, drawn on an ink
//   plate over the bar in nameColor; short: the 3-letter form; prio: higher keeps the full name where plates
//   overlap; self: the player's own hero (gold plate frame and a gold marker over it) }
// Name labels are laid out after every bar is projected: by prio, each plate takes the first free place of
// full name (over the bar, half a plate left or right, one plate higher, higher and left or right), then the
// same places with the short name, then far places (full, then short); with none free, the place a passing
// HUD box (hint, banner, card) covers least, if under a third of the plate; with none of those it draws short at
// FADE_ALPHA where no whole plate covers it, else not at all (a covered plate showed 2 letters). A plate away
// from its bar gets a leader, a 1 px line in its colour down to the bar; leaders draw before every plate.
// Places under a HUD box (setLabelKeepOut, the last frame's HUD) are not free; the player's own
// plate only avoids the fixed HUD (the HUD's passing boxes move off it instead, main.js). Every plate is kept
// inside the view. Plates are opaque and draw last, so hit numbers never cover them; a number that would sit
// on a whole plate or on an earlier number moves up over it. The renderer draws all of this after the world
// passes (index.js worldUI). lastLabels() and lastNumbers() read the layout of the last build.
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
  '!': L5('.#. .#. .#. ... .#.'),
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
// BW: bar length factor, camera.bw (D / M): a bar w base texels long is round(w x BW) units of M texels,
// so its length on screen is the classic length at any D (graphics round 2: M = round(D) made bars 20%
// longer at 1080p, D 2.5 -> 3, and 11% shorter at 720p, D 2.25 -> 2).
let BW = 1;
// Texels a base texel for the world UI at detail D (graphics round 2): round(D), or floor(D) when round(D)
// is over 15% too large and floor(D) at most 25% too small (D 2.5: 2, not 3), so bars, numbers and the level
// glyph stay near their classic size and each of their pixels is a whole number of texels. Bars then take
// their length from BW = D / M (uiScale().bw).
export function uiScale(detail) {
  const d = Math.max(1, detail || 1);
  let m = Math.max(1, Math.round(d));
  const f = Math.floor(d);
  if (m / d > 1.15 && f >= 1 && f / d >= 0.75) m = f;
  return { px: m, bw: d / m };
}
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
  const w = Math.max(1, Math.round(((b.w || 14) | 0) * BW)), h = 2;
  const x = Math.round(P[0] - w / 2) | 0, y = Math.round(P[1]) | 0;
  const col = colorOf(b.team, C.ally);
  const hasMana = b.mana !== undefined;
  RA[0] = b.alpha === undefined ? 1 : b.alpha;
  const fh = h + (hasMana ? 1 : 0);
  rect(x - 1, y - 1 - (hasMana ? 1 : 0), w + 2, fh + 2, C.ink);
  rect(x, y, w, h, C.empty);
  const fill = Math.max(b.hp > 0 ? 1 : 0, Math.min(w, Math.round((b.hp ?? 1) * w))) | 0;
  if (fill) rect(x, y, fill, h, col);
  // Keep the health colour and add a gold cap for an in-range finishing blow.
  if (b.lastHit) {
    rect(x + w, y - 2, 5, h + 4, C.ink);
    rect(x + w + 1, y, 3, h, C.gold);
    rect(x + w + 2, y - 1, 1, h + 2, C.gold);
  }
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
  if (!len) return; // a blank pool entry (text ''): nothing to draw or keep clear of
  const sc = n.scale === 2 ? 2 : 1;
  const x = Math.round(P[0] - (len * 4 - 1) * sc / 2 + (n.dx || 0)) | 0;
  let y = Math.round(P[1] + (n.dy || 0)) | 0;
  y = clearOfLabels(x, y - 1, (len * 4) * sc + 1, 5 * sc + 1) + 1;
  if (numN < MAX_NUMS) {
    // checks only: the number's box in texels (GL y up), in a typed array (a double in an object field boxed)
    const o = numN++ * 4;
    NUMR[o] = x * M + OX; NUMR[o + 1] = (y - 1) * M + OY; NUMR[o + 2] = ((len * 4) * sc + 1) * M; NUMR[o + 3] = (5 * sc + 1) * M;
  }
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
const LSELF = new Uint8Array(MAX_LABELS), LLEAD = new Uint8Array(MAX_LABELS);
let lN = 0, vW = 0, vH = 0;
// HUD keep-out (setLabelKeepOut): rects in texels, GL y up (x0, y0, x1, y1), and 1 for a passing box (a
// banner, a hint, the card) the player's own plate does not avoid.
const MAX_KO = 48;
const KO = new Float64Array(MAX_KO * 4), KOT = new Uint8Array(MAX_KO);
let koN = 0;
// Set the HUD boxes labels keep out of (texels of the low-res target, GL y up); n rects from list
// [x0, y0, x1, y1, ...] with passing[k] 1 for a passing box. Kept until the next call.
export function setLabelKeepOut(list, passing, n) {
  koN = Math.min(MAX_KO, n | 0);
  for (let k = 0; k < koN * 4; k++) KO[k] = list[k];
  for (let k = 0; k < koN; k++) KOT[k] = passing ? passing[k] : 0;
}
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
  LSELF[k] = b.self ? 1 : 0;
  return true;
}
// A plate (base px, bottom-left x, y; w + 2 LU by LABEL_H LU, with the own marker over it) under a HUD box?
// skipPassing: passing boxes do not count (the own plate always; other plates in the second round).
function underHud(x, y, w, self, skipPassing = self) {
  const pw = 2 * LU, ph = (LABEL_H + (self ? 5 : 0)) * LU;
  const x0 = x * M + OXK, y0 = y * M + OYK, x1 = (x + w + pw) * M + OXK, y1 = (y + ph) * M + OYK;
  for (let k = 0; k < koN; k++) {
    if (skipPassing && KOT[k]) continue;
    const o = k * 4;
    if (x0 < KO[o + 2] && KO[o] < x1 && y0 < KO[o + 3] && KO[o + 1] < y1) return true;
  }
  return false;
}
// The share of a plate (as underHud) under the passing boxes (overlaps added up; at most 1).
function passingCover(x, y, w) {
  const x0 = x * M + OXK, y0 = y * M + OYK, x1 = (x + w + 2 * LU) * M + OXK, y1 = (y + LABEL_H * LU) * M + OYK;
  let a = 0;
  for (let k = 0; k < koN; k++) {
    if (!KOT[k]) continue;
    const o = k * 4, ox = Math.min(x1, KO[o + 2]) - Math.max(x0, KO[o]), oy = Math.min(y1, KO[o + 3]) - Math.max(y0, KO[o + 1]);
    if (ox > 0 && oy > 0) a += ox * oy;
  }
  return Math.min(1, a / ((x1 - x0) * (y1 - y0)));
}
let OXK = 0, OYK = 0; // the texel remainder of the label being placed
// A plate (x, y bottom-left, w + 2 LU by LABEL_H LU, base px) overlaps a placed one (a label pixel apart at
// least; the own plate's frame and marker count as part of it)?
function busy(x, y, w, upto) {
  const pw = 2 * LU, ph = LABEL_H * LU, g = LU;
  for (let j = 0; j < upto; j++) {
    const k = ORD[j];
    if (RN[k] === 0 || RA2[k] < 1) continue;
    const f = LSELF[k] ? LU : 0, top = LSELF[k] ? 5 * LU : 0;
    if (x < RX[k] + RW[k] + pw + f + g && RX[k] - f - g < x + w + pw && y < RY[k] + ph + top + g && RY[k] - f - g < y + ph) return true;
  }
  return false;
}
const clampI = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
// Candidate places of a plate, tried in order: centred, half a plate left, half right, one plate higher,
// higher and half left or right; first with the full name, then with the short one.
// Then a whole plate to the side, two plates higher, higher and a whole plate to the side, and last under
// the bar, over the hero's own head (with a leader).
// Playtest follow-up (a name cut to "HE" in a clump): fifteen far places come after those (two plates to the
// side, three plates higher), tried with the full name and then the short one, so a crowded label still finds
// a free place and is never covered.
// The last three sit under the hero's feet, for a hero just under a HUD panel at the top of the view.
const TRY_DX = [0, -0.5, 0.5, 0, -0.5, 0.5, -1, 1, 0, -1, 1, 0, -1, 1, -2, 2, -2, 2, 0, -1, 1, -2, 2, 0, 0, -1, 1];
const TRY_UP = [0, 0, 0, 1, 1, 1, 0, 0, 2, 1, 1, -1, 2, 2, 0, 0, 1, 1, 3, 3, 3, 2, 2, 4, -4, -4, -4];
const NTRY = TRY_DX.length, NEAR = 12;
// Order of tries: [place, short] as t -> near full, near short, far full, far short.
const tryC = (t) => (t < NEAR ? t : t < 2 * NEAR ? t - NEAR : t < NTRY + NEAR ? t - NEAR : t - NTRY);
const tryShort = (t) => (t >= NEAR && t < 2 * NEAR) || t >= NTRY + NEAR;
// (half a plate keeps a label pixel of the plate over the bar's centre; a whole plate clears the next place)
const tryX = (k, w, c, pw, gap, maxX) => snap(clampI(LX[k] - (w + pw) / 2 + TRY_DX[c] * (TRY_DX[c] * TRY_DX[c] >= 1 ? w + pw + gap : w + pw - 2 * LU), 2, maxX - w - pw));
const tryY = (k, c, ph, gap, top) => snap(clampI(Math.round(LY[k]) + (TRY_UP[c] < 0 ? -1 + TRY_UP[c] * (ph + gap) : 4 + TRY_UP[c] * (ph + gap)), 2, top));
// A whole number of texels (label pixels are LU base px; positions snap so letters keep whole texels).
const snap = (v) => Math.round(v / LU) * LU;
function layLabels() {
  for (let k = 0; k < lN; k++) ORD[k] = k;
  for (let a = 1; a < lN; a++) { const v = ORD[a]; let b = a - 1; while (b >= 0 && LP[ORD[b]] < LP[v]) { ORD[b + 1] = ORD[b]; b--; } ORD[b + 1] = v; }
  const pw = 2 * LU, ph = LABEL_H * LU, gap = LABEL_GAP * LU;
  const maxX = Math.floor(vW / M) - 2, maxY = Math.floor(vH / M) - 2 - ph;
  let selfK = -1;
  for (let j = 0; j < lN; j++) {
    const k = ORD[j];
    RN[k] = 0; RA2[k] = 0; LLEAD[k] = 0;
    OXK = LOX[k]; OYK = LOY[k];
    const self = LSELF[k] === 1, top = self ? maxY - 5 * LU : maxY;
    let placed = false;
    // the own plate stays over its bar unless the fixed HUD is there; the others also avoid passing boxes
    for (let t = 0; t < 2 * NTRY && !placed; t++) {
      const short = tryShort(t), w = short ? LS[k] : LW[k], c = tryC(t);
      const x = tryX(k, w, c, pw, gap, maxX), y = tryY(k, c, ph, gap, top);
      if (busy(x, y, w, j) || underHud(x, y, w, self)) continue;
      RX[k] = x; RY[k] = y; RW[k] = w; RN[k] = short ? -SHORT_N : 1; RA2[k] = 1; placed = true;
      LLEAD[k] = TRY_UP[c] !== 0 || TRY_DX[c] * TRY_DX[c] >= 1 ? 1 : 0;
    }
    // No place clear of plates and of every HUD box: the place (clear of plates and of the fixed HUD) that a
    // passing box (a hint, a banner, the card) covers least, when that box hides under a third of the plate.
    // The plate draws whole there and the passing box, on top, moves on; a faded 3-letter label could not be
    // read (integration review, 844x390: a fight between the move hint and the item hint).
    if (!placed && !self) {
      let bestT = -1, best = 1 / 3;
      for (let t = 0; t < 2 * NTRY; t++) {
        const short = tryShort(t), w = short ? LS[k] : LW[k], c = tryC(t);
        const x = tryX(k, w, c, pw, gap, maxX), y = tryY(k, c, ph, gap, top);
        if (busy(x, y, w, j) || underHud(x, y, w, false, true)) continue;
        const cov = passingCover(x, y, w);
        if (cov < best) { best = cov; bestT = t; }
      }
      if (bestT >= 0) {
        const short = tryShort(bestT), w = short ? LS[k] : LW[k], c = tryC(bestT);
        RX[k] = tryX(k, w, c, pw, gap, maxX); RY[k] = tryY(k, c, ph, gap, top); RW[k] = w; RN[k] = short ? -SHORT_N : 1; RA2[k] = 1; placed = true;
        LLEAD[k] = TRY_UP[c] !== 0 || TRY_DX[c] * TRY_DX[c] >= 1 ? 1 : 0;
      }
    }
    if (!placed && self) {
      const w = LW[k];
      RX[k] = tryX(k, w, 0, pw, gap, maxX); RY[k] = tryY(k, 0, ph, gap, top); RW[k] = w; RN[k] = 1; RA2[k] = 1;
    } else if (!placed) {
      // faded and short (only under a HUD box), at the first place no whole plate covers; else no label, as a
      // plate drawn under another one showed 2 letters ("HE")
      const w = LS[k];
      for (let c = 0; c < NTRY && !placed; c++) {
        const x = tryX(k, w, c, pw, gap, maxX), y = tryY(k, c, ph, gap, top);
        if (busy(x, y, w, j)) continue;
        RX[k] = x; RY[k] = y; RW[k] = w; RN[k] = -SHORT_N; RA2[k] = FADE_ALPHA; placed = true;
        LLEAD[k] = TRY_UP[c] !== 0 || TRY_DX[c] * TRY_DX[c] >= 1 ? 1 : 0;
      }
    }
    if (self) selfK = k;
  }
}
// Whole plates (base px, as laid out) and the hit numbers placed before it are what a hit number keeps off
// (the number's own box is then kept for the next ones):
// a number box (x, y bottom-left, w, h) that overlaps one (or comes within a base px: anchors differ by a
// texel remainder) moves up over it, until it is clear (playtest follow-up: "568" and "278" ran together).
// -> y
const NB = new Int32Array(64 * 5); // x, y, w, h (and a spare slot) of each number placed this frame, whole base px (Int32: no boxed doubles)
let nbN = 0;
function clearOfLabels(x, y, w, h) {
  const ph = LABEL_H * LU;
  for (let pass = 0; pass < 24; pass++) {
    let moved = false;
    for (let k = 0; k < lN; k++) {
      if (RN[k] === 0 || RA2[k] < 1) continue;
      const pw = RW[k] + 2 * LU, f = LSELF[k] ? LU : 0, top = RY[k] + ph + (LSELF[k] ? 5 * LU : 0);
      if (x < RX[k] + pw + f + 1 && RX[k] - f - 1 < x + w && y < top + 1 && RY[k] - f - 1 < y + h) { y = Math.ceil(top + 1) | 0; moved = true; }
    }
    for (let j = 0; j < nbN; j++) {
      const o = j * 5, top = NB[o + 1] + NB[o + 3];
      if (x < NB[o] + NB[o + 2] + 1 && NB[o] - 1 < x + w && y < top + 1 && NB[o + 1] - 1 < y + h) { y = Math.ceil(top + 1) | 0; moved = true; }
    }
    if (!moved) break;
  }
  // the box, for the next numbers (kept here: in numberAt it made that function allocate about 200 B a frame)
  if (nbN < 64) { const o = nbN++ * 5; NB[o] = x; NB[o + 1] = y; NB[o + 2] = w; NB[o + 3] = h; }
  return y | 0; // a small integer: a returned double was boxed (a heap number a call)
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
  // Leaders first, then the plates (lowest priority first, so the player's own plate draws on top): a leader
  // never crosses another plate. Plates are opaque even in a teamfight crowd (bars there draw at 0.5), so no
  // effect under them shows through the letters.
  for (let j = lN - 1; j >= 0; j--) {
    const k = ORD[j];
    if (RN[k] === 0 || !LLEAD[k]) continue;
    const b = bars[LB[k]], x = RX[k], y = RY[k], w = RW[k], pw = w + 2 * u;
    OX = LOX[k]; OY = LOY[k];
    RA[0] = RA2[k];
    const col = colorOf(b.nameColor, C.text);
    {
      // the leader: from the bar's top up to the plate, under the bar's centre (inside the plate's span)
      // (a plate beside the bar: first along the bar's top to under the plate)
      const bx = Math.round(LX[k]), lx = clampI(bx, x + u, x + pw - 2 * u), by = Math.round(LY[k]) + 3;
      if (lx !== bx) { const a = Math.min(lx, bx), b = Math.max(lx, bx); rect(a, by - 1, b - a + 1, 3, C.ink); rect(a, by, b - a + 1, 1, col); }
      if (y > by) { rect(lx - 1, by, 3, y - by, C.ink); rect(lx, by, 1, y - by, col); }
      else if (y + ph < by - 3) { const t = y + ph; rect(lx - 1, t, 3, by - 3 - t, C.ink); rect(lx, t, 1, by - 3 - t, col); }
    }
  }
  RA[0] = 1;
  for (let j = lN - 1; j >= 0; j--) {
    const k = ORD[j];
    if (RN[k] === 0) continue;
    const b = bars[LB[k]], n = RN[k] < 0 ? -RN[k] : b.name.length, x = RX[k], y = RY[k], w = RW[k], pw = w + 2 * u;
    OX = LOX[k]; OY = LOY[k];
    RA[0] = RA2[k];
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
      const r = LAST_POOL[LAST.length] || (LAST_POOL[LAST.length] = { text: '', n: 0, x: 0, y: 0, w: 0, h: 0, alpha: 1, self: false, color: null, leader: false, ax: 0, ay: 0 });
      r.text = b.name; r.n = n; r.x = x * M + OX; r.y = y * M + OY; r.w = pw * M; r.h = ph * M; r.alpha = RA2[k]; r.self = !!b.self; r.color = b.nameColor;
      r.leader = LLEAD[k] === 1; r.ax = LX[k] * M + OX; r.ay = (LY[k] + 3) * M + OY;
      LAST.push(r);
    }
  }
}
const LAST_POOL = [];
// The last build's hit numbers, for checks: [{ x, y, w, h }] in texels, GL y up (with the ink shadow).
const MAX_NUMS = 64, NUMR = new Float64Array(MAX_NUMS * 4);
let numN = 0;
export function lastNumbers() {
  const out = [];
  for (let k = 0; k < numN; k++) out.push({ x: NUMR[k * 4], y: NUMR[k * 4 + 1], w: NUMR[k * 4 + 2], h: NUMR[k * 4 + 3] });
  return out;
}

export function buildWorldUI(bars, numbers, project, out) {
  wN = 0; lN = 0;
  const cam = typeof project === 'function' ? null : project;
  M = cam && cam.px > 1 ? cam.px | 0 : 1;
  BW = cam && cam.bw > 0 ? cam.bw : 1;
  vW = cam ? cam.w : 1e6; vH = cam ? cam.h : 1e6;
  LU = cam && cam.lpx > M ? cam.lpx / M : 1;
  if (bars) for (let k = 0; k < bars.length; k++) {
    const b = bars[k];
    if (cam) projectCam(cam, b); else projectFn(project, b.x, b.y, b.z);
    barAt(b);
    if (b.name && noteLabel(b)) LB[lN - 1] = k;
  }
  if (lN) layLabels();
  numN = 0; nbN = 0;
  if (numbers) for (let k = 0; k < numbers.length; k++) {
    const n = numbers[k];
    if (cam) projectCam(cam, n); else projectFn(project, n.x, n.y, n.z);
    numberAt(n);
  }
  if (lN) drawLabels(bars); else LAST.length = 0;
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
