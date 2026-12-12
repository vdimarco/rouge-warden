// Teams and tiers (P4C, R4): disjoint picks (user decision D2), 3v3 by default, the allies setting reaches
// the match, the tier knobs (no gold edge on Hard, reaction 1200 / 300 / 220 ms since R6 P6B split the tiers by reaction), authored ward spots on
// open ground, and hero spells as threats for the bots' dodge (threat.js).
// Run: node qa/hollow-crown/teams.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

const R = '../../public/hollow-crown/';
const { disjointPicks, DEFAULT_SIZE } = await import(R + 'game/bots/picks.js');
const { KNOBS, DIFFICULTIES, WARD_SPOTS } = await import(R + 'game/bots/index.js');
const { createThreats } = await import(R + 'game/bots/threat.js');
const { createMatch } = await import(R + 'game/view/match.js');
const { createNavGrid } = await import(R + 'engine/nav/index.js');
const { parseLevel } = await import(R + 'engine/level/index.js');
const C = await import(R + 'game/content/index.js');
const LEVEL_JSON = fs.readFileSync(new URL(R + 'game/content/map/ardenmere.json', import.meta.url), 'utf8');

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const rngOf = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

test('picks: 3v3 teams share no hero, for any seed and player hero; the player is first', () => {
  assert.equal(DEFAULT_SIZE, 3);
  for (let seed = 1; seed <= 200; seed++) {
    const hero = C.HERO_IDS[seed % C.HERO_IDS.length], team = seed % 2;
    const p = disjointPicks({ playerHero: hero, playerTeam: team, size: 3, rng: rngOf(seed) });
    assert.equal(p[0].length, 3); assert.equal(p[1].length, 3);
    assert.equal(p[team][0], hero);
    for (const id of p[0]) assert.ok(!p[1].includes(id), `seed ${seed}: ${id} on both teams`);
    assert.equal(new Set([...p[0], ...p[1]]).size, 6);
  }
});

test('picks: 5v5 with ten heroes keeps each team free of repeats and uses every hero', () => {
  const p = disjointPicks({ size: 5, rng: rngOf(7) });
  assert.equal(new Set(p[0]).size, 5); assert.equal(new Set(p[1]).size, 5);
  assert.equal(new Set([...p[0], ...p[1]]).size, Math.min(10, C.HERO_IDS.length));
});

test('picks: factions are flavour, so a team is not always one faction', () => {
  let mixed = 0;
  for (let seed = 1; seed <= 50; seed++) {
    const p = disjointPicks({ size: 3, rng: rngOf(seed) });
    if (new Set(p[0].map((id) => C.HEROES[id].faction)).size > 1) mixed++;
  }
  assert.ok(mixed >= 20, `mixed teams ${mixed} of 50`);
});

test('knobs: no gold edge on Hard, reactions 1200 / 300 / 220 ms, tiers ordered', () => {
  const [e, n, h] = DIFFICULTIES.map((d) => KNOBS[d]);
  // R6 P6B made Easy slower on purpose (tiers split by reaction time, knobs.js); Easy was 450
  assert.deepEqual([e.reactMs, n.reactMs, h.reactMs], [1200, 300, 220]);
  for (const k of [e, n, h]) assert.ok(Math.abs(k.react - k.reactMs * 30 / 1000) < 1e-9);
  assert.ok(h.goldPct <= 0 && n.goldPct === 0, 'no tier above Normal gets extra gold');
  assert.ok(e.lastHit < n.lastHit && n.lastHit < h.lastHit);
  assert.ok(e.focus < n.focus && n.focus <= h.focus);
  assert.ok(e.kite < n.kite && n.kite <= h.kite);
  assert.ok(e.dodge < n.dodge && n.dodge < h.dodge);
});

test('match: 3v3 by default, disjoint teams, allies and enemies at their own tiers', () => {
  for (const [allies, difficulty] of [['hard', 'easy'], ['easy', 'hard'], [undefined, 'normal']]) {
    const m = createMatch({ level: JSON.parse(LEVEL_JSON), seed: 11, side: 'veilwood', hero: 'wren', difficulty, allies });
    assert.equal(m.size, 3);
    assert.equal(m.picks[0].length, 3); assert.equal(m.picks[1].length, 3);
    for (const id of m.picks[0]) assert.ok(!m.picks[1].includes(id));
    assert.equal(m.player.team, 1); assert.equal(m.player.heroId, 'wren');
    assert.equal(m.bots[1].knobs.name, allies || 'normal', 'allied bots');
    assert.equal(m.bots[0].knobs.name, difficulty, 'enemy bots');
    assert.equal(m.allies, allies || 'normal');
  }
  const m5 = createMatch({ level: JSON.parse(LEVEL_JSON), seed: 3, side: 'emberhold', hero: 'sela', size: 5 });
  assert.equal(m5.size, 5); assert.equal(m5.picks[0].length, 5);
});

test('wards: every authored spot is open ground a hero can stand on, mirrored for team 1', () => {
  const grid = createNavGrid(parseLevel(JSON.parse(LEVEL_JSON)));
  const need = grid.need(0.5);
  for (const team of [0, 1]) {
    assert.ok(WARD_SPOTS[team].length >= 4);
    for (const [x, z] of WARD_SPOTS[team]) {
      const c = grid.clearance[Math.floor(z / grid.navCell) * grid.w + Math.floor(x / grid.navCell)];
      assert.ok(c >= need, `team ${team} spot ${x},${z} clearance ${c}`);
    }
  }
  WARD_SPOTS[0].forEach((p, k) => assert.deepEqual([...WARD_SPOTS[1][k]], [p[1], p[0]]));
});

test('threats: an enemy hero spell is a threat from its windup, never to its own team', () => {
  const handlers = {};
  const ctx = {
    tick: 100,
    events: { on: (n, fn) => { handlers[n] = fn; } },
    world: { alive: () => true, idx: () => 0, f: { mask: [4 | 2], team: [1], x: [10], z: [10] } },
  };
  const T = createThreats(ctx, C);
  // Wren's Echo Note (point, radius 2.2, telegraph 0.6) aimed at (14, 10); Wren is on team 1
  handlers.castStart({ unit: 1, ability: 'wren.w', x: 14, z: 10, ticks: 10 });
  const t0 = T.at(14.5, 10, 0.6, 0);
  assert.ok(t0 && t0.hero && !t0.line, 'team 0 sees the circle');
  assert.equal(T.at(14.5, 10, 0.6, 1), null, 'team 1 does not run from its own spell');
  assert.ok(t0.end >= 100 + 10 + 18, 'it lasts until the spell lands');
  // a skill shot: Sela's Fuse Bolt along +x from (10, 10)
  handlers.castStart({ unit: 1, ability: 'sela.q', x: 20, z: 10, ticks: 10 });
  const t1 = T.at(16, 10.2, 0.6, 0);
  assert.ok(t1 && t1.line, 'the strip holds a point on the line');
  const out = T.exit(t1, 16, 10.2, 0.6, [0, 0]);
  assert.ok(Math.abs(out[0] - 16) < 1e-6 && out[1] > 10.2, 'it is left sideways');
  assert.equal(T.at(16, 14, 0.6, 0), null, 'a point off the line is safe');
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log(`ok - ${name}`); } catch (e) { console.log(`not ok - ${name}\n  ${e.stack.split('\n').slice(0, 3).join('\n  ')}`); }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
