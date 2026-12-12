// CR-motion R1 captures: anim viewer, then a live bot match (Brannoc, seed 1) stepped one tick per frame.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const OUT = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R1';
const RAW = OUT + '/raw' + (process.env.TAG || ''); fs.mkdirSync(RAW, { recursive: true });
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
(async () => {
  const b = await chromium.launch({ args: ARGS });
  const errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 1000 } });
  p.on('pageerror', (e) => errs.push('viewer: ' + e));
  await p.goto('http://127.0.0.1:8765/hollow-crown/tools/anim.html');
  await p.evaluate(() => window.__anim.ready);
  for (const [u, c] of [['brannoc', 'attackA'], ['wren', 'castQ']]) {
    await p.evaluate(([u, c]) => { window.__anim.select(u, c); }, [u, c]);
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${OUT}/motion-viewer-${u}-${c}.png` });
  }
  await p.close();
  const g = await b.newPage({ viewport: { width: 1280, height: 720 } });
  g.on('pageerror', (e) => errs.push('game: ' + e));
  g.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await g.goto('http://127.0.0.1:8765/hollow-crown/?test&quality=low');
  await g.waitForFunction(() => window.__hc, null, { timeout: 90000 }); await g.evaluate(() => window.__hc.ready);
  const st = await g.evaluate(() => window.__hc.start({ hero: 'brannoc', side: 'emberhold', bot: true, seed: 1 }));
  const FROM = +(process.env.FROM || 5400), N = +(process.env.N || 120);
  for (let t = 0; t < FROM; t += 300) await g.evaluate((n) => { window.__hc.step(n); return null; }, Math.min(300, FROM - t));
  const zoom = await g.evaluate(() => window.__hc.setZoom(+1e9));
  const info = { start: st, zoom, frames: [] };
  for (let k = 0; k < N; k++) {
    const fr = await g.evaluate(() => {
      window.__hc.step(1);
      const s = window.__hc.state(), out = { tick: s.tick, cam: window.__hc.cameraInfo(), units: [] };
      for (const u of s.units) {
        if (u.kind === 'structure') continue;
        const a = window.__hc.anim(u.id & 4095);
        if (!a) continue;
        out.units.push({ id: u.id, kind: u.kind, model: u.model, team: u.team, clip: a.clip, time: +a.time.toFixed(3), mode: a.mode, x: u.x, z: u.z, yaw: u.yaw, p: window.__hc.project(a.x, 0, a.z) });
      }
      const x = window.__hc.readLowRes(); out.w = x.w; out.h = x.h; out.data = x.data;
      return out;
    });
    fs.writeFileSync(`${RAW}/m-${String(k).padStart(3, '0')}.json`, JSON.stringify({ w: fr.w, h: fr.h, data: fr.data }));
    delete fr.data; info.frames.push(fr);
    if (k % 30 === 0) await g.screenshot({ path: `${OUT}/motion-match${process.env.TAG || ''}-${String(k).padStart(3, '0')}.png` });
  }
  info.events = await g.evaluate(() => window.__hc.events(0).filter((e) => /cast|attack|kill|hit/.test(e.type)).slice(-400));
  info.animEvents = await g.evaluate(() => window.__hc.animEvents(0));
  fs.writeFileSync(`${RAW}/match-info.json`, JSON.stringify(info));
  console.log('errors', JSON.stringify(errs), 'zoom', zoom, 'frames', info.frames.length);
  await b.close();
})();
