// Hollow Crown music (package G7): { instruments, songs, stings } for engine/audio createMusic.
// BIBLE 15: Emberhold day is plucked strings, hand drum, a warm low brass drone and a major folk tune;
// Veilwood day is a wooden flute and chimes over a soft pad in D Dorian; night slows and thins out
// under a glass-harmonica pad; the fight layer (drum pulse and bass ostinato, group 'fight', off at
// start) fades in with setLayer('fight', true); the boss is a low horn and a slow heavy drum;
// victory is the full theme with a bright final chord; defeat is the theme in minor, slow, one instrument.
// Steps are 16th notes (div 4); a song of 64 steps is 4 bars of 4/4. All tunes are original.

// ---- notation ----
const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
// 'd5' -> 74, 'f#4' -> 66, 'bb3' -> 58 (C4 = 60).
export function midi(name) {
  const m = /^([a-g])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error('songs: bad note ' + name);
  return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
// 'd5:2 e5:2 r:4 a5:4!' -> [[step, midi, len, vel]]; r is a rest, ! an accent. `start` offsets the steps.
export function mel(text, { start = 0, vel = 0.8, shift = 0 } = {}) {
  const out = [];
  let s = start;
  for (const tok of text.trim().split(/\s+/)) {
    const [n, l] = tok.replace('!', '').split(':');
    const len = Number(l || 1);
    if (n !== 'r') out.push([s, midi(n) + shift, len, tok.endsWith('!') ? 1 : vel]);
    s += len;
  }
  return out;
}
// Chords: one list of note names per block of `len` steps.
const chords = (list, len, vel = 0.7, start = 0) => list.flatMap((c, i) => c.map((n) => [start + i * len, midi(n), len, vel]));
// Arpeggio: `pattern` indexes into each chord, one note every `every` steps across a bar of `bar` steps.
const arp = (list, pattern, every, bar = 16, vel = 0.6) => list.flatMap((c, i) => {
  const out = [];
  for (let k = 0; k * every < bar; k++) out.push([i * bar + k * every, midi(c[pattern[k % pattern.length]]), every, k % 4 === 0 ? vel + 0.15 : vel]);
  return out;
});
// Bass ostinato: per bar a root, offsets in semitones, one note every `every` steps.
const ostinato = (roots, offsets, every, bar = 16, vel = 0.8) => roots.flatMap((r, i) => offsets.map((o, k) => [i * bar + k * every, midi(r) + o, every, k === 0 ? 1 : vel]));
const rep = (s, n) => s.repeat(n);
// Minor version: lower the third and the sixth and seventh of D (f# -> f, b -> bb, c# -> c).
const toMinor = (notes) => notes.map(([s, m, l, v]) => [s, [66, 78, 71, 83, 61, 73].includes(m) ? m - 1 : m, l, v]);

// ---- instruments (synth patches; the base freq sets the note the buffer plays unshifted) ----
const instruments = {
  pluck: { wave: 'saw', freq: 220, gain: 0.5, env: { a: 0.002, d: 0.6, r: 0.05 }, lp: { freq: 3200, to: 300, q: 1.5 } },
  harp: { wave: 'triangle', freq: 220, gain: 0.5, env: { a: 0.002, d: 0.9, r: 0.05 }, lp: { freq: 2500 } },
  handdrum: { freq: 180, gain: 0.8, layers: [
    { wave: 'sine', freq: 180, env: { d: 0.18, r: 0.02 }, slide: { to: 80, time: 0.15 } },
    { wave: 'noise', freq: 3000, gain: 0.3, env: { d: 0.02, r: 0.01 }, lp: { freq: 3000 } },
  ] },
  kick: { wave: 'sine', freq: 110, gain: 1, env: { d: 0.3, r: 0.03 }, slide: { to: 42, time: 0.2 } },
  boom: { freq: 75, gain: 1, layers: [
    { wave: 'sine', freq: 75, env: { d: 0.8, r: 0.1 }, slide: { to: 30, time: 0.7 } },
    { wave: 'noise', freq: 400, gain: 0.35, env: { d: 0.3, r: 0.05 }, lp: { freq: 300 } },
  ] },
  shaker: { wave: 'noise', freq: 440, gain: 0.3, env: { a: 0.005, d: 0.05, r: 0.02 }, hp: { freq: 5000 } },
  brass: { wave: 'saw', freq: 110, gain: 0.35, env: { a: 0.35, d: 0.3, s: 0.8, r: 0.8 }, lp: { freq: 700, q: 1 }, vibrato: { rate: 4.5, depth: 0.08 } },
  bass: { wave: 'square', freq: 55, gain: 0.45, env: { a: 0.005, d: 0.2, s: 0.5, r: 0.08 }, lp: { freq: 420, q: 2 } },
  // Sustained instruments keep a top-level wave: the engine holds long notes live only for those.
  flute: { wave: 'triangle', freq: 440, gain: 0.5, env: { a: 0.06, d: 0.15, s: 0.75, r: 0.15 }, vibrato: { rate: 5, depth: 0.18 }, layers: [
    { wave: 'noise', freq: 440, gain: 0.1, env: { a: 0.04, d: 0.1, s: 0.5, r: 0.1 }, hp: { freq: 2500 }, lp: { freq: 6000 } },
  ] },
  chime: { freq: 880, gain: 0.45, layers: [
    { wave: 'sine', freq: 880, env: { d: 1.6, r: 0.8 } },
    { wave: 'sine', freq: 2429, gain: 0.2, env: { d: 0.6, r: 0.3 } },
  ] },
  pad: { wave: 'saw', freq: 220, gain: 0.2, env: { a: 0.7, d: 0.4, s: 0.7, r: 1.2 }, lp: { freq: 1100 }, layers: [
    { wave: 'saw', freq: 221.3, env: { a: 0.7, d: 0.4, s: 0.7, r: 1.2 }, lp: { freq: 1100 } },
  ] },
  glass: { wave: 'sine', freq: 440, gain: 0.35, env: { a: 0.35, d: 0.3, s: 0.8, r: 1.0 }, vibrato: { rate: 4.5, depth: 0.07 }, layers: [
    { wave: 'sine', freq: 880, gain: 0.2, env: { a: 0.4, d: 0.3, s: 0.6, r: 0.8 } },
  ] },
  horn: { wave: 'saw', freq: 110, gain: 0.4, env: { a: 0.2, d: 0.3, s: 0.8, r: 0.6 }, lp: { freq: 450, q: 1.5 }, vibrato: { rate: 4, depth: 0.1 } },
  bell: { freq: 440, gain: 0.45, layers: [
    { wave: 'triangle', freq: 440, env: { d: 2.0, r: 0.6 } },
    { wave: 'sine', freq: 1320, gain: 0.15, env: { d: 1.2, r: 0.4 } },
  ] },
};

// ---- themes ----
const EMBER_TUNE = [
  'd5:2 e5:2 f#5:4 a5:2 f#5:2 e5:4',
  'd5:2 e5:2 f#5:2 g5:2 a5:4 b5:2 a5:2',
  'g5:2 f#5:2 e5:2 d5:2 e5:4 f#5:2 e5:2',
  'd5:4 b4:2 a4:2 d5:8!',
].join(' ');
const EMBER_CHORDS = [['d3', 'a3', 'f#4'], ['g3', 'd4', 'b4'], ['a3', 'e4', 'c#5'], ['d3', 'a3', 'f#4']];
const VEIL_TUNE = [
  'a4:4 c5:2 d5:6 e5:2 d5:2',
  'c5:2 a4:2 g4:4 a4:8',
  'f4:2 g4:2 a4:2 c5:2 d5:4 f5:2 e5:2',
  'd5:6 c5:2 a4:8!',
].join(' ');
const VEIL_PAD = [['d4', 'f4', 'a4'], ['g3', 'b3', 'd4'], ['f3', 'a3', 'c4'], ['d4', 'f4', 'a4']];
const FIGHT_BASS = [0, 0, 12, 0, 7, 0, 12, 7];

const emberDay = {
  bpm: 104, steps: 64, gain: 0.9,
  layers: {
    tune: { inst: 'pluck', gain: 0.8, notes: mel(EMBER_TUNE) },
    strum: { inst: 'harp', gain: 0.45, notes: arp(EMBER_CHORDS, [0, 1, 2, 1], 2) },
    drumLow: { inst: 'handdrum', gain: 0.6, hits: rep('x.....x.x.....x.', 4), note: 54 },
    drumHigh: { inst: 'handdrum', gain: 0.4, hits: rep('...x.......x..x.', 4), note: 61 },
    drone: { inst: 'brass', gain: 0.5, notes: [[0, midi('d3'), 30, 0.7], [32, midi('d3'), 30, 0.7], [0, midi('a2'), 62, 0.5]] },
    pulse: { inst: 'kick', gain: 0.42, group: 'fight', off: true, hits: rep('X...x...X...x...', 4), note: 45 },
    shake: { inst: 'shaker', gain: 0.4, group: 'fight', off: true, hits: rep('..x...x...x...xx', 4), note: 69 },
    ostinato: { inst: 'bass', gain: 0.42, group: 'fight', off: true, notes: ostinato(['d2', 'g2', 'a2', 'd2'], FIGHT_BASS, 2) },
  },
};

const veilDay = {
  bpm: 84, steps: 64, gain: 0.9,
  layers: {
    tune: { inst: 'flute', gain: 0.7, notes: mel(VEIL_TUNE) },
    pad: { inst: 'pad', gain: 0.55, notes: chords(VEIL_PAD, 16, 0.6) },
    chimes: { inst: 'chime', gain: 0.35, notes: [[6, midi('d6'), 4, 0.6], [22, midi('a5'), 4, 0.5], [30, midi('e6'), 2, 0.4], [38, midi('e6'), 4, 0.6], [54, midi('c6'), 4, 0.5]] },
    drum: { inst: 'handdrum', gain: 0.4, hits: rep('x.......x.....x.', 4), note: 52 },
    pulse: { inst: 'kick', gain: 0.42, group: 'fight', off: true, hits: rep('X...x...X...x...', 4), note: 45 },
    shake: { inst: 'shaker', gain: 0.4, group: 'fight', off: true, hits: rep('..x...x...x...x.', 4), note: 69 },
    ostinato: { inst: 'bass', gain: 0.42, group: 'fight', off: true, notes: ostinato(['d2', 'g2', 'f2', 'd2'], [0, 0, 12, 0, 7, 0, 10, 7], 2) },
  },
};

const night = {
  bpm: 64, steps: 64, gain: 0.9,
  layers: {
    glass: { inst: 'glass', gain: 0.6, notes: chords([['d4', 'f4', 'a4'], ['bb3', 'd4', 'f4'], ['g3', 'bb3', 'd4'], ['a3', 'c#4', 'e4']], 16, 0.6) },
    motif: { inst: 'harp', gain: 0.5, notes: [
      ...mel('a4:6 d5:4 f5:6', { vel: 0.6 }), ...mel('bb4:8 d5:8', { start: 16, vel: 0.5 }),
      ...mel('g4:6 bb4:4 d5:6', { start: 32, vel: 0.6 }), ...mel('c#5:8 a4:8', { start: 48, vel: 0.5 }),
    ] },
    low: { inst: 'bass', gain: 0.25, notes: [[0, midi('d2'), 14, 0.6], [16, midi('bb1'), 14, 0.6], [32, midi('g1'), 14, 0.6], [48, midi('a1'), 14, 0.6]] },
    pulse: { inst: 'kick', gain: 0.42, group: 'fight', off: true, hits: rep('X.......x.......', 4), note: 45 },
    shake: { inst: 'shaker', gain: 0.4, group: 'fight', off: true, hits: rep('....x.......x.x.', 4), note: 69 },
    ostinato: { inst: 'bass', gain: 0.4, group: 'fight', off: true, notes: ostinato(['d2', 'bb1', 'g1', 'a1'], [0, 12, 7, 12], 4) },
  },
};

const boss = {
  bpm: 70, steps: 64, gain: 0.6,
  layers: {
    horn: { inst: 'horn', gain: 0.7, notes: mel('d3:12 eb3:4 d3:8 c3:8 d3:12 f3:4 eb3:8 d3:8', { vel: 0.8 }) },
    hornLow: { inst: 'horn', gain: 0.45, notes: mel('d2:16 d2:16 d2:16 d2:16', { vel: 0.7 }) },
    drum: { inst: 'boom', gain: 0.8, hits: rep('X.......x.x.....', 4), note: 38 },
    pulse: { inst: 'kick', gain: 0.42, group: 'fight', off: true, hits: rep('x.x.x.x.x.x.x.x.', 4), note: 45 },
    shake: { inst: 'shaker', gain: 0.4, group: 'fight', off: true, hits: rep('..x...x...x...x.', 4), note: 69 },
    ostinato: { inst: 'bass', gain: 0.4, group: 'fight', off: true, notes: ostinato(['d2', 'd2', 'eb2', 'd2'], [0, 0, 1, 0, 0, 0, 1, 3], 2) },
  },
};

const menu = {
  bpm: 92, steps: 64, gain: 1.5,
  layers: {
    tune: { inst: 'harp', gain: 0.6, notes: mel(EMBER_TUNE, { vel: 0.7 }) },
    pad: { inst: 'pad', gain: 0.5, notes: chords([['d4', 'f#4', 'a4'], ['d4', 'g4', 'b4'], ['c#4', 'e4', 'a4'], ['d4', 'f#4', 'a4']], 16, 0.55) },
    shake: { inst: 'shaker', gain: 0.25, hits: rep('..x...x...x...x.', 4), note: 69 },
  },
};

const finalChord = (notes, at, len) => notes.map((n) => [at, midi(n), len, 0.8]);
const victoryEmber = {
  bpm: 112, steps: 80, gain: 0.85,
  layers: {
    tune: { inst: 'pluck', gain: 0.8, notes: mel(EMBER_TUNE) },
    strum: { inst: 'harp', gain: 0.45, notes: arp(EMBER_CHORDS, [0, 1, 2, 1], 2) },
    drumLow: { inst: 'handdrum', gain: 0.6, hits: rep('x.....x.x.....x.', 4) + 'X...............', note: 54 },
    drumHigh: { inst: 'handdrum', gain: 0.4, hits: rep('...x.......x..x.', 4), note: 61 },
    drone: { inst: 'brass', gain: 0.5, notes: [[0, midi('d3'), 30, 0.7], [32, midi('d3'), 30, 0.7], [64, midi('d3'), 14, 0.8]] },
    chord: { inst: 'bell', gain: 0.5, notes: finalChord(['d4', 'f#4', 'a4', 'd5', 'f#5'], 64, 16) },
  },
};
const victoryVeil = {
  bpm: 92, steps: 80, gain: 0.85,
  layers: {
    tune: { inst: 'flute', gain: 0.7, notes: mel(VEIL_TUNE) },
    pad: { inst: 'pad', gain: 0.55, notes: [...chords(VEIL_PAD, 16, 0.6), ...finalChord(['d4', 'f#4', 'a4'], 64, 14)] },
    chimes: { inst: 'chime', gain: 0.35, notes: [[6, midi('d6'), 4, 0.6], [22, midi('a5'), 4, 0.5], [38, midi('e6'), 4, 0.6], [54, midi('c6'), 4, 0.5]] },
    drum: { inst: 'handdrum', gain: 0.4, hits: rep('x.......x.....x.', 4) + 'X...............', note: 52 },
    chord: { inst: 'bell', gain: 0.5, notes: finalChord(['d4', 'f#4', 'a4', 'd5', 'f#5'], 64, 16) },
  },
};
const defeat = {
  bpm: 60, steps: 64, gain: 1.4,
  layers: { tune: { inst: 'pluck', gain: 0.8, notes: toMinor(mel(EMBER_TUNE, { vel: 0.7 })) } },
};

// ---- stings (play once over the current song) ----
const sting = (bpm, steps, layers, gain = 0.8) => ({ bpm, steps, gain, layers });
const stings = {
  kill: sting(120, 12, { a: { inst: 'harp', notes: mel('d5:2 f#5:2 a5:6', { vel: 0.8 }) } }),
  fallen: sting(90, 16, { a: { inst: 'pluck', notes: mel('d4:4 a3:4 d3:8', { vel: 0.7 }) } }),
  nightfall: sting(80, 16, { a: { inst: 'glass', notes: mel('a5:3 f5:3 d5:3 a4:7', { vel: 0.6 }) } }),
  daybreak: sting(110, 14, { a: { inst: 'harp', notes: mel('d4:2 f#4:2 a4:2 d5:8', { vel: 0.7 }) } }),
  tower: sting(90, 12, { a: { inst: 'kick', hits: 'X...........', note: 45 }, b: { inst: 'brass', notes: [[0, midi('d3'), 8, 0.8], [0, midi('a3'), 8, 0.6]] } }),
  'boss-down': sting(96, 16, { a: { inst: 'bell', notes: finalChord(['d4', 'f#4', 'a4', 'd5'], 0, 16) }, b: { inst: 'kick', hits: 'X...............', note: 45 } }, 0.45),
};

export const SONGS = {
  instruments,
  songs: { menu, 'day-ember': emberDay, 'day-veil': veilDay, night, boss, 'victory-ember': victoryEmber, 'victory-veil': victoryVeil, defeat },
  stings,
};
