// Ability checks for Hollow Crown (package E7): every effect op runs, four BIBLE abilities written
// as data behave as the BIBLE says, casting rules, and a bad definition fails with its id and path.
// Run: node qa/hollow-crown/ability.test.mjs
import assert from 'node:assert/strict';

const S = await import('../../public/hollow-crown/engine/sim/index.js');
const {
  createSimContext, stepSim, spawnUnit, loadAbilities, runEffects, registerHook, scopeFor, issue,
  applyStatus, statusCount, statusInfo, hasFlag, FLAG, MASK, canCast, setRank, canSee, queueDamage, resolveDamage,
} = S;

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const T = (s) => Math.ceil(s * 30 - 1e-9); // seconds to ticks
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// ---------- four BIBLE abilities as data (BIBLE 4.1, 4.2, 4.5, 4.6) ----------
// Damage type for abilities is arcane (reduced by the 15% base resist).
const BIBLE_STATUSES = [
  { id: 'coal_burn', duration: 3, stack: 'refresh', dispel: 'basic', debuff: true, tickEvery: 1, onTick: [{ op: 'damage', type: 'arcane', amount: 'value' }] },
  { id: 'slow', duration: 2, stack: 'strongest', dispel: 'basic', debuff: true, mods: [{ stat: 'speed', pct: '-value' }] },
  // Fuse Bolt: the bolt sticks, then pops after 0.8 s for 50% more than the hit, in radius 1.5.
  { id: 'fuse', duration: 0.8, stack: 'independent', dispel: 'none', debuff: true,
    onExpire: [{ op: 'area', at: 'target', radius: 1.5, mask: 'enemy', effects: [{ op: 'damage', type: 'arcane', amount: 'value', scale: 1.5 }] }] },
  { id: 'root', duration: 1, stack: 'strongest', dispel: 'basic', debuff: true, flags: ['ROOT'] },
  { id: 'stun', duration: 1, stack: 'strongest', dispel: 'strong', debuff: true, flags: ['STUN'] },
  { id: 'resonating', duration: 3, stack: 'refresh', dispel: 'basic', debuff: true },
];
const BIBLE_ABILITIES = [
  { id: 'shovelful_of_coals', slot: 'Q', target: 'point', range: 7, castPoint: 0.3, backswing: 0.3, cooldown: 9, cost: { mana: 80 }, levels: 3,
    effects: [{ op: 'delay', seconds: 0.4, effects: [{ op: 'area', radius: 2.5, mask: 'enemy', effects: [
      { op: 'damage', type: 'arcane', amount: [70, 120, 170] },
      { op: 'status', id: 'coal_burn', duration: 3, value: [15, 20, 25] },
      { op: 'status', id: 'slow', duration: 2, value: 20 },
    ] }] }] },
  { id: 'fuse_bolt', slot: 'Q', target: 'direction', range: 10, castPoint: 0.25, backswing: 0.3, cooldown: 8, cost: { mana: 70 }, levels: 3,
    effects: [{ op: 'projectile', kind: 'free', speed: 18, radius: 0.4, range: 10, pierce: 0, mask: 'enemy', onHit: [
      { op: 'damage', type: 'arcane', amount: [80, 130, 180] },
      { op: 'status', id: 'fuse', value: [80, 130, 180] },
    ] }] },
  { id: 'root_snare', slot: 'Q', target: 'direction', range: 8, castPoint: 0.3, backswing: 0.3, cooldown: 11, cost: { mana: 80 }, levels: 3,
    effects: [{ op: 'projectile', kind: 'free', speed: 16, radius: 0.6, range: 8, pierce: 0, mask: 'enemy hero', onHit: [
      { op: 'damage', type: 'arcane', amount: [60, 100, 140] },
      { op: 'status', id: 'root', duration: [1.0, 1.3, 1.6] },
      { op: 'pull', distance: 2, seconds: 0.25 },
    ] }] },
  { id: 'echo_note', slot: 'W', target: 'point', range: 9, castPoint: 0.3, backswing: 0.3, cooldown: 11, cost: { mana: 95 }, levels: 3,
    effects: [{ op: 'delay', seconds: 0.6, effects: [{ op: 'area', radius: 2.2, mask: 'enemy', effects: [
      { op: 'damage', type: 'arcane', amount: [90, 150, 210] },
      { op: 'if', test: 'hasStatus', id: 'resonating', then: [{ op: 'status', id: 'stun', duration: 1.0 }, { op: 'dispel', id: 'resonating' }] },
    ] }] }] },
];

