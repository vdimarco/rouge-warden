// Neon Stack sound: synthesized with WebAudio, no files. Starts on the first gesture.
// Every cue is a short envelope on one master gain, so mute is one value.

const MUTE_KEY = "neon-stack-muted";
let ctx = null;
let master = null;
let rainGain = null;
let siren = null;
let wantSiren = false;
let muted = readMuted();

function readMuted() {
  try { return localStorage.getItem(MUTE_KEY) === "1"; } catch { return false; }
}

export function isMuted() { return muted; }
export function started() { return !!ctx; }

export function setMuted(on) {
  muted = !!on;
  try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch { /* keep it for this visit */ }
  if (master) master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.03);
}

// Call from a user gesture. Safe to call again.
export function start() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.7;
  master.connect(ctx.destination);
  // Rain: looped noise through a band-pass, low under everything.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = last * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = last; }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1800;
  bp.Q.value = 0.6;
  rainGain = ctx.createGain();
  rainGain.gain.value = 0.12;
  src.connect(bp).connect(rainGain).connect(master);
  src.start();
  // The alarm may have gone off before the first gesture (a gamepad cannot start audio): join it now.
  if (wantSiren) alarm(true);
}

function tone(freq, t0, dur, { type = "square", gain = 0.12, slide = 0, attack = 0.005 } = {}) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise(t0, dur, gain, freq) {
  if (!ctx) return;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

const now = () => (ctx ? ctx.currentTime : 0);

// A wet footstep: a short filtered tick.
export function step() { noise(now(), 0.05, 0.08, 900); }
// One hack tick per eighth of progress, rising.
export function hackTick(n) { tone(440 * Math.pow(2, n / 12), now(), 0.06, { gain: 0.07 }); }
// The terminal gives: two bright tones.
export function hacked() {
  const t = now();
  tone(784, t, 0.12, { gain: 0.1 });
  tone(1175, t + 0.1, 0.22, { gain: 0.1 });
}
export function shard(n) {
  const t = now();
  [0, 4, 7].forEach((s, i) => tone(988 * Math.pow(2, (s + n * 2) / 12), t + i * 0.05, 0.12, { type: "triangle", gain: 0.09 }));
}
// Spotted: a hit, then a falling buzz.
export function spotted() {
  const t = now();
  noise(t, 0.18, 0.35, 1400);
  tone(220, t, 0.45, { type: "sawtooth", gain: 0.12, slide: -140 });
}
export function close() { tone(1320, now(), 0.05, { type: "triangle", gain: 0.05 }); }
// The finish: a rising arpeggio, longer for each star (1 to 3).
export function finish(stars) {
  const t = now();
  const notes = stars >= 3 ? [0, 4, 7, 12, 16] : stars === 2 ? [0, 4, 7, 12] : [0, 4, 7];
  notes.forEach((s, i) => tone(523 * Math.pow(2, s / 12), t + i * 0.09, 0.28, { type: "triangle", gain: 0.11 }));
}
// A dash: a short filtered whoosh that falls.
export function dash() {
  const t = now();
  noise(t, 0.16, 0.22, 2600);
  tone(520, t, 0.14, { type: "sawtooth", gain: 0.04, slide: -300 });
}
// The light is finding you: a tick that climbs with the meter (0 to 1).
export function detect(level) { tone(700 + 700 * level, now(), 0.04, { gain: 0.05 + 0.04 * level }); }
export function click() { tone(660, now(), 0.04, { gain: 0.06 }); }

// The alarm: a slow two-tone wail under the run, from the hack to the exit.
export function alarm(on) {
  wantSiren = !!on;
  if (!ctx) return;
  if (on && !siren) {
    const o = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.value = 620;
    lfo.frequency.value = 1.4;
    lg.gain.value = 140;
    lfo.connect(lg).connect(o.frequency);
    g.gain.value = 0.0001;
    g.gain.exponentialRampToValueAtTime(0.035, now() + 0.4);
    o.connect(g).connect(master);
    o.start();
    lfo.start();
    siren = { o, lfo, g };
  } else if (!on && siren) {
    const s = siren;
    siren = null;
    s.g.gain.setTargetAtTime(0.0001, now(), 0.08);
    s.o.stop(now() + 0.5);
    s.lfo.stop(now() + 0.5);
  }
}

// For checks: is a sound graph running and how loud is the master.
export function status() {
  return { started: !!ctx, state: ctx ? ctx.state : "none", muted, siren: !!siren };
}
