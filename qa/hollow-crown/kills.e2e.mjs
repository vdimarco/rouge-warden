// One kill count on screen (R6 P6F, R5 playtest problem 6) in headless Chromium with SwiftShader.
// Run: SITE_URL=http://127.0.0.1:8765 NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/kills.e2e.mjs
// Env: SIZES=1280x720,390x844 (default both), SEEDS=1 (one match per size and seed), SHOTS=<dir>.
// A whole match (bots play the player's hero too, 5v5, Normal) runs to its end, at most 10:00. Every
// 10 s of match time it reads the four kill counts the player can see and asks that they agree:
//  - the top bar (the HUD model's score as drawn this frame);
//  - the scoreboard K column (scoreboard.js rowsOf, summed per team);
//  - the result screen's team headers (the result rows, summed per team; read when the match ends);
//  - the end state (hud-model endState().kills, the count result.js's reason line uses).
// At the end the result screen shows a reason line (result:why) that names why the winner won, and
// it must name a reason other than kills when the winner has fewer kills.
// The rules' own team score (rules.state().score) also counts heroes killed by towers and creeps; it is
// printed for the record, not checked (rules/index.js is not P6F's file; see HISTORY R6 P6F).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/p6f');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ALL = { '1280x720': { width: 1280, height: 720, dpr: 1, touch: false }, '390x844': { width: 390, height: 844, dpr: 2, touch: true } };
const SIZES = (process.env.SIZES || '1280x720,390x844').split(',').map((n) => ({ name: n, ...ALL[n] }));
const SEEDS = (process.env.SEEDS || '1').split(',').map(Number);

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
  for (const S of SIZES) for (const seed of SEEDS) {
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${SITE}/hollow-crown/?test&seed=${seed}&quality=low`);
    await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
    await page.evaluate(async () => { await window.__hc.ready; });
    await page.evaluate((seed) => window.__hc.start({ side: 'emberhold', difficulty: 'normal', size: 5, seed, bot: true }), seed);
    const samples = [];
    let res = null;
    for (let k = 0; k < 64 && !res; k++) {
      // 10 s of match time, then one drawn frame; the scoreboard is drawn in that frame too.
      const r = await page.evaluate(async () => {
        const app = window.__hcApp, sb = await import('/hollow-crown/game/ui/scoreboard.js');
        app.st.scoreHeld = true;
        window.__hc.step(300);
        const hud = app.st.hud;
        if (!hud) return { done: true };
        const vm = hud.m, top = vm.score.slice();
        const col = [0, 0];
        for (const row of sb.rowsOf(vm)) col[row.team | 0] += row.kills | 0;
        const end = hud.endState();
        const rows = hud.rows(), heads = [0, 0];
        for (const row of rows) heads[row.team] += row.kills | 0;
        return { t: app.match.time(), top, col, heads, end: end.kills.slice(), rules: app.match.rules.state().score.slice(), over: app.match.winner() >= 0 };
      });
      if (r.done) break;
      samples.push(r);
      if (r.over) {
        // run the ending, then read the result screen
        res = await page.evaluate(() => {
          const app = window.__hcApp;
          app.st.scoreHeld = false;
          for (let i = 0; i < 12 && !app.st.result; i++) window.__hc.step(10);
          window.__hc.render();
          const p = app.st.result;
          if (!p) return null;
          const heads = [0, 0];
          for (const row of p.rows) heads[row.team] += row.kills | 0;
          const why = window.__hc.ui().find((w) => w.id === 'result:why');
          return { winner: p.winner, reason: p.reason, heads, end: p.rows.end ? p.rows.end.kills : null, why: !!why, whyRect: why ? { x: why.x, y: why.y, w: why.w, h: why.h, tw: why.tw } : null, screen: app.flow.screen };
        });
        const whyText = await page.evaluate(async (p) => (await import('/hollow-crown/game/ui/screens/result.js')).whyText(window.__hcApp.st.result || {}), null);
        if (res) res.text = whyText;
      }
    }
    const shot = path.join(SHOTS, `kills-result-${S.name}-s${seed}.png`);
    const png = await page.screenshot({ path: shot });
    // the result frame after a real ending: no quarter band (4 rows, 4 columns) over 70% near-black
    const bands = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height, out = [];
      for (const dir of ['row', 'col']) for (let q = 0; q < 4; q++) {
        let n = 0, dark = 0;
        for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
          if ((dir === 'row' ? Math.floor((4 * y) / H) : Math.floor((4 * x) / W)) !== q) continue;
          const k = (y * W + x) * 4;
          n++; if (0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2] < 20) dark++;
        }
        out.push(dark / n);
      }
      return out;
    }, png.toString('base64'));
    await check(`${S.name} seed ${seed}: the top bar, the scoreboard K column, the result headers and the end state agree every 10 s`, async () => {
      const bad = samples.filter((s) => s.top.join() !== s.col.join() || s.col.join() !== s.heads.join() || s.heads.join() !== s.end.join());
      assert(samples.length >= 10, 'samples ' + samples.length);
      assert(!bad.length, 'disagree at ' + bad.map((s) => `${s.t.toFixed(0)}s top ${s.top} col ${s.col} heads ${s.heads} end ${s.end}`).join('; '));
      const last = samples[samples.length - 1];
      return `${samples.length} samples to ${last.t.toFixed(0)} s, kills ${last.top.join(':')} (rules team score incl. towers and creeps ${last.rules.join(':')})`;
    });
    await check(`${S.name} seed ${seed}: the result screen shows the same count and says why the winner won`, async () => {
      assert(res && res.screen === 'result', 'no result screen ' + JSON.stringify(res));
      const last = samples[samples.length - 1];
      assert(res.heads.join() === last.top.join(), `result ${res.heads} top ${last.top}`);
      assert(res.end && res.end.join() === res.heads.join(), `end ${res.end} result ${res.heads}`);
      assert(res.why && res.text, 'no reason line');
      assert(res.whyRect.tw <= res.whyRect.w + 1, 'reason line cut ' + JSON.stringify(res.whyRect));
      const w = res.winner, fewer = res.heads[w] < res.heads[1 - w];
      if (fewer) assert(!/kills/i.test(res.text), 'winner with fewer kills, but the reason names kills: ' + res.text);
      const worst = Math.max(...bands);
      assert(worst <= 0.7, `a quarter band of the result frame is ${(100 * worst).toFixed(0)}% near-black`);
      assert(!errors.length, 'page errors: ' + errors.slice(0, 3).join(' | '));
      return `winner ${w} by ${res.reason}, kills ${res.heads.join(':')}: "${res.text}"${fewer ? ' (winner had fewer kills)' : ''}; darkest band ${(100 * Math.max(...bands)).toFixed(0)}% near-black; shot ${path.relative(ROOT, shot)}`;
    });
    await ctx.close();
  }
  await browser.close();
  console.log(`\nkills: ${passed}/${passed + failed} passed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
