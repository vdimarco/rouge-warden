// Run with node qa/hollow-crown/bot-decisions.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { canSee, FLAG, queueDamage, spawnUnit } from '../../public/hollow-crown/engine/sim/index.js';
import { createHeadlessMatch } from '../../public/hollow-crown/game/bots/headless.js';
import { createObjectiveBots } from '../../public/hollow-crown/game/bots/objectives.js';
import { ECONOMY } from '../../public/hollow-crown/game/content/economy.js';
import { OBJECTIVES } from '../../public/hollow-crown/game/content/objectives.js';

const level = JSON.parse(fs.readFileSync(new URL('../../public/hollow-crown/game/content/map/ardenmere.json', import.meta.url), 'utf8'));
const match = (opts) => createHeadlessMatch({ level, seed: 11, size: 3, ...opts });

function place(m, id, x, z) {
  const w = m.ctx.world, i = w.idx(id), f = w.f;
  f.x[i] = f.px[i] = x;
  f.z[i] = f.pz[i] = z;
}

test('5v5: keep the jungler and cover all three lanes when a player picks any opener', () => {
  const probe = match({ size: 5 });
  for (const team of [0, 1]) for (const lane of [0, 1, 2]) {
    const player = probe.heroes.find((h) => h.team === team).id;
    const m = match({ size: 5, skip: [player] }), side = m.bots[team], map = side.lanes;
    const start = (k) => map.pointAt(k, map.fromProgress(k, team, map.lanes[k].length * 0.35));
    place(m, player, ...start(lane));
    m.step(32);
    const assignments = () => side.bots.filter((b) => b.role === 'lane').map((b) => b.lane);
    const opening = assignments();
    const lanes = [...opening, lane].sort();
    assert.deepEqual(lanes, team ? [0, 0, 1, 2] : [0, 1, 2, 2], 'team ' + team + ', lane ' + lane);
    assert.equal(side.bots.filter((b) => b.role === 'jungle').length, 1);
    place(m, player, ...start((lane + 1) % 3));
    m.step(32);
    assert.deepEqual(assignments(), opening, 'a rotation does not reset the opening');
    assert.equal(m.ctx.world.f.order[m.ctx.world.idx(player)], 0, 'no order on the player');
  }
});

test('focus and ganks respect stealth, brush and true sight on a visible tile', () => {
  const m = match(), { ctx } = m, { world: w, vision } = ctx, side = m.bots[0];
  m.step(3); // first team vision update
  m.rules.setTime(160);
  const hero = m.heroes.find((h) => h.team === 1).id, j = w.idx(hero);
  place(m, side.bots.find((b) => b.lane === 1).id, 56, 72);
  place(m, hero, 60, 68);
  const cell = 68 * vision.w + 60;
  vision.seen[0][cell] = 1;
  const decide = (visible) => {
    assert.equal(canSee(ctx, 0, hero), visible);
    ctx.tick += 30;
    side.think(ctx.tick);
    assert.equal(side.focusOf(0), visible ? hero : -1);
    assert.equal(side.bots.some((b) => b.gank === hero), visible);
  };
  w.f.flags[j] |= FLAG.HIDDEN;
  decide(false);
  vision.truth[0][cell] = 1;
  decide(true);
  w.f.flags[j] &= ~FLAG.HIDDEN;
  vision.truth[0][cell] = 0;
  vision.brushOf[j] = 1;
  decide(false);
  vision.brushSeen[0][1] = 1;
  decide(true);
});

test('a bot heading to a well dodges a telegraph before resuming its trip', () => {
  const m = match({ difficulty: 'hard', botOpts: { objectives: false } });
  const { ctx, rules } = m, side = m.bots[0], bot = side.bots[0];
  const planner = createObjectiveBots(ctx, { OBJECTIVES }, { rules, knobs: side.knobs });
  rules.setTime(OBJECTIVES.well.first);
  m.step(3);
  const [x, z] = OBJECTIVES.wells[0].at;
  place(m, bot.id, x + 5, z);
  const plan = (out) => planner.think(ctx.tick, [bot], out);
  assert.equal(plan([])[0].x, x, 'sent to well');
  ctx.events.emit('telegraph', { x: x + 4, z, radius: 2, seconds: 1 });
  ctx.events.flush();
  const out = [];
  bot.think(ctx.tick, out);
  assert.ok(out[0].x > x + 5, 'brain dodges away from the well');
  assert.ok(plan(out)[0].x > x + 5, 'the dodge reaches the simulation');
  ctx.tick += 15;
  assert.deepEqual(plan([]), [], 'a scheduled move cannot interrupt a dodge');
  ctx.tick += 16;
  assert.equal(plan([])[0].x, x, 'trip resumes after the hazard');
});

