// Comeback and objectives in headless bot matches (P4D, R4; M-COMEBACK, M-OBJECTIVES, R3 carry-over).
// node qa/hollow-crown/objectives.mjs <matches> [difficulty] [seed] [--size 3|5] [--jobs N] [--no-layer] [--quiet]
//   Plays <matches> bot matches (seeds seed, seed+1, ...) with the objective layer (game/bots/objectives.js)
//   run after each team's brains, the way bots/index.js runs it once the P4C wiring line is in (this script
//   wraps createBots' think; --no-layer leaves it out). Prints per match, then:
//   - end reasons: at most 2 of 10 end on the time limit (check, scaled to the match count);
//   - each Lantern well and Beacon stone contested (heroes of both teams within `contest` tiles while it is
//     open, 1 s or more) in at least 60% of matches (check);
//   - highlighted openings with both teams near the well or inside its capture circle (info);
//   - the team ahead in net worth at 6:00 wins at least 65% (check), the mean kill gap at 10:00 (or the end),
//     Ember Tithe gold, the Crown surge team and its wins;
//   - mean level at 2:30, 6:00, 8:00, 9:00 and the end, the times heroes reach level 5 and 12, gold earned by
//     source, the core build by 8:00 (info).
// node qa/hollow-crown/objectives.mjs <matches> feed [seed] [...]
//   Normal bots; in each match one hero (team 0 on odd seeds, team 1 on even ones) only feeds: no bot drives
//   it, and once a second it is ordered to walk to the enemy fountain. Check: the feeder's gold earned at the
//   end is at least 30% below the median gold earned of the match's heroes (on average and in at least 8 of 10).
// node qa/hollow-crown/objectives.mjs <matches> gap [seed] [...]
//   Kill gap only, at --size 3 and 5 (to compare with an older tree's bot.mjs numbers).
// Use the same schedule to score the equivalent windows on older HC_ROOT snapshots.
import { featuredWell, OBJECTIVES } from '../../public/hollow-crown/game/content/objectives.js';
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

// HC_ROOT (measuring only): another copy of public/hollow-crown/ to run, e.g. a snapshot of the tree.
const R = process.env.HC_ROOT ? new URL('file://' + process.env.HC_ROOT.replace(/\/?$/, '/')) : new URL('../../public/hollow-crown/', import.meta.url);
const TPS = 30;
const LEVEL_AT = [150, 360, 480, 540];
const BUILD_AT = 480;

