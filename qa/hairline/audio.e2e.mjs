// Audio browser check. It starts the sound the way a player does (a key press, then real clicks), with the normal
// autoplay policy, and listens to the output with the engine's AnalyserNode taps.
//   python3 -m http.server 8765 --directory public &
//   CHROMIUM_PATH=/opt/pw-browsers/chromium NODE_PATH=qa/browser/node_modules node qa/hairline/audio.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), OUT (folder for the screenshots; default the temp folder), VERBOSE=1.
// It checks: no context before the gesture; every song and every effect is heard; no output sample reaches 1 and no wave
// has a flat top; the mix before the limiter has head room in normal play; the limiter holds an overload; the shrink
// tone is a Shepard tone; mute; silence while the page is hidden; no audio node is made after the start.
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = (process.env.SITE_URL || 'http://127.0.0.1:8765').replace(/\/$/, '');
const OUT = process.env.OUT || join(tmpdir(), 'hairline-shots');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
function check(name, ok, detail = '') {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && (!ok || process.env.VERBOSE) ? '  (' + detail + ')' : ''}`);
}
const f3 = (x) => x.toFixed(3);

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || process.env.CHROME || undefined,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
// Count the contexts and the nodes the page makes. This runs before every script of the page; quiet.js then wraps it.
await page.addInitScript(() => {
  const Q = (window.__qa = { ctxs: 0, nodes: 0 });
  const N = window.AudioContext;
  window.AudioContext = class extends N { constructor(...a) { super(...a); Q.ctxs++; } };
  for (const m of ['createOscillator', 'createBufferSource', 'createGain', 'createBiquadFilter', 'createStereoPanner', 'createAnalyser', 'createDynamicsCompressor', 'createWaveShaper']) {
    const o = BaseAudioContext.prototype[m];
    BaseAudioContext.prototype[m] = function (...a) { Q.nodes++; return o.apply(this, a); };
  }
  window.__qaHide = (hide) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hide });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hide ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  };
  window.__qaPage = (hide) => window.dispatchEvent(new PageTransitionEvent(hide ? 'pagehide' : 'pageshow', { persisted: true }));
  // Listen for `ms`: the highest peak and RMS of the output and of the mix before the limiter, and the longest flat run.
  window.__listen = async (ms) => {
    const a = window.__hlAudio.audio, r = { peak: 0, rms: 0, flat: 0, prePeak: 0, preRms: 0, sumOut: 0, sumPre: 0, n: 0 }, m = {}, p = {};
    const end = performance.now() + ms;
    while (performance.now() < end) {
      a.meter('out', m); a.meter('pre', p);
      if (m.peak > r.peak) r.peak = m.peak;
      if (m.rms > r.rms) r.rms = m.rms;
      if (m.flat > r.flat) r.flat = m.flat;
      if (p.peak > r.prePeak) r.prePeak = p.peak;
      if (p.rms > r.preRms) r.preRms = p.rms;
      r.sumOut += m.rms * m.rms; r.sumPre += p.rms * p.rms; r.n++;
      await new Promise((res) => setTimeout(res, 15));
    }
    r.avgOut = Math.sqrt(r.sumOut / r.n); r.avgPre = Math.sqrt(r.sumPre / r.n);
    return r;
  };
  // The loudest frequency of the output between lo and hi Hz, from an 8192 point FFT.
  window.__loudest = (lo, hi) => {
    const an = window.__hlAudio.audio.taps.out, was = an.fftSize;
    an.fftSize = 8192; an.smoothingTimeConstant = 0;
    const d = new Float32Array(an.frequencyBinCount);
    an.getFloatFrequencyData(d);
    const hz = an.context.sampleRate / an.fftSize;
    let best = -1, db = -Infinity;
    for (let i = Math.ceil(lo / hz); i <= Math.floor(hi / hz); i++) if (d[i] > db) { db = d[i]; best = i; }
    an.fftSize = was;
    return { hz: best * hz, db };
  };
});
const state = () => page.evaluate(() => window.__hlAudio.audio.state());
const listen = (ms) => page.evaluate((t) => window.__listen(t), ms);
const until = (fn, arg, ms = 8000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 50 }).then(() => true, () => false);
const A = (fn, arg) => page.evaluate(fn, arg);

try {
  await page.goto(`${BASE}/hairline/engine/audio/demo.html`);
  await page.waitForSelector('html[data-ready="1"]');
  const names = await A(() => [...document.querySelectorAll('[data-sfx]')].map((b) => b.dataset.sfx));
  const SFX = await A(async () => { const m = await import('./index.js'); return m.SFX_LIST.map((e) => ({ name: e.name, dur: e.dur })); });
  check('the bench lists every effect', names.length === SFX.length && names.length >= 18, names.length + ' buttons');

  // ---- 1. before a gesture
  await A(() => { const a = window.__hlAudio.audio; a.setBed('side'); a.play('hit'); a.update(); });
  await sleep(300);
  let st = await state();
  check('no audio context before a gesture', st.context === 'none' && (await A(() => window.__qa.ctxs)) === 0, st.context);
  check('quiet.js is the first script of the page', await A(() => !!window.__quiet && document.querySelector('script').getAttribute('src') === '/arcade/quiet.js'));

  // ---- 2. the first key starts the sound, and the bed that was asked for plays
  await page.keyboard.press('Enter');
  check('the first key press starts the context', await until(() => window.__hlAudio.audio.state().context === 'running'), (await state()).context);
  check('one context', (await A(() => window.__qa.ctxs)) === 1);
  check('the bed of the view starts by itself', await until(() => window.__hlAudio.audio.state().song === 'package'));
  const nodes0 = await A(() => window.__qa.nodes);
  st = await state();
  check('the engine made its nodes once', nodes0 === st.counts.nodes && nodes0 > 100, `${nodes0} made, the engine counts ${st.counts.nodes}`);
  await sleep(1200);

  // ---- 3. each song is heard and does not clip
  const level = {};
  for (const id of ['package', 'die', 'transistor', 'boss']) {
    await page.click(`[data-song="${id}"]`);
    if (id === 'boss') await page.click('[data-int="3"]');
    await until((s) => window.__hlAudio.audio.state().song === s, id);
    await sleep(900);
    const r = await listen(3500);
    level[id] = r;
    console.log(`     ${id.padEnd(10)} out peak ${f3(r.peak)} rms ${f3(r.avgOut)}   mix peak ${f3(r.prePeak)} rms ${f3(r.avgPre)}`);
    check(`${id}: heard`, r.peak > 0.03 && r.avgOut > 0.008, `peak ${f3(r.peak)} rms ${f3(r.avgOut)}`);
    check(`${id}: not clipping`, r.peak < 0.9 && r.flat < 3 && r.prePeak < 0.9, `out ${f3(r.peak)} mix ${f3(r.prePeak)} flat ${r.flat}`);
    check(`${id}: the limiter passes it at unity`, r.avgOut / r.avgPre > 0.8 && r.avgOut / r.avgPre < 1.2, 'out / mix ' + f3(r.avgOut / r.avgPre));
  }
  await page.screenshot({ path: join(OUT, 'audio_bench_boss_theme.png') });
  // the beds are quieter than the boss theme, and all four are within 12 dB
  const db = (x) => 20 * Math.log10(x);
  const rmsDb = Object.fromEntries(Object.entries(level).map(([k, v]) => [k, db(v.avgOut)]));
  const spread = Math.max(...Object.values(rmsDb)) - Math.min(...Object.values(rmsDb));
  check('the four songs are within 12 dB of each other', spread < 12, JSON.stringify(Object.fromEntries(Object.entries(rmsDb).map(([k, v]) => [k, +v.toFixed(1)]))));

  // ---- 4. silence with no music, then each effect alone
  await page.click('[data-song="none"]');
  await page.click('[data-int="1"]');
  await until(() => window.__hlAudio.audio.state().song === null);
  await sleep(700);
  let r = await listen(400);
  check('silent with no music and no effect', r.peak < 0.002, 'peak ' + f3(r.peak));
  let quietest = ['', 1], loudest = ['', 0];
  for (const e of SFX) {
    await sleep(60);
    const [id, m] = await Promise.all([A((n) => window.__hlAudio.audio.play(n), e.name), listen(e.dur * 1000 + 220)]);
    if (m.peak < quietest[1]) quietest = [e.name, m.peak];
    if (m.peak > loudest[1]) loudest = [e.name, m.peak];
    if (process.env.VERBOSE) console.log(`     ${e.name.padEnd(22)} out ${f3(m.peak)} mix ${f3(m.prePeak)}`);
    check(`effect ${e.name}: heard and not clipping`, id > 0 && m.peak > 0.03 && m.peak < 0.9 && m.flat < 3 && m.prePeak < 0.9, `id ${id} out ${f3(m.peak)} mix ${f3(m.prePeak)} flat ${m.flat}`);
    await sleep(Math.max(0, e.dur * 1000 > 500 ? 250 : 80));
  }
  console.log(`     quietest ${quietest[0]} ${f3(quietest[1])}, loudest ${loudest[0]} ${f3(loudest[1])}`);
  check('the effects are within 14 dB of each other', db(loudest[1] / quietest[1]) < 14, db(loudest[1] / quietest[1]).toFixed(1) + ' dB');
  // a click on an effect button plays it (the bench works by hand too)
  const before = (await state()).counts.played;
  await page.click('[data-sfx="parry"]');
  check('a click on an effect button plays it', (await state()).counts.played === before + 1);
  await sleep(600);

  // ---- 5. the shrink tone
  // Held at one scale it is a stack of D notes: the loudest partial is D4 (293.7 Hz), in the middle of the bell.
  const D4 = 293.66;
  const holdAt = async (oct) => { await A((o) => { const s = 400 / Math.pow(10, o / 1.5); const a = window.__hlAudio.audio; if (!a.shrink.active) a.shrink.start(s); else a.shrink.update(s); }, oct); await sleep(450); return A(() => window.__loudest(150, 600)); };
  let pk = await holdAt(0);
  check('shrink tone at the start: the loudest partial is D4', Math.abs(pk.hz - D4) < 12 && pk.db > -60, `${pk.hz.toFixed(1)} Hz ${pk.db.toFixed(1)} dB`);
  r = await listen(300);
  check('shrink tone: heard and not clipping', r.peak > 0.03 && r.peak < 0.9 && r.flat < 3, 'peak ' + f3(r.peak));
  pk = await holdAt(0.25);
  check('a quarter octave of zoom: the tone fell by a quarter octave', Math.abs(pk.hz - D4 / Math.pow(2, 0.25)) < 12, pk.hz.toFixed(1) + ' Hz');
  pk = await holdAt(0.4);
  check('and it goes on falling', Math.abs(pk.hz - D4 / Math.pow(2, 0.4)) < 12, pk.hz.toFixed(1) + ' Hz');
  pk = await holdAt(1);
  check('one octave of zoom: the stack is the same notes again (Shepard)', Math.abs(pk.hz - D4) < 12, pk.hz.toFixed(1) + ' Hz');
  await A(() => window.__hlAudio.audio.shrink.stop());
  await sleep(700);
  r = await listen(300);
  check('the tone stops with the descent', r.peak < 0.002, 'peak ' + f3(r.peak));
  // a whole descent, with the port charge and the ticks
  const [ticks, d] = await Promise.all([A(() => window.__hlAudio.descend(400, 5, 2600)), listen(2600)]);
  check('descent from the hair to tier B: two scale ticks (10 um and 1 um)', ticks === 2, ticks + ' ticks');
  check('descent: heard and not clipping', d.peak > 0.05 && d.peak < 0.9 && d.flat < 3 && d.prePeak < 0.9, `out ${f3(d.peak)} mix ${f3(d.prePeak)}`);
  await page.screenshot({ path: join(OUT, 'audio_bench_descent.png') });
  await sleep(700);

  // ---- 6. a busy fight at the default volumes: head room before the limiter, no clipping after it
  await A(() => { const a = window.__hlAudio.audio; a.music('boss'); a.setIntensity(3); });
  await until(() => window.__hlAudio.audio.state().song === 'boss');
  await sleep(800);
  await A(() => {
    const a = window.__hlAudio.audio, seq = ['swing1', 'hit', 'swing2', 'hit', 'tell_hot_carrier', 'swing3', 'hit', 'kill', 'roll', 'tell_killer_particle', 'parry', 'jump', 'land', 'hurt', 'pickup', 'step', 'tell_seu_strike', 'zap'];
    let i = 0;
    window.__fight = setInterval(() => a.play(seq[i++ % seq.length]), 110);
  });
  r = await listen(4500);
  console.log(`     fight      out peak ${f3(r.peak)} rms ${f3(r.avgOut)}   mix peak ${f3(r.prePeak)} flat ${r.flat}`);
  check('a busy fight: not clipping', r.peak < 0.98 && r.flat < 3, `out ${f3(r.peak)} flat ${r.flat}`);
  check('a busy fight: the mix before the limiter stays under full scale', r.prePeak < 1.0, 'mix peak ' + f3(r.prePeak));
  await page.screenshot({ path: join(OUT, 'audio_bench_fight.png') });
  // ---- 7. an overload: every volume up, the big effects at double gain on top of each other. The limiter must hold it.
  await A(() => {
    clearInterval(window.__fight);
    const a = window.__hlAudio.audio, big = ['boss_phase', 'death', 'latch', 'powercycle', 'hit', 'kill', 'hurt', 'port_charge', 'zap', 'tell_latchup'];
    a.set({ master: 1, music: 1, sfx: 1 });
    let i = 0;
    window.__fight = setInterval(() => { a.play(big[i++ % big.length], { gain: 2 }); a.play(big[i++ % big.length], { gain: 2 }); }, 40);
  });
  r = await listen(3000);
  console.log(`     overload   out peak ${f3(r.peak)} rms ${f3(r.avgOut)}   mix peak ${f3(r.prePeak)} flat ${r.flat}`);
  check('overload: the mix is above full scale, so the limiter is tested', r.prePeak > 1.0, 'mix peak ' + f3(r.prePeak));
  check('overload: no output sample passes the ceiling', r.peak <= 0.9801, 'out peak ' + r.peak.toFixed(4));
  check('overload: the compressor holds the level under the clip (no long flat top)', r.flat < 24, 'flat run ' + r.flat);
  st = await state();
  check('overload: the live voices stay inside the pool', st.live <= st.voices && st.voices === 18, `${st.live} of ${st.voices}, stolen ${st.pool.stolen}, dropped ${st.pool.dropped}`);
  await A(() => { clearInterval(window.__fight); const a = window.__hlAudio.audio; a.stopAll(); a.set({ master: 0.8, music: 0.7, sfx: 0.9 }); a.setIntensity(1); a.music('die'); });
  await until(() => window.__hlAudio.audio.state().song === 'die');
  await sleep(1000);

  // ---- 8. mute
  await page.click('#mute');
  await sleep(250);
  r = await listen(700);
  check('muted: the output is silent while the mix plays', r.peak < 0.002 && r.prePeak > 0.02, `out ${f3(r.peak)} mix ${f3(r.prePeak)}`);
  await page.click('#mute');
  await sleep(250);
  r = await listen(700);
  check('unmuted: the sound is back', r.peak > 0.03, 'out ' + f3(r.peak));

  // ---- 9. hidden: silent, nothing scheduled, back when shown
  const snap = () => A(() => { const s = window.__hlAudio.audio.state(); return { ctx: s.context, time: s.time, notes: s.counts.notes, nodes: window.__qa.nodes, real: window.__hlAudio.audio.context.currentTime }; });
  for (const how of ['visibilitychange', 'pagehide']) {
    const hide = (h) => A(([w, hh]) => (w === 'pagehide' ? window.__qaPage(hh) : window.__qaHide(hh)), [how, h]);
    await hide(true);
    check(`${how}: the context is suspended when the page hides`, await until(() => window.__hlAudio.audio.context.state === 'suspended', null, 4000), (await snap()).ctx);
    const a = await snap();
    // what a hidden game might get: a tap, a key, a play call
    await A(() => { for (const t of ['pointerdown', 'keydown', 'click']) document.body.dispatchEvent(new Event(t, { bubbles: true })); window.__hlAudio.audio.play('hit'); window.__hlAudio.audio.context.resume(); });
    await sleep(1500);
    const b = await snap();
    check(`${how}: still silent after a poke and 1.5 s`, b.ctx === 'suspended' && b.real - a.real < 0.05, `${b.ctx}, the clock moved ${(b.real - a.real).toFixed(3)} s`);
    check(`${how}: no note is scheduled and no node is made while hidden`, b.notes === a.notes && b.nodes === a.nodes, `${b.notes - a.notes} notes, ${b.nodes - a.nodes} nodes`);
    await hide(false);
    check(`${how}: running again when the page shows`, await until(() => window.__hlAudio.audio.context.state === 'running', null, 4000), (await snap()).ctx);
    await sleep(500);
    r = await listen(1200);
    check(`${how}: the music is heard again`, r.peak > 0.03 && r.peak < 0.9, 'peak ' + f3(r.peak));
    await A(([w]) => { const f = (h) => (w === 'pagehide' ? window.__qaPage(h) : window.__qaHide(h)); f(true); f(false); }, [how]);
    await sleep(900);
    check(`${how}: hide then show in one tick leaves it running`, (await snap()).ctx === 'running');
    await A(([w]) => { const f = (h) => (w === 'pagehide' ? window.__qaPage(h) : window.__qaHide(h)); f(true); f(false); f(true); }, [how]);
    await sleep(900);
    check(`${how}: hide, show, hide in one tick leaves it silent`, (await snap()).ctx === 'suspended');
    await hide(false);
    check(`${how}: and running when shown again`, await until(() => window.__hlAudio.audio.context.state === 'running', null, 4000));
    await sleep(300);
  }

  // ---- 10. the whole run made no node after the start
  const nodes1 = await A(() => window.__qa.nodes);
  st = await state();
  check('no audio node was made after the start', nodes1 === nodes0, `${nodes0} at the start, ${nodes1} now, ${st.counts.played} effects and ${st.counts.notes} notes played`);
  check('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  check('ran to the end', false, e.stack.split('\n').slice(0, 3).join(' '));
} finally {
  await browser.close();
}
console.log(`\naudio.e2e: ${pass} passed, ${fail} failed. Screenshots: ${OUT}`);
process.exit(fail ? 1 : 0);
