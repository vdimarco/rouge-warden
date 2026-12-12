// CR-perf R2: the perf.e2e loop (match-fight, Low, 640x360, one tick a frame with a GPU sync) with debug
// variants interleaved in one page: node perfab.mjs '[{},{"shadowCache":false},{"viewCull":false}]' rounds seconds
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const variants = JSON.parse(process.argv[2] || '[{}]'), rounds = +(process.argv[3] || 3), secs = +(process.argv[4] || 8);
const scene = process.env.SCENE || 'match-fight', q = process.env.Q || 'low';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 640), height: +(process.env.H || 360) } });
await page.goto(`${SITE}/hollow-crown/?test&scene=${scene}&quality=${q}`);
await page.waitForFunction(() => window.__hc, null, { timeout: 120000 });
const res = variants.map(() => []);
for (let r = 0; r < rounds; r++) for (let v = 0; v < variants.length; v++) {
  const m = await page.evaluate(async ([dbg, secs, scene, q]) => {
    const hc = window.__hc; await hc.ready; hc.setQuality(q);
    hc.debug({ viewCull: true, shadowCache: true, ...dbg }); hc.scene(scene);
    const gl = document.getElementById('game').getContext('webgl2'), px = new Uint8Array(4);
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let i = 0; i < 45; i++) { hc.step(1); sync(); }
    const t = [], t0 = performance.now(); let tris = 0;
    while (performance.now() - t0 < secs * 1000) { const a = performance.now(); hc.step(1); sync(); t.push(performance.now() - a); tris = Math.max(tris, hc.stats().tris); }
    t.sort((a, b) => a - b); return { median: +t[t.length >> 1].toFixed(1), p95: +t[Math.floor(t.length * 0.95)].toFixed(1), n: t.length, tris };
  }, [variants[v], secs, scene, q]);
  res[v].push(m); console.log(JSON.stringify({ round: r, variant: variants[v], ...m }));
}
for (let v = 0; v < variants.length; v++) { const md = res[v].map((x) => x.median).sort((a, b) => a - b); console.log('SUMMARY', JSON.stringify(variants[v]), 'medians', md.join(', '), 'mid', md[md.length >> 1]); }
await browser.close();
