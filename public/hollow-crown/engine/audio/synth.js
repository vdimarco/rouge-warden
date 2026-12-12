// sfxr-style sound patches, baked to AudioBuffers with OfflineAudioContext.
// Idea from sfxr (DrPetter, 2007) and jsfxr: a few oscillator, envelope, slide and filter
// parameters describe a sound; here each one maps onto a small WebAudio node graph.
//
// Patch: { wave, freq, gain, env: { a, d, s, hold, r }, slide: { to, time }, vibrato: { rate, depth },
//          lp: { freq, q, to }, hp: { freq, q, to }, crush, delay, max, bus, layers: [patch] }
// Times in seconds, freq in Hz, vibrato depth in semitones, crush in bits (1..16).
// `layers` are sub-patches mixed in (a hit = noise burst + low thump + ring). `delay` offsets a layer.
// `max` (voices of this sound) and `bus` are read by engine.js at play time.

export const WAVES = ['square', 'saw', 'sine', 'triangle', 'noise'];
export const BUSES = ['sfx', 'ui', 'music', 'ambience'];
export const SAMPLE_RATE = 44100;
const MAX_LEN = 8; // seconds

const KEYS = new Set(['wave', 'freq', 'gain', 'env', 'slide', 'vibrato', 'lp', 'hp', 'crush', 'delay', 'max', 'bus', 'layers', 'name']);
const ENV_KEYS = new Set(['a', 'd', 's', 'hold', 'r']);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// Returns a list of 'path: problem' strings; empty when the patch is good.
export function validatePatch(p, path = 'patch') {
  const errs = [];
  const bad = (k, msg) => errs.push(path + (k ? '.' + k : '') + ': ' + msg);
  if (!p || typeof p !== 'object' || Array.isArray(p)) { bad('', 'must be an object'); return errs; }
  for (const k of Object.keys(p)) if (!KEYS.has(k)) bad(k, 'unknown key');
  const num = (k, v, lo, hi) => {
    if (!isNum(v) || v < lo || v > hi) bad(k, `must be a number in [${lo}, ${hi}]`);
  };
  const hasLayers = Array.isArray(p.layers) && p.layers.length > 0;
  if (p.wave === undefined) { if (!hasLayers) bad('', 'needs a wave or layers'); }
  else if (!WAVES.includes(p.wave)) bad('wave', 'must be one of ' + WAVES.join(', '));
  if (p.freq !== undefined) num('freq', p.freq, 1, 20000);
  if (p.gain !== undefined) num('gain', p.gain, 0, 2);
  if (p.delay !== undefined) num('delay', p.delay, 0, MAX_LEN);
  if (p.max !== undefined && (!Number.isInteger(p.max) || p.max < 1 || p.max > 32)) bad('max', 'must be an integer in [1, 32]');
  if (p.bus !== undefined && !BUSES.includes(p.bus)) bad('bus', 'must be one of ' + BUSES.join(', '));
  if (p.crush !== undefined && (!Number.isInteger(p.crush) || p.crush < 1 || p.crush > 16)) bad('crush', 'must be an integer in [1, 16]');
  const obj = (k) => {
    const v = p[k];
    if (v === undefined) return null;
    if (!v || typeof v !== 'object' || Array.isArray(v)) { bad(k, 'must be an object'); return null; }
    return v;
  };
  const env = obj('env');
  if (env) {
    for (const k of Object.keys(env)) if (!ENV_KEYS.has(k)) bad('env.' + k, 'unknown key');
    for (const k of ['a', 'd', 'hold', 'r']) if (env[k] !== undefined) num('env.' + k, env[k], 0, MAX_LEN);
    if (env.s !== undefined) num('env.s', env.s, 0, 1);
  }
  const slide = obj('slide');
  if (slide) {
    for (const k of Object.keys(slide)) if (k !== 'to' && k !== 'time') bad('slide.' + k, 'unknown key');
    num('slide.to', slide.to, 1, 20000);
    if (slide.time !== undefined) num('slide.time', slide.time, 0.001, MAX_LEN);
  }
  const vib = obj('vibrato');
  if (vib) {
    for (const k of Object.keys(vib)) if (k !== 'rate' && k !== 'depth') bad('vibrato.' + k, 'unknown key');
    num('vibrato.rate', vib.rate, 0.1, 40);
    num('vibrato.depth', vib.depth, 0, 12);
  }
  for (const f of ['lp', 'hp']) {
    const o = obj(f);
    if (!o) continue;
    for (const k of Object.keys(o)) if (k !== 'freq' && k !== 'q' && k !== 'to') bad(f + '.' + k, 'unknown key');
    num(f + '.freq', o.freq, 10, 20000);
    if (o.to !== undefined) num(f + '.to', o.to, 10, 20000);
    if (o.q !== undefined) num(f + '.q', o.q, 0.0001, 30);
  }
  if (p.layers !== undefined) {
    if (!Array.isArray(p.layers)) bad('layers', 'must be an array');
    else p.layers.forEach((l, i) => { errs.push(...validatePatch(l, `${path}.layers[${i}]`)); });
  }
  return errs;
}

// Length of the sound in seconds, layers included, capped at 8 s.
export function patchLength(p) {
  let len = 0;
  if (p.wave) {
    const e = p.env || {};
    len = (e.a || 0) + (e.d ?? 0.2) + (e.hold || 0) + (e.r || 0);
  }
  for (const l of p.layers || []) len = Math.max(len, (l.delay || 0) + patchLength(l));
  return Math.min(MAX_LEN, len);
}

