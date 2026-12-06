// Audio checks for Hollow Crown (package E8) in headless Chromium.
// Run (site served on 8765): node qa/hollow-crown/audio.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765).
// Checks: no audio before a gesture; a click unlocks and the context runs; bakeAll of 20 patches
// under 300 ms; sounds and music reach the buses; a hidden page suspends, a shown page resumes.
// The hidden tab is simulated by overriding document.visibilityState and firing visibilitychange,
// because headless Chromium has no real tab switch. Listening needs a person.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const PAGE = SITE + '/hollow-crown/__audio_check.html';

const browser = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
// The check page lives only in this test. It counts AudioContexts made, then loads the engine.
const html = `<!doctype html><meta charset="utf-8"><body style="margin:0"><button id="b" style="width:300px;height:180px">tap</button>
<script>
  window.__made = 0;
  const Real = window.AudioContext;
  window.AudioContext = class extends Real { constructor(o) { super(o); window.__made++; window.__ctx = this; } };
</script>
<script type="module">
  const A = await import('/hollow-crown/engine/audio/index.js');
  window.A = A;
  window.audio = A.createAudio({ seed: 3 });
  window.__ready = true;
</script>`;
await page.route(PAGE, (r) => r.fulfill({ contentType: 'text/html', body: html }));
await page.goto(PAGE);
await page.waitForFunction(() => window.__ready === true);

let passed = 0, total = 0;
const check = async (name, fn) => {
  total++;
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.message)); process.exitCode = 1; }
};

// 20 test patches: hits, layers, noise, slides, vibrato, filters, crush.
const PATCHES = `(() => {
  const P = {};
  const waves = ['square', 'saw', 'sine', 'triangle', 'noise'];
  for (let i = 0; i < 20; i++) {
    const w = waves[i % 5];
    const p = { wave: w, freq: 110 * (1 + i * 0.37), gain: 0.7,
      env: { a: 0.002 * (i % 3), d: 0.05 + 0.03 * (i % 7), s: (i % 4) * 0.2, hold: 0.02 * (i % 5), r: 0.05 + 0.02 * (i % 6) } };
    if (i % 2) p.slide = { to: p.freq * (i % 4 ? 0.5 : 2), time: 0.15 };
    if (i % 3 === 0) p.vibrato = { rate: 5 + i, depth: 0.4 };
    if (i % 4 === 1) p.lp = { freq: 4000, q: 2, to: 600 };
    if (i % 5 === 2) p.hp = { freq: 200 };
    if (i % 6 === 3) p.crush = 4;
    if (i % 4 === 0) p.layers = [
      { wave: 'noise', freq: 6000, env: { d: 0.04, r: 0.02 }, lp: { freq: 3000 } },
      { wave: 'sine', freq: 70, delay: 0.01, env: { d: 0.15 }, slide: { to: 40, time: 0.15 } },
    ];
    P['t' + i] = p;
  }
  return P;
})()`;

await check('no audio before a gesture', async () => {
  const r = await page.evaluate(() => ({ made: window.__made, state: audio.state, unlocked: audio.unlocked, play: audio.play('x') }));
  assert.equal(r.made, 0, 'an AudioContext was made before any gesture');
  assert.equal(r.state, 'locked');
  assert.equal(r.unlocked, false);
  assert.equal(r.play, null);
});

let bakeMs = 0;
await check('bakeAll of 20 test patches takes under 300 ms', async () => {
  const r = await page.evaluate(async (src) => {
    const patches = eval(src);
    const t = performance.now();
    const bufs = await A.bakeAll(patches);
    const ms = performance.now() - t;
    window.__bufs = bufs; window.__patches = patches;
    const out = { ms, n: Object.keys(bufs).length, lens: [], peaks: [] };
    for (const [id, b] of Object.entries(bufs)) {
      const d = b.getChannelData(0);
      let pk = 0;
      for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
      out.peaks.push(pk);
      out.lens.push(Math.abs(b.duration - (A.patchLength(patches[id]) + 0.02)));
    }
    // A bad patch is refused before any work, with its path in the message.
    try { await A.bakeAll({ bad: { wave: 'kazoo' } }); out.badErr = null; } catch (e) { out.badErr = e.message; }
    return { ...out, made: window.__made };
  }, PATCHES);
  bakeMs = r.ms;
  console.log(`     bake 20 patches: ${r.ms.toFixed(1)} ms`);
  assert.equal(r.n, 20);
  assert.ok(r.ms < 300, 'bake took ' + r.ms.toFixed(1) + ' ms');
  assert.ok(r.peaks.every((p) => p > 0.01), 'a baked patch is silent: ' + r.peaks.map((p) => p.toFixed(3)).join(','));
  assert.ok(r.peaks.every((p) => p <= 2), 'a baked patch blows up');
  assert.ok(r.lens.every((d) => d < 0.002), 'buffer length differs from patchLength');
  assert.match(r.badErr || '', /bad\.wave/);
  assert.equal(r.made, 0, 'baking must not make a live AudioContext');
});