async function playMatch({ seed, difficulty, size, layer, feed }) {
  const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
  const { disjointPicks } = await import(new URL('game/bots/picks.js', R));
  const { createObjectiveBots } = layer ? await import(new URL('game/bots/objectives.js', R)) : {};
  const C = await import(new URL('game/content/index.js', R));
  const { createRng } = await import(new URL('engine/core/index.js', R));
  const { queueCommand } = await import(new URL('engine/sim/index.js', R));
  const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
  const pickRng = createRng(seed * 7 + 3).stream('picks');
  const picks = disjointPicks({ size, rng: () => pickRng.float() });
  let skip = [], feedTeam = -1;
  if (feed) {
    feedTeam = seed % 2 === 1 ? 0 : 1;
    const probe = createHeadlessMatch({ level: JSON.parse(JSON.stringify(level)), seed, difficulty, size, picks, content: C });
    skip = [probe.heroes.filter((h) => h.team === feedTeam)[0].id];
  }
  const m = createHeadlessMatch({ level, seed, difficulty, size, picks, content: C, skip, botOpts: { objectives: false } }); // the layer is wrapped below (or left off with --no-layer)
  const { ctx, rules } = m;
  const w = ctx.world, f = w.f;
  // The wiring line bots/index.js gets: the objective layer after the brains, on the same command list.
  const layers = [];
  if (layer) {
    for (const b of m.bots) {
      const L = createObjectiveBots(ctx, C, { rules, knobs: b.knobs });
      layers.push(L);
      const think = b.think;
      b.think = (tick) => L.think(tick, b.bots, think(tick));
    }
  }
  const feeder = skip[0] ?? -1;
  const enemyFountain = feedTeam >= 0 ? rules.state().fountains[1 - feedTeam] : null;
  const kills = [0, 0];
  let kills10 = null, nw6 = null, nw4 = null, gold8 = null, k6 = null, ahead6 = -1;
  const lvlAt = [];
  const reach = { 5: [], 12: [] };
  const bought = new Map(m.heroes.map((h) => [h.id, []]));
  ctx.events.on('heroKilled', (e) => { if (e.killer >= 0) kills[1 - e.team]++; });
  ctx.events.on('levelUp', (e) => { if (e.level === 5 || e.level === 12) reach[e.level].push(rules.time()); });
  ctx.events.on('itemBought', (e) => { if (bought.has(e.unit)) bought.get(e.unit).push({ item: e.item, tick: ctx.tick }); });
  const taken = [];
  ctx.events.on('objectiveTaken', (e) => taken.push({ id: e.id, team: e.team, t: rules.time() }));
  let surgeAt = -1;
  ctx.events.on('surge', () => { if (surgeAt < 0) surgeAt = rules.time(); });
  // Older trees (before P4D) have no netWorth, earned or objectives: work them out or leave them empty.
  const worth = (h) => h.gold + h.items.reduce((a, x) => a + (x ? C.ITEMS[x.id].cost * (C.ITEMS[x.id].stack > 1 ? x.charges : 1) : 0), 0);
  function state() {
    const s = rules.state();
    for (const h of s.heroes) { if (h.netWorth === undefined) h.netWorth = worth(h); if (h.earned === undefined) h.earned = h.gold; if (!h.goldBy) h.goldBy = {}; }
    if (!s.netWorth) s.netWorth = [0, 1].map((t) => s.heroes.filter((h) => h.team === t).reduce((a, h) => a + h.netWorth, 0));
    if (!s.objectives) s.objectives = [];
    if (!s.tithe) s.tithe = { gold: [0, 0], count: [0, 0] };
    if (s.surge === undefined) s.surge = -1;
    return s;
  }
  // Keep the historical 6:00 benchmark (buildings, net worth, kills) comparable
  // across builds. The 8:30 Crown surge now uses its own weighted score.
  function aheadNow() {
    const s = state(), up = [0, 1].map((t) => s.structures.filter((x) => x.team === t && x.alive && ['watch', 'keep', 'gate', 'spire', 'crownstone'].includes(x.type)).length);
    if (up[0] !== up[1]) return up[0] > up[1] ? 0 : 1;
    if (s.netWorth[0] !== s.netWorth[1]) return s.netWorth[0] > s.netWorth[1] ? 0 : 1;
    if (s.score[0] !== s.score[1]) return s.score[0] > s.score[1] ? 0 : 1;
    return -1;
  }
  // Sample at the same 10 Hz as the capture rules. Count actual positions so
  // captured wells and unrelated fights later in a round earn no credit.
  const openings = [], W = OBJECTIVES.well;
  function sampleWell() {
    const t = rules.time(), elapsed = (t - W.first) % W.every;
    if (t < W.first || elapsed >= W.focus || !rules.objectives) return;
    const o = rules.objectives[featuredWell(t)];
    if (!o) return;
    if (elapsed === 0) openings.push({ near: 0, inside: 0 });
    const opening = openings.at(-1);
    if (!o.lit || !opening) return;
    let near = 0, inside = 0;
    for (const h of m.heroes) {
      const i = w.idx(h.id);
      if (!w.alive(h.id) || f.dead[i]) continue;
      const d2 = (f.x[i] - o.x) ** 2 + (f.z[i] - o.z) ** 2;
      if (d2 <= W.contest ** 2) near |= 1 << h.team;
      if (d2 <= W.radius ** 2) inside |= 1 << h.team;
    }
    if (near === 3) opening.near += 3;
    if (inside === 3) opening.inside += 3;
  }
  const LIMIT = (C.ECONOMY.hardStop + 5) * TPS;
  const meanLevel = () => { const hs = rules.state().heroes; return hs.reduce((a, h) => a + h.level, 0) / hs.length; };
  while (rules.winner() < 0 && m.ticks < LIMIT) {
    if (feeder >= 0 && m.ticks % 30 === 0 && w.alive(feeder) && !f.dead[w.idx(feeder)]) {
      queueCommand(ctx, { unit: feeder, type: 'move', x: enemyFountain[0], z: enemyFountain[1] });
    }
    m.step();
    if (m.ticks % 3 === 0) sampleWell();
    if (m.ticks === 600 * TPS) kills10 = kills.slice();
    if (m.ticks === 360 * TPS) { nw6 = state().netWorth; k6 = kills.slice(); ahead6 = aheadNow(); }
    if (m.ticks === 240 * TPS) nw4 = state().netWorth;
    if (m.ticks === BUILD_AT * TPS) gold8 = state().heroes.map((h) => h.earned);
    for (let k = 0; k < LEVEL_AT.length; k++) if (m.ticks === LEVEL_AT[k] * TPS) lvlAt[k] = meanLevel();
  }
  const st = state();
  for (let k = 0; k < LEVEL_AT.length; k++) if (lvlAt[k] === undefined) lvlAt[k] = meanLevel();
  if (!kills10) kills10 = kills.slice();
  if (!nw6) { nw6 = st.netWorth; k6 = kills.slice(); }
  if (!nw4) nw4 = st.netWorth;
  if (!gold8) gold8 = st.heroes.map((h) => h.earned);
  const order = [];
  for (const h of m.heroes) {
    const build = C.BUILDS[h.heroId];
    let k = 0, k8 = 0;
    for (const b of bought.get(h.id)) if (k < build.length && b.item === build[k]) { k++; if (b.tick <= BUILD_AT * TPS) k8 = k; }
    order.push(k8);
  }
  const goldBy = {};
  for (const h of st.heroes) for (const k in h.goldBy) goldBy[k] = (goldBy[k] || 0) + h.goldBy[k] / st.heroes.length;
  return {
    seed, difficulty, size, winner: st.winner, reason: st.endReason, length: rules.time(), kills: kills.slice(), kills10,
    nw4, nw6, k6, ahead6, gold8, levels: st.heroes.map((h) => h.level), lvlAt, reach5: reach[5], reach12: reach[12], heroCount: st.heroes.length,
    openings, objectives: st.objectives.map((o) => ({ id: o.id, kind: o.kind, contested: o.contested, taken: o.taken })), taken,
    tithe: st.tithe, surge: st.surge, surgeAt, build8: order, goldBy,
    earned: st.heroes.map((h) => ({ id: h.id, team: h.team, earned: h.earned, nw: h.netWorth, deaths: h.deaths })),
    feeder, feedTeam, layer: layers.map((L) => ({ ...L.stats })),
  };
}

