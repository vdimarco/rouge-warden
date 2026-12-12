// The draft (P5C, R5): disjoint teams over 1000 seeds at 5v5 and 3v3, bans kept out, the player's hero
// first, role-aware bot picks, the loading card's draft is the match's, and the pick screen numbers.
// Run: node qa/hollow-crown/draft.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

const R = '../../public/hollow-crown/';
const D = await import(R + 'game/content/draft.js');
const C = await import(R + 'game/content/index.js');
const { createMatch } = await import(R + 'game/view/match.js');
const LEVEL_JSON = fs.readFileSync(new URL(R + 'game/content/map/ardenmere.json', import.meta.url), 'utf8');

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const rngOf = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const shared = (p) => p[0].filter((id) => p[1].includes(id)).length;

test('5v5: the teams share 0 heroes over 1000 seeds, every hero used once', () => {
  assert.equal(C.HERO_IDS.length, 16); // R6: 16 heroes (D1); 10 of them play a 5v5
  let worst = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const hero = C.HERO_IDS[seed % C.HERO_IDS.length], team = seed % 2;
    const p = D.draftTeams({ playerHero: hero, playerTeam: team, size: 5, rng: rngOf(seed) });
    worst = Math.max(worst, shared(p));
    assert.equal(p[0].length, 5); assert.equal(p[1].length, 5);
    assert.equal(p[team][0], hero, `seed ${seed}: player first`);
    assert.equal(new Set([...p[0], ...p[1]]).size, 10);
  }
  assert.equal(worst, 0);
  // the old entry point and the match draft follow the same rule
  for (let seed = 1; seed <= 1000; seed++) {
    assert.equal(shared(C.pickTeams({ size: 5, rng: rngOf(seed) })), 0);
    assert.equal(shared(D.matchDraft({ seed, side: seed % 2 ? 'veilwood' : 'emberhold', hero: C.HERO_IDS[seed % 10], size: 5 }).picks), 0);
  }
});

test('3v3: disjoint over 1000 seeds, with and without bans; no banned hero plays', () => {
  for (let seed = 1; seed <= 1000; seed++) {
    const hero = C.HERO_IDS[(seed * 3) % 10], ban = C.HERO_IDS[(seed * 7 + 1) % 10];
    const d = D.matchDraft({ seed, side: seed % 2 ? 'veilwood' : 'emberhold', hero, size: 3, bans: ban === hero ? [] : [ban] });
    assert.equal(shared(d.picks), 0, `seed ${seed}`);
    assert.equal(d.picks[d.team][0], hero);
    for (const b of d.bans) assert.ok(!d.picks[0].includes(b) && !d.picks[1].includes(b), `seed ${seed}: banned ${b} plays`);
    if (ban !== hero) { assert.equal(d.bans.length, 2, 'the bots answer a ban with one'); assert.equal(d.bans[0], ban); }
    else assert.equal(d.bans.length, 0, 'no ban, no answer');
  }
});

test('bans: 2 a team at 3v3, none at 5v5; the bots never ban the player hero', () => {
  assert.equal(D.maxBans(3), 2); assert.equal(D.maxBans(5), 0);
  for (let seed = 1; seed <= 200; seed++) {
    const b = D.botBans({ playerHero: 'sela', playerBans: ['wren'], size: 3, rng: rngOf(seed) });
    assert.equal(b.length, 1); assert.notEqual(b[0], 'sela'); assert.notEqual(b[0], 'wren');
  }
  const d5 = D.matchDraft({ seed: 4, hero: 'sela', size: 5, bans: ['wren'] });
  assert.equal(d5.bans.length, 0, 'no bans at 5v5 with ten heroes');
});

