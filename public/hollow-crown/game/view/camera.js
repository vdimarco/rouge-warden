// Game camera rules (ARCHITECTURE 7.1, 8; package EI) on top of the pixel camera of engine/render.
// Follow and lock, pan (edge, keys, drag), clamp to the map, zoom steps, screen shake.
// Shake moves the target by whole texels for at most 0.2 s and is off with reduced motion.
// Clamp (R1 CR-style 13, CR-game 14): with opts.viewSize() -> [lowW, lowH] (low-res texels), the target
// is kept so the visible ground stays inside the map plus `border` tiles (default 2), at every zoom and
// layout; a view wider than that is centred. Without viewSize the old margin rule holds.
// Phones (Mobile package): setFit({ ppt, pad, focus }) sets the pixel size of a tile at the middle
// zoom step (the others scale with it), the HUD cover of each view edge in low-res texels
// (pad [left, top, right, bottom]) and where the followed point sits (focus [x, y] texels from the
// view centre, the middle of the part of the screen the HUD leaves clear). The clamp then keeps the
// clear part, not the whole view, inside the map plus border. setFit(null) is the desktop rule.
import { CONFIG } from '../../engine/core/index.js';

export function createGameCamera(pixelCam, opts = {}) {
  const map = opts.map || [CONFIG.map.w, CONFIG.map.h];
  const margin = opts.margin ?? 6;
  const border = opts.border ?? 2;
  const viewSize = opts.viewSize || null;
  const sinP = Math.sin(((opts.pitchDeg ?? CONFIG.pitchDeg) * Math.PI) / 180);
  const zooms = CONFIG.zoomPxPerTile;
  const st = { x: map[0] / 2, z: map[1] / 2, zoom: 1, lock: false, follow: null, shakeT: 0, shakeDur: 0, shakePx: 0, ox: 0, oz: 0 };
  let reducedMotion = !!opts.reducedMotion;
  let heightAt = opts.heightAt || null; // ground height under the target (the map has hills)
  let fitOpt = null; // phone fit: { ppt, pad: [l, t, r, b], focus: [x, y] } (texels)
  // Pixels per tile now: the zoom step, scaled on phones so the middle step is fitOpt.ppt.
  const ppt = () => (fitOpt ? Math.max(6, Math.round((fitOpt.ppt * zooms[st.zoom]) / zooms[1])) : zooms[st.zoom]);
  const applyPx = () => { if (fitOpt) pixelCam.setPxPerTile(ppt()); else pixelCam.setZoom(st.zoom); };
  applyPx();

  // lo, hi: the clear part's edges from the target (tiles); keeps that part in [-border, size + border].
  const fit = (v, lo, hi, size) => (hi - lo >= size + 2 * border ? size / 2 - (lo + hi) / 2 : Math.max(-border - lo, Math.min(size + border - hi, v)));
  // While the camera follows the hero (the default) it keeps the hero centred, also near the map edge
  // (user 2026-12-11): only the target is kept on the map. A free camera keeps the view on the map.
  const centred = () => !!(st.follow && (st.lock || st.following));
  const clamp = () => {
    if (centred()) { st.x = Math.max(0, Math.min(map[0], st.x)); st.z = Math.max(0, Math.min(map[1], st.z)); return; }
    const vs = viewSize && viewSize();
    if (vs && vs[0] > 0) {
      const p = ppt(), t = 1 / p;
      const hw = vs[0] / 2 / p, hd = vs[1] / 2 / p / sinP; // half width and half ground depth (tiles)
      const pad = fitOpt && fitOpt.pad;
      const pl = pad ? pad[0] * t : 0, pt = pad ? (pad[1] * t) / sinP : 0, pr = pad ? pad[2] * t : 0, pb = pad ? (pad[3] * t) / sinP : 0;
      st.x = fit(st.x, -hw + pl, hw - pr, map[0]); st.z = fit(st.z, -hd + pt, hd - pb, map[1]);
      return;
    }
    st.x = Math.max(margin, Math.min(map[0] - margin, st.x));
    st.z = Math.max(margin, Math.min(map[1] - margin, st.z));
  };

  const fp = [0, 0];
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
    setZoom(i) { st.zoom = Math.max(0, Math.min(zooms.length - 1, i | 0)); applyPx(); clamp(); },
    // Phones: see the top of this file. fit: { ppt, pad, focus } or null.
    setFit(f) { fitOpt = f ? { ppt: f.ppt || zooms[1], pad: f.pad || [0, 0, 0, 0], focus: f.focus || [0, 0] } : null; applyPx(); clamp(); },
    get fit() { return fitOpt; },
    get pxPerTile() { return ppt(); },
    // World point that puts p (the followed point) at the focus: [x, z].
    focusOf(x, z, out = [0, 0]) {
      const f = fitOpt && fitOpt.focus, t = 1 / ppt();
      out[0] = f ? x - f[0] * t : x; out[1] = f ? z - (f[1] * t) / sinP : z;
      return out;
    },
    clamp() { clamp(); },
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
        if (p) {
          cam.focusOf(p[0], p[1], fp);
          // Locked: exact. Following (the default in a match): eased, so the 30 Hz sim steps of the hero
          // do not jolt the view; a far jump (respawn, a new match) is taken at once.
          const dx = fp[0] - st.x, dz = fp[1] - st.z;
          if (st.lock || dx * dx + dz * dz > 64) { st.x = fp[0]; st.z = fp[1]; }
          else { const k = 1 - Math.exp(-dt * 10); st.x += dx * k; st.z += dz * k; }
          clamp();
        }
      }
      clamp(); // the layout or zoom may have changed
      st.ox = 0; st.oz = 0;
      if (st.shakeT > 0) {
        st.shakeT = Math.max(0, st.shakeT - dt);
        const t = 1 / ppt();
        const r = () => (rng ? rng.float() : 0.5) * 2 - 1;
        st.ox = Math.round(r() * st.shakePx) * t; st.oz = Math.round(r() * st.shakePx) * t;
        if (st.shakeT === 0) st.shakePx = 0;
      }
      const tx = st.x + st.ox, tz = st.z + st.oz;
      pixelCam.setTarget(tx, tz, heightAt ? heightAt(tx, tz) : 0);
    },
    // Held center (Space): follow while held.
    setFollowing(on) { st.following = !!on; },
    setHeight(fn) { heightAt = fn || null; },
    info() { return { x: st.x, z: st.z, zoom: st.zoom, lock: st.lock, shake: st.shakeT > 0, ppt: ppt(), following: !!st.following, fit: fitOpt }; },
  };
  return cam;
}