function runAll(jobs, specs, quiet) {
  const results = new Array(specs.length);
  let next = 0;
  return new Promise((resolve, reject) => {
    let running = 0;
    const launch = () => {
      if (next >= specs.length) { if (running === 0) resolve(results); return; }
      const k = next++;
      running++;
      const wk = new Worker(new URL(import.meta.url), { workerData: specs[k] });
      wk.once('message', (r) => { results[k] = r; });
      wk.once('error', reject);
      wk.once('exit', () => { running--; if (!quiet && results[k]) line(results[k]); launch(); });
    };
    for (let k = 0; k < jobs; k++) launch();
  });
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const median = (a) => { const b = a.slice().sort((x, y) => x - y), n = b.length; return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2; };
function line(r) {
  const obj = r.objectives.map((o) => `${o.id} ${o.contested.toFixed(0)}s ${o.taken.join('/')}`).join(', ');
  console.log(`  seed ${r.seed} [${r.difficulty} ${r.size}v${r.size}] winner ${r.winner} (${r.reason}) at ${mmss(r.length)}; kills ${r.kills.join('-')}; ` +
    `net worth 6:00 ${r.nw6.map((x) => x.toFixed(0)).join('-')}; tithe ${r.tithe.gold.map((x) => x.toFixed(0)).join('/')} (${r.tithe.count.join('/')}); ` +
    `surge ${r.surge}${r.surgeAt >= 0 ? ' at ' + mmss(r.surgeAt) : ''}; objectives (contested s, taken t0/t1): ${obj}` +
    (r.feeder >= 0 ? `; feeder team ${r.feedTeam} earned ${r.earned.find((h) => h.id === r.feeder).earned.toFixed(0)} (median ${median(r.earned.map((h) => h.earned)).toFixed(0)})` : ''));
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (name, def) => { const k = args.indexOf(name); return k >= 0 ? args[k + 1] : def; };
  const quiet = args.includes('--quiet');
  const layer = !args.includes('--no-layer');
  const pos = args.filter((a, k) => !a.startsWith('--') && !(k > 0 && args[k - 1].startsWith('--') && !['--quiet', '--no-layer'].includes(args[k - 1])));
  const matches = +(pos[0] || 10), mode = pos[1] || 'normal', seed = +(pos[2] || 1);
  const size = +flag('--size', 3);
  const jobs = Math.max(1, +flag('--jobs', Math.min(4, os.cpus().length)));
  const checks = [];
  const check = (name, ok, detail) => { checks.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); };

  if (mode === 'gap') {
    for (const sz of [3, 5]) {
      const specs = [];
      for (let k = 0; k < matches; k++) specs.push({ seed: seed + k, difficulty: 'normal', size: sz, layer });
      const res = await runAll(jobs, specs, quiet);
      console.log(`info: ${sz}v${sz}: mean kill gap at 10:00 (or the end) ${mean(res.map((r) => Math.abs(r.kills10[0] - r.kills10[1]))).toFixed(2)}; mean kills ${mean(res.map((r) => r.kills10[0] + r.kills10[1])).toFixed(1)}; ` +
        `${res.filter((r) => r.reason === 'time' || r.reason === 'draw').length} of ${matches} on the time limit; mean length ${mmss(mean(res.map((r) => r.length)))}`);
    }
    return;
  }

  if (mode === 'feed') {
    const specs = [];
    for (let k = 0; k < matches; k++) specs.push({ seed: seed + k, difficulty: 'normal', size, layer, feed: true });
    const res = await runAll(jobs, specs, quiet);
    const rows = res.map((r) => {
      const all = r.earned.map((h) => h.earned), md = median(all), fd = r.earned.find((h) => h.id === r.feeder);
      return { below: 1 - fd.earned / md, feeder: fd.earned, md, deaths: fd.deaths };
    });
    const ok = rows.filter((x) => x.below >= 0.3).length;
    check('a hero that only feeds ends at least 30% below the median gold earned', mean(rows.map((x) => x.below)) >= 0.3 && ok * 10 >= matches * 8,
      `mean ${(mean(rows.map((x) => x.below)) * 100).toFixed(0)}% below; ${ok} of ${matches} at least 30% below; feeder ${mean(rows.map((x) => x.feeder)).toFixed(0)} gold, median ${mean(rows.map((x) => x.md)).toFixed(0)}; feeder deaths ${mean(rows.map((x) => x.deaths)).toFixed(1)}`);
    console.log(`info: feeder's team won ${res.filter((r) => r.winner === r.feedTeam).length} of ${matches}`);
    process.exit(checks.every(Boolean) ? 0 : 1);
  }

  const specs = [];
  for (let k = 0; k < matches; k++) specs.push({ seed: seed + k, difficulty: mode, size, layer });
  console.log(`${mode} against ${mode}, ${matches} matches, ${size}v${size}, objective layer ${layer ? 'on' : 'off'} (seeds ${seed}..${seed + matches - 1}):`);
  const res = await runAll(jobs, specs, quiet);
  const timeEnds = res.filter((r) => r.reason === 'time' || r.reason === 'draw').length;
  check('at most 2 of 10 matches end on the time limit', timeEnds * 10 <= matches * 2,
    `${timeEnds} of ${matches}; lengths ${res.map((r) => mmss(r.length) + (r.reason === 'crownstone' ? '' : '*')).join(' ')} (* time or draw); mean ${mmss(mean(res.map((r) => r.length)))}`);
  const openings = res.flatMap((r) => r.openings);
  if (openings.length) console.log(`info: first ${OBJECTIVES.well.focus}s of featured wells, both teams for at least 1s: ` +
    `${openings.filter((o) => o.near >= TPS).length} near, ${openings.filter((o) => o.inside >= TPS).length} inside, ${openings.length} openings`);
  const ids = res[0].objectives.map((o) => o.id);
  for (const id of ids) {
    const per = res.map((r) => r.objectives.find((o) => o.id === id));
    const n = per.filter((o) => o.contested >= 1).length;
    check(`${id} contested by both teams in at least 60% of matches`, n * 10 >= matches * 6,
      `${n} of ${matches}; mean ${mean(per.map((o) => o.contested)).toFixed(0)} s contested; taken ${mean(per.map((o) => o.taken[0] + o.taken[1])).toFixed(1)} times a match (team 0 ${per.reduce((a, o) => a + o.taken[0], 0)}, team 1 ${per.reduce((a, o) => a + o.taken[1], 0)})`);
  }
  const decided = res.filter((r) => r.winner === 0 || r.winner === 1);
  // The leader: the team ahead in kills at 10:00 (or the end), the measure the kill gap uses.
  const leadK = decided.filter((r) => r.kills10[0] !== r.kills10[1]);
  const wonK = leadK.filter((r) => (r.kills10[0] > r.kills10[1] ? 0 : 1) === r.winner).length;
  console.log(`info: the team ahead in kills at 10:00 (or the end) won ${wonK} of ${leadK.length} (${(wonK / Math.max(1, leadK.length) * 100).toFixed(0)}%); ${decided.length - leadK.length} decided matches with even kills`);
  // Retain the historical 6:00 benchmark independently of the late surge.
  const lead = decided.filter((r) => r.ahead6 === 0 || r.ahead6 === 1), wonL = lead.filter((r) => r.ahead6 === r.winner).length;
  check('the team ahead at 6:00 (buildings, then net worth, then kills) wins at least 65%', lead.length > 0 && wonL >= lead.length * 0.65,
    `${wonL} of ${lead.length} (${(wonL / Math.max(1, lead.length) * 100).toFixed(0)}%)`);
  const lk6 = decided.filter((r) => r.k6[0] !== r.k6[1]);
  console.log(`info: the team ahead in kills at 6:00 won ${lk6.filter((r) => (r.k6[0] > r.k6[1] ? 0 : 1) === r.winner).length} of ${lk6.length}`);
  const lead6 = decided.filter((r) => r.nw6[0] !== r.nw6[1]);
  const won6 = lead6.filter((r) => (r.nw6[0] > r.nw6[1] ? 0 : 1) === r.winner).length;
  console.log(`info: the team ahead in net worth at 6:00 won ${won6} of ${lead6.length} (${(won6 / Math.max(1, lead6.length) * 100).toFixed(0)}%); mean gap at 6:00 ${mean(lead6.map((r) => Math.abs(r.nw6[0] - r.nw6[1]))).toFixed(0)} gold`);
  const lead4 = decided.filter((r) => r.nw4[0] !== r.nw4[1]);
  console.log(`info: the team ahead in net worth at 4:00 won ${lead4.filter((r) => (r.nw4[0] > r.nw4[1] ? 0 : 1) === r.winner).length} of ${lead4.length}`);
  console.log(`info: mean kill gap at 10:00 (or the end) ${mean(res.map((r) => Math.abs(r.kills10[0] - r.kills10[1]))).toFixed(2)}; mean kills ${mean(res.map((r) => r.kills10[0] + r.kills10[1])).toFixed(1)}; wins ${res.filter((r) => r.winner === 0).length}-${res.filter((r) => r.winner === 1).length}`);
  console.log(`info: Ember Tithe ${mean(res.map((r) => r.tithe.count[0] + r.tithe.count[1])).toFixed(1)} payouts a match, ${mean(res.map((r) => r.tithe.gold[0] + r.tithe.gold[1])).toFixed(0)} gold a match`);
  const surged = res.filter((r) => r.surge >= 0);
  console.log(`info: Crown surge in ${surged.length} of ${matches} (the surge team won ${surged.filter((r) => r.surge === r.winner).length}); ${res.filter((r) => r.length > 510).length} matches reached 8:30`);
  const lv = [0, 1, 2, 3].map((k) => mean(res.map((r) => r.lvlAt[k])));
  const r5 = res.flatMap((r) => r.reach5), r12 = res.flatMap((r) => r.reach12), heroes = res.reduce((a, r) => a + r.heroCount, 0);
  console.log(`info: mean level 2:30 ${lv[0].toFixed(1)}, 6:00 ${lv[1].toFixed(1)}, 8:00 ${lv[2].toFixed(1)}, 9:00 ${lv[3].toFixed(1)}, end ${mean(res.flatMap((r) => r.levels)).toFixed(1)}; ` +
    `level 5 by ${r5.length} of ${heroes} heroes, median ${mmss(median(r5))}; level 12 by ${r12.length}, median of those ${r12.length ? mmss(median(r12)) : '-'}, median of all heroes ${r12.length * 2 >= heroes ? mmss(median([...r12, ...new Array(heroes - r12.length).fill(9999)])) : 'not reached'}`);
  const g8 = res.flatMap((r) => r.gold8), b8 = res.flatMap((r) => r.build8);
  console.log(`info: gold earned by 8:00 ${mean(g8).toFixed(0)} a hero (start gold included); core build at 8:00 ${mean(b8).toFixed(2)} of 5 items, ${b8.filter((x) => x >= 5).length} of ${b8.length} done`);
  const by = {};
  for (const r of res) for (const k in r.goldBy) by[k] = (by[k] || 0) + r.goldBy[k] / res.length;
  console.log(`info: gold by source a hero a match: ${Object.entries(by).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ')}`);
  if (layer) console.log(`info: objective layer: ${mean(res.map((r) => r.layer[0].sent + r.layer[1].sent)).toFixed(1)} trips a match, ${mean(res.map((r) => r.layer[0].arrived + r.layer[1].arrived)).toFixed(1)} arrived`);
  process.exit(checks.every(Boolean) ? 0 : 1);
}

if (!isMainThread) {
  playMatch(workerData).then((r) => parentPort.postMessage(r), (e) => { console.error(e); process.exit(1); });
} else {
  await main();
}
