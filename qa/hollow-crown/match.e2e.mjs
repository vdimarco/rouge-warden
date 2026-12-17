// The full match in the page (package GI), headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/match.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SEED (default 1), SIDE (emberhold), HERO (brannoc),
// SHOTS=<dir> (default games/hollow-crown/log/shots/gi).
// Checks:
//  1. The menus: title -> side -> pick -> loading -> match by keyboard (Enter on each screen) starts a
//     3v3 match (D2 default) with the picked side, six heroes and the G4 bots.
//  2. __hc.start({ bot: true }), then up to 20 minutes of game time with the player's hero played by a
//     bot: the match ends within 10 minutes of game time (D3; 15 s of ending allowed), the result screen shows with a winner, and no console error was logged.
//  3. The result screen holds the winner, the player's side, an MVP and six rows; Enter on it leads on.
//  4. (R1 fix) The match's banners and ending: Night falls at the first dusk, first blood, and the
//     crownstone ending (slow, camera, victory pose) before the result, with an MVP id.
//  5. (R1 fix) Casts and deaths are drawn: 15 s stepped one tick a frame from 2:00; every cast on screen
//     plays a clip with a cast or release event within 1 s, and every seen death plays the death clip.
//     Item actives (ability ids '<item>.use', P5B) have no cast clip and are left out (P5C). On screen
//     means the caster's ground point is in the low-res frame (a culled unit keeps a frozen rig).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/gi');
// SIZE=5 checks the full roster layout and duration with the same real sim and bot checks.
const SIZE = Number(process.env.SIZE || 3);
if (![3, 5].includes(SIZE)) throw new Error('SIZE must be 3 or 5');
const SEED = Number(process.env.SEED || 1);
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const LIMIT = 20 * 60; // seconds of game time

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ARGS });
fs.mkdirSync(SHOTS, { recursive: true });

async function open(w = 1280, h = 720) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(`${SITE}/hollow-crown/?test&quality=low&seed=${SEED}`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await page.evaluate(() => window.__hc.ready);
  await page.evaluate(() => window.__hc.render());
  return { page, errors };
}

await check('menus: Enter through title, side, pick and loading starts a 3v3 match', async () => {
  const { page, errors } = await open();
  const seen = [];
  for (let k = 0; k < 40; k++) {
    const s = await page.evaluate(() => window.__hc.flow().screen);
    if (seen[seen.length - 1] !== s) seen.push(s);
    if (s === 'match') break;
    await page.keyboard.press('Enter');
    await page.evaluate(() => window.__hc.step(6));
  }
  const st = await page.evaluate(() => window.__hc.state());
  await page.close();
  assert(st.screen === 'match', `screens ${seen.join(' > ')}; ended on ${st.screen}`);
  for (const want of ['title', 'side', 'pick']) assert(seen.includes(want), `never on ${want}: ${seen.join(' > ')}`);
  assert(st.heroes.length === 6, `${st.heroes.length} heroes`); // D2: 3v3 is the default
  assert(st.heroes.filter((h) => h.team === 0).length === 3, 'not 3 per team');
  assert(errors.length === 0, 'console errors: ' + errors.slice(0, 3).join(' | '));
  return `${seen.join(' > ')}; player ${st.player.heroId} team ${st.player.team}; picks ${st.picks.map((t) => t.join(',')).join(' | ')}`;
});

let result = null;
await check('bot match: within 10 minutes of game time (D3) a result screen with a winner, no console errors', async () => {
  const { page, errors } = await open();
  const start = await page.evaluate((o) => window.__hc.start(o), { side: process.env.SIDE || 'emberhold', hero: process.env.HERO || 'brannoc', bot: true, seed: SEED, size: SIZE });
  const t0 = Date.now();
  let s = null, shots = 0;
  for (;;) {
    s = await page.evaluate(() => { window.__hc.step(150); const s = window.__hc.state(); return { screen: s.screen, time: s.time, winner: s.winner, score: s.score, result: s.result, towers: s.structures.filter((x) => x.alive).length }; });
    if (s.time >= 240 * (shots + 1) && shots < 4) { shots++; await page.screenshot({ path: path.join(SHOTS, `match-${String(shots * 4).padStart(2, '0')}min-1280x720.png`) }); }
    if (s.screen === 'result' || s.time > LIMIT) break;
  }
  await page.evaluate(() => window.__hc.render());
  await page.screenshot({ path: path.join(SHOTS, 'match-result-1280x720.png') });
  const ui = await page.evaluate(() => window.__hc.ui().map((w) => w.id));
  const evs = await page.evaluate(() => window.__hc.events(0).filter((e) => ['banner', 'ending', 'result'].includes(e.type)));
  await page.close();
  result = { ...s, ui, evs };
  assert(s.screen === 'result', `no result after ${s.time.toFixed(0)} s (screen ${s.screen}, score ${s.score})`);
  assert(s.winner === 0 || s.winner === 1, 'no winner: ' + s.winner);
  assert(s.time <= 615, `result at ${s.time.toFixed(0)} s, over the 10 minutes of D3`);
  assert(errors.length === 0, 'console errors: ' + errors.slice(0, 3).join(' | '));
  const m = Math.floor(s.time / 60), sec = Math.floor(s.time % 60);
  return `${start.hero} (team ${start.team}); winner ${s.winner} at ${m}:${String(sec).padStart(2, '0')} (${s.result && s.result.reason}), kills ${s.score.join('-')}; ${((Date.now() - t0) / 1000).toFixed(0)} s wall`;
});

