// audio/sfxr.js: sound effect generators. Lane N.
// Pure functions, no Web Audio, so they run in node and in the browser.
//
//   renderSfx(params, sampleRate)            one sfxr layer            -> Float32Array
//   renderLayer(layer, sampleRate)           sfxr | burst | tone layer -> Float32Array
//   renderSound(def, sampleRate, variant)    1 to 3 layers mixed, normalised, trimmed -> Float32Array
//
// The sfxr layer is the model of Tomas Pettersson's sfxr with the jsfxr mappings (research file
// 06, section 10.2). It is computed at 44100 Hz with 8x oversampling, as the original, and then
// resampled to `sampleRate`, so a parameter set sounds the same at 44.1 and 48 kHz.
// Noise comes from a seeded generator: the same params give the same samples, every run.
//
// Two extra layer kinds cover what sfxr does badly (section 10.2 "extend beyond sfxr"):
//   burst: noise through a swept band-pass (whooshes, clicks, debris)
//   tone:  a sine or triangle with an exponential pitch glide (thumps, bells)
// Both use plain units (Hz, seconds).

const SFXR_RATE = 44100;
const OVERSAMPLE = 8;
const MAX_SECONDS = 3;

/** Wave shapes of the sfxr layer. */
export const WAVES = Object.freeze(['square', 'saw', 'sine', 'noise', 'triangle']);

/**
 * @typedef {object} SfxParams   one sfxr layer; every field optional, 0..1 unless noted
 * @property {'sfxr'} [kind]
 * @property {'square'|'saw'|'sine'|'noise'|'triangle'} [wave]
 * @property {number} [attack] @property {number} [sustain] @property {number} [punch] @property {number} [decay]
 * @property {number} [freq] @property {number} [freqLimit]
 * @property {number} [freqRamp]  -1..1  @property {number} [freqDramp] -1..1
 * @property {number} [vibStrength] @property {number} [vibSpeed]
 * @property {number} [arpMod] -1..1 @property {number} [arpSpeed]
 * @property {number} [duty] @property {number} [dutyRamp] -1..1
 * @property {number} [repeat]
 * @property {number} [flanger] -1..1 @property {number} [flangerRamp] -1..1
 * @property {number} [lpf] 1 = off @property {number} [lpfRamp] -1..1 @property {number} [lpfRes]
 * @property {number} [hpf] @property {number} [hpfRamp] -1..1
 * @property {number} [gain]  layer gain in the mix, default 1
 * @property {number} [delay] seconds before the layer starts, default 0
 * @property {number} [seed]  noise seed, default 1
 */

// Authoring helpers: plain units to sfxr slider values. Used by tools/tests/N/build-bank.mjs.
/** Base frequency in Hz to the `freq` slider. */
export function hzToFreq(hz) { return Math.sqrt(Math.max(0, hz / (SFXR_RATE * OVERSAMPLE / 100) - 0.001)); }
/** Envelope stage length in seconds to an attack / sustain / decay slider. */
export function secToEnv(sec) { return Math.sqrt(Math.max(0, sec) * SFXR_RATE / 100000); }
/** Slide slider that multiplies the frequency by `ratio` over `sec` seconds. */
export function slideFor(ratio, sec) { return Math.cbrt(100 * Math.log(ratio) / (SFXR_RATE * sec)); }
/** Low-pass cutoff in Hz to the `lpf` slider (the model tops out near 5.6 kHz; 1 means off). */
export function hzToLpf(hz) { return Math.min(0.999, Math.cbrt(hz / 5615)); }
/** High-pass cutoff in Hz to the `hpf` slider. */
export function hzToHpf(hz) { return Math.min(1, Math.sqrt(hz / 5615)); }

function num(v, d) { return typeof v === 'number' && v === v ? v : d; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/** xorshift32 step. State is a non-zero u32. */
function xs(s) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; return s >>> 0; }
function seedOf(v) { const s = (Math.imul((num(v, 1) | 0) + 0x9e3779b9, 0x85ebca6b) ^ 0x5bd1e995) >>> 0; return s || 0x1234567; }

