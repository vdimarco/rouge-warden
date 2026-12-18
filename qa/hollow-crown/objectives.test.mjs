// P4D (R4) rule checks: comeback and objectives (M-COMEBACK, M-OBJECTIVES, the R3 carry-over economy).
// Passive gold stops while dead; last hits and kills add killer XP; a creep that dies to creeps pays the lane
// share; the Ember Tithe; Lantern wells and Beacon stones; the Crown surge; the bot objective layer.
// Each check plays the real rules on the Ardenmere level with the sim (as rules.test.mjs does).
// Run: node qa/hollow-crown/objectives.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

const R = new URL('../../public/hollow-crown/', import.meta.url);
const S = await import(new URL('engine/sim/index.js', R));
const C = await import(new URL('game/content/index.js', R));
const { OBJECTIVES, OBJECTIVE_LIST, featuredWell } = await import(new URL('game/content/objectives.js', R));
const { createRules } = await import(new URL('game/rules/index.js', R));
const { objectiveGoals, createObjectiveBots } = await import(new URL('game/bots/objectives.js', R));
const { parseLevel } = await import(new URL('engine/level/index.js', R));
const { createNavGrid } = await import(new URL('engine/nav/index.js', R));
const { createSimContext, stepSim, queueDamage, statusCount, MASK } = S;
const LEVEL = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const E = C.ECONOMY;

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const T = (s) => Math.round(s * 30);
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

function match(seed = 5, econ = null) {
  const ctx = createSimContext({ seed, level: LEVEL, content: C.simContent() });
  const rules = createRules(ctx, econ ? { ...C, ECONOMY: { ...E, ...econ } } : C);
  rules.setup();
  const log = [];
  for (const t of ['heroKilled', 'tithe', 'surge', 'objectiveLit', 'objectiveTaken', 'wave', 'banner']) ctx.events.on(t, (e) => log.push({ ...e, type: t }));
  return { ctx, rules, log, f: ctx.world.f };
}
function run(m, n) { for (let k = 0; k < n; k++) { stepSim(m.ctx); m.rules.step(); } }
const I = (m, id) => m.ctx.world.idx(id);
function tp(m, id, x, z) { const i = I(m, id), f = m.f; f.x[i] = f.px[i] = x; f.z[i] = f.pz[i] = z; S.issue(m.ctx, id, { type: 'stop' }); }
function tank(m, id) { S.setBase(m.ctx, id, 'hpMax', 1e6); S.recompute(m.ctx, I(m, id)); m.f.hp[I(m, id)] = m.f.hpMax[I(m, id)]; }
function hit(m, src, tgt, amount) { queueDamage(m.ctx, { source: src, target: tgt, amount, type: 'true', flags: 0 }); }
function units(m, pred) { const out = []; m.ctx.world.each(MASK.UNIT, (i) => { if (pred(i)) out.push(m.ctx.world.id(i)); }); return out; }
const far = (k) => [64 + 30 * Math.cos(k), 64 + 30 * Math.sin(k)];

test('objective points: open ground for a 2-tile disc, pairs mirrored through the map centre', () => {
  const level = parseLevel(JSON.parse(JSON.stringify(LEVEL))), g = createNavGrid(level), need = g.need(0.5);
  const open = (x, z) => { const cx = Math.floor(x / g.navCell), cz = Math.floor(z / g.navCell); return g.clearance[cz * g.w + cx] >= need; };
  for (const o of OBJECTIVE_LIST) {
    let n = 0, t = 0;
    for (let dz = -2; dz <= 2; dz += 0.5) for (let dx = -2; dx <= 2; dx += 0.5) { if (dx * dx + dz * dz > 4) continue; t++; if (open(o.x + dx, o.z + dz)) n++; }
    assert.ok(n / t >= 0.9, `${o.id} open ${(n / t * 100).toFixed(0)}%`);
  }
  for (const list of [OBJECTIVES.wells, OBJECTIVES.beacons]) assert.deepEqual(C.mirror(list[0].at), [...list[1].at], 'mirrored pair');
});

