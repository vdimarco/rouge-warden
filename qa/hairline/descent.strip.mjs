// Frame strips of the descent, through the game renderer and the lighting module. Needs the site on 8765.
//   CHROME=/opt/pw-browsers/chromium NODE_PATH=qa/browser/node_modules node qa/hairline/descent.strip.mjs
// Env: OUT (folder, default games/hairline/refs/round6), SITE_URL, CHROME, FRAMES (default 10 for each strip),
//      ONLY (comma list of strip names), GL=0 (use the canvas 2D preview), SINGLES=1 (also save each frame at 3x).
// A strip is FRAMES pictures of one segment at even steps of its own time u, 2 in a row, each 480 x 270 at 2x,
// with u, the tick of the game's play (264 ticks with the lead-in, 180 without) and the scale under each picture. Time is stepped. There is no wall time.
// It also checks each frame: no page error, more than 8 colours, the HUD panel has its colour, and two frames
// next to each other differ.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(new URL('../browser/', import.meta.url));
const { chromium } = require('playwright');

const ROOT = new URL('../../', import.meta.url).pathname;
const OUT = process.env.OUT || path.join(ROOT, 'games/hairline/refs/round6');
const BASE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const FRAMES = Number(process.env.FRAMES || 10);
const GL = process.env.GL !== '0';
fs.mkdirSync(OUT, { recursive: true });

// name, route, lead-in, segment index in the play, u range
const STRIPS = [
  { name: 'descent_strip_0_lead_in', route: 'side,plan', lead: true, seg: 0, u0: 0, u1: 1 },
  { name: 'descent_strip_1_side_plan', route: 'side,plan', lead: true, seg: 1, u0: 0, u1: 1 },
  { name: 'descent_strip_2_plan_solid', route: 'plan,solid', lead: false, seg: 0, u0: 0, u1: 1 },
  { name: 'descent_strip_3_solid_lattice', route: 'solid,lattice', lead: false, seg: 0, u0: 0, u1: 1 },
  { name: 'descent_strip_4_look_ahead', route: 'solid,lattice', lead: false, look: true, seg: 0, u0: 0, u1: 1 },
  { name: 'descent_strip_swap_side_plan', route: 'side,plan', lead: false, seg: 0, u0: 0.40, u1: 0.66 },
  { name: 'descent_strip_swap_plan_solid', route: 'plan,solid', lead: false, seg: 0, u0: 0.56, u1: 0.76 },
];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;

const browser = await chromium.launch({
  executablePath: process.env.CHROME || process.env.CHROMIUM_PATH || undefined,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`${BASE}/hairline/engine/descent/demo.html?${GL ? 'gl=1&' : ''}route=side,plan`);
await page.waitForSelector('html[data-ready="1"]');
const usedGL = await page.evaluate(() => window.__descent.usedGL());
if (GL && !usedGL) errors.push('the game renderer did not start');

let n = 0;
for (const S of STRIPS) {
  if (only && !only.some((o) => S.name.includes(o))) continue;
  const res = await page.evaluate(async ({ S, FRAMES, singles }) => {
    const D = window.__descent;
    D.setLead(S.lead); D.setLook(!!S.look); D.setRoute(S.route);
    const cols = 2, rows = Math.ceil(FRAMES / cols), sc = 2, W = 480, H = 270, cap = 12, gap = 4;
    const sheet = document.createElement('canvas');
    sheet.width = cols * (W * sc + gap) + gap; sheet.height = rows * (H * sc + cap + gap) + gap;
    const g = sheet.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#0b0d14'; g.fillRect(0, 0, sheet.width, sheet.height);
    g.font = '10px monospace'; g.textBaseline = 'top';
    const info = [], shots = [];
    const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
    const tg = tmp.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < FRAMES; i++) {
      const u = S.u0 + (S.u1 - S.u0) * i / (FRAMES - 1);
      // A look ahead strip: its frames are even steps of the whole play (down, hold, back), the last one the room again.
      const t = S.look ? i / (FRAMES - 1) : D.timeOf(S.seg, u);
      const fr = D.show(t);
      const cv = D.canvas();
      tg.clearRect(0, 0, W, H); tg.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, W, H);
      const px = tg.getImageData(0, 0, W, H).data;
      const seen = new Set(); let sum = 0;
      for (let k = 0; k < px.length; k += 4) { const v = (px[k] << 16) | (px[k + 1] << 8) | px[k + 2]; seen.add(v); sum = (sum * 31 + v) >>> 0; }
      const x = gap + (i % cols) * (W * sc + gap), y = gap + Math.floor(i / cols) * (H * sc + cap + gap);
      g.drawImage(tmp, 0, 0, W, H, x, y, W * sc, H * sc);
      g.fillStyle = '#e8e4dc';
      g.fillText(`${fr.state.hop}  u ${u.toFixed(3)}  tick ${Math.round(t * (S.lead ? 264 : 180))}/${S.lead ? 264 : 180}  ${fr.state.nmPerPx.toFixed(fr.state.nmPerPx < 10 ? 2 : 0)} nm/px  bar ${fr.hud.ruler.label}  ${fr.state.palette}` +
        (fr.state.swap ? `  swap ${fr.state.swap.done}/5` : '') + (fr.state.window ? `  window ${fr.state.window.open.toFixed(2)}` : ''), x + 2, y + H * sc + 1);
      const pp = (176 * W + 474) * 4;                            // inside the small panel of the rail's number (round 6: the ruler bar is not on every frame)
      info.push({ panel: (px[pp] << 16) | (px[pp + 1] << 8) | px[pp + 2], u, t, hop: fr.state.hop, s: fr.state.nmPerPx, colours: seen.size, sum, shapes: fr.shapes.length, bar: fr.hud.ruler.label });
      if (singles) { const one = document.createElement('canvas'); one.width = W * 3; one.height = H * 3; const og = one.getContext('2d'); og.imageSmoothingEnabled = false; og.drawImage(tmp, 0, 0, W * 3, H * 3); shots.push(one.toDataURL('image/png')); }
    }
    return { png: sheet.toDataURL('image/png'), info, shots };
  }, { S, FRAMES, singles: !!process.env.SINGLES });
  fs.writeFileSync(path.join(OUT, S.name + '.png'), Buffer.from(res.png.split(',')[1], 'base64'));
  res.shots.forEach((d, i) => fs.writeFileSync(path.join(OUT, `${S.name}_f${String(i).padStart(2, '0')}_3x.png`), Buffer.from(d.split(',')[1], 'base64')));
  for (let i = 0; i < res.info.length; i++) {
    const f = res.info[i];
    if (GL && f.panel !== 0x0b0d14) errors.push(`${S.name} frame ${i}: the panel of the rail's number is #${f.panel.toString(16)}, not the panel colour (stale ramp rows)`);
    if (f.colours < 8) errors.push(`${S.name} frame ${i}: only ${f.colours} colours`);
    if (i && f.sum === res.info[i - 1].sum) errors.push(`${S.name} frame ${i}: same picture as the frame before`);
  }
  console.log('ok', S.name, res.info.length, 'frames,', 'colours', Math.min(...res.info.map((f) => f.colours)) + '..' + Math.max(...res.info.map((f) => f.colours)),
    'shapes', Math.max(...res.info.map((f) => f.shapes)));
  n++;
}
await browser.close();
if (errors.length) { console.error('FAIL', errors); process.exit(1); }
console.log(`descent.strip: ${n} strips in ${OUT}`);