function resample(src, n, fromRate, toRate) {
  if (fromRate === toRate) return src.length === n ? src : src.slice(0, n);
  const m = Math.max(1, Math.floor(n * toRate / fromRate));
  const out = new Float32Array(m);
  const k = fromRate / toRate;
  for (let i = 0; i < m; i++) {
    const p = i * k, j = p | 0, f = p - j;
    const a = src[j], b = j + 1 < n ? src[j + 1] : 0;
    out[i] = a + (b - a) * f;
  }
  return out;
}

/**
 * One sfxr layer.
 * @param {SfxParams} params
 * @param {number} sampleRate
 * @returns {Float32Array} mono samples, not normalised
 */
export function renderSfx(params, sampleRate) {
  const p = params || {};
  const rate = num(sampleRate, SFXR_RATE);
  let wave = WAVES.indexOf(p.wave || 'square');
  if (wave < 0) wave = 0;

  const pBase = clamp(num(p.freq, 0.3), 0, 1), pLimit = clamp(num(p.freqLimit, 0), 0, 1);
  const pRamp = clamp(num(p.freqRamp, 0), -1, 1), pDramp = clamp(num(p.freqDramp, 0), -1, 1);
  const pDuty = clamp(num(p.duty, 0), 0, 1), pDutyRamp = clamp(num(p.dutyRamp, 0), -1, 1);
  const pArpMod = clamp(num(p.arpMod, 0), -1, 1), pArpSpeed = clamp(num(p.arpSpeed, 0), 0, 1);
  const pRepeat = clamp(num(p.repeat, 0), 0, 1);
  const pLpf = clamp(num(p.lpf, 1), 0, 1), pHpf = clamp(num(p.hpf, 0), 0, 1);

  // Values that a repeat resets.
  let period, periodMax, periodMult, periodMultSlide, duty, dutySlide, arpMult, arpTime;
  const useLimit = pLimit > 0;
  function reset() {
    period = 100 / (pBase * pBase + 0.001);
    periodMax = 100 / (pLimit * pLimit + 0.001);
    periodMult = 1 - pRamp * pRamp * pRamp * 0.01;
    periodMultSlide = -pDramp * pDramp * pDramp * 0.000001;
    duty = 0.5 - pDuty * 0.5;
    dutySlide = -pDutyRamp * 0.00005;
    arpMult = pArpMod >= 0 ? 1 - pArpMod * pArpMod * 0.9 : 1 + pArpMod * pArpMod * 10;
    arpTime = pArpSpeed === 1 ? 0 : Math.floor((1 - pArpSpeed) * (1 - pArpSpeed) * 20000 + 32);
    if (pArpMod === 0) arpTime = 0;
  }
  reset();

  let fltw = pLpf * pLpf * pLpf * 0.1;
  const lowpassOn = pLpf < 1;
  const fltwD = 1 + clamp(num(p.lpfRamp, 0), -1, 1) * 0.0001;
  const res = clamp(num(p.lpfRes, 0), 0, 1);
  let fltdmp = 5 / (1 + res * res * 20) * (0.01 + fltw);
  if (fltdmp > 0.8) fltdmp = 0.8;
  let flthp = pHpf * pHpf * 0.1;
  const flthpD = 1 + clamp(num(p.hpfRamp, 0), -1, 1) * 0.0003;
  const vibSpeed = Math.pow(clamp(num(p.vibSpeed, 0), 0, 1), 2) * 0.01;
  const vibAmp = clamp(num(p.vibStrength, 0), 0, 1) * 0.5;
  const sq = (v) => Math.floor(clamp(num(v, 0), 0, 1) * clamp(num(v, 0), 0, 1) * 100000);
  const envLen0 = sq(p.attack), envLen1 = sq(num(p.sustain, 0.2)), envLen2 = sq(num(p.decay, 0.3));
  const punch = clamp(num(p.punch, 0), 0, 1);
  const pFl = clamp(num(p.flanger, 0), -1, 1), pFlRamp = clamp(num(p.flangerRamp, 0), -1, 1);
  let flOffset = pFl * pFl * 1020 * (pFl < 0 ? -1 : 1);
  const flSlide = pFlRamp * pFlRamp * (pFlRamp < 0 ? -1 : 1);
  const repeatTime = pRepeat === 0 ? 0 : Math.floor((1 - pRepeat) * (1 - pRepeat) * 20000 + 32);

  const total = Math.min(envLen0 + envLen1 + envLen2, SFXR_RATE * MAX_SECONDS);
  const buf = new Float32Array(total + 1);
  const noise = new Float32Array(32);
  const flBuf = new Float32Array(1024);
  let rs = seedOf(p.seed);
  for (let i = 0; i < 32; i++) { rs = xs(rs); noise[i] = rs / 2147483648 - 1; }

  let phase = 0, fltp = 0, fltdp = 0, fltphp = 0, vibPhase = 0, ipp = 0;
  let stage = 0, envElapsed = 0, sinceRepeat = 0, n = 0;
  const TAU = Math.PI * 2;

  for (let t = 0; n < total; t++) {
    if (repeatTime !== 0 && ++sinceRepeat >= repeatTime) { sinceRepeat = 0; reset(); }
    if (arpTime !== 0 && t >= arpTime) { arpTime = 0; period *= arpMult; }

    periodMult += periodMultSlide;
    period *= periodMult;
    if (period > periodMax) { period = periodMax; if (useLimit) break; }
    let rf = period;
    if (vibAmp > 0) { vibPhase += vibSpeed; rf = period * (1 + Math.sin(vibPhase) * vibAmp); }
    let iperiod = Math.floor(rf);
    if (iperiod < OVERSAMPLE) iperiod = OVERSAMPLE;

    duty += dutySlide;
    if (duty < 0) duty = 0; else if (duty > 0.5) duty = 0.5;

    let len = stage === 0 ? envLen0 : stage === 1 ? envLen1 : envLen2;
    while (++envElapsed > len) {
      envElapsed = 0;
      if (++stage > 2) break;
      len = stage === 1 ? envLen1 : envLen2;
    }
    if (stage > 2) break;
    const ef = len > 0 ? envElapsed / len : 0;
    const env = stage === 0 ? ef : stage === 1 ? 1 + (1 - ef) * 2 * punch : 1 - ef;

    flOffset += flSlide;
    let iphase = Math.abs(Math.floor(flOffset));
    if (iphase > 1023) iphase = 1023;

    if (flthpD !== 1) { flthp *= flthpD; if (flthp < 0.00001) flthp = 0.00001; else if (flthp > 0.1) flthp = 0.1; }

    let sample = 0;
    for (let si = 0; si < OVERSAMPLE; si++) {
      phase++;
      if (phase >= iperiod) {
        phase %= iperiod;
        if (wave === 3) for (let i = 0; i < 32; i++) { rs = xs(rs); noise[i] = rs / 2147483648 - 1; }
      }
      const fp = phase / iperiod;
      let s;
      if (wave === 0) s = fp < duty ? 0.5 : -0.5;
      else if (wave === 1) s = 1 - fp * 2;
      else if (wave === 2) s = Math.sin(fp * TAU);
      else if (wave === 3) s = noise[(phase * 32 / iperiod) | 0];
      else s = fp < 0.5 ? fp * 4 - 1 : 3 - fp * 4;

      const pp = fltp;
      fltw *= fltwD;
      if (fltw < 0) fltw = 0; else if (fltw > 0.1) fltw = 0.1;
      if (lowpassOn) { fltdp += (s - fltp) * fltw; fltdp -= fltdp * fltdmp; } else { fltp = s; fltdp = 0; }
      fltp += fltdp;
      fltphp += fltp - pp;
      fltphp -= fltphp * flthp;
      s = fltphp;
      flBuf[ipp & 1023] = s;
      s += flBuf[(ipp - iphase + 1024) & 1023];
      ipp = (ipp + 1) & 1023;
      sample += s * env;
    }
    buf[n++] = sample / OVERSAMPLE;
  }
  return resample(buf, n, SFXR_RATE, rate);
}

