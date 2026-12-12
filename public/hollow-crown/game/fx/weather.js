// Weather (BIBLE 11), package G6. One cycle-wide state (clear, rain, mist) plus the always-on local
// effects from content WEATHER: ash fall round the Cinder Hollow, spore drift in Veilwood jungles at
// night, wind on the Old Causeway. Weather never hides units: few, small, dark-edged pixels.
//
// createWeather({ rng, particles, pen, table }) -> { set(id), id, update(dt, view, sink), wind, fireScale, drops }
//   particles: the flying store (ash, spores, wind dust); pen: the held pen (rain streaks, ripples, mist).
//   view = { rect: [x0, z0, x1, z1] ground rect in tiles, mood: 'dawn'|'day'|'dusk'|'night',
//            placeAt(x, z) -> place id, water(x, z) -> bool, heightAt(x, z) }.
//   sink.weather is set to { id, wind, wet, fireScale } each frame, for the renderer, foliage and lights.
// Rain look: 1 px streaks a few texels long falling fast, ripple rings on water (as in classic pixel
// games: short vertical streaks plus 2-frame splash rings; see "Pixel art rain" breakdowns by
// Pedro Medeiros, saint11.org, which name the streak and splash parts).
import { WEATHER } from '../content/weather.js';
import { SPECS } from './specs.js';
import { hash2 } from './pen.js';
import { rgbList } from './rgb.js';

const DROPS = 140, RIPPLES = 48, MIST_MAX = 1400;
const RAIN = rgbList(['#e8fbff', '#a8e0e8', '#5fa8c0']);
const MIST = rgbList(['#bdb6a8', '#8e8a86']);
// Fallbacks and option objects made once (CR-perf R1 finding 8: they were made every frame).
const NONE = () => null, ZERO = () => 0, NO = () => false;
const DOT2 = { dotted: 2 };
// emitIn kinds: 0 inside a circle (a, b, c = x, z, radius), 1 in a listed place (a = place list).
const IN_CIRCLE = 0, IN_PLACES = 1;

