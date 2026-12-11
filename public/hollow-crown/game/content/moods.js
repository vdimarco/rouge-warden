// Per-place mood tweaks on top of engine/light MOOD_TABLE (BIBLE 9.1, 9.2), package G1. Pure.
// MOODS[placeId][dawn|day|dusk|night] = partial mood. Fields: sky, ground, shadowTint, haze (hex),
// keyScale (multiplies the key intensity). Only what a place changes is listed; the rest is the table.
// Small on purpose: the shared sun keeps the map one world, and the place lights do the rest.
// placeMood(moodState, placeId, out) blends the tweaks by the mood weights into a copy of the state.
import { hex } from '../../engine/core/index.js';

export const MOODS = {
  kilnreach: { dusk: { ground: '#5a3a34' }, night: { ground: '#2b1d1a' } },          // warm bounce off the plaza
  mossvault: { night: { sky: '#18283e', ground: '#10202a' } },                         // cool, teal-leaning
  'old-causeway': { day: { keyScale: 1.05 }, dawn: { haze: '#e8c0a8' } },             // high and open, windy
  crownscar: { dusk: { ground: '#3a2a3e' }, night: { ground: '#141224' } },           // black glass bounces violet
  reedmarch: { night: { haze: '#1f2c34', ground: '#16201e' }, dawn: { haze: '#c8c0b0' } }, // marsh damp
  silverrun: { night: { sky: '#202c52' } },                                            // moonlit water
  crownfall: { dusk: {}, night: { ground: '#18162a' } },
  'ashfern-wood': { day: { ground: '#7a5a3a' } },                                      // orange fern bounce
  'kilnmoor-ruins': { day: { ground: '#6a6a3a' } },
  'glowcap-hollow': { night: { sky: '#1c1c40', ground: '#181428' } },                  // violet dell
  shardfen: { night: { sky: '#182a46', ground: '#0f1a20' } },
  'cinder-hollow': { dawn: { ground: '#5a3a34' }, day: { ground: '#5a3a34' }, dusk: { ground: '#5a2e22' }, night: { ground: '#3a1a14', keyScale: 0.85 } }, // lava from below
  'wellstone-ford': { dawn: { haze: '#e8c0a0' } },
};

// R1 fix (CR-style 6), for every place, before the place's own tweaks: dawn brighter and warmer
// (mood-1-dawn: mean L 0.42, warm 12%), night ambient and key at about 60% of dusk (mood-4-night L
// is 0.62 of dusk), dusk violet sky and ground bounce (mood-3-dusk: violet 54%).
// R2 GFX-light (CR-game 3): night was 86 to 93% near black (luma under 40) in a live match. The
// night moon key (0.45 -> 0.9 of the table), sky, ground bounce and shadow tint are raised, so the
// lane, the banks and the pines read in blue moonlight. This is the largest lift that keeps the
// palette fit of every locked night place at 90% or more (places.e2e): the locked mood-4-night is
// itself 91% near black, so the CR-game target of 55% needs a lead decision on the night look.
export const ALL = {
  dawn: { keyScale: 1.35, sky: '#a89ac8', ground: '#7a5a52' },
  dusk: { sky: '#7a58b0', ground: '#4a2e52' },
  night: { keyScale: 0.9, sky: '#2a3a68', ground: '#1a2134', shadowTint: '#161c36' },
};

const KEYS = ['sky', 'ground', 'shadowTint', 'haze'];
const CACHE = new Map();
const rgb = (c) => { let v = CACHE.get(c); if (!v) { v = hex(c); CACHE.set(c, v); } return v; };

export function placeMood(state, placeId, out = {}) {
  Object.assign(out, state);
  blend(out, ALL, out);
  const t = MOODS[placeId];
  if (!t) return out;
  return blend(out, t, out);
}
// Blend a tweak table t ({ dawn, day, dusk, night } of partial moods) into state by its mood weights.
function blend(state, t, out) {
  const w = state.weights || { [state.name]: 1 };
  for (const k of KEYS) {
    const base = state[k];
    let r = 0, g = 0, b = 0, sum = 0;
    for (const m of ['dawn', 'day', 'dusk', 'night']) {
      const wm = w[m] || 0;
      if (!wm) continue;
      const c = t[m] && t[m][k] ? rgb(t[m][k]) : base;
      r += c[0] * wm; g += c[1] * wm; b += c[2] * wm; sum += wm;
    }
    out[k] = sum ? [r / sum, g / sum, b / sum] : base;
  }
  let ks = 0, sum = 0;
  for (const m of ['dawn', 'day', 'dusk', 'night']) { const wm = w[m] || 0; ks += wm * ((t[m] && t[m].keyScale) || 1); sum += wm; }
  out.keyIntensity = state.keyIntensity * (sum ? ks / sum : 1);
  return out;
}
