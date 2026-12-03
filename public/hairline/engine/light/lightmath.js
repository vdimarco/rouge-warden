// Pure light helpers. No DOM, no GL. Runs in node.
import { hexToRgb } from '../core/config.js';

export const MAX_LIGHTS = 16;
export const MAX_SHADOW = 8;

// Colour as [r,g,b] in 0..1. Accepts '#rrggbb' or [r,g,b] (0..1).
export function parseColor(c) {
  if (Array.isArray(c)) return [c[0], c[1], c[2]];
  const [r, g, b] = hexToRgb(c);
  return [r / 255, g / 255, b / 255];
}

// Small stable hash of an id string. Gives each light its own flicker phase.
export function hashId(id) {
  let h = 2166136261;
  const s = String(id || '');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000;
}

// Flicker factor around 1. Pure function of time (seconds). Same time gives same value.
export function flicker(light, time) {
  const f = light.flicker;
  if (!f || !f.amp) return 1;
  const ph = hashId(light.id) * 6.2831853;
  const w = Math.sin(time * f.hz * 6.2831853 + ph) * 0.6 + Math.sin(time * f.hz * 2.31 * 6.2831853 + ph * 1.7) * 0.4;
  return Math.max(0, 1 + f.amp * w);
}

// Pack the light list into three vec4 arrays for the shader.
// L0 = x, y, z, radius. L1 = r,g,b times intensity, 1 if shadowed. L2 = dirx, diry, cos(cone/2), 1 if spot.
// view 'side': a lamp has z 0, so the shader lifts it (see Decisions by light).
export function packLights(lights, time = 0, max = MAX_LIGHTS, maxShadow = MAX_SHADOW) {
  const n = Math.min(lights.length, max);
  const L0 = new Float32Array(max * 4), L1 = new Float32Array(max * 4), L2 = new Float32Array(max * 4);
  // Shadowed lights go first so the first 8 slots are the shadow casters.
  const order = [];
  for (let i = 0; i < lights.length; i++) if (lights[i].shadow) order.push(i);
  const shadowCount = Math.min(order.length, maxShadow);
  const shadowSet = order.slice(0, shadowCount);
  const rest = [];
  for (let i = 0; i < lights.length; i++) if (!shadowSet.includes(i)) rest.push(i);
  const seq = shadowSet.concat(rest).slice(0, n);
  seq.forEach((li, slot) => {
    const l = lights[li];
    const col = parseColor(l.color);
    const k = (l.intensity == null ? 1 : l.intensity) * flicker(l, time);
    L0.set([l.x, l.y, l.z || 0, Math.max(1, l.radius)], slot * 4);
    L1.set([col[0] * k, col[1] * k, col[2] * k, slot < shadowCount ? 1 : 0], slot * 4);
    const spot = l.kind === 'spot';
    const cone = spot ? Math.cos((l.cone == null ? Math.PI / 3 : l.cone) / 2) : -1;
    const d = l.dir || 0;
    L2.set([Math.cos(d), Math.sin(d), cone, spot ? 1 : 0], slot * 4);
  });
  return { count: seq.length, shadowCount, L0, L1, L2, order: seq };
}

// Draw the dynamic occluders into a w*h two-channel map (R = 255 when covered, G = height px*4, max 255).
// origin = world position of the top-left render pixel. Heights above 63 px count as tall.
export function rasterizeOccluders(list, w, h, origin = { x: 0, y: 0 }) {
  const out = new Uint8Array(w * h * 2);
  const put = (x, y, hh) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 2;
    out[i] = 255;
    if (hh > out[i + 1]) out[i + 1] = hh;
  };
  for (const o of list) {
    const hh = Math.max(0, Math.min(255, Math.round((o.height == null ? 63.75 : o.height) * 4)));
    const cx = o.x - origin.x, cy = o.y - origin.y;
    if (o.type === 'rect') {
      const x0 = Math.round(cx - o.w / 2), x1 = Math.round(cx + o.w / 2);
      const y0 = Math.round(cy - o.h / 2), y1 = Math.round(cy + o.h / 2);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) put(x, y, hh);
    } else if (o.type === 'circle') {
      const r = o.r != null ? o.r : (o.w || 0) / 2;
      const y0 = Math.floor(cy - r), y1 = Math.ceil(cy + r), x0 = Math.floor(cx - r), x1 = Math.ceil(cx + r);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) put(x, y, hh);
      }
    } else if (o.type === 'poly' && o.pts && o.pts.length >= 6) {
      const p = o.pts;
      let miny = Infinity, maxy = -Infinity, minx = Infinity, maxx = -Infinity;
      for (let i = 0; i < p.length; i += 2) {
        miny = Math.min(miny, p[i + 1]); maxy = Math.max(maxy, p[i + 1]);
        minx = Math.min(minx, p[i]); maxx = Math.max(maxx, p[i]);
      }
      for (let y = Math.floor(cy + miny); y <= Math.ceil(cy + maxy); y++) for (let x = Math.floor(cx + minx); x <= Math.ceil(cx + maxx); x++) {
        const px = x + 0.5 - cx, py = y + 0.5 - cy;
        let inside = false;
        for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
          if ((p[i + 1] > py) !== (p[j + 1] > py) && px < ((p[j] - p[i]) * (py - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
        }
        if (inside) put(x, y, hh);
      }
    }
  }
  return out;
}
