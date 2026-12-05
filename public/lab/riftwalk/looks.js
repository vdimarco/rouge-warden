// Riftwalk: the rules of the retro looks, with no drawing (retro.js draws them). The node test checks them.
export const LOOKS = ['normal', 'ps1', 'n64'];
export const NAMES = { normal: 'Normal', ps1: 'PS1', n64: 'N64' };
export const SHORT = 240;   // pixels on the short side of the small picture

// The size of the small picture for a view of w by h pixels: SHORT on the short side, the same shape as the view.
export function lowSize(w, h) {
  return w >= h ? { width: Math.max(1, Math.round(SHORT * w / h)), height: SHORT } : { width: SHORT, height: Math.max(1, Math.round(SHORT * h / w)) };
}

// The PS1 GPU's dither table: an offset from -4 to +3 for each pixel of a 4 by 4 block, added to the 8-bit colour
// before it is cut to 5 bits (psx-spx). Row by row.
export const PS1_DITHER = [-4, 0, -3, 1, 2, -2, 3, -1, -3, 1, -4, 0, 3, -1, 2, -2];
// The colour one channel of one pixel gets in the PS1 look: v from 0 to 1, at pixel (x, y). The same as the shader.
export function ps1Channel(v, x, y) {
  const d = PS1_DITHER[(y & 3) * 4 + (x & 3)], c = Math.min(255, Math.max(0, Math.round(v * 255) + d));
  return Math.floor(c / 8) / 31;
}
