// Probe: Emberhold base ground warm share with debug switches. node probe.cjs <rawDir> <quality> <debugJSON>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [RAW, Q = 'low', DBG = '{}', MOODS = 'day,night'] = process.argv.slice(2);
fs.mkdirSync(RAW, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`http://127.0.0.1:8765/hollow-crown/?test&quality=${Q}&seed=3`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 90000 });
  await page.evaluate(async () => { await window.__hc.ready; });
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'sela', bot: true, lock: false, seed: 3 }));
  await page.evaluate((d) => { const hc = window.__hc; hc.step(900); hc.command({ type: 'center', on: false }); hc.debug(Object.assign({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null, bars: true }, d)); }, JSON.parse(DBG));
  const structs = await page.evaluate(() => window.__hc.state().structures);
  const e0 = structs.find((s) => s.type === 'crownstone' && s.team === 0);
  for (const mood of MOODS.split(',')) {
    await page.evaluate((m) => { const hc = window.__hc; hc.setMood(m); hc.step(150); hc.command({ type: 'center', on: false }); }, mood);
    await page.evaluate(([x, z]) => { window.__hc.camera(x, z); window.__hc.step(1); }, [e0.x, e0.z]);
    const r = await page.evaluate(() => {
      const hc = window.__hc; hc.render();
      const b64 = (a) => { const u = Uint8Array.from(a); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
      const f = hc.readLowRes(), n = hc.readPass('normal');
      return { w: f.w, h: f.h, fin: b64(f.data), nrm: b64(n.data), st: { mood: hc.state().mood } };
    });
    const name = `base-ember-${mood}`;
    for (const k of ['fin', 'nrm']) fs.writeFileSync(path.join(RAW, `${name}.${k}.raw`), Buffer.from(r[k], 'base64'));
    fs.writeFileSync(path.join(RAW, `${name}.json`), JSON.stringify({ w: r.w, h: r.h, st: r.st }));
  }
  await browser.close();
})();
