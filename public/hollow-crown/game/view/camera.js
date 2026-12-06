// Game camera rules (ARCHITECTURE 7.1, 8; package EI) on top of the pixel camera of engine/render.
// Follow and lock, pan (edge, keys, drag), clamp to the map, zoom steps, screen shake.
// Shake moves the target by whole texels for at most 0.2 s and is off with reduced motion.
import { CONFIG } from '../../engine/core/index.js';

export function createGameCamera(pixelCam, opts = {}) {
  const map = opts.map || [CONFIG.map.w, CONFIG.map.h];
  const margin = opts.margin ?? 6;
  const zooms = CONFIG.zoomPxPerTile;
  const st = { x: map[0] / 2, z: map[1] / 2, zoom: 1, lock: false, follow: null, shakeT: 0, shakeDur: 0, shakePx: 0, ox: 0, oz: 0 };
  let reducedMotion = !!opts.reducedMotion;
  pixelCam.setZoom(st.zoom);

  const clamp = () => {
    st.x = Math.max(margin, Math.min(map[0] - margin, st.x));
    st.z = Math.max(margin, Math.min(map[1] - margin, st.z));
  };

  const cam = {
    pixel: pixelCam,
    get x() { return st.x; },
    get z() { return st.z; },
    get zoom() { return st.zoom; },
    get locked() { return st.lock; },
    set(x, z) { st.x = x; st.z = z; clamp(); },
    pan(dx, dz) { if (!st.lock) { st.x += dx; st.z += dz; clamp(); } },
    // step: +1 zooms out, -1 zooms in (engine/input `zoom` command).
    zoomBy(step) { cam.setZoom(st.zoom + step); },
    setZoom(i) { st.zoom = Math.max(0, Math.min(zooms.length - 1, i | 0)); pixelCam.setZoom(st.zoom); },
    // fn() -> [x, z] or null; used while locked or while center is held.
    follow(fn) { st.follow = fn; },
    setLock(on) { st.lock = !!on; },
    toggleLock() { st.lock = !st.lock; },
    setReducedMotion(on) { reducedMotion = !!on; },
    // px: shake size in low-res texels (1 to 2), seconds: at most 0.2.
    shake(px = 1, seconds = 0.15) {
      if (reducedMotion) return;
      st.shakePx = Math.min(2, Math.max(st.shakePx, px)); st.shakeDur = st.shakeT = Math.min(0.2, seconds);
    },
    // dt: frame seconds; rng: { float() } (the fx stream, so checks stay deterministic).
    update(dt, rng) {
      if (st.follow && (st.lock || st.following)) {
        const p = st.follow();
        if (p) { st.x = p[0]; st.z = p[1]; clamp(); }
      }
      st.ox = 0; st.oz = 0;
      if (st.shakeT > 0) {
        st.shakeT = Math.max(0, st.shakeT - dt);
        const t = 1 / (pixelCam.pxPerTile || zooms[st.zoom]);
        const r = () => (rng ? rng.float() : 0.5) * 2 - 1;
        st.ox = Math.round(r() * st.shakePx) * t; st.oz = Math.round(r() * st.shakePx) * t;
        if (st.shakeT === 0) st.shakePx = 0;
      }
      pixelCam.setTarget(st.x + st.ox, st.z + st.oz, 0);
    },
    // Held center (Space): follow while held.
    setFollowing(on) { st.following = !!on; },
    info() { return { x: st.x, z: st.z, zoom: st.zoom, lock: st.lock, shake: st.shakeT > 0 }; },
  };
  return cam;
}
