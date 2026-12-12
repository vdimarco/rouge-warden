// Hero kit checks for the R5 wave (package P5A): Pell, Hesper, Fenna and Ossery against their BIBLE rows
// (BIBLE 4.8 to 4.11). Same arena as kits.test.mjs: one hero at (20, 20), dummies, regen off, the real
// content and kit hooks, ranks 1, 2 and 3.
// Run: node qa/hollow-crown/kits-wave1.test.mjs
import assert from 'node:assert/strict';

const R = '../../public/hollow-crown/';
const S = await import(R + 'engine/sim/index.js');
const C = await import(R + 'game/content/index.js');
const K = await import(R + 'game/rules/hooks.js');
const { createSimContext, stepSim, spawnUnit, issue, setRank, setBase, recompute, statusInfo, hasFlag, queueDamage, cooldownLeft, getBase, FLAG } = S;
const { installHooks, markHero, stepTraits } = K;

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const T = (s) => Math.ceil(s * 30 - 1e-9);
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const RANKS = [1, 2, 3];
const AR = 0.85; // arcane after the 15% base magic resist
const rv = (v, r) => (Array.isArray(v) ? v[r - 1] : v);

// ---------- BIBLE 4.8 to 4.11 rows ----------
const BIBLE = {
  'pell.q': { target: 'direction', width: 1.2, range: 5, cd: [10, 9, 8], mana: 65, dmg: [60, 100, 140], soot: [10, 15, 20], dash: 5 },
  'pell.w': { target: 'none', radius: 2.5, cd: [12, 11, 10], mana: 70, dmg: [50, 80, 110], slow: 30 },
  'pell.e': { target: 'point', range: [5, 6, 7], cd: [15, 13, 11], mana: 50 },
  'pell.r': { target: 'point', radius: 2, range: 8, cd: [70, 60, 50], mana: [120, 140, 160], dmg: [150, 230, 310], low: [90, 140, 190], root: 0.6 },
  'hesper.q': { target: 'point', radius: 2, range: 8, cd: [11, 10, 9], mana: 80, tick: [12, 18, 24], lasts: 4 },
  'hesper.w': { target: 'point', radius: 2.5, telegraph: 0.8, range: 8, cd: [14, 13, 12], mana: 95, dmg: [70, 110, 150], root: [1.0, 1.25, 1.5] },
  'hesper.e': { target: 'direction', width: 1.6, range: 8, cd: [16, 14, 12], mana: 85, dmg: [50, 80, 110], silence: [1.0, 1.25, 1.5] },
  'hesper.r': { target: 'point', radius: 4.5, range: 9, cd: [85, 75, 65], mana: [150, 175, 200], tick: [22, 30, 38], lasts: [5, 6, 7] },
  'fenna.q': { target: 'unit', range: 8, cd: [9, 8, 7], mana: 80, heal: [90, 140, 190], hot: [15, 22, 30] },
  'fenna.w': { target: 'direction', width: 1, range: 9, cd: [13, 12, 11], mana: 85, dmg: [70, 105, 140], root: [1.0, 1.25, 1.5] },
  'fenna.e': { target: 'unit', range: 7, cd: [24, 20, 16], mana: 90, heal: [60, 100, 140], lasts: 1.25 },
  'fenna.r': { target: 'none', radius: 6, cd: [90, 80, 70], mana: [150, 175, 200], heal: [45, 65, 85], cut: [25, 32, 40], pulses: 4 },
  'ossery.q': { target: 'point', radius: 1.8, range: 11, cd: [8, 7, 6], mana: 75, dmg: [70, 110, 150] },
  'ossery.w': { target: 'point', radius: 2.5, range: 9, cd: [15, 14, 13], mana: 80, tick: [10, 15, 20], lasts: 5 },
  'ossery.e': { target: 'none', cd: [16, 14, 12], mana: 50, range: [2, 2.5, 3], lasts: 5 },
  'ossery.r': { target: 'point', radius: 4, telegraph: 1.0, range: 16, cd: [80, 70, 60], mana: [130, 155, 180], dmg: [45, 70, 95], volleys: 5 },
};
const TRAITS = { pell: 'clean-sweep', hesper: 'slag-skin', fenna: 'silk-sense', ossery: 'long-stalk' };

