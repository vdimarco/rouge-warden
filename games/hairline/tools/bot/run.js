// Bot runner. Pure code: it works on any object with the __hl shape, so it runs in node on a toy sim and in Playwright on the game.
//   hl = { setSeed(n), step(n, inputs), state(), goto?(view, room, spawn?) }  (sync or async)
// runBot({ hl, seeds, maxTicks, chunk, newPolicy, biomeOf }) -> report
import { createPolicy } from './policy.js';

const defaultBiomeOf = (s) => s.biome || (/^(b[123]|hub)/i.test(s.room || '') ? String(s.room).split('_')[0].toUpperCase() : 'B1');
const isBoss = (s) => !!s.boss || /boss|arena/i.test(s.room || '');

// Play one seed. Returns { seed, outcome:'boss'|'dead'|'timeout', ticks, room, biome, rooms:[...], ticksByBiome }.
export async function playSeed(hl, seed, opts = {}) {
  const { maxTicks = 60 * 60 * 20, chunk = 6, newPolicy = createPolicy, biomeOf = defaultBiomeOf, onChunk } = opts;
  await hl.setSeed(seed);
  if (opts.start && hl.goto) await hl.goto(opts.start.view, opts.start.room, opts.start.spawn);
  const pol = newPolicy();
  const rooms = new Set();
  const ticksByBiome = {};
  let s = await hl.state();
  const t0 = s.tick || 0;
  let outcome = 'timeout';
  while (((s.tick || 0) - t0) < maxTicks) {
    if (s.room) rooms.add(s.room);
    if (isBoss(s)) { outcome = 'boss'; if (!opts.fightBoss) break; }
    if (s.hero && s.hero.hp <= 0) { outcome = 'dead'; break; }
    const inp = pol.act(s);
    await hl.step(chunk, inp);
    const nxt = await hl.state();
    const b = biomeOf(s);
    ticksByBiome[b] = (ticksByBiome[b] || 0) + ((nxt.tick || 0) - (s.tick || 0));
    s = nxt;
    if (onChunk) onChunk(s);
  }
  if (s.hero && s.hero.hp <= 0 && outcome !== 'boss') outcome = 'dead';
  return { seed, outcome, ticks: (s.tick || 0) - t0, room: s.room, biome: biomeOf(s), rooms: [...rooms], ticksByBiome };
}

// Play many seeds and summarise. seeds is a count (1..n) or a list.
export async function runBot(opts) {
  const { hl, seeds = 20 } = opts;
  const list = Array.isArray(seeds) ? seeds : Array.from({ length: seeds }, (_, i) => i + 1);
  const runs = [];
  for (const seed of list) runs.push(await playSeed(hl, seed, opts));
  return summarize(runs, opts.totalRooms);
}

export function summarize(runs, totalRooms) {
  const reachedBoss = runs.filter((r) => r.outcome === 'boss').length;
  const deaths = runs.filter((r) => r.outcome === 'dead').map((r) => ({ seed: r.seed, room: r.room, biome: r.biome, seconds: +(r.ticks / 60).toFixed(1) }));
  const sums = {}, counts = {};
  for (const r of runs) for (const [b, t] of Object.entries(r.ticksByBiome)) { sums[b] = (sums[b] || 0) + t; counts[b] = (counts[b] || 0) + 1; }
  const meanSecondsByBiome = {};
  for (const b of Object.keys(sums)) meanSecondsByBiome[b] = +(sums[b] / counts[b] / 60).toFixed(1);
  const deathsByRoom = {};
  for (const d of deaths) deathsByRoom[d.room] = (deathsByRoom[d.room] || 0) + 1;
  const union = new Set(runs.flatMap((r) => r.rooms));
  const meanRooms = runs.length ? runs.reduce((a, r) => a + r.rooms.length, 0) / runs.length : 0;
  return {
    seeds: runs.length, reachedBoss, died: deaths.length, timeouts: runs.filter((r) => r.outcome === 'timeout').length,
    deaths, deathsByRoom, meanSecondsByBiome,
    coverage: { meanRoomsPerRun: +meanRooms.toFixed(1), roomsSeen: union.size, totalRooms: totalRooms ?? null, fraction: totalRooms ? +(union.size / totalRooms).toFixed(2) : null },
    runs: runs.map((r) => ({ seed: r.seed, outcome: r.outcome, seconds: +(r.ticks / 60).toFixed(1), room: r.room })),
  };
}

export function formatReport(rep) {
  const L = [];
  L.push(`bot report: ${rep.seeds} seeds`);
  L.push(`  reached the boss: ${rep.reachedBoss} of ${rep.seeds}`);
  L.push(`  died: ${rep.died}   timed out: ${rep.timeouts}`);
  const dr = Object.entries(rep.deathsByRoom).sort((a, b) => b[1] - a[1]);
  L.push(`  deaths by room: ${dr.length ? dr.map(([r, n]) => `${r} x${n}`).join(', ') : 'none'}`);
  L.push(`  mean time per biome (s): ${Object.entries(rep.meanSecondsByBiome).map(([b, s]) => `${b} ${s}`).join(', ') || 'n/a'}`);
  L.push(`  coverage: ${rep.coverage.meanRoomsPerRun} rooms per run, ${rep.coverage.roomsSeen} seen${rep.coverage.totalRooms ? ` of ${rep.coverage.totalRooms} (${Math.round(rep.coverage.fraction * 100)}%)` : ''}`);
  return L.join('\n');
}
