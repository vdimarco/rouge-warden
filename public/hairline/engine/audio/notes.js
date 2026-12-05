// Note data: the key, the four songs and the pattern compiler. Pure. Runs in node.
// Every pitched sound of the game takes its notes from KEY, so the beds, the boss theme and the tuned effects agree.

// D dorian. The tonic is D1 (36.71 Hz). Degree 0 is D, 7 is the D above. Octave 0 starts at D1.
export const KEY = Object.freeze({
  name: 'D dorian',
  tonicMidi: 26,                       // D1
  scale: Object.freeze([0, 2, 3, 5, 7, 9, 10]),
  pitchClasses: Object.freeze([2, 4, 5, 7, 9, 11, 0]),   // D E F G A B C
});

export const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
export function degreeToMidi(deg, oct = 0) {
  const n = KEY.scale.length, o = Math.floor(deg / n), d = deg - o * n;
  return KEY.tonicMidi + 12 * (oct + o) + KEY.scale[d];
}
// Frequency of a scale degree. n(0, 2) is D3.
export const n = (deg, oct = 0) => midiToHz(degreeToMidi(deg, oct));
export const hzToMidi = (hz) => 69 + 12 * Math.log2(hz / 440);
// True when a frequency is a note of the key (within `cents`).
export function inKey(hz, cents = 2) {
  const m = hzToMidi(hz), r = Math.round(m);
  return Math.abs(m - r) * 100 <= cents && KEY.pitchClasses.includes(((r % 12) + 12) % 12);
}

// The music bank: a song may use at most this many tracks of each source.
export const MUSIC_VOICES = Object.freeze({ osc: 6, noise: 2 });
export const STEPS_PER_BEAT = 4;