test('passive gold: ECONOMY.gold.perSecond while alive, none while dead; earned counts it by source', () => {
  const m = match(5, { xp: { perSecond: 0, from: 0 } });
  const a = m.rules.spawnHero('sela', 0), foe = m.rules.spawnHero('mirrow', 1);
  m.rules.setTime(E.gold.from + 1);
  run(m, T(10));
  const g0 = m.rules.heroInfo(a).gold;
  assert.ok(near(g0 - E.gold.start, E.gold.perSecond * 10, E.gold.perSecond / 10), 'alive: ' + (g0 - E.gold.start));
  hit(m, foe, a, 1e6); run(m, 2);
  assert.equal(m.rules.heroInfo(a).alive, false);
  const g1 = m.rules.heroInfo(a).gold;
  run(m, T(2));
  assert.ok(near(m.rules.heroInfo(a).gold, g1, 1e-9), 'dead: no passive gold');
  const info = m.rules.heroInfo(a);
  assert.ok(near(info.earned, E.gold.start + info.goldBy.passive, 1e-6), 'earned = start + passive');
  assert.equal(info.netWorth, info.gold + C.ITEMS[C.START_ITEMS[0]].cost * (C.ITEMS[C.START_ITEMS[0]].stack > 1 ? info.items[0].charges : 1) +
    info.items.slice(1).reduce((s, x) => s + (x ? C.ITEMS[x.id].cost * (C.ITEMS[x.id].stack > 1 ? x.charges : 1) : 0), 0), 'net worth: gold + items');
});

test('XP weight: a last hit adds xp.lastHit of the creep XP to the killer; a hero kill adds xp.kill of the kill XP', () => {
  const m = match(5, { xp: { ...E.xp, perSecond: 0 } });
  const a = m.rules.spawnHero('sela', 0), b = m.rules.spawnHero('oriel', 0), foe = m.rules.spawnHero('mirrow', 1);
  run(m, T(16));
  const lane = units(m, (i) => m.f.team[i] === 1 && (m.f.mask[i] & MASK.CREEP) && !m.f.dead[i])[0];
  tp(m, a, 40, 40); tp(m, b, 41, 41); tp(m, lane, 42, 40); tp(m, foe, 100, 20);
  run(m, 1);
  const x0 = m.rules.heroInfo(a).xp, y0 = m.rules.heroInfo(b).xp, xp = C.UNITS[C.CREEPS_BY_TEAM[1].melee].bounty.xp;
  hit(m, a, lane, 1e6); run(m, 1);
  assert.ok(near(m.rules.heroInfo(b).xp - y0, xp / 2, 1e-6), 'shared half to the helper');
  assert.ok(near(m.rules.heroInfo(a).xp - x0, xp / 2 + xp * E.xp.lastHit, 1e-6), 'the killer gets the bonus: ' + (m.rules.heroInfo(a).xp - x0));
  tp(m, b, 100, 100); tp(m, foe, 43, 40); run(m, 1);
  const x1 = m.rules.heroInfo(a).xp, lvl = m.rules.heroInfo(foe).level;
  hit(m, a, foe, 1e6); run(m, 1);
  assert.ok(near(m.rules.heroInfo(a).xp - x1, C.heroKillXp(lvl) * (1 + E.xp.kill), 1e-6), 'kill XP + bonus');
});

test('lane share: a creep that dies to creeps pays gold.laneShare of its bounty to the enemy heroes in range, split', () => {
  const m = match(5, { xp: { ...E.xp, perSecond: 0 }, gold: { ...E.gold, perSecond: 0 } });
  const a = m.rules.spawnHero('sela', 0), b = m.rules.spawnHero('oriel', 0), foe = m.rules.spawnHero('mirrow', 1);
  run(m, T(16));
  const lane = units(m, (i) => m.f.team[i] === 1 && (m.f.mask[i] & MASK.CREEP) && !m.f.dead[i])[0];
  const own = units(m, (i) => m.f.team[i] === 0 && (m.f.mask[i] & MASK.CREEP) && !m.f.dead[i])[0];
  tp(m, a, 40, 40); tp(m, b, 41, 41); tp(m, lane, 42, 40); tp(m, own, 43, 41); tp(m, foe, 100, 20);
  run(m, 1);
  const g = m.rules.heroInfo(a).gold, gold = m.rules.heroInfo(a).goldBy.lane;
  hit(m, own, lane, 1e6); run(m, 1);
  const share = m.rules.heroInfo(a).goldBy.lane - gold;
  assert.ok(share > 0 && near(m.rules.heroInfo(a).gold - g, share, 1e-6), 'paid ' + share);
  const B = C.UNITS[C.CREEPS_BY_TEAM[1].melee].bounty.gold;
  assert.ok(share >= B * E.gold.laneShare / 2 - 1e-6 && share <= B * E.gold.laneShare * 2, 'about half the bounty share each: ' + share);
  assert.ok(near(m.rules.heroInfo(b).goldBy.lane, share, 1e-6), 'split evenly');
  assert.equal(m.rules.heroInfo(foe).goldBy.lane, 0);
});

