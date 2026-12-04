// The effect table. Pure data. Runs in node. No sample files: each effect is one to four layers, and a layer is an
// oscillator or filtered noise with a pitch sweep and an envelope.
//
// Layer: { src: 'osc' | 'noise', wave, f: [Hz at start, Hz at end], t: start (s), a: attack (s), h: hold (s), d: decay (s),
//          g: peak gain, filter: [type, Hz at start, Hz at end, Q] }
//   The pitch and the filter move over a + h + d. An oscillator with no filter goes through an open low-pass.
// Effect: { layers, max: live copies, gap: least time between two starts (s), prio: 0 to 3, group, retrig, vary: random
//           detune in cents, tuned: every frequency is a note of the key, pan: the place of the event moves it }
// Tuned effects take their notes from notes.js, so they agree with the music.
import { n } from './notes.js';
import { KIND, MAX_LAYERS } from './voices.js';

const o = (wave, f0, f1, t, a, h, d, g, filter = null) => ({ src: 'osc', wave, f: [f0, f1], t, a, h, d, g, filter });
const z = (type, f0, f1, q, t, a, h, d, g) => ({ src: 'noise', wave: '', f: [1, 1], t, a, h, d, g, filter: [type, f0, f1, q] });

// The names the task asks for. A test checks that each one exists.
export const REQUIRED = Object.freeze([
  'step', 'jump', 'land', 'swing1', 'swing2', 'swing3', 'hit', 'parry', 'roll', 'hurt', 'death', 'pickup', 'port_charge',
  'tell_killer_particle', 'tell_via_void', 'tell_seu_strike', 'tell_hot_carrier', 'boss_phase',
]);

