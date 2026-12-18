// Browser checks for the Hollow Crown sound content (package G7) in headless Chromium.
// Run (site served on 8765): node qa/hollow-crown/sound.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765). ONLY=gesture,mood,fight,combat,voices,hidden,loud,bake picks checks.
// Checks:
// - no sound before a gesture (no AudioContext, nothing plays), even after load() and events;
// - the music state follows screen, mood and place, and the fight layer turns on during a scripted
//   hero fight in the real sim (and off after the fight ends);
// - at most 32 voices in a 200-hit burst;
// - a hidden page is silent (context suspended, clock frozen, nothing plays), a shown page resumes;
// - loudness of every song, sting and bed rendered offline (game/audio/measure.js): sample peak under
//   -1 dBFS, beds 10 to 14 LU under the song that plays in their place;
// - baking every patch, instrument and grain takes under 1.5 s.
// The hidden tab is simulated (visibilityState override and visibilitychange), as in audio.e2e.mjs.
// Listening needs a person: game/audio/preview.html plays every sound.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const PAGE = SITE + '/hollow-crown/__sound_check.html';
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;

const browser = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

// The check page lives only in this test. It counts live AudioContexts, then loads the engine,
// the game sound and a small sim with two heroes.
const html = `<!doctype html><meta charset="utf-8"><body style="margin:0"><button id="b" style="width:300px;height:180px">tap</button>
<script>
  window.__made = 0;
  const Real = window.AudioContext;
  window.AudioContext = class extends Real { constructor(o) { super(o); window.__made++; window.__ctx = this; } };
</script>
<script type="module">
  const EA = await import('/hollow-crown/engine/audio/index.js');
  const GA = await import('/hollow-crown/game/audio/index.js');
  const M = await import('/hollow-crown/game/audio/measure.js');
  const SIM = await import('/hollow-crown/engine/sim/index.js');
  const C = await import('/hollow-crown/game/content/index.js');
  Object.assign(window, { EA, GA, M, SIM, C });
  const ctx = SIM.createSimContext({ content: C.simContent(), seed: 5 });
  const a = SIM.spawnUnit(ctx, 'brannoc', 0, 60, 60), b = SIM.spawnUnit(ctx, 'mirrow', 1, 70, 60);
  const c1 = SIM.spawnUnit(ctx, 'kilnguard', 0, 40, 40), c2 = SIM.spawnUnit(ctx, 'barkling', 1, 41.2, 40);
  SIM.stepSim(ctx);
  window.sim = { ctx, a, b, c1, c2 };
  window.audio = EA.createAudio({ seed: 3 });
  window.ga = GA.createGameAudio(audio, { lookup: GA.simLookup(ctx), player: () => a, now: () => ctx.tick / 30 });
  ctx.events.on('*', (e, t) => ga.onSimEvent(e, t));
  const t0 = performance.now();
  await ga.load();
  window.__loadMs = performance.now() - t0;
  window.__ready = true;
</script>`;
await page.route(PAGE, (r) => r.fulfill({ contentType: 'text/html', body: html }));
await page.goto(PAGE);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });

let passed = 0, total = 0;
const check = async (key, name, fn) => {
  if (ONLY && !ONLY.has(key)) return;
  total++;
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.message)); process.exitCode = 1; }
};
const wait = (ms) => page.waitForTimeout(ms);

await check('gesture', 'no sound before a gesture', async () => {
  const r = await page.evaluate(() => {
    ga.setScreen('title');
    ga.ui('ui-click');
    ga.onSimEvent({ unit: sim.a, ability: 'brannoc.q', slot: 0, x: 60, z: 60, target: -1, rank: 1 }, 'cast');
    for (let i = 0; i < 30; i++) SIM.stepSim(sim.ctx);
    return { made: window.__made, state: audio.state, voices: audio.voices, play: audio.play('hit-steel'), info: audio.info() };
  });
  assert.equal(r.made, 0, 'an AudioContext was made before any gesture');
  assert.equal(r.state, 'locked');
  assert.equal(r.voices, 0);
  assert.equal(r.play, null);
  assert.deepEqual(r.info.playing, []);
  // The first click unlocks; the menu song starts.
  await page.click('#b');
  await page.waitForFunction(() => audio.state === 'running');
  await wait(1200);
  const s = await page.evaluate(() => ({ made: window.__made, music: ga.info().song, rms: ga.info().musicRms }));
  assert.equal(s.made, 1);
  assert.equal(s.music, 'menu');
  assert.ok(s.rms > 0.005, 'menu song is silent, rms ' + s.rms);
});