// A pattern is a string of steps. '.' is a rest. A number is a scale degree (it may be negative or above 6).
// For 'noise' and 'kick' tracks: 'X' is a loud hit, 'x' a soft hit.
// A track loops over its own pattern, so tracks of different lengths drift against each other.
// Track fields: id, src ('osc' | 'noise' | 'kick'), wave, oct, len (gate, in steps), gain, attack and release (s),
// filter [type, Hz, Q], layer (the track plays from this intensity up; default 1), pat.
export const SONGS = Object.freeze({
  // Tier A, the package. A mains-like hum on the tonic and the fifth, with a slow bell over it.
  package: {
    id: 'package', title: 'Package hum', tier: 'A', bpm: 72, bars: 4,
    tracks: [
      { id: 'hum', src: 'osc', wave: 'sawtooth', oct: 1, len: 15, gain: 0.20, attack: 0.5, release: 0.6, filter: ['lowpass', 220, 0.7],
        pat: '0 . . . . . . . . . . . . . . . 0 . . . . . . . . . . . . . . . 0 . . . . . . . . . . . . . . . -1 . . . . . . . . . . . . . . .' },
      { id: 'fifth', src: 'osc', wave: 'triangle', oct: 1, len: 30, gain: 0.13, attack: 0.9, release: 0.9, filter: ['lowpass', 500, 0.7],
        pat: '4 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . 3 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .' },
      { id: 'bell', src: 'osc', wave: 'sine', oct: 3, len: 2, gain: 0.10, attack: 0.004, release: 0.5, filter: ['lowpass', 3000, 0.5],
        pat: '0 . . . . . 4 . . . . . 2 . . . . . . . 7 . . . . . 4 . . . . . . . . . 1 . . . . . . .' },
      { id: 'bell2', src: 'osc', wave: 'triangle', oct: 4, len: 1, gain: 0.035, attack: 0.004, release: 0.35, filter: ['lowpass', 2600, 0.5],
        pat: '. . . . . . . . . 4 . . . . . . . . . . . . . 2 . . . . . . . . . . . . . 0 . . . . . . . . . . . . . . . .' },
      { id: 'air', src: 'noise', len: 12, gain: 0.035, attack: 1.2, release: 1.2, filter: ['bandpass', 420, 1.2],
        pat: 'x . . . . . . . . . . . . . . . . . . . . . . . X . . . . . . . . . . . . . . .' },
    ],
  },
  // Tier B, the die floor. A clock: a steady tick, a pulse bass and a short repeating figure.
  die: {
    id: 'die', title: 'Die floor', tier: 'B', bpm: 96, bars: 2,
    tracks: [
      { id: 'bass', src: 'osc', wave: 'square', oct: 1, len: 2, gain: 0.16, attack: 0.006, release: 0.09, filter: ['lowpass', 380, 1.5],
        pat: '0 . . 0 . . 0 . . . 0 . 4 . 3 . 0 . . 0 . . 0 . . . 0 . 6 . 4 .' },
      { id: 'tick', src: 'noise', len: 1, gain: 0.045, attack: 0.001, release: 0.012, filter: ['highpass', 7000, 0.8],
        pat: 'X . x . x . x . X . x . x . x x' },
      { id: 'figure', src: 'osc', wave: 'triangle', oct: 3, len: 1, gain: 0.085, attack: 0.004, release: 0.12, filter: ['lowpass', 2400, 0.7],
        pat: '0 . 4 . 2 . 4 . 0 . 4 . 3 . 4 . 0 . 4 . 2 . 4 . 7 . 4 . 6 . 4 .' },
      { id: 'pad1', src: 'osc', wave: 'sine', oct: 2, len: 30, gain: 0.07, attack: 0.6, release: 0.8, filter: ['lowpass', 1200, 0.5],
        pat: '0 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . 6 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .' },
      { id: 'pad2', src: 'osc', wave: 'sine', oct: 2, len: 30, gain: 0.06, attack: 0.6, release: 0.8, filter: ['lowpass', 1200, 0.5],
        pat: '4 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . 3 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .' },
      { id: 'echo', src: 'osc', wave: 'sine', oct: 4, len: 1, gain: 0.03, attack: 0.003, release: 0.2, filter: ['lowpass', 3200, 0.5],
        pat: '. . . . . . . 4 . . . . . . . . . . . . . 2 . . . . . . . . . . . . . . . . . . . . . 7 . . . .' },
    ],
  },
  // Tier C, the transistor. Few notes, far apart: a low tone and glassy single notes.
  transistor: {
    id: 'transistor', title: 'Transistor', tier: 'C', bpm: 60, bars: 4,
    tracks: [
      { id: 'floor', src: 'osc', wave: 'sine', oct: 1, len: 30, gain: 0.20, attack: 1.2, release: 1.4, filter: ['lowpass', 400, 0.5],
        pat: '0 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . 0 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .' },
      { id: 'beat', src: 'osc', wave: 'sine', oct: 1, len: 28, gain: 0.07, attack: 1.6, release: 1.6, filter: ['lowpass', 400, 0.5], detune: 7,
        pat: '0 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . 4 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .' },
      { id: 'glass', src: 'osc', wave: 'sine', oct: 4, len: 1, gain: 0.075, attack: 0.003, release: 0.9, filter: ['lowpass', 5000, 0.5],
        pat: '4 . . . . . . . . . 0 . . . . . . . . . . 2 . . . . . .' },
      { id: 'glass2', src: 'osc', wave: 'sine', oct: 5, len: 1, gain: 0.03, attack: 0.003, release: 0.7, filter: ['lowpass', 6000, 0.5],
        pat: '. . . . . 1 . . . . . . . . . . . 4 . . . . . . . . . . . . . . 0 . . . .' },
      { id: 'answer', src: 'osc', wave: 'triangle', oct: 3, len: 3, gain: 0.05, attack: 0.02, release: 0.6, filter: ['lowpass', 1800, 0.5],
        pat: '. . . . . . . . . . . . . . 6 . . . . . . . . . . . . . . . . . . . . . . . . . . . 4 . . . . . . . . .' },
      { id: 'hiss', src: 'noise', len: 10, gain: 0.014, attack: 1.5, release: 1.5, filter: ['bandpass', 5200, 3],
        pat: 'x . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .' },
    ],
  },
  // Latch-up. Layer 1 plays in phase 1, layer 2 joins in phase 2 (regeneration), layer 3 in phase 3 (runaway).
  boss: {
    id: 'boss', title: 'Latch-up', tier: 'boss', bpm: 138, bars: 2,
    tracks: [
      { id: 'kick', src: 'kick', oct: 0, len: 1, gain: 0.42, attack: 0.001, release: 0.06, filter: ['lowpass', 900, 0.7],
        pat: 'X . . . X . . . X . . . X . . x X . . . X . . . X . . . X . x .' },
      { id: 'bass', src: 'osc', wave: 'sawtooth', oct: 1, len: 1, gain: 0.17, attack: 0.004, release: 0.05, filter: ['lowpass', 520, 2.5],
        pat: '0 . 0 0 . 0 2 0 0 . 0 0 . 0 3 2 0 . 0 0 . 0 2 0 5 . 4 . 3 . 2 .' },
      { id: 'stab', src: 'osc', wave: 'square', oct: 2, len: 2, gain: 0.07, attack: 0.004, release: 0.1, filter: ['lowpass', 1500, 1],
        pat: '. . . . . . 0 . . . . . . . . . . . . . . . 0 . . . . . 2 . . .' },
      { id: 'stab5', src: 'osc', wave: 'square', oct: 2, len: 2, gain: 0.05, attack: 0.004, release: 0.1, filter: ['lowpass', 1500, 1],
        pat: '. . . . . . 4 . . . . . . . . . . . . . . . 4 . . . . . 5 . . .' },
      { id: 'hat', src: 'noise', len: 1, gain: 0.05, attack: 0.001, release: 0.02, filter: ['highpass', 8000, 0.8], layer: 2,
        pat: '. . x . . . x . . . x . . . x x' },
      { id: 'snare', src: 'noise', len: 1, gain: 0.13, attack: 0.001, release: 0.07, filter: ['bandpass', 1900, 0.9], layer: 2,
        pat: '. . . . X . . . . . . . X . . .' },
      { id: 'lead', src: 'osc', wave: 'square', oct: 3, len: 1, gain: 0.06, attack: 0.003, release: 0.07, filter: ['lowpass', 3000, 1.2], layer: 3,
        pat: '7 . 4 . 2 . 4 . 7 . 4 . 3 . 4 . 7 . 4 . 2 . 4 . 9 . 7 . 5 . 4 .' },
      { id: 'alarm', src: 'osc', wave: 'triangle', oct: 4, len: 3, gain: 0.04, attack: 0.01, release: 0.12, filter: ['lowpass', 4000, 0.7], layer: 3,
        pat: '5 . . . . . . . 2 . . . . . . . 5 . . . . . . . 2 . . . . . . .' },
    ],
  },
});

