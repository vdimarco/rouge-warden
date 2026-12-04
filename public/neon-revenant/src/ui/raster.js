// ui/raster.js: lane ITEMS2. A small software pixel surface for the preview cards: the HUD's own 5x7 font and
// icons, shapes, additive light, and rigs drawn with the engine's CPU rasterizer (art/sdf.js, the same pixels
// the G-buffer pass writes). The cards live in a DOM canvas so they can sit anywhere on the page, also under
// the picture on a portrait phone.

import { smallBit, ATLAS_W } from './font.js';
import { rasterizeRig, packRig } from '../art/sdf.js';
import { PART } from '../contracts.js';

export function createSurface(w, h) {
  return { w, h, data: new Uint8ClampedArray(w * h * 4), ox: 0, oy: 0 };
}

export function fill(s, x, y, w, h, rgb, a) {
  const al = a === undefined ? 1 : a;
  const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0), x1 = Math.min(s.w, (x + w) | 0), y1 = Math.min(s.h, (y + h) | 0);
  const r = rgb >> 16 & 255, g = rgb >> 8 & 255, b = rgb & 255, d = s.data;
  for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
    const o = (yy * s.w + xx) * 4;
    if (al >= 1) { d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255; }
    else { const da = d[o + 3] / 255, na = al + da * (1 - al); d[o] = (r * al + d[o] * da * (1 - al)) / na; d[o + 1] = (g * al + d[o + 1] * da * (1 - al)) / na; d[o + 2] = (b * al + d[o + 2] * da * (1 - al)) / na; d[o + 3] = na * 255; }
  }
}
export function frame(s, x, y, w, h, rgb, a) { fill(s, x, y, w, 1, rgb, a); fill(s, x, y + h - 1, w, 1, rgb, a); fill(s, x, y + 1, 1, h - 2, rgb, a); fill(s, x + w - 1, y + 1, 1, h - 2, rgb, a); }

export function line(s, x0, y0, x1, y1, rgb, width, a) {
  const n = Math.min(400, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)));
  const w = width > 1 ? width | 0 : 1, h = w >> 1;
  for (let i = 0; i <= n; i++) fill(s, Math.round(x0 + (x1 - x0) * i / n) - h, Math.round(y0 + (y1 - y0) * i / n) - h, w, w, rgb, a);
}

/** Additive light: a soft disc of `rgb` at (x, y). */
export function glow(s, x, y, r, R, G, B, k) {
  const x0 = Math.max(0, (x - r) | 0), y0 = Math.max(0, (y - r) | 0), x1 = Math.min(s.w, Math.ceil(x + r)), y1 = Math.min(s.h, Math.ceil(y + r));
  const d = s.data;
  for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
    const q = 1 - ((xx - x) * (xx - x) + (yy - y) * (yy - y)) / (r * r);
    if (q <= 0) continue;
    const f = q * q * k, o = (yy * s.w + xx) * 4;
    d[o] += R * f; d[o + 1] += G * f; d[o + 2] += B * f;
  }
}

/** Text in the HUD's 5x7 font, 6 px advance. Returns the x after it. */
export function text(s, str, x, y, rgb, scale, a) {
  const k = scale || 1;
  for (let i = 0; i < str.length; i++) {
    const g = str.charCodeAt(i) - 32;
    if (g > 0 && g < 95) for (let c = 0; c < 5; c++) for (let r = 0; r < 7; r++) if (smallBit(g, c, r)) fill(s, x + c * k, y + r * k, k, k, rgb, a);
    x += 6 * k;
  }
  return x;
}
export function textWidth(str, scale) { return str.length ? (str.length * 6 - 1) * (scale || 1) : 0; }

/** A '#' character map. */
export function bitmap(s, rows, x, y, rgb, scale, a) {
  const k = scale || 1;
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) if (rows[r][c] === '#') fill(s, x + c * k, y + r * k, k, k, rgb, a);
}

