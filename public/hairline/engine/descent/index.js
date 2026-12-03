// The descent: a log-scale zoom that makes the player feel smaller and smaller.
// Public API (matches the transition service in API.md):
//   descent.run(rendererOrCtx, fromView, toView, opts) -> handle { frame(t), draw(t), update(dt), skip(), finished, promise, t }
//   descent.frame(t) -> frame description for the current config (pure, deterministic from seed and t)
//   createDescent({ seed, from, to, hops }) -> { frame(t), info(t), hops, reverse, duration }
// A frame is { t, view, palette, clear, ambient, camera, shapes, lights, hud, state }.
// shapes are ShapeRecords (API.md 2.2) in screen px. The zoom is done here, so the renderer camera stays at zoom 1.
import { hashSeed } from '../core/rng.js';
import { SCREEN } from './scale.js';
import { hopsFor, hopState, split, HOPS } from './hops.js';
import { makeCam, Painter } from './project.js';
import { buildPackage, buildDie, buildLattice } from './world.js';
import { heroShapes } from './hero.js';
import { hudShapes, moteShapes, flashShapes, cardShapes } from './hud.js';
import { niceBar, fmtLength } from './scale.js';
import { CLEAR, SH } from './colors.js';
import { drawFrame } from './fallback2d.js';

export { HOPS } from './hops.js';
export * from './scale.js';

// Scene of one hop at one state.
function paintWorld(P, cam, hopIdx, st, seed) {
  if (hopIdx === 0) { if (st.post) buildDie(P, cam, st, seed, 0); else buildPackage(P, cam, st, seed); }
  else if (hopIdx === 1) buildDie(P, cam, st, seed, st.lift);
  else { if (st.post) buildLattice(P, cam, st, seed); else buildDie(P, cam, st, seed, 1); }
}

export function createDescent(cfg = {}) {
  const seed = typeof cfg.seed === 'string' ? hashSeed(cfg.seed) : (cfg.seed ?? 1) >>> 0;
  const picked = cfg.hops ? { hops: cfg.hops, reverse: !!cfg.reverse } : hopsFor(cfg.from ?? 'side', cfg.to ?? 'solid');
  const hops = picked.hops, reverse = picked.reverse;
  const perHopMs = cfg.hopMs ?? 3000;
  const duration = (cfg.duration ?? perHopMs * Math.max(1, hops.length)) / 1000;     // seconds

  // Where is t? In reverse the sequence runs backwards.
  function locate(t) {
    const tt = Math.max(0, Math.min(1, reverse ? 1 - t : t));
    const { index, u } = split(tt, hops.length);
    const hop = hops[index];
    return { hop, hopIdx: HOPS.indexOf(hop), local: index, u, st: hopState(hop, u) };
  }

  function frame(t) {
    if (!hops.length) throw new Error('descent: nothing to do for these views');
    const { hop, hopIdx, local, u, st } = locate(t);
    const cam = makeCam(st);
    const P = new Painter(cam);
    if (st.flash <= 0.66) paintWorld(P, cam, hopIdx, st, seed);      // a full flash hides the world
    const scene = P.flush(100);
    const hero = heroShapes(st);
    const hud = hudShapes(hop, hopIdx, st, { priorHops: local, skipHint: cfg.skipHint !== false });
    const motes = moteShapes(seed, st, st.pal);
    const flash = flashShapes(st);
    // Tier card: the tier you arrive in, shown for a short time after the flash (in play order, so also in reverse).
    const cardOn = cfg.card !== false && st.flash <= 0 && (reverse ? (u < hop.flash && u > hop.flash - 0.3) : (u >= hop.flash && u < hop.flash + 0.3));
    const card = cardOn ? cardShapes(hop, reverse) : [];
    // Draw order: motes, world, hero, HUD, card, flash. z is renumbered in that order.
    const all = [...motes, ...scene, ...hero.shapes, ...hud, ...card, ...flash];
    for (let i = 0; i < all.length; i++) all[i].z = i;
    const bar = niceBar(st.s);
    const view = st.palIdx ? hop.to : hop.from;
    return {
      t, view, palette: st.pal, clear: CLEAR[st.pal], ambient: [0.55, 0.6, 0.7],
      camera: { x: 0, y: 0, zoom: 1, view, scale: st.s, decades: st.decades, pitch: st.pitch, yaw: st.yaw },
      time: t * duration, dt: 0,
      shapes: all,
      lights: [{ x: st.ax, y: st.ay - 8, z: 10, color: SH.signal, radius: 80, intensity: 1, shadow: false, kind: 'point', id: 'hero' }],
      card: st.palIdx && u < hop.flash + 0.2 ? hop.card : null,
      hud: { title: hop.title, sub: hop.sub, ruler: { nm: bar.nm, px: bar.px, label: fmtLength(bar.nm) }, heroNm: st.heroNm, nmPerPx: st.s,
        across: (SCREEN.w * st.s) / hop.counter.unitNm, fact: hop.fact.text },
      state: {
        hop: hop.id, hopIndex: hopIdx, u, nmPerPx: st.s, decades: st.decades, pitchDeg: st.pitch * 180 / Math.PI, yawDeg: st.yaw * 180 / Math.PI,
        palette: st.pal, flash: st.flash, hero: { bbox: hero.bbox, width: hero.width }, shapeCount: all.length,
      },
    };
  }

  return { frame, hops, reverse, duration, seed, locate };
}

