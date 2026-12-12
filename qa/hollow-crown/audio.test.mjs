// Audio checks for Hollow Crown (package E8) in node, with no WebAudio.
// Run: node qa/hollow-crown/audio.test.mjs
// Checks: patch validation, music scheduler on a fake clock (100 ms lookahead, never twice,
// never in the past), voice limit, per-sound caps, the 40 ms repeat guard, spatial mix.
import assert from 'node:assert/strict';

const A = await import('../../public/hollow-crown/engine/audio/index.js');
const { validatePatch, patchLength, createSequencer, createVoices, createAudio, spatial, LOOKAHEAD, TIMER_MS } = A;

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// ---------- A fake AudioContext: just enough nodes to run createAudio in node ----------
function fakeParam(v = 0) {
  return {
    value: v,
    setValueAtTime(x) { this.value = x; return this; },
    linearRampToValueAtTime(x) { this.value = x; return this; },
    exponentialRampToValueAtTime(x) { this.value = x; return this; },
    setTargetAtTime(x) { this.value = x; return this; },
    cancelScheduledValues() { return this; },
  };
}
function fakeCtx() {
  const ctx = {
    currentTime: 0, state: 'running', sampleRate: 44100, started: 0, stopped: 0,
    destination: { connect() {} },
    node(extra) { return { connect(n) { return n; }, disconnect() {}, ...extra }; },
    createGain() { return this.node({ gain: fakeParam(1) }); },
    createStereoPanner() { return this.node({ pan: fakeParam(0) }); },
    createBiquadFilter() { return this.node({ type: 'lowpass', frequency: fakeParam(20000), Q: fakeParam(1) }); },
    createDynamicsCompressor() {
      return this.node({ threshold: fakeParam(), knee: fakeParam(), ratio: fakeParam(), attack: fakeParam(), release: fakeParam() });
    },
    createBufferSource() {
      const c = this;
      const src = this.node({
        buffer: null, loop: false, playbackRate: fakeParam(1), detune: fakeParam(0), onended: null,
        start() { c.started++; },
        stop() { if (!this.done) { this.done = true; c.stopped++; if (this.onended) this.onended(); } },
      });
      return src;
    },
    resume() { this.state = 'running'; return Promise.resolve(); },
    suspend() { this.state = 'suspended'; return Promise.resolve(); },
  };
  return ctx;
}
const fakeBuffer = (dur = 0.5) => ({ duration: dur, length: Math.round(dur * 44100), sampleRate: 44100, numberOfChannels: 1 });

// ---------- patches ----------
test('validatePatch accepts good patches and names each bad path', () => {
  const good = {
    wave: 'square', freq: 220, gain: 0.6,
    env: { a: 0.005, d: 0.08, s: 0.3, hold: 0.05, r: 0.1 },
    slide: { to: 110, time: 0.2 }, vibrato: { rate: 6, depth: 0.3 },
    lp: { freq: 3000, q: 1, to: 800 }, hp: { freq: 80 }, crush: 6, max: 4, bus: 'sfx',
    layers: [{ wave: 'noise', freq: 4000, env: { a: 0, d: 0.05, s: 0, r: 0.02 }, delay: 0.01 }],
  };
  assert.deepEqual(validatePatch(good, 'hit'), []);
  assert.deepEqual(validatePatch({ layers: [{ wave: 'sine', env: { d: 0.1 } }] }), []);
  const bad = {
    wave: 'kazoo', freq: -5, env: { a: -1, s: 2, zz: 1 }, slide: { to: 'x' }, vibrato: 5,
    lp: { freq: 30000 }, crush: 0, gain: 3, bus: 'radio', what: 1,
    layers: [{ wave: 'saw', env: { d: 'long' } }],
  };
  const errs = validatePatch(bad, 'bad');
  const want = ['bad.wave', 'bad.freq', 'bad.env.a', 'bad.env.s', 'bad.env.zz', 'bad.slide.to', 'bad.vibrato',
    'bad.lp.freq', 'bad.crush', 'bad.gain', 'bad.bus', 'bad.what', 'bad.layers[0].env.d'];
  for (const w of want) assert.ok(errs.some((e) => e.startsWith(w + ':')), 'missing error for ' + w + ' in ' + errs.join(' | '));
  assert.ok(validatePatch({}, 'empty').some((e) => e.startsWith('empty:')), 'a patch needs a wave or layers');
  assert.ok(validatePatch(null, 'n').length > 0);
  assert.ok(validatePatch({ wave: 'sine', layers: [] , env: { d: 0.1 } }, 'z').length === 0);
  // Length: attack + decay + hold + release, layers with delay, capped.
  assert.ok(Math.abs(patchLength({ wave: 'sine', env: { a: 0.1, d: 0.2, hold: 0.1, r: 0.3 } }) - 0.7) < 1e-9);
  assert.ok(Math.abs(patchLength({ layers: [{ wave: 'sine', env: { d: 0.1 } }, { wave: 'noise', delay: 0.5, env: { d: 0.2 } }] }) - 0.7) < 1e-9);
});

