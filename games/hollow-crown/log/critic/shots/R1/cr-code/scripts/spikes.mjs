// CR-code R1: the slowest ticks of a headless match, split into bots / sim / rules (ms).
import fs from 'node:fs';
const R = new URL('../../../../../../../../public/hollow-crown/', import.meta.url);
const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
const { stepSim, queueCommand } = await import(new URL('engine/sim/index.js', R));
const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const seed = +(process.argv[2] || 1);
const m = createHeadlessMatch({ level, seed, difficulty: 'normal', size: 5 });
const { ctx, rules, bots } = m; const rows = [];
m.step(300);
while (rules.winner() < 0 && ctx.tick < 36030) {
  const t0 = performance.now();
  for (const b of bots) { const c = b.think(ctx.tick); for (let i = 0; i < c.length; i++) queueCommand(ctx, c[i]); }
  const t1 = performance.now(); stepSim(ctx); const t2 = performance.now(); rules.step(); const t3 = performance.now();
  rows.push([t3 - t0, t1 - t0, t2 - t1, t3 - t2, rules.time()]);
}
rows.sort((a, b) => b[0] - a[0]);
const top = (k) => rows.slice().sort((a, b) => b[k] - a[k])[0];
console.log(`seed ${seed}: ${rows.length} ticks; worst total ${rows.slice(0, 5).map((r) => `${r[0].toFixed(1)} ms (bots ${r[1].toFixed(1)}, sim ${r[2].toFixed(1)}, rules ${r[3].toFixed(1)}) at ${r[4].toFixed(0)} s`).join('; ')}`);
console.log(`worst bots ${top(1)[1].toFixed(1)} ms, worst sim ${top(2)[2].toFixed(1)} ms, worst rules ${top(3)[3].toFixed(1)} ms; ticks over 8 ms: ${rows.filter((r) => r[0] > 8).length}`);
process.exit(0);
