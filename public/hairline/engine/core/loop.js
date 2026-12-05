// Fixed-step loop. Sim runs at 60 Hz. Render gets alpha (0..1) to interpolate.
// Source: Glenn Fiedler, "Fix Your Timestep!". The clock is injectable, so tests run with no browser.
// The loop also measures the CPU work of each frame (steps plus render) with now(). It gives that time to
// opts.frameEnd(workMs, frameDtSec). The quality ladder needs the work time, not the time between two frames:
// with vsync the interval is 16.7 ms on every machine (AUDIT E1).

import { CONFIG } from './config.js';

export function createLoop(opts) {
  const hz = opts.hz || CONFIG.hz;
  const stepMs = 1000 / hz;
  const maxCatchUp = opts.maxCatchUp || CONFIG.maxCatchUp;
  const now = opts.now || (() => performance.now());
  const raf = opts.raf || ((fn) => requestAnimationFrame(fn));
  const caf = opts.caf || ((id) => cancelAnimationFrame(id));
  let acc = 0, last = 0, running = false, id = 0, ticks = 0, workMs = 0;

  // Run the sim for the time that passed. Returns steps done.
  function tick(t) {
    const w0 = now();
    let frame = t - last;
    last = t;
    if (frame < 0) frame = 0;
    if (frame > stepMs * maxCatchUp) frame = stepMs * maxCatchUp; // drop the backlog
    acc += frame;
    let n = 0;
    while (acc >= stepMs) {
      opts.step(1 / hz, ticks++);
      acc -= stepMs;
      n++;
    }
    opts.render(acc / stepMs, frame / 1000);
    workMs = Math.max(0, now() - w0);
    if (opts.frameEnd) opts.frameEnd(workMs, frame / 1000);
    return n;
  }
  function frame(t) {
    if (!running) return;
    tick(t);
    id = raf(frame);
  }
  return {
    tick,
    // Test mode: n sim steps, then one render at alpha 0. No clock.
    stepFixed(n = 1) {
      for (let i = 0; i < n; i++) opts.step(1 / hz, ticks++);
      acc = 0;
      opts.render(0, 0);
    },
    start() {
      if (running) return;
      running = true;
      last = now();
      id = raf(frame);
    },
    // stop() pauses: no step and no render until start(). start() takes a new clock reading, so no catch-up.
    stop() { running = false; caf(id); },
    get workMs() { return workMs; },
    get running() { return running; },
    get ticks() { return ticks; },
    get alpha() { return acc / stepMs; },
  };
}
