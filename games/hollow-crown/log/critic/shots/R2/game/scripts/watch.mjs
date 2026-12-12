// Live bot match (player hero on a bot) to the end screen: shots at tower falls, boss fight, banners, result.
import { open, SHOTS, fmt } from './common.mjs';
const SEED = +(process.env.SEED || 3), HERO = process.env.HERO || 'sela';
const { b, page, errors } = await open(1280, 720, 'low', SEED);
const T0 = Date.now();
await page.evaluate((o) => window.__hc.start(o), { side: 'emberhold', hero: HERO, bot: true, seed: SEED });
const shots = [], tl = [];
const shoot = async (n) => { await page.evaluate(() => window.__hc.render()); await page.screenshot({ path: SHOTS + n }); shots.push(n); };
let lastAlive = '', towers = 0, bossShot = 0, bannerShot = 0, lastEv = 0, kills = 0;
const marks = [45, 150, 300, 540, 780, 960];
for (let it = 0; it < 3000; it++) {
  const s = await page.evaluate(() => {
    window.__hc.step(30); const s = window.__hc.state();
    const boss = s.units.filter((u) => u.kind && String(u.model || '').includes('cindermaw'));
    return { screen: s.screen, t: s.time, score: s.score, dead: s.structures.filter((x) => !x.alive).map((x) => x.team + x.type), me: s.heroes.find((h) => h.self), lv: s.heroes.map((h) => h.level), boss: boss.map((u) => Math.round(u.hp)), result: s.result, winner: s.winner, tick: s.tick };
  });
  if (s.screen === 'result' || s.t > 1210) { tl.push({ end: fmt(s.t), screen: s.screen, winner: s.winner, result: s.result }); break; }
  const ev = await page.evaluate((since) => window.__hc.events(since).filter((e) => e.type !== 'command' && e.type !== 'attack' && e.type !== 'hit').map((e) => ({ tick: e.tick, type: e.type, text: e.text || (e.banner && (e.banner.text || e.banner.id)) || e.id || e.kind || '' })), lastEv);
  lastEv = s.tick + 1;
  for (const e of ev) if (/banner/i.test(e.type)) { tl.push({ t: fmt(s.t), banner: String(e.text).slice(0, 40) }); if (bannerShot < 6) { bannerShot++; await shoot(`w-banner${bannerShot}-${fmt(s.t).replace(':', 'm')}.png`); } }
  if (s.dead.length > towers) { tl.push({ t: fmt(s.t), fell: s.dead.slice(towers) }); if (towers < 2) await shoot(`w-structure${s.dead.length}-${fmt(s.t).replace(':', 'm')}.png`); towers = s.dead.length; }
  if (marks.length && s.t >= marks[0]) { marks.shift(); await shoot(`w-${fmt(s.t).replace(':', 'm')}.png`); }
  const k = s.score[0] + s.score[1]; if (k > kills && kills === 0) await shoot(`w-firstblood-${fmt(s.t).replace(':', 'm')}.png`); kills = k;
  if (Math.floor(s.t) % 60 === 0) tl.push({ t: fmt(s.t), score: s.score, lost: s.dead.length, lv: s.lv.join(' '), me: s.me && [s.me.level, s.me.alive, s.me.gold, s.me.kills, s.me.deaths] });
}
await shoot('w-result.png');
const fin = await page.evaluate(() => { const s = window.__hc.state(); return { t: s.time, winner: s.winner, score: s.score, result: s.result }; });
const ui = await page.evaluate(() => window.__hc.ui().map((w) => w.text || w.label || '').filter(Boolean).slice(0, 80));
const cnt = await page.evaluate(() => { const c = {}; for (const x of window.__hc.events(0)) c[x.type] = (c[x.type] || 0) + 1; return c; });
console.log('timeline', JSON.stringify(tl));
console.log('final', JSON.stringify(fin));
console.log('resultUi', JSON.stringify(ui));
console.log('events', JSON.stringify(cnt));
console.log('shots', shots.join(' '));
console.log('secs', (Date.now() - T0) / 1000, 'errors', errors.length, JSON.stringify(errors.slice(0, 5)));
await b.close();
