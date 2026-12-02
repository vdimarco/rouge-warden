// audio/reverb.js: generated impulse responses. Lane N. No audio files (SYNTHESIS 1.9).
// Stereo noise shaped by exp(-6.9 t / RT60) (that is -60 dB at RT60), a silent pre-delay, a
// one-pole low-pass on the tail whose cutoff falls over time, and a few sparse early taps.

import { BIOME_IDS } from '../contracts.js';

/**
 * Reverb settings per first-build biome, used by engine.setBiome when the biome def has no
 * `reverb` block. send = level of the sfx reverb send.
 */
export const REVERB_PRESETS = Object.freeze({
  undercroft: Object.freeze({ rt60: 2.2, preDelay: 0.025, darkness: 0.85, send: 0.28 }),   // buried service level
  scaffold:   Object.freeze({ rt60: 0.5, preDelay: 0.004, darkness: 0.30, send: 0.10 }),   // open air between towers
  bazaar:     Object.freeze({ rt60: 0.9, preDelay: 0.010, darkness: 0.55, send: 0.18 }),   // cluttered street
  foundry:    Object.freeze({ rt60: 1.7, preDelay: 0.020, darkness: 0.35, send: 0.30 }),   // big metal hall, bright
  foreman:    Object.freeze({ rt60: 2.8, preDelay: 0.035, darkness: 0.70, send: 0.33 }),   // boss arena
  default:    Object.freeze({ rt60: 0.9, preDelay: 0.010, darkness: 0.50, send: 0.16 }),
});

/** The preset for a biome id, or the default one. */
export function reverbPreset(id) {
  return (BIOME_IDS.includes(id) && REVERB_PRESETS[id]) || REVERB_PRESETS.default;
}

function xs(s) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; return s >>> 0; }

/**
 * The two channels of an impulse response. Pure, so node can test it.
 * @param {number} sampleRate
 * @param {number} rt60      seconds to -60 dB, 0.1 to 6
 * @param {number} preDelay  seconds of silence before the tail, 0 to 0.1
 * @param {number} darkness  0 bright to 1 very dark
 * @param {number} [seed]
 * @returns {[Float32Array, Float32Array]}
 */
export function impulseData(sampleRate, rt60, preDelay, darkness, seed = 1) {
  const rt = Math.min(6, Math.max(0.1, +rt60 || 0.9));
  const pre = Math.min(0.1, Math.max(0, +preDelay || 0));
  const dark = Math.min(1, Math.max(0, +darkness || 0));
  const preN = Math.floor(pre * sampleRate);
  const tailN = Math.floor(Math.min(4, rt * 1.1) * sampleRate);
  const n = preN + tailN;
  const out = [new Float32Array(n), new Float32Array(n)];
  // Cutoff falls from fStart to fEnd over the tail.
  const fStart = 16000 - dark * 11000, fEnd = 5000 - dark * 4400;
  for (let c = 0; c < 2; c++) {
    const d = out[c];
    let rs = (Math.imul((seed | 0) + c * 7919 + 1, 0x9e3779b1) >>> 0) || 1;
    let lp = 0, energy = 0;
    for (let i = 0; i < tailN; i++) {
      const t = i / sampleRate;
      rs = xs(rs);
      const w = rs / 2147483648 - 1;
      const fc = fStart * Math.pow(fEnd / fStart, i / tailN);
      const a = 1 - Math.exp(-2 * Math.PI * fc / sampleRate);
      lp += (w - lp) * a;
      const v = lp * Math.exp(-6.9 * t / rt);
      d[preN + i] = v;
      energy += v * v;
    }
    // Early reflections: 5 taps in the first 12 to 70 ms, alternating sign.
    for (let k = 0; k < 5; k++) {
      rs = xs(rs);
      const at = preN + Math.floor((0.012 + (rs / 4294967296) * 0.058) * sampleRate);
      if (at < n) d[at] += (k & 1 ? -1 : 1) * (0.5 - k * 0.07);
    }
    // Same loudness whatever the RT60: unit energy, then a fixed level.
    const g = energy > 0 ? 0.5 / Math.sqrt(energy) : 0;
    for (let i = 0; i < n; i++) d[i] *= g;
    // Fade the last 20 ms so the truncated tail cannot click.
    const fade = Math.min(n, Math.floor(sampleRate * 0.02));
    for (let i = 0; i < fade; i++) d[n - 1 - i] *= i / fade;
  }
  return out;
}

/**
 * @param {BaseAudioContext} ctx
 * @param {number} rt60 @param {number} preDelay @param {number} darkness
 * @returns {AudioBuffer} stereo impulse response at the context sample rate
 */
export function makeImpulse(ctx, rt60, preDelay, darkness) {
  const [l, r] = impulseData(ctx.sampleRate, rt60, preDelay, darkness, 1);
  const buf = ctx.createBuffer(2, l.length, ctx.sampleRate);
  buf.getChannelData(0).set(l);
  buf.getChannelData(1).set(r);
  return buf;
}
