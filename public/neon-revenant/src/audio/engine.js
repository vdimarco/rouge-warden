// audio/engine.js: the Web Audio graph, voices, buses, ducking, biome reverb and ambience. Lane N.
//
// Graph (research 06, 10.1):
//   voice -> gain -> pan -> sfx bus -+-> master gain -> low-pass -> limiter -> trim -> destination
//                                    +-> reverb send -> convolver A/B (cross-faded) -> master
//   music bus, amb bus -> duck gain -> master           ui voices -> ui bus -> master
//
// The AudioContext is created inside unlock(), which the game calls from the first user gesture
// (autoplay policy; creating it earlier also logs a console warning in Chromium). Before that,
// every call is safe and silent: registered sounds, bus gains and the biome are kept and applied
// when the context exists. Tests pass an OfflineAudioContext: createAudio({ context }).
//
// Voices are fixed slots (24 sfx + 4 ui). A slot knows when its sound ends, so nothing waits for
// `onended`, and play() makes one object per shot: the AudioBufferSourceNode, which Web Audio
// cannot reuse.

import { AUDIO, TILE } from '../config.js';
import { AUDIO_BUSES } from '../contracts.js';
import { makeImpulse, impulseData, reverbPreset } from './reverb.js';

/** Sample rate the biome buffers are rendered at before a context exists (desktop Chromium opens 48 kHz). */
const PRERENDER_RATE = 48000;

const UI_SLOTS = 4;
const PAN_RANGE_PX = 240, PAN_WIDTH = 0.7;      // research 06, 10.2 "Spatial"
const FALLOFF_TILES = 26;
const STEAL_FADE = 0.006;                        // seconds a stolen voice gets to fade out
const LP_OPEN = 20000;
const POST_LIMITER_GAIN = 0.8;

/** Room tone per first-build biome, used when the biome def has no `ambience` block. */
export const AMBIENCE_PRESETS = Object.freeze({
  undercroft: Object.freeze({ hum: 50,  humGain: 0.50, air: 0.55, lpf: 500,  gust: 0.10, gain: 0.10 }),
  scaffold:   Object.freeze({ hum: 0,   humGain: 0.00, air: 1.00, lpf: 900,  gust: 0.70, gain: 0.09 }),   // wind between towers
  bazaar:     Object.freeze({ hum: 100, humGain: 0.35, air: 0.70, lpf: 1600, gust: 0.25, gain: 0.08 }),   // neon ballast buzz
  foundry:    Object.freeze({ hum: 60,  humGain: 0.80, air: 0.80, lpf: 380,  gust: 0.15, gain: 0.12 }),   // furnace rumble
  foreman:    Object.freeze({ hum: 40,  humGain: 0.70, air: 0.50, lpf: 300,  gust: 0.05, gain: 0.10 }),
  default:    Object.freeze({ hum: 50,  humGain: 0.30, air: 0.60, lpf: 700,  gust: 0.20, gain: 0.08 }),
});

/**
 * A seamless ambience loop: low-passed noise with a slow gust, plus mains hum and its octave.
 * Pure, so node can test it.
 * @returns {Float32Array} mono, `seconds` long, peak about 0.7
 */
export function ambienceData(sampleRate, spec, seconds = 4, seed = 1) {
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  const s = spec || AMBIENCE_PRESETS.default;
  const a = 1 - Math.exp(-2 * Math.PI * Math.max(40, s.lpf || 700) / sampleRate);
  // Whole cycles in the loop, so the hum and the gust have no seam.
  const hum = s.hum > 0 ? Math.round(s.hum * seconds) / seconds : 0;
  let rs = (Math.imul((seed | 0) + 11, 0x9e3779b1) >>> 0) || 1, lp1 = 0, lp2 = 0;
  const TAU = Math.PI * 2;
  const xf = Math.floor(sampleRate * 0.25);
  const noise = new Float32Array(n + xf);
  for (let i = 0; i < n + xf; i++) {
    rs ^= rs << 13; rs >>>= 0; rs ^= rs >>> 17; rs ^= rs << 5; rs >>>= 0;
    lp1 += (rs / 2147483648 - 1 - lp1) * a;
    lp2 += (lp1 - lp2) * a;
    noise[i] = lp2;
  }
  // Cross-fade the first quarter second with the run-out past the end: the loop point is seamless.
  for (let i = 0; i < xf; i++) { const u = i / xf; noise[i] = noise[i] * u + noise[n + i] * (1 - u); }
  let pk = 0;
  for (let i = 0; i < n; i++) { const v = Math.abs(noise[i]); if (v > pk) pk = v; }
  const ng = pk > 0 ? 1 / pk : 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const gust = 1 - (s.gust || 0) * (0.5 + 0.5 * Math.sin(TAU * t / seconds + 1.3));
    let v = noise[i] * ng * (s.air || 0) * gust;
    if (hum > 0) v += (Math.sin(TAU * hum * t) * 0.7 + Math.sin(TAU * hum * 2 * t + 0.6) * 0.3) * (s.humGain || 0);
    out[i] = v;
  }
  pk = 0;
  for (let i = 0; i < n; i++) { const v = Math.abs(out[i]); if (v > pk) pk = v; }
  if (pk > 0) for (let i = 0; i < n; i++) out[i] *= 0.7 / pk;
  return out;
}

