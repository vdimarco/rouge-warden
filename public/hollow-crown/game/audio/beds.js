// Hollow Crown ambience beds (package G7): BEDS[id] for engine/audio createAmbience.
// One bed per place id (BIBLE 15): fire crackle in Kilnreach, leaf rustle and chimes in Mossvault,
// wind on the Old Causeway, frogs and water in Reedmarch and Silverrun, low rumble and bubbling in
// the Cinder Hollow; the other places mix those sounds. `night` is the cricket bed laid over any
// place at night. A bed is filtered looped noise with a slow swell plus sparse grains (patches).
// Gains are set so each bed sits 10 to 14 LU under the song of its place (sound.e2e.mjs measures it).

// ---- grains ----
const crackle = { wave: 'noise', gain: 0.9, env: { d: 0.012, r: 0.004 }, hp: { freq: 1800 } };
const pop = { wave: 'noise', freq: 3000, gain: 0.7, env: { d: 0.03, r: 0.01 }, lp: { freq: 3500 }, hp: { freq: 500 } };
const chime = { wave: 'sine', freq: 1568, gain: 0.35, env: { d: 1.2, r: 0.6 }, layers: [{ wave: 'sine', freq: 4330, gain: 0.25, env: { d: 0.4, r: 0.2 } }] };
const glassTick = { wave: 'sine', freq: 2637, gain: 0.3, env: { d: 0.5, r: 0.3 } };
const frog = { wave: 'square', freq: 220, gain: 0.25, env: { a: 0.01, d: 0.09, r: 0.03 }, slide: { to: 160, time: 0.1 }, lp: { freq: 900, q: 4 }, vibrato: { rate: 30, depth: 2 } };
const frogHigh = { wave: 'square', freq: 520, gain: 0.18, env: { a: 0.005, d: 0.05, r: 0.02 }, lp: { freq: 1600, q: 5 }, layers: [{ wave: 'square', freq: 520, delay: 0.09, gain: 0.18, env: { a: 0.005, d: 0.05, r: 0.02 }, lp: { freq: 1600, q: 5 } }] };
const drip = { wave: 'sine', freq: 900, gain: 0.35, env: { d: 0.08, r: 0.03 }, slide: { to: 1800, time: 0.06 } };
const bubble = { wave: 'sine', freq: 160, gain: 0.5, env: { a: 0.01, d: 0.12, r: 0.04 }, slide: { to: 380, time: 0.1 } };
const stoneTick = { wave: 'noise', freq: 2200, gain: 0.5, env: { d: 0.03, r: 0.01 }, lp: { freq: 2500 }, hp: { freq: 400 } };
const leaf = { wave: 'noise', gain: 0.35, env: { a: 0.1, d: 0.3, r: 0.2 }, hp: { freq: 2500 }, lp: { freq: 7000 } };
const cricket = { wave: 'sine', freq: 4400, gain: 0.25, env: { d: 0.03, r: 0.01 }, layers: [
  { wave: 'sine', freq: 4400, delay: 0.06, gain: 0.25, env: { d: 0.03, r: 0.01 } },
  { wave: 'sine', freq: 4400, delay: 0.12, gain: 0.25, env: { d: 0.03, r: 0.01 } },
] };
const owl = { wave: 'sine', freq: 392, gain: 0.25, env: { a: 0.05, d: 0.3, r: 0.1 }, slide: { to: 350, time: 0.35 }, layers: [{ wave: 'sine', freq: 392, delay: 0.5, gain: 0.2, env: { a: 0.05, d: 0.4, r: 0.15 }, slide: { to: 330, time: 0.5 } }] };

const g = (patch, every, gain, pitch) => ({ patch, every, gain, pitch });

// Level trim in dB for a whole bed (noise and grains), set from the sound.e2e.mjs loudness table.
function trim(bed, db) {
  const k = 10 ** (db / 20);
  return { ...bed, gain: bed.gain * k, grains: (bed.grains || []).map((gr) => ({ ...gr, gain: gr.gain.map((v) => v * k) })) };
}
const TRIM = {
  kilnreach: -9.7, mossvault: -7.4, 'old-causeway': -12.6, crownscar: -7.7, reedmarch: -6.8, silverrun: -9.3,
  crownfall: -8.8, 'ashfern-wood': -7.0, 'kilnmoor-ruins': -9.3, 'glowcap-hollow': -5.3, shardfen: -6.6,
  'cinder-hollow': -12.7, 'wellstone-ford': -7.9, night: -1.7,
};