await check('mood', 'music state follows screen, mood and place', async () => {
  const seen = await page.evaluate(() => {
    const out = [];
    ga.setScreen('match');
    ga.setPlace('kilnreach'); ga.setMood('day'); out.push(ga.info().song);
    ga.setMood('dusk'); out.push(ga.info().song);
    ga.setMood('night'); out.push(ga.info().song);
    ga.onSimEvent({ cycle: 1 }, 'dayBreak'); out.push(ga.info().song);
    ga.setPlace('mossvault'); out.push(ga.info().song);
    ga.onSimEvent({ cycle: 1 }, 'nightFall'); out.push(ga.info().song);
    ga.setPlace('cinder-hollow'); out.push(ga.info().song);
    ga.setPlace('kilnreach'); ga.setMood('day'); out.push(ga.info().song);
    return out;
  });
  assert.deepEqual(seen, ['day-ember', 'day-ember', 'night', 'day-ember', 'day-veil', 'night', 'boss', 'day-ember']);
  await wait(2000);
  const r = await page.evaluate(() => ({ playing: ga.info().playing, rms: ga.info().musicRms, bed: ga.info().bedRms }));
  assert.equal(r.playing, 'day-ember', 'the engine plays ' + r.playing);
  assert.ok(r.rms > 0.005, 'day song silent, rms ' + r.rms);
  assert.ok(r.bed > 0.0005, 'kilnreach bed silent, rms ' + r.bed);
});

await check('fight', 'fight layer turns on in a scripted hero fight and off after it', async () => {
  const before = await page.evaluate(() => ({ fight: ga.info().fight, layer: ga.info().layers.fight }));
  assert.equal(before.fight, false);
  assert.notEqual(before.layer, true);
  // Creeps fight first: no fight layer.
  const creeps = await page.evaluate(() => {
    const { ctx, c1, c2 } = sim;
    SIM.queueCommand(ctx, { unit: c1, type: 'attack', target: c2 });
    SIM.queueCommand(ctx, { unit: c2, type: 'attack', target: c1 });
    let hits = 0; const off = ctx.events.on('damaged', () => hits++);
    for (let i = 0; i < 90; i++) { SIM.stepSim(ctx); ga.update(); }
    off();
    return { hits, fight: ga.info().fight };
  });
  assert.ok(creeps.hits > 0, 'creeps never hit');
  assert.equal(creeps.fight, false, 'creep fight turned the fight layer on');
  // The two heroes walk up and trade blows.
  const r = await page.evaluate(() => {
    const { ctx, a, b } = sim;
    SIM.queueCommand(ctx, { unit: a, type: 'attack', target: b });
    SIM.queueCommand(ctx, { unit: b, type: 'attack', target: a });
    let heroHits = 0, onAt = -1;
    const off = ctx.events.on('damaged', (e) => { if ((e.source === a && e.target === b) || (e.source === b && e.target === a)) heroHits++; });
    for (let i = 0; i < 240 && onAt < 0; i++) { SIM.stepSim(ctx); ga.update(); if (ga.info().fight) onAt = ctx.tick; }
    off();
    return { heroHits, onAt, layer: ga.info().layers.fight };
  });
  assert.ok(r.heroHits > 0, 'heroes never hit each other');
  assert.ok(r.onAt > 0, 'fight never turned on');
  assert.equal(r.layer, true, 'music layer fight not on');
  await wait(1500);
  const loud = await page.evaluate(() => ga.info().musicRms);
  // Part the heroes; after the quiet spell the layer turns off.
  const after = await page.evaluate(() => {
    const { ctx, a, b } = sim;
    SIM.queueCommand(ctx, { unit: a, type: 'move', x: 30, z: 60 });
    SIM.queueCommand(ctx, { unit: b, type: 'move', x: 100, z: 60 });
    for (let i = 0; i < 300; i++) { SIM.stepSim(ctx); ga.update(); }
    return { fight: ga.info().fight, layer: ga.info().layers.fight };
  });
  assert.equal(after.fight, false, 'fight still on after the heroes parted');
  assert.equal(after.layer, false);
  await wait(1500);
  const quiet = await page.evaluate(() => ga.info().musicRms);
  console.log(`     music rms with fight ${loud.toFixed(3)}, after ${quiet.toFixed(3)}`);
  assert.ok(loud > quiet * 1.1, `fight layer not heard: ${loud} vs ${quiet}`);
});

