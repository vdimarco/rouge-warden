// Audio tests: the event table, the voice limits, the note data, the shrink tone math, the limiter math, and the
// engine on a stand-in AudioContext. Run: node qa/hairline/audio.test.mjs
// The stand-in context throws where a real one throws (a value that is not finite, a time below 0, an exponential ramp
// to 0), and it counts the nodes that are made.
import assert from 'node:assert/strict';
import {
  createAudio, makeupGain, softClip, clipCurve, LIMITER, DEFAULT_VOLUME,
  SFX, SFX_NAMES, SFX_LIST, REQUIRED, GROUPS, EVENT_SFX, EVENT_NAMES, SILENT, resolve,
  createVoicePool, POOL, KIND, MAX_LAYERS,
  KEY, SONGS, BEDS, BED_OF_VIEW, MUSIC_VOICES, n as note, hzToMidi, inKey, compileSong, songOf, stepNotes, degreeToMidi, midiToHz,
  shepard, crossings, octavesAt, partialPos, PARTIALS, OCT_PER_DECADE, BASE_HZ, LADDER_NM, LADDER_PX, TICK_HZ, PARTIAL_GAIN, REF_NM_PER_PX,
} from '../../public/hairline/engine/audio/index.js';
import { createEvents } from '../../public/hairline/engine/core/index.js';
import { createGame, createBot, EVENT_TYPES, ENEMIES } from '../../public/hairline/engine/game/index.js';
import { LADDER, LADDER_PX as HUD_LADDER_PX } from '../../public/hairline/engine/descent/hud.js';
import { LEAD_IN } from '../../public/hairline/engine/descent/scale.js';
import { HOPS } from '../../public/hairline/engine/descent/hops.js';

let count = 0;
const t = (name, fn) => { fn(); count++; console.log('ok', name); };

// ---------------------------------------------------------------- a stand-in AudioContext
function fakeAudio() {
  const made = { nodes: 0, contexts: 0, byType: {}, params: 0, calls: 0, suspends: 0, resumes: 0 };
  const fin = (v, what) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new TypeError(`${what}: not finite (${v})`); };
  class Param {
    constructor(v, min = -3.4e38, max = 3.4e38) { this.value = v; this.min = min; this.max = max; this.events = []; made.params++; }
    _t(tm, what) { fin(tm, what + ' time'); if (tm < 0) throw new RangeError(what + ': time below 0'); }
    _v(v, what) { fin(v, what + ' value'); if (v < this.min - 1e-6 || v > this.max + 1e-6) throw new RangeError(`${what}: ${v} is out of range ${this.min}..${this.max}`); }
    _add(kind, v, tm) { made.calls++; this.events.push([kind, v, tm]); if (this.events.length > 4096) this.events.splice(0, 2048); return this; }
    setValueAtTime(v, tm) { this._v(v, 'setValueAtTime'); this._t(tm, 'setValueAtTime'); this.value = v; return this._add('set', v, tm); }
    linearRampToValueAtTime(v, tm) { this._v(v, 'linearRamp'); this._t(tm, 'linearRamp'); return this._add('lin', v, tm); }
    exponentialRampToValueAtTime(v, tm) { this._v(v, 'expRamp'); this._t(tm, 'expRamp'); if (v === 0) throw new RangeError('expRamp to 0'); return this._add('exp', v, tm); }
    setTargetAtTime(v, tm, tc) { this._v(v, 'setTarget'); this._t(tm, 'setTarget'); fin(tc, 'timeConstant'); if (tc < 0) throw new RangeError('timeConstant below 0'); return this._add('target', v, tm); }
    cancelScheduledValues(tm) { this._t(tm, 'cancel'); this.events = this.events.filter((e) => e[2] < tm); return this; }
    cancelAndHoldAtTime(tm) { return this.cancelScheduledValues(tm); }
  }
  class Node {
    constructor(ctx, type) { this.context = ctx; this.kind = type; this.out = []; made.nodes++; made.byType[type] = (made.byType[type] || 0) + 1; }
    connect(d) { if (!d) throw new TypeError('connect to nothing'); this.out.push(d); return d; }
    disconnect() { this.out.length = 0; }
  }
  const TYPES = ['sine', 'square', 'sawtooth', 'triangle'], FTYPES = ['lowpass', 'highpass', 'bandpass', 'notch', 'allpass', 'peaking', 'lowshelf', 'highshelf'];
  class FakeAudioContext {
    constructor() {
      made.contexts++;
      this.currentTime = 0; this.sampleRate = 48000; this.state = 'suspended'; this.baseLatency = 0.005;
      this.destination = new Node(this, 'destination'); made.nodes--; made.byType.destination--;
      this.listeners = [];
    }
    addEventListener(name, fn) { if (name === 'statechange') this.listeners.push(fn); }
    _state(s) { if (this.state !== s) { this.state = s; for (const f of this.listeners) f(); } }
    resume() { made.resumes++; if (this.state !== 'closed') this._state('running'); return Promise.resolve(); }
    suspend() { made.suspends++; if (this.state !== 'closed') this._state('suspended'); return Promise.resolve(); }
    close() { this._state('closed'); return Promise.resolve(); }
    createGain() { const x = new Node(this, 'gain'); x.gain = new Param(1); return x; }
    createOscillator() {
      const x = new Node(this, 'osc'); x.frequency = new Param(440, -24000, 24000); x.detune = new Param(0); x.started = 0; let ty = 'sine';
      Object.defineProperty(x, 'type', { get: () => ty, set: (v) => { if (!TYPES.includes(v)) throw new TypeError('bad wave ' + v); ty = v; } });
      x.start = () => { if (x.started++) throw new Error('started twice'); };
      return x;
    }
    createBiquadFilter() {
      const x = new Node(this, 'biquad'); x.frequency = new Param(350, 0, 24000); x.Q = new Param(1); x.gain = new Param(0); let ty = 'lowpass';
      Object.defineProperty(x, 'type', { get: () => ty, set: (v) => { if (!FTYPES.includes(v)) throw new TypeError('bad filter ' + v); ty = v; } });
      return x;
    }
    createBuffer(ch, len, rate) { const d = new Float32Array(len); return { length: len, sampleRate: rate, numberOfChannels: ch, getChannelData: () => d }; }
    createBufferSource() { const x = new Node(this, 'buffer'); x.buffer = null; x.loop = false; x.playbackRate = new Param(1); x.started = 0; x.start = () => { if (!x.buffer) throw new Error('no buffer'); if (x.started++) throw new Error('started twice'); }; return x; }
    createStereoPanner() { const x = new Node(this, 'panner'); x.pan = new Param(0, -1, 1); return x; }
    createDynamicsCompressor() { const x = new Node(this, 'compressor'); x.threshold = new Param(-24, -100, 0); x.knee = new Param(30, 0, 40); x.ratio = new Param(12, 1, 20); x.attack = new Param(0.003, 0, 1); x.release = new Param(0.25, 0, 1); return x; }
    createWaveShaper() { const x = new Node(this, 'shaper'); x.curve = null; return x; }
    createAnalyser() { const x = new Node(this, 'analyser'); x.fftSize = 2048; x.getFloatTimeDomainData = (b) => b.fill(0); return x; }
  }
  return { FakeAudioContext, made };
}
// A stand-in page: listeners and the two hidden flags.
function fakePage() {
  const mk = () => {
    const L = {};
    return {
      L,
      addEventListener(name, fn) { (L[name] = L[name] || []).push(fn); },
      removeEventListener(name, fn) { const a = L[name] || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); },
      fire(name) { for (const f of (L[name] || []).slice()) f({ type: name }); },
      count() { return Object.values(L).reduce((s, a) => s + a.length, 0); },
    };
  };
  const win = mk(), doc = mk();
  doc.hidden = false; doc.visibilityState = 'visible';
  win.setInterval = () => 1; win.clearInterval = () => {};
  const hide = (h) => { doc.hidden = h; doc.visibilityState = h ? 'hidden' : 'visible'; doc.fire('visibilitychange'); };
  return { win, doc, hide };
}
function started(opts = {}) {
  const { FakeAudioContext, made } = fakeAudio(), page = fakePage();
  const audio = createAudio({ AudioContext: FakeAudioContext, window: page.win, document: page.doc, strict: true, timer: false, ...opts }).attach(page.win);
  page.win.fire('pointerdown');
  const ctx = audio.context;
  const run = (seconds, each) => { const steps = Math.round(seconds * 60); for (let i = 0; i < steps; i++) { ctx.currentTime += 1 / 60; if (each) each(i); audio.update(); } };
  return { audio, made, page, ctx, run };
}

