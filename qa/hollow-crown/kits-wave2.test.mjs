// Hero kit checks for the R6 wave (package P6A): Corran, Ysolde, Dace, Hollin, Quill and Lisle (BIBLE 4.12
// to 4.17). Same arena as kits-wave1.test.mjs: one hero at (20, 20), dummies that hold, regen off, the
// real content and kit hooks. Each ability is cast at rank 1 and its main effect is checked: damage on
// the dummy, the status it should carry, a shield or a buff on the right unit, mana and cooldown spent.
// Run: node qa/hollow-crown/kits-wave2.test.mjs
import assert from 'node:assert/strict';

const R = '../../public/hollow-crown/';
const S = await import(R + 'engine/sim/index.js');
const C = await import(R + 'game/content/index.js');
const K = await import(R + 'game/rules/hooks.js');
const { createSimContext, stepSim, spawnUnit, issue, setRank, setBase, recompute, statusInfo, hasFlag, cooldownLeft, FLAG } = S;
const { installHooks, markHero, stepTraits } = K;

const WAVE2 = ['corran', 'ysolde', 'dace', 'hollin', 'quill', 'lisle'];
const tests = [];
let passed = 0;
const test = (name, fn) => tests.push([name, fn]);

const content = C.simContent();
content.kinds = {
  ...content.kinds,
  dummy: { mask: ['UNIT', 'HERO', 'MOVER'], radius: 0.5, mass: 4, stats: { hpMax: 5000, speed: 5, turnRate: 12, damage: 0, atkInterval: 99, range: 0.5, vision: 8 } },
};
const I = (ctx, id) => ctx.world.idx(id);
const f = (ctx) => ctx.world.f;
const lost = (ctx, id) => f(ctx).hpMax[I(ctx, id)] - f(ctx).hp[I(ctx, id)];
const pos = (ctx, id) => [f(ctx).x[I(ctx, id)], f(ctx).z[I(ctx, id)]];
function step(ctx, n = 1) { for (let k = 0; k < n; k++) { stepSim(ctx); stepTraits(ctx); } }
const SLOT = { q: 0, w: 1, e: 2, r: 3 };

function arena(heroId, units) {
  const ctx = createSimContext({ seed: 21, content });
  installHooks(ctx);
  const me = spawnUnit(ctx, heroId, 0, 20, 20);
  const ids = units.map(([kind, team, x, z]) => spawnUnit(ctx, kind, team, x, z));
  ctx.world.commit();
  markHero(ctx, me, heroId);
  for (const id of [me, ...ids]) {
    setBase(ctx, id, 'hpRegen', 0); setBase(ctx, id, 'manaRegen', 0); recompute(ctx, I(ctx, id));
    if (id !== me) issue(ctx, id, { type: 'hold' });
  }
  const cast = [];
  ctx.events.on('cast', (e) => cast.push(e.ability));
  return { ctx, me, ids, cast };
}
function castNow(a, slot, aim = {}) {
  const n0 = a.cast.length;
  issue(a.ctx, a.me, { type: 'cast', slot, ...aim });
  for (let k = 1; k < 120; k++) { step(a.ctx); if (a.cast.length > n0) return k; }
  throw new Error('cast did not go off');
}
const has = (ctx, id, st) => !!statusInfo(ctx, id, st);