// Noise buffers, one per context and hold length. Sample-and-hold at `freq` gives sfxr's crunchy noise.
const noiseCache = new WeakMap();
function noiseBuffer(ctx, freq) {
  let m = noiseCache.get(ctx);
  if (!m) { m = new Map(); noiseCache.set(ctx, m); }
  const hold = freq ? Math.max(1, Math.round(ctx.sampleRate / freq)) : 1;
  let b = m.get(hold);
  if (b) return b;
  const n = ctx.sampleRate; // 1 s, looped
  b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  let s = 0x9e3779b9 ^ hold, v = 0;
  for (let i = 0; i < n; i++) {
    if (i % hold === 0) {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5; // xorshift32, fixed seed: bakes are repeatable
      v = ((s >>> 0) / 4294967296) * 2 - 1;
    }
    d[i] = v;
  }
  m.set(hold, b);
  return b;
}

const crushCurves = new Map();
function crushCurve(bits) {
  let c = crushCurves.get(bits);
  if (c) return c;
  const steps = 2 ** (bits - 1), n = 1024;
  c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.round(x * steps) / steps;
  }
  crushCurves.set(bits, c);
  return c;
}

// Builds one patch (and its layers) into ctx, starting at t0, into dest.
// opts.ratio scales every pitch (music notes); opts.gain scales the level; opts.hold adds sustain time.
// Returns the end time. Works on a live AudioContext too.
export function schedulePatch(ctx, p, dest, t0, opts = {}) {
  let end = t0;
  const g0 = (p.gain ?? 1) * (opts.gain ?? 1);
  if (p.wave) {
    const e = p.env || {};
    const a = e.a || 0, d = e.d ?? 0.2, s = e.s ?? 0, hold = (e.hold || 0) + (opts.hold || 0), r = e.r || 0;
    const ratio = opts.ratio ?? 1;
    const base = (p.freq ?? 440) * ratio;
    const t1 = t0 + a, t2 = t1 + d, t3 = t2 + hold, t4 = t3 + r;
    end = t4;
    let src;
    if (p.wave === 'noise') {
      src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx, p.freq);
      src.loop = true;
      src.playbackRate.setValueAtTime(ratio, t0);
      if (p.slide) {
        const to = p.slide.to / (p.freq ?? 440) * ratio;
        src.playbackRate.exponentialRampToValueAtTime(Math.max(0.01, to), t0 + (p.slide.time ?? (t4 - t0)));
      }
    } else {
      src = ctx.createOscillator();
      src.type = p.wave === 'saw' ? 'sawtooth' : p.wave;
      src.frequency.setValueAtTime(base, t0);
      if (p.slide) src.frequency.exponentialRampToValueAtTime(p.slide.to * ratio, t0 + (p.slide.time ?? (t4 - t0)));
    }
    let node = src;
    if (p.vibrato) {
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = p.vibrato.rate;
      depth.gain.value = p.vibrato.depth * 100; // cents
      lfo.connect(depth).connect(src.detune);
      lfo.start(t0); lfo.stop(t4 + 0.01);
    }
    for (const [k, type] of [['hp', 'highpass'], ['lp', 'lowpass']]) {
      const f = p[k];
      if (!f) continue;
      const bq = ctx.createBiquadFilter();
      bq.type = type;
      bq.Q.value = f.q ?? 0.707;
      bq.frequency.setValueAtTime(f.freq, t0);
      if (f.to) bq.frequency.exponentialRampToValueAtTime(f.to, t4);
      node = node.connect(bq);
    }
    if (p.crush) {
      const ws = ctx.createWaveShaper();
      ws.curve = crushCurve(p.crush);
      node = node.connect(ws);
    }
    const env = ctx.createGain();
    const gp = env.gain;
    gp.setValueAtTime(0, t0);
    gp.linearRampToValueAtTime(g0, Math.max(t1, t0 + 0.001));
    gp.linearRampToValueAtTime(g0 * s, t2);
    gp.setValueAtTime(g0 * s, t3);
    gp.linearRampToValueAtTime(0, t4);
    node.connect(env).connect(dest);
    src.start(t0);
    src.stop(t4 + 0.01);
  }
  for (const l of p.layers || []) {
    end = Math.max(end, schedulePatch(ctx, l, dest, t0 + (l.delay || 0), { ratio: opts.ratio, gain: g0, hold: opts.hold }));
  }
  return end;
}

function getOffline() {
  const O = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!O) throw new Error('synth: OfflineAudioContext is not available');
  return O;
}

// Bakes one patch to a mono AudioBuffer. opts: { sampleRate, ratio, name }.
export function bake(patch, opts = {}) {
  const errs = validatePatch(patch, opts.name || patch?.name || 'patch');
  if (errs.length) return Promise.reject(new Error('bad patch: ' + errs.join('; ')));
  const O = getOffline();
  const sr = opts.sampleRate || SAMPLE_RATE;
  const len = Math.max(0.01, patchLength(patch)) + 0.02;
  const ctx = new O(1, Math.ceil(len * sr), sr);
  schedulePatch(ctx, patch, ctx.destination, 0, { ratio: opts.ratio });
  return ctx.startRendering();
}

// Bakes a map { id: patch } (or an array) in parallel. Resolves to the same shape with AudioBuffers.
// All patches are checked first, so one bad patch fails before any work starts.
export async function bakeAll(patches, opts = {}) {
  const entries = Array.isArray(patches) ? patches.map((p, i) => [i, p]) : Object.entries(patches);
  const errs = [];
  for (const [id, p] of entries) errs.push(...validatePatch(p, String(id)));
  if (errs.length) throw new Error('bad patches: ' + errs.join('; '));
  const bufs = await Promise.all(entries.map(([id, p]) => bake(p, { ...opts, name: String(id) })));
  if (Array.isArray(patches)) return bufs;
  const out = {};
  entries.forEach(([id], i) => { out[id] = bufs[i]; });
  return out;
}
