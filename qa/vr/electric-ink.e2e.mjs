// Render actual frames on a chained phone swing, including the no-motion cases.
import assert from 'node:assert/strict';
import { newPage, open, close, watchdog, SHOTS } from './lib.mjs';
watchdog(150000, 'electric ink');
const page = await newPage({ width: 844, height: 390 });
await page.addInitScript(() => {
  window.AudioContext = window.webkitAudioContext = undefined;
  Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
  window.DeviceOrientationEvent.requestPermission = () => Promise.resolve('denied');
  window.DeviceMotionEvent.requestPermission = () => Promise.resolve('denied');
});
try {
  await open(page, '?nosw&skipintro');
  await page.waitForFunction(() => G.viewDone);
  await page.locator('#playFlat').click();
  await page.waitForFunction(() => G.state === 'play');
  await page.evaluate(() => { G.test.hold(true); G.renderer.setAnimationLoop(null); G.test.step(1 / 60, 2); });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 640, y: 170, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const arc = await page.evaluate(() => {
    G.game.skipTutorial();
    G.test.settings({ verse: 'full' });
    const ink = G.scene.getObjectByName('shoe-ink');
    const start = ink.visible;
    for (let f = 0; f < 720; f++) {
      if (G.P.ropes[1].state === 'idle' && f % 10 === 0) G.desktop.mobile.tap(1);
      G.test.step(1 / 60, 1);
      const v = G.P.vel;
      if (ink.visible && Math.hypot(v.x,v.y,v.z) > 23 && f > 100) {
        G.test.render();
        const pos = ink.geometry.attributes.position;
        return { start, drawn: ink.visible, finite: pos.array.every(Number.isFinite),
          length: G.hero.feet[0].clone().fromBufferAttribute(pos, 32).distanceTo(G.hero.feet[0]) };
      }
    }
  });
  assert(arc && !arc.start && arc.drawn && arc.finite && arc.length > 1, JSON.stringify(arc));
  if (SHOTS) await page.screenshot({ path: SHOTS + '/arc.png' });
  for (const verse of ['calm', 'off']) {
    assert.equal(await page.evaluate(mode => {
      G.test.settings({ verse: mode });
      G.test.step(1 / 60, 1);
      G.test.render();
      return G.scene.getObjectByName('shoe-ink').visible;
    }, verse), false);
  }
  assert.deepEqual(page.errors, []);
  console.log('PASS electric ink', arc);
} finally { await close(); }
