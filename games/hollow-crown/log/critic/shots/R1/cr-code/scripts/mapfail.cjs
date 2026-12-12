// CR-code R1: the map request fails (404). What does a player see, and what happens on PLAY?
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const msgs = [];
  page.on('console', (m) => msgs.push(m.type() + ': ' + m.text()));
  page.on('pageerror', (e) => msgs.push('pageerror: ' + e.message));
  await page.route('**/ardenmere.json', (r) => r.fulfill({ status: 404, body: 'not found' }));
  await page.goto('http://127.0.0.1:8765/hollow-crown/?test&quality=low&seed=1');
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await page.evaluate(() => window.__hc.ready);
  const fail = await page.evaluate(() => { const el = document.getElementById('fail'); return el && !el.hidden ? el.textContent : null; });
  let startErr = null, st = null;
  try { st = await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', bot: true })); } catch (e) { startErr = e.message.split('\n')[0]; }
  // and by keys, as a player
  for (let k = 0; k < 12; k++) { await page.keyboard.press('Enter'); await page.evaluate(() => window.__hc.step(6)); }
  await page.evaluate(() => window.__hc.step(900)); const screen = await page.evaluate(() => window.__hc.flow().screen);
  await page.evaluate(() => window.__hc.render());
  await page.screenshot({ path: path.resolve(__dirname, '..', 'mapfail-after-enter.png') });
  console.log(JSON.stringify({ failNote: fail, startErr, start: st && Object.keys(st), screenAfterEnter: screen, msgs: msgs.filter((m) => !/GL Driver/.test(m)).slice(-12) }, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