// ---------- extra data that touches every op ----------
const OP_STATUSES = [
  { id: 'glass', duration: 4, stack: 'refresh', dispel: 'none', onBreak: [{ op: 'area', at: 'target', radius: 2, mask: 'enemy', effects: [{ op: 'damage', type: 'true', amount: 40 }] }] },
];
const OP_ABILITIES = [
  { id: 'op_zone', target: 'point', effects: [{ op: 'spawnZone', radius: 2, duration: 3, every: 1, mask: 'enemy', effects: [{ op: 'damage', type: 'true', amount: 30 }] }] },
];
const KINDS = {
  hero: { mask: ['UNIT', 'HERO', 'MOVER', 'VISION'], radius: 0.6, mass: 4,
    abilities: ['shovelful_of_coals', 'fuse_bolt', 'root_snare', 'echo_note'],
    stats: { hpMax: 600, manaMax: 400, damage: 50, atkInterval: 1.5, armor: 3, range: 1.6, speed: 5.4, vision: 13, turnRate: 6 } },
  creep: { mask: ['UNIT', 'CREEP', 'MOVER', 'VISION'], radius: 0.5, mass: 1, stats: { hpMax: 420, damage: 20, atkInterval: 1, range: 1.2, speed: 4.5, vision: 8, turnRate: 12 } },
  wisp: { mask: ['UNIT', 'MOVER'], radius: 0.3, mass: 1, stats: { hpMax: 100, speed: 5, turnRate: 12 } },
};
const CONTENT = { abilities: [...BIBLE_ABILITIES, ...OP_ABILITIES], statuses: [...BIBLE_STATUSES, ...OP_STATUSES], kinds: KINDS };
const mk = () => createSimContext({ seed: 3, content: CONTENT });
const step = (ctx, n = 1) => { for (let i = 0; i < n; i++) stepSim(ctx); };
const I = (ctx, id) => ctx.world.idx(id);

function arena(ctx, enemies) {
  const me = spawnUnit(ctx, 'hero', 0, 20, 20);
  const foes = enemies.map(([kind, x, z]) => spawnUnit(ctx, kind, 1, x, z));
  ctx.world.commit();
  for (const id of foes) issue(ctx, id, { type: 'stop' }); // passive targets
  return { me, foes };
}
const hp = (ctx, id) => ctx.world.f.hp[I(ctx, id)];
const lost = (ctx, id) => ctx.world.f.hpMax[I(ctx, id)] - hp(ctx, id);

// ---------- BIBLE abilities ----------
test('Shovelful of Coals: radius 2.5, 0.4 s telegraph, damage per rank, burn and slow', () => {
  for (const rank of [1, 2, 3]) {
    const ctx = mk();
    // in: 0 and 2.4 tiles edge-in from the centre; out: 2.5 + radius + 0.1
    const { me, foes } = arena(ctx, [['hero', 25, 20], ['hero', 25, 22.3], ['hero', 25, 23.2]]);
    setRank(ctx, me, 0, rank);
    const f = ctx.world.f;
    const sp0 = f.speed[I(ctx, foes[0])];
    issue(ctx, me, { type: 'cast', slot: 0, x: 25, z: 20 });
    const castPoint = T(0.3), tele = T(0.4);
    step(ctx, castPoint + tele - 1);
    assert.equal(lost(ctx, foes[0]), 0, 'nothing before the telegraph ends');
    step(ctx, 1);
    const dmg = [70, 120, 170][rank - 1] * 0.85;
    assert.ok(near(lost(ctx, foes[0]), dmg), `rank ${rank} hit ${lost(ctx, foes[0])} vs ${dmg}`);
    assert.ok(near(lost(ctx, foes[1]), dmg), 'edge of the circle is inside');
    assert.equal(lost(ctx, foes[2]), 0, 'outside the circle');
    assert.equal(f.mana[I(ctx, me)], f.manaMax[I(ctx, me)] - 80, 'mana 80');
    assert.equal(S.cooldownLeft(ctx, me, 0), T(9) - tele, 'cooldown 9 s from the cast');
    step(ctx, 1);
    assert.ok(near(f.speed[I(ctx, foes[0])], sp0 * 0.8), 'slowed 20%');
    step(ctx, T(2));
    assert.ok(near(f.speed[I(ctx, foes[0])], sp0), 'slow gone after 2 s');
    step(ctx, T(1.2));
    const burn = [15, 20, 25][rank - 1] * 0.85 * 3;
    assert.ok(near(lost(ctx, foes[0]), dmg + burn), `burn 3 s at ${[15, 20, 25][rank - 1]}/s: ${lost(ctx, foes[0]) - dmg} vs ${burn}`);
    assert.equal(statusCount(ctx, foes[0], 'coal_burn'), 0, 'burn over');
  }
});

