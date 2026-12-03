// Game shell. One renderer and one light module shared by the three views.
// Normal play: the tier changes only at a print port, with the ability owned (AUDIT A6). The change is the descent.
// Test mode (?test): window.__hl (engine/API.md section 7), keys 1, 2, 3 and __hl.goto as shortcuts, no rAF loop.
// URL: ?test  ?seed=N  ?quality=low|medium|high  ?reset (empty the save)
//      test only: ?view=side|plan|solid  ?scale=N (canvas size)  ?save=1 (use localStorage; the default is memory)

import { createCore, createSave } from '../core/index.js';
import { createRenderer } from '../render/index.js';
import { createLighting } from '../light/index.js';
import { ROOM_OF_VIEW } from '../content/index.js';
import { textShapes, textWidth } from '../descent/font.js';
import { createSideView } from './side.js';
import { createPlanView } from './plan.js';
import { createSolidView } from './solid.js';
import { createTransitions, createDescentPlayer } from './transitions.js';
import { PORTS, CACHES, ABILITY_NAME, nearSpot, spotScreen, portShapes, cacheShapes } from './common.js';

const KEY_VIEW = { Digit1: 'side', Digit2: 'plan', Digit3: 'solid', Numpad1: 'side', Numpad2: 'plan', Numpad3: 'solid' };
const W = 480, H = 270;
const MSG_TICKS = 150;          // how long a message stays (2.5 s)
const PORT_COOLDOWN = 20;       // ticks after an arrival before a port takes a press again

