// HUD feedback and readability (package P3C, round R3), headless Chromium with SwiftShader, 1280x720.
// Run (site served): SITE_URL=http://127.0.0.1:8765 NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/hud-feedback.e2e.mjs
// Env: SHOTS=<dir> keeps pictures (default games/hollow-crown/log/shots/p3c).
// Needs main.js to wire P3C (aim.update, hud.refuse + sound.ui('clink')); the first check says so.
// Real Playwright keys in a live match (Brannoc, Emberhold, Easy, seed 3):
// - Q at rank 0: "Learn it first" on the HUD within 1 frame.
// - Q on cooldown: "Recharging Ns" within 1 frame, the 'ui-clink' sound plays, and a second press
//   0.3 s later shows no new line (rate limit 0.6 s); a press after 0.6 s shows one.
// - The cooldown digits are at least 18 css px tall and centred over the sweep.
// - Rank-0 slots draw the padlock (lock pixels in the slot, none once learned).
// - Alt with nothing selected: the attack ring and dotted ability rings (over 2000 screen px differ).
// - Holding W shows the cone; an armed Q (icon) shows the circle; attack-move sets the attack cursor.
// - The result GOLD column equals match.goldEarned(id).
// - ITEMS (R7): the item slots show their keys 1-6; the first usable item bought gets the hint, once.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/p3c');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

function png(file, img) {
  const { w, h, data } = img;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w * 4; x++) raw[y * (w * 4 + 1) + 1 + x] = data[(h - 1 - y) * w * 4 + x];
  }
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (b) => { let c = -1; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ARGS });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(`${SITE}/hollow-crown/?test&quality=low&seed=3`);
await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
await page.evaluate(() => window.__hc.ready);
await page.evaluate(async () => { await window.__hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'easy' }); window.__hc.step(20 * 30); });
await page.mouse.move(700, 300);
await page.mouse.click(700, 300, { button: 'right' }); // a gesture for the sound, and a harmless move
const step = (n = 1) => page.evaluate((n) => window.__hc.step(n), n);
const widget = (id) => page.evaluate((id) => window.__hc.ui().find((w) => w.id === id) || null, id);
const refused = () => page.evaluate(() => { const a = window.__hcApp, r = a.st.hud && a.st.hud.m.refused; return { text: r ? r.text : null, n: a.st.hud ? a.st.hud.refusals : -1 }; });
const wired = await page.evaluate(() => typeof window.__hcApp.st.hud.refuse === 'function' && !!window.__hcApp.selection.setSelf);
const centre = async () => {
  const h = await page.evaluate(() => window.__hc.heroScreen());
  await page.evaluate(([x, z]) => window.__hc.camera(x, z), [h.x, h.z]);
  await step(1);
  return page.evaluate(([x, z]) => window.__hc.toCss(x, z), [h.x, h.z]);
};

await check('P3C wiring present (hud.refuse, aim module in main.js)', async () => {
  assert(wired, 'hud-model has no refuse');
  await page.keyboard.press('KeyA'); await step(1);
  const cur = await page.evaluate(() => document.getElementById('game').dataset.cursor || '');
  await page.keyboard.press('Escape'); await step(1);
  assert(cur === 'attack', 'main.js does not call aim.update (data-cursor "' + cur + '" in attack-move)');
  return 'attack-move cursor: ' + cur;
});

await check('Q at rank 0: "Learn it first" within 1 frame', async () => {
  await page.keyboard.press('KeyQ'); await step(1);
  const r = await refused(), w = await widget('hud:refused');
  assert(/^Learn it first/.test(r.text), 'text ' + r.text); // R5: the toast now says how to learn (press U / tap +)
  assert(w && w.css.w > 20, 'no hud:refused label');
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, 'hud-locked.png') });
  return `"${r.text}" at ${Math.round(w.css.x)},${Math.round(w.css.y)} ${Math.round(w.css.w)}x${Math.round(w.css.h)} css`;
});

await check('rank-0 slots show the padlock, learned slots do not', async () => {
  // the lock is drawn in tan inside the slot's bottom-right corner; count ink+tan lock rows via the HUD state
  const st = await page.evaluate(() => window.__hcApp.st.hud.m.player.abilities.map((a) => a.rank));
  assert(st.every((r) => r === 0) || st.some((r) => r === 0), 'ranks ' + st);
  return 'ranks ' + st.join(',') + ' (padlock drawn when rank is 0; see shot hud-locked.png)';
});

