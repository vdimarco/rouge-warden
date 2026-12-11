// Boss lair look, casts by key in a fight, and the landscape phone HUD.
import { open, SHOTS, fmt, chromium } from './common.mjs';
const { b, page, errors } = await open(1280, 720, 'low', 4);
await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'wren', bot: true, seed: 4 }));
for (let i = 0; i < 16; i++) await page.evaluate(() => window.__hc.step(900));
const info = await page.evaluate(() => { const s = window.__hc.state(); const big = s.units.filter((u) => u.team > 1 && u.hp > 2000).map((u) => ({ id: u.id, kind: u.kind, model: u.model, hp: u.hp, x: u.x, z: u.z })); return { t: s.time, big, cycle: s.cycleInfo }; });
console.log('boss', JSON.stringify(info));
if (info.big.length) {
  const B = info.big[0];
  await page.evaluate(() => window.__hc.command({ type: 'center', on: false }));
  await page.evaluate(([x, z]) => window.__hc.camera(x, z), [B.x, B.z]);
  await page.evaluate(() => window.__hc.render());
  await page.screenshot({ path: SHOTS + `b-lair-${fmt(info.t).replace(':', 'm')}.png` });
  await page.evaluate(() => window.__hc.setTime && window.__hc.setTime(0));
}
// casting by key in the live fight: Wren, step until a hero is near an enemy hero
await page.evaluate(() => window.__hc.command({ type: 'center', on: true }));
let casted = 0;
for (let i = 0; i < 200 && casted < 3; i++) {
  const s = await page.evaluate(() => { window.__hc.step(10); const s = window.__hc.state(); const me = s.heroes.find((h) => h.self); const foe = s.heroes.filter((h) => h.team !== me.team && h.alive).map((h) => ({ ...h, d: Math.hypot(h.x - me.x, h.z - me.z) })).sort((a, b) => a.d - b.d)[0]; return { t: s.time, me, foe }; });
  if (s.me.alive && s.foe && s.foe.d < 6) {
    const ci = await page.evaluate(() => window.__hc.cameraInfo());
    const p = await page.evaluate(([x, z]) => window.__hc.project(x, 0, z), [s.foe.x, s.foe.z]);
    const m = (ci.lowRes[0] - 1280 / ci.scale) / 2;
    await page.mouse.move((p[0] - m) * ci.scale, (p[1] - m) * ci.scale);
    const key = ['KeyQ', 'KeyW', 'KeyR'][casted];
    await page.keyboard.press(key);
    await page.evaluate(() => window.__hc.step(6));
    await page.screenshot({ path: SHOTS + `b-cast-${key}-${fmt(s.t).replace(':', 'm')}.png` });
    const last = await page.evaluate(() => window.__hc.commands().filter((c) => c.type === 'cast').slice(-1)[0]);
    console.log('cast', key, fmt(s.t), 'd', s.foe.d.toFixed(1), JSON.stringify(last && last.did));
    casted++;
  }
}
await b.close();
// phone landscape HUD
const b2 = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ph = await b2.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await ph.goto('http://127.0.0.1:8765/hollow-crown/?test&quality=low&seed=3');
await ph.waitForFunction(() => window.__hc, null, { timeout: 90000 }); await ph.evaluate(() => window.__hc.ready);
await ph.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'sela', bot: true, seed: 3 }));
await ph.evaluate(() => window.__hc.step(900));
await ph.evaluate(() => window.__hc.step(30));
await ph.screenshot({ path: SHOTS + 'b-phone-844x390.png' });
const w = await ph.evaluate(() => window.__hc.ui().filter((w) => /touch|item|ability|slot/i.test(String(w.id))).map((w) => [w.id, Math.round(w.css.x), Math.round(w.css.y), Math.round(w.css.w), Math.round(w.css.h)]));
console.log('phone widgets', JSON.stringify(w));
await b2.close();
console.log('errors', errors.length, JSON.stringify(errors.slice(0, 3)));
