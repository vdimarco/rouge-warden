// Hollow Crown one-shot sounds (package G7): PATCHES[soundId] in the engine/audio synth format.
// Every sound is made from oscillators and noise (BIBLE 15: no audio files). Each top-level patch has
// `max` (voices of this sound at once) and `bus` (sfx or ui).
// Recipes follow the sfxr idea (DrPetter, 2007): a hit is a noise burst + a low thump + a ring;
// a whoosh is noise through a swept low-pass; a voice-like bark is a saw through two resonant filters.
// Ids: the `sfx` data and named cues of the pose tables (design/anim/README.md), ability ids
// (`<hero>.<key>`, `<item>.use`, monster abilities), hits, tower shots, building fall, UI and coins.

import { STREAKS } from '../content/streaks.js';

// ---- small makers (plain data out) ----
const noise = (freq, d, o = {}) => ({ wave: 'noise', ...(freq ? { freq } : {}), env: { a: o.a || 0, d, s: o.s || 0, hold: o.hold || 0, r: o.r ?? 0.02 }, gain: o.gain ?? 1, ...(o.lp ? { lp: o.lp } : {}), ...(o.hp ? { hp: o.hp } : {}), ...(o.delay ? { delay: o.delay } : {}), ...(o.slide ? { slide: o.slide } : {}) });
const tone = (wave, freq, d, o = {}) => ({ wave, freq, env: { a: o.a || 0, d, s: o.s || 0, hold: o.hold || 0, r: o.r ?? 0.03 }, gain: o.gain ?? 1, ...(o.to ? { slide: { to: o.to, time: o.time ?? d } } : {}), ...(o.vib ? { vibrato: o.vib } : {}), ...(o.lp ? { lp: o.lp } : {}), ...(o.hp ? { hp: o.hp } : {}), ...(o.crush ? { crush: o.crush } : {}), ...(o.delay ? { delay: o.delay } : {}) });
const thump = (f, to, d, gain = 1, delay = 0) => tone('sine', f, d, { to, gain, delay, r: 0.04 });
const ring = (f, d, gain = 0.4, delay = 0, wave = 'sine') => tone(wave, f, d, { gain, delay, r: d * 0.5 });
// Swept noise: lp from `from` to `to` over the sound; `a` is the swell in.
const sweep = (from, to, d, o = {}) => noise(o.grain || 0, d, { a: o.a ?? d * 0.4, r: o.r ?? d * 0.4, gain: o.gain ?? 0.8, lp: { freq: from, to, q: o.q ?? 1.2 }, hp: o.hp, delay: o.delay });
// A voice-like synth bark: saw through a resonant high-pass and low-pass (two rough formants).
const voice = (f, to, d, f1, f2, o = {}) => tone(o.wave || 'saw', f, d, { to, a: o.a ?? 0.02, r: o.r ?? 0.08, gain: o.gain ?? 0.5, vib: o.vib || { rate: 6, depth: 0.25 }, hp: { freq: f1, q: 3 }, lp: { freq: f2, q: 5, ...(o.lpTo ? { to: o.lpTo } : {}) }, delay: o.delay });
const P = (max, layers, gain = 1, bus = 'sfx') => ({ max, bus, gain, layers });

