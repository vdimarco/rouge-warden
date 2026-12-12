// CR-perf R1: triangles and draws of match-fight at Low with terrain/props/units toggled where debug allows; plus the report().
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto('http://127.0.0.1:8765/hollow-crown/?test&scene=match-fight&quality=low');
await page.waitForFunction(() => window.__hc);
const r = await page.evaluate(async () => { await __hc.ready; __hc.setQuality('low'); __hc.scene('match-fight'); for (let i = 0; i < 10; i++) __hc.step(1);
  const rep = __hc.report(); const s = __hc.stats();
  const lists = (window.__hcApp && 0) || null;
  return { rep, tris: s.tris, draws: s.draws, low: s.low }; });
console.log(JSON.stringify(r));
await page.screenshot({ path: '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R1/perf/match-fight-low-640x360.png' });
await browser.close();
