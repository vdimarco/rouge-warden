// Hollow Crown balance harness (R6 P6B). Swap matches (each seed twice, the picks on both sides), per side.
// node qa/hollow-crown/balance.mjs <seeds> [tier] [seed] [--size 3|5] [--jobs N] [--creeps] [--gate]
//   Reports per side: wins with a 95% interval, structures lost, and the damage done to structures,
//   split by source: waves (lane creeps), heroes (and their summons), the boss (Cindermaw), camps and
//   the river guardian, and other structures. Per hero: win rate with a 95% Wilson interval.
//   --creeps: no hero bot moves (all heroes stand at the fountain), so only the waves fight. This shows a
//   bias in the map or the wave rules alone.
//   --gate: exit 1 unless each side wins 45 to 55% (the P6B gate over 100 swap seeds is `balance.mjs 50`).
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const R = process.env.HC_ROOT ? new URL('file://' + process.env.HC_ROOT.replace(/\/?$/, '/')) : new URL('../../public/hollow-crown/', import.meta.url);
const SRC = ['wave', 'hero', 'boss', 'neutral', 'tower', 'other'];

async function play({ seed, tier, size, swap, creeps }) {
  const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
  const { disjointPicks } = await import(new URL('game/bots/picks.js', R));
  const C0 = await import(new URL('game/content/index.js', R));
  // HC_ECON (experiments only, as in bot.mjs): ECONOMY entries merged over the real ones
  let C = C0;
  if (process.env.HC_ECON) {
    const X = JSON.parse(process.env.HC_ECON), E = { ...C0.ECONOMY };
    for (const k of Object.keys(X)) E[k] = typeof X[k] === 'object' && X[k] ? { ...(E[k] || {}), ...X[k] } : X[k];
    C = { ...C0, ECONOMY: E };
  }
  const { createRng } = await import(new URL('engine/core/index.js', R));
  const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
  const pickRng = createRng(seed * 7 + 3).stream('picks');
  let picks = disjointPicks({ size, rng: () => pickRng.float() });
  if (swap) picks = [picks[1], picks[0]];
  let skip = [];
  if (creeps) {
    const probe = createHeadlessMatch({ level: JSON.parse(JSON.stringify(level)), seed, difficulty: tier, size, picks, content: C });
    skip = probe.heroes.map((h) => h.id);
  }
  const m = createHeadlessMatch({ level, seed, difficulty: tier, size, picks, content: C, skip });
  const { ctx, rules } = m;
  const w = ctx.world, f = w.f;
  const heroIds = new Set(m.heroes.map((h) => h.id));
  // structure damage taken by team (the team that owns the structure), by source kind
  const taken = [0, 1].map(() => Object.fromEntries(SRC.map((k) => [k, 0])));
  const kindOf = (s) => {
    if (!w.alive(s)) return 'other';
    const i = w.idx(s), mk = f.mask[i];
    if (heroIds.has(s) || (mk & 4)) return 'hero';
    if (mk & 16384) return 'hero'; // summons
    if (rules.boss && rules.boss.id === s) return 'boss';
    if (mk & 16) return 'neutral';
    if (mk & 8) return 'wave';
    if (mk & 32) return 'tower';
    return 'other';
  };
  ctx.events.on('damaged', (e) => {
    if (!(e.amount > 0) || !w.alive(e.target)) return;
    const j = w.idx(e.target);
    if (!(f.mask[j] & 32)) return;
    const t = f.team[j];
    if (t !== 0 && t !== 1) return;
    taken[t][kindOf(e.source)] += e.amount;
  });
  const kills = [0, 0], lost = [0, 0];
  let kills6 = null, gold6 = null, firstLost = -1;
  ctx.events.on('heroKilled', (e) => { if (e.killer >= 0) kills[1 - e.team]++; });
  const laneLost = [[0, 0, 0], [0, 0, 0]];
  let firstLane = -1;
  ctx.events.on('structureDestroyed', (e) => { lost[e.team]++; if (e.lane >= 0 && e.lane < 3 && (e.team === 0 || e.team === 1)) laneLost[e.team][e.lane]++; if (firstLost < 0) { firstLost = e.team; firstLane = e.lane; } });
  // objectives taken by team: the boss and the river guardian
  const obj = { boss: [0, 0], guardian: [0, 0] };
  ctx.events.on('bossKilled', (e) => { if (e.team === 0 || e.team === 1) obj.boss[e.team]++; });
  ctx.events.on('guardianKilled', (e) => { if (e.team === 0 || e.team === 1) obj.guardian[e.team]++; });
  const LIMIT = (C.ECONOMY.hardStop + 5) * 30;
  while (rules.winner() < 0 && m.ticks < LIMIT) {
    m.step();
    if (m.ticks === 360 * 30) {
      kills6 = kills.slice();
      const hs = rules.state().heroes;
      gold6 = [0, 1].map((t) => hs.filter((h) => h.team === t).reduce((a, h) => a + (h.goldEarned ?? h.gold), 0));
    }
  }
  return { seed, swap, picks: m.picks, winner: rules.winner(), length: rules.time(), reason: rules.state().endReason, taken, kills, lost, kills6, gold6, firstLost, firstLane, laneLost, obj };
}