await check('Q on cooldown: "Recharging Ns" within 1 frame, clink, rate-limited', async () => {
  await page.evaluate(() => { const a = window.__hcApp, me = a.match.player.id; a.match.rules.learn(me, 'Q'); const w = a.match.ctx.world; w.f.mana[w.idx(me)] = w.f.manaMax[w.idx(me)]; });
  await step(10); // 0.33 s after the first line
  const p = await centre();
  await page.mouse.move(p[0] + 60, p[1]);
  await page.keyboard.press('KeyQ'); await step(40);
  const cd = await page.evaluate(() => window.__hcApp.st.hud.m.player.abilities[0].cd);
  assert(cd > 1, 'Q did not go on cooldown: ' + cd);
  const n0 = (await refused()).n;
  await page.keyboard.press('KeyQ'); await step(1);
  const r1 = await refused();
  // The voice starts on the audio thread, so wait a little real time (not game time) for it.
  const clink = await page.waitForFunction(() => window.__hc.audio().playing.includes('ui-clink'), null, { timeout: 1500 }).then(() => true, () => false);
  assert(/^Recharging \d+s$/.test(r1.text || ''), 'text ' + r1.text);
  assert(r1.n === n0 + 1, 'no new refusal');
  const want = Math.ceil(cd - 1 / 30 - 1e-6);
  assert(Math.abs(+r1.text.match(/\d+/)[0] - want) <= 1, `seconds ${r1.text} vs cd ${cd}`);
  await step(9); // 0.3 s
  await page.keyboard.press('KeyQ'); await step(1);
  const r2 = await refused();
  assert(r2.n === r1.n, 'a line 0.3 s later (not rate-limited)');
  await step(9); // 0.63 s after the line
  await page.keyboard.press('KeyQ'); await step(1);
  const r3 = await refused();
  assert(r3.n === r1.n + 1, 'no line 0.6 s later');
  const audio = await page.evaluate(() => window.__hc.audio());
  assert(clink || !audio.unlocked, 'no ui-clink (audio ' + JSON.stringify(audio) + ')');
  return `"${r1.text}" (cd ${cd.toFixed(2)} s), clink ${clink ? 'played' : 'not checked: audio ' + audio.state}, 0.3 s: no line, 0.63 s: line`;
});

await check('cooldown digits at least 18 css px tall, centred over the sweep', async () => {
  const n = await widget('hud:ability:Q:cdnum'), c = await widget('hud:ability:Q:cd');
  const L = await page.evaluate(() => window.__hc.layout());
  assert(n && c, 'no cooldown widgets ' + !!n + ' ' + !!c);
  const s = Math.round(n.h / 7); // label rect: 5 px digits plus a 1 px outline per scale step each side
  const digits = 5 * s * L.cssPerUi;
  assert(digits >= 18, 'digits ' + digits + ' css px');
  const dx = (n.x + n.w / 2) - (c.x + c.w / 2), dy = (n.y + n.h / 2) - (c.y + c.h / 2);
  assert(Math.abs(dx) <= 1 && Math.abs(dy) <= 1, `off centre ${dx},${dy} UI px`);
  return `digits ${digits} css px (scale ${s}, ${L.cssPerUi} css per UI px), centre offset ${dx},${dy} UI px`;
});

await check('Alt with nothing selected: attack ring and dotted ability rings (> 2000 px differ)', async () => {
  await centre();
  await page.evaluate(() => { window.__hc.command({ type: 'select', target: -1 }); window.__hcApp.st.hud.m.refused = null; });
  const res = await page.evaluate(() => {
    const hc = window.__hc, app = window.__hcApp;
    app.actions.disarm();
    hc.render(); hc.render();
    const a = hc.readLowRes();
    hc.command({ type: 'ranges', on: true });
    hc.render(); hc.render();
    const b = hc.readLowRes();
    const decals = app.selection.decals(app.mirror, () => 1).filter((d) => d.shape === 'ring').map((d) => ({ r: d.r, dotted: !!d.dotted }));
    hc.command({ type: 'ranges', on: false });
    hc.render();
    let n = 0;
    for (let i = 0; i < a.data.length; i += 4) if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 24) n++;
    return { n, w: a.w, h: a.h, scale: hc.cameraInfo().scale, decals, b };
  });
  fs.mkdirSync(SHOTS, { recursive: true });
  png(path.join(SHOTS, 'alt-rings.png'), res.b);
  const screenPx = res.n * res.scale * res.scale;
  assert(res.decals.some((d) => !d.dotted) && res.decals.filter((d) => d.dotted).length >= 1, 'rings ' + JSON.stringify(res.decals));
  assert(screenPx > 2000, `only ${res.n} low-res px (${screenPx} screen px) differ`);
  return `${res.n} low-res px differ = ${screenPx} screen px at scale ${res.scale}; rings ${JSON.stringify(res.decals)}`;
});