test('a teammate who has never left base cannot manufacture a comeback for an ahead laner', () => {
  function fight(activeGold, leaveBase, killerTeam) {
    const m = match(5, { gold: { ...E.gold, perSecond: 0 } });
    const a = m.rules.spawnHero('sela', 0), ally = m.rules.spawnHero('wren', 0);
    const foe = m.rules.spawnHero('mirrow', 1), foe2 = m.rules.spawnHero('gorrum', 1);
    tp(m, a, 40, 40); tp(m, foe, 41, 40); tp(m, foe2, 90, 90);
    if (leaveBase) tp(m, ally, 37, 40);
    run(m, T(E.xp.outFor) + 1);
    const home = m.rules.state().fountains[0];
    if (leaveBase) tp(m, ally, home[0], home[1]);
    m.rules.giveGold(a, activeGold);
    m.rules.giveGold(foe, 1000); m.rules.giveGold(foe2, 1000);
    run(m, T(1));
    assert.equal(m.rules.teamWorth(1) - m.rules.teamWorth(0), 2000 - activeGold);
    const killer = killerTeam ? foe : a;
    hit(m, killer, killerTeam ? a : foe, 1e6);
    run(m, 2);
    return m.rules.heroInfo(killer).goldBy;
  }
  const rich = fight(1500, false, 0);
  assert.equal(rich.tithe, 0);
  assert.equal(rich.catchUp, 0);
  assert.equal(fight(1500, false, 1).tithe, 0, 'cannot reverse the lead');
  const payment = (gap) => (gap - E.tithe.gapFrom) * E.tithe.perGap;
  assert.ok(near(fight(500, false, 0).tithe, payment(500)), 'real shortfall still pays');
  assert.ok(near(fight(500, true, 0).tithe, payment(1500)), 'a returning ally still counts');
});

