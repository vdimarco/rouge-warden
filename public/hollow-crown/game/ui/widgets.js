// Small drawing helpers shared by the HUD and the screens (package G5). Everything is drawn with
// engine/ui (flat rects, the bitmap fonts, the icon atlas), opaque and in palette colors, so the HUD
// adds no blended or off-palette pixels (BIBLE 10 and 13; E9 left the cooldown shade's alpha to G5:
// the shade here is opaque).
// Per-frame garbage (CR-perf R1 10a, CR-code R1 14): colors are passed as numbers (a string color
// makes engine/ui build a cache key each call), option objects are reused, and ids are built once.
import { createUiIcons, ICON, P, drawRingSigil, drawCrescentSigil, paintHead, HEAD_IDS, dimColor, SMALL_HEAD_Y } from './art.js';
import { illuminate } from './illustration.js';
import { UI_COLORS } from '../../engine/ui/index.js';
import { up } from './text.js';

// '#rrggbb' or a UI color name -> 0xrrggbbff as a signed 32-bit number, cached. The signed form is a
// small integer for most colors, which V8 passes without boxing a heap number (engine/ui reads it
// with >>> so the sign does not matter).
const numCache = new Map();
export function cn(c) {
  if (typeof c === 'number') return c;
  let v = numCache.get(c);
  if (v === undefined) { const h = UI_COLORS[c] || c; v = (parseInt(h.slice(1, 7), 16) << 8) | 255; numCache.set(c, v); }
  return v;
}
// Numeric UI colors used every frame.
export const N = {};
for (const k of Object.keys(UI_COLORS)) N[k] = cn(k);
for (const k of Object.keys(P)) if (N[k] === undefined) N[k] = cn(P[k]);
export const WHITE = -1; // 0xffffffff

// Ids built once: idOf(prefix, key) -> prefix + key.
const ids = new Map();
export function idOf(prefix, key) {
  let m = ids.get(prefix);
  if (!m) { m = new Map(); ids.set(prefix, m); }
  let v = m.get(key);
  if (v === undefined) { v = prefix + key; m.set(key, v); }
  return v;
}
// Short number strings (levels, gold, seconds) cached up to 100000.
const numStr = [];
export function nstr(n) { n |= 0; if (n < 0 || n > 99999) return String(n); return numStr[n] || (numStr[n] = String(n)); }

const ART = new WeakMap();
// Make the icon atlas for a UI and hand it to the batch. Call once after createUI(gl).
// Native 12 px heads (R4 P4E: kill feed heads), painted at 12 px (not a scaled 16 px head) into a free
// band of the atlas (y SMALL_HEAD_Y lit, 16 lower dimmed; see the layout note in art.js), ids 'head12:<hero>'.
export const SMALL_HEAD = 12;
function addSmallHeads(atlas) {
  if (!atlas || !atlas.data || !atlas.w) return;
  const W = atlas.w, d = atlas.data, small = new Map();
  const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  HEAD_IDS.forEach((hero, i) => {
    for (const [y0, pre, dimmed] of [[SMALL_HEAD_Y, 'head12:', false], [SMALL_HEAD_Y + 16, 'dim:head12:', true]]) {
      const x0 = i * SMALL_HEAD;
      paintHead(hero, SMALL_HEAD, (x, y, c) => {
        const k = ((y0 + y) * W + x0 + x) * 4, v = hex(dimmed ? dimColor(c) : c);
        d[k] = v[0]; d[k + 1] = v[1]; d[k + 2] = v[2]; d[k + 3] = 255;
      });
      small.set(pre + hero, [x0, y0, SMALL_HEAD]);
    }
  });
  const has0 = atlas.has, uv0 = atlas.uv;
  atlas.has = (id) => small.has(id) || has0(id);
  atlas.uv = (id) => small.get(id) || uv0(id);
  if (atlas.rebuild) atlas.rebuild();
}
export function setupUi(ui, gl) {
  const atlas = createUiIcons(gl);
  addSmallHeads(atlas);
  atlas.ready = illuminate(atlas);
  ui.setIcons(atlas);
  ART.set(ui, atlas);
  return atlas;
}
export const artOf = (ui) => ART.get(ui) || null;

// Text in the pixel fonts (upper case). -> width
export const text = (ui, s, x, y, o = {}) => ui.label(up(s), x, y, o);
export const textW = (ui, s, font = 'word', scale = 1) => ui.fonts[font].measure(up(s), scale).w;
export const fontH = (ui, font = 'word') => ui.fonts[font].h;

// Fit text into w UI px: cut letters and add '.' when too long. FIT.cuts counts the cuts (and the
// lines a screen drops for want of room), so checks can see text that does not fit (mobile.e2e).
export const FIT = { cuts: 0 };
export function fit(ui, s, w, font = 'word') {
  let t = up(s);
  if (ui.fonts[font].measure(t).w <= w) return t;
  FIT.cuts++;
  while (t.length > 1 && ui.fonts[font].measure(t + '.').w > w) t = t.slice(0, -1);
  return t + '.';
}