test('Fuse Bolt: hits the first enemy only, pops after 0.8 s for 50% more in radius 1.5', () => {
  for (const rank of [1, 2, 3]) {
    const ctx = mk();
    const { me, foes } = arena(ctx, [['creep', 26, 20], ['creep', 28, 20], ['creep', 27, 21.4], ['creep', 26, 24]]);
    setRank(ctx, me, 1, rank);
    issue(ctx, me, { type: 'cast', slot: 1, x: 40, z: 20 });
    const d = [80, 130, 180][rank - 1] * 0.85;
    let hitAt = -1;
    for (let k = 0; k < 60 && hitAt < 0; k++) { step(ctx); if (lost(ctx, foes[0]) > 0) hitAt = ctx.tick; }
    assert.ok(hitAt > 0, 'bolt hit');
    assert.ok(near(lost(ctx, foes[0]), d), 'hit damage');
    assert.equal(lost(ctx, foes[1]), 0, 'stops at the first enemy');
    step(ctx, T(0.8));
    assert.ok(near(lost(ctx, foes[0]), d * 2.5), `pop on the stuck target: ${lost(ctx, foes[0])}`);
    assert.ok(near(lost(ctx, foes[1]), d * 1.5), 'pop 1.5 tiles: 2 tiles centre to centre minus radius');
    assert.ok(near(lost(ctx, foes[2]), d * 1.5), 'pop reaches the side unit');
    assert.equal(lost(ctx, foes[3]), 0, 'outside the pop');
  }
});

test('Root Snare: passes creeps, roots and drags the first hero 2 tiles', () => {
  for (const rank of [1, 2, 3]) {
    const ctx = mk();
    const { me, foes } = arena(ctx, [['creep', 23, 20], ['hero', 26, 20], ['hero', 27.5, 20]]);
    setRank(ctx, me, 2, rank);
    const f = ctx.world.f;
    issue(ctx, me, { type: 'cast', slot: 2, x: 40, z: 20 });
    let hitAt = -1;
    for (let k = 0; k < 60 && hitAt < 0; k++) { step(ctx); if (lost(ctx, foes[1]) > 0) hitAt = ctx.tick; }
    assert.ok(hitAt > 0);
    assert.equal(lost(ctx, foes[0]), 0, 'creep not hit');
    assert.ok(near(lost(ctx, foes[1]), [60, 100, 140][rank - 1] * 0.85));
    assert.equal(lost(ctx, foes[2]), 0, 'first hero only');
    assert.ok(hasFlag(ctx, foes[1], FLAG.ROOT));
    assert.equal(statusInfo(ctx, foes[1], 'root').ticks, T([1.0, 1.3, 1.6][rank - 1]));
    const x0 = 26;
    step(ctx, T(0.25) + 1);
    assert.ok(near(f.x[I(ctx, foes[1])], x0 - 2, 0.05), 'dragged 2 tiles toward the caster: ' + f.x[I(ctx, foes[1])]);
    issue(ctx, foes[1], { type: 'move', x: 40, z: 20 });
    const xr = f.x[I(ctx, foes[1])];
    step(ctx, 5);
    assert.ok(near(f.x[I(ctx, foes[1])], xr, 0.01), 'rooted unit does not walk');
    step(ctx, T([1.0, 1.3, 1.6][rank - 1]));
    assert.ok(!hasFlag(ctx, foes[1], FLAG.ROOT));
  }
});

