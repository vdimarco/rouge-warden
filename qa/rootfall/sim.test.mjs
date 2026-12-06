// Rootfall: bot matches end, and the same seed plays the same match.
// node qa/rootfall/sim.test.mjs
import { Game } from "../../public/rootfall/js/sim.js";
let fail = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) fail++; };
const play = (seed, difficulty = "normal") => {
  const g = new Game({ seed, difficulty, keepEvents: false });
  const t0 = performance.now(); let worst = 0;
  while (!g.over && g.t < 45 * 60) { const a = performance.now(); g.step(); worst = Math.max(worst, performance.now() - a); }
  return { g, ms: (performance.now() - t0) / g.tick, worst };
};
for (const seed of [1, 2, 3]) {
  const { g, ms } = play(seed);
  check(!!g.over, `seed ${seed}: a Heartwood falls within 45 minutes (${g.over ? (g.over.t / 60).toFixed(1) + " min, winner " + g.over.winner : "no winner"})`);
  check(g.heroes.every((h) => h.level >= 8), `seed ${seed}: every hero reaches level 8 (${g.heroes.map((h) => h.level).join(",")})`);
  check(g.heroes.reduce((s, h) => s + h.kills, 0) > 10, `seed ${seed}: heroes fall and come back (${g.score.join(" to ")})`);
  check(g.heroes.every((h) => h.items.some(Boolean)), `seed ${seed}: every bot buys items`);
  check(g.heroes.some((h) => h.lh > 30), `seed ${seed}: bots last-hit creeps`);
  check(ms < 2, `seed ${seed}: a tick takes ${ms.toFixed(3)} ms on average (under 2)`);
}
const a = play(7), b = play(7);
check(a.g.over && b.g.over && a.g.over.tick === b.g.over.tick && a.g.over.winner === b.g.over.winner && a.g.hash() === b.g.hash(), `the same seed ends on the same tick with the same winner (${a.g.over?.tick} and ${b.g.over?.tick})`);
process.exit(fail ? 1 : 0);