// Icon from the G5 atlas at its own size (16, or 32 for 'portrait:' ids); size 8 draws a 16 px icon
// at half size. dimmed: draw the darker twin ('dim:' + id).
const ICON_O = { size: ICON, id: null, tint: WHITE };
export function icon(ui, id, x, y, size = ICON, wid, dimmed) {
  const a = artOf(ui);
  const key = dimmed ? idOf('dim:', id) : id;
  if (a && a.has(key)) { ICON_O.size = size; ICON_O.id = wid || idOf('icon:', id); ui.icon(key, x, y, ICON_O); }
  else { ui.rect(x, y, size, size, N.mid); ui.rect(x + 1, y + 1, size - 2, size - 2, N.dark); }
}

// Outline box: 1 px rect lines.
export function box(ui, x, y, w, h, c) {
  c = cn(c);
  ui.rect(x, y, w, 1, c); ui.rect(x, y + h - 1, w, 1, c); ui.rect(x, y + 1, 1, h - 2, c); ui.rect(x + w - 1, y + 1, 1, h - 2, c);
}

// A dim cover where no dimmed twin exists: one opaque deep rect (no checker; CR-style R1 19).
export function dim(ui, x, y, w, h) { ui.rect(x, y, w, h, N.deep); }

// Progress along a box's edge, clockwise from the top centre (the XP ring). frac 0..1.
export function edgeProgress(ui, x, y, w, h, frac, on, off) {
  on = cn(on);
  let n = Math.round(Math.max(0, Math.min(1, frac)) * (2 * (w + h) - 4));
  const cx = x + Math.floor(w / 2);
  if (off) box(ui, x, y, w, h, off);
  // top right half, right side down, bottom right to left, left side up, top left half
  let k = Math.min(n, x + w - cx); if (k > 0) ui.rect(cx, y, k, 1, on); n -= k;
  k = Math.min(n, h - 2); if (k > 0) ui.rect(x + w - 1, y + 1, 1, k, on); n -= k;
  k = Math.min(n, w); if (k > 0) ui.rect(x + w - k, y + h - 1, k, 1, on); n -= k;
  k = Math.min(n, h - 2); if (k > 0) ui.rect(x, y + h - 1 - k, 1, k, on); n -= k;
  k = Math.min(n, cx - x); if (k > 0) ui.rect(x, y, k, 1, on);
}

// A pixel disc (filled circle) of diameter d.
export function disc(ui, x, y, d, c) {
  c = cn(c);
  const r = d / 2;
  for (let j = 0; j < d; j++) {
    const dy = j + 0.5 - r, half = Math.sqrt(Math.max(0, r * r - dy * dy));
    const a = Math.round(r - half), b = Math.round(r + half);
    if (b > a) ui.rect(x + a, y + j, b - a, 1, c);
  }
}

