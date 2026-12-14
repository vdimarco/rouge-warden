// Low-res target size (research/rendering.md 2.1, ARCHITECTURE 2.3).
// Base scale B: whole number, B = round(shortSide / target), moved so the short side lands in the range,
// area at most 160k pixels (scaled with the pixel-size setting). This is the classic look: one texel is
// B device pixels, and the UI scale and the zoom steps (CONFIG.zoomPxPerTile) are measured in it.
// Detail D (user 2026-12-13, "they're too pixel"): the finer setting draws D texels for every base texel,
// so the scene keeps the same framing with D times the pixels on each axis. The texel is then
// scale = B / D device pixels, which need not be whole: the upscale pass filters it sharp-bilinear
// (shaders/upscale.glsl.js). D is in quarter steps (at high, B over a whole scale; see below), at most B (a texel is never under one device pixel),
// and the fine area is capped (MAX_FINE_AREA) for phones and the frame budget. Low graphics keeps D at
// LOW_DETAIL (the software frame budget, perf.e2e).
// High (user 2026-12-14, "higher res"): 'high' picks D by texel rows, not a fixed x2: D = B * HIGH_ROWS / short,
// rounded up to a quarter step, so every screen gets about 540 rows of texels (1920x1080: 960x540 at exactly
// 2 device px; 1280x720: 960x540 at 1.33; 2560x1440: 960x540 at 2.67). Of that step and the next one up, a
// whole or half device-pixel scale is preferred (the sharp-bilinear upscale is then exact nearest or an even
// 2-column pattern). The area is capped at MAX_HIGH_AREA (phones: 1688x780 device px gives D 1.75). Unit lines
// are 1 texel at 'high' (line in the result), round(D) texels elsewhere.
// Whole scale (graphics round 2, 2026-12-14): the drawing buffer is in physical pixels up to DPR 3
// (gl/context.js MAX_DPR), and at 'high' a scale of 1.5 device px a texel or more snaps to the next whole
// scale down (more texels) when its area fits the cap (5% slack); the Unity 2D Pixel Perfect Camera rule of a
// whole upscale. It never snaps up: round 2 first did, and that took 14 to 25% of the texel rows from every
// phone and from 1440p (critic, iPhone 13 at DPR 3: 457 -> 392 rows, Pixel 7 466 -> 363, iPhone SE 502 -> 377),
// so the player's "higher res" went backwards. When no whole scale down fits, the fractional scale stays and
// the sharp-bilinear upscale draws it (1 device px blended at a texel edge). One cap (MAX_HIGH_AREA) for
// Medium and High graphics: a separate High cap drew 1266x585 on DPR 3 phones for +38% frame time.
// The target gets a 1-texel margin on every side for the sub-texel shift.
import { CONFIG } from '../core/config.js';

const TARGET = { high: 240, fine: 240, small: 300, medium: 240, large: 180 };
const DETAIL = { fine: 2 };
export const PIXEL_SIZES = Object.freeze(['high', 'fine', 'small', 'medium', 'large']);
const MAX_AREA = 160000;
export const MAX_FINE_AREA = 440000;
export const HIGH_ROWS = 540;
export const MAX_HIGH_AREA = 560000;
// The whole scale down may pass the cap by this share (2214x1006 went 560,045 texels at scale 2, over by 45, to scale 3).
const WHOLE_SLACK = 1.05;
export const LOW_DETAIL = 1;
// Device pixel ratio cap (graphics round 2: was 2, so a DPR 3 phone drew a 2x buffer the browser stretched 1.5x).
export const MAX_DPR = 3;
// Drawing-buffer DPR by graphics quality (track U, 2026-12-14). High keeps the physical pixels of a DPR 3
// phone (MAX_DPR). Medium and Low cap the buffer at DPR 2: on a DPR 3 phone the full-ratio buffer cost about
// 12 to 13% frame time (SwiftShader, e39a7f91 against 2bd31949) for the upscale, the world UI and the HUD at
// 2.25 times the pixels and 4% more texels, and the world has nearly the same texel rows either way (the texel
// count follows the short side and the area cap). The browser stretches the DPR 2 buffer 1.5x; at 'high' the texel scale is then
// fractional (1.5 to 1.8 device px a texel) and drawn sharp-bilinear (shaders/upscale.glsl.js), the rows of
// 2bd31949 (iPhone 13: 985x455, was 1013x468 at DPR 3; the critics saw no gain from the 3% more rows). MDN "Window.devicePixelRatio" (canvas backing store) and the Unity 2D Pixel Perfect
// Camera documentation (a reference resolution, upscaled) are the sources; none of them caps by quality,
// that part is our frame budget.
export const DPR_CAP = Object.freeze({ high: MAX_DPR, medium: 2, low: 2 });
export function canvasDpr(dpr, quality) {
  return Math.min(DPR_CAP[quality] ?? MAX_DPR, Math.max(1, typeof dpr === 'number' && dpr > 0 ? dpr : 1));
}

// deviceW, deviceH in device pixels (DPR already applied and capped).
// opts: { pixelSize: 'high'|'fine'|'small'|'medium'|'large' (default medium), quality: 'low'|..., detail: number }
// -> { low:[w,h] with margin, view:[w,h] without, scale (device px a texel), base (B, whole),
//      detail (D), line (unit outline width in texels), thin ('high' with D over 1: 1-texel unit lines,
//      inner unit lines in sel-out), margin: 1 }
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

  const high = opts.pixelSize === 'high' && opts.detail === undefined;
  let d = opts.detail ?? DETAIL[opts.pixelSize] ?? 1;
  if (high) {
    const q = (v) => Math.ceil(v * 4 - 1e-9) / 4;
    const neat = (dd) => { const r = (s / dd) * 2; return Math.abs(r - Math.round(r)) < 1e-6; };
    d = q((s * HIGH_ROWS) / short);
    if (!neat(d) && neat(d + 0.25)) d += 0.25;
  }
  if (opts.quality === 'low') d = Math.min(d, LOW_DETAIL);
  d = Math.max(1, Math.min(d, s));
  const cells = (n, dd) => Math.ceil((n * dd) / s - 1e-9);
  const fineArea = (dd) => (cells(deviceW, dd) + 2) * (cells(deviceH, dd) + 2);
  const cap = high ? MAX_HIGH_AREA : MAX_FINE_AREA;
  while (d > 1 && fineArea(d) > cap) d = Math.max(1, Math.ceil(d * 4 - 1) / 4);
  if (high && d > 1) {
    const sc = s / d;
    if (sc >= 1.5 - 1e-9 && Math.abs(sc - Math.round(sc)) > 1e-6) {
      const dn = s / Math.floor(sc);
      if (dn <= s && fineArea(dn) <= cap * WHOLE_SLACK) d = dn; // never up: that loses texel rows
    }
  }
  const scale = s / d;
  const vw = cells(deviceW, d), vh = cells(deviceH, d);
  const line = high ? 1 : Math.max(1, Math.round(d));
  return { low: [vw + 2, vh + 2], view: [vw, vh], scale, base: s, detail: d, line, thin: high && d > 1, margin: 1 };
}
