// Heat levels (jam build): the rules, the boss wind-up floor, and the saved unlocks.
//   node qa/neon-revenant/heat.test.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const SRC = fileURLToPath(new URL('../../public/neon-revenant/src/', import.meta.url));
const H = await import(SRC + 'game/heat.js');
const { loadMeta } = await import(SRC + 'game/meta.js');
const { loadBossDef } = await import(SRC + 'game/boss.js');

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok   ' + name); };

test('heat 0 changes nothing; each heat adds one rule on top of the ones before', () => {
  const m0 = H.heatMods(0);
  assert.deepEqual([m0.hurtMul, m0.enemyHpMul, m0.rushedBosses, m0.noMedkits, m0.heroHpMul], [1, 1, false, false, 1]);
  const m5 = H.heatMods(5);
  assert.deepEqual([m5.hurtMul, m5.enemyHpMul, m5.rushedBosses, m5.noMedkits, m5.heroHpMul], [1.25, 1.3, true, true, 0.75]);
  assert.equal(H.heatMods(2).rushedBosses, false);
  assert.equal(H.heatMods(3).rushedBosses, true);
  assert.equal(H.HEAT_RULES.length, H.HEAT_MAX);
  assert.equal(H.clampHeat(9), 5); assert.equal(H.clampHeat(-1), 0); assert.equal(H.clampHeat('x'), 0); assert.equal(H.clampHeat(4, 2), 2);
});

test('rushed bosses wind up faster, but no wind-up drops under 0.3 s', () => {
  for (const id of ['foreman', 'lockkeeper']) {
    const def = loadBossDef(JSON.parse(readFileSync(SRC + `data/enemies/${id}.json`, 'utf8')));
    assert.equal(H.bossDefAtHeat(def, 2), def, 'below heat 3 the def is the same object');
    const hot = H.bossDefAtHeat(def, 3);
    assert.notEqual(hot, def);
    let shortest = Infinity;
    for (const a of ['slam', 'cannon', 'charge', 'sweep', 'throw']) {
      if (!def[a]) continue;
      if (def[a].telegraph > 0) shortest = Math.min(shortest, def[a].telegraph);
      if (def[a].followTelegraph > 0) shortest = Math.min(shortest, def[a].followTelegraph);
    }
    hot.phases.forEach((p, i) => {
      const base = def.phases[i];
      assert.ok(p.telegraphMul <= base.telegraphMul, `${id} phase ${i} is not slower`);
      assert.ok(shortest * p.telegraphMul >= 0.3 - 1e-9, `${id} phase ${i}: shortest wind-up ${shortest * p.telegraphMul}`);
      assert.ok(Math.abs(p.walk - base.walk * 1.15) < 1e-9, `${id} phase ${i} walks faster`);
    });
    assert.equal(def.phases[0].telegraphMul, JSON.parse(readFileSync(SRC + `data/enemies/${id}.json`, 'utf8')).phases[0].telegraphMul, 'the loaded def is not changed');
  }
});

function memStore() {
  const data = {};
  return { load: (k, d) => (data[k] ? JSON.parse(data[k]) : d), write: (k, v) => { data[k] = JSON.stringify(v); return true; }, data };
}

test('a win at the top heat opens the next one, up to heat 5, and it is saved', () => {
  const store = memStore();
  const meta = loadMeta(store);
  assert.equal(meta.heatMax, 0); assert.equal(meta.heat, 0); assert.equal(meta.bestHeat, -1);
  assert.equal(meta.setHeat(3), 0, 'cannot pick a heat that is not open');
  assert.equal(meta.recordRun({ died: true, heat: 0 }), 0, 'a death opens nothing');
  assert.equal(meta.recordRun({ won: true, heat: 0, timeTicks: 100 }), 1);
  assert.equal(meta.heatMax, 1); assert.equal(meta.bestHeat, 0);
  assert.equal(meta.recordRun({ won: true, heat: 0, timeTicks: 100 }), 0, 'a win below the top heat opens nothing');
  meta.setHeat(1);
  for (let h = 1; h < 5; h++) { meta.setHeat(h); assert.equal(meta.recordRun({ won: true, heat: h, timeTicks: 100 }), h + 1); }
  assert.equal(meta.recordRun({ won: true, heat: 5, timeTicks: 100 }), 0, 'heat 5 is the top');
  assert.equal(meta.heatMax, 5); assert.equal(meta.bestHeat, 5);
  meta.setHeat(4);
  const again = loadMeta(store);
  assert.deepEqual([again.heatMax, again.heat, again.bestHeat], [5, 4, 5]);
});

test('a save with a heat above what is open is clamped', () => {
  const store = memStore();
  store.write('meta', { heatMax: 2, heat: 5, bestHeat: 9 });
  const meta = loadMeta(store);
  assert.deepEqual([meta.heatMax, meta.heat, meta.bestHeat], [2, 2, 5]);
});

console.log(`\n${passed} passed`);
