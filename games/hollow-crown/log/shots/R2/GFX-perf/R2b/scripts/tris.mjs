import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const C = JSON.parse(process.argv[2] || '{}');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: C.w || 640, height: C.h || 360 }, deviceScaleFactor: 1 });
await page.goto(`${SITE}/hollow-crown/?test&scene=${C.scene || 'match-fight'}&quality=${C.q || 'low'}`);
await page.waitForFunction(() => window.__hc, null, { timeout: 120000 });
const r = await page.evaluate(async (C) => {
  const hc = window.__hc; await hc.ready; hc.setQuality(C.q || 'low'); hc.scene(C.scene || 'match-fight');
  const out = {};
  for (const [k, f] of [['all', {}], ['noUnits', { drawUnits: false }], ['noTerrain', { drawTerrain: false }], ['noProps', { drawProps: false }]]) {
    hc.debug({ drawUnits: true, drawTerrain: true, drawProps: true, ...f }); hc.step(1); hc.step(1);
    const s = hc.stats(); out[k] = { tris: s.tris, draws: s.draws };
  }
  hc.debug({ drawUnits: true, drawTerrain: true, drawProps: true });
  out.report = hc.report();
  return out;
}, C);
console.log(JSON.stringify(r, null, 1).slice(0, 3000));
await browser.close();
