// The shop in the world (playtest follow-up 2026-12-14: the shop wagon was never drawn, the same gap as the
// fountain's: the view mirror skipped the SHOP mask). Headless Chromium with SwiftShader. A 3v3 match (seed 4,
// Brannoc, Emberhold) at 1280x720 (mouse), 390x844 and 844x390 (DPR 2, touch).
// Run (site served): NODE_PATH=qa/browser/node_modules node qa/hollow-crown/shop-world.e2e.mjs
//   (where that Playwright does not match the installed browser, NODE_PATH=/opt/node22/lib/node_modules)
// Env: SITE_URL, SIZES=1280x720,390x844,844x390, SHOTS=<dir> (the wagon with its sign, the open shop).
// Checks per size:
//  model    both shops are in the view world (their models are drawn): a structure with a shop model at each of the
//           rules' shop spots, with no health bar (the scene's NO_BAR names both shop models); with the player's wagon hidden for one frame, at least
//           WAGON_MIN low-res pixels round its spot change (so it is really drawn)
//  minimap  the HUD's minimap lists both shops as kind 'shop' (the coin icon)
//  sign     near the own shop with gold for the next pick: the shop sign shows, inside the safe area and off the HUD
//           blocks; with no gold, or far from the shop, it does not show
//  open     desktop: a left click on the wagon opens the shop, and a click on the sign does too; touch: a tap on the
//           wagon opens the shop. No move or attack order goes to the hero.
//  card     desktop: hovering the wagon shows its card, 'Shop' with what it does
//  safe     a right click (desktop) or a tap (touch) on the enemy shop gives no attack order
//  errors   no page errors
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || '';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ALL = {
  '1280x720': { width: 1280, height: 720, dpr: 1, touch: false },
  '390x844': { width: 390, height: 844, dpr: 2, touch: true },
  '844x390': { width: 844, height: 390, dpr: 2, touch: true },
};
const SIZES = (process.env.SIZES || '1280x720,390x844,844x390').split(',').map((n) => ({ name: n, ...ALL[n] }));
const WAGON_MIN = 40;

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP: playwright not found (' + e.message + ')'); process.exit(0); }
const browser = await chromium.launch({ args: ARGS });
for (const S of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${SITE}/hollow-crown/?test&quality=medium&pixels=fine`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await page.evaluate(async () => {
    const hc = window.__hc, app = window.__hcApp;
    await hc.ready;
    await hc.start({ hero: 'brannoc', side: 'emberhold', seed: 4 });
    app.camera.setReducedMotion(true);
    for (let k = 0; k < 10; k++) hc.step(3);
    app.st.hint = null; app.st.itemHint = null; app.st.overlay = null;
    hc.setMood('day'); hc.step(1); hc.render();
    // near the own wagon (4 tiles off, so the hero does not hide it), the camera on the hero
    window.__nearShop = () => {
      const m = app.match, f = m.ctx.world.f, i = m.player.id & 4095, Sh = app.st.shops[m.player.team];
      f.x[i] = Sh[0] + 3; f.z[i] = Sh[1] - 3; f.hp[i] = f.hpMax[i];
      app.st.hint = null; app.st.itemHint = null; app.st.overlay = null; app.st.lowHint = null;
      app.camera.setFollowing(true);
      for (let k = 0; k < 3; k++) hc.step(1);
      hc.render(); hc.render();
      return Sh;
    };
    window.__setGold = (g) => { const m = app.match, h = m.rules.heroInfo(m.player.id); m.rules.giveGold(m.player.id, g - (h.gold | 0)); app.st.hud && app.st.hud.update && null; };
  });
  const tag = S.name;

  await check(`${tag} model: both shops are drawn, with no health bar`, async () => {
    const r = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, mf = app.mirror.f, m = app.match;
      const Sh = window.__nearShop();
      const found = [];
      for (const sp of app.st.shops) {
        let hit = null;
        for (let i = 0; i < app.mirror.count; i++) if (mf.alive[i] && /^shop-/.test(mf.model[i] || '') && Math.hypot(mf.x[i] - sp[0], mf.z[i] - sp[1]) < 0.1) hit = { i, model: mf.model[i], kind: mf.kind[i], team: mf.team[i] };
        found.push(hit);
      }
      // hide the own wagon for one frame: the pixels round its spot must change
      const own = found[m.player.team];
      let diff = 0, n = 0;
      if (own) {
        const on = hc.readLowRes();
        mf.alive[own.i] = 0; hc.render(); const off = hc.readLowRes(); mf.alive[own.i] = 1; hc.render();
        const c = hc.project(Sh[0], app.map.heightAt(Sh[0], Sh[1]) + 1, Sh[1]);
        for (let dy = -14; dy <= 14; dy++) for (let dx = -14; dx <= 14; dx++) {
          const px = Math.round(c[0]) + dx, py = Math.round(c[1]) + dy;
          if (px < 0 || py < 0 || px >= on.w || py >= on.h) continue;
          const o = ((on.h - 1 - py) * on.w + px) * 4; n++;
          if (Math.abs(on.data[o] - off.data[o]) + Math.abs(on.data[o + 1] - off.data[o + 1]) + Math.abs(on.data[o + 2] - off.data[o + 2]) > 24) diff++;
        }
      }
      return { found, diff, n, team: m.player.team };
    });
    // no bar: the scene's NO_BAR list names both shop models (read from the served source)
    const src = await page.evaluate(() => fetch('/hollow-crown/game/view/scene.js').then((x) => x.text()));
    const nb = (src.match(/const NO_BAR = \{[^}]*\}/) || [''])[0];
    assert(/'shop-emberhold'/.test(nb) && /'shop-veilwood'/.test(nb), 'NO_BAR does not list the shop models: ' + nb);
    assert(r.found.every((h) => h && h.kind === 'structure'), 'shops in the view world: ' + JSON.stringify(r.found));
    assert(r.found[r.team].team === r.team, 'own shop team: ' + JSON.stringify(r.found));
    assert(r.diff >= WAGON_MIN, `the own wagon changes ${r.diff} of ${r.n} pixels round its spot (need ${WAGON_MIN})`);
    return `${r.found.map((h) => h.model).join(', ')}; ${r.diff} px drawn round the own wagon`;
  });

  await check(`${tag} minimap: both shops have the coin icon`, async () => {
    const r = await page.evaluate(() => window.__hcApp.st.hud.m.minimap.structures.filter((s) => s.kind === 'shop').length);
    assert(r === 2, 'shops on the minimap: ' + r);
  });

  await check(`${tag} sign: shows near the shop with gold to spend, not without gold or far away`, async () => {
    const r = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, m = app.match, f = m.ctx.world.f, i = m.player.id & 4095;
      const L = app.st.layout, Sa = L.safe;
      window.__setGold(3000); window.__nearShop(); hc.step(6); hc.render();
      const s1 = app.st.shopSign ? { ...app.st.shopSign } : null;
      let clash = null;
      const out = app.st.hudOut;
      if (s1 && out && out.rects) for (const k in out.rects) {
        const q = out.rects[k];
        if (k === 'feed' || k === 'banner' || k === 'cancel' || !q || !q.w) continue;
        if (s1.x + s1.w > q.x && s1.x < q.x + q.w && s1.y + s1.h > q.y && s1.y < q.y + q.h) clash = k;
      }
      const inside = s1 && s1.x >= Sa.x && s1.y >= Sa.y && s1.x + s1.w <= Sa.x + Sa.w && s1.y + s1.h <= Sa.y + Sa.h;
      window.__setGold(0); hc.step(6); hc.render(); hc.render();
      const s2 = !!app.st.shopSign;
      window.__setGold(3000);
      f.x[i] = 40; f.z[i] = 90; hc.step(6); hc.render(); hc.render();
      const s3 = !!app.st.shopSign;
      window.__nearShop(); hc.step(6); hc.render();
      return { s1, inside, clash, poor: s2, far: s3 };
    });
    assert(r.s1, 'no sign near the shop with 3000 gold');
    assert(r.inside, 'sign outside the safe area: ' + JSON.stringify(r.s1));
    assert(!r.clash, 'sign over the HUD block ' + r.clash);
    assert(!r.poor, 'sign shows with no gold');
    assert(!r.far, 'sign shows far from the shop');
    return `sign at ${r.s1.x},${r.s1.y} ${r.s1.w}x${r.s1.h} (UI px)`;
  });
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.evaluate(() => { window.__setGold(3000); window.__nearShop(); window.__hc.step(6); window.__hc.render(); });
    await page.screenshot({ path: path.join(SHOTS, `after-shop-${tag}.png`) });
  }

  await check(`${tag} open: ${S.touch ? 'a tap on' : 'a left click on'} the wagon opens the shop`, async () => {
    const pt = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, m = app.match;
      const Sh = window.__nearShop();
      window.__orders = [];
      const q0 = window.__q0 = m.queue;
      m.queue = (o) => { window.__orders.push(o.type); return q0.call(m, o); };
      return hc.toCss(Sh[0], Sh[1], 1.2);
    });
    if (S.touch) await page.touchscreen.tap(pt[0], pt[1]);
    else { await page.mouse.move(pt[0], pt[1]); await page.evaluate(() => { window.__hc.step(1); window.__hc.render(); }); await page.mouse.click(pt[0], pt[1]); }
    const r = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, m = app.match;
      hc.step(2); hc.render();
      const out = { overlay: app.st.overlay, orders: window.__orders.slice(), opened: app.events.since(0).filter((e) => e.type === 'shopOpen').length, last: JSON.stringify(app.events.since(0).slice(-4)) };
      m.queue = window.__q0;
      return out;
    });
    if (SHOTS && r.overlay === 'shop') await page.screenshot({ path: path.join(SHOTS, `after-open-${tag}.png`) });
    await page.evaluate(() => { window.__hcApp.st.overlay = null; });
    assert(r.overlay === 'shop', 'overlay after the click: ' + r.overlay + ', orders: ' + r.orders.join(',') + ', last: ' + r.last);
    assert(!r.orders.includes('move') && !r.orders.includes('attack'), 'orders: ' + r.orders.join(','));
    return `${r.opened} shopOpen event(s)`;
  });

  if (!S.touch) {
    await check(`${tag} open: a click on the shop sign opens the shop`, async () => {
      const pt = await page.evaluate(() => {
        const hc = window.__hc, app = window.__hcApp;
        window.__setGold(3000); window.__nearShop(); hc.step(6); hc.render();
        const s = app.st.shopSign, L = app.st.layout;
        if (!s) return null;
        const c = L.cssRect(s);
        return [c.x + c.w / 2, c.y + c.h / 2];
      });
      assert(pt, 'no sign');
      await page.mouse.move(pt[0], pt[1]);
      await page.evaluate(() => { window.__hc.step(1); window.__hc.render(); });
      await page.mouse.down(); await page.evaluate(() => window.__hc.render()); await page.mouse.up();
      const r = await page.evaluate(() => { const hc = window.__hc; hc.render(); hc.step(1); hc.render(); return window.__hcApp.st.overlay; });
      await page.evaluate(() => { window.__hcApp.st.overlay = null; });
      assert(r === 'shop', 'overlay after the sign click: ' + r);
    });

    await check(`${tag} card: hovering the wagon shows the shop card`, async () => {
      const pt = await page.evaluate(() => { const Sh = window.__nearShop(); return window.__hc.toCss(Sh[0], Sh[1], 1.2); });
      await page.mouse.move(pt[0], pt[1]);
      const r = await page.evaluate(() => { const hc = window.__hc; hc.step(1); hc.render(); const c = window.__hcApp.st.card; return c ? { name: c.name, desc: c.desc } : null; });
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `after-card-${tag}.png`) });
      await page.mouse.move(S.width / 2, S.height / 2);
      assert(r && r.name === 'Shop' && /buy/i.test(r.desc), 'card: ' + JSON.stringify(r));
      return r.desc;
    });
  }

  await check(`${tag} safe: ${S.touch ? 'a tap on' : 'a right click on'} the enemy shop gives no attack order`, async () => {
    const pt = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, m = app.match, f = m.ctx.world.f, i = m.player.id & 4095;
      const ES = app.st.shops[1 - m.player.team];
      f.x[i] = ES[0] - 4; f.z[i] = ES[1] + 4; f.hpMax[i] = 1e6; f.hp[i] = 1e6;
      app.st.overlay = null; app.camera.setFollowing(true); hc.step(2); hc.render();
      window.__orders = [];
      const q0 = window.__q0 = m.queue;
      m.queue = (o) => { window.__orders.push(o.type); return q0.call(m, o); };
      return hc.toCss(ES[0], ES[1], 1.2);
    });
    if (S.touch) await page.touchscreen.tap(pt[0], pt[1]);
    else { await page.mouse.move(pt[0], pt[1]); await page.evaluate(() => { window.__hc.step(1); window.__hc.render(); }); await page.mouse.click(pt[0], pt[1], { button: 'right' }); }
    const r = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, m = app.match;
      hc.step(2);
      const out = { orders: window.__orders.slice(), overlay: app.st.overlay };
      m.queue = window.__q0;
      return out;
    });
    assert(!r.orders.includes('attack'), 'orders: ' + r.orders.join(','));
    assert(r.overlay !== 'shop', 'the enemy shop opened the shop');
    return 'orders: ' + (r.orders.join(',') || 'none');
  });

  await check(`${tag} errors: no page errors`, async () => { assert(!errors.length, errors.join(' | ')); });
  await ctx.close();
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
