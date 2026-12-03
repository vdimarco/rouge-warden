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

// Light tint (round 6). tint 1 (default): the light colours a surface with its full colour. tint 0: the light
// only makes the surface brighter (a white light of the same brightness, so the ramp step is the same and the
// surface keeps its own ramp colours). Values between mix the two. Writes k * colour into arr[o..o+3).
export const LUMA = Object.freeze([0.299, 0.587, 0.114]);
export function tintColor(col, tint, k, arr, o) {
  const t = tint == null ? 1 : Math.max(0, Math.min(1, tint));
  if (t >= 1) { arr[o] = col[0] * k; arr[o + 1] = col[1] * k; arr[o + 2] = col[2] * k; return arr; }
  const y = col[0] * LUMA[0] + col[1] * LUMA[1] + col[2] * LUMA[2];
  arr[o] = (y + (col[0] - y) * t) * k; arr[o + 1] = (y + (col[1] - y) * t) * k; arr[o + 2] = (y + (col[2] - y) * t) * k;
  return arr;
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
// A light may carry `tint` (0..1, default 1): how much of its colour goes into the surface (see tintColor).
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
    tintColor(col, l.tint, k, L1, o); L1[o + 3] = slot < shadowCount ? 1 : 0;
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
// Returns { on, sx, sy, step, rise, n, tip, bias, drop, dx, dy, dz, r, g, b } (out is filled again when given).
// Round 6: the levels have 24 (Low), 32 (Medium) and 40 (High) samples, so a shadow of up to 24 px has 1 px edges
// on every level and one of up to 40 px on High (a diagonal step is 1.41 px long, so a diagonal reaches further).
export function keyGeom(key, maxSamples = 40, out = {}) {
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
  out.step = stepPx;                                         // px on the longer axis per sample (1 = every pixel)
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

// The march the shader runs (round 6). Same answer as keyShadowLevel, with fewer reads.
//   maxAt(x, y): the highest caster within `reach` px of the pixel (Chebyshev distance). The shader reads it from
//   the alpha of the halo field, which the spread passes fill (strides 4, 2, 1 give reach 7; 2, 1 give reach 3).
//   It is read at sample i + skip, with skip = floor(reach / step): that read covers the samples i to
//   i + 2 * skip. If it is not higher than the ray at i, all of them are clear (the ray only rises), so the march
//   jumps over them. Near a caster it reads `run` heights in a row, then asks again. It stops as soon as the darkest level is certain. stats (optional) counts { coarse, fine } reads.
export function keyShadowLevelFast(heightAt, maxAt, x, y, h, g, reach = 7, run = 4, stats = null) {
  if (!g || !g.on) return 0;
  const skip = Math.floor(reach / (g.step || 1));
  const lim = g.drop === 2 ? g.tip : 0;
  let best = 0, left = 0;
  for (let i = 1; i <= g.n;) {
    const qx = x + Math.floor(g.sx * i + 0.5), qy = y + Math.floor(g.sy * i + 0.5);
    if (skip > 0 && left === 0) {
      if (stats) stats.coarse++;
      const j = i + skip;
      if (maxAt(x + Math.floor(g.sx * j + 0.5), y + Math.floor(g.sy * j + 0.5)) - h - g.bias <= g.rise * i) { i += 2 * skip + 1; continue; }
      left = run;
    }
    if (left > 0) left--;
    if (stats) stats.fine++;
    const over = (heightAt(qx, qy) - h - g.bias) / g.rise - i;
    if (over > best) best = over;
    if (best > 0 && best >= lim) break;
    i++;
  }
  if (best <= 0) return 0;
  return g.drop === 2 && best >= g.tip ? 2 : 1;
}

// ---- Cone light: a visible beam in flat steps, with a pool at its end (side view) ----------------
export const MAX_CONES = 4;
const TONES = { 1: [0.5, 0.5, 0.5], 2: [0.4, 0.66, 0.66], 3: [0.34, 0.52, 0.74] };

// Numbers of one cone light. out is filled again when given.
// light = { kind:'cone', x, y, dir, cone=PI/6, length, near=0, z=2000, color, intensity=1, steps=3, fall=0.6, edge=2,
//           ramp?:[hex dim..bright], beam=1, light=0.6, pool?:{ color, radius, depth, intensity=1 }, flicker?, tint=1 }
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
    // tint (0..1, default 1) acts on what the cone does to surfaces: the lit faces and the pool. The beam keeps its colours.
    tintColor(pc, l.tint, 1, res.P, n * 3); tintColor(col, l.tint, k, res.S, n * 3);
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
// clip (optional, round 6): [x0, y0, x1, y1). Only pixels inside it are written. No garbage when out is given.
const NO_CLIP = [0, 0, 1e9, 1e9];
export function rasterizeOccluders(list, w, h, origin = { x: 0, y: 0 }, out = null, clip = null) {
  if (!out) out = new Uint8Array(w * h * 2);
  const c = clip || NO_CLIP;
  const X0 = Math.max(0, c[0]), Y0 = Math.max(0, c[1]), X1 = Math.min(w, c[2]), Y1 = Math.min(h, c[3]);
  if (X1 <= X0 || Y1 <= Y0) return out;
  for (let li = 0; li < list.length; li++) {
    const o = list[li];
    const hh = Math.max(0, Math.min(255, Math.round((o.height == null ? 63.75 : o.height) * 4)));
    const cx = o.x - origin.x, cy = o.y - origin.y;
    if (o.type === 'rect') {
      const x0 = Math.max(X0, Math.round(cx - o.w / 2)), x1 = Math.min(X1, Math.round(cx + o.w / 2));
      const y0 = Math.max(Y0, Math.round(cy - o.h / 2)), y1 = Math.min(Y1, Math.round(cy + o.h / 2));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 2; out[i] = 255; if (hh > out[i + 1]) out[i + 1] = hh; }
    } else if (o.type === 'circle') {
      const r = o.r != null ? o.r : (o.w || 0) / 2;
      const y0 = Math.max(Y0, Math.floor(cy - r)), y1 = Math.min(Y1 - 1, Math.ceil(cy + r)), x0 = Math.max(X0, Math.floor(cx - r)), x1 = Math.min(X1 - 1, Math.ceil(cx + r));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) { const i = (y * w + x) * 2; out[i] = 255; if (hh > out[i + 1]) out[i + 1] = hh; }
      }
    } else if (o.type === 'poly' && o.pts && o.pts.length >= 6) {
      const p = o.pts;
      let miny = Infinity, maxy = -Infinity, minx = Infinity, maxx = -Infinity;
      for (let i = 0; i < p.length; i += 2) {
        miny = Math.min(miny, p[i + 1]); maxy = Math.max(maxy, p[i + 1]);
        minx = Math.min(minx, p[i]); maxx = Math.max(maxx, p[i]);
      }
      const py0 = Math.max(Y0, Math.floor(cy + miny)), py1 = Math.min(Y1 - 1, Math.ceil(cy + maxy));
      const px0 = Math.max(X0, Math.floor(cx + minx)), px1 = Math.min(X1 - 1, Math.ceil(cx + maxx));
      for (let y = py0; y <= py1; y++) for (let x = px0; x <= px1; x++) {
        const px = x + 0.5 - cx, py = y + 0.5 - cy;
        let inside = false;
        for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
          if ((p[i + 1] > py) !== (p[j + 1] > py) && px < ((p[j] - p[i]) * (py - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
        }
        if (inside) { const i = (y * w + x) * 2; out[i] = 255; if (hh > out[i + 1]) out[i + 1] = hh; }
      }
    }
  }
  return out;
}

// What changed in an occluder list since the last call (round 6). The map is drawn again only inside `box`.
//   state: an object kept by the caller ({} at first). It holds the numbers and the pixel box of each occluder.
//   box: [x0, y0, x1, y1) is filled with the pixels to draw again and to send: the old and the new place of every
//        occluder that changed. Returns true when there is something to draw.
// A rect is compared by the pixels it covers, so a move of less than a pixel that rounds to the same pixels is
// no change. A circle and a poly are compared by their numbers. A new origin (the camera moved) changes them all.
const one = [null], bb = [0, 0, 0, 0], acc = [0, 0, 0, 0];
function growBox(sb, k) {
  if (sb[k + 2] <= sb[k] || sb[k + 3] <= sb[k + 1]) return;
  if (sb[k] < acc[0]) acc[0] = sb[k];
  if (sb[k + 1] < acc[1]) acc[1] = sb[k + 1];
  if (sb[k + 2] > acc[2]) acc[2] = sb[k + 2];
  if (sb[k + 3] > acc[3]) acc[3] = sb[k + 3];
}
export function occluderDiff(list, w, h, origin, state, box) {
  const N = 8;
  if (!state.sig || state.sig.length < list.length * N) {
    const cap = Math.max(8, list.length * 2);
    const sig = new Float64Array(cap * N), bx = new Int32Array(cap * 4);
    if (state.sig) { sig.set(state.sig); bx.set(state.box); }
    state.sig = sig; state.box = bx; state.n = state.n || 0;
  }
  const sig = state.sig, sb = state.box;
  acc[0] = w; acc[1] = h; acc[2] = 0; acc[3] = 0;
  const n = Math.max(list.length, state.n);
  for (let i = 0; i < n; i++) {
    const o = i < list.length ? list[i] : null, s = i * N, k = i * 4;
    let t = 0, a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0;
    if (o) {
      const cx = o.x - origin.x, cy = o.y - origin.y;
      t = OCC_TYPE[o.type] || 0;
      e = o.height == null ? -1 : o.height;
      if (t === 1) { a = Math.round(cx - o.w / 2); b = Math.round(cy - o.h / 2); c = Math.round(cx + o.w / 2); d = Math.round(cy + o.h / 2); }
      else if (t === 2) { a = cx; b = cy; c = o.r != null ? o.r : (o.w || 0) / 2; }
      else if (t === 3 && o.pts) { a = cx; b = cy; f = o.pts.length; for (let j = 0; j < o.pts.length; j++) g = g * 1.000003 + o.pts[j] * (j + 1); }
    }
    const was = i < state.n;
    if (was && sig[s] === t && sig[s + 1] === a && sig[s + 2] === b && sig[s + 3] === c && sig[s + 4] === d && sig[s + 5] === e && sig[s + 6] === f && sig[s + 7] === g) continue;
    if (was) growBox(sb, k);                                 // the old place must be cleared
    sig[s] = t; sig[s + 1] = a; sig[s + 2] = b; sig[s + 3] = c; sig[s + 4] = d; sig[s + 5] = e; sig[s + 6] = f; sig[s + 7] = g;
    if (o) { one[0] = o; occluderBounds(one, w, h, origin, bb); one[0] = null; sb[k] = bb[0]; sb[k + 1] = bb[1]; sb[k + 2] = bb[2]; sb[k + 3] = bb[3]; }
    else { sb[k] = sb[k + 1] = sb[k + 2] = sb[k + 3] = 0; }
    growBox(sb, k);
  }
  state.n = list.length;
  box[0] = acc[0]; box[1] = acc[1]; box[2] = acc[2]; box[3] = acc[3];
  return acc[2] > acc[0] && acc[3] > acc[1];
}