/**
 * Noise through a swept band-pass (state variable filter).
 * layer = { kind:'burst', dur, attack?, f0, f1?, q?, curve?, color?, gain?, delay?, seed? }
 * dur and attack in seconds, f0 -> f1 in Hz (exponential glide), curve = decay exponent (1 linear,
 * 2 default, higher = snappier), color 'white' | 'pink'.
 */
export function renderBurst(layer, sampleRate) {
  const rate = num(sampleRate, SFXR_RATE);
  const dur = clamp(num(layer.dur, 0.1), 0.002, MAX_SECONDS);
  const n = Math.max(8, Math.floor(dur * rate));
  const out = new Float32Array(n);
  const att = clamp(num(layer.attack, 0.002), 0, dur * 0.9);
  const nyq = rate * 0.45;
  const f0 = clamp(num(layer.f0, 1000), 20, nyq), f1 = clamp(num(layer.f1, f0), 20, nyq);
  const q = clamp(num(layer.q, 1), 0.3, 30);
  const curve = clamp(num(layer.curve, 2), 0.25, 8);
  const pink = layer.color === 'pink';
  const ratio = f1 / f0;
  let rs = seedOf(layer.seed);
  let lo = 0, bp = 0, b0 = 0, b1 = 0, b2 = 0;
  const attN = att * rate;
  for (let i = 0; i < n; i++) {
    rs = xs(rs);
    let w = rs / 2147483648 - 1;
    if (pink) {   // Paul Kellet's economy pink filter
      b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913;
      w = (b0 + b1 + b2 + w * 0.1848) * 0.25;
    }
    const u = i / n;
    const fc = f0 * Math.pow(ratio, u);
    // Two half-rate steps keep the filter stable up to the top of the range.
    const f = 2 * Math.sin(Math.PI * fc / (rate * 2));
    for (let k = 0; k < 2; k++) {
      lo += f * bp;
      const hi = w - lo - bp / q;
      bp += f * hi;
    }
    const env = i < attN ? i / attN : Math.pow(1 - (i - attN) / (n - attN), curve);
    out[i] = bp * env;
  }
  return out;
}

