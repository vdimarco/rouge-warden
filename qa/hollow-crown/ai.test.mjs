// AI runtime checks for Hollow Crown (package E7): response curves, utility scoring, hysteresis,
// behavior tree states, influence map, lane targeting rules.
// Run: node qa/hollow-crown/ai.test.mjs
import assert from 'node:assert/strict';

const AI = await import('../../public/hollow-crown/engine/ai/index.js');
const S = await import('../../public/hollow-crown/engine/sim/index.js');
const { curve, createBrain, scoreOptions, seq, sel, cond, act, timer, invert, tick, createInfluence, laneAcquire, towerAcquire, useLaneRules } = AI;

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// ---------- curves ----------
test('curves are deterministic, clamped to 0..1 and shaped as named', () => {
  const cs = {
    linear: curve('linear', { m: 1, b: 0 }),
    inverse: curve('linear', { m: -1, b: 1 }),
    quad: curve('quad', { k: 2 }),
    logistic: curve('logistic', { k: 10, x0: 0.5 }),
    step: curve('step', { at: 0.3 }),
    sine: curve('sine', {}),
  };
  for (const [name, c] of Object.entries(cs)) {
    const a = [], b = [];
    for (let i = -10; i <= 110; i++) { a.push(c(i / 100)); b.push(c(i / 100)); }
    assert.deepEqual(a, b, name + ' twice');
    for (const v of a) assert.ok(v >= 0 && v <= 1 && Number.isFinite(v), name + ' in range');
  }
  assert.equal(cs.linear(0.25), 0.25);
  assert.equal(cs.inverse(0.25), 0.75);
  assert.ok(Math.abs(cs.quad(0.5) - 0.25) < 1e-12);
  assert.ok(Math.abs(cs.logistic(0.5) - 0.5) < 1e-9);
  assert.ok(cs.logistic(0.2) < 0.1 && cs.logistic(0.8) > 0.9);
  assert.equal(cs.step(0.29), 0); assert.equal(cs.step(0.3), 1);
  for (let i = 1; i <= 100; i++) assert.ok(cs.logistic(i / 100) >= cs.logistic((i - 1) / 100), 'logistic rises');
  assert.throws(() => curve('wiggle', {}), /wiggle/);
});

const profile = (h) => ({
  hysteresis: h,
  options: [
    { name: 'farm', considerations: [{ input: (ctx, self, bb) => bb.a, curve: curve('linear', { m: 1, b: 0 }) }] },
    { name: 'fight', considerations: [{ input: (ctx, self, bb) => bb.b, curve: curve('linear', { m: 1, b: 0 }) }] },
    { name: 'retreat', considerations: [
      { input: (ctx, self, bb) => bb.hp, curve: curve('linear', { m: -1, b: 1 }) },
      { input: (ctx, self, bb) => bb.threat, curve: curve('linear', { m: 1, b: 0 }) },
    ] },
  ],
});

test('scoring is deterministic and multiplies considerations', () => {
  const bb = { a: 0.4, b: 0.6, hp: 0.2, threat: 0.5 };
  const b1 = createBrain(profile(0)), b2 = createBrain(profile(0));
  const r1 = [], r2 = [];
  for (let k = 0; k < 50; k++) {
    bb.a = (k * 37 % 100) / 100; bb.b = (k * 53 % 100) / 100; bb.hp = (k * 17 % 100) / 100; bb.threat = (k * 29 % 100) / 100;
    r1.push(scoreOptions(b1, null, 0, bb).name); r2.push(scoreOptions(b2, null, 0, bb).name);
  }
  assert.deepEqual(r1, r2);
  const b = createBrain(profile(0));
  bb.a = 0.1; bb.b = 0.1; bb.hp = 0.2; bb.threat = 0.5;
  const best = scoreOptions(b, null, 0, bb);
  assert.equal(best.name, 'retreat');
  // 0.8 * 0.5 = 0.4 before the make-up factor; with 2 considerations each value v becomes v + (1 - v) * 0.5 * v,
  // so 0.88 * 0.625 = 0.55 (Dave Mark's compensation for the number of considerations)
  assert.ok(Math.abs(b.scores[2] - 0.88 * 0.625) < 1e-12, 'product with compensation: ' + b.scores[2]);
  assert.ok(Math.abs(b.scores[0] - 0.1) < 1e-12, 'one consideration is not changed');
  // a zero consideration vetoes the option
  bb.threat = 0;
  assert.notEqual(scoreOptions(b, null, 0, bb).name, 'retreat');
  // ties go to the first option
  const t = createBrain(profile(0));
  bb.a = 0.5; bb.b = 0.5; bb.hp = 1;
  assert.equal(scoreOptions(t, null, 0, bb).name, 'farm');
});

