import { createRequire } from 'node:module';
const require = createRequire('/home/user/rouge-warden/qa/browser/package.json');
const { chromium } = require('playwright');
const SHOTS = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R1/';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const out = (k, v) => console.log(k.padEnd(24), typeof v === 'string' ? v : JSON.stringify(v));
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:8765/hollow-crown/?test&quality=low&seed=5');
await p.waitForFunction(() => window.__hc); await p.evaluate(() => window.__hc.ready); await p.evaluate(() => window.__hc.render());
await p.keyboard.press('KeyX');
for (let k = 0; k < 6; k++) { await p.evaluate(() => window.__hc.step(15)); }
out('S2 audio title 3s', await p.evaluate(() => window.__hc.audio()));
await p.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', seed: 5 }));
await p.evaluate(() => window.__hc.step(30));
out('S2 audio match', await p.evaluate(() => window.__hc.audio()));
await p.keyboard.press('Control+KeyQ'); await p.evaluate(() => window.__hc.step(3));
out('levelQ', await p.evaluate(() => window.__hc.commands().slice(-2)));
await p.evaluate(() => window.__hc.command({ type: 'move', x: 30, z: 100 })); await p.evaluate(() => window.__hc.step(300));
const casts = [];
for (let k = 0; k < 4; k++) {
  const before = await p.evaluate(() => window.__hc.state().heroes.find((x) => x.self).mana);
  await p.keyboard.press('KeyQ'); await p.evaluate(() => window.__hc.step(1));
  await p.mouse.click(700, 330); // point target click
  await p.evaluate(() => window.__hc.step(3)); await p.evaluate(() => window.__hc.render());
  if (k === 3) await p.screenshot({ path: SHOTS + 'a-spec-nomana.png' });
  await p.evaluate(() => window.__hc.step(30 * 10));
  const after = await p.evaluate(() => window.__hc.state().heroes.find((x) => x.self).mana);
  casts.push([Math.round(before), Math.round(after)]);
}
out('S8 mana before/after', casts);
out('S8 cmds', await p.evaluate(() => window.__hc.commands().slice(-6).map((c) => ({ t: c.type, src: c.src, did: c.did }))));
out('S8 events', await p.evaluate(() => window.__hc.events(0).filter((e) => /cast|fail|error/i.test(e.type)).slice(-5)));
await b.close();