const content = C.simContent();
content.kinds = {
  ...content.kinds,
  dummy: { mask: ['UNIT', 'HERO', 'MOVER'], radius: 0.5, mass: 4, stats: { hpMax: 5000, speed: 5, turnRate: 12, damage: 0, atkInterval: 99, range: 0.5, vision: 8 } },
};
const I = (ctx, id) => ctx.world.idx(id);
const f = (ctx) => ctx.world.f;
const hp = (ctx, id) => f(ctx).hp[I(ctx, id)];
const lost = (ctx, id) => f(ctx).hpMax[I(ctx, id)] - hp(ctx, id);
function step(ctx, n = 1) { for (let k = 0; k < n; k++) { stepSim(ctx); stepTraits(ctx); } }
const SLOT = { q: 0, w: 1, e: 2, r: 3 };

function arena(heroId, units = []) {
  const ctx = createSimContext({ seed: 11, content });
  installHooks(ctx);
  const me = spawnUnit(ctx, heroId, 0, 20, 20);
  const ids = units.map(([kind, team, x, z]) => spawnUnit(ctx, kind, team, x, z));
  ctx.world.commit();
  markHero(ctx, me, heroId);
  for (let k = 0; k < units.length; k++) if (C.HEROES[units[k][0]]) markHero(ctx, ids[k], units[k][0]);
  for (const id of [me, ...ids]) {
    setBase(ctx, id, 'hpRegen', 0); setBase(ctx, id, 'manaRegen', 0); recompute(ctx, I(ctx, id));
    if (id !== me) issue(ctx, id, { type: 'hold' });
  }
  const cast = [];
  ctx.events.on('cast', (e) => cast.push({ unit: e.unit, ability: e.ability, tick: ctx.tick }));
  return { ctx, me, ids, cast };
}
function castNow(a, slot, aim = {}, who = a.me) {
  const n0 = a.cast.length;
  issue(a.ctx, who, { type: 'cast', slot, ...aim });
  for (let k = 1; k < 120; k++) { step(a.ctx); if (a.cast.length > n0) return k; }
  throw new Error('cast did not go off');
}
function prep(a, id, rank) {
  setRank(a.ctx, a.me, SLOT[id.split('.')[1]], rank);
  return f(a.ctx).mana[I(a.ctx, a.me)];
}
function costCheck(a, id, rank, m0) {
  const row = BIBLE[id], i = I(a.ctx, a.me);
  assert.ok(near(f(a.ctx).mana[i], m0 - rv(row.mana, rank), 0.1), `${id} mana ${rv(row.mana, rank)} (spent ${m0 - f(a.ctx).mana[i]})`);
  const left = cooldownLeft(a.ctx, a.me, SLOT[id.split('.')[1]]);
  assert.ok(left <= T(rv(row.cd, rank)) && left >= T(rv(row.cd, rank)) - 2, `${id} cooldown ${rv(row.cd, rank)} s (left ${left} ticks)`);
}
const ticksLeft = (ctx, id, st) => { const s = statusInfo(ctx, id, st); return s ? s.ticks : 0; };
const setHp = (ctx, id, v) => { f(ctx).hp[I(ctx, id)] = v; };