// ---------------------------------------------------------------- 1. the event table
t('effects: every name of the task exists', () => {
  for (const name of REQUIRED) assert.ok(SFX[name], 'missing effect ' + name);
  assert.equal(REQUIRED.length, 18);
  for (const s of ['swing1', 'swing2', 'swing3']) assert.ok(SFX[s]);
  for (const e of Object.keys(ENEMIES)) assert.ok(SFX['tell_' + e], 'no tell for ' + e);
  assert.equal(Object.keys(ENEMIES).length, 4);
});
t('effects: well-formed layers, no sample, sane levels and lengths', () => {
  assert.equal(new Set(SFX_NAMES).size, SFX_NAMES.length);
  assert.ok(SFX_NAMES.length <= 64, 'the pool counts 64 effects');
  for (const e of SFX_LIST) {
    assert.equal(SFX_NAMES[e.id], e.name);
    assert.ok(GROUPS.includes(e.group), e.name + ' group');
    assert.ok(e.n >= 1 && e.n <= MAX_LAYERS, e.name + ' layers');
    assert.ok(e.max >= 1 && e.max <= 8 && e.gap >= 0 && e.prio >= 0 && e.prio <= 3, e.name + ' limits');
    assert.ok(e.dur > 0.02 && e.dur <= 1.5, e.name + ' length ' + e.dur);
    // the tones that sound at the same moment add to 0.8 at most
    for (const at of e.layers) {
      const sum = e.layers.filter((l) => l.src === 'osc' && l.t <= at.t && at.t < l.t + l.len).reduce((x, l) => x + l.g, 0);
      assert.ok(sum <= 0.8, `${e.name}: tone gains add to ${sum.toFixed(2)} at ${at.t} s`);
    }
    for (const l of e.layers) {
      assert.ok(l.src === 'osc' || l.src === 'noise');
      // band-passed noise keeps little of its level, so a noise layer may have a higher gain than a tone (audio.e2e measures both)
      assert.ok(l.g > 0 && l.g <= (l.src === 'noise' ? 0.6 : 0.4) && l.a > 0 && l.d > 0 && l.h >= 0 && l.t >= 0, e.name + ' envelope');
      if (l.src === 'osc') { assert.ok(['sine', 'triangle', 'square', 'sawtooth'].includes(l.wave)); for (const f of l.f) assert.ok(f >= 30 && f <= 8000, e.name + ' pitch ' + f); }
      else assert.ok(l.filter, e.name + ': noise needs a filter');
      if (l.filter) { assert.ok(['lowpass', 'highpass', 'bandpass'].includes(l.filter[0])); assert.ok(l.filter[1] >= 60 && l.filter[1] <= 12000 && l.filter[2] >= 60 && l.filter[2] <= 12000 && l.filter[3] > 0); }
    }
  }
});
t('effects: the three swings differ and rise; each tell differs', () => {
  const band = (name) => SFX[name].layers[0].filter;
  assert.ok(band('swing2')[2] > band('swing1')[2], 'swing 2 ends higher than swing 1');
  assert.ok(SFX.swing3.dur > SFX.swing1.dur * 1.5 && SFX.swing3.n > SFX.swing1.n, 'swing 3 is longer and heavier');
  const tells = Object.keys(ENEMIES).map((k) => JSON.stringify(SFX['tell_' + k].layers));
  assert.equal(new Set(tells).size, 4);
});
t('effects: a tell lasts as long as the wind-up of its enemy', () => {
  for (const [type, K] of Object.entries(ENEMIES)) {
    const want = K.windup / 60, got = SFX['tell_' + type].dur;
    assert.ok(got >= want - 0.02 && got <= want + 0.1, `${type}: tell ${got.toFixed(2)} s, wind-up ${want.toFixed(2)} s`);
  }
  // the killer particle's lock click is on the frame the line locks
  const lock = SFX.tell_killer_particle.layers.filter((l) => Math.abs(l.t - ENEMIES.killer_particle.lockAt / 60) < 1e-9);
  assert.ok(lock.length >= 1);
});
t('event table: every game event is mapped or silent with a reason, and no key is stale', () => {
  for (const type of EVENT_TYPES) {
    const k = 'game:' + type, a = k in EVENT_SFX, b = k in SILENT;
    assert.ok(a || b, 'game event with no entry: ' + type);
    assert.ok(!(a && b), 'game event in both tables: ' + type);
  }
  for (const k of [...Object.keys(EVENT_SFX), ...Object.keys(SILENT)]) if (k.startsWith('game:')) assert.ok(EVENT_TYPES.includes(k.slice(5)), 'not a game event: ' + k);
  for (const r of Object.values(SILENT)) assert.ok(typeof r === 'string' && r.length > 5);
});
t('event table: every effect it names exists, and every effect can be reached', () => {
  const used = new Set(['scale_tick', 'dive_slam', 'dive_chord']);     // the shrink tone and the dive voice play these
  for (const [k, e] of Object.entries(EVENT_SFX)) {
    const names = e.sfx ? [e.sfx] : [...Object.values(e.map), e.else];
    assert.ok(e.sfx || (e.by && e.map && 'else' in e), k + ' is not a full entry');
    for (const s of names) { if (s === null) continue; assert.ok(SFX[s], `${k} names a missing effect ${s}`); used.add(s); }
    if (e.music && e.music !== 'bed') assert.ok(SONGS[e.music]);
    for (const s of Object.values(e.musicBySrc || {})) assert.ok(SONGS[s]);
  }
  for (const name of SFX_NAMES) assert.ok(used.has(name), 'no event plays ' + name);
});
t('event table: resolve picks by amount, kind and source', () => {
  assert.equal(resolve('game:swing', { amount: 1 }), 'swing1');
  assert.equal(resolve('game:swing', { amount: 2 }), 'swing2');
  assert.equal(resolve('game:swing', { amount: 3 }), 'swing3');
  assert.equal(resolve('game:hit', { kind: '' }), 'hit');
  assert.equal(resolve('game:hit', { kind: 'immune' }), 'block');
  assert.equal(resolve('game:hurt', { kind: 'blocked' }), 'block');
  assert.equal(resolve('game:hurt', { kind: '' }), 'hurt');
  for (const type of Object.keys(ENEMIES)) assert.equal(resolve('game:telegraph', { src: type, kind: type }), 'tell_' + type);
  assert.equal(resolve('game:telegraph', { src: 'seu_strike', kind: 'seu_mark' }), 'tell_seu_strike');
  assert.equal(resolve('game:telegraph', { src: 'latchup', kind: 'rings' }), 'tell_latchup');
  assert.equal(resolve('game:telegraph', { src: 'nobody' }), null);
  assert.equal(resolve('game:pickup', { kind: 'cell' }), 'pickup_cell');
  assert.equal(resolve('game:pickup', { kind: 'scrap' }), 'pickup');
  assert.equal(resolve('game:boss:phase', { amount: 2 }), 'boss_phase');
  assert.equal(resolve('game:hero:death', {}), 'death');
  assert.equal(resolve('game:parry', {}), 'parry');
  assert.equal(resolve('game:roll', {}), 'roll');
  assert.equal(resolve('game:jump', {}), 'jump');
  assert.equal(resolve('game:land', {}), 'land');
  assert.equal(resolve('step', null), 'step');
  assert.equal(resolve('descent:start', {}), 'port_charge');
  assert.equal(resolve('no:such', {}), null);
  assert.equal(resolve('game:spawn', { src: 'latchup' }), null);
  assert.equal(EVENT_NAMES.length, Object.keys(EVENT_SFX).length);
});