// Ability or item slot: 1 px frame, 16 px icon, opaque cooldown shade with seconds, rank pips and
// key letter. o: { id, key, cd, cdMax, rank, maxRank, mana, ready, empty, charges, focus, size,
// cdScale, locked, flash } (callers reuse o). -> true when clicked (the slot is a button).
// P3C (M-REFUSED): the seconds are drawn at cdScale (the HUD picks it so the digits are at least
// 18 css px tall), centred over the radial sweep; locked (rank 0) draws a padlock; flash draws a red
// frame (a refused cast).
const BTN_O = { disabled: false }, CD_O = { color: 0, alpha: 1, id: null };
export const CD_MIN_CSS = 18;
// Digit scale for the cooldown seconds: the 3x5 digits at least CD_MIN_CSS css px tall, at most 2
// digits wide inside a 16 px icon. cssPerUi: layout.cssPerUi.
export function cdScale(cssPerUi, numH = 5) {
  return Math.max(1, Math.min(2, Math.ceil(CD_MIN_CSS / (numH * (cssPerUi || 1)) - 1e-9)));
}
const CDN_O = { font: 'num', scale: 1, outline: 0x0b0e24ff, color: 0xfff1c9ff, align: 'center', id: null };
// Whole seconds centred over a w x h box (the sweep).
export function cdNumber(ui, x, y, w, h, seconds, scale, id) {
  const t = nstr(Math.ceil(seconds - 1e-6));
  const fh = ui.fonts.num.h;
  CDN_O.scale = scale; CDN_O.id = id || null;
  ui.label(t, x + (w >> 1), y + ((h - fh * scale) >> 1), CDN_O);
}
// A small padlock (7 x 8) at x, y: unlearned (rank 0).
export function lock(ui, x, y) {
  ui.rect(x, y + 3, 7, 5, N.ink);
  ui.rect(x + 1, y, 5, 1, N.ink); ui.rect(x + 1, y + 1, 1, 2, N.ink); ui.rect(x + 5, y + 1, 1, 2, N.ink);
  ui.rect(x + 2, y + 1, 3, 1, N.tan);
  ui.rect(x + 1, y + 4, 5, 3, N.tan); ui.rect(x + 3, y + 5, 1, 1, N.ink);
}
export function slot(ui, x, y, iconId, o) {
  const s = o.size || 18;
  BTN_O.disabled = !!o.disabled;
  const clicked = ui.button(o.id, x, y, s, s, null, BTN_O);
  ui.rect(x, y, s, s, N.ink);
  const ix = x + ((s - 16) >> 1), iy = y + ((s - 16) >> 1);
  const cooling = o.cdMax > 0 && o.cd > 0;
  if (iconId) icon(ui, iconId, ix, iy, 16, o.id ? idOf(o.id, ':icon') : undefined, !cooling && o.ready === false); // dimmed: no mana, silenced or unlearned
  else ui.rect(x + 1, y + 1, s - 2, s - 2, N.deep);
  if (cooling) {
    CD_O.color = N.deep; CD_O.id = o.id ? idOf(o.id, ':cd') : null;
    ui.cooldown(ix, iy, 16, 16, o.cd / o.cdMax, CD_O);
    cdNumber(ui, ix, iy, 16, 16, o.cd, o.cdScale || 1, o.id ? idOf(o.id, ':cdnum') : null);
  }
  if (o.locked && !cooling) lock(ui, x + s - 8, y + s - 9);
  if (o.flash) { box(ui, x, y, s, s, N.enemy); box(ui, x + 1, y + 1, s - 2, s - 2, N.enemy); }
  else if (ui.focus === o.id || o.focus) box(ui, x, y, s, s, N.gold);
  else if (o.id && ui.hot === o.id) box(ui, x, y, s, s, N.tan);
  if (o.key) {
    const t = o.key;
    ui.rect(x + 1, y + 1, ui.fonts.word.measure(t).w + 2, 9, N.ink);
    ui.fonts.word.draw(ui.batch, t, x + 2, y + 2, 0xfff1c9ff, NO_O);
  }
  if (o.charges > 1) { const t = nstr(o.charges); ui.fonts.num.draw(ui.batch, t, x + s - 1 - ui.fonts.num.measure(t).w, y + s - 6, 0xfff1c9ff, OUT_O); }
  return clicked;
}
export const NO_O = {}, OUT_O = { outline: 0x0b0e24ff };

// Rank pips under an ability slot: maxRank small squares, filled gold for learned ranks.
export function pips(ui, x, y, w, rank, maxRank) {
  const n = Math.max(1, maxRank || 3), pw = 3, gap = Math.max(1, Math.floor((w - n * pw) / (n + 1)));
  let px = x + Math.floor((w - (n * pw + (n - 1) * gap)) / 2);
  for (let i = 0; i < n; i++, px += pw + gap) { ui.rect(px, y, pw, 2, i < rank ? N.gold : N.mid); }
}

// Faction sigil centred at (cx, cy), radius r. faction: 'emberhold' | 'veilwood'.
export function sigil(ui, faction, cx, cy, r) {
  const rect = (x, y, w, h, c) => ui.rect(x, y, w, h, c);
  if (faction === 'veilwood') drawCrescentSigil(rect, cx, cy, r);
  else drawRingSigil(rect, cx, cy, r, { t: Math.max(2, Math.round(r / 3)) });
}

// Coin mark (5 x 5) for gold.
export function coin(ui, x, y) {
  ui.rect(x + 1, y, 3, 5, N.gold); ui.rect(x, y + 1, 5, 3, N.gold); ui.rect(x + 2, y + 1, 1, 3, N.amber);
}

// Sun-moon dial (BIBLE 13): a 15 px disc showing the mood, with an opaque sweep for the time left
// until the mood changes. night: bool; left: 0..1 of the phase still to run.
const DIAL_O = { color: 0, alpha: 1, id: null };
export function dial(ui, x, y, night, left, id) {
  const d = 15;
  disc(ui, x - 1, y - 1, d + 2, N.ink);
  disc(ui, x, y, d, night ? N.navy : N.mid);
  DIAL_O.color = night ? N.slate : N.clay2; DIAL_O.id = id;
  ui.cooldown(x + 2, y + 2, d - 4, d - 4, left, DIAL_O);
  if (night) { disc(ui, x + 4, y + 4, 7, N.crown); disc(ui, x + 6, y + 3, 6, N.navy); } else { disc(ui, x + 4, y + 4, 7, N.gold); ui.rect(x + 6, y + 5, 3, 5, N.text); }
}
