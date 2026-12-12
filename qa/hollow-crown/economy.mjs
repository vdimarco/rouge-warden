// Economy and item checks for Hollow Crown (P5B, R5; M-ITEMS and the R4 playtest carry-over).
// node qa/hollow-crown/economy.mjs <matches> <difficulty> <seed> [--objectives] [--size 3|5] [--jobs N] [--quiet]
//   Bot matches (headless, disjoint picks as bot.mjs). Per hero: last hits at 10:00 (or the end), gold in hand at
//   the end (unspent), the level-12 time, core build items done (of the 5 of its line) and the line. Checks:
//   - the median hero ends with at most 1500 gold unspent;
//   - bots finish at least 4 of 5 core items (mean, and the median hero);
//   - level 12: median time 7:30 to 8:30 (heroes that never reach it count as after 10:00), and at least 75% of
//     heroes reach it by 10:00;
//   - last hits a hero by 10:00 in the tier's band (Easy 10 to 15, Normal 18 to 24, Hard 26 to 34);
//   - info: the mean kill gap at 10:00 (R3: 3.75; the comeback goal is at most 3.0) and the build lines used.
// node qa/hollow-crown/economy.mjs <matches> tiers <seed> [...]: the run above at Easy, Normal and Hard.
// node qa/hollow-crown/economy.mjs <matches> player <seed> [...]: Normal bots; one hero of team 0 (the "player")
//   buys only what the shop shows: when the shop button would glow (ui/shop.js shopGlow) it buys the next pick at
//   the fountain, while dead, or at a waystone (it stops by an allied outer tower and channels, as the shop's
//   WAYSTONE button does). After 20 s of glow with no shop at hand it recalls home to buy, and a full bag swaps its
//   cheapest item for the pick (bots/shop.js swapCheapest). Check: the median player ends with at most 1500 gold unspent.
// node qa/hollow-crown/economy.mjs tower: each hero at level 1 walks into an enemy Watch's range alone at 0:01.
//   Checks: one shot is at most 15% of the hero's HP, and the hero lives at least 4 s.
// Exit code 1 if a check fails.
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const R = new URL('../../public/hollow-crown/', import.meta.url);
const TPS = 30, LIMIT = 600 * TPS + 30, GLOW_RECALL = 20;
const BANDS = { easy: [10, 15], normal: [18, 24], hard: [26, 34] };

async function load() {
  const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
  const { disjointPicks } = await import(new URL('game/bots/picks.js', R));
  const C0 = await import(new URL('game/content/index.js', R));
  // ECON='{"xp":{"perSecond":3}}': tuning runs merge this into ECONOMY (one level deep) and rebuild the XP table.
  let C = C0;
  if (process.env.ECON) {
    const o = JSON.parse(process.env.ECON), E = { ...C0.ECONOMY };
    for (const k in o) E[k] = o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? { ...C0.ECONOMY[k], ...o[k] } : o[k];
    const next = (l) => (l >= E.levelCap ? Infinity : E.xpToNext.base + E.xpToNext.perLevel * (l - 1));
    const XP_TOTAL = Array.from({ length: E.levelCap }, (_, k) => { let t = 0; for (let l = 1; l <= k; l++) t += next(l); return t; });
    C = { ...C0, ECONOMY: E, XP_TOTAL };
  }
  const { createRng } = await import(new URL('engine/core/index.js', R));
  const shopUi = await import(new URL('game/ui/shop.js', R)).catch(() => null);
  const botShop = await import(new URL('game/bots/shop.js', R)).catch(() => null);
  const level = () => JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
  return { createHeadlessMatch, disjointPicks, C, createRng, shopUi, botShop, level };
}