await check('a click unlocks: the context runs', async () => {
  await page.click('#b');
  await page.waitForFunction(() => audio.state === 'running', null, { timeout: 5000 });
  const r = await page.evaluate(() => ({ made: window.__made, real: window.__ctx.state, info: audio.info() }));
  assert.equal(r.made, 1);
  assert.equal(r.real, 'running');
  assert.equal(r.info.unlocked, true);
});

await check('sounds and music reach the buses; limits hold; no long main-thread tasks', async () => {
  const r = await page.evaluate(async () => {
    const ctx = audio.ctx;
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    for (const b of ['sfx', 'music']) audio.bus(b).connect(an);
    for (const [id, b] of Object.entries(window.__bufs)) audio.add(id, b, { max: 4 });
    const longs = [];
    const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) longs.push(e.duration); });
    try { po.observe({ type: 'longtask', buffered: false }); } catch (e) { /* not supported */ }
    // Frame gaps as a stall probe.
    let lastF = performance.now(), maxGap = 0, frames = 0, run = true;
    const raf = () => { const n = performance.now(); maxGap = Math.max(maxGap, n - lastF); lastF = n; frames++; if (run) requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
    const music = A.createMusic(audio, {
      instruments: {
        pluck: { wave: 'triangle', freq: 440, env: { a: 0.002, d: 0.25, s: 0, r: 0.05 }, lp: { freq: 3000 } },
        drum: { layers: [{ wave: 'sine', freq: 120, env: { d: 0.18 }, slide: { to: 45, time: 0.15 } }, { wave: 'noise', env: { d: 0.03 } }] },
        bass: { wave: 'saw', freq: 110, env: { a: 0.01, d: 0.1, s: 0.6, hold: 0.3, r: 0.1 }, lp: { freq: 600 } },
      },
      songs: {
        day: { bpm: 112, steps: 16, layers: {
          tune: { inst: 'pluck', notes: [[0, 67], [2, 71], [4, 74], [6, 72, 2], [8, 71], [10, 67], [12, 69, 4]] },
          drum: { inst: 'drum', hits: 'x...x...x...x.x.', note: 60 },
          fight: { inst: 'bass', group: 'fight', off: true, notes: [[0, 43, 2], [4, 43, 2], [8, 46, 2], [12, 41, 2]] },
        } },
        night: { bpm: 84, steps: 16, layers: { pad: { inst: 'bass', notes: [[0, 57, 8], [8, 52, 8]], gain: 0.5 } } },
      },
      stings: { kill: { bpm: 160, steps: 4, layers: { s: { inst: 'pluck', notes: [[0, 79], [1, 83], [2, 86]] } } } },
    });
    await music.ready;
    const ctxStart = ctx.currentTime;
    music.setState('day', 0.2);
    const rms = [];
    const buf = new Float32Array(2048);
    const sample = () => { an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; rms.push(Math.sqrt(s / buf.length)); };
    await new Promise((r) => setTimeout(r, 600));
    sample();
    music.setLayer('fight', true);
    // A burst of 30 hits of one id inside 300 ms: cap 4 and the repeat guard hold.
    let accepted = 0, maxVoices = 0;
    for (let i = 0; i < 30; i++) {
      if (audio.play('t0', { x: (i % 5) * 3, z: 0 })) accepted++;
      maxVoices = Math.max(maxVoices, audio.voices);
      await new Promise((r) => setTimeout(r, 10));
    }
    sample();
    // 60 different sounds at once: never over 32 voices.
    for (let i = 0; i < 60; i++) audio.add('u' + i, window.__bufs['t' + (i % 20)]);
    for (let i = 0; i < 60; i++) { audio.play('u' + i, { gain: 0.2 + (i % 7) * 0.1 }); maxVoices = Math.max(maxVoices, audio.voices); }
    const peakVoices = audio.voices;
    music.sting('kill');
    music.setState('night', 0.5);
    await new Promise((r) => setTimeout(r, 1200));
    sample();
    run = false; po.disconnect();
    const st = { state: music.state, players: music.players.size, ctxRan: ctx.currentTime - ctxStart };
    music.stop(0.2);
    return { accepted, maxVoices, peakVoices, rms, longs, maxGap, frames, st, playing: audio.info().playing.length };
  });
  console.log(`     rms ${r.rms.map((v) => v.toFixed(4)).join(' ')}; hits accepted ${r.accepted}/30; peak voices ${r.maxVoices}; ` +
    `longtasks ${r.longs.length}; max frame gap ${r.maxGap.toFixed(1)} ms over ${r.frames} frames; audio clock ran ${r.st.ctxRan.toFixed(2)} s`);
  assert.ok(r.rms.every((v) => v > 0.001), 'silent bus: ' + r.rms.join(','));
  assert.ok(r.accepted >= 4 && r.accepted <= 30 * 10 / 40 + 4, 'accepted ' + r.accepted);
  assert.ok(r.maxVoices === 32 && r.peakVoices === 32, 'voices ' + r.maxVoices + ' / ' + r.peakVoices);
  assert.equal(r.st.state, 'night');
  assert.ok(r.st.ctxRan > 1.5, 'audio clock did not run');
  assert.equal(r.longs.length, 0, 'long main-thread tasks: ' + r.longs.join(','));
});