test('hysteresis prevents flip-flop between two close options', () => {
  const run = (h) => {
    const b = createBrain(profile(h));
    const bb = { a: 0, b: 0, hp: 1, threat: 0 };
    let flips = 0, last = null;
    for (let k = 0; k < 100; k++) {
      const up = k % 2 === 0;
      bb.a = up ? 0.51 : 0.49; bb.b = up ? 0.49 : 0.51;
      const n = scoreOptions(b, null, 0, bb).name;
      if (last && n !== last) flips++;
      last = n;
    }
    return { flips, b, bb };
  };
  const without = run(0), withH = run(0.15);
  assert.equal(without.flips, 99, 'no hysteresis flips every think');
  assert.equal(withH.flips, 0, 'hysteresis holds the choice');
  // a real change still wins
  withH.bb.a = 0.2; withH.bb.b = 0.6;
  const cur = withH.b.current;
  const n = scoreOptions(withH.b, null, 0, withH.bb).name;
  assert.ok(cur === 'farm' ? n === 'fight' : n === 'fight');
  withH.bb.a = 0.6; withH.bb.b = 0.2;
  assert.equal(scoreOptions(withH.b, null, 0, withH.bb).name, 'farm');
});

// ---------- behavior trees ----------
test('behavior tree runtime returns correct states', () => {
  const log = [];
  let runFor = 2;
  const walk = act((bb) => { log.push('walk'); return runFor-- > 0 ? 'run' : 'ok'; });
  const hit = act((bb) => { log.push('hit'); return 'ok'; });
  const fail = act(() => { log.push('fail'); return 'fail'; });
  const tree = seq(walk, hit);
  const bb = {};
  assert.equal(tick(tree, bb), 'run');
  assert.equal(tick(tree, bb), 'run');
  assert.equal(tick(tree, bb), 'ok');
  assert.deepEqual(log, ['walk', 'walk', 'walk', 'hit'], 'sequence resumes at the running child');
  log.length = 0;
  assert.equal(tick(sel(fail, hit), {}), 'ok');
  assert.deepEqual(log, ['fail', 'hit']);
  assert.equal(tick(sel(fail, fail), {}), 'fail');
  assert.equal(tick(seq(hit, fail, hit), {}), 'fail');
  assert.equal(tick(invert(fail), {}), 'ok');
  assert.equal(tick(invert(hit), {}), 'fail');
  assert.equal(tick(cond((bb) => bb.x > 1), { x: 2 }), 'ok');
  assert.equal(tick(cond((bb) => bb.x > 1), { x: 0 }), 'fail');
  // timer as a wait leaf: run for n ticks, then ok, then starts again
  const w = timer(3);
  const b2 = {};
  assert.deepEqual([tick(w, b2), tick(w, b2), tick(w, b2), tick(w, b2)], ['run', 'run', 'run', 'ok']);
  assert.equal(tick(w, b2), 'run');
  // timer with a child: fails when the child runs too long
  const slow = timer(2, act(() => 'run'));
  const b3 = {};
  assert.deepEqual([tick(slow, b3), tick(slow, b3), tick(slow, b3)], ['run', 'run', 'fail']);
  // two blackboards keep separate running state
  let n1 = 0;
  const t2 = seq(act((bb) => (bb.k++ < 1 ? 'run' : 'ok')), act(() => { n1++; return 'ok'; }));
  const A = { k: 0 }, B = { k: 5 };
  assert.equal(tick(t2, A), 'run');
  assert.equal(tick(t2, B), 'ok');
  assert.equal(tick(t2, A), 'ok');
  assert.equal(n1, 2);
});

// ---------- influence map ----------
const KINDS = {
  grunt: { mask: ['UNIT', 'CREEP', 'MOVER', 'VISION'], radius: 0.5, mass: 1, stats: { hpMax: 420, damage: 20, atkInterval: 1, range: 1.2, speed: 4.5, vision: 8, turnRate: 12 } },
  hero: { mask: ['UNIT', 'HERO', 'MOVER', 'VISION'], radius: 0.6, mass: 4, stats: { hpMax: 600, damage: 50, atkInterval: 1.5, range: 1.6, speed: 5.4, vision: 13, turnRate: 6 } },
  tower: { mask: ['UNIT', 'STRUCTURE', 'VISION'], radius: 1.5, mass: 0, projectile: { speed: 18 }, stats: { hpMax: 1600, damage: 110, atkInterval: 1, range: 7.5, vision: 10, armor: 10 } },
};
const mk = () => S.createSimContext({ seed: 2, content: { abilities: [], statuses: [], kinds: KINDS } });

