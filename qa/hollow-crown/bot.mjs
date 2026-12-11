// Headless bot matches for Hollow Crown (package G4; ARCHITECTURE 6, BUILD_PLAN G4).
// node qa/hollow-crown/bot.mjs <matches> <difficulty> <seed> [--jobs N] [--size 5|3] [--quiet]
//   Plays <matches> bot-only 5v5 matches on Ardenmere with seeds seed, seed+1, ... and prints for each:
//   winner, length, kills, structures lost, mean tick ms, bot think ms a tick, stuck units. Then the
//   G4 checks: at least 8 of 10 end between 11:00 and 16:00; no unit stuck over 5 s; every hero casts
//   every ability at least once a match on average; bots buy in BIBLE order; Cindermaw is fought in at
//   least half the matches; bot think time under 1 ms a tick on average. Exit code 1 if a check fails.
//   Also (critic R1): Mirefin is killed in at least half the matches. Info: boss attempts a match.
// node qa/hollow-crown/bot.mjs <matches> series <seed>
//   Easy vs Normal and Hard vs Normal, <matches> each (sides swap every match). Check: Easy wins fewer.
//   Check (critic R1): last hits a hero by 10:00 rank Hard, then Normal, then Easy on these mixed teams.
// Stuck: the sim's own 'stuck' event, and a stand-still measure that new orders do not reset: a unit
//   that has a move order, is not casting or leaping, and moves under 0.3 tiles in a second adds that
//   second; any real step clears it. Heroes, creeps and neutrals are reported apart.
// Matches run in worker threads (default: up to 4 at once).
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const R = new URL('../../public/hollow-crown/', import.meta.url);
const STUCK_LIMIT = 150; // ticks: 5 s
const ABILITIES = ['q', 'w', 'e', 'r'];

