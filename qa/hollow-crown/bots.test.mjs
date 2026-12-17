// Bot checks for Hollow Crown (package G4): the contract, the difficulty knobs, lane geometry, skill
// points, shopping in BUILDS order, the ability rules, and short headless matches (commands, skip,
// determinism, think time). Full matches are in qa/hollow-crown/bot.mjs.
// Run: node qa/hollow-crown/bots.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

const R = '../../public/hollow-crown/';
const B = await import(R + 'game/bots/index.js');
const { createHeadlessMatch } = await import(R + 'game/bots/headless.js');
const { createLaneMap } = await import(R + 'game/bots/map.js');
const { spendPoints, shopStep, missingParts, SKILLS } = await import(R + 'game/bots/shop.js');
const C = await import(R + 'game/content/index.js');
const LEVEL = JSON.parse(fs.readFileSync(new URL(R + 'game/content/map/ardenmere.json', import.meta.url), 'utf8'));

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('contract: DIFFICULTIES is an array and createBots a function', () => {
  assert.ok(Array.isArray(B.DIFFICULTIES));
  assert.deepEqual([...B.DIFFICULTIES], ['easy', 'normal', 'hard']);
  assert.equal(typeof B.createBots, 'function');
});

test('initiative: every tank, bruiser and assassin can lead its team into a fight', () => {
  for (const id of C.HERO_IDS) {
    const expected = ['tank', 'bruiser', 'assassin'].includes(C.HEROES[id].role);
    assert.equal(B.INITIATORS.includes(id), expected, id);
  }
});

test('knobs: harder bots react faster, last-hit and aim better, get more gold', () => {
  const [e, n, h] = B.DIFFICULTIES.map((d) => B.KNOBS[d]);
  assert.ok(e.react > n.react && n.react > h.react);
  assert.ok(e.think >= n.think && n.think >= h.think);
  assert.ok(e.lastHit < n.lastHit && n.lastHit < h.lastHit);
  assert.ok(e.aimSpread > n.aimSpread && n.aimSpread > h.aimSpread);
  assert.deepEqual([e.goldPct, n.goldPct, h.goldPct], [-20, 0, 0]); // ROADMAP D7: Hard gets no gold bonus
  assert.equal(e.gank, false); assert.equal(e.group, false);
  assert.equal(n.gank, true); assert.equal(h.group, true);
});

test('lane map: point at a distance projects back to it; progress runs from each base', () => {
  const L = createLaneMap(LEVEL.lanes);
  assert.equal(L.count, LEVEL.lanes.length);
  for (let k = 0; k < L.count; k++) {
    const len = L.lanes[k].length;
    for (const s of [0, len * 0.25, len * 0.5, len]) {
      const p = L.pointAt(k, s);
      const [s2, off] = L.project(k, p[0], p[1]);
      assert.ok(Math.abs(s2 - s) < 1e-6 && off < 1e-6, `lane ${k} at ${s}`);
      assert.ok(Math.abs(L.progress(k, 0, s) + L.progress(k, 1, s) - len) < 1e-9);
      assert.ok(Math.abs(L.fromProgress(k, 1, L.progress(k, 1, s)) - s) < 1e-9);
    }
  }
  const mid = LEVEL.lanes.findIndex((l) => l.points.length === 3);
  const p = L.pointAt(mid, L.lanes[mid].length / 2);
  assert.equal(L.nearestLane(p[0], p[1]), mid);
});

test('skill points: the ultimate first when it can rank, then one point in each basic', () => {
  const ranks = [0, 0, 0, 0];
  let level = 1;
  const rules = {
    learn(id, s) {
      const max = s === 3 ? [5, 9, 12].filter((l) => level >= l).length : Math.min(3, Math.floor((level + 1) / 2));
      if (ranks[s] >= max) return { ok: false };
      ranks[s]++; return { ok: true };
    },
  };
  const rank = (id, s) => ranks[s];
  const order = [];
  for (level = 1; level <= 6; level++) {
    const before = ranks.slice();
    assert.equal(spendPoints(rules, 1, 'mirrow', { points: 1 }, rank), 1);
    order.push(ranks.findIndex((r, s) => r !== before[s]));
  }
  assert.deepEqual(order.slice(0, 3), SKILLS.mirrow.first);
  assert.equal(order[4], 3, 'R at level 5');
  level = 6; // 5 basic ranks spent of the 9 that level 6 allows, and the 1 ultimate rank
  assert.equal(spendPoints(rules, 1, 'mirrow', { points: 9 }, rank), 4, 'spends what can rank');
  assert.equal(spendPoints(rules, 1, 'mirrow', { points: 2 }, rank), 0, 'stops when nothing can rank');
});

