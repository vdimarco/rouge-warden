// Headless bot matches for Hollow Crown (package G4; ARCHITECTURE 6, BUILD_PLAN G4).
// node qa/hollow-crown/bot.mjs <matches> <difficulty> <seed> [--jobs N] [--size 5|3] [--quiet]
//   Plays <matches> bot-only matches on Ardenmere (default 3v3) with seeds seed, seed+1, ... and prints for each:
//   winner, length, hero kills (excluding PvE deaths), structures lost, mean tick ms, bot think ms a tick, stuck units. Then the
//   checks: at least 8 of 10 end between 7:00 and 10:00 and none later (D3, P3F); no unit stuck over 5 s;
//   every hero casts every ability at least once a match on average; bots buy in BIBLE order; Cindermaw
//   is killed in at least 4 of 10 (P3F); a core build of 4.5 of 5 items on average by 8:00, 70% of heroes
//   done (P3F fix, D3; both info only on Easy); bots recall at least once per hero a match; mean level at least
//   5 at 6:00 and 8 at 10:00, final at least 10.5 (P3F); bot think time under 1 ms a tick on average.
//   Also (critic R1): Mirefin is killed in at least half the matches. Info: boss attempts and kill time,
//   telegraph circles left in time. Exit code 1 if a check fails.
//   --no-telegraph: Cindermaw's Spit and Quake do no damage (to measure its time-to-kill alone).
// node qa/hollow-crown/bot.mjs <seeds> swap <seed> [--tier hard]
//   M-SIDE (P3F, measure only): each seed twice, the second time with the picks on the other side.
//   Prints the side win rate with a 95% interval and draws.
// node qa/hollow-crown/bot.mjs <matches> series <seed>
//   Easy vs Normal and Hard vs Normal, <matches> each (sides swap every match). Check: Easy wins fewer.
//   Check (critic R1): last hits a hero by 10:00 rank Hard, then Normal, then Easy on these mixed teams.
//   Info (P3F): telegraph circles left in time by tier (threat.js reacts 50/80/100%).
// Stuck: the sim's own 'stuck' event, and a stand-still measure that new orders do not reset: a unit
//   that has a move order, is not casting or leaping, and moves under 0.3 tiles in a second adds that
//   second; any real step clears it. Heroes, creeps and neutrals are reported apart.
// P4C (R4): the default is 3v3 with disjoint picks (D2, bots/picks.js); --size 5 for the R3 setup.
//   Every mode also logs the focus-fire share (hero damage in fights on the team's focus target; a fight:
//   two heroes of the attacker's team within 12 tiles of the target), ward seeds planted on authored spots
//   (bots/wards.js), the first hit on a new focus (by an initiator or not), kites and hero-spell dodges,
//   and the mean kill gap at 10:00 (P4D compares it with R3).
// node qa/hollow-crown/bot.mjs <matches> tiers <seed>
//   <matches> matches each at Easy, Normal and Hard (both teams the same tier). Checks: last hits a hero by
//   10:00 rank Easy < Normal < Hard with Hard at least 25% over Easy (R5; the P5B targets are info); Easy attempts Cindermaw in at least
//   a third of its matches and ends on a Crownstone in at least half; focus-fire share at least 50% on Normal
//   and Hard; at least 70% of seeds on authored spots; no unit stuck over 5 s.
// node qa/hollow-crown/bot.mjs <matches> order <seed>
//   P4C fix (critic R4): the tiers mode's last-hit order on seed ranges, <matches> a tier on each. R5 P5D:
//   the ranges seed, seed+400 and seed+600 (1, 401, 601). Check: Easy < Normal < Hard on every range (the 15 / 30 / 45 goals
//   are info).
// node qa/hollow-crown/bot.mjs <matches> idle <seed> [--slot 0] [--enemy easy]
//   Normal allies, Normal enemies by default. Slot 1 is the historical probe, 0 the player.
//   One team plays with one hero idle (the side swaps every match). Check: the team
//   with the idle hero wins at most 25%.
// node qa/hollow-crown/bot.mjs <matches> probe <seed>
//   R5 P5D fix: the player's hero (team 0's first) idle, Normal bots. Check: every match has at least 6 kills.
// node qa/hollow-crown/bot.mjs stuck
//   The stuck gate of the R3 playtest: seeds 1, 101, 201 and 301 at every tier. Check: no unit stuck over 5 s.
// Matches run in worker threads (default: up to 4 at once).
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

// HC_ROOT (measuring only): another copy of public/hollow-crown/ to run, e.g. a snapshot of the tree.
const R = process.env.HC_ROOT ? new URL('file://' + process.env.HC_ROOT.replace(/\/?$/, '/')) : new URL('../../public/hollow-crown/', import.meta.url);
const STUCK_LIMIT = 150; // ticks: 5 s
const ABILITIES = ['q', 'w', 'e', 'r'];

