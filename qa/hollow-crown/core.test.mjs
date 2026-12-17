// Core checks for Hollow Crown (package E1): loop, rng, math tables, events, pool, color, quality, log.
// Run: node qa/hollow-crown/core.test.mjs
// The test restarts itself with --expose-gc so it can check that loop.tick does not allocate.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (typeof globalThis.gc !== 'function') {
  // Keep background V8 compilation out of the allocation sample on multi-core hosts.
  const r = spawnSync(process.execPath, ['--no-concurrent-recompilation', '--expose-gc', fileURLToPath(import.meta.url)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

const core = await import('../../public/hollow-crown/engine/core/index.js');
const {
  CONFIG, QUALITY, pickQuality, createAutoQuality, createLoop, createRng, prdChance, hashSeed,
  v2, v3, q4, m4, sinT, cosT, atan2T, clamp, lerp, smoothstep, angleDiff, wrapAngle, quantize,
  createEvents, createPool, growTyped, hex, toOklab, oklabDist, mix, createLog,
} = core;

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// A fake clock and frame scheduler so the loop runs without a browser.
function fakeLoop(opts) {
  const T = new Float64Array(1); // typed clock: the harness itself must not allocate
  let cb = null;
  const loop = createLoop({ now: () => T[0], raf: (f) => { cb = f; return 1; }, caf: () => { cb = null; }, ...opts });
  return {
    loop,
    frame(ms) { T[0] += ms; const f = cb; cb = null; if (f) f(T[0]); },
  };
}

// ---------- config ----------
test('config values match the contract', () => {
  assert.equal(CONFIG.hz, 30);
  assert.equal(CONFIG.dt, 1 / 30);
  assert.equal(CONFIG.maxSteps, 4);
  assert.deepEqual(CONFIG.map, { w: 128, h: 128 });
  assert.deepEqual(CONFIG.zoomPxPerTile, [14, 11, 9]);
  assert.equal(CONFIG.pxPerTile, 14);
  assert.ok(Object.isFrozen(CONFIG));
});

// ---------- loop ----------
for (const fps of [30, 60, 144, 20, 75, 240]) {
  test(`loop: 30 steps per simulated second at ${fps} Hz frames, at most 4 per frame`, () => {
    let steps = 0, perFrame = 0, maxPerFrame = 0, renders = 0, lastAlpha = 0;
    const { loop, frame } = fakeLoop({ hz: 30, step: () => { steps++; perFrame++; }, render: (a) => { renders++; lastAlpha = a; } });
    loop.start();
    frame(0); // first frame only sets the clock
    const ms = 1000 / fps;
    for (let s = 1; s <= 10; s++) {
      for (let i = 0; i < fps; i++) { perFrame = 0; frame(ms); if (perFrame > maxPerFrame) maxPerFrame = perFrame; }
      assert.equal(steps, 30 * s, `after ${s} s at ${fps} Hz`);
    }
    assert.equal(loop.tick, 300);
    assert.ok(maxPerFrame <= 4, 'max steps per frame ' + maxPerFrame);
    assert.ok(renders >= fps * 10, 'render runs each frame');
    assert.ok(lastAlpha >= 0 && lastAlpha < 1, 'alpha in [0,1): ' + lastAlpha);
  });
}

test('loop: a long frame is clamped to 0.25 s and capped at 4 steps', () => {
  let steps = 0;
  const { loop, frame } = fakeLoop({ step: () => steps++, render: () => {} });
  loop.start(); frame(0);
  frame(5000);
  assert.equal(steps, 4);
  frame(1000 / 30);
  assert.ok(steps <= 8);
});

test('loop: speed 2 and 3 still cap at 4 steps per frame', () => {
  for (const k of [2, 3]) {
    let steps = 0;
    const { loop, frame } = fakeLoop({ step: () => steps++, render: () => {} });
    loop.setSpeed(k); loop.start(); frame(0);
    frame(250); // one long frame: 15 steps wanted at speed 2, 22 at speed 3
    assert.equal(steps, 4, `speed ${k}: one 250 ms frame runs ${steps} steps`);
    // At 60 Hz frames speed 2 still gets its full rate: 60 steps a second, 2 a frame.
    steps = 0;
    let perFrame = 0, maxPerFrame = 0;
    const counted = fakeLoop({ step: () => { steps++; perFrame++; }, render: () => {} });
    counted.loop.setSpeed(k); counted.loop.start(); counted.frame(0);
    for (let i = 0; i < 60; i++) { perFrame = 0; counted.frame(1000 / 60); if (perFrame > maxPerFrame) maxPerFrame = perFrame; }
    assert.equal(steps, 30 * k, `speed ${k} runs ${30 * k} steps per second at 60 Hz`);
    assert.ok(maxPerFrame <= 4, 'max steps per frame ' + maxPerFrame);
  }
});

test('loop: step gets the tick number, alpha is acc / dt', () => {
  const seen = [];
  const { loop, frame } = fakeLoop({ step: (t) => seen.push(t), render: () => {} });
  loop.start(); frame(0);
  frame(50); // 1.5 ticks
  assert.deepEqual(seen, [0]);
  assert.ok(Math.abs(loop.alpha - 0.5) < 1e-6, 'alpha ' + loop.alpha);
});

test('loop: pause, speed, stepN and stop', () => {
  let steps = 0;
  const { loop, frame } = fakeLoop({ step: () => steps++, render: () => {} });
  loop.start(); frame(0);
  loop.pause(true);
  for (let i = 0; i < 60; i++) frame(1000 / 60);
  assert.equal(steps, 0, 'no steps while paused');
  loop.pause(false);
  loop.setSpeed(2);
  for (let i = 0; i < 60; i++) frame(1000 / 60);
  assert.equal(steps, 60, 'speed 2 runs 60 steps per second');
  loop.setSpeed(0.5);
  for (let i = 0; i < 60; i++) frame(1000 / 60);
  assert.equal(steps, 75, 'speed 0.5 runs 15 steps per second');
  loop.stepN(7);
  assert.equal(steps, 82);
  assert.equal(loop.tick, 82);
  loop.stop();
  assert.equal(loop.running, false);
  frame(1000);
  assert.equal(steps, 82, 'no steps after stop');
});

// The sim side of a frame (accumulator and steps) must not allocate. Render gets two numbers
// (alpha, frameDt); V8 may box them when the render call is not inlined (at most 32 bytes a frame),
// so that path is measured with a looser bound and printed.
function heapGrowth(render) {
  const sink = new Int32Array(2);
  const { loop, frame } = fakeLoop({ step: (t) => { sink[0] = t + 1; }, render });
  loop.start(); frame(0);
  // Long warm-up so the JIT has settled (compiling also uses heap).
  for (let i = 0; i < 200000; i++) frame(1000 / 144);
  globalThis.gc();
  const before = process.memoryUsage().heapUsed;
  for (let i = 0; i < 200000; i++) frame(1000 / 144);
  const grow = process.memoryUsage().heapUsed - before; // no gc in between: garbage would still be counted
  assert.ok(sink[0] > 0);
  return grow;
}
test('loop: tick path does not allocate after warm-up', () => {
  const grow = heapGrowth(null);
  // 200k frames: even 8 bytes per frame would show as 1.6 MB.
  assert.ok(grow < 64 * 1024, 'heap grew ' + grow + ' bytes over 200k frames');
});
test('loop: frame with render stays under 32 bytes a frame', () => {
  const grow = heapGrowth(() => {});
  console.log('     render path: ' + (grow / 200000).toFixed(2) + ' bytes per frame');
  assert.ok(grow < 200000 * 32, 'heap grew ' + grow + ' bytes over 200k frames');
});

// ---------- rng ----------
test('rng: same seed gives the same streams', () => {
  const a = createRng(1234), b = createRng(1234);
  const sa = a.stream('sim'), sb = b.stream('sim');
  for (let i = 0; i < 1000; i++) assert.equal(sa.next(), sb.next());
  const c = createRng(1235).stream('sim');
  const d = createRng(1234).stream('sim');
  let same = 0;
  for (let i = 0; i < 100; i++) if (c.next() === d.next()) same++;
  assert.ok(same < 3, 'different seeds differ');
});

test('rng: streams are independent', () => {
  const r1 = createRng(99), r2 = createRng(99);
  const sim1 = r1.stream('sim'), ai1 = r1.stream('ai'), fx1 = r1.stream('fx');
  const sim2 = r2.stream('sim');
  // Heavy use of ai and fx in run 1 must not change sim.
  for (let i = 0; i < 500; i++) { ai1.next(); fx1.float(); }
  for (let i = 0; i < 1000; i++) assert.equal(sim1.next(), sim2.next());
  // Streams differ from each other.
  const x = createRng(99).stream('sim'), y = createRng(99).stream('ai');
  let same = 0;
  for (let i = 0; i < 100; i++) if (x.next() === y.next()) same++;
  assert.ok(same < 3);
  // stream(name) returns the same object for the same name.
  assert.equal(r1.stream('sim'), sim1);
});

test('rng: helpers stay in range and look uniform', () => {
  const s = createRng(7).stream('t');
  const bins = new Array(10).fill(0);
  for (let i = 0; i < 100000; i++) {
    const f = s.float(); assert.ok(f >= 0 && f < 1);
    bins[Math.floor(f * 10)]++;
  }
  for (const b of bins) assert.ok(Math.abs(b - 10000) < 500, 'bin ' + b);
  const seen = new Set();
  for (let i = 0; i < 2000; i++) { const n = s.int(3, 6); assert.ok(n >= 3 && n <= 6 && Number.isInteger(n)); seen.add(n); }
  assert.equal(seen.size, 4, 'int is inclusive');
  for (let i = 0; i < 1000; i++) { const r = s.range(-2, 5); assert.ok(r >= -2 && r < 5); }
  const arr = ['a', 'b', 'c'];
  for (let i = 0; i < 100; i++) assert.ok(arr.includes(s.pick(arr)));
  let hits = 0;
  for (let i = 0; i < 20000; i++) if (s.chance(0.25)) hits++;
  assert.ok(Math.abs(hits / 20000 - 0.25) < 0.02);
  assert.ok(Number.isInteger(s.next()) && s.next() >= 0 && s.next() < 2 ** 32);
});

test('rng: state and restore replay the same numbers', () => {
  const s = createRng(42).stream('sim');
  for (let i = 0; i < 10; i++) s.next();
  const st = s.state();
  const a = [s.next(), s.next(), s.next()];
  s.restore(st);
  assert.deepEqual([s.next(), s.next(), s.next()], a);
});

test('rng: hashSeed is stable FNV-1a and prdChance keeps the rate', () => {
  assert.equal(hashSeed(''), 0x811c9dc5);
  assert.equal(hashSeed('a'), 0xe40c292c);
  assert.equal(hashSeed('sim'), hashSeed('sim'));
  assert.notEqual(hashSeed('sim'), hashSeed('ai'));
  const s = createRng(5).stream('prd');
  for (const p of [0.1, 0.25, 0.5]) {
    let misses = 0, hits = 0, longest = 0;
    const N = 200000;
    for (let i = 0; i < N; i++) {
      if (s.float() < prdChance(p, misses)) { hits++; misses = 0; } else { misses++; if (misses > longest) longest = misses; }
    }
    assert.ok(Math.abs(hits / N - p) < 0.01, `prd rate ${hits / N} for ${p}`);
    // Plain random would reach about log(N p) / -log(1 - p) misses in a row; PRD stays well under.
    const plain = Math.log(N * p) / -Math.log(1 - p);
    assert.ok(longest < plain * 0.6, `longest miss streak ${longest} for ${p} (plain about ${plain.toFixed(0)})`);
    assert.ok(prdChance(p, 0) < p, 'first try is below p');
  }
  assert.equal(prdChance(0, 5), 0);
  assert.equal(prdChance(1, 0), 1);
});

// ---------- math ----------
test('math: sinT, cosT, atan2T within 1e-4 of Math', () => {
  let worst = 0;
  for (let i = -20000; i <= 20000; i++) {
    const a = i * 0.001 + 0.000123;
    worst = Math.max(worst, Math.abs(sinT(a) - Math.sin(a)), Math.abs(cosT(a) - Math.cos(a)));
  }
  assert.ok(worst < 1e-4, 'sin/cos error ' + worst);
  let worstA = 0;
  for (let i = 0; i < 20000; i++) {
    const t = i * 0.000314159 * 2;
    for (const r of [0.001, 1, 7.5, 1e4]) {
      const y = Math.sin(t) * r, x = Math.cos(t) * r;
      worstA = Math.max(worstA, Math.abs(angleDiff(atan2T(y, x), Math.atan2(y, x))));
    }
  }
  for (const [y, x] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0, 0], [1, 1], [-1, -1], [3, -4]]) {
    worstA = Math.max(worstA, Math.abs(angleDiff(atan2T(y, x), Math.atan2(y, x))));
  }
  assert.ok(worstA < 1e-4, 'atan2 error ' + worstA);
  assert.equal(atan2T(0, 0), 0);
});

