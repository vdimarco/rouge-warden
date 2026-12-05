// Riftwalk: measure the screens of a world exactly, from the world itself, and write them into its screens.json.
// For each screen already listed, in a GPU Chrome (real splats; software WebGL is too slow):
// 1. hide the portals, look straight at the screen, and read the drawn picture;
// 2. flood-fill the glass from its middle (pixels near the glass's own colour), fit a straight line to each of its
//    four edges (least squares on the middle of each edge), and cut neighbouring lines for the four corners;
// 3. the glass is a rectangle, so its right and up directions come from the picture alone: the 3D direction of the
//    top and bottom edges is the cut of the two planes through the eye and those edges (their vanishing direction),
//    and the same for the sides (Hartley and Zisserman, "Multiple View Geometry", vanishing points and directions);
// 4. only the depth comes from the splats: a grid of points inside the glass is raycast, and the glass's plane sits
//    at the median depth of the hits along its normal. The corner rays cut that plane.
// The width and height are stored divided by GROW, so the portal (which grows by GROW) covers the glass exactly.
// Then it checks itself (with --write): the new portal's corners, projected, against the corners in the picture.
// Needs the static server on SITE_URL (default http://127.0.0.1:8765) and Chrome at CHROME (default google-chrome-stable).
//   node qa/lab/riftwalk-measure.mjs <room> [--write] [--only=i,j] [--tol=40]      SHOTS=<dir> saves the pictures.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { GROW } from '../../public/lab/riftwalk/hall.js';
const { chromium } = createRequire(new URL('../browser/x.mjs', import.meta.url))('playwright');
const args = process.argv.slice(2), room = args[0], write = args.includes('--write');
const only = (args.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean).map(Number);
const TOL = +((args.find(a => a.startsWith('--tol=')) || '').slice(6) || 40);
// --manual=<file.json>: corners read by hand, for glass that shows a busy picture (the Lab's monitors). It maps a screen
// id to { tl, tr, bl, br } in pixels of that screen's face-on view (the -view.png this tool saves), at 1600×900.
const manualArg = (args.find(a => a.startsWith('--manual=')) || '').slice(9), MANUAL = manualArg ? JSON.parse(readFileSync(manualArg, 'utf8')) : {};
const ORIGIN = process.env.SITE_URL || 'http://127.0.0.1:8765', shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true });
const file = new URL(`../../public/lab/riftwalk/worlds/rooms/${room}/screens.json`, import.meta.url), data = JSON.parse(readFileSync(file, 'utf8'));
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome-stable', headless: true, args: ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-features=Vulkan', '--use-gl=angle'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.route('**/api/**', r => r.fulfill({ json: {} }));