await check(`result screen: winner, side, MVP and ${SIZE * 2} rows`, async () => {
  assert(result && result.result, 'no result from the match check');
  const r = result.result;
  assert(typeof r.won === 'boolean' && r.side && r.hero && r.mvp, 'result fields: ' + JSON.stringify(r));
  assert(r.rows === SIZE * 2, r.rows + ' rows');
  assert(result.ui.length > 0, 'no widgets on the result screen');
  return `won ${r.won}, side ${r.side}, MVP ${r.mvp}, ${result.ui.length} widgets`;
});

await check('banners and ending: night, first blood, the crownstone ending before the result', async () => {
  assert(result && result.evs, 'no events from the match check');
  const kinds = result.evs.filter((e) => e.type === 'banner').map((e) => e.kind);
  const night = result.evs.find((e) => e.type === 'banner' && e.kind === 'night');
  const end = result.evs.find((e) => e.type === 'ending'), res = result.evs.find((e) => e.type === 'result');
  if (result.time > 160) assert(night, 'no night banner: ' + kinds.join(','));
  assert(kinds.includes('first-blood'), 'no first-blood banner: ' + kinds.join(','));
  assert(end && res && end.tick < res.tick, `ending ${end && end.tick} result ${res && res.tick}`);
  assert(result.result.mvpId != null, 'no mvpId');
  return `night at ${night ? (night.tick / 30).toFixed(0) + ' s' : '-'}; banners ${[...new Set(kinds)].join(', ')}; ending ${((res.tick - end.tick) / 30).toFixed(1)} s before the result`;
});

await check('casts and deaths are drawn (15 s, one tick a frame)', async () => {
  const { page, errors } = await open();
  await page.evaluate((o) => window.__hc.start(o), { side: 'emberhold', hero: 'brannoc', bot: true, seed: SEED });
  await page.evaluate(() => { for (let k = 0; k < 24; k++) window.__hc.step(150); });
  const r = await page.evaluate(() => {
    const hc = window.__hc, t0 = hc.state().tick, deaths = new Map(), onScreen = new Map();
    for (let k = 0; k < 450; k++) {
      hc.step(1);
      // On screen: the caster has a rig and its ground point is inside the low-res frame. A rig alone is
      // not enough: a unit off screen keeps its slot but the scene does not drive it (culled), so its
      // clip is frozen (R5 P5C fix: Wren and Ossery casting just off screen were counted as missed).
      for (const e of hc.events(hc.state().tick - 1)) if (e.type === 'castStart' && !onScreen.has(e.id + ':' + e.tick)) {
        const app = window.__hcApp, ab = app.mirror.f.castAb[e.id] || '', vf = (app.view.world || app.mirror).f;
        const x = vf.x[e.id], z = vf.z[e.id], p = hc.project(x, app.map ? app.map.heightAt(x, z) : 0, z), [W, H] = app.renderer.size.low;
        const inView = p[0] >= 0 && p[1] >= 0 && p[0] < W && p[1] < H;
        onScreen.set(e.id + ':' + e.tick, !!hc.anim(e.id) && inView && !/\.use$/.test(ab));
      }
      for (const e of hc.events(hc.state().tick - 1)) if (e.type === 'death' && !deaths.has(e.id + ':' + e.tick)) deaths.set(e.id + ':' + e.tick, { id: e.id, tick: e.tick, clip: null });
      for (const d of deaths.values()) if (!d.clip) { const a = hc.anim(d.id); if (a) d.rig = true; if (a && a.clip === 'death') d.clip = 'death'; }
    }
    // Only casts of units on screen (with a rig in the view) can be drawn.
    const all = hc.events(t0).filter((e) => e.type === 'castStart'), casts = all.filter((e) => onScreen.get(e.id + ':' + e.tick));
    const ae = hc.animEvents(t0);
    // The cast clip's key event: 'cast' or 'release'; 'hit' only in a cast clip that has neither (the
    // scene's own rule for castEv, scene.js), e.g. a slam whose key moment is the hit.
    const keyed = new Set(ae.filter((a) => a.name === 'cast' || a.name === 'release').map((a) => a.clip));
    const key = (a) => a.name === 'cast' || a.name === 'release' || (a.name === 'hit' && /^cast/.test(a.clip) && !keyed.has(a.clip));
    const drawn = casts.filter((c) => ae.some((a) => a.id === c.id && a.tick >= c.tick && a.tick <= c.tick + 30 && key(a)));
    return { all: all.length, casts: casts.length, drawn: drawn.length, missed: casts.filter((c) => !drawn.includes(c)).map((c) => c.id + '@' + c.tick), deathsAll: deaths.size, deaths: [...deaths.values()].filter((d) => d.rig).length, deathDrawn: [...deaths.values()].filter((d) => d.rig && d.clip).length };
  });
  await page.close();
  assert(errors.length === 0, 'console errors: ' + errors.slice(0, 3).join(' | '));
  assert(r.casts === 0 || r.drawn === r.casts, `${r.drawn}/${r.casts} casts drawn; missed ${r.missed.join(' ')}`);
  assert(r.deathDrawn === r.deaths, `${r.deathDrawn}/${r.deaths} deaths drawn`);
  return `${r.drawn}/${r.casts} casts on screen drawn with a cast or release event (${r.all} seen in all), ${r.deathDrawn}/${r.deaths} deaths on screen in the death clip (${r.deathsAll} seen in all)`;
});

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