test('shop: buys parts then the whole item, in BUILDS order', () => {
  const hero = 'sela', build = C.BUILDS[hero];
  const first = C.ITEMS[build[0]];
  const bag = [null, null, null, null, null, null];
  const bought = [];
  const rules = {
    onBuy(id, item) {
      const it = C.ITEMS[item];
      let price = it.cost;
      for (const part of missingParts(C.ITEMS, item, bag).length < it.from.length ? it.from : []) {
        const k = bag.indexOf(part);
        if (k >= 0) { bag[k] = null; price -= C.ITEMS[part].cost; }
      }
      if (info.gold < price) return { ok: false, reason: 'gold' };
      const k = bag.indexOf(null);
      if (k < 0) return { ok: false, reason: 'full' };
      info.gold -= price; bag[k] = item; bought.push(item);
      return { ok: true };
    },
    onSell() { return { ok: false }; },
  };
  const info = { nearShop: true, gold: 0, items: bag.map(() => null) };
  const state = { step: 0 };
  const sync = () => { info.items = bag.map((x) => (x ? { id: x } : null)); };
  // too poor: nothing
  sync();
  assert.equal(shopStep(rules, C, hero, 1, info, state), null);
  // a part's worth of gold: the first missing part
  if (first.from.length) {
    info.gold = C.ITEMS[first.from[0]].cost; sync();
    assert.equal(shopStep(rules, C, hero, 1, info, state), first.from[0]);
    assert.equal(state.step, 0);
  }
  // enough for the rest: the whole item, and the step moves on
  info.gold = 99999; sync();
  assert.equal(shopStep(rules, C, hero, 1, info, state), build[0]);
  assert.equal(state.step, 1);
  sync();
  assert.equal(shopStep(rules, C, hero, 1, info, state), build[1]);
  // away from the shop: nothing
  info.nearShop = false; sync();
  assert.equal(shopStep(rules, C, hero, 1, info, state), null);
});

test('ability rules: each hero casts in a fight, aimed at the target or its lead point', () => {
  for (const hero of Object.keys(B.KITS)) {
    const f = { x: [0, 3], z: [0, 0], hp: [500, 200], hpMax: [1000, 1000], mask: [1, 1], range: [1.5, 1.5] };
    const v = {
      f, i: 0, x: 0, z: 0, t: 1, mode: 'fight', hp: 0.5, manaPct: 1, allies: 2, near: 1, harass: -1, hurtRecently: true,
      homeX: -50, homeZ: 0, night: false, HERO: 1,
      dist: (j) => Math.hypot(f.x[j] - v.x, f.z[j] - v.z), ready: () => true,
      castAt: (s, x, z) => ({ type: 'cast', slot: s, x, z }), castOn: (s, j) => ({ type: 'cast', slot: s, target: j }),
      castNone: (s) => ({ type: 'cast', slot: s, x: 0, z: 0 }), attack: (j) => ({ type: 'attack', target: j }),
      toggled: () => false, marked: () => false, heroesNear: () => 1, creepsNear: () => 0, alliesNear: () => 2,
      enemyHeroClose: (r) => (r >= 3 ? 1 : 0), blinkRange: () => 6, hurtAlly: () => 0,
      lead: (j) => [f.x[j], f.z[j]], cluster: () => null, toward: (x, z) => [x, z],
    };
    const c = B.KITS[hero](v);
    assert.ok(c && c.type === 'cast' && c.slot >= 0 && c.slot <= 3, `${hero} casts`);
    if (c.x !== undefined && c.slot !== 2) assert.ok(Math.hypot(c.x - 3, c.z) < 4, `${hero} aims near the target`);
    v.ready = () => false;
    assert.equal(B.KITS[hero](v), null, `${hero} waits when nothing is ready`);
  }
});