async function playMatch({ seed, difficulty, size, objectives, player }) {
  const L = await load();
  const { C } = L;
  const pickRng = L.createRng(seed * 7 + 3).stream('picks');
  const picks = L.disjointPicks({ size, rng: () => pickRng.float() });
  const m = L.createHeadlessMatch({ level: L.level(), seed, difficulty, size, picks, content: C, botOpts: objectives ? { objectives: true } : {} });
  const { ctx, rules } = m;
  const w = ctx.world, f = w.f;
  const lvl12 = new Map();
  ctx.events.on('levelUp', (e) => { if (e.level === 12 && !lvl12.has(e.unit)) lvl12.set(e.unit, rules.time()); });
  const kills = [0, 0];
  const bought = new Map(m.heroes.map((h) => [h.id, new Set()]));
  ctx.events.on('itemBought', (e) => { if (bought.has(e.unit)) bought.get(e.unit).add(e.item); });
  ctx.events.on('heroKilled', (e) => { kills[1 - e.team]++; });
  let lh10 = null, kills10 = null;
  // the scripted player: team 0's first hero; its bot moves and fights, the script shops
  const me = player ? m.heroes.find((h) => h.team === 0) : null;
  let myBot = null, holdUntil = -1, wayTries = 0, wayOpened = 0, playerBuys = 0, glowSince = -1, recalls = 0;
  if (me) {
    for (const b of m.bots) for (const x of b.bots || []) if (x.id === me.id) myBot = x;
    if (myBot) myBot.shop.step = 1e9; // the bot never shops for the player
    ctx.events.on('waystoneOpen', (e) => { if (e.unit === me.id) wayOpened++; });
  }
  const { queueCommand, stepSim } = await import(new URL('engine/sim/index.js', R));
  function playerShop() {
    const info = rules.heroInfo(me.id);
    if (!info) return;
    const vm = { player: { hero: me.heroId, gold: info.gold, items: info.items, build: info.build, buildCore: info.buildCore },
      enemies: m.heroes.filter((h) => h.team !== me.team).map((h) => ({ hero: h.heroId })), shop: { near: info.nearShop } };
    if (!L.shopUi.shopGlow(vm)) { glowSince = -1; return; }
    const pick = L.shopUi.nextPick(vm);
    if (info.nearShop) {
      let r = rules.onBuy(me.id, pick);
      if (!r.ok && r.reason === 'full') {
        const k = info.items.findIndex((x) => x && C.ITEMS[x.id].kind === 'consumable');
        if (k >= 0 && rules.onSell(me.id, k).ok) r = rules.onBuy(me.id, pick);
        // a full bag of finished items: swap the cheapest for the pick, as bots do past their core (bots/shop.js)
        else if (L.botShop && L.botShop.swapCheapest(rules, C, me.id, info, pick)) r = rules.onBuy(me.id, pick);
      }
      if (r.ok) playerBuys++;
      return;
    }
    if (info.waystone === 'ready' && holdUntil < ctx.tick) {
      const r = rules.waystone(me.id);
      if (r.ok) { wayTries++; holdUntil = ctx.tick + Math.ceil(C.ECONOMY.waystone.seconds * TPS) + 2; }
      return;
    }
    // P5B fix: a player who heeds the glow goes home to buy: after the button has glowed for glowRecall s away
    // from a shop, with no waystone at hand and over half health, it recalls (the bot's orders wait meanwhile)
    if (glowSince < 0) glowSince = ctx.tick;
    const i = w.idx(me.id);
    if (holdUntil < ctx.tick && ctx.tick - glowSince >= GLOW_RECALL * TPS && f.hp[i] > f.hpMax[i] * 0.5) {
      queueCommand(ctx, { unit: me.id, type: 'recall' });
      recalls++; glowSince = ctx.tick; holdUntil = ctx.tick + Math.ceil(C.ECONOMY.recall.seconds * TPS) + 2;
    }
  }
  while (rules.winner() < 0 && m.ticks < LIMIT) {
    if (me) {
      // m.step with the player's bot orders held while it channels a waystone
      for (const b of m.bots) {
        const cmds = b.think(ctx.tick);
        for (let c = 0; c < cmds.length; c++) if (!(cmds[c].unit === me.id && ctx.tick < holdUntil)) queueCommand(ctx, cmds[c]);
      }
      if (ctx.tick < holdUntil && w.alive(me.id)) queueCommand(ctx, { unit: me.id, type: 'stop' });
      m.ticks++;
      stepSim(ctx);
      rules.step();
      if (m.ticks % 15 === 0) playerShop();
    } else m.step();
    if (m.ticks === 600 * TPS) { lh10 = rules.state().heroes.map((h) => h.lastHits); kills10 = kills.slice(); }
  }
  const st = rules.state();
  if (!lh10) { lh10 = st.heroes.map((h) => h.lastHits); kills10 = kills.slice(); }
  const heroes = st.heroes.map((h, k) => {
    const core = (h.build || []).slice(0, h.buildCore || 5);
    const held = bought.get(h.id) || new Set(); // bought at some time (boots turn into an upgrade, seeds are planted)
    return {
      hero: h.hero, team: h.team, id: h.id, gold: h.gold, earned: h.earned, lastHits: lh10[k], level: h.level,
      lvl12: lvl12.has(h.id) ? lvl12.get(h.id) : null, coreDone: core.filter((x) => held.has(x)).length, line: h.buildLine,
      player: !!(me && me.id === h.id),
    };
  });
  return {
    seed, difficulty, length: rules.time(), winner: rules.winner(), reason: st.endReason, kills, kills10, heroes,
    player: me ? { buys: playerBuys, wayTries, wayOpened, recalls } : null,
  };
}

