// Player hero mark (CR-game R2 5, package G5): the player's own hero is easy to find in a live match.
// Run (site served on 8765): NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/mark.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS=<dir> (default games/hollow-crown/log/shots/R2/G5).
// A bot match (Brannoc, Emberhold, seed 1) at 1280x720, read from the low-res buffer at day and at night:
//  - the player's over-unit bar is the self color (#ffe066), not the allied green;
//  - a stepped ring in the faction color (Emberhold #e8a15a) lies on the ground at the hero's feet;
//  - no other allied hero has the self-color bar.
// Counts are pixels of the exact UI color (RGB distance under 12) in boxes around the projected positions:
// world UI and decals are drawn unlit, so their colors reach the low-res buffer unchanged.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/R2/G5');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SELF = [0xff, 0xe0, 0x66], RING = [0xe8, 0xa1, 0x5a], ALLY = [0x5f, 0xd8, 0x5f];

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

// PNG writer for the low-res buffer (rows bottom-up in the buffer, top-down in the file).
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
// Pixels near color c in the box [x0, x1) x [y0, y1) (y from the top). With off (the same frame with
// the mark off), only pixels that differ from off count: the faction color is also a ground color.
function count(img, c, x0, y0, x1, y1, off) {
  let n = 0;
  x0 = Math.round(x0); x1 = Math.round(x1); y0 = Math.round(y0); y1 = Math.round(y1);
  for (let y = Math.max(0, y0); y < Math.min(img.h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(img.w, x1); x++) {
    const o = ((img.h - 1 - y) * img.w + x) * 4, d = img.data;
    const dr = d[o] - c[0], dg = d[o + 1] - c[1], db = d[o + 2] - c[2];
    if (off && d[o] === off.data[o] && d[o + 1] === off.data[o + 1] && d[o + 2] === off.data[o + 2]) continue;
    if (dr * dr + dg * dg + db * db < 144) n++;
  }
  return n;
}

const { chromium } = require('playwright');
fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ args: ARGS });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(SITE + '/hollow-crown/?test&seed=1&quality=low');
  await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__hc.ready);
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', bot: true, seed: 1 }));
  await page.evaluate(() => window.__hc.step(300));
  for (const mood of ['day', 'night']) {
    const r = await page.evaluate((mood) => {
      const hc = window.__hc;
      hc.setMood(mood);
      hc.mark(false); hc.render(); hc.render();
      const off = hc.readLowRes();
      hc.mark(true); hc.render();
      const s = hc.state();
      const heroes = s.heroes.filter((h) => h.alive && h.team === s.player.team).map((h) => ({ self: h.self, at: hc.project(h.x, 0, h.z) }));
      return { heroes, img: hc.readLowRes(), off };
    }, mood);
    png(path.join(SHOTS, `mark-${mood}-1280x720.png`), r.img);
    png(path.join(SHOTS, `mark-off-${mood}-1280x720.png`), r.off);
    const me = r.heroes.find((h) => h.self);
    await check(`${mood}: the player's bar is the self color and a faction ring is at the feet`, async () => {
      assert(me, 'player hero not alive');
      const x = Math.round(me.at[0]), y = Math.round(me.at[1]);
      const bar = count(r.img, SELF, x - 14, y - 40, x + 15, y + 2);
      const green = count(r.img, ALLY, x - 12, y - 40, x + 13, y - 10);
      const ring = count(r.img, RING, x - 14, y - 10, x + 15, y + 10, r.off);
      const note = `at ${x},${y}: self bar ${bar} px (need 12), ring ${ring} px (need 10), green near the hero ${green} px`;
      assert(bar >= 12 && ring >= 10, note);
      return note;
    });
    await check(`${mood}: no other allied hero has the self-color bar`, async () => {
      const others = r.heroes.filter((h) => !h.self && (!me || Math.hypot(h.at[0] - me.at[0], h.at[1] - me.at[1]) > 34));
      const bad = others.map((h) => count(r.img, SELF, h.at[0] - 12, h.at[1] - 40, h.at[0] + 13, h.at[1] - 10)).filter((n) => n >= 8);
      assert(!bad.length, `self-color bars on ${bad.length} other heroes`);
      return `${others.length} allied heroes apart from the player checked`;
    });
  }
  await check('no page errors', async () => { assert(!errors.length, errors.slice(0, 2).join(' | ')); });
} finally {
  await browser.close();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
