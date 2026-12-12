// The tower warning on a phone (R6 P6F, R5 playtest problem 9) in headless Chromium with SwiftShader.
// Run: SITE_URL=http://127.0.0.1:8765 NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/towerwarn.e2e.mjs
// Env: RUNS=10, SIZE=390x844 (or 1280x720, 844x390), SHOTS=<dir>.
// Each run is a normal Normal 3v3 match on its own seed (odd runs on Veilwood). At 0:10 a scripted new
// player (level 1) walks at the nearest enemy tower. The warning must be drawn in the toast row
// ('hud:tower' inside the HUD layout's toast rect) while the hero is still outside the tower's reach;
// then the player heeds it and walks back to its own tower. The match runs to 1:00. Checks: the
// warning shows in every run before the reach, and no hero dies to a tower before 1:00.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/p6f');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ALL = {
  '390x844': { width: 390, height: 844, dpr: 2, touch: true },
  '844x390': { width: 844, height: 390, dpr: 2, touch: true },
  '1280x720': { width: 1280, height: 720, dpr: 1, touch: false },
};
const SIZE = process.env.SIZE || '390x844', S = ALL[SIZE];
const RUNS = Number(process.env.RUNS || 10);

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

async function main() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  fs.mkdirSync(SHOTS, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${SITE}/hollow-crown/?test&quality=low`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await page.evaluate(async () => { await window.__hc.ready; });
  const rows = [];
  for (let k = 0; k < RUNS; k++) {
    const seed = 11 + k, side = k % 2 ? 'veilwood' : 'emberhold';
    await page.evaluate(async ({ seed, side }) => {
      await window.__hc.start({ side, difficulty: 'normal', size: 3, seed });
      const app = window.__hcApp, m = app.match;
      app.st.hint = null;
      const isTower = new Set(m.rules.structures.map((s) => s.id));
      window.__tw = { deaths: [] };
      m.ctx.events.on('heroKilled', (e) => { if (isTower.has(e.killer) && m.time() < 60) window.__tw.deaths.push({ t: m.time(), hero: e.hero }); });
      while (m.time() < 10) window.__hc.step(30);
    }, { seed, side });
    const r = await page.evaluate(async () => {
      const app = window.__hcApp, m = app.match, f = m.ctx.world.f, me = m.player.id, i = m.ctx.world.idx(me);
      const towers = m.rules.structures.filter((s) => s.type === 'watch');
      const foes = towers.filter((s) => s.team !== m.player.team), own = towers.filter((s) => s.team === m.player.team);
      const near = (list, x, z) => list.reduce((a, s) => (Math.hypot(x - s.x, z - s.z) < Math.hypot(x - a.x, z - a.z) ? s : a));
      const target = near(foes, f.x[i], f.z[i]), home = near(own, target.x, target.z);
      const reach = f.range[target.idx] + f.radius[target.idx] + 1;
      m.queue({ unit: me, type: 'move', x: target.x, z: target.z });
      let warned = null;
      while (m.time() < 40 && !warned) {
        window.__hc.step(3);
        const wd = window.__hc.ui().find((w) => w.id === 'hud:tower');
        if (wd) {
          const toast = app.st.hudOut && app.st.hudOut.rects && app.st.hudOut.rects.toast;
          const inRow = !!toast && wd.x >= toast.x - 1 && wd.y >= toast.y - 1 && wd.x + wd.w <= toast.x + toast.w + 1 && wd.y + wd.h <= toast.y + toast.h + 1;
          warned = { t: m.time(), d: Math.hypot(f.x[i] - target.x, f.z[i] - target.z) - reach, level: m.rules.heroInfo(me).level, inRow };
        }
      }
      if (warned) m.queue({ unit: me, type: 'move', x: home.x, z: home.z });
      return { warned };
    });
    if (k === 0 && r.warned) await page.screenshot({ path: path.join(SHOTS, `towerwarn-${SIZE}.png`) });
    const deaths = await page.evaluate(() => { const m = window.__hcApp.match; while (m.time() < 60) window.__hc.step(60); return window.__tw.deaths; });
    rows.push({ seed, side, ...r, deaths });
  }
  await check(`${SIZE}: a new player walking at an enemy tower sees the warning in the toast row before the reach (${RUNS} runs)`, async () => {
    const bad = rows.filter((r) => !r.warned || !(r.warned.d > 0) || !r.warned.inRow);
    assert(!bad.length, bad.map((r) => `seed ${r.seed}: ${r.warned ? `d ${r.warned.d.toFixed(2)} in row ${r.warned.inRow}` : 'never'}`).join('; '));
    const ds = rows.map((r) => r.warned.d);
    return `warned ${rows.length}/${rows.length} at level 1, ${Math.min(...ds).toFixed(1)} to ${Math.max(...ds).toFixed(1)} tiles before the reach, ${rows.map((r) => r.warned.t.toFixed(1)).join(' ')} s`;
  });
  await check(`${SIZE}: no hero dies to a tower before 1:00 in those runs`, async () => {
    const dead = rows.filter((r) => r.deaths.length);
    assert(!dead.length, dead.map((r) => `seed ${r.seed}: ${r.deaths.map((d) => d.hero + '@' + d.t.toFixed(0)).join(' ')}`).join('; '));
    assert(!errors.length, 'page errors: ' + errors.slice(0, 3).join(' | '));
    return `${rows.length} runs, 0 tower deaths`;
  });
  await browser.close();
  console.log(`\ntowerwarn: ${passed}/${passed + failed} passed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
