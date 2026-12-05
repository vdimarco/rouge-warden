// audio/music.js: step tracker with a seeded phrase generator and vertical layers. Lane N.
//
// Sound (G18): saw bass through a swept low-pass, square arp, FM pad, kick, snare and noise hat,
// 100 to 120 BPM in a minor mode, 16 steps per bar, 4 bars per phrase.
// Layers: explore = pad + bass + a sparse arp and a quiet hat; combat adds kick, snare, busy hat
// and the full arp; lowhp thins the mix with a high-pass and plays a heartbeat kick; boss plays
// the song's fixed patterns. A state change starts at the next bar line and fades over one bar.
//
// Every instrument is a set of nodes that live for the life of the music object. A note is a few
// AudioParam events on those nodes, so scheduling makes no nodes and no garbage.
//
// Timing is the two-clock scheduler: scheduler.worker.js posts a tick every 25 ms and pump()
// schedules every step that starts before currentTime + 0.1 s on the audio clock.

import { AUDIO } from '../config.js';
import { MUSIC_STATES } from '../contracts.js';

const MIX_GAIN = 0.55;            // headroom: the music must sit under the limiter, not ride it
const TRACKS = Object.freeze(['pad', 'bass', 'arp', 'kick', 'snare', 'hat']);

const DEFAULT_PATCHES = Object.freeze({
  bass:  { wave: 'sawtooth', octave: 0, cutoffLo: 170, cutoffHi: 1500, envAmount: 2.6, q: 7, decay: 0.16, gain: 0.42 },
  arp:   { wave: 'square', octave: 2, cutoff: 2600, decay: 0.09, detune: 7, gain: 0.17 },
  pad:   { octave: 1, ratio: 2, index: 1.3, cutoff: 1800, gain: 0.11 },
  kick:  { f0: 150, f1: 45, drop: 0.12, decay: 0.05, gain: 0.7 },
  snare: { freq: 1800, tone: 180, decay: 0.035, gain: 0.3 },
  hat:   { hp: 7000, decay: 0.012, gain: 0.14 },
});

const DEFAULT_LAYERS = Object.freeze({
  explore: { pad: 1, bass: 0.75, arp: 0.4, kick: 0, snare: 0, hat: 0.3, sweep: 0.35 },
  combat:  { pad: 0.7, bass: 1, arp: 1, kick: 1, snare: 1, hat: 1, sweep: 1 },
  lowhp:   { pad: 0.8, bass: 0.55, arp: 0.3, kick: 0.9, snare: 0, hat: 0.25, sweep: 0.25, highpass: 420 },
  boss:    { pad: 0.6, bass: 1, arp: 1, kick: 1, snare: 1, hat: 1, sweep: 1 },
  silent:  { pad: 0, bass: 0, arp: 0, kick: 0, snare: 0, hat: 0, sweep: 0 },
});

const DEFAULT_DRUMS = Object.freeze({
  kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.',
  hatBusy: 'x.xxx.xxx.xxx.xx', heartbeat: 'x..x............', kickBoss: 'x..x..x.x..x..x.',
});

const DEFAULT_RHYTHMS = Object.freeze({
  bass: ['x..x..x.x..x..x.', 'x.x...x.x.x...x.', 'x...x.x...x.x.x.'],
  sparse: ['x.....x...x.....', '..x.....x.....x.', 'x...x.......x...'],
});

// [note value, length in steps]. Note values are scale steps above the song root, two octaves up.
const DEFAULT_STINGERS = Object.freeze({
  item:   [[0, 1], [2, 1], [4, 1], [7, 3]],
  secret: [[4, 1], [6, 1], [8, 1], [11, 1], [9, 4]],
  death:  [[7, 2], [5, 2], [3, 2], [2, 2], [0, 6]],
  boss:   [[0, 2], [0, 1], [1, 1], [0, 2], [-3, 6]],
  biome:  [[0, 2], [4, 2], [9, 4]],
});

/** Scale-step note value to semitones above the root. v = degree + 7 * octave; negative goes below. */
export function noteToSemis(v, scale) {
  const n = scale.length;
  const oct = Math.floor(v / n);
  return 12 * oct + scale[v - oct * n];
}
/** MIDI note number to Hz. */
export function midiToHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

