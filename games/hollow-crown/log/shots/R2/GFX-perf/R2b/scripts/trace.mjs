import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto(`http://127.0.0.1:8765/hollow-crown/?test&scene=match-fight&quality=low`);
await page.waitForFunction(() => window.__hc);
const r = await page.evaluate(async () => { const hc = window.__hc; await hc.ready; hc.setQuality('low'); hc.scene('match-fight');
  const gl = document.getElementById('game').getContext('webgl2'), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (let i = 0; i < 45; i++) { hc.step(1); sync(); }
  const t = [], c = [];
  for (let i = 0; i < 90; i++) { const a = performance.now(); hc.step(1); const b = performance.now(); sync(); t.push(+(performance.now() - a).toFixed(1)); c.push(+(b - a).toFixed(1)); }
  return { t, c }; });
console.log('total', r.t.join(' ')); console.log('cpu  ', r.c.join(' '));
await browser.close();
