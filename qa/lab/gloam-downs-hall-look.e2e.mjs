// Gloam Downs: how the Lamp-room's start view reads (openspec/changes/archive/2026-11-30-gloam-downs-lamproom-fix), on software WebGL 2,
// from page shots at device scale 2, measured in the page from the shot itself:
//   at 320x640, 390x844, 360x640, 844x390 (touch), 800x600 and 1280x720: the run door's box (its corners through __gloam.project) is
//   inside the frame, and the door's crown (the arch and the crown lamp over it) is at least 1.4 times as bright as the frame while
//   the planks under it are darker than the crown (a dark door framed by light, not a pale panel);
//   at 1280x720: the light runs toward the door (the top third brighter than the bottom third), the frame is warm (red over blue
//   0.06 or more), and a grown save (kindled count 7, 12 runs) changes 4% or more of the start view;
//   at each of the six layouts: the middle of the frame (the centre cell of a 5 by 5 grid, where the camera frames the floor past the
//   lamplighter) is at least as bright as the frame and under 1.6 times it, so it is not the dark hole of the view and not a blown-out
//   spot (openspec/changes/archive/2026-12-01-gloam-downs-lamproom-middle/; before: 0.191 against 0.211 at 1280x720, 0.183 against 0.211 at 844x390);
//   at each of the six layouts: no lantern of the lit way covers the map table (each lantern's projected disc is outside the table's
//   projected box), and no mint flecks (green over red by 20 and over blue by 10) show round those lanterns (their moths once drew
//   there as flat mint squares; counted on a shot with the page's buttons and cards hidden, so the green PARRY ring on phones is
//   not counted);
//   with reduced motion, 1% or fewer of the start view's pixels change over 0.5 s.
// Needs this tree served:   python3 -m http.server 8951 --bind 127.0.0.1 --directory public
// Run: NODE_PATH=qa/browser/node_modules node qa/lab/gloam-downs-hall-look.e2e.mjs   (SITE_URL, SIZES=1280x720,390x844, SHOTS=<dir>)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
const { chromium } = createRequire(new URL('../browser/x.mjs', import.meta.url))('playwright');
const SITE = (process.env.SITE_URL || 'http://127.0.0.1:8951').replace(/\/$/, '');
const SHOTS = process.env.SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({ executablePath, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const SIZES = [[320, 640, true], [390, 844, true], [360, 640, true], [844, 390, true], [800, 600, false], [1280, 720, false]].filter(([w, h]) => !process.env.SIZES || process.env.SIZES.split(',').includes(`${w}x${h}`));
const SAVES = {
  new: { seen: true },
  grown: { seen: true, bank: 900, runs: 12, patterns: ['lash', 'cinder', 'hook'], kindled: ['bomb', 'step', 'thick', 'hot', 'lamp', 'buckler', 'hook'], unlocks: ['shelf'], emberTop: 2, keys: ['leap'] }
};
let n = 0;
const pass = (name, data) => { n++; console.log('PASS ' + name + (data ? ' ' + JSON.stringify(data) : '')); };
const G = (page, fn, arg) => page.evaluate(fn, arg);

// the shot's pixels, read back in the page through a 2D canvas: luminance and red over blue of regions, and the change against another shot
function measure([png, other, boxes, mintAt]) {
  const load = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.src = 'data:image/png;base64,' + src; });
  return Promise.all([load(png), other ? load(other) : null]).then(([a, b]) => {
    const px = im => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const A = px(a), B = b && px(b), W = a.width, H = a.height;
    const lum = i => (0.2126 * A[i] + 0.7152 * A[i + 1] + 0.0722 * A[i + 2]) / 255;
    const region = ([x0, y0, x1, y1]) => {
      let s = 0, k = 0;
      for (let y = Math.max(0, y0 | 0); y < Math.min(H, y1 | 0); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(W, x1 | 0); x++) { s += lum((y * W + x) * 4); k++; }
      return k ? s / k : 0;
    };
    let rb = 0, changed = 0;
    for (let i = 0; i < A.length; i += 4) {
      rb += (A[i] - A[i + 2]) / 255;
      if (B && Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])) > 0.08 * 255) changed++;
    }
    const out = { frame: region([0, 0, W, H]), top: region([0, 0, W, H / 3]), bottom: region([0, H * 2 / 3, W, H]), rb: rb / (W * H), changed: changed / (W * H), mint: 0 };
    for (const [cx, cy, r] of mintAt || []) {
      const R = Math.max(8, 4 * r);
      for (let y = Math.max(0, cy - R | 0); y < Math.min(H, cy + R | 0); y++) for (let x = Math.max(0, cx - R | 0); x < Math.min(W, cx + R | 0); x++) {
        const i = (y * W + x) * 4;
        if (A[i + 1] - A[i] >= 20 && A[i + 1] - A[i + 2] >= 10) out.mint++;
      }
    }
    for (const [k, r] of Object.entries(boxes || {})) out[k] = region(r);
    return out;
  });
}