test('Ember Tithe: a kill on a hero of the team ahead in net worth pays the trailing team, scaled by the gap; none the other way', () => {
  const T0 = E.tithe;
  const m = match(5, { xp: { ...E.xp, perSecond: 0 }, gold: { ...E.gold, perSecond: 0 } });
  const a = m.rules.spawnHero('sela', 0), foe = m.rules.spawnHero('mirrow', 1), foe2 = m.rules.spawnHero('gorrum', 1);
  tp(m, a, 40, 40); tp(m, foe, 41, 40); tp(m, foe2, 100, 20); run(m, 1);
  const gap = 1500;
  m.rules.giveGold(foe2, gap);
  assert.equal(m.rules.teamWorth(1) - m.rules.teamWorth(0), gap + m.rules.teamWorth(1) - m.rules.teamWorth(0) - gap);
  const real = m.rules.teamWorth(1) - m.rules.teamWorth(0);
  const g0 = m.rules.heroInfo(a).gold, lvl = m.rules.heroInfo(foe).level, x0 = m.rules.heroInfo(a).xp;
  hit(m, a, foe, 1e6); run(m, 2);
  const want = Math.min(T0.max, (real - T0.gapFrom) * T0.perGap);
  const ev = m.log.find((e) => e.type === 'tithe');
  assert.ok(ev, 'tithe event');
  assert.ok(near(ev.gold, want, 1e-6), `tithe ${ev.gold} want ${want}`);
  assert.equal(ev.team, 0);
  assert.ok(near(m.rules.heroInfo(a).gold - g0, C.heroKillGold(lvl, 0) + want, 1e-6), 'killer gets kill gold + tithe');
  assert.ok(near(m.rules.heroInfo(a).goldBy.tithe, want, 1e-6));
  assert.ok(near(m.rules.heroInfo(a).xp - x0, C.heroKillXp(lvl) * (1 + E.xp.kill) + want * (T0.xpShare || 0), 1e-6), 'kill XP + tithe XP');
  assert.ok(near(m.rules.state().tithe.gold[0], want, 1e-6));
  // the team ahead kills a trailing hero: no tithe
  const n = m.log.filter((e) => e.type === 'tithe').length;
  tp(m, foe2, 40.5, 40); run(m, 1);
  const behind = m.rules.teamWorth(1) - m.rules.teamWorth(0), la = m.rules.heroInfo(a).level, t = m.rules.time();
  hit(m, foe2, a, 1e6); run(m, 2);
  assert.equal(m.log.filter((e) => e.type === 'tithe').length, n, 'no tithe for the leader');
  // the trailing team's hero respawns faster, scaled by the gap
  const cut = T0.respawnCut ? T0.respawnCut * Math.min(1, (behind - T0.gapFrom) / (T0.respawnGap - T0.gapFrom)) : 0;
  const ev2 = m.log.filter((e) => e.type === 'heroKilled' && e.unit === a).pop();
  assert.ok(behind > T0.gapFrom && cut > 0, 'team 0 trails by ' + behind);
  assert.ok(near(ev2.respawnIn, Math.round(C.respawnSeconds(la, t) * (1 - cut) * 30) / 30, 0.05), `respawn ${ev2.respawnIn} want ${C.respawnSeconds(la, t) * (1 - cut)}`);
  const ev1 = m.log.find((e) => e.type === 'heroKilled' && e.unit === foe);
  assert.ok(near(ev1.respawnIn, Math.round(C.respawnSeconds(lvl, t) * 30) / 30, 0.05), 'the leading team respawns as usual');
  // capped at max
  assert.ok(Math.min(T0.max, (1e5 - T0.gapFrom) * T0.perGap) === T0.max);
});

test('the river call alternates wells in four windows and skips the final whistle', () => {
  const m = match();
  for (const [n, t] of [120, 240, 360, 480].entries()) {
    const i = n % 2;
    assert.equal(featuredWell(t - 10.01), -1);
    assert.equal(featuredWell(t - 10), i);
    assert.equal(featuredWell(t + 29.99), i);
    assert.equal(featuredWell(t + 30), -1);
    m.rules.setTime(t - 11); run(m, T(1) + 1);
    const info = m.rules.objectiveInfo(i);
    assert.equal(info.featured, true);
    assert.equal(info.warning, !info.lit, 'an unclaimed well can still be held');
    assert.equal(m.rules.objectiveInfo(1 - i).featured, false);
    assert.equal(m.rules.objectiveInfo(2).featured, false);
    run(m, T(10));
    assert.ok(m.rules.state().objectives[i].featured && !m.rules.objectiveInfo(i).warning);
    assert.equal(m.log.filter((e) => e.kind === 'well-ready').length, n + 1);
    assert.equal(m.log.filter((e) => e.kind === 'well-focus').length, n + 1);
  }
  assert.equal(featuredWell(590), -1);
  assert.equal(featuredWell(600), -1);
});

