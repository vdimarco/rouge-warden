import { createRequire } from 'node:module';
const require = createRequire('/home/user/rouge-warden/qa/browser/package.json');
const { chromium } = require('playwright');
const SHOTS = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R1/';
const URL0 = 'http://127.0.0.1:8765/hollow-crown/';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const out = (k, v) => console.log(k.padEnd(28), typeof v === 'string' ? v : JSON.stringify(v));
// S3 no webgl2
{
  const p = await b.newPage();
  await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t === 'webgl2' ? null : g.call(this, t, ...a); }; });
  await p.goto(URL0); await p.waitForTimeout(500);
  out('S3 noWebGL2', await p.evaluate(() => ({ text: document.getElementById('fail').textContent, hidden: document.getElementById('fail').hidden, links: [...document.querySelectorAll('a')].map((a) => a.href) })));
  await p.close();
}
// S1 title time (play mode, no ?test)
{
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const t0 = Date.now();
  await p.goto(URL0 + '?quality=low');
  await p.waitForTimeout(3000);
  await p.screenshot({ path: SHOTS + 'a-spec-title-3s.png' });
  out('S1 title shot at 3 s', `${Date.now() - t0} ms after goto`);
  await p.close();
}
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await p.goto(URL0 + '?test&quality=low&seed=5');
await p.waitForFunction(() => window.__hc); await p.evaluate(() => window.__hc.ready); await p.evaluate(() => window.__hc.render());
out('S1 audio before input', await p.evaluate(() => window.__hc.audio()));
await p.click('canvas', { position: { x: 20, y: 20 } }).catch(() => {});
await p.keyboard.press('KeyX'); await p.evaluate(() => window.__hc.step(10));
out('S2 audio after key', await p.evaluate(() => window.__hc.audio()));
out('S2 focus', await p.evaluate(() => window.__hc.ui().filter((w) => /focus|menu/.test(JSON.stringify(w))).slice(0, 3)));
// S4/S5 default match by Enter
const seen = [];
for (let k = 0; k < 30; k++) { const s = await p.evaluate(() => window.__hc.flow().screen); if (seen.at(-1) !== s) seen.push(s); if (s === 'match') break; await p.keyboard.press('Enter'); await p.evaluate(() => window.__hc.step(6)); }
let st = await p.evaluate(() => { const s = window.__hc.state(); const me = s.heroes.find((h) => h.self); return { me, diff: s.difficulty, size: s.size, side: s.player }; });
out('S5 default match', { seen: seen.join('>'), ...st });
// S10 buy boots at fountain
await p.keyboard.press('KeyB'); await p.evaluate(() => { window.__hc.step(2); window.__hc.render(); });
let ui = await p.evaluate(() => window.__hc.ui().filter((w) => /^shop/.test(w.id || '')).map((w) => ({ id: w.id, css: w.css })));
out('S10 shop widgets', ui.map((w) => w.id).join(' ').slice(0, 400));
const boots = ui.find((w) => /item:roadwalker/.test(w.id));
const g0 = await p.evaluate(() => window.__hc.state().heroes.find((h) => h.self).gold);
if (boots) { const c = boots.css; const cx = (c.x ?? c.left) + (c.w ?? c.width) / 2, cy = (c.y ?? c.top) + (c.h ?? c.height) / 2; await p.mouse.click(cx, cy); await p.evaluate(() => { window.__hc.step(2); window.__hc.render(); }); await p.mouse.click(cx, cy); await p.evaluate(() => { window.__hc.step(2); window.__hc.render(); }); }
await p.screenshot({ path: SHOTS + 'a-spec-shop.png' });
st = await p.evaluate(() => window.__hc.state().heroes.find((h) => h.self));
out('S10 after buy', { gold0: g0, gold1: st.gold, items: st.items, cmds: (await p.evaluate(() => window.__hc.commands().slice(-4))) });
await p.keyboard.press('KeyB'); await p.evaluate(() => window.__hc.step(2));
// S16 pause at 0:xx
await p.keyboard.press('Escape'); await p.evaluate(() => { window.__hc.step(2); window.__hc.render(); });
const t1 = await p.evaluate(() => window.__hc.state().time);
await p.evaluate(() => window.__hc.step(90));
const t2 = await p.evaluate(() => window.__hc.state().time);
out('S16 pause', { screen: await p.evaluate(() => window.__hc.flow().screen), simAdvanceWhilePaused: (t2 - t1).toFixed(2), widgets: await p.evaluate(() => window.__hc.ui().map((w) => w.id).filter(Boolean).slice(0, 12)) });
await p.screenshot({ path: SHOTS + 'a-spec-pause.png' });
await p.keyboard.press('Escape'); await p.evaluate(() => window.__hc.step(4));
out('S16 resume', await p.evaluate(() => window.__hc.flow().screen));
// S11 shop out of reach: walk the hero out
const me0 = await p.evaluate(() => window.__hc.state().heroes.find((h) => h.self));
const pt = await p.evaluate(() => window.__hc.project(30, 0, 100));
out('project', pt);
// move order via command API
out('move cmd', await p.evaluate(() => window.__hc.command({ type: 'move', x: 40, z: 90 })));
await p.evaluate(() => window.__hc.step(30 * 12));
const me1 = await p.evaluate(() => window.__hc.state().heroes.find((h) => h.self));
await p.keyboard.press('KeyB'); await p.evaluate(() => { window.__hc.step(2); window.__hc.render(); });
out('S11 far shop', { from: [me0.x.toFixed(1), me0.z.toFixed(1)], to: [me1.x.toFixed(1), me1.z.toFixed(1)], far: await p.evaluate(() => window.__hc.ui().filter((w) => w.id === 'shop:far').length) });
await p.screenshot({ path: SHOTS + 'a-spec-shop-far.png' });
await p.keyboard.press('KeyB'); await p.evaluate(() => window.__hc.step(2));
// S8 not enough mana: cast Q repeatedly at a point
const casts = [];
for (let k = 0; k < 5; k++) {
  const r = await p.evaluate(() => window.__hc.command({ type: 'cast', slot: 0, x: 50, z: 85 }));
  await p.evaluate(() => window.__hc.step(30 * 9));
  const h = await p.evaluate(() => window.__hc.state().heroes.find((x) => x.self));
  casts.push({ r, mana: Math.round(h.mana) });
}
out('S8 casts', casts);
out('S8 cmds', await p.evaluate(() => window.__hc.commands().slice(-6).map((c) => ({ t: c.type, did: c.did, slot: c.slot }))));
// S14 night falls: step to 2:31
let tt = await p.evaluate(() => window.__hc.state().time);
await p.evaluate((n) => window.__hc.step(n), Math.max(1, Math.round((151 - tt) * 30)));
await p.evaluate(() => window.__hc.render());
out('S14 at', await p.evaluate(() => window.__hc.state().time));
out('S14 banner widgets', await p.evaluate(() => window.__hc.ui().filter((w) => /banner/.test(w.id || '')).map((w) => w.id + ':' + (w.text || w.label || ''))));
await p.screenshot({ path: SHOTS + 'a-spec-night-2m31.png' });
out('errors', errors.slice(0, 5));
await b.close();
