// CR-style R1 captures: map check scenes (High and Low), a live bot match, title.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const OUT = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R1';
const RAW = OUT + '/raw';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SCENES = (process.env.SCENES || 'match-lane-dusk,match-clash-night,match-day').split(',');
(async () => {
  const b = await chromium.launch({ args: ARGS });
  const errs = [];
  async function open(q) {
    const g = await b.newPage({ viewport: { width: 1280, height: 720 } });
    g.on('pageerror', (e) => errs.push('pageerror ' + e));
    g.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await g.goto(`http://127.0.0.1:8765/hollow-crown/?test&quality=${q}&seed=1`);
    await g.waitForFunction(() => window.__hc, null, { timeout: 60000 });
    await g.evaluate(() => window.__hc.ready);
    return g;
  }
  const grab = (g, extra) => g.evaluate((extra) => {
    const hc = window.__hc;
    const flip = (r) => { const w = r.w, h = r.h, out = new Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w * 4; x++) out[y * w * 4 + x] = r.data[(h - 1 - y) * w * 4 + x]; return out; };
    const o = {};
    const fin = hc.readLowRes(); o.w = fin.w; o.h = fin.h; o.fin = flip(fin);
    o.nor = flip(hc.readPass('normal')); o.edg = flip(hc.readPass('edges'));
    try { o.alb = flip(hc.readPass('albedo')); } catch (e) {}
    o.lights = hc.lights ? hc.lights() : [];
    if (extra) {
      hc.debug({ lights: false }); hc.render(); o.off = flip(hc.readLowRes());
      hc.debug({ lights: true, palette: false }); hc.render(); o.raw = flip(hc.readLowRes());
      hc.debug({ palette: true }); hc.render();
    }
    const st = hc.state();
    o.units = (st.units || []).map((u) => ({ i: u.id, kind: u.kind, team: u.team, x: u.x, z: u.z, def: u.def || u.type || u.unit, hero: u.heroId || u.hero }));
    o.heroes = st.heroes; o.mood = st.mood; o.time = st.time;
    o.cam = hc.cameraInfo();
    return o;
  }, extra);
  // 1. check scenes
  for (const q of ['high', 'low']) {
    const g = await open(q);
    for (const s of SCENES) {
      await g.evaluate((s) => { const hc = window.__hc; hc.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null, hud: false }); hc.scene(s); hc.step(45); hc.render(); }, s);
      await g.screenshot({ path: `${OUT}/${s}-${q}-1280x720.png` });
      const d = await grab(g, q === 'high');
      fs.writeFileSync(`${RAW}/${s}-${q}.json`, JSON.stringify(d));
      console.log(s, q, d.w, d.h, 'units', d.units.length, 'lights', d.lights.length, 'mood', d.mood);
    }
    if (q === 'high') {
      for (const m of ['dawn', 'night']) {
        await g.evaluate((m) => { const hc = window.__hc; hc.scene('match-lane-dusk'); hc.setMood(m); hc.step(45); hc.render(); }, m);
        await g.screenshot({ path: `${OUT}/match-lane-${m}-high-1280x720.png` });
        fs.writeFileSync(`${RAW}/match-lane-${m}-high.json`, JSON.stringify(await grab(g, true)));
      }
    }
    await g.close();
  }
  // 2. live match, High, with HUD
  const g = await open('high');
  const st0 = await g.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', bot: true, seed: 1 }));
  const marks = [90, 240, 480, 720];
  let k = 0;
  for (;;) {
    const s = await g.evaluate(() => { window.__hc.step(150); const s = window.__hc.state(); return { screen: s.screen, time: s.time, mood: s.mood }; });
    if (k < marks.length && s.time >= marks[k]) {
      await g.evaluate(() => window.__hc.render());
      await g.screenshot({ path: `${OUT}/live-${String(Math.round(s.time)).padStart(4, '0')}s-${s.mood}-high-1280x720.png` });
      const d = await grab(g, false);
      fs.writeFileSync(`${RAW}/live-${k}.json`, JSON.stringify(d));
      console.log('live', s.time, s.mood, 'units', d.units.length);
      k++;
    }
    if (k >= marks.length || s.screen === 'result') break;
  }
  await g.close();
  // 3. title
  const t = await open('high');
  await t.evaluate(() => window.__hc.render());
  await t.screenshot({ path: `${OUT}/title-high-1280x720.png` });
  await t.close();
  console.log('errors', JSON.stringify(errs.slice(0, 10)), errs.length);
  await b.close();
})();