test('Echo Note: radius 2.2, 0.6 s telegraph, stuns and clears Resonating', () => {
  for (const rank of [1, 2, 3]) {
    const ctx = mk();
    const { me, foes } = arena(ctx, [['hero', 26, 20], ['hero', 26, 22], ['hero', 26, 23.6]]);
    setRank(ctx, me, 3, rank);
    applyStatus(ctx, foes[0], 'resonating', me);
    issue(ctx, me, { type: 'cast', slot: 3, x: 26, z: 20 });
    step(ctx, T(0.3) + T(0.6) - 1);
    assert.equal(lost(ctx, foes[0]), 0, 'telegraph');
    step(ctx, 1);
    const d = [90, 150, 210][rank - 1] * 0.85;
    assert.ok(near(lost(ctx, foes[0]), d));
    assert.ok(near(lost(ctx, foes[1]), d), 'second unit inside');
    assert.equal(lost(ctx, foes[2]), 0, 'outside 2.2');
    assert.ok(hasFlag(ctx, foes[0], FLAG.STUN), 'resonating target stunned');
    assert.equal(statusCount(ctx, foes[0], 'resonating'), 0, 'mark removed');
    assert.ok(!hasFlag(ctx, foes[1], FLAG.STUN), 'unmarked target not stunned');
    assert.equal(statusInfo(ctx, foes[0], 'stun').ticks, T(1.0));
  }
});

// ---------- casting rules ----------
test('canCast reports cooldown, mana, silence and stun; backswing cancels on a move', () => {
  const ctx = mk();
  const { me, foes } = arena(ctx, [['creep', 30, 20]]);
  void foes;
  assert.equal(canCast(ctx, me, 0), 'rank', 'unlearned');
  setRank(ctx, me, 0, 1);
  assert.equal(canCast(ctx, me, 0), true);
  const f = ctx.world.f;
  f.mana[I(ctx, me)] = 10;
  assert.equal(canCast(ctx, me, 0), 'mana');
  f.mana[I(ctx, me)] = 400;
  applyStatus(ctx, me, 'stun', me);
  assert.equal(canCast(ctx, me, 0), 'disabled');
  S.dispel(ctx, me, 'strong');
  // a cast: cast point, then backswing; a move order in the backswing starts moving at once
  issue(ctx, me, { type: 'cast', slot: 0, x: 24, z: 20 });
  step(ctx, T(0.3));
  assert.equal(canCast(ctx, me, 0), 'cooldown');
  assert.equal(S.orderName(ctx, me), 'cast', 'in backswing');
  const x0 = f.x[I(ctx, me)];
  issue(ctx, me, { type: 'move', x: 10, z: 20 });
  step(ctx, 20); // turn about (6 rad/s), then walk
  assert.ok(f.x[I(ctx, me)] < x0, 'moved during what was backswing');
});

