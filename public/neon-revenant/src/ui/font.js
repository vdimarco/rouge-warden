// ui/font.js: the two pixel fonts of the HUD, defined in code. Lane O. Spec: G18, CONTRACTS "Lane O".
//
//   size 0: 5x7 labels, ASCII 32..126, upper and lower case. Advance 6 px.
//   size 1: 7x9 with a 1 px dark outline (combat text weight). Glyphs are lane M's
//           (render/fxdraw.js GLYPH_BITS); characters lane M does not have are the 5x7 glyph
//           centred in the 7x9 cell. Lower case maps to upper case. Advance 8 px.
//
// Both fonts live in one 256x256 RGBA8 atlas built here (ink white, outline near black), with
// the HUD icons of ui/icons.js below them. A glyph is one HUD_GLYPH record in BATCH.HUD, drawn
// by the 'ui' program of ui/draw.js at a whole-number scale.
//
// font.draw takes a colour as 0xRRGGBB. A value under 256 is a ramp id (the contract's `ramp`
// argument, used by dev/profiler.js) and is looked up in a table that setPalette() fills.
// No allocation in draw, drawNumber or width.

import { INST_KIND } from '../contracts.js';
import { GLYPH_BITS } from '../render/fxdraw.js';
import { FONT_CHARS } from '../game/vfx.js';
import { pushHud } from './draw.js';
import { paintIcons } from './icons.js';

export const ATLAS_W = 256, ATLAS_H = 256;
export const FONT_SMALL = 0, FONT_BIG = 1;
/** Cell layout in the atlas: 16 glyphs per row, ASCII 32 first. */
const S_CW = 6, S_CH = 8, S_W = 5, S_H = 7;
const B_Y0 = 48, B_CW = 10, B_CH = 12, B_W = 7, B_H = 9;
const ICON_Y0 = 128;
export const ADVANCE = Object.freeze([6, 8]);
export const LINE = Object.freeze([9, 12]);
export const CAP_HEIGHT = Object.freeze([7, 9]);

