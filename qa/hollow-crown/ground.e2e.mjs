// Browser check for the day ground (package GFX-ground, round R2, finding R2-CR-game-6).
// Run (site served on 8765): NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/ground.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS (folder for the frames; none when unset),
//      GROUND_MAX (gate for the share of strong steps, default 25), GROUND_TARGET (default 12, printed),
//      PIXELS (pixel size, default fine), QUALITY (default low; medium with PIXELS=high draws the texel-rate
//      ground detail that players see), ISO_MAX (gate for the share of isolated px, default 6, 9 on Low).
// Method (same as the CR-game critic): a live match with bots, seed 3, Low, 1280x720, the clock set to
// day. The camera is put on 5 fixed lane spots. On the low-res world frame (one texel per world pixel,
// 1-texel margin left out) it takes the luma step (Rec. 601) between each pixel and its right and lower
// neighbour. It reports the mean step and the share of steps over 25. Gate: each frame has at most
// GROUND_MAX % strong steps. The CR-game target is 12%. R2 baseline 17.8 to 27.2%, after GFX-ground
// 15.7 to 24.2%: the rest is the pine forest (tier bands and outlines) and the lamp and tower pools, so the
// gate stops a return and the target is printed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const PIXELS = process.env.PIXELS || 'fine'; // pixel size of the game page (fine: the default since 2026-12-13)
const QUALITY = process.env.QUALITY || 'low';
const SHOTS = process.env.SHOTS || null;
// Isolated px (no equal 4-neighbour; pixelcore look.mjs `isolated`), a guard on ground noise. Graphics round 3
// fix (track W): the first texel-rate detail layer added lone texels (look.mjs hero spot 3.4 -> 4.1%). Frames
// on 1275a414 (before the layer), Medium, high pixels: 2.5 to 4.1%; this build 2.8 to 4.5%. Low draws the coarse
// grid with no detail layer: 4.5 to 7.5%.
const ISO_MAX = Number(process.env.ISO_MAX || (QUALITY === 'low' ? 9 : 6));
const MAX = Number(process.env.GROUND_MAX || 25), TARGET = Number(process.env.GROUND_TARGET || 12);
const SPOTS = [['causeway-west', 9, 60], ['causeway-south', 10, 92], ['crownscar-mid', 40, 88], ['crownscar-base', 28, 100], ['reedmarch-west', 45, 119]];

let passed = 0, failed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(SITE + '/hollow-crown/?test&quality=' + QUALITY + '&seed=3&pixels=' + PIXELS);
await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
await page.evaluate(async () => { await window.__hc.ready; });
await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'sela', bot: true, lock: false, seed: 3 }));
await page.evaluate(() => {
  const hc = window.__hc;
  hc.step(300);
  hc.command({ type: 'center', on: false });
  hc.setMood('day'); hc.step(30);
});

const rows = [];
for (const [name, x, z] of SPOTS) {
  const r = await page.evaluate(([x, z]) => {
    const hc = window.__hc;
    hc.camera(x, z); hc.step(1); hc.render();
    const f = hc.readLowRes(), d = f.data, L = (i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    let n = 0, sum = 0, strong = 0, iso = 0, np = 0;
    const same = (i, j) => d[i] === d[j] && d[i + 1] === d[j + 1] && d[i + 2] === d[j + 2];
    for (let y = 1; y < f.h - 2; y++) for (let x2 = 1; x2 < f.w - 2; x2++) {
      const i = (y * f.w + x2) * 4, l = L(i);
      for (const j of [i + 4, i + f.w * 4]) {
        const s = Math.abs(l - L(j)); n++; sum += s; if (s > 25) strong++;
      }
      np++;
      if (!same(i, i + 4) && !same(i, i - 4) && !same(i, i + f.w * 4) && !same(i, i - f.w * 4)) iso++;
    }
    const st = hc.state();
    return { mood: st.mood, mean: sum / n, over25: 100 * strong / n, iso: 100 * iso / np, w: f.w, h: f.h };
  }, [x, z]);
  rows.push({ name, ...r });
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, `ground-${name}.png`) });
  }
}

console.log(`     quality ${QUALITY}, pixels ${PIXELS}, low-res ${rows[0].w}x${rows[0].h}`);
for (const r of rows) console.log(`     ${r.name} (${r.mood}): mean step ${r.mean.toFixed(1)}, steps over 25 ${r.over25.toFixed(1)}%, isolated px ${r.iso.toFixed(2)}%`);
const mean = rows.reduce((a, r) => a + r.over25, 0) / rows.length;
console.log(`     mean steps over 25: ${mean.toFixed(1)}% (gate per frame ${MAX}%, target ${TARGET}%: ${rows.every((r) => r.over25 <= TARGET) ? 'met' : 'not met'})`);

await check(`day lane frames: steps over 25 at most ${MAX}% in each of ${SPOTS.length} frames`, async () => {
  for (const r of rows) {
    assert.equal(r.mood, 'day', `${r.name} is day`);
    assert.ok(r.over25 <= MAX, `${r.name}: ${r.over25.toFixed(1)}% steps over 25 (at most ${MAX})`);
  }
});
await check(`day lane frames: isolated px at most ${ISO_MAX}% in each frame`, async () => {
  for (const r of rows) assert.ok(r.iso <= ISO_MAX, `${r.name}: ${r.iso.toFixed(2)}% isolated px (at most ${ISO_MAX})`);
});
await check('no page errors', async () => { assert.deepEqual(errors, []); });

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
