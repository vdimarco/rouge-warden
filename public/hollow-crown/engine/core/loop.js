// Fixed-step loop with an accumulator (Glenn Fiedler, "Fix Your Timestep!", gafferongames.com).
// The sim steps at hz; render runs once per frame with alpha = acc / dt.
// Frame dt is clamped to 0.25 s and at most maxSteps steps run per frame; the rest is dropped.
// Speed scales the time fed in (so the number of steps), never dt.
// The cap stays maxSteps at every speed (contract: at most 4 steps per frame).
// At a high speed on a slow frame rate the extra time drops, so the game runs slower than asked.
import { CONFIG } from './config.js';

const EPS = 1e-7; // seconds; absorbs float error so 60 frames of 1/60 s give 30 steps

export function createLoop(opts) {
  const hz = opts.hz || CONFIG.hz;
  const dt = 1 / hz;
  const baseMax = opts.maxSteps || CONFIG.maxSteps;
  const step = opts.step;
  const render = opts.render || null;
  const now = opts.now || (() => performance.now());
  const raf = opts.raf || ((f) => requestAnimationFrame(f));
  const caf = opts.caf || ((h) => cancelAnimationFrame(h));
  // Doubles live in a typed array so writes in the frame do not box numbers.
  // 0 acc (s), 1 last frame time (ms, -1 = none), 2 speed, 3 alpha, 4 frameDt (s)
  const f = new Float64Array(5);
  f[1] = -1; f[2] = 1;
  const s = new Int32Array(4); // 0 tick, 1 running, 2 paused, 3 raf handle
  const maxSteps = baseMax;

  function frame(t) {
    if (s[1] === 0) return;
    s[3] = raf(frame);
    let frameDt = 0;
    if (f[1] >= 0) frameDt = (t - f[1]) / 1000;
    f[1] = t;
    if (frameDt < 0) frameDt = 0;
    if (frameDt > 0.25) frameDt = 0.25;
    f[4] = frameDt;
    if (s[2] === 0) {
      f[0] += frameDt * f[2];
      let n = 0;
      while (f[0] >= dt - EPS && n < maxSteps) {
        step(s[0]);
        s[0]++;
        f[0] -= dt;
        n++;
      }
      if (f[0] < 0) f[0] = 0;
      if (f[0] >= dt) f[0] -= Math.floor(f[0] / dt) * dt; // over budget: drop the rest
    }
    f[3] = f[0] / dt;
    if (render !== null) render(f[3], f[4]);
  }

  return {
    start() {
      if (s[1] === 1) return;
      s[1] = 1; f[1] = -1; f[0] = 0;
      s[3] = raf(frame);
    },
    stop() {
      if (s[1] === 0) return;
      s[1] = 0;
      caf(s[3]);
    },
    // Run n steps now (test hooks). Does not render.
    stepN(n) {
      for (let i = 0; i < n; i++) { step(s[0]); s[0]++; }
      f[3] = 0;
    },
    setSpeed(k) {
      f[2] = k > 0 ? k : 0;
    },
    pause(on) { s[2] = on ? 1 : 0; f[0] = 0; },
    frame, // drive the loop by hand (the frame callback itself)
    get tick() { return s[0]; },
    get alpha() { return f[3]; },
    get running() { return s[1] === 1; },
    get paused() { return s[2] === 1; },
    get speed() { return f[2]; },
    dt,
  };
}
