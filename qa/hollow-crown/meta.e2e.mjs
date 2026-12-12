// R5 P5F (M-ONBOARD, M-META) browser checks, headless Chromium with SwiftShader.
// Run (site served): SITE_URL=http://127.0.0.1:8853 NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/meta.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS (default games/hollow-crown/log/shots/p5f), ONLY=result,profile,practice,title,entry,cue
// - result: at 1280x720 and 390x844 (3v3 and 5v5 rows) every row has its hero name, at least 8 css px tall,
//   not cut, inside the table and the safe area; each team has a header.
// - profile: a finished match (the result screen) is in the profile after a reload; the title's Profile
//   page lists it; the colorblind setting is kept after a reload.
// - practice: app.practice.start() runs the guided practice: its panel shows at both sizes, the hero walks
//   to the gold ring and the guide moves on to tower range; the red ring and the panel are in the shots.
// - title: five rows (Play, How to play, Settings, Practice, Profile) inside the safe area at both sizes.
// - entry: clicking Practice on the title (no test hook) reaches the guided practice at its move step,
//   and the first-match hint does not show with the practice panel (R6 P6B).
// - cue: with Colorblind cue on, a match draws the team cue: enemy heroes get the notched orange ring,
//   allies the closed blue ring, and nothing is drawn with the setting off (main.js must call cue.decals).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/p5f');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
fs.mkdirSync(SHOTS, { recursive: true });

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const SIZES = [{ name: '1280x720', width: 1280, height: 720, dpr: 1, touch: false }, { name: '390x844', width: 390, height: 844, dpr: 2, touch: true }];
const HEROES = ['brannoc', 'sela', 'oriel', 'pell', 'hesper', 'mirrow', 'gorrum', 'wren', 'fenna', 'ossery'];
const SHORT = { brannoc: 'BRANNOC', sela: 'SELA', oriel: 'ORIEL', pell: 'PELL', hesper: 'HESPER', mirrow: 'MIRROW', gorrum: 'GORRUM', wren: 'WREN', fenna: 'FENNA', ossery: 'OSSERY' };

async function open(browser, S, url = '/hollow-crown/?test&seed=3&quality=low') {
  const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(SITE + url);
  await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__hc.ready);
  return { ctx, page, errors };
}
const rowsOf = (n) => {
  const rows = [];
  for (let k = 0; k < 2 * n; k++) rows.push({ hero: HEROES[k % 10], team: k < n ? 0 : 1, kills: (k * 7) % 13, deaths: (k * 5) % 9, assists: (k * 3) % 11, lastHits: 10 + k * 3, gold: 4200 + k * 337, heroDamage: 9000 + k * 411, buildingDamage: 1200 + k * 95, healing: k * 120, self: k === 0 });
  return rows;
};
const resultParams = (n) => ({ won: true, side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: n, time: 562, mvp: 'brannoc', rows: rowsOf(n) });

async function resultChecks(browser) {
  for (const S of SIZES) for (const n of [3, 5]) {
    await check(`result ${S.name} ${n}v${n}: every row has a hero name (8+ css px), not cut, inside the table; two team headers`, async () => {
      const { ctx, page, errors } = await open(browser, S);
      await page.evaluate((p) => window.__hc.goto('result', p), resultParams(n));
      await page.evaluate(() => window.__hc.render());
      const w = await page.evaluate(() => window.__hc.ui());
      const L = await page.evaluate(() => window.__hc.layout());
      const table = w.find((x) => x.id === 'result:table');
      assert(table, 'no result table');
      const names = w.filter((x) => x.id && x.id.startsWith('result:name:'));
      assert(names.length === 2 * n, `names ${names.length} of ${2 * n}`);
      const bad = [];
      const rows = rowsOf(n);
      // rows are drawn with the player's team first; each name label must be the full short name
      const want = [...rows.filter((r) => r.team === 0), ...rows.filter((r) => r.team === 1)].map((r) => SHORT[r.hero]);
      names.forEach((x, k) => {
        const shown = x.id.split(':')[3];
        if (shown !== want[k]) bad.push(`row ${k} shows ${shown}, want ${want[k]}`);
        if (x.css.h < 8) bad.push(`row ${k} name ${x.css.h.toFixed(1)} css px tall`);
        const inT = x.x >= table.x && x.y >= table.y && x.x + x.w <= table.x + table.w && x.y + x.h <= table.y + table.h;
        if (!inT) bad.push(`row ${k} name outside the table`);
      });
      const inSafe = (r) => r.x >= L.safe.x && r.y >= L.safe.y && r.x + r.w <= L.safe.x + L.safe.w && r.y + r.h <= L.safe.y + L.safe.h;
      if (!inSafe(table)) bad.push('table outside the safe area ' + JSON.stringify([table.x, table.y, table.w, table.h]) + ' safe ' + JSON.stringify(L.safe));
      const heads = w.filter((x) => x.id && /^result:team:\d$/.test(x.id));
      if (heads.length !== 2) bad.push('team headers ' + heads.length);
      // the buttons must not cover the table
      for (const b of w.filter((x) => x.kind === 'button')) if (b.y < table.y + table.h && b.y + b.h > table.y && b.x < table.x + table.w && b.x + b.w > table.x) bad.push('button over the table: ' + b.id);
      await page.screenshot({ path: path.join(SHOTS, `result-${n}v${n}-${S.name}.png`) });
      await ctx.close();
      assert(!errors.length, errors.slice(0, 2).join(' | '));
      assert(!bad.length, bad.slice(0, 6).join('; '));
      const hs = names.map((x) => x.css.h);
      return `name height ${Math.min(...hs).toFixed(1)} css px, table ${table.css.w.toFixed(0)}x${table.css.h.toFixed(0)} css`;
    });
  }
}

