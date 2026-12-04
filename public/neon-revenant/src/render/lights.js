// render/lights.js: the CPU light list and the 64x4 light data texture. Lane D.
// Spec: SYNTHESIS 1.4 item 3, G9, CONTRACTS 2.2 (light texture layout) and section 3 lane D.
//
// SoA store, capacity LIGHTING.lightCapacity (64). Ids are slot indices and stay valid until
// remove(). Nothing here allocates after createLights().
//
//   const lights = createLights();
//   const id = lights.add(x, y, radius, r, g, b, intensity, height, LIGHT_FLAG.SHADOW | LIGHT_FLAG.FOG);
//   lights.update();                                  once per fixed tick: ages transient flashes
//   const tex = lights.createTexture(registry);       once (integration): RGBA32F 64x4, texelFetch only
//   const n = lights.upload(view);                    once per frame: cull, pack, upload; returns visible count
//
// Rules (G9): a light is kept while its circle touches the padded low-res rect. Radius is clamped
// to LIGHTING.lightRadiusMax (128 px). When more lights are visible than `lights.maxLights`, the
// ones with the highest `intensity * radius / (1 + distance to the view centre / 128)` are kept.
// Flicker is a deterministic hash of (id, tick >> 2), so it is the same on every machine (15 Hz).

import { LIGHTING, LOW_W, LOW_H, PAD_X, PAD_Y, INTERNAL_W, INTERNAL_H } from '../config.js';
import { LIGHT_TEX, LIGHT_FLAG, lightTexOffset, hash2i, hashToFloat } from '../contracts.js';

export const LIGHT_TEX_NAME = 'lightTex';

/**
 * @param {number} [capacity]
 * @returns {Lights}
 */