test('math: tables are bit-identical across two runs', () => {
  // A second node process builds its own tables; the bytes must match this run.
  const probe = `
    const m = await import(${JSON.stringify(new URL('../../public/hollow-crown/engine/core/math.js', import.meta.url).href)});
    const out = new Float64Array(3000);
    for (let i = 0; i < 1000; i++) { const a = (i - 500) * 0.0137; out[i] = m.sinT(a); out[1000 + i] = m.cosT(a); out[2000 + i] = m.atan2T(Math.sin(a * 3) * 2, i - 400); }
    let h = 0x811c9dc5 >>> 0; const b = new Uint8Array(out.buffer);
    for (const x of b) h = Math.imul(h ^ x, 16777619) >>> 0;
    console.log(h);
  `;
  const run = () => spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8' }).stdout.trim();
  const a = run(), b = run();
  assert.ok(a.length > 0);
  assert.equal(a, b);
  // And this process gives the same hash.
  const out = new Float64Array(3000);
  for (let i = 0; i < 1000; i++) { const x = (i - 500) * 0.0137; out[i] = sinT(x); out[1000 + i] = cosT(x); out[2000 + i] = atan2T(Math.sin(x * 3) * 2, i - 400); }
  let h = 0x811c9dc5 >>> 0;
  for (const x of new Uint8Array(out.buffer)) h = Math.imul(h ^ x, 16777619) >>> 0;
  assert.equal(String(h), a);
});

