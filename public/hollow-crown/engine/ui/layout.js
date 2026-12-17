// UI layout: integer UI scale, safe-area insets, anchors and the three named layouts
// (ARCHITECTURE 2.10, 3.1, 7.2). One UI pixel is k device pixels. k starts at the world scale S
// (so UI and world pixels match) and grows on small phones until 7 px tall words are at least
// 12 css px.
import { lowResSize, MAX_DPR } from '../render/size.js'; // pure size math, no GPU modules (CR-code 4)

export const LAYOUTS = ['desktop', 'landscape-phone', 'portrait-phone'];
export const MIN_TEXT_CSS = 12;
export const MIN_TOUCH_CSS = 44;
export { MAX_DPR };

// view: { w, h (css px), dpr, safe: { top, right, bottom, left } css px, scale (world S), pixelSize, touch (coarse pointer) }
export function computeLayout(view) {
  const w = view.w, h = view.h;
  const dpr = Math.min(MAX_DPR, view.dpr || 1);
  const safe = { top: 0, right: 0, bottom: 0, left: 0, ...(view.safe || {}) };
  const devW = Math.round(w * dpr), devH = Math.round(h * dpr);
  const S = view.scale || lowResSize(devW, devH, { pixelSize: view.pixelSize }).base; // base: UI px follow the classic world pixel
  const name = view.touch || Math.min(w, h) <= 500 ? (h > w ? 'portrait-phone' : 'landscape-phone') : 'desktop';
  // Desktop (user 2026-12-11, "the HUD takes up half the screen"): UI pixels are 2/3 of a world
  // pixel (1280x720: 2 device px, 1920x1080: 3), so the HUD covers less of the view. Phones keep k = S.
  let k = name === 'desktop' && S >= 3 ? Math.max(2, Math.round((S * 2) / 3)) : Math.max(1, S);
  // Touch targets are sized in CSS pixels even on large tablets.
  if (view.touch) k = Math.min(k, Math.round(2 * dpr));
  while ((7 * k) / dpr < MIN_TEXT_CSS) k++;
  const u = dpr / k; // UI px per css px
  const cssSafe = { x: safe.left, y: safe.top, w: w - safe.left - safe.right, h: h - safe.top - safe.bottom };
  const sx = Math.ceil(safe.left * u), sy = Math.ceil(safe.top * u);
  const uiW = Math.floor(devW / k), uiH = Math.floor(devH / k);
  const sr = Math.min(uiW, Math.floor((w - safe.right) * u)), sb = Math.min(uiH, Math.floor((h - safe.bottom) * u));
  const L = {
    name, w, h, dpr, k, scale: S, devW, devH, uiW, uiH,
    cssPerUi: k / dpr,
    cssSafe,
    safe: { x: sx, y: sy, w: sr - sx, h: sb - sy },
    toUi: (cx, cy) => [cx * u, cy * u],
    toCss: (ux, uy) => [ux / u, uy / u],
    // A rect in css px from a UI rect.
    cssRect: (r) => ({ x: r.x / u, y: r.y / u, w: r.w / u, h: r.h / u }),
    // Smallest whole UI length that is at least `css` css px.
    uiLen: (css) => Math.ceil(css * u - 1e-9),
    // Place a w x h box (UI px) at an anchor of the safe area. where: 'top-left', 'top', 'top-right',
    // 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'. opts: { margin, dx, dy }
    anchor(where, bw, bh, opts = {}) {
      const m = opts.margin ?? 2, s = L.safe;
      const [v, hz] = where.includes('-') ? where.split('-') : ['top', 'bottom'].includes(where) ? [where, 'center'] : ['middle', where === 'center' ? 'center' : where];
      const x = hz === 'left' ? s.x + m : hz === 'right' ? s.x + s.w - m - bw : s.x + Math.floor((s.w - bw) / 2);
      const y = v === 'top' ? s.y + m : v === 'bottom' ? s.y + s.h - m - bh : s.y + Math.floor((s.h - bh) / 2);
      return { x: x + (opts.dx || 0), y: y + (opts.dy || 0), w: bw, h: bh };
    },
    // True when a UI rect lies inside the safe area.
    inside: (r) => r.x >= L.safe.x && r.y >= L.safe.y && r.x + r.w <= L.safe.x + L.safe.w && r.y + r.h <= L.safe.y + L.safe.h,
  };
  return L;
}

// Browser only: the CSS safe-area insets (notches, home bar) in css px.
export function readSafeArea(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || !doc.body) return { top: 0, right: 0, bottom: 0, left: 0 };
  const el = doc.createElement('div');
  el.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;' +
    'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  doc.body.appendChild(el);
  const cs = getComputedStyle(el);
  const r = { top: parseFloat(cs.paddingTop) || 0, right: parseFloat(cs.paddingRight) || 0, bottom: parseFloat(cs.paddingBottom) || 0, left: parseFloat(cs.paddingLeft) || 0 };
  el.remove();
  return r;
}
