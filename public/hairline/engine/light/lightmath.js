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
// A light with kind 'cone' is not packed here. It has its own slots (packCones) and does not count in max.
export function packLights(lights, time = 0, max = MAX_LIGHTS, maxShadow = MAX_SHADOW, out = null) {
  const n = max;
  const res = out && out.L0.length === max * 4 ? out
    : { count: 0, shadowCount: 0, L0: new Float32Array(max * 4), L1: new Float32Array(max * 4), L2: new Float32Array(max * 4), order: [] };
  const { L0, L1, L2, order } = res;
  L0.fill(0); L1.fill(0); L2.fill(0); order.length = 0;
  // Shadowed lights go first so the first 8 slots are the shadow casters.
  let shadowCount = 0;
  for (let i = 0; i < lights.length && shadowCount < maxShadow; i++) if (lights[i].shadow && lights[i].kind !== 'cone') { order.push(i); shadowCount++; }
  for (let i = 0, k = 0; i < lights.length && order.length < n; i++) {
    if (k < shadowCount && order[k] === i) { k++; continue; } // already a shadow caster
    if (lights[i].kind === 'cone') continue;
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

// ---- Tone: soft shoulder above full light --------------------------------------------------------
// The lit value f is 1 at "the base step". Light above 1 is compressed, so a strong lamp does not push
// every pixel of a shape to its top ramp step (the shape keeps its shading). knee 0 is the old straight line.
// The shader does the same: e = f - 1; if (e > 0) e = e / (1 + knee * e).
export function shoulder(f, knee = 0.8) {
  const e = f - 1;
  return e > 0 ? e / (1 + knee * e) : e;
}

// ---- Halo: flat rings --------------------------------------------------------------------------
// x = bloom value times gain, clamped to 0..1. rings = where ring 1, 2 and 3 start on that scale. steps caps the count.
// 0 = no halo, 1 = the dim outer ring, 2 = the bright inner ring. bayer (0..1) and band give the optional dither.
export const GLOW_RINGS = Object.freeze([0.4, 0.6, 0.8]);
export function glowLevel(x, steps = 2, bayer = 0.5, band = 0, rings = GLOW_RINGS) {
  const v = Math.min(Math.max(x, 0), 1) + (bayer - 0.5) * band * Math.max(rings[1] - rings[0], 0.01);
  let lv = 0;
  for (let i = 0; i < 3; i++) if (v >= rings[i]) lv++;
  return Math.min(steps, lv);
}

// ---- Key light: a directional light with short hard shadows (plan view) --------------------------
// key = { dir, length=0.4, maxLength=12, steps=2, tip=2, bias=1, color='#ffffff', intensity=0 }
//   dir: radians on screen (y down). The way the light TRAVELS. Shadows fall that way. PI/4 = to the lower right.
//   length: shadow length in px for each px of height of the caster. 0.4 gives a 24 px wall a 9 px shadow.
//   maxLength: longest shadow in px. steps: 1 or 2 ramp colours darker. tip: with steps 2, the last `tip` px
//   of a shadow are only 1 colour darker. bias: a caster must be this many px higher than the receiver.
// maxSamples: the march length of the quality level (QUALITY[level].keySteps).
// The march moves one whole pixel on the longer axis per sample, so the shadow edge is hard.
// Returns { on, sx, sy, rise, n, tip, bias, drop, dx, dy, dz, r, g, b } (out is filled again when given).
export function keyGeom(key, maxSamples = 16, out = {}) {
  out.on = false; out.n = 0;
  if (!key) return out;
  const dir = key.dir || 0;
  const ux = -Math.cos(dir), uy = -Math.sin(dir);           // unit vector toward the light, on screen
  const cheb = Math.max(Math.abs(ux), Math.abs(uy));
  const len = Math.max(0.02, key.length == null ? 0.4 : key.length);
  const maxLen = Math.max(1, key.maxLength == null ? 12 : key.maxLength);
  const unit = 1 / cheb;                                     // px walked per sample at a 1 px step
  const stepPx = Math.max(1, Math.ceil(maxLen / unit / Math.max(1, maxSamples)));
  const dl = unit * stepPx;
  out.sx = (ux / cheb) * stepPx; out.sy = (uy / cheb) * stepPx;
  out.rise = dl / len;                                       // height the ray gains per sample
  out.n = Math.min(maxSamples, Math.max(1, Math.ceil(maxLen / dl)));
  out.drop = key.steps === 1 ? 1 : 2;
  out.tip = out.drop === 2 ? Math.max(0, key.tip == null ? 2 : key.tip) / dl : 0;
  out.bias = key.bias == null ? 1 : key.bias;
  const dz = 1 / len, m = Math.hypot(1, dz);
  out.dx = ux / m; out.dy = uy / m; out.dz = dz / m;         // unit vector toward the light, 3D
  const col = colorOf(key.color || '#ffffff'), k = key.intensity == null ? 0 : key.intensity;
  out.r = col[0] * k; out.g = col[1] * k; out.b = col[2] * k;
  out.on = true;
  return out;
}

// Shadow level of the key light at pixel (x, y) with height h. heightAt(x, y) gives the height in px of any
// pixel (the G-buffer height or a dynamic occluder, whichever is higher). The shader does the same march.
// 0 = lit, 1 = one colour darker (the tip, or steps 1), 2 = two colours darker.
export function keyShadowLevel(heightAt, x, y, h, g) {
  if (!g || !g.on) return 0;
  let best = 0;
  for (let i = 1; i <= g.n; i++) {
    const qx = x + Math.floor(g.sx * i + 0.5), qy = y + Math.floor(g.sy * i + 0.5);
    const over = (heightAt(qx, qy) - h - g.bias) / g.rise - i;
    if (over > best) best = over;
  }
  if (best <= 0) return 0;
  return g.drop === 2 && best >= g.tip ? 2 : 1;
}

// ---- Cone light: a visible beam in flat steps, with a pool at its end (side view) ----------------
export const MAX_CONES = 4;
const TONES = { 1: [0.5, 0.5, 0.5], 2: [0.4, 0.66, 0.66], 3: [0.34, 0.52, 0.74] };

// Numbers of one cone light. out is filled again when given.
// light = { kind:'cone', x, y, dir, cone=PI/6, length, near=0, z=2000, color, intensity=1, steps=3, fall=0.6, edge=2,
//           ramp?:[hex dim..bright], beam=1, light=0.6, pool?:{ color, radius, depth, intensity=1 }, flicker? }
export function coneGeom(l, out = {}) {
  const half = Math.max(0.01, Math.min(1.4, (l.cone == null ? Math.PI / 6 : l.cone) / 2));
  const d = l.dir == null ? Math.PI / 2 : l.dir;           // default: straight down
  out.ax = Math.cos(d); out.ay = Math.sin(d);
  out.tan = Math.tan(half);
  const back = (l.near || 0) / out.tan;                    // the cone starts `near` px wide: move the apex back
  out.px = l.x - out.ax * back; out.py = l.y - out.ay * back;
  out.t0 = back; out.t1 = back + Math.max(1, l.length || 1);
  out.fall = l.fall == null ? 0.6 : Math.max(0, Math.min(1, l.fall));
  out.edge = l.edge == null ? 2 : Math.max(1, l.edge);
  out.steps = Math.max(1, Math.min(3, Math.round(l.steps == null ? 3 : l.steps)));
  return out;
}

// Beam level at a world pixel centre: 0 outside, 1 (dim) .. steps (bright). Flat steps: the level falls along
// the length (by `fall`) and toward the edges. The shader does the same. bayer and band give the optional dither.
export function beamLevel(l, x, y, bayer = 0.5, band = 0, geom = null) {
  const g = geom || coneGeom(l);
  const dx = x - g.px, dy = y - g.py;
  const t = dx * g.ax + dy * g.ay;
  if (t <= g.t0 || t >= g.t1) return 0;
  const hw = t * g.tan, perp = Math.abs(-dx * g.ay + dy * g.ax);
  if (perp >= hw) return 0;
  const e = 1 - perp / hw, a = 1 - g.fall * (t - g.t0) / (g.t1 - g.t0);
  const v = a * Math.min(1, e * g.edge);
  return Math.max(1, Math.min(g.steps, Math.floor(v * g.steps + 1 + (bayer - 0.5) * band)));
}

// Pack up to MAX_CONES cone lights for the shader. Other lights are skipped. out is reused when given.
// C0 = apex x, y, axis x, y. C1 = tan(half), t0, t1, fall. C2 = beam plane depth (window), steps, surface light k, edge.
// C3 = pool half width, pool half depth, pool k, 0. B = 3 beam colours per cone (dim to bright). P = pool colour.
// S = surface light colour times intensity.
const cg = {};
export function packCones(lights, time = 0, out = null) {
  const res = out || { count: 0, C0: new Float32Array(MAX_CONES * 4), C1: new Float32Array(MAX_CONES * 4), C2: new Float32Array(MAX_CONES * 4),
    C3: new Float32Array(MAX_CONES * 4), B: new Float32Array(MAX_CONES * 9), P: new Float32Array(MAX_CONES * 3), S: new Float32Array(MAX_CONES * 3) };
  let n = 0;
  for (let i = 0; i < lights.length && n < MAX_CONES; i++) {
    const l = lights[i];
    if (l.kind !== 'cone') continue;
    const g = coneGeom(l, cg), o = n * 4;
    const k = (l.intensity == null ? 1 : l.intensity) * flicker(l, time);
    const col = colorOf(l.color || '#ffffff');
    res.C0[o] = g.px; res.C0[o + 1] = g.py; res.C0[o + 2] = g.ax; res.C0[o + 3] = g.ay;
    res.C1[o] = g.tan; res.C1[o + 1] = g.t0; res.C1[o + 2] = g.t1; res.C1[o + 3] = g.fall;
    const z = Math.max(-2000, Math.min(2000, l.z == null ? 2000 : l.z));
    res.C2[o] = 0.5 - z / 4096; res.C2[o + 1] = g.steps; res.C2[o + 2] = l.light == null ? 0.6 : l.light; res.C2[o + 3] = g.edge;
    const tones = TONES[g.steps], bk = l.beam == null ? 1 : l.beam;
    for (let s = 0; s < 3; s++) {
      const b = n * 9 + s * 3;
      const rc = l.ramp && l.ramp.length ? colorOf(l.ramp[Math.min(s, l.ramp.length - 1)]) : null;
      for (let c = 0; c < 3; c++) res.B[b + c] = rc ? rc[c] : col[c] * tones[s] * bk;
    }
    const p = l.pool;
    const pr = p ? (p.radius == null ? (g.t1 - g.t0) * 0.4 : p.radius) : 1;
    res.C3[o] = Math.max(1, pr); res.C3[o + 1] = Math.max(1, p && p.depth != null ? p.depth : pr * 0.45);
    res.C3[o + 2] = p ? (p.intensity == null ? 1 : p.intensity) * flicker(l, time) : 0; res.C3[o + 3] = 0;
    const pc = p && p.color ? colorOf(p.color) : col;
    for (let c = 0; c < 3; c++) { res.P[n * 3 + c] = pc[c]; res.S[n * 3 + c] = col[c] * k; }
    n++;
  }
  res.count = n;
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