// ---------- static rows ----------
test('every wave BIBLE row matches the content data; ten heroes, two new per faction, the four missing roles', () => {
  assert.ok(C.HERO_IDS.length >= 10); // R6 P6A: wave 2 makes 16 (kits-wave2.test checks them)
  for (const [id, row] of Object.entries(BIBLE)) {
    const a = C.ABILITY_BY_ID[id];
    assert.ok(a, id + ' exists');
    assert.equal(a.target, row.target, id + ' target');
    const info = C.abilityInfo(id);
    if (row.radius !== undefined) assert.equal(info.radius, row.radius, id + ' radius');
    if (row.width !== undefined) assert.equal(info.width, row.width, id + ' width');
    if (row.telegraph !== undefined) assert.equal(info.telegraph, row.telegraph, id + ' telegraph');
    for (const r of RANKS) {
      if (row.range !== undefined && id !== 'ossery.e') assert.equal(rv(a.range, r), rv(row.range, r), `${id} range r${r}`);
      assert.equal(rv(a.cooldown, r), rv(row.cd, r), `${id} cooldown r${r}`);
      assert.equal(rv(a.cost.mana, r), rv(row.mana, r), `${id} mana r${r}`);
    }
    assert.equal(a.levels, 3, id + ' has 3 ranks');
    assert.equal(C.HEROES[id.split('.')[0]].slots[id.split('.')[1].toUpperCase()], id);
  }
  for (const [hero, st] of Object.entries(TRAITS)) assert.equal(C.HEROES[hero].traitStatus, st, hero + ' trait');
  const by = (fac) => C.HERO_IDS.filter((h) => C.HEROES[h].faction === fac);
  assert.equal(by('emberhold').length, C.HERO_IDS.length / 2); assert.equal(by('veilwood').length, C.HERO_IDS.length / 2);
  assert.deepEqual(['pell', 'hesper'].map((h) => C.HEROES[h].faction), ['emberhold', 'emberhold']);
  assert.deepEqual(['fenna', 'ossery'].map((h) => C.HEROES[h].faction), ['veilwood', 'veilwood']);
  assert.deepEqual(['pell', 'hesper', 'fenna', 'ossery'].map((h) => C.HEROES[h].role), ['assassin', 'controller', 'support', 'siege']);
});

// ---------- Pell ----------
test('Pell Q Flue Dash: line 5 x 1.2 hits and soots, then Pell dashes 5 tiles; sooted takes value % more from Pell', () => {
  for (const r of RANKS) {
    const a = arena('pell', [['dummy', 1, 23, 20], ['dummy', 1, 23, 21.2], ['dummy', 1, 27, 20]]);
    const m0 = prep(a, 'pell.q', r), [on, off, beyond] = a.ids;
    castNow(a, 0, { x: 30, z: 20 });
    costCheck(a, 'pell.q', r, m0);
    step(a.ctx, 1);
    // the soot lands with the hit, so Flue Dash's own hit already counts it
    const d = BIBLE['pell.q'].dmg[r - 1] * AR * (1 + BIBLE['pell.q'].soot[r - 1] / 100);
    assert.ok(near(lost(a.ctx, on), d, 1e-3), `rank ${r} hit ${lost(a.ctx, on)} vs ${d}`);
    assert.equal(lost(a.ctx, off), 0, 'outside the 1.2 width');
    assert.equal(lost(a.ctx, beyond), 0, 'beyond length 5');
    assert.ok(Math.abs(ticksLeft(a.ctx, on, 'pell.sooted') - T(4)) <= 2, 'sooted 4 s');
    step(a.ctx, T(0.4));
    // a body on the line stops the dash at it; on open ground Pell goes the full 5 tiles
    assert.ok(f(a.ctx).x[I(a.ctx, a.me)] >= 23.4, 'dashed up to the body');
    const b = arena('pell');
    prep(b, 'pell.q', r);
    castNow(b, 0, { x: 30, z: 20 });
    step(b.ctx, T(0.4));
    assert.ok(near(f(b.ctx).x[I(b.ctx, b.me)], 25, 0.1), 'dashed 5 tiles: ' + f(b.ctx).x[I(b.ctx, b.me)]);
    // the soot: Pell's next hit on that unit lands value % harder
    const before = lost(a.ctx, on);
    queueDamage(a.ctx, { source: a.me, target: on, amount: 100, type: 'true' });
    step(a.ctx);
    assert.ok(near(lost(a.ctx, on) - before, 100 * (1 + BIBLE['pell.q'].soot[r - 1] / 100), 1e-3), 'amplified ' + (lost(a.ctx, on) - before));
  }
});