function runAll(jobs, specs, onDone) {
  const results = new Array(specs.length);
  let next = 0, running = 0;
  return new Promise((resolve, reject) => {
    const launch = () => {
      if (next >= specs.length) { if (running === 0) resolve(results); return; }
      const k = next++;
      running++;
      const wk = new Worker(new URL(import.meta.url), { workerData: specs[k] });
      wk.once('message', (r) => { results[k] = r; });
      wk.once('error', reject);
      wk.once('exit', () => { running--; if (onDone) onDone(results[k]); launch(); });
    };
    for (let k = 0; k < jobs; k++) launch();
  });
}

// 95% Wilson interval for k of n
export function wilson(k, n) {
  if (!n) return [0, 1];
  const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - h) / d, (c + h) / d];
}
const pct = (x) => (x * 100).toFixed(1);
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

async function main() {
  const args = process.argv.slice(2);
  const flag = (name, def) => { const k = args.indexOf(name); return k >= 0 ? args[k + 1] : def; };
  const pos = args.filter((a, k) => !a.startsWith('--') && !(k > 0 && args[k - 1].startsWith('--') && !['--creeps', '--gate', '--quiet'].includes(args[k - 1])));
  const seeds = +(pos[0] || 10), tier = pos[1] || 'normal', seed = +(pos[2] || 1);
  const size = +flag('--size', 3), creeps = args.includes('--creeps'), quiet = args.includes('--quiet');
  const jobs = Math.max(1, +flag('--jobs', Math.min(4, os.cpus().length)));
  const specs = [];
  for (let k = 0; k < seeds; k++) for (const swap of [false, true]) specs.push({ seed: seed + k, tier, size, swap, creeps });
  console.log(`balance: ${seeds} seeds swapped (${specs.length} matches), ${tier}, ${size}v${size}${creeps ? ', creeps only (heroes idle)' : ''}, seeds ${seed}..${seed + seeds - 1}`);
  const res = await runAll(jobs, specs, quiet ? null : (r) => console.log(`  seed ${r.seed}${r.swap ? ' swap' : ''}: winner ${r.winner} (${r.reason}) ${mmss(r.length)}; kills ${r.kills.join('-')}; lost ${r.lost.join('-')}`));
  const n = res.length, w = [0, 1].map((t) => res.filter((r) => r.winner === t).length), decided = w[0] + w[1];
  const ci = wilson(w[0], decided);
  console.log(`side wins: Emberhold (team 0) ${w[0]}, Veilwood (team 1) ${w[1]}, draws ${n - decided}; Emberhold ${pct(w[0] / Math.max(1, decided))}% (95% ${pct(ci[0])} to ${pct(ci[1])})`);
  for (const t of [0, 1]) {
    const tot = Object.fromEntries(SRC.map((k) => [k, res.reduce((a, r) => a + r.taken[t][k], 0) / n]));
    const sum = SRC.reduce((a, k) => a + tot[k], 0);
    console.log(`  team ${t} structures took a match: ${sum.toFixed(0)} (${SRC.filter((k) => tot[k] > 0).map((k) => `${k} ${tot[k].toFixed(0)} ${pct(tot[k] / Math.max(1, sum))}%`).join(', ')}); lost ${(res.reduce((a, r) => a + r.lost[t], 0) / n).toFixed(2)} a match; lost the first structure in ${res.filter((r) => r.firstLost === t).length}`);
  }
  for (const t of [0, 1]) {
    const ll = [0, 1, 2].map((l) => (res.reduce((a, r) => a + r.laneLost[t][l], 0) / n).toFixed(2));
    const fl = [0, 1, 2].map((l) => res.filter((r) => r.firstLost === t && r.firstLane === l).length);
    console.log(`  team ${t} lost by lane 0/1/2 a match: ${ll.join(' / ')}; first structure lost on lane 0/1/2: ${fl.join(' / ')}`);
  }
  for (const k of ['boss', 'guardian']) {
    const a = [0, 1].map((t) => res.reduce((s, r) => s + r.obj[k][t], 0));
    const wonWith = [0, 1].map((t) => res.filter((r) => r.obj[k][t] > r.obj[k][1 - t] && r.winner === t).length);
    const had = [0, 1].map((t) => res.filter((r) => r.obj[k][t] > r.obj[k][1 - t]).length);
    console.log(`  ${k} kills: Emberhold ${a[0]}, Veilwood ${a[1]}; the team with more won ${wonWith[0] + wonWith[1]} of ${had[0] + had[1]}`);
  }
  // the kill leader and the team ahead in gold at 6:00
  const kl = res.filter((r) => r.kills[0] !== r.kills[1] && r.winner < 2);
  const klw = kl.filter((r) => r.winner === (r.kills[0] > r.kills[1] ? 0 : 1)).length;
  console.log(`  the team with more hero kills won ${klw} of ${kl.length} (${pct(klw / Math.max(1, kl.length))}%)`);
  const g6 = res.filter((r) => r.gold6 && r.gold6[0] !== r.gold6[1] && r.winner < 2);
  const g6w = g6.filter((r) => r.winner === (r.gold6[0] > r.gold6[1] ? 0 : 1)).length;
  if (g6.length) console.log(`  the team ahead in gold at 6:00 won ${g6w} of ${g6.length} (${pct(g6w / g6.length)}%)`);
  console.log(`  mean length ${mmss(res.reduce((a, r) => a + r.length, 0) / n)}; on the time limit ${res.filter((r) => r.reason !== 'crownstone').length}`);
  // per hero win rates with Wilson intervals
  const hero = {};
  for (const r of res) for (const t of [0, 1]) for (const h of r.picks[t]) {
    const o = hero[h] || (hero[h] = { n: 0, w: 0 });
    if (r.winner >= 2) continue;
    o.n++; if (r.winner === t) o.w++;
  }
  console.log('per hero win rate (95% Wilson interval):');
  for (const h of Object.keys(hero).sort()) { const o = hero[h], c = wilson(o.w, o.n); console.log(`  ${h.padEnd(8)} ${pct(o.w / Math.max(1, o.n))}% of ${o.n} (${pct(c[0])} to ${pct(c[1])})`); }
  if (args.includes('--gate')) {
    const p = w[0] / Math.max(1, decided), ok = p >= 0.45 && p <= 0.55;
    console.log(`${ok ? 'PASS' : 'FAIL'} each side wins 45 to 55%: Emberhold ${pct(p)}%`);
    process.exit(ok ? 0 : 1);
  }
}

if (!isMainThread) parentPort.postMessage(await play(workerData));
else await main();
