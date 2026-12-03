// The descent: a log-scale zoom that makes the player feel smaller and smaller.
// Public API (matches the transition service in API.md):
//   descent.run(rendererOrCtx, fromView, toView, opts) -> handle { frame(t), draw(t), update(dt), skip(), finished, promise, t }
//   descent.frame(t) -> frame description for the current config (pure, deterministic from seed and t)
//   createDescent({ seed, from, to, hops, leadIn, leadMs }) -> { frame(t), hops, reverse, duration, leadIn, leadShare, locate(t), timeOf(i, u) }
// A frame is { t, view, palette, clear, ambient, camera, shapes, lights, key, hud, state }.
// shapes are ShapeRecords (API.md 2.2) in screen px. The zoom is done here, so the renderer camera stays at zoom 1.
import { hashSeed } from '../core/rng.js';
import { SCREEN } from './scale.js';
import { hopsFor, hopState, split, splitWeighted, HOPS, LEAD } from './hops.js';
import { makeCam, Painter } from './project.js';
import { buildPackage, buildDie, buildLattice, buildWindow, buildFar, nearShapes, windowRect } from './world.js';
import { heroShapes } from './hero.js';
import { hudLayout, moteShapes, cardShapes, cardBox } from './hud.js';
import { niceBar, fmtLength } from './scale.js';
import { CLEAR, SH } from './colors.js';
import { drawFrame } from './fallback2d.js';

export { HOPS, LEAD } from './hops.js';
export * from './scale.js';

// Length of the lead-in shot when no total duration is given (ms). With a total, the lead-in takes its share:
// LEAD_MS / (LEAD_MS + hop time).
export const LEAD_MS = 1400;

// Scene of one segment at one state. Before the swap of a hop with a window, the next world is drawn inside the
// window (world.js buildWindow), so the swap changes the palette and nothing else.
function paintWorld(P, cam, hop, hopIdx, st, seed) {
  if (hop.lead) { buildPackage(P, cam, st, seed); return; }
  if (hopIdx === 0) {
    if (st.post) buildDie(P, cam, st, seed, 0);
    else { buildPackage(P, cam, st, seed); buildWindow(P, cam, hop, st, seed, (Q) => buildDie(Q, cam, st, seed, 0, { layerBase: 20 })); }
  } else if (hopIdx === 1) buildDie(P, cam, st, seed, st.lift);
  else if (st.post) buildLattice(P, cam, st, seed);
  else { buildDie(P, cam, st, seed, 1); buildWindow(P, cam, hop, st, seed, (Q) => buildLattice(Q, cam, st, seed, { layerBase: 20 })); }
}

// The key light of a frame (API.md "Round 4: render and light"): hard shadows from every shape with a height.
// The light travels to the lower left, as in the plan view. Only the lighting module reads it.
const KEY = Object.freeze({ dir: 0.75 * Math.PI, length: 0.5, maxLength: 10, steps: 2, tip: 2, bias: 1, color: '#ffffff', intensity: 0 });