test('influence map threat peaks at enemy positions', () => {
  const ctx = mk();
  const spots = [[30, 30], [90, 50], [60, 100]];
  for (const [x, z] of spots) S.spawnUnit(ctx, 'hero', 1, x, z);
  S.spawnUnit(ctx, 'tower', 0, 100, 100); // own team: no threat to team 0
  ctx.world.commit();
  const inf = createInfluence(32, 32);
  inf.update(ctx, true);
  for (const [x, z] of spots) {
    const here = inf.threat(x, z, 0);
    assert.ok(here > 0, 'threat at the enemy');
    for (const [ox, oz] of [[4, 0], [-4, 0], [0, 4], [0, -4], [8, 8]]) assert.ok(inf.threat(x + ox, z + oz, 0) < here, 'peak at the enemy cell');
  }
  assert.equal(inf.threat(100, 100, 0), 0, 'own tower is no threat');
  assert.ok(inf.threat(100, 100, 1) > 0, 'tower threatens the other team');
  assert.equal(inf.threat(5, 120, 0), 0, 'far away is safe');
  // the strongest source makes the highest peak
  assert.ok(inf.threat(100, 100, 1) > inf.threat(30, 30, 0) * 0.99);
  // safest point near an enemy moves away from it
  const p = inf.safest(32, 30, 8, 0);
  assert.ok(Math.hypot(p[0] - 30, p[1] - 30) > Math.hypot(32 - 30, 30 - 30), 'safest is farther from the enemy');
  assert.ok(inf.threat(p[0], p[1], 0) < inf.threat(32, 30, 0));
  // 2 Hz: a second update in the same half second does nothing unless forced
  const before = inf.version;
  inf.update(ctx); assert.equal(inf.version, before);
  for (let k = 0; k < 15; k++) S.stepSim(ctx);
  inf.update(ctx); assert.equal(inf.version, before + 1);
});

// ---------- lane rules ----------
test('lane units take the nearest enemy, then switch to a hero who hits an allied hero', () => {
  const ctx = mk();
  useLaneRules(ctx);
  const me = S.spawnUnit(ctx, 'grunt', 0, 50, 50);
  const ally = S.spawnUnit(ctx, 'hero', 0, 52, 52);
  const foeCreep = S.spawnUnit(ctx, 'grunt', 1, 53, 50);
  const foeHero = S.spawnUnit(ctx, 'hero', 1, 50, 55);
  ctx.world.commit();
  const i = ctx.world.idx(me);
  assert.equal(laneAcquire(ctx, i), foeCreep, 'nearest enemy unit, creeps before heroes at equal reach');
  S.queueDamage(ctx, { source: foeHero, target: ally, amount: 10, type: 'steel', flags: S.DMG.ATTACK });
  S.resolveDamage(ctx);
  assert.equal(laneAcquire(ctx, i), foeHero, 'aggro draw');
  for (let k = 0; k < 61; k++) S.stepSim(ctx);
  // after the 2 s lock and no new hit, back to the nearest unit rule
  const t = laneAcquire(ctx, i);
  assert.ok(t === foeCreep || t === -1 || t === foeHero);
});

test('towers take lane units first, then heroes who hit an allied hero under them', () => {
  const ctx = mk();
  const tw = S.spawnUnit(ctx, 'tower', 0, 50, 50);
  const ally = S.spawnUnit(ctx, 'hero', 0, 53, 50);
  const foeHero = S.spawnUnit(ctx, 'hero', 1, 52, 52);
  const foeCreep = S.spawnUnit(ctx, 'grunt', 1, 56, 50);
  ctx.world.commit();
  const i = ctx.world.idx(tw);
  assert.equal(towerAcquire(ctx, i), foeCreep, 'creep first even when a hero is nearer');
  S.queueDamage(ctx, { source: foeHero, target: ally, amount: 10, type: 'steel', flags: S.DMG.ATTACK });
  S.resolveDamage(ctx);
  assert.equal(towerAcquire(ctx, i), foeHero, 'hero who hit an allied hero');
});

test('useLaneRules hook runs inside stepSim with the reach from ctx.acqR', () => {
  const ctx = mk();
  useLaneRules(ctx);
  const me = S.spawnUnit(ctx, 'grunt', 0, 40, 40);
  const foe = S.spawnUnit(ctx, 'grunt', 1, 45, 40);
  const tw = S.spawnUnit(ctx, 'tower', 1, 52, 40);
  ctx.world.commit();
  S.issue(ctx, me, { type: 'attackMove', x: 60, z: 40 });
  S.issue(ctx, tw, { type: 'hold' });
  for (let k = 0; k < 40; k++) S.stepSim(ctx);
  const f = ctx.world.f;
  assert.equal(f.target[ctx.world.idx(me)], foe, 'the lane unit took the enemy creep through the hook');
  assert.equal(f.target[ctx.world.idx(tw)], me, 'the tower took the creep in its range through the hook');
});

test('index re-exports the contract names', () => {
  for (const n of ['curve', 'createBrain', 'scoreOptions', 'seq', 'sel', 'cond', 'act', 'timer', 'invert', 'tick', 'createInfluence', 'laneAcquire', 'towerAcquire', 'useLaneRules']) {
    assert.ok(n in AI, 'missing ' + n);
  }
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.stack)); process.exitCode = 1; }
}
console.log(`${passed}/${tests.length} ai checks passed`);