/** 5x7 font, ASCII 32..126. Five column bytes per glyph, bit 0 is the top row. */
export const FONT5 = new Uint8Array([
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x5F, 0x00, 0x00, 0x00, 0x07, 0x00, 0x07, 0x00, 0x14, 0x7F, 0x14, 0x7F, 0x14,
  0x24, 0x2A, 0x7F, 0x2A, 0x12, 0x23, 0x13, 0x08, 0x64, 0x62, 0x36, 0x49, 0x55, 0x22, 0x50, 0x00, 0x05, 0x03, 0x00, 0x00,
  0x00, 0x1C, 0x22, 0x41, 0x00, 0x00, 0x41, 0x22, 0x1C, 0x00, 0x14, 0x08, 0x3E, 0x08, 0x14, 0x08, 0x08, 0x3E, 0x08, 0x08,
  0x00, 0x50, 0x30, 0x00, 0x00, 0x08, 0x08, 0x08, 0x08, 0x08, 0x00, 0x60, 0x60, 0x00, 0x00, 0x20, 0x10, 0x08, 0x04, 0x02,
  0x3E, 0x51, 0x49, 0x45, 0x3E, 0x00, 0x42, 0x7F, 0x40, 0x00, 0x42, 0x61, 0x51, 0x49, 0x46, 0x21, 0x41, 0x45, 0x4B, 0x31,
  0x18, 0x14, 0x12, 0x7F, 0x10, 0x27, 0x45, 0x45, 0x45, 0x39, 0x3C, 0x4A, 0x49, 0x49, 0x30, 0x01, 0x71, 0x09, 0x05, 0x03,
  0x36, 0x49, 0x49, 0x49, 0x36, 0x06, 0x49, 0x49, 0x29, 0x1E, 0x00, 0x36, 0x36, 0x00, 0x00, 0x00, 0x56, 0x36, 0x00, 0x00,
  0x08, 0x14, 0x22, 0x41, 0x00, 0x14, 0x14, 0x14, 0x14, 0x14, 0x00, 0x41, 0x22, 0x14, 0x08, 0x02, 0x01, 0x51, 0x09, 0x06,
  0x32, 0x49, 0x79, 0x41, 0x3E, 0x7E, 0x11, 0x11, 0x11, 0x7E, 0x7F, 0x49, 0x49, 0x49, 0x36, 0x3E, 0x41, 0x41, 0x41, 0x22,
  0x7F, 0x41, 0x41, 0x22, 0x1C, 0x7F, 0x49, 0x49, 0x49, 0x41, 0x7F, 0x09, 0x09, 0x09, 0x01, 0x3E, 0x41, 0x49, 0x49, 0x7A,
  0x7F, 0x08, 0x08, 0x08, 0x7F, 0x00, 0x41, 0x7F, 0x41, 0x00, 0x20, 0x40, 0x41, 0x3F, 0x01, 0x7F, 0x08, 0x14, 0x22, 0x41,
  0x7F, 0x40, 0x40, 0x40, 0x40, 0x7F, 0x02, 0x0C, 0x02, 0x7F, 0x7F, 0x04, 0x08, 0x10, 0x7F, 0x3E, 0x41, 0x41, 0x41, 0x3E,
  0x7F, 0x09, 0x09, 0x09, 0x06, 0x3E, 0x41, 0x51, 0x21, 0x5E, 0x7F, 0x09, 0x19, 0x29, 0x46, 0x46, 0x49, 0x49, 0x49, 0x31,
  0x01, 0x01, 0x7F, 0x01, 0x01, 0x3F, 0x40, 0x40, 0x40, 0x3F, 0x1F, 0x20, 0x40, 0x20, 0x1F, 0x3F, 0x40, 0x38, 0x40, 0x3F,
  0x63, 0x14, 0x08, 0x14, 0x63, 0x07, 0x08, 0x70, 0x08, 0x07, 0x61, 0x51, 0x49, 0x45, 0x43, 0x00, 0x7F, 0x41, 0x41, 0x00,
  0x02, 0x04, 0x08, 0x10, 0x20, 0x00, 0x41, 0x41, 0x7F, 0x00, 0x04, 0x02, 0x01, 0x02, 0x04, 0x40, 0x40, 0x40, 0x40, 0x40,
  0x00, 0x01, 0x02, 0x04, 0x00, 0x20, 0x54, 0x54, 0x54, 0x78, 0x7F, 0x48, 0x44, 0x44, 0x38, 0x38, 0x44, 0x44, 0x44, 0x20,
  0x38, 0x44, 0x44, 0x48, 0x7F, 0x38, 0x54, 0x54, 0x54, 0x18, 0x08, 0x7E, 0x09, 0x01, 0x02, 0x0C, 0x52, 0x52, 0x52, 0x3E,
  0x7F, 0x08, 0x04, 0x04, 0x78, 0x00, 0x44, 0x7D, 0x40, 0x00, 0x20, 0x40, 0x44, 0x3D, 0x00, 0x7F, 0x10, 0x28, 0x44, 0x00,
  0x00, 0x41, 0x7F, 0x40, 0x00, 0x7C, 0x04, 0x18, 0x04, 0x78, 0x7C, 0x08, 0x04, 0x04, 0x78, 0x38, 0x44, 0x44, 0x44, 0x38,
  0x7C, 0x14, 0x14, 0x14, 0x08, 0x08, 0x14, 0x14, 0x18, 0x7C, 0x7C, 0x08, 0x04, 0x04, 0x08, 0x48, 0x54, 0x54, 0x54, 0x20,
  0x04, 0x3F, 0x44, 0x40, 0x20, 0x3C, 0x40, 0x40, 0x20, 0x7C, 0x1C, 0x20, 0x40, 0x20, 0x1C, 0x3C, 0x40, 0x30, 0x40, 0x3C,
  0x44, 0x28, 0x10, 0x28, 0x44, 0x0C, 0x50, 0x50, 0x50, 0x3C, 0x44, 0x64, 0x54, 0x4C, 0x44, 0x00, 0x08, 0x36, 0x41, 0x00,
  0x00, 0x00, 0x7F, 0x00, 0x00, 0x00, 0x41, 0x36, 0x08, 0x00, 0x08, 0x08, 0x2A, 0x1C, 0x08,
]);
export const GLYPH_COUNT = 95;
if (FONT5.length !== GLYPH_COUNT * 5) throw new Error(`font: FONT5 has ${FONT5.length} bytes, needs ${GLYPH_COUNT * 5}`);

/** True when the 5x7 glyph `g` (0 = space) has ink at column c, row r. */
export function smallBit(g, c, r) { return (FONT5[g * 5 + c] >> r) & 1; }