export function createDescent(cfg = {}) {
  const seed = typeof cfg.seed === 'string' ? hashSeed(cfg.seed) : (cfg.seed ?? 1) >>> 0;
  const picked = cfg.hops ? { hops: cfg.hops, reverse: !!cfg.reverse } : hopsFor(cfg.from ?? 'side', cfg.to ?? 'solid');
  const hops = picked.hops, reverse = picked.reverse;
  // The lead-in plays only on the way down from tier A, and only when asked for (cfg.leadIn).
  const leadIn = !!cfg.leadIn && !reverse && hops.length > 0 && hops[0] === HOPS[0];
  const perHopMs = cfg.hopMs ?? 3000;
  const leadMs = leadIn ? (cfg.leadMs ?? LEAD_MS) : 0;
  const natural = perHopMs * Math.max(1, hops.length) + leadMs;
  const duration = (cfg.duration ?? natural) / 1000;     // seconds
  const segs = leadIn ? [LEAD, ...hops] : hops;
  const weights = segs.map((h) => (h.lead ? leadMs : perHopMs));
  const leadShare = leadIn ? leadMs / natural : 0;

  // Where is t? In reverse the sequence runs backwards.
  function locate(t) {
    const tt = Math.max(0, Math.min(1, reverse ? 1 - t : t));
    const { index, u } = leadIn ? splitWeighted(tt, weights) : split(tt, hops.length);
    const hop = segs[index];
    return { hop, hopIdx: HOPS.indexOf(hop), local: leadIn ? Math.max(0, index - 1) : index, u, st: hopState(hop, u) };
  }
  // Global t of local time u in segment i (the inverse of locate, for tests and tools).
  function timeOf(index, u) {
    let total = 0, before = 0;
    for (let i = 0; i < weights.length; i++) { if (i < index) before += weights[i]; total += weights[i]; }
    const tt = (before + u * weights[index]) / total;
    return reverse ? 1 - tt : tt;
  }

  function frame(t) {
    if (!hops.length) throw new Error('descent: nothing to do for these views');
    const { hop, hopIdx, local, u, st } = locate(t);
    const cam = makeCam(st);
    const far = buildFar(cam, hop, hopIdx, st, seed);
    const P = new Painter(cam);
    paintWorld(P, cam, hop, hopIdx, st, seed);
    const scene = P.flush(100);
    const hero = heroShapes(st);
    // Tier card: the tier you arrive in, shown for a short time after the swap (in play order, so also in reverse).
    const cardOn = cfg.card !== false && !hop.lead && (reverse ? (u < hop.swap && u > hop.swap - 0.3) : (u >= hop.swap && u < hop.swap + 0.3));
    const hud = hudLayout(hop, hopIdx, st, { priorHops: local, skipHint: cfg.skipHint !== false, heroBox: hero.bbox, cam,
      cardBox: cardOn ? cardBox(hop, reverse) : null });
    const motes = moteShapes(seed, st, st.pal);
    const near = nearShapes(seed, st);
    const card = cardOn ? cardShapes(hop, reverse) : [];
    // Draw order: far layer, motes, world, hero, near dust, HUD, card. z is renumbered in that order.
    const all = [...far, ...motes, ...scene, ...hero.shapes, ...near, ...hud.shapes, ...card];
    for (let i = 0; i < all.length; i++) all[i].z = i;
    const bar = niceBar(st.s);
    const view = st.palIdx ? hop.to : hop.from;
    const win = st.window ? windowRect(hop, st) : null;
    return {
      t, view, palette: st.pal, clear: CLEAR[st.pal], ambient: [0.8, 0.82, 0.9],
      // The renderer and the lighting module know three views. The lattice stub is lit as the solid view.
      camera: { x: 0, y: 0, zoom: 1, view: view === 'lattice' ? 'solid' : view, scale: st.s, decades: st.decades, pitch: st.pitch, yaw: st.yaw },
      time: t * duration, dt: 0,
      shapes: all,
      lights: [{ x: st.ax, y: st.ay - 8, z: 10, color: SH.signal, radius: 80, intensity: 1, shadow: false, kind: 'point', id: 'hero' }],
      // Hard shadows of the raised pieces, once the camera looks down on them.
      key: cam.sp > 0.5 ? KEY : null,
      card: st.palIdx && u < hop.swap + 0.2 ? hop.card : null,
      hud: { title: hop.title, sub: hop.sub, ruler: { nm: bar.nm, px: bar.px, label: fmtLength(bar.nm) }, heroNm: st.heroNm, nmPerPx: st.s,
        across: (SCREEN.w * st.s) / hop.counter.unitNm, fact: hop.fact.text, ladder: hud.ladder, boxes: hud.boxes },
      state: {
        hop: hop.id, hopIndex: hopIdx, lead: !!hop.lead, u, nmPerPx: st.s, decades: st.decades, pitchDeg: st.pitch * 180 / Math.PI, yawDeg: st.yaw * 180 / Math.PI,
        palette: st.pal, swapQ: st.swapQ, swap: hero.swap, window: win ? { open: st.windowOpen, ...win } : null,
        hero: { bbox: hero.bbox, width: hero.width }, shapeCount: all.length,
        layers: { far: far.length, motes: motes.length, world: scene.length, hero: hero.shapes.length, near: near.length, hud: hud.shapes.length, card: card.length },
      },
    };
  }

  return { frame, hops, reverse, duration, seed, locate, timeOf, leadIn, leadShare, segments: segs.map((h) => h.id) };
}

// ------------------------------------------------------------------ run and the default instance
let current = createDescent({ seed: 1, from: 'side', to: 'solid' });

function isCtx2D(x) { return x && typeof x.fillRect === 'function'; }
function isRenderer(x) { return x && typeof x.drawShape === 'function' && typeof x.begin === 'function'; }

// Draw one frame to a renderer or a 2D context.
export function drawTo(target, fr, opts = {}) {
  if (isCtx2D(target)) { drawFrame(target, fr); return; }
  if (isRenderer(target)) {
    if (opts.lighting) { opts.lighting.setLights(fr.lights); opts.lighting.setAmbient(fr.ambient[0], fr.ambient[1], fr.ambient[2]); }
    // Set the palette only when it changes. setPalette empties the renderer's ramp table.
    // opts.fresh: the first frame of a run. The table still holds the rows of the room (it has 64 rows, and a room and
    // a descent together need more), so it is emptied once here.
    if (target.paletteId !== fr.palette || opts.fresh) target.setPalette?.(fr.palette);
    // The lights go in the frame too: the renderer sends frame.lights to the lighting module in end().
    // The renderer hands the ramp rows to the lighting module again after every setPalette (render/index.js lgStale).
    target.begin({ camera: fr.camera, time: fr.time, dt: 0, palette: fr.palette, ambient: fr.ambient, clear: fr.clear, lights: fr.lights, key: fr.key });
    target.drawShape(fr.shapes);
    target.end();
    return;
  }
  throw new Error('descent.run: target must be a Renderer or a CanvasRenderingContext2D');
}