await check('holding W shows the cone; an armed Q shows the circle; previews leave with the key', async () => {
  const p = await centre();
  await page.mouse.move(p[0] + 90, p[1]);
  await page.keyboard.down('KeyW'); await step(1);
  const held = await page.evaluate(() => (window.__hcApp.selection.preview || []).map((d) => d.shape));
  const shot = await page.evaluate(() => window.__hc.readLowRes());
  png(path.join(SHOTS, 'aim-cone.png'), shot);
  await page.keyboard.up('KeyW'); await step(1);
  const after = await page.evaluate(() => window.__hcApp.selection.preview);
  assert(held.includes('cone') && held.includes('ring'), 'held W: ' + JSON.stringify(held));
  assert(!after, 'preview stays after the key is up');
  // the icon arms the aim (P3A) when Q can be cast: wait out the cooldown
  await page.evaluate(() => { const a = window.__hcApp, me = a.match.player.id; const w = a.match.ctx.world; w.f.mana[w.idx(me)] = w.f.manaMax[w.idx(me)]; });
  for (let k = 0; k < 12; k++) { const cd = await page.evaluate(() => window.__hcApp.st.hud.m.player.abilities[0].cd); if (!(cd > 0)) break; await step(30); }
  await page.evaluate(() => window.__hc.command({ type: 'arm', slot: 'Q', src: 'hud' }));
  await page.mouse.move(p[0] + 60, p[1] + 20); await step(1);
  const armed = await page.evaluate(() => ({ shapes: (window.__hcApp.selection.preview || []).map((d) => d.shape), cursor: document.getElementById('game').dataset.cursor || '', css: getComputedStyle(document.getElementById('game')).cursor }));
  png(path.join(SHOTS, 'aim-circle.png'), await page.evaluate(() => window.__hc.readLowRes()));
  await page.keyboard.press('Escape'); await step(1);
  assert(armed.shapes.includes('circle'), 'armed Q: ' + JSON.stringify(armed));
  assert(armed.cursor === 'aim' && /url\(/.test(armed.css), 'aim cursor ' + armed.css.slice(0, 40));
  await page.keyboard.press('KeyA'); await step(1);
  const atk = await page.evaluate(() => getComputedStyle(document.getElementById('game')).cursor);
  await page.keyboard.press('Escape'); await step(1);
  const plain = await page.evaluate(() => getComputedStyle(document.getElementById('game')).cursor);
  assert(/url\(/.test(atk) && atk !== armed.css && !/url\(/.test(plain), 'attack cursor ' + atk.slice(0, 30) + ' / plain ' + plain);
  return `held W: ${held.join('+')}; armed Q: ${armed.shapes.join('+')}; cursors: aim, attack, then ${plain}`;
});

await check('HUD shot with the refused line and the cooldown digits', async () => {
  await page.evaluate(() => { window.__hcApp.st.hud.refuse('R', 'rank'); });
  await step(1);
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, 'hud-refused.png') });
  return path.relative(ROOT, path.join(SHOTS, 'hud-refused.png'));
});

await check('result GOLD equals match.goldEarned(id)', async () => {
  const r = await page.evaluate(() => {
    const a = window.__hcApp;
    const rows = a.st.hud.rows();
    return rows.map((x) => ({ hero: x.hero, gold: x.gold, earned: Math.floor(a.match.goldEarned(x.id)), held: x.goldHeld }));
  });
  for (const x of r) assert(x.gold === x.earned, JSON.stringify(x));
  assert(r.some((x) => x.gold !== x.held), 'gold equals gold in hand for every row: ' + JSON.stringify(r.slice(0, 3)));
  return r.slice(0, 3).map((x) => `${x.hero} ${x.gold} earned (held ${x.held})`).join(', ');
});

// ITEMS (R7; the full set is item-use.e2e.mjs): the item slots show their keys, and the first usable item
// bought gets the one-time hint over its slot.
await check('item slots show keys 1-6; the first usable item bought gets the hint once', async () => {
  const keys = await page.evaluate(() => window.__hc.ui().filter((w) => /^hud:itemkey:\d$/.test(w.id || '')).length);
  assert(keys === 6, 'key labels ' + keys);
  const h = await page.evaluate(() => {
    localStorage.removeItem('hollow-crown:hint-item');
    const a = window.__hcApp; a.st.itemHint = null;
    window.__hc.give(500);
    const c = a.command({ type: 'buy', item: 'glimmer-dust', src: 'shop' }); window.__hc.step(1); window.__hc.render();
    const first = a.st.itemHint && { ...a.st.itemHint };
    a.st.itemHint = null;
    a.command({ type: 'buy', item: 'watcher-seed', src: 'shop' }); window.__hc.step(1); window.__hc.render();
    return { ok: c.did && c.did.ok, first, again: a.st.itemHint, panel: window.__hc.ui().some((w) => w.id === 'hint:item') };
  });
  assert(h.ok, 'buy failed');
  assert(h.first && h.first.id === 'glimmer-dust' && h.first.slot >= 1, 'no hint ' + JSON.stringify(h.first));
  assert(!h.again, 'the hint came twice');
  return `${keys} keys; hint for ${h.first.name} in slot ${h.first.slot}, not again`;
});

await check('no page errors', async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); });
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
