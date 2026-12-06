import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/home/user/rouge-warden/qa/browser/package.json');
const { chromium } = require('playwright');
const RAW = '/tmp/claude-0/s/880271028283/scratchpad/rawb';
const OUT = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0b';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage();
await page.goto('http://127.0.0.1:8765/hollow-crown/?test');
await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
await page.evaluate(async () => { await window.__hc.ready; });
const save = async (n) => { const b = await page.evaluate(() => { const r = window.__hc.readLowRes(); return { w: r.w, h: r.h, d: r.data }; }); fs.writeFileSync(`${RAW}/${n}.json`, JSON.stringify({ w: b.w, h: b.h })); fs.writeFileSync(`${RAW}/${n}.bin`, Buffer.from(Uint8Array.from(b.d))); };
for (const [lab, sc, mood] of [['day', 'day', null], ['night', 'lane-dusk', 'night']]) {
  await page.evaluate(({ sc, mood }) => { const hc = window.__hc; hc.debug({ shadows: true, lights: true, palette: true, glow: true, outlines: true }); hc.scene(sc); hc.setQuality('high'); if (mood) hc.setMood(mood); hc.step(45); }, { sc, mood });
  await save(lab + '-sh');
  await page.evaluate(() => { window.__hc.debug({ shadows: false }); window.__hc.render(); });
  await save(lab + '-nosh');
  await page.evaluate(() => { window.__hc.debug({ shadows: true }); });
}
// default quality (what a SwiftShader player sees)
const q = await page.evaluate(() => { const hc = window.__hc; hc.scene('lane-dusk'); const q = hc.report().quality; hc.step(45); return q; });
await page.screenshot({ path: `${OUT}/lane-dusk-default-${q}-1280x720.png` });
console.log('default quality', q);
await browser.close();
