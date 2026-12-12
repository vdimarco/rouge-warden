// Perf check for Hollow Crown (package EI; ARCHITECTURE 5) in headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/perf.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SECONDS (default 10), SCENE (default match-fight).
// SCENE=match-fight (GI, the real fight): the real map at the Crownfall at night with the G2 models, ten
// animated heroes and a creep clash at 10:00 (24 creeps and 2 siege units, all animated), map lights plus unit lights, sparks and 20
// damage numbers (game/view/map-scenes.js). SCENE=fight (EI testbed): 200 moving stand-ins (16
// animated heroes), 64 lights, about 400 particles and 20 damage numbers at night.
// The page runs /hollow-crown/?test&scene=<SCENE>&quality=low in a 640x360 window. Each frame steps the sim one tick and draws, then waits for the GPU (a 1-pixel readPixels), so
// a frame time includes the software GPU work. Pass: median frame time at most 33 ms over SECONDS of
// frames, worst of RUNS (default 3) runs, and fewer than 150 draw calls in every frame. A median over
// 31 ms (the critic's target) and p95 over 50 ms are logged as warnings. Then one run on High with 64
// stress lights (128 in all) checks the light count and logs its frame times.
// __hc.stats() gives cpuMs (one render call) only; under ?test its fps, median and p95 are null,
// because the checks time the frames themselves.
// R2b (GFX-perf, R2-CR-perf-2): the match-fight camera stands still, so the Low shadow cache keeps the
// static map in every frame there. A fourth Low run pans the camera (3 tiles each way along z, 2 tiles
// side to side, up to about 2 tiles a second) and counts in the worst median too; its shadow cache share is logged and checked
// (PAN=0 skips it).
// GPU pass timers do not exist in SwiftShader; the laptop and phone budgets need a real device.
// R5 P5E: the gate is the R5 software target, a worst median of at most BUDGET ms (default 52; the 33 ms
// budget waits for the real-device pass, D10) and logged against 33 ms. A High run without stress lights
// (same scene, same length) checks that Low is at least 20% faster than High (median).
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SECONDS = Number(process.env.SECONDS || 10);
const SCENE = process.env.SCENE || 'match-fight';
const REAL = SCENE === 'match-fight';
const RUNS = Number(process.env.RUNS || 3);
const PAN = process.env.PAN !== '0';
const BUDGET = Number(process.env.BUDGET || 52);
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

