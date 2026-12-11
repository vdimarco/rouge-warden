// CR-perf R2: does the view cull or the shadow cache change the picture? Live match (seed 1) at Low and High,
// a still frame drawn with each debug variant; count low-res px that differ from the plain draw.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [q, w, h] of [['low', 640, 360], ['high', 1280, 720]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto(`http://127.0.0.1:8765/hollow-crown/?test&quality=${q}&seed=1`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 120000 });
  const r = await page.evaluate(async (q) => {
    const hc = window.__hc; await hc.ready; hc.setQuality(q);
    await hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, bot: true, seed: 1 });
    const out = [];
    for (const T of [240, 480, 600, 720]) {
      while (hc.state().time < T) hc.step(30);
      const grab = (dbg) => { hc.debug({ viewCull: true, shadowCache: true, ...dbg }); hc.render(); hc.render(); const p = hc.readLowRes(); return p.data || p.pixels || p; };
      const base = grab({ viewCull: false, shadowCache: false });
      const n = base.length / 4;
      const diff = (a) => { let d = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== base[i] || a[i + 1] !== base[i + 1] || a[i + 2] !== base[i + 2]) d++; return d; };
      const c1 = diff(grab({ viewCull: false, shadowCache: false })), a = diff(grab({ shadowCache: false })), b = diff(grab({ viewCull: false })), c = diff(grab({})), c2 = diff(grab({ viewCull: false, shadowCache: false }));
      out.push({ t: T, px: n, controlBefore: c1, cullOnly: a, cacheOnly: b, both: c, controlAfter: c2 });
    }
    hc.debug({ viewCull: true, shadowCache: true });
    return out;
  }, q);
  console.log(q, JSON.stringify(r));
  await page.close();
}
await browser.close();
