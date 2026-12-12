// Offline loudness of the songs, stings and beds (package G7, browser only; used by sound.e2e.mjs).
// Each song or bed is played by the real engine/audio createMusic or createAmbience into an
// OfflineAudioContext. The engine's 25 ms and 100 ms timers are driven by suspending the render
// every 50 ms (OfflineAudioContext.suspend) and calling them, so the notes land as they do live.
// The bus gains (music 0.7, ambience 0.6) are applied; the master compressor is not (peaks are
// checked before it). Two channels come out: the plain signal (sample peak) and a K-weighted copy.
// Loudness follows ITU-R BS.1770-4: K-weighting (a high shelf of +4 dB near 1.7 kHz and a
// high-pass near 38 Hz, here as two WebAudio biquads), 400 ms blocks with 75% overlap, an absolute
// gate at -70 LUFS and a relative gate 10 LU under the ungated level. Mono, so no channel weights.
import { createMusic, createAmbience } from '../../engine/audio/index.js';
import { createRng } from '../../engine/core/index.js';
import { SONGS } from './songs.js';
import { BEDS } from './beds.js';
import { GAIN } from './index.js';
import { PLACES } from '../content/places.js';

const SR = 44100;
const STEP = 0.05;

function rig(seconds) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SR), SR);
  const bus = ctx.createGain();
  const merge = ctx.createChannelMerger(2);
  bus.connect(merge, 0, 0);
  const shelf = ctx.createBiquadFilter();
  shelf.type = 'highshelf'; shelf.frequency.value = 1681.97; shelf.gain.value = 4.0;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass'; hp.frequency.value = 38.13; hp.Q.value = 0.5;
  bus.connect(shelf).connect(hp).connect(merge, 0, 1);
  merge.connect(ctx.destination);
  const fns = [];
  const timer = { set: (f) => fns.push(f) - 1, clear: (i) => { fns[i] = null; } };
  const audio = { ctx, unlocked: true, state: 'running', bus: () => bus, on() {}, rng: createRng(9).stream('fx') };
  const run = async () => {
    for (let t = STEP; t < seconds - STEP; t += STEP) {
      ctx.suspend(t).then(() => { for (const f of fns) if (f) f(); ctx.resume(); });
    }
    return ctx.startRendering();
  };
  return { ctx, bus, timer, audio, run };
}

// BS.1770 gated loudness of a K-weighted mono signal, in LUFS.
export function loudness(k, sr = SR) {
  const block = Math.round(0.4 * sr), hop = Math.round(0.1 * sr);
  const ms = [];
  for (let s = 0; s + block <= k.length; s += hop) {
    let sum = 0;
    for (let i = s; i < s + block; i++) sum += k[i] * k[i];
    ms.push(sum / block);
  }
  const L = (m) => -0.691 + 10 * Math.log10(m);
  const abs = ms.filter((m) => L(m) > -70);
  if (!abs.length) return -Infinity;
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const gated = abs.filter((m) => L(m) > rel);
  return L(gated.reduce((a, b) => a + b, 0) / gated.length);
}

function result(id, buf) {
  const raw = buf.getChannelData(0), k = buf.getChannelData(1);
  let peak = 0;
  for (let i = 0; i < raw.length; i++) { const v = Math.abs(raw[i]); if (v > peak) peak = v; }
  return { id, lufs: loudness(k, buf.sampleRate), peakDb: 20 * Math.log10(peak || 1e-9) };
}

const loopSeconds = (s) => (s.steps || 16) * 60 / (s.bpm || 120) / (s.div || 4);

// A song (or a sting when `sting` is set) through createMusic. opts: { fight, seconds }.
export async function renderSong(name, opts = {}) {
  const sting = !!opts.sting;
  const s = sting ? SONGS.stings[name] : SONGS.songs[name];
  const seconds = opts.seconds || Math.min(20, loopSeconds(s) + (sting ? 2.5 : 1.5));
  const r = rig(seconds);
  r.bus.gain.value = GAIN.music;
  const data = { instruments: SONGS.instruments, songs: sting ? { quiet: { bpm: 60, steps: 4, layers: {} } } : SONGS.songs, stings: SONGS.stings };
  const music = createMusic(r.audio, data, { timer: r.timer });
  await music.ready;
  if (opts.fight) music.setLayer('fight', true, 0.01);
  if (sting) music.sting(name);
  else music.setState(name, 0);
  await music.ready; await Promise.resolve();
  const buf = await r.run();
  return result(sting ? 'sting:' + name : name + (opts.fight ? '+fight' : ''), buf);
}

// One bed at mix gain 1 (or `gain`) through createAmbience.
export async function renderBed(id, opts = {}) {
  const seconds = opts.seconds || 8;
  const r = rig(seconds);
  r.bus.gain.value = GAIN.ambience;
  const amb = createAmbience(r.audio, { [id]: BEDS[id] }, { timer: r.timer });
  await amb.ready;
  amb.setMix({ [id]: opts.gain ?? 1 }, 0.01);
  const buf = await r.run();
  return result(id, buf);
}

// The song each bed is heard with: the day theme of its side (neutral places: both day themes),
// the boss song in the Cinder Hollow, the night song for the night layer.
const SIDE = Object.fromEntries(PLACES.map((p) => [p.id, p.faction]));
export function bedRef(id) {
  if (id === 'night') return 'night';
  if (id === 'cinder-hollow') return 'boss';
  if (SIDE[id] === 'emberhold') return 'day-ember';
  if (SIDE[id] === 'veilwood') return 'day-veil';
  return 'day';
}

// Every song (with and without the fight layer), sting and bed. beds[i].under = LU under its song.
export async function measureAll() {
  const t0 = performance.now();
  const songs = [];
  for (const name of Object.keys(SONGS.songs)) {
    songs.push(await renderSong(name));
    if (Object.values(SONGS.songs[name].layers).some((l) => l.group === 'fight')) songs.push(await renderSong(name, { fight: true }));
  }
  for (const name of Object.keys(SONGS.stings)) songs.push(await renderSong(name, { sting: true }));
  const by = Object.fromEntries(songs.map((s) => [s.id, s.lufs]));
  // Neutral places: the energy mean of the two day themes.
  by.day = 10 * Math.log10((10 ** (by['day-ember'] / 10) + 10 ** (by['day-veil'] / 10)) / 2);
  const beds = [];
  for (const id of Object.keys(BEDS)) {
    const b = await renderBed(id);
    b.ref = bedRef(id);
    b.under = by[b.ref] - b.lufs;
    beds.push(b);
  }
  return { songs, beds, ms: performance.now() - t0 };
}
