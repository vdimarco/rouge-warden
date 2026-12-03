// Silhouette masks, IoU and diff images. Pure code: runs in node and in the browser.
// Images are RGBA byte arrays (Uint8Array or Uint8ClampedArray), row 0 at the top.

export function hexToRgb(h) {
  const s = h.replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
const dist = (r, g, b, c) => Math.hypot(r - c[0], g - c[1], b - c[2]);

// Most common border colour (levels cut to 4 bits to group near colours), as the mean of the pixels in that group.
export function estimateBg(rgba, w, h) {
  const grp = new Map();
  const add = (x, y) => {
    const i = (y * w + x) * 4;
    const k = (rgba[i] >> 4) << 8 | (rgba[i + 1] >> 4) << 4 | (rgba[i + 2] >> 4);
    const g = grp.get(k) || grp.set(k, { n: 0, r: 0, g: 0, b: 0 }).get(k);
    g.n++; g.r += rgba[i]; g.g += rgba[i + 1]; g.b += rgba[i + 2];
  };
  for (let x = 0; x < w; x++) { add(x, 0); add(x, h - 1); }
  for (let y = 1; y < h - 1; y++) { add(0, y); add(w - 1, y); }
  let best = null;
  for (const g of grp.values()) if (!best || g.n > best.n) best = g;
  return [best.r / best.n, best.g / best.n, best.b / best.n];
}

// Mask of the foreground. Two modes:
//   palette: opts.palette = hex list. A pixel is foreground when it is within paletteTol of a palette colour.
//   background: a pixel is foreground when it is farther than tol from the background colour.
// Pixels with alpha below alphaMin are never foreground.
export function silhouetteMask(rgba, w, h, opts = {}) {
  const { tol = 40, paletteTol = 28, alphaMin = 128 } = opts;
  const out = new Uint8Array(w * h);
  const pal = opts.palette ? opts.palette.map(hexToRgb) : null;
  // bg: hex string, [r,g,b], 'auto' (border estimate) or unset (auto in background mode, none in palette mode).
  const bg = opts.bg === 'auto' || (!opts.bg && !pal) ? estimateBg(rgba, w, h) : opts.bg ? (typeof opts.bg === 'string' ? hexToRgb(opts.bg) : opts.bg) : null;
  for (let p = 0, i = 0; p < w * h; p++, i += 4) {
    if (rgba[i + 3] < alphaMin) continue;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    if (pal) {
      let fg = false;
      for (const c of pal) if (dist(r, g, b, c) <= paletteTol) { fg = true; break; }
      if (fg && bg && dist(r, g, b, bg) <= tol) fg = false;
      out[p] = fg ? 1 : 0;
    } else out[p] = dist(r, g, b, bg) > tol ? 1 : 0;
  }
  return out;
}

export function maskBBox(mask, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export const maskArea = (mask) => { let n = 0; for (let i = 0; i < mask.length; i++) n += mask[i]; return n; };

// Crop to the bounding box, scale (nearest, aspect kept) so the longer side is `size`, centre on a size x size canvas.
export function normalizeMask(mask, w, h, size = 128) {
  const out = new Uint8Array(size * size);
  const bb = maskBBox(mask, w, h);
  if (!bb) return out;
  const k = size / Math.max(bb.w, bb.h);
  const nw = Math.max(1, Math.round(bb.w * k)), nh = Math.max(1, Math.round(bb.h * k));
  const ox = Math.floor((size - nw) / 2), oy = Math.floor((size - nh) / 2);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const sx = bb.x + Math.min(bb.w - 1, Math.floor((x + 0.5) / k));
    const sy = bb.y + Math.min(bb.h - 1, Math.floor((y + 0.5) / k));
    out[(oy + y) * size + ox + x] = mask[sy * w + sx];
  }
  return out;
}

// Nearest resize of a mask.
export function resizeMask(mask, w, h, nw, nh) {
  const out = new Uint8Array(nw * nh);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) out[y * nw + x] = mask[Math.min(h - 1, Math.floor((y + 0.5) * h / nh)) * w + Math.min(w - 1, Math.floor((x + 0.5) * w / nw))];
  return out;
}

// Intersection over union of two equal-size masks. Two empty masks give 1.
export function iou(a, b) {
  if (a.length !== b.length) throw new Error('iou: masks differ in size');
  let i = 0, u = 0;
  for (let k = 0; k < a.length; k++) { const x = a[k] ? 1 : 0, y = b[k] ? 1 : 0; i += x & y; u += x | y; }
  return u === 0 ? 1 : i / u;
}

// Score two RGBA images. align: 'bbox' (crop and scale both, default) or 'none' (the same size is needed; B is resized to A if not).
// Returns { iou, differPct, areaA, areaB, size, maskA, maskB } with masks at the compared size.
export function compareImages(A, B, opts = {}) {
  const { align = 'bbox', size = 128 } = opts;
  const mA = silhouetteMask(A.data, A.w, A.h, { ...opts, ...(opts.optsA || {}) });
  const mB = silhouetteMask(B.data, B.w, B.h, { ...opts, ...(opts.optsB || {}) });
  let a, b, cw, ch;
  if (align === 'none') {
    cw = A.w; ch = A.h; a = mA; b = (B.w === A.w && B.h === A.h) ? mB : resizeMask(mB, B.w, B.h, A.w, A.h);
  } else { cw = ch = size; a = normalizeMask(mA, A.w, A.h, size); b = normalizeMask(mB, B.w, B.h, size); }
  const v = iou(a, b);
  return { iou: v, differPct: (1 - v) * 100, areaA: maskArea(mA), areaB: maskArea(mB), w: cw, h: ch, maskA: a, maskB: b, bbA: maskBBox(mA, A.w, A.h), bbB: maskBBox(mB, B.w, B.h) };
}

// Diff image of two masks: both = light grey, only A = red, only B = cyan, none = dark.
export function diffImage(a, b, w, h) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p++) {
    const i = p * 4, x = a[p], y = b[p];
    const c = x && y ? [210, 210, 210] : x ? [230, 60, 60] : y ? [60, 210, 230] : [18, 20, 30];
    out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = 255;
  }
  return out;
}

// Overlay: A over B at 50 percent. Both are RGBA of the same size.
export function overlayImage(A, B, k = 0.5) {
  const out = new Uint8ClampedArray(A.length);
  for (let i = 0; i < A.length; i += 4) {
    out[i] = A[i] * (1 - k) + B[i] * k; out[i + 1] = A[i + 1] * (1 - k) + B[i + 1] * k;
    out[i + 2] = A[i + 2] * (1 - k) + B[i + 2] * k; out[i + 3] = 255;
  }
  return out;
}