async function playMatch({ seed, difficulty, size }) {
  const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
  const C = await import(new URL('game/content/index.js', R));
  const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
  const m = createHeadlessMatch({ level, seed, difficulty, size });
  const { ctx, rules } = m;
  const w = ctx.world, f = w.f;
  const heroOf = new Map(m.heroes.map((h) => [h.id, h]));
  const casts = {}; // heroId.slot -> count
  const bought = new Map(m.heroes.map((h) => [h.id, []]));
  let stuckWorst = 0, stuckUnit = '', stuckHero = 0, kills = [0, 0], bossFought = false, bossKills = 0, firstTower = -1;
  let guardianKills = 0, guardianHits = 0, bossTries = 0, bossInFight = false, lh10 = null;
  const lost = [0, 0];
  ctx.events.on('cast', (e) => {
    const h = heroOf.get(e.unit);
    if (h && e.slot < 4) { const k = `${h.heroId}.${ABILITIES[e.slot]}`; casts[k] = (casts[k] || 0) + 1; }
  });
  ctx.events.on('heatBurst', (e) => { const h = heroOf.get(e.unit); if (h) casts[`${h.heroId}.e`] = (casts[`${h.heroId}.e`] || 0) + 1; });
  ctx.events.on('stuck', (e) => {
    if (heroOf.has(e.unit) && e.ticks > stuckHero) stuckHero = e.ticks;
    if (e.ticks > stuckWorst && w.alive(e.unit)) { stuckWorst = e.ticks; const i = w.idx(e.unit); stuckUnit = `${ctx.kindList[f.kind[i]].name}@${f.x[i].toFixed(1)},${f.z[i].toFixed(1)}`; }
  });
  ctx.events.on('itemBought', (e) => { if (bought.has(e.unit)) bought.get(e.unit).push(e.item); });
  ctx.events.on('heroKilled', (e) => { kills[1 - e.team]++; });
  ctx.events.on('structureDestroyed', (e) => { lost[e.team]++; if (firstTower < 0 && (e.structure === 'watch' || e.structure === 'keep')) firstTower = rules.time(); });
  ctx.events.on('bossKilled', () => { bossKills++; });
  ctx.events.on('guardianKilled', (e) => { if (e.team === 0 || e.team === 1) guardianKills++; });
  ctx.events.on('damaged', (e) => {
    if (!bossFought && rules.boss.id === e.target && heroOf.has(e.source)) bossFought = true;
    if (rules.guardian && rules.guardian.id === e.target && heroOf.has(e.source)) guardianHits++;
  });
  // A second stuck measure that new orders do not reset. The sim's own counter (the 'stuck' event)
  // starts again on every order, and bots order every 2 s, so a hero could stand still for minutes
  // and never pass 2 s. Here: every second, a unit that wants to move (move mode set, no cast, no
  // scripted motion) and covered under 0.3 tiles adds a second; any real step clears it.
  const KINDS = ['hero', 'creep', 'neutral'];
  const still = { hero: { s: 0, at: '' }, creep: { s: 0, at: '' }, neutral: { s: 0, at: '' } };
  const cap = f.x.length, acc = new Int32Array(cap), seen = new Int32Array(cap).fill(-1);
  const px = new Float32Array(cap), pz = new Float32Array(cap);
  const kindOf = (i) => (f.mask[i] & 4 ? 0 : f.mask[i] & 8 ? 1 : f.mask[i] & 16 ? 2 : -1);
  function sampleStill() {
    for (let k = 0; k < w.count; k++) {
      const i = w.live[k], kd = kindOf(i);
      if (kd < 0 || !(f.mask[i] & 1) || (f.mask[i] & 32)) continue;
      const id = w.id(i);
      const dx = f.x[i] - px[i], dz = f.z[i] - pz[i];
      const wants = !f.dead[i] && f.moveMode[i] !== 0 && f.castPhase[i] === 0 && f.mvKind[i] === 0;
      if (seen[i] !== id || !wants || dx * dx + dz * dz >= 0.09) acc[i] = 0;
      else acc[i] += 30;
      seen[i] = id; px[i] = f.x[i]; pz[i] = f.z[i];
      const S = still[KINDS[kd]];
      if (acc[i] > S.s) { S.s = acc[i]; S.at = `${ctx.kindList[f.kind[i]].name}@${f.x[i].toFixed(1)},${f.z[i].toFixed(1)} ${Math.floor(rules.time() / 60)}:${String(Math.floor(rules.time() % 60)).padStart(2, '0')}`; }
    }
  }
  const t0 = performance.now();
  const LIMIT = (C.ECONOMY.hardStop + 5) * 30;
  // A boss attempt starts when the boss drops under 98% health (as the game critic's boss.mjs counts).
  function sampleBoss() {
    const B = rules.boss;
    if (!B || !w.alive(B.id) || f.dead[w.idx(B.id)]) { bossInFight = false; return; }
    const i = w.idx(B.id), fighting = f.hp[i] < f.hpMax[i] * 0.98;
    if (fighting && !bossInFight) bossTries++;
    bossInFight = fighting;
  }
  while (rules.winner() < 0 && m.ticks < LIMIT) {
    m.step();
    if (m.ticks % 30 === 0) sampleStill();
    if (m.ticks % 15 === 0) sampleBoss();
    if (m.ticks === 600 * 30) lh10 = rules.state().heroes.map((h) => ({ team: h.team, lh: h.lastHits }));
  }
  if (!lh10) lh10 = rules.state().heroes.map((h) => ({ team: h.team, lh: h.lastHits }));
  const ms = performance.now() - t0;
  // buy order: every purchase is the next BUILDS entry or one of its parts (or a draught)
  const order = [];
  for (const h of m.heroes) {
    const build = C.BUILDS[h.heroId];
    let k = 0, bad = null;
    for (const it of bought.get(h.id)) {
      if (k < build.length && it === build[k]) { k++; continue; }
      if (it === 'mending-draught') continue;
      if (k < build.length && C.ITEMS[build[k]].from.includes(it)) continue;
      bad = bad || `${it} while on ${build[k] || 'done'}`;
    }
    order.push({ hero: h.heroId, team: h.team, done: k, bad });
  }
  const st = rules.state();
  return {
    seed, difficulty, picks: m.picks, winner: rules.winner(), reason: st.endReason, length: rules.time(),
    kills, lost, tickMs: ms / m.ticks, thinkMs: m.thinkMs / m.ticks, ticks: m.ticks, stuckWorst, stuckUnit, stuckHero, still,
    casts, order, bossFought, bossKills, firstTower, guardianKills, guardianHits, bossTries, lh10,
    levels: st.heroes.map((h) => h.level), lastHits: st.heroes.map((h) => h.lastHits),
    goals: [m.bots[0].stats().goals, m.bots[1].stats().goals],
  };
}