// ---------------------------------------------------------------- 2. voice limits
const specOf = (o) => ({ max: 2, gap: 0, prio: 1, dur: 1, retrig: false, n: 1, kinds: new Int8Array([0, 0, 0, 0]), ...o });
t('voices: an effect never has more live copies than its max', () => {
  const p = createVoicePool();
  const s = specOf({ max: 2 });
  assert.equal(p.request(3, s, 0), 1);
  assert.equal(p.request(3, s, 0.1), 1);
  assert.equal(p.request(3, s, 0.2), 0, 'the third copy is dropped');
  assert.equal(p.copies(3, 0.3), 2);
  assert.equal(p.stats.dropped, 1);
  assert.equal(p.request(3, s, 1.05), 1, 'a copy slot is free after the first ended');
  assert.equal(p.copies(3, 1.06), 2);
});
t('voices: a retrig effect cuts its oldest copy and hands its voices over', () => {
  const p = createVoicePool();
  const s = specOf({ max: 1, retrig: true, n: 2, kinds: new Int8Array([0, 1, 0, 0]) });
  p.request(5, s, 0);
  const first = [p.out[0], p.out[1]];
  assert.equal(p.request(5, s, 0.2), 2);
  assert.equal(p.copies(5, 0.3), 1);
  assert.equal(p.live(0.3), 2, 'the old voices are not left sounding');
  assert.deepEqual([p.out[0], p.out[1]], first, 'the same voices play the new copy');
  assert.equal(p.cutCount, 0, 'a voice that the new copy took is not in the fade list');
  assert.equal(p.stats.cut, 1);
  // a longer old copy than the new one: the layer the new copy does not use is faded
  const big = specOf({ max: 1, retrig: true, n: 3, kinds: new Int8Array([0, 0, 0, 0]) });
  const q = createVoicePool();
  q.request(1, big, 0);
  big.n = 1; q.request(1, big, 0.1);
  assert.equal(q.cutCount, 2);
  assert.equal(q.live(0.2), 1);
});
t('voices: the gap stops a second start on the same tick', () => {
  const p = createVoicePool();
  const s = specOf({ max: 4, gap: 0.03 });
  assert.equal(p.request(2, s, 1), 1);
  assert.equal(p.request(2, s, 1), 0);
  assert.equal(p.request(2, s, 1.02), 0);
  assert.equal(p.request(2, s, 1.031), 1);
  assert.equal(p.stats.gapped, 2);
});
t('voices: a full pool steals the lowest priority that ends first, and never a higher one', () => {
  const p = createVoicePool({ osc: 3, noise: 1 });
  p.request(0, specOf({ prio: 2, dur: 5 }), 0);
  p.request(1, specOf({ prio: 0, dur: 4 }), 0);
  p.request(2, specOf({ prio: 0, dur: 2 }), 0);
  const low = p.out[0];
  assert.equal(p.live(0.1), 3);
  assert.equal(p.request(4, specOf({ prio: 1 }), 0.1), 1);
  assert.equal(p.out[0], low, 'it took the priority 0 voice that ends first');
  assert.equal(p.stats.stolen, 1);
  // now the voices are prio 2, 0, 1. A priority 0 effect may steal only the priority 0 voice.
  assert.equal(p.request(6, specOf({ prio: 0 }), 0.2), 1);
  assert.equal(p.request(7, specOf({ prio: 0 }), 0.3), 1, 'it steals a voice of its own priority');
  const q = createVoicePool({ osc: 2, noise: 1 });
  q.request(0, specOf({ prio: 3, dur: 5 }), 0); q.request(1, specOf({ prio: 3, dur: 5 }), 0);
  assert.equal(q.request(2, specOf({ prio: 1 }), 0.1), 0, 'no voice for a lower priority');
  assert.equal(q.stats.layersDropped, 1);
  // kinds do not mix: a noise layer never takes an oscillator voice
  assert.equal(q.request(3, specOf({ prio: 1, kinds: new Int8Array([KIND.noise, 0, 0, 0]) }), 0.1), 1);
  assert.ok(q.out[0] >= q.nOsc);
});
t('voices: 20000 random plays never pass the pool size or an effect max', () => {
  const p = createVoicePool();
  let r = 12345, now = 0, most = 0;
  const rnd = () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < 20000; i++) {
    now += rnd() * 0.02;
    const e = SFX_LIST[(rnd() * SFX_LIST.length) | 0];
    const got = p.request(e.id, e, now);
    assert.ok(got >= 0 && got <= e.n);
    for (let l = 0; l < e.n; l++) if (p.out[l] >= 0) assert.equal(p.out[l] >= p.nOsc ? KIND.noise : KIND.osc, e.kinds[l]);
    const live = p.live(now);
    if (live > most) most = live;
    assert.ok(live <= POOL.osc + POOL.noise);
    assert.ok(p.live(now, KIND.osc) <= POOL.osc && p.live(now, KIND.noise) <= POOL.noise);
    assert.ok(p.copies(e.id, now) <= e.max, e.name + ' has too many copies');
  }
  assert.equal(most, POOL.osc + POOL.noise, 'the stress did fill the pool');
  assert.ok(p.stats.stolen > 0 && p.stats.dropped > 0 && p.stats.cut > 0);
  assert.deepEqual({ ...POOL }, { osc: 12, noise: 6 });
});