// In the page: find the glass of screen i in the drawn picture. Returns its four corners (CSS pixels, px=1), the
// region's size, and (when mark is set) the picture with the region tinted and the corners marked.
function detect(i, TOL, mark) {
  const view = document.getElementById('view'), W = view.width, H = view.height, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.drawImage(view, 0, 0); const px = g.getImageData(0, 0, W, H).data, at = (x, y) => (y * W + x) * 4;
  const seed = window.__riftwalk.screen(i), sx = Math.round(seed.x), sy = Math.round(seed.y), patch = [];
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const k = at(sx + dx, sy + dy); patch.push([px[k], px[k + 1], px[k + 2]]); }
  const med = [0, 1, 2].map(ch => patch.map(p => p[ch]).sort((a, b) => a - b)[patch.length >> 1]);
  const near = (x, y) => { const k = at(x, y); return Math.hypot(px[k] - med[0], px[k + 1] - med[1], px[k + 2] - med[2]) < TOL; };
  const seen = new Uint8Array(W * H), stack = [[sx, sy]]; let area = 0;
  const ext = { tl: [sx, sy, Infinity], tr: [sx, sy, -Infinity], bl: [sx, sy, -Infinity], br: [sx, sy, -Infinity] };
  while (stack.length) {
    const [x, y] = stack.pop(); if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; const k = y * W + x; if (seen[k] || !near(x, y)) continue; seen[k] = 1; area++;
    if (x + y < ext.tl[2]) ext.tl = [x, y, x + y]; if (x - y > ext.tr[2]) ext.tr = [x, y, x - y]; if (y - x > ext.bl[2]) ext.bl = [x, y, y - x]; if (x + y > ext.br[2]) ext.br = [x, y, x + y];
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  // Edge lines: walk each edge of the rough quad; at points along its middle 70%, step outward along the edge's normal
  // from inside the region to the last region pixel, and fit a line to those edge points.
  const rough = { tl: ext.tl, tr: ext.tr, bl: ext.bl, br: ext.br }, inside = (x, y) => { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < W && y < H && seen[y * W + x]; };
  const centre = [(rough.tl[0] + rough.tr[0] + rough.bl[0] + rough.br[0]) / 4, (rough.tl[1] + rough.tr[1] + rough.bl[1] + rough.br[1]) / 4];
  function edge(a, b) {
    const pts = [], ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey); let nx = -ey / L, ny = ex / L;
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if ((mx - centre[0]) * nx + (my - centre[1]) * ny < 0) { nx = -nx; ny = -ny; }   // the normal points out
    for (let t = 0.15; t <= 0.851; t += 0.7 / 40) {
      let x = a[0] + ex * t - nx * 12, y = a[1] + ey * t - ny * 12; if (!inside(x, y)) continue;   // start 12 px inside
      let s = 0; while (s < 60 && inside(x + nx * (s + 1), y + ny * (s + 1))) s++;
      pts.push([x + nx * (s + 0.5), y + ny * (s + 0.5)]);   // half a pixel out: the boundary between the last glass pixel and the next
    }
    if (pts.length < 6) return null;
    // Total least squares: the line through the centroid along the points' main direction. Then drop the worst 20% and fit again.
    const fit = P => { const m = P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length], [0, 0]); let sxx = 0, sxy = 0, syy = 0; for (const p of P) { const dx = p[0] - m[0], dy = p[1] - m[1]; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; } const th = 0.5 * Math.atan2(2 * sxy, sxx - syy); return { m, d: [Math.cos(th), Math.sin(th)] }; };
    let l = fit(pts); const res = p => Math.abs((p[0] - l.m[0]) * -l.d[1] + (p[1] - l.m[1]) * l.d[0]); const keep = pts.slice().sort((p, q) => res(p) - res(q)).slice(0, Math.ceil(pts.length * 0.8)); l = fit(keep);
    return l;
  }
  const cut = (l1, l2) => { const det = l1.d[0] * -l2.d[1] - l1.d[1] * -l2.d[0], dx = l2.m[0] - l1.m[0], dy = l2.m[1] - l1.m[1], t = (dx * -l2.d[1] - dy * -l2.d[0]) / det; return [l1.m[0] + l1.d[0] * t, l1.m[1] + l1.d[1] * t]; };
  const top = edge(rough.tl, rough.tr), bottom = edge(rough.bl, rough.br), left = edge(rough.tl, rough.bl), right = edge(rough.tr, rough.br);
  const corners = top && bottom && left && right ? { tl: cut(top, left), tr: cut(top, right), bl: cut(bottom, left), br: cut(bottom, right) } : { tl: rough.tl.slice(0, 2), tr: rough.tr.slice(0, 2), bl: rough.bl.slice(0, 2), br: rough.br.slice(0, 2) };
  let image = null;
  if (mark) {
    for (let k = 0; k < W * H; k++) if (seen[k]) px[k * 4 + 1] = Math.min(255, px[k * 4 + 1] + 70);
    g.putImageData(new ImageData(px, W, H), 0, 0); g.strokeStyle = '#ff00ff'; g.lineWidth = 1; g.beginPath();
    g.moveTo(...corners.tl); g.lineTo(...corners.tr); g.lineTo(...corners.br); g.lineTo(...corners.bl); g.closePath(); g.stroke(); image = c.toDataURL('image/png');
  }
  return { area, colour: med, corners, lines: !!(top && bottom && left && right), seen: null, image };
}