async function profileChecks(browser) {
  await check('profile: a finished match is kept after a reload and listed on the title Profile page; colorblind is kept', async () => {
    const S = SIZES[0];
    const { ctx, page, errors } = await open(browser, S);
    await page.evaluate(() => { localStorage.removeItem('hollow-crown:profile'); });
    await page.evaluate((p) => window.__hc.goto('result', p), resultParams(3));
    for (let k = 0; k < 3; k++) await page.evaluate(() => window.__hc.render());
    // colorblind on through the settings screen's toggle
    await page.evaluate(() => window.__hc.goto('settings', {}));
    const tg = await page.evaluate(() => window.__hc.ui().find((x) => x.id === 'settings:colorblind'));
    assert(tg, 'no colorblind toggle on the settings screen');
    await page.mouse.click(tg.css.x + tg.css.w / 2, tg.css.y + tg.css.h / 2);
    await page.evaluate(() => { window.__hc.step(1); window.__hc.step(1); });
    await page.reload();
    await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
    await page.evaluate(() => window.__hc.ready);
    const saved = await page.evaluate(() => ({ p: JSON.parse(localStorage.getItem('hollow-crown:profile') || 'null'), s: JSON.parse(localStorage.getItem('hollow-crown:settings') || '{}') }));
    assert(saved.p && saved.p.totals.played === 1 && saved.p.matches[0].hero === 'brannoc' && saved.p.heroes.brannoc.kills === 0 + rowsOf(3)[0].kills, 'profile after reload ' + JSON.stringify(saved.p).slice(0, 200));
    assert(saved.s.colorblind === true, 'colorblind after reload ' + JSON.stringify(saved.s));
    // the title's Profile row opens the page
    await page.evaluate(() => window.__hc.title());
    await page.evaluate(() => window.__hc.step(1));
    const row = await page.evaluate(() => window.__hc.ui().find((x) => x.id === 'title:menu:4'));
    assert(row, 'no Profile row on the title');
    await page.mouse.click(row.css.x + row.css.w / 2, row.css.y + row.css.h / 2);
    await page.evaluate(() => { window.__hc.step(1); window.__hc.step(1); });
    const w = await page.evaluate(() => window.__hc.ui());
    const lines = w.filter((x) => x.id && x.id.startsWith('profile:line:'));
    assert(w.some((x) => x.id === 'profile:panel') && lines.length >= 6, 'profile page lines ' + lines.length);
    await page.screenshot({ path: path.join(SHOTS, 'profile-1280x720.png') });
    // a second visit of the same result does not count twice
    await page.evaluate((p) => window.__hc.goto('result', p), resultParams(3));
    const again = await page.evaluate(() => JSON.parse(localStorage.getItem('hollow-crown:profile')).totals.played);
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('hollow-crown:settings') || '{}'); s.colorblind = false; localStorage.setItem('hollow-crown:settings', JSON.stringify(s)); });
    await ctx.close();
    assert(again === 1, 'the same result counted again: ' + again);
    assert(!errors.length, errors.slice(0, 2).join(' | '));
    return `${lines.length} profile lines after the reload`;
  });
}