// ---------------------------------------------------------------- 3. the note data
const pc = (hz) => ((Math.round(hzToMidi(hz)) % 12) + 12) % 12;
t('key: D dorian, and the helpers agree', () => {
  assert.equal(KEY.name, 'D dorian');
  assert.ok(Math.abs(note(0, 0) - 36.708) < 0.01, 'D1');
  assert.ok(Math.abs(note(4, 3) - 440) < 1e-9, 'degree 4 of octave 3 is A4');
  assert.ok(Math.abs(note(7, 0) - note(0, 1)) < 1e-9 && Math.abs(note(-1, 1) - midiToHz(36)) < 1e-9, 'degrees wrap by octave');
  assert.equal(degreeToMidi(0, 0), 26);
  assert.deepEqual([...KEY.scale].map((s) => (26 + s) % 12), [...KEY.pitchClasses]);
  assert.ok(inKey(440) && inKey(note(2, 2)) && !inKey(midiToHz(61)) && !inKey(midiToHz(66)) && !inKey(450));
});
t('songs: one bed per tier and a boss theme', () => {
  assert.deepEqual(Object.keys(SONGS).sort(), ['boss', 'die', 'package', 'transistor']);
  assert.deepEqual([...BEDS], ['package', 'die', 'transistor']);
  assert.deepEqual({ ...BED_OF_VIEW }, { side: 'package', plan: 'die', solid: 'transistor' });
  assert.deepEqual(BEDS.map((b) => SONGS[b].tier), ['A', 'B', 'C']);
  assert.equal(SONGS.boss.tier, 'boss');
});
t('songs: every note is in the key, in range, and the song fits the music voices', () => {
  for (const id of Object.keys(SONGS)) {
    const s = songOf(id);
    assert.equal(s, songOf(id), 'compiled once');
    assert.ok(s.bpm >= 50 && s.bpm <= 160 && s.tracks.length >= 4 && s.tracks.length <= 8, id);
    assert.ok(s.tracks.filter((x) => x.kind === 'osc').length <= MUSIC_VOICES.osc, id + ' osc tracks');
    assert.ok(s.tracks.filter((x) => x.kind === 'noise').length <= MUSIC_VOICES.noise, id + ' noise tracks');
    assert.equal(new Set(s.tracks.map((x) => x.id)).size, s.tracks.length);
    let pitched = 0, tonic = 0, sum = 0;
    for (const tr of s.tracks) {
      assert.ok(tr.notes >= 1, `${id}.${tr.id} is silent`);
      assert.ok(tr.steps >= 8 && tr.steps <= 128 && tr.len <= tr.steps, `${id}.${tr.id} length`);
      assert.ok(tr.gain > 0 && tr.gain <= 0.45 && tr.attack > 0 && tr.release > 0, `${id}.${tr.id} level`);
      assert.ok(tr.layer >= 1 && tr.layer <= 3);
      if (tr.layer === 1) sum += tr.gain;
      for (let i = 0; i < tr.steps; i++) {
        const f = tr.freq[i];
        if (f === 0) { assert.equal(tr.vel[i], 0); continue; }
        assert.ok(tr.vel[i] > 0 && tr.vel[i] <= 1);
        if (tr.src === 'noise') { assert.equal(f, 1); continue; }
        assert.ok(f >= 30 && f <= 4200, `${id}.${tr.id} pitch ${f}`);
        // a detuned drone (the beat of the transistor bed) is checked without its detune
        const base = f / Math.pow(2, tr.detune / 1200);
        assert.ok(inKey(base), `${id}.${tr.id} step ${i}: ${f.toFixed(1)} Hz is not in ${KEY.name}`);
        assert.ok(Math.abs(tr.detune) <= 10);
        pitched++; if (pc(base) === 2) tonic++;
      }
    }
    assert.ok(pitched >= 10, id + ' has notes');
    assert.ok(tonic / pitched >= 0.25, `${id}: the tonic is ${Math.round((100 * tonic) / pitched)} percent of the notes`);
    assert.ok(sum <= 1.0, `${id}: layer 1 gains add to ${sum.toFixed(2)}`);
    // the lowest pitched voice starts the loop on the tonic
    const low = s.tracks.filter((x) => x.src === 'osc').sort((a, b) => Math.min(...[...a.freq].filter(Boolean)) - Math.min(...[...b.freq].filter(Boolean)))[0];
    assert.equal(pc(low.freq[0] / Math.pow(2, low.detune / 1200)), 2, id + ' starts on D');
  }
});
t('songs: the loop repeats, and the sequencer gives the same notes for the same step', () => {
  for (const id of Object.keys(SONGS)) {
    const s = songOf(id);
    assert.equal(s.loopSteps, s.bars * 16);
    assert.ok(Math.abs(s.stepDur - 60 / s.bpm / 4) < 1e-12);
    const a = [], b = [];
    let period = 1;
    const gcd = (x, y) => (y ? gcd(y, x % y) : x);
    for (const tr of s.tracks) period = (period * tr.steps) / gcd(period, tr.steps);
    // The tracks have different lengths, so the whole pattern is long (the transistor bed repeats after hours).
    assert.ok(Number.isSafeInteger(period) && period >= s.loopSteps, id + ' period');
    let total = 0;
    for (let st = 0; st < 256; st++) {
      const ka = stepNotes(s, st, 3, a), kb = stepNotes(s, st + period, 3, b);
      assert.equal(ka, kb);
      for (let i = 0; i < ka; i++) { assert.equal(a[i].track, b[i].track); assert.equal(a[i].freq, b[i].freq); assert.ok(Math.abs(a[i].time - st * s.stepDur) < 1e-9 && a[i].dur > 0); }
      total += ka;
    }
    assert.ok(total >= 20, id + ' plays');
    assert.ok(stepNotes(s, 0, 3, a) >= 1, id + ' has a note on step 0');
  }
});
t('boss theme: three layers, one per phase, and more notes each phase', () => {
  const s = songOf('boss'), out = [];
  const notes = (k) => { let c = 0; for (let st = 0; st < s.loopSteps; st++) c += stepNotes(s, st, k, out); return c; };
  assert.deepEqual([...new Set(s.tracks.map((x) => x.layer))].sort(), [1, 2, 3]);
  assert.ok(notes(1) < notes(2) && notes(2) < notes(3));
  assert.ok(s.tracks.some((x) => x.src === 'kick'));
  assert.ok(s.bpm > songOf('die').bpm && songOf('die').bpm > songOf('package').bpm && songOf('package').bpm > songOf('transistor').bpm);
  for (const b of BEDS) assert.ok(songOf(b).tracks.every((x) => x.layer === 1), b + ' has one layer');
});
t('songs: a bad pattern is refused', () => {
  const bad = (pat, src = 'osc') => () => compileSong({ id: 'x', bpm: 100, bars: 1, tracks: [{ id: 'a', src, oct: 1, len: 1, gain: 0.1, attack: 0.01, release: 0.01, filter: ['lowpass', 500, 1], pat }] });
  assert.throws(bad('0 . q .'));
  assert.throws(bad('0 . 1.5 .'));
  assert.throws(bad('X . 0 .', 'noise'));
  assert.doesNotThrow(bad('0 . -3 9'));
});
t('tuned effects use notes of the key', () => {
  let tuned = 0;
  for (const e of SFX_LIST) {
    if (!e.tuned) continue;
    tuned++;
    for (const l of e.layers) if (l.src === 'osc') for (const f of l.f) assert.ok(inKey(f, 20), `${e.name}: ${f.toFixed(1)} Hz is not in ${KEY.name}`);
  }
  assert.ok(tuned >= 12);
  for (const name of ['parry', 'pickup', 'port_charge', 'boss_phase', 'death', 'tell_killer_particle', 'tell_via_void', 'tell_seu_strike', 'tell_hot_carrier', 'scale_tick']) assert.ok(SFX[name].tuned, name);
});

