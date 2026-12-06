const { chromium } = require('/opt/node-tools/node_modules/playwright');
const OUT = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0a';
const RAW = '/tmp/claude-0/s/880271028283/scratchpad/cr/raw';
require('fs').mkdirSync(RAW, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 1000 } });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/hollow-crown/tools/anim.html');
  await p.evaluate(() => window.__anim.ready);
  await p.screenshot({ path: OUT + '/viewer-brannoc-run-live.png' });
  const seqs = [
    ['mirrow', 'run', [0, 1/12, 2/12, 3/12, 4/12, 5/12]],
    ['mirrow', 'attackA', [0, 0.25, 0.4167, 0.4725, 0.5, 0.6]],
    ['brannoc', 'attackA', [0, 0.417, 0.5, 0.583, 0.667, 0.9]],
    ['sela', 'idle', [0, 0.5, 1.0]],
    ['oriel', 'castE', [0, 0.18, 0.4]],
    ['sparkslinger', 'attack', [0.15, 0.2, 0.25, 0.3, 0.35, 0.42]],
    ['cindermaw', 'run', [0, 0.3, 0.6, 0.9]],
    ['bellows-ram', 'walk', [0, 0.2, 0.4]],
    ['gorrum', 'run', [0, 0.1667, 0.3333, 0.5]],
    ['wren', 'castQ', [0, 0.1667, 0.3]],
  ];
  for (const [u, c, ts] of seqs) {
    await p.evaluate(([u, c]) => { window.__anim.select(u, c); window.__anim.pause(); }, [u, c]);
    const L = await p.evaluate(() => 1);
    for (const t of ts) {
      await p.evaluate(([u, c, t]) => {
        const s = document.getElementById('scrub'); const len = window.__anim.state(); // length via clip select
        const clipLen = window.__animLen || null;
        s.value = String(Math.round(t * 1000)); // set below with length scaling
      }, [u, c, t]);
      // scrub expects per-mille of clip length
      const len = await p.evaluate(([u, c]) => { const st = window.__anim.state(); return null; }, [u, c]);
      await p.evaluate(([t]) => {
        const sel = document.getElementById('clip'); const info = document.getElementById('info').textContent;
        const L = parseFloat(info.match(/: ([\d.]+)s/)[1]);
        const s = document.getElementById('scrub'); s.value = String(Math.round(t / L * 1000)); s.dispatchEvent(new Event('input'));
      }, [t]);
      const tag = `${u}-${c}-${t.toFixed(3)}`;
      await (await p.$('#stick')).screenshot({ path: `${RAW}/stick-${tag}.png` });
      await (await p.$('#model')).screenshot({ path: `${RAW}/model-${tag}.png` });
    }
  }
  // full page with mirrow, reference panel
  await p.evaluate(() => { window.__anim.select('mirrow', 'attackA'); window.__anim.pause(); const s = document.getElementById('scrub'); s.value = String(Math.round(0.4725 / 1.35 * 1000)); s.dispatchEvent(new Event('input')); });
  await p.screenshot({ path: OUT + '/viewer-mirrow-attackA-impact.png', fullPage: true });
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
