// art/ramps.js: colour ramps in Oklab / Oklch. Lane E. Pure maths, no GL, runs in node.
// Research 05 section 6.3: lightness rises along the ramp, hue shifts across it (dark end toward
// blue/violet), chroma peaks mid-ramp, every entry is clipped into the sRGB gamut by lowering chroma.
//
// Colour conventions in this file:
//   sRGB values are gamma-encoded floats in 0..1 unless a name says "8" (bytes 0..255).
//   Oklab is [L, a, b]; Oklch is L, C, h with h in DEGREES.

const cbrt = Math.cbrt;

export function srgbToLinear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
export function linearToSrgb(c) { return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; }

/** Linear sRGB (0..1) -> Oklab. out receives L, a, b. */
export function linearToOklab(r, g, b, out) {
  const l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  out[0] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  out[1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  out[2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
}

/** Oklab -> linear sRGB, not clipped (components may leave 0..1). */
export function oklabToLinear(L, a, b, out) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
  out[0] = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  out[1] = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  out[2] = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
}

/** Gamma-encoded sRGB (0..1) -> Oklab. out receives L, a, b. */
export function srgbToOklab(r, g, b, out) {
  linearToOklab(srgbToLinear(r), srgbToLinear(g), srgbToLinear(b), out);
}

/** sRGB bytes (0..255) -> Oklab. */
export function srgb8ToOklab(r, g, b, out) { srgbToOklab(r / 255, g / 255, b / 255, out); }

/** Euclidean distance between two Oklab triples. */
export function oklabDeltaE(a, b) {
  const dl = a[0] - b[0], da = a[1] - b[1], db = a[2] - b[2];
  return Math.sqrt(dl * dl + da * da + db * db);
}

const _lin = new Float64Array(3);
const GAMUT_EPS = 1e-4;
function inGamut(L, a, b) {
  oklabToLinear(L, a, b, _lin);
  return _lin[0] >= -GAMUT_EPS && _lin[0] <= 1 + GAMUT_EPS && _lin[1] >= -GAMUT_EPS && _lin[1] <= 1 + GAMUT_EPS
    && _lin[2] >= -GAMUT_EPS && _lin[2] <= 1 + GAMUT_EPS;
}

/**
 * Oklab -> gamma-encoded sRGB in 0..1, gamut-clipped by lowering chroma at constant L and hue
 * (bisection). out receives r, g, b. Returns the chroma scale that was applied (1 = in gamut).
 */
export function oklabToSrgb(L, a, b, out) {
  L = L < 0 ? 0 : L > 1 ? 1 : L;
  let scale = 1;
  if (!inGamut(L, a, b)) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) * 0.5;
      if (inGamut(L, a * mid, b * mid)) lo = mid; else hi = mid;
    }
    scale = lo;
  }
  oklabToLinear(L, a * scale, b * scale, _lin);
  for (let i = 0; i < 3; i++) { const c = _lin[i] < 0 ? 0 : _lin[i] > 1 ? 1 : _lin[i]; out[i] = linearToSrgb(c); }
  return scale;
}

/** Oklch (h in degrees) -> gamma-encoded sRGB, gamut-clipped. */
export function oklchToSrgb(L, C, hDeg, out) {
  const h = hDeg * Math.PI / 180;
  return oklabToSrgb(L, C * Math.cos(h), C * Math.sin(h), out);
}

/** Oklab -> out[0] = L, out[1] = C, out[2] = h in degrees 0..360. */
export function oklabToOklch(L, a, b, out) {
  out[0] = L; out[1] = Math.sqrt(a * a + b * b);
  let h = Math.atan2(b, a) * 180 / Math.PI;
  if (h < 0) h += 360;
  out[2] = h;
}

const _rgb = new Float64Array(3);