export function createLights(capacity = LIGHTING.lightCapacity) {
  const cap = Math.min(capacity | 0, LIGHT_TEX.W);
  const F = () => new Float32Array(cap);
  const x = F(), y = F(), radius = F(), r = F(), g = F(), b = F(), intensity = F(), height = F();
  const srcRadius = F(), coneX = F(), coneY = F(), coneCos = F(), flicker = F();
  const flags = new Uint8Array(cap), alive = new Uint8Array(cap);
  const ttl = new Int32Array(cap), ttl0 = new Int32Array(cap);
  const score = new Float32Array(cap), picked = new Uint8Array(cap);
  const data = new Float32Array(LIGHT_TEX.FLOATS);
  let tex = null;

  const lights = {
    capacity: cap,
    /** Visible-light cap for cullAndPack (quality.maxLights). */
    maxLights: LIGHTING.maxLightsHigh,
    /** Live lights, including transient ones. */
    count: 0,
    /** Visible lights after the last cullAndPack / upload. */
    visible: 0,
    /** Lights dropped by the cap in the last cullAndPack. */
    dropped: 0,
    /** CPU copy of the light texture (LIGHT_TEX layout). */
    data,
    /** @type {object|null} TexHandle after createTexture(). */
    tex: null,
    x, y, radius, intensity, flags, alive,

    /**
     * Add a light. Colour is linear rgb 0..1, intensity is a multiplier (about 1 to 4), height is
     * px above the wall plane (LIGHTING.lightHeightDefault 24, raking 8). Returns the id, or -1
     * when the list is full.
     */
    add(px, py, rad, cr, cg, cb, inten, h, fl) {
      let id = -1;
      for (let i = 0; i < cap; i++) if (!alive[i]) { id = i; break; }
      if (id < 0) return -1;
      alive[id] = 1; lights.count++;
      x[id] = px; y[id] = py;
      radius[id] = rad > LIGHTING.lightRadiusMax ? LIGHTING.lightRadiusMax : rad;
      r[id] = cr; g[id] = cg; b[id] = cb; intensity[id] = inten;
      height[id] = h > 0 ? h : LIGHTING.lightHeightDefault;
      flags[id] = fl & 255;
      srcRadius[id] = 3; coneX[id] = 0; coneY[id] = 1; coneCos[id] = -1;
      flicker[id] = (fl & LIGHT_FLAG.FLICKER) ? LIGHTING.flameLightFlicker : 0;
      ttl[id] = 0; ttl0[id] = 0;
      return id;
    },
    set(id, px, py) { x[id] = px; y[id] = py; },
    setIntensity(id, v) { intensity[id] = v; },
    setColor(id, cr, cg, cb) { r[id] = cr; g[id] = cg; b[id] = cb; },
    setRadius(id, rad) { radius[id] = rad > LIGHTING.lightRadiusMax ? LIGHTING.lightRadiusMax : rad; },
    /** Source radius in px: larger gives softer shadow edges (default 3). */
    setSource(id, px) { srcRadius[id] = px; },
    /** Spot cone: unit direction (world, y down) and the cosine of the half angle. Sets LIGHT_FLAG.CONE. */
    setCone(id, dx, dy, cosHalf) {
      const l = Math.hypot(dx, dy) || 1;
      coneX[id] = dx / l; coneY[id] = dy / l; coneCos[id] = cosHalf; flags[id] |= LIGHT_FLAG.CONE;
    },
    /** Flicker depth 0..1 (0.1 = 10%). Sets or clears LIGHT_FLAG.FLICKER. */
    setFlicker(id, amount) {
      flicker[id] = amount;
      if (amount > 0) flags[id] |= LIGHT_FLAG.FLICKER; else flags[id] &= ~LIGHT_FLAG.FLICKER;
    },
    remove(id) { if (id >= 0 && id < cap && alive[id]) { alive[id] = 0; lights.count--; } },
    clear() { alive.fill(0); lights.count = 0; },

    /** Transient light: full intensity now, fading to zero (squared) over `ticks`. Unshadowed fog off. */
    flash(px, py, rad, cr, cg, cb, inten, ticks) {
      const id = lights.add(px, py, rad, cr, cg, cb, inten, LIGHTING.lightHeightRaking, LIGHT_FLAG.SHADOW | LIGHT_FLAG.TRANSIENT);
      if (id < 0) return;
      ttl[id] = ttl0[id] = ticks > 1 ? ticks | 0 : 1;
    },

    /** Call once per fixed tick: ages and frees transient lights. */
    update() {
      for (let i = 0; i < cap; i++) {
        if (!alive[i] || !(flags[i] & LIGHT_FLAG.TRANSIENT)) continue;
        if (--ttl[i] <= 0) { alive[i] = 0; lights.count--; }
      }
    },

    /**
     * Cull against the padded low-res rect of `view`, apply flicker and flash fade, and write the
     * LIGHT_TEX layout into `out` (LIGHT_TEX.FLOATS floats). Returns the visible count.
     * @param {{camIntX:number, camIntY:number, tick:number}} view
     * @param {Float32Array} out
     */
    cullAndPack(view, out) {
      const x0 = view.camIntX - PAD_X, y0 = view.camIntY - PAD_Y, x1 = x0 + LOW_W, y1 = y0 + LOW_H;
      const cx = view.camIntX + INTERNAL_W * 0.5, cy = view.camIntY + INTERNAL_H * 0.5;
      const tick = view.tick | 0;
      let n = 0;
      for (let i = 0; i < cap; i++) {
        picked[i] = 0; score[i] = -1;
        if (!alive[i] || !(intensity[i] > 0) || !(radius[i] > 0)) continue;
        const qx = x[i] < x0 ? x0 : x[i] > x1 ? x1 : x[i];
        const qy = y[i] < y0 ? y0 : y[i] > y1 ? y1 : y[i];
        const dx = x[i] - qx, dy = y[i] - qy;
        if (dx * dx + dy * dy > radius[i] * radius[i]) continue;
        const ex = x[i] - cx, ey = y[i] - cy;
        score[i] = intensity[i] * radius[i] / (1 + Math.sqrt(ex * ex + ey * ey) / 128);
        n++;
      }
      const max = lights.maxLights < cap ? lights.maxLights : cap;
      lights.dropped = n > max ? n - max : 0;
      const keep = n > max ? max : n;
      for (let k = 0; k < keep; k++) {
        // Lowest id first while everything fits (stable rows frame to frame), best score otherwise.
        let best = -1;
        if (n <= max) { for (let i = 0; i < cap; i++) if (score[i] >= 0 && !picked[i]) { best = i; break; } }
        else { let bs = -1; for (let i = 0; i < cap; i++) if (!picked[i] && score[i] > bs) { bs = score[i]; best = i; } }
        picked[best] = 1;
        const i = best, fl = flags[i];
        let inten = intensity[i];
        if (fl & LIGHT_FLAG.FLICKER) inten *= 1 - flicker[i] * hashToFloat(hash2i(i + 101, tick >> 2));
        if (fl & LIGHT_FLAG.TRANSIENT) { const t = ttl0[i] > 0 ? ttl[i] / ttl0[i] : 0; inten *= t * t; }
        let o = lightTexOffset(k, LIGHT_TEX.ROW_POS, 0);
        out[o] = x[i]; out[o + 1] = y[i]; out[o + 2] = radius[i]; out[o + 3] = height[i];
        o = lightTexOffset(k, LIGHT_TEX.ROW_COLOR, 0);
        out[o] = r[i]; out[o + 1] = g[i]; out[o + 2] = b[i]; out[o + 3] = inten;
        o = lightTexOffset(k, LIGHT_TEX.ROW_CONE, 0);
        out[o] = srcRadius[i]; out[o + 1] = coneX[i]; out[o + 2] = coneY[i]; out[o + 3] = (fl & LIGHT_FLAG.CONE) ? coneCos[i] : -1;
        o = lightTexOffset(k, LIGHT_TEX.ROW_MISC, 0);
        out[o] = fl; out[o + 1] = 0; out[o + 2] = flicker[i]; out[o + 3] = i;
      }
      lights.visible = keep;
      return keep;
    },

    /** Create (or re-spec) the light data texture. RGBA32F, NEAREST, read with texelFetch only (G9). */
    createTexture(registry) {
      tex = lights.tex = registry.textureData(LIGHT_TEX_NAME, LIGHT_TEX.W, LIGHT_TEX.H, 'RGBA32F');
      return tex;
    },

    /** cullAndPack into the internal array and upload it. Returns the visible count. */
    upload(view) {
      const n = lights.cullAndPack(view, data);
      if (tex) tex.set(data);
      return n;
    },
  };
  return lights;
}