function runAll(jobs, specs) {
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
      wk.once('exit', () => { running--; if (!QUIET) line(results[k]); launch(); });
    };
    for (let k = 0; k < jobs; k++) launch();
  });
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let QUIET = false;
function line(r) {
  const d = Array.isArray(r.difficulty) ? r.difficulty.join('/') : r.difficulty;
  console.log(`  seed ${r.seed} [${d}] winner ${r.winner} (${r.reason}) at ${mmss(r.length)}; kills ${r.kills.join('-')}; structures lost ${r.lost.join('-')}; ` +
    `first tower ${r.firstTower < 0 ? '-' : mmss(r.firstTower)}; boss fought ${r.bossFought ? 'yes' : 'no'} (${r.bossKills} kills, ${r.bossTries} tries); Mirefin kills ${r.guardianKills}; ` +
    `tick ${r.tickMs.toFixed(2)} ms, think ${r.thinkMs.toFixed(3)} ms; worst stuck event ${(r.stuckWorst / 30).toFixed(1)} s ${r.stuckUnit}; ` +
    `standing still: ${['hero', 'creep', 'neutral'].map((k) => `${k} ${(r.still[k].s / 30).toFixed(0)} s ${r.still[k].at}`).join(', ')}`);
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (name, def) => { const k = args.indexOf(name); return k >= 0 ? args[k + 1] : def; };
  QUIET = args.includes('--quiet');
  const pos = args.filter((a, k) => !a.startsWith('--') && !(k > 0 && args[k - 1].startsWith('--') && args[k - 1] !== '--quiet'));
  const matches = +(pos[0] || 10), mode = pos[1] || 'normal', seed = +(pos[2] || 1);
  const size = +flag('--size', 5);
  const jobs = Math.max(1, +flag('--jobs', Math.min(4, os.cpus().length)));
  const checks = [];
  const check = (name, ok, detail) => { checks.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); };

  if (mode === 'series') {
    const series = {};
    for (const d of ['easy', 'hard']) {
      console.log(`${d} vs normal, ${matches} matches (seed ${seed}..${seed + matches - 1}):`);
      const specs = [];
      for (let k = 0; k < matches; k++) specs.push({ seed: seed + k, size, difficulty: k % 2 === 0 ? [d, 'normal'] : ['normal', d] });
      const res = await runAll(jobs, specs);
      const wins = res.filter((r, k) => r.winner === (k % 2 === 0 ? 0 : 1)).length;
      series[d] = { wins, res };
      console.log(`  ${d} won ${wins} of ${matches}`);
    }
    check('Easy wins less than Hard against the same Normal team', series.easy.wins < series.hard.wins,
      `easy ${series.easy.wins}/${matches}, hard ${series.hard.wins}/${matches}`);
    // last hits by 10:00 per hero, by the difficulty of the hero's team
    const lh = { easy: [], normal: [], hard: [] };
    for (const d of ['easy', 'hard']) for (const r of series[d].res) for (const h of r.lh10) lh[r.difficulty[h.team]].push(h.lh);
    const lm = { easy: mean(lh.easy), normal: mean(lh.normal), hard: mean(lh.hard) };
    check('last hits by 10:00 rank Hard, then Normal, then Easy', lm.hard > lm.normal && lm.normal > lm.easy,
      `a hero: hard ${lm.hard.toFixed(1)} (n ${lh.hard.length}), normal ${lm.normal.toFixed(1)} (n ${lh.normal.length}), easy ${lm.easy.toFixed(1)} (n ${lh.easy.length})`);
    const think = [...series.easy.res, ...series.hard.res];
    check('bot think time under 1 ms a tick on average', mean(think.map((r) => r.thinkMs)) < 1, `${mean(think.map((r) => r.thinkMs)).toFixed(3)} ms`);
    process.exit(checks.every(Boolean) ? 0 : 1);
  }

  console.log(`${matches} matches, ${mode}, ${size}v${size}, seeds ${seed}..${seed + matches - 1}, ${jobs} at once`);
  const specs = [];
  for (let k = 0; k < matches; k++) specs.push({ seed: seed + k, size, difficulty: mode });
  const res = await runAll(jobs, specs);
  const inWindow = res.filter((r) => r.reason === 'crownstone' && r.length >= 660 && r.length <= 960).length;
  const need = Math.ceil(matches * 0.8);
  check('matches end between 11:00 and 16:00', inWindow >= need, `${inWindow} of ${matches} (need ${need}); lengths ${res.map((r) => mmss(r.length) + (r.reason === 'crownstone' ? '' : '*')).join(' ')}`);
  // Both measures must stay under 5 s: the sim's stuck event and standing still while ordered to move.
  const worst = res.reduce((a, r) => (r.stuckWorst > a.stuckWorst ? r : a), res[0]);
  const byKind = ['hero', 'creep', 'neutral'].map((k) => {
    const r = res.reduce((a, b) => (b.still[k].s > a.still[k].s ? b : a), res[0]);
    return { k, s: r.still[k].s, at: r.still[k].at, seed: r.seed };
  });
  const stillWorst = Math.max(...byKind.map((b) => b.s));
  check('no unit stuck over 5 s', worst.stuckWorst <= STUCK_LIMIT && stillWorst <= STUCK_LIMIT,
    `stuck event worst ${(worst.stuckWorst / 30).toFixed(1)} s ${worst.stuckUnit} (seed ${worst.seed}), hero ${(Math.max(...res.map((r) => r.stuckHero)) / 30).toFixed(1)} s; ` +
    `standing still while moving: ${byKind.map((b) => `${b.k} ${(b.s / 30).toFixed(0)} s ${b.at} (seed ${b.seed})`).join('; ')}`);
  // casts per ability per hero appearance
  const appear = {}, total = {};
  for (const r of res) {
    for (const team of r.picks) for (const h of team) appear[h] = (appear[h] || 0) + 1;
    for (const k in r.casts) total[k] = (total[k] || 0) + r.casts[k];
  }
  const low = [];
  const rows = [];
  for (const h of Object.keys(appear).sort()) {
    const per = ABILITIES.map((a) => (total[`${h}.${a}`] || 0) / appear[h]);
    rows.push(`${h} ${per.map((p, k) => ABILITIES[k].toUpperCase() + ' ' + p.toFixed(1)).join(' ')}`);
    per.forEach((p, k) => { if (p < 1) low.push(`${h}.${ABILITIES[k]} ${p.toFixed(2)}`); });
  }
  check('every hero casts every ability at least once a match on average', low.length === 0, low.length ? low.join(', ') : rows.join('; '));
  const bad = [];
  for (const r of res) for (const o of r.order) if (o.bad) bad.push(`seed ${r.seed} ${o.hero}: ${o.bad}`);
  const done = mean(res.flatMap((r) => r.order.map((o) => o.done)));
  check('bots buy in BIBLE order', bad.length === 0, bad.length ? bad.slice(0, 5).join('; ') : `no item out of order; ${done.toFixed(1)} of 5 build items done on average`);
  const boss = res.filter((r) => r.bossFought).length;
  check('Cindermaw is fought in at least half of the matches', boss * 2 >= matches, `${boss} of ${matches} (${res.reduce((a, r) => a + r.bossKills, 0)} kills, ${mean(res.map((r) => r.bossTries)).toFixed(1)} attempts a match)`);
  const gk = res.filter((r) => r.guardianKills > 0).length;
  check('Mirefin is killed in at least half of the matches', gk * 2 >= matches, `${gk} of ${matches} (${res.reduce((a, r) => a + r.guardianKills, 0)} kills, ${mean(res.map((r) => r.guardianHits)).toFixed(0)} hero hits a match)`);
  const think = mean(res.map((r) => r.thinkMs));
  check('bot think time under 1 ms a tick on average', think < 1, `${think.toFixed(3)} ms a tick (sim and rules ${mean(res.map((r) => r.tickMs - r.thinkMs)).toFixed(2)} ms)`);
  const wins = [0, 1].map((t) => res.filter((r) => r.winner === t).length);
  console.log(`info: wins ${wins.join('-')}; mean length ${mmss(mean(res.map((r) => r.length)))}; mean kills ${mean(res.map((r) => r.kills[0] + r.kills[1])).toFixed(1)}; ` +
    `first tower ${mmss(mean(res.filter((r) => r.firstTower >= 0).map((r) => r.firstTower)))}; mean hero level ${mean(res.flatMap((r) => r.levels)).toFixed(1)}; last hits a hero ${mean(res.flatMap((r) => r.lastHits)).toFixed(1)} (by 10:00 ${mean(res.flatMap((r) => r.lh10.map((h) => h.lh))).toFixed(1)})`);
  process.exit(checks.every(Boolean) ? 0 : 1);
}

function mean(a) { return a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0; }

if (!isMainThread) parentPort.postMessage(await playMatch(workerData));
else await main();