test('role-aware bots: a 3v3 team has a front or support hero in at least 90% of 1000 drafts', () => {
  let ok = 0, n = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const p = D.draftTeams({ size: 3, rng: rngOf(seed) });
    for (const t of p) { n++; const g = new Set(t.map((id) => D.ROLE_GROUP[C.HEROES[id].role])); if (g.has('front') || g.has('support')) ok++; }
  }
  assert.ok(ok / n >= 0.9, `${ok} of ${n}`);
  for (const id of C.HERO_IDS) assert.ok(D.ROLE_GROUP[C.HEROES[id].role], `${id} role ${C.HEROES[id].role} has a group`);
});

test('variety: over 200 seeds the player faces at least 20 different enemy lineups', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 200; seed++) seen.add(D.matchDraft({ seed, hero: 'brannoc', size: 3 }).picks[1].slice().sort().join(','));
  assert.ok(seen.size >= 20, `${seen.size} lineups`);
});

test('match: createMatch plays the draft, with the bans, and the loading card draft when it fits', () => {
  const level = () => JSON.parse(LEVEL_JSON);
  const m = createMatch({ level: level(), seed: 9, side: 'veilwood', hero: 'fenna', bans: ['ossery'] });
  const d = D.matchDraft({ seed: 9, side: 'veilwood', hero: 'fenna', size: 3, bans: ['ossery'] });
  assert.deepEqual(m.picks, d.picks); assert.deepEqual(m.bans, d.bans);
  assert.equal(m.picks[1][0], 'fenna');
  assert.equal(shared(m.picks), 0);
  // the loading card's draft (another seed) is taken once, for the same team, hero and size
  const card = D.matchDraft({ seed: 77, side: 'emberhold', hero: 'pell', size: 3, bans: ['wren'] });
  D.rememberDraft(card);
  const m2 = createMatch({ level: level(), seed: 1, side: 'emberhold', hero: 'pell' });
  assert.deepEqual(m2.picks, card.picks); assert.deepEqual(m2.bans, card.bans);
  const m3 = createMatch({ level: level(), seed: 1, side: 'emberhold', hero: 'pell' });
  assert.deepEqual(m3.picks, D.matchDraft({ seed: 1, hero: 'pell', size: 3 }).picks, 'taken once');
  D.rememberDraft(card);
  const m4 = createMatch({ level: level(), seed: 1, side: 'emberhold', hero: 'sela' });
  assert.equal(m4.picks[0][0], 'sela', 'another hero ignores the card');
  assert.equal(D.takeDraft({ team: 0, hero: 'pell', size: 3 }), null, 'a draft that did not fit is dropped');
  // given picks win
  const m5 = createMatch({ level: level(), seed: 1, side: 'emberhold', hero: 'oriel', picks: [['oriel', 'sela', 'wren'], ['pell', 'gorrum', 'fenna']] });
  assert.deepEqual(m5.picks, [['oriel', 'sela', 'wren'], ['pell', 'gorrum', 'fenna']]);
});

test('pick screen numbers: every active ability has a cooldown and mana; the line names them', () => {
  for (const id of C.HERO_IDS) for (const k of ['Q', 'W', 'E', 'R']) {
    const aid = C.HEROES[id].slots[k], s = D.abilityStats(aid), line = D.statLine(aid);
    assert.ok(s, aid);
    if (s.passive) { assert.match(line, /passive/); continue; }
    assert.ok(s.cooldown[0] > 0, `${aid} cooldown`);
    assert.match(line, /\ds/); assert.match(line, /mana/);
  }
  assert.deepEqual(D.abilityStats('brannoc.q').damage, [70, 170]);
  assert.deepEqual(D.abilityStats('brannoc.q').cooldown, [9, 9]);
  assert.equal(D.abilityStats('brannoc.q').range, 7);
  assert.deepEqual(D.abilityStats('wren.r').damage, [330, 690], 'a channel counts its pulses');
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log(`ok - ${name}`); } catch (e) { console.log(`not ok - ${name}\n  ${e.stack.split('\n').slice(0, 3).join('\n  ')}`); }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