// ---------------------------------------------------------------- 4. the shrink tone
t('shrink: the ladder stops are the stops of the descent HUD', () => {
  assert.deepEqual([...LADDER_NM], LADDER.map((s) => s.nm));
  assert.equal(LADDER_PX, HUD_LADDER_PX);
  assert.equal(REF_NM_PER_PX, LEAD_IN.nmPerPx);
  assert.equal(TICK_HZ.length, LADDER_NM.length);
  for (let i = 0; i < TICK_HZ.length; i++) { assert.ok(inKey(TICK_HZ[i])); if (i) assert.ok(TICK_HZ[i] < TICK_HZ[i - 1], 'a smaller scale has a lower tick'); }
  assert.equal(SFX.scale_tick.layers[0].f[0], TICK_HZ[2], 'the tick effect is written at the pitch of stop 2');
});
t('shrink: partials are octaves apart under a bell, and the sum of the gains does not change', () => {
  const f = new Float32Array(PARTIALS), g = new Float32Array(PARTIALS);
  for (let o = 0; o <= 12; o += 0.137) {
    shepard(o, f, g);
    const sorted = [...f].sort((a, b) => a - b);
    for (let i = 1; i < PARTIALS; i++) assert.ok(Math.abs(sorted[i] / sorted[i - 1] - 2) < 1e-4);
    assert.ok(sorted[0] >= BASE_HZ * 0.9999 && sorted[PARTIALS - 1] < BASE_HZ * Math.pow(2, PARTIALS));
    const sum = g.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - PARTIAL_GAIN * PARTIALS / 2) < 1e-6, 'sum ' + sum);
    for (let i = 0; i < PARTIALS; i++) assert.ok(g[i] >= 0 && g[i] <= PARTIAL_GAIN + 1e-6);
  }
});
t('shrink: the tone falls as the scale shrinks, and a partial is silent where it wraps', () => {
  assert.equal(octavesAt(REF_NM_PER_PX), 0);
  assert.ok(Math.abs(octavesAt(REF_NM_PER_PX / 10) - OCT_PER_DECADE) < 1e-12);
  const f0 = new Float32Array(PARTIALS), f1 = new Float32Array(PARTIALS), g = new Float32Array(PARTIALS);
  let wraps = 0;
  for (let s = 400; s > 5; s *= 0.985) {
    const a = octavesAt(s), b = octavesAt(s * 0.985);
    shepard(a, f0, g); shepard(b, f1, g);
    for (let i = 0; i < PARTIALS; i++) {
      if (f1[i] < f0[i]) continue;                       // it fell
      wraps++;
      assert.ok(g[i] < PARTIAL_GAIN * 0.002, 'a partial that jumps to the top is silent: ' + g[i]);
      assert.ok(Math.abs(partialPos(i, b) - partialPos(i, a)) > PARTIALS / 2);
    }
  }
  assert.ok(wraps >= 2, 'the first descent wraps partials: ' + wraps);
  // the whole first descent is under 3 octaves of fall, so an endless tone is needed only for the full route
  assert.ok(octavesAt(5) > 2.5 && octavesAt(0.05) > 5);
});
t('shrink: one tick for each ladder stop the marker passes, in both directions', () => {
  const out = new Int8Array(8);
  const walk = (from, to, steps) => { const got = []; let prev = from; for (let i = 1; i <= steps; i++) { const s = from * Math.pow(to / from, i / steps); const c = crossings(prev, s, out); for (let k = 0; k < c; k++) got.push(out[k]); prev = s; } return got; };
  // lead-in and hop 1: 400 nm/px to 5 nm/px. The marker (100 px) goes from 40 um to 500 nm: it passes 10 um and 1 um.
  assert.deepEqual(walk(LEAD_IN.nmPerPx, HOPS[0].s1, 264), [1, 2]);
  assert.deepEqual(walk(HOPS[1].s0, HOPS[1].s1, 180), [3]);
  // Round 6: hop 2 is the look ahead. It ends at 0.0667 nm/px (the marker is 6.67 nm), above the 5 nm stop, so no tick.
  // Down to tier D itself (0.05 nm/px) the marker passes it.
  assert.deepEqual(walk(HOPS[2].s0, HOPS[2].s1, 180), []);
  assert.deepEqual(walk(HOPS[2].s0, 0.05, 180), [4]);
  assert.deepEqual(walk(HOPS[0].s1, LEAD_IN.nmPerPx, 264), [2, 1], 'the way up');
  assert.deepEqual(walk(1000, 0.04, 3), [0, 1, 2, 3, 4], 'big steps lose no stop');
  assert.deepEqual(walk(1000, 0.04, 1), [0, 1, 2, 3, 4]);
  assert.equal(crossings(5, 5, out), 0);
  assert.equal(crossings(0, 5, out), 0);
  assert.equal(crossings(NaN, 5, out), 0);
});