// ---- hits, tower shots, buildings, coins (BIBLE 15) ----
const CORE = {
  'hit-steel': P(3, [noise(6200, 0.025, { gain: 0.32, hp: { freq: 1100 }, lp: { freq: 3400 } }), thump(182, 74, 0.07, 0.62), ring(1250, 0.07, 0.1, 0.004, 'triangle')], 0.68),
  // A separate voice so a simultaneous creep hit cannot swallow the player's contact.
  'hit-strike': P(2, [
    noise(7800, 0.032, { gain: 0.28, hp: { freq: 800 }, lp: { freq: 4100, to: 1300 } }),
    thump(240, 68, 0.105, 0.63), thump(488, 144, 0.055, 0.2, 0.006),
    ring(1160, 0.115, 0.15, 0.009, 'triangle'), ring(1827, 0.067, 0.08, 0.012),
  ], 0.61),
  'hit-arcane': P(4, [noise(5000, 0.04, { gain: 0.35, lp: { freq: 4000 } }), tone('triangle', 900, 0.12, { to: 450, gain: 0.35 }), ring(1800, 0.14, 0.12, 0.01)], 0.8),
  'hit-true': P(3, [noise(0, 0.05, { gain: 0.5, hp: { freq: 800 } }), thump(120, 45, 0.12, 0.8), ring(620, 0.15, 0.15, 0, 'square')], 0.7),
  'hit-stone': P(4, [noise(3000, 0.06, { gain: 0.6, lp: { freq: 2500 } }), thump(110, 50, 0.1, 0.6), noise(1200, 0.05, { gain: 0.3, delay: 0.03, lp: { freq: 1500 } })], 0.7),
  'hit-crit': P(2, [noise(0, 0.05, { gain: 0.7, hp: { freq: 1200 } }), thump(200, 50, 0.14, 0.9), ring(2100, 0.2, 0.15, 0.01)], 0.85),
  'tower-ember': P(3, [thump(140, 55, 0.18, 1), noise(800, 0.12, { gain: 0.45, lp: { freq: 900, to: 200 } }), tone('triangle', 260, 0.1, { to: 180, gain: 0.25 })], 0.8),
  'tower-veil': P(3, [tone('sine', 1800, 0.25, { to: 2600, gain: 0.35, vib: { rate: 18, depth: 0.3 } }), ring(3100, 0.3, 0.18, 0.02), noise(0, 0.05, { gain: 0.2, hp: { freq: 5000 } })], 0.75),
  // Short, falling brass double call, ahead of the tower's projectile.
  'tower-lock': P(1, [
    thump(305, 118, 0.09, 0.42), ring(880, 0.09, 0.16, 0, 'triangle'),
    tone('saw', 448, 0.105, { to: 411, gain: 0.38, a: 0.007, lp: { freq: 1500, to: 760 } }),
    tone('saw', 328, 0.228, { to: 286, gain: 0.39, a: 0.009, delay: 0.132, lp: { freq: 1460, to: 530 } }),
    tone('triangle', 656, 0.19, { to: 572, gain: 0.17, delay: 0.132 }),
  ], 0.62),
  'building-fall': P(2, [
    noise(2500, 0.6, { a: 0.02, gain: 0.5, lp: { freq: 3000, to: 400 } }),
    noise(900, 0.9, { a: 0.1, gain: 0.45, delay: 0.15, lp: { freq: 1200, to: 200 } }),
    thump(70, 28, 1.1, 1, 0.08),
    noise(400, 0.2, { gain: 0.3, delay: 0.5, lp: { freq: 800 } }),
    noise(600, 0.15, { gain: 0.25, delay: 0.8, lp: { freq: 900 } }),
  ], 0.9),
  // Metal catching on leather, then an ascending D-A-D with a faint unpitched edge.
  coin: P(2, [
    thump(510, 220, 0.046, 0.28), noise(6200, 0.025, { gain: 0.13, hp: { freq: 1200 } }),
    ring(587, 0.105, 0.31, 0.012, 'triangle'), ring(1593, 0.09, 0.11, 0.012),
    ring(880, 0.15, 0.32, 0.062, 'triangle'), ring(1175, 0.29, 0.35, 0.125),
    ring(2350, 0.11, 0.08, 0.125), ring(1760, 0.175, 0.085, 0.157),
  ], 0.57),
  // Accelerating drum roll under a rising horn, answered by the Crown bell.
  'last-stand': P(1, [
    thump(172, 62, 0.24, 0.6), thump(190, 77, 0.17, 0.46, 0.26), thump(208, 85, 0.13, 0.38, 0.415),
    tone('saw', 147, 0.45, { a: 0.06, gain: 0.26, lp: { freq: 510, to: 1200 } }),
    tone('saw', 220, 0.64, { a: 0.09, delay: 0.38, gain: 0.25, lp: { freq: 940, to: 460 } }),
    sweep(350, 3500, 0.26, { a: 0.5, gain: 0.14 }), thump(170, 44, 0.56, 0.6, 0.53),
    ring(587, 1.16, 0.26, 0.535), ring(1463, 0.54, 0.085, 0.535),
  ], 0.55),
  // Cracking stone, the weight of the fall, then shards ringing in the slow-motion end shot.
  'crown-fall': P(1, [
    sweep(5600, 890, 0.33, { a: 0.006, gain: 0.31 }), thump(225, 40, 0.48, 0.65),
    noise(1700, 1.23, { a: 0.21, gain: 0.36, lp: { freq: 1550, to: 230 } }),
    thump(116, 31, 0.96, 0.55, 0.31), ring(147, 1.65, 0.24, 0.29, 'triangle'),
    ring(440, 1.24, 0.19, 0.36), ring(880, 0.74, 0.11, 0.46),
    ring(1175, 0.97, 0.11, 0.62), ring(1760, 0.84, 0.07, 0.84), ring(2349, 0.56, 0.04, 1.11),
  ], 0.56),
  'coin-buy': P(2, [ring(1568, 0.08, 0.3, 0, 'square'), ring(1976, 0.08, 0.3, 0.05, 'square'), ring(2637, 0.2, 0.3, 0.1, 'square')], 0.4),
  deny: P(2, [tone('square', 400, 0.12, { to: 200, gain: 0.3, lp: { freq: 1500 } })], 0.5),
  heal: P(2, [tone('sine', 660, 0.3, { to: 990, gain: 0.3, a: 0.05 }), ring(1320, 0.25, 0.12, 0.08)], 0.45),
  blink: P(2, [tone('sine', 300, 0.15, { to: 2400, gain: 0.3 }), noise(0, 0.08, { gain: 0.2, hp: { freq: 4000 }, delay: 0.05 })], 0.6),
  dash: P(2, [sweep(400, 3500, 0.18, { gain: 0.6, a: 0.03 })], 0.6),
  leap: P(2, [sweep(300, 2500, 0.4, { gain: 0.5 })], 0.6),
  'land-heavy': P(2, [thump(90, 32, 0.35, 1), noise(1200, 0.25, { gain: 0.5, lp: { freq: 1400, to: 300 } })], 0.8),
  telegraph: P(3, [tone('triangle', 520, 0.25, { a: 0.05, to: 700, gain: 0.3, vib: { rate: 12, depth: 0.3 } })], 0.35),
  'level-up': P(1, [ring(784, 0.12, 0.3, 0, 'triangle'), ring(988, 0.12, 0.3, 0.08, 'triangle'), ring(1175, 0.12, 0.3, 0.16, 'triangle'), ring(1568, 0.4, 0.3, 0.24, 'triangle')], 0.5, 'ui'),
  'hero-down': P(2, [ring(220, 1.0, 0.5, 0, 'triangle'), ring(165, 1.2, 0.4, 0.3, 'triangle'), noise(500, 0.4, { a: 0.1, gain: 0.15, lp: { freq: 700 } })], 0.6),
  respawn: P(1, [tone('sine', 330, 0.6, { a: 0.2, to: 660, gain: 0.3 }), ring(990, 0.5, 0.15, 0.4)], 0.5),
  'wave-horn': P(1, [tone('saw', 147, 0.7, { a: 0.15, s: 0.6, gain: 0.25, lp: { freq: 600 }, vib: { rate: 4, depth: 0.1 } })], 0.4),
  'horn-low': P(1, [tone('saw', 98, 1.2, { a: 0.2, s: 0.6, gain: 0.3, lp: { freq: 500 }, vib: { rate: 3, depth: 0.1 } })], 0.5),
  'hold-fast': P(1, [thump(80, 40, 0.4, 0.8), ring(392, 0.8, 0.25, 0.05, 'triangle'), ring(523, 0.8, 0.2, 0.05, 'triangle')], 0.6),
  bell: P(1, [ring(523, 1.5, 0.4), ring(1340, 1.0, 0.12), ring(1046, 1.2, 0.1)], 0.5),
  'boss-roar': P(1, [voice(110, 70, 1.4, 120, 700, { a: 0.15, gain: 0.7, wave: 'saw', vib: { rate: 9, depth: 0.6 } }), noise(300, 1.3, { a: 0.2, gain: 0.5, lp: { freq: 600 } }), thump(60, 30, 1.2, 0.6)], 0.9),
  'body-thud': P(3, [thump(100, 45, 0.15, 0.8), noise(900, 0.08, { gain: 0.3, lp: { freq: 1000 } })], 0.6),
  step: P(3, [noise(1500, 0.04, { gain: 0.5, lp: { freq: 1200 }, hp: { freq: 150 } }), thump(90, 60, 0.04, 0.3)], 0.25),
  'step-heavy': P(3, [thump(70, 40, 0.1, 0.8), noise(600, 0.08, { gain: 0.4, lp: { freq: 700 } })], 0.4),
  dissolve: P(3, [noise(0, 0.5, { a: 0.05, gain: 0.3, hp: { freq: 2500 }, lp: { freq: 9000, to: 3000 } }), ring(1760, 0.4, 0.06, 0.1)], 0.4),
  sink: P(2, [noise(800, 0.6, { a: 0.1, gain: 0.35, lp: { freq: 900, to: 150 } }), tone('sine', 200, 0.5, { to: 80, gain: 0.2 })], 0.45),
  'drop-metal': P(2, [ring(1200, 0.25, 0.25, 0, 'square'), ring(1720, 0.2, 0.15, 0.06, 'square'), noise(4000, 0.05, { gain: 0.3 })], 0.4),
  'fire-out': P(2, [noise(0, 0.35, { a: 0.02, gain: 0.4, hp: { freq: 2000 }, lp: { freq: 7000, to: 1500 } })], 0.4),
  'shield-break': P(2, [noise(0, 0.15, { gain: 0.5, hp: { freq: 3000 } }), ring(2400, 0.3, 0.2, 0.01), ring(3300, 0.25, 0.15, 0.03)], 0.6),
};

