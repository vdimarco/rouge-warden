// CR-code R1: bytes allocated per match tick in the headless match (sim + rules, and bots apart).
// node --expose-gc --max-semi-space-size=128 tickalloc.mjs [seed] [warmTicks] [measureTicks]
import fs from 'node:fs';
import { PerformanceObserver } from 'node:perf_hooks';
const R = new URL('../../../../../../../../public/hollow-crown/', import.meta.url);
const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
const { stepSim, queueCommand } = await import(new URL('engine/sim/index.js', R));
const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const seed = +(process.argv[2] || 1), warm = +(process.argv[3] || 3000), N = +(process.argv[4] || 900);
const m = createHeadlessMatch({ level, seed, difficulty: 'normal', size: 5 });
const { ctx, rules, bots } = m;
let gcs = 0; new PerformanceObserver((l) => { gcs += l.getEntries().length; }).observe({ entryTypes: ['gc'] });
m.step(warm);
const res = { base: [], sim: [], rules: [], bots: [], simMs: 0, rulesMs: 0, botsMs: 0 };
const cmdsBuf = [];
global.gc(); await new Promise((r) => setTimeout(r, 20));
for (let k = 0; k < N; k++) {
  let hb = process.memoryUsage().heapUsed;
  let h0 = process.memoryUsage().heapUsed, g0 = gcs, t0 = performance.now();
  cmdsBuf.length = 0;
  for (const b of bots) { const c = b.think(ctx.tick); for (let i = 0; i < c.length; i++) queueCommand(ctx, c[i]); }
  let h1 = process.memoryUsage().heapUsed, t1 = performance.now();
  stepSim(ctx);
  let h2 = process.memoryUsage().heapUsed, t2 = performance.now();
  rules.step();
  let h3 = process.memoryUsage().heapUsed, t3 = performance.now();
  res.botsMs += t1 - t0; res.simMs += t2 - t1; res.rulesMs += t3 - t2;
  if (h1 >= h0 && h2 >= h1 && h3 >= h2 && h0 >= hb) { res.base.push(h0 - hb); res.bots.push(h1 - h0); res.sim.push(h2 - h1); res.rules.push(h3 - h2); }
}
const st = (a) => { const s = a.slice().sort((x, y) => x - y); const mean = a.reduce((x, y) => x + y, 0) / (a.length || 1); return { n: a.length, mean: Math.round(mean), median: s[s.length >> 1], p90: s[Math.floor(s.length * 0.9)], max: s[s.length - 1], zero: a.filter((v) => v <= 0).length }; };
console.log(JSON.stringify({ seed, warm, N, time: rules.time().toFixed?.(1) ?? rules.time(), units: ctx.world.count, base: st(res.base), sim: st(res.sim), rules: st(res.rules), bots: st(res.bots), msPerTick: { sim: +(res.simMs / N).toFixed(3), rules: +(res.rulesMs / N).toFixed(3), bots: +(res.botsMs / N).toFixed(3) } }, null, 1));
process.exit(0);