const M_INDEX = new Int16Array(128).fill(-1);
for (let i = 0; i < FONT_CHARS.length; i++) M_INDEX[FONT_CHARS.charCodeAt(i)] = i;

/** True when the 7x9 glyph of ASCII `code` has ink at column c, row r. */
export function bigBit(code, c, r) {
  if (code >= 97 && code <= 122) code -= 32;
  const m = M_INDEX[code];
  if (m >= 0) {
    const bit = r * B_W + c;
    return (GLYPH_BITS[m * 4 + (bit >> 4)] >> (bit & 15)) & 1;
  }
  const sc = c - 1, sr = r - 1;
  if (sc < 0 || sc >= S_W || sr < 0 || sr >= S_H) return 0;
  return smallBit(code - 32, sc, sr);
}

/** Build the atlas bytes: both fonts, then the icons. Pure. Returns { bytes, icons }. */
export function buildAtlas() {
  const bytes = new Uint8Array(ATLAS_W * ATLAS_H * 4);
  const ink = (x, y) => { const o = (y * ATLAS_W + x) * 4; bytes[o] = bytes[o + 1] = bytes[o + 2] = bytes[o + 3] = 255; };
  const edge = (x, y) => { const o = (y * ATLAS_W + x) * 4; bytes[o] = 10; bytes[o + 1] = 12; bytes[o + 2] = 20; bytes[o + 3] = 255; };
  for (let g = 0; g < GLYPH_COUNT; g++) {
    const ox = (g & 15) * S_CW, oy = (g >> 4) * S_CH;
    for (let c = 0; c < S_W; c++) for (let r = 0; r < S_H; r++) if (smallBit(g, c, r)) ink(ox + c, oy + r);
    const bx = (g & 15) * B_CW, by = B_Y0 + (g >> 4) * B_CH, code = g + 32;
    for (let r = -1; r <= B_H; r++) for (let c = -1; c <= B_W; c++) {
      const on = c >= 0 && c < B_W && r >= 0 && r < B_H && bigBit(code, c, r);
      if (on) { ink(bx + 1 + c, by + 1 + r); continue; }
      let near = 0;
      for (let dr = -1; dr <= 1 && !near; dr++) for (let dc = -1; dc <= 1; dc++) {
        const cc = c + dc, rr = r + dr;
        if (cc >= 0 && cc < B_W && rr >= 0 && rr < B_H && bigBit(code, cc, rr)) { near = 1; break; }
      }
      if (near) edge(bx + 1 + c, by + 1 + r);
    }
  }
  const icons = paintIcons(bytes, ATLAS_W, ICON_Y0);
  return { bytes, icons };
}

/** Reference colours for the scaffold ramp ids, used until setPalette() is called. */
const DEFAULT_RAMP_RGB = { 6: 0xd9cfb4, 12: 0xffd75a, 13: 0xff7a1a, 14: 0x35d6e8, 15: 0x3dff8a, 16: 0xff3fd0, 17: 0x7a3cff, 18: 0xff3340, 19: 0x2a8cff, 20: 0x1f5e63 };

/**
 * @param {{gl: WebGL2RenderingContext}|null} ctx
 * @param {object|null} registry gl/resources.js registry; null in node tools (no texture is made)
 * @returns {Font}
 */