// ---- milestones, rivals and wells (one baked voice per call) ----
// Each milestone strikes its count. Shorter spaces and a higher landing lift
// the longer runs without turning up their volume. The last note opens into brass.
function streak(notes, step) {
  const end = step * (notes.length - 1), top = notes[notes.length - 1];
  return P(1, [
    thump(205, 77, 0.16, 0.54), sweep(3800, 790, 0.08, { a: 0.002, gain: 0.18 }),
    ...notes.map((f, i) => ring(f, i === notes.length - 1 ? 0.39 : step * 1.4, 0.4, step * i, 'triangle')),
    thump(142, 54, 0.26, 0.44, end),
    tone('saw', top / 2, 0.43, { delay: end, a: 0.021, gain: 0.24, lp: { freq: 1680, to: 540 } }),
    ring(top * 1.5, 0.33, 0.17, end + 0.015), ring(top * 2, 0.25, 0.07, end + 0.04),
  ], 0.55);
}
const MOMENTS = {
  streak3: streak([294, 440, 587], STREAKS.streak3.step),
  streak5: streak([294, 440, 370, 587, 740], STREAKS.streak5.step),
  streak7: streak([294, 440, 587, 740, 659, 587, 880], STREAKS.streak7.step),
  // A drawn blade dips into a dissonant low pair. Its revenge answer
  // reverses the scrape and resolves up a fifth.
  rival: P(1, [
    sweep(550, 3400, 0.095, { a: 0.04, q: 3, gain: 0.19 }),
    tone('triangle', 587, 0.23, { to: 277, time: 0.15, gain: 0.35 }),
    thump(182, 64, 0.26, 0.52, 0.15), ring(139, 0.51, 0.3, 0.15, 'triangle'),
    tone('saw', 147, 0.49, { gain: 0.24, delay: 0.15, lp: { freq: 1200, to: 370 } }),
  ], 0.54),
  revenge: P(1, [
    sweep(4100, 670, 0.114, { a: 0.003, q: 2, gain: 0.2 }), thump(240, 84, 0.13, 0.54),
    tone('triangle', 277, 0.23, { to: 587, time: 0.15, gain: 0.42 }),
    ring(587, 0.2, 0.31, 0.15, 'triangle'), thump(180, 45, 0.36, 0.57, 0.255),
    ring(440, 0.52, 0.35, 0.255, 'triangle'), ring(880, 0.51, 0.3, 0.27),
    ring(1320, 0.34, 0.16, 0.3), ring(1760, 0.27, 0.085, 0.36),
  ], 0.56),
  // Two water drops in opposite directions, answered by a hollow knock.
  'well-contest': P(1, [
    sweep(2400, 510, 0.22, { a: 0.025, gain: 0.15 }),
    tone('sine', 370, 0.14, { to: 740, time: 0.07, gain: 0.38 }),
    tone('sine', 880, 0.17, { to: 440, time: 0.09, gain: 0.37, delay: 0.14 }),
    thump(344, 156, 0.15, 0.45, 0.315), ring(622, 0.32, 0.27, 0.317), ring(932, 0.2, 0.16, 0.33),
  ], 0.52),
};