test('math: scalar helpers', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(lerp(2, 4, 0.5), 3);
  assert.equal(smoothstep(0, 1, 0.5), 0.5);
  assert.equal(smoothstep(0, 1, -1), 0);
  assert.ok(Math.abs(wrapAngle(3 * Math.PI) - Math.PI) < 1e-9 || Math.abs(wrapAngle(3 * Math.PI) + Math.PI) < 1e-9);
  assert.ok(Math.abs(wrapAngle(-0.5) + 0.5) < 1e-12);
  assert.ok(Math.abs(angleDiff(0.1, 2 * Math.PI - 0.1) - 0.2) < 1e-9);
  assert.equal(quantize(0.26, 4), 0.25);
});

test('math: vectors, quaternions and matrices', () => {
  const a = v3.create(1, 0, 0), b = v3.create(0, 1, 0), c = v3.create();
  v3.cross(c, a, b); assert.deepEqual(Array.from(c), [0, 0, 1]);
  assert.equal(v3.dot(a, b), 0);
  v3.normalize(c, v3.set(c, 3, 0, 4)); assert.ok(Math.abs(v3.len(c) - 1) < 1e-6);
  const p = v2.create(3, 4); assert.equal(v2.len(p), 5);
  v2.add(p, p, v2.create(1, 1)); assert.deepEqual(Array.from(p), [4, 5]);
  // Quaternion about Y by 90 deg turns +Z to +X.
  const q = q4.fromEuler(q4.create(), 0, Math.PI / 2, 0);
  const m = m4.fromRT(m4.create(), q, v3.create(0, 0, 0));
  const v = m4.mulPoint(v3.create(), m, v3.create(0, 0, 1));
  assert.ok(Math.abs(v[0] - 1) < 1e-6 && Math.abs(v[2]) < 1e-6, 'rotated ' + Array.from(v));
  // Invert times original is identity.
  const t = m4.create(); m4.lookAt(t, v3.create(3, 10, 8), v3.create(0, 0, 0), v3.create(0, 1, 0));
  const inv = m4.invert(m4.create(), t), id = m4.mul(m4.create(), t, inv);
  for (let i = 0; i < 16; i++) assert.ok(Math.abs(id[i] - (i % 5 === 0 ? 1 : 0)) < 1e-5);
  // Slerp halfway between identity and 90 deg is 45 deg.
  const h = q4.slerp(q4.create(), q4.create(), q, 0.5);
  const half = q4.fromEuler(q4.create(), 0, Math.PI / 4, 0);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(h[i] - half[i]) < 1e-6);
  // Ortho maps the box corners to clip -1..1.
  const o = m4.ortho(m4.create(), -2, 2, -1, 1, 0.5, 10);
  const r = m4.mulPoint(v3.create(), o, v3.create(2, 1, -10));
  assert.ok(Math.abs(r[0] - 1) < 1e-6 && Math.abs(r[1] - 1) < 1e-6 && Math.abs(r[2] - 1) < 1e-6);
  assert.ok(m instanceof Float32Array && q instanceof Float32Array);
});

