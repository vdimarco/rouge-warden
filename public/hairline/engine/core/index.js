// Core entry. Builds the shared objects every module gets.

import { CONFIG, PALETTES, paletteFor } from './config.js';
import { createLoop } from './loop.js';
import { createInput } from './input.js';
import { createRng } from './rng.js';
import { createEvents } from './events.js';

export * from './config.js';
export * from './loop.js';
export * from './input.js';
export * from './rng.js';
export * from './events.js';
export * from './save.js';

// core = { config, events, input, rng, loop }. Views and tools get this object.
// opts.frameEnd(workMs, frameDtSec, core) runs after each rendered frame with the CPU work time of that frame.
export function createCore(opts = {}) {
  const events = createEvents();
  const input = createInput(opts.keymap);
  const rng = createRng(opts.seed ?? 1);
  const core = { config: CONFIG, palettes: PALETTES, paletteFor, events, input, rng, loop: null };
  core.loop = createLoop({
    ...opts.loop,
    step: (dt, tick) => {
      input.poll();
      if (opts.step) opts.step(dt, tick, core);
      events.emit('tick', { dt, tick });
    },
    render: (alpha, frameDt) => { if (opts.render) opts.render(alpha, frameDt, core); },
    frameEnd: opts.frameEnd ? (workMs, frameDt) => opts.frameEnd(workMs, frameDt, core) : null,
  });
  return core;
}
