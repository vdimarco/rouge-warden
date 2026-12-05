// ui/style.js: the one look of every panel, button and title. Lane UIBEAUTY.
//
// Dark glass, a hairline frame, corner brackets in the screen's accent colour, a selection that
// glows instead of filling. Every screen (menus, run screens, cards, the map) draws through these,
// so they stay alike. Draw calls only; no objects are made.

export const PAL = Object.freeze({
  void: 0x05070d, glass: 0x070b14, glassHi: 0x0d1422, line: 0x24324a, lineHi: 0x3d5272, text: 0xcfd8e3, dim: 0x7c899e, faint: 0x4a5868,
  white: 0xffffff, cyan: 0x35d6e8, magenta: 0xff3fd0, orange: 0xff7a1a, yellow: 0xffd75a, red: 0xff3340, green: 0x3dff8a,
  blue: 0x2a8cff, purple: 0x7a3cff, amber: 0xffb45a,
});

/** Four L-shaped corner marks, `len` long and `t` thick, inside the rectangle. */
export function brackets(ui, x, y, w, h, len, t, rgb, alpha) {
  ui.rect(x, y, len, t, 0, rgb, alpha); ui.rect(x, y, t, len, 0, rgb, alpha);
  ui.rect(x + w - len, y, len, t, 0, rgb, alpha); ui.rect(x + w - t, y, t, len, 0, rgb, alpha);
  ui.rect(x, y + h - t, len, t, 0, rgb, alpha); ui.rect(x, y + h - len, t, len, 0, rgb, alpha);
  ui.rect(x + w - len, y + h - t, len, t, 0, rgb, alpha); ui.rect(x + w - t, y + h - len, t, len, 0, rgb, alpha);
}

/** A panel: glass, hairline frame, accent brackets, an accent hairline across the top. */
export function panel(ui, x, y, w, h, u, accent, alpha) {
  const a = alpha === undefined ? 0.92 : alpha;
  ui.rect(x, y, w, h, 3 * u, PAL.glass, a);
  ui.rect(x + u, y + u, w - 2 * u, Math.max(u, Math.round(h * 0.35)), 2 * u, PAL.glassHi, a * 0.5);   // a faint top sheen
  ui.frame(x, y, w, h, 3 * u, u, PAL.line, 1);
  brackets(ui, x, y, w, h, Math.min(10 * u, w >> 3), 2 * u, accent, 0.95);
  ui.rect(x + 14 * u, y, w - 28 * u, u, 0, accent, 0.55);
}

/** A button. Selected: accent frame, an inner glow, an accent bar on the left. */
export function button(ui, x, y, w, h, u, sel, accent) {
  if (sel) {
    ui.rect(x - 2 * u, y - 2 * u, w + 4 * u, h + 4 * u, 4 * u, accent, 0.14);
    ui.rect(x, y, w, h, 2 * u, accent, 0.16);
    ui.frame(x, y, w, h, 2 * u, u, accent, 1);
    ui.rect(x + 2 * u, y + 3 * u, 2 * u, h - 6 * u, 0, accent, 1);
  } else {
    ui.rect(x, y, w, h, 2 * u, PAL.glassHi, 0.9);
    ui.frame(x, y, w, h, 2 * u, u, PAL.line, 1);
  }
}

/** A small diamond, centred on (cx, cy), `r` px from the centre to a point. Drawn as stacked rows. */
export function diamond(ui, cx, cy, r, step, rgb, alpha) {
  for (let k = -r; k <= r; k += step) {
    const half = r - Math.abs(k);
    if (half > 0) ui.rect(cx - half, cy + k, half * 2, step, 0, rgb, alpha);
  }
}

/** A title: the text centred on cx, a hairline and a diamond on each side. Returns the text width. */
export function title(ui, font, s, cx, y, size, scale, u, rgb, alpha) {
  const a = alpha === undefined ? 1 : alpha;
  const w = font.width(s, size, scale), h = size ? 9 * scale : 7 * scale;
  const x = Math.round(cx - w / 2), mid = y + (h >> 1);
  ui.text(s, x, y, rgb, size, scale, a);
  const len = Math.min(28 * u, Math.max(8 * u, w >> 2));
  ui.rect(x - 8 * u - len, mid, len, u, 0, rgb, 0.5 * a);
  ui.rect(x + w + 8 * u, mid, len, u, 0, rgb, 0.5 * a);
  diamond(ui, x - 5 * u, mid, 2 * u, u, rgb, a);
  diamond(ui, x + w + 5 * u, mid, 2 * u, u, rgb, a);
  return w;
}

/** Text centred on cx. Returns the x after the last glyph. */
export function center(ui, font, s, cx, y, rgb, size, scale, alpha) {
  return ui.text(s, Math.round(cx - font.width(s, size, scale) / 2), y, rgb, size, scale, alpha);
}

/** The unit of the full-size screens (menus, run screens, map): twice the HUD unit in a view 900 units wide or more. */
export function menuUnit(ui) {
  return (ui.right - ui.left) >= 900 * ui.u ? 2 * ui.u : ui.u;
}
