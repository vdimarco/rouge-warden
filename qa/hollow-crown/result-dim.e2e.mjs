// The result screen's world (R6 P6F, R5 playtest: the world behind the result was half black) in
// headless Chromium with SwiftShader.
// Run: SITE_URL=http://127.0.0.1:8765 NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/result-dim.e2e.mjs
// Env: SIZES=1280x720,390x844,844x390, SHOTS=<dir>.
// For each Crownstone (Emberhold's, then Veilwood's) a match starts, the Crownstone is broken through the
// sim, the ending runs (the camera pans to the shard, endless day or night) and the result opens. The
// screenshot is cut into 4 horizontal and 4 vertical quarter bands. No band may be more than 70%
// near-black (luma under 20), and the veil is even: the mean luma of the brightest band is at most
// 4 times the darkest band's.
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
  '1280x720': { width: 1280, height: 720, dpr: 1, touch: false },
  '390x844': { width: 390, height: 844, dpr: 2, touch: true },
  '844x390': { width: 844, height: 390, dpr: 2, touch: true },
};
const SIZES = (process.env.SIZES || '1280x720,390x844,844x390').split(',').map((n) => ({ name: n, ...ALL[n] }));
const DARK = 20, MAX_DARK = 0.7;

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
  for (const S of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
    const page = await ctx.newPage();
    await page.goto(`${SITE}/hollow-crown/?test&quality=low`);
    await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
    await page.evaluate(async () => { await window.__hc.ready; });
    for (const broken of [0, 1]) {
      await page.evaluate(() => window.__hc.start({ side: 'emberhold', difficulty: 'normal', size: 3, seed: 3 }));
      const ok = await page.evaluate((team) => {
        window.__hc.step(60);
        const app = window.__hcApp, m = app.match, st = m.rules.state();
        const cs = st.structures.find((s) => s.type === 'crownstone' && s.team === team);
        if (!cs) return false;
        const w = m.ctx.world, i = w.idx(cs.id);
        // through the sim: the rules see a structure death and end the match
        w.f.hp[i] = 1;
        window.__hc.kill(cs.id);
        for (let k = 0; k < 20 && !app.st.result; k++) window.__hc.step(10);
        window.__hc.render();
        return app.flow.screen === 'result';
      }, broken);
      const shot = path.join(SHOTS, `result-dim-${S.name}-cs${broken}.png`);
      const png = await page.screenshot({ path: shot });
      const bands = await page.evaluate(async ({ b64, DARK }) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
        const out = [];
        for (const dir of ['row', 'col']) for (let q = 0; q < 4; q++) {
          let n = 0, dark = 0, sum = 0;
          for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
            const band = dir === 'row' ? Math.floor((4 * y) / H) : Math.floor((4 * x) / W);
            if (band !== q) continue;
            const k = (y * W + x) * 4, l = 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2];
            n++; sum += l; if (l < DARK) dark++;
          }
          out.push({ band: dir + q, dark: dark / n, mean: sum / n });
        }
        return out;
      }, { b64: png.toString('base64'), DARK });
      await check(`${S.name}: the ${broken ? 'Veilwood' : 'Emberhold'} Crownstone falls; the world behind the result is dimmed evenly`, async () => {
        assert(ok, 'the result did not open');
        const worst = bands.reduce((a, b) => (b.dark > a.dark ? b : a));
        assert(worst.dark <= MAX_DARK, `band ${worst.band} is ${(100 * worst.dark).toFixed(0)}% near-black`);
        const means = bands.map((b) => b.mean), lo = Math.min(...means), hi = Math.max(...means);
        assert(hi <= 4 * Math.max(1, lo), `uneven: band means ${means.map((x) => x.toFixed(0)).join(' ')}`);
        return `darkest band ${worst.band} ${(100 * worst.dark).toFixed(0)}% near-black; band luma ${means.map((x) => x.toFixed(0)).join(' ')}; shot ${path.relative(ROOT, shot)}`;
      });
    }
    await ctx.close();
  }
  await browser.close();
  console.log(`\nresult-dim: ${passed}/${passed + failed} passed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
