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

const DROPS = 140, RIPPLES = 48;
const RAIN = ['#e8fbff', '#a8e0e8', '#5fa8c0'];
const MIST = ['#bdb6a8', '#8e8a86'];

export function createWeather(opts = {}) {
  const table = opts.table || WEATHER;
  const rng = opts.rng && opts.rng.float ? opts.rng : { float: (() => { let s = 4242; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); })() };
  const ps = opts.particles || null;
  let pen = opts.pen || null;
  const byId = Object.fromEntries(table.map((w) => [w.id, w]));
  const local = table.filter((w) => w.always);
  // rain: x, z, height, speed per drop; ripples: x, z, age
  const drop = new Float32Array(DROPS * 4), rip = new Float32Array(RIPPLES * 3);
  let ripN = 0, ripHead = 0, seeded = false;
  const acc = {};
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
      const placeAt = view.placeAt || (() => null), hAt = view.heightAt || (() => 0), water = view.water || (() => false);
      const w = r[2] - r[0], d = r[3] - r[1];
      const rnd = rng.float;
      // ---- rain ----
      let wet = 0;
      if (W.id === 'rain' && pen) {
        wet = 1;
        if (!seeded) { for (let k = 0; k < DROPS; k++) { drop[k * 4] = r[0] + rnd() * w; drop[k * 4 + 1] = r[1] + rnd() * d; drop[k * 4 + 2] = rnd() * 6; drop[k * 4 + 3] = 13 + rnd() * 4; } seeded = true; }
        for (let k = 0; k < DROPS; k++) {
          const o = k * 4;
          drop[o + 2] -= drop[o + 3] * dt;
          // keep drops inside the view as the camera moves
          if (drop[o] < r[0]) drop[o] += w; else if (drop[o] > r[2]) drop[o] -= w;
          if (drop[o + 1] < r[1]) drop[o + 1] += d; else if (drop[o + 1] > r[3]) drop[o + 1] -= d;
          const x = drop[o], z = drop[o + 1], g = hAt(x, z);
          if (drop[o + 2] <= 0) {
            if (water(x, z)) { const q = ripHead * 3; rip[q] = x; rip[q + 1] = z; rip[q + 2] = 0; ripHead = (ripHead + 1) % RIPPLES; ripN = Math.min(RIPPLES, ripN + 1); }
            drop[o] = r[0] + rnd() * w; drop[o + 1] = r[1] + rnd() * d; drop[o + 2] = 5 + rnd() * 2;
            continue;
          }
          // a streak 3 texels long, slanted by one texel with the wind
          const y = g + drop[o + 2];
          pen.bb(x, y, z, 0, 0, RAIN[1]); pen.bb(x, y, z, 0, 1, RAIN[2]); pen.bb(x, y, z, W.wind > 1 ? -1 : 0, 2, RAIN[2]);
        }
        for (let k = 0; k < ripN; k++) {
          const q = k * 3;
          if (rip[q + 2] > 0.45) continue;
          rip[q + 2] += dt;
          const a = rip[q + 2], x = rip[q], z = rip[q + 1];
          pen.ring(x, hAt(x, z) + 0.02, z, a < 0.2 ? 0.15 : 0.35, a < 0.2 ? RAIN[0] : RAIN[1], false, { dotted: a < 0.2 ? 0 : 2 });
        }
      }
      // ---- mist: banded, slow, sparse pale pixels over the listed places (fixed per cell, moved in whole cells) ----
      if (W.id === 'mist' && pen) {
        const M = byId.mist;
        mistT += dt;
        const cell = 0.25, shift = Math.floor(mistT * 0.6 / cell);
        for (let gz = Math.ceil(r[1] / cell) * cell; gz < r[3]; gz += cell * 2) {
          const band = Math.sin(gz * 0.9 + mistT * 0.15);
          if (band < 0.35) continue;
          for (let gx = Math.floor(r[0] / cell) * cell; gx < r[2]; gx += cell) {
            const cx = Math.round(gx / cell) - shift, cz = Math.round(gz / cell);
            const h = hash2(cx, cz);
            if (h > (band - 0.35) * 0.35) continue;
            if (M.places && M.places.indexOf(placeAt(gx, gz)) < 0) continue;
            pen.px(gx, hAt(gx, gz) + 0.4 + h * 2, gz, MIST[h < 0.05 ? 0 : 1]);
          }
        }
      }
      // ---- always-on local weather ----
      let wind = 1;
      for (let k = 0; k < local.length; k++) {
        const L = local[k];
        if (L.moods && view.mood && L.moods.indexOf(view.mood) < 0) continue;
        if (L.id === 'ash-fall') {
          const [cx, cz] = L.at, R = L.radius;
          if (cx + R < r[0] || cx - R > r[2] || cz + R < r[1] || cz - R > r[3]) continue;
          emitIn('ash', 10, dt, r, (x, z) => (x - cx) * (x - cx) + (z - cz) * (z - cz) < R * R, 3, SPECS.ash, hAt);
          emitIn('ashE', 5, dt, r, (x, z) => (x - cx) * (x - cx) + (z - cz) * (z - cz) < R * R, 3, SPECS.ashEmber, hAt);
        } else if (L.id === 'spore-drift') {
          emitIn('spore', 10, dt, r, (x, z) => L.places.indexOf(placeAt(x, z)) >= 0, 0.6, SPECS.sporeDrift, hAt);
        } else if (L.id === 'wind') {
          const cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2;
          if (L.places.indexOf(placeAt(cx, cz)) < 0) continue;
          wind = L.strength || 2;
          emitIn('wind', 6, dt, r, (x, z) => L.places.indexOf(placeAt(x, z)) >= 0, 0.5, SPECS.windDust, hAt, true);
        }
      }
      W.wind = wind;
      W.fireScale = W.id === 'rain' ? (byId.rain.fireScale || 0.8) : 1;
      status.id = W.id; status.wind = wind; status.wet = wet; status.fireScale = W.fireScale;
      if (sink) sink.weather = status;
    },
  };

  // Emit `rate` particles a second at random view points that pass `ok`, `y` tiles up.
  function emitIn(key, rate, dt, r, ok, y, spec, hAt, sideways = false) {
    if (!ps) return;
    acc[key] = (acc[key] || 0) + rate * dt;
    let n = Math.floor(acc[key]);
    acc[key] -= n;
    if (opts.budget && opts.budget() < n) n = Math.max(0, opts.budget());
    for (let k = 0; k < n; k++) {
      const x = r[0] + rng.float() * (r[2] - r[0]), z = r[1] + rng.float() * (r[3] - r[1]);
      if (!ok(x, z)) continue;
      at[0] = x; at[1] = hAt(x, z) + y + rng.float() * y; at[2] = z;
      if (sideways) { dir[0] = 1; dir[1] = 0; dir[2] = 0.2; ps.emit(spec, 1, at, dir); } else ps.emit(spec, 1, at, null);
    }
  }
  return W;
}