/** Problems in a song file, as strings. */
export function validateSong(def) {
  const e = [];
  if (!def || typeof def !== 'object') return ['song is not an object'];
  if (!(def.bpm >= AUDIO.bpmMin && def.bpm <= AUDIO.bpmMax)) e.push(`bpm ${def.bpm} outside ${AUDIO.bpmMin}..${AUDIO.bpmMax}`);
  if (!Array.isArray(def.scale) || def.scale.length < 5) e.push('scale needs at least 5 steps');
  else if (def.scale[2] !== 3) e.push('scale is not minor (third step must be 3 semitones)');
  if (!Array.isArray(def.progression) || def.progression.length < 1) e.push('progression is empty');
  if (typeof def.root !== 'number' || def.root < 24 || def.root > 52) e.push('root must be a MIDI note in 24..52');
  if (def.steps !== undefined && def.steps !== AUDIO.patternSteps) e.push(`steps must be ${AUDIO.patternSteps}`);
  if (def.barsPerPhrase !== undefined && def.barsPerPhrase !== AUDIO.barsPerPhrase) e.push(`barsPerPhrase must be ${AUDIO.barsPerPhrase}`);
  for (const group of ['drums']) for (const [k, p] of Object.entries(def[group] || {})) if (typeof p !== 'string' || p.length !== AUDIO.patternSteps) e.push(`${group}.${k} must be ${AUDIO.patternSteps} characters`);
  for (const [k, list] of Object.entries(def.rhythms || {})) for (const p of list) if (typeof p !== 'string' || p.length !== AUDIO.patternSteps) e.push(`rhythms.${k} entries must be ${AUDIO.patternSteps} characters`);
  if (def.boss) for (const k of ['bass', 'arp']) if (!Array.isArray(def.boss[k]) || def.boss[k].length !== AUDIO.patternSteps) e.push(`boss.${k} must have ${AUDIO.patternSteps} entries`);
  return e;
}

/**
 * The seeded phrase generator. Bass: a rhythm template per bar, chord root with fifths, octaves
 * and an approach note into the next bar. Arp: a walk over the chord tones (a first-order chain:
 * mostly one tone up or down), with rests. `arpSparse` is the same melody thinned for explore.
 * @param {object} def     song def
 * @param {{int:(n:number)=>number, float:()=>number}} stream   the 'music' PRNG stream
 * @returns {{bass:Int8Array, arp:Int8Array, arpSparse:Int8Array, phrases:number, bars:number}}
 *          one entry per step; -128 is a rest, anything else a note value
 */
export function generatePhrases(def, stream) {
  const S = AUDIO.patternSteps, B = AUDIO.barsPerPhrase;
  const phrases = Math.max(1, def.phrases | 0 || 2);
  const prog = def.progression;
  const rh = { ...DEFAULT_RHYTHMS, ...(def.rhythms || {}) };
  const gen = def.generator || {};
  const rest = typeof gen.arpRest === 'number' ? gen.arpRest : 0.12;
  const n = phrases * B * S;
  const bass = new Int8Array(n).fill(-128), arp = new Int8Array(n).fill(-128), arpSparse = new Int8Array(n).fill(-128);
  const tones = [0, 2, 4, 7, 9, 11];             // chord tones as scale steps above the chord root
  for (let ph = 0; ph < phrases; ph++) {
    let idx = 0;
    for (let b = 0; b < B; b++) {
      const r = prog[b % prog.length], rNext = prog[(b + 1) % prog.length];
      const br = rh.bass[stream.int(rh.bass.length)], sp = rh.sparse[stream.int(rh.sparse.length)];
      const base = (ph * B + b) * S;
      let lastHit = -1;
      for (let s = 0; s < S; s++) if (br[s] === 'x') lastHit = s;
      for (let s = 0; s < S; s++) {
        if (br[s] === 'x') {
          const u = stream.float();
          let v = r;
          if (s === 0) v = r;
          else if (s === lastHit && u < 0.6) v = rNext + (stream.float() < 0.5 ? -1 : 1);     // approach
          else if (u < 0.22) v = r + 4;
          else if (u < 0.38) v = r + 7;
          bass[base + s] = v;
        }
        // Arp walk.
        const u = stream.float();
        if (s === 0) idx = stream.int(3);
        else idx += u < 0.42 ? 1 : u < 0.78 ? -1 : u < 0.9 ? 2 : -2;
        if (idx < 0) idx = 1; else if (idx >= tones.length) idx = tones.length - 2;
        const note = r + tones[idx];
        if (s === 0 || stream.float() >= rest) arp[base + s] = note;
        if (sp[s] === 'x') arpSparse[base + s] = note;
      }
    }
  }
  return { bass, arp, arpSparse, phrases, bars: B };
}

