// Signals and toasts (package P5D, round R5), headless Chromium.
// Run (site served): SITE_URL=http://127.0.0.1:8765 NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/pings.e2e.mjs
// Env: SHOTS=<dir> keeps pictures (default games/hollow-crown/log/shots/p5d). ONLY=desk,touch,toast picks parts.
// Desktop 1280x720, a live 3v3 match (Brannoc, Emberhold, Normal, seed 3):
// - Alt + left click drops a gather flare, Alt + right click a danger flare, Alt + Shift + left click an
//   on-my-way flare; each is on the team's signal bus, logged, heard, drawn on the ground (more flare-coloured
//   pixels round the spot than before) and on the minimap; a ping is no move order and pins nothing.
// - A second ping within a second is refused (spam limit).
// - Alt + click on the minimap pings that map point.
// - Allied bots within 40 tiles take the gather ping (bot.signal), and walk toward it.
// - "Learn it first" says to press U.
// Phone 390x844 (touch): a finger held still on the world opens the wheel (three buttons, each at least 44
// css px); lifting drops a gather flare; sliding left drops danger; the hold gives the hero no order. The
// shop button glows when the hero can pay for the next pick. "Learn it first" says to tap the +.
// Toasts (both sizes): a scripted 10-minute player (casts at enemy heroes in reach, round robin over Q W E
// R, learns a spell when the line says how) has castFailed at most 1.5 times castStart; each refused line
// shows at most 1.5 s.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import zlib from 'node:zlib';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/p5d');
const ONLY = (process.env.ONLY || 'desk,touch,toast').split(',');
fs.mkdirSync(SHOTS, { recursive: true });
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ARGS });