test('Easy farms first, pushes its own lanes and then commits to one wave', () => {
  const m = match({ difficulty: ['easy', 'normal'] });
  const checkLane = (seconds, easy) => {
    m.rules.setTime(seconds);
    m.ctx.tick += 30;
    for (const side of m.bots) side.think(m.ctx.tick);
    for (const b of m.bots[0].bots) assert.equal(b.task.kind, easy);
    for (const b of m.bots[1].bots) assert.equal(b.task.kind, 'push');
  };
  checkLane(100, 'farm');
  checkLane(180, 'push');
  const coverage = (side) => new Set(side.bots.map((b) => b.task.lane)).size;
  assert.equal(coverage(m.bots[0]), 3);
  checkLane(300, 'push');
  assert.equal(coverage(m.bots[0]), 1, 'Easy leaves the side lanes open');
  assert.ok(coverage(m.bots[1]) > 1, 'Normal still covers a second lane');
});

test('a siege call needs visible attackers and only Hard shields a solo push', () => {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const m = match({ difficulty }), { ctx, rules } = m, { world: w } = ctx;
    m.step(3);
    const side = m.bots[0], tower = rules.structures.find((s) => s.team === 0 && s.type === 'watch' && s.lane === 1);
    const attackers = m.heroes.filter((h) => h.team === 1).slice(0, 2);
    w.f.hp[tower.idx] = w.f.hpMax[tower.idx] * 0.3;
    for (const h of attackers) {
      place(m, h.id, tower.x + 3, tower.z);
      w.f.flags[w.idx(h.id)] |= FLAG.HIDDEN;
      assert.equal(canSee(ctx, 0, h.id), false);
    }
    const decide = () => { ctx.tick += 30; side.think(ctx.tick); };
    decide();
    assert.notEqual(side.teams[0].goal, 'defend');
    assert.equal(rules.state().holdFast[0], 0);
    w.f.flags[w.idx(attackers[0].id)] &= ~FLAG.HIDDEN;
    assert.equal(canSee(ctx, 0, attackers[0].id), true);
    decide();
    assert.equal(rules.state().holdFast[0] > 0, difficulty === 'hard');
    w.f.flags[w.idx(attackers[1].id)] &= ~FLAG.HIDDEN;
    decide();
    assert.equal(side.teams[0].goal, 'defend');
    assert.equal(rules.state().holdFast[0] > 0, difficulty !== 'easy');
  }
});

test('Hard assigns one nearby defender to a small wave and covers later waves', () => {
  for (const difficulty of ['normal', 'hard']) {
    const m = match({ difficulty }), { ctx, rules } = m, { world: w } = ctx;
    m.step(3);
    const side = m.bots[0], tower = rules.structures.find((s) => s.team === 0 && s.type === 'watch' && s.lane === 1);
    w.f.hp[tower.idx] = w.f.hpMax[tower.idx] * 0.7;
    for (let k = 0; k < 4; k++) {
      const id = spawnUnit(ctx, 'barkling', 1, tower.x + 2 + k, tower.z);
      assert.ok(canSee(ctx, 0, id));
    }
    w.commit(); // Publish pending spawns to the spatial hash.
    const defenders = (seconds) => {
      rules.setTime(seconds);
      ctx.tick += 30;
      side.think(ctx.tick);
      return side.bots.filter((b) => b.task.kind === 'defend').length;
    };
    assert.equal(defenders(200), difficulty === 'normal' ? 2 : 1);
    assert.equal(defenders(300), difficulty === 'normal' ? 0 : 1);
  }
});

test('Easy passive income counts actual payments, skips the player and stops at death', () => {
  const player = match().heroes[0].id;
  const m = match({ skip: [player], difficulty: ['easy', 'hard'] });
  const bot = m.heroes.find(h => h.team === 0 && h.id !== player).id;
  const enemy = m.heroes.find(h => h.team === 1).id;
  const info = id => m.rules.heroInfo(id);
  m.step(3);
  m.rules.setTime(ECONOMY.gold.from + 1);
  m.step(30);
  for (const [id, rate] of [[player, 1], [bot, 0.8], [enemy, 1]]) {
    const expected = rate * ECONOMY.gold.perSecond;
    assert.ok(Math.abs(info(id).goldBy.passive - expected) < 1e-6, 'income by source');
    assert.ok(Math.abs(info(id).earned - ECONOMY.gold.start - expected) < 1e-6, 'recap');
  }
  queueDamage(m.ctx, { source: enemy, target: bot, amount: 1e6, type: 'true', flags: 0 });
  m.step(2);
  const wallet = info(bot).gold;
  m.step(30);
  assert.equal(info(bot).alive, false);
  assert.equal(info(bot).gold, wallet, 'no passive income or deduction during death');
});

