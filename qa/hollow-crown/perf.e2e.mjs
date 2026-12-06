// Perf check for Hollow Crown (package EI; ARCHITECTURE 5) in headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/perf.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SECONDS (default 10), SCENE (default fight).
// The page runs /hollow-crown/?test&scene=fight&quality=low in a 640x360 window: 200 moving units
// (16 animated heroes with skinned bone rows), 64 lights, about 400 particles and 20 damage numbers at
// night. Each frame steps the sim one tick and draws, then waits for the GPU (a 1-pixel readPixels), so
// a frame time includes the software GPU work. Pass: median frame time at most 33 ms over SECONDS of
// frames, and fewer than 150 draw calls in every frame. p95 over 50 ms is logged as a warning.
// __hc.stats() gives cpuMs (one render call) only; under ?test its fps, median and p95 are null,
// because the checks time the frames themselves.
// GPU pass timers do not exist in SwiftShader; the laptop and phone budgets need a real device.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SECONDS = Number(process.env.SECONDS || 10);
const SCENE = process.env.SCENE || 'fight';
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

  const r = await page.evaluate(async (seconds) => {
    await window.__hc.ready;
    const hc = window.__hc;
    const gl = document.getElementById('game').getContext('webgl2');
    const px = new Uint8Array(4);
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // Warm-up: shaders compile, buffers grow, the particles reach their steady count (embers live 1.4 s).
    for (let i = 0; i < 45; i++) { hc.step(1); sync(); }
    const times = [];
    let maxDraws = 0, maxTris = 0, minUnits = Infinity, maxLights = 0, minRigs = Infinity, minParticles = Infinity, animMs = 0;
    const st0 = hc.stats();
    const t0 = performance.now();
    while (performance.now() - t0 < seconds * 1000) {
      const a = performance.now();
      hc.step(1);
      sync();
      times.push(performance.now() - a);
      const s = hc.stats();
      maxDraws = Math.max(maxDraws, s.draws); maxTris = Math.max(maxTris, s.tris);
      minUnits = Math.min(minUnits, s.units); maxLights = Math.max(maxLights, s.lights);
      minRigs = Math.min(minRigs, s.rigs); minParticles = Math.min(minParticles, s.particles); animMs += s.animMs;
    }
    const sorted = times.slice().sort((x, y) => x - y);
    const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1) + 0.5))];
    const st = hc.stats(), rep = hc.report();
    return {
      frames: times.length, median: q(0.5), p95: q(0.95), max: sorted[sorted.length - 1], maxDraws, maxTris, minUnits, maxLights,
      minRigs, minParticles, animMs: animMs / times.length, numbers: rep.numbers, testFrameFigures: [st0.fps, st0.median, st0.p95],
      sceneLights: rep.lights, quality: st.quality, low: st.low, scale: st.scale, renderer: hc.limits().renderer, gpuMs: st.gpuMs,
    };
  }, SECONDS);

  console.log(`     ${r.renderer}; quality ${r.quality}; low ${r.low.join('x')} x${r.scale}; ${r.frames} frames in ${SECONDS} s`);
  check('runs on Low under SwiftShader', r.quality === 'low', `quality ${r.quality}`);
  check('scene has 200 moving units and 64 lights', r.minUnits === 200 && r.sceneLights === 64, `units ${r.minUnits}, lights given ${r.sceneLights}, lights drawn up to ${r.maxLights}`);
  check('fight has animated rigs, particles and damage numbers', r.minRigs >= 10 && r.minParticles >= 300 && r.numbers >= 20,
    `rigs at least ${r.minRigs}, particles at least ${r.minParticles}, damage numbers ${r.numbers}, view and anim CPU ${r.animMs.toFixed(1)} ms a frame`);
  check('stats() leaves fps, median and p95 null under ?test', r.testFrameFigures.every((v) => v === null), `fps, median, p95: ${r.testFrameFigures.join(', ')}`);
  check(`median frame time at most 33 ms over ${SECONDS} s`, r.median <= 33, `median ${r.median.toFixed(1)} ms, p95 ${r.p95.toFixed(1)} ms, max ${r.max.toFixed(1)} ms`);
  if (r.p95 > 50) console.log(`WARN p95 ${r.p95.toFixed(1)} ms is over 50 ms`);
  check('draw calls under 150 in every frame', r.maxDraws < 150, `max draws ${r.maxDraws}, max triangles ${r.maxTris}`);
  check('triangles under 400k in every frame', r.maxTris < 400000, `max triangles ${r.maxTris}`);
  check('no page errors', errors.length === 0, errors.slice(0, 5).join('\n     '));
  console.log(`     GPU pass timers: ${Object.keys(r.gpuMs || {}).length ? JSON.stringify(r.gpuMs) : 'none (no EXT_disjoint_timer_query_webgl2 in SwiftShader)'}`);
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