// The 'auto' rule of opts.leadIn.
export function wantsLeadIn(fromView, toView, opts = {}) {
  if (opts.leadIn === true || opts.leadIn === false) return opts.leadIn;
  if (fromView !== 'side') return false;
  const picked = hopsFor(fromView, toView);
  if (picked.reverse || !picked.hops.length) return false;
  const perHop = opts.duration !== undefined ? opts.duration / picked.hops.length : (opts.hopMs ?? 3000);
  return perHop >= 2000;
}

export const descent = {
  // Set the default instance for descent.frame(t).
  configure(cfg) { current = createDescent(cfg); return current; },
  frame(t) { return current.frame(t); },
  info() { const { hops, reverse, duration, seed, leadIn, leadShare } = current; return { hops: hops.map((h) => h.id), reverse, duration, seed, leadIn, leadShare }; },

  // Play a descent. Returns a handle. Time is driven by update(dt) (sim step) or by the raf loop when opts.auto is true.
  // opts: { seed, hopMs, duration(ms), onDone, input, skipActions, auto, lighting, now, raf, caf, skippable=true,
  //         draw=true, skipHint=true, card=true, leadIn='auto', leadMs=1400 }
  // leadIn: true plays the hair lead-in before the first hop, false never. 'auto' (default) plays it when the route
  //   goes down from the side view and the play is a full one (2 s or more for each hop), so a short replay and
  //   the way up have none. With a fixed duration the lead-in takes its share of it (see createDescent).
  // draw:false is for a host with its own loop (the game shell): update(), seek() and skip() only move time, and the
  // host calls handle.draw() once per rendered frame. seek(t) sets the time exactly (sim ticks: t = k / total).
  run(target, fromView, toView, opts = {}) {
    const d = createDescent({ seed: opts.seed ?? 1, from: fromView, to: toView, hopMs: opts.hopMs, duration: opts.duration, skipHint: opts.skipHint, card: opts.card,
      leadIn: wantsLeadIn(fromView, toView, opts), leadMs: opts.leadMs });
    const autoDraw = opts.draw !== false;
    current = d;
    let t = 0, finished = false, rafId = 0, last = 0;
    let resolve; const promise = new Promise((r) => { resolve = r; });
    let drawn = false; const drawOpts = { lighting: opts.lighting, fresh: false };
    const handle = {
      get t() { return t; }, get finished() { return finished; }, promise, descent: d,
      frame: (tt) => d.frame(tt ?? t),
      draw(tt) { const fr = d.frame(tt ?? t); drawOpts.fresh = !drawn; drawn = true; drawTo(target, fr, drawOpts); return fr; },
      update(dt) {
        if (finished) return t;
        if (opts.skippable !== false && opts.input) {
          for (const a of (opts.skipActions || ['interact', 'jump', 'attack', 'pause'])) if (opts.input.pressed?.(a)) return handle.skip();
        }
        t = Math.min(1, t + dt / d.duration);
        if (autoDraw) handle.draw();
        if (t >= 1) done();
        return t;
      },
      seek(tt) { if (finished) return t; t = Math.max(0, Math.min(1, tt)); if (autoDraw) handle.draw(); if (t >= 1) done(); return t; },
      skip() { if (finished) return t; t = 1; if (autoDraw) handle.draw(); done(); return t; },
    };
    // At the end the descent's rows leave the ramp table, so the room that follows starts with an empty one.
    function done() { finished = true; if (drawn && isRenderer(target)) target.setPalette?.(target.paletteId ?? d.frame(1).palette); if (rafId && (opts.caf || globalThis.cancelAnimationFrame)) (opts.caf || globalThis.cancelAnimationFrame)(rafId); opts.onDone?.(handle); resolve(handle); }
    if (opts.auto) {
      const raf = opts.raf || globalThis.requestAnimationFrame, now = opts.now || (() => performance.now());
      const loop = () => { const n = now(); handle.update(Math.min(0.1, (n - last) / 1000)); last = n; if (!finished) rafId = raf(loop); };
      last = now(); rafId = raf(loop);
    } else if (autoDraw) handle.draw(0);
    return handle;
  },
};

export default descent;