// ---------------------------------------------------------------- 5. the limiter
t('limiter: the soft clip is straight below the knee and never passes the ceiling', () => {
  for (let x = -LIMITER.kneeAt; x <= LIMITER.kneeAt; x += 0.05) assert.equal(softClip(x), x);
  let prev = -Infinity;
  for (let x = -50; x <= 50; x += 0.01) { const y = softClip(x); assert.ok(Math.abs(y) <= LIMITER.ceiling); assert.ok(y >= prev); prev = y; }
  assert.ok(LIMITER.ceiling < 1 && softClip(1) < 0.95 && softClip(1) > 0.9);
  const c = clipCurve();
  assert.equal(c.length % 2, 1);
  assert.equal(c[(c.length - 1) / 2], 0);
  assert.ok(Math.max(...c) <= LIMITER.ceiling && Math.min(...c) >= -LIMITER.ceiling);
  assert.ok(Math.abs(c[c.length - 1] - softClip(LIMITER.drive)) < 1e-6);
});
t('limiter: the make-up gain of the compressor is taken out', () => {
  const m = makeupGain(LIMITER.threshold, LIMITER.ratio);
  // 0.6 of the gain that brings a full-scale input back to full scale: 0.6 * |threshold| * (1 - 1 / ratio) dB
  const want = 0.6 * -LIMITER.threshold * (1 - 1 / LIMITER.ratio);
  assert.ok(Math.abs(20 * Math.log10(m) - want) < 1e-9, 'make-up ' + (20 * Math.log10(m)).toFixed(2) + ' dB');
  assert.ok(Math.abs(20 * Math.log10(makeupGain(-10, 12)) - 5.5) < 0.01);
  assert.ok(Math.pow(10, LIMITER.threshold / 20) < LIMITER.kneeAt, 'the compressor starts before the soft clip');
  assert.equal(makeupGain(0, 12), 1);
});