await page.addInitScript({ content: 'window.__detect = ' + detect.toString() + ';' });
const enterRoom = async () => {
  // A fresh page each time: the page keeps a room's screens.json once it has read it.
  await page.goto(`${ORIGIN}/lab/riftwalk/?live=0&look=normal&capture&px=1&q=500k&fresh=${Date.now()}`);
  await page.waitForFunction(() => !document.getElementById('go').disabled, null, { timeout: 240000 }); await page.click('#go');
  await page.waitForFunction(() => window.__riftwalk.state().phase === 'hall');
  await page.evaluate(id => { const i = ['cottage', 'action', 'ascii', 'strategy', 'gta', 'lab'].indexOf(id); document.querySelectorAll('#groups button')[i].click(); }, room);
  await page.waitForFunction(id => { const s = window.__riftwalk.state(); return s.zone === id && !s.gliding && s.phase === 'hall'; }, room);
  await page.keyboard.press('r');
  await page.waitForFunction(id => { const s = window.__riftwalk.state(); return s.room === id && s.phase === 'hall'; }, room, { timeout: 120000 });
  // The sharp file (500,000 splats) takes the small one's place.
  await page.waitForFunction(() => window.__riftwalk.worlds().some(w => +w.split(':')[1] > 200000), null, { timeout: 240000 }).catch(() => console.log('the sharp file did not load: measuring on the small one'));
  await page.waitForTimeout(1500);
};
await enterRoom(); await page.evaluate(() => window.__riftwalk.bare(true));