/**
 * @typedef {object} Audio
 * @property {() => Promise<void>} unlock
 * @property {(soundId:number, x?:number, y?:number, opts?:{gain?:number, rate?:number, priority?:number, when?:number}) => void} play
 * @property {(x:number, y:number) => void} setListener
 * @property {(bus:'sfx'|'music'|'amb'|'ui', gain:number) => void} setBus
 * @property {(depth:number, hold:number) => void} duck
 * @property {(hz:number, seconds:number) => void} lowpass
 * @property {(def:object) => void} setBiome
 * @property {() => void} suspend
 * @property {() => void} resume
 */

/**
 * @param {{context?: BaseAudioContext}} [opts]  an existing context (tests, OfflineAudioContext)
 * @returns {Audio}
 */
export function createAudio(opts = {}) {
  /** @type {BaseAudioContext|null} */
  let ctx = null;
  let offline = false, userSuspended = false, ready = false;
  const readyFns = [];
  const sounds = [];                 // by sound id
  const slots = [];                  // 0..voices-1 sfx, then UI_SLOTS ui
  const busGain = { sfx: 1, music: 0.7, amb: 1, ui: 0.8 };
  const bus = { sfx: null, music: null, amb: null, ui: null };
  let master = null, lp = null, limiter = null, post = null, duckNode = null, send = null;
  const MASTER_BASE = 0.85;
  let masterLevel = 1;               // the player's VOLUME setting, 0..1; kept before unlock and applied in build()
  const masterGain = () => MASTER_BASE * masterLevel * masterLevel;   // squared: the 10 menu steps sound even
  const conv = [null, null], wet = [null, null];
  let convActive = 0, biomeDef = null, ambSrc = null, ambGain = null;
  let lx = 0, ly = 0, hasListener = false;
  let jit = 0x2545f491;
  const counters = { played: 0, dropped: 0, stolen: 0 };

  function rnd() {       // -1..1, not the sim PRNG: audio jitter must not touch game streams
    jit ^= jit << 13; jit >>>= 0; jit ^= jit >>> 17; jit ^= jit << 5; jit >>>= 0;
    return jit / 2147483648 - 1;
  }

  function build() {
    const c = ctx;
    master = c.createGain(); master.gain.value = masterGain();
    lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = LP_OPEN; lp.Q.value = 0.5;
    limiter = c.createDynamicsCompressor();
    limiter.threshold.value = AUDIO.limiterThresholdDb; limiter.knee.value = 0; limiter.ratio.value = AUDIO.limiterRatio;
    limiter.attack.value = AUDIO.limiterAttackMs / 1000; limiter.release.value = AUDIO.limiterReleaseMs / 1000;
    // Chromium's compressor adds make-up gain (about +3.3 dB at these settings) and lets fast
    // transients through a little over the threshold. The trim after it keeps the output under 1.0.
    post = c.createGain(); post.gain.value = POST_LIMITER_GAIN;
    master.connect(lp); lp.connect(limiter); limiter.connect(post); post.connect(c.destination);

    duckNode = c.createGain(); duckNode.connect(master);
    for (const name of AUDIO_BUSES) { bus[name] = c.createGain(); bus[name].gain.value = busGain[name]; }
    bus.sfx.connect(master); bus.ui.connect(master);
    bus.music.connect(duckNode); bus.amb.connect(duckNode);

    send = c.createGain(); send.gain.value = 0;
    bus.sfx.connect(send);
    for (let i = 0; i < 2; i++) {
      conv[i] = c.createConvolver(); wet[i] = c.createGain(); wet[i].gain.value = 0;
      send.connect(conv[i]); conv[i].connect(wet[i]); wet[i].connect(master);
    }

    const total = AUDIO.voices + UI_SLOTS;
    for (let i = 0; i < total; i++) {
      const gain = c.createGain(), pan = c.createStereoPanner();
      gain.gain.value = 0;
      gain.connect(pan); pan.connect(i < AUDIO.voices ? bus.sfx : bus.ui);
      slots.push({ src: null, gain, pan, sound: -1, start: -1, end: -1, priority: 0, tell: false });
    }
    for (const s of sounds) if (s) makeBuffers(s);
    ready = true;
    if (biomeDef) applyBiome(biomeDef, true);
    for (const fn of readyFns.splice(0)) fn(api);
  }

  function makeBuffers(s) {
    if (!s.f32) return;
    s.buffers = s.f32.map((data) => {
      const b = ctx.createBuffer(1, data.length, s.rate);
      b.getChannelData(0).set(data);
      return b;
    });
    s.f32 = null;
  }

  function register(id, def, variants, sampleRate) {
    const s = {
      f32: variants, buffers: null, rate: sampleRate,
      gain: typeof def.gain === 'number' ? def.gain : 1,
      ui: def.bus === 'ui',
      priority: typeof def.priority === 'number' ? def.priority : 1,
      tell: !!def.tell,
      duckDepth: def.duck ? +def.duck[0] : 0, duckHold: def.duck ? +def.duck[1] : 0,
      jitter: typeof def.jitter === 'number' ? def.jitter : (def.bus === 'ui' ? 0 : 1),
      spatial: def.spatial !== false && def.bus !== 'ui',
      lastStart: -1, next: 0,
    };
    while (sounds.length <= id) sounds.push(null);
    sounds[id] = s;
    if (ctx) makeBuffers(s);
  }

  function canPlay() { return ready && (offline || ctx.state === 'running'); }

  function play(id, x, y, o) {
    if (!canPlay()) return;
    const s = sounds[id];
    if (!s || !s.buffers) return;
    const now = ctx.currentTime;
    const t = o && o.when > now ? o.when : now;
    if (s.lastStart >= 0 && t - s.lastStart < AUDIO.retriggerMs / 1000 && t >= s.lastStart) { counters.dropped++; return; }

    let g = s.gain * (o && typeof o.gain === 'number' ? o.gain : 1);
    let pan = 0;
    if (s.spatial && x !== undefined && y !== undefined && hasListener) {
      const dx = x - lx, dy = y - ly;
      const d = Math.sqrt(dx * dx + dy * dy) / (FALLOFF_TILES * TILE);
      if (d >= 1) return;
      g *= 1 - d;
      pan = dx / PAN_RANGE_PX;
      pan = (pan < -1 ? -1 : pan > 1 ? 1 : pan) * PAN_WIDTH;
    }
    if (!(g > 0.0005)) return;
    const priority = o && typeof o.priority === 'number' ? o.priority : s.priority;

    // Pick a slot: free one, else the same sound's oldest voice when it is at its cap, else steal.
    const lo = s.ui ? AUDIO.voices : 0, hi = s.ui ? AUDIO.voices + UI_SLOTS : AUDIO.voices;
    let free = -1, same = 0, sameOldest = -1, victim = -1;
    for (let i = lo; i < hi; i++) {
      const sl = slots[i];
      if (sl.end <= t) { if (free < 0) free = i; continue; }
      if (sl.sound === id) { same++; if (sameOldest < 0 || sl.start < slots[sameOldest].start) sameOldest = i; }
      if (sl.tell || sl.priority > priority) continue;       // tells are never stolen
      if (victim < 0 || sl.priority < slots[victim].priority || (sl.priority === slots[victim].priority && sl.start < slots[victim].start)) victim = i;
    }
    let index = free, steal = false;
    if (same >= AUDIO.voicesPerSound) {
      if (s.tell) { counters.dropped++; return; }
      index = sameOldest; steal = true;
    } else if (free < 0) {
      if (victim < 0) { counters.dropped++; return; }
      index = victim; steal = true;
    }

    const sl = slots[index];
    let at = t;
    if (steal) {
      counters.stolen++;
      at = t + STEAL_FADE;
      sl.gain.gain.cancelScheduledValues(t);
      sl.gain.gain.setTargetAtTime(0, t, STEAL_FADE / 4);
      if (sl.src) { try { sl.src.stop(at); } catch { /* already stopped */ } }
    }
    const jitter = s.jitter;
    const rate = (o && typeof o.rate === 'number' ? o.rate : 1) * (1 + rnd() * AUDIO.pitchJitter * jitter);
    g *= 1 + rnd() * AUDIO.gainJitter * jitter;
    const buffer = s.buffers[s.next];
    s.next = (s.next + 1) % s.buffers.length;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.connect(sl.gain);
    sl.gain.gain.setValueAtTime(g, at);
    sl.pan.pan.setValueAtTime(pan, at);
    src.start(at);
    sl.src = src; sl.sound = id; sl.start = at; sl.end = at + buffer.duration / rate + 0.005;
    sl.priority = priority; sl.tell = s.tell;
    s.lastStart = t;
    counters.played++;
    if (s.duckDepth > 0) duckAt(s.duckDepth, s.duckHold, at);
  }

  function duckAt(depth, hold, t) {
    const p = duckNode.gain;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(depth, t, AUDIO.duckAttackMs / 1000);
    p.setTargetAtTime(1, t + hold, AUDIO.duckReleaseMs / 1000);
  }

  // Reverb impulse and ambience loop of a biome, rendered ahead of the first gesture (round-2
  // code finding 4: the two renders are 30 to 40 ms of main thread, and unlock() runs inside the
  // player's first key press). One entry: the biome asked for last.
  const pre = { key: '', rate: 0, impulse: null, ambience: null, timer: 0 };
  function biomeSpecs(def) {
    return { r: def.reverb || reverbPreset(def.id), a: def.ambience || AMBIENCE_PRESETS[def.id] || AMBIENCE_PRESETS.default };
  }
  function biomeKey(def, rate) { const s = biomeSpecs(def); return rate + '|' + JSON.stringify(s.r) + '|' + JSON.stringify(s.a); }
  function prerender(def, rate) {
    const key = biomeKey(def, rate);
    if (pre.key === key) return;
    const s = biomeSpecs(def);
    pre.impulse = impulseData(rate, s.r.rt60, s.r.preDelay, s.r.darkness, 1);
    pre.ambience = ambienceData(rate, s.a, 4, 1);
    pre.key = key; pre.rate = rate;
  }
  function schedulePrerender(def) {
    if (typeof setTimeout !== 'function') return;
    if (pre.timer) clearTimeout(pre.timer);
    // After the current task, so neither boot nor a key handler pays for it. 48 kHz is what
    // desktop Chromium opens; another rate is a cache miss and renders at unlock as before.
    pre.timer = setTimeout(() => { pre.timer = 0; try { prerender(def, ctx ? ctx.sampleRate : PRERENDER_RATE); } catch { /* render at unlock instead */ } }, 0);
  }

  function applyBiome(def, instant) {
    const t = ctx.currentTime;
    const r = def.reverb || reverbPreset(def.id);
    const hit = pre.key === biomeKey(def, ctx.sampleRate);
    const tc = instant ? 0.001 : 0.3;               // about 1 s to settle (research 10.4)
    const idle = 1 - convActive;
    if (hit) {
      const ib = ctx.createBuffer(2, pre.impulse[0].length, ctx.sampleRate);
      ib.getChannelData(0).set(pre.impulse[0]); ib.getChannelData(1).set(pre.impulse[1]);
      conv[idle].buffer = ib;
    } else conv[idle].buffer = makeImpulse(ctx, r.rt60, r.preDelay, r.darkness);
    wet[idle].gain.setTargetAtTime(1, t, tc);
    wet[convActive].gain.setTargetAtTime(0, t, tc);
    convActive = idle;
    send.gain.setTargetAtTime(typeof r.send === 'number' ? r.send : 0.16, t, tc);

    const a = def.ambience || AMBIENCE_PRESETS[def.id] || AMBIENCE_PRESETS.default;
    if (ambSrc) {
      ambGain.gain.setTargetAtTime(0, t, 0.3);
      try { ambSrc.stop(t + 1.5); } catch { /* already stopped */ }
    }
    const data = hit ? pre.ambience : ambienceData(ctx.sampleRate, a, 4, 1);
    const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buf.getChannelData(0).set(data);
    ambSrc = ctx.createBufferSource(); ambSrc.buffer = buf; ambSrc.loop = true;
    ambGain = ctx.createGain(); ambGain.gain.value = 0;
    ambSrc.connect(ambGain); ambGain.connect(bus.amb);
    ambGain.gain.setTargetAtTime(typeof a.gain === 'number' ? a.gain : 0.08, t, instant ? 0.05 : 0.4);
    ambSrc.start(t);
  }

  function onVisibility() {
    if (!ctx || offline) return;
    if (document.hidden) ctx.suspend();
    else if (!userSuspended) ctx.resume();
  }

  const api = {
    /** Create or resume the context. Call inside the first user gesture. Safe to call again. */
    unlock() {
      if (ready && (offline || ctx.state === 'running')) return Promise.resolve();
      if (!ctx) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) return Promise.resolve();           // no Web Audio: the game runs silent
        ctx = new AC({ latencyHint: 'interactive' });
        build();
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
      }
      // resume() is asked for on every call and never latched: a resume the browser refused
      // (no user activation yet) must not block the next gesture's attempt (round-2 code finding 11).
      if (ctx.state === 'suspended' && !userSuspended && !offline) {
        return ctx.resume().catch(() => {});
      }
      return Promise.resolve();
    },
    /** True once the context exists and runs: the caller may then drop its gesture listeners. */
    get running() { return ready && (offline || ctx.state === 'running'); },

    play,

    setListener(x, y) { lx = x; ly = y; hasListener = true; },

    setBus(name, gain) {
      if (!(name in busGain)) return;
      busGain[name] = gain < 0 ? 0 : gain;
      if (ready) bus[name].gain.setTargetAtTime(busGain[name], ctx.currentTime, 0.02);
    },

    /** Dip music and ambience to `depth` (a gain, 0..1), hold, then release. SFX are not ducked. */
    duck(depth, hold) {
      if (!canPlay()) return;
      duckAt(depth === undefined ? AUDIO.duckDepth : depth, hold === undefined ? 0.12 : hold, ctx.currentTime);
    },

    /**
     * Master low-pass. seconds > 0: dip to `hz` and open again, the whole move takes `seconds`
     * (hurt effect). seconds 0 or absent: go to `hz` and stay (pause menu); lowpass(20000) opens it.
     */
    lowpass(hz, seconds) {
      if (!canPlay()) return;
      const t = ctx.currentTime, f = lp.frequency;
      const target = hz < 40 ? 40 : hz > LP_OPEN ? LP_OPEN : hz;
      f.cancelScheduledValues(t);
      f.setTargetAtTime(target, t, 0.03);
      if (seconds > 0) f.setTargetAtTime(LP_OPEN, t + seconds * 0.35, seconds * 0.2);
    },

    /** Reverb and ambience of a biome: def.reverb {rt60, preDelay, darkness, send} and def.ambience, or presets by def.id. */
    setBiome(def) {
      if (!def) return;
      biomeDef = def;
      if (ready) applyBiome(def, false);
      else schedulePrerender(def);
    },

    /** The player's VOLUME setting, 0..1 (0 is silent). Safe before unlock; applied when the graph is built. */
    setMasterVolume(v) {
      masterLevel = Math.max(0, Math.min(1, Number(v) || 0));
      if (!master) return;
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      if (ctx.state === 'running') master.gain.setTargetAtTime(masterGain(), t, 0.02);   // a short fade: no click
      else master.gain.value = masterGain();
    },
    get masterVolume() { return masterLevel; },

    suspend() { userSuspended = true; if (ctx && !offline) ctx.suspend(); },
    resume() { userSuspended = false; if (ctx && !offline && !(typeof document !== 'undefined' && document.hidden)) ctx.resume(); },

    // --- beyond the contract: used by bank.js, music.js and the tests ---

    /** bank.js: samples of one sound. Buffers are made now or at unlock. */
    register,
    /** The context, or null before unlock. */
    get ctx() { return ctx; },
    get ready() { return ready; },
    /** Input node of a bus, for music.js. Null before unlock. */
    input(name) { return bus[name] || null; },
    /** Run fn(audio) when the graph exists (now, if it already does). */
    /**
     * Render the reverb impulse and ambience of a biome now, so a later setBiome(def) with the
     * same def costs no render. Call it off the frame (idle time, or when an exit portal comes
     * into view) for the next biome.
     */
    prewarmBiome(def) { if (def) prerender(def, ctx ? ctx.sampleRate : PRERENDER_RATE); },

    onReady(fn) { if (ready) fn(api); else readyFns.push(fn); },
    /** Fade out every sfx and ui voice (scene change). */
    stopAll() {
      if (!ready) return;
      const t = ctx.currentTime;
      for (const sl of slots) {
        if (sl.end <= t) continue;
        sl.gain.gain.cancelScheduledValues(t);
        sl.gain.gain.setTargetAtTime(0, t, 0.01);
        if (sl.src) { try { sl.src.stop(t + 0.06); } catch { /* already stopped */ } }
        sl.end = t + 0.06;
      }
    },
    stats() {
      let voices = 0;
      const t = ctx ? ctx.currentTime : 0;
      for (const sl of slots) if (sl.end > t) voices++;
      let n = 0;
      for (const s of sounds) if (s) n++;
      return { state: ctx ? ctx.state : 'none', sampleRate: ctx ? ctx.sampleRate : 0, voices, sounds: n, played: counters.played, dropped: counters.dropped, stolen: counters.stolen };
    },
  };

  if (opts.context) {
    ctx = opts.context;
    offline = typeof ctx.startRendering === 'function';
    build();
  }
  return api;
}