async function titleChecks(browser) {
  for (const S of [...SIZES, { name: '844x390', width: 844, height: 390, dpr: 2, touch: true }, { name: '320x568', width: 320, height: 568, dpr: 2, touch: true }]) {
    await check(`title ${S.name}: five rows inside the safe area, none over the title words`, async () => {
      const { ctx, page, errors } = await open(browser, S);
      await page.evaluate(() => window.__hc.title());
      await page.evaluate(() => window.__hc.step(1));
      const w = await page.evaluate(() => window.__hc.ui());
      const L = await page.evaluate(() => window.__hc.layout());
      const rows = w.filter((x) => x.id && /^title:menu:\d$/.test(x.id));
      const inSafe = (r) => r.x >= L.safe.x && r.y >= L.safe.y && r.x + r.w <= L.safe.x + L.safe.w && r.y + r.h <= L.safe.y + L.safe.h;
      const words = w.filter((x) => x.id === 'title:word1' || x.id === 'title:word2');
      const over = rows.filter((r) => words.some((t) => r.y < t.y + t.h && r.y + r.h > t.y && r.x < t.x + t.w && r.x + r.w > t.x));
      const small = rows.filter((r) => Math.min(r.css.w, r.css.h) < (S.touch ? 44 : 22));
      await page.screenshot({ path: path.join(SHOTS, `title-${S.name}.png`) });
      await ctx.close();
      assert(rows.length >= 5, 'rows ' + rows.length); // 6 with the Drawn Lots row (R6 P6E)
      assert(rows.every(inSafe), 'a row outside the safe area');
      assert(!over.length, 'rows over the title words: ' + over.map((r) => r.id).join(','));
      assert(!small.length, 'small rows: ' + small.map((r) => `${r.id} ${r.css.h.toFixed(0)}`).join(','));
      assert(!errors.length, errors.slice(0, 2).join(' | '));
      return `row height ${rows[0].css.h.toFixed(0)} css px`;
    });
  }
}

async function practiceChecks(browser) {
  for (const S of SIZES) {
    await check(`practice ${S.name}: the guide runs in the real page, its panel shows, walking to the gold ring moves on to tower range`, async () => {
      const { ctx, page, errors } = await open(browser, S);
      const started = await page.evaluate(async () => {
        const app = window.__hcApp;
        const run = await app.practice.start({ seed: 5 });
        return { ready: app.practice.ready, stub: !!(run && run.stub), step: run && run.guide ? run.guide.stepId : null, spot: run && run.guide ? run.guide.spot : null, wired: app.st.practice === run };
      });
      assert(started.ready && !started.stub && started.step === 'move', 'practice did not start: ' + JSON.stringify(started));
      await page.evaluate(() => window.__hc.step(2));
      let w = await page.evaluate(() => window.__hc.ui());
      assert(w.some((x) => x.id === 'practice:panel') && w.some((x) => x.id === 'practice:title'), 'no practice panel');
      const panel = w.find((x) => x.id === 'practice:panel');
      const L = await page.evaluate(() => window.__hc.layout());
      const inSafe = panel.x >= L.safe.x && panel.y >= L.safe.y && panel.x + panel.w <= L.safe.x + L.safe.w && panel.y + panel.h <= L.safe.y + L.safe.h;
      assert(inSafe, 'panel outside the safe area');
      await page.screenshot({ path: path.join(SHOTS, `practice-move-${S.name}.png`) });
      // walk to the gold ring with the page's own move command
      await page.evaluate(([x, z]) => window.__hc.command({ type: 'move', x, z, src: 'test' }), started.spot);
      let step = 'move', n = 0;
      while (step === 'move' && n < 120) { step = await page.evaluate(() => { window.__hc.step(10); return window.__hcApp.st.practice.guide.stepId; }); n++; }
      assert(step === 'tower', 'after walking: ' + step + ' after ' + n * 10 + ' ticks');
      await page.evaluate(() => window.__hc.step(2));
      // the camera may lag: put it on the enemy tower ring for the shot
      w = await page.evaluate(() => window.__hc.ui());
      assert(w.some((x) => x.id === 'practice:panel'), 'no panel on the tower step');
      await page.screenshot({ path: path.join(SHOTS, `practice-tower-${S.name}.png`) });
      const ev = await page.evaluate(() => window.__hc.events(0).filter((e) => e.type === 'practice' || e.type === 'practiceStep').map((e) => e.type + ':' + (e.step || e.hero)));
      await ctx.close();
      assert(!errors.length, errors.slice(0, 2).join(' | '));
      return `move done after ${(n * 10 / 30).toFixed(1)} s; events ${ev.join(' ')}`;
    });
  }
}