// ---- UI (bus ui, no world position) ----
const UI = {
  'ui-click': P(2, [tone('square', 1400, 0.03, { gain: 0.3, lp: { freq: 3000 } }), thump(300, 150, 0.03, 0.3)], 0.45, 'ui'),
  'ui-hover': P(2, [tone('triangle', 1800, 0.025, { gain: 0.2 })], 0.25, 'ui'),
  'ui-back': P(2, [tone('square', 900, 0.08, { to: 600, gain: 0.25, lp: { freq: 2500 } })], 0.4, 'ui'),
  'ui-confirm': P(2, [ring(880, 0.08, 0.3, 0, 'square'), ring(1320, 0.14, 0.3, 0.06, 'square')], 0.35, 'ui'),
  'ui-error': P(2, [tone('square', 220, 0.1, { gain: 0.3, lp: { freq: 1200 } }), tone('square', 185, 0.12, { gain: 0.3, lp: { freq: 1200 }, delay: 0.1 })], 0.4, 'ui'),
  // A refused cast (P3C, M-REFUSED): a short dry metal clink, quieter than ui-error, so a held key
  // that hits a cooldown again and again (rate-limited to one every 0.6 s) does not nag.
  'ui-clink': P(1, [ring(2349, 0.06, 0.35, 0, 'triangle'), ring(3136, 0.05, 0.2, 0.012, 'square'), noise(7000, 0.015, { gain: 0.15, hp: { freq: 5000 } })], 0.35, 'ui'),
  'ui-open': P(2, [sweep(800, 4000, 0.12, { gain: 0.3, a: 0.02 }), ring(1175, 0.1, 0.15, 0.04, 'triangle')], 0.4, 'ui'),
  'ui-close': P(2, [sweep(4000, 700, 0.12, { gain: 0.3, a: 0.01 })], 0.4, 'ui'),
  'ui-sell': P(2, [ring(1975, 0.08, 0.3, 0, 'square'), ring(1480, 0.15, 0.3, 0.06, 'square')], 0.35, 'ui'),
  'ui-skill': P(2, [ring(660, 0.08, 0.3, 0, 'triangle'), ring(990, 0.2, 0.3, 0.06, 'triangle')], 0.4, 'ui'),
  'ui-pick': P(1, [thump(140, 70, 0.12, 0.6), ring(587, 0.3, 0.3, 0.02, 'triangle'), ring(880, 0.3, 0.2, 0.08, 'triangle')], 0.5, 'ui'),
  'ui-ping': P(2, [ring(1568, 0.15, 0.4), ring(1568, 0.25, 0.3, 0.16)], 0.4, 'ui'),
  // The player's hero heals in its fountain's pool (playtest "make the fountain of health more obvious"): a soft
  // rising water chime, quieter than the UI clicks, played on the way in and every few seconds while it heals.
  'fountain-heal': P(1, [ring(784, 0.5, 0.14, 0, 'triangle'), ring(1175, 0.45, 0.1, 0.09), ring(1568, 0.4, 0.07, 0.18)], 0.25, 'ui'),
};

// ---- hero barks (BIBLE 15: a hum, a grunt, a chirp; no speech) ----
const BARKS = {
  'bark-brannoc': P(1, [voice(98, 88, 0.45, 150, 650, { a: 0.05, gain: 0.6, vib: { rate: 5, depth: 0.2 } })], 0.7),
  'bark-sela': P(1, [voice(440, 660, 0.18, 600, 2400, { wave: 'square', gain: 0.35, vib: { rate: 8, depth: 0.3 } })], 0.6),
  'bark-oriel': P(1, [voice(196, 175, 0.4, 300, 1100, { a: 0.06, gain: 0.5 })], 0.65),
  'bark-mirrow': P(1, [voice(880, 1240, 0.12, 900, 3500, { wave: 'square', gain: 0.3, vib: { rate: 24, depth: 0.8 } }), voice(1000, 1400, 0.1, 900, 3500, { wave: 'square', gain: 0.25, delay: 0.13, vib: { rate: 24, depth: 0.8 } })], 0.55),
  'bark-gorrum': P(1, [voice(73, 62, 0.4, 100, 450, { a: 0.03, gain: 0.7, vib: { rate: 7, depth: 0.4 } }), noise(300, 0.3, { gain: 0.2, lp: { freq: 500 } })], 0.75),
  'bark-wren': P(1, [voice(587, 587, 0.5, 500, 2600, { wave: 'triangle', a: 0.05, gain: 0.45, vib: { rate: 5.5, depth: 0.15 } }), ring(1174, 0.4, 0.1, 0.05)], 0.6),
};

