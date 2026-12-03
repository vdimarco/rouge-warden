// Game boot. One renderer and one light module shared by the three views.
// Keys 1, 2, 3 switch views with a dither dissolve. ?test gives window.__hl (see engine/API.md section 7).
// URL: ?test  ?seed=N  ?view=side|plan|solid  ?quality=low|medium|high  ?scale=N (test: canvas size)

import { createCore, createRng } from '../core/index.js';
import { createRenderer } from '../render/index.js';
import { createLighting } from '../light/index.js';
import { ROOM_OF_VIEW } from '../content/index.js';
import { createSideView } from './side.js';
import { createPlanView } from './plan.js';
import { createSolidView } from './solid.js';
import { createTransitions } from './transitions.js';

const KEY_VIEW = { Digit1: 'side', Digit2: 'plan', Digit3: 'solid', Numpad1: 'side', Numpad2: 'plan', Numpad3: 'solid' };

export async function boot() {
  const q = new URLSearchParams(location.search);
  const test = q.has('test');
  const canvas = document.getElementById('screen');
  const quality = q.get('quality') || (test ? 'medium' : 'high');
  const seed = Number(q.get('seed') || 1);

  let tick = 0, cur = null;
  const views = { side: createSideView(), plan: createPlanView(), solid: createSolidView() };

  const core = createCore({
    seed,
    step: (dt) => onStep(dt),
    render: (alpha, frameDt) => onRender(alpha, frameDt),
  });
  const renderer = createRenderer(canvas, { test, palette: 'B1', quality });
  const lighting = createLighting(renderer, { events: core.events, palette: 'B1', quality, auto: !test });
  renderer.setLighting(lighting);
  const transitions = createTransitions(renderer);
  const ctx = { core, renderer, lighting, save: null, room: null };
  for (const v of Object.values(views)) v.init(ctx);
  core.input.attach(window);

  function setView(id, instant) {
    if (id === cur || !views[id]) return;
    const from = cur;
    const swap = () => {
      if (cur) views[cur].exit();
      cur = id;
      ctx.room = ROOM_OF_VIEW[id];
      views[id].enter(from);
      core.events.emit('view:change', { from, to: id });
    };
    if (instant || !from) { transitions.cancel(); swap(); } else transitions.start(swap);
  }

  function onStep(dt) {
    tick++;
    views[cur].update(dt);
    transitions.tick();
  }

  let frameMs = 16;
  function onRender(alpha, frameDt) {
    const t0 = performance.now();
    views[cur].draw(renderer, alpha);
    frameMs = performance.now() - t0;
    if (!test && frameDt > 0) lighting.frame(frameDt * 1000, frameDt);
  }

  addEventListener('keydown', (e) => {
    const id = KEY_VIEW[e.code];
    if (id && !e.repeat) setView(id, false);
  });

  const fit = () => {
    if (q.has('scale')) renderer.resize(480 * Number(q.get('scale')), 270 * Number(q.get('scale')), 1);
    else if (!test) renderer.resize(innerWidth, innerHeight);
  };
  fit();
  addEventListener('resize', fit);

  await renderer.ready;
  setView(q.get('view') || 'side', true);

  // Test hooks.
  function stepN(n = 1, inputs) {
    const held = inputs ? Object.keys(inputs).filter((a) => inputs[a]) : [];
    for (const a of held) core.input.setAction(a, true);
    for (let i = 0; i < n; i++) {
      core.input.poll();
      onStep(1 / 60);
      core.events.emit('tick', { dt: 1 / 60, tick });
    }
    for (const a of held) core.input.setAction(a, false);
  }
  function frame() {
    views[cur].draw(renderer, 0);
    return { w: 480, h: 270, hash: renderer.frameHash(), stats: renderer.stats() };
  }
  window.__hl = {
    ready: null,
    step: stepN,
    frame,
    pixels: (x, y, w, h) => renderer.readPixels(x, y, w, h),
    state: () => ({ ...views[cur].state(), tick, transition: transitions.active }),
    goto: (view, roomId, spawn) => { views[view].init(ctx); tick = 0; cur = null; setView(view, true); if (spawn && views[view].spawnAt) views[view].spawnAt(spawn.x, spawn.y); },
    switchView: (id) => setView(id, false),
    setSeed: (n) => { Object.assign(core.rng, createRng(n)); },
    setQuality: (qq) => { renderer.setQuality(qq); lighting.setQuality(qq); },
    setPalette: (id) => renderer.setPalette(id),
    core, renderer, lighting, views,
  };
  window.__hl.ready = Promise.resolve();
  frame();
  if (!test) { core.loop.start(); }
  return window.__hl;
}