const RAW = {
  // ---- hero movement
  step: { group: 'hero', prio: 0, max: 2, gap: 0.07, vary: 90, layers: [
    z('bandpass', 1900, 900, 1.4, 0, 0.002, 0, 0.035, 0.187),
    o('triangle', 170, 110, 0, 0.002, 0, 0.04, 0.17),
  ] },
  jump: { group: 'hero', prio: 1, max: 1, gap: 0.05, retrig: true, vary: 30, layers: [
    o('triangle', 230, 540, 0, 0.004, 0.02, 0.10, 0.238),
    z('highpass', 2500, 5000, 0.7, 0, 0.004, 0, 0.07, 0.07),
  ] },
  land: { group: 'hero', prio: 1, max: 1, gap: 0.05, retrig: true, vary: 40, layers: [
    o('sine', 165, 58, 0, 0.002, 0.01, 0.10, 0.30),
    z('lowpass', 1100, 220, 0.7, 0, 0.002, 0, 0.08, 0.16),
  ] },
  roll: { group: 'hero', prio: 1, max: 1, gap: 0.1, retrig: true, vary: 30, layers: [
    z('bandpass', 380, 1700, 1.2, 0, 0.07, 0.05, 0.16, 0.32),
    o('sine', 92, 150, 0, 0.05, 0.05, 0.14, 0.192),
  ] },
  // ---- the needle: three swings, each one higher, the third long and heavy
  swing1: { group: 'hero', prio: 2, max: 1, gap: 0.03, retrig: true, vary: 40, layers: [
    z('bandpass', 1200, 4200, 2.2, 0, 0.012, 0.01, 0.075, 0.528),
    o('sine', 1500, 2600, 0, 0.01, 0, 0.06, 0.077),
  ] },
  swing2: { group: 'hero', prio: 2, max: 1, gap: 0.03, retrig: true, vary: 40, layers: [
    z('bandpass', 1600, 5400, 2.4, 0, 0.012, 0.01, 0.075, 0.48),
    o('sine', 1900, 3300, 0, 0.01, 0, 0.06, 0.07),
  ] },
  swing3: { group: 'hero', prio: 2, max: 1, gap: 0.03, retrig: true, vary: 30, layers: [
    z('bandpass', 700, 5200, 1.8, 0, 0.03, 0.03, 0.13, 0.42),
    o('sine', 320, 140, 0, 0.01, 0.03, 0.12, 0.196),
    o('sine', 1200, 3600, 0.01, 0.02, 0.02, 0.10, 0.056),
  ] },
  // ---- combat
  hit: { group: 'combat', prio: 2, max: 2, gap: 0.03, vary: 120, layers: [
    z('lowpass', 5200, 800, 0.8, 0, 0.001, 0.005, 0.06, 0.30),
    o('sine', 190, 62, 0, 0.001, 0.01, 0.08, 0.34),
    o('square', 880, 440, 0, 0.001, 0, 0.02, 0.07, ['lowpass', 2600, 1200, 0.7]),
  ] },
  kill: { group: 'combat', prio: 2, max: 2, gap: 0.05, tuned: true, layers: [
    z('lowpass', 7000, 500, 0.8, 0, 0.001, 0.02, 0.2, 0.221),
    o('triangle', n(4, 3), n(0, 2), 0, 0.002, 0.02, 0.22, 0.17),
    o('sine', n(0, 2), n(0, 1), 0, 0.002, 0.03, 0.2, 0.221),
  ] },
  parry: { group: 'combat', prio: 3, max: 2, gap: 0.04, retrig: true, tuned: true, layers: [
    o('sine', n(0, 5), n(0, 5), 0, 0.001, 0.02, 0.36, 0.20),
    o('sine', n(4, 5), n(4, 5), 0, 0.001, 0.01, 0.30, 0.13),
    z('highpass', 6000, 9000, 0.8, 0, 0.001, 0, 0.03, 0.14),
  ] },
  block: { group: 'combat', prio: 2, max: 2, gap: 0.05, vary: 40, layers: [
    o('square', 300, 240, 0, 0.001, 0.01, 0.07, 0.208, ['lowpass', 1400, 600, 1]),
    z('bandpass', 900, 600, 1.5, 0, 0.001, 0, 0.06, 0.256),
  ] },
  hurt: { group: 'combat', prio: 3, max: 1, gap: 0.08, retrig: true, layers: [
    o('sawtooth', 330, 105, 0, 0.002, 0.03, 0.17, 0.22, ['lowpass', 2200, 700, 1]),
    z('lowpass', 3500, 600, 0.8, 0, 0.001, 0.01, 0.10, 0.22),
    o('sine', 120, 50, 0, 0.002, 0.02, 0.12, 0.26),
  ] },
  death: { group: 'combat', prio: 3, max: 1, gap: 0.5, retrig: true, tuned: true, layers: [
    o('sine', n(4, 3), n(0, 0), 0, 0.005, 0.1, 0.9, 0.30),
    o('square', n(0, 3), n(0, 0), 0.02, 0.005, 0.1, 0.8, 0.10, ['lowpass', 1800, 150, 1]),
    z('lowpass', 3200, 120, 0.8, 0, 0.004, 0.08, 0.75, 0.22),
    o('sine', n(2, 4), n(2, 2), 0.05, 0.004, 0.05, 0.5, 0.08),
  ] },
  flask: { group: 'hero', prio: 1, max: 1, gap: 0.2, tuned: true, layers: [
    o('sine', n(0, 3), n(4, 3), 0, 0.01, 0.03, 0.09, 0.224),
    o('sine', n(2, 3), n(7, 3), 0.11, 0.01, 0.03, 0.09, 0.224),
    o('sine', n(4, 3), n(9, 3), 0.22, 0.01, 0.04, 0.16, 0.256),
  ] },
  zap: { group: 'combat', prio: 2, max: 2, gap: 0.04, vary: 60, layers: [
    z('highpass', 2500, 7000, 0.8, 0, 0.001, 0.01, 0.08, 0.24),
    o('sawtooth', 2400, 300, 0, 0.001, 0.005, 0.07, 0.11, ['lowpass', 6000, 1500, 0.7]),
    o('sine', 140, 60, 0, 0.001, 0.01, 0.09, 0.22),
  ] },
  // ---- world
  pickup: { group: 'world', prio: 1, max: 2, gap: 0.04, tuned: true, layers: [
    o('triangle', n(0, 4), n(0, 4), 0, 0.002, 0.03, 0.07, 0.255),
    o('triangle', n(4, 4), n(4, 4), 0.07, 0.002, 0.03, 0.14, 0.255),
  ] },
  pickup_cell: { group: 'world', prio: 2, max: 2, gap: 0.04, tuned: true, layers: [
    o('triangle', n(0, 4), n(0, 4), 0, 0.002, 0.03, 0.07, 0.21),
    o('triangle', n(4, 4), n(4, 4), 0.07, 0.002, 0.03, 0.07, 0.21),
    o('triangle', n(7, 4), n(7, 4), 0.14, 0.002, 0.04, 0.26, 0.224),
    o('sine', n(11, 4), n(11, 4), 0.14, 0.002, 0.02, 0.3, 0.084),
  ] },
  ability: { group: 'world', prio: 3, max: 1, gap: 0.3, tuned: true, layers: [
    o('triangle', n(0, 3), n(0, 3), 0, 0.004, 0.08, 0.2, 0.208),
    o('triangle', n(4, 3), n(4, 3), 0.11, 0.004, 0.08, 0.2, 0.208),
    o('triangle', n(7, 3), n(7, 3), 0.22, 0.004, 0.08, 0.2, 0.208),
    o('sine', n(9, 3), n(9, 3), 0.33, 0.004, 0.2, 0.6, 0.234),
  ] },
  deny: { group: 'world', prio: 1, max: 1, gap: 0.15, tuned: true, layers: [
    o('square', n(2, 2), n(2, 2), 0, 0.003, 0.05, 0.03, 0.17, ['lowpass', 900, 900, 1]),
    o('square', n(0, 2), n(0, 2), 0.1, 0.003, 0.08, 0.05, 0.187, ['lowpass', 900, 900, 1]),
  ] },
  // The print port charges for about a second, then the descent starts. It ends on the fifth.
  port_charge: { group: 'world', prio: 3, max: 1, gap: 0.5, tuned: true, layers: [
    o('sawtooth', n(0, 1), n(0, 3), 0, 0.2, 0.55, 0.2, 0.15, ['lowpass', 350, 3200, 2]),
    o('sine', n(0, 2) * 1.006, n(0, 4) * 1.006, 0, 0.3, 0.45, 0.2, 0.13),
    z('highpass', 1500, 7000, 0.8, 0.1, 0.6, 0.1, 0.15, 0.09),
    o('sine', n(4, 4), n(4, 4), 0.86, 0.003, 0.04, 0.4, 0.17),
  ] },
  // The dive (audio/engine.js dive). The slam: a deep drop, a burst of noise and a low square click. The chord when
  // the name card comes: open fifths on D with the ninth, one long ring.
  dive_slam: { group: 'world', prio: 3, max: 1, gap: 0.3, layers: [
    o('sine', 140, 34, 0, 0.001, 0.03, 0.5, 0.4),
    z('lowpass', 4200, 180, 0.8, 0, 0.001, 0.01, 0.35, 0.5),
    o('square', 220, 55, 0, 0.001, 0, 0.12, 0.12, ['lowpass', 1800, 400, 0.8]),
  ] },
  dive_chord: { group: 'world', prio: 3, max: 1, gap: 0.5, tuned: true, layers: [
    o('triangle', n(0, 2), n(0, 2), 0, 0.02, 0.2, 1.2, 0.2),
    o('triangle', n(7, 2), n(7, 2), 0, 0.02, 0.2, 1.2, 0.17),
    o('sine', n(2, 4), n(2, 4), 0.04, 0.02, 0.15, 1.2, 0.13),
    o('sine', n(7, 4), n(7, 4), 0.08, 0.02, 0.1, 1.2, 0.1),
  ] },
  scale_tick: { group: 'world', prio: 2, max: 3, gap: 0.02, tuned: true, layers: [
    o('triangle', n(0, 4), n(0, 4), 0, 0.002, 0.02, 0.22, 0.24),
    z('highpass', 5000, 5000, 0.8, 0, 0.001, 0, 0.012, 0.144),
  ] },
  // ---- menus
  ui_move: { group: 'world', prio: 0, max: 2, gap: 0.03, tuned: true, layers: [
    o('triangle', n(4, 4), n(4, 4), 0, 0.002, 0.01, 0.05, 0.17),
  ] },
  ui_ok: { group: 'world', prio: 1, max: 1, gap: 0.05, retrig: true, tuned: true, layers: [
    o('triangle', n(4, 4), n(4, 4), 0, 0.002, 0.03, 0.05, 0.17),
    o('triangle', n(7, 4), n(7, 4), 0.06, 0.002, 0.04, 0.14, 0.19),
  ] },
  // ---- enemy tells. Each is as long as its wind-up (game/enemies.js) and is easy to tell from the others.
  // Killer particle, 24 frames, the line locks on frame 18: two rising blips, then a hard lock click at 0.3 s.
  tell_killer_particle: { group: 'enemy', prio: 2, max: 2, gap: 0.08, tuned: true, pan: true, layers: [
    o('square', n(0, 3), n(4, 3), 0, 0.004, 0.05, 0.05, 0.132, ['lowpass', 2200, 2800, 1]),
    o('square', n(4, 3), n(7, 3), 0.15, 0.004, 0.05, 0.05, 0.144, ['lowpass', 2400, 3200, 1]),
    o('square', n(7, 3), n(7, 3), 0.3, 0.001, 0.05, 0.05, 0.168, ['lowpass', 3600, 3600, 1]),
    z('highpass', 4000, 4000, 0.8, 0.3, 0.001, 0, 0.03, 0.168),
  ] },
  // Via void, 30 frames: a hollow tone that sinks while a rumble grows. A pit opens.
  tell_via_void: { group: 'enemy', prio: 2, max: 2, gap: 0.08, tuned: true, pan: true, layers: [
    o('sine', n(4, 2), n(0, 1), 0, 0.03, 0.2, 0.27, 0.26),
    o('triangle', n(4, 3), n(0, 2), 0, 0.03, 0.2, 0.27, 0.07),
    z('lowpass', 150, 700, 1.5, 0.05, 0.35, 0.05, 0.1, 0.20),
  ] },
  // SEU strike, 36 frames: counter clicks that come faster, under a thin rising tone. A particle is on its way.
  tell_seu_strike: { group: 'enemy', prio: 2, max: 2, gap: 0.08, tuned: true, pan: true, layers: [
    o('sine', n(4, 4), n(7, 5), 0, 0.3, 0.2, 0.1, 0.102),
    z('highpass', 5000, 5000, 0.8, 0, 0.001, 0, 0.02, 0.24),
    z('highpass', 5500, 5500, 0.8, 0.24, 0.001, 0, 0.02, 0.252),
    z('highpass', 6000, 6000, 0.8, 0.42, 0.001, 0, 0.02, 0.264),
  ] },
  // Hot carrier, 18 frames: a short zip up, with a crackle.
  tell_hot_carrier: { group: 'enemy', prio: 2, max: 2, gap: 0.08, tuned: true, pan: true, layers: [
    o('sawtooth', n(0, 3), n(0, 6), 0, 0.02, 0.18, 0.1, 0.192, ['lowpass', 1500, 6000, 3]),
    z('bandpass', 3000, 6500, 4, 0, 0.05, 0.15, 0.1, 0.176),
  ] },
  // ---- boss
  // Latch-up winds up: a low tone with the tritone of the key (F and B) over it.
  tell_latchup: { group: 'boss', prio: 3, max: 1, gap: 0.1, retrig: true, tuned: true, layers: [
    o('sawtooth', n(2, 1), n(2, 1), 0, 0.03, 0.35, 0.2, 0.15, ['lowpass', 500, 1600, 2]),
    o('sawtooth', n(5, 1), n(5, 1), 0, 0.03, 0.35, 0.2, 0.12, ['lowpass', 500, 1600, 2]),
    o('sine', n(0, 0), n(0, 0), 0, 0.03, 0.35, 0.2, 0.24),
  ] },
  // The loop gain reaches 1: the current runs away.
  latch: { group: 'boss', prio: 3, max: 1, gap: 0.3, retrig: true, tuned: true, layers: [
    o('sawtooth', n(0, 1), n(0, 3), 0, 0.5, 0.15, 0.25, 0.16, ['lowpass', 300, 5000, 4]),
    o('square', n(0, 2) * 1.01, n(0, 4) * 1.01, 0, 0.5, 0.15, 0.25, 0.07, ['lowpass', 800, 4000, 1]),
    z('bandpass', 400, 5000, 1, 0, 0.55, 0.1, 0.3, 0.16),
    o('sine', n(0, 1), n(0, 0), 0.6, 0.005, 0.1, 0.4, 0.30),
  ] },
  // The supply is cycled: the tone falls to nothing, then a relay click.
  powercycle: { group: 'boss', prio: 3, max: 1, gap: 0.3, retrig: true, tuned: true, layers: [
    o('sine', n(0, 5), n(0, 0), 0, 0.005, 0.02, 0.5, 0.22),
    o('sawtooth', n(0, 3), n(0, 0), 0, 0.005, 0.02, 0.45, 0.10, ['lowpass', 3000, 100, 1]),
    z('highpass', 3000, 3000, 0.8, 0.5, 0.001, 0, 0.03, 0.18),
    o('sine', n(0, 2), n(0, 1), 0.5, 0.001, 0.01, 0.12, 0.26),
  ] },
  // A new boss phase: a drop on the tonic, an open fifth and a crash.
  boss_phase: { group: 'boss', prio: 3, max: 1, gap: 0.5, retrig: true, tuned: true, layers: [
    o('sine', n(0, 2), n(0, 0), 0, 0.004, 0.15, 1.0, 0.324),
    o('sawtooth', n(0, 2), n(0, 2), 0, 0.01, 0.25, 0.8, 0.099, ['lowpass', 3200, 220, 1.5]),
    o('sawtooth', n(4, 2), n(4, 2), 0, 0.01, 0.25, 0.8, 0.081, ['lowpass', 3200, 220, 1.5]),
    z('lowpass', 9000, 350, 0.7, 0, 0.002, 0.1, 0.9, 0.198),
  ] },
};