// ---- sound cues from the pose tables ----
const CUES = {
  // shared and heroes-1 named cues
  whoosh: P(4, [sweep(500, 3200, 0.16, { gain: 0.5, a: 0.06 })], 0.5),
  twang: P(3, [tone('triangle', 196, 0.2, { to: 150, gain: 0.5, lp: { freq: 2500 } }), noise(6000, 0.03, { gain: 0.3, hp: { freq: 2000 } }), ring(392, 0.15, 0.12, 0.005, 'saw')], 0.6),
  grunt: P(3, [voice(130, 95, 0.16, 140, 700, { a: 0.01, gain: 0.5 })], 0.55),
  gasp: P(2, [noise(0, 0.25, { a: 0.05, gain: 0.4, hp: { freq: 1200, q: 2 }, lp: { freq: 3500, q: 3 } }), voice(300, 380, 0.15, 400, 1800, { gain: 0.2 })], 0.5),
  groan: P(2, [voice(150, 95, 0.6, 160, 800, { a: 0.05, gain: 0.5, vib: { rate: 4, depth: 0.3 } })], 0.55),
  'kiln-flare': P(2, [noise(0, 0.4, { a: 0.08, gain: 0.5, lp: { freq: 900, to: 3500 }, hp: { freq: 150 } }), thump(80, 50, 0.3, 0.4)], 0.55),
  'shovel-scrape': P(2, [noise(2500, 0.25, { a: 0.03, gain: 0.45, hp: { freq: 1500, q: 4 }, lp: { freq: 4000 } })], 0.45),
  'fuse-lit': P(2, [noise(0, 0.4, { a: 0.02, s: 0.5, gain: 0.3, hp: { freq: 4000 } }), tone('square', 2200, 0.05, { gain: 0.1 })], 0.4),
  'match-strike': P(2, [noise(0, 0.12, { gain: 0.5, hp: { freq: 2500 }, lp: { freq: 8000, to: 3000 } }), noise(0, 0.3, { a: 0.05, gain: 0.25, delay: 0.08, lp: { freq: 2000 } })], 0.45),
  'candle-out': P(2, [noise(0, 0.25, { a: 0.03, gain: 0.35, lp: { freq: 1500, to: 400 } })], 0.4),
  'staff-tap': P(3, [ring(820, 0.08, 0.4, 0, 'triangle'), thump(180, 100, 0.05, 0.4)], 0.45),
  cough: P(2, [noise(0, 0.08, { gain: 0.5, lp: { freq: 1600 }, hp: { freq: 250 } }), noise(0, 0.08, { gain: 0.4, delay: 0.14, lp: { freq: 1400 }, hp: { freq: 250 } })], 0.4),
  blow: P(2, [noise(0, 0.35, { a: 0.08, gain: 0.4, lp: { freq: 1800 }, hp: { freq: 400 } })], 0.4),
  focus: P(2, [tone('sine', 440, 0.5, { a: 0.3, to: 880, gain: 0.25, vib: { rate: 10, depth: 0.15 } })], 0.4),
  goggles: P(2, [ring(1600, 0.05, 0.3, 0, 'square'), thump(220, 120, 0.04, 0.3)], 0.35),
  'bead-crack': P(2, [noise(0, 0.05, { gain: 0.5, hp: { freq: 3000 } }), ring(2900, 0.15, 0.2, 0.01)], 0.5),
  puff: P(3, [noise(600, 0.15, { a: 0.03, gain: 0.35, lp: { freq: 900 } })], 0.3),
  'moss-grow': P(2, [noise(0, 0.5, { a: 0.2, gain: 0.25, lp: { freq: 1200 }, hp: { freq: 300 } }), tone('sine', 120, 0.5, { a: 0.2, to: 180, gain: 0.2 })], 0.35),
  // heroes-2 sfx ids
  'claw-rend': P(4, [sweep(2000, 6000, 0.08, { gain: 0.6, a: 0.01, hp: { freq: 1500 } }), noise(0, 0.05, { gain: 0.35, delay: 0.05, hp: { freq: 3000 } })], 0.6),
  'wing-snap': P(3, [noise(1500, 0.05, { gain: 0.5, lp: { freq: 2200 } }), noise(1500, 0.05, { gain: 0.4, delay: 0.06, lp: { freq: 2200 } }), sweep(600, 2500, 0.12, { gain: 0.3, delay: 0.02 })], 0.55),
  flit: P(3, [noise(900, 0.04, { gain: 0.4, lp: { freq: 1500 } }), noise(900, 0.04, { gain: 0.35, delay: 0.045, lp: { freq: 1500 } }), noise(900, 0.04, { gain: 0.3, delay: 0.09, lp: { freq: 1500 } })], 0.5),
  'snuff-hit': P(2, [thump(150, 50, 0.2, 0.8), noise(0, 0.3, { a: 0.02, gain: 0.4, lp: { freq: 2000, to: 300 } })], 0.7),
  'moth-death': P(2, [voice(1400, 700, 0.35, 900, 4000, { wave: 'square', gain: 0.25, vib: { rate: 30, depth: 1 } }), noise(1200, 0.3, { a: 0.05, gain: 0.25, lp: { freq: 1500 }, delay: 0.1 })], 0.5),
  'stone-thud': P(3, [thump(80, 45, 0.12, 0.8), noise(500, 0.06, { gain: 0.3, lp: { freq: 600 } })], 0.45),
  'stone-crack': P(3, [noise(4000, 0.07, { gain: 0.6, lp: { freq: 5000 }, hp: { freq: 600 } }), thump(130, 60, 0.1, 0.6)], 0.6),
  'stone-slam': P(3, [thump(90, 30, 0.35, 1), noise(1800, 0.3, { gain: 0.6, lp: { freq: 2500, to: 300 } }), noise(500, 0.15, { gain: 0.3, delay: 0.12, lp: { freq: 700 } })], 0.8),
  'root-crack': P(2, [noise(3000, 0.06, { gain: 0.6, hp: { freq: 400 }, lp: { freq: 4000 } }), noise(2000, 0.06, { gain: 0.5, delay: 0.08, lp: { freq: 3000 } }), tone('saw', 70, 0.4, { to: 55, gain: 0.25, lp: { freq: 300 } })], 0.65),
  'root-drag': P(2, [noise(1200, 0.5, { a: 0.05, s: 0.4, gain: 0.4, lp: { freq: 1100 }, hp: { freq: 150 } }), tone('saw', 60, 0.5, { gain: 0.2, lp: { freq: 250 }, vib: { rate: 11, depth: 1 } })], 0.5),
  'chest-thump': P(3, [thump(110, 55, 0.14, 0.9), noise(700, 0.05, { gain: 0.3, lp: { freq: 900 } })], 0.6),
  roar: P(2, [voice(140, 90, 0.8, 140, 900, { a: 0.08, gain: 0.6, vib: { rate: 8, depth: 0.5 } }), noise(500, 0.7, { a: 0.1, gain: 0.35, lp: { freq: 900 } })], 0.75),
  'roar-hurt': P(2, [voice(180, 100, 0.6, 160, 1000, { a: 0.03, gain: 0.55, vib: { rate: 10, depth: 0.8 } }), noise(500, 0.4, { gain: 0.25, lp: { freq: 900 } })], 0.65),
  'roar-low': P(2, [voice(80, 60, 0.7, 90, 500, { a: 0.1, gain: 0.65, vib: { rate: 7, depth: 0.5 } })], 0.7),
  'timber-fall': P(2, [noise(2500, 0.08, { gain: 0.5, lp: { freq: 3000 } }), noise(700, 0.5, { a: 0.15, gain: 0.35, lp: { freq: 900, to: 300 }, delay: 0.05 }), thump(75, 35, 0.4, 0.9, 0.5)], 0.75),
  chime: P(4, [ring(1568, 0.5, 0.35), ring(4320, 0.25, 0.1)], 0.45),
  'chime-long': P(2, [ring(1175, 1.2, 0.35), ring(2350, 0.9, 0.15, 0.02), ring(3240, 0.6, 0.08)], 0.5),
  'staff-strike': P(3, [thump(200, 90, 0.08, 0.7), ring(1320, 0.4, 0.25, 0.005, 'triangle'), ring(3640, 0.2, 0.08)], 0.6),
  'glass-form': P(2, [tone('sine', 900, 0.4, { a: 0.15, to: 1800, gain: 0.3 }), ring(2700, 0.5, 0.15, 0.2)], 0.5),
  chord: P(2, [ring(587, 1.4, 0.25), ring(740, 1.4, 0.2, 0.02), ring(880, 1.4, 0.2, 0.04), ring(1175, 1.0, 0.1, 0.06)], 0.5),
  'glass-crack': P(2, [noise(0, 0.12, { gain: 0.5, hp: { freq: 2500 } }), ring(2900, 0.5, 0.2, 0.01), ring(3700, 0.35, 0.12, 0.05), ring(2200, 0.4, 0.1, 0.1)], 0.6),
  // units and units-2 sfx ids
  'bark-thud': P(3, [thump(120, 70, 0.08, 0.7), noise(1200, 0.05, { gain: 0.4, lp: { freq: 1600 } })], 0.4),
  'crack-small': P(4, [noise(3000, 0.05, { gain: 0.5, hp: { freq: 800 } }), noise(2000, 0.04, { gain: 0.3, delay: 0.05, hp: { freq: 800 } })], 0.4),
  'sling-whirl': P(3, [noise(800, 0.3, { a: 0.1, gain: 0.3, lp: { freq: 1000 }, hp: { freq: 300 } })], 0.3),
  'sling-snap': P(3, [noise(4000, 0.03, { gain: 0.5, hp: { freq: 1500 } }), tone('triangle', 600, 0.05, { to: 300, gain: 0.2 })], 0.4),
  'bellows-pump': P(3, [noise(0, 0.25, { a: 0.08, gain: 0.5, lp: { freq: 500, to: 1500 } }), thump(70, 50, 0.15, 0.4)], 0.5),
  'coal-boom': P(2, [thump(110, 35, 0.3, 1), noise(1500, 0.25, { gain: 0.5, lp: { freq: 2000, to: 300 } }), noise(0, 0.3, { a: 0.05, gain: 0.2, hp: { freq: 3000 }, delay: 0.05 })], 0.75),
  snort: P(2, [noise(0, 0.12, { gain: 0.4, lp: { freq: 1200 }, hp: { freq: 200 } }), noise(0, 0.08, { gain: 0.3, delay: 0.15, lp: { freq: 1200 }, hp: { freq: 200 } })], 0.3),
  'gore-thump': P(3, [thump(100, 45, 0.15, 0.9), noise(1500, 0.06, { gain: 0.4, lp: { freq: 2000 } })], 0.6),
  squeal: P(2, [voice(700, 400, 0.3, 600, 3000, { wave: 'square', gain: 0.3, vib: { rate: 14, depth: 0.6 } })], 0.45),
  spit: P(3, [noise(0, 0.1, { gain: 0.5, lp: { freq: 2500 }, hp: { freq: 400 } }), tone('sine', 300, 0.1, { to: 600, gain: 0.2 })], 0.45),
  'shield-bash': P(3, [thump(140, 60, 0.1, 0.8), ring(700, 0.15, 0.2, 0, 'square'), noise(3000, 0.04, { gain: 0.3 })], 0.55),
  'spore-gather': P(3, [noise(0, 0.3, { a: 0.2, gain: 0.25, lp: { freq: 1500, to: 4000 }, hp: { freq: 600 } })], 0.3),
  'spore-flick': P(3, [noise(0, 0.08, { gain: 0.35, hp: { freq: 2000 } }), tone('sine', 800, 0.08, { to: 1200, gain: 0.15 })], 0.35),
  'crystal-grind': P(3, [noise(5000, 0.3, { a: 0.05, gain: 0.3, hp: { freq: 2000, q: 5 } }), ring(2400, 0.2, 0.08)], 0.35),
  'geode-lob': P(3, [thump(160, 90, 0.1, 0.6), noise(1000, 0.08, { gain: 0.3, lp: { freq: 1500 } })], 0.45),
  'chitin-crack': P(3, [noise(3500, 0.06, { gain: 0.5, hp: { freq: 1200 } }), ring(1900, 0.1, 0.12, 0.02, 'square')], 0.45),
  'wing-flutter': P(3, [noise(700, 0.05, { gain: 0.25, lp: { freq: 1000 } }), noise(700, 0.05, { gain: 0.2, delay: 0.06, lp: { freq: 1000 } })], 0.2),
  'dust-shot': P(3, [noise(0, 0.15, { a: 0.02, gain: 0.35, lp: { freq: 3000, to: 800 } })], 0.4),
  'moth-shriek': P(2, [voice(1800, 1200, 0.25, 1200, 5000, { wave: 'square', gain: 0.25, vib: { rate: 28, depth: 1 } })], 0.4),
  'stone-grumble': P(2, [noise(300, 0.6, { a: 0.2, gain: 0.35, lp: { freq: 350 } })], 0.3),
  'stone-thump': P(3, [thump(85, 40, 0.18, 0.9), noise(700, 0.08, { gain: 0.3, lp: { freq: 900 } })], 0.6),
  'stone-groan': P(2, [voice(70, 55, 0.7, 80, 400, { a: 0.15, gain: 0.5, vib: { rate: 3, depth: 0.4 } }), noise(250, 0.6, { a: 0.2, gain: 0.25, lp: { freq: 400 } })], 0.6),
  'ground-slam': P(2, [thump(70, 25, 0.6, 1), noise(1500, 0.5, { gain: 0.6, lp: { freq: 2000, to: 200 } }), noise(400, 0.4, { gain: 0.3, delay: 0.2, lp: { freq: 500 } })], 0.85),
  'pebble-knock': P(4, [ring(900, 0.05, 0.4, 0, 'triangle'), thump(200, 120, 0.04, 0.3)], 0.35),
  'pebble-crack': P(3, [noise(3000, 0.05, { gain: 0.45, hp: { freq: 1000 } }), ring(1400, 0.06, 0.15, 0.03, 'triangle')], 0.4),
  'water-swish': P(3, [noise(0, 0.3, { a: 0.1, gain: 0.3, lp: { freq: 1400 }, hp: { freq: 300 } })], 0.3),
  gurgle: P(2, [tone('sine', 300, 0.3, { to: 500, gain: 0.3, vib: { rate: 22, depth: 3 } }), noise(500, 0.25, { gain: 0.2, lp: { freq: 800 } })], 0.4),
  'water-spit': P(3, [noise(0, 0.15, { gain: 0.45, lp: { freq: 3000 }, hp: { freq: 500 } }), tone('sine', 500, 0.1, { to: 900, gain: 0.15 })], 0.45),
  'eel-shriek': P(2, [voice(900, 500, 0.45, 700, 3500, { wave: 'saw', gain: 0.3, vib: { rate: 18, depth: 1.2 } })], 0.5),
};

