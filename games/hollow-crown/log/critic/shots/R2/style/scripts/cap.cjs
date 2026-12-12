// R2 CR-style capture: A-01 framing (crossing and Crown ring) at 4 moods, an Emberhold and a Veilwood base,
// and a live fight. Saves 1280x720 screenshots (HUD on) and raw low-res final + normal passes for an.py.
// NODE_PATH=/opt/node22/lib/node_modules node cap.cjs <outShots> <rawDir> [quality]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [OUT, RAW, Q = 'low'] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(RAW, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:8765/hollow-crown/?test&quality=${Q}&seed=3`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 90000 });
  await page.evaluate(async () => { await window.__hc.ready; });
  async function dump(name) {
    const r = await page.evaluate(() => {
      const hc = window.__hc; hc.render();
      const b64 = (a) => { const u = Uint8Array.from(a); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
      const f = hc.readLowRes(), n = hc.readPass('normal'), e = hc.readPass('edges');
      return { w: f.w, h: f.h, fin: b64(f.data), nrm: b64(n.data), edg: b64(e.data), st: { mood: hc.state().mood, time: hc.state().time }, cam: hc.cameraInfo() };
    });
    for (const k of ['fin', 'nrm', 'edg']) fs.writeFileSync(path.join(RAW, `${name}.${k}.raw`), Buffer.from(r[k], 'base64'));
    fs.writeFileSync(path.join(RAW, `${name}.json`), JSON.stringify({ w: r.w, h: r.h, st: r.st, cam: r.cam }));
    await page.screenshot({ path: path.join(OUT, `${name}-${Q}-1280x720.png`) });
    console.log(name, JSON.stringify(r.st));
  }
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'sela', bot: true, lock: false, seed: 3 }));
  await page.evaluate(() => { const hc = window.__hc; hc.step(900); hc.command({ type: 'center', on: false }); hc.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null, bars: true }); });
  const structs = await page.evaluate(() => window.__hc.state().structures);
  fs.writeFileSync(path.join(RAW, 'structures.json'), JSON.stringify(structs));
  const core = (team) => structs.filter((s) => s.team === team).sort((a, b) => (Math.hypot(a.x - (team ? 128 : 0), a.z - (team ? 0 : 128))) - (Math.hypot(b.x - (team ? 128 : 0), b.z - (team ? 0 : 128))))[0];
  const e0 = structs.find((s) => s.type === 'crownstone' && s.team === 0), v1 = structs.find((s) => s.type === 'crownstone' && s.team === 1);
  console.log('cores', JSON.stringify(e0), JSON.stringify(v1));
  for (const mood of ['dawn', 'day', 'dusk', 'night']) {
    await page.evaluate((m) => { const hc = window.__hc; hc.setMood(m); hc.step(150); hc.command({ type: 'center', on: false }); }, mood);
    await page.evaluate(() => { window.__hc.camera(64, 63.2); window.__hc.step(1); }); await dump(`ring-${mood}`);
    await page.evaluate(([x, z]) => { window.__hc.camera(x, z); window.__hc.step(1); }, [e0.x, e0.z]); await dump(`base-ember-${mood}`);
    await page.evaluate(([x, z]) => { window.__hc.camera(x, z); window.__hc.step(1); }, [v1.x, v1.z]); await dump(`base-veil-${mood}`);
  }
  // Live fight: densest mixed cluster from 1:00 to 7:00 of match time.
  let best = null;
  for (let k = 0; k < 24; k++) {
    const c = await page.evaluate(() => {
      const hc = window.__hc; hc.step(450);
      const s = hc.state(); const u = s.units || [];
      let b = null;
      for (const a of u) {
        let n0 = 0, n1 = 0, nh = 0;
        for (const o of u) if (Math.hypot(o.x - a.x, o.z - a.z) < 6) { if (o.team === 0) n0++; else if (o.team === 1) n1++; if (o.kind === 'hero') nh++; }
        const sc = Math.min(n0, n1) * 2 + nh;
        if (!b || sc > b.sc) b = { sc, x: a.x, z: a.z, n0, n1, nh };
      }
      return { b, time: s.time, n: u.length, keys: Object.keys(s) };
    });
    if (k === 0) console.log('state keys', c.keys, c.n);
    if (c.b && (!best || c.b.sc > best.b.sc)) {
      best = c;
      await page.evaluate(([x, z]) => { const hc = window.__hc; hc.command({ type: 'center', on: false }); hc.camera(x, z); }, [c.b.x, c.b.z]);
      await dump('fight-live');
      fs.writeFileSync(path.join(RAW, 'fight-live.cluster.json'), JSON.stringify(c));
      console.log('fight', JSON.stringify(c.b), c.time);
    }
  }
  console.log('errors', errors.length, errors.slice(0, 3));
  await browser.close();
})();