// ------------------------------------------------------------------ run and the default instance
let current = createDescent({ seed: 1, from: 'side', to: 'solid' });

function isCtx2D(x) { return x && typeof x.fillRect === 'function'; }
function isRenderer(x) { return x && typeof x.drawShape === 'function' && typeof x.begin === 'function'; }

// Draw one frame to a renderer or a 2D context.
export function drawTo(target, fr, opts = {}) {
  if (isCtx2D(target)) { drawFrame(target, fr); return; }
  if (isRenderer(target)) {
    if (opts.lighting) { opts.lighting.setLights(fr.lights); opts.lighting.setAmbient(...fr.ambient); }
    target.setPalette?.(fr.palette);
    // The lights go in the frame too: the renderer sends frame.lights to the lighting module in end().
    target.begin({ camera: fr.camera, time: fr.time, dt: 0, palette: fr.palette, ambient: fr.ambient, clear: fr.clear, lights: fr.lights });
    target.drawShape(fr.shapes);
    target.end();
    return;
  }
  throw new Error('descent.run: target must be a Renderer or a CanvasRenderingContext2D');
}

export const descent = {
  // Set the default instance for descent.frame(t).
  configure(cfg) { current = createDescent(cfg); return current; },
  frame(t) { return current.frame(t); },
  info() { const { hops, reverse, duration, seed } = current; return { hops: hops.map((h) => h.id), reverse, duration, seed }; },

  // Play a descent. Returns a handle. Time is driven by update(dt) (sim step) or by the raf loop when opts.auto is true.
  // opts: { seed, hopMs, duration(ms), onDone, input, skipActions, auto, lighting, now, raf, caf, skippable=true,
  //         draw=true, skipHint=true, card=true }
  // draw:false is for a host with its own loop (the game shell): update(), seek() and skip() only move time, and the
  // host calls handle.draw() once per rendered frame. seek(t) sets the time exactly (sim ticks: t = k / total).
  run(target, fromView, toView, opts = {}) {
    const d = createDescent({ seed: opts.seed ?? 1, from: fromView, to: toView, hopMs: opts.hopMs, duration: opts.duration, skipHint: opts.skipHint, card: opts.card });
    const autoDraw = opts.draw !== false;
    current = d;
    let t = 0, finished = false, rafId = 0, last = 0;
    let resolve; const promise = new Promise((r) => { resolve = r; });
    const handle = {
      get t() { return t; }, get finished() { return finished; }, promise, descent: d,
      frame: (tt) => d.frame(tt ?? t),
      draw(tt) { const fr = d.frame(tt ?? t); drawTo(target, fr, opts); return fr; },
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
    function done() { finished = true; if (rafId && (opts.caf || globalThis.cancelAnimationFrame)) (opts.caf || globalThis.cancelAnimationFrame)(rafId); opts.onDone?.(handle); resolve(handle); }
    if (opts.auto) {
      const raf = opts.raf || globalThis.requestAnimationFrame, now = opts.now || (() => performance.now());
      const loop = () => { const n = now(); handle.update(Math.min(0.1, (n - last) / 1000)); last = n; if (!finished) rafId = raf(loop); };
      last = now(); rafId = raf(loop);
    } else if (autoDraw) handle.draw(0);
    return handle;
  },
};

export default descent;