await check('combat', 'real tower windup precedes the shot and the player collects one last hit', async () => {
  if (await page.evaluate(() => audio.state !== 'running')) {
    await page.click('#b');
    await page.waitForFunction(() => audio.state === 'running');
  }
  const played = await page.evaluate(async () => {
    const { createRules } = await import('/hollow-crown/game/rules/index.js');
    const level = await (await fetch('/hollow-crown/game/content/map/ardenmere.json')).json();
    const ctx = SIM.createSimContext({ content: C.simContent(), seed: 5, level });
    const rules = createRules(ctx, C);
    rules.setup();
    const me = rules.spawnHero('brannoc', 0);
    // Only a rules-spawned lane creep pays gold.
    rules.setTime(C.ECONOMY.waves.first - 1);
    for (let i = 0; i < 32; i++) { SIM.stepSim(ctx); rules.step(); }
    const w = ctx.world, f = w.f;
    let creep;
    w.each(SIM.MASK.CREEP, (i) => { if (f.team[i] === 1) creep = w.id(i); });
    for (const [id, x] of [[me, 60], [creep, 61.2]]) {
      const i = w.idx(id);
      f.x[i] = f.px[i] = x; f.z[i] = f.pz[i] = 60;
    }
    f.hp[w.idx(creep)] = 1;
    const tower = SIM.spawnUnit(ctx, 'watch', 1, 64, 60);
    SIM.stepSim(ctx);
    const log = [];
    const game = GA.createGameAudio({
      play(id, opts) { if (audio.play(id, opts)) log.push(id); },
    }, { lookup: GA.simLookup(ctx), player: () => me, now: () => ctx.tick / 30 });
    ctx.events.on('*', (e, type) => game.onSimEvent(e, type));
    SIM.queueCommand(ctx, { unit: me, type: 'attack', target: creep });
    SIM.queueCommand(ctx, { unit: tower, type: 'attack', target: me });
    for (let i = 0; i < 65; i++) SIM.stepSim(ctx);
    return log;
  });
  // Other units in the real wave can land ordinary hits in the same interval.
  const cues = ['tower-lock', 'tower-veil', 'hit-strike', 'coin'];
  assert.deepEqual(played.filter((id) => cues.includes(id)).slice(0, 4), cues);
  assert.equal(played.filter((id) => id === 'tower-lock').length, 1);
  assert.equal(played.filter((id) => id === 'coin').length, 1);
});

await check('voices', 'at most 32 voices in a 200-hit burst', async () => {
  const r = await page.evaluate(async () => {
    const { ctx, a, b } = sim;
    let peak = 0, played = 0;
    const ids = ['brannoc.q', 'sela.q', 'oriel.q', 'mirrow.q', 'gorrum.q', 'wren.q'];
    for (let k = 0; k < 5; k++) {
      for (let i = 0; i < 40; i++) {
        ga.onSimEvent({ source: a, target: b, amount: 50, type: i % 3, flags: 1, ability: -1 }, 'damaged');
        ga.onSimEvent({ unit: i % 2 ? a : b, ability: ids[i % 6], slot: 0, x: 60, z: 60, target: -1, rank: 1 }, 'cast');
        ga.onAnimEvent({ id: b, name: 'sfx', data: i % 2 ? 'claw-rend' : 'wing-snap' });
        peak = Math.max(peak, audio.voices);
      }
      played = Math.max(played, audio.voices);
      await new Promise((r) => setTimeout(r, 50));
    }
    return { peak, played };
  });
  console.log(`     peak voices ${r.peak}`);
  assert.ok(r.peak <= 32, 'voices ' + r.peak);
  assert.ok(r.peak >= 8, 'burst made only ' + r.peak + ' voices');
});

