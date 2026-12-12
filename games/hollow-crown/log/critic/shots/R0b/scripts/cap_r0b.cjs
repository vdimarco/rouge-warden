// CR-motion R0b captures: anim viewer key poses and in-game low-res frames (clash-night, fight).
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const OUT = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0b';
const RAW = OUT + '/raw';
fs.mkdirSync(RAW, { recursive: true });
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
(async () => {
  const b = await chromium.launch({ args: ARGS });
  const errs = [];
  // ---------- anim viewer ----------
  const p = await b.newPage({ viewport: { width: 1280, height: 1000 } });
  p.on('pageerror', (e) => errs.push('viewer: ' + e));
  await p.goto('http://127.0.0.1:8765/hollow-crown/tools/anim.html');
  await p.evaluate(() => window.__anim.ready);
  const seqs = [
    ['mirrow', 'idle', [0]], ['mirrow', 'run', [0]], ['mirrow', 'attackA', [0.4725]],
    ['brannoc', 'attackA', [0, 0.583]], ['brannoc', 'idle', [0]],
    ['mirrow', 'castE', [0.1667, 0.35]],
  ];
  for (const [u, c, ts] of seqs) {
    await p.evaluate(([u, c]) => { window.__anim.select(u, c); window.__anim.pause(); }, [u, c]);
    for (const t of ts) {
      await p.evaluate(([t]) => {
        const L = parseFloat(document.getElementById('info').textContent.match(/: ([\d.]+)s/)[1]);
        const s = document.getElementById('scrub'); s.value = String(Math.round(t / L * 1000)); s.dispatchEvent(new Event('input'));
      }, [t]);
      const tag = `${u}-${c}-${t.toFixed(3)}`;
      await (await p.$('#stick')).screenshot({ path: `${RAW}/stick-${tag}.png` });
      await (await p.$('#model')).screenshot({ path: `${RAW}/model-${tag}.png` });
    }
  }
  await p.screenshot({ path: OUT + '/motion-viewer-page.png' });
  errs.push(...(await p.evaluate(() => window.__anim.errors.slice())).map((e) => 'viewer errors: ' + e));
  await p.close();

  // ---------- game ----------
  const g = await b.newPage({ viewport: { width: 1280, height: 720 } });
  g.on('pageerror', (e) => errs.push('game: ' + e));
  await g.goto('http://127.0.0.1:8765/hollow-crown/?test&quality=low');
  await g.waitForFunction(() => window.__hc, null, { timeout: 60000 }); await g.evaluate(() => window.__hc.ready);
  const dump = async (name) => {
    const r = await g.evaluate(() => { const x = window.__hc.readLowRes(); return { w: x.w, h: x.h, data: x.data }; });
    fs.writeFileSync(`${RAW}/${name}.json`, JSON.stringify(r));
  };
  const info = {};
  for (const scene of ['clash-night', 'fight']) {
    await g.evaluate((s) => window.__hc.scene(s), scene);
    info[scene] = { camera: await g.evaluate(() => window.__hc.cameraInfo()), frames: [] };
    const total = scene === 'clash-night' ? 75 : 20;
    for (let k = 0; k < total; k++) {
      const st = await g.evaluate(() => window.__hc.step(1) && null);
      const fr = await g.evaluate(() => {
        const s = window.__hc.state(), out = { tick: s.tick, units: [] };
        for (const u of s.units) {
          const a = window.__hc.anim(u.id);
          if (!a) continue;
          out.units.push({ id: u.id, unit: a.unit, clip: a.clip, time: a.time, mode: a.mode, x: u.x, z: u.z, p: window.__hc.project(u.x, 0, u.z), springs: a.springs });
        }
        return out;
      });
      info[scene].frames.push(fr);
      await dump(`${scene}-${String(k).padStart(3, '0')}`);
    }
    info[scene].events = await g.evaluate(() => window.__hc.events(0).filter((e) => e.type === 'hit' || e.type === 'attack'));
    info[scene].animEvents = await g.evaluate(() => window.__hc.animEvents(0));
    await g.screenshot({ path: `${OUT}/motion-game-${scene}.png` });
  }
  fs.writeFileSync(`${RAW}/game-info.json`, JSON.stringify(info));
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