/** An icon of the HUD atlas (font: ui/font.js), id from ui/icons.js ICON. */
export function icon(s, font, id, x, y, scale, a) {
  const t = font.icons, o = id * 4, b = font.atlasBytes, k = scale || 1;
  for (let r = 0; r < t[o + 3]; r++) for (let c = 0; c < t[o + 2]; c++) {
    const p = ((t[o + 1] + r) * ATLAS_W + t[o] + c) * 4;
    if (b[p + 3] < 128) continue;
    fill(s, x + c * k, y + r * k, k, k, (b[p] << 16) | (b[p + 1] << 8) | b[p + 2], a);
  }
}

/**
 * Rig drawing: packs rigs once, and draws a posed rig into the surface at a world position (s.ox, s.oy is the
 * world point of the surface's top left).
 * @param {object} palette render/palette.js palette (rampId, color)
 */
export function createRigPainter(s, palette) {
  const mask = new Uint8Array(s.w * s.h), ramp = new Uint8Array(s.w * s.h), level = new Uint8Array(s.w * s.h);
  const packed = new Map();
  const lut = new Uint8Array(64 * 8 * 3);
  const tmp = new Float32Array(3);
  let loaded = false;
  const opts = { originX: 0, originY: 0, facing: 1, rootX: 0, rootY: 0, rampSwap: 0, outLevel: level, light: [-0.45, 0.75, 0.5] };
  function colours() {
    if (loaded) return;
    loaded = true;
    for (let r = 0; r < 48; r++) for (let l = 0; l < 8; l++) { palette.color(r, l, tmp); lut[(r * 8 + l) * 3] = tmp[0] * 255; lut[(r * 8 + l) * 3 + 1] = tmp[1] * 255; lut[(r * 8 + l) * 3 + 2] = tmp[2] * 255; }
  }
  function pack(rig) {
    let p = packed.get(rig);
    if (!p) {
      const pk = packRig(rig, { rampId: (n) => palette.rampId(n), fresh: true });
      const em = new Uint8Array(rig.parts ? rig.parts.length + 1 : 256);
      for (let row = 0; row < pk.partCount; row++) em[pk.source[row] + 1] = Math.floor(pk.parts[row * PART.FLOATS + PART.T3_FLAGS] / 256);
      p = { pk, em };
      packed.set(rig, p);
    }
    return p;
  }
  return {
    /** The palette changed (a new biome): read its colours again. */
    reset() { loaded = false; },
    /** alpha < 1 draws a ghost (the holo decoy). */
    draw(rig, bones, x, y, facing, rampSwap, boost, alpha) {
      colours();
      const p = pack(rig);
      opts.originX = Math.round(s.ox); opts.originY = Math.round(s.oy); opts.facing = facing < 0 ? -1 : 1;
      opts.rootX = Math.round(x); opts.rootY = Math.round(y); opts.rampSwap = rampSwap || 0;
      rasterizeRig(p.pk, bones, s.w, s.h, mask, ramp, opts);
      const d = s.data, a = alpha === undefined ? 1 : alpha;
      for (let i = 0; i < mask.length; i++) {
        const m = mask[i];
        if (!m) continue;
        const em = p.em[m];
        let l = em > 0 ? 6 : level[i] + 2;
        l += boost | 0;
        if (l > 7) l = 7;
        const c = (Math.min(47, ramp[i]) * 8 + l) * 3, o = i * 4;
        d[o] = lut[c] * a + d[o] * (1 - a); d[o + 1] = lut[c + 1] * a + d[o + 1] * (1 - a); d[o + 2] = lut[c + 2] * a + d[o + 2] * (1 - a); d[o + 3] = 255;
      }
    },
    /** 0xRRGGBB of a ramp id at a level. */
    rgb(r, l) { colours(); const c = (Math.min(47, r) * 8 + (l === undefined ? 6 : l)) * 3; return (lut[c] << 16) | (lut[c + 1] << 8) | lut[c + 2]; },
  };
}