// The bed of each view.
export const BED_OF_VIEW = Object.freeze({ side: 'package', plan: 'die', solid: 'transistor' });
export const BEDS = Object.freeze(['package', 'die', 'transistor']);

// compileSong(song) -> { id, bpm, stepDur, bars, loopSteps, tracks[] }. A compiled track holds typed arrays:
// freq[i] is the frequency of step i (0 for a rest; 1 for a noise hit), vel[i] its loudness (0 to 1).
export function compileSong(song) {
  const stepDur = 60 / song.bpm / STEPS_PER_BEAT;
  const tracks = song.tracks.map((t) => {
    const toks = t.pat.trim().split(/\s+/);
    const freq = new Float32Array(toks.length), vel = new Float32Array(toks.length), deg = new Int16Array(toks.length);
    let notes = 0;
    for (let i = 0; i < toks.length; i++) {
      const k = toks[i];
      deg[i] = -99;
      if (k === '.') continue;
      notes++;
      if (t.src === 'noise' || t.src === 'kick') {
        if (k !== 'X' && k !== 'x') throw new Error(`audio: track ${song.id}.${t.id}: bad hit "${k}"`);
        freq[i] = t.src === 'kick' ? n(0, t.oct) : 1; vel[i] = k === 'X' ? 1 : 0.55;
      } else {
        const d = Number(k);
        if (!Number.isInteger(d)) throw new Error(`audio: track ${song.id}.${t.id}: bad degree "${k}"`);
        deg[i] = d; freq[i] = n(d, t.oct) * Math.pow(2, (t.detune || 0) / 1200); vel[i] = 1;
      }
    }
    return {
      id: t.id, src: t.src, kind: t.src === 'noise' ? 'noise' : 'osc', wave: t.wave || 'sine', gain: t.gain, gate: t.len * stepDur, len: t.len,
      attack: t.attack, release: t.release, filter: t.filter, layer: t.layer || 1, detune: t.detune || 0,
      steps: toks.length, notes, freq, vel, deg,
    };
  });
  return { id: song.id, title: song.title, tier: song.tier, bpm: song.bpm, stepDur, bars: song.bars, loopSteps: song.bars * 4 * STEPS_PER_BEAT, tracks };
}

const cache = new Map();
export function songOf(id) {
  let c = cache.get(id);
  if (!c) { if (!SONGS[id]) throw new Error('audio: unknown song ' + id); c = compileSong(SONGS[id]); cache.set(id, c); }
  return c;
}

// The notes of one step, for tests and tools. Fills `out` (an array of records it reuses) and returns the count.
export function stepNotes(song, step, intensity, out) {
  let k = 0;
  for (let i = 0; i < song.tracks.length; i++) {
    const t = song.tracks[i], j = step % t.steps;
    if (t.freq[j] === 0 || t.layer > intensity) continue;
    const r = out[k] || (out[k] = { track: 0, freq: 0, vel: 0, time: 0, dur: 0 });
    r.track = i; r.freq = t.freq[j]; r.vel = t.vel[j]; r.time = step * song.stepDur; r.dur = t.gate;
    k++;
  }
  return k;
}
