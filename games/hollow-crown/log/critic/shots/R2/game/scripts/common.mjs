import { createRequire } from 'node:module';
const require = createRequire('/opt/node22/lib/node_modules/');
export const { chromium } = require('/opt/node22/lib/node_modules/playwright');
export const SHOTS = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R2/game/';
export const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export async function open(w = 1280, h = 720, q = 'low', seed = 3, extra = {}) {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await b.newPage({ viewport: { width: w, height: h }, ...extra });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  await page.goto(`http://127.0.0.1:8765/hollow-crown/?test&quality=${q}&seed=${seed}`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 90000 });
  await page.evaluate(() => window.__hc.ready);
  await page.evaluate(() => window.__hc.render());
  return { b, page, errors };
}