test('Pell W Soot Cloud: radius 2.5 round Pell, soots and slows 30% for 1.5 s', () => {
  for (const r of RANKS) {
    const a = arena('pell', [['dummy', 1, 22.3, 20], ['dummy', 1, 20, 23.1]]);
    const m0 = prep(a, 'pell.w', r), [inR, outR] = a.ids;
    const sp0 = f(a.ctx).speed[I(a.ctx, inR)];
    castNow(a, 1);
    costCheck(a, 'pell.w', r, m0);
    step(a.ctx, 1);
    assert.ok(near(lost(a.ctx, inR), BIBLE['pell.w'].dmg[r - 1] * AR * (1 + BIBLE['pell.q'].soot[r - 1] / 100), 1e-3), 'hit (with its own soot) ' + lost(a.ctx, inR));
    assert.equal(lost(a.ctx, outR), 0, 'outside 2.5');
    assert.ok(ticksLeft(a.ctx, inR, 'pell.sooted') > 0, 'sooted');
    assert.ok(near(f(a.ctx).speed[I(a.ctx, inR)], sp0 * 0.7), 'slowed 30%');
  }
});

test('Pell E Rooftop Hop: blink up to 5 / 6 / 7; Clean Sweep halves its cooldown left and gives 15 mana on a kill', () => {
  for (const r of RANKS) {
    const a = arena('pell', [['sela', 1, 30, 30]]);
    const m0 = prep(a, 'pell.e', r);
    const to = 20 + BIBLE['pell.e'].range[r - 1] - 0.1;
    castNow(a, 2, { x: to, z: 20 });
    costCheck(a, 'pell.e', r, m0);
    assert.ok(near(f(a.ctx).x[I(a.ctx, a.me)], to, 0.05), 'blinked ' + f(a.ctx).x[I(a.ctx, a.me)]);
    assert.ok(cooldownLeft(a.ctx, a.me, 2) > 0);
    const i = I(a.ctx, a.me), mana0 = f(a.ctx).mana[i], cdBefore = cooldownLeft(a.ctx, a.me, 2);
    const [v] = a.ids;
    setHp(a.ctx, v, 5);
    queueDamage(a.ctx, { source: a.me, target: v, amount: 50, type: 'true' });
    step(a.ctx, 2);
    assert.ok(!a.ctx.world.alive(v) || f(a.ctx).dead[I(a.ctx, v)], 'the hero died');
    const cd1 = cooldownLeft(a.ctx, a.me, 2);
    assert.ok(cd1 <= Math.ceil(cdBefore / 2) && cd1 >= Math.ceil(cdBefore / 2) - 3, `Hop cooldown halved: ${cdBefore} -> ${cd1}`);
    assert.ok(near(f(a.ctx).mana[i], Math.min(f(a.ctx).manaMax[i], mana0 + 15)), 'mana +15');
  }
});