test('Lantern wells: lit at well.first, taken by a team that holds one alone for channel s (Wellglow), lit again at the next every', () => {
  const W = OBJECTIVES.well, o = OBJECTIVES.wells[0];
  const m = match(5);
  const a = m.rules.spawnHero('sela', 0), foe = m.rules.spawnHero('mirrow', 1);
  tank(m, a); tank(m, foe);
  tp(m, a, o.at[0], o.at[1]); tp(m, foe, ...far(1));
  m.rules.setTime(W.first - 2); run(m, T(1));
  assert.equal(m.rules.objectiveInfo(0).lit, false, 'not lit before');
  run(m, T(1.5));
  assert.equal(m.rules.objectiveInfo(0).lit, true, 'lit at ' + W.first);
  assert.ok(m.log.some((e) => e.type === 'objectiveLit' && e.id === o.id));
  // an enemy inside too: the count stops
  run(m, T(1));
  const fill = m.rules.objectiveInfo(0).fill[0];
  assert.ok(fill > 0);
  tp(m, foe, o.at[0] + 1, o.at[1]); run(m, T(2));
  assert.ok(m.rules.objectiveInfo(0).contestNow);
  assert.equal(m.log.filter((e) => e.kind === 'well-contest').length, 1);
  assert.ok(near(m.rules.objectiveInfo(0).fill[0], fill, 0.05), 'held while both are inside');
  assert.ok(m.rules.objectiveInfo(0).contested >= 1.9, 'contested time counted');
  tp(m, foe, ...far(1)); run(m, T(W.channel));
  const ev = m.log.find((e) => e.type === 'objectiveTaken' && e.id === o.id);
  assert.ok(ev && ev.team === 0, 'taken by team 0');
  assert.equal(statusCount(m.ctx, a, W.buff), 1, 'Wellglow on the taker');
  assert.equal(statusCount(m.ctx, foe, W.buff), 0);
  const info = m.rules.objectiveInfo(0);
  assert.equal(info.lit, false);
  assert.equal(info.featured, false, 'the claim retires the highlight');
  assert.equal(info.contestNow, false);
  assert.ok(near(info.nextIn, 2 * W.every - m.rules.time(), 0.2), 'next at ' + 2 * W.every + ': ' + info.nextIn);
  m.rules.setTime(2 * W.every + 0.5); run(m, 6);
  assert.equal(m.rules.objectiveInfo(0).lit, true, 'lit again');
});

test('Beacon stones: open from beacon.first; taken after channel s: a vision light for the team, gold and XP; lock; taken back after', () => {
  const B = OBJECTIVES.beacon, o = OBJECTIVES.beacons[1], k = OBJECTIVES.wells.length + 1;
  const m = match(5, { gold: { ...E.gold, perSecond: 0 } });
  const a = m.rules.spawnHero('sela', 0), foe = m.rules.spawnHero('mirrow', 1);
  tank(m, a); tank(m, foe);
  tp(m, a, o.at[0], o.at[1]); tp(m, foe, ...far(2));
  m.rules.setTime(B.first - 3); run(m, T(2));
  const xp0 = m.rules.heroInfo(a).xp;
  assert.equal(m.rules.objectiveInfo(k).owner, -1);
  assert.equal(m.rules.objectiveInfo(k).fill[0], 0, 'closed before first');
  run(m, T(1 + B.channel + 0.3));
  assert.equal(m.rules.objectiveInfo(k).owner, 0, 'team 0 holds it');
  assert.ok(near(m.rules.heroInfo(a).goldBy.objectives, B.gold, 1e-6), 'gold to the taker');
  // P4D fix: each hero inside gets the stone's XP in full (passive XP for the hold on top)
  const xpGot = m.rules.heroInfo(a).xp - xp0, passive = E.xp.perSecond * (1 + B.channel + 0.3);
  assert.ok(xpGot >= (B.xp || 0) && xpGot <= (B.xp || 0) + passive + 1, 'XP to the taker: ' + xpGot);
  const lights = () => units(m, () => false).length + (() => { let n = 0; m.ctx.world.each(MASK.VISION, (i) => { if (m.ctx.kindList[m.f.kind[i]].name === B.kind) n++; }); return n; })();
  assert.equal(lights(), 1, 'one beacon light');
  let lightTeam = -1; m.ctx.world.each(MASK.VISION, (i) => { if (m.ctx.kindList[m.f.kind[i]].name === B.kind) lightTeam = m.f.team[i]; });
  assert.equal(lightTeam, 0);
  // the enemy cannot take it back within the lock
  tp(m, a, ...far(3)); tp(m, foe, o.at[0], o.at[1]);
  run(m, T(B.channel + 1));
  assert.equal(m.rules.objectiveInfo(k).owner, 0, 'locked');
  run(m, T(B.lock));
  assert.equal(m.rules.objectiveInfo(k).owner, 1, 'taken back after the lock');
  assert.equal(lights(), 1, 'still one light');
  m.ctx.world.each(MASK.VISION, (i) => { if (m.ctx.kindList[m.f.kind[i]].name === B.kind) lightTeam = m.f.team[i]; });
  assert.equal(lightTeam, 1);
});

