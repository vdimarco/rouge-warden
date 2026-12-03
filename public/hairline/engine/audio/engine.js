// The audio engine. WebAudio only. No sample files, no libraries.
//
//   effect voices (12 osc, 6 noise) -> sfx bus  -+
//   shrink tone (6 sine partials)   -> sfx bus  -+-> master -> compressor -> make-up trim -> soft clip -> out -> speakers
//   music voices (6 osc, 2 noise)   -> music bus-+                                                (mute, fades)
//
// Every node is made once, in start(), on the first user gesture. After that, playing an effect, a note or the shrink
// tone only sets AudioParam values: no node and no object is made per sound.
// The page makes no sound while it is hidden: the context is suspended and the sequencer timer stops.
import { SFX } from './sfx.js';
import { createVoicePool, POOL, KIND } from './voices.js';
import { songOf, SONGS, MUSIC_VOICES, BED_OF_VIEW } from './notes.js';
import { shepard, crossings, octavesAt, partialPos, PARTIALS, TICK_HZ, DIVE_SOUND } from './shrink.js';
import { EVENT_SFX, EVENT_NAMES, resolve } from './events.js';

export const DEFAULT_VOLUME = Object.freeze({ master: 0.8, music: 0.7, sfx: 0.9 });
// Bus trims: what a volume of 1 means. Set by measurement (qa/hairline/audio.e2e.mjs prints the levels).
export const TRIM = Object.freeze({ master: 1.7, music: 0.9, sfx: 0.8 });
// The limiter: a compressor for the level, then a soft clip that no sample can pass.
// Normal play stays under the threshold (0.71), so it passes with no change. Above it the level is held near 0.75.
export const LIMITER = Object.freeze({ threshold: -3, knee: 0, ratio: 20, attack: 0.003, release: 0.15, kneeAt: 0.8, ceiling: 0.98, drive: 2 });
const START = 0.006;        // s from play() to the first sample: time to fade a stolen voice
const LOOKAHEAD = 0.2;      // s of music scheduled ahead
const TICK_MS = 25;
const SONG_FADE = 0.5;      // s to fade a song out before the next one starts
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'keydown', 'click'];