export function createFont(ctx, registry) {
  const built = buildAtlas();
  const atlas = registry ? registry.texture2D('ui.atlas', { w: ATLAS_W, h: ATLAS_H, format: 'RGBA8', filter: 'nearest', wrap: 'clamp', data: built.bytes }) : null;
  const rampRgb = new Uint32Array(256).fill(0xffffff);
  for (const k of Object.keys(DEFAULT_RAMP_RGB)) rampRgb[Number(k)] = DEFAULT_RAMP_RGB[k];
  const tmp = new Float32Array(3);

  function glyph(batcher, code, x, y, rgb, size, s, alpha) {
    if (code <= 32 || code > 126) return;
    const g = code - 32;
    if (size === 1) pushHud(batcher, INST_KIND.HUD_GLYPH, x - s, y - s, (B_W + 2) * s, (B_H + 2) * s, rgb, alpha, (g & 15) * B_CW, B_Y0 + (g >> 4) * B_CH, s, 0);
    else pushHud(batcher, INST_KIND.HUD_GLYPH, x, y, S_W * s, S_H * s, rgb, alpha, (g & 15) * S_CW, (g >> 4) * S_CH, s, 0);
  }

  const font = {
    atlas, atlasBytes: built.bytes,
    /** Icon rectangles: 4 per ui/icons.js ICON id (x, y, w, h in atlas texels). */
    icons: built.icons,

    /** Fill the ramp id -> colour table from a render/palette.js palette (level 6 of each ramp). */
    setPalette(palette) {
      for (let i = 0; i < 32; i++) {
        palette.color(i, 6, tmp);
        rampRgb[i] = (Math.round(tmp[0] * 255) << 16) | (Math.round(tmp[1] * 255) << 8) | Math.round(tmp[2] * 255);
      }
    },

    /**
     * Draw text with its top-left at (x, y), backbuffer px. Returns the x after the last glyph.
     * @param {object} batcher @param {string} text
     * @param {number} color 0xRRGGBB, or a ramp id when under 256
     * @param {0|1} [size] 0 = 5x7 (default), 1 = 7x9 outlined
     * @param {number} [scale] whole number, default 1   @param {number} [alpha] 0..1, default 1
     */
    draw(batcher, text, x, y, color, size, scale, alpha) {
      const s = scale > 1 ? scale | 0 : 1, sz = size === 1 ? 1 : 0;
      const rgb = color < 256 ? rampRgb[color] : color;
      const a = alpha === undefined ? 1 : alpha;
      const adv = ADVANCE[sz] * s;
      for (let i = 0; i < text.length; i++) { glyph(batcher, text.charCodeAt(i), x, y, rgb, sz, s, a); x += adv; }
      return x;
    },

    /** Lane STORY: draw only the first `count` characters of `text` (a line typing out). Returns the x after. */
    drawCount(batcher, text, count, x, y, color, size, scale, alpha) {
      const s = scale > 1 ? scale | 0 : 1, sz = size === 1 ? 1 : 0;
      const rgb = color < 256 ? rampRgb[color] : color;
      const a = alpha === undefined ? 1 : alpha;
      const adv = ADVANCE[sz] * s, n = count < text.length ? count : text.length;
      for (let i = 0; i < n; i++) { glyph(batcher, text.charCodeAt(i), x, y, rgb, sz, s, a); x += adv; }
      return x;
    },

    /** Draw a non-negative whole number without building a string. Returns the x after it. */
    drawNumber(batcher, value, x, y, color, size, scale, minDigits, alpha) {
      const s = scale > 1 ? scale | 0 : 1, sz = size === 1 ? 1 : 0;
      const rgb = color < 256 ? rampRgb[color] : color;
      const a = alpha === undefined ? 1 : alpha;
      const adv = ADVANCE[sz] * s;
      let v = value > 0 ? Math.round(value) : 0;
      if (v > 999999999) v = 999999999;
      let n = 1, p = 1;
      while (p * 10 <= v) { p *= 10; n++; }
      while (n < minDigits) { p *= 10; n++; }
      for (; n > 0; n--) {
        glyph(batcher, 48 + (Math.floor(v / p) % 10), x, y, rgb, sz, s, a);
        x += adv; p /= 10;
      }
      return x;
    },

    /** Width in px of `text` (without the gap after the last glyph). */
    width(text, size, scale) {
      const s = scale > 1 ? scale | 0 : 1, sz = size === 1 ? 1 : 0;
      return text.length === 0 ? 0 : (text.length * ADVANCE[sz] - (sz ? 1 : 1)) * s;
    },
    /** Width in px of what drawNumber draws. */
    numberWidth(value, size, scale, minDigits) {
      const s = scale > 1 ? scale | 0 : 1, sz = size === 1 ? 1 : 0;
      let v = value > 0 ? Math.round(value) : 0, n = 1, p = 1;
      while (p * 10 <= v) { p *= 10; n++; }
      if (minDigits > n) n = minDigits;
      return (n * ADVANCE[sz] - 1) * s;
    },
    advance(size, scale) { return ADVANCE[size === 1 ? 1 : 0] * (scale > 1 ? scale | 0 : 1); },
    lineHeight(size, scale) { return LINE[size === 1 ? 1 : 0] * (scale > 1 ? scale | 0 : 1); },
  };
  return font;
}
