// Bot player. Plays the game in ?test mode through window.__hl and prints a report.
//   NODE_PATH=qa/browser/node_modules node games/hairline/tools/bot/bot.mjs [--seeds 20] [--url http://127.0.0.1:8765/hairline/?test]
//        [--max-ticks 72000] [--chunk 6] [--json out.json] [--start side:b1_r01] [--total-rooms 30]
// Needs the game server (python3 -m http.server 8765 --directory public). SITE_URL sets the origin.
// Exit code: 0 done, 2 the page or window.__hl is missing.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { runBot, formatReport } from './run.js';

const require = createRequire(new URL('../../../../qa/browser/', import.meta.url));
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const url = opt('url', `${SITE}/hairline/?test`);
const seeds = Number(opt('seeds', 20));
const { chromium } = require('playwright');
const exe = process.env.CHROME || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  const resp = await page.goto(url).catch((e) => ({ status: () => 0, err: e }));
  if (!resp || resp.status() >= 400 || resp.status() === 0) { console.error(`cannot open ${url}`); process.exit(2); }
  const has = await page.evaluate(() => typeof window.__hl === 'object' && window.__hl !== null).catch(() => false);
  if (!has) { console.error('window.__hl is missing: open the game with ?test'); process.exit(2); }
  await page.evaluate(() => window.__hl.ready);
  // Adapter: the same calls as __hl, over Playwright. Only plain data crosses.
  const hl = {
    setSeed: (n) => page.evaluate((v) => window.__hl.setSeed(v), n),
    step: (n, inp) => page.evaluate(([c, i]) => window.__hl.step(c, i), [n, inp]),
    state: () => page.evaluate(() => JSON.parse(JSON.stringify(window.__hl.state()))),
    goto: (v, r, sp) => page.evaluate(([a, b, c]) => window.__hl.goto(a, b, c), [v, r, sp]),
  };
  const start = opt('start') ? { view: opt('start').split(':')[0], room: opt('start').split(':')[1] } : undefined;
  const rep = await runBot({ hl, seeds, maxTicks: Number(opt('max-ticks', 72000)), chunk: Number(opt('chunk', 6)), start, totalRooms: opt('total-rooms') ? Number(opt('total-rooms')) : undefined });
  console.log(formatReport(rep));
  if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(rep, null, 2));
} finally {
  await browser.close();
}
