// CR-perf R1: per-tick sim, rules and bot timing in a full headless 5v5 bot match.
// node --expose-gc simtick.mjs <seed> [difficulty]
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { queueCommand, stepSim } from '../../../../../../../../public/hollow-crown/engine/sim/index.js';
const R = new URL('../../../../../../../../public/hollow-crown/', import.meta.url);
const seed = Number(process.argv[2] || 1), diff = process.argv[3] || 'normal';
const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
const C = await import(new URL('game/content/index.js', R));
const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const tl0 = performance.now();
const m = createHeadlessMatch({ level, seed, difficulty: diff, size: 5 });
const loadMs = performance.now() - tl0;
const { ctx, rules, bots } = m;
const LIMIT = (C.ECONOMY.hardStop + 5) * 30;
const think = [], sim = [], rl = [], tot = [], live = [];
let heapAt = null, heapEnd = 0, heapMin = Infinity, heapMax = 0;
let tick = 0;
while (rules.winner() < 0 && tick < LIMIT) {
  const a = performance.now();
  for (const b of bots) { const cmds = b.think(ctx.tick); for (let c = 0; c < cmds.length; c++) queueCommand(ctx, cmds[c]); }
  const b2 = performance.now();
  stepSim(ctx);
  const c2 = performance.now();
  rules.step();
  const d = performance.now();
  think.push(b2 - a); sim.push(c2 - b2); rl.push(d - c2); tot.push(d - a); live.push(ctx.world.count);
  tick++;
  if (tick === 1800 && global.gc) { global.gc(); heapAt = process.memoryUsage().heapUsed; }
  if (tick > 1800 && tick % 900 === 0 && global.gc) { global.gc(); const h = process.memoryUsage().heapUsed; (globalThis.HS ||= []).push(+(h/1e6).toFixed(2)); heapMin = Math.min(heapMin, h); heapMax = Math.max(heapMax, h); heapEnd = h; }
}
const st = (a) => { const s = a.slice().sort((x, y) => x - y); const q = (p) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; return { mean: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3), p50: +q(0.5).toFixed(3), p99: +q(0.99).toFixed(3), max: +s[s.length - 1].toFixed(2), over8: a.filter((v) => v > 8).length, over3: a.filter((v) => v > 3).length }; };
// worst 1-second window of think
let w = 0; for (let i = 30; i <= think.length; i++) { let s = 0; for (let k = i - 30; k < i; k++) s += think[k]; w = Math.max(w, s / 30); }
const big = []; tot.forEach((v, i) => { if (v > 6) big.push([i, +v.toFixed(1), +think[i].toFixed(1), +sim[i].toFixed(1), +rl[i].toFixed(1)]); }); console.error("ticks over 6 ms [tick, total, think, sim, rules]:", JSON.stringify(big));
const imax = tot.indexOf(Math.max(...tot));
console.log(JSON.stringify({ seed, diff, loadMs: +loadMs.toFixed(0), ticks: tick, time: rules.time(), winner: rules.winner(), peakLive: Math.max(...live),
  total: st(tot), think: st(think), thinkWorstSecondMean: +w.toFixed(3), sim: st(sim), rules: st(rl), worstTickAt: `${(imax / 30).toFixed(1)}s`,
  heapAfterWarmMB: heapAt && +(heapAt / 1e6).toFixed(2), heapEndMB: +(heapEnd / 1e6).toFixed(2), heapGrowthMB: heapAt && +((heapEnd - heapAt) / 1e6).toFixed(2), heapSeries: globalThis.HS, heapRangeMB: [+(heapMin / 1e6).toFixed(2), +(heapMax / 1e6).toFixed(2)] }));
