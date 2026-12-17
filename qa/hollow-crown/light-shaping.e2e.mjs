// Regressions for fighter lighting and water outside vision. Measure the
// resolved palette image, where shadow and rim steps can silently disappear.
// SITE_URL=http://127.0.0.1:8765 node qa/hollow-crown/light-shaping.e2e.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const site = process.env.SITE_URL || 'http://127.0.0.1:8765';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(site + '/hollow-crown/?test&quality=medium&pixels=high');
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await page.evaluate(async () => { await window.__hc.ready; });

  for (const scene of ['lane-dusk', 'clash-night']) {
    const r = await page.evaluate((name) => {
      const hc = window.__hc;
      hc.scene(name);
      hc.step(45);
      const read = (pass) => hc.readPass(pass).data;
      const water = read('water'), seed = read('glow'), normal = read('normal'), edges = read('edges');
      const final = read('final');
      const sample = () => ({ n: 0, sum: 0, max: 0, foam: 0 });
      const unseen = sample(), explored = sample(), visible = sample(), interior = sample(), rim = sample();
      for (let i = 0; i < final.length; i += 4) {
        if (water[i + 2] > 76) continue; // overlaid spell or decal
        let s;
        if (water[i + 3] > 127) {
          s = seed[i + 3] === 0 ? unseen : seed[i + 3] === 1 ? explored : visible;
          if (water[i + 1] > 100) s.foam++;
        } else if ((normal[i + 2] & 128) && !edges[i]) {
          s = edges[i + 1] ? rim : interior;
        } else continue;
        const l = final[i] * 0.2126 + final[i + 1] * 0.7152 + final[i + 2] * 0.0722;
        s.n++;
        s.sum += l;
        s.max = Math.max(s.max, l);
      }
      // Only count cast shadows on visible ground, excluding actors and FX.
      hc.debug({ shadows: false });
      hc.render();
      const flat = read('final');
      let shadows = 0;
      for (let i = 0; i < final.length; i += 4) {
        if (normal[i + 3] !== 1 || seed[i + 3] < 128 || water[i + 3] || water[i + 2] > 76) continue;
        if (final[i] !== flat[i] || final[i + 1] !== flat[i + 1] || final[i + 2] !== flat[i + 2]) shadows++;
      }
      hc.debug({ shadows: true });
      return { unseen, explored, visible, interior, rim, shadows };
    }, scene);
    const mean = (s) => s.sum / s.n;
    assert.ok(r.unseen.n > 100 && r.explored.n > 100, scene + ' requires both fog levels over the river');
    assert.equal(r.unseen.foam + r.explored.foam, 0, scene + ' shows moving foam in fog');
    assert.ok(r.unseen.max < 60 && r.explored.max < 110, scene + ' shows a glint or reflection in fog');
    assert.ok(mean(r.explored) > mean(r.unseen), scene + ' has lost its explored river silhouette');
    if (scene === 'lane-dusk') assert.ok(r.visible.foam > 100, 'visible river should still have surf');
    assert.ok(r.rim.n > 0 && mean(r.rim) > mean(r.interior) + 20, scene + ' needs a distinct bright fighter rim');
    assert.ok(r.shadows > 0, scene + ' lost ground shadows during palette selection');
    console.log(`ok   ${scene} fog luma ${mean(r.unseen).toFixed(1)}/${mean(r.explored).toFixed(1)}, ${r.rim.n} rim pixels, ${r.shadows} shadow pixels`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
