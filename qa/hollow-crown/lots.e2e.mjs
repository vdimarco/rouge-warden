// Drawn Lots in the browser (R6 P6E). SITE_URL=http://127.0.0.1:<port> node qa/hollow-crown/lots.e2e.mjs
// (Playwright from /opt/node22/lib/node_modules). SHOTS=<dir> keeps the pictures (default log/shots/p6e).
// At 1280x720 (mouse), 390x844 and 844x390 (touch):
//   1 the title has a "Drawn Lots" row and a click or tap on it opens the lots screen
//   2 the lots screen's controls are inside the screen, do not overlap, and are at least 44 css px tall on touch
//   3 REDRAW changes the player's hero once (then reads DRAWN and does nothing)
//   4 START plays the drawn lineup: the match has the lot's picks, side and hero, mode 'lots'
//   5 the match runs 20 s of game time with no page error
//   6 (1280x720) after the result, Play again opens a fresh draw on the lots screen
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || new URL('../../games/hollow-crown/log/shots/p6e/', import.meta.url).pathname;
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${info ? ': ' + info : ''}`); };
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const SIZES = (process.env.SIZES || '1280x720,390x844,844x390').split(',').map((s) => { const [w, h] = s.split('x').map(Number); return { w, h, t: !(w === 1280 && h === 720) }; });
for (const S of SIZES) {
  const tag = `${S.w}x${S.h}`;
  const ctx = await b.newContext({ viewport: { width: S.w, height: S.h }, hasTouch: S.t, isMobile: S.t, deviceScaleFactor: S.t ? 2 : 1 });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(SITE + '/hollow-crown/?test&seed=5&quality=low');
  await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__hc.ready);
  const press = async (id) => {
    await page.evaluate(() => window.__hc.render());
    const w = (await page.evaluate(() => window.__hc.ui())).find((x) => x.id === id);
    if (!w) return false;
    const x = w.css.x + w.css.w / 2, y = w.css.y + w.css.h / 2;
    if (S.t) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    for (let k = 0; k < 3; k++) await page.evaluate(() => window.__hc.render());
    return true;
  };
  const flow = () => page.evaluate(() => window.__hc.flow());
  await page.evaluate(() => window.__hc.title());
  await page.evaluate(() => window.__hc.render());
  // unlock the title (first key or tap) so the menu takes the press
  if (S.t) await page.touchscreen.tap(5, 5); else await page.mouse.click(5, 5);
  await page.evaluate(() => window.__hc.render());
  const rows = (await page.evaluate(() => window.__hc.ui())).filter((x) => /^title:menu:\d+$/.test(x.id || ''));
  const row = rows.find((x) => /LOTS/.test(x.label || x.text || '')) || rows.find((x) => x.id === 'title:menu:5');
  await page.screenshot({ path: `${SHOTS}/title-${tag}.png` });
  const inView = (r) => r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= S.w + 0.5 && r.y + r.h <= S.h + 0.5;
  ok(`${tag} title has the Drawn Lots row inside the screen`, !!row && inView(row.css), row ? JSON.stringify(row.css) : `rows ${rows.map((r) => r.id).join(' ')}`);
  {
    // meta.e2e's title rule for all six rows: inside the safe area, none over the title words, touch size
    const L = await page.evaluate(() => window.__hc.layout()), all = await page.evaluate(() => window.__hc.ui());
    const six = all.filter((x) => /^title:menu:\d$/.test(x.id || '')), words = all.filter((x) => x.id === 'title:word1' || x.id === 'title:word2');
    const inSafe = (r) => r.x >= L.safe.x && r.y >= L.safe.y && r.x + r.w <= L.safe.x + L.safe.w && r.y + r.h <= L.safe.y + L.safe.h;
    const over = six.filter((r) => words.some((t) => r.y < t.y + t.h && r.y + r.h > t.y && r.x < t.x + t.w && r.x + r.w > t.x));
    const small = six.filter((r) => Math.min(r.css.w, r.css.h) < (S.t ? 44 : 22));
    ok(`${tag} all ${six.length} title rows inside the safe area, none over the title words`, six.length === 6 && six.every(inSafe) && !over.length && !small.length, `over [${over.map((r) => r.id)}] small [${small.map((r) => r.id)}]`);
  }
  await press(row ? row.id : 'title:menu:5');
  let f = await flow();
  ok(`${tag} the row opens the lots screen`, f.screen === 'lots', f.screen);
  const lot0 = f.params.lot;
  await page.screenshot({ path: `${SHOTS}/lots-${tag}.png` });
  // controls: inside, no overlap, touch height
  const w = (await page.evaluate(() => window.__hc.ui())).filter((x) => /^lots:/.test(x.id || '') && /^(lots:(back|diff|size|redraw|start))/.test(x.id));
  const outside = w.filter((x) => !inView(x.css)).map((x) => x.id);
  const over = [];
  for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) {
    const a = w[i].css, c = w[j].css, ox = Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x), oy = Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y);
    if (ox > 0.5 && oy > 0.5) over.push(`${w[i].id}/${w[j].id}`);
  }
  const short = S.t ? w.filter((x) => Math.min(x.css.w, x.css.h) < 43.5).map((x) => `${x.id} ${x.css.w.toFixed(0)}x${x.css.h.toFixed(0)}`) : [];
  ok(`${tag} ${w.length} controls inside the screen, no overlap${S.t ? ', at least 44 css px' : ''}`, w.length >= 7 && !outside.length && !over.length && !short.length, `outside [${outside}] overlap [${over}] short [${short}]`);
  // lineup text inside the screen too
  const labels = (await page.evaluate(() => window.__hc.ui())).filter((x) => /^lots:(hero|name|team|head|line|heading)/.test(x.id || ''));
  const lout = labels.filter((x) => !inView(x.css)).map((x) => x.id);
  ok(`${tag} hero, lineups and rule inside the screen`, labels.length >= 8 && !lout.length, `${labels.length} labels, outside [${lout}]`);
  // redraw once
  await press('lots:redraw');
  f = await flow();
  const lot1 = f.params.lot;
  await press('lots:redraw');
  const lot2 = (await flow()).params.lot;
  ok(`${tag} REDRAW trades the hero once`, lot1.hero !== lot0.hero && lot1.redraws === 0 && lot2.hero === lot1.hero && !lot0.picks.flat().includes(lot1.hero), `${lot0.hero} -> ${lot1.hero} -> ${lot2.hero}`);
  await page.screenshot({ path: `${SHOTS}/lots-redrawn-${tag}.png` });
  // start
  await press('lots:start');
  let st = null;
  for (let k = 0; k < 80; k++) {
    await page.evaluate(() => { window.__hc.step(10); });
    st = await page.evaluate(() => { const a = window.__hcApp; const m = a.st.match; return { screen: a.flow.screen, picks: m ? m.picks : null, hero: m ? m.player.heroId : null, team: m ? m.player.team : null, mode: a.st.matchParams ? a.st.matchParams.mode : null, time: m ? m.time() : 0 }; });
    if (st.screen === 'match' && st.time > 0) break;
  }
  ok(`${tag} START plays the drawn lineup`, st.screen === 'match' && JSON.stringify(st.picks) === JSON.stringify(lot1.picks) && st.hero === lot1.hero && st.team === lot1.team && st.mode === 'lots', JSON.stringify(st));
  await page.evaluate(() => { const a = window.__hcApp; if (a.st.overlay) a.st.overlay = null; });
  for (let k = 0; k < 20; k++) await page.evaluate(() => window.__hc.step(30));
  const t = await page.evaluate(() => window.__hcApp.st.match ? window.__hcApp.st.match.time() : -1);
  await page.screenshot({ path: `${SHOTS}/match-${tag}.png` });
  ok(`${tag} the match runs with no page error`, t >= 19 && errors.length === 0, `time ${t.toFixed(1)} s, errors ${errors.length} ${errors.slice(0, 2).join(' | ')}`);
  if (!S.t) {
    await page.evaluate(() => { window.__hc.setTime(540); window.__hcApp.flow.apply({ surrender: true }); });
    let r = null;
    for (let k = 0; k < 60; k++) { await page.evaluate(() => window.__hc.step(30)); r = await flow(); if (r.screen === 'result') break; }
    ok(`${tag} surrender reaches the result with mode lots`, r.screen === 'result' && r.params.mode === 'lots', `${r.screen} ${r.params && r.params.mode}`);
    await press('result:again');
    r = await flow();
    ok(`${tag} Play again opens a fresh draw`, r.screen === 'lots' && r.stack.includes('title') && !!r.params.lot && r.params.lot.redraws === 1, `${r.screen} stack ${r.stack} redraws ${r.params.lot && r.params.lot.redraws}`);
  }
  await ctx.close();
}
await b.close();
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