test('headless match: bots give commands, heroes leave base, learn and shop; skip leaves a hero alone', () => {
  const m = createHeadlessMatch({ level: LEVEL, seed: 3, skip: [] });
  const player = m.heroes.find((h) => h.team === 0).id; // ids are the same for the same seed
  const skipped = createHeadlessMatch({ level: LEVEL, seed: 3, skip: [player] });
  const f = m.ctx.world.f, w = m.ctx.world;
  const start = m.heroes.map((h) => [f.x[w.idx(h.id)], f.z[w.idx(h.id)]]);
  const far = m.heroes.map(() => 0);
  for (let s = 0; s < 75; s++) {
    m.step(30);
    m.heroes.forEach((h, k) => { const i = w.idx(h.id); far[k] = Math.max(far[k], Math.hypot(f.x[i] - start[k][0], f.z[i] - start[k][1])); });
  }
  skipped.step(30 * 10);
  let moved = 0;
  for (let k = 0; k < m.heroes.length; k++) {
    if (far[k] > 15) moved++;
    const info = m.rules.heroInfo(m.heroes[k].id);
    assert.ok(info.items.some(Boolean), `${m.heroes[k].heroId} bought something`);
  }
  assert.equal(moved, m.heroes.length, `${moved} heroes left the base`);
  assert.ok(m.bots[0].stats().commands > 0 || m.bots[0].stats().thinkTicks > 0);
  // the skipped hero (slot 0 of team 0) got no orders from the bots
  const sw = skipped.ctx.world, sf = sw.f, sh = skipped.heroes.find((h) => h.id === player);
  assert.equal(sf.order[sw.idx(sh.id)], 0, 'skipped hero has no order');
  assert.ok(!skipped.bots[0].bots.some((b) => b.id === sh.id), 'no brain for the skipped hero');
});

test('3v3: on both sides the bots cover whichever two lanes the player leaves open', () => {
  const opts = { level: LEVEL, size: 3, seed: 11 };
  const probe = createHeadlessMatch(opts);
  for (const team of [0, 1]) for (const lane of [0, 1, 2]) {
    const player = probe.heroes.find((h) => h.team === team).id;
    const m = createHeadlessMatch({ ...opts, skip: [player] });
    const side = m.bots[team], w = m.ctx.world, i = w.idx(player);
    const map = side.lanes, depth = map.lanes[lane].length * 0.35;
    const point = map.pointAt(lane, map.fromProgress(lane, team, depth));
    w.f.x[i] = w.f.px[i] = point[0];
    w.f.z[i] = w.f.pz[i] = point[1];
    m.step(32);
    assert.deepEqual(side.bots.map((b) => b.lane).sort(), [0, 1, 2].filter((k) => k !== lane), 'team ' + team + ', lane ' + lane);
    assert.equal(w.f.order[i], 0, 'choosing a lane leaves control with the player');
  }
});

test('3v3: two bots commit to Cindermaw with a player already at the pit', () => {
  const opts = { level: LEVEL, size: 3, seed: 11 };
  const player = createHeadlessMatch(opts).heroes[0].id;
  const m = createHeadlessMatch({ ...opts, skip: [player] });
  const team = m.bots[0].teams[0], w = m.ctx.world, f = w.f;
  m.rules.setTime(C.ECONOMY.boss.first + 25); m.step(3);
  const boss = m.rules.boss;
  f.hp[w.idx(boss.id)] = 400;
  for (const h of m.heroes.filter((r) => r.team === 0)) {
    const j = w.idx(h.id);
    f.x[j] = f.px[j] = boss.x + 4;
    f.z[j] = f.pz[j] = boss.z;
  }
  m.step(30);
  assert.equal(team.goal, 'boss');
  assert.equal(team.bossGo, true);
  m.step(30);
  assert.equal(team.goal, 'boss', 'the call survives the next team decision');
  assert.equal(f.order[w.idx(player)], 0, 'no AI orders for the player');
});

test('determinism: the same seed gives the same match', () => {
  const run = () => {
    const m = createHeadlessMatch({ level: LEVEL, seed: 11 });
    m.step(30 * 40);
    const f = m.ctx.world.f, w = m.ctx.world;
    return m.heroes.map((h) => `${f.x[w.idx(h.id)].toFixed(4)},${f.z[w.idx(h.id)].toFixed(4)}`).join(' ');
  };
  assert.equal(run(), run());
});

test('mixed difficulties and think time under 1 ms a tick', () => {
  const m = createHeadlessMatch({ level: LEVEL, seed: 5, difficulty: ['easy', 'hard'] });
  assert.equal(m.bots[0].knobs, B.KNOBS.easy);
  assert.equal(m.bots[1].knobs, B.KNOBS.hard);
  m.step(30 * 120);
  const ms = m.thinkMs / m.ticks;
  assert.ok(ms < 1, `think ${ms.toFixed(3)} ms a tick`);
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log(`ok - ${name}`); } catch (e) { console.log(`not ok - ${name}\n  ${e.stack.split('\n').slice(0, 3).join('\n  ')}`); }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
