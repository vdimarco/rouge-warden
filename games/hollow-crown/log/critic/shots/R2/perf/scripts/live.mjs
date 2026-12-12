// CR-perf R2: live bot match (seed 1, Brannoc, Normal). At each mark: F single-tick frames timed (GPU sync),
// then F frames with debug.passTimes (per-pass wall time, GPU idle to idle). Also shadow cache hit rate.
// SITE_URL=... node live.mjs '{"q":"low","w":640,"h":360,"marks":[60,240,480,720],"frames":150,"shot":"path-prefix"}'
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const c = JSON.parse(process.argv[2] || '{}');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: c.w || 640, height: c.h || 360 }, deviceScaleFactor: c.dpr || 1 });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${SITE}/hollow-crown/?test&quality=${c.q || 'low'}&seed=1`);
await page.waitForFunction(() => window.__hc, null, { timeout: 120000 });
await page.evaluate(async (c) => { const hc = window.__hc; await hc.ready; hc.setQuality(c.q || 'low');
  await hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, bot: true, seed: 1 }); }, c);
const out = [];
for (const mark of c.marks || [60, 240, 480, 720]) {
  const r = await page.evaluate(async ([mark, F, passes]) => {
    const hc = window.__hc, gl = document.getElementById('game').getContext('webgl2'), px = new Uint8Array(4);
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    while (hc.state().time < mark && hc.state().winner === null) hc.step(30);
    for (let i = 0; i < 20; i++) { hc.step(1); sync(); }
    const tm = [], cpu = []; let cached = 0, draws = 0, tris = 0, lights = 0, units = 0;
    for (let i = 0; i < F; i++) { const a = performance.now(); hc.step(1); sync(); tm.push(performance.now() - a); const s = hc.stats(); cpu.push(s.cpuMs); if (s.shadowCached) cached++; draws = Math.max(draws, s.draws); tris = Math.max(tris, s.tris); lights = Math.max(lights, s.lights); units = Math.max(units, s.units); }
    const q = (arr, p) => { const s = arr.slice().sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))].toFixed(2); };
    let pm = null;
    if (passes) { const acc = {}; hc.debug({ passTimes: true });
      for (let i = 0; i < F; i++) { hc.step(1); sync(); const p = hc.stats().passMs || {}; for (const k in p) (acc[k] ||= []).push(p[k]); }
      hc.debug({ passTimes: false }); pm = {}; for (const k in acc) pm[k] = q(acc[k], 0.5); }
    return { t: Math.round(hc.state().time), mood: hc.state().mood, median: q(tm, 0.5), p95: q(tm, 0.95), max: q(tm, 1), cpuMedian: q(cpu, 0.5), cachedShare: +(cached / F).toFixed(2), draws, tris, lights, units, passMs: pm };
  }, [mark, c.frames || 150, c.passes !== false]);
  out.push(r); console.log(JSON.stringify(r));
  if (c.shot) await page.screenshot({ path: `${c.shot}-t${mark}.png` });
}
console.log(JSON.stringify({ cfg: c, errs: errs.slice(0, 5) }));
await browser.close();