await check('hidden', 'hidden page is silent, shown page resumes', async () => {
  const setVis = (v) => page.evaluate((v) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => v === 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, v);
  await setVis('hidden');
  await wait(300);
  const h = await page.evaluate(async () => {
    const t0 = audio.ctx.currentTime;
    await new Promise((r) => setTimeout(r, 400));
    ga.ui('ui-click');
    ga.onSimEvent({ unit: sim.a, ability: 'brannoc.q', slot: 0, x: 60, z: 60, target: -1, rank: 1 }, 'cast');
    return { state: audio.ctx.state, moved: audio.ctx.currentTime - t0, play: audio.play('hit-steel') };
  });
  assert.equal(h.state, 'suspended');
  assert.ok(h.moved < 0.01, 'clock moved ' + h.moved + ' s while hidden');
  assert.equal(h.play, null);
  await setVis('visible');
  await page.waitForFunction(() => audio.ctx.state === 'running', null, { timeout: 5000 });
  await wait(1200);
  const s = await page.evaluate(() => ({ rms: ga.info().musicRms, song: ga.info().playing }));
  assert.ok(s.rms > 0.005, 'music did not come back, rms ' + s.rms);
});

await check('combat', 'combat effects render with audible signal and headroom for pitch and gain variation', async () => {
  const levels = await page.evaluate(async () => {
    const ids = ['hit-steel', 'hit-strike', 'coin', 'tower-lock', 'last-stand', 'crown-fall',
      'streak3', 'streak5', 'streak7', 'rival', 'revenge', 'well-contest'];
    const bank = await EA.bakeAll(Object.fromEntries(ids.map((id) => [id, GA.PATCHES[id]])));
    return ids.map((id) => {
      const data = bank[id].getChannelData(0);
      let peak = 0, sum = 0;
      for (const sample of data) { peak = Math.max(peak, Math.abs(sample)); sum += sample * sample; }
      return { id, peak, rms: Math.sqrt(sum / data.length) };
    });
  });
  for (const { id, peak, rms } of levels) {
    assert.ok(peak < 10 ** (-2 / 20), id + ' has less than 2 dB headroom');
    assert.ok(rms > 0.01, id + ' is silent or invalid');
  }
});

await check('loud', 'loudness: peaks under -1 dBFS, beds 10 to 14 LU under their song', async () => {
  const r = await page.evaluate(() => M.measureAll());
  const lines = [];
  const bad = [];
  for (const s of r.songs) {
    lines.push(`song  ${s.id.padEnd(22)} ${s.lufs.toFixed(1).padStart(6)} LUFS  peak ${s.peakDb.toFixed(1).padStart(5)} dBFS`);
    if (!(s.peakDb < -1)) bad.push(`${s.id} peak ${s.peakDb.toFixed(2)} dBFS`);
    if (!Number.isFinite(s.lufs)) bad.push(`${s.id} silent`);
  }
  for (const b of r.beds) {
    lines.push(`bed   ${b.id.padEnd(22)} ${b.lufs.toFixed(1).padStart(6)} LUFS  peak ${b.peakDb.toFixed(1).padStart(5)} dBFS  ${b.under.toFixed(1)} LU under ${b.ref}`);
    if (!(b.peakDb < -1)) bad.push(`bed ${b.id} peak ${b.peakDb.toFixed(2)} dBFS`);
    if (!(b.under >= 10 && b.under <= 14)) bad.push(`bed ${b.id} ${b.under.toFixed(2)} LU under ${b.ref}`);
  }
  console.log(lines.map((l) => '     ' + l).join('\n'));
  console.log(`     rendered ${r.songs.length} songs and stings and ${r.beds.length} beds in ${r.ms.toFixed(0)} ms`);
  assert.deepEqual(bad, []);
});

await check('bake', 'baking every patch, instrument and grain takes under 1.5 s', async () => {
  const r = await page.evaluate(async () => {
    const n = Object.keys(GA.PATCHES).length;
    const t = performance.now();
    await GA.bakeEverything();
    return { n, ms: performance.now() - t, load: window.__loadMs };
  });
  console.log(`     ${r.n} patches; bake all ${r.ms.toFixed(0)} ms; first load() ${r.load.toFixed(0)} ms`);
  assert.ok(r.ms < 1500, 'bake took ' + r.ms + ' ms');
});

if (!ONLY) {
  total++;
  if (errors.length) { console.log('FAIL no console errors\n     ' + errors.slice(0, 5).join('\n     ')); process.exitCode = 1; }
  else { passed++; console.log('ok   no console errors'); }
}
console.log(`\n${passed}/${total} passed`);
await browser.close();