async function entryChecks(browser) {
  for (const S of SIZES) {
    await check(`entry ${S.name}: Practice on the title starts the guided practice at its move step`, async () => {
      const { ctx, page, errors } = await open(browser, S);
      await page.evaluate(() => window.__hc.title());
      await page.evaluate(() => window.__hc.step(1));
      const row = await page.evaluate(() => window.__hc.ui().find((x) => x.id === 'title:menu:3'));
      assert(row, 'no Practice row on the title');
      if (S.touch) await page.touchscreen.tap(row.css.x + row.css.w / 2, row.css.y + row.css.h / 2);
      else await page.mouse.click(row.css.x + row.css.w / 2, row.css.y + row.css.h / 2);
      // the loading screen runs, then the flow opens the match; the guide starts from params.practice
      let got = null, n = 0;
      while (n < 200) {
        got = await page.evaluate(() => { window.__hc.step(5); const a = window.__hcApp; return { screen: a.flow.screen, step: a.st.practice && a.st.practice.guide ? a.st.practice.guide.stepId : null, diff: a.st.match ? a.st.match.difficulty || (a.st.match.params && a.st.match.params.difficulty) || null : null }; });
        if (got.step) break;
        await page.waitForTimeout(20);
        n++;
      }
      const ev = await page.evaluate(() => window.__hc.events(0).filter((e) => e.type === 'practiceStep').map((e) => e.step));
      await page.evaluate(() => window.__hc.step(2));
      // R6 P6B (R5 problem 7): the first-match hint never shows during practice
      const hint = await page.evaluate(() => ({ st: window.__hcApp.st.hint, box: window.__hc.ui().some((x) => x.id === 'hint:move') }));
      await page.screenshot({ path: path.join(SHOTS, `entry-${S.name}.png`) });
      await ctx.close();
      assert(got && got.step === 'move' && got.screen === 'match', 'after clicking Practice: ' + JSON.stringify(got));
      assert(!hint.st && !hint.box, 'the first-match hint shows during practice: ' + JSON.stringify(hint));
      assert(!errors.length, errors.slice(0, 2).join(' | '));
      return `practiceStep:${got.step} after ${n * 5} ticks; step events ${ev.join(' ')}`;
    });
  }
}

async function cueChecks(browser) {
  await check('cue 1280x720: Colorblind cue on draws notched enemy rings and closed ally rings in a match; off draws none', async () => {
    const S = SIZES[0];
    const { ctx, page, errors } = await open(browser, S);
    const r = await page.evaluate(async () => {
      const app = window.__hcApp;
      const { CUE_COLORS } = await import('/hollow-crown/game/ui/team-cue.js');
      app.startMatch({ side: 'emberhold', hero: 'brannoc', seed: 4, difficulty: 'easy', size: 3 });
      const count = () => {
        let last = null;
        const orig = app.view.draw;
        app.view.draw = function (a, e) { last = e && e.decals ? e.decals.slice() : []; return orig.apply(this, arguments); };
        window.__hc.render();
        app.view.draw = orig;
        const ally = last.filter((d) => d.color === CUE_COLORS.ally), enemy = last.filter((d) => d.color === CUE_COLORS.enemy);
        return { allyRings: ally.filter((d) => d.shape === 'ring').length, allyNotches: ally.filter((d) => d.shape === 'line').length,
          enemyRings: enemy.filter((d) => d.shape === 'ring').length, enemyNotches: enemy.filter((d) => d.shape === 'line').length };
      };
      app.settings.set('colorblind', false);
      window.__hc.step(2);
      const off = count();
      app.settings.set('colorblind', true);
      window.__hc.step(2);
      const on = count();
      // let the lanes meet until an enemy hero is in sight (at most 60 s of game time)
      let met = on, t = 0;
      while (met.enemyRings === 0 && met.allyRings > 0 && t < 1800) { window.__hc.step(60); t += 60; met = count(); }
      window.__hc.render();
      return { off, on, met, t };
    });
    await page.screenshot({ path: path.join(SHOTS, 'cue-1280x720.png') });
    await ctx.close();
    assert(!errors.length, errors.slice(0, 2).join(' | '));
    const off = r.off, on = r.on;
    assert(off.allyRings + off.enemyRings + off.allyNotches + off.enemyNotches === 0, 'cue drawn with the setting off ' + JSON.stringify(off));
    assert(on.allyRings > 0, 'no ally cue rings with the setting on (main.js does not call cue.decals?) ' + JSON.stringify(on));
    assert(on.allyNotches === 0, 'ally rings have notches ' + JSON.stringify(on));
    const met = r.met;
    assert(met.enemyRings > 0, `no enemy hero in sight after ${r.t} ticks ` + JSON.stringify(met));
    assert(met.enemyNotches === 4 * met.enemyRings && met.allyNotches === 0, 'enemy rings without 4 notches each, or ally notches ' + JSON.stringify(met));
    return `at 0:00 ${JSON.stringify(on)}; after ${(r.t / 30).toFixed(0)} s ${JSON.stringify(met)}`;
  });
}

const browser = await chromium.launch({ args: ARGS });
try {
  if (!ONLY || ONLY.includes('result')) await resultChecks(browser);
  if (!ONLY || ONLY.includes('profile')) await profileChecks(browser);
  if (!ONLY || ONLY.includes('title')) await titleChecks(browser);
  if (!ONLY || ONLY.includes('practice')) await practiceChecks(browser);
  if (!ONLY || ONLY.includes('entry')) await entryChecks(browser);
  if (!ONLY || ONLY.includes('cue')) await cueChecks(browser);
} finally { await browser.close(); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
