// CR-code R1: ARCHITECTURE 5 "Sim" target on the headless match: mean tick under 3 ms, max under 8 ms,
// heap growth under 1 MB after warm-up (gc before and after). Tick = bots + stepSim + rules.
// node --expose-gc simtarget.mjs [seed]
import fs from 'node:fs';
const R = new URL('../../../../../../../../public/hollow-crown/', import.meta.url);
const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const seed = +(process.argv[2] || 1);
const m = createHeadlessMatch({ level, seed, difficulty: 'normal', size: 5 });
const WARM = 3000; m.step(WARM);
global.gc(); global.gc(); const h0 = process.memoryUsage().heapUsed;
let n = 0, sum = 0, max = 0, maxAt = 0; const ms = [];
while (m.winner() < 0 && m.ctx.tick < 36000 + 30) {
  const t0 = performance.now(); m.step(1); const d = performance.now() - t0;
  sum += d; n++; ms.push(d); if (d > max) { max = d; maxAt = m.time(); }
}
global.gc(); global.gc(); const h1 = process.memoryUsage().heapUsed;
ms.sort((a, b) => a - b);
const over8 = ms.filter((x) => x > 8).length;
console.log(JSON.stringify({ seed, end: m.time().toFixed(0), winner: m.winner(), ticks: n, meanMs: +(sum / n).toFixed(3), p99: +ms[Math.floor(n * 0.99)].toFixed(2), maxMs: +max.toFixed(2), maxAtS: +maxAt.toFixed(1), ticksOver8ms: over8, heapGrowthMB: +((h1 - h0) / 1048576).toFixed(2) }));
process.exit(0);