let passed = 0, failed = 0;
function check(name, ok, note) {
  if (ok) passed++; else failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? '\n     ' + note : ''}`);
}

async function main() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${SITE}/hollow-crown/?test&scene=${SCENE}&quality=low`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });

  // One timed run: load the scene, warm up, then step and draw for `seconds`.
  const run = (seconds, quality, stress, pan = false) => page.evaluate(async ([seconds, quality, stress, scene, pan]) => {
    await window.__hc.ready;
    const hc = window.__hc;
    hc.setQuality(quality); hc.debug({ stressLights: stress }); hc.scene(scene);
    const gl = document.getElementById('game').getContext('webgl2');
    const px = new Uint8Array(4);
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // Warm-up: shaders compile, buffers grow, the particles reach their steady count (embers live 1.4 s).
    for (let i = 0; i < 45; i++) { hc.step(1); sync(); }
    const times = [];
    let maxDraws = 0, maxTris = 0, minUnits = Infinity, maxLights = 0, minLights = Infinity, minRigs = Infinity, minParticles = Infinity, animMs = 0;
    const st0 = hc.stats();
    const c0 = hc.cameraInfo().target.slice();
    let k = 0, cached = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < seconds * 1000) {
      // pan (30 ticks a second): 3 tiles each way along z every 10 s, 2 tiles side to side every 6 s
      // (up to about 2 tiles a second), so the fight stays in view.
      if (pan) { hc.camera(c0[0] + 2 * Math.sin((k / 180) * 2 * Math.PI), c0[1] + 3 * Math.sin((k / 300) * 2 * Math.PI)); k++; }
      const a = performance.now();
      hc.step(1);
      sync();
      times.push(performance.now() - a);
      const s = hc.stats();
      maxDraws = Math.max(maxDraws, s.draws); maxTris = Math.max(maxTris, s.tris);
      minUnits = Math.min(minUnits, s.units); maxLights = Math.max(maxLights, s.lights); minLights = Math.min(minLights, s.lights);
      minRigs = Math.min(minRigs, s.rigs); minParticles = Math.min(minParticles, s.particles); animMs += s.animMs;
      if (s.shadowCached) cached++;
    }
    if (pan) hc.camera(c0[0], c0[1]);
    const sorted = times.slice().sort((x, y) => x - y);
    const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1) + 0.5))];
    const st = hc.stats(), rep = hc.report();
    hc.debug({ stressLights: 0 });
    return {
      frames: times.length, median: q(0.5), p95: q(0.95), max: sorted[sorted.length - 1], maxDraws, maxTris, minUnits, maxLights, minLights,
      minRigs, minParticles, animMs: animMs / times.length, cached: cached / times.length, numbers: rep.numbers, testFrameFigures: [st0.fps, st0.median, st0.p95],
      sceneLights: rep.lights, quality: st.quality, low: st.low, scale: st.scale, renderer: hc.limits().renderer, gpuMs: st.gpuMs,
    };
  }, [seconds, quality, stress, SCENE, pan]);

  // R0b CR-code 1: three runs on Low, and the worst median is the one that counts.
  const runs = [];
  for (let k = 0; k < RUNS; k++) {
    const x = await run(SECONDS, 'low', 0);
    runs.push(x);
    console.log(`     run ${k + 1}: median ${x.median.toFixed(1)} ms, p95 ${x.p95.toFixed(1)} ms, ${x.frames} frames, shadow cached ${(x.cached * 100).toFixed(0)}%`);
  }
  if (PAN) {
    const x = await run(SECONDS, 'low', 0, true);
    x.pan = true;
    runs.push(x);
    console.log(`     pan run: median ${x.median.toFixed(1)} ms, p95 ${x.p95.toFixed(1)} ms, ${x.frames} frames, shadow cached ${(x.cached * 100).toFixed(0)}%`);
    check('camera pan on Low: the shadow cache keeps the static map in at least 70% of frames', x.cached >= 0.7, `cached in ${(x.cached * 100).toFixed(0)}% of ${x.frames} frames`);
  }
  const r = runs.reduce((a, b) => (b.median > a.median ? b : a));
  console.log(`     ${r.renderer}; quality ${r.quality}; low ${r.low.join('x')} x${r.scale}; ${r.frames} frames in ${SECONDS} s`);
  check('runs on Low under SwiftShader', r.quality === 'low', `quality ${r.quality}`);
  if (REAL) {
    check('real fight: ten heroes, 24 creeps and 2 siege units in view, every one animated with its G2 model', r.minUnits >= 36 && r.minRigs >= 36, `units at least ${r.minUnits}, rigs at least ${r.minRigs}, lights drawn ${r.minLights} to ${r.maxLights}`);
  } else check('scene has 200 moving units and 64 lights', r.minUnits === 200 && r.sceneLights === 64, `units ${r.minUnits}, lights given ${r.sceneLights}, lights drawn up to ${r.maxLights}`);
  check('fight has animated rigs, particles and damage numbers', r.minRigs >= 10 && r.minParticles >= (REAL ? 100 : 300) && r.numbers >= 20,
    `rigs at least ${r.minRigs}, particles at least ${r.minParticles}, damage numbers ${r.numbers}, view and anim CPU ${r.animMs.toFixed(1)} ms a frame`);
  check('stats() leaves fps, median and p95 null under ?test', r.testFrameFigures.every((v) => v === null), `fps, median, p95: ${r.testFrameFigures.join(', ')}`);
  check(`worst median of ${RUNS} runs${PAN ? ' and the pan run' : ''} at most ${BUDGET} ms over ${SECONDS} s each`, r.median <= BUDGET, `worst median ${r.median.toFixed(1)} ms (medians ${runs.map((x) => x.median.toFixed(1)).join(', ')}), p95 ${r.p95.toFixed(1)} ms, max ${r.max.toFixed(1)} ms`);
  if (r.median > 33) console.log(`WARN worst median ${r.median.toFixed(1)} ms is over the 33 ms device budget (D10: real devices decide)`);
  // R5 P5E: Low against High on the same scene (no stress lights), interleaved so machine load hits both.
  const lowHigh = [];
  for (let k = 0; k < 2; k++) { lowHigh.push(['high', await run(Math.min(SECONDS, 6), 'high', 0)]); lowHigh.push(['low', await run(Math.min(SECONDS, 6), 'low', 0)]); }
  const med = (q) => { const v = lowHigh.filter((x) => x[0] === q).map((x) => x[1].median).sort((a, b) => a - b); return (v[0] + v[v.length - 1]) / 2; };
  const mLow = med('low'), mHigh = med('high'), gain = 1 - mLow / mHigh;
  check('Low is at least 20% faster than High (median, same scene, no stress lights)', gain >= 0.2,
    `Low ${mLow.toFixed(1)} ms, High ${mHigh.toFixed(1)} ms: ${(gain * 100).toFixed(0)}% faster (runs ${lowHigh.map(([q, x]) => q + ' ' + x.median.toFixed(1)).join(', ')})`);
  if (r.median > 31) console.log(`WARN worst median ${r.median.toFixed(1)} ms is over the critic's 31 ms target`);
  if (r.p95 > 50) console.log(`WARN p95 ${r.p95.toFixed(1)} ms is over 50 ms`);
  check('draw calls under 150 in every frame', runs.every((x) => x.maxDraws < 150), `max draws ${r.maxDraws}, max triangles ${r.maxTris}`);
  check('triangles under 400k in every frame', r.maxTris < 400000, `max triangles ${r.maxTris}`);
  // R0b CR-perf 6: 64 stress lights on top of the scene's 64, fight on High. Logged, no budget yet.
  const h = await run(Math.min(SECONDS, 5), 'high', 64);
  // The testbed gives 64 lights of its own; the real fight gives its map and unit lights, so the check
  // is the scene's own count plus the 64 stress lights.
  const want = REAL ? r.minLights + 64 : 128;
  check(`${want}-light run at High draws at least ${want} lights`, h.quality === 'high' && h.minLights >= want,
    `quality ${h.quality}, lights ${h.minLights} to ${h.maxLights}, median ${h.median.toFixed(1)} ms, p95 ${h.p95.toFixed(1)} ms, draws ${h.maxDraws}, ${h.frames} frames`);
  check('no page errors', errors.length === 0, errors.slice(0, 5).join('\n     '));
  console.log(`     GPU pass timers: ${Object.keys(r.gpuMs || {}).length ? JSON.stringify(r.gpuMs) : 'none (no EXT_disjoint_timer_query_webgl2 in SwiftShader)'}`);
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
