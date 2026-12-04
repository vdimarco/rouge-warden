// core/loop.js: fixed 60 Hz step with render interpolation. Lane B.
//
// Each animation frame: add the elapsed time to an accumulator, run step() once per whole
// DT in it (at most maxSteps), then call render(alpha, frameMs) with alpha = leftover / DT.
// Spiral-of-death clamp, two layers (config.LOOP):
//   1. one frame adds at most deltaClamp seconds (a tab that was hidden does not replay minutes);
//   2. one frame runs at most maxSteps steps; whole ticks still owed after that are dropped
//      (the game slows down instead of falling further behind). `loop.droppedTicks` counts them.
// A frame time within deltaSnapMs of a multiple of 1/120 s is snapped to it, so a 60 Hz
// display runs exactly one step per frame with alpha 0 and no drift.
//
// The tick number passed to step() starts at 1: `loop.tick` is the number of steps done.

import { DT, LOOP } from '../config.js';

/**
 * @typedef {object} Loop
 * @property {number} tick           steps done so far
 * @property {number} alpha          leftover fraction of a tick after the last frame, [0, 1)
 * @property {boolean} running
 * @property {number} droppedTicks   ticks dropped by the clamp since creation
 * @property {number} lastSteps      steps run by the last frame
 * @property {() => void} start
 * @property {() => void} stop
 * @property {(n:number) => void} stepManual   advance exactly n ticks, no rAF, no render
 * @property {(nowMs:number) => void} frame    one frame at time nowMs (start() feeds rAF time into this; tests call it directly)
 * @property {() => void} resetTiming          forget the last frame time and the accumulator (call after a long load)
 * @property {(tick:number) => void} setTick   set the tick counter (scene load, run restore)
 */

/**
 * @param {{ step:(tick:number)=>void, render:(alpha:number, frameMs:number)=>void, maxSteps?:number,
 *           raf?:(cb:(t:number)=>void)=>number, caf?:(id:number)=>void, onError?:(err:any)=>void }} opts
 *   raf and caf default to requestAnimationFrame and cancelAnimationFrame; pass your own in tests.
 *   onError(err) runs when step or render throws inside the rAF loop, after the loop has stopped
 *   and before the error is rethrown: the place to put a message on screen.
 * @returns {Loop}
 */
export function createLoop(opts) {
  const step = opts.step;
  const render = opts.render;
  const maxSteps = opts.maxSteps > 0 ? opts.maxSteps : LOOP.maxSteps;
  const raf = opts.raf || ((cb) => globalThis.requestAnimationFrame(cb));
  const caf = opts.caf || ((id) => globalThis.cancelAnimationFrame(id));
  const onError = typeof opts.onError === 'function' ? opts.onError : null;
  const snap = LOOP.deltaSnapMs / 1000;
  const HALF_DT = DT / 2;
  // Tolerance for "a whole tick is due": float error from summing snapped deltas must not
  // push a due step into the next frame.
  const EPS = 1e-9;

  let acc = 0;
  let last = -1;
  let rafId = 0;

  function frame(nowMs) {
    let frameMs = 0;
    if (last >= 0) {
      frameMs = nowMs - last;
      let delta = frameMs / 1000;
      if (delta < 0) delta = 0;
      if (delta > LOOP.deltaClamp) delta = LOOP.deltaClamp;
      // Snap to the nearest multiple of half a tick (covers 120, 60, 40, 30 Hz ...).
      const k = Math.round(delta / HALF_DT);
      if (k > 0 && Math.abs(delta - k * HALF_DT) < snap) delta = k * HALF_DT;
      acc += delta;
    }
    last = nowMs;

    let steps = 0;
    while (acc >= DT - EPS && steps < maxSteps) {
      loop.tick++;
      step(loop.tick);
      acc -= DT;
      steps++;
    }
    if (acc < EPS) acc = 0;
    if (acc >= DT - EPS) {
      const owed = Math.floor((acc + EPS) / DT);
      loop.droppedTicks += owed;
      acc -= owed * DT;
      if (acc < EPS) acc = 0;
    }
    loop.lastSteps = steps;
    loop.alpha = acc / DT;
    render(loop.alpha, frameMs);
  }

  function onFrame(nowMs) {
    if (!loop.running) return;
    try {
      frame(nowMs);
    } catch (err) {
      loop.running = false;     // a throwing step or render stops the loop instead of repeating every frame
      if (onError) { try { onError(err); } catch (_) { /* the first error is the one to report */ } }
      throw err;
    }
    if (loop.running) rafId = raf(onFrame);
  }

  /** @type {Loop} */
  const loop = {
    tick: 0,
    alpha: 0,
    running: false,
    droppedTicks: 0,
    lastSteps: 0,

    start() {
      if (loop.running) return;
      loop.running = true;
      last = -1;
      acc = 0;
      rafId = raf(onFrame);
    },

    stop() {
      if (!loop.running) return;
      loop.running = false;
      caf(rafId);
    },

    stepManual(n) {
      for (let i = 0; i < n; i++) {
        loop.tick++;
        step(loop.tick);
      }
    },

    frame,

    resetTiming() { last = -1; acc = 0; loop.alpha = 0; },

    setTick(tick) { loop.tick = tick; },
  };
  return loop;
}
