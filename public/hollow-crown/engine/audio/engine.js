// Audio context, buses, voices and the spatial mix.
// Graph: voice -> (pan -> low-pass) -> bus (sfx, ui, music, ambience) -> master -> compressor -> out.
// The context is made on the first user gesture and suspended while the page is hidden.
// Scheduling notes: Chris Wilson, "A Tale of Two Clocks" (web.dev, 2013).
import { createRng } from '../core/index.js';
import { bakeAll, BUSES } from './synth.js';

export const MAX_VOICES = 32;
export const REPEAT_GUARD = 0.04; // seconds between two starts of the same sound

// Voice bookkeeping, no WebAudio. take() returns a record or null (dropped).
// A full pool or a full per-sound cap steals the quietest voice, but only for a louder sound.
export function createVoices({ max = MAX_VOICES, guard = REPEAT_GUARD } = {}) {
  const active = [];
  const last = new Map();
  const purge = (now) => {
    for (let i = active.length - 1; i >= 0; i--) if (active[i].end <= now) active.splice(i, 1);
  };
  const quietest = (id) => {
    let v = null;
    for (const a of active) {
      if (id !== undefined && a.id !== id) continue;
      if (!v || a.prio < v.prio || (a.prio === v.prio && a.start < v.start)) v = a;
    }
    return v;
  };
  return {
    active,
    take(id, { now, prio = 1, cap = max, end = now + 1 }) {
      purge(now);
      const t = last.get(id);
      if (t !== undefined && now - t < guard - 1e-9) return null;
      let victim = null;
      let same = 0;
      for (const a of active) if (a.id === id) same++;
      if (same >= cap) victim = quietest(id);
      else if (active.length >= max) victim = quietest();
      if (victim && prio <= victim.prio) return null;
      if (victim) active.splice(active.indexOf(victim), 1);
      const rec = { id, prio, start: now, end, stolen: victim, node: null };
      active.push(rec);
      last.set(id, now);
      return rec;
    },
    release(rec) {
      const i = active.indexOf(rec);
      if (i >= 0) active.splice(i, 1);
    },
    count(now, id) {
      purge(now);
      if (id === undefined) return active.length;
      let n = 0;
      for (const a of active) if (a.id === id) n++;
      return n;
    },
  };
}

// Pan, gain and low-pass for a sound at world (x, z) seen from the camera.
// listener: { x, z, view: { w, h } } in tiles. On screen: full gain and no filter.
// Off screen the gain and the filter fall with distance in screen widths.
export function spatial(listener, x, z) {
  if (x === undefined || z === undefined || !listener) return { pan: 0, gain: 1, lp: 20000 };
  const hw = Math.max(1, listener.view.w / 2), hh = Math.max(1, listener.view.h / 2);
  const dx = (x - listener.x) / hw, dz = (z - listener.z) / hh;
  const pan = Math.max(-1, Math.min(1, dx)) * 0.8;
  const e = Math.max(Math.abs(dx), Math.abs(dz));
  if (e <= 1) return { pan, gain: 1, lp: 20000 };
  const k = e - 1;
  return { pan, gain: Math.max(0.04, 1 / (1 + k * 1.5)), lp: Math.max(500, 20000 / (1 + k * 3)) };
}

const dB = (d) => Math.pow(10, d / 20);

