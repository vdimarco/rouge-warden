// Auto attack target choice for the phone controls (game/rules/auto-attack.js), node only.
// Run: node qa/hollow-crown/auto-attack.test.mjs
// On a real sim world (engine/sim createWorld) with a hero at (10, 10), attack range 1.5:
//  - nothing in reach: no target; a creep just in reach: that creep; a creep out of reach: none;
//  - an enemy hero hitting the hero comes before a nearer creep; a creep before a hero that is not hitting;
//    a hero before a building; allies, dead and unseen units are never picked;
//  - a neutral camp is not pulled by itself, only when it hits the hero;
//  - under an enemy tower: a creep in the tower's reach is skipped, and so is everything while the hero
//    stands in the reach, unless the tower already targets the hero;
//  - the leash: the target walking past reach + LEASH from the start, or the hero walking LEASH, drops it;
//  - nearestEnemy (the attack button) finds the nearest foe, or the nearest enemy hero with heroes: true.
import assert from 'node:assert/strict';
import { createWorld, MASK, FLAG } from '../../public/hollow-crown/engine/sim/world.js';
import { canLastHit, pickAutoTarget, shouldDrop, nearestEnemy, LEASH } from '../../public/hollow-crown/game/rules/auto-attack.js';

let passed = 0, failed = 0;
function check(name, fn) {
  try { const note = fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}

const U = MASK.UNIT | MASK.MOVER;
function scene() {
  const w = createWorld(64);
  const add = (team, x, z, mask, o = {}) => {
    const id = w.spawn(1, { team, x, z, mask, radius: o.radius ?? 0.4, range: o.range ?? 1.5, damage: o.damage ?? 10 });
    return id;
  };
  const me = add(0, 10, 10, U | MASK.HERO);
  const finish = () => { w.commit(); return w; };
  return { w, me, add, finish, i: me & 4095 };
}
const pick = (s, o = {}) => pickAutoTarget(s.w, s.i, { tick: 100, ...o });

check('gold tip prioritises a reachable last hit, after self-defence and before a closer healthy creep', () => {
  const s = scene(), { w, i } = s, f = w.f;
  const near = s.add(1, 11, 10, U | MASK.CREEP), low = s.add(1, 12, 10, U | MASK.CREEP);
  const hero = s.add(1, 12, 11, U | MASK.HERO);
  s.finish();
  const j = w.idx(low);
  f.hp[w.idx(near)] = 200;
  f.hp[j] = 17.5; f.armorMul[j] = 0.5;
  assert.ok(canLastHit(w, i, j));
  assert.equal(pick(s), low);
  assert.equal(pick(s, { seen: (k) => k !== j }), near);
  f.atkTarget[w.idx(hero)] = s.me;
  assert.equal(pick(s), hero);
  f.dmgDealt[i] = 0.9;
  assert.ok(!canLastHit(w, i, j));
  f.dmgDealt[i] = 1; f.dmgTaken[j] = 0.9;
  assert.ok(!canLastHit(w, i, j));
  f.dmgTaken[j] = 1; f.x[j] = 12.4;
  assert.ok(!canLastHit(w, i, j), 'no auto walk slack on the cue');
  f.x[j] = 12; f.flags[j] = FLAG.INVULN;
  assert.ok(!canLastHit(w, i, j));
  f.flags[j] = 0; f.mask[j] |= MASK.SUMMON;
  assert.ok(!canLastHit(w, i, j));
  f.mask[j] = U | MASK.CREEP; f.team[j] = 0;
  assert.ok(!canLastHit(w, i, j));
  f.team[j] = 1; f.dead[i] = 1;
  assert.ok(!canLastHit(w, i, j));
});

check('nothing in reach: no target; a creep in reach: that creep; out of reach: none', () => {
  let s = scene(); s.finish();
  assert.equal(pick(s), -1);
  s = scene(); const c = s.add(1, 12.2, 10, U | MASK.CREEP); s.finish();
  assert.equal(pick(s), c, 'creep at 2.2 tiles (edge 1.8, reach 1.9)');
  s = scene(); s.add(1, 13, 10, U | MASK.CREEP); s.finish();
  assert.equal(pick(s), -1, 'creep at 3 tiles');
  return 'reach = range + own radius + 0.25 slack, to the target edge';
});

check('class order: a hero hitting me, then creeps, then heroes, then buildings', () => {
  let s = scene();
  const creep = s.add(1, 11, 10, U | MASK.CREEP);
  const hero = s.add(1, 11.8, 10.5, U | MASK.HERO);
  s.finish();
  assert.equal(pick(s), creep, 'a creep before a hero that is not hitting');
  s.w.f.atkTarget[hero & 4095] = s.me;
  assert.equal(pick(s), hero, 'the hero hitting me first');
  s.w.f.atkTarget[hero & 4095] = -1; s.w.f.aggrVictim[hero & 4095] = s.me; s.w.f.aggrTick[hero & 4095] = 90;
  assert.equal(pick(s), hero, 'a hero that hit me in the last second');
  s.w.f.aggrTick[hero & 4095] = 10;
  assert.equal(pick(s), creep, 'an old hit does not count');
  s = scene();
  const b = s.add(1, 11.5, 10, U | MASK.STRUCTURE, { damage: 0, radius: 0.8 });
  const h2 = s.add(1, 10, 11.6, U | MASK.HERO);
  s.finish();
  assert.equal(pick(s), h2, 'a hero before a building');
  s.w.f.dead[h2 & 4095] = 1;
  assert.equal(pick(s), b, 'the building when the hero is dead');
  return 'hitting hero > creep > hero > building';
});

check('allies, unseen units and neutral camps that do not hit me are skipped', () => {
  const s = scene();
  s.add(0, 11, 10, U | MASK.CREEP);
  const foe = s.add(1, 10, 11.2, U | MASK.CREEP);
  const camp = s.add(2, 10.8, 10, U | MASK.NEUTRAL);
  s.finish();
  assert.equal(pick(s), foe, 'the enemy creep, not the ally or the camp');
  assert.equal(pick(s, { seen: (j) => j !== (foe & 4095) }), -1, 'an unseen foe is not picked (and the camp is idle)');
  s.w.f.atkTarget[camp & 4095] = s.me;
  assert.equal(pick(s, { seen: (j) => j !== (foe & 4095) }), camp, 'a camp hitting me is fought back');
});

check('never by itself under an enemy tower, unless the tower targets the hero', () => {
  let s = scene();
  const tower = s.add(1, 15, 10, U | MASK.STRUCTURE, { range: 3.5, radius: 1, damage: 40 });
  const creep = s.add(1, 11.4, 10, U | MASK.CREEP); // tower reach 4.5 + 0.4: creep at 3.6 from the tower: covered
  s.finish();
  assert.equal(pick(s), -1, 'the creep stands in the tower reach');
  s.w.f.target[tower & 4095] = s.me;
  assert.equal(pick(s), creep, 'the tower already shoots the hero: fight back');
  s = scene();
  s.add(1, 13.5, 10, U | MASK.STRUCTURE, { range: 3.5, radius: 1, damage: 40 }); // hero at 3.5 from the tower: inside
  const c2 = s.add(1, 8.8, 10, U | MASK.CREEP);
  s.finish();
  assert.equal(pick(s), -1, 'the hero stands in the tower reach');
  s.w.f.x[s.i] = 8.5; // step out: hero at 5 from the tower, creep behind it at 4.7 + 0.4
  assert.equal(pick(s), -1, 'creep still at 4.7 from the tower (reach 4.5 + radius 0.4)');
  s.w.f.x[c2 & 4095] = 7.5;
  assert.equal(pick(s), c2, 'both out of the tower reach');
});

check('the leash drops an auto target that runs, or a hero that is pulled away', () => {
  const s = scene();
  const c = s.add(1, 11.5, 10, U | MASK.CREEP);
  s.finish();
  const anchor = [10, 10];
  assert.equal(shouldDrop(s.w, s.i, c, anchor), false);
  s.w.f.x[c & 4095] = 10 + 1.5 + 0.4 + 0.4 + LEASH + 0.1;
  assert.equal(shouldDrop(s.w, s.i, c, anchor), true, 'target past reach + LEASH');
  s.w.f.x[c & 4095] = 12; s.w.f.x[s.i] = 10 + LEASH + 0.1;
  assert.equal(shouldDrop(s.w, s.i, c, anchor), true, 'hero walked LEASH');
  s.w.f.x[s.i] = 10; s.w.f.dead[c & 4095] = 1;
  assert.equal(shouldDrop(s.w, s.i, c, anchor), true, 'dead target');
  return `LEASH ${LEASH} tiles`;
});

check('nearestEnemy: the attack button finds the nearest foe, or the nearest enemy hero', () => {
  const s = scene();
  const c = s.add(1, 13, 10, U | MASK.CREEP);
  const h = s.add(1, 16, 10, U | MASK.HERO);
  s.add(2, 11, 10, U | MASK.NEUTRAL);
  s.finish();
  assert.equal(nearestEnemy(s.w, s.i, 10), c);
  assert.equal(nearestEnemy(s.w, s.i, 10, { heroes: true }), h);
  assert.equal(nearestEnemy(s.w, s.i, 2), -1);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