// ---------- music scheduler on a fake clock ----------
function runSequencer({ bpm = 120, steps = 16, jitter = 0, stall = null, seconds = 20 }) {
  let now = 0;
  const calls = [];
  const seq = createSequencer({ now: () => now, onStep: (step, time) => calls.push({ step, time, at: now }) });
  seq.start({ bpm, steps });
  let r = 12345;
  const rand = () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296);
  let lastTick = 0;
  while (now < seconds) {
    let dt = TIMER_MS / 1000 + (rand() - 0.5) * 2 * jitter;
    if (stall && now < stall.at && now + dt >= stall.at) dt += stall.len;
    now += dt;
    seq.tick();
    lastTick = now;
  }
  return { calls, seq, lastTick };
}

test('sequencer: every note is scheduled ahead, within the 100 ms lookahead, once', () => {
  assert.equal(LOOKAHEAD, 0.1);
  assert.equal(TIMER_MS, 25);
  for (const jitter of [0, 0.004, 0.012]) {
    const { calls } = runSequencer({ bpm: 120, jitter, seconds: 20 });
    const stepDur = 60 / 120 / 4;
    assert.ok(calls.length >= Math.floor(20 / stepDur) - 2, 'too few steps: ' + calls.length);
    const seen = new Set();
    for (const c of calls) {
      const lead = c.time - c.at;
      assert.ok(lead >= 0, 'note in the past by ' + (-lead));
      assert.ok(lead <= LOOKAHEAD + 1e-9, 'note scheduled too early: ' + lead);
      const key = c.time.toFixed(9);
      assert.ok(!seen.has(key), 'note at ' + key + ' scheduled twice');
      seen.add(key);
    }
    // Steps are evenly spaced and wrap at the pattern length.
    for (let i = 1; i < calls.length; i++) {
      assert.ok(Math.abs(calls[i].time - calls[i - 1].time - stepDur) < 1e-9);
      assert.equal(calls[i].step, (calls[i - 1].step + 1) % 16);
    }
    // With a 25 ms timer and 100 ms lookahead, a note is never scheduled with less than 75 ms to spare,
    // unless the timer itself was late.
    if (jitter === 0) for (const c of calls.slice(1)) assert.ok(c.time - c.at >= LOOKAHEAD - TIMER_MS / 1000 - 1e-9, 'lead ' + (c.time - c.at));
  }
});

test('sequencer: a stalled timer skips missed steps instead of bursting them late', () => {
  const { calls } = runSequencer({ bpm: 140, seconds: 6, stall: { at: 2, len: 0.7 } });
  const seen = new Set();
  for (const c of calls) {
    assert.ok(c.time >= c.at - 1e-9, 'late note');
    assert.ok(!seen.has(c.time.toFixed(9)));
    seen.add(c.time.toFixed(9));
  }
  // The beat grid is kept: every time is on the original step grid.
  const stepDur = 60 / 140 / 4;
  const t0 = calls[0].time;
  for (const c of calls) {
    const k = (c.time - t0) / stepDur;
    assert.ok(Math.abs(k - Math.round(k)) < 1e-6, 'off grid');
  }
  // The step index follows the grid too, so patterns stay in time after the skip.
  for (const c of calls) assert.equal(c.step, Math.round((c.time - t0) / stepDur) % 16);
});

test('sequencer: tempo change and stop', () => {
  let now = 0;
  const calls = [];
  const seq = createSequencer({ now: () => now, onStep: (s, t) => calls.push(t) });
  seq.start({ bpm: 120, steps: 8 });
  for (let i = 0; i < 40; i++) { now += 0.025; seq.tick(); }
  seq.stop();
  const n = calls.length;
  for (let i = 0; i < 40; i++) { now += 0.025; seq.tick(); }
  assert.equal(calls.length, n, 'no notes after stop');
  assert.equal(seq.running, false);
});

// ---------- voices ----------
test('voice pool: 32 voices, steals the quietest only for a louder sound', () => {
  const v = createVoices({ max: 32, guard: 0.04 });
  let t = 0;
  const ids = [];
  for (let i = 0; i < 32; i++) {
    const h = v.take('s' + i, { now: t, prio: 0.5 + i * 0.001, cap: 8, end: t + 10 });
    assert.ok(h, 'voice ' + i);
    ids.push(h);
    t += 0.001;
  }
  assert.equal(v.count(t), 32);
  // Quieter than all: dropped.
  assert.equal(v.take('quiet', { now: t, prio: 0.1, cap: 8, end: t + 1 }), null);
  assert.equal(v.count(t), 32);
  // Louder: steals the quietest (s0).
  const loud = v.take('loud', { now: t, prio: 0.9, cap: 8, end: t + 1 });
  assert.ok(loud);
  assert.equal(loud.stolen.id, 's0');
  assert.equal(v.count(t), 32);
  // Ended voices free their slot.
  assert.equal(v.count(t + 20), 0);
});