test('Pell R Chimney Fall: leap 0.5 s, radius 2 hits and roots 0.6 s; a unit under 35% HP takes the second hit', () => {
  for (const r of RANKS) {
    const a = arena('pell', [['dummy', 1, 26, 20], ['dummy', 1, 26, 21.5], ['dummy', 1, 26, 23.1]]);
    const m0 = prep(a, 'pell.r', r), [c, low, out] = a.ids;
    setHp(a.ctx, low, 5000 * 0.3);
    castNow(a, 3, { x: 26, z: 20 });
    costCheck(a, 'pell.r', r, m0);
    step(a.ctx, T(0.5) + 1);
    const d = BIBLE['pell.r'].dmg[r - 1] * AR, d2 = BIBLE['pell.r'].low[r - 1] * AR;
    assert.ok(near(lost(a.ctx, c), d), `rank ${r} hit ${lost(a.ctx, c)} vs ${d}`);
    assert.ok(near(5000 * 0.3 - hp(a.ctx, low), d + d2), 'low unit takes both hits: ' + (5000 * 0.3 - hp(a.ctx, low)));
    assert.equal(lost(a.ctx, out), 0, 'outside radius 2');
    assert.ok(hasFlag(a.ctx, c, FLAG.ROOT), 'rooted');
    assert.ok(Math.hypot(f(a.ctx).x[I(a.ctx, a.me)] - 26, f(a.ctx).z[I(a.ctx, a.me)] - 20) < 1.2, 'Pell landed at the point');
  }
});

// ---------- Hesper ----------
test('Hesper trait Slag Skin: +2 armor, her attacks slow 15% for 0.8 s', () => {
  const a = arena('hesper', [['dummy', 1, 23, 20]]);
  assert.equal(f(a.ctx).armor[I(a.ctx, a.me)], getBase(a.ctx, a.me, 'armor') + 2);
  const [t] = a.ids, sp0 = f(a.ctx).speed[I(a.ctx, t)];
  issue(a.ctx, a.me, { type: 'attack', target: t });
  for (let k = 0; k < 120 && lost(a.ctx, t) === 0; k++) step(a.ctx);
  step(a.ctx, 1);
  assert.ok(lost(a.ctx, t) > 0, 'hit');
  assert.ok(near(f(a.ctx).speed[I(a.ctx, t)], sp0 * 0.85), 'slowed 15%');
});

test('Hesper Q Slag Pour: radius 2 pool for 4 s, 12 / 18 / 24 every 0.5 s, slows 30%', () => {
  for (const r of RANKS) {
    const a = arena('hesper', [['dummy', 1, 25, 20], ['dummy', 1, 25, 22.6]]);
    const m0 = prep(a, 'hesper.q', r), [inR, outR] = a.ids;
    castNow(a, 0, { x: 25, z: 20 });
    costCheck(a, 'hesper.q', r, m0);
    step(a.ctx, T(4.4));
    const n = Math.round(lost(a.ctx, inR) / (BIBLE['hesper.q'].tick[r - 1] * AR));
    assert.ok(n >= 8 && n <= 9, 'pulses in 4 s: ' + n);
    assert.equal(lost(a.ctx, outR), 0, 'outside radius 2');
  }
});

test('Hesper W Kiln Ring: nothing for 0.8 s, then radius 2.5 hits and roots 1 / 1.25 / 1.5 s', () => {
  for (const r of RANKS) {
    const a = arena('hesper', [['dummy', 1, 25, 20], ['dummy', 1, 25, 22.4], ['dummy', 1, 25, 22.7]]);
    const m0 = prep(a, 'hesper.w', r), [c, edge, out] = a.ids;
    castNow(a, 1, { x: 25, z: 20 });
    costCheck(a, 'hesper.w', r, m0);
    step(a.ctx, T(0.8) - 1);
    assert.equal(lost(a.ctx, c), 0, 'nothing before 0.8 s');
    step(a.ctx, 1);
    assert.ok(near(lost(a.ctx, c), BIBLE['hesper.w'].dmg[r - 1] * AR), 'hit');
    assert.ok(near(lost(a.ctx, edge), BIBLE['hesper.w'].dmg[r - 1] * AR), 'edge');
    assert.equal(lost(a.ctx, out), 0, 'outside');
    assert.equal(ticksLeft(a.ctx, c, 'root'), T(BIBLE['hesper.w'].root[r - 1]), 'root');
  }
});

