// Low-res target size (research/rendering.md 2.1, ARCHITECTURE 2.3).
// Base scale B: whole number, B = round(shortSide / target), moved so the short side lands in the range,
// area at most 160k pixels (scaled with the pixel-size setting). This is the classic look: one texel is
// B device pixels, and the UI scale and the zoom steps (CONFIG.zoomPxPerTile) are measured in it.
// Detail D (user 2026-12-13, "they're too pixel"): the finer setting draws D texels for every base texel,
// so the scene keeps the same framing with D times the pixels on each axis. The texel is then
// scale = B / D device pixels, which need not be whole: the upscale pass filters it sharp-bilinear
// (shaders/upscale.glsl.js). D is in quarter steps, at most B (a texel is never under one device pixel),
// and the fine area is capped (MAX_FINE_AREA) for phones and the frame budget. Low graphics keeps D at
// LOW_DETAIL (the software frame budget, perf.e2e).
// The target gets a 1-texel margin on every side for the sub-texel shift.
import { CONFIG } from '../core/config.js';

const TARGET = { fine: 240, small: 300, medium: 240, large: 180 };
const DETAIL = { fine: 2 };
export const PIXEL_SIZES = Object.freeze(['fine', 'small', 'medium', 'large']);
const MAX_AREA = 160000;
export const MAX_FINE_AREA = 440000;
export const LOW_DETAIL = 1;

// deviceW, deviceH in device pixels (DPR already applied and capped).
// opts: { pixelSize: 'fine'|'small'|'medium'|'large' (default medium), quality: 'low'|..., detail: number }
// -> { low:[w,h] with margin, view:[w,h] without, scale (device px a texel), base (B, whole),
//      detail (D), margin: 1 }
export function lowResSize(deviceW, deviceH, opts = {}) {
  const target = TARGET[opts.pixelSize] || CONFIG.lowResTarget;
  const k = target / CONFIG.lowResTarget;
  const lo = CONFIG.lowResRange[0] * k, hi = CONFIG.lowResRange[1] * k;
  const short = Math.max(1, Math.min(deviceW, deviceH));
  const miss = (s) => { const v = short / s; return v < lo ? lo - v : v > hi ? v - hi : 0; };
  const area = (s) => (Math.ceil(deviceW / s) + 2) * (Math.ceil(deviceH / s) + 2);
  const maxArea = MAX_AREA * k * k; // small pixels may use more

  let s = Math.max(1, Math.round(short / target));
  if (miss(s) > 0) {
    // Nearest whole scale that lands in the range; if none does, the one that misses least.
    let best = s, bestMiss = miss(s);
    for (let t = 1; t <= 64; t++) {
      const m = miss(t);
      if (m < bestMiss || (m === bestMiss && Math.abs(t - s) < Math.abs(best - s))) { best = t; bestMiss = m; }
    }
    s = best;
  }
  while (area(s) > maxArea && s < 64) s++;

  let d = opts.detail ?? DETAIL[opts.pixelSize] ?? 1;
  if (opts.quality === 'low') d = Math.min(d, LOW_DETAIL);
  d = Math.max(1, Math.min(d, s));
  const cells = (n, dd) => Math.ceil((n * dd) / s - 1e-9);
  const fineArea = (dd) => (cells(deviceW, dd) + 2) * (cells(deviceH, dd) + 2);
  while (d > 1 && fineArea(d) > MAX_FINE_AREA) d = Math.max(1, Math.ceil(d * 4 - 1) / 4);
  const scale = s / d;
  const vw = cells(deviceW, d), vh = cells(deviceH, d);
  return { low: [vw + 2, vh + 2], view: [vw, vh], scale, base: s, detail: d, margin: 1 };
}