// ---------- events ----------
test('events: queued, flushed once per tick, in order', () => {
  const ev = createEvents();
  const got = [];
  const off = ev.on('kill', (d) => got.push(d.id));
  let all = 0; ev.on('*', () => all++);
  let flushes = 0;
  const { loop, frame } = fakeLoop({
    step: (t) => { ev.emit('kill', { id: t }); ev.emit('kill', { id: t + 100 }); assert.equal(got.length, flushes * 2, 'not delivered before flush'); ev.flush(); flushes++; },
    render: () => {},
  });
  loop.start(); frame(0);
  for (let i = 0; i < 30; i++) frame(1000 / 30);
  assert.equal(flushes, 30);
  assert.equal(got.length, 60);
  assert.deepEqual(got.slice(0, 4), [0, 100, 1, 101]);
  assert.equal(all, 60);
  off();
  ev.emit('kill', { id: 1 }); ev.flush();
  assert.equal(got.length, 60, 'off removes the listener');
  // An event emitted during flush goes to the next flush.
  const order = [];
  ev.on('a', () => { order.push('a'); ev.emit('b', null); });
  ev.on('b', () => order.push('b'));
  ev.emit('a', null); ev.flush();
  assert.deepEqual(order, ['a']);
  ev.flush();
  assert.deepEqual(order, ['a', 'b']);
  ev.emit('a', null); ev.clear(); ev.flush();
  assert.deepEqual(order, ['a', 'b']);
});

