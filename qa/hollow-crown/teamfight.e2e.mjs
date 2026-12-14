// Teamfight frames (R5 P5E, R4 carry-over). Headless Chromium with SwiftShader, High.
// Run (site served): NODE_PATH=/opt/node22/lib/node_modules SITE_URL=http://127.0.0.1:8765 node qa/hollow-crown/teamfight.e2e.mjs
// Env: SITE_URL, SHOTS=<dir> (default games/hollow-crown/log/shots/p5e), SIZES=1280x720,390x844, FRAMES (default 4).
// A live 5v5 bot match (seed 3, Emberhold, Sela). A teamfight frame: the player's hero is alive with heroes of
// both teams within 9 tiles of it and 6 or more units within 3 tiles of a point within 4 tiles of it. The
// first FRAMES such frames at least 4 s apart are drawn with the camera on the player's hero. A judge in code:
//  found   the player's hero is found: 30 or more of its id px are on screen, or its hidden-hero line (self
//          yellow) shows 8 or more px. Its bar (self yellow fill) is logged.
//  marks   team marks stay apart: every pixel the team rims change (outside the world UI drawn over them) is the ally teal (#2f6a8a) or its
//          darker step (#1f3a5a), the enemy crimson (#7a1f24) or its darker step (#5a2e22), or ink (#0b0e24), and no unit's rim
//          holds both teams' colors (rim pixels grouped by the unit id under them; ink belongs to neither team). Track U (graphics
//          round 3) lets the team line take the darker step or ink where the team color would be lighter than the body or the
//          ground (engine/render/unitmarks.js TEAM_RIM_DARK). The units in a crowd (scene.js, dimmed) are logged.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/p5e');
const SIZES = (process.env.SIZES || '1280x720,390x844').split(',').map((s) => s.split('x').map(Number));
const FRAMES = Number(process.env.FRAMES || 4);
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const UNIT_ID0 = 140, UNIT_IDS = 116;
const ALLY = 0x2f6a8a, ENEMY = 0x7a1f24, SELF = 0xffe066, ALLY_D = 0x1f3a5a, ENEMY_D = 0x5a2e22, INK = 0x0b0e24;

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ARGS });
fs.mkdirSync(SHOTS, { recursive: true });
const errors = [];