async function towerRun() {
  const L = await load();
  const { C } = L;
  const out = [];
  for (const hero of C.HERO_IDS || Object.keys(C.HEROES)) {
    const other = (C.HERO_IDS || Object.keys(C.HEROES)).find((h) => h !== hero);
    const m = L.createHeadlessMatch({ level: L.level(), seed: 1, difficulty: 'normal', size: 1, picks: [[hero], [other]], content: C });
    const { ctx, rules } = m;
    const w = ctx.world, f = w.f;
    const me = m.heroes.find((h) => h.team === 0).id, foe = m.heroes.find((h) => h.team === 1).id;
    for (const b of m.bots) b.think = () => [];
    // park the enemy hero at its fountain; walk ours into the nearest enemy Watch's range
    const tw = rules.structures.find((s) => s.team === 1 && s.type === 'watch');
    const i = w.idx(me);
    const dx = f.x[i] - tw.x, dz = f.z[i] - tw.z, d = Math.hypot(dx, dz);
    const sx = tw.x + dx / d * 10, sz = tw.z + dz / d * 10;
    f.x[i] = f.px[i] = sx; f.z[i] = f.pz[i] = sz; f.dirty[i] = 1;
    const { queueCommand } = await import(new URL('engine/sim/index.js', R));
    const shots = [];
    let enter = -1, died = -1;
    ctx.events.on('damaged', (e) => { if (e.target === me && e.source === tw.id) shots.push(e.amount); });
    ctx.events.on('heroKilled', (e) => { if (e.unit === me || e.hero === me || e.victim === me) died = ctx.tick; });
    queueCommand(ctx, { unit: me, type: 'move', x: tw.x + dx / d * 3, z: tw.z + dz / d * 3 });
    const hpMax = f.hpMax[i];
    for (let k = 0; k < 20 * TPS && died < 0; k++) {
      m.step();
      if (enter < 0 && Math.hypot(f.x[i] - tw.x, f.z[i] - tw.z) <= C.STRUCTURES.watch.kind.stats.range + C.STRUCTURES.watch.kind.radius + f.radius[i]) enter = ctx.tick;
      if (f.dead[i] && died < 0) died = ctx.tick;
      if (k % 30 === 0) queueCommand(ctx, { unit: me, type: 'move', x: tw.x + dx / d * 3, z: tw.z + dz / d * 3 });
    }
    out.push({ hero, hpMax, first: shots[0] || 0, maxShot: Math.max(0, ...shots), lived: died >= 0 && enter >= 0 ? (died - enter) / TPS : null, shots: shots.length });
    void foe;
  }
  return out;
}

const mmss = (s) => (s == null ? '-' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const median = (a) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); const k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2; };
let failed = 0;
function gate(name, ok, detail) { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); }

