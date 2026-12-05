// View changes.
// 1. createTransitions: a dither dissolve from the last frame to the next ones. It steps in sim ticks, so ?test is exact.
//    Source for the dissolve idea: Bayer dither as a mask (renderer TRANS_FS).
// 2. createDescentPlayer: the tier change of normal play. It drives engine/descent/ (the log-scale zoom) in sim ticks.
//    The frames go through the real renderer and the lighting module (descent.run with draw:false, then handle.draw()).

import { descent, drawTo, HOPS } from '../descent/index.js';
import { createDraft } from '../descent/drafts.js';

// The first descent (side to plan) is the dive the user picked (AUDIT A7): draft B2, "Plunge", about 10 s. When it
// plays again it is the 3 s cut BR. Both can be skipped after skipAfter ticks. The other hops keep the zoom of
// descent/index.js. Draft timings in descent/drafts.js VERSIONS.
export const DIVE = Object.freeze({ full: 'B2', repeat: 'BR' });
const DRAFTS = {};
const draftOf = (id) => DRAFTS[id] || (DRAFTS[id] = createDraft(id));
export const diveTicks = (id) => Math.round(draftOf(id).duration * 60);

export const TRANSITION_TICKS = 30;

export function createTransitions(renderer) {
  let active = null;
  const T = {
    get active() { return !!active; },
    get progress() { return active ? active.k / active.n : 1; },
    // Capture the last frame, then run swap() once. The dissolve starts at once.
    // opts: { ticks = 30, flash = 0.6 }. flash is the peak of a short exposure flash in the middle.
    start(swap, opts = {}) {
      const had = renderer.transition.capture();
      swap();
      if (!had) { active = null; return; }
      active = { k: 0, n: Math.max(1, opts.ticks ?? TRANSITION_TICKS), flash: opts.flash ?? 0.6 };
      apply();
    },
    // One sim tick.
    tick() {
      if (!active) return;
      active.k++;
      if (active.k >= active.n) { active = null; renderer.transition.clear(); return; }
      apply();
    },
    cancel() { active = null; renderer.transition.clear(); },
  };
  function apply() {
    const p = active.k / active.n;
    // Flash peaks in the middle (a quick exposure), zoom stays whole.
    const flash = Math.max(0, 1 - Math.abs(p - 0.5) * 4) * active.flash;
    renderer.transition.set({ t: p, zoomSnap: 1, zoomLive: 1, flash, flashColor: '#e8ffff' });
  }
  return T;
}

// Lengths of a descent in sim ticks (60 per second).
//   full: the first time a hop plays. 3 s, with the scale ruler, the tier card and the skip hint.
//   lead: the hair lead-in (AUDIT A5) before the first full side to plan hop. 1.4 s more, so that descent is 264 ticks.
//   short: the same hop again. 0.8 s.
//   up: going back up through a port. The reverse, 0.6 s.
//   skipAfter: a key skips a full descent from this tick on (0.5 s).
export const DESCENT_TICKS = Object.freeze({ full: 180, lead: 84, short: 48, up: 36, skipAfter: 30 });

// The hop id of a one-step view change, or null. 'side','plan' and 'plan','side' both give 'side-plan'.
export function hopIdFor(from, to) {
  const h = HOPS.find((x) => (x.from === from && x.to === to) || (x.from === to && x.to === from));
  return h ? h.id : null;
}

// Pick the length of a descent. seen: the save's hops map. Pure.
export function descentPlan(from, to, seen = {}) {
  const hop = hopIdFor(from, to);
  if (!hop) return null;
  const reverse = HOPS.find((x) => x.id === hop).from !== from;
  const kind = reverse ? 'up' : seen[hop] ? 'short' : 'full';
  // The lead-in (the hair) plays once: before the first full hop out of tier A. It adds its own ticks, so the hop keeps its 3 s.
  if (hop === HOPS[0].id && !reverse) {
    const dive = kind === 'full' ? DIVE.full : DIVE.repeat;
    return { hop, reverse, kind, leadIn: false, dive, ticks: diveTicks(dive), skipAfter: DESCENT_TICKS.skipAfter };
  }
  // The hair lead-in (DESCENT_TICKS.lead) was the start of the first descent. The dive replaces it.
  return { hop, reverse, kind, leadIn: false, dive: null, ticks: DESCENT_TICKS[kind], skipAfter: kind === 'full' ? DESCENT_TICKS.skipAfter : Infinity };
}

// createDescentPlayer(renderer, lighting) -> player
//   start(from, to, { seed, seen, onDone, start: [x, y] }) -> plan or null. start: the hero's place on the screen. tick(skipPressed) once per sim tick. draw() once per frame.
//   state() -> null or { hop, kind, reverse, k, ticks, t, skippable }.
export function createDescentPlayer(renderer, lighting) {
  let run = null, plan = null, k = 0, onDone = null, from = null, to = null, nm = 0;
  const P = {
    get active() { return !!run; },
    start(a, b, opts = {}) {
      const p = descentPlan(a, b, opts.seen);
      if (!p) return null;
      plan = p; k = 0; from = a; to = b; onDone = opts.onDone || null; nm = 0;
      if (p.dive) { run = diveRun(draftOf(p.dive)); return p; }
      run = descent.run(renderer, a, b, {
        seed: opts.seed ?? 1, duration: (p.ticks / 60) * 1000, draw: false, lighting, skippable: false, skipHint: p.kind === 'full',
        leadIn: p.leadIn, leadMs: (DESCENT_TICKS.lead / 60) * 1000, start: opts.start,
      });
      return p;
    },
    // One sim tick. skipPressed: a key went down this tick. Returns true on the tick the descent ends.
    tick(skipPressed) {
      if (!run) return false;
      k++;
      const end = k >= plan.ticks || (skipPressed && k >= plan.skipAfter);
      if (end) {
        const info = { ...plan, from, to, skipped: k < plan.ticks, k };
        run.skip();
        const cb = onDone; run = null; onDone = null;
        if (cb) cb(info);
        return true;
      }
      run.seek(k / plan.ticks);
      return false;
    },
    // The frame is drawn from the descent's pooled buffers. Its scale is kept for the shrink tone (engine/audio).
    draw() { if (run) { const fr = run.draw(); if (fr && fr.hud) nm = fr.hud.nmPerPx; else if (fr && fr.info) nm = fr.info.nmPerPx; } },
    nmPerPx: () => (run ? nm : 0),
    // The dive's state for its sound, read once a tick (audio/engine.js dive): null outside a dive.
    dive() { return run && run.dive ? run.dive() : null; },
    cancel() { run = null; onDone = null; },
    state() { return run ? { hop: plan.hop, kind: plan.kind, reverse: plan.reverse, dive: plan.dive, k, ticks: plan.ticks, t: k / plan.ticks, skippable: k >= plan.skipAfter, phase: run.dive ? run.dive().phase : null } : null; },
  };
  // A dive run has the shape of a descent run: seek(u), draw(), skip(). Its time is u times the draft's length.
  function diveRun(d) {
    let u = 0, fresh = true;
    const at = (hint) => d.frame(Math.min(u, 0.9999) * d.duration, { game: true, hint });
    return {
      seek(x) { u = Math.max(0, Math.min(1, x)); },
      skip() { u = 1; },
      draw() { const fr = at(k >= plan.skipAfter); drawTo(renderer, fr, { lighting, fresh }); fresh = false; return fr; },
      dive() { return d.state(Math.min(u, 0.9999) * d.duration); },        // no shapes: the state only
    };
  }
  return P;
}