/**
 * Hue-shifted ramp, dark to light (research 05 section 6.3):
 *   t = i / (n - 1)
 *   L = mix(Ldark, Llight, pow(t, gamma))
 *   h = h0 + hueShift * (t - 0.5)            degrees; choose the sign so the dark end moves toward ~270
 *   C = Cmax * pow(sin(PI * mix(0.08, 0.92, t)), 0.7)
 * Writes n RGBA8 entries (alpha 255) to out starting at byte `off`: 4 * n bytes, the layout of
 * one row of the ramp texture.
 * @param {{h0:number, hueShift:number, Cmax:number, Ldark:number, Llight:number, gamma?:number, n?:number}} p
 * @param {Uint8Array|Uint8ClampedArray} out
 * @param {number} off
 */
export function generateRamp(p, out, off) {
  const n = p.n || 8, gamma = p.gamma || 1;
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0.5;
    const L = p.Ldark + (p.Llight - p.Ldark) * Math.pow(t, gamma);
    const h = p.h0 + p.hueShift * (t - 0.5);
    const C = p.Cmax * Math.pow(Math.sin(Math.PI * (0.08 + 0.84 * t)), 0.7);
    oklchToSrgb(L, C, h, _rgb);
    const o = off + i * 4;
    out[o] = Math.round(_rgb[0] * 255); out[o + 1] = Math.round(_rgb[1] * 255); out[o + 2] = Math.round(_rgb[2] * 255); out[o + 3] = 255;
  }
}

/**
 * Ramp parameters for a seed colour that should sit at entry `index` of an n-entry ramp.
 * The hue shift turns the dark end toward `shadowHueDeg` by `shiftDeg` over the whole ramp.
 * A starting point for palette tools; the result is approximate (gamut clipping and the chroma
 * curve mean the seed is matched in hue and lightness, not exactly in chroma).
 */
export function rampParamsFromSeed(r8, g8, b8, index, opts) {
  const o = opts || {}, n = o.n || 8, shiftDeg = o.shiftDeg === undefined ? 30 : o.shiftDeg;
  const shadowHue = o.shadowHueDeg === undefined ? 285 : o.shadowHueDeg;
  const lab = [0, 0, 0], lch = [0, 0, 0];
  srgb8ToOklab(r8, g8, b8, lab); oklabToOklch(lab[0], lab[1], lab[2], lch);
  const t = n > 1 ? index / (n - 1) : 0.5;
  // Shortest signed turn from the seed hue to the shadow hue decides the sign.
  let turn = ((shadowHue - lch[2] + 540) % 360) - 180;
  const hueShift = turn >= 0 ? -shiftDeg : shiftDeg;          // dark end (t = 0) gets h0 - hueShift / 2
  const h0 = lch[2] - hueShift * (t - 0.5);
  const curve = Math.pow(Math.sin(Math.PI * (0.08 + 0.84 * t)), 0.7);
  const Ldark = o.Ldark === undefined ? Math.max(0.08, lab[0] * 0.3) : o.Ldark;
  const Llight = o.Llight === undefined ? Math.min(0.97, lab[0] + (1 - lab[0]) * 0.75) : o.Llight;
  // Solve mix(Ldark, Llight, t^gamma) = L for gamma when the seed is strictly between the ends.
  let gamma = 1;
  const f = (lab[0] - Ldark) / (Llight - Ldark);
  if (t > 0 && t < 1 && f > 0 && f < 1) gamma = Math.min(2.5, Math.max(0.4, Math.log(f) / Math.log(t)));
  return { h0, hueShift, Cmax: curve > 1e-6 ? lch[1] / curve : lch[1], Ldark, Llight, gamma, n };
}

// ---------------------------------------------------------------------------
// Hex helpers for palette files
// ---------------------------------------------------------------------------

/** '#rrggbb' -> bytes written to out[off..off+2]. Returns false when the string is not a hex colour. */
export function hexToRgb8(hex, out, off = 0) {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return false;
  const v = parseInt(hex.slice(1), 16);
  out[off] = v >> 16; out[off + 1] = (v >> 8) & 255; out[off + 2] = v & 255;
  return true;
}

export function rgb8ToHex(r, g, b) {
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
