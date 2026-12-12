// Drawn Lots (R6 P6E): the draw, the one redraw, the start params and the menu wiring.
// Run: node qa/hollow-crown/lots.test.mjs
import assert from 'node:assert/strict';

const R = new URL('../../public/hollow-crown/', import.meta.url);
const L = await import(new URL('game/modes/lots.js', R));
const M = await import(new URL('game/modes/index.js', R));
const { HERO_IDS } = await import(new URL('game/content/heroes.js', R));

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + ': ' + e.message); } };

t('a draw gives two disjoint full teams, the player first in its team, at 3v3 and 5v5', () => {
  for (const size of [3, 5]) for (let seed = 1; seed <= 300; seed++) {
    const l = L.drawLots({ seed, size });
    assert.equal(l.picks[0].length, size); assert.equal(l.picks[1].length, size);
    const all = l.picks.flat();
    assert.equal(new Set(all).size, 2 * size, `seed ${seed}: a hero on both sides`);
    for (const h of all) assert.ok(HERO_IDS.includes(h));
    assert.equal(l.picks[l.team][0], l.hero);
    assert.equal(l.side, l.team ? 'veilwood' : 'emberhold');
    assert.equal(l.redraws, 1);
  }
});

t('the same seed draws the same lot; seeds spread heroes and sides', () => {
  assert.deepEqual(L.drawLots({ seed: 42, size: 3 }), L.drawLots({ seed: 42, size: 3 }));
  const heroes = new Map(), sides = [0, 0];
  for (let seed = 1; seed <= 1600; seed++) { const l = L.drawLots({ seed, size: 3 }); heroes.set(l.hero, (heroes.get(l.hero) || 0) + 1); sides[l.team]++; }
  assert.equal(heroes.size, HERO_IDS.length, 'every hero can be drawn for the player');
  for (const [h, n] of heroes) assert.ok(n > 1600 / HERO_IDS.length * 0.6 && n < 1600 / HERO_IDS.length * 1.4, `${h} drawn ${n} times of 1600`);
  assert.ok(sides[0] > 700 && sides[1] > 700, `sides ${sides}`);
});

t('one redraw trades the player\'s hero for one nobody holds; a second does nothing', () => {
  for (let seed = 1; seed <= 200; seed++) for (const size of [3, 5]) {
    const a = L.drawLots({ seed, size }), b = L.redrawLot(a);
    assert.notEqual(b.hero, a.hero);
    assert.ok(!a.picks.flat().includes(b.hero), 'the new hero was free');
    assert.equal(b.picks[b.team][0], b.hero);
    assert.deepEqual(b.picks[1 - b.team], a.picks[1 - a.team], 'the enemy lineup stays');
    assert.deepEqual(b.picks[b.team].slice(1), a.picks[a.team].slice(1), 'the allies stay');
    assert.equal(b.redraws, 0);
    assert.equal(L.redrawLot(b), b);
    assert.equal(new Set(b.picks.flat()).size, 2 * size);
  }
});

t('start params carry the lineups, the side, the tier for both teams and the mode', () => {
  const l = L.redrawLot(L.drawLots({ seed: 9, size: 5 })), p = L.lotStart(l, { difficulty: 'hard' });
  assert.equal(p.mode, 'lots'); assert.equal(p.size, 5); assert.equal(p.hero, l.hero); assert.equal(p.side, l.side);
  assert.equal(p.difficulty, 'hard'); assert.equal(p.allies, 'hard');
  assert.deepEqual(p.draft.picks, l.picks); assert.deepEqual(p.draft.bans, []);
  assert.equal(M.isMode(p), 'lots'); assert.equal(M.isMode({ side: 'emberhold' }), null);
});

t('installModes adds the screen and one title row, once', () => {
  const screens = { title: {} }, menu = [['play', 'Play'], ['howto', 'How to play'], ['settings', 'Settings'], ['practice', 'Practice'], ['profile', 'Profile']];
  M.installModes({ screens, menu });
  M.installModes({ screens, menu });
  assert.equal(typeof screens.lots.draw, 'function');
  assert.equal(menu.length, 6);
  assert.deepEqual(menu[5], ['lots', 'Drawn Lots']);
  assert.deepEqual(menu.slice(0, 3).map((r) => r[0]), ['play', 'howto', 'settings'], 'rows 0 to 2 keep their place');
});

{
  const fs = await import('node:fs');
  const { createMatch } = await import(new URL('game/view/match.js', R));
  const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
  for (const seed of [3, 4]) {
    const l = L.drawLots({ seed, size: 3 }), p = L.lotStart(l, { difficulty: 'easy' });
    const m = createMatch({ level: JSON.parse(JSON.stringify(level)), seed, side: p.side, hero: p.hero, difficulty: p.difficulty, allies: p.allies, size: p.size, picks: p.draft.picks, bans: [] });
    t(`createMatch seed ${seed} plays the lot`, () => {
      assert.deepEqual(m.picks, l.picks);
      assert.equal(m.player.heroId, l.hero); assert.equal(m.player.team, l.team);
      assert.equal(m.allies, 'easy');
    });
  }
}

t('modeAction: after a mode match, Play again and Change hero open a fresh draw; other actions pass', () => {
  const mk = () => { const f = { screen: 'result', went: [], go(id, p) { f.went.push([id, p]); f.screen = id; } }; return f; };
  let left = 0, after = 0;
  const opts = { params: { mode: 'lots', size: 5 }, leave: () => left++, after: () => after++ };
  let f = mk();
  assert.equal(M.modeAction({ start: { difficulty: 'hard', size: 5 } }, f, opts), true);
  assert.deepEqual(f.went, [['title', undefined], ['lots', { difficulty: 'hard', size: 5 }]]);
  f = mk();
  assert.equal(M.modeAction({ go: 'pick', params: { difficulty: 'easy', size: 3 } }, f, opts), true);
  assert.deepEqual(f.went[1], ['lots', { difficulty: 'easy', size: 3 }]);
  assert.equal(left, 2); assert.equal(after, 2);
  assert.equal(M.modeAction({ go: 'title' }, mk(), opts), false, 'Title is left to main.js');
  assert.equal(M.modeAction({ start: {} }, mk(), { params: { size: 3 } }), false, 'a normal match is left alone');
  const g = mk(); g.screen = 'pick';
  assert.equal(M.modeAction({ start: {} }, g, opts), false, 'only from the result screen');
  assert.deepEqual(M.withMode({ hero: 'x' }, { mode: 'lots' }), { hero: 'x', mode: 'lots' });
  assert.deepEqual(M.withMode({ hero: 'x' }, {}), { hero: 'x', mode: null });
});

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