const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b) => a.map((v, i) => v + b[i]), mul = (a, k) => a.map(v => v * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => mul(a, 1 / Math.hypot(...a)), r3 = v => +v.toFixed(4);
const out = []; let worst = 0;
for (let i = 0; i < data.screens.length; i++) {
  const s = data.screens[i]; if (only.length && !only.includes(i)) { out.push(s); continue; }
  await page.evaluate(i => window.__riftwalk.face(i), i); await page.waitForTimeout(900);
  if (shots) await page.screenshot({ path: `${shots}/${room}-${i}-${s.id}-view.png` });
  const found = MANUAL[s.id] ? { corners: MANUAL[s.id], lines: true, area: 0 } : await page.evaluate(({ i, TOL, mark }) => window.__detect(i, TOL, mark), { i, TOL, mark: !!shots });
  if (shots && found.image) writeFileSync(`${shots}/${room}-${i}-${s.id}-found.png`, Buffer.from(found.image.split(',')[1], 'base64'));
  // Rays through the corners, and splat hits on a grid inside the glass.
  const geo = await page.evaluate(C => {
    const R = (x, y) => window.__riftwalk.ray(x, y).map(o => [o.x, o.y, o.z]), lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], hits = [];
    for (let v = 0.15; v <= 0.851; v += 0.1) for (let u = 0.15; u <= 0.851; u += 0.1) { const p = lerp(lerp(C.tl, C.tr, u), lerp(C.bl, C.br, u), v); const h = window.__riftwalk.hit(p[0], p[1]); if (h) hits.push(h); }
    return { rays: Object.fromEntries(Object.entries(C).map(([k, p]) => [k, R(p[0], p[1])])), hits };
  }, found.corners);
  if (!found.lines || geo.hits.length < 8) { console.log(i, s.id, `not measured (edges ${found.lines}, ${geo.hits.length} hits, area ${found.area}) — kept as it was`); out.push(s); continue; }
  const eye = geo.rays.tl[0], d = Object.fromEntries(Object.entries(geo.rays).map(([k, r]) => [k, r[1]]));
  // The rectangle's directions from its picture: each pair of opposite edges meets at a vanishing direction.
  let rightDir = unit(cross(cross(d.tl, d.tr), cross(d.bl, d.br))); if (dot(rightDir, sub(d.tr, d.tl)) < 0) rightDir = mul(rightDir, -1);
  let upDir = unit(cross(cross(d.bl, d.tl), cross(d.br, d.tr))); if (dot(upDir, sub(d.tl, d.bl)) < 0) upDir = mul(upDir, -1);
  // The nearest pair of perpendicular directions (their bisectors are perpendicular when both are unit length).
  const sum = unit(add(rightDir, upDir)), diff = unit(sub(rightDir, upDir)), right = unit(add(sum, diff)), up = unit(sub(sum, diff));
  let normal = unit(cross(right, up)); if (dot(normal, sub(eye, geo.hits[0])) < 0) normal = mul(normal, -1);
  // The depth: the median of the hits along the normal.
  const depths = geo.hits.map(h => dot(h, normal)).sort((a, b) => a - b), depth = depths[depths.length >> 1];
  const onPlane = k => add(eye, mul(d[k], (depth - dot(eye, normal)) / dot(d[k], normal)));
  const C = { tl: onPlane('tl'), tr: onPlane('tr'), bl: onPlane('bl'), br: onPlane('br') };
  const centre = mul(add(add(C.tl, C.tr), add(C.bl, C.br)), 0.25);
  const width = (dot(sub(C.tr, C.tl), right) + dot(sub(C.br, C.bl), right)) / 2, height = (dot(sub(C.tl, C.bl), up) + dot(sub(C.tr, C.br), up)) / 2;
  const spread = (depths[Math.floor(depths.length * 0.8)] - depths[Math.floor(depths.length * 0.2)]) * 1000;
  const next = { ...s, centre: centre.map(r3), right: right.map(r3), up: up.map(r3), normal: normal.map(r3), width: r3(width / GROW), height: r3(height / GROW), heading: r3(Math.atan2(centre[0], -centre[2])), distance: r3(Math.hypot(centre[0], centre[2])) };
  console.log(i, s.id, `${found.area}px, ${geo.hits.length} hits (depth spread ${spread.toFixed(0)} mm), ${(width * 100).toFixed(1)}×${(height * 100).toFixed(1)} cm, tilt ${(Math.asin(Math.min(1, Math.abs(normal[1]))) * 57.3).toFixed(1)}°, moved ${(Math.hypot(...sub(next.centre, s.centre)) * 100).toFixed(1)} cm`);
  out.push(next);
}
data.screens = out;
if (write) {
  writeFileSync(file, JSON.stringify(data, null, 1) + '\n');
  // Check: the room again with the new screens. Each portal's projected corners against the glass's corners in the picture.
  await page.route('**/screens.json', r => r.continue({ headers: { ...r.request().headers(), 'cache-control': 'no-cache' } }));
  await enterRoom();
  for (let i = 0; i < out.length; i++) {
    if (only.length && !only.includes(i)) continue;
    await page.evaluate(i => { window.__riftwalk.bare(true); window.__riftwalk.face(i); }, i); await page.waitForTimeout(900);
    if (MANUAL[out[i].id]) { if (shots) { await page.evaluate(() => window.__riftwalk.bare(false)); await page.waitForTimeout(500); await page.screenshot({ path: `${shots}/${room}-${i}-${out[i].id}-portal.png` }); } continue; }   // a hand-read screen: checked by eye on its picture
    const err = await page.evaluate(({ i, TOL }) => {
      const f = window.__detect(i, TOL, false), R = window.__riftwalk.rim, got = { tl: R(i, -1, 1), tr: R(i, 1, 1), bl: R(i, -1, -1), br: R(i, 1, -1) };
      return Math.max(...Object.keys(got).map(n => Math.hypot(got[n].x - f.corners[n][0], got[n].y - f.corners[n][1])));
    }, { i, TOL });
    worst = Math.max(worst, err); console.log('check', i, out[i].id, `corner error ${err.toFixed(1)} px`);
    if (shots) { await page.evaluate(() => window.__riftwalk.bare(false)); await page.waitForTimeout(500); await page.screenshot({ path: `${shots}/${room}-${i}-${out[i].id}-portal.png` }); }
  }
  console.log(`wrote ${room}: worst corner error ${worst.toFixed(1)} px at 1600×900`);
}
await browser.close();