/**
 * A pitched partial with an exponential glide.
 * layer = { kind:'tone', wave?:'sine'|'triangle', dur, attack?, f0, f1?, glide?, curve?, fm?, fmRatio?, gain?, delay? }
 * glide = seconds for the pitch to get from f0 to f1 (default dur). fm = modulation index of a
 * sine modulator at f * fmRatio (metallic partials), fading with the envelope.
 */
export function renderTone(layer, sampleRate) {
  const rate = num(sampleRate, SFXR_RATE);
  const dur = clamp(num(layer.dur, 0.1), 0.002, MAX_SECONDS);
  const n = Math.max(8, Math.floor(dur * rate));
  const out = new Float32Array(n);
  const att = clamp(num(layer.attack, 0.002), 0, dur * 0.9);
  const nyq = rate * 0.45;
  const f0 = clamp(num(layer.f0, 220), 10, nyq), f1 = clamp(num(layer.f1, f0), 10, nyq);
  const glideN = clamp(num(layer.glide, dur), 0.001, MAX_SECONDS) * rate;
  const curve = clamp(num(layer.curve, 2), 0.25, 8);
  const fm = num(layer.fm, 0), fmRatio = num(layer.fmRatio, 2);
  const tri = layer.wave === 'triangle';
  const ratio = f1 / f0, attN = att * rate, TAU = Math.PI * 2;
  let ph = 0, mph = 0;
  for (let i = 0; i < n; i++) {
    const u = i < glideN ? i / glideN : 1;
    const f = f0 * Math.pow(ratio, u);
    const env = i < attN ? i / attN : Math.pow(1 - (i - attN) / (n - attN), curve);
    ph += f / rate; if (ph >= 1) ph -= 1;
    let s;
    if (fm !== 0) {
      mph += f * fmRatio / rate; if (mph >= 1) mph -= 1;
      s = Math.sin(TAU * ph + fm * env * Math.sin(TAU * mph));
    } else if (tri) s = ph < 0.5 ? ph * 4 - 1 : 3 - ph * 4;
    else s = Math.sin(TAU * ph);
    out[i] = s * env;
  }
  return out;
}

/** One layer of any kind. `kind` defaults to 'sfxr'. */
export function renderLayer(layer, sampleRate) {
  if (layer.kind === 'burst') return renderBurst(layer, sampleRate);
  if (layer.kind === 'tone') return renderTone(layer, sampleRate);
  return renderSfx(layer, sampleRate);
}