/**
 * @typedef {object} Music
 * @property {(def:object) => void} setSong
 * @property {(s:'explore'|'combat'|'lowhp'|'boss'|'silent') => void} setState
 * @property {(name:string) => void} stinger
 */

/**
 * @param {object} audio    the engine from createAudio()
 * @param {object} stream   the 'music' PRNG stream (core/rng.js)
 * @param {{worker?: boolean}} [opts]  worker:false = no timer; the caller calls music.pump()
 * @returns {Music}
 */
export function createMusic(audio, stream, opts = {}) {
  let ctx = null, g = null;                 // g = the node graph, built when the engine is ready
  let song = null, pat = null, patches = null, layers = null, drums = null, stingers = null;
  let state = 'silent', pending = 'silent', wantedState = 'explore', stateSet = false;
  let step = 0, nextTime = -1, stepDur = 0.125, playing = false;
  let worker = null, timer = 0;
  const S = AUDIO.patternSteps, B = AUDIO.barsPerPhrase;

  function build() {
    ctx = audio.ctx;
    const out = ctx.createGain(); out.gain.value = MIX_GAIN;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 20; hp.Q.value = 0.5;
    out.connect(hp); hp.connect(audio.input('music'));
    const level = {};
    for (const name of TRACKS) { level[name] = ctx.createGain(); level[name].gain.value = 0; level[name].connect(out); }

    // 2 s of white noise, looped, shared by hat and snare.
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    let rs = 0x1f123bb5;
    for (let i = 0; i < nd.length; i++) { rs ^= rs << 13; rs >>>= 0; rs ^= rs >>> 17; rs ^= rs << 5; rs >>>= 0; nd[i] = rs / 2147483648 - 1; }
    const noise = ctx.createBufferSource(); noise.buffer = nb; noise.loop = true;

    const osc = (type, freq) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; return o; };
    const gain = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const filter = (type, f, q) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
    const starts = [noise];

    // Bass: saw -> resonant low-pass -> envelope.
    const bassOsc = osc('sawtooth', 55), bassLp = filter('lowpass', 200, 7), bassEnv = gain(0);
    bassOsc.connect(bassLp); bassLp.connect(bassEnv); bassEnv.connect(level.bass);
    starts.push(bassOsc);

    // Arp: two detuned squares -> low-pass -> envelope.
    const arpA = osc('square', 220), arpB = osc('square', 220), arpLp = filter('lowpass', 2600, 1), arpEnv = gain(0);
    arpA.connect(arpLp); arpB.connect(arpLp); arpLp.connect(arpEnv); arpEnv.connect(level.arp);
    starts.push(arpA, arpB);

    // Pad: three FM pairs (sine modulator into the carrier frequency), spread in stereo.
    const padLp = filter('lowpass', 1800, 0.5);
    padLp.connect(level.pad);
    const pad = [];
    for (let i = 0; i < 3; i++) {
      const car = osc('sine', 110), mod = osc('sine', 220), idx = gain(0), amp = gain(0.33);
      const pan = ctx.createStereoPanner(); pan.pan.value = (i - 1) * 0.5;
      mod.connect(idx); idx.connect(car.frequency); car.connect(amp); amp.connect(pan); pan.connect(padLp);
      pad.push({ car, mod, idx });
      starts.push(car, mod);
    }

    // Kick: sine with a pitch drop. Snare: band-passed noise plus a short tone. Hat: high-passed noise.
    const kickOsc = osc('sine', 45), kickEnv = gain(0);
    kickOsc.connect(kickEnv); kickEnv.connect(level.kick);
    const snBp = filter('bandpass', 1800, 0.8), snEnv = gain(0), snOsc = osc('sine', 180), snTone = gain(0);
    noise.connect(snBp); snBp.connect(snEnv); snEnv.connect(level.snare); snOsc.connect(snTone); snTone.connect(level.snare);
    const hatHp = filter('highpass', 7000, 0.7), hatEnv = gain(0);
    noise.connect(hatHp); hatHp.connect(hatEnv); hatEnv.connect(level.hat);
    starts.push(kickOsc, snOsc);

    // Stinger voice: triangle plus a quiet square an octave up. Not part of the state layers.
    const stA = osc('triangle', 440), stB = osc('square', 880), stMix = gain(0.25), stEnv = gain(0);
    stA.connect(stEnv); stB.connect(stMix); stMix.connect(stEnv); stEnv.connect(out);
    starts.push(stA, stB);

    const t0 = ctx.currentTime;
    for (const n of starts) n.start(t0);
    g = { out, hp, level, bassOsc, bassLp, bassEnv, arpA, arpB, arpLp, arpEnv, pad, padLp, kickOsc, kickEnv, snBp, snEnv, snOsc, snTone, hatHp, hatEnv, stA, stB, stEnv, starts };
    if (song) applyPatches();

    if (opts.worker !== false && typeof audio.ctx.startRendering !== 'function') startTimer();
  }

  function startTimer() {
    try {
      worker = new Worker(new URL('./scheduler.worker.js', import.meta.url));
      worker.onmessage = pumpNow;
      worker.onerror = () => { worker = null; if (!timer) timer = setInterval(pumpNow, AUDIO.schedulerMs); };
      worker.postMessage({ cmd: 'start', ms: AUDIO.schedulerMs });
    } catch {
      worker = null;
      timer = setInterval(pumpNow, AUDIO.schedulerMs);
    }
  }

  // The worker's timer is not throttled in a hidden tab, so stop it there: the context is
  // suspended and every tick would only wake the page (round-2 code finding 11).
  function onVisibility() {
    if (!worker && !timer) return;
    const ms = document.hidden ? 0 : AUDIO.schedulerMs;
    if (worker) worker.postMessage(ms ? { cmd: 'start', ms } : { cmd: 'stop' });
    else if (!ms) { clearInterval(timer); timer = -1; }
    if (timer === -1 && ms) timer = setInterval(pumpNow, ms);
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);

  function applyPatches() {
    const t = ctx.currentTime;
    g.bassOsc.type = patches.bass.wave; g.bassLp.Q.setValueAtTime(patches.bass.q, t);
    g.arpA.type = g.arpB.type = patches.arp.wave;
    g.arpA.detune.setValueAtTime(-patches.arp.detune, t); g.arpB.detune.setValueAtTime(patches.arp.detune, t);
    g.arpLp.frequency.setValueAtTime(patches.arp.cutoff, t);
    g.padLp.frequency.setValueAtTime(patches.pad.cutoff, t);
    g.snBp.frequency.setValueAtTime(patches.snare.freq, t); g.snOsc.frequency.setValueAtTime(patches.snare.tone, t);
    g.hatHp.frequency.setValueAtTime(patches.hat.hp, t);
  }

  function hz(v, octave) { return midiToHz(song.root + 12 * octave + noteToSemis(v, song.scale)); }

  function applyState(next, t, fade) {
    const L = layers[next] || DEFAULT_LAYERS.silent;
    for (const name of TRACKS) g.level[name].gain.setTargetAtTime((L[name] || 0) * patches[name].gain, t, fade);
    g.hp.frequency.setTargetAtTime(L.highpass || 20, t, Math.max(0.05, fade));
    state = next;
  }

  function scheduleStep(t) {
    const bar = Math.floor(step / S), s = step % S;
    const barDur = stepDur * S;
    if (s === 0 && pending !== state) applyState(pending, t, state === 'silent' ? 0.05 : barDur / 3);
    if (state === 'silent') return;
    const L = layers[state];
    const boss = state === 'boss' && song.boss;
    const prog = boss && song.boss.progression ? song.boss.progression : song.progression;
    const chord = prog[bar % prog.length];
    const order = song.order || [0];
    const phrase = order[Math.floor(bar / B) % order.length] % pat.phrases;
    const at = (phrase * B + (bar % B)) * S + s;

    if (s === 0) {      // pad: glide to the chord, breathe the FM index over the bar
      const p = patches.pad;
      for (let i = 0; i < 3; i++) {
        const f = hz(chord + i * 2, p.octave), v = g.pad[i];
        v.car.frequency.setTargetAtTime(f, t, 0.06);
        v.mod.frequency.setTargetAtTime(f * p.ratio, t, 0.06);
        v.idx.gain.setTargetAtTime(f * p.index, t, barDur * 0.25);
        v.idx.gain.setTargetAtTime(f * p.index * 0.35, t + barDur * 0.5, barDur * 0.25);
      }
    }

    // Bass, with the cutoff rising and falling once per phrase.
    let v = boss ? song.boss.bass[s] : pat.bass[at];
    if (v !== null && v !== -128) {
      if (boss) v += chord;
      const p = patches.bass;
      const pos = ((bar % B) * S + s) / (B * S);
      const sweep = (L.sweep || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * pos));
      const base = p.cutoffLo * Math.pow(p.cutoffHi / p.cutoffLo, sweep);
      g.bassOsc.frequency.setValueAtTime(hz(v, p.octave), t);
      g.bassLp.frequency.setTargetAtTime(Math.min(9000, base * p.envAmount), t, 0.004);
      g.bassLp.frequency.setTargetAtTime(base, t + 0.025, p.decay * 0.6);
      g.bassEnv.gain.setTargetAtTime(1, t, 0.004);
      g.bassEnv.gain.setTargetAtTime(0, t + stepDur * 0.9, p.decay / 3);
    }

    // Arp: sparse in explore and lowhp, full otherwise.
    v = boss ? song.boss.arp[s] : (state === 'combat' ? pat.arp[at] : pat.arpSparse[at]);
    if (v !== null && v !== -128) {
      if (boss) v += chord;
      const p = patches.arp, f = hz(v, p.octave);
      g.arpA.frequency.setValueAtTime(f, t); g.arpB.frequency.setValueAtTime(f, t);
      g.arpEnv.gain.setTargetAtTime(s % 4 === 0 ? 1 : 0.75, t, 0.002);
      g.arpEnv.gain.setTargetAtTime(0, t + 0.02, p.decay / 2);
    }

    // Drums.
    const kp = state === 'lowhp' ? drums.heartbeat : boss ? drums.kickBoss : drums.kick;
    if (kp[s] === 'x') {
      const p = patches.kick;
      g.kickOsc.frequency.setValueAtTime(p.f0, t);
      g.kickOsc.frequency.exponentialRampToValueAtTime(p.f1, t + p.drop);
      g.kickEnv.gain.setTargetAtTime(1, t, 0.0015);
      g.kickEnv.gain.setTargetAtTime(0, t + 0.06, p.decay);
    }
    if (drums.snare[s] === 'x') {
      const p = patches.snare;
      g.snEnv.gain.setTargetAtTime(1, t, 0.001); g.snEnv.gain.setTargetAtTime(0, t + 0.012, p.decay);
      g.snTone.gain.setTargetAtTime(0.5, t, 0.001); g.snTone.gain.setTargetAtTime(0, t + 0.01, p.decay * 0.5);
    }
    const hpat = state === 'combat' || boss ? drums.hatBusy : drums.hat;
    if (hpat[s] === 'x') {
      const p = patches.hat;
      g.hatEnv.gain.setTargetAtTime(s % 2 === 0 ? 1 : 0.6, t, 0.0008); g.hatEnv.gain.setTargetAtTime(0, t + 0.004, p.decay);
    }
  }

  /**
   * Schedule every step that starts before `horizon` (audio clock seconds). Called by the worker
   * tick with no argument: horizon = currentTime + AUDIO.lookahead. Offline renders call it once
   * with the length of the render.
   */
  function pump(horizon) {
    if (!g || !song) return;
    if (state === 'silent' && pending === 'silent') { playing = false; return; }
    const now = ctx.currentTime;
    const limit = typeof horizon === 'number' ? horizon : now + AUDIO.lookahead;
    if (!playing) { playing = true; step = 0; nextTime = now + 0.05; }
    // Late (a stalled timer): drop the missed steps instead of playing them in a burst.
    while (nextTime < now - 0.001) { nextTime += stepDur; step++; }
    while (nextTime < limit) {
      scheduleStep(nextTime);
      nextTime += stepDur;
      step++;
      if (state === 'silent' && pending === 'silent') { playing = false; break; }
    }
  }
  function pumpNow() { if (ctx && ctx.state === 'running') pump(); }

  const api = {
    /** Load a song def (src/data/music/*.json) and generate its phrases from the stream. */
    setSong(def) {
      const errs = validateSong(def);
      if (errs.length) throw new Error('music.setSong: ' + errs.join('; '));
      song = def;
      pat = generatePhrases(def, stream);
      patches = {};
      for (const k of TRACKS) patches[k] = { ...DEFAULT_PATCHES[k], ...((def.patches || {})[k] || {}) };
      layers = {};
      for (const k of MUSIC_STATES) layers[k] = { ...DEFAULT_LAYERS[k], ...((def.layers || {})[k] || {}) };
      layers.silent = DEFAULT_LAYERS.silent;
      drums = { ...DEFAULT_DRUMS, ...(def.drums || {}) };
      stingers = { ...DEFAULT_STINGERS, ...(def.stingers || {}) };
      stepDur = 60 / def.bpm / 4;
      playing = false;                       // restart from bar 0 at the next pump
      if (g) { applyPatches(); if (state !== 'silent') applyState(state, ctx.currentTime, 0.1); }
      if (!stateSet) pending = wantedState;
    },

    /** Change the layer set. Takes effect at the next bar line and fades over about one bar. */
    setState(s) {
      if (!MUSIC_STATES.includes(s)) return;
      stateSet = true;
      pending = wantedState = s;
    },

    /** Play a short figure on the next beat: 'item' | 'secret' | 'death' | 'boss' | 'biome', or one from the song. */
    stinger(name) {
      if (!g || !song) return;
      const fig = stingers[name];
      if (!fig) return;
      const now = ctx.currentTime;
      let t = now + 0.03;
      if (playing && nextTime > now) t = nextTime + ((4 - (step % 4)) % 4) * stepDur;
      for (let i = 0; i < fig.length; i++) {
        const f = hz(fig[i][0], 2), len = fig[i][1] * stepDur;
        g.stA.frequency.setValueAtTime(f, t); g.stB.frequency.setValueAtTime(f * 2, t);
        g.stEnv.gain.setTargetAtTime(0.16, t, 0.003);
        g.stEnv.gain.setTargetAtTime(0, t + len * 0.6, i === fig.length - 1 ? 0.12 : 0.03);
        t += len;
      }
    },

    // --- beyond the contract ---
    pump,
    /** State for tests and the debug overlay. */
    info() {
      return { state, pending, playing, step, bar: Math.floor(step / S), bpm: song ? song.bpm : 0, song: song ? song.id : null, phrases: pat ? pat.phrases : 0, timer: worker ? 'worker' : timer ? 'interval' : 'none' };
    },
    /** Stop the timer and every oscillator. */
    dispose() {
      if (worker) { worker.postMessage({ cmd: 'stop' }); worker.terminate(); worker = null; }
      if (timer > 0) clearInterval(timer);
      timer = 0;
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
      if (g) { for (const n of g.starts) { try { n.stop(); } catch { /* not started */ } } g.out.disconnect(); g = null; }
    },
  };

  audio.onReady(build);
  return api;
}
