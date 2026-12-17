// Run with node qa/arcade/routes.test.mjs. These fixtures follow the featured
// order in home.js. The Lab filter also includes games visible on the main rail.
import assert from 'node:assert/strict';
import { designs, paint, pixels, handoff } from '../../public/arcade/browser/charms.js';
import { route } from '../../public/arcade/browser/islands.js';
import { itinerary, locations } from '../../public/arcade/browser/routes.js';

const games = `
  fish tidebreak wild vr crimson river-rush plungerd drain brawl pingpong lake-brawl
  olympus moonwell primordia ahead-of-the-light light-years-home first-breath frostwing
  ember-drift ember-tide neon-revenant hairline ascii-front battle-tanks breakthrough
  follow-suit silent-depth rootfall greenlight-fm hollow-crown gta lab worlds neon echo tellme plunge creek tilt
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
assert.equal(main.length, 41);
assert.equal(labOnly.length, 16);
assert.equal(lab.length, 26);

const fields = ['theme', 'destination', 'vehicle', 'arrive', 'gate', 'move', 'enter'];
assert.deepEqual(Object.keys(locations).sort(), games.slice().sort());
assert.deepEqual(Object.keys(designs).sort(), games.slice().sort());
assert.equal(new Set(Object.values(designs).map((s) => s.trim())).size, games.length);
for (const id of games) {
  const rows = designs[id]
    .trim()
    .split('\n')
    .map((s) => s.trim());
  for (const row of rows) {
    assert.equal(row.length, rows[0].length, id);
    for (const ch of row) assert.ok(ch === '.' || ch in paint, id);
  }
  assert.ok(
    pixels(id)
      .flat()
      .some((p) => p?.ring === 0),
    id,
  );
}
assert.equal(locations.fish.theme, 'lake');
assert.equal(locations.tidebreak.theme, 'ruins');
assert.equal(locations.wild.theme, 'clouds');
assert.equal(locations.vr.theme, 'city');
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
    const start = route(plan),
      end = route(plan, true);
    assert.equal(start.id, plan.from, where);
    assert.equal(end.id, plan.to, where);
    for (const stop of [start, end]) {
      const location = locations[stop.id];
      assert.equal(stop.theme, location.theme, where);
      assert.equal(stop.weather, location.weather, where);
      assert.ok(location.colors.includes(stop.accent), where);
      assert.ok(stop.sky && stop.horizon, where);
    }
    assert.notEqual(start.theme, end.theme, where);
    if (i) assert.equal(plans[i - 1].destination, start.theme, where);
    for (const s of [0, 23, 38, 52]) assert.equal(start.path(s), end.path(s), where);
    const before = handoff(plan, 0.25),
      after = handoff(plan, 0.56);
    assert.equal(before.id, start.id, where);
    assert.equal(after.id, end.id, where);
    assert.equal(before.vehicle, start.vehicle, where);
    assert.equal(after.vehicle, end.vehicle, where);
    assert.equal(before.ripple, 0, where);
    assert.equal(after.ripple, 1, where);
    assert.equal(before.size, 1, where);
    assert.equal(after.size, 1, where);
    for (const t of [0.42, 0.54, 0.22, 0.37]) {
      const pose = handoff(plan, t);
      assert.ok([pose.x, pose.y, pose.size, pose.ripple].every(Number.isFinite), where);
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

const cottage = ['fish', 'wild', 'vr', 'plungerd', 'drain', 'brawl', 'pingpong', 'lake-brawl'];
for (const [name, ids] of Object.entries({ main, cottage, labOnly, lab })) {
  const visits = new Set();
  for (const seed of [0, 1, 0xdecafbad, 0xffffffff]) {
    const paths = checkRoundTrip(ids, seed, `${name} seed ${seed}`).join('|');
    assert.ok(!visits.has(paths), `${name} different seeds produced the same journeys`);
    visits.add(paths);
  }
}
console.log(
  'PASS all game collectibles, linked worlds, arcade route variety, seeded replay, interrupted travel, reversal and return',
);