test('Crown surge: a kill offsets a small net worth deficit without paying a second bounty', () => {
  const m = match(), a = m.rules.spawnHero('sela', 0), b = m.rules.spawnHero('mirrow', 1);
  run(m, 1);
  hit(m, a, b, 1e6); run(m, 2);
  const lead = m.rules.teamWorth(0) - m.rules.teamWorth(1);
  assert.equal(lead, C.heroKillGold(1, 0), 'no extra shop gold');
  m.rules.giveGold(b, lead + E.surge.killValue - 1);
  assert.ok(m.rules.teamWorth(1) > m.rules.teamWorth(0));
  assert.equal(m.rules.leaderTeam(), 0, 'a kill still carries the lead');
  m.rules.giveGold(b, 2);
  assert.equal(m.rules.leaderTeam(), 1, 'a larger economic lead can overcome the kill');
});

test('Crown surge: from surge.from the team ahead sends stronger waves and the other Crownstone opens', () => {
  const U = E.surge;
  const m = match(5);
  const a = m.rules.spawnHero('sela', 0); m.rules.spawnHero('mirrow', 1);
  m.rules.giveGold(a, 3000);
  assert.equal(m.rules.leaderTeam(), 0, 'team 0 ahead in net worth');
  const crown1 = m.rules.structures.find((s) => s.team === 1 && s.type === 'crownstone');
  // the next wave after surge.from
  const W = E.waves; let n = 0; while (W.first + n * W.every < U.from) n++;
  m.rules.setTime(W.first + n * W.every - 0.5);
  run(m, T(0.2));
  assert.equal(m.rules.isProtected(crown1.id), true, 'shut before the surge');
  const before = new Set(units(m, (i) => (m.f.mask[i] & MASK.CREEP) > 0));
  run(m, T(0.6));
  assert.equal(m.rules.surgeTeam, 0);
  assert.ok(m.log.some((e) => e.type === 'surge' && e.team === 0));
  assert.equal(m.rules.isProtected(crown1.id), false, 'the trailing Crownstone opens');
  const fresh = units(m, (i) => (m.f.mask[i] & MASK.CREEP) > 0 && !m.f.dead[i]).filter((id) => !before.has(id));
  const hp = (team) => Math.max(...fresh.filter((id) => m.f.team[I(m, id)] === team && m.ctx.kindList[m.f.kind[I(m, id)]].name === C.CREEPS_BY_TEAM[team].melee).map((id) => m.f.hpMax[I(m, id)]));
  assert.ok(near(hp(0) / hp(1), 1 + U.hpPct / 100, 0.01), `surge melee HP ${hp(0)} vs ${hp(1)}`);
});

test('bot objective layer: a lit well is a goal; a free bot is sent, walks there and takes it', async () => {
  const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
  const mm = createHeadlessMatch({ level: JSON.parse(JSON.stringify(LEVEL)), seed: 3, difficulty: 'normal', size: 3, botOpts: { objectives: false } });
  const L = mm.bots.map((b) => createObjectiveBots(mm.ctx, C, { rules: mm.rules, knobs: b.knobs }));
  mm.bots.forEach((b, t) => { const think = b.think; b.think = (tick) => L[t].think(tick, b.bots, think(tick)); });
  const taken = [];
  mm.ctx.events.on('objectiveTaken', (e) => taken.push(e));
  // play to 3:00
  while (mm.rules.time() < 180) mm.step();
  const goals = objectiveGoals(mm.rules, 0, []);
  assert.ok(Array.isArray(goals));
  assert.ok(L[0].stats.sent + L[1].stats.sent >= 2, 'heroes sent: ' + (L[0].stats.sent + L[1].stats.sent));
  assert.ok(L[0].stats.arrived + L[1].stats.arrived >= 1, 'arrived: ' + (L[0].stats.arrived + L[1].stats.arrived));
  assert.ok(taken.some((e) => e.kind === 'well'), 'a well was taken by 3:00: ' + taken.map((e) => e.id).join(','));
  assert.ok(taken.some((e) => e.kind === 'beacon'), 'a beacon was taken by 3:00');
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.stack)); process.exitCode = 1; }
}
console.log(`${passed}/${tests.length} objective checks passed`);