// One row per ability: where the dummy stands (team 1 = enemy, 0 = ally), the aim, how long to wait
// after the cast, and what must be true then.
const ROWS = {
  'corran.q': { at: [22, 20], aim: { x: 25, z: 20 }, wait: 0.2, ok: (a, d) => lost(a.ctx, d) > 0 && has(a.ctx, d, 'slow') },
  'corran.w': { at: [30, 20], aim: {}, wait: 0.1, ok: (a) => (statusInfo(a.ctx, a.me, 'corran.anvil')?.shield ?? 0) > 0 },
  'corran.e': { at: [25, 20], aim: { x: 25, z: 20 }, wait: 0.7, ok: (a, d) => lost(a.ctx, d) > 0 && pos(a.ctx, a.me)[0] > 23 },
  'corran.r': { at: [23, 20], aim: {}, wait: 0.1, ok: (a, d) => lost(a.ctx, d) > 0 && hasFlag(a.ctx, d, FLAG.STUN) },
  'ysolde.q': { at: [26, 20], aim: { x: 26, z: 20 }, wait: 0.6, ok: (a, d) => lost(a.ctx, d) > 0 && has(a.ctx, d, 'ysolde.burn') },
  'ysolde.w': { at: [26, 20], aim: { x: 26, z: 20 }, wait: 0.6, ok: (a, d) => lost(a.ctx, d) > 0 && hasFlag(a.ctx, d, FLAG.SILENCE) },
  'ysolde.e': { at: [26, 20], aim: 'unit', wait: 0.1, ok: (a, d) => lost(a.ctx, d) > 0 && has(a.ctx, d, 'ysolde.marked') },
  'ysolde.r': { at: [26, 20], aim: { x: 26, z: 20 }, wait: 2.3, ok: (a, d) => lost(a.ctx, d) > 0 },
  'dace.q': { at: [26, 20], aim: { x: 26, z: 20 }, wait: 0.8, ok: (a, d) => lost(a.ctx, d) > 0 },
  'dace.w': { at: [26, 20], aim: { x: 26, z: 20 }, wait: 1.1, ok: (a, d) => lost(a.ctx, d) > 0 && has(a.ctx, d, 'dace.scalded') },
  'dace.e': { at: [25, 20], aim: { x: 25, z: 20 }, wait: 0.5, ok: (a, d) => pos(a.ctx, a.me)[0] > 23 && has(a.ctx, d, 'slow') },
  'dace.r': { at: [34, 20], aim: { x: 34, z: 20 }, wait: 1.3, ok: (a, d) => lost(a.ctx, d) > 0 && has(a.ctx, d, 'slow') },
  'hollin.q': { at: [24, 20], aim: { x: 24, z: 20 }, wait: 0.1, ok: (a, d) => lost(a.ctx, d) > 0 && hasFlag(a.ctx, d, FLAG.ROOT) },
  'hollin.w': { at: [23, 20], ally: true, aim: 'unit', wait: 0.1, ok: (a, d) => (statusInfo(a.ctx, d, 'hollin.bark')?.shield ?? 0) > 0 },
  'hollin.e': { at: [21.5, 20], aim: {}, wait: 0.1, ok: (a, d) => lost(a.ctx, d) > 0 && has(a.ctx, d, 'slow') },
  'hollin.r': { at: [25, 20], aim: { x: 25, z: 20 }, wait: 0.7, ok: (a, d) => lost(a.ctx, d) > 0 && hasFlag(a.ctx, d, FLAG.ROOT) },
  'quill.q': { at: [24, 20], aim: { x: 24, z: 20 }, wait: 0.1, ok: (a, d) => lost(a.ctx, d) > 0 },
  'quill.w': { at: [30, 20], aim: {}, wait: 0.1, ok: (a) => has(a.ctx, a.me, 'quill.focus') },
  'quill.e': { at: [30, 20], aim: { x: 16, z: 20 }, wait: 0.4, ok: (a) => pos(a.ctx, a.me)[0] < 17 },
  'quill.r': { at: [34, 20], aim: { x: 34, z: 20 }, wait: 0.8, ok: (a, d) => lost(a.ctx, d) > 0 && hasFlag(a.ctx, d, FLAG.STUN) },
  'lisle.q': { at: [25, 20], aim: { x: 25, z: 20 }, wait: 1.1, ok: (a, d) => lost(a.ctx, d) > 0 && has(a.ctx, d, 'lisle.fogged') },
  'lisle.w': { at: [26, 20], aim: { x: 25.5, z: 20 }, wait: 1.0, ok: (a, d) => lost(a.ctx, d) > 0 && Math.abs(pos(a.ctx, d)[0] - 26) > 0.05 },
  'lisle.e': { at: [23, 20], ally: true, aim: 'unit', wait: 0.1, ok: (a, d) => has(a.ctx, d, 'lisle.drift') },
  'lisle.r': { at: [25, 20], aim: { x: 25, z: 20 }, wait: 1.1, ok: (a, d) => lost(a.ctx, d) > 0 && has(a.ctx, d, 'lisle.drowned') },
};

