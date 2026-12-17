// R5 P5A: win rate and spell use of the new heroes (Pell, Hesper, Fenna, Ossery) in swap-draft bot matches.
// node qa/hollow-crown/heroes-wave1.mjs [seeds=50] [seed=1] [--jobs N] [--size 3] [--heroes wave1|wave2|all]
//   [--band 40,60] [--draft] [--borrow]
// R6 P6A: --heroes picks the heroes the checks are about (default wave1; all = the 16), --band the win-rate
//   band in percent, --draft picks the teams with the real draft (content/draft.js draftTeams, as a match does)
//   instead of disjoint random picks. BORROW is off unless --borrow: every hero has a build line now
//   (items.js ROLE_LINES), so no hero plays with an empty bag. The R6 gate: 100 seeds --draft --heroes all
//   --band 42,58 (200 drafted matches).
//   Plays each seed twice on Normal (the second time with the picks on the other side, as bot.mjs swap
//   does), with disjoint random picks from all ten heroes (bots/picks.js), seeded like bot.mjs. Each match
//   runs in a worker thread (this file). Heroes with no BUILDS entry yet (items.js, P5B) borrow the line
//   of a hero with the same role, so they do not play with empty bags.
// Checks:
//   1. every new hero's win rate is 40 to 60% over its matches (a hero in a draw counts half)
//   2. every ability of every new hero is cast at least once a match on average
//   3. no match goes past 10:00 (D3), at least 80% end between 7:00 and 10:00 (bot.mjs's rule), at most 20% on the limit
// Info: the old six heroes' win rates, and the 95% interval of each rate.
import os from 'node:os';
import fs from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const R = new URL('../../public/hollow-crown/', import.meta.url);
const BORROW = { pell: 'mirrow', hesper: 'wren', fenna: 'oriel', ossery: 'sela' };
async function playMatch({ seed, difficulty, size, swap, draft, borrow }) {
  const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
  const { disjointPicks } = await import(new URL('game/bots/picks.js', R));
  const C0 = await import(new URL('game/content/index.js', R));
  const { createRng } = await import(new URL('engine/core/index.js', R));
  const BUILDS = { ...C0.BUILDS };
  if (borrow) for (const h of C0.HERO_IDS) if (!BUILDS[h]) BUILDS[h] = BUILDS[BORROW[h]] || BUILDS.sela;
  const C = { ...C0, BUILDS };
  const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
  const pickRng = createRng(seed * 7 + 3).stream('picks');
  let picks;
  if (draft) { const { draftTeams } = await import(new URL('game/content/draft.js', R)); picks = draftTeams({ size, rng: () => pickRng.float() }); }
  else picks = disjointPicks({ size, rng: () => pickRng.float() });
  if (swap) picks = [picks[1], picks[0]];
  const m = createHeadlessMatch({ level, seed, difficulty, size, picks, content: C });
  const { ctx, rules } = m;
  const heroOf = new Map(m.heroes.map((h) => [h.id, h]));
  const casts = {};
  ctx.events.on('cast', (e) => {
    const h = heroOf.get(e.unit);
    if (h && e.slot < 4) { const k = `${h.heroId}.${'qwer'[e.slot]}`; casts[k] = (casts[k] || 0) + 1; }
  });
  ctx.events.on('heatBurst', (e) => { const h = heroOf.get(e.unit); if (h) casts[`${h.heroId}.e`] = (casts[`${h.heroId}.e`] || 0) + 1; });
  const LIMIT = (C.ECONOMY.hardStop + 5) * 30;
  while (rules.winner() < 0 && m.ticks < LIMIT) m.step();
  const st = rules.state();
  return { seed, swap, picks: m.picks, winner: rules.winner(), reason: st.endReason, length: rules.time(), casts };
}
if (!isMainThread) { parentPort.postMessage(await playMatch(workerData)); }
else await main();
async function main() {

const args = process.argv.slice(2);
const flag = (n, d) => { const k = args.indexOf(n); if (k < 0) return d; const v = args[k + 1]; args.splice(k, 2); return v; };
const JOBS = +flag('--jobs', Math.max(1, os.cpus().length));
const SIZE = +flag('--size', 3);
const WAVES = { wave1: ['pell', 'hesper', 'fenna', 'ossery'], wave2: ['corran', 'ysolde', 'dace', 'hollin', 'quill', 'lisle'] };
const WHICH = flag('--heroes', 'wave1');
const [LO, HI] = flag('--band', '40,60').split(',').map((v) => +v / 100);
const DRAFT = args.includes('--draft'); if (DRAFT) args.splice(args.indexOf('--draft'), 1);
const BORROW_ON = args.includes('--borrow'); if (BORROW_ON) args.splice(args.indexOf('--borrow'), 1);
const SEEDS = +(args[0] || 50), SEED = +(args[1] || 1);
const { HERO_IDS } = await import(new URL('game/content/heroes.js', R));
const NEW = WHICH === 'all' ? [...HERO_IDS] : WAVES[WHICH] || WHICH.split(',');

function runAll(specs) {
  const out = new Array(specs.length);
  let next = 0, running = 0, done = 0;
  return new Promise((resolve, reject) => {
    const launch = () => {
      if (next >= specs.length) { if (running === 0) resolve(out); return; }
      const k = next++;
      running++;
      const wk = new Worker(new URL(import.meta.url), { workerData: specs[k] });
      wk.once('message', (r) => { out[k] = r; });
      wk.once('error', reject);
      wk.once('exit', () => { running--; done++; if (done % 10 === 0) process.stdout.write(`  ${done}/${specs.length}\n`); launch(); });
    };
    for (let k = 0; k < JOBS; k++) launch();
  });
}

const t0 = Date.now();
const specs = [];
for (let k = 0; k < SEEDS; k++) for (const swap of [false, true]) specs.push({ seed: SEED + k, size: SIZE, difficulty: 'normal', swap, draft: DRAFT, borrow: BORROW_ON });
console.log(`${specs.length} matches (${SEEDS} seeds, swap, ${DRAFT ? 'draft' : 'disjoint random picks'}${BORROW_ON ? ', borrowed builds' : ''}), ${SIZE}v${SIZE} Normal, ${JOBS} at once; heroes checked: ${NEW.join(', ')}`);
const res = await runAll(specs);

const stat = {};
for (const r of res) {
  r.picks.forEach((team, t) => {
    for (const h of team) {
      const s = stat[h] || (stat[h] = { n: 0, w: 0, casts: {} });
      s.n++;
      s.w += r.winner === t ? 1 : r.winner === 0 || r.winner === 1 ? 0 : 0.5;
    }
  });
  for (const [k, v] of Object.entries(r.casts)) {
    const h = k.split('.')[0], s = stat[h];
    if (s) s.casts[k] = (s.casts[k] || 0) + v;
  }
}
const ci = (p, n) => 1.96 * Math.sqrt(Math.max(p * (1 - p), 1e-9) / n);
let failed = 0;
const check = (name, ok, note) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (note ? '\n     ' + note : '')); if (!ok) failed++; };
const row = (h) => { const s = stat[h]; if (!s) return `${h}: no matches`; const p = s.w / s.n; return `${h} ${(p * 100).toFixed(0)}% of ${s.n} (+-${(ci(p, s.n) * 100).toFixed(0)})`; };
const bad = NEW.filter((h) => !stat[h] || stat[h].w / stat[h].n < LO || stat[h].w / stat[h].n > HI);
check(`1 each checked hero wins ${Math.round(LO * 100)} to ${Math.round(HI * 100)}% of its swap matches`, bad.length === 0, NEW.map(row).join('; '));
const rest = Object.keys(stat).filter((h) => !NEW.includes(h));
if (rest.length) console.log('     info, the others: ' + rest.map(row).join('; '));
const low = [], rows = [];
for (const h of NEW) {
  const s = stat[h];
  if (!s) { low.push(h + ' never picked'); continue; }
  const per = ['q', 'w', 'e', 'r'].map((q) => (s.casts[`${h}.${q}`] || 0) / s.n);
  per.forEach((v, k) => { if (v < 1) low.push(`${h}.${'qwer'[k]} ${v.toFixed(2)}`); });
  rows.push(`${h} ${per.map((v) => v.toFixed(1)).join('/')}`);
}
check('2 every ability of the checked heroes is cast at least once a match on average', low.length === 0, (low.length ? low.join(', ') + '; ' : '') + rows.join('; '));
const lens = res.map((r) => r.length), early = lens.filter((s) => s < 420).length, late = lens.filter((s) => s > 600.5).length;
const limit = res.filter((r) => r.reason === 'time' || r.reason === 'limit').length;
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
check('3 matches end by 10:00 (D3), at least 80% between 7:00 and 10:00 (the bot.mjs rule), at most 20% on the time limit', late === 0 && early <= res.length * 0.2 && limit <= res.length * 0.2,
  `shortest ${mmss(Math.min(...lens))}, longest ${mmss(Math.max(...lens))}, under 7:00 ${early}, over 10:00 ${late}, on the limit ${limit} (${[...new Set(res.map((r) => r.reason))].join(', ')})`);
const w0 = res.filter((r) => r.winner === 0).length;
console.log(`     side 0 wins ${w0} of ${res.length}; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(failed ? 1 : 0);
}
