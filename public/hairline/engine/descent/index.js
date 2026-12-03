// The descent: a log-scale zoom that makes the player feel smaller and smaller.
// Public API (matches the transition service in API.md):
//   descent.run(rendererOrCtx, fromView, toView, opts) -> handle { frame(t), draw(t), update(dt), skip(), finished, promise, t }
//   descent.frame(t) -> frame description for the current config (pure, deterministic from seed and t)
//   createDescent({ seed, from, to, hops, leadIn, leadMs, start }) -> { frame(t), play(t), hops, reverse, duration, leadIn, leadShare, locate(t), timeOf(i, u) }
// A frame is { t, view, palette, clear, ambient, camera, shapes, lights, key, hud, state }.
// shapes are ShapeRecords (API.md 2.2) in screen px. The zoom is done here, so the renderer camera stays at zoom 1.
import { hashSeed } from '../core/rng.js';
import { SCREEN } from './scale.js';
import { hopsFor, hopState, splitWeighted, smooth, WINDOW_FULL, HOPS, LEAD } from './hops.js';
import { makeCam, Painter, Arena } from './project.js';
import { buildPackage, buildCells, buildSolid, buildLattice, windowBegin, windowEnd, buildFar, nearShapes, windowRect } from './world.js';
import { heroInto, HERO_Z } from './hero.js';
import { hudLayout, motesInto, cardInto, cardBox, Layout } from './hud.js';
import { niceBar, fmtLength } from './scale.js';
import { CLEAR, SH } from './colors.js';
import { PLAN, SOLID } from './target.js';
import { drawFrame } from './fallback2d.js';

export { HOPS, LEAD, PRINT } from './hops.js';
export { roomAnchors } from './target.js';
export * from './scale.js';

// Length of the lead-in shot when no total duration is given (ms). With a total, the lead-in takes its share:
// LEAD_MS / (LEAD_MS + hop time).
export const LEAD_MS = 1400;

// Scene of one segment at one state. Each tier is the room it ends in (world.js). Before the swap of a hop the
// next world is drawn inside the window, as its outline; after the swap it is the world, and its detail is printed
// in over the last ticks of the hop (st.printQ).
function paintWorld(P, cam, hop, hopIdx, st, seed) {
  if (hop.lead) { buildPackage(P, cam, st, seed); return; }
  // Once the window is full it hides the old world, so the old world is not drawn.
  const old = !(st.windowOpen >= 1);
  if (hopIdx === 0) {
    // The plan room. The hero's feet are on the end anchor of the hop (port P1), 1 px above it in room px.
    if (st.post) buildCells(P, cam, st, seed, st.ax1, st.ay1 + 1, 0, st.printQ);
    else { if (old) buildPackage(P, cam, st, seed); if (windowBegin(P, cam, hop, st, 'floor', 1)) { buildCells(P, cam, st, seed, st.ax1, st.ay1 + 1, 20, 0); windowEnd(P); } }
  } else if (hopIdx === 1) {
    if (st.post) buildSolid(P, cam, st, seed, 0, st.printQ);
    else { if (old) buildCells(P, cam, st, seed, st.ax0, st.ay0 + 1, 0, 1); if (windowBegin(P, cam, hop, st, 'well', 0)) { buildSolid(P, cam, st, seed, 20, 0); windowEnd(P); } }
  } else if (st.post) buildLattice(P, cam, st, seed);
  else { if (old) buildSolid(P, cam, st, seed, 0, 1); if (windowBegin(P, cam, hop, st, 'bulk', 0)) { buildLattice(P, cam, st, seed, 20); windowEnd(P); } }
}
// Which room is the world of this state: 'package', 'plan', 'solid' or 'lattice'.
function worldOf(hop, hopIdx, st) {
  if (hop.lead) return 'package';
  // A full window has hidden the old world: from then on the world is the next one.
  const next = st.post || st.windowOpen >= 1;
  return hopIdx === 0 ? (next ? 'plan' : 'package') : hopIdx === 1 ? (next ? 'solid' : 'plan') : (next ? 'lattice' : 'solid');
}