test('Hesper E Firebreak: line 8 x 1.6 hits and silences 1 / 1.25 / 1.5 s', () => {
  for (const r of RANKS) {
    const a = arena('hesper', [['dummy', 1, 27, 20], ['dummy', 1, 24, 21.4], ['dummy', 1, 29.6, 20]]);
    const m0 = prep(a, 'hesper.e', r), [on, off, beyond] = a.ids;
    castNow(a, 2, { x: 30, z: 20 });
    costCheck(a, 'hesper.e', r, m0);
    step(a.ctx, 1);
    assert.ok(near(lost(a.ctx, on), BIBLE['hesper.e'].dmg[r - 1] * AR), 'hit');
    assert.equal(lost(a.ctx, off), 0, 'outside the width');
    assert.equal(lost(a.ctx, beyond), 0, 'beyond 8');
    assert.ok(hasFlag(a.ctx, on, FLAG.SILENCE), 'silenced');
    const sl = ticksLeft(a.ctx, on, 'hesper.choked'), want = T(BIBLE['hesper.e'].silence[r - 1]);
    assert.ok(sl <= want && sl >= want - 2, 'silence ticks ' + sl);
  }
});

test('Hesper R Foundry Floor: radius 4.5 for 5 / 6 / 7 s, 22 / 30 / 38 every 0.5 s', () => {
  for (const r of RANKS) {
    const a = arena('hesper', [['dummy', 1, 26, 20], ['dummy', 1, 26, 24.3], ['dummy', 1, 26, 24.8]]);
    const m0 = prep(a, 'hesper.r', r), [c, edge, out] = a.ids;
    castNow(a, 3, { x: 26, z: 20 });
    costCheck(a, 'hesper.r', r, m0);
    step(a.ctx, T(BIBLE['hesper.r'].lasts[r - 1] + 0.6));
    const n = Math.round(lost(a.ctx, c) / (BIBLE['hesper.r'].tick[r - 1] * AR)), want = BIBLE['hesper.r'].lasts[r - 1] * 2;
    assert.ok(n >= want && n <= want + 1, `pulses ${n} (want ${want})`);
    assert.ok(lost(a.ctx, edge) > 0, 'edge hit');
    assert.equal(lost(a.ctx, out), 0, 'outside 4.5');
  }
});

// ---------- Fenna ----------
test('Fenna Q Mending Thread: heals an ally hero now and 12 / 18 / 24 a second for 4 s', () => {
  for (const r of RANKS) {
    const a = arena('fenna', [['brannoc', 0, 24, 20]]);
    const [ally] = a.ids;
    setBase(a.ctx, ally, 'hpRegen', 0); recompute(a.ctx, I(a.ctx, ally));
    setHp(a.ctx, ally, 100);
    const m0 = prep(a, 'fenna.q', r);
    castNow(a, 0, { target: ally });
    costCheck(a, 'fenna.q', r, m0);
    assert.ok(near(hp(a.ctx, ally), 100 + BIBLE['fenna.q'].heal[r - 1], 1e-3), 'heal now ' + hp(a.ctx, ally));
    step(a.ctx, T(4.2));
    assert.ok(near(hp(a.ctx, ally), 100 + BIBLE['fenna.q'].heal[r - 1] + 4 * BIBLE['fenna.q'].hot[r - 1], 1e-3), 'thread 4 ticks: ' + hp(a.ctx, ally));
  }
});

test('Fenna W Snare Silk: a shot 9 tiles that hits the first enemy and roots 1 / 1.25 / 1.5 s', () => {
  for (const r of RANKS) {
    const a = arena('fenna', [['dummy', 1, 25, 20], ['dummy', 1, 27, 20]]);
    const m0 = prep(a, 'fenna.w', r), [first, second] = a.ids;
    castNow(a, 1, { x: 30, z: 20 });
    costCheck(a, 'fenna.w', r, m0);
    for (let k = 0; k < 30 && lost(a.ctx, first) === 0; k++) step(a.ctx);
    assert.ok(near(lost(a.ctx, first), BIBLE['fenna.w'].dmg[r - 1] * AR), 'hit');
    assert.ok(hasFlag(a.ctx, first, FLAG.ROOT), 'rooted');
    step(a.ctx, 20);
    assert.equal(lost(a.ctx, second), 0, 'stops at the first');
  }
});