await check('ambience beds play on the ambience bus after setMix', async () => {
  const r = await page.evaluate(async () => {
    const ctx = audio.ctx;
    const an = ctx.createAnalyser();
    audio.bus('ambience').connect(an);
    const amb = A.createAmbience(audio, {
      river: { noise: 'pink', lp: 1200, hp: 150, gain: 0.8, wobble: { rate: 0.2, depth: 0.3 } },
      forest: { noise: 'brown', lp: 500, gain: 0.6,
        grains: [{ patch: { wave: 'sine', freq: 2400, env: { d: 0.05 }, vibrato: { rate: 30, depth: 1 } }, every: [0.05, 0.1], gain: [0.3, 0.6], pitch: [0.9, 1.1] }] },
    });
    await amb.ready;
    const buf = new Float32Array(2048);
    const rms = () => { an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return Math.sqrt(s / buf.length); };
    await new Promise((res) => setTimeout(res, 200));
    const before = rms();
    amb.setMix({ river: 1, forest: 0.8 }, 0.1);
    await new Promise((res) => setTimeout(res, 600));
    const after = rms();
    let bad = null;
    try { A.createAmbience(audio, { x: { noise: 'blue' } }); } catch (e) { bad = e.message; }
    amb.stop();
    return { before, after, bad };
  });
  console.log(`     ambience rms before ${r.before.toFixed(4)}, after ${r.after.toFixed(4)}`);
  assert.ok(r.before < 0.001, 'beds play before setMix');
  assert.ok(r.after > 0.005, 'beds silent after setMix');
  assert.match(r.bad || '', /x\.noise/);
});

await check('hidden tab suspends the context; shown tab resumes it', async () => {
  const r = await page.evaluate(async () => {
    const setVis = (v) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => v === 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    const wait = (s) => new Promise((res) => {
      const t0 = performance.now();
      const f = () => (audio.ctx.state === s || performance.now() - t0 > 3000 ? res(audio.ctx.state) : setTimeout(f, 20));
      f();
    });
    setVis('hidden');
    const hidden = await wait('suspended');
    const t1 = audio.ctx.currentTime;
    await new Promise((res) => setTimeout(res, 300));
    const frozen = audio.ctx.currentTime - t1;
    const playHidden = audio.play('t5');
    setVis('visible');
    const shown = await wait('running');
    // A manual suspend (pause menu) is kept when the page is shown again.
    await audio.suspend();
    setVis('hidden'); setVis('visible');
    await new Promise((res) => setTimeout(res, 200));
    const kept = audio.ctx.state;
    await audio.resume();
    const back = await wait('running');
    return { hidden, frozen, playHidden: playHidden !== null, shown, kept, back };
  });
  assert.equal(r.hidden, 'suspended');
  assert.ok(r.frozen < 0.05, 'clock moved while hidden: ' + r.frozen);
  assert.equal(r.playHidden, false, 'a sound started while hidden');
  assert.equal(r.shown, 'running');
  assert.equal(r.kept, 'suspended', 'show resumed a user-suspended context');
  assert.equal(r.back, 'running');
});

await check('no page errors', async () => { assert.deepEqual(errors, []); });

await browser.close();
console.log(`${passed}/${total} audio browser checks passed (bake ${bakeMs.toFixed(1)} ms). Listening was not checked: it needs a person.`);