// The DynamicsCompressorNode adds a fixed make-up gain (Web Audio API, section 1.19.4): the gain that brings a
// full-scale input back to full scale, to the power 0.6. This is that gain for a hard knee. The engine divides by it.
export function makeupGain(threshold, ratio) {
  const fullRangeDb = threshold + (0 - threshold) / ratio;
  return Math.pow(1 / Math.pow(10, fullRangeDb / 20), 0.6);
}
// The soft clip: straight up to kneeAt, then a tanh shoulder that ends under `ceiling`. x may be above 1.
export function softClip(x, L = LIMITER) {
  const a = Math.abs(x);
  if (a <= L.kneeAt) return x;
  const r = L.ceiling - L.kneeAt;
  return Math.sign(x) * (L.kneeAt + r * Math.tanh((a - L.kneeAt) / r));
}
export function clipCurve(nPoints = 2049, L = LIMITER) {
  const c = new Float32Array(nPoints);
  for (let i = 0; i < nPoints; i++) c[i] = softClip(((i / (nPoints - 1)) * 2 - 1) * L.drive, L);
  return c;
}

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export function createAudio(opts = {}) {
  const win = opts.window !== undefined ? opts.window : (typeof window !== 'undefined' ? window : null);
  const doc = opts.document !== undefined ? opts.document : (typeof document !== 'undefined' ? document : null);
  const AC = opts.AudioContext || (win && (win.AudioContext || win.webkitAudioContext)) || null;
  const useTimer = opts.timer !== false && !!win;
  const strict = !!opts.strict;                 // unknown effect names throw (test mode)

  const vol = { master: DEFAULT_VOLUME.master, music: DEFAULT_VOLUME.music, sfx: DEFAULT_VOLUME.sfx };
  let muted = !!opts.muted;
  if (opts.volume) Object.assign(vol, opts.volume);

  let ctx = null, failed = null, held = false, gone = false, timer = 0;
  let master = null, musicBus = null, musicFade = null, musicDuck = null, sfxBus = null, comp = null, out = null, tapPre = null, tapOut = null;
  let meterBuf = null;
  const voices = [];                            // effect voices, the order of the pool: osc first, then noise
  const mOsc = [], mNoise = [];                 // music voices
  const pool = createVoicePool(POOL, 64);
  const counts = { played: 0, unknown: 0, events: 0, notes: 0, nodes: 0 };

  // A small generator for the random detune. It does not touch the game's seeded rng.
  let seed = (opts.seed >>> 0) || 0x9e3779b9;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

  // ------------------------------------------------------------------ the graph
  function makeNoise() {
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let s = 0x2545f491;
    for (let i = 0; i < len; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; d[i] = ((s >>> 0) / 2147483648) - 1; }
    return buf;
  }
  function makeVoice(kind, dest, noise, withPan, k) {
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 12000;
    const pan = withPan && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    let src;
    if (kind === 'osc') src = ctx.createOscillator();
    else { src = ctx.createBufferSource(); src.buffer = noise; src.loop = true; }
    src.connect(f); f.connect(g);
    if (pan) { g.connect(pan); pan.connect(dest); } else g.connect(dest);
    if (kind === 'osc') src.start(); else src.start(0, (k * 0.37) % 2);   // each noise voice reads another part of the loop
    counts.nodes += pan ? 4 : 3;
    return { kind, src, f, g, pan };
  }
  function build() {
    ctx = new AC({ latencyHint: 'interactive' });
    const L = LIMITER;
    master = ctx.createGain(); musicBus = ctx.createGain(); musicFade = ctx.createGain(); sfxBus = ctx.createGain();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = L.threshold; comp.knee.value = L.knee; comp.ratio.value = L.ratio; comp.attack.value = L.attack; comp.release.value = L.release;
    const trim = ctx.createGain(); trim.gain.value = 1 / makeupGain(L.threshold, L.ratio) / L.drive;
    const shaper = ctx.createWaveShaper(); shaper.curve = clipCurve();
    out = ctx.createGain(); out.gain.value = 0;
    tapPre = ctx.createAnalyser(); tapOut = ctx.createAnalyser();
    tapPre.fftSize = tapOut.fftSize = 2048;
    meterBuf = new Float32Array(2048);
    master.gain.value = vol.master * TRIM.master; musicBus.gain.value = vol.music * TRIM.music; sfxBus.gain.value = vol.sfx * TRIM.sfx;
    // musicDuck: the dive takes the music down while it plays (dive.start, dive.stop); musicFade is the song change.
    musicDuck = ctx.createGain(); musicDuck.gain.value = 1; counts.nodes += 1;
    musicFade.connect(musicDuck); musicDuck.connect(musicBus); musicBus.connect(master); sfxBus.connect(master);
    master.connect(comp); master.connect(tapPre);
    comp.connect(trim); trim.connect(shaper); shaper.connect(out); out.connect(tapOut); out.connect(ctx.destination);
    counts.nodes += 10;
    const noise = makeNoise();
    for (let i = 0; i < POOL.osc; i++) voices.push(makeVoice('osc', sfxBus, noise, true, i));
    for (let i = 0; i < POOL.noise; i++) voices.push(makeVoice('noise', sfxBus, noise, true, i));
    for (let i = 0; i < MUSIC_VOICES.osc; i++) mOsc.push(makeVoice('osc', musicFade, noise, false, i));
    for (let i = 0; i < MUSIC_VOICES.noise; i++) mNoise.push(makeVoice('noise', musicFade, noise, false, i + POOL.noise));
    // The shrink tone.
    S.bus = ctx.createGain(); S.bus.gain.value = 0; S.bus.connect(sfxBus);
    for (let i = 0; i < PARTIALS; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; g.gain.value = 0; o.connect(g); g.connect(S.bus); o.start();
      S.osc.push(o); S.gain.push(g);
    }
    counts.nodes += 1 + PARTIALS * 2;
    // The dive (views/transitions.js DIVE): a rising tone for the buildup and a rush of noise for the fall.
    D.bus = ctx.createGain(); D.bus.gain.value = 0; D.bus.connect(sfxBus);
    D.osc = ctx.createOscillator(); D.osc.type = 'sawtooth'; D.osc.frequency.value = DIVE_SOUND.rise[0];
    D.oscF = ctx.createBiquadFilter(); D.oscF.type = 'lowpass'; D.oscF.frequency.value = 300; D.oscG = ctx.createGain(); D.oscG.gain.value = 0;
    D.osc.connect(D.oscF); D.oscF.connect(D.oscG); D.oscG.connect(D.bus); D.osc.start();
    D.noise = ctx.createBufferSource(); D.noise.buffer = noise; D.noise.loop = true;
    D.noiseF = ctx.createBiquadFilter(); D.noiseF.type = 'bandpass'; D.noiseF.frequency.value = 300; D.noiseF.Q.value = 0.9;
    D.noiseG = ctx.createGain(); D.noiseG.gain.value = 0;
    D.noise.connect(D.noiseF); D.noiseF.connect(D.noiseG); D.noiseG.connect(D.bus); D.noise.start(0, 0.71);
    counts.nodes += 7;
    if (ctx.addEventListener) ctx.addEventListener('statechange', onState);
  }

  // Stop what is scheduled on a param and keep its value of this moment.
  function hold(p, now) {
    if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(now);
    else { const v = p.value; p.cancelScheduledValues(now); p.setValueAtTime(v, now); }
  }

  // ------------------------------------------------------------------ hidden, held, started
  const isHidden = () => gone || (!!doc && (doc.hidden === true || doc.visibilityState === 'hidden'));
  function sync() {
    if (!ctx || ctx.state === 'closed') return;
    const now = ctx.currentTime;
    if (isHidden() || held) {
      stopTimer();
      // Always ask: a resume from a moment ago may still be on its way.
      const p = ctx.suspend(); if (p && p.catch) p.catch(noop);
    } else {
      if (ctx.state !== 'running') {
        // Come back with a short fade, not a step.
        out.gain.cancelScheduledValues(now); out.gain.setValueAtTime(0, now); out.gain.linearRampToValueAtTime(muted ? 0 : 1, now + 0.06);
      }
      const p = ctx.resume(); if (p && p.catch) p.catch(noop);
      startTimer();
    }
  }
  const noop = () => {};
  function onState() { if (ctx.state === 'running' && (isHidden() || held)) sync(); }
  function startTimer() { if (useTimer && !timer) timer = win.setInterval(tick, TICK_MS); }
  function stopTimer() { if (timer) { win.clearInterval(timer); timer = 0; } }
  const onGesture = () => { if (!ctx || ctx.state !== 'running') start(); };
  const onVis = () => sync();
  const onGone = () => { gone = true; sync(); };
  const onBack = () => { gone = false; sync(); };
  let attached = null;

  // start(): call it inside a user gesture. It makes the context the first time and resumes it.
  function start() {
    if (!AC || failed) return false;
    if (!ctx) {
      try { build(); } catch (e) { failed = e; ctx = null; return false; }
      out.gain.setValueAtTime(0, ctx.currentTime); out.gain.linearRampToValueAtTime(muted ? 0 : 1, ctx.currentTime + 0.05);
    }
    sync();
    return true;
  }
  // attach(target): the first key, tap or click on the target starts the sound. Also watches the page for hide and show.
  function attach(target = win) {
    if (!target || attached) return A;
    attached = target;
    for (const g of GESTURES) target.addEventListener(g, onGesture, { capture: true, passive: true });
    if (doc) { doc.addEventListener('visibilitychange', onVis); doc.addEventListener('freeze', onGone); doc.addEventListener('resume', onBack); }
    if (win) { win.addEventListener('pagehide', onGone); win.addEventListener('pageshow', onBack); }
    return A;
  }
  function detach() {
    if (!attached) return;
    for (const g of GESTURES) attached.removeEventListener(g, onGesture, { capture: true });
    if (doc) { doc.removeEventListener('visibilitychange', onVis); doc.removeEventListener('freeze', onGone); doc.removeEventListener('resume', onBack); }
    if (win) { win.removeEventListener('pagehide', onGone); win.removeEventListener('pageshow', onBack); }
    attached = null;
  }

  // ------------------------------------------------------------------ effects
  const running = () => !!ctx && ctx.state === 'running';
  function startLayer(v, l, now, t0, rate, gain, pan) {
    const g = v.g.gain, ts = t0 + l.t, te = ts + l.len, peak = l.g * gain;
    hold(g, now); g.linearRampToValueAtTime(0, now + 0.004);
    g.setValueAtTime(0, ts);
    g.linearRampToValueAtTime(peak, ts + l.a);
    if (l.h > 0) g.setValueAtTime(peak, ts + l.a + l.h);
    g.setTargetAtTime(0, ts + l.a + l.h, l.d / 4.6);      // 40 dB down at the end of the decay
    g.setValueAtTime(0, te);
    if (v.kind === 'osc') {
      const p = v.src.frequency;
      if (v.src.type !== l.wave) v.src.type = l.wave;
      p.cancelScheduledValues(now); p.setValueAtTime(l.f[0] * rate, ts);
      if (l.f[1] !== l.f[0]) p.exponentialRampToValueAtTime(l.f[1] * rate, te);
    }
    const f = v.f, fp = f.frequency;
    fp.cancelScheduledValues(now);
    if (l.filter) {
      if (f.type !== l.filter[0]) f.type = l.filter[0];
      f.Q.setValueAtTime(l.filter[3], now);
      fp.setValueAtTime(l.filter[1] * rate, ts);
      if (l.filter[2] !== l.filter[1]) fp.exponentialRampToValueAtTime(l.filter[2] * rate, te);
    } else {
      if (f.type !== 'lowpass') f.type = 'lowpass';
      f.Q.setValueAtTime(0.7, now); fp.setValueAtTime(12000, now);
    }
    if (v.pan) v.pan.pan.setValueAtTime(pan, now);
  }
  // play(name, opts) -> the copy id (above 0) or 0 when nothing sounded.
  // opts (all optional): { gain: 0 to 2, rate: pitch factor, pan: -1 to 1 }.
  function play(name, o) {
    const e = SFX[name];
    if (!e) { counts.unknown++; if (strict) throw new Error('audio: unknown effect ' + name); return 0; }
    if (!running() || muted || vol.sfx <= 0) return 0;
    const now = ctx.currentTime, t0 = now + START;
    const got = pool.request(e.id, e, t0);
    for (let i = 0; i < pool.cutCount; i++) { const g = voices[pool.cut[i]].g.gain; hold(g, now); g.linearRampToValueAtTime(0, now + 0.008); }
    if (!got) return 0;
    let rate = o && o.rate ? o.rate : 1;
    if (e.vary) rate *= Math.pow(2, ((rand() * 2 - 1) * e.vary) / 1200);
    const gain = o && o.gain !== undefined ? clamp(o.gain, 0, 2) : 1;
    const pan = o && o.pan ? clamp(o.pan, -1, 1) : 0;
    for (let i = 0; i < e.n; i++) { const v = pool.out[i]; if (v >= 0) startLayer(voices[v], e.layers[i], now, t0, rate, gain, pan); }
    counts.played++;
    return pool.copy;
  }
  // Silence every effect voice at once (a hard cut: a death screen, a reset).
  function stopAll() {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const v of voices) { hold(v.g.gain, now); v.g.gain.linearRampToValueAtTime(0, now + 0.01); }
    pool.reset();
  }

  // ------------------------------------------------------------------ music: the pattern sequencer
  const M = { wanted: null, song: null, t0: 0, next: 0, intensity: 1, switchAt: 0, bed: null, track: [] };
  // music(id): play a song of notes.js, or null for none. The old song fades out first.
  function music(id) {
    if (id !== null && !SONGS[id]) { if (strict) throw new Error('audio: unknown song ' + id); return; }
    if (id === M.wanted) return;
    M.wanted = id;
    if (!ctx) return;
    const now = ctx.currentTime;
    // Back to the song that is still fading out: bring it up again.
    if (M.song && M.song.id === id) { hold(musicFade.gain, now); musicFade.gain.setTargetAtTime(1, now, 0.1); return; }
    if (M.song) { M.switchAt = now + SONG_FADE; hold(musicFade.gain, now); musicFade.gain.setTargetAtTime(0, now, SONG_FADE / 4); }
    else M.switchAt = now;
  }
  function applySong(now) {
    for (const v of mOsc) { hold(v.g.gain, now); v.g.gain.linearRampToValueAtTime(0, now + 0.01); v.src.frequency.cancelScheduledValues(now); }
    for (const v of mNoise) { hold(v.g.gain, now); v.g.gain.linearRampToValueAtTime(0, now + 0.01); }
    M.song = M.wanted ? songOf(M.wanted) : null;
    M.track.length = 0;
    if (!M.song) return;
    let io = 0, iz = 0;
    for (const t of M.song.tracks) {
      const v = t.kind === 'noise' ? mNoise[iz++] : mOsc[io++];
      if (t.kind === 'osc') v.src.type = t.src === 'kick' ? 'sine' : t.wave;
      v.f.type = t.filter[0]; v.f.frequency.cancelScheduledValues(now); v.f.frequency.setValueAtTime(t.filter[1], now); v.f.Q.setValueAtTime(t.filter[2], now);
      M.track.push(v);
    }
    M.t0 = now + 0.06; M.next = 0;
    musicFade.gain.cancelScheduledValues(now); musicFade.gain.setValueAtTime(0, now); musicFade.gain.linearRampToValueAtTime(1, now + 0.4);
  }
  function scheduleStep(step, t) {
    const song = M.song;
    for (let i = 0; i < song.tracks.length; i++) {
      const tr = song.tracks[i], j = step % tr.steps, f = tr.freq[j];
      if (f === 0 || tr.layer > M.intensity) continue;
      const v = M.track[i], g = v.g.gain, peak = tr.gain * tr.vel[j];
      if (tr.src === 'kick') {
        const p = v.src.frequency;
        p.setValueAtTime(f * 4, t); p.exponentialRampToValueAtTime(f * 1.3, t + 0.06);
        g.setValueAtTime(peak, t); g.setTargetAtTime(0, t + 0.03, tr.release / 3);
      } else {
        if (tr.kind === 'osc') v.src.frequency.setValueAtTime(f, t);
        g.setTargetAtTime(peak, t, tr.attack / 3 > 0.0005 ? tr.attack / 3 : 0.0005);
        g.setTargetAtTime(0, t + tr.gate, tr.release / 3);
      }
      counts.notes++;
    }
  }
  // One pass of the scheduler. The timer calls it; a game loop may call update() too.
  function tick() {
    if (!running()) return;
    const now = ctx.currentTime;
    const cur = M.song ? M.song.id : null;
    if (M.wanted !== cur) {
      if (now < M.switchAt) return;       // the old song fades; nothing new is scheduled
      applySong(now);
    }
    const song = M.song;
    if (!song) return;
    const end = now + LOOKAHEAD;
    for (;;) {
      const t = M.t0 + M.next * song.stepDur;
      if (t >= end) break;
      if (t >= now) scheduleStep(M.next, t);   // a step in the past is skipped (the timer was late)
      M.next++;
    }
  }
  // Intensity 1 to 3: which layers of the song play. The boss theme uses the boss phase.
  function setIntensity(k) { M.intensity = clamp(k | 0, 1, 3); }
  // The bed of a view ('side' | 'plan' | 'solid') or a bed id. It plays unless the boss theme is on.
  function setBed(idOrView) {
    const id = BED_OF_VIEW[idOrView] || idOrView;
    if (id !== null && !SONGS[id]) { if (strict) throw new Error('audio: unknown bed ' + idOrView); return; }
    M.bed = id;
    if (M.wanted !== 'boss') music(id);
  }

  // ------------------------------------------------------------------ the shrink zoom
  const S = {
    bus: null, osc: [], gain: [], active: false, ticks: 0, prev: 0, octaves: 0,
    freq: new Float32Array(PARTIALS), amp: new Float32Array(PARTIALS), pos: new Float32Array(PARTIALS).fill(-1),
    cross: new Int8Array(8), tickOpts: { rate: 1, gain: 1, pan: 0 }, lastTick: -1,
  };
  function shrinkApply(nmPerPx, jump) {
    S.octaves = octavesAt(nmPerPx);
    shepard(S.octaves, S.freq, S.amp);
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < PARTIALS; i++) {
      const pos = partialPos(i, S.octaves), wrap = jump || S.pos[i] < 0 || Math.abs(pos - S.pos[i]) > PARTIALS / 2;
      S.pos[i] = pos;
      const fp = S.osc[i].frequency, gp = S.gain[i].gain;
      if (wrap) { fp.cancelScheduledValues(now); fp.setValueAtTime(S.freq[i], now); }   // silent there: the bell is 0 at both ends
      else fp.setTargetAtTime(S.freq[i], now, 0.02);
      gp.setTargetAtTime(S.amp[i], now, 0.03);
    }
  }
  const shrink = {
    get active() { return S.active; },
    get ticks() { return S.ticks; },
    get octaves() { return S.octaves; },
    get lastTick() { return S.lastTick; },
    // start(nmPerPx): the tone fades in at the pitch of this scale.
    start(nmPerPx) {
      S.active = true; S.ticks = 0; S.lastTick = -1; S.prev = nmPerPx > 0 ? nmPerPx : 0;
      if (S.prev) shrinkApply(S.prev, true);
      if (ctx) S.bus.gain.setTargetAtTime(1, ctx.currentTime, 0.08);
    },
    // update(nmPerPx): call it once per tick of the descent with the scale of the picture (frame.hud.nmPerPx).
    update(nmPerPx) {
      if (!S.active || !(nmPerPx > 0)) return;
      if (!S.prev) { S.prev = nmPerPx; shrinkApply(nmPerPx, true); return; }
      const c = crossings(S.prev, nmPerPx, S.cross);
      for (let k = 0; k < c; k++) {
        S.ticks++; S.lastTick = S.cross[k];
        S.tickOpts.rate = TICK_HZ[S.cross[k]] / TICK_HZ[2];
        play('scale_tick', S.tickOpts);
      }
      S.prev = nmPerPx;
      shrinkApply(nmPerPx, false);
    },
    stop() {
      S.active = false;
      if (ctx) S.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
  };

  // ------------------------------------------------------------------ the dive
  // update(st) once a tick with the dive's state (descent/drafts.js state: phase, pu, speed, slam, card).
  // The music is ducked to silence from start to stop. Buildup: a sawtooth rises two octaves and its filter opens. Beat: silence. Dive: noise whose loudness and pitch
  // follow the speed. Arrival: the slam hit, the rush cut, then one chord when the name card comes.
  const D = { bus: null, osc: null, oscF: null, oscG: null, noise: null, noiseF: null, noiseG: null, active: false, phase: '', slam: false, chord: false, cues: [] };
  function diveSet(p, v, tc) { if (ctx) p.setTargetAtTime(v, ctx.currentTime, tc); }
  const dive = {
    get active() { return D.active; },
    get cues() { return D.cues; },
    start() {
      D.active = true; D.phase = ''; D.slam = false; D.chord = false; D.cues = [];
      if (ctx) { D.bus.gain.setTargetAtTime(1, ctx.currentTime, 0.02); hold(musicDuck.gain, ctx.currentTime); musicDuck.gain.setTargetAtTime(0, ctx.currentTime, 0.12); }
    },
    update(st) {
      if (!D.active || !st) return;
      const X = DIVE_SOUND;
      if (st.phase !== D.phase) { D.cues.push(st.phase); D.phase = st.phase; }
      if (st.phase === 'buildup') {
        const q = clamp(st.pu, 0, 1);
        if (ctx) {
          diveSet(D.osc.frequency, X.rise[0] * Math.pow(X.rise[1] / X.rise[0], q), 0.03);
          diveSet(D.oscF.frequency, 300 + 2700 * q * q, 0.03);
          diveSet(D.oscG.gain, X.riseGain * (0.15 + 0.85 * q * q), 0.03);
          diveSet(D.noiseG.gain, 0, 0.02);
        }
      } else if (st.phase === 'beat') {
        if (ctx) { diveSet(D.oscG.gain, 0, 0.004); diveSet(D.noiseG.gain, 0, 0.004); }   // the freeze: nothing sounds
      } else if (st.phase === 'dive') {
        const k = clamp(st.speed / X.topSpeed, 0, 1);
        if (ctx) {
          diveSet(D.oscG.gain, 0, 0.01);
          diveSet(D.noiseG.gain, X.rushGain * (0.12 + 0.88 * k), 0.03);
          diveSet(D.noiseF.frequency, 250 + 5200 * k, 0.03);
        }
      } else if (st.phase === 'arrival') {
        if (!D.slam) { D.slam = true; D.cues.push('slam'); play('dive_slam', evOpts); if (ctx) { diveSet(D.noiseG.gain, 0, 0.02); diveSet(D.oscG.gain, 0, 0.01); } }
        if (!D.chord && st.card >= 0) { D.chord = true; D.cues.push('chord'); play('dive_chord', evOpts); }
      }
    },
    stop() {
      D.active = false;
      if (ctx) { D.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.05); diveSet(D.oscG.gain, 0, 0.05); diveSet(D.noiseG.gain, 0, 0.05); hold(musicDuck.gain, ctx.currentTime); musicDuck.gain.setTargetAtTime(1, ctx.currentTime, 0.4); }
    },
  };

  // ------------------------------------------------------------------ the event API
  // The listener: the world x of the middle of the screen and half the screen width. Tells take their pan from it.
  const listener = { x: 0, half: 240, on: false };
  const evOpts = { rate: 1, gain: 1, pan: 0 };
  let scaleOf = null;
  // event(name, record): play what the event table says for a bus event. Returns the copy id or 0.
  function event(name, rec) {
    const e = EVENT_SFX[name];
    if (!e) return 0;
    counts.events++;
    if (e.hold === false) setHeld(false);
    else if (e.hold !== undefined && rec && rec.reason === e.hold) setHeld(true);
    if (e.bed && rec && BED_OF_VIEW[rec[e.bed]]) setBed(rec[e.bed]);
    if (e.musicBySrc && rec && e.musicBySrc[rec.src]) { setIntensity(1); music(e.musicBySrc[rec.src]); }
    if (e.music === 'bed') music(M.bed);
    if (e.intensity !== undefined) setIntensity(e.intensity === 'amount' ? (rec ? rec.amount : 1) : e.intensity);
    // A descent that is the dive has its own sound (dive above) in place of the charge and the shrink tone.
    if (e.shrink === 'start' && rec && rec.dive) { dive.start(); return 0; }
    if (e.shrink === 'start') shrink.start(scaleOf ? scaleOf() : 0);
    else if (e.shrink === 'stop') { shrink.stop(); if (D.active) dive.stop(); }
    const sfx = resolve(name, rec);
    if (!sfx) return 0;
    evOpts.pan = listener.on && rec && SFX[sfx].pan ? clamp((rec.x - listener.x) / listener.half, -1, 1) * 0.7 : 0;
    return play(sfx, evOpts);
  }
  // bind(events, { scale }): listen on a core event bus for every name of the event table.
  // scale() gives the nm per px of the descent picture (or 0); it is read on each 'tick' while the shrink tone is on.
  function bind(events, o = {}) {
    scaleOf = o.scale || null;
    const diveOf = o.dive || null;
    const offs = EVENT_NAMES.map((name) => events.on(name, (rec) => event(name, rec)));
    offs.push(events.on('tick', () => { if (S.active && scaleOf) shrink.update(scaleOf()); if (D.active && diveOf) dive.update(diveOf()); }));
    return () => { for (const off of offs) off(); scaleOf = null; };
  }

  // ------------------------------------------------------------------ volume, mute, hold
  function ramp(p, v) { if (ctx) p.setTargetAtTime(v, ctx.currentTime, 0.015); }
  function set(o) {
    if (o.master !== undefined) { vol.master = clamp(+o.master, 0, 1); if (ctx) ramp(master.gain, vol.master * TRIM.master); }
    if (o.music !== undefined) { vol.music = clamp(+o.music, 0, 1); if (ctx) ramp(musicBus.gain, vol.music * TRIM.music); }
    if (o.sfx !== undefined) { vol.sfx = clamp(+o.sfx, 0, 1); if (ctx) ramp(sfxBus.gain, vol.sfx * TRIM.sfx); }
    if (o.muted !== undefined) { muted = !!o.muted; if (ctx) { hold(out.gain, ctx.currentTime); ramp(out.gain, muted ? 0 : 1); } }
    return A;
  }
  // setHeld(true): the game is paused with no sound (a lost graphics context). The context is suspended.
  function setHeld(on) { held = !!on; sync(); }

  // meter(which, out): the peak, the RMS and the longest flat run of the last 2048 samples. which: 'out' | 'pre'.
  // 'pre' is the mix before the limiter. A flat run of 3 or more samples at the ceiling is a clipped wave.
  function meter(which, o = {}) {
    o.peak = 0; o.rms = 0; o.flat = 0;
    if (!ctx) return o;
    const a = which === 'pre' ? tapPre : tapOut;
    a.getFloatTimeDomainData(meterBuf);
    let peak = 0, sum = 0, run = 0, flat = 0;
    for (let i = 0; i < meterBuf.length; i++) {
      const x = meterBuf[i], ax = x < 0 ? -x : x;
      if (ax > peak) peak = ax;
      sum += x * x;
      if (ax >= 0.975) { run++; if (run > flat) flat = run; } else run = 0;
    }
    o.peak = peak; o.rms = Math.sqrt(sum / meterBuf.length); o.flat = flat;
    return o;
  }
  function state() {
    const now = ctx ? ctx.currentTime : 0;
    return {
      supported: !!AC, started: !!ctx, context: ctx ? ctx.state : 'none', failed: failed ? String(failed.message || failed) : null,
      hidden: isHidden(), held, muted, volume: { master: vol.master, music: vol.music, sfx: vol.sfx },
      time: now, song: M.song ? M.song.id : null, wanted: M.wanted, bed: M.bed, intensity: M.intensity, step: M.next,
      voices: pool.total, live: ctx ? pool.live(now + START) : 0, pool: { ...pool.stats }, counts: { ...counts },
      shrink: { active: S.active, ticks: S.ticks, octaves: S.octaves, lastTick: S.lastTick },
      dive: { active: D.active, phase: D.phase, cues: D.cues.slice() },
      latency: ctx ? (ctx.baseLatency || 0) : 0,
    };
  }
  function dispose() {
    detach(); stopTimer();
    if (ctx && ctx.state !== 'closed' && ctx.close) { const p = ctx.close(); if (p && p.catch) p.catch(noop); }
    ctx = null;
  }

  const A = {
    attach, detach, start, play, event, bind, stopAll,
    music, setBed, setIntensity, update: tick,
    shrink, dive, listener, set, setHeld, meter, state, dispose,
    get context() { return ctx; },
    get muted() { return muted; },
    get running() { return running(); },
    get taps() { return { pre: tapPre, out: tapOut }; },
  };
  return A;
}
