// Critic capture (R0a CR-style). Writes screenshots and raw low-res buffers.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire('/home/user/rouge-warden/qa/browser/package.json');
const { chromium } = require('playwright');
const OUT = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0b';
const RAW = '/tmp/claude-0/s/880271028283/scratchpad/rawb';
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(RAW, { recursive: true });
const SITE = 'http://127.0.0.1:8765';
const QUAL = process.env.Q || 'high';
const SCENES = [
  ['lane-dusk', 'lane-dusk', null],
  ['clash-night', 'clash-night', null],
  ['day', 'day', null],
  ['dusk', 'lane-dusk', 'dusk'],
  ['night', 'lane-dusk', 'night'],
];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto(`${SITE}/hollow-crown/?test`);
await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
await page.evaluate(async () => { await window.__hc.ready; });
// Title screen
await page.evaluate(() => window.__hc.title());
await page.screenshot({ path: path.join(OUT, 'title-1280x720.png') });
const dump = async (name) => {
  const b = await page.evaluate(() => { const r = window.__hc.readLowRes(); return { w: r.w, h: r.h, d: r.data }; });
  fs.writeFileSync(path.join(RAW, name + '.json'), JSON.stringify({ w: b.w, h: b.h }));
  fs.writeFileSync(path.join(RAW, name + '.bin'), Buffer.from(Uint8Array.from(b.d)));
};
const dumpPass = async (name, pass) => {
  const b = await page.evaluate((p) => { const r = window.__hc.readPass(p); return { w: r.w, h: r.h, d: r.data }; }, pass);
  fs.writeFileSync(path.join(RAW, name + '.json'), JSON.stringify({ w: b.w, h: b.h }));
  fs.writeFileSync(path.join(RAW, name + '.bin'), Buffer.from(Uint8Array.from(b.d)));
};
await dump('title-final');
const info = {};
for (const [label, scene, mood] of SCENES) {
  const r = await page.evaluate(({ scene, mood, q }) => {
    const hc = window.__hc;
    hc.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null });
    hc.scene(scene);
    const ql = hc.setQuality(q);
    if (mood) hc.setMood(mood);
    hc.step(45);
    // lamp ground points (scenes.js lampsAlong: step 6 from 3, side lane.w/2+0.35, skip river)
    const lamps = [];
    if (scene === 'lane-dusk' || scene === 'day') {
      const a=[40,88], b=[88,40]; const dx=b[0]-a[0], dz=b[1]-a[1], L=Math.hypot(dx,dz), ux=dx/L, uz=dz/L, px=-uz, pz=ux;
      const sd=(x,z)=>{const ax=40,az=40,vx=48,vz=48; let t=((x-ax)*vx+(z-az)*vz)/(vx*vx+vz*vz); t=Math.max(0,Math.min(1,t)); return Math.hypot(x-ax-vx*t,z-az-vz*t);};
      for (let t=3; t<L; t+=6) for (const s of [-1,1]) { const x=a[0]+ux*t+px*2.15*s, z=a[1]+uz*t+pz*2.15*s; if (sd(x,z)<2.1+1.4 && Math.hypot(x-64,z-64)>3.2) continue; lamps.push({x,z,p:hc.project(x,0,z)}); }
    }
    const marks = { ring: hc.project(64,0,64), watch: hc.project(52.5,0,69.5), crystal: hc.project(73.5,0,59.5) };
    return { report: hc.report(), cam: hc.cameraInfo(), state: hc.state().mood, ql, lamps, marks };
  }, { scene, mood, q: QUAL });
  info[label] = r;
  await page.screenshot({ path: path.join(OUT, `${label}-${QUAL}-1280x720.png`) });
  await dump(`${label}-final`);
  for (const p of ['albedo', 'id', 'material', 'lit', 'glow', 'edges', 'normal']) await dumpPass(`${label}-${p}`, p);
  const variants = { noglow: { glow: false }, nolights: { lights: false }, nopal: { palette: false }, noout: { outlines: false } };
  for (const [vn, flags] of Object.entries(variants)) {
    await page.evaluate((f) => { const hc = window.__hc; hc.debug(f); hc.render(); }, flags);
    await dump(`${label}-${vn}`);
    await page.evaluate((f) => { const hc = window.__hc; const g = {}; for (const k in f) g[k] = true; hc.debug(g); hc.render(); }, flags);
  }
  // Shimmer on the real scene: pan the camera in small steps with time held, compare static pixels.
  if (label === 'lane-dusk') {
    const sh = await page.evaluate(() => {
      const hc = window.__hc;
      const c0 = hc.cameraInfo().target.slice();
      const frames = [];
      for (let k = 0; k < 12; k++) {
        hc.camera(c0[0] + k * 0.037, c0[1] - k * 0.021);
        hc.render();
        const ci = hc.cameraInfo();
        const r = hc.readLowRes();
        frames.push({ snapped: ci.snapped, frac: ci.frac, w: r.w, h: r.h, d: r.data });
      }
      hc.camera(c0[0], c0[1]);
      return frames.map((f) => ({ snapped: f.snapped, frac: f.frac, w: f.w, h: f.h, d: f.d }));
    });
    sh.forEach((f, k) => {
      fs.writeFileSync(path.join(RAW, `shim-${k}.json`), JSON.stringify({ w: f.w, h: f.h, snapped: f.snapped, frac: f.frac }));
      fs.writeFileSync(path.join(RAW, `shim-${k}.bin`), Buffer.from(Uint8Array.from(f.d)));
    });
  }
}
// palette size + UI check: palette colors
const pal = await page.evaluate(async () => { const m = await import('/hollow-crown/engine/render/palette.js'); return m.DEFAULT_PALETTE; });
fs.writeFileSync(path.join(RAW, 'palette.json'), JSON.stringify(pal));
fs.writeFileSync(path.join(RAW, 'info.json'), JSON.stringify(info, null, 1));
console.log(JSON.stringify(info, null, 1));
console.log('errors', errs);
await browser.close();