/** Peak of the absolute value. */
export function peakOf(a) { let m = 0; for (let i = 0; i < a.length; i++) { const v = a[i] < 0 ? -a[i] : a[i]; if (v > m) m = v; } return m; }

const PITCH_KEYS = ['f0', 'f1'];

/** A copy of a layer with the pitch and tail nudged, for variant `v` > 0. Deterministic. */
function mutate(layer, v, index) {
  let s = seedOf(v * 7919 + index * 104729 + 17);
  s = xs(s); const a = s / 4294967296 * 2 - 1;
  s = xs(s); const b = s / 4294967296 * 2 - 1;
  const out = { ...layer, seed: (num(layer.seed, 1) + v * 131 + index * 17) | 0 };
  if (v === 0) return out;
  const pitch = 1 + a * 0.04, tail = 1 + b * 0.06;
  if (layer.kind === 'burst' || layer.kind === 'tone') {
    for (const k of PITCH_KEYS) if (typeof layer[k] === 'number') out[k] = layer[k] * pitch;
    if (layer.kind === 'burst' && typeof layer.dur === 'number') out.dur = layer.dur * tail;
  } else {
    // The slider is the square root of the frequency, so half the pitch change goes on it.
    if (typeof layer.freq === 'number') out.freq = clamp(layer.freq * Math.sqrt(pitch), 0, 1);
    if (typeof layer.decay === 'number') out.decay = clamp(layer.decay * Math.sqrt(tail), 0, 1);
  }
  return out;
}

/**
 * A whole sound: its layers mixed, peak-normalised, tail-trimmed and de-clicked.
 * def = { layers: Layer[] (or a single layer object), peak?: 0.85, variants?, ... }
 * `variant` 0 is the authored sound; higher numbers are small deterministic mutations.
 * @returns {Float32Array}
 */
export function renderSound(def, sampleRate, variant = 0) {
  const rate = num(sampleRate, SFXR_RATE);
  const layers = Array.isArray(def.layers) ? def.layers : [def.layers || def];
  const parts = [];
  let len = 0;
  for (let i = 0; i < layers.length; i++) {
    const layer = mutate(layers[i], variant | 0, i);
    const data = renderLayer(layer, rate);
    const off = Math.max(0, Math.floor(num(layer.delay, 0) * rate));
    parts.push({ data, off, gain: num(layer.gain, 1) });
    if (off + data.length > len) len = off + data.length;
  }
  len = Math.min(len, Math.floor(rate * MAX_SECONDS));
  const mix = new Float32Array(Math.max(len, 8));
  for (const part of parts) {
    // Each layer is brought to unit peak first, so `gain` is the balance the author hears.
    const pk = peakOf(part.data);
    const g = pk > 1e-9 ? part.gain / pk : 0;
    const end = Math.min(part.data.length, len - part.off);
    for (let i = 0; i < end; i++) mix[part.off + i] += part.data[i] * g;
  }
  // Remove any DC step, then normalise.
  let mean = 0;
  for (let i = 0; i < mix.length; i++) mean += mix[i];
  mean /= mix.length;
  const pk0 = peakOf(mix);
  if (Math.abs(mean) > pk0 * 0.02) for (let i = 0; i < mix.length; i++) mix[i] -= mean;
  const pk = peakOf(mix);
  const target = clamp(num(def.peak, 0.85), 0.05, 0.98);
  const g = pk > 1e-9 ? target / pk : 0;
  // Trim the tail below -60 dB of the peak, keep 4 ms after it.
  let last = mix.length - 1;
  const floor = pk * 0.001;
  while (last > 8 && Math.abs(mix[last]) < floor) last--;
  const n = Math.min(mix.length, last + 1 + Math.floor(rate * 0.004));
  const out = new Float32Array(n);
  const fade = Math.min(n >> 1, Math.floor(rate * 0.003)), head = Math.min(n >> 1, Math.floor(rate * 0.0005));
  for (let i = 0; i < n; i++) {
    let v = mix[i] * g;
    if (i < head) v *= i / head;
    if (i >= n - fade) v *= (n - 1 - i) / fade;
    out[i] = v === v ? v : 0;
  }
  return out;
}