const RAW = {
  // Emberhold base: kiln fire.
  kilnreach: { noise: 'brown', lp: 500, hp: 40, gain: 0.5, wobble: { rate: 0.3, depth: 0.3 },
    grains: [g(crackle, [0.04, 0.25], [0.2, 0.7], [0.6, 1.6]), g(pop, [0.6, 2.0], [0.3, 0.7], [0.7, 1.3])] },
  // Veilwood base: leaves and chimes.
  mossvault: { noise: 'pink', hp: 1500, lp: 6000, gain: 0.25, wobble: { rate: 0.15, depth: 0.5 },
    grains: [g(chime, [1.5, 4.0], [0.3, 0.6], [0.75, 1.5]), g(leaf, [0.8, 2.5], [0.3, 0.6], [0.8, 1.2])] },
  // Mid lane: open wind over old stones.
  'old-causeway': { noise: 'pink', lp: 700, hp: 80, q: 1.5, gain: 0.55, wobble: { rate: 0.08, depth: 0.6 },
    grains: [g(stoneTick, [2.0, 5.0], [0.2, 0.4], [0.8, 1.2])] },
  // The burned middle: thin wind, ash ticks.
  crownscar: { noise: 'pink', lp: 1000, hp: 200, gain: 0.4, wobble: { rate: 0.1, depth: 0.5 },
    grains: [g(crackle, [0.5, 2.0], [0.1, 0.3], [0.5, 1.0]), g(stoneTick, [3.0, 6.0], [0.2, 0.3], [0.7, 1.0])] },
  // Bottom lane marsh: frogs and water.
  reedmarch: { noise: 'pink', lp: 1200, hp: 250, gain: 0.35, wobble: { rate: 0.2, depth: 0.3 },
    grains: [g(frog, [0.3, 1.2], [0.4, 0.9], [0.8, 1.3]), g(frogHigh, [1.0, 3.0], [0.3, 0.6], [0.9, 1.2]), g(drip, [1.0, 3.0], [0.3, 0.5], [0.8, 1.4])] },
  // The river: running water and a few frogs.
  silverrun: { noise: 'pink', lp: 2200, hp: 300, gain: 0.45, wobble: { rate: 0.35, depth: 0.25 },
    grains: [g(drip, [0.3, 1.0], [0.3, 0.6], [0.7, 1.5]), g(frog, [1.5, 4.0], [0.3, 0.6], [0.9, 1.2])] },
  // The fallen Crown: hum of the ring, wind.
  crownfall: { noise: 'brown', lp: 300, hp: 60, gain: 0.55, wobble: { rate: 0.12, depth: 0.4 },
    grains: [g(glassTick, [2.5, 6.0], [0.2, 0.4], [0.8, 1.3])] },
  // Emberhold jungle: leaves, a far crackle.
  'ashfern-wood': { noise: 'pink', hp: 1200, lp: 5000, gain: 0.25, wobble: { rate: 0.18, depth: 0.5 },
    grains: [g(leaf, [0.8, 2.5], [0.3, 0.6], [0.8, 1.2]), g(crackle, [0.3, 1.5], [0.1, 0.3], [0.6, 1.2])] },
  // Emberhold ruins: low wind and stones.
  'kilnmoor-ruins': { noise: 'brown', lp: 450, hp: 50, gain: 0.5, wobble: { rate: 0.1, depth: 0.5 },
    grains: [g(stoneTick, [1.0, 3.0], [0.2, 0.5], [0.6, 1.1]), g(crackle, [0.5, 2.0], [0.1, 0.3], [0.5, 1.0])] },
  // Veilwood jungle: drips and soft bubbles under glowing caps.
  'glowcap-hollow': { noise: 'pink', lp: 900, hp: 150, gain: 0.3, wobble: { rate: 0.2, depth: 0.4 },
    grains: [g(drip, [0.6, 2.0], [0.3, 0.6], [0.6, 1.4]), g(bubble, [1.5, 4.0], [0.2, 0.4], [0.8, 1.3])] },
  // Veilwood crystal fen: water and glass ticks.
  shardfen: { noise: 'pink', lp: 1800, hp: 300, gain: 0.35, wobble: { rate: 0.25, depth: 0.3 },
    grains: [g(glassTick, [0.8, 2.5], [0.2, 0.5], [0.8, 1.6]), g(frogHigh, [2.0, 5.0], [0.3, 0.5], [0.9, 1.1])] },
  // Boss lair: low rumble and bubbling.
  'cinder-hollow': { noise: 'brown', lp: 160, hp: 25, gain: 0.8, wobble: { rate: 0.07, depth: 0.5 },
    grains: [g(bubble, [0.3, 1.2], [0.3, 0.8], [0.5, 1.0]), g(pop, [0.8, 2.5], [0.2, 0.5], [0.4, 0.8])] },
  // The old well at the ford: water over stones.
  'wellstone-ford': { noise: 'pink', lp: 1600, hp: 250, gain: 0.4, wobble: { rate: 0.3, depth: 0.3 },
    grains: [g(drip, [0.4, 1.4], [0.3, 0.6], [0.8, 1.5]), g(frog, [2.0, 5.0], [0.3, 0.5], [0.9, 1.2])] },
  // Night layer over any place: crickets and a far owl.
  night: { noise: 'pink', lp: 600, hp: 100, gain: 0.15, wobble: { rate: 0.1, depth: 0.3 },
    grains: [g(cricket, [0.15, 0.6], [0.3, 0.8], [0.9, 1.1]), g(owl, [6.0, 14.0], [0.3, 0.5], [0.95, 1.05])] },
};

export const BEDS = Object.fromEntries(Object.entries(RAW).map(([id, b]) => [id, trim(b, TRIM[id] || 0)]));