export function createWeather(opts = {}) {
  const table = opts.table || WEATHER;
  const rng = opts.rng && opts.rng.float ? opts.rng : { float: (() => { let s = 4242; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); })() };
  const ps = opts.particles || null;
  let pen = opts.pen || null;
  const byId = Object.fromEntries(table.map((w) => [w.id, w]));
  const local = table.filter((w) => w.always);
  // rain: x, z, height, speed, ground height per drop; ripples: x, z, age, ground height
  const drop = new Float32Array(DROPS * 5), rip = new Float32Array(RIPPLES * 4);
  let ripN = 0, ripHead = 0, seeded = false;
  const acc = { ash: 0, ashE: 0, spore: 0, wind: 0 };
  // mist: pixels kept between frames (x, y, z, color index); rebuilt when the cell shift, the band
  // step or the view's cells change (whole cells, so a still view does no work)
  const mist = new Float32Array(MIST_MAX * 5);
  const streaks = new Float32Array(DROPS * 3 * 5); // this frame's rain pixels (pen.batch)
  let mistN = 0, mistKey0 = NaN, mistKey1 = NaN, mistKey2 = NaN;
  const at = [0, 0, 0], dir = [0, 0, 0];
  const status = { id: 'clear', wind: 1, wet: 0, fireScale: 1 };
  let mistT = 0;

  const W = {
    id: 'clear', wind: 1, fireScale: 1,
    setPen(p) { pen = p; },
    // Cycle weather: 'clear' | 'rain' | 'mist' (from content pickWeather).
    set(id) { W.id = byId[id] ? id : 'clear'; seeded = false; },
    get drops() { return W.id === 'rain' ? DROPS : 0; },
    update(dt, view, sink) {
      const r = view && view.rect;
      if (!r) return;
      const placeAt = view.placeAt || NONE, hAt = view.heightAt || ZERO, water = view.water || NO;
      const w = r[2] - r[0], d = r[3] - r[1];
      const rnd = rng.float;
      // ---- rain ----
      let wet = 0;
      if (W.id === 'rain' && pen) {
        wet = 1;
        if (!seeded) { for (let k = 0; k < DROPS; k++) { const o = k * 5; drop[o] = r[0] + rnd() * w; drop[o + 1] = r[1] + rnd() * d; drop[o + 2] = rnd() * 6; drop[o + 3] = 13 + rnd() * 4; drop[o + 4] = hAt(drop[o], drop[o + 1]); } seeded = true; }
        const slant = W.wind > 1 ? -1 : 0, tw = pen.tw, tv = pen.tv;
        let sn = 0;
        for (let k = 0; k < DROPS; k++) {
          const o = k * 5;
          drop[o + 2] -= drop[o + 3] * dt;
          // keep drops inside the view as the camera moves (ground height read again only then)
          let moved = false;
          if (drop[o] < r[0]) { drop[o] += w; moved = true; } else if (drop[o] > r[2]) { drop[o] -= w; moved = true; }
          if (drop[o + 1] < r[1]) { drop[o + 1] += d; moved = true; } else if (drop[o + 1] > r[3]) { drop[o + 1] -= d; moved = true; }
          if (moved) drop[o + 4] = hAt(drop[o], drop[o + 1]);
          const x = drop[o], z = drop[o + 1];
          if (drop[o + 2] <= 0) {
            if (water(x, z)) { const q = ripHead * 4; rip[q] = x; rip[q + 1] = z; rip[q + 2] = 0; rip[q + 3] = drop[o + 4]; ripHead = (ripHead + 1) % RIPPLES; ripN = Math.min(RIPPLES, ripN + 1); }
            drop[o] = r[0] + rnd() * w; drop[o + 1] = r[1] + rnd() * d; drop[o + 2] = 5 + rnd() * 2; drop[o + 4] = hAt(drop[o], drop[o + 1]);
            continue;
          }
          // a streak 3 texels long, slanted by one texel with the wind
          const y = drop[o + 4] + drop[o + 2];
          for (let j = 0; j < 3; j++) {
            const q = sn * 5; sn++;
            streaks[q] = x + (j === 2 ? slant * tw : 0); streaks[q + 1] = y + j * tv; streaks[q + 2] = z; streaks[q + 3] = j ? 2 : 1; streaks[q + 4] = 0;
          }
        }
        pen.batch(streaks, sn, RAIN);
        for (let k = 0; k < ripN; k++) {
          const q = k * 4;
          if (rip[q + 2] > 0.45) continue;
          rip[q + 2] += dt;
          const a = rip[q + 2];
          pen.ring(rip[q], rip[q + 3] + 0.02, rip[q + 1], a < 0.2 ? 0.15 : 0.35, a < 0.2 ? RAIN[0] : RAIN[1], 0, a < 0.2 ? null : DOT2);
        }
      }
      // ---- mist: banded, slow, sparse pale pixels over the listed places (fixed per cell, moved in whole cells) ----
      if (W.id === 'mist' && pen) {
        mistT += dt;
        const cell = 0.25, shift = Math.floor(mistT * 0.6 / cell), bandT = Math.floor(mistT * 2) / 2;
        const gx0 = Math.floor(r[0] / cell), gz0 = Math.ceil(r[1] / cell);
        const k0 = shift * 4096 + Math.round(bandT * 2), k1 = gx0 * 65536 + gz0, k2 = Math.ceil(r[2] / cell) * 65536 + Math.ceil(r[3] / cell);
        if (k0 !== mistKey0 || k1 !== mistKey1 || k2 !== mistKey2) {
          mistKey0 = k0; mistKey1 = k1; mistKey2 = k2;
          buildMist(r, cell, shift, bandT, placeAt, hAt);
        }
        pen.batch(mist, mistN, MIST);
      }
      // ---- always-on local weather ----
      let wind = 1;
      for (let k = 0; k < local.length; k++) {
        const L = local[k];
        if (L.moods && view.mood && L.moods.indexOf(view.mood) < 0) continue;
        if (L.id === 'ash-fall') {
          const cx = L.at[0], cz = L.at[1], R = L.radius;
          if (cx + R < r[0] || cx - R > r[2] || cz + R < r[1] || cz - R > r[3]) continue;
          emitIn('ash', 10, dt, r, IN_CIRCLE, cx, cz, R, placeAt, 3, SPECS.ash, hAt, false);
          emitIn('ashE', 5, dt, r, IN_CIRCLE, cx, cz, R, placeAt, 3, SPECS.ashEmber, hAt, false);
        } else if (L.id === 'spore-drift') {
          emitIn('spore', 10, dt, r, IN_PLACES, L.places, 0, 0, placeAt, 0.6, SPECS.sporeDrift, hAt, false);
        } else if (L.id === 'wind') {
          const cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2;
          if (L.places.indexOf(placeAt(cx, cz)) < 0) continue;
          wind = L.strength || 2;
          emitIn('wind', 6, dt, r, IN_PLACES, L.places, 0, 0, placeAt, 0.5, SPECS.windDust, hAt, true);
        }
      }
      W.wind = wind;
      W.fireScale = W.id === 'rain' ? (byId.rain.fireScale || 0.8) : 1;
      status.id = W.id; status.wind = wind; status.wet = wet; status.fireScale = W.fireScale;
      if (sink) sink.weather = status;
    },
  };

  // Emit `rate` particles a second at random view points inside a circle or a listed place, `y` up.
  function emitIn(key, rate, dt, r, kind, a, b, c, placeAt, y, spec, hAt, sideways) {
    if (!ps) return;
    acc[key] += rate * dt;
    let n = Math.floor(acc[key]);
    acc[key] -= n;
    if (opts.budget && opts.budget() < n) n = Math.max(0, opts.budget());
    if (pen && n > 0) pen.took(n);
    for (let k = 0; k < n; k++) {
      const x = r[0] + rng.float() * (r[2] - r[0]), z = r[1] + rng.float() * (r[3] - r[1]);
      if (kind === IN_CIRCLE ? (x - a) * (x - a) + (z - b) * (z - b) >= c * c : a.indexOf(placeAt(x, z)) < 0) continue;
      at[0] = x; at[1] = hAt(x, z) + y + rng.float() * y; at[2] = z;
      if (sideways) { dir[0] = 1; dir[1] = 0; dir[2] = 0.2; ps.emit(spec, 1, at, dir); } else ps.emit(spec, 1, at, null);
    }
  }
  // Mist pixels: banded, slow, sparse pale pixels over the listed places, fixed per cell, moved in
  // whole cells.
  function buildMist(r, cell, shift, bandT, placeAt, hAt) {
    const M = byId.mist;
    mistN = 0;
    for (let gz = Math.ceil(r[1] / cell) * cell; gz < r[3]; gz += cell * 2) {
      const band = Math.sin(gz * 0.9 + bandT * 0.15);
      if (band < 0.35) continue;
      for (let gx = Math.floor(r[0] / cell) * cell; gx < r[2] && mistN < MIST_MAX; gx += cell) {
        const cx = Math.round(gx / cell) - shift, cz = Math.round(gz / cell);
        const h = hash2(cx, cz);
        if (h > (band - 0.35) * 0.35) continue;
        if (M.places && M.places.indexOf(placeAt(gx, gz)) < 0) continue;
        const q = mistN * 5;
        mist[q] = gx; mist[q + 1] = hAt(gx, gz) + 0.4 + h * 2; mist[q + 2] = gz; mist[q + 3] = h < 0.05 ? 0 : 1; mist[q + 4] = 0;
        mistN++;
      }
    }
  }
  return W;
}