function report(res, difficulty, opts) {
  const hs = res.flatMap((r) => r.heroes);
  const bots = hs.filter((h) => !h.player);
  const gold = bots.map((h) => h.gold);
  gate(`${difficulty}: the median bot hero ends with at most 1500 gold unspent`, median(gold) <= 1500,
    `median ${median(gold).toFixed(0)}, mean ${mean(gold).toFixed(0)}, max ${Math.max(...gold).toFixed(0)} (earned median ${median(bots.map((h) => h.earned)).toFixed(0)})`);
  const core = bots.map((h) => h.coreDone);
  if (difficulty !== 'easy') {
    gate(`${difficulty}: bots finish at least 4 of 5 core items`, mean(core) >= 4 && median(core) >= 4,
      `mean ${mean(core).toFixed(2)}, median ${median(core)}; all 5: ${core.filter((x) => x >= 5).length} of ${core.length}`);
    const t12 = bots.map((h) => (h.lvl12 == null ? 9999 : h.lvl12));
    const by10 = bots.filter((h) => h.lvl12 != null && h.lvl12 <= 600).length;
    gate(`${difficulty}: level 12 median 7:30 to 8:30, at least 75% by 10:00`, median(t12) >= 450 && median(t12) <= 510 && by10 >= 0.75 * bots.length,
      `median ${median(t12) > 9000 ? 'never' : mmss(median(t12))} (quartiles ${[0.25, 0.75].map((q) => { const b = t12.slice().sort((x, y) => x - y)[Math.floor(q * t12.length)]; return b > 9000 ? 'never' : mmss(b); }).join(', ')}); by 10:00 ${by10} of ${bots.length} (${(100 * by10 / bots.length).toFixed(0)}%); mean final level ${mean(bots.map((h) => h.level)).toFixed(2)}`);
  } else console.log(`info easy: core items mean ${mean(core).toFixed(2)}; level 12 by 10:00 ${bots.filter((h) => h.lvl12 != null).length} of ${bots.length}`);
  const lh = bots.map((h) => h.lastHits), [lo, hi] = BANDS[difficulty] || [0, 1e9];
  gate(`${difficulty}: last hits a hero by 10:00 in ${lo} to ${hi}`, mean(lh) >= lo && mean(lh) <= hi, `mean ${mean(lh).toFixed(1)}, median ${median(lh)}`);
  const gap = res.map((r) => Math.abs(r.kills10[0] - r.kills10[1]));
  const lines = {};
  for (const h of bots) lines[h.line] = (lines[h.line] || 0) + 1;
  console.log(`info ${difficulty}: kill gap at 10:00 ${mean(gap).toFixed(2)} (R3 3.75; goal at most 3.0); kills a match ${mean(res.map((r) => r.kills[0] + r.kills[1])).toFixed(1)}; ` +
    `length ${mmss(mean(res.map((r) => r.length)))}; time-limit ends ${res.filter((r) => r.reason === 'time' || r.reason === 'draw').length}; lines ${JSON.stringify(lines)}`);
  if (opts.player) {
    const p = hs.filter((h) => h.player);
    const g = p.map((h) => h.gold);
    gate('scripted player: the median player ends with at most 1500 gold unspent', median(g) <= 1500,
      `median ${median(g).toFixed(0)}, max ${Math.max(...g).toFixed(0)}; core items ${mean(p.map((h) => h.coreDone)).toFixed(2)}; buys ${mean(res.map((r) => r.player.buys)).toFixed(1)}, ` +
      `waystones opened ${mean(res.map((r) => r.player.wayOpened)).toFixed(1)}, glow recalls ${mean(res.map((r) => r.player.recalls)).toFixed(1)} a match`);
  }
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
      wk.once('exit', () => { running--; if (!QUIET && results[k]) line(results[k]); launch(); });
    };
    for (let k = 0; k < jobs; k++) launch();
  });
}
const QUIET = process.argv.includes('--quiet');
function line(r) {
  const hs = r.heroes.map((h) => `${h.hero}${h.player ? '*' : ''} lh${h.lastHits} g${h.gold.toFixed(0)} L${h.level}${h.lvl12 != null ? '@' + mmss(h.lvl12) : ''} c${h.coreDone}${h.line ? h.line[0] : ''}`).join(' ');
  console.log(`  seed ${r.seed} [${r.difficulty}] ${r.reason} ${mmss(r.length)} kills ${r.kills.join('-')}: ${hs}`);
}

if (!isMainThread) {
  parentPort.postMessage(await playMatch(workerData));
} else {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const flag = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const jobs = Math.max(1, +flag('--jobs', Math.min(4, os.cpus().length)));
  const size = +flag('--size', 3);
  const objectives = process.argv.includes('--objectives');
  if (args[0] === 'tower') {
    const out = await towerRun();
    for (const o of out) console.log(`  ${o.hero}: HP ${o.hpMax.toFixed(0)}, first shot ${o.first.toFixed(0)} (${(100 * o.first / o.hpMax).toFixed(1)}%), biggest ${o.maxShot.toFixed(0)}, shots ${o.shots}, lived ${o.lived == null ? '20+ s' : o.lived.toFixed(1) + ' s'} in range`);
    gate('a Watch shot on a level-1 hero is at most 15% of its HP', out.every((o) => o.first <= 0.15 * o.hpMax), `worst ${Math.max(...out.map((o) => 100 * o.first / o.hpMax)).toFixed(1)}%`);
    gate('a level-1 hero in a Watch\'s range lives at least 4 s', out.every((o) => o.lived == null || o.lived >= 4), `shortest ${Math.min(...out.map((o) => (o.lived == null ? 99 : o.lived))).toFixed(1)} s`);
  } else {
    const n = +(args[0] || 10), mode = args[1] || 'normal', seed = +(args[2] || 1);
    const player = mode === 'player';
    const tiers = mode === 'tiers' ? ['easy', 'normal', 'hard'] : [player ? 'normal' : mode];
    console.log(`${n} matches a tier, ${tiers.join('/')}, ${size}v${size}, seeds ${seed}..${seed + n - 1}${objectives ? ', objective layer on' : ''}${player ? ', scripted player' : ''}`);
    for (const d of tiers) {
      const specs = Array.from({ length: n }, (_, k) => ({ seed: seed + k, difficulty: d, size, objectives, player }));
      const res = await runAll(jobs, specs);
      report(res, d, { player });
    }
  }
  process.exit(failed ? 1 : 0);
}