// ---------- pool ----------
test('pool and growTyped', () => {
  let made = 0;
  const p = createPool(4, () => ({ id: made++ }));
  const a = p.get(), b = p.get();
  assert.equal(p.live, 2);
  p.release(a);
  assert.equal(p.live, 1);
  assert.equal(p.get(), a, 'released object is reused');
  for (let i = 0; i < 10; i++) p.get();
  assert.ok(made >= 12);
  assert.ok(b);
  const t = new Uint16Array([1, 2, 3]);
  const g = growTyped(t, 10);
  assert.ok(g instanceof Uint16Array && g.length >= 10);
  assert.deepEqual(Array.from(g.subarray(0, 3)), [1, 2, 3]);
  assert.equal(growTyped(t, 2), t);
});

// ---------- color ----------
test('color: hex, oklab, mix', () => {
  assert.deepEqual(hex('#ff8000').map((x) => Math.round(x * 255)), [255, 128, 0]);
  assert.deepEqual(hex('0b0e24').map((x) => Math.round(x * 255)), [11, 14, 36]);
  const w = toOklab([1, 1, 1]);
  assert.ok(Math.abs(w[0] - 1) < 1e-3 && Math.abs(w[1]) < 1e-3 && Math.abs(w[2]) < 1e-3);
  const red = toOklab([1, 0, 0]);
  assert.ok(Math.abs(red[0] - 0.628) < 2e-3 && Math.abs(red[1] - 0.2249) < 2e-3 && Math.abs(red[2] - 0.1258) < 2e-3);
  assert.equal(oklabDist(red, red), 0);
  assert.ok(oklabDist(toOklab([0, 0, 0]), w) > 0.99);
  assert.deepEqual(mix([0, 0, 0], [1, 0.5, 0], 0.5), [0.5, 0.25, 0]);
});

