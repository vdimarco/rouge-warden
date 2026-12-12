import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('/home/user/rouge-warden/qa/browser/package.json');
const { chromium } = require('playwright');
const SHOTS = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R1/';
const HERO = process.env.HERO || 'sela', SEED = +(process.env.SEED || 3), TAG = process.env.TAG || 'a';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
await page.goto(`http://127.0.0.1:8765/hollow-crown/?test&quality=low&seed=${SEED}`);
await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
await page.evaluate(() => window.__hc.ready);
await page.evaluate(() => window.__hc.render());
if (TAG === 'a') await page.screenshot({ path: SHOTS + 'title-1280.png' });
const st = await page.evaluate((o) => window.__hc.start(o), { side: HERO === 'mirrow' || HERO === 'wren' || HERO === 'gorrum' ? 'veilwood' : 'emberhold', hero: HERO, bot: true, seed: SEED });
console.log('start', JSON.stringify(st));
const marks = [20, 50, 95, 160, 200, 400, 600, 780];
let mi = 0, fightShot = 0, lastKills = 0;
const timeline = [];
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
for (;;) {
  const s = await page.evaluate(() => { window.__hc.step(30); const s = window.__hc.state(); const p = s.heroes.find((h) => h.self); return { screen: s.screen, time: s.time, score: s.score, alive: s.structures.filter((x) => x.alive).map((x) => x.team + x.type).sort().join(','), lost: [0,1].map((t) => s.structures.filter((x) => x.team === t && !x.alive).length), p, heroes: s.heroes.map((h) => [h.hero, h.team, h.level, h.alive, Math.round(h.x), Math.round(h.z), h.gold, h.items.length]), units: s.units.length }; });
  if (s.screen === 'result' || s.time > 1205) { timeline.push(s); break; }
  if (Math.floor(s.time) % 60 === 0) timeline.push({ t: fmt(s.time), score: s.score, lost: s.lost, p: s.p && [s.p.level, s.p.gold, s.p.alive, Math.round(s.p.x), Math.round(s.p.z)], lv: s.heroes.map((h) => h[2]).join(' ') });
  if (mi < marks.length && s.time >= marks[mi]) { await page.evaluate(() => window.__hc.render()); await page.screenshot({ path: SHOTS + `${TAG}-match-${fmt(s.time).replace(':', 'm')}.png` }); mi++; }
  const k = s.score[0] + s.score[1];
  if (k > lastKills && fightShot < 3) { fightShot++; await page.evaluate(() => window.__hc.render()); await page.screenshot({ path: SHOTS + `${TAG}-kill${fightShot}-${fmt(s.time).replace(':', 'm')}.png` }); }
  lastKills = k;
}
await page.evaluate(() => window.__hc.render());
await page.screenshot({ path: SHOTS + `${TAG}-result.png` });
const ev = await page.evaluate(() => { const e = window.__hc.events(0); const c = {}; for (const x of e) c[x.type] = (c[x.type] || 0) + 1; const banners = e.filter((x) => x.type === 'banner').map((x) => (x.text || (x.b && x.b.text) || JSON.stringify(x)).slice(0, 60)); return { c, banners: banners.slice(0, 40) }; });
const fin = await page.evaluate(() => { const s = window.__hc.state(); return { time: s.time, winner: s.winner, score: s.score, result: s.result }; });
console.log(JSON.stringify(timeline.slice(0, 40)));
console.log('final', JSON.stringify(fin));
console.log('events', JSON.stringify(ev));
console.log('errors', errors.length, errors.slice(0, 5));
await b.close();
