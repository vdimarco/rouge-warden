// Small drawing helpers shared by the HUD and the screens (package G5). Everything is drawn with
// engine/ui (flat rects, the bitmap fonts, the icon atlas), opaque and in palette colors, so the HUD
// adds no blended or off-palette pixels (BIBLE 10 and 13; E9 left the cooldown shade's alpha to G5:
// the shade here is opaque).
import { createUiIcons, ICON, P, drawRingSigil, drawCrescentSigil } from './art.js';
import { up } from './text.js';

const ART = new WeakMap();
// Make the icon atlas for a UI and hand it to the batch. Call once after createUI(gl).
export function setupUi(ui, gl) {
  const atlas = createUiIcons(gl);
  ui.setIcons(atlas);
  ART.set(ui, atlas);
  return atlas;
}
export const artOf = (ui) => ART.get(ui) || null;

// Text in the pixel fonts (upper case). -> width
export const text = (ui, s, x, y, o = {}) => ui.label(up(s), x, y, o);
export const textW = (ui, s, font = 'word', scale = 1) => ui.fonts[font].measure(up(s), scale).w;
export const fontH = (ui, font = 'word') => ui.fonts[font].h;

// Fit text into w UI px: cut letters and add '.' when too long.
export function fit(ui, s, w, font = 'word') {
  let t = up(s);
  if (ui.fonts[font].measure(t).w <= w) return t;
  while (t.length > 1 && ui.fonts[font].measure(t + '.').w > w) t = t.slice(0, -1);
  return t + '.';
}

// Icon from the G5 atlas at size 16 (or 8 or 32: whole multiples sample exactly).
export function icon(ui, id, x, y, size = ICON, wid) {
  const a = artOf(ui);
  if (a && a.has(id)) ui.icon(id, x, y, { size, id: wid || 'icon:' + id });
  else { ui.rect(x, y, size, size, 'mid'); ui.rect(x + 1, y + 1, size - 2, size - 2, 'dark'); }
}

// Outline box: 1 px rect lines.
export function box(ui, x, y, w, h, c) {
  ui.rect(x, y, w, 1, c); ui.rect(x, y + h - 1, w, 1, c); ui.rect(x, y + 1, 1, h - 2, c); ui.rect(x + w - 1, y + 1, 1, h - 2, c);
}

// A dim cover for a 16 px head or icon: 2 x 2 checker of ink (keeps the palette, no alpha).
export function dim(ui, x, y, w, h) {
  for (let j = 0; j < h; j += 2) for (let i = ((j >> 1) & 1) * 2; i < w; i += 4) ui.rect(x + i, y + j, Math.min(2, w - i), Math.min(2, h - j), 'ink');
}

// Progress along a box's edge, clockwise from the top centre (the XP ring). frac 0..1.
export function edgeProgress(ui, x, y, w, h, frac, on, off) {
  const per = 2 * (w + h) - 4;
  let n = Math.round(Math.max(0, Math.min(1, frac)) * per);
  // walk: top (centre -> right), right side, bottom (right -> left), left side, top (left -> centre)
  const cx = x + Math.floor(w / 2);
  const runs = [
    [cx, y, x + w - cx, 1, 1, 0], // top right half, left to right
    [x + w - 1, y + 1, 1, h - 2, 0, 1], // right side down
    [x, y + h - 1, w, 1, -1, 0], // bottom, right to left
    [x, y + 1, 1, h - 2, 0, -1], // left side up
    [x, y, cx - x, 1, 1, 0], // top left half
  ];
  if (off) box(ui, x, y, w, h, off);
  for (const [rx, ry, rw, rh, dx, dy] of runs) {
    if (n <= 0) break;
    const len = dx ? rw : rh, k = Math.min(n, len);
    if (dx > 0) ui.rect(rx, ry, k, 1, on);
    else if (dx < 0) ui.rect(rx + rw - k, ry, k, 1, on);
    else if (dy > 0) ui.rect(rx, ry, 1, k, on);
    else ui.rect(rx, ry + rh - k, 1, k, on);
    n -= k;
  }
}

