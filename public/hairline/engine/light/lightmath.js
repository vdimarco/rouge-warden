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

// Same as parseColor for a hex string, but the result is cached and shared. Do not change it.
const colorCache = new Map();
function colorOf(c) {
  if (typeof c !== 'string') return c;
  let v = colorCache.get(c);
  if (!v) { if (colorCache.size > 256) colorCache.clear(); v = parseColor(c); colorCache.set(c, v); }
  return v;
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
// out (optional): a result of an earlier call. Its arrays are filled again, so a frame makes no garbage.
export function packLights(lights, time = 0, max = MAX_LIGHTS, maxShadow = MAX_SHADOW, out = null) {
  const n = Math.min(lights.length, max);
  const res = out && out.L0.length === max * 4 ? out
    : { count: 0, shadowCount: 0, L0: new Float32Array(max * 4), L1: new Float32Array(max * 4), L2: new Float32Array(max * 4), order: [] };
  const { L0, L1, L2, order } = res;
  L0.fill(0); L1.fill(0); L2.fill(0); order.length = 0;
  // Shadowed lights go first so the first 8 slots are the shadow casters.
  let shadowCount = 0;
  for (let i = 0; i < lights.length && shadowCount < maxShadow; i++) if (lights[i].shadow) { order.push(i); shadowCount++; }
  for (let i = 0, k = 0; i < lights.length; i++) {
    if (k < shadowCount && order[k] === i) { k++; continue; } // already a shadow caster
    order.push(i);
  }
  order.length = Math.min(order.length, n);
  for (let slot = 0; slot < order.length; slot++) {
    const l = lights[order[slot]];
    const col = colorOf(l.color);
    const k = (l.intensity == null ? 1 : l.intensity) * flicker(l, time);
    const o = slot * 4;
    L0[o] = l.x; L0[o + 1] = l.y; L0[o + 2] = l.z || 0; L0[o + 3] = Math.max(1, l.radius);
    L1[o] = col[0] * k; L1[o + 1] = col[1] * k; L1[o + 2] = col[2] * k; L1[o + 3] = slot < shadowCount ? 1 : 0;
    const spot = l.kind === 'spot';
    const d = l.dir || 0;
    L2[o] = Math.cos(d); L2[o + 1] = Math.sin(d);
    L2[o + 2] = spot ? Math.cos((l.cone == null ? Math.PI / 3 : l.cone) / 2) : -1; L2[o + 3] = spot ? 1 : 0;
  }
  res.count = order.length; res.shadowCount = Math.min(shadowCount, order.length);
  return res;
}

// Numbers that describe an occluder list. Two lists with the same numbers draw the same map.
// out (optional): an array to fill again. Returns it.
const OCC_TYPE = { rect: 1, circle: 2, poly: 3 };
export function occluderSignature(list, out = []) {
  let n = 0;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    out[n++] = OCC_TYPE[o.type] || 0; out[n++] = o.x; out[n++] = o.y;
    out[n++] = o.w == null ? -1 : o.w; out[n++] = o.h == null ? -1 : o.h; out[n++] = o.r == null ? -1 : o.r;
    out[n++] = o.height == null ? -1 : o.height;
    const p = o.type === 'poly' && o.pts ? o.pts : null;
    out[n++] = p ? p.length : 0;
    if (p) for (let k = 0; k < p.length; k++) out[n++] = p[k];
  }
  out.length = n;
  return out;
}

// Box of map pixels the list can touch: [x0, y0, x1, y1), clipped to the map. Empty list: x1 <= x0.
export function occluderBounds(list, w, h, origin = { x: 0, y: 0 }, out = [0, 0, 0, 0]) {
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    const cx = o.x - origin.x, cy = o.y - origin.y;
    let rx = 0, ry = 0;
    if (o.type === 'rect') { rx = o.w / 2; ry = o.h / 2; }
    else if (o.type === 'circle') { rx = ry = o.r != null ? o.r : (o.w || 0) / 2; }
    else if (o.type === 'poly' && o.pts) { for (let k = 0; k < o.pts.length; k += 2) { rx = Math.max(rx, Math.abs(o.pts[k])); ry = Math.max(ry, Math.abs(o.pts[k + 1])); } }
    else continue;
    x0 = Math.min(x0, Math.floor(cx - rx) - 1); x1 = Math.max(x1, Math.ceil(cx + rx) + 2);
    y0 = Math.min(y0, Math.floor(cy - ry) - 1); y1 = Math.max(y1, Math.ceil(cy + ry) + 2);
  }
  out[0] = Math.max(0, x0); out[1] = Math.max(0, y0); out[2] = Math.min(w, x1); out[3] = Math.min(h, y1);
  return out;
}

// Draw the dynamic occluders into a w*h two-channel map (R = 255 when covered, G = height px*4, max 255).
// origin = world position of the top-left render pixel. Heights above 63 px count as tall.
// out (optional): a w*h*2 buffer to draw into. It must be clear where the list can touch. Returns the buffer.
export function rasterizeOccluders(list, w, h, origin = { x: 0, y: 0 }, out = null) {
  if (!out) out = new Uint8Array(w * h * 2);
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