async function hall(w, h, touch, save, { rm = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, ...(touch ? { hasTouch: true, isMobile: true } : {}), ...(rm ? { reducedMotion: 'reduce' } : {}) });
  await ctx.route('**/api/**', r => r.fulfill({ status: 204, body: '' }));
  await ctx.addInitScript(([k, o]) => { try { if (!sessionStorage.getItem('s')) { localStorage.setItem(k, JSON.stringify(o)); sessionStorage.setItem('s', 1); } } catch {} }, ['gloam-downs.run.v3', save]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${SITE}/lab/gloam-downs/?run&test&hall`);
  await page.waitForFunction(() => window.__gloam?.ready() && window.__gloam.state().place === 'lamproom', null, { timeout: 240000 });
  await G(page, s => window.__gloam.tick(s, {}), 3.6);
  return { ctx, page, errors };
}
const shoot = async (page, name) => { await G(page, () => window.__gloam.draw()); const buf = await page.screenshot(); if (SHOTS) fs.writeFileSync(`${SHOTS}/${name}.png`, buf); return buf.toString('base64'); };
// the door's box and its crown's box, in device pixels: the planks (x -0.78..0.78, y 0.2..3.2) and the arch with the crown lamp
// (x -1.1..1.1, y 3.4..5.0), at the back wall's face
async function boxes(page) {
  const pts = (x0, x1, y0, y1) => G(page, q => q.map(p => window.__gloam.project(p)), [[x0, y0, -7.6], [x1, y0, -7.6], [x0, y1, -7.6], [x1, y1, -7.6]]);
  const box = q => [Math.min(...q.map(p => p[0])) * 2, Math.min(...q.map(p => p[1])) * 2, Math.max(...q.map(p => p[0])) * 2, Math.max(...q.map(p => p[1])) * 2];
  return { door: box(await pts(-1.1, 1.1, 0, 4.0)), planks: box(await pts(-0.7, 0.7, 0.3, 3.1)), crown: box(await pts(-1.1, 1.1, 3.4, 5.0)) };
}
// the same shot with every element but the view hidden (the touch buttons, the cards, the hints), then shown again
async function bareShot(page, name) {
  await G(page, () => { const v = document.getElementById('view'); window.__hid = [...document.body.querySelectorAll('*')].filter(e => !e.contains(v)).map(e => [e, e.style.visibility]); for (const [e] of window.__hid) e.style.visibility = 'hidden'; });
  const png = await shoot(page, name);
  await G(page, () => { for (const [e, was] of window.__hid) e.style.visibility = was; });
  return png;
}
// the map table's box (hub.js STATIONS map obj [1.3, -3.6]: top 1.1 by 1.6 m, 0.93 m high with its lamps) and each lit way lantern as
// a disc (its glass and cap, 0.12 m round its point), in device pixels
async function tableAndLanterns(page) {
  return G(page, async () => {
    const { PATH_POSTS, pathLamp } = await import('/lab/gloam-downs/hub.js');
    const P = p => window.__gloam.project(p).map(v => v * 2);
    const q = [];
    for (const x of [0.75, 1.85]) for (const y of [0, 1.1]) for (const z of [-4.4, -2.8]) q.push(P([x, y, z]));
    const table = [Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))];
    const lanterns = PATH_POSTS.map(pathLamp).map(([x, y, z]) => { const c = P([x, y, z]), e = P([x + 0.12, y, z]); return [c[0], c[1], Math.hypot(e[0] - c[0], e[1] - c[1])]; });
    return { table, lanterns };
  });
}

const at1280 = {};
for (const [w, h, touch] of SIZES) {
  const { ctx, page, errors } = await hall(w, h, touch, SAVES.new);
  const B = await boxes(page), TL = await tableAndLanterns(page), png = await shoot(page, `${w}x${h}-new-start`);
  const m = await G(page, measure, [png, null, { planks: B.planks, crown: B.crown, mid: [0.4 * w * 2, 0.4 * h * 2, 0.6 * w * 2, 0.6 * h * 2] }]);
  m.mint = (await G(page, measure, [await bareShot(page, `${w}x${h}-new-start-bare`), null, {}, TL.lanterns])).mint;
  const [x0, y0, x1, y1] = B.door;
  assert(x0 >= 0 && y0 >= 0 && x1 <= w * 2 && y1 <= h * 2, `${w}x${h}: the run door out of the frame ${JSON.stringify(B.door)}`);
  assert(m.crown >= 1.4 * m.frame, `${w}x${h}: the door's crown ${m.crown.toFixed(3)} not 1.4 times the frame ${m.frame.toFixed(3)}`);
  assert(m.planks < m.crown, `${w}x${h}: the planks ${m.planks.toFixed(3)} as bright as the crown ${m.crown.toFixed(3)}`);
  assert.deepEqual(errors, []);
  pass(`${w}x${h}: the run door in frame, a dark door under a bright crown`, { crown: +(m.crown / m.frame).toFixed(2), planks: +(m.planks / m.frame).toFixed(2) });
  assert(m.mid >= m.frame, `${w}x${h}: the middle ${m.mid.toFixed(3)} darker than the frame ${m.frame.toFixed(3)}`);
  assert(m.mid < 1.6 * m.frame, `${w}x${h}: the middle ${m.mid.toFixed(3)} over 1.6 times the frame ${m.frame.toFixed(3)}`);
  pass(`${w}x${h}: the middle is no dark hole and no blown spot`, { mid: +m.mid.toFixed(3), frame: +m.frame.toFixed(3), over: +(m.mid / m.frame).toFixed(2) });
  const [tx0, ty0, tx1, ty1] = TL.table;
  for (const [cx, cy, r] of TL.lanterns) assert(cx + r < tx0 || cx - r > tx1 || cy + r < ty0 || cy - r > ty1, `${w}x${h}: a lit way lantern at ${cx | 0}, ${cy | 0} covers the map table ${JSON.stringify(TL.table.map(v => v | 0))}`);
  assert(m.mint <= 8, `${w}x${h}: ${m.mint} mint pixels round the lit way's lanterns`);
  pass(`${w}x${h}: the lanterns stand clear of the map table, and no mint flecks`, { mint: m.mint, table: TL.table.map(v => v | 0), lanterns: TL.lanterns.map(l => l.map(v => v | 0)) });
  if (w === 1280) Object.assign(at1280, { m, png });
  await ctx.close();
}
if (at1280.m) {
  const { m, png } = at1280;
  assert(m.top > m.bottom, `1280x720: top third ${m.top.toFixed(3)} not brighter than the bottom third ${m.bottom.toFixed(3)}`);
  assert(m.rb >= 0.06, `1280x720: red over blue ${m.rb.toFixed(3)}`);
  pass('1280x720: the light runs toward the door, and the frame is warm', { top: +m.top.toFixed(3), bottom: +m.bottom.toFixed(3), rb: +m.rb.toFixed(3) });
  const g = await hall(1280, 720, false, SAVES.grown);
  const gpng = await shoot(g.page, '1280x720-grown-start');
  const d = await G(g.page, measure, [gpng, png, {}]);
  assert(d.changed >= 0.04, `the grown save changes ${(d.changed * 100).toFixed(1)}% of the start view`);
  assert.deepEqual(g.errors, []);
  pass('1280x720: a grown save shows in the start view', { changed: +d.changed.toFixed(3), rb: +d.rb.toFixed(3) });
  await g.ctx.close();
  const r = await hall(1280, 720, false, SAVES.new, { rm: true });
  const p0 = await shoot(r.page, '1280x720-rm-t0');
  await G(r.page, s => window.__gloam.tick(s, {}), 0.5);
  const p1 = await shoot(r.page, '1280x720-rm-t05');
  const s = await G(r.page, measure, [p1, p0, {}]);
  assert(s.changed <= 0.01, `reduced motion: ${(s.changed * 100).toFixed(2)}% of pixels change over 0.5 s`);
  pass('1280x720 with reduced motion: the start view holds still', { changed: +s.changed.toFixed(4) });
  await r.ctx.close();
}
await browser.close();
console.log(`${n} passed`);
