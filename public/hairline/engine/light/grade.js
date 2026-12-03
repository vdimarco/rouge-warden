// Palette aware grade LUT and ramp texture data. Pure. Runs in node.
// The LUT turns any lit colour into the nearest palette colour. One fetch per pixel.
// Layout: width size*size, height size. Cell (r, g, b) is at x = r + b*size, y = g.
// Cell index i holds the value (i / (size-1))^2, so dark colours get small cells. The dark palette colours
// sit a few units apart; with equal cells (8 units at size 32) a lit dark colour could snap to a darker one.
import { hexToRgb } from '../core/config.js';

export const LUT_SIZE = 32;

// Cell index of a channel value v in 0..1. The shader does the same: floor(sqrt(v) * (size-1) + 0.5).
export const lutIndex = (v, size = LUT_SIZE) => Math.round(Math.sqrt(Math.max(0, Math.min(1, v))) * (size - 1));
// Look a colour up. rgb in 0..1. Returns [r, g, b] in 0..255 (a palette colour).
export function lutLookup(lut, rgb) {
  const s = lut.size;
  const o = (lutIndex(rgb[1], s) * s * s + lutIndex(rgb[0], s) + lutIndex(rgb[2], s) * s) * 4;
  return [lut.data[o], lut.data[o + 1], lut.data[o + 2]];
}

// Distance with a mild weight on green, near to how the eye sees a difference ("redmean" form),
// plus a term for the brightness difference. The dark palette colours of different families sit close
// together. Without the brightness term a tinted colour could snap to a darker colour of another family.
function dist2(r1, g1, b1, r2, g2, b2) {
  const rm = (r1 + r2) / 2;
  const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  const dy = 0.299 * dr + 0.587 * dg + 0.114 * db;
  return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db + 8 * dy * dy;
}

// palette: array of '#rrggbb'. opts: { size, saturation, contrast, lift:[r,g,b] 0..1, gain:[r,g,b] }
// The grade runs BEFORE the nearest colour search, so the output is always a palette colour.
export function buildGradeLUT(palette, opts = {}) {
  const size = opts.size || LUT_SIZE;
  const sat = opts.saturation == null ? 1 : opts.saturation;
  const con = opts.contrast == null ? 1 : opts.contrast;
  const lift = opts.lift || [0, 0, 0], gain = opts.gain || [1, 1, 1];
  const pal = palette.map(hexToRgb);
  const data = new Uint8Array(size * size * size * 4);
  const cache = new Map();
  for (let b = 0; b < size; b++) for (let g = 0; g < size; g++) for (let r = 0; r < size; r++) {
    let R = (r / (size - 1)) ** 2, G = (g / (size - 1)) ** 2, B = (b / (size - 1)) ** 2;
    const y = 0.299 * R + 0.587 * G + 0.114 * B;
    R = y + (R - y) * sat; G = y + (G - y) * sat; B = y + (B - y) * sat;
    R = (R - 0.5) * con + 0.5; G = (G - 0.5) * con + 0.5; B = (B - 0.5) * con + 0.5;
    R = R * gain[0] + lift[0]; G = G * gain[1] + lift[1]; B = B * gain[2] + lift[2];
    const r8 = Math.max(0, Math.min(255, Math.round(R * 255)));
    const g8 = Math.max(0, Math.min(255, Math.round(G * 255)));
    const b8 = Math.max(0, Math.min(255, Math.round(B * 255)));
    const key = (r8 << 16) | (g8 << 8) | b8;
    let best = cache.get(key);
    if (best === undefined) {
      let bd = Infinity; best = 0;
      for (let i = 0; i < pal.length; i++) {
        const d = dist2(r8, g8, b8, pal[i][0], pal[i][1], pal[i][2]);
        if (d < bd) { bd = d; best = i; }
      }
      cache.set(key, best);
    }
    const o = ((g * size * size) + r + b * size) * 4;
    data[o] = pal[best][0]; data[o + 1] = pal[best][1]; data[o + 2] = pal[best][2]; data[o + 3] = 255;
  }
  return { size, width: size * size, height: size, data };
}

// Ramp texture: 8 steps wide, RAMP_ROWS (128) rows high. rows[r] is an array of 1..8 hex colours, dark to light.
// A short ramp is stretched to 8 steps by picking the nearest entry. No new colours are made.
export const RAMP_ROWS = 128; // the same number as ROWS in render/palette.js
export function buildRampData(rows) {
  const data = new Uint8Array(8 * RAMP_ROWS * 4);
  for (let r = 0; r < RAMP_ROWS; r++) {
    const ramp = rows[r];
    for (let s = 0; s < 8; s++) {
      let rgb = [255, 0, 255]; // magenta marks an empty row
      if (ramp && ramp.length) {
        const idx = ramp.length === 1 ? 0 : Math.round((s / 7) * (ramp.length - 1));
        const c = ramp[idx];
        rgb = typeof c === 'string' ? hexToRgb(c) : c;
      }
      const o = (r * 8 + s) * 4;
      data[o] = rgb[0]; data[o + 1] = rgb[1]; data[o + 2] = rgb[2]; data[o + 3] = 255;
    }
  }
  return { width: 8, height: RAMP_ROWS, data };
}