// The key light of a frame (API.md "Round 4: render and light"): hard shadows from every shape with a height.
// In the plan room and the solid room it is the key light of that room, so the shadows end as the room's own.
const KEY = Object.freeze({ dir: 0.75 * Math.PI, length: 0.5, maxLength: 10, steps: 2, tip: 2, bias: 1, color: '#ffffff', intensity: 0 });
const AMBIENT = Object.freeze([0.8, 0.82, 0.9]);
const PLAN_CLEAR = '#2b2536';        // the floor of the plan room along its frame (colors.js floor, step 1)

// The painter is shared: it holds nothing between two frames.
const PAINTER = new Painter();
// The buffers of one stream of frames. pooled: the records, the arrays and the frame object are reused.
function workspace(pooled) {
  return { pooled, arena: new Arena(pooled), shapes: [], st: {}, cam: {}, layout: new Layout(pooled), start: { ax: 0, ay: 0 }, loc: { hop: null, hopIdx: 0, local: 0, u: 0, st: null }, frame: null };
}
function blankFrame() {
  return { t: 0, view: '', palette: '', clear: '', ambient: AMBIENT, camera: { x: 0, y: 0, zoom: 1, view: '', scale: 0, decades: 0, pitch: 0, yaw: 0 }, time: 0, dt: 0, shapes: null,
    lights: [{ x: 0, y: 0, z: 10, color: SH.signal, radius: 80, intensity: 1, shadow: false, kind: 'point', id: 'hero' }], key: null, card: null,
    hud: { title: '', sub: '', ruler: { nm: 0, px: 0, label: '' }, heroNm: 0, nmPerPx: 0, across: 0, fact: '', ladder: null, boxes: null },
    state: { hop: '', hopIndex: 0, lead: false, u: 0, nmPerPx: 0, decades: 0, pitchDeg: 0, yawDeg: 0, palette: '', world: '', printQ: 0, anchor: { x: 0, y: 0 }, swapQ: 0, swap: null, window: null,
      hero: { bbox: { x: 0, y: 0, w: 0, h: 0 }, width: 0 }, shapeCount: 0, layers: { far: 0, motes: 0, world: 0, hero: 0, near: 0, hud: 0, card: 0 } },
    _swap: { q: 0, done: 0, from: '', to: '' }, _win: { open: 0, x0: 0, x1: 0, y0: 0, y1: 0 } };
}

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
  // Where the hero stands at the start of each segment. The first hop starts at its own anchor (or cfg.start, [x, y]:
  // the place of the hero in the room it leaves). A later hop starts where the hop before it ended, so the hero does
  // not jump between two hops of one route.
  const starts = segs.map((h, i) => {
    if (h.lead) return null;
    const prev = i > 0 ? segs[i - 1] : null;
    if (prev && !prev.lead) return { ax: prev.ax[1], ay: prev.ay[1] };
    return cfg.start ? { ax: cfg.start[0], ay: cfg.start[1] } : null;
  });

  // Where is t? In reverse the sequence runs backwards. `loc` and `st` are filled when given.
  function locate(t, loc = {}, st = {}) {
    const tt = Math.max(0, Math.min(1, reverse ? 1 - t : t));
    let index, u;
    if (leadIn) { const r = splitWeighted(tt, weights); index = r.index; u = r.u; }
    else { const x = tt * hops.length; index = Math.min(hops.length - 1, Math.floor(x)); u = x - index; }
    const hop = segs[index];
    loc.hop = hop; loc.hopIdx = HOPS.indexOf(hop); loc.local = leadIn ? Math.max(0, index - 1) : index; loc.u = u; loc.st = hopState(hop, u, starts[index], st);
    return loc;
  }
  // Global t of local time u in segment i (the inverse of locate, for tests and tools).
  function timeOf(index, u) {
    let total = 0, before = 0;
    for (let i = 0; i < weights.length; i++) { if (i < index) before += weights[i]; total += weights[i]; }
    const tt = (before + u * weights[index]) / total;
    return reverse ? 1 - tt : tt;
  }

  // Build the frame at t into the workspace W. Returns W.frame.
  function build(t, W) {
    if (!hops.length) throw new Error('descent: nothing to do for these views');
    const { hop, hopIdx, local, u, st } = locate(t, W.loc, W.st);
    const cam = makeCam(st, W.cam), arena = W.arena, all = W.shapes, P = PAINTER;
    arena.reset(); all.length = 0;
    const world = worldOf(hop, hopIdx, st);
    // Draw order: far layer, motes, world, hero, near dust, HUD, card. z rises in that order. The hero keeps the z
    // steps of its rig inside its own band (hero.js HERO_Z).
    // The backdrop of the solid room grows in from the moment the window is full, so it does not pop at the swap.
    if (world === 'solid') buildFar(arena, all, 'solid', cam, st, seed, hopIdx === 1 ? smooth(hop.swap - WINDOW_FULL, hop.swap + 0.1, u) : 1);
    else if (world === 'package' && cam.sp <= 0.55) buildFar(arena, all, 'package', cam, st, seed);
    const nFar = all.length;
    motesInto(arena, all, seed, st, st.pal);
    const nMotes = all.length;
    P.begin(cam);
    paintWorld(P, cam, hop, hopIdx, st, seed);
    P.flush(arena, all);
    const n0 = all.length;
    for (let i = 0; i < n0; i++) all[i].z = i;
    const hero = heroInto(arena, all, st, n0);
    const n1 = all.length;
    nearShapes(arena, all, seed, st);
    const n2 = all.length;
    // Tier card: the tier you arrive in, shown for a short time after the swap (in play order, so also in reverse).
    const cardOn = cfg.card !== false && !hop.lead && (reverse ? (u < hop.swap && u > hop.swap - 0.3) : (u >= hop.swap && u < hop.swap + 0.3));
    const L = W.layout;
    hudLayout(hop, hopIdx, st, { priorHops: local, skipHint: cfg.skipHint !== false, heroBox: hero.bbox, cam, cardBox: cardOn ? cardBox(hop, reverse) : null, arena, out: all, layout: L });
    const n3 = all.length;
    if (cardOn) cardInto(arena, all, hop, reverse);
    for (let i = n1; i < all.length; i++) all[i].z = n0 + HERO_Z + (i - n1);
    const fr = W.pooled ? (W.frame || (W.frame = blankFrame())) : blankFrame();
    const view = st.palIdx ? hop.to : hop.from;
    fr.t = t; fr.view = view; fr.palette = st.pal;
    // The solid room has a teal backdrop: its far colour is the clear colour of the frame.
    fr.clear = world === 'solid' ? SOLID.back.steps[0] : world === 'plan' ? PLAN_CLEAR : CLEAR[st.pal];
    // The renderer and the lighting module know three views. The lattice stub is lit as the solid view.
    const c = fr.camera; c.view = view === 'lattice' ? 'solid' : view; c.scale = st.s; c.decades = st.decades; c.pitch = st.pitch; c.yaw = st.yaw;
    fr.time = t * duration; fr.shapes = all;
    const lt = fr.lights[0]; lt.x = st.ax; lt.y = st.ay - 8;
    // Hard shadows of the raised pieces, once the camera looks down on them.
    fr.key = cam.sp > 0.49 ? (world === 'plan' && PLAN.key ? PLAN.key : world === 'solid' && SOLID.key ? SOLID.key : KEY) : null;
    fr.card = st.palIdx && u < hop.swap + 0.2 ? hop.card : null;
    const bar = niceBar(st.s), h = fr.hud;
    h.title = hop.title; h.sub = hop.sub; h.ruler.nm = bar.nm; h.ruler.px = bar.px; h.ruler.label = fmtLength(bar.nm); h.heroNm = st.heroNm; h.nmPerPx = st.s;
    h.across = (SCREEN.w * st.s) / hop.counter.unitNm; h.fact = hop.fact.text; h.ladder = L.ladder; h.boxes = L.boxes;
    const s = fr.state;
    s.hop = hop.id; s.hopIndex = hopIdx; s.lead = !!hop.lead; s.u = u; s.nmPerPx = st.s; s.decades = st.decades; s.pitchDeg = st.pitch * 180 / Math.PI; s.yawDeg = st.yaw * 180 / Math.PI;
    s.palette = st.pal; s.world = world; s.printQ = st.printQ; s.anchor.x = st.ax; s.anchor.y = st.ay; s.swapQ = st.swapQ;
    if (hero.swapping) { const w = fr._swap; w.q = hero.q; w.done = hero.done; w.from = hero.from; w.to = hero.to; s.swap = w; } else s.swap = null;
    if (st.window) { const w = fr._win; windowRect(hop, st, w); w.open = st.windowOpen; s.window = w; } else s.window = null;
    const hb = s.hero.bbox; hb.x = hero.bbox.x; hb.y = hero.bbox.y; hb.w = hero.bbox.w; hb.h = hero.bbox.h; s.hero.width = hero.width;
    s.shapeCount = all.length;
    const ly = s.layers; ly.far = nFar; ly.motes = nMotes - nFar; ly.world = n0 - nMotes; ly.hero = n1 - n0; ly.near = n2 - n1; ly.hud = n3 - n2; ly.card = all.length - n3;
    return fr;
  }
  // A snapshot: new records, new arrays, a new frame object. The caller may keep it.
  function frame(t) { return build(t, workspace(false)); }
  // The play path: a stream of frames from one pooled workspace. Each call reuses the records, the arrays and the
  // frame object of the call before it, so a frame from play() is valid until the next play() call.
  let pooledW = null;
  function play(t) { return build(t, pooledW || (pooledW = workspace(true))); }
  // How many records and boxes the pool holds (tests: a second pass over the same times adds none).
  function poolStats() { return pooledW ? { records: pooledW.arena.recs.length, boxes: pooledW.layout.pool.length } : { records: 0, boxes: 0 }; }

  return { frame, play, poolStats, hops, reverse, duration, seed, locate, timeOf, leadIn, leadShare, segments: segs.map((h) => h.id), starts };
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
  //         draw=true, skipHint=true, card=true, leadIn='auto', leadMs=1400, start }
  // start: [x, y], the place of the hero on the screen in the room it leaves (default: the anchor of the first hop).
  // handle.draw() draws from pooled buffers (createDescent play): the frame it returns is valid until the next draw.
  // leadIn: true plays the hair lead-in before the first hop, false never. 'auto' (default) plays it when the route
  //   goes down from the side view and the play is a full one (2 s or more for each hop), so a short replay and
  //   the way up have none. With a fixed duration the lead-in takes its share of it (see createDescent).
  // draw:false is for a host with its own loop (the game shell): update(), seek() and skip() only move time, and the
  // host calls handle.draw() once per rendered frame. seek(t) sets the time exactly (sim ticks: t = k / total).
  run(target, fromView, toView, opts = {}) {
    const d = createDescent({ seed: opts.seed ?? 1, from: fromView, to: toView, hopMs: opts.hopMs, duration: opts.duration, skipHint: opts.skipHint, card: opts.card, start: opts.start,
      leadIn: wantsLeadIn(fromView, toView, opts), leadMs: opts.leadMs });
    const autoDraw = opts.draw !== false;
    current = d;
    let t = 0, finished = false, rafId = 0, last = 0;
    let resolve; const promise = new Promise((r) => { resolve = r; });
    let drawn = false; const drawOpts = { lighting: opts.lighting, fresh: false };
    const handle = {
      get t() { return t; }, get finished() { return finished; }, promise, descent: d,
      frame: (tt) => d.frame(tt ?? t),
      draw(tt) { const fr = d.play(tt ?? t); drawOpts.fresh = !drawn; drawn = true; drawTo(target, fr, drawOpts); return fr; },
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