export const SFX_NAMES = Object.freeze(Object.keys(RAW));
export const GROUPS = Object.freeze(['hero', 'combat', 'world', 'enemy', 'boss']);

// Compile: ids, the length of each effect and the kinds of its layers (for the voice pool).
function compile(name, id, e) {
  if (e.layers.length < 1 || e.layers.length > MAX_LAYERS) throw new Error('audio: ' + name + ' has a bad layer count');
  const kinds = new Int8Array(MAX_LAYERS);
  let dur = 0;
  const layers = e.layers.map((l, i) => {
    kinds[i] = KIND[l.src];
    const len = l.a + l.h + l.d;
    if (l.t + len > dur) dur = l.t + len;
    return Object.freeze({ ...l, len, kind: KIND[l.src] });
  });
  return Object.freeze({
    name, id, group: e.group, prio: e.prio, max: e.max, gap: e.gap, retrig: !!e.retrig, vary: e.vary || 0, tuned: !!e.tuned, pan: !!e.pan,
    layers: Object.freeze(layers), n: layers.length, kinds, dur,
    peak: layers.reduce((s, l) => s + l.g, 0),
  });
}
export const SFX = Object.freeze(Object.fromEntries(SFX_NAMES.map((name, id) => [name, compile(name, id, RAW[name])])));
export const SFX_LIST = Object.freeze(SFX_NAMES.map((k) => SFX[k]));
