// Run with node qa/hollow-crown/bot-decisions.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { canSee, FLAG } from '../../public/hollow-crown/engine/sim/index.js';
import { createHeadlessMatch } from '../../public/hollow-crown/game/bots/headless.js';
import { createObjectiveBots } from '../../public/hollow-crown/game/bots/objectives.js';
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