// Level samples (P3F, D3): the mean hero level at these match times; a match that ended earlier counts
// its final levels.
const LEVEL_AT = [150, 360, 480, 600];
// Core build (P3F, D3): the BUILDS entries done by 8:00 (a match that ended earlier counts its end).
const BUILD_AT = 480;
async function playMatch({ seed, difficulty, size, swap, noTelegraph, idle = -1, idleSlot = 1 }) {
  const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
  const { disjointPicks } = await import(new URL('game/bots/picks.js', R));
  const C0 = await import(new URL('game/content/index.js', R));
  const { createRng } = await import(new URL('engine/core/index.js', R));
  // noTelegraph: the boss's Spit and Quake do no damage (measure the boss time-to-kill without them).
  let C = noTelegraph ? { ...C0, ECONOMY: { ...C0.ECONOMY, boss: { ...C0.ECONOMY.boss, noTelegraph: true } } } : C0;
  // HC_ECON (experiments only): a JSON object of ECONOMY entries merged over the real ones, e.g.
  // HC_ECON='{"tithe":{"max":0}}', to measure what a rule does to the results. Not used by any check.
  if (process.env.HC_ECON) {
    const X = JSON.parse(process.env.HC_ECON), E = { ...C.ECONOMY };
    for (const k of Object.keys(X)) E[k] = typeof X[k] === 'object' && X[k] ? { ...(E[k] || {}), ...X[k] } : X[k];
    C = { ...C, ECONOMY: E };
  }
  const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
  // Disjoint picks (D2, P4C) from the seed, the stream headless uses. swap: the picks change sides.
  const pickRng = createRng(seed * 7 + 3).stream('picks');
  let picks = disjointPicks({ size, rng: () => pickRng.float() });
  if (swap) picks = [picks[1], picks[0]];
  // idle: team idle's selected hero gets no bot (an idle player). Hero ids come from a first build of the
  // same match (spawn order is fixed by the seed).
  let skip = [];
  if (idle === 0 || idle === 1) {
    const probe = createHeadlessMatch({ level: JSON.parse(JSON.stringify(level)), seed, difficulty, size, picks, content: C });
    skip = [probe.heroes.filter((h) => h.team === idle)[idleSlot].id];
  }
  const m = createHeadlessMatch({ level, seed, difficulty, size, picks, content: C, skip, botOpts: { objectives: !process.env.HC_NOOBJ } }); // R5 P5D: the objective layer on, as in the real match (HC_NOOBJ=1: off, experiments only)
  const { ctx, rules } = m;
  const w = ctx.world, f = w.f;
  const heroOf = new Map(m.heroes.map((h) => [h.id, h]));
  const casts = {}; // heroId.slot -> count
  const bought = new Map(m.heroes.map((h) => [h.id, []]));
  let stuckWorst = 0, stuckUnit = '', stuckHero = 0, kills = [0, 0], bossFought = false, bossKills = 0, firstTower = -1;
  let guardianKills = 0, guardianHits = 0, bossTries = 0, bossInFight = false, lh10 = null, kills10 = null;
  const lost = [0, 0];
  const lvlAt = [], recalls = { start: 0, cancel: 0, done: 0, why: {} }, bossKillSecs = [];
  let bossHitAt = -1, gold8 = -1;
  // Telegraph dodges (threat.js): a hero inside a circle when it is shown, and outside when it lands.
  const tele = { inside: [0, 0], out: [0, 0], list: [] };
  ctx.events.on('recallStart', () => { recalls.start++; });
  ctx.events.on('recallCancel', (e) => { recalls.cancel++; recalls.why[e.reason] = (recalls.why[e.reason] || 0) + 1; });
  ctx.events.on('recalled', () => { recalls.done++; });
  ctx.events.on('telegraph', (e) => {
    if (!(e.radius > 0) || e.radius > 4) return; // threat.js MAX_R: the 6-tile Quake is not dodged
    const hit = [];
    for (const h of m.heroes) {
      if (!w.alive(h.id)) continue;
      const i = w.idx(h.id);
      if (f.dead[i]) continue;
      const dx = f.x[i] - e.x, dz = f.z[i] - e.z, r = e.radius + f.radius[i];
      if (dx * dx + dz * dz < r * r) hit.push(h.id);
    }
    if (hit.length) tele.list.push({ x: e.x, z: e.z, r: e.radius, at: ctx.tick + Math.round(e.seconds * 30) - 2, hit });
  });
  function sampleTele() {
    for (let k = tele.list.length - 1; k >= 0; k--) {
      const T = tele.list[k];
      if (ctx.tick < T.at) continue;
      for (const id of T.hit) {
        if (!w.alive(id) || f.dead[w.idx(id)]) continue;
        const i = w.idx(id), dx = f.x[i] - T.x, dz = f.z[i] - T.z, r = T.r + f.radius[i];
        tele.inside[f.team[i]]++;
        if (dx * dx + dz * dz >= r * r) tele.out[f.team[i]]++;
      }
      tele.list.splice(k, 1);
    }
  }
  ctx.events.on('cast', (e) => {
    const h = heroOf.get(e.unit);
    if (h && e.slot < 4) { const k = `${h.heroId}.${ABILITIES[e.slot]}`; casts[k] = (casts[k] || 0) + 1; }
  });
  ctx.events.on('heatBurst', (e) => { const h = heroOf.get(e.unit); if (h) casts[`${h.heroId}.e`] = (casts[`${h.heroId}.e`] || 0) + 1; });
  ctx.events.on('stuck', (e) => {
    if (heroOf.has(e.unit) && e.ticks > stuckHero) stuckHero = e.ticks;
    if (e.ticks > stuckWorst && w.alive(e.unit)) { stuckWorst = e.ticks; const i = w.idx(e.unit); stuckUnit = `${ctx.kindList[f.kind[i]].name}@${f.x[i].toFixed(1)},${f.z[i].toFixed(1)}`; }
  });
  ctx.events.on('itemBought', (e) => { if (bought.has(e.unit)) bought.get(e.unit).push({ item: e.item, tick: ctx.tick }); });
  ctx.events.on('heroKilled', (e) => { if (e.killer >= 0) kills[1 - e.team]++; });
  ctx.events.on('structureDestroyed', (e) => { lost[e.team]++; if (firstTower < 0 && (e.structure === 'watch' || e.structure === 'keep')) firstTower = rules.time(); });
  ctx.events.on('bossKilled', () => { bossKills++; if (bossHitAt >= 0) bossKillSecs.push((ctx.tick - bossHitAt) / 30); bossHitAt = -1; });
  ctx.events.on('bossSpawned', () => { bossHitAt = -1; });
  ctx.events.on('guardianKilled', (e) => { if (e.team === 0 || e.team === 1) guardianKills++; });
  // Focus fire (P4C): hero damage on enemy heroes in a fight, and the part of it on the team's focus target.
  const focus = { fight: [0, 0], on: [0, 0], all: [0, 0] };
  const FQ = new Int32Array(64);
  ctx.events.on('damaged', (e) => {
    const sh = heroOf.get(e.source), th = heroOf.get(e.target);
    if (sh && th && sh.team !== th.team && e.amount > 0 && w.alive(e.target)) {
      const t = sh.team, j = w.idx(e.target);
      focus.all[t] += e.amount;
      const n = ctx.ensureHash().queryCircle(f.x[j], f.z[j], 12, 4, FQ); // 4: MASK.HERO
      let mates = 0;
      for (let q = 0; q < n; q++) if (f.team[FQ[q]] === t && !f.dead[FQ[q]]) mates++;
      if (mates >= 2) {
        focus.fight[t] += e.amount;
        if (m.bots[t].focusOf && m.bots[t].focusOf(t) === e.target) focus.on[t] += e.amount;
      }
    }
    if (rules.boss.id === e.target && heroOf.has(e.source)) { bossFought = true; if (bossHitAt < 0) bossHitAt = ctx.tick; }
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
  const meanLevel = () => { const hs = rules.state().heroes; return hs.reduce((a, h) => a + h.level, 0) / hs.length; };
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
    sampleTele();
    if (m.ticks === 600 * 30) { lh10 = rules.state().heroes.map((h) => ({ team: h.team, lh: h.lastHits })); kills10 = kills.slice(); }
    for (let k = 0; k < LEVEL_AT.length; k++) if (m.ticks === LEVEL_AT[k] * 30) lvlAt[k] = meanLevel();
    if (m.ticks === BUILD_AT * 30) { const hs = rules.state().heroes; gold8 = hs.reduce((a, h) => a + h.gold, 0) / hs.length; }
  }
  for (let k = 0; k < LEVEL_AT.length; k++) if (lvlAt[k] === undefined) lvlAt[k] = meanLevel();
  if (!lh10) lh10 = rules.state().heroes.map((h) => ({ team: h.team, lh: h.lastHits }));
  if (!kills10) kills10 = kills.slice();
  const ms = performance.now() - t0;
  // buy order: every purchase is the next entry of the hero's line or one of its parts (or a draught)
  const order = [];
  for (const h of m.heroes) {
    // R5 P5D: the line the bot chose (rules heroInfo build, P5B), not the fixed C.BUILDS entry.
    const hi = rules.heroInfo(h.id), build = (hi.build || C.BUILDS[h.heroId] || []).slice(), core = hi.buildCore || 5;
    let k = 0, k8 = 0, bad = null;
    for (const b of bought.get(h.id)) {
      const it = b.item;
      if (k < build.length && it === build[k]) { k++; if (b.tick <= BUILD_AT * 30) k8 = k; continue; }
      if (it === 'mending-draught') continue;
      if (k < build.length && C.ITEMS[build[k]].from.includes(it)) continue;
      bad = bad || `${it} while on ${build[k] || 'done'}`;
    }
    order.push({ hero: h.heroId, team: h.team, done: k, done8: Math.min(k8, core) * 5 / core, line: hi.buildLine || '', bad });
  }
  const st = rules.state();
  return {
    seed, difficulty, picks: m.picks, winner: rules.winner(), reason: st.endReason, length: rules.time(),
    kills, lost, tickMs: ms / m.ticks, thinkMs: m.thinkMs / m.ticks, ticks: m.ticks, stuckWorst, stuckUnit, stuckHero, still,
    casts, order, bossFought, bossKills, firstTower, guardianKills, guardianHits, bossTries, lh10,
    levels: st.heroes.map((h) => h.level), lastHits: st.heroes.map((h) => h.lastHits),
    goals: [m.bots[0].stats().goals, m.bots[1].stats().goals],
    lvlAt, gold8, recalls, heroCount: m.heroes.length, bossKillSecs, tele: { inside: tele.inside, out: tele.out }, swap: !!swap,
    knobs: m.bots.map((b) => b.knobs.name),
    focus, kills10, idle,
    wards: m.bots.map((b) => b.stats().wards), init: m.bots.map((b) => b.stats().focus),
    kites: m.bots.map((b) => b.bots.reduce((a, x) => a + (x.kites || 0), 0)), dodges: m.bots.map((b) => b.bots.reduce((a, x) => a + (x.heroDodges || 0), 0)),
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
let QUIET = false, NO_TELE = false;
function line(r) {
  const d = Array.isArray(r.difficulty) ? r.difficulty.join('/') : r.difficulty;
  console.log(`  seed ${r.seed} [${d}]${r.idle >= 0 ? ` idle team ${r.idle}` : ''} winner ${r.winner} (${r.reason}) at ${mmss(r.length)}; kills ${r.kills.join('-')}; structures lost ${r.lost.join('-')}; ` +
    `first tower ${r.firstTower < 0 ? '-' : mmss(r.firstTower)}; boss fought ${r.bossFought ? 'yes' : 'no'} (${r.bossKills} kills, ${r.bossTries} tries); Mirefin kills ${r.guardianKills}; ` +
    `tick ${r.tickMs.toFixed(2)} ms, think ${r.thinkMs.toFixed(3)} ms; worst stuck event ${(r.stuckWorst / 30).toFixed(1)} s ${r.stuckUnit}; ` +
    `standing still: ${['hero', 'creep', 'neutral'].map((k) => `${k} ${(r.still[k].s / 30).toFixed(0)} s ${r.still[k].at}`).join(', ')}`);
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (name, def) => { const k = args.indexOf(name); return k >= 0 ? args[k + 1] : def; };
  QUIET = args.includes('--quiet');
  NO_TELE = args.includes('--no-telegraph');
  const pos = args.filter((a, k) => !a.startsWith('--') && !(k > 0 && args[k - 1].startsWith('--') && args[k - 1] !== '--quiet' && args[k - 1] !== '--no-telegraph'));
  if (pos[0] === 'stuck') pos.unshift('12'); // `bot.mjs stuck` takes no count
  const matches = +(pos[0] || 10), mode = pos[1] || 'normal', seed = +(pos[2] || 1);
  const size = +flag('--size', 3);
  const jobs = Math.max(1, +flag('--jobs', Math.min(4, os.cpus().length)));
  const checks = [];
  const check = (name, ok, detail) => { checks.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); };

  // P4C: focus fire, wards, initiation, kites, dodges and the kill gap, for any set of results.
  // gate: tiers whose focus share is a check (the others are info).
  function teamplay(res, gate = ['normal', 'hard']) {
    const by = {};
    for (const r of res) for (const t of [0, 1]) {
      const d = Array.isArray(r.difficulty) ? r.difficulty[t] : r.difficulty;
      const o = by[d] || (by[d] = { fight: 0, on: 0, all: 0, picks: 0, engaged: 0, byInit: 0, withInit: 0, kites: 0, dodges: 0, n: 0 });
      o.fight += r.focus.fight[t]; o.on += r.focus.on[t]; o.all += r.focus.all[t]; o.n++;
      o.picks += r.init[t].picks; o.engaged += r.init[t].engaged; o.byInit += r.init[t].byInitiator; o.withInit += r.init[t].withInitiator;
      o.kites += r.kites[t]; o.dodges += r.dodges[t];
    }
    for (const d of ['easy', 'normal', 'hard']) {
      const o = by[d];
      if (!o) continue;
      const share = o.fight ? o.on / o.fight : 0;
      const detail = `${(share * 100).toFixed(0)}% of ${o.fight.toFixed(0)} fight damage (${(o.fight / Math.max(1, o.all) * 100).toFixed(0)}% of all hero damage on heroes was in fights); ` +
        `focus picks ${(o.picks / o.n).toFixed(0)} a team a match, first hit by an initiator ${o.byInit} of ${o.engaged} (${o.withInit} with one near); kites ${(o.kites / o.n).toFixed(0)}, hero-spell dodges ${(o.dodges / o.n).toFixed(1)} a team a match`;
      if (gate.includes(d)) check(`${d}: focus-fire share at least 50% in fights`, share >= 0.5, detail);
      else console.log(`info (${d}, not gated): focus-fire share: ${detail}`);
    }
    const planted = res.reduce((a, r) => a + r.wards[0].planted + r.wards[1].planted, 0), onSpot = res.reduce((a, r) => a + r.wards[0].onSpot + r.wards[1].onSpot, 0);
    check('ward seeds on authored spots at least 70%', planted > 0 && onSpot >= planted * 0.7, `${onSpot} of ${planted} (${planted ? (onSpot / planted * 100).toFixed(0) : '-'}%) in ${res.length} matches`);
    const gap = mean(res.map((r) => Math.abs(r.kills10[0] - r.kills10[1])));
    console.log(`info: mean kill gap at 10:00 (or the end) ${gap.toFixed(2)} over ${res.length} matches; mean kills ${mean(res.map((r) => r.kills10[0] + r.kills10[1])).toFixed(1)}`);
  }
  function stuckCheck(res) {
    const worst = res.reduce((a, r) => (r.stuckWorst > a.stuckWorst ? r : a), res[0]);
    const byKind = ['hero', 'creep', 'neutral'].map((k) => {
      const r = res.reduce((a, b) => (b.still[k].s > a.still[k].s ? b : a), res[0]);
      return { k, s: r.still[k].s, at: r.still[k].at, seed: r.seed, d: r.difficulty };
    });
    const stillWorst = Math.max(...byKind.map((b) => b.s));
    check('no unit stuck over 5 s', worst.stuckWorst <= STUCK_LIMIT && stillWorst <= STUCK_LIMIT,
      `stuck event worst ${(worst.stuckWorst / 30).toFixed(1)} s ${worst.stuckUnit} (seed ${worst.seed} ${worst.difficulty}), hero ${(Math.max(...res.map((r) => r.stuckHero)) / 30).toFixed(1)} s; ` +
      `standing still while moving: ${byKind.map((b) => `${b.k} ${(b.s / 30).toFixed(0)} s ${b.at} (seed ${b.seed} ${b.d})`).join('; ')}`);
  }
  // R5 (P5B targets, ROADMAP M-LANE): last hits a hero by 10:00, Easy 10 to 15, Normal 18 to 24, Hard 26 to 34.
  // Info here (the economy is P5B's); the check (R5 P5D) is the order with at least 25% from Easy to Hard.
  const LH_GOAL = { easy: [10, 15], normal: [18, 24], hard: [26, 34] };
  const lhGoal = (d) => `${LH_GOAL[d][0]} to ${LH_GOAL[d][1]}`;
  const ordered = (lm) => lm.easy < lm.normal && lm.normal < lm.hard && lm.hard >= lm.easy * 1.25;

  if (mode === 'tiers') {
    const all = [], by = {};
    for (const d of ['easy', 'normal', 'hard']) {
      console.log(`${d} against ${d}, ${matches} matches, ${size}v${size} (seed ${seed}..${seed + matches - 1}):`);
      const specs = [];
      for (let k = 0; k < matches; k++) specs.push({ seed: seed + k, size, difficulty: d });
      by[d] = await runAll(jobs, specs);
      all.push(...by[d]);
    }
    const lm = {};
    for (const d of ['easy', 'normal', 'hard']) lm[d] = mean(by[d].flatMap((r) => r.lh10.map((h) => h.lh)));
    check('last hits a hero by 10:00 rank Easy < Normal < Hard, Hard at least 25% over Easy', ordered(lm),
      ['easy', 'normal', 'hard'].map((d) => `${d} ${lm[d].toFixed(1)}`).join(', ') + `; Hard/Easy ${(lm.hard / Math.max(0.1, lm.easy)).toFixed(2)}`);
    const inGoal = (d) => lm[d] >= LH_GOAL[d][0] && lm[d] <= LH_GOAL[d][1];
    console.log(`info: the R5 last-hit targets (P5B): ${['easy', 'normal', 'hard'].map((d) => `${d} ${lm[d].toFixed(1)} (target ${lhGoal(d)}${inGoal(d) ? '' : ', missed'})`).join(', ')}`);
    const E = by.easy, tries = E.filter((r) => r.bossTries > 0).length, crown = E.filter((r) => r.reason === 'crownstone').length;
    check('Easy attempts Cindermaw in at least a third of its matches', tries * 3 >= matches, `${tries} of ${matches} (${E.reduce((a, r) => a + r.bossKills, 0)} kills)`);
    check('Easy ends on a Crownstone in at least half of its matches', crown * 2 >= matches, `${crown} of ${matches}; lengths ${E.map((r) => mmss(r.length) + (r.reason === 'crownstone' ? '' : '*')).join(' ')}`);
    for (const d of ['normal', 'hard']) {
      const R2 = by[d], c2 = R2.filter((r) => r.reason === 'crownstone').length;
      console.log(`info: ${d}: ${c2} of ${matches} end on a Crownstone, boss killed in ${R2.filter((r) => r.bossKills > 0).length}, mean length ${mmss(mean(R2.map((r) => r.length)))}`);
    }
    teamplay(all);
    stuckCheck(all);
    const think = mean(all.map((r) => r.thinkMs));
    check('bot think time under 1 ms a tick on average', think < 1, `${think.toFixed(3)} ms`);
    process.exit(checks.every(Boolean) ? 0 : 1);
  }

  if (mode === 'order') {
    const rows = [];
    // R5 P5D: the seed ranges seed, seed+400 and seed+600 (1, 401, 601 by default)
    for (const [r, off] of [0, 400, 600].entries()) {
      const s0 = seed + off, lm = {};
      for (const d of ['easy', 'normal', 'hard']) {
        const specs = [];
        for (let k = 0; k < matches; k++) specs.push({ seed: s0 + k, size, difficulty: d });
        lm[d] = mean((await runAll(jobs, specs)).flatMap((x) => x.lh10.map((h) => h.lh)));
      }
      rows.push({ s0, lm, ok: ordered(lm) });
      console.log(`  seeds ${s0}..${s0 + matches - 1}: easy ${lm.easy.toFixed(1)}, normal ${lm.normal.toFixed(1)}, hard ${lm.hard.toFixed(1)}${rows[r].ok ? '' : ' (out of order)'}`);
    }
    check('last hits a hero by 10:00 rank Easy < Normal < Hard (Hard at least 25% over Easy) on every seed range', rows.every((x) => x.ok), `${rows.filter((x) => x.ok).length} of ${rows.length} ranges in order`);
    const all = (d) => mean(rows.map((x) => x.lm[d]));
    console.log(`info: mean over the ranges easy ${all('easy').toFixed(1)}, normal ${all('normal').toFixed(1)}, hard ${all('hard').toFixed(1)} (R5 targets ${lhGoal('easy')} / ${lhGoal('normal')} / ${lhGoal('hard')})`);
    process.exit(checks.every(Boolean) ? 0 : 1);
  }

  if (mode === 'idle') {
    const idleSlot = +flag('--slot', 1), enemy = flag('--enemy', 'normal');
    if (!Number.isInteger(idleSlot) || idleSlot < 0 || idleSlot >= size) throw new Error('Invalid idle slot');
    if (!['easy', 'normal', 'hard'].includes(enemy)) throw new Error('Invalid enemy difficulty');
    console.log(`normal allies against ${enemy} with slot ${idleSlot} idle, ${matches} matches, ${size}v${size} (seeds ${seed}..${seed + Math.ceil(matches / 2) - 1}, the idle hero on each side):`);
    const specs = [];
    for (let k = 0; k < matches; k++) {
      const idle = k % 2;
      const difficulty = enemy === 'normal' ? 'normal' : idle ? [enemy, 'normal'] : ['normal', enemy];
      specs.push({ seed: seed + (k >> 1), size, difficulty, idle, idleSlot });
    }
    const res = await runAll(jobs, specs);
    const wins = res.filter((r) => r.winner === r.idle).length;
    check(`a team with one idle hero beats ${enemy} at most 25%`, wins <= matches * 0.25, `${wins} of ${matches} (${(wins / matches * 100).toFixed(0)}%), draws ${res.filter((r) => r.winner === 2).length}`);
    process.exit(checks.every(Boolean) ? 0 : 1);
  }

  // R5 P5D fix: the probe. The player's hero (team 0's first) stands idle, as a player who does not touch
  // the game; the other five heroes are Normal bots. Check: every match has at least 6 kills.
  if (mode === 'probe') {
    console.log(`probe: the player's hero idle, normal bots, ${matches} matches, ${size}v${size} (seeds ${seed}..${seed + matches - 1}):`);
    const specs = [];
    for (let k = 0; k < matches; k++) specs.push({ seed: seed + k, size, difficulty: 'normal', idle: 0, idleSlot: 0 });
    const res = await runAll(jobs, specs);
    const ks = res.map((r) => r.kills[0] + r.kills[1]);
    check('a probe match (player idle) has at least 6 kills', Math.min(...ks) >= 6, `kills ${ks.join(', ')}; mean ${(ks.reduce((a, b) => a + b, 0) / ks.length).toFixed(1)}, low ${Math.min(...ks)}`);
    // R6 P6B fix: the idle player's team wins at most 1 of 5 probes (scaled for other counts).
    const iw = res.filter((r) => r.winner === 0).length;
    check('the idle player\'s team wins at most 1 of 5 probes', iw <= Math.floor(matches / 5), `${iw} of ${matches} (seeds ${res.filter((r) => r.winner === 0).map((r) => r.seed).join(', ') || 'none'})`);
    process.exit(checks.every(Boolean) ? 0 : 1);
  }

  if (mode === 'stuck') {
    const specs = [];
    for (const d of ['easy', 'normal', 'hard']) for (const sd of [1, 101, 201, 301]) specs.push({ seed: sd, size, difficulty: d });
    console.log(`stuck gate: seeds 1, 101, 201, 301 at every tier, ${size}v${size}`);
    const res = await runAll(jobs, specs);
    stuckCheck(res);
    process.exit(checks.every(Boolean) ? 0 : 1);
  }

  if (mode === 'series') {
    const series = {};
    // --only easy|hard: one of the two series (for tuning runs; the checks of the other are skipped)
    const only = flag('--only', '');
    const tiersRun = only === 'easy' || only === 'hard' ? [only] : ['easy', 'hard'];
    for (const d of tiersRun) {
      // P4C: each seed twice, the tier on one side and then the other (same picks on each side), so the
      // side bias (M-SIDE: one side won about 80% of 3v3 matches in R4) and the picks cancel out.
      console.log(`${d} vs normal, ${matches} matches (seeds ${seed}..${seed + Math.ceil(matches / 2) - 1}, each on both sides):`);
      const specs = [];
      for (let k = 0; k < matches; k++) specs.push({ seed: seed + (k >> 1), size, difficulty: k % 2 === 0 ? [d, 'normal'] : ['normal', d] });
      const res = await runAll(jobs, specs);
      const wins = res.filter((r, k) => r.winner === (k % 2 === 0 ? 0 : 1)).length;
      series[d] = { wins, res };
      console.log(`  ${d} won ${wins} of ${matches}`);
    }
    const both = tiersRun.length === 2;
    if (both) check('Easy wins less than Hard against the same Normal team', series.easy.wins < series.hard.wins,
      `easy ${series.easy.wins}/${matches}, hard ${series.hard.wins}/${matches}`);
    // P4C: the series bounds (stop rule of the package): Easy at most 20% against Normal, Hard at least 65%.
    if (series.easy) check('Easy wins at most 20% against Normal', series.easy.wins <= matches * 0.2, `${series.easy.wins} of ${matches} (${(series.easy.wins / matches * 100).toFixed(0)}%)`);
    if (series.hard) check('Hard wins at least 65% against Normal', series.hard.wins >= matches * 0.65, `${series.hard.wins} of ${matches} (${(series.hard.wins / matches * 100).toFixed(0)}%)`);
    // last hits by 10:00 per hero, by the difficulty of the hero's team
    const lh = { easy: [], normal: [], hard: [] };
    for (const d of tiersRun) for (const r of series[d].res) for (const h of r.lh10) lh[r.difficulty[h.team]].push(h.lh);
    const lm = { easy: mean(lh.easy), normal: mean(lh.normal), hard: mean(lh.hard) };
    const ord = both ? lm.hard > lm.normal && lm.normal > lm.easy : series.hard ? lm.hard > lm.normal : lm.normal > lm.easy;
    check('last hits by 10:00 rank Hard, then Normal, then Easy', ord,
      `a hero: hard ${lm.hard.toFixed(1)} (n ${lh.hard.length}), normal ${lm.normal.toFixed(1)} (n ${lh.normal.length}), easy ${lm.easy.toFixed(1)} (n ${lh.easy.length})`);
    // telegraph dodges by the tier of the hero's team (threat.js reacts 50/80/100% at Easy/Normal/Hard)
    const td = { easy: [0, 0], normal: [0, 0], hard: [0, 0] };
    for (const d of tiersRun) for (const r of series[d].res) for (const t of [0, 1]) { td[r.difficulty[t]][0] += r.tele.out[t]; td[r.difficulty[t]][1] += r.tele.inside[t]; }
    console.log(`info: telegraph circles left before they landed: ${['easy', 'normal', 'hard'].map((d) => `${d} ${td[d][0]} of ${td[d][1]} (${td[d][1] ? (td[d][0] / td[d][1] * 100).toFixed(0) : '-'}%)`).join(', ')}`);
    const think = tiersRun.flatMap((d) => series[d].res);
    teamplay(think);
    check('bot think time under 1 ms a tick on average', mean(think.map((r) => r.thinkMs)) < 1, `${mean(think.map((r) => r.thinkMs)).toFixed(3)} ms`);
    process.exit(checks.every(Boolean) ? 0 : 1);
  }

  if (mode === 'swap') {
    // M-SIDE (P3F, measure only): every seed twice, once with its picks and once with the picks on the
    // other side, so a side's win rate is not a hero's. Normal bots on both sides.
    // R5 P5D: --tier hard plays the swap on Hard (default Normal). Check (R4 carry-over): each side wins 40 to 60%.
    const tierS = flag('--tier', 'normal');
    console.log(`${matches} seeds, swap (picks on both sides), ${tierS}, ${size}v${size}, seeds ${seed}..${seed + matches - 1}, ${jobs} at once`);
    const specs = [];
    for (let k = 0; k < matches; k++) for (const swap of [false, true]) specs.push({ seed: seed + k, size, difficulty: tierS, swap });
    const res = await runAll(jobs, specs);
    const n = res.length, w0 = res.filter((r) => r.winner === 0).length, w1 = res.filter((r) => r.winner === 1).length, dr = n - w0 - w1;
    const p = w0 / Math.max(1, w0 + w1), half = 1.96 * Math.sqrt(p * (1 - p) / Math.max(1, w0 + w1));
    // the same heroes on each side: how often the seed's own team 0 picks won, wherever they stood
    let pickWins = 0;
    for (let k = 0; k < res.length; k += 2) { if (res[k].winner === 0) pickWins++; if (res[k + 1].winner === 1) pickWins++; }
    console.log(`info: side win rate over ${n} matches (${matches} seeds): Emberhold (team 0) ${w0}, Veilwood (team 1) ${w1}, draws ${dr}; ` +
      `Emberhold ${(p * 100).toFixed(1)}% +- ${(half * 100).toFixed(1)} (95%); the seed's first picks won ${pickWins} of ${n}; mean length ${mmss(mean(res.map((r) => r.length)))}`);
    check('swap mode played every seed on both sides', n === matches * 2, `${n} matches`);
    check('each side wins 40 to 60% (R5 P5D)', p >= 0.4 && p <= 0.6, `Emberhold ${(p * 100).toFixed(1)}%, Veilwood ${(100 - p * 100).toFixed(1)}%`);
    process.exit(checks.every(Boolean) ? 0 : 1);
  }

  console.log(`${matches} matches, ${mode}, ${size}v${size}, seeds ${seed}..${seed + matches - 1}, ${jobs} at once${NO_TELE ? ', boss telegraph damage off' : ''}`);
  const specs = [];
  for (let k = 0; k < matches; k++) specs.push({ seed: seed + k, size, difficulty: mode, noTelegraph: NO_TELE });
  const res = await runAll(jobs, specs);
  // D3 (user, 2026-12-11): a match takes 10 minutes at most; the Normal band is 7:00 to 10:00.
  const BAND = [420, 600];
  const inWindow = res.filter((r) => r.length >= BAND[0] && r.length <= BAND[1] + 1).length;
  const byCrown = res.filter((r) => r.reason === 'crownstone').length;
  const need = Math.ceil(matches * 0.8);
  check('matches end between 7:00 and 10:00', inWindow >= need && res.every((r) => r.length <= BAND[1] + 1),
    `${inWindow} of ${matches} (need ${need}), ${byCrown} on a Crownstone; lengths ${res.map((r) => mmss(r.length) + (r.reason === 'crownstone' ? '' : r.reason === 'draw' ? 'D' : '*')).join(' ')} (* time, D draw)`);
  // R6 P6B fix: the team with more hero kills at the end wins at least 65% of the matches it leads (Normal).
  // Easy and Hard print it as info.
  {
    const led = res.filter((r) => r.kills[0] !== r.kills[1] && r.winner < 2);
    const kw = led.filter((r) => (r.kills[0] > r.kills[1] ? 0 : 1) === r.winner).length;
    const txt = `${kw} of ${led.length} (${led.length ? (kw / led.length * 100).toFixed(0) : '-'}%); ${res.length - led.length} level or drawn`;
    if (mode === 'normal') check('the team with more hero kills wins at least 65%', led.length > 0 && kw >= led.length * 0.65, txt);
    else console.log(`info: the team with more hero kills won ${txt}`);
  }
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
  check('bots buy in BIBLE order', bad.length === 0, bad.length ? bad.slice(0, 5).join('; ') : `no item out of order; ${done.toFixed(1)} of 5 build items done on average at the end`);
  // D3 (P3F fix): a full core build by about 8:00. Mean at least 4.5 of 5, and at least 70% of heroes done.
  const d8 = res.flatMap((r) => r.order.map((o) => o.done8)), full8 = d8.filter((n) => n >= 5).length;
  // Easy: the build and the boss gates are info only. Easy bots get 20% less gold and never start the
  // boss (content/knobs.js goldPct and boss); the D3 targets are for Normal (and Hard).
  const gate = (name, ok, detail) => (mode === 'easy' ? console.log(`info (easy, not gated): ${name}: ${detail}`) : check(name, ok, detail));
  gate('core build by 8:00: at least 4.5 of 5 items on average and 70% of heroes done', mean(d8) >= 4.5 && full8 >= d8.length * 0.7,
    `${mean(d8).toFixed(2)} of 5; full build ${full8} of ${d8.length} heroes; gold in hand at 8:00 ${mean(res.filter((r) => r.gold8 >= 0).map((r) => r.gold8)).toFixed(0)}`);
  // M-BOSS (P3F): the check is "killed", not "fought".
  const boss = res.filter((r) => r.bossKills > 0).length, ttk = res.flatMap((r) => r.bossKillSecs);
  gate('Cindermaw is killed in at least 4 of 10 matches', boss * 10 >= matches * 4,
    `${boss} of ${matches} (${res.reduce((a, r) => a + r.bossKills, 0)} kills, fought in ${res.filter((r) => r.bossFought).length}, ${mean(res.map((r) => r.bossTries)).toFixed(1)} attempts a match; ` +
    `kill time from the first hit ${ttk.length ? `${mean(ttk).toFixed(1)} s (${Math.min(...ttk).toFixed(0)} to ${Math.max(...ttk).toFixed(0)} s)` : '-'})`);
  const gk = res.filter((r) => r.guardianKills > 0).length;
  check('Mirefin is killed in at least half of the matches', gk * 2 >= matches, `${gk} of ${matches} (${res.reduce((a, r) => a + r.guardianKills, 0)} kills, ${mean(res.map((r) => r.guardianHits)).toFixed(0)} hero hits a match)`);
  const think = mean(res.map((r) => r.thinkMs));
  check('bot think time under 1 ms a tick on average', think < 1, `${think.toFixed(3)} ms a tick (sim and rules ${mean(res.map((r) => r.tickMs - r.thinkMs)).toFixed(2)} ms)`);
  // M-RECALL (P3F): bots recall home; at least one finished recall per hero a match on average.
  const rc = mean(res.map((r) => r.recalls.done / r.heroCount));
  check('bots recall at least once per hero a match on average', rc >= 1,
    `${rc.toFixed(2)} a hero (started ${mean(res.map((r) => r.recalls.start / r.heroCount)).toFixed(2)}, broken ${mean(res.map((r) => r.recalls.cancel / r.heroCount)).toFixed(2)}: ${Object.entries(res.reduce((a, r) => { for (const k in r.recalls.why) a[k] = (a[k] || 0) + r.recalls.why[k]; return a; }, {})).map(([k, n]) => `${k} ${n}`).join(', ')})`);
  // M-XP (P3F, D3): mean level at 6:00 and at 10:00 (or the end), and the final level.
  const L = LEVEL_AT.map((_, k) => mean(res.map((r) => r.lvlAt[k])));
  const fin = mean(res.flatMap((r) => r.levels));
  check('mean hero level at least 5 by 6:00 and at least 8 by 10:00', L[1] >= 5 && L[3] >= 8,
    `${LEVEL_AT.map((t, k) => `${mmss(t)} ${L[k].toFixed(1)}`).join(', ')} (a match that ended earlier counts its final levels)`);
  check('mean final hero level at least 10.5', fin >= 10.5, `${fin.toFixed(2)}; level 12 reached by ${res.flatMap((r) => r.levels).filter((l) => l >= 12).length} of ${res.reduce((a, r) => a + r.levels.length, 0)} heroes`);
  // Telegraph dodges (threat.js): heroes inside a circle when it shows that are outside when it lands.
  const ti = res.reduce((a, r) => a + r.tele.inside[0] + r.tele.inside[1], 0), to = res.reduce((a, r) => a + r.tele.out[0] + r.tele.out[1], 0);
  console.log(`info: telegraph circles: ${to} of ${ti} heroes inside at the warning were out when it landed (${ti ? (to / ti * 100).toFixed(0) : '-'}%)`);
  teamplay(res, mode === 'easy' ? [] : [mode]);
  const wins = [0, 1].map((t) => res.filter((r) => r.winner === t).length);
  console.log(`info: wins ${wins.join('-')}; mean length ${mmss(mean(res.map((r) => r.length)))}; mean kills ${mean(res.map((r) => r.kills[0] + r.kills[1])).toFixed(1)}; ` +
    `first tower ${mmss(mean(res.filter((r) => r.firstTower >= 0).map((r) => r.firstTower)))}; mean hero level ${mean(res.flatMap((r) => r.levels)).toFixed(1)}; last hits a hero ${mean(res.flatMap((r) => r.lastHits)).toFixed(1)} (by 10:00 ${mean(res.flatMap((r) => r.lh10.map((h) => h.lh))).toFixed(1)})`);
  process.exit(checks.every(Boolean) ? 0 : 1);
}

function mean(a) { return a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0; }

if (!isMainThread) parentPort.postMessage(await playMatch(workerData));
else await main();