// ---------- every op ----------
test('every op runs', () => {
  const ctx = mk();
  const me = spawnUnit(ctx, 'hero', 0, 20, 20);
  const ally = spawnUnit(ctx, 'hero', 0, 18, 20);
  const e1 = spawnUnit(ctx, 'creep', 1, 22, 20), e2 = spawnUnit(ctx, 'creep', 1, 23.5, 20), e3 = spawnUnit(ctx, 'creep', 1, 25, 20);
  const far = spawnUnit(ctx, 'creep', 1, 40, 40);
  ctx.world.commit();
  for (const id of [ally, e1, e2, e3, far]) issue(ctx, id, { type: 'stop' });
  setRank(ctx, me, 0, 1);
  const f = ctx.world.f;
  const run = (effects, o = {}) => runEffects(ctx, effects, scopeFor(ctx, me, { rank: 1, ...o }));
  const ran = new Set();
  const op = (name, fn) => { fn(); ran.add(name); };
  const reset = () => { for (const id of [me, ally, e1, e2, e3, far]) { const i = I(ctx, id); f.hp[i] = f.hpMax[i]; } };

  op('damage', () => { run([{ op: 'damage', type: 'true', amount: 33 }], { target: e1 }); resolveDamage(ctx); assert.equal(lost(ctx, e1), 33); });
  op('heal', () => { run([{ op: 'heal', amount: 20 }], { target: e1 }); resolveDamage(ctx); assert.equal(lost(ctx, e1), 13); reset(); });
  op('status', () => { run([{ op: 'status', id: 'slow', duration: 1, value: 10 }], { target: e1 }); assert.equal(statusCount(ctx, e1, 'slow'), 1); });
  op('dispel', () => { run([{ op: 'dispel', kind: 'basic' }], { target: e1 }); assert.equal(statusCount(ctx, e1, 'slow'), 0); });
  op('area', () => { run([{ op: 'area', at: 'point', radius: 2, mask: 'enemy', effects: [{ op: 'damage', type: 'true', amount: 5 }] }], { x: 22.4, z: 20 }); resolveDamage(ctx);
    assert.deepEqual([lost(ctx, e1), lost(ctx, e2), lost(ctx, e3), lost(ctx, ally)], [5, 5, 0, 0]); reset(); });
  op('line', () => { run([{ op: 'line', length: 4, width: 1, mask: 'enemy', effects: [{ op: 'damage', type: 'true', amount: 5 }] }], { dx: 1, dz: 0 }); resolveDamage(ctx);
    assert.deepEqual([lost(ctx, e1), lost(ctx, e2), lost(ctx, e3)], [5, 5, 5], 'edge of e3 is at 4.5'); reset(); });
  op('cone', () => { run([{ op: 'cone', length: 3.5, angle: 90, mask: 'enemy', effects: [{ op: 'damage', type: 'true', amount: 5 }] }], { dx: 1, dz: 0 }); resolveDamage(ctx);
    assert.deepEqual([lost(ctx, e1), lost(ctx, e2), lost(ctx, e3), lost(ctx, ally)], [5, 5, 0, 0]); reset(); });
  op('projectile', () => {
    let n0 = 0; ctx.world.each(MASK.PROJECTILE, () => n0++);
    run([{ op: 'projectile', kind: 'tracking', speed: 18, onHit: [{ op: 'damage', type: 'true', amount: 7 }] }], { target: e3 });
    ctx.world.commit();
    let n1 = 0; ctx.world.each(MASK.PROJECTILE, () => n1++);
    assert.equal(n1, n0 + 1);
    step(ctx, 20);
    assert.equal(lost(ctx, e3), 7); reset();
  });
  op('shield', () => {
    run([{ op: 'shield', id: 'glass', amount: 50, duration: 4 }], { target: ally });
    queueDamage(ctx, { source: e1, target: ally, amount: 30, type: 'true' }); resolveDamage(ctx);
    assert.equal(lost(ctx, ally), 0, 'absorbed');
    queueDamage(ctx, { source: e1, target: ally, amount: 30, type: 'true' }); resolveDamage(ctx);
    assert.equal(lost(ctx, ally), 10, 'shield broke after 50');
    assert.equal(statusCount(ctx, ally, 'glass'), 0);
    resolveDamage(ctx);
    assert.equal(lost(ctx, e1), 0, 'shards land at the ally, 4 tiles from e1 edge');
    reset();
  });
  op('mana', () => { f.mana[I(ctx, me)] = 100; run([{ op: 'mana', amount: 30 }], { target: me }); assert.equal(f.mana[I(ctx, me)], 130); });
  op('setCooldown', () => { run([{ op: 'setCooldown', slot: 0, seconds: 5 }], { target: me }); assert.equal(S.cooldownLeft(ctx, me, 0), 150);
    run([{ op: 'setCooldown', slot: 0, seconds: 0 }], { target: me }); assert.equal(S.cooldownLeft(ctx, me, 0), 0); });
  op('chain', () => { run([{ op: 'chain', count: 3, radius: 2, mask: 'enemy', effects: [{ op: 'damage', type: 'true', amount: 4 }] }], { target: e1 }); resolveDamage(ctx);
    assert.deepEqual([lost(ctx, e1), lost(ctx, e2), lost(ctx, e3), lost(ctx, far)], [4, 4, 4, 0]); reset(); });
  op('delay', () => { run([{ op: 'delay', seconds: 0.5, effects: [{ op: 'damage', type: 'true', amount: 6 }] }], { target: e1 });
    step(ctx, 14); assert.equal(lost(ctx, e1), 0); step(ctx, 1); assert.equal(lost(ctx, e1), 6); reset(); });
  op('repeat', () => { run([{ op: 'repeat', count: 3, every: 0.5, effects: [{ op: 'damage', type: 'true', amount: 2 }] }], { target: e1 });
    step(ctx, 1); assert.equal(lost(ctx, e1), 2); step(ctx, 31); assert.equal(lost(ctx, e1), 6); step(ctx, 30); assert.equal(lost(ctx, e1), 6); reset(); });
  op('if', () => { run([{ op: 'if', test: 'targetIsHero', then: [{ op: 'damage', type: 'true', amount: 1 }], else: [{ op: 'damage', type: 'true', amount: 2 }] }], { target: e1 });
    run([{ op: 'if', test: 'hpBelow', value: 0.5, then: [{ op: 'damage', type: 'true', amount: 9 }] }], { target: e2 });
    resolveDamage(ctx); assert.equal(lost(ctx, e1), 2); assert.equal(lost(ctx, e2), 0); reset(); });
  op('knock', () => { const x0 = f.x[I(ctx, e3)]; run([{ op: 'knock', distance: 2.5, seconds: 0.3 }], { target: e3 }); step(ctx, 12);
    assert.ok(near(f.x[I(ctx, e3)] - x0, 2.5, 0.01), 'knocked away ' + (f.x[I(ctx, e3)] - x0)); });
  op('pull', () => { const d0 = Math.hypot(f.x[I(ctx, far)] - 20, f.z[I(ctx, far)] - 20); run([{ op: 'pull', distance: 1, seconds: 0.2 }], { target: far }); step(ctx, 8);
    assert.ok(near(d0 - Math.hypot(f.x[I(ctx, far)] - 20, f.z[I(ctx, far)] - 20), 1, 0.01), 'pulled 1 tile toward the caster'); });
  op('dash', () => { const x0 = f.x[I(ctx, me)]; run([{ op: 'dash', distance: 3, seconds: 0.2 }], { dx: 0, dz: 1 }); step(ctx, 8);
    assert.ok(near(f.z[I(ctx, me)] - 20, 3, 0.05)); assert.ok(near(f.x[I(ctx, me)], x0, 0.05)); });
  op('blink', () => { run([{ op: 'blink', range: 4 }], { x: 20, z: 40 }); assert.ok(near(f.z[I(ctx, me)], 27, 1e-9), 'clamped to range'); });
  op('leap', () => { run([{ op: 'leap', seconds: 0.5, onLand: [{ op: 'area', at: 'self', radius: 1, mask: 'enemy', effects: [{ op: 'damage', type: 'true', amount: 3 }] }] }], { x: 40, z: 39 });
    step(ctx, 16); resolveDamage(ctx); assert.ok(near(f.x[I(ctx, me)], 40, 0.15) && near(f.z[I(ctx, me)], 39, 0.15), 'landed at the point'); assert.equal(lost(ctx, far), 3); reset(); });
  op('summon', () => { let n0 = 0; ctx.world.each(MASK.UNIT, () => n0++);
    run([{ op: 'summon', kind: 'wisp', count: 2, duration: 1 }], { x: 30, z: 30 }); ctx.world.commit();
    let n1 = 0; ctx.world.each(MASK.UNIT, () => n1++); assert.equal(n1, n0 + 2);
    step(ctx, 32); let n2 = 0; ctx.world.each(MASK.UNIT, () => n2++); assert.equal(n2, n0, 'summons expire'); });
  op('spawnZone', () => { const ctx2 = ctx; const z0 = lost(ctx2, far);
    run([{ op: 'spawnZone', radius: 2, duration: 3, every: 1, mask: 'enemy', effects: [{ op: 'damage', type: 'true', amount: 10 }] }], { x: 40, z: 40 });
    step(ctx, 100); assert.equal(lost(ctx, far) - z0, 30, 'three pulses'); reset(); });
  op('light', () => { let got = null; ctx.events.on('light', (e) => { got = e; });
    run([{ op: 'light', radius: 6, color: '#ffd36b', duration: 1 }], { x: 30, z: 30 }); ctx.world.commit();
    let n = 0; ctx.world.each(MASK.LIGHT, () => n++); assert.equal(n, 1);
    step(ctx, 31); assert.ok(got && got.radius === 6); n = 0; ctx.world.each(MASK.LIGHT, () => n++); assert.equal(n, 0); });
  op('reveal', () => { const spy = spawnUnit(ctx, 'creep', 1, 60, 60); ctx.world.commit();
    step(ctx, 3); assert.ok(!canSee(ctx, 0, spy), 'not seen before');
    run([{ op: 'reveal', radius: 4, duration: 2 }], { x: 60, z: 60 }); step(ctx, 3); assert.ok(canSee(ctx, 0, spy), 'seen after reveal'); });
  op('hook', () => { let called = 0; registerHook('testHook', (c, scope, o) => { called += o.n; });
    run([{ op: 'hook', name: 'testHook', n: 2 }]); assert.equal(called, 2); });

  const all = ['damage', 'heal', 'status', 'dispel', 'projectile', 'area', 'line', 'cone', 'dash', 'blink', 'knock', 'pull', 'leap',
    'summon', 'spawnZone', 'shield', 'mana', 'setCooldown', 'chain', 'delay', 'repeat', 'if', 'light', 'reveal', 'hook'];
  for (const n of all) assert.ok(ran.has(n), 'op not run: ' + n);
  assert.deepEqual([...S.OPS].sort(), [...all].sort(), 'the op list is exactly the contract list');
});

