// Ambience: looped, filtered noise beds plus sparse grains (a cricket, a chime, a bubble).
// Bed data (game/audio/beds.js owns the real beds):
// { id: { noise: 'white' | 'pink' | 'brown', lp, hp, q, gain, wobble: { rate, depth },
//         grains: [{ patch, every: [min, max] s, gain: [min, max], pitch: [min, max] }] } }
// Pink noise: Paul Kellet's economy filter (musicdsp.org, "pink noise" 1999).
// Brown noise: leaky integrated white noise.
import { bakeAll, validatePatch } from './synth.js';

const BED_LEN = 3; // seconds of looped noise

function noiseData(color, n, seed) {
  const d = new Float32Array(n);
  let s = seed >>> 0 || 1;
  const white = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) / 4294967296) * 2 - 1; };
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = white();
    if (color === 'pink') {
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    } else if (color === 'brown') {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else d[i] = w * 0.5;
  }
  // Cross-fade the ends so the loop has no click.
  const f = Math.min(2048, n >> 3);
  for (let i = 0; i < f; i++) {
    const k = i / f;
    d[i] = d[i] * k + d[n - f + i] * (1 - k);
  }
  return d.subarray(0, n - f);
}

export function validateBed(b, path = 'bed') {
  const errs = [];
  if (!b || typeof b !== 'object') return [path + ': must be an object'];
  if (b.noise !== undefined && !['white', 'pink', 'brown'].includes(b.noise)) errs.push(path + '.noise: must be white, pink or brown');
  for (const k of ['lp', 'hp']) if (b[k] !== undefined && !(b[k] >= 10 && b[k] <= 20000)) errs.push(`${path}.${k}: must be a number in [10, 20000]`);
  (b.grains || []).forEach((g, i) => {
    errs.push(...validatePatch(g.patch, `${path}.grains[${i}].patch`));
    if (!Array.isArray(g.every) || !(g.every[0] > 0) || !(g.every[1] >= g.every[0])) errs.push(`${path}.grains[${i}].every: must be [min, max] seconds`);
  });
  return errs;
}

// opts.timer as in music.js.
export function createAmbience(audio, beds, opts = {}) {
  const timer = opts.timer || { set: (f, ms) => setInterval(f, ms), clear: (id) => clearInterval(id) };
  const errs = [];
  for (const [id, b] of Object.entries(beds)) errs.push(...validateBed(b, id));
  if (errs.length) throw new Error('bad beds: ' + errs.join('; '));
  const mix = {};
  const live = {}; // id -> { gain, src, grains }
  let built = null, timerId = null;
  const rng = audio.rng;

  async function build() {
    const ctx = audio.ctx;
    const patches = {};
    for (const [id, b] of Object.entries(beds)) (b.grains || []).forEach((g, i) => { patches[id + '#' + i] = g.patch; });
    const bufs = await bakeAll(patches);
    let seed = 7;
    for (const [id, b] of Object.entries(beds)) {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(audio.bus('ambience'));
      let src = null;
      if (b.noise) {
        const data = noiseData(b.noise, Math.round(BED_LEN * ctx.sampleRate), seed += 101);
        const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
        buf.copyToChannel(data, 0);
        src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        let node = src;
        for (const [k, type] of [['hp', 'highpass'], ['lp', 'lowpass']]) {
          if (!b[k]) continue;
          const f = ctx.createBiquadFilter();
          f.type = type; f.frequency.value = b[k]; f.Q.value = b.q ?? 0.707;
          node = node.connect(f);
        }
        const level = ctx.createGain();
        level.gain.value = b.gain ?? 1;
        if (b.wobble) {
          // Slow swell, like wind or a crowd of frogs breathing.
          const lfo = ctx.createOscillator(), depth = ctx.createGain();
          lfo.frequency.value = b.wobble.rate;
          depth.gain.value = (b.gain ?? 1) * b.wobble.depth;
          lfo.connect(depth).connect(level.gain);
          lfo.start();
        }
        node.connect(level).connect(g);
        src.start();
      }
      const grains = (b.grains || []).map((gr, i) => ({ ...gr, buf: bufs[id + '#' + i], next: 0 }));
      live[id] = { gain: g, src, grains };
      if (mix[id] !== undefined) g.gain.value = mix[id];
    }
    timerId = timer.set(tickGrains, 100);
  }

  function tickGrains() {
    if (audio.state !== 'running') return;
    const ctx = audio.ctx, t = ctx.currentTime;
    for (const [id, L] of Object.entries(live)) {
      if (!(mix[id] > 0.01)) continue;
      for (const g of L.grains) {
        if (g.next === 0) g.next = t + rng.range(g.every[0], g.every[1]);
        if (t + 0.15 < g.next) continue;
        const src = ctx.createBufferSource();
        src.buffer = g.buf;
        src.playbackRate.value = g.pitch ? rng.range(g.pitch[0], g.pitch[1]) : 1;
        const v = ctx.createGain();
        v.gain.value = g.gain ? rng.range(g.gain[0], g.gain[1]) : 1;
        src.connect(v).connect(L.gain);
        src.onended = () => v.disconnect();
        src.start(Math.max(t, g.next));
        g.next = Math.max(t, g.next) + rng.range(g.every[0], g.every[1]);
      }
    }
  }

  const ensure = () => { if (!built && audio.unlocked) built = build(); return built; };
  audio.on((ev) => { if (ev === 'unlock') ensure(); });
  ensure();

  return {
    mix,
    get ready() { return ensure() || Promise.resolve(); },
    // Sets the listed beds' gains (0..1). Beds not listed keep their gain.
    setMix(m, fade = 1.5) {
      for (const [id, v] of Object.entries(m)) {
        if (!(id in beds)) throw new Error('ambience: no bed ' + id);
        mix[id] = v;
        const L = live[id];
        if (L) {
          const t = audio.ctx.currentTime;
          L.gain.gain.cancelScheduledValues(t);
          L.gain.gain.setTargetAtTime(v, t, fade / 3);
        }
      }
    },
    stop() {
      if (timerId !== null) timer.clear(timerId);
      timerId = null;
      for (const L of Object.values(live)) { try { L.src && L.src.stop(); } catch (e) { /* stopped */ } L.gain.disconnect(); }
    },
  };
}