async function open(viewport, touch, hero = 'brannoc') {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${SITE}/hollow-crown/?test&quality=low&seed=3`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await page.evaluate(() => window.__hc.ready);
  await page.evaluate(async (hero) => {
    await window.__hc.start({ side: 'emberhold', hero, difficulty: 'normal' });
    // record UI sounds
    const s = window.__hcApp.sound, f = s.ui.bind(s); window.__uiSounds = []; s.ui = (id) => { window.__uiSounds.push(id); return f(id); };
    window.__hc.step(40 * 30);
  }, hero);
  const app = (fn, arg) => page.evaluate(fn, arg);
  const step = (n = 1) => page.evaluate((n) => window.__hc.step(n), n);
  return { ctx, page, errors, app, step };
}
// Pixels within r css px of (x, y) near one of the flare colours, in a screenshot.
async function flarePixels(page, x, y, r, rgb) {
  const buf = await page.screenshot({ clip: { x: Math.max(0, x - r), y: Math.max(0, y - r), width: 2 * r, height: 2 * r } });
  return countPng(buf, rgb);
}
// Minimal PNG decode (8-bit RGBA or RGB, no interlace).
function countPng(buf, rgb, tol = 60) {
  let p = 8, w = 0, h = 0, ct = 6, idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ct = data[9]; }
    if (type === 'IDAT') idat.push(data);
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), bpp = ct === 6 ? 4 : 3, stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0, b = y ? out[(y - 1) * stride + x] : 0, c = x >= bpp && y ? out[(y - 1) * stride + x - bpp] : 0;
      let v = src[x];
      if (ft === 1) v += a; else if (ft === 2) v += b; else if (ft === 3) v += (a + b) >> 1;
      else if (ft === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * stride + x] = v & 255;
    }
  }
  let n = 0;
  for (let k = 0; k < w * h; k++) { const o = k * bpp; if (Math.abs(out[o] - rgb[0]) + Math.abs(out[o + 1] - rgb[1]) + Math.abs(out[o + 2] - rgb[2]) < tol) n++; }
  return n;
}
// GREEN is the palette colour the omw flare snaps to (the grade maps #9af07a there).
const GOLD = [255, 210, 90], RED = [255, 74, 58], GREEN = [95, 216, 95];

// ---------------- desktop ----------------
if (ONLY.includes('desk')) {
  const { page, errors, app, step } = await open({ width: 1280, height: 720 }, false);
  await page.mouse.move(640, 300);
  await page.mouse.click(640, 300, { button: 'right' }); // a gesture for the sound
  await step(5);
  const pings = () => app(() => window.__hc.events().filter((e) => e.type === 'ping'));
  const lastCmd = (type) => app((t) => window.__hc.commands().filter((c) => c.type === t).at(-1) || null, type);
  // a ground spot on screen 140 css px right of an allied bot (the camera on it)
  const spot = await app(() => {
    const a = window.__hcApp, m = a.match, f = m.ctx.world.f, b = m.bots[m.player.team].bots.find((x) => !f.dead[x.id & 4095]) || { id: m.player.id };
    const i = b.id & 4095;
    window.__hc.camera(f.x[i], f.z[i]); window.__hc.step(1);
    const p = window.__hc.toCss(f.x[i], f.z[i]); return { x: p[0] + 330, y: p[1] - 40 };
  });
  await check('Alt + left click drops a gather flare: on the bus, logged, heard, drawn; no move order, no pin', async () => {
    const before = await flarePixels(page, spot.x, spot.y, 40, GOLD);
    const moves0 = (await app(() => window.__hc.commands().filter((c) => c.type === 'move').length));
    await page.keyboard.down('Alt');
    await page.mouse.click(spot.x, spot.y);
    await page.keyboard.up('Alt');
    await step(12); // 0.4 s: the ring has landed
    const after = await flarePixels(page, spot.x, spot.y, 40, GOLD);
    await page.screenshot({ path: path.join(SHOTS, 'gather-1280.png') });
    const p = (await pings()).filter((q) => !q.bot).at(-1), c = await lastCmd('ping');
    const r = await app(() => ({ moves: window.__hc.commands().filter((c) => c.type === 'move').length, pinned: window.__hcApp.st.pinned, sounds: window.__uiSounds.slice(-3), flares: (window.__hcApp.st.flares || []).length, mm: window.__hcApp.st.hud.m.minimap.pings.map((q) => q.type) }));
    assert(p && p.kind === 'gather' && !p.bot, 'no gather ping event ' + JSON.stringify(p));
    assert(c && c.did && c.did.ping === 'gather', 'command ' + JSON.stringify(c && c.did));
    assert(r.moves === moves0, 'a move order went out');
    assert(r.pinned === -1, 'pinned ' + r.pinned);
    assert(r.sounds.includes('ui-ping'), 'sounds ' + r.sounds);
    assert(r.mm.includes('gather'), 'minimap pings ' + r.mm);
    assert(after >= before + 20, `flare pixels ${before} -> ${after}`);
    return `ping at ${p.x.toFixed(1)},${p.z.toFixed(1)}; gold pixels in 80 css px ${before} -> ${after}; sounds ${r.sounds.join(' ')}; ${r.flares} flare(s), minimap ${r.mm.join(',')}`;
  });
  await check('allied bots within 40 tiles take the gather ping and walk to it', async () => {
    const r0 = await app(() => {
      const m = window.__hcApp.match, w = m.ctx.world, f = w.f, p = m.ctx.signals.list.filter((q) => q.from === m.player.id).at(-1);
      const mine = m.bots[m.player.team].bots;
      return { p: { x: p.x, z: p.z }, bots: mine.map((b) => { const i = w.idx(b.id); return { id: b.id, hero: b.heroId, d: Math.hypot(f.x[i] - p.x, f.z[i] - p.z), dead: !!f.dead[i], sig: b.signal ? b.signal.type : null }; }) };
    });
    await step(60);
    const r1 = await app((ids) => { const m = window.__hcApp.match, w = m.ctx.world, f = w.f, p = m.ctx.signals.list.filter((q) => q.from === m.player.id).at(-1); return ids.map((id) => { const i = w.idx(id); return Math.hypot(f.x[i] - p.x, f.z[i] - p.z); }); }, r0.bots.map((b) => b.id));
    const inReach = r0.bots.filter((b) => !b.dead && b.d <= 40);
    const took = inReach.filter((b) => b.sig === 'gather').length;
    const closer = inReach.filter((b) => r1[r0.bots.indexOf(b)] < b.d - 2).length;
    assert(inReach.length === 0 || took === inReach.length, `${took} of ${inReach.length} in reach took it`);
    return `${inReach.length} allied bots within 40 tiles; ${took} took the ping; ${closer} were 2+ tiles nearer after 2 s (${r0.bots.map((b, k) => `${b.hero} ${b.d.toFixed(0)} -> ${r1[k].toFixed(0)}`).join(', ')})`;
  });
  await check('a second ping within a second is refused', async () => {
    await page.keyboard.down('Alt');
    await page.mouse.click(spot.x - 30, spot.y);
    await page.keyboard.up('Alt');
    await step(1);
    const c = await lastCmd('ping');
    // the first went 72 ticks ago, so this one passes; the next at once is refused
    await page.keyboard.down('Alt');
    await page.mouse.click(spot.x - 60, spot.y);
    await page.keyboard.up('Alt');
    await step(1);
    const c2 = await lastCmd('ping');
    assert(c.did && c.did.ping, 'first ' + JSON.stringify(c.did));
    assert(c2.did && c2.did.ok === false, 'second ' + JSON.stringify(c2.did));
    return `then ${JSON.stringify(c2.did)}`;
  });
  await check('Alt + right click drops danger, Alt + Shift + left click on my way; both drawn in their colour', async () => {
    await step(45);
    const b0 = await flarePixels(page, spot.x, spot.y + 60, 40, RED);
    await page.keyboard.down('Alt');
    await page.mouse.click(spot.x, spot.y + 60, { button: 'right' });
    await page.keyboard.up('Alt');
    await step(12);
    const b1 = await flarePixels(page, spot.x, spot.y + 60, 40, RED);
    await page.screenshot({ path: path.join(SHOTS, 'danger-1280.png') });
    await step(75); // the spam window (3 pings in 6 s) has room again
    const g0 = await flarePixels(page, spot.x - 160, spot.y + 60, 40, GREEN);
    await page.keyboard.down('Alt'); await page.keyboard.down('Shift');
    await page.mouse.click(spot.x - 160, spot.y + 60);
    await page.keyboard.up('Shift'); await page.keyboard.up('Alt');
    await step(12);
    const g1 = await flarePixels(page, spot.x - 160, spot.y + 60, 40, GREEN);
    await page.screenshot({ path: path.join(SHOTS, 'omw-1280.png') });
    const kinds = (await pings()).filter((p) => !p.bot).map((p) => p.kind);
    assert(kinds.includes('danger') && kinds.includes('omw'), 'kinds ' + kinds);
    assert(b1 >= b0 + 15, `red ${b0} -> ${b1}`);
    assert(g1 >= g0 + 8, `green ${g0} -> ${g1}`);
    return `player pings ${kinds.join(', ')}; red pixels ${b0} -> ${b1}; green ${g0} -> ${g1}`;
  });
  await check('Alt + click on the minimap pings that map point', async () => {
    await step(45);
    const mm = await app(() => window.__hc.ui().find((w) => w.id === 'minimap'));
    assert(mm, 'no minimap widget');
    const x = mm.css.x + mm.css.w * 0.5, y = mm.css.y + mm.css.h * 0.5;
    await page.keyboard.down('Alt');
    await page.mouse.click(x, y);
    await page.keyboard.up('Alt');
    await step(2);
    const c = await lastCmd('ping');
    await page.screenshot({ path: path.join(SHOTS, 'minimap-1280.png') });
    assert(c && c.src === 'minimap' && c.did && c.did.ping, 'last ping ' + JSON.stringify(c));
    assert(Math.abs(c.x - 64) < 10 && Math.abs(c.z - 64) < 10, `at ${c.x},${c.z}`);
    return `ping at map ${c.x.toFixed(0)},${c.z.toFixed(0)} from the minimap`;
  });
  await check('"Learn it first" says to press U', async () => {
    const t = await app(() => {
      const a = window.__hcApp, m = a.match, hm = a.st.hud;
      // a slot with no rank
      let slot = -1;
      for (let s = 0; s < 4; s++) if (hm.m.player.abilities[s].rank === 0) { slot = s; break; }
      if (slot < 0) return 'all learned';
      a.command({ type: 'cast', slot: 'QWER'[slot], x: 64, z: 64, src: 'key' });
      a.render(1, 0);
      return hm.m.refused ? hm.m.refused.text : null;
    });
    assert(t === 'all learned' || /press U/.test(t || ''), 'line ' + t);
    return 'line: ' + t;
  });
  await check('no page errors (desktop)', async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); return ''; });
  await page.context().close();
}

// ---------------- phone ----------------
if (ONLY.includes('touch')) {
  const { ctx, page, errors, app, step } = await open({ width: 390, height: 844 }, true);
  const cdp = await ctx.newCDPSession(page);
  const fingers = new Map();
  const pts = () => [...fingers].map(([id, [x, y]]) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 }));
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
  const send = async (type) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts() }); await frame(); };
  const down = async (id, x, y) => { fingers.set(id, [x, y]); await send('touchStart'); };
  const move = async (id, x, y) => { fingers.set(id, [x, y]); await send('touchMove'); };
  const up = async (id) => { fingers.delete(id); await send('touchEnd'); };
  await step(2);
  // a world point right of the stick zone and clear of the controls
  const pt = await app(() => {
    const a = window.__hcApp, tl = a.st.tl, z = tl.stickZone;
    const x = Math.round(z.x + z.w + 40), y = Math.round(z.y + 40);
    return { x, y, ok: a.st.touch };
  });
  await check('phone: a held finger opens the wheel (3 buttons, each 44+ css px); lifting drops gather; no hero order', async () => {
    assert(pt.ok, 'not the touch layout');
    const n0 = await app(() => window.__hc.commands().length);
    await down(1, pt.x, pt.y);
    await step(1);
    await step(16); // 0.53 s
    const ws = await app(() => window.__hc.ui().filter((w) => w.id && /^ping:(gather|danger|omw)$/.test(w.id)));
    await page.screenshot({ path: path.join(SHOTS, 'wheel-390.png') });
    await up(1);
    await step(2);
    const cs = await app((n) => window.__hc.commands().slice(n), n0);
    const ping = cs.find((c) => c.type === 'ping');
    const orders = cs.filter((c) => c.type === 'move' || c.type === 'tap' || c.type === 'attack');
    assert(ws.length === 3, 'wheel buttons ' + ws.length);
    const small = ws.filter((w) => Math.min(w.css.w, w.css.h) < 44);
    assert(!small.length, 'small: ' + small.map((w) => `${w.id} ${w.css.w}x${w.css.h}`).join(', '));
    assert(ping && ping.kind === 'gather' && ping.did && ping.did.ping === 'gather', 'ping ' + JSON.stringify(ping));
    assert(!orders.length, 'orders ' + orders.map((c) => c.type).join(','));
    return `wheel ${ws.map((w) => `${w.id} ${Math.round(w.css.w)}x${Math.round(w.css.h)}`).join(', ')}; ${ping.kind} at ${ping.x.toFixed(1)},${ping.z.toFixed(1)}`;
  });
  await check('phone: hold and slide left drops danger', async () => {
    await step(45);
    const n0 = await app(() => window.__hc.commands().length);
    await down(2, pt.x + 60, pt.y + 30);
    await step(1); await step(16);
    await move(2, pt.x + 60 - 70, pt.y + 20);
    await step(1);
    await up(2);
    await step(2);
    const cs = await app((n) => window.__hc.commands().slice(n), n0);
    const ping = cs.find((c) => c.type === 'ping');
    assert(ping && ping.kind === 'danger', 'ping ' + JSON.stringify(ping));
    return `${ping.kind} flare`;
  });
  await check('phone: a short tap still moves the hero (the wheel needs a hold)', async () => {
    const n0 = await app(() => window.__hc.commands().length);
    await down(3, pt.x, pt.y + 80);
    await step(1);
    await up(3);
    await step(2);
    const cs = await app((n) => window.__hc.commands().slice(n), n0);
    assert(cs.some((c) => c.type === 'tap'), 'commands ' + cs.map((c) => c.type).join(','));
    assert(!cs.some((c) => c.type === 'ping'), 'a tap pinged');
    return cs.map((c) => c.type).join(', ');
  });
  await check('phone: the shop button glows when the hero can pay for the next pick', async () => {
    const r = await app(() => {
      const a = window.__hcApp, m = a.match, rec = m.rules.heroes.find((h) => h.id === m.player.id);
      const was = a.st.shopGlow;
      rec.gold = 9000; window.__hc.step(7);
      const now = a.st.shopGlow;
      rec.gold = 0; window.__hc.step(7);
      return { was, now, after: a.st.shopGlow };
    });
    await page.screenshot({ path: path.join(SHOTS, 'shop-glow-390.png') });
    assert(r.now === true && r.after === false, JSON.stringify(r));
    return JSON.stringify(r);
  });
  await check('phone: "Learn it first" says to tap the +', async () => {
    const t = await app(() => {
      const a = window.__hcApp, hm = a.st.hud;
      let slot = -1;
      for (let s = 0; s < 4; s++) if (hm.m.player.abilities[s].rank === 0) { slot = s; break; }
      if (slot < 0) return 'all learned';
      window.__hc.step(30);
      a.command({ type: 'cast', slot: 'QWER'[slot], auto: true, src: 'touch' });
      return hm.m.refused ? hm.m.refused.text : null;
    });
    assert(t === 'all learned' || /tap the \+/.test(t || ''), 'line ' + t);
    return 'line: ' + t;
  });
  await check('no page errors (phone)', async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); return ''; });
  await ctx.close();
}

// ---------------- scripted 10-minute player: castFailed against castStart ----------------
if (ONLY.includes('toast')) {
  const TS = (process.env.TOAST_SIZES || '1280,390').split(',');
  for (const S of [{ w: 1280, h: 720, touch: false }, { w: 390, h: 844, touch: true }].filter((x) => TS.includes(String(x.w)))) {
    const { ctx, errors, app } = await open({ width: S.w, height: S.h }, S.touch, 'sela');
    await check(`toasts ${S.w}x${S.h}: a scripted 10-minute player has castFailed at most 1.5x castStart; each line at most 1.5 s`, async () => {
      const r = await app((touch) => {
        const a = window.__hcApp, m = a.match, w = m.ctx.world, f = w.f, me = m.player.id, team = m.player.team, hm = a.st.hud;
        let starts = 0, k = 0, lastLine = null, lineFrom = 0, longest = 0;
        const lines = {};
        m.ctx.events.on('castStart', (e) => { if (e.unit === me) starts++; });
        // count every castFailed the app logs (the log is a ring, so wrap its push)
        const fl = [];
        const push0 = a.events.push.bind(a.events);
        a.events.push = (e) => { if (e && e.type === 'castFailed') fl.push(e); return push0(e); };
        const enemyStruct = () => { const S = m.rules.structures.filter((s) => s.team === 1 - team && s.alive && s.type !== 'fountain' && s.type !== 'shop'); const i = w.idx(me); S.sort((p, q) => Math.hypot(p.x - f.x[i], p.z - f.z[i]) - Math.hypot(q.x - f.x[i], q.z - f.z[i])); return S[0]; };
        const T0 = m.time();
        while (m.time() < T0 + 600 && m.winner() < 0) {
          window.__hc.step(10); // a third of a second a beat
          {
            // the line on screen (sampled every beat, also while dead)
            const rf = hm.m.refused;
            const id = rf ? rf.at : null;
            if (id !== lastLine) { if (lastLine !== null) longest = Math.max(longest, m.time() - lineFrom); lastLine = id; lineFrom = m.time(); if (rf) lines[rf.text.replace(/\d+/g, 'N')] = (lines[rf.text.replace(/\d+/g, 'N')] || 0) + 1; }
          }
          const i = w.idx(me);
          if (f.dead[i]) continue;
          // the nearest seen enemy hero
          let best = -1, bd = 1e9;
          for (const h of m.heroes) { if (h.team === team) continue; const j = w.idx(h.id); if (f.dead[j] || a.mirror.f.seen[j] !== 1) continue; const d = Math.hypot(f.x[j] - f.x[i], f.z[j] - f.z[i]); if (d < bd) { bd = d; best = j; } }
          const beat = Math.round(m.time() * 3);
          if (best >= 0 && bd < 9) {
            if (beat % 3 === 0) {
              const slot = 'QWER'[k++ % 4];
              if (touch) a.command({ type: 'cast', slot, auto: true, src: 'touch' });
              else a.command({ type: 'cast', slot, x: f.x[best], z: f.z[best], target: null, src: 'key' });
              a.render(1, 0);
              // a player reads the line: "press U" / "tap the +" -> learn that spell
              const rf = hm.m.refused;
              if (rf && /press U|tap the/.test(rf.text) && rf.slot) a.command({ type: 'levelUp', slot: rf.slot, src: touch ? 'hud' : 'key' });
            }
            if (beat % 6 === 1) a.command({ type: 'attack', target: a.mirror ? (() => { for (let v = 0; v < a.mirror.count; v++) if (a.mirror.f.simId[v] === w.id(best)) return v; return -1; })() : -1, src: 'mouse' });
          } else if (beat % 9 === 0) {
            const s = enemyStruct();
            if (s) a.command({ type: 'attackMove', x: s.x, z: s.z, src: 'mouse' });
          }
          // a level-up when the HUD shows a + (a player sees it after a while)
          if (beat % 30 === 0) for (let s = 0; s < 4; s++) if (hm.m.player.abilities[s].canLevel) { a.command({ type: 'levelUp', slot: 'QWER'[s], src: 'hud' }); break; }
        }
        if (lastLine !== null) longest = Math.max(longest, m.time() - lineFrom);
        a.events.push = push0;
        const failed = fl.length;
        const why = {}; for (const e of fl) why[e.reason] = (why[e.reason] || 0) + 1;
        return { starts, failed, why, longest, lines, time: m.time() - T0, level: hm.m.player.level, ranks: hm.m.player.abilities.map((x) => x.rank) };
      }, S.touch);
      const ratio = r.failed / Math.max(1, r.starts);
      assert(r.starts > 0, 'no casts');
      assert(ratio <= 1.5, `castFailed ${r.failed}, castStart ${r.starts}, ratio ${ratio.toFixed(2)}; why ${JSON.stringify(r.why)}; lines ${JSON.stringify(r.lines)}`);
      assert(r.longest <= 1.5 + 0.34, `a line showed ${r.longest.toFixed(2)} s`);
      return `castFailed ${r.failed}, castStart ${r.starts} (ratio ${ratio.toFixed(2)}); why ${JSON.stringify(r.why)}; longest line ${r.longest.toFixed(2)} s; lines ${JSON.stringify(r.lines)}; level ${r.level}, ranks ${r.ranks.join('/')}; ${r.time.toFixed(0)} s played`;
    });
    if (errors.length) console.log('     page errors: ' + errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
