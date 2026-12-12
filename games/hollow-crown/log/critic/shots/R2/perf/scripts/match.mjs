// CR-perf R1: __hc.stats() through a full bot match, timed frame windows, a map fly-over and load times.
// node match.mjs '{"q":"low","w":640,"h":360,"fly":1,"shots":"dir"}'
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const c = JSON.parse(process.argv[2] || '{}');
const browser = await chromium.launch({ args: ARGS });
const page = await browser.newPage({ viewport: { width: c.w || 640, height: c.h || 360 }, deviceScaleFactor: c.dpr || 1 });
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const t0 = Date.now();
await page.goto(`${SITE}/hollow-crown/?test&quality=${c.q || 'low'}&seed=${c.seed || 1}`);
await page.waitForFunction(() => window.__hc, null, { timeout: 120000 });
const load = await page.evaluate(async () => { await window.__hc.ready; return { readyAt: performance.now(), nav: performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd }; });
load.wallMs = Date.now() - t0;
const out = c.fly ? {} : await page.evaluate(async (c) => {
  const hc = window.__hc;
  hc.setQuality(c.q || 'low');
  const gl = document.getElementById('game').getContext('webgl2');
  const px = new Uint8Array(4); const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const ts = performance.now();
  await hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, bot: true, seed: c.seed || 1 });
  sync();
  const startMs = performance.now() - ts;
  const K = ['draws', 'tris', 'lights', 'particles', 'cpuMs', 'rendererCpuMs', 'animMs', 'units', 'rigs'];
  const mx = {}, sum = {}; let n = 0; const samples = [];
  const hot = []; const note = (s, t) => { n++; if (s.particles >= 3000 || s.animMs > 10 || s.cpuMs > 20) hot.push({ t: Math.round(t), particles: s.particles, animMs: +s.animMs.toFixed(1), cpuMs: +s.cpuMs.toFixed(1), units: s.units, mood: hc.state().mood }); for (const k of K) { mx[k] = Math.max(mx[k] ?? -Infinity, s[k]); sum[k] = (sum[k] || 0) + s[k]; } if (n % 20 === 0) samples.push({ t: Math.round(t), draws: s.draws, tris: s.tris, lights: s.lights, particles: s.particles, units: s.units, cpuMs: +s.cpuMs.toFixed(2) }); };
  const windows = [];
  const timed = (label, frames) => {
    const tm = [], cpu = [], sim = [];
    for (let i = 0; i < frames; i++) { const a = performance.now(); hc.step(1); sync(); tm.push(performance.now() - a); const s = hc.stats(); cpu.push(s.cpuMs); sim.push(s.simMs); note(s, hc.state().time); }
    const q = (arr, p) => { const s = arr.slice().sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))].toFixed(2); };
    const s = hc.stats();
    windows.push({ label, t: Math.round(hc.state().time), median: q(tm, 0.5), p95: q(tm, 0.95), max: q(tm, 1), cpuMedian: q(cpu, 0.5), cpuP95: q(cpu, 0.95), simMsMedian: q(sim, 0.5), simMsMax: q(sim, 1), draws: s.draws, lights: s.lights, particles: s.particles, units: s.units });
  };
  const marks = c.marks || [60, 240, 480, 720, 960];
  let mi = 0, worst = { draws: 0 };
  const tStart = performance.now();
  const thinkAt0 = hc.state().match;
  while (true) {
    const st = hc.state();
    if (st.winner !== null || st.time > 1210 || performance.now() - tStart > (c.budgetMs || 600000)) break;
    if (mi < marks.length && st.time >= marks[mi]) { timed(`t${marks[mi]}`, c.frames || 90); mi++; continue; }
    hc.step(30); sync();
    const s = hc.stats(); note(s, st.time);
    if (s.draws > worst.draws) worst = { draws: s.draws, tris: s.tris, t: Math.round(st.time) };
  }
  const st = hc.state();
  const avg = {}; for (const k of K) avg[k] = +(sum[k] / n).toFixed(2);
  return { hot: hot.slice(0, 40), hotCount: hot.length, startMs: Math.round(startMs), end: { time: Math.round(st.time), winner: st.winner, ticks: st.match.ticks, thinkMsPerTick: +(st.match.thinkMs / st.match.ticks).toFixed(3), simMsPerTick: +(st.match.simMs / st.match.ticks).toFixed(3) }, frames: n, max: mx, avg, worst, windows, samples: samples.slice(0, 80), quality: hc.stats().quality, low: hc.stats().low };
}, c);
let fly = null;
if (c.fly) {
  fly = await page.evaluate(async (c) => {
    const hc = window.__hc;
    hc.setQuality(c.q || 'high');
    await hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, bot: true, lock: false, seed: c.seed || 1 });
    while (hc.state().time < (c.flyAt || 480) && hc.state().winner === null) hc.step(30);
    const flyTime = Math.round(hc.state().time);
    const res = [];
    for (const zoom of [0, 1, 2]) {
      hc.setZoom(zoom);
      for (let z = 4; z <= 124; z += c.flyStep || 8) for (let x = 4; x <= 124; x += c.flyStep || 8) {
        hc.camera(x, z); hc.render(); const s = hc.stats(); const ci = hc.cameraInfo();
        res.push({ zoom: ci.zoom, x, z, cx: +ci.target[0].toFixed(1), cz: +ci.target[1].toFixed(1), draws: s.draws, tris: s.tris, lights: s.lights, cpuMs: +s.rendererCpuMs.toFixed(2) });
      }
    }
    res.sort((a, b) => b.draws - a.draws);
    const tris = res.slice().sort((a, b) => b.tris - a.tris);
    const lights = res.slice().sort((a, b) => b.lights - a.lights);
    return { flyTime, spots: res.length, top: res.slice(0, 6), topTris: tris.slice(0, 3), topLights: lights.slice(0, 3), medianDraws: res[Math.floor(res.length / 2)].draws };
  }, c);
  if (c.shots && fly.top[0]) {
    await page.evaluate((t) => { window.__hc.setZoom(t.zoom); window.__hc.camera(t.x, t.z); window.__hc.render(); }, fly.top[0]);
    await page.screenshot({ path: `${c.shots}/flyover-worst-${c.q}-${c.w}x${c.h}.png` });
  }
}
console.log(JSON.stringify({ cfg: c, load, ...out, fly, errs: errs.slice(0, 5) }, null, 1));
await browser.close();