// ---------- quality ----------
test('quality: presets, pick and auto drop', () => {
  assert.equal(QUALITY.high.shadowSize, 2048);
  assert.equal(QUALITY.medium.maxLights, 128);
  assert.equal(QUALITY.low.water, 'flat');
  assert.equal(QUALITY.low.glow, 0);
  assert.equal(pickQuality(null, { renderer: 'Google SwiftShader' }, {}), 'low');
  assert.equal(pickQuality(null, { renderer: 'ANGLE (Intel Iris Xe)' }, { mobile: true }), 'medium');
  assert.equal(pickQuality(null, { renderer: 'ANGLE (Intel Iris Xe)' }, {}), 'high');
  assert.equal(pickQuality(null, { renderer: 'Google SwiftShader' }, { user: 'high' }), 'high');
  const aq = createAutoQuality({ dropBelowFps: 40, seconds: 4, level: 'high' });
  const changes = [];
  aq.onChange((lvl) => changes.push(lvl));
  for (let i = 0; i < 60 * 3; i++) aq.sample(1000 / 60);
  for (let i = 0; i < 30 * 3; i++) aq.sample(1000 / 30); // 3 s slow: not yet
  assert.equal(aq.level, 'high');
  for (let i = 0; i < 30 * 1.6; i++) aq.sample(1000 / 30);
  assert.equal(aq.level, 'medium');
  assert.deepEqual(changes, ['medium']);
  for (let i = 0; i < 30 * 30; i++) aq.sample(1000 / 20);
  assert.equal(aq.level, 'low');
  const locked = createAutoQuality({ level: 'high', locked: true });
  for (let i = 0; i < 300; i++) locked.sample(100);
  assert.equal(locked.level, 'high', 'user setting wins');
});

// ---------- log ----------
test('log: levels and history', () => {
  const lines = [];
  const log = createLog('t', { sink: (lvl, msg) => lines.push(lvl + ' ' + msg) });
  log.info('hello', 3);
  log.debug('hidden');
  log.setLevel('debug');
  log.debug('shown');
  log.error('bad');
  assert.deepEqual(lines, ['info [t] hello 3', 'debug [t] shown', 'error [t] bad']);
  const h = createLog.history();
  assert.ok(h.some((e) => e.tag === 't' && e.msg === 'hello 3'));
  assert.ok(Array.isArray(h));
});

test('index re-exports every contract name', () => {
  const names = ['CONFIG', 'QUALITY', 'pickQuality', 'createAutoQuality', 'createLoop', 'createRng', 'prdChance', 'hashSeed',
    'v2', 'v3', 'q4', 'm4', 'sinT', 'cosT', 'atan2T', 'clamp', 'lerp', 'smoothstep', 'angleDiff', 'wrapAngle', 'quantize',
    'createEvents', 'createPool', 'growTyped', 'hex', 'toOklab', 'oklabDist', 'mix', 'createLog'];
  for (const n of names) assert.ok(n in core, 'missing ' + n);
  for (const op of ['create', 'set', 'add', 'sub', 'scale', 'dot', 'normalize', 'lerp']) { assert.equal(typeof v2[op], 'function', 'v2.' + op); assert.equal(typeof v3[op], 'function', 'v3.' + op); }
  assert.equal(typeof v3.cross, 'function');
  for (const op of ['create', 'mul', 'normalize', 'fromEuler', 'slerp']) assert.equal(typeof q4[op], 'function', 'q4.' + op);
  for (const op of ['create', 'mul', 'invert', 'ortho', 'lookAt', 'fromEuler']) assert.equal(typeof m4[op], 'function', 'm4.' + op);
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.message)); process.exitCode = 1; }
}
console.log(`${passed}/${tests.length} core checks passed`);
