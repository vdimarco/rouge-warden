// Music: a step sequencer with a 100 ms lookahead on a 25 ms timer.
// Pattern from Chris Wilson, "A Tale of Two Clocks" (web.dev, 2013): a coarse JS timer
// schedules every note that falls inside the next 100 ms on the audio clock.
//
// Song data (game/audio/songs.js owns the real songs):
// {
//   instruments: { pluck: patch, drum: patch, ... },        // synth patches, baked once per instrument
//   songs: { day: song, night: song, ... },                  // looping states
//   stings: { kill: song, ... },                             // play once over the current state
// }
// song: { bpm, steps (per loop), div (steps per beat, default 4), gain,
//         layers: { name: { inst, gain, group, off, notes: [[step, midi, len, vel], ...] or hits: 'x..x', note } } }
// `group` names a layer switch for setLayer (default: the layer name). `off: true` starts it muted.
import { bakeAll, schedulePatch } from './synth.js';

export const LOOKAHEAD = 0.1; // seconds
export const TIMER_MS = 25;

// Pure scheduler. onStep(step, time) is called once for every step, ahead of time.
// If the timer stalls past a step, the missed steps are skipped (not played late) and the grid is kept.
export function createSequencer({ now, onStep, lookahead = LOOKAHEAD }) {
  let running = false, steps = 16, dur = 0.125;
  let t0 = 0, n = 0, base = 0; // next step time = t0 + n * dur; step index = (base + n) % steps
  const seq = {
    get running() { return running; },
    get nextTime() { return t0 + n * dur; },
    get stepDur() { return dur; },
    start({ bpm = 120, steps: s = 16, div = 4, at } = {}) {
      steps = s; dur = 60 / bpm / div;
      t0 = at ?? now() + 0.05; n = 0; base = 0;
      running = true;
      seq.tick();
    },
    setTempo(bpm, div = 4) {
      const next = t0 + n * dur;
      base = (base + n) % steps;
      t0 = next; n = 0; dur = 60 / bpm / div;
    },
    stop() { running = false; },
    tick() {
      if (!running) return;
      const t = now();
      let next = t0 + n * dur;
      if (next < t) {
        n += Math.ceil((t - next) / dur - 1e-9);
        next = t0 + n * dur;
        if (next < t) { n++; next = t0 + n * dur; }
      }
      while (next < t + lookahead && running) {
        onStep((base + n) % steps, next);
        n++;
        next = t0 + n * dur;
      }
    },
  };
  return seq;
}

const midiOf = (hz) => 69 + 12 * Math.log2(hz / 440);

// Expands a layer into a per-step list of [midi, lenSteps, vel].
function compileLayer(layer, steps) {
  const at = Array.from({ length: steps }, () => []);
  if (layer.hits) {
    for (let i = 0; i < layer.hits.length && i < steps; i++) {
      const c = layer.hits[i];
      if (c === 'x' || c === 'X') at[i].push([layer.note ?? 60, 1, c === 'X' ? 1 : 0.7]);
    }
  }
  for (const nt of layer.notes || []) {
    const [s, midi, len = 1, vel = 1] = nt;
    if (s >= 0 && s < steps) at[s].push([midi, len, vel]);
  }
  return at;
}

