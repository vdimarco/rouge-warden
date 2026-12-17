#!/usr/bin/env node
// Unit LOD hook (R3 P3E, M-PERF): renderer.setUnitLod({ meshes, qualities }). The real LOD meshes come in R4;
// this check maps every animated unit mesh in the match-fight scene to a 12-triangle box rigged to bone 0
// (a stand-in LOD), on Low, and reads:
//   - stats.lodGroups > 0 and the triangle count drops
//   - the frame changes while the hook is on, and is byte-equal to the first frame once it is off again
//   - on High (not in qualities) the hook does nothing
// Usage: NODE_PATH=/opt/node22/lib/node_modules SITE_URL=http://127.0.0.1:8765 node qa/hollow-crown/unit-lod.e2e.mjs
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
let passed = 0, failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (ok) passed++; else failed++; };

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${SITE}/hollow-crown/?test&scene=match-fight&quality=low`);
await page.waitForFunction(() => window.__hc && window.__hcApp, null, { timeout: 60000 });
const r = await page.evaluate(async () => {
  await window.__hc.ready;
  const hc = window.__hc, R = window.__hcApp.renderer;
  hc.scene('match-fight');
  for (let i = 0; i < 10; i++) hc.step(1);
  const hash = () => { const d = R.readLowRes(); let h = 2166136261; for (let i = 0; i < d.length; i += 3) h = Math.imul(h ^ d[i], 16777619); return h >>> 0; };
  hc.render();
  const base = hash(), tris0 = hc.stats().tris;
  const dl = R.drawList, ids = dl.order.filter((id) => { const g = dl.groups.get(id); return g.skinned && g.count; });
  // A small box mesh rigged to bone 0, one copy per unit mesh, stands in for the R4 LOD meshes.
  const P = [[-0.3, 0, -0.3], [0.3, 0, -0.3], [0.3, 1.2, -0.3], [-0.3, 1.2, -0.3], [-0.3, 0, 0.3], [0.3, 0, 0.3], [0.3, 1.2, 0.3], [-0.3, 1.2, 0.3]];
  const F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [3, 7, 6], [3, 6, 2], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5]];
  const positions = [], colors = [], attrs = [];
  for (const f of F) for (const k of f) { positions.push(...P[k]); colors.push(150, 120, 100, 255); attrs.push(0, 0, 0, 0); }
  const meshes = new Map();
  for (const id of ids) meshes.set(id, R.uploadMesh({ positions: new Float32Array(positions), colors: new Uint8Array(colors), attrs: new Uint8Array(attrs) }));
  const n = R.setUnitLod({ meshes });
  const st = () => { hc.render(); const s = hc.stats(); return { tris: s.tris, lodGroups: R.lodGroups }; };
  const sOn = st(); const hOn = hash();
  R.setUnitLod(null); const sOff = st(); const hOff = hash();
  R.setUnitLod({ meshes }); hc.setQuality('high'); const sHigh = st();
  R.setUnitLod(null); hc.setQuality('low');
  return { ids: ids.length, base, tris0, n, lodOn: sOn.lodGroups, trisOn: sOn.tris, lodHigh: sHigh.lodGroups, lodOff: sOff.lodGroups, trisOff: sOff.tris, hOn, hOff };
});
const r2 = r;
check(r.ids >= 2, `match-fight draws animated unit groups (${r.ids})`);
check(r2.n === r.ids && r2.lodOn > 0, `setUnitLod maps ${r2.n} meshes; ${r2.lodOn} groups drawn with their LOD on Low`);
check(r2.trisOn < r.tris0, `triangles drop with the LOD (${r.tris0} -> ${r2.trisOn})`);
check(r2.hOn !== r.base, 'the frame changes while the LOD is on');
check(!r2.lodHigh, `High is not in qualities: no LOD groups (${r2.lodHigh})`);
check(!r2.lodOff && r2.hOff === r.base && r2.trisOff === r.tris0, `setUnitLod(null): the frame and triangles are back (${r2.trisOff})`);
check(errors.length === 0, `no page errors ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