function wellPlan(tier = 'normal', round = 2) {
  const m = match({ difficulty: tier, botOpts: { objectives: false } });
  const bots = m.bots.map((s) => ({ id: s.bots[0].id, team: s.bots[0].team, action: 'farm' }));
  const [a, b] = bots;
  const { rules, ctx } = m;
  // Both wells were claimed during the previous round. Isolate the next
  // warning from beacon trips using the existing beacon lock.
  const next = OBJECTIVES.well.first + (round - 1) * OBJECTIVES.well.every;
  for (const o of rules.objectives) {
    if (o.kind === 'well') o.nextAt = next;
    else o.lockUntil = Infinity;
  }
  place(m, a.id, 60, 62);
  place(m, b.id, 62, 60);
  const planner = createObjectiveBots(ctx, { OBJECTIVES }, { rules, knobs: m.bots[0].knobs });
  const plan = (lead, out = []) => {
    ctx.tick = 30 * (next - lead);
    rules.setTime(next - lead);
    return planner.think(ctx.tick, bots, out);
  };
  const destination = (bot) => planner.sent.get(bot.id)?.k;
  return { m, plan, a, b, destination };
}

test('the public call brings both sides toward Ford without giving Easy an earlier start', () => {
  for (const tier of ['normal', 'hard', 'easy']) {
    const { m, plan, a, b, destination } = wellPlan(tier);
    plan(15);
    assert.equal(destination(a), tier === 'easy' ? undefined : 0);
    plan(10);
    assert.equal(destination(a), tier === 'easy' ? undefined : 1);
    plan(5);
    assert.deepEqual([destination(a), destination(b)], [1, 1]);
    // A taken well is no longer a destination, even during the call.
    m.rules.objectives[1].nextAt += OBJECTIVES.well.every;
    plan(-9);
    assert.notEqual(destination(a), 1);
    assert.notEqual(destination(b), 1);
  }
});

test('the well call leaves a hero in place at Hollow and does not pull a distant traveler', () => {
  const { m, plan, a, b, destination } = wellPlan();
  place(m, a.id, ...OBJECTIVES.wells[0].at);
  place(m, b.id, 44, 44);
  plan(15);
  plan(10);
  assert.deepEqual([destination(a), destination(b)], [0, 0]);
});

test('no well trip interrupts a fight, defense, siege or player warning', () => {
  const { plan, a, b, destination } = wellPlan();
  a.action = 'fight';
  b.task = { kind: 'defend' };
  const attack = { unit: a.id, type: 'attack', target: b.id };
  assert.deepEqual(plan(10, [attack]), [attack]);
  assert.deepEqual([destination(a), destination(b)], [undefined, undefined]);
  a.action = 'farm';
  a.signal = { type: 'danger' };
  b.task = null;
  b.sieging = true;
  assert.deepEqual(plan(9), []);
  assert.deepEqual([destination(a), destination(b)], [undefined, undefined]);
});

test('a healthy runner steps into the called well, then fights there and yields to danger', () => {
  const { m, plan, a, b, destination } = wellPlan();
  const [x, z] = OBJECTIVES.wells[1].at;
  place(m, a.id, x - 6, z);
  place(m, b.id, x + 5, z);
  plan(10);
  a.action = 'fight';
  const attack = { unit: a.id, type: 'attack', target: b.id };
  const order = plan(9, [attack]).find((c) => c.unit === a.id);
  assert.deepEqual(order, { unit: a.id, type: 'move', x, z });
  place(m, a.id, x, z);
  plan(8);
  assert.ok(plan(5, [attack]).includes(attack), 'normal fight resumes at the well');
  a.signal = { type: 'danger' };
  const escape = { unit: a.id, type: 'move', x: x - 12, z };
  assert.ok(plan(4, [escape]).includes(escape));
  assert.equal(destination(a), undefined);
});

test('a wounded runner keeps its combat orders and a defense call ends the trip', () => {
  const { m, plan, a, b, destination } = wellPlan();
  const [x, z] = OBJECTIVES.wells[1].at;
  place(m, a.id, x - 5, z);
  plan(10);
  const w = m.ctx.world, i = w.idx(a.id);
  w.f.hp[i] = w.f.hpMax[i] * 0.55;
  a.action = 'fight';
  const attack = { unit: a.id, type: 'attack', target: b.id };
  assert.ok(plan(9, [attack]).includes(attack));
  assert.equal(destination(a), 1);
  a.task = { kind: 'defend' };
  plan(8);
  assert.equal(destination(a), undefined);
});

test('Easy and late-game runners fight immediately on the way to Ford', () => {
  for (const [tier, round] of [['easy', 2], ['normal', 4], ['hard', 4]]) {
    const { m, plan, a, b, destination } = wellPlan(tier, round);
    const [x, z] = OBJECTIVES.wells[1].at;
    place(m, a.id, x - 5, z);
    plan(5);
    assert.equal(destination(a), 1);
    a.action = 'fight';
    const attack = { unit: a.id, type: 'attack', target: b.id };
    assert.ok(plan(4, [attack]).includes(attack));
    assert.equal(destination(a), 1);
  }
});
