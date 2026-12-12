import { createRequire } from 'node:module';
const require = createRequire('/home/user/rouge-warden/qa/browser/package.json');
const { chromium } = require('playwright');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:8765/hollow-crown/?test&quality=low&seed=3');
await p.waitForFunction(() => window.__hc); await p.evaluate(() => window.__hc.ready);
await p.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'sela', bot: true, seed: 3 }));
for (const T of [90, 200, 240, 400, 460]) {
  await p.evaluate((T) => { const t = window.__hc.state().time; window.__hc.step(Math.max(1, Math.round((T - t) * 30))); }, T);
  const r = await p.evaluate(() => {
    const s = window.__hc.state();
    const allies = [...s.heroes.filter((h) => h.team === 0 && h.alive)];
    const vu = s.units; // view units
    const enemyHeroes = s.heroes.filter((h) => h.team === 1 && h.alive);
    const out = enemyHeroes.map((e) => {
      const d = Math.min(...allies.map((a) => Math.hypot(a.x - e.x, a.z - e.z)));
      const drawn = vu.some((u) => u.team === 1 && Math.hypot(u.x - e.x, u.z - e.z) < 0.6 && u.kind === 'hero');
      return { d: +d.toFixed(1), drawn };
    });
    return { t: s.time, out, kinds: [...new Set(vu.map((u) => u.kind))] };
  });
  console.log(JSON.stringify(r));
}
await b.close();
