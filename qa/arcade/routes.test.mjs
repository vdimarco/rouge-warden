// Run with node qa/arcade/routes.test.mjs. These fixtures follow the featured
// order in home.js. The Lab filter also includes games visible on the main rail.
import assert from 'node:assert/strict';
import { itinerary } from '../../public/arcade/browser/routes.js';

const games = `
  fish tidebreak wild vr crimson river-rush plungerd drain brawl pingpong lake-brawl
  olympus moonwell primordia ahead-of-the-light light-years-home first-breath frostwing
  ember-drift ember-tide neon-revenant hairline ascii-front battle-tanks breakthrough
  follow-suit silent-depth rootfall gta lab worlds neon echo tellme plunge creek tilt
  rules afterlight last-light lighthouse-keeper echoes-under-ice last-train-home
  firefly-courier mirage-runner orbital-gardener eleven-wells ledger riftwalk
  splat-isle gloam-downs neon-stack stacko misdeal flipside-duel
`
  .trim()
  .split(/\s+/);
const labOnly = [
  'echo',
  'plunge',
  'creek',
  ...games.slice(games.indexOf('afterlight'), games.indexOf('gloam-downs') + 1),
];
const main = games.filter((id) => !labOnly.includes(id));
const lab = games.slice(games.indexOf('lab'));
assert.equal(main.length, 39);
assert.equal(labOnly.length, 16);
assert.equal(lab.length, 26);

const fields = ['theme', 'vehicle', 'gate', 'move', 'enter'];
const path = (plan) => fields.map((field) => plan[field]).join('/');

function checkRoutes(ids, plans, label) {
  assert.equal(plans.length, ids.length - 1, label);
  const gates = new Set(),
    entrances = new Set();
  for (const [i, plan] of plans.entries()) {
    const where = `${label} at ${ids[i]} → ${ids[i + 1]}`;
    assert.equal(plan.from, ids[i], where);
    assert.equal(plan.to, ids[i + 1], where);
    for (const field of fields) {
      assert.ok(plan[field], `${where} missing ${field}`);
      if (i) assert.notEqual(plan[field], plans[i - 1][field], `${where} repeated ${field}`);
    }
    const base = [plan.theme, plan.vehicle, plan.move].join('/');
    gates.add(base + '/' + plan.gate);
    entrances.add(base + '/' + plan.enter);
    assert.equal(gates.size, i + 1, `${where} repeated a gate route`);
    assert.equal(entrances.size, i + 1, `${where} repeated an entrance route`);
  }
}

function checkRoundTrip(ids, seed, label) {
  const { plans, travel } = itinerary(ids, seed);
  const original = plans.slice();
  const replay = itinerary(ids, seed).plans;
  assert.deepEqual(plans, replay, `${label} same seed`);
  checkRoutes(ids, plans, label);

  // Pause and turn back partway, then resume without landing.
  assert.equal(travel(0), null);
  for (const [i, plan] of original.entries()) {
    for (const progress of [0.15, 0.62, 0.62, 0.24, 0.85]) {
      assert.equal(travel(i + progress), plan, `${label} interrupted at ${i}`);
    }
    assert.equal(travel(i + 1), null);
  }
  for (let i = original.length - 1; i >= 0; i--) {
    assert.equal(travel(i + 0.8), original[i], `${label} reverse from ${i + 1}`);
    assert.equal(travel(i + 0.1), original[i], `${label} reverse to ${i}`);
    assert.equal(travel(i), null);
  }
  assert.deepEqual(plans, replay, `${label} plans changed before the next departure`);

  for (const [i, plan] of original.entries()) {
    const next = travel(i + 0.25);
    assert.notEqual(next.seed, plan.seed, `${label} stale route seed at ${i}`);
    assert.notEqual(path(next), path(plan), `${label} unchanged journey at ${i}`);
    assert.equal(travel(i + 0.75), next);
    assert.equal(travel(i + 1), null);
  }
  checkRoutes(ids, plans, `${label} second departure`);
  return original.map(path);
}

for (const [name, ids] of Object.entries({ main, labOnly, lab })) {
  const visits = new Set();
  for (const seed of [0, 1, 0xdecafbad, 0xffffffff]) {
    const paths = checkRoundTrip(ids, seed, `${name} seed ${seed}`).join('|');
    assert.ok(!visits.has(paths), `${name} different seeds produced the same journeys`);
    visits.add(paths);
  }
}
console.log('PASS arcade route variety, seeded replay, interrupted travel, reversal and return');