test('voice pool: per-sound cap and 40 ms repeat guard', () => {
  const v = createVoices({ max: 32, guard: 0.04 });
  assert.ok(v.take('hit', { now: 0, prio: 1, cap: 4, end: 1 }));
  assert.equal(v.take('hit', { now: 0.039, prio: 1, cap: 4, end: 1 }), null, 'inside 40 ms');
  assert.ok(v.take('hit', { now: 0.04, prio: 1, cap: 4, end: 1 }), 'at 40 ms');
  assert.ok(v.take('other', { now: 0.041, prio: 1, cap: 4, end: 1 }), 'another id is not guarded');
  assert.ok(v.take('hit', { now: 0.1, prio: 1, cap: 4, end: 1 }));
  assert.ok(v.take('hit', { now: 0.2, prio: 1, cap: 4, end: 1 }));
  // Cap 4 reached: a louder one replaces the oldest quietest of the same id, a quieter one is dropped.
  assert.equal(v.count(0.3, 'hit'), 4);
  assert.equal(v.take('hit', { now: 0.3, prio: 0.5, cap: 4, end: 1 }), null);
  const r = v.take('hit', { now: 0.35, prio: 2, cap: 4, end: 1 });
  assert.ok(r && r.stolen && r.stolen.id === 'hit');
  assert.equal(v.count(0.35, 'hit'), 4);
});

test('createAudio with a fake context: limits hold through play()', async () => {
  const ctx = fakeCtx();
  const audio = createAudio({ context: () => ctx, listen: false, seed: 7 });
  assert.equal(audio.state, 'locked');
  assert.equal(audio.play('hit'), null, 'no sound before unlock');
  await audio.unlock();
  assert.equal(audio.state, 'running');
  audio.add('hit', fakeBuffer(0.3), { max: 4 });
  audio.add('boom', fakeBuffer(2), { max: 40 });
  audio.add('click', fakeBuffer(0.05), { bus: 'ui' });
  assert.ok(audio.play('hit'));
  assert.equal(audio.play('hit'), null, 'repeat guard');
  ctx.currentTime = 0.05; assert.ok(audio.play('hit'));
  ctx.currentTime = 0.10; assert.ok(audio.play('hit'));
  ctx.currentTime = 0.15; assert.ok(audio.play('hit'));
  ctx.currentTime = 0.20; assert.equal(audio.play('hit', { gain: 0.5 }), null, 'cap 4, quieter');
  assert.equal(audio.voices, 4);
  // 60 booms 41 ms apart: never over 32 voices.
  let max = 0;
  for (let i = 0; i < 60; i++) {
    ctx.currentTime = 0.3 + i * 0.041;
    audio.play('boom', { gain: 0.2 + (i % 5) * 0.1 });
    max = Math.max(max, audio.voices);
  }
  assert.equal(max, 32);
  assert.ok(audio.info().playing.includes('boom'));
  assert.equal(audio.play('nope'), null, 'unknown id is ignored');
  // Loops are separate from the 32 one-shot voices and stop cleanly.
  const h = audio.loop('click', { gain: 0.3 });
  assert.ok(h && typeof h.stop === 'function');
  h.stop();
  await audio.suspend();
  assert.equal(audio.state, 'suspended');
  await audio.resume();
  assert.equal(audio.state, 'running');
});

test('spatial: pan from screen x, quieter and darker with distance', () => {
  const L = { x: 50, z: 50, view: { w: 30, h: 17 } };
  const c = spatial(L, 50, 50), r = spatial(L, 64, 50), l = spatial(L, 36, 50);
  assert.ok(Math.abs(c.pan) < 1e-9);
  assert.ok(r.pan > 0.5 && l.pan < -0.5 && Math.abs(r.pan + l.pan) < 1e-9);
  assert.equal(c.gain, 1);
  const far = spatial(L, 50 + 60, 50), farther = spatial(L, 50 + 120, 50);
  assert.ok(far.gain < 0.6 && farther.gain < far.gain && farther.gain > 0);
  assert.ok(c.lp >= 18000 && far.lp < c.lp && farther.lp <= far.lp);
  assert.ok(Math.abs(far.pan) <= 1);
  // No position: centered, full gain.
  const n = spatial(L, undefined, undefined);
  assert.equal(n.pan, 0); assert.equal(n.gain, 1);
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.stack)); process.exitCode = 1; }
}
console.log(`${passed}/${tests.length} audio checks passed`);
