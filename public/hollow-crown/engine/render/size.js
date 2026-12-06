// Low-res target size (research/rendering.md 2.1, ARCHITECTURE 2.3).
// Whole-number scale S = round(shortSide / target), moved so the short side lands in the range,
// area at most 160k pixels (scaled with the pixel-size setting). The target gets a 1-texel margin on every side for the sub-texel shift.
import { CONFIG } from '../core/config.js';

const TARGET = { small: 300, medium: 240, large: 180 };
const MAX_AREA = 160000;

// deviceW, deviceH in device pixels (DPR already applied and capped).
// opts: { pixelSize: 'small'|'medium'|'large' }
// -> { low:[w,h] with margin, view:[w,h] without, scale, margin: 1 }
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
  const vw = Math.ceil(deviceW / s), vh = Math.ceil(deviceH / s);
  return { low: [vw + 2, vh + 2], view: [vw, vh], scale: s, margin: 1 };
}