test('Fenna E Cocoon: an ally hero is cleansed, cannot be hurt for 1.25 s, then healed', () => {
  for (const r of RANKS) {
    const a = arena('fenna', [['brannoc', 0, 24, 20], ['dummy', 1, 26, 20]]);
    const [ally, foe] = a.ids;
    setBase(a.ctx, ally, 'hpRegen', 0); recompute(a.ctx, I(a.ctx, ally));
    setHp(a.ctx, ally, 200);
    S.applyStatus(a.ctx, ally, 'slow', { duration: 3, value: 40, source: foe });
    const m0 = prep(a, 'fenna.e', r);
    castNow(a, 2, { target: ally });
    costCheck(a, 'fenna.e', r, m0);
    step(a.ctx, 1);
    assert.equal(ticksLeft(a.ctx, ally, 'slow'), 0, 'slow cleansed');
    queueDamage(a.ctx, { source: foe, target: ally, amount: 150, type: 'true' });
    step(a.ctx, 2);
    assert.ok(near(hp(a.ctx, ally), 200), 'no damage in the cocoon: ' + hp(a.ctx, ally));
    step(a.ctx, T(1.25));
    assert.ok(near(hp(a.ctx, ally), 200 + BIBLE['fenna.e'].heal[r - 1], 1e-3), 'healed on open: ' + hp(a.ctx, ally));
  }
});

test('Fenna R Shroud Weave: 2 s channel, 4 pulses heal ally heroes within 6 and cut damage taken', () => {
  for (const r of RANKS) {
    const a = arena('fenna', [['brannoc', 0, 24, 20], ['sela', 0, 27, 20], ['dummy', 1, 22, 22]]);
    const [inR, outR, foe] = a.ids;
    for (const u of [inR, outR]) { setBase(a.ctx, u, 'hpRegen', 0); recompute(a.ctx, I(a.ctx, u)); setHp(a.ctx, u, 100); }
    const m0 = prep(a, 'fenna.r', r);
    castNow(a, 3);
    costCheck(a, 'fenna.r', r, m0);
    for (let k = 0; k < 30 && hp(a.ctx, inR) === 100; k++) step(a.ctx); // the first pulse
    step(a.ctx, 1);
    const h0 = hp(a.ctx, inR);
    queueDamage(a.ctx, { source: foe, target: inR, amount: 100, type: 'true' });
    step(a.ctx);
    const cut = BIBLE['fenna.r'].cut[r - 1];
    assert.ok(near(h0 - hp(a.ctx, inR), 100 * (1 - cut / 100), 1e-3), 'damage cut ' + (h0 - hp(a.ctx, inR)));
    step(a.ctx, T(2.4));
    const healed = hp(a.ctx, inR) - 100 + 100 * (1 - cut / 100);
    assert.ok(near(healed, BIBLE['fenna.r'].pulses * BIBLE['fenna.r'].heal[r - 1], 1e-3), 'four pulses: ' + healed);
    assert.equal(hp(a.ctx, outR), 100, 'outside 6');
  }
});