// A pixel disc (filled circle) of diameter d.
export function disc(ui, x, y, d, c) {
  const r = d / 2;
  for (let j = 0; j < d; j++) {
    const dy = j + 0.5 - r, half = Math.sqrt(Math.max(0, r * r - dy * dy));
    const a = Math.round(r - half), b = Math.round(r + half);
    if (b > a) ui.rect(x + a, y + j, b - a, 1, c);
  }
}

// Ability or item slot: 1 px frame, 16 px icon, opaque cooldown shade with seconds, rank pips and
// key letter. o: { id, key, cd, cdMax, rank, maxRank, mana, ready, empty, charges, focus, size }
// -> true when clicked (the slot is a button).
export function slot(ui, x, y, iconId, o = {}) {
  const s = o.size || 18;
  const clicked = ui.button(o.id, x, y, s, s, null, { disabled: o.disabled });
  ui.rect(x, y, s, s, 'ink');
  const ix = x + Math.floor((s - 16) / 2), iy = y + Math.floor((s - 16) / 2);
  if (iconId) icon(ui, iconId, ix, iy, 16, o.id ? o.id + ':icon' : undefined);
  else { ui.rect(x + 1, y + 1, s - 2, s - 2, 'deep'); }
  if (o.cdMax > 0 && o.cd > 0) ui.cooldown(ix, iy, 16, 16, o.cd / o.cdMax, { seconds: o.cd, color: 'deep', alpha: 1, id: o.id ? o.id + ':cd' : undefined });
  else if (iconId && o.ready === false) dim(ui, ix, iy, 16, 16); // no mana, silenced or unlearned
  if (ui.focus === o.id || o.focus) box(ui, x, y, s, s, 'gold');
  else if (o.id && ui.hot === o.id) box(ui, x, y, s, s, 'tan');
  if (o.key) {
    const t = String(o.key);
    ui.rect(x + 1, y + 1, ui.fonts.word.measure(t).w + 2, 9, 'ink');
    ui.fonts.word.draw(ui.batch, t, x + 2, y + 2, 0xfff1c9ff, {});
  }
  if (o.charges > 1) { const t = String(o.charges); ui.fonts.num.draw(ui.batch, t, x + s - 1 - ui.fonts.num.measure(t).w, y + s - 6, 0xfff1c9ff, { outline: 0x0b0e24ff }); }
  return clicked;
}

// Rank pips under an ability slot: maxRank small squares, filled gold for learned ranks.
export function pips(ui, x, y, w, rank, maxRank) {
  const n = Math.max(1, maxRank || 3), pw = 3, gap = Math.max(1, Math.floor((w - n * pw) / (n + 1)));
  let px = x + Math.floor((w - (n * pw + (n - 1) * gap)) / 2);
  for (let i = 0; i < n; i++, px += pw + gap) { ui.rect(px, y, pw, 2, i < rank ? 'gold' : 'mid'); }
}

// Faction sigil centred at (cx, cy), radius r. faction: 'emberhold' | 'veilwood'.
export function sigil(ui, faction, cx, cy, r) {
  const rect = (x, y, w, h, c) => ui.rect(x, y, w, h, c);
  if (faction === 'veilwood') drawCrescentSigil(rect, cx, cy, r);
  else drawRingSigil(rect, cx, cy, r, { t: Math.max(2, Math.round(r / 3)) });
}

// Coin mark (5 x 5) for gold.
export function coin(ui, x, y) {
  ui.rect(x + 1, y, 3, 5, 'gold'); ui.rect(x, y + 1, 5, 3, 'gold'); ui.rect(x + 2, y + 1, 1, 3, P.amber);
}

// Sun-moon dial (BIBLE 13): a 15 px disc showing the mood, with an opaque sweep for the time left
// until the mood changes. night: bool; left: 0..1 of the phase still to run.
export function dial(ui, x, y, night, left, id) {
  const d = 15;
  disc(ui, x - 1, y - 1, d + 2, 'ink');
  disc(ui, x, y, d, night ? P.navy : 'mid');
  ui.cooldown(x + 2, y + 2, d - 4, d - 4, left, { color: night ? '#284157' : '#c8703f', alpha: 1, id });
  if (night) { disc(ui, x + 4, y + 4, 7, '#fff0c0'); disc(ui, x + 6, y + 3, 6, P.navy); } else { disc(ui, x + 4, y + 4, 7, 'gold'); ui.rect(x + 6, y + 5, 3, 5, '#fff1c9'); }
}