test('a zone that blocks projectiles stops enemy shots at its wall', () => {
  const ctx = mk();
  const me = spawnUnit(ctx, 'hero', 0, 20, 20);
  const foe = spawnUnit(ctx, 'hero', 1, 30, 20);
  ctx.world.commit();
  issue(ctx, foe, { type: 'hold' });
  runEffects(ctx, [{ op: 'spawnZone', radius: 3, duration: 3, blocksProjectiles: true, effects: [] }], scopeFor(ctx, me, { x: 20, z: 20 }));
  ctx.world.commit();
  S.spawnProjectile(ctx, { kind: 'free', owner: foe, x: 30, z: 20, dx: -1, dz: 0, speed: 18, radius: 0.3, range: 15, pierce: 0, damage: 50, dtype: 'true' });
  S.spawnProjectile(ctx, { kind: 'tracking', owner: foe, target: me, speed: 18, damage: 50, dtype: 'true' });
  step(ctx, 30);
  assert.equal(lost(ctx, me), 0, 'both shots stopped');
});

// ---------- validation ----------
test('a bad definition fails with its id and path', () => {
  const bad = (defs, re) => assert.throws(() => loadAbilities(defs), (e) => { assert.match(e.message, re); return true; });
  bad([{ id: 'oops', target: 'point', effects: [{ op: 'area', radius: 2, effects: [{ op: 'damag', amount: 1 }] }] }], /oops.*effects\[0\]\.effects\[0\]\.op/);
  bad([{ id: 'nofield', target: 'point', effects: [{ op: 'damage', type: 'arcane' }] }], /nofield.*effects\[0\]\.amount/);
  bad([{ id: 'badtype', target: 'unit', effects: [{ op: 'damage', type: 'fire', amount: 10 }] }], /badtype.*effects\[0\]\.type/);
  bad([{ id: 'badtarget', target: 'sideways', effects: [] }], /badtarget.*target/);
  bad([{ id: 'ranks', target: 'none', levels: 3, effects: [{ op: 'damage', type: 'true', amount: [1, 2] }] }], /ranks.*effects\[0\]\.amount/);
  bad({ abilities: [{ id: 'nostatus', target: 'unit', effects: [{ op: 'status', id: 'ghost' }] }], statuses: [] }, /nostatus.*effects\[0\]\.id/);
  bad({ abilities: [], statuses: [{ id: 'st', duration: 1, stack: 'pile' }] }, /st.*stack/);
  bad({ abilities: [], statuses: [{ id: 'st2', duration: 1, stack: 'refresh', onTick: [{ op: 'heal' }] }] }, /st2.*onTick\[0\]\.amount/);
  bad({ statuses: BIBLE_STATUSES, abilities: [{ id: 'deep', target: 'point', effects: [{ op: 'delay', seconds: 1, effects: [{ op: 'if', test: 'hasStatus', id: 'slow', then: [{ op: 'knock' }] }] }] }] }, /deep.*effects\[0\]\.effects\[0\]\.then\[0\]\.distance/);
  bad([{ id: 'dup', target: 'none', effects: [] }, { id: 'dup', target: 'none', effects: [] }], /dup.*duplicate/);
  const ok = loadAbilities({ abilities: BIBLE_ABILITIES, statuses: BIBLE_STATUSES });
  assert.equal(ok.list.length, 4);
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.stack)); process.exitCode = 1; }
}
console.log(`${passed}/${tests.length} ability checks passed`);