// opts: { timer: { set(fn, ms), clear(id) } } for tests.
export function createMusic(audio, data, opts = {}) {
  const timer = opts.timer || { set: (f, ms) => setInterval(f, ms), clear: (id) => clearInterval(id) };
  const inst = {}; // name -> { buf, midi }
  const groups = {}; // group name -> on
  const players = new Set();
  let ready = null, timerId = null, wanted = null, current = null;

  function prepare() {
    if (ready) return ready;
    const patches = data.instruments || {};
    ready = bakeAll(patches).then((bufs) => {
      for (const k of Object.keys(bufs)) {
        const p = patches[k], e = p.env || {};
        // Sustain room in the baked buffer: a longer note with a sustain level is played live instead.
        const room = p.wave && e.s > 0 ? (e.a || 0) + (e.d ?? 0.2) + (e.hold || 0) : Infinity;
        inst[k] = { buf: bufs[k], midi: midiOf(p.freq ?? 440), patch: p, room };
      }
    });
    return ready;
  }

  function note(name, midi, time, len, vel, dest) {
    const ins = inst[name];
    if (!ins) return;
    const ctx = audio.ctx;
    const ratio = Math.pow(2, (midi - ins.midi) / 12);
    if (len > ins.room) {
      const out = ctx.createGain();
      out.gain.value = vel;
      out.connect(dest);
      const end = schedulePatch(ctx, ins.patch, out, time, { ratio, hold: len - ins.room });
      setTimeout(() => out.disconnect(), (end - ctx.currentTime) * 1000 + 300);
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = ins.buf;
    src.playbackRate.value = ratio;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vel, time);
    g.gain.setTargetAtTime(0, time + len, 0.04); // release at the note end
    src.connect(g).connect(dest);
    src.start(time);
    src.stop(time + len + 0.25);
    src.onended = () => g.disconnect();
  }

  function makePlayer(song, { once = false, fade = 0 } = {}) {
    const ctx = audio.ctx;
    const out = ctx.createGain();
    const t = ctx.currentTime;
    out.gain.setValueAtTime(fade > 0 ? 0 : song.gain ?? 1, t);
    if (fade > 0) out.gain.linearRampToValueAtTime(song.gain ?? 1, t + fade);
    out.connect(audio.bus('music'));
    const steps = song.steps || 16;
    const layers = [];
    const gnodes = {};
    for (const [name, l] of Object.entries(song.layers || {})) {
      const group = l.group || name;
      if (!(group in groups)) groups[group] = !l.off;
      if (!gnodes[group]) {
        const gg = ctx.createGain();
        gg.gain.value = groups[group] ? 1 : 0;
        gg.connect(out);
        gnodes[group] = gg;
      }
      layers.push({ inst: l.inst, gain: l.gain ?? 1, at: compileLayer(l, steps), dest: gnodes[group] });
    }
    const p = { song, out, gnodes, once, played: 0, endAt: Infinity };
    const stepDur = 60 / (song.bpm || 120) / (song.div || 4);
    p.seq = createSequencer({
      now: () => ctx.currentTime,
      onStep(step, time) {
        if (once && p.played >= steps) { p.seq.stop(); p.endAt = time + 2; return; }
        p.played++;
        for (const L of layers) for (const [midi, len, vel] of L.at[step]) note(L.inst, midi, time, len * stepDur, vel * L.gain, L.dest);
      },
    });
    p.seq.start({ bpm: song.bpm || 120, steps, div: song.div || 4 });
    players.add(p);
    return p;
  }

  function fadeOut(p, fade) {
    const ctx = audio.ctx;
    const t = ctx.currentTime;
    p.out.gain.cancelScheduledValues(t);
    p.out.gain.setValueAtTime(p.out.gain.value, t);
    p.out.gain.linearRampToValueAtTime(0, t + Math.max(0.01, fade));
    p.endAt = t + fade + 0.3;
    p.fading = true;
  }

  function tick() {
    if (audio.state !== 'running') return;
    const t = audio.ctx.currentTime;
    for (const p of players) {
      if (t >= p.endAt) { p.seq.stop(); players.delete(p); setTimeout(() => p.out.disconnect(), 400); continue; }
      if (!p.fading) p.seq.tick();
    }
    if (!players.size && !wanted) { timer.clear(timerId); timerId = null; }
  }
  const ensureTimer = () => { if (timerId === null) timerId = timer.set(tick, TIMER_MS); };

  function apply(fade) {
    if (!audio.unlocked || !inst || !ready) return;
    ready.then(() => {
      if (!wanted || audio.state === 'locked') return;
      if (current && current.song === data.songs[wanted.name] && !current.fading) return;
      if (current) fadeOut(current, wanted.fade);
      const song = data.songs[wanted.name];
      current = makePlayer(song, { fade: fade ?? wanted.fade });
      ensureTimer();
    });
  }

  audio.on((ev) => { if (ev === 'unlock') { prepare(); apply(); } });
  if (audio.unlocked) prepare();

  return {
    get state() { return wanted ? wanted.name : null; },
    get ready() { return prepare(); },
    layers: groups,
    players,
    setState(name, fade = 1.5) {
      if (!data.songs || !data.songs[name]) throw new Error('music: no song ' + name);
      if (wanted && wanted.name === name) return;
      wanted = { name, fade };
      if (audio.unlocked) { prepare(); apply(fade); }
    },
    setLayer(name, on, fade = 0.6) {
      groups[name] = !!on;
      if (!audio.ctx) return;
      const t = audio.ctx.currentTime;
      for (const p of players) {
        const g = p.gnodes[name];
        if (!g) continue;
        g.gain.cancelScheduledValues(t);
        g.gain.setTargetAtTime(on ? 1 : 0, t, fade / 3);
      }
    },
    sting(name) {
      const song = data.stings && data.stings[name];
      if (!song) throw new Error('music: no sting ' + name);
      if (audio.state !== 'running') return;
      prepare().then(() => { makePlayer(song, { once: true }); ensureTimer(); });
    },
    stop(fade = 1) {
      wanted = null;
      if (!audio.ctx) return;
      for (const p of players) fadeOut(p, fade);
      current = null;
    },
  };
}
