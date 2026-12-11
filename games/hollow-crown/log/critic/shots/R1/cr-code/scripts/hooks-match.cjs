// CR-code R1: do the ARCHITECTURE 6 hooks act on the live match? spawn, kill, level, setTime, setMood.
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://127.0.0.1:8765/hollow-crown/?test&quality=low&seed=3');
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await page.evaluate(() => window.__hc.ready);
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', bot: true, seed: 3 }));
  await page.evaluate(() => window.__hc.step(300));
  const r = await page.evaluate(() => {
    const hc = window.__hc, out = {};
    const simCount = () => window.__hc.state().match.ticks; // placeholder
    const s0 = hc.state(); out.units0 = s0.units.length;
    let id; try { id = hc.spawn('kilnguard', 1, 64, 64); out.spawnRet = id; } catch (e) { out.spawnErr = String(e); }
    hc.step(1); const s1 = hc.state(); out.units1 = s1.units.length;
    out.spawnedInState = s1.units.some((u) => u.id === id);
    const enemy = s1.heroes.find((h) => h.team === 1 && h.alive);
    try { hc.kill(enemy.id); } catch (e) { out.killErr = String(e); }
    hc.step(2); const s2 = hc.state(); out.killedHeroAlive = s2.heroes.find((h) => h.id === enemy.id).alive;
    out.level = hc.level(3);
    const t0 = hc.state().time; try { hc.setTime(240); } catch (e) { out.setTimeErr = String(e); } hc.step(1); out.timeBefore = t0; out.timeAfterSetTime240 = hc.state().time;
    try { hc.setMood('night'); } catch (e) { out.setMoodErr = String(e); } hc.step(1); out.moodAfterSetMoodNight = hc.state().mood;
    return out;
  });
  console.log(JSON.stringify({ ...r, errors }, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