export async function boot() {
  const q = new URLSearchParams(location.search);
  const test = q.has('test');
  const canvas = document.getElementById('screen');
  const quality = q.get('quality') || (test ? 'medium' : 'high');
  const seed = Number(q.get('seed') || 1);

  let tick = 0, cur = null;
  let paused = false;            // true while the GL context is lost
  let anyKey = false;            // a key or a touch went down since the last sim tick
  let cooldown = 0;
  let near = null;               // the port the hero stands on, or null
  let msg = null;                // { text, color, x, y, left } in draw px of the current view
  const perf = { workMs: 0, frameDt: 0 };
  const views = { side: createSideView(), plan: createPlanView(), solid: createSolidView() };

  const core = createCore({
    seed,
    step: (dt) => onStep(dt),
    render: (alpha) => onRender(alpha),
    // E1: the ladder gets the CPU work time of the frame (steps plus draw), not the time between two frames.
    frameEnd: (workMs, frameDt) => {
      perf.workMs = workMs; perf.frameDt = frameDt;
      if (frameDt > 0) lighting.frame(workMs, frameDt);
    },
  });
  const renderer = createRenderer(canvas, { test, palette: 'B1', quality });
  const lighting = createLighting(renderer, { events: core.events, palette: 'B1', quality, auto: !test });
  renderer.setLighting(lighting);
  const transitions = createTransitions(renderer);
  const player = createDescentPlayer(renderer, lighting);

  let storage = null;
  if (!test || q.get('save') === '1') { try { storage = window.localStorage; } catch { storage = null; } }
  const store = createSave({ storage });
  if (q.has('reset')) store.reset();
  const ctx = { core, renderer, lighting, save: store.data, room: null };
  for (const v of Object.values(views)) { v.init(ctx); v.extras = drawExtras; }
  core.input.attach(window);

  function enterView(id, from) {
    if (cur) views[cur].exit();
    cur = id;
    ctx.room = ROOM_OF_VIEW[id];
    near = null; msg = null;
    views[id].enter(from);
    core.events.emit('view:change', { from, to: id });
  }

  // Test shortcut: change the view with the dither dissolve. Not used by normal play.
  function setView(id, instant) {
    if (id === cur || !views[id]) return;
    const from = cur;
    player.cancel();
    if (instant || !from) { transitions.cancel(); enterView(id, from); } else transitions.start(() => enterView(id, from));
  }

  // ---------------------------------------------------------------- ports, caches, messages
  const portState = (port) => (!port.needs || ctx.save.abilities[port.needs] ? 'open' : 'locked');

  function say(text, color, spot, up) {
    const p = spotScreen(cur, spot);
    msg = { text, color, x: p.x, y: p.y - up, left: MSG_TICKS };
  }

  function playSpots() {
    const h = views[cur].hero();
    for (const c of CACHES[cur]) {
      if (ctx.save.abilities[c.ability] || !nearSpot(cur, h, c, 12)) continue;
      ctx.save.abilities[c.ability] = true;
      store.write();
      say(ABILITY_NAME[c.ability] + ' PATTERN LOADED', '#7bff9a', c, 34);
      core.events.emit('ability', { id: c.ability });
    }
    near = null;
    for (const p of PORTS[cur]) if (nearSpot(cur, h, p)) near = p;
    if (cooldown > 0) { cooldown--; return; }
    if (!near || !core.input.pressed('interact')) return;
    if (portState(near) === 'locked') {
      say('LOCKED. NEEDS ' + ABILITY_NAME[near.needs], '#ff4d4d', near, cur === 'plan' ? 44 : 72);
      core.events.emit('port:locked', { id: near.id, needs: near.needs });
      return;
    }
    startDescent(near);
  }

  function startDescent(port) {
    const from = cur, to = port.to;
    // The room fades into the descent. The descent has no room, so it has no room shadows.
    transitions.start(() => {
      renderer.setRoomSDF(null);
      const plan = player.start(from, to, { seed: core.rng.seed, seen: ctx.save.hops, onDone: (info) => endDescent(port, info) });
      core.events.emit('descent:start', { port: port.id, ...plan });
    }, { ticks: 10, flash: 0 });
    msg = null;
  }

  function endDescent(port, info) {
    ctx.save.hops[info.hop] = true;
    ctx.save.ports[port.id] = true;
    store.write();
    // Arrive on the other end of the link: the port with the same id in the new view.
    const arrive = PORTS[info.to].find((p) => p.id === port.id);
    transitions.start(() => {
      if (arrive && views[info.to].spawnAt) views[info.to].spawnAt(arrive.x, arrive.y, arrive.z);
      enterView(info.to, info.from);
    }, { ticks: 12, flash: 0 });
    cooldown = PORT_COOLDOWN;
    core.events.emit('descent:end', { port: port.id, ...info });
  }

  // Called by the view inside draw(), before begin(). Adds ports, caches, the prompt and the message.
  function drawExtras(out, lights) {
    for (const p of PORTS[cur]) portShapes(cur, p, portState(p), tick, out, lights);
    for (const c of CACHES[cur]) if (!ctx.save.abilities[c.ability]) cacheShapes(cur, c, tick, out, lights);
    if (msg) label(out, msg.text, msg.color, msg.x, msg.y);
    else if (near) {
      const p = spotScreen(cur, near);
      const open = portState(near) === 'open';
      label(out, open ? (near.dir === 'up' ? 'E  PRINT UP' : 'E  PRINT DOWN') : 'LOCKED', open ? '#e8e4dc' : '#ff4d4d', p.x, p.y - (cur === 'plan' ? 44 : 72));
    }
  }

  // A line of pixel text on a dark panel, centred on x. Kept inside the screen of the current camera.
  function label(out, text, color, x, y) {
    const cam = views[cur].camera;
    const w = textWidth(text) + 8;
    const cx = Math.floor(cam.x), cy = Math.floor(cam.y);
    const x0 = Math.max(cx + 4, Math.min(cx + W - 4 - w, Math.round(x - w / 2)));
    const y0 = Math.max(cy + 4, Math.min(cy + H - 14, Math.round(y)));
    const z = 5000;
    out.push({ type: 'rbox', x: x0 + w / 2, y: y0 + 4.5, w, h: 11, r: 0, ramp: ['#0b0d14', '#0b0d14', '#0b0d14'], palette: '#0b0d14', normalMode: 'flat', z, mask: 'noglow', height: 60 });
    for (const s of textShapes(text, x0 + 4, y0 + 2, color, 1)) { s.z = z + 1; s.mask = 'noglow'; s.height = 60; out.push(s); }
  }

  // ---------------------------------------------------------------- step and render
  function onStep(dt) {
    tick++;
    const skip = anyKey || core.input.anyPressed();
    anyKey = false;
    if (player.active) player.tick(skip);
    else {
      views[cur].update(dt);
      playSpots();
      if (msg && --msg.left <= 0) msg = null;
    }
    transitions.tick();
  }

  function onRender(alpha) {
    if (paused) return;
    if (player.active) player.draw(); else views[cur].draw(renderer, alpha);
  }

  // ---------------------------------------------------------------- context loss (E3)
  // Lost: stop the loop and let go of the input. The sim does not step. Restored: the renderer and the lighting
  // rebuild their GL objects themselves; the room, the hero and a running descent are plain JS state and stay.
  renderer.on('contextlost', () => {
    paused = true;
    core.loop.stop();
    core.input.setEnabled(false);
    document.body.classList.add('lost');
    core.events.emit('pause', { reason: 'contextlost' });
  });
  renderer.on('contextrestored', () => {
    paused = false;
    core.input.setEnabled(true);
    document.body.classList.remove('lost');
    onRender(0);
    if (!test) core.loop.start();
    core.events.emit('resume', { reason: 'contextrestored' });
  });

  addEventListener('keydown', (e) => {
    if (e.repeat || paused) return;
    anyKey = true;
    const id = test && KEY_VIEW[e.code];
    if (id) setView(id, false);
  });
  addEventListener('pointerdown', () => { if (!paused) anyKey = true; });

  // Canvas size. The renderer picks the largest whole scale that fits the device pixels and letterboxes the rest.
  // A window with fewer device pixels than 480 x 270 cannot hold scale 1: then the canvas is 480 x 270 and CSS
  // shrinks it to fit. That is the only case with a scale that is not a whole number.
  const fit = () => {
    if (test) {
      if (q.has('scale')) renderer.resize(W * Number(q.get('scale')), H * Number(q.get('scale')), 1);
      return;
    }
    const d = window.devicePixelRatio || 1;
    if (innerWidth * d >= W && innerHeight * d >= H) { renderer.resize(innerWidth, innerHeight); return; }
    renderer.resize(W, H, 1);
    const k = Math.min(innerWidth / W, innerHeight / H);
    canvas.style.width = Math.floor(W * k) + 'px';
    canvas.style.height = Math.floor(H * k) + 'px';
  };
  fit();
  addEventListener('resize', () => { fit(); if (!test && !paused && cur) onRender(core.loop.alpha); });

  await renderer.ready;
  enterView((test && q.get('view')) || 'side', null);

  // ---------------------------------------------------------------- test hooks
  function stepN(n = 1, inputs) {
    if (paused) return 0;                                    // no sim while the context is lost
    const held = inputs ? Object.keys(inputs).filter((a) => inputs[a]) : [];
    for (const a of held) core.input.setAction(a, true);
    for (let i = 0; i < n; i++) {
      core.input.poll();
      onStep(1 / 60);
      core.events.emit('tick', { dt: 1 / 60, tick });
    }
    for (const a of held) core.input.setAction(a, false);
    return n;
  }
  function frame() {
    onRender(0);
    return { w: W, h: H, hash: renderer.frameHash(), stats: renderer.stats() };
  }
  // Start again as a fresh boot would: every view rebuilt, tick 0, no transition, no descent.
  function restart(view) {
    player.cancel(); transitions.cancel();
    for (const v of Object.values(views)) v.init(ctx);
    tick = 0; cooldown = 0; anyKey = false;
    const id = view || cur;
    cur = null;
    enterView(id, null);
  }
  const hooks = {
    ready: Promise.resolve(),
    step: stepN,
    frame,
    pixels: (x, y, w, h) => renderer.readPixels(x, y, w, h),
    state: () => ({
      ...views[cur].state(), tick, transition: transitions.active, paused,
      mode: player.active ? 'descent' : 'play', descent: player.state(),
      port: near ? { id: near.id, state: portState(near) } : null, message: msg ? msg.text : null,
      save: JSON.parse(JSON.stringify(ctx.save)),
    }),
    goto: (view, roomId, spawn) => { restart(view); if (spawn && views[view].spawnAt) views[view].spawnAt(spawn.x, spawn.y, spawn.z); },
    switchView: (id) => setView(id, false),
    // Same stream and same world as a fresh boot with ?seed=n (E8). The save is kept.
    setSeed: (n) => { core.rng.reseed(n); restart(); },
    setQuality: (qq) => { renderer.setQuality(qq); lighting.setQuality(qq); },
    setPalette: (id) => renderer.setPalette(id),
    grant: (id, on = true) => { ctx.save.abilities[id] = !!on; store.write(); },
    resetSave: () => store.reset(),
    core, renderer, lighting, views, perf, save: ctx.save,
  };
  if (test) window.__hl = hooks;                             // E2: no global in normal play
  if (test) frame(); else onRender(0);                       // no pixel read back in normal play
  if (!test) core.loop.start();
  return hooks;
}
