// Menus by keyboard only: title -> side -> pick -> loading -> match.
import { open, SHOTS } from './common.mjs';
const { b, page, errors } = await open();
const t0 = Date.now();
await page.screenshot({ path: SHOTS + 'k0-title.png' });
const log = [];
const flow = () => page.evaluate(() => { window.__hc.step(1); return window.__hc.flow(); });
log.push(['start', await flow()]);
for (let i = 0; i < 14; i++) {
  const f = await flow();
  if (f.screen === 'match') break;
  const key = f.screen === 'pick' && i % 3 === 0 ? 'ArrowRight' : 'Enter';
  await page.keyboard.press(key);
  for (let k = 0; k < 3; k++) await flow();
  const g = await flow();
  log.push([key, g.screen, JSON.stringify(g.params).slice(0, 120)]);
  await page.screenshot({ path: SHOTS + `k${i + 1}-${g.screen}.png` });
}
for (let i = 0; i < 40; i++) { const f = await flow(); if (f.screen === 'match') break; }
const s = await page.evaluate(() => { const s = window.__hc.state(); return { screen: s.screen, time: s.time, player: s.player, picks: s.picks }; });
console.log(JSON.stringify(log, null, 0));
console.log('state', JSON.stringify(s));
console.log('secs', (Date.now() - t0) / 1000, 'errors', errors.length, errors.slice(0, 5));
await b.close();
