// The colorblind team cue in a match (R6 P6F; R5 P5F made the cue, P6B wired it in main.js) in headless
// Chromium with SwiftShader.
// Run: SITE_URL=http://127.0.0.1:8765 NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/colorblind.e2e.mjs
// Env: SIZES=1280x720,390x844, SHOTS=<dir>.
// One frozen match frame (5v5 at 1:15, the camera on the busiest group of heroes) is drawn with the Colorblind setting off and on.
// The two low-res frames are compared round each seen hero on screen but the player's own: with the setting
// on, the pixels the cue changed must be there for every hero, at least 30% of them in the cue's colour (heroes in a fight share pixels) (blue for
// allies, orange for enemies). The notch shapes
// themselves are checked in node (team-cue cueShapes, meta.test); the outer count is printed only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/p6f');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ALL = { '1280x720': { width: 1280, height: 720, dpr: 1, touch: false }, '390x844': { width: 390, height: 844, dpr: 2, touch: true } };
const SIZES = (process.env.SIZES || '1280x720,390x844').split(',').map((n) => ({ name: n, ...ALL[n] }));

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

async function main() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const S of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${SITE}/hollow-crown/?test&quality=low`);
    await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
    const res = await page.evaluate(async () => {
      await window.__hc.ready;
      const app = window.__hcApp;
      const { CUE_COLORS, CUE_R } = await import('/hollow-crown/game/ui/team-cue.js');
      await window.__hc.start({ side: 'emberhold', difficulty: 'normal', size: 5, seed: 7, bot: true });
      app.st.hint = null;
      window.__hc.step(30 * 75); // lanes meet
      const hex = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
      const cue = { ally: hex(CUE_COLORS.ally), enemy: hex(CUE_COLORS.enemy) };
      const m = app.match, f = m.ctx.world.f, me = m.player.id, mf = app.mirror.f;
      // the camera on the busiest place: the seen hero with the most other heroes within 8 tiles
      // (the frame is drawn without sim steps after this)
      const live = m.heroes.filter((h) => h.id !== me && m.ctx.world.alive(h.id) && mf.seen[h.id & 4095] === 1);
      let best = live[0], bn = -1;
      for (const a of live) {
        const n = live.filter((b) => Math.hypot(f.x[a.id & 4095] - f.x[b.id & 4095], f.z[a.id & 4095] - f.z[b.id & 4095]) < 8).length + (a.team !== m.player.team ? 0.5 : 0);
        if (n > bn) { bn = n; best = a; }
      }
      app.camera.setLock(false);
      window.__hc.camera(f.x[best.id & 4095], f.z[best.id & 4095]);
      window.__hc.render();
      const heroesOnScreen = () => {
        const out = [];
        for (const h of m.heroes) {
          if (h.id === me || !m.ctx.world.alive(h.id)) continue;
          const i = h.id & 4095;
          if (mf.seen[i] !== 1) continue;
          const c = window.__hc.project(f.x[i], 0, f.z[i]);
          const tile = Math.abs(window.__hc.project(f.x[i] + 1, 0, f.z[i])[0] - c[0]) || 4;
          out.push({ hero: h.heroId, rel: h.team === m.player.team ? 'ally' : 'enemy', c: [Math.round(c[0]), Math.round(c[1])], tile });
        }
        return out;
      };
      // frames alternate (a two-frame pattern), so compare frames two renders apart
      const shot = () => { window.__hc.render(); window.__hc.render(); return window.__hc.readLowRes(); };
      app.settings.set('colorblind', false);
      for (let k = 0; k < 20; k++) window.__hc.render(); // the camera settles
      const A0 = shot();
      const A = shot();
      let noise = 0;
      for (let k = 0; k < A.data.length; k += 4) if (Math.abs(A.data[k] - A0.data[k]) + Math.abs(A.data[k + 1] - A0.data[k + 1]) + Math.abs(A.data[k + 2] - A0.data[k + 2]) >= 40) noise++;
      app.settings.set('colorblind', true);
      const B = shot();
      const W = A.w, H = A.h;
      const at = (fr, x, y) => { const k = ((H - 1 - y) * W + x) * 4; return [fr.data[k], fr.data[k + 1], fr.data[k + 2]]; };
      // per hero: pixels the cue changed round it (on against off), how many of them lean to the cue's
      // colour (blue for allies, orange for enemies), and how many lie out past the ring (printed only)
      const res = heroesOnScreen().map((h) => {
        const R = Math.ceil((CUE_R + 0.6) * h.tile);
        let n = 0, hue = 0, outer = 0;
        for (let y = h.c[1] - R; y <= h.c[1] + R; y++) for (let x = h.c[0] - R; x <= h.c[0] + R; x++) {
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const p = at(A, x, y), q = at(B, x, y);
          if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 40) continue;
          n++;
          if (h.rel === 'ally' ? q[2] > q[0] : q[0] > q[2]) hue++;
          if (Math.hypot(x - h.c[0], (y - h.c[1]) * 1.4) > (CUE_R + 0.15) * h.tile) outer++;
        }
        return { ...h, n, hue, outer, onScreen: h.c[0] >= R && h.c[1] >= R && h.c[0] < W - R && h.c[1] < H - R };
      });
      void cue;
      return { res, noise };
    });
    await page.screenshot({ path: path.join(SHOTS, `colorblind-on-${S.name}.png`) });
    await page.evaluate(() => window.__hcApp.settings.set('colorblind', false));
    await check(`${S.name}: with Colorblind on, the team-cue rings draw round the other heroes in a match`, async () => {
      const vis = res.res.filter((h) => h.onScreen);
      assert(vis.length >= 2, 'heroes on screen: ' + vis.length);
      console.log('     noise between two frames with it off: ' + res.noise + ' px');
      const bare = vis.filter((h) => h.n < 6 || h.hue < h.n * 0.3);
      assert(!bare.length, 'no cue round ' + bare.map((h) => `${h.rel} ${h.hero} (${h.n} px changed, ${h.hue} in the cue colour)`).join(', '));
      const enemies = vis.filter((h) => h.rel === 'enemy');
      assert(!errors.length, 'page errors: ' + errors.slice(0, 3).join(' | '));
      return `noise ${res.noise} px; ${vis.length} heroes on screen (${enemies.length} enemies); changed px / in cue colour / past the ring: ${vis.map((h) => `${h.rel} ${h.hero} ${h.n}/${h.hue}/${h.outer}`).join(', ')}`;
    });
    await ctx.close();
  }
  await browser.close();
  console.log(`\ncolorblind: ${passed}/${passed + failed} passed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