// ---------------------------------------------------------------- 6. the engine on the stand-in context
t('engine: no context before a gesture; the first gesture makes one and every node', () => {
  const { FakeAudioContext, made } = fakeAudio(), page = fakePage();
  const audio = createAudio({ AudioContext: FakeAudioContext, window: page.win, document: page.doc, strict: true, timer: false });
  assert.equal(audio.attach(page.win), audio);
  assert.equal(made.contexts, 0);
  assert.equal(audio.play('hit'), 0);
  audio.setBed('side'); audio.shrink.start(400); audio.shrink.update(300); audio.shrink.stop(); audio.set({ sfx: 0.5, muted: false }); audio.update();
  assert.equal(made.contexts, 0, 'no context without a gesture');
  assert.equal(audio.state().context, 'none');
  page.win.fire('keydown');
  assert.equal(made.contexts, 1);
  assert.equal(audio.state().context, 'running');
  page.win.fire('pointerdown'); page.win.fire('click');
  assert.equal(made.contexts, 1, 'one context only');
  assert.equal(made.byType.osc, POOL.osc + MUSIC_VOICES.osc + PARTIALS + 1, 'the dive adds its rising tone');
  assert.equal(made.byType.buffer, POOL.noise + MUSIC_VOICES.noise + 1, 'the dive adds its rush');
  assert.equal(made.byType.compressor, 1); assert.equal(made.byType.shaper, 1); assert.equal(made.byType.analyser, 2);
  assert.equal(audio.state().counts.nodes, made.nodes, 'the engine counts its nodes');
  assert.equal(audio.state().wanted, 'package', 'the bed asked for before the start is kept');
  assert.equal(audio.state().volume.sfx, 0.5);
  audio.dispose();
  assert.equal(page.win.count() + page.doc.count(), 0, 'dispose takes every listener off');
});
t('engine: every effect plays; playing makes no node', () => {
  const { audio, made, run } = started();
  const before = made.nodes;
  for (const name of SFX_NAMES) {
    run(1.6);
    assert.ok(audio.play(name) > 0, name + ' did not play');
  }
  assert.equal(made.nodes, before, 'no node per effect');
  assert.equal(audio.state().counts.played, SFX_NAMES.length);
  assert.throws(() => audio.play('no_such_sound'), /unknown effect/);
  const soft = createAudio({ AudioContext: fakeAudio().FakeAudioContext, window: null, document: null });
  assert.equal(soft.play('no_such_sound'), 0, 'outside test mode an unknown name is silent');
  assert.equal(soft.state().counts.unknown, 1);
});
t('engine: the live voices stay inside the pool under a burst', () => {
  const { audio, run } = started();
  let most = 0, k = 0;
  run(4, () => { for (let j = 0; j < 4; j++) audio.play(SFX_NAMES[(k++ * 7) % SFX_NAMES.length], { pan: ((k % 5) - 2) / 2, gain: 1.5, rate: 1 + (k % 3) * 0.1 }); const st = audio.state(); if (st.live > most) most = st.live; assert.ok(st.live <= st.voices); });
  assert.equal(audio.state().voices, POOL.osc + POOL.noise);
  assert.ok(most >= 16, 'the burst used the pool: ' + most);
  const st = audio.state();
  assert.ok(st.pool.stolen > 0 && st.pool.gapped > 0);
  audio.stopAll();
  assert.equal(audio.state().live, 0);
});
t('engine: the sequencer plays each song with no new node, and a song change waits for the fade', () => {
  const { audio, made, run } = started();
  const before = made.nodes;
  for (const id of ['package', 'die', 'transistor', 'boss']) {
    audio.music(id);
    run(1);
    assert.equal(audio.state().song, id);
    const n0 = audio.state().counts.notes;
    run(4);
    const s = songOf(id), got = audio.state().counts.notes - n0, out = [];
    let want = 0;
    for (let st = 0; st < Math.floor(4 / s.stepDur); st++) want += stepNotes(s, audio.state().step + st, 1, out);
    assert.ok(got > 0 && Math.abs(got - want) <= want * 0.5 + 6, `${id}: ${got} notes in 4 s, about ${want} expected`);
  }
  audio.music('die');
  run(0.2);
  assert.equal(audio.state().song, 'boss', 'the old song is still fading');
  const fading = audio.state().counts.notes;
  run(0.2);
  assert.equal(audio.state().counts.notes, fading, 'nothing is scheduled in the fade');
  run(0.3);
  assert.equal(audio.state().song, 'die');
  audio.music(null); run(1);
  assert.equal(audio.state().song, null);
  assert.equal(made.nodes, before, 'no node per note');
  assert.throws(() => audio.music('polka'), /unknown song/);
});
t('engine: the boss theme follows the boss phase, and the bed comes back after the fight', () => {
  const { audio, run } = started();
  audio.event('view:change', { from: null, to: 'plan' });
  run(1);
  assert.equal(audio.state().song, 'die');
  audio.event('game:spawn', { src: 'latchup', x: 0 });
  run(1);
  assert.equal(audio.state().song, 'boss');
  assert.equal(audio.state().intensity, 1);
  const rate = () => { const a = audio.state().counts.notes; run(3.5); return audio.state().counts.notes - a; };
  const r1 = rate();
  assert.ok(audio.event('game:boss:phase', { amount: 2 }) > 0, 'the phase change sounds');
  assert.equal(audio.state().intensity, 2);
  const r2 = rate();
  audio.event('game:boss:phase', { amount: 3 });
  const r3 = rate();
  assert.ok(r1 < r2 && r2 < r3, `notes per 3.5 s by phase: ${r1}, ${r2}, ${r3}`);
  audio.event('view:change', { from: 'plan', to: 'solid' });
  run(1);
  assert.equal(audio.state().song, 'boss', 'a view change does not end the boss theme');
  audio.event('game:run:end', { kind: 'won' });
  run(1);
  assert.equal(audio.state().song, 'transistor');
  audio.setBed('package'); run(1);
  assert.equal(audio.state().song, 'package');
  assert.throws(() => audio.setBed('cellar'));
});
t('engine: silent while the page is hidden, back when it shows, and nothing is scheduled in between', () => {
  const { audio, made, page, ctx, run } = started();
  audio.music('boss'); run(1);
  page.hide(true);
  assert.equal(ctx.state, 'suspended');
  assert.equal(audio.state().hidden, true);
  const calls = made.calls, notes = audio.state().counts.notes;
  assert.equal(audio.play('hit'), 0, 'no effect while hidden');
  for (let i = 0; i < 60; i++) audio.update();
  page.win.fire('pointerdown'); page.win.fire('keydown');
  assert.equal(ctx.state, 'suspended', 'a tap on a hidden page does not start the sound');
  assert.equal(audio.state().counts.notes, notes);
  assert.equal(made.calls, calls, 'no AudioParam call while hidden');
  page.hide(false);
  assert.equal(ctx.state, 'running');
  run(1);
  assert.ok(audio.state().counts.notes > notes);
  // pagehide and pageshow (the back-forward cache), freeze and resume
  page.win.fire('pagehide'); assert.equal(ctx.state, 'suspended');
  page.win.fire('pageshow'); assert.equal(ctx.state, 'running');
  page.doc.fire('freeze'); assert.equal(ctx.state, 'suspended');
  page.doc.fire('resume'); assert.equal(ctx.state, 'running');
  // hide and show in one tick leaves it running; hide, show, hide leaves it silent
  page.hide(true); page.hide(false); assert.equal(ctx.state, 'running');
  page.hide(true); page.hide(false); page.hide(true); assert.equal(ctx.state, 'suspended');
  // something else resumes the context while the page is hidden: the engine suspends it again
  ctx.resume();
  assert.equal(ctx.state, 'suspended');
  page.hide(false); assert.equal(ctx.state, 'running');
});
t('engine: mute, volumes and hold', () => {
  const { audio, ctx, run } = started();
  assert.deepEqual(audio.state().volume, { ...DEFAULT_VOLUME });
  audio.set({ muted: true });
  assert.equal(audio.muted, true);
  assert.equal(audio.play('hit'), 0, 'no effect is started while muted');
  audio.set({ muted: false, master: 2, music: -1, sfx: 0.25 });
  assert.deepEqual(audio.state().volume, { master: 1, music: 0, sfx: 0.25 });
  run(0.2);
  assert.ok(audio.play('hit') > 0);
  audio.set({ sfx: 0 });
  run(0.2);
  assert.equal(audio.play('hit'), 0);
  audio.event('pause', { reason: 'contextlost' });
  assert.equal(ctx.state, 'suspended'); assert.equal(audio.state().held, true);
  audio.event('resume', { reason: 'contextrestored' });
  assert.equal(ctx.state, 'running');
  audio.event('pause', { reason: 'menu' });
  assert.equal(ctx.state, 'running', 'a pause menu keeps its sounds');
  audio.set({ sfx: 0.9 });
  assert.ok(audio.event('ui:ok', null) > 0);
  const m = audio.meter('out');
  assert.deepEqual(m, { peak: 0, rms: 0, flat: 0 });
});
t('engine: the shrink tone follows the scale and ticks at the ladder stops', () => {
  const { audio, made, ctx, run } = started();
  const before = made.nodes;
  audio.event('descent:start', { port: 'P1' });
  assert.equal(audio.shrink.active, true);
  const ticks = 264, seen = [];
  for (let k = 0; k <= ticks; k++) {
    ctx.currentTime += 1 / 60;
    const prev = audio.shrink.ticks, o = audio.shrink.octaves;
    audio.shrink.update(LEAD_IN.nmPerPx * Math.pow(HOPS[0].s1 / LEAD_IN.nmPerPx, k / ticks));
    if (k > 0) assert.ok(audio.shrink.octaves > o, 'the tone falls on every tick');
    if (audio.shrink.ticks > prev) seen.push(audio.shrink.lastTick);
  }
  assert.deepEqual(seen, [1, 2]);
  assert.ok(Math.abs(audio.shrink.octaves - octavesAt(HOPS[0].s1)) < 1e-9);
  audio.event('descent:end', {});
  assert.equal(audio.shrink.active, false);
  audio.shrink.update(1);
  assert.equal(audio.shrink.ticks, 2, 'no tick after the stop');
  assert.equal(made.nodes, before);
  run(0.1);
});
t('engine: bound to the event bus, a real fight plays its sounds', () => {
  const { audio, made, ctx } = started();
  const bus = createEvents();
  let scale = 0;
  const off = audio.bind(bus, { scale: () => scale });
  audio.listener.on = true; audio.listener.x = 240;
  bus.emit('view:change', { from: null, to: 'side' });
  const heard = {};
  for (const name of EVENT_NAMES) bus.on(name, () => { heard[name] = (heard[name] || 0) + 1; });
  const before = made.nodes;
  for (const [foes, boss] of [[['killer_particle', 'via_void'], false], [['seu_strike', 'hot_carrier'], false], [[], true]]) {
    const game = createGame({ seed: 11, view: 'side', events: bus, boss, enemies: foes.map((type, i) => ({ type, x: 300 + i * 60, y: 200 })) });
    const bot = createBot({ skill: 0.9, seed: 3 });
    for (let k = 0; k < 60 * 60 && game.run.status === 'playing'; k++) {
      game.step(bot.act(game));
      if (k % 23 === 0) bus.emit('step', null);
      ctx.currentTime += 1 / 60;
      bus.emit('tick', { tick: k });
      audio.update();
    }
  }
  bus.emit('descent:start', { port: 'P1' });
  for (let k = 0; k <= 100; k++) { scale = 400 * Math.pow(5 / 400, k / 100); ctx.currentTime += 1 / 60; bus.emit('tick', { tick: k }); }
  bus.emit('descent:end', { port: 'P1' });
  const st = audio.state();
  for (const name of ['game:swing', 'game:hit', 'game:telegraph', 'game:kill', 'game:roll']) assert.ok(heard[name] > 0, 'the fights sent ' + name);
  assert.ok(st.counts.played > 50, 'effects played: ' + st.counts.played);
  assert.ok(st.counts.events >= st.counts.played);
  assert.equal(st.shrink.ticks, 2);
  assert.equal(made.nodes, before, 'a fight makes no node');
  assert.ok(heard['game:spawn'] > 0);
  off();
  const played = audio.state().counts.played;
  bus.emit('game:jump', { x: 0 });
  assert.equal(audio.state().counts.played, played, 'unbind stops the sounds');
});
t('engine: a browser with no Web Audio gets a silent engine', () => {
  const page = fakePage();
  const audio = createAudio({ AudioContext: null, window: page.win, document: page.doc }).attach(page.win);
  page.win.fire('pointerdown');
  assert.equal(audio.start(), false);
  assert.equal(audio.play('hit'), 0);
  audio.setBed('plan'); audio.update(); audio.shrink.start(400); audio.shrink.update(100); audio.event('game:hit', { kind: '' }); audio.set({ muted: true }); audio.setHeld(true); audio.setHeld(false);
  assert.equal(audio.state().supported, false);
  class Broken { constructor() { throw new Error('no device'); } }
  const b = createAudio({ AudioContext: Broken, window: page.win, document: page.doc });
  assert.equal(b.start(), false);
  assert.equal(b.start(), false);
  assert.match(b.state().failed, /no device/);
});

console.log(`\naudio.test: ${count} tests passed`);