// opts: { context: () => AudioContext, listen (gesture and visibility listeners, default true),
//         seed, maxVoices, guard, target (event target, default window) }
export function createAudio(opts = {}) {
  const makeCtx = opts.context || (() => {
    const C = globalThis.AudioContext || globalThis.webkitAudioContext;
    return new C({ latencyHint: 'interactive' });
  });
  const pool = createVoices({ max: opts.maxVoices || MAX_VOICES, guard: opts.guard ?? REPEAT_GUARD });
  const rng = createRng(opts.seed ?? 1).stream('fx');
  const sounds = new Map();
  const busGain = { sfx: 1, ui: 1, music: 0.7, ambience: 0.6, master: 1 };
  const buses = {};
  const loops = new Set();
  const listeners = [];
  const listener = { x: 0, z: 0, view: { w: 32, h: 18 } };
  let ctx = null, master = null, comp = null;
  let unlocked = false, userSuspended = false, hidden = false;

  function build() {
    ctx = makeCtx();
    comp = ctx.createDynamicsCompressor();
    // Gentle bus compression so stacked hits do not clip.
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4;
    comp.attack.value = 0.004; comp.release.value = 0.2;
    master = ctx.createGain();
    master.gain.value = busGain.master;
    master.connect(comp).connect(ctx.destination);
    for (const b of BUSES) {
      const g = ctx.createGain();
      g.gain.value = busGain[b];
      g.connect(master);
      buses[b] = g;
    }
  }

  const running = () => unlocked && ctx && ctx.state === 'running';

  function stopVoice(rec, fade = 0.015) {
    const n = rec.node;
    if (!n) return;
    const t = ctx.currentTime;
    n.gain.gain.cancelScheduledValues(t);
    n.gain.gain.setTargetAtTime(0, t, fade / 3);
    try { n.src.stop(t + fade); } catch (e) { /* already stopped */ }
  }

  function connectOut(src, gainNode, sp, bus) {
    let node = src.connect(gainNode);
    if (sp.pan !== 0 && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = sp.pan;
      node = node.connect(p);
    }
    if (sp.lp < 18000) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = sp.lp;
      node = node.connect(f);
    }
    node.connect(buses[bus] || buses.sfx);
  }

  const api = {
    get ctx() { return ctx; },
    get state() { return unlocked && ctx ? ctx.state : 'locked'; },
    get unlocked() { return unlocked; },
    get voices() { return ctx ? pool.count(ctx.currentTime) : 0; },
    rng,
    listener,
    now: () => (ctx ? ctx.currentTime : 0),
    bus: (name) => buses[name],
    on(fn) { listeners.push(fn); },

    // Call from a user gesture. Makes the context once and resumes it.
    unlock() {
      if (!ctx) build();
      const first = !unlocked;
      unlocked = true;
      const p = hidden ? Promise.resolve() : Promise.resolve(ctx.resume());
      return p.then(() => {
        if (first) for (const fn of listeners) fn('unlock', api);
        return api.state;
      });
    },

    // Registers a baked buffer. opts: { max: per-sound voices, bus }.
    add(id, buffer, o = {}) { sounds.set(id, { buffer, max: o.max || 8, bus: o.bus || 'sfx' }); },
    has: (id) => sounds.has(id),

    // Bakes { id: patch } and registers each; reads patch.max and patch.bus.
    async load(patches, o) {
      const bufs = await bakeAll(patches, o);
      for (const id of Object.keys(bufs)) api.add(id, bufs[id], { max: patches[id].max, bus: patches[id].bus });
      return bufs;
    },

    // One-shot. o: { x, z, gain, pitch, bus, vary (default true) }. Returns the voice or null.
    play(id, o = {}) {
      if (!running()) return null;
      const s = sounds.get(id);
      if (!s) return null;
      const sp = spatial(listener, o.x, o.z);
      const prio = (o.gain ?? 1) * sp.gain;
      let rate = o.pitch ?? 1, gain = prio;
      if (o.vary !== false) { rate *= 1 + rng.range(-0.05, 0.05); gain *= dB(rng.range(-2, 2)); }
      const now = ctx.currentTime;
      const rec = pool.take(id, { now, prio, cap: s.max, end: now + s.buffer.duration / rate });
      if (!rec) return null;
      if (rec.stolen) stopVoice(rec.stolen);
      const src = ctx.createBufferSource();
      src.buffer = s.buffer;
      src.playbackRate.value = rate;
      const g = ctx.createGain();
      g.gain.value = gain;
      connectOut(src, g, sp, o.bus || s.bus);
      rec.node = { src, gain: g };
      src.onended = () => { pool.release(rec); try { g.disconnect(); } catch (e) { /* gone */ } };
      src.start(now);
      return rec;
    },

    // Looping sound (beds, channels). Not counted in the 32 one-shot voices.
    loop(id, o = {}) {
      if (!unlocked || !ctx) return null;
      const s = sounds.get(id);
      if (!s) return null;
      const src = ctx.createBufferSource();
      src.buffer = s.buffer;
      src.loop = true;
      src.playbackRate.value = o.pitch ?? 1;
      const g = ctx.createGain();
      const t = ctx.currentTime;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(o.gain ?? 1, t + (o.fade ?? 0.05));
      connectOut(src, g, spatial(listener, o.x, o.z), o.bus || s.bus);
      src.start(t);
      const h = {
        id,
        setGain(v, fade = 0.1) {
          const n = ctx.currentTime;
          g.gain.cancelScheduledValues(n);
          g.gain.setTargetAtTime(v, n, fade / 3);
        },
        setPitch(r) { src.playbackRate.setTargetAtTime(r, ctx.currentTime, 0.05); },
        stop(fade = 0.1) {
          if (!loops.has(h)) return;
          loops.delete(h);
          h.setGain(0, fade);
          try { src.stop(ctx.currentTime + fade + 0.05); } catch (e) { /* already stopped */ }
        },
      };
      loops.add(h);
      return h;
    },

    setBus(name, v, fade = 0.05) {
      if (!(name in busGain)) throw new Error('audio: no bus ' + name);
      busGain[name] = v;
      const node = name === 'master' ? master : buses[name];
      if (node && ctx) node.gain.setTargetAtTime(v, ctx.currentTime, fade / 3);
    },

    // Camera center and view size in tiles. viewRect: { w, h } or { x0, z0, x1, z1 }.
    setListener(x, z, viewRect) {
      listener.x = x; listener.z = z;
      if (viewRect) {
        listener.view.w = viewRect.w ?? Math.abs(viewRect.x1 - viewRect.x0);
        listener.view.h = viewRect.h ?? Math.abs(viewRect.z1 - viewRect.z0);
      }
    },

    suspend() { userSuspended = true; return ctx ? Promise.resolve(ctx.suspend()) : Promise.resolve(); },
    resume() {
      userSuspended = false;
      return running() || !ctx || hidden ? Promise.resolve() : Promise.resolve(ctx.resume());
    },

    // For __hc.audio().
    info() {
      const playing = [];
      if (ctx) { pool.count(ctx.currentTime); for (const a of pool.active) playing.push(a.id); }
      for (const h of loops) playing.push(h.id);
      return { unlocked, state: api.state, playing };
    },

    dispose() {
      detach();
      for (const h of [...loops]) h.stop(0);
      if (ctx && ctx.close) ctx.close();
    },
  };

  // Gesture unlock and the hidden-page rule.
  const doc = globalThis.document;
  const target = opts.target || globalThis.window;
  const onGesture = () => {
    api.unlock().then((st) => { if (st === 'running') detachGesture(); });
  };
  const onVis = () => {
    hidden = doc.visibilityState === 'hidden';
    if (!ctx || !unlocked) return;
    if (hidden) ctx.suspend();
    else if (!userSuspended) ctx.resume();
  };
  const GESTURES = ['pointerdown', 'keydown', 'touchend'];
  const detachGesture = () => { for (const e of GESTURES) target.removeEventListener(e, onGesture, true); };
  const detach = () => {
    if (opts.listen === false || !target) return;
    detachGesture();
    if (doc) { doc.removeEventListener('visibilitychange', onVis); globalThis.removeEventListener?.('pagehide', onHide); globalThis.removeEventListener?.('pageshow', onShow); }
  };
  const onHide = () => { hidden = true; if (ctx && unlocked) ctx.suspend(); };
  // A page brought back from the back-forward cache gets pageshow and no visibilitychange: the sound comes back.
  const onShow = () => { hidden = doc ? doc.visibilityState === 'hidden' : false; if (ctx && unlocked && !hidden && !userSuspended) ctx.resume(); };
  if (opts.listen !== false && target) {
    for (const e of GESTURES) target.addEventListener(e, onGesture, true);
    if (doc) {
      hidden = doc.visibilityState === 'hidden';
      doc.addEventListener('visibilitychange', onVis);
      globalThis.addEventListener?.('pagehide', onHide);
      globalThis.addEventListener?.('pageshow', onShow);
    }
  }
  return api;
}
