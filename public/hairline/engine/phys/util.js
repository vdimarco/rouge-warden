// Small math helpers for phys. Pure. No DOM.

export const approach = (v, target, step) =>
  v < target ? Math.min(v + step, target) : Math.max(v - step, target);

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;

// Position for drawing: mix the old and new tick, then round to whole px.
export function renderPos(prevX, prevY, x, y, alpha) {
  return { x: Math.round(lerp(prevX, x, alpha)), y: Math.round(lerp(prevY, y, alpha)) };
}

// FNV-1a hash of any plain object. Used by determinism tests.
export function hashState(obj) {
  const s = JSON.stringify(obj);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