test('sixteen heroes: the six wave-2 heroes are in the roster with four slots, a trait and a pose rig', () => {
  assert.equal(C.HERO_IDS.length, 16);
  for (const h of WAVE2) {
    const H = C.HEROES[h];
    assert.ok(H, h);
    for (const s of ['Q', 'W', 'E', 'R']) assert.ok(C.ABILITY_BY_ID[H.slots[s]], `${h} ${s}`);
    assert.ok(H.traitStatus && content.statuses.some((st) => st.id === H.traitStatus), `${h} trait status ${H.traitStatus}`);
    assert.equal(H.rig, `heroes-3#${h}`);
  }
  const by = (fac) => C.HERO_IDS.filter((x) => C.HEROES[x].faction === fac).length;
  assert.equal(by('emberhold'), 8); assert.equal(by('veilwood'), 8);
});

test('Thick Bark returns 16 once per enemy melee or ranged attack, never on spells or friendly hits', () => {
  const { ctx, me, ids: [melee, ranged, ally] } = arena('hollin', [['hollin', 1, 21, 20], ['dummy', 1, 25, 20], ['dummy', 0, 22, 20]]);
  markHero(ctx, melee, 'hollin');
  recompute(ctx, I(ctx, melee));
  const { ATTACK, MELEE, ABILITY } = S.DMG;
  const hit = (source, flags, amount) => S.queueDamage(ctx, { source, target: me, flags, amount, type: 'true' });
  hit(melee, ATTACK | MELEE, 30);
  hit(ranged, ATTACK, 150);
  hit(ranged, ABILITY, 20);
  hit(ally, ATTACK, 10);
  S.resolveDamage(ctx);
  assert.equal(lost(ctx, melee), 16);
  assert.equal(lost(ctx, ranged), 16);
  assert.equal(lost(ctx, ally), 0);
  assert.equal(lost(ctx, me), 210, 'return damage never triggers another return');
});

for (const [id, row] of Object.entries(ROWS)) {
  test(`${id}: rank 1 lands (mana and cooldown spent, effect on the right unit)`, () => {
    const hero = id.split('.')[0], slot = SLOT[id.split('.')[1]];
    const a = arena(hero, [['dummy', row.ally ? 0 : 1, row.at[0], row.at[1]]]);
    const d = a.ids[0];
    setRank(a.ctx, a.me, slot, 1);
    const m0 = f(a.ctx).mana[I(a.ctx, a.me)];
    castNow(a, slot, row.aim === 'unit' ? { target: d } : row.aim);
    step(a.ctx, Math.ceil(row.wait * 30));
    const spent = m0 - f(a.ctx).mana[I(a.ctx, a.me)];
    const cost = C.ABILITY_BY_ID[id].cost.mana;
    assert.ok(Math.abs(spent - (Array.isArray(cost) ? cost[0] : cost)) < 0.5, `${id} mana spent ${spent}`);
    assert.ok(cooldownLeft(a.ctx, a.me, slot) > 0, `${id} on cooldown`);
    assert.ok(row.ok(a, d), `${id} effect (dummy lost ${lost(a.ctx, d).toFixed(0)})`);
  });
}

for (const [name, fn] of tests) {
  try { fn(); passed++; console.log(`ok   ${name}`); } catch (e) { console.log(`FAIL ${name}\n     ${String(e.message).split('\n').join('\n     ')}`); }
}
console.log(`${passed}/${tests.length} wave-2 kit checks passed`);
process.exitCode = passed === tests.length ? 0 : 1;