for (const [W, H] of SIZES) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(`${SITE}/hollow-crown/?test&quality=high${process.env.PIXELS ? '&pixels=' + process.env.PIXELS : ''}`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await page.evaluate(() => window.__hc.ready);
  await page.evaluate(async () => {
    const hc = window.__hc, app = window.__hcApp;
    window.__dbg = (f) => { hc.debug(f); app.renderer.setDebug(f); };
    const flip = (r) => { const w = r.w, h = r.h, out = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) out.set(r.data.slice((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); return out; };
    // the frame as drawn, its id pass, and the frame with the team rims off
    window.__grabRims = () => {
      hc.render();
      const fin = hc.readLowRes(), nor = hc.readPass('normal');
      // ui: the world UI's cover (effects info b), drawn over the marks since the playtest follow-up
      const res = { w: fin.w, h: fin.h, fin: Array.from(flip(fin)), nor: Array.from(flip(nor)), ui: Array.from(flip(hc.readPass('water'))) };
      window.__dbg({ teamRims: false }); hc.render(); res.off = Array.from(flip(hc.readLowRes()));
      window.__dbg({ teamRims: true }); hc.render();
      return res;
    };
    await hc.start({ hero: 'sela', side: 'emberhold', seed: 3, bot: true, size: 5 });
    app.camera.setReducedMotion(true);
  });
  let last = -99;
  for (let n = 0; n < FRAMES; n++) {
    const g = await page.evaluate(async (after) => {
      const hc = window.__hc, app = window.__hcApp;
      const m = app.match, w = m.ctx.world, f = w.f;
      for (let k = 0; k < 30 * 600; k++) {
        app.frameInput(1 / 30); app.step(1);
        if (m.winner() >= 0) return null;
        if (k % 5 || m.time() < after) continue;
        const st = m.rules.state(), pid = m.player.id;
        if (!w.alive(pid)) continue;
        const si = w.idx(pid), sx = f.x[si], sz = f.z[si], near = [0, 0];
        for (const h of st.heroes) {
          if (!h || !h.alive) continue;
          const j = w.idx(h.id);
          if (Math.hypot(f.x[j] - sx, f.z[j] - sz) <= 9) near[h.team]++;
        }
        if (!near[0] || !near[1]) continue;
        // 6 or more units within 3 tiles of a unit within 4 tiles of the player's hero (the view's world)
        const vw = app.view.world, vf = vw.f, pts = [];
        vw.each((i) => { if (vf.hp[i] > 0 && ['hero', 'creep', 'caster', 'siege'].includes(vf.kind[i])) pts.push([vf.x[i], vf.z[i]]); });
        let crowd = 0;
        for (const [x, z] of pts) {
          if (Math.hypot(x - sx, z - sz) > 4) continue;
          let c = 0; for (const [x2, z2] of pts) if (Math.hypot(x2 - x, z2 - z) <= 3) c++;
          crowd = Math.max(crowd, c);
        }
        if (crowd < 6) continue;
        app.render(1, 1 / 30);
        let selfIdx = -1, inCrowd = 0;
        const sim = app.mirror ? app.mirror.f.simId : null;
        vw.each((i) => { if (sim && sim[i] === pid) selfIdx = i; if (app.view.crowdOf(i)) inCrowd++; });
        const r = window.__grabRims();
        r.time = m.time(); r.crowd = crowd; r.inCrowd = inCrowd; r.selfIdx = selfIdx; r.near = near;
        return r;
      }
      return null;
    }, last + 4);
    const label = `${W}x${H} frame ${n + 1}`;
    if (!g) { await check(`${label}: a teamfight with the player's hero`, async () => assert(false, 'no teamfight frame left before the match ended or 10 minutes passed')); break; }
    last = g.time;
    await page.screenshot({ path: path.join(SHOTS, `teamfight-${W}x${H}-${n + 1}.png`) });
    const { w, h } = g, sid = g.selfIdx >= 0 ? UNIT_ID0 + (g.selfIdx % UNIT_IDS) : -1;
    let idPx = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (g.nor[(y * w + x) * 4 + 3] !== sid) continue;
      idPx++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    let selfLine = 0, selfBar = 0;
    for (let y = Math.max(0, y0 - 12); y <= Math.min(h - 1, y1 + 2) && x1 >= 0; y++) for (let x = Math.max(0, x0 - 4); x <= Math.min(w - 1, x1 + 4); x++) {
      const i = y * w + x, c = (g.fin[i * 4] << 16) | (g.fin[i * 4 + 1] << 8) | g.fin[i * 4 + 2];
      if (c === SELF) { if (y < y0) selfBar++; else selfLine++; }
    }
    await check(`${label}: the judge finds the player's hero`, async () => {
      const note = `${g.time.toFixed(0)} s, ${g.crowd} units in the clump, ${g.inCrowd} in a crowd (dimmed), heroes near ${g.near.join(' v ')}: hero id px ${idPx}, box ${x1 >= 0 ? `${x1 - x0 + 1}x${y1 - y0 + 1}` : 'none'}, self yellow above ${selfBar}, on the body ${selfLine}`;
      assert(g.selfIdx >= 0 && (idPx >= 30 || selfLine >= 8), note);
      return note;
    });
    await check(`${label}: teal and crimson team marks stay apart`, async () => {
      let ally = 0, enemy = 0, ink = 0, mixed = 0;
      const per = new Map();
      for (let i = 0; i < w * h; i++) {
        const c = (g.fin[i * 4] << 16) | (g.fin[i * 4 + 1] << 8) | g.fin[i * 4 + 2], o = (g.off[i * 4] << 16) | (g.off[i * 4 + 1] << 8) | g.off[i * 4 + 2];
        if (c === o || g.ui[i * 4 + 2] > 76) continue; // unchanged, or under the world UI (bars, names, numbers)
        let team;
        if (c === ALLY || c === ALLY_D) { ally++; team = 0; } else if (c === ENEMY || c === ENEMY_D) { enemy++; team = 1; }
        else if (c === INK) { ink++; continue; } else { mixed++; continue; }
        const id = g.nor[i * 4 + 3];
        if (!per.has(id)) per.set(id, new Set());
        per.get(id).add(team);
      }
      const both = [...per.values()].filter((s) => s.size > 1).length;
      const note = `rim px: teal ${ally}, crimson ${enemy} (each with its darker step), ink ${ink}, other colors ${mixed}; units with rims ${per.size}, with both colors ${both}`;
      assert(mixed === 0 && both === 0, note);
      return note;
    });
  }
  await page.close();
}
await check('no page errors', async () => { assert(errors.length === 0, errors.slice(0, 5).join(' | ')); });
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