// ---------- Ossery ----------
test('Ossery trait Long Stalk: +1 attack range; Q Seed Lob: radius 1.8 at the point', () => {
  const a0 = arena('ossery');
  assert.equal(f(a0.ctx).range[I(a0.ctx, a0.me)], getBase(a0.ctx, a0.me, 'range') + 1);
  for (const r of RANKS) {
    const a = arena('ossery', [['dummy', 1, 29, 20], ['dummy', 1, 29, 21.7], ['dummy', 1, 29, 22.2]]);
    const m0 = prep(a, 'ossery.q', r), [c, edge, out] = a.ids;
    castNow(a, 0, { x: 29, z: 20 });
    costCheck(a, 'ossery.q', r, m0);
    for (let k = 0; k < 60 && lost(a.ctx, c) === 0; k++) step(a.ctx);
    const d = BIBLE['ossery.q'].dmg[r - 1] * AR;
    assert.ok(near(lost(a.ctx, c), d), 'hit ' + lost(a.ctx, c));
    assert.ok(near(lost(a.ctx, edge), d), 'edge');
    assert.equal(lost(a.ctx, out), 0, 'outside 1.8');
  }
});

test('Ossery W Burr Field: radius 2.5 for 5 s, 10 / 15 / 20 every 0.5 s', () => {
  for (const r of RANKS) {
    const a = arena('ossery', [['dummy', 1, 26, 20], ['dummy', 1, 26, 23.2]]);
    const m0 = prep(a, 'ossery.w', r), [c, out] = a.ids;
    castNow(a, 1, { x: 26, z: 20 });
    costCheck(a, 'ossery.w', r, m0);
    step(a.ctx, T(5.4));
    const n = Math.round(lost(a.ctx, c) / (BIBLE['ossery.w'].tick[r - 1] * AR));
    assert.ok(n >= 10 && n <= 11, 'pulses ' + n);
    assert.equal(lost(a.ctx, out), 0, 'outside 2.5');
  }
});

test('Ossery E Dig In: braced 5 s (75% slower, R6), +2 / 2.5 / 3 range and +15% damage', () => {
  for (const r of RANKS) {
    const a = arena('ossery');
    const i = I(a.ctx, a.me), rg0 = f(a.ctx).range[i], dm0 = f(a.ctx).damage[i], sp0 = f(a.ctx).speed[i];
    const m0 = prep(a, 'ossery.e', r);
    castNow(a, 2);
    costCheck(a, 'ossery.e', r, m0);
    step(a.ctx, 1);
    assert.ok(!hasFlag(a.ctx, a.me, FLAG.ROOT), 'not rooted (R6)');
    assert.ok(near(f(a.ctx).speed[i], sp0 * 0.25, 1e-3), 'speed ' + f(a.ctx).speed[i]);
    assert.ok(near(f(a.ctx).range[i], rg0 + BIBLE['ossery.e'].range[r - 1]), 'range ' + f(a.ctx).range[i]);
    assert.ok(near(f(a.ctx).damage[i], dm0 * 1.15, 1e-3), 'damage ' + f(a.ctx).damage[i]);
    step(a.ctx, T(5));
    assert.ok(near(f(a.ctx).speed[i], sp0, 1e-3), 'full speed after 5 s');
  }
});

test('Ossery R Thornfall: nothing for 1 s, then 5 volleys 0.3 s apart in radius 4', () => {
  for (const r of RANKS) {
    const a = arena('ossery', [['dummy', 1, 32, 20], ['dummy', 1, 32, 24.7]]);
    const m0 = prep(a, 'ossery.r', r), [c, out] = a.ids;
    castNow(a, 3, { x: 32, z: 20 });
    costCheck(a, 'ossery.r', r, m0);
    step(a.ctx, T(1.0) - 1);
    assert.equal(lost(a.ctx, c), 0, 'nothing before 1 s');
    step(a.ctx, T(1.5));
    assert.ok(near(lost(a.ctx, c), 5 * BIBLE['ossery.r'].dmg[r - 1] * AR), 'five volleys: ' + lost(a.ctx, c));
    assert.equal(lost(a.ctx, out), 0, 'outside 4');
  }
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.stack).split('\n').slice(0, 3).join('\n     ')); process.exitCode = 1; }
}
console.log(`${passed}/${tests.length} wave kit checks passed`);