// ---- abilities (BIBLE 4 and 6: coal hiss, bellows whoosh, crossbow twang, glass ring, wing flutter, stone slam, crystal chime) ----
const AB = {
  // Brannoc: coals, bellows, banked heat, furnace drop
  'brannoc.q': P(2, [sweep(400, 2200, 0.25, { gain: 0.45 }), noise(0, 0.6, { a: 0.1, gain: 0.35, hp: { freq: 3500 }, delay: 0.15 }), noise(5000, 0.3, { gain: 0.2, hp: { freq: 1500 }, delay: 0.2 })], 0.8),
  'brannoc.w': P(2, [noise(0, 0.55, { a: 0.12, gain: 0.8, lp: { freq: 300, to: 3000, q: 2 } }), thump(70, 40, 0.3, 0.5)], 0.85),
  'brannoc.e': P(2, [thump(120, 35, 0.35, 1), noise(2000, 0.35, { gain: 0.5, lp: { freq: 3000, to: 400 } }), noise(0, 0.4, { a: 0.05, gain: 0.25, hp: { freq: 3000 }, delay: 0.05 })], 0.85),
  'brannoc.r': P(1, [sweep(300, 3000, 0.6, { gain: 0.5 }), noise(0, 1.0, { a: 0.3, gain: 0.4, lp: { freq: 600, to: 2500 }, delay: 0.2 }), voice(98, 70, 0.6, 120, 600, { gain: 0.3, delay: 0.1 })], 0.9),
  // Sela: fuse bolt, flare, quick step, wickstorm
  'sela.q': P(2, [tone('triangle', 220, 0.18, { to: 165, gain: 0.5 }), noise(6000, 0.03, { gain: 0.35, hp: { freq: 2500 } }), noise(0, 0.5, { a: 0.02, s: 0.4, gain: 0.2, hp: { freq: 5000 }, delay: 0.05 })], 0.75),
  'sela.w': P(2, [thump(250, 120, 0.06, 0.5), noise(0, 1.2, { a: 0.1, s: 0.5, gain: 0.35, hp: { freq: 1800 }, lp: { freq: 6000 }, delay: 0.05 }), ring(1320, 0.4, 0.1, 0.05)], 0.7),
  'sela.e': P(2, [sweep(600, 5000, 0.15, { gain: 0.55, a: 0.02 })], 0.65),
  'sela.r': P(1, [0, 1, 2, 3, 4, 5].map((k) => tone('triangle', 233 + k * 8, 0.12, { to: 170, gain: 0.4, delay: k * 0.22 })).concat([noise(0, 1.3, { a: 0.1, s: 0.3, gain: 0.15, hp: { freq: 4500 } })]), 0.8),
  // Oriel: lens beam, glass bulwark, molten bead, prism dome
  'oriel.q': P(2, [tone('sine', 660, 0.45, { a: 0.4, to: 1320, gain: 0.3, vib: { rate: 14, depth: 0.2 } }), tone('saw', 1320, 0.3, { gain: 0.25, lp: { freq: 5000, to: 1500 }, delay: 0.45 }), noise(0, 0.25, { gain: 0.15, hp: { freq: 5000 }, delay: 0.45 })], 0.7),
  'oriel.w': P(2, [ring(1047, 0.8, 0.3), ring(1568, 0.7, 0.2, 0.03), ring(2637, 0.5, 0.12, 0.06), noise(0, 0.1, { gain: 0.2, hp: { freq: 4000 } })], 0.65),
  'oriel.e': P(2, [tone('sine', 400, 0.15, { to: 180, gain: 0.5 }), noise(0, 0.5, { a: 0.05, gain: 0.3, hp: { freq: 3000 }, delay: 0.12 })], 0.7),
  'oriel.r': P(1, [tone('sine', 523, 1.4, { a: 0.5, gain: 0.25, vib: { rate: 5, depth: 0.1 } }), tone('sine', 784, 1.4, { a: 0.6, gain: 0.2, vib: { rate: 6, depth: 0.1 } }), tone('sine', 1047, 1.2, { a: 0.7, gain: 0.15 }), ring(2093, 0.8, 0.1, 0.5)], 0.75),
  // Mirrow: dust veil, hook rend, moth flit, lampsnuffer
  'mirrow.q': P(2, [noise(600, 0.08, { gain: 0.4, lp: { freq: 1200 } }), noise(600, 0.08, { gain: 0.4, delay: 0.07, lp: { freq: 1200 } }), noise(0, 0.6, { a: 0.1, gain: 0.25, lp: { freq: 3000, to: 800 }, delay: 0.1 })], 0.65),
  'mirrow.w': P(2, [sweep(2000, 7000, 0.07, { gain: 0.6, a: 0.01, hp: { freq: 1500 } }), sweep(2000, 7000, 0.07, { gain: 0.6, a: 0.01, hp: { freq: 1500 }, delay: 0.2 }), noise(0, 0.08, { gain: 0.3, hp: { freq: 3000 }, delay: 0.24 })], 0.7),
  'mirrow.e': P(2, [noise(900, 0.04, { gain: 0.4, lp: { freq: 1500 } }), noise(900, 0.04, { gain: 0.35, delay: 0.05, lp: { freq: 1500 } }), tone('sine', 400, 0.12, { to: 2000, gain: 0.25, delay: 0.08 })], 0.65),
  'mirrow.r': P(1, [sweep(5000, 400, 0.45, { gain: 0.5, a: 0.05 }), thump(150, 45, 0.3, 0.9, 0.4), noise(0, 0.6, { a: 0.02, gain: 0.35, lp: { freq: 2500, to: 200 }, delay: 0.42 })], 0.85),
  // Gorrum: root snare, stonefall slam, overgrowth, elder rising
  'gorrum.q': P(2, [noise(1500, 0.6, { a: 0.05, gain: 0.45, lp: { freq: 1800 }, hp: { freq: 200 } }), noise(3000, 0.05, { gain: 0.4, delay: 0.1, hp: { freq: 800 } }), noise(3000, 0.05, { gain: 0.4, delay: 0.3, hp: { freq: 800 } }), tone('saw', 65, 0.6, { gain: 0.2, lp: { freq: 250 } })], 0.75),
  'gorrum.w': P(2, [thump(85, 25, 0.5, 1), noise(2000, 0.45, { gain: 0.6, lp: { freq: 2500, to: 250 } }), noise(500, 0.3, { gain: 0.35, delay: 0.15, lp: { freq: 600 } })], 0.9),
  'gorrum.e': P(2, [noise(0, 0.8, { a: 0.3, gain: 0.3, lp: { freq: 1500 }, hp: { freq: 250 } }), tone('saw', 55, 0.8, { a: 0.3, gain: 0.2, lp: { freq: 200 }, vib: { rate: 4, depth: 1 } })], 0.6),
  'gorrum.r': P(1, [voice(55, 45, 1.3, 70, 400, { a: 0.4, gain: 0.6, vib: { rate: 4, depth: 0.5 } }), noise(400, 1.2, { a: 0.4, gain: 0.35, lp: { freq: 500 } }), thump(60, 30, 0.6, 0.8, 0.9)], 0.85),
  // Wren: resonant shard, echo note, shatterward, grand chord
  'wren.q': P(2, [tone('sine', 1760, 0.3, { to: 2640, gain: 0.3 }), ring(3520, 0.25, 0.12, 0.02), noise(0, 0.05, { gain: 0.2, hp: { freq: 5000 } })], 0.65),
  'wren.w': P(2, [ring(880, 0.9, 0.35), ring(1320, 0.8, 0.2, 0.01), tone('sine', 220, 0.6, { gain: 0.2, vib: { rate: 7, depth: 0.5 } })], 0.65),
  'wren.e': P(2, [tone('sine', 1200, 0.5, { a: 0.15, to: 2400, gain: 0.25 }), ring(2400, 0.6, 0.15, 0.15), ring(3600, 0.4, 0.08, 0.2)], 0.6),
  'wren.r': P(1, [ring(587, 1.8, 0.25), ring(698, 1.8, 0.2, 0.03), ring(880, 1.8, 0.2, 0.06), ring(1175, 1.5, 0.15, 0.09), tone('sine', 147, 1.8, { a: 0.3, gain: 0.25, vib: { rate: 1.5, depth: 0.3 } })], 0.75),
  'wren.trait': P(1, [ring(1175, 0.4, 0.25), ring(1760, 0.4, 0.2, 0.08)], 0.45),
  // Item actives
  'mending-draught.use': P(1, [tone('sine', 300, 0.08, { to: 200, gain: 0.4 }), tone('sine', 300, 0.08, { to: 200, gain: 0.4, delay: 0.14 }), ring(1320, 0.4, 0.15, 0.3), ring(1760, 0.4, 0.1, 0.36)], 0.55),
  'watcher-seed.use': P(2, [thump(250, 120, 0.05, 0.5), noise(0, 0.3, { a: 0.05, gain: 0.25, lp: { freq: 2000 }, hp: { freq: 500 }, delay: 0.05 })], 0.5),
  'moonlit-lens.use': P(1, [tone('sine', 880, 0.7, { a: 0.2, to: 1320, gain: 0.25, vib: { rate: 6, depth: 0.15 } }), ring(2640, 0.5, 0.1, 0.2)], 0.5),
  'heartwood-totem.use': P(1, [ring(330, 0.3, 0.4, 0, 'triangle'), ring(330, 0.3, 0.3, 0.18, 'triangle'), tone('sine', 165, 1.0, { a: 0.2, gain: 0.25 })], 0.55),
  // Monsters and the boss
  'thornback.charge': P(2, [thump(90, 50, 0.1, 0.7), thump(90, 50, 0.1, 0.7, 0.15), thump(90, 50, 0.1, 0.7, 0.3), voice(140, 110, 0.25, 140, 800, { gain: 0.3, delay: 0.05 })], 0.65),
  'cairnback.slam': P(2, [thump(65, 25, 0.6, 1), noise(1500, 0.5, { gain: 0.6, lp: { freq: 2000, to: 200 } })], 0.85),
  'cindermaw.maul': P(2, [thump(80, 30, 0.3, 1), noise(2500, 0.2, { gain: 0.5, lp: { freq: 3000 } })], 0.85),
  'cindermaw.spit': P(2, [noise(0, 0.25, { gain: 0.5, lp: { freq: 1500, to: 4000 }, hp: { freq: 200 } }), noise(0, 0.6, { a: 0.05, gain: 0.3, hp: { freq: 3000 }, delay: 0.2 }), thump(120, 60, 0.15, 0.5)], 0.8),
  'cindermaw.quake': P(1, [thump(55, 22, 1.2, 1), noise(250, 1.4, { a: 0.1, gain: 0.6, lp: { freq: 350 } }), noise(1200, 0.4, { gain: 0.35, delay: 0.3, lp: { freq: 1500 } })], 0.95),
};

export const PATCHES = { ...CORE, ...MOMENTS, ...UI, ...BARKS, ...CUES, ...AB };
