// Renders the five descent drafts (A7) to video and contact sheets, through the game renderer and lighting module.
// Needs the site served (SITE_URL, default http://127.0.0.1:8765) and Playwright.
//   CHROME=/opt/pw-browsers/chromium NODE_PATH=qa/browser/node_modules node qa/hairline/dive.drafts.mjs
// Env: OUT (default games/hairline/refs/dive-drafts), ONLY=A,C (versions), SHEETS=1 (contact sheets only, no video),
//      AT=1.5,4 (also save single frames at these seconds, 3x, as dive_<v>_t<s>.png), FFMPEG (default /usr/bin/ffmpeg).
// Time is stepped: frame i is drawn at i / 30 s. Nothing reads the clock, so a second run gives the same pictures.
// Checks per frame: no page error, at least 8 colours (not blank). Per video: no run of more than 12 frames that are
// the same picture (a stuck camera), except inside a held beat.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire(new URL('../browser/', import.meta.url))('playwright')); }

const ROOT = new URL('../../', import.meta.url).pathname;
const OUT = process.env.OUT || path.join(ROOT, 'games/hairline/refs/dive-drafts');
const BASE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const FFMPEG = process.env.FFMPEG || '/usr/bin/ffmpeg';
const FPS = 30, W = 480, H = 270, SC = 3;
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const AT = process.env.AT ? process.env.AT.split(',').map(Number) : [];
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME || process.env.CHROMIUM_PATH || undefined,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`${BASE}/hairline/drafts/dive.html?v=A`);
await page.waitForSelector('html[data-ready="1"]', { timeout: 120000 });
const versions = await page.evaluate(() => window.__dive.versions);

function stats(buf) {
  const seen = new Set(); let sum = 2166136261;
  for (let k = 0; k < buf.length; k += 4) { const v = (buf[k] << 16) | (buf[k + 1] << 8) | buf[k + 2]; if (seen.size < 64) seen.add(v); sum = Math.imul(sum ^ v, 16777619) >>> 0; }
  return { colours: seen.size, sum };
}
async function grab(t) {
  const r = await page.evaluate((t) => { const info = window.__dive.show(t); return { info, px: window.__dive.pixels() }; }, t);
  return { info: r.info, buf: Buffer.from(r.px, 'base64') };
}
// Write a PNG of an RGBA buffer, scaled by sc with nearest neighbour, through ffmpeg.
function png(buf, w, h, sc, file) {
  return new Promise((res, rej) => {
    const p = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-vf', `scale=${w * sc}:${h * sc}:flags=neighbor`, '-frames:v', '1', file]);
    p.on('exit', (c) => (c ? rej(new Error('ffmpeg png ' + c)) : res()));
    p.stdin.end(buf);
  });
}
const PHASE = (ph) => ph.toUpperCase();
const fmt = (nm) => (nm >= 1e6 ? (nm / 1e6).toFixed(2) + ' mm' : nm >= 1e3 ? (nm / 1e3).toFixed(nm >= 1e5 ? 0 : 1) + ' um' : nm.toFixed(1) + ' nm');

const report = [];
for (const v of versions) {
  if (only && !only.includes(v)) continue;
  const meta = await page.evaluate((v) => window.__dive.setVersion(v), v);
  const N = Math.round(meta.duration * FPS);
  console.log(`draft ${v} ${meta.name}: ${meta.duration.toFixed(2)} s, ${N} frames`);
  // contact sheet: 8 frames, 2x, 4 across, a caption under each
  const shots = [];
  for (const s of meta.samples) { const g = await grab(s.t); shots.push({ ...s, ...g }); }
  const sheet = await page.evaluate(({ shots, W, H }) => {
    const sc = 2, cols = 4, rows = Math.ceil(shots.list.length / cols), gap = 6, cap = 34;
    const c = document.createElement('canvas'); c.width = cols * (W * sc + gap) + gap; c.height = rows * (H * sc + cap + gap) + gap + 26;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#0b0d14'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#e8e4dc'; g.font = 'bold 16px monospace'; g.textBaseline = 'top';
    g.fillText(shots.title, gap, 6);
    const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; const tg = tmp.getContext('2d');
    shots.list.forEach((s, i) => {
      const bin = atob(s.b64), arr = new Uint8ClampedArray(bin.length); for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
      tg.putImageData(new ImageData(arr, W, H), 0, 0);
      const x = gap + (i % cols) * (W * sc + gap), y = 26 + gap + Math.floor(i / cols) * (H * sc + cap + gap);
      g.drawImage(tmp, 0, 0, W, H, x, y, W * sc, H * sc);
      g.font = 'bold 14px monospace'; g.fillStyle = '#3fe0ff'; g.fillText(`${i + 1}  ${s.phase}`, x + 2, y + H * sc + 3);
      g.font = '13px monospace'; g.fillStyle = '#e8e4dc'; g.fillText(s.line, x + 2, y + H * sc + 19);
    });
    return c.toDataURL('image/png');
  }, { shots: { title: `Draft ${v}: ${meta.name}   (${meta.duration.toFixed(1)} s)`, list: shots.map((s) => ({ b64: s.buf.toString('base64'), phase: PHASE(s.info.phase === 'pull back' ? s.info.phase : s.phase),
    line: `t ${s.t.toFixed(2)} s   screen ${fmt(s.info.field)}   1 px = ${fmt(s.info.nmPerPx)}   you ${fmt(s.info.heroNm)}` })) }, W, H });
  fs.writeFileSync(path.join(OUT, `contact_${v}.png`), Buffer.from(sheet.split(',')[1], 'base64'));
  for (const t of AT) { const g = await grab(t); await png(g.buf, W, H, SC, path.join(OUT, `dive_${v}_t${t}.png`)); }
  if (process.env.SHEETS) continue;
  // the video
  const file = path.join(OUT, `dive_${v}.mp4`);
  const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
    '-vf', `scale=${W * SC}:${H * SC}:flags=neighbor`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-an', '-movflags', '+faststart', file]);
  const done = new Promise((res, rej) => ff.on('exit', (c) => (c ? rej(new Error('ffmpeg ' + c)) : res())));
  let last = null, run = 0, worst = 0, minCol = 1e9, beatRun = 0;
  for (let i = 0; i < N; i++) {
    const t = i / FPS;
    const g = await grab(t);
    const s = stats(g.buf);
    if (s.colours < 8) errors.push(`${v} frame ${i}: only ${s.colours} colours`);
    minCol = Math.min(minCol, s.colours);
    const held = g.info.phase === 'beat';
    if (last === s.sum) { run++; if (!held) worst = Math.max(worst, run); else beatRun = Math.max(beatRun, run); } else run = 0;
    last = s.sum;
    if (!ff.stdin.write(g.buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 60 === 0) process.stdout.write(`  ${v} ${i}/${N}\r`);
  }
  ff.stdin.end(); await done;
  if (worst > 12) errors.push(`${v}: ${worst + 1} same frames in a row outside a beat`);
  report.push({ v, name: meta.name, seconds: +meta.duration.toFixed(2), frames: N, minColours: minCol, longestStill: worst + 1, beatStill: beatRun + 1 });
  console.log(`  ok ${file}`);
}
await browser.close();
console.log(JSON.stringify(report, null, 1));
if (errors.length) { console.error('FAIL', errors.slice(0, 20)); process.exit(1); }
console.log('dive.drafts: done in', OUT);
