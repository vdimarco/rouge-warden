// Match rule checks for Hollow Crown (package G3): waves, scaling, structures, Hold Fast, camps, Mirefin,
// Cindermaw, gold and XP, respawn, the shop, the finishing rule, the hard stop and vision (BIBLE 5 to 7, 9, 14, 16).
// Each check plays the real rules on the Ardenmere level with the sim; rules.setTime jumps the match clock.
// Run: node qa/hollow-crown/rules.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

const R = new URL('../../public/hollow-crown/', import.meta.url);
const S = await import(new URL('engine/sim/index.js', R));
const C = await import(new URL('game/content/index.js', R));
const { createRules } = await import(new URL('game/rules/index.js', R));
const { createSimContext, stepSim, queueDamage, statusCount, hasFlag, getBase, FLAG, MASK, DMG } = S;
const LEVEL = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const E = C.ECONOMY;

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const T = (s) => Math.round(s * 30);
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

function match(seed = 5) {
  const ctx = createSimContext({ seed, level: LEVEL, content: C.simContent() });
  const rules = createRules(ctx, C);
  rules.setup();
  const log = [];
  for (const t of ['wave', 'heroKilled', 'structureDestroyed', 'campSpawned', 'guardianSpawned', 'guardianKilled', 'bossSpawned', 'bossKilled', 'respawned', 'levelUp', 'winner', 'holdFast', 'empowered']) {
    ctx.events.on(t, (e) => log.push({ ...e, type: t }));
  }
  const spawned = [];
  ctx.events.on('spawned', (e) => spawned.push({ id: e.id, kind: e.kind, team: e.team, tick: ctx.tick }));
  return { ctx, rules, log, spawned, f: ctx.world.f };
}
function run(m, n) { for (let k = 0; k < n; k++) { stepSim(m.ctx); m.rules.step(); } }
const I = (m, id) => m.ctx.world.idx(id);
function tp(m, id, x, z) {
  const i = I(m, id), f = m.f;
  f.x[i] = f.px[i] = x; f.z[i] = f.pz[i] = z;
  S.issue(m.ctx, id, { type: 'stop' });
}
// Damage now (resolved on the next tick).
// Very high max HP that survives stat rebuilds.
function tank(m, id) { S.setBase(m.ctx, id, 'hpMax', 1e6); S.recompute(m.ctx, I(m, id)); m.f.hp[I(m, id)] = m.f.hpMax[I(m, id)]; }
function hit(m, src, tgt, amount, flags = 0, type = 'true') { queueDamage(m.ctx, { source: src, target: tgt, amount, type, flags }); }
const struct = (m, team, type, lane = -1) => m.rules.structures.find((s) => s.team === team && s.type === type && (lane < 0 || s.lane === lane));
const hpOf = (m, id) => m.f.hp[I(m, id)];
const aliveU = (m, id) => m.ctx.world.alive(id) && !m.f.dead[I(m, id)];
function units(m, pred) { const out = []; m.ctx.world.each(MASK.UNIT, (i) => { if (pred(i)) out.push(m.ctx.world.id(i)); }); return out; }

// ---------- waves ----------
test('waves: first at 0:15 with 3 melee + 1 ranged per lane, then every 25 s', () => {
  const m = match();
  run(m, T(15) - 1);
  assert.equal(m.log.filter((e) => e.type === 'wave').length, 0, 'nothing before 0:15');
  run(m, 1);
  assert.equal(m.rules.time(), 15);
  run(m, 1); // rule events arrive with the next sim flush
  const w0 = m.log.filter((e) => e.type === 'wave');
  assert.equal(w0.length, 1, 'wave at 0:15');
  assert.deepEqual([w0[0].melee, w0[0].ranged, w0[0].siege], [3, 1, 0]);
  const lanes = m.rules.lanes.length;
  assert.equal(lanes, 3);
  for (const team of [0, 1]) {
    const kinds = C.CREEPS_BY_TEAM[team];
    const mine = m.spawned.filter((s) => s.team === team);
    assert.equal(mine.filter((s) => s.kind === kinds.melee).length, 3 * lanes, `team ${team} melee`);
    assert.equal(mine.filter((s) => s.kind === kinds.ranged).length, 1 * lanes, `team ${team} ranged`);
  }
  run(m, T(25) - 2);
  assert.equal(m.log.filter((e) => e.type === 'wave').length, 1);
  run(m, 1);
  assert.equal(m.rules.time(), 40);
  run(m, 1);
  assert.equal(m.log.filter((e) => e.type === 'wave').length, 2, 'second wave 25 s later');
});

test('waves at 3:00, 6:00 and 10:00: siege every 3rd wave from 3:00, 4th melee from 6:00, 2nd ranged from 10:00', () => {
  const plan = (t) => C.waveAt(t);
  assert.equal(plan(180), null, 'no wave lands exactly on 3:00 (0:15 + 25 s steps)');
  assert.equal(plan(165).siege, 0, 'before 3:00 no siege');
  assert.equal(plan(190).siege, 0);
  assert.equal(plan(215).siege, 1, 'first siege wave after 3:00 (9th wave)');
  assert.equal(plan(240).siege, 0);
  assert.equal(plan(265).siege, 0);
  assert.equal(plan(290).siege, 1, 'every 3rd wave');
  assert.equal(plan(340).melee, 3);
  assert.equal(plan(365).melee, 4, '4th melee from 6:00');
  assert.equal(plan(590).ranged, 1);
  assert.equal(plan(615).ranged, 2, '2nd ranged from 10:00');
  // played: the sim spawns those numbers
  const m = match();
  m.rules.setTime(214);
  run(m, T(1) + 1);
  const w = m.log.filter((e) => e.type === 'wave').pop();
  assert.equal(w.siege, 1);
  const k = C.CREEPS_BY_TEAM[0];
  const sieges = m.spawned.filter((s) => s.kind === k.siege && s.team === 0);
  assert.equal(sieges.length, 3, 'one siege per lane');
  m.rules.setTime(364);
  run(m, T(1) + 1);
  assert.equal(m.log.filter((e) => e.type === 'wave').pop().melee, 4);
  m.rules.setTime(614);
  run(m, T(1) + 1);
  const w10 = m.log.filter((e) => e.type === 'wave').pop();
  assert.equal(w10.ranged, 2);
  assert.equal(w10.melee, 4);
});

test('scaling: +5% creep HP and damage every 2:00, capped at 7 stacks', () => {
  for (const [t, g] of [[15, 0], [115, 0], [140, 1], [240, 2], [365, 3], [840, 7], [965, 7], [1190, 7]]) {
    assert.equal(C.wavePlan((t - 15) / 25).growth, g, `growth at ${t} s`);
  }
  const m = match();
  m.rules.setTime(964);
  run(m, T(1) + 1);
  const k = C.CREEPS_BY_TEAM[1];
  const melee = m.spawned.filter((s) => s.kind === k.melee).pop();
  const i = I(m, melee.id);
  assert.ok(near(m.f.hpMax[i], 420 * 1.35), 'HP +35% at the cap: ' + m.f.hpMax[i]);
  assert.ok(near(m.f.damage[i], 20 * 1.35), 'damage +35%');
});

// ---------- structures ----------
test('tower order: Watch, Keep, Gate per lane, then Spires (any Gate), then the Crownstone (both Spires)', () => {
  const m = match();
  const hero = m.rules.spawnHero('brannoc', 0);
  run(m, 1);
  const lane = 1;
  const order = ['watch', 'keep', 'gate'].map((t) => struct(m, 1, t, lane));
  const spires = m.rules.structures.filter((s) => s.team === 1 && s.type === 'spire');
  const crown = struct(m, 1, 'crownstone');
  assert.equal(m.rules.structures.filter((s) => s.team === 1 && s.tier >= 1 && s.tier <= 3).length, 9, '3 per lane');
  assert.equal(spires.length, 2);
  const tryHit = (s) => { const h0 = hpOf(m, s.id); hit(m, hero, s.id, 100); run(m, 1); return h0 - hpOf(m, s.id); };
  // enemy creeps near keep the backdoor guard off for this check
  assert.ok(tryHit(order[0]) > 0, 'Watch can be hit');
  for (const s of [order[1], order[2], ...spires, crown]) assert.equal(tryHit(s), 0, s.type + ' protected');
  hit(m, hero, order[0].id, 1e6); run(m, 2);
  assert.ok(!order[0].alive, 'Watch down');
  assert.ok(tryHit(order[1]) > 0, 'Keep open after the Watch');
  assert.equal(tryHit(order[2]), 0, 'Gate still protected');
  hit(m, hero, order[1].id, 1e6); run(m, 2);
  assert.ok(tryHit(order[2]) > 0, 'Gate open after the Keep');
  assert.equal(tryHit(spires[0]), 0, 'Spire protected while every Gate stands');
  hit(m, hero, order[2].id, 1e6); run(m, 2);
  assert.ok(tryHit(spires[0]) > 0 && tryHit(spires[1]) > 0, 'Spires open after one Gate');
  assert.equal(tryHit(crown), 0, 'Crownstone protected');
  hit(m, hero, spires[0].id, 1e6); run(m, 2);
  assert.equal(tryHit(crown), 0, 'one Spire is not enough');
  hit(m, hero, spires[1].id, 1e6); run(m, 2);
  assert.ok(tryHit(crown) > 0, 'Crownstone open after both Spires');
  // other lanes are untouched
  assert.equal(tryHit(struct(m, 1, 'keep', 0)), 0, 'another lane keeps its order');
  // winning
  hit(m, hero, crown.id, 1e6); run(m, 2);
  assert.equal(m.rules.winner(), 0, 'Crownstone down: Emberhold wins');
});

test('backdoor guard: -70% damage and +30 HP/s while no enemy creep is within 10 tiles; Watches have none', () => {
  const m = match();
  const hero = m.rules.spawnHero('brannoc', 0);
  run(m, 1);
  const watch = struct(m, 1, 'watch', 0), keep = struct(m, 1, 'keep', 0);
  hit(m, hero, watch.id, 1e6); run(m, 7);
  let h0 = hpOf(m, keep.id);
  hit(m, hero, keep.id, 1000); run(m, 1);
  assert.ok(near(h0 - hpOf(m, keep.id), 300, 1.01), 'guarded: 30% gets through: ' + (h0 - hpOf(m, keep.id)));
  h0 = hpOf(m, keep.id);
  run(m, T(2));
  assert.ok(near(hpOf(m, keep.id) - h0, 60, 1.01), 'regen 30 HP/s: ' + (hpOf(m, keep.id) - h0));
  // an enemy creep within 10 tiles turns the guard off
  const creep = S.spawnUnit(m.ctx, C.CREEPS_BY_TEAM[0].melee, 0, keep.x + 4, keep.z);
  m.ctx.world.commit();
  S.issue(m.ctx, creep, { type: 'hold' });
  run(m, 7);
  h0 = hpOf(m, keep.id);
  hit(m, hero, keep.id, 1000); run(m, 1);
  assert.ok(near(h0 - hpOf(m, keep.id), 1000, 1e-6), 'full damage with an enemy creep near');
  const st = m.rules.state().structures.find((s) => s.id === watch.id);
  assert.equal(st.alive, false);
  const m2 = match();
  const h2 = m2.rules.spawnHero('brannoc', 0);
  run(m2, 7);
  const w2 = struct(m2, 1, 'watch', 2), w0 = hpOf(m2, w2.id);
  hit(m2, h2, w2.id, 1000); run(m2, 1);
  assert.equal(w0 - hpOf(m2, w2.id), 1000, 'Watch has no backdoor guard');
});

test('tower ramp: shots on the same hero +20% per hit in a row, up to +60%; a new target resets it', () => {
  const m = match();
  const hero = m.rules.spawnHero('gorrum', 0);
  run(m, 1);
  const watch = struct(m, 1, 'watch', 1);
  tank(m, hero);
  tp(m, hero, watch.x - 5, watch.z);
  const hits = [];
  m.ctx.events.on('damaged', (e) => { if (e.source === watch.id) hits.push({ t: e.target, a: e.amount }); });
  for (let k = 0; k < T(8) && hits.length < 6; k++) run(m, 1);
  assert.ok(hits.length >= 6, 'tower shot the hero ' + hits.length);
  const base = hits[0].a;
  const ratio = hits.slice(0, 6).map((h) => Math.round(h.a / base * 100) / 100);
  assert.deepEqual(ratio, [1, 1.2, 1.4, 1.6, 1.6, 1.6], 'ramp ' + ratio);
  // a creep target in between resets the ramp
  const creep = S.spawnUnit(m.ctx, C.CREEPS_BY_TEAM[0].melee, 0, watch.x - 3, watch.z + 1);
  m.ctx.world.commit();
  S.issue(m.ctx, creep, { type: 'hold' });
  tank(m, creep);
  tp(m, hero, watch.x - 30, watch.z);
  const n0 = hits.length;
  for (let k = 0; k < T(4) && !hits.slice(n0).some((h) => h.t === creep); k++) run(m, 1);
  tp(m, hero, watch.x - 5, watch.z);
  m.ctx.world.despawn(creep);
  const n1 = hits.length;
  for (let k = 0; k < T(4) && !hits.slice(n1).some((h) => h.t === hero); k++) run(m, 1);
  const back = hits.slice(n1).find((h) => h.t === hero);
  assert.ok(back && near(back.a, base, 1e-6), 'ramp starts again at +0%');
});

test('Hold Fast: own buildings invulnerable 5 s, team cooldown 180 s', () => {
  const m = match();
  const hero = m.rules.spawnHero('brannoc', 0);
  run(m, 1);
  const w = struct(m, 1, 'watch', 0);
  assert.equal(m.rules.holdFast(1).ok, true);
  run(m, 1);
  assert.ok(hasFlag(m.ctx, w.id, FLAG.INVULN), 'invulnerable');
  const h0 = hpOf(m, w.id);
  hit(m, hero, w.id, 500); run(m, 1);
  assert.equal(hpOf(m, w.id), h0, 'no damage');
  const again = m.rules.holdFast(1);
  assert.equal(again.ok, false, 'team cooldown');
  assert.ok(near(again.readyIn, 180 - 2 / 30, 0.05));
  assert.equal(m.rules.holdFast(0).ok, true, 'the other team has its own');
  run(m, T(5));
  assert.ok(!hasFlag(m.ctx, w.id, FLAG.INVULN), '5 s');
  hit(m, hero, w.id, 500); run(m, 1);
  assert.ok(hpOf(m, w.id) < h0, 'hurt again');
  m.rules.setTime(m.rules.time() + 180);
  assert.equal(m.rules.holdFast(1).ok, false, 'setTime moves the clock, not the cooldown');
  run(m, T(180));
  assert.equal(m.rules.holdFast(1).ok, true, 'ready after 180 s');
});

// ---------- camps ----------
test('camps: first at 0:45 (2 small, 1 medium, 1 large per side), respawn 60 s after clear when the area is empty', () => {
  const m = match();
  const hero = m.rules.spawnHero('gorrum', 0);
  run(m, 1);
  m.rules.setTime(44);
  run(m, T(0.8));
  assert.equal(m.log.filter((e) => e.type === 'campSpawned').length, 0, 'not before 0:45');
  run(m, T(0.5));
  const camps = m.log.filter((e) => e.type === 'campSpawned');
  assert.equal(camps.length, 8, 'eight camps');
  assert.deepEqual(['small', 'medium', 'large'].map((s) => camps.filter((c) => c.size === s).length), [4, 2, 2]);
  const neutral = units(m, (i) => m.f.team[i] === 2);
  assert.equal(neutral.length, 4 * 3 + 2 * 2 + 2 * 3, 'monsters per camp');
  // clear one camp, stand in it
  const camp = m.rules.camps[0];
  tp(m, hero, camp.x + 1, camp.z + 1);
  tank(m, hero);
  for (const id of camp.members) hit(m, hero, id, 1e6);
  run(m, 7);
  assert.ok(camp.members.every((id) => !aliveU(m, id)), 'cleared');
  const cleared = m.ctx.tick;
  run(m, T(61));
  assert.equal(m.rules.state().camps[0].alive, 0, 'no respawn with a hero in the camp');
  tp(m, hero, camp.x + 20, camp.z);
  run(m, T(1.2));
  assert.equal(m.rules.state().camps[0].alive, camp.members.length, 'respawns once the area is empty');
  assert.ok(m.ctx.tick - cleared >= T(60));
  // an untouched clear respawns at 60 s exactly (within the 1 s check)
  const m2 = match(9);
  const h2 = m2.rules.spawnHero('gorrum', 0);
  run(m2, 1);
  m2.rules.setTime(45);
  run(m2, 7);
  const c2 = m2.rules.camps[1];
  for (const id of c2.members) hit(m2, h2, id, 1e6);
  run(m2, 7);
  const t0 = m2.ctx.tick;
  let back = -1;
  for (let k = 0; k < T(62) && back < 0; k++) { run(m2, 1); if (m2.rules.state().camps[1].alive) back = m2.ctx.tick; }
  assert.ok(back - t0 >= T(60) - 7 && back - t0 <= T(61), 'respawn about 60 s after clear: ' + (back - t0) / 30);
});

test('camps: pulled more than 8 tiles from home they walk back and heal fully', () => {
  const m = match();
  const hero = m.rules.spawnHero('sela', 0);
  run(m, 1);
  m.rules.setTime(45);
  run(m, 7);
  const camp = m.rules.camps.find((c) => c.type === 'large');
  const mon = camp.members[0], i = I(m, mon);
  const hx = m.f.x[i], hz = m.f.z[i];
  tp(m, hero, hx + 5, hz);
  tank(m, hero);
  hit(m, hero, mon, 200, DMG.ATTACK, 'steel');
  run(m, 3);
  assert.ok(m.f.hp[i] < m.f.hpMax[i], 'hurt');
  // the hero runs away; the monster chases
  let far = 0;
  S.issue(m.ctx, hero, { type: 'move', x: hx + 30, z: hz });
  for (let k = 0; k < T(12); k++) {
    run(m, 1);
    far = Math.max(far, Math.hypot(m.f.x[i] - hx, m.f.z[i] - hz));
  }
  assert.ok(far > 2, 'it chased: ' + far);
  assert.ok(far <= E.camps.leash + 0.6, 'never past the 8 tile leash: ' + far);
  assert.ok(Math.hypot(m.f.x[i] - hx, m.f.z[i] - hz) < 1.5, 'back home');
  assert.equal(m.f.hp[i], m.f.hpMax[i], 'healed fully');
});

// ---------- river guardian and boss ----------
test('Mirefin: spawns at 3:00, Swiftwater 60 s (+15% speed, +2 vision) for the killing team, back 3:00 after death', () => {
  const m = match();
  const a = m.rules.spawnHero('sela', 0), b = m.rules.spawnHero('oriel', 0), foe = m.rules.spawnHero('wren', 1);
  run(m, 1);
  m.rules.setTime(179);
  run(m, T(0.9));
  assert.equal(m.rules.state().guardian.alive, false, 'not before 3:00');
  run(m, T(0.2));
  const g = m.rules.state().guardian;
  assert.equal(g.alive, true, 'at 3:00');
  assert.equal(m.f.hpMax[I(m, g.id)], 1400);
  const sp = m.f.speed[I(m, b)], vis = m.f.vision[I(m, b)];
  hit(m, a, g.id, 1e6);
  run(m, 2);
  assert.equal(m.rules.state().guardian.alive, false);
  assert.ok(m.log.some((e) => e.type === 'guardianKilled' && e.team === 0));
  for (const h of [a, b]) assert.equal(statusCount(m.ctx, h, 'swiftwater'), 1, 'whole team gets Swiftwater');
  assert.equal(statusCount(m.ctx, foe, 'swiftwater'), 0, 'not the other team');
  run(m, 1);
  assert.ok(near(m.f.speed[I(m, b)], sp * 1.15), '+15% speed');
  assert.ok(near(m.f.vision[I(m, b)], vis + 2), '+2 vision');
  assert.ok(S.statusInfo(m.ctx, b, 'swiftwater').ticks >= T(60) - 4, '60 s');
  const died = m.ctx.tick;
  for (let k = 0; k < T(181) && !m.rules.state().guardian.alive; k++) run(m, 1);
  assert.ok(m.rules.state().guardian.alive && near(m.ctx.tick - died, T(180), 2), 'back 3:00 after death');
});

test('Cindermaw: spawns at 6:00 (3200 HP, armor 8, 25% resist); Regent\'s Ember for the team, Second Wick for the killer; +10% HP per respawn', () => {
  const m = match();
  const a = m.rules.spawnHero('mirrow', 0), b = m.rules.spawnHero('gorrum', 0), foe = m.rules.spawnHero('wren', 1);
  run(m, 1);
  m.rules.setTime(359);
  run(m, T(0.9));
  assert.equal(m.rules.state().boss.alive, false);
  run(m, T(0.2));
  const B = m.rules.state().boss;
  assert.equal(B.alive, true, 'at 6:00');
  const bi = I(m, B.id);
  assert.equal(m.f.hpMax[bi], 3200);
  assert.equal(m.f.armor[bi], 8);
  assert.equal(m.f.mres[bi], 0.25);
  hit(m, a, B.id, 1e6);
  run(m, 2);
  assert.ok(m.log.some((e) => e.type === 'bossKilled' && e.team === 0));
  for (const h of [a, b]) assert.equal(statusCount(m.ctx, h, 'regents-ember'), 1, 'team gets Regent\'s Ember');
  assert.equal(statusCount(m.ctx, foe, 'regents-ember'), 0);
  assert.ok(S.statusInfo(m.ctx, a, 'regents-ember').ticks >= T(120) - 4, '120 s');
  assert.equal(statusCount(m.ctx, a, 'second-wick'), 1, 'killer gets Second Wick');
  assert.equal(statusCount(m.ctx, b, 'second-wick'), 0);
  assert.equal(m.rules.heroInfo(a).wick, true);
  // own creeps near a hero of the team get +30% damage and HP
  const creep = S.spawnUnit(m.ctx, C.CREEPS_BY_TEAM[0].melee, 0, m.f.x[I(m, b)] + 2, m.f.z[I(m, b)]);
  m.ctx.world.commit();
  S.issue(m.ctx, creep, { type: 'hold' });
  run(m, 20);
  assert.equal(statusCount(m.ctx, creep, 'ember-creep'), 1, 'creep near a hero is empowered');
  assert.ok(near(m.f.damage[I(m, creep)], 20 * 1.3), 'creep +30% damage');
  // Second Wick: revive in place after 2 s with 40% HP
  const ai = I(m, a), x = m.f.x[ai], z = m.f.z[ai];
  hit(m, foe, a, 1e6);
  run(m, 2);
  assert.ok(m.f.dead[ai], 'down');
  run(m, T(2));
  assert.ok(!m.f.dead[ai], 'revived after 2 s');
  assert.ok(near(m.f.x[ai], x, 0.01) && near(m.f.z[ai], z, 0.01), 'in place');
  assert.ok(near(m.f.hp[ai] / m.f.hpMax[ai], 0.4, 0.01), '40% HP');
  assert.equal(m.rules.heroInfo(a).wick, false, 'used up');
  // respawn after 4:00 with +10% HP
  const died = m.log.find((e) => e.type === 'bossKilled').tick;
  for (let k = 0; k < T(241) && !m.rules.state().boss.alive; k++) run(m, 1);
  const B2 = m.rules.state().boss;
  assert.ok(B2.alive && near(m.ctx.tick - died, T(240), 3), 'back 4:00 after death');
  assert.ok(near(m.f.hpMax[I(m, B2.id)], 3520), '+10% HP: ' + m.f.hpMax[I(m, B2.id)]);
});

// R1 CR-game 2: five level-6 heroes with two items each kill Cindermaw inside 45 s (budget 30 to 40 s).
// They stand in the lair, attack, and cast every ability on the boss when it is ready. No retreat.
test('Cindermaw kill budget: five level-6 heroes with 2 items each kill it inside 45 s', () => {
  const m = match();
  run(m, 1);
  const kit = ['brannoc', 'sela', 'mirrow', 'gorrum', 'wren'];
  const ids = kit.map((h) => m.rules.spawnHero(h, 0));
  run(m, 1);
  for (let k = 0; k < ids.length; k++) {
    const id = ids[k];
    assert.equal(m.rules.giveXp(id, C.XP_TOTAL[5]).level, 6, 'level 6');
    for (let n = 0; n < 6; n++) m.rules.autoLearn(id);
    m.rules.giveGold(id, 2000);
    const build = C.BUILDS[kit[k]];
    assert.equal(m.rules.onBuy(id, build[0]).ok, true, 'boots');
    assert.equal(m.rules.onBuy(id, C.buyPlan(build[1])[0]).ok, true, 'a part of the 2nd item');
  }
  m.rules.setTime(359);
  run(m, T(1.2));
  const B = m.rules.state().boss;
  assert.equal(B.alive, true);
  const bi = I(m, B.id);
  ids.forEach((id, k) => {
    const a = k * 1.2566;
    tp(m, id, B.x + Math.cos(a) * 3.2, B.z + Math.sin(a) * 3.2);
    const i = I(m, id); m.f.hp[i] = m.f.hpMax[i]; m.f.mana[i] = m.f.manaMax[i];
    S.issue(m.ctx, id, { type: 'attack', target: B.id });
  });
  const start = m.ctx.tick;
  let killed = -1, deaths = 0;
  m.ctx.events.on('bossKilled', () => { if (killed < 0) killed = m.ctx.tick; });
  m.ctx.events.on('heroKilled', () => deaths++);
  for (let t = 0; t < T(60) && killed < 0; t++) {
    run(m, 1);
    if (t % 6) continue;
    for (const id of ids) {
      const i = I(m, id);
      if (m.f.dead[i] || !m.ctx.world.alive(B.id) || m.f.dead[bi]) continue;
      if (m.f.castPhase[i] || m.f.order[i] === S.ORDER.cast) continue; // busy casting or channeling
      if (m.f.order[i] === S.ORDER.none) S.issue(m.ctx, id, { type: 'attack', target: B.id });
      for (let slot = 0; slot < 4; slot++) {
        if (S.canCast(m.ctx, id, slot) !== true) continue;
        const def = C.ABILITY_BY_ID[C.HEROES[m.rules.heroInfo(id).hero].slots['QWER'[slot]]] || null;
        if (!def || def.target === 'passive' || def.target === 'toggle' || def.targetMask === 'ally hero') continue;
        S.issue(m.ctx, id, { type: 'cast', slot, x: m.f.x[bi], z: m.f.z[bi], target: B.id });
        S.issue(m.ctx, id, { type: 'attack', target: B.id, queue: true });
        break;
      }
    }
  }
  const secs = killed < 0 ? Infinity : (killed - start) / 30;
  console.log(`     kill in ${secs.toFixed(1)} s, ${deaths} hero deaths, boss HP left ${killed < 0 ? (100 * m.f.hp[bi] / m.f.hpMax[bi]).toFixed(0) + '%' : 0}`);
  assert.ok(secs <= 45, 'killed inside 45 s: ' + secs);
});

// R1 CR-game 4: a camp monster whose target stands past the leash from home goes home after 3 s of patience,
// even while it is itself inside the leash.
test('camps: a target past the leash from home sends the monster home after 3 s', () => {
  const m = match();
  const hero = m.rules.spawnHero('sela', 0);
  run(m, 1);
  m.rules.setTime(45);
  run(m, 7);
  const camp = m.rules.camps.find((c) => c.type === 'large');
  const mon = camp.members[0], i = I(m, mon);
  const hx = m.f.x[i], hz = m.f.z[i];
  // the target stands 9 tiles from home: the monster hits it from inside its 8 tile leash, so the old
  // rule (only its own distance) kept it there for good
  tp(m, hero, hx + 9, hz);
  tank(m, hero);
  S.issue(m.ctx, hero, { type: 'hold' });
  S.issue(m.ctx, mon, { type: 'attack', target: hero });
  let back = -1;
  for (let k = 0; k < T(10) && back < 0; k++) {
    run(m, 1);
    if (Math.hypot(m.f.x[i] - hx, m.f.z[i] - hz) < 1.5 && m.f.order[i] !== S.ORDER.attack) back = k;
  }
  assert.ok(back >= 0, 'went home');
  assert.ok(back <= T(6.5), 'within 3 s patience plus the walk: ' + (back / 30).toFixed(1) + ' s');
});

// R1 CR-code 11 and 13: giveXp levels through the normal path; heroInfoInto reuses the caller's object;
// a quiet tick of the rules allocates no objects.
test('hooks and read-outs: giveXp, giveGold, heroInfoInto, cycleInfo into a reused object', () => {
  const m = match();
  const a = m.rules.spawnHero('oriel', 0);
  run(m, 1);
  const r = m.rules.giveXp(a, C.XP_TOTAL[3]);
  assert.equal(r.ok, true); assert.equal(r.level, 4);
  run(m, 1);
  assert.ok(m.log.some((e) => e.type === 'levelUp' && e.unit === a && e.level === 4));
  assert.equal(m.rules.giveXp(-5, 10).ok, false);
  assert.equal(m.rules.giveGold(a, 100).gold, 550);
  const o = {};
  const o1 = m.rules.heroInfoInto(a, o), items = o.items, first = o.items[0];
  run(m, 5);
  const o2 = m.rules.heroInfoInto(a, o);
  assert.ok(o1 === o && o2 === o && o.items === items && o.items[0] === first, 'same objects');
  assert.deepEqual(JSON.parse(JSON.stringify(o)), JSON.parse(JSON.stringify(m.rules.heroInfo(a))), 'same fields as heroInfo');
  const c = {};
  assert.equal(m.rules.cycleInfo(200, c), c);
  assert.equal(c.night, true);
});

// ---------- gold, XP, respawn ----------
test('gold and XP: start 450, +1.5/s from 0:15, last hits, denies, hero kills, levels', () => {
  const m = match();
  const a = m.rules.spawnHero('sela', 0), b = m.rules.spawnHero('oriel', 0), foe = m.rules.spawnHero('mirrow', 1);
  assert.equal(m.rules.heroInfo(a).gold, 450);
  run(m, T(15));
  assert.ok(near(m.rules.heroInfo(a).gold, 450, 0.06), 'no income before 0:15');
  run(m, T(10));
  assert.ok(near(m.rules.heroInfo(a).gold, 465, 0.06), '+1.5 per s: ' + m.rules.heroInfo(a).gold);
  // last hit an enemy melee creep: 30 gold to the killer, 20 XP shared by heroes within 10
  const g0 = m.rules.heroInfo(a).gold, g1 = m.rules.heroInfo(b).gold;
  const cx = m.f.x[I(m, a)] + 3, cz = m.f.z[I(m, a)];
  const creep = S.spawnUnit(m.ctx, C.CREEPS_BY_TEAM[1].melee, 1, cx, cz);
  m.ctx.world.commit();
  m.rules.roleOf(creep);
  tp(m, b, cx - 1, cz + 1);
  // a creep spawned by hand is not a lane creep; use one the rules spawned
  m.ctx.world.despawn(creep);
  const lane = units(m, (i) => m.f.team[i] === 1 && (m.f.mask[i] & MASK.CREEP) && !m.f.dead[i])[0];
  tp(m, lane, cx, cz);
  tp(m, foe, cx + 60, cz);
  run(m, 1);
  hit(m, a, lane, 1e6);
  run(m, 1);
  const income = 1.5 / 30 * 2;
  assert.ok(near(m.rules.heroInfo(a).gold - g0, 30 + income, 0.01), 'last hit 30 gold: ' + (m.rules.heroInfo(a).gold - g0));
  assert.ok(near(m.rules.heroInfo(b).gold - g1, income, 0.01), 'no gold for the helper');
  assert.equal(m.rules.heroInfo(a).xp, 10, 'XP split between two heroes in range');
  assert.equal(m.rules.heroInfo(b).xp, 10);
  assert.equal(m.rules.heroInfo(a).lastHits, 1);
  // deny: a hero may only hit his own creep below 50% HP
  const own = units(m, (i) => m.f.team[i] === 0 && (m.f.mask[i] & MASK.CREEP) && !m.f.dead[i])[0];
  tp(m, own, cx, cz);
  const oi = I(m, own);
  hit(m, a, own, 50); run(m, 1);
  assert.equal(m.f.hp[oi], m.f.hpMax[oi], 'no hitting a healthy ally creep');
  m.f.hp[oi] = m.f.hpMax[oi] * 0.4;
  tp(m, foe, cx + 2, cz);
  const fx0 = m.rules.heroInfo(foe).xp;
  hit(m, a, own, 1e6); run(m, 1);
  assert.equal(m.rules.heroInfo(a).denies, 1, 'denied');
  assert.equal(m.rules.heroInfo(foe).xp - fx0, 10, 'the enemy gets half the XP');
  // hero kill: 120 + 12 x level gold, XP 40 + 30 x level shared within 10
  const ga = m.rules.heroInfo(a).gold;
  tp(m, b, cx + 60, cz + 30);
  hit(m, a, foe, 1e6); run(m, 1);
  assert.ok(near(m.rules.heroInfo(a).gold - ga, 132 + 1.5 / 30, 0.01), 'hero kill 132 gold');
  assert.equal(m.rules.heroInfo(a).kills, 1);
  assert.equal(m.rules.heroInfo(foe).deaths, 1);
  assert.equal(m.rules.state().score[0], 1);
  assert.equal(m.rules.heroInfo(a).xp, 10 + 70, 'kill XP 70 to the only hero in range');
  assert.equal(m.rules.heroInfo(a).level, 2, 'level 2 at 80 XP');
  const hero = C.HEROES.sela;
  assert.equal(m.f.hpMax[I(m, a)], hero.kind.stats.hpMax + hero.growth.hpMax, 'level stats');
  assert.ok(m.log.some((e) => e.type === 'levelUp' && e.unit === a && e.level === 2));
  assert.deepEqual(C.XP_TOTAL.slice(0, 5), [0, 80, 195, 345, 530]);
  assert.equal(C.XP_TOTAL[11], 2805, 'XP to level 12 (80 + 35 per level)');
  // skill points
  assert.equal(m.rules.learn(a, 3).ok, false, 'R needs level 5');
  assert.equal(m.rules.learn(a, 0).ok, true);
  assert.equal(m.rules.learn(a, 0).ok, false, 'Q rank 2 needs level 3');
  assert.equal(m.rules.learn(a, 1).ok, true);
  assert.equal(m.rules.learn(a, 2).ok, false, 'no points left');
});

test('respawn: 4 + 2 x level seconds at the fountain, +5 s from 13:00', () => {
  for (const late of [false, true]) {
    const m = match();
    const a = m.rules.spawnHero('brannoc', 0), foe = m.rules.spawnHero('wren', 1);
    run(m, 1);
    if (late) m.rules.setTime(790);
    const lvl = 3;
    const rec = m.rules.heroes.find((r) => r.id === a);
    rec.xp = C.XP_TOTAL[lvl - 1]; rec.level = lvl;
    tp(m, a, 64, 64);
    hit(m, foe, a, 1e6);
    run(m, 1);
    const ev = m.log.find((e) => e.type === 'heroKilled');
    const want = 4 + 2 * lvl + (late ? 5 : 0);
    assert.ok(near(ev.respawnIn, want, 0.05), `respawn ${ev.respawnIn} vs ${want}`);
    const ai = I(m, a);
    run(m, T(want) - 2);
    assert.ok(m.f.dead[ai], 'still down');
    run(m, 3);
    assert.ok(!m.f.dead[ai], 'back');
    const [fx, fz] = m.rules.state().fountains[0];
    assert.ok(Math.hypot(m.f.x[ai] - fx, m.f.z[ai] - fz) < 2, 'at the fountain');
    assert.equal(m.f.hp[ai], m.f.hpMax[ai], 'full HP');
  }
});

// ---------- shop ----------
test('shop: buy within 14 tiles of the own fountain, recipes use parts, stacks of 3, six slots', () => {
  const m = match();
  const a = m.rules.spawnHero('sela', 0);
  run(m, 1);
  const rec = m.rules.heroes[0];
  rec.gold = 5000;
  assert.equal(m.rules.onBuy(a, 'copper-knife').ok, true);
  assert.equal(m.rules.onBuy(a, 'copper-knife').ok, true);
  const before = rec.gold;
  const r = m.rules.onBuy(a, 'cinderedge');
  assert.equal(r.ok, true);
  assert.equal(r.price, 500, 'only the 500 fee when both knives are held');
  assert.equal(before - rec.gold, 500);
  const ids = rec.items.filter(Boolean).map((x) => x.id);
  assert.deepEqual(ids.sort(), ['cinderedge', 'mending-draught'], 'knives used up');
  run(m, 1);
  assert.equal(m.f.damage[I(m, a)], 52 + 30, 'Cinderedge +30 damage');
  // stacks
  m.rules.onBuy(a, 'mending-draught'); m.rules.onBuy(a, 'mending-draught');
  assert.equal(rec.items.filter((x) => x && x.id === 'mending-draught').length, 1, 'three draughts in one slot');
  assert.equal(rec.items.find((x) => x && x.id === 'mending-draught').charges, 3);
  m.rules.onBuy(a, 'mending-draught');
  assert.equal(rec.items.filter((x) => x && x.id === 'mending-draught').length, 2, 'a 4th takes a new slot');
  for (let k = 0; k < 4; k++) m.rules.onBuy(a, 'quilted-vest');
  assert.equal(rec.items.filter(Boolean).length, 6, 'six slots');
  assert.equal(m.rules.onBuy(a, 'quilted-vest').reason, 'full');
  // range
  const [fx, fz] = m.rules.state().fountains[0];
  tp(m, a, fx + 13.9, fz);
  assert.equal(m.rules.heroInfo(a).nearShop, true, '13.9 tiles is near');
  tp(m, a, fx + 14.5, fz);
  rec.items[5] = null;
  assert.equal(m.rules.onBuy(a, 'quilted-vest').reason, 'far', 'not past 14 tiles');
  assert.equal(m.rules.onBuy(a, 'unknown').ok, false);
  rec.gold = 10;
  tp(m, a, fx + 2, fz);
  assert.equal(m.rules.onBuy(a, 'quilted-vest').reason, 'gold');
  // the active of a held item
  const cmd = m.rules.itemCommand(a, rec.items.findIndex((x) => x && x.id === 'mending-draught'));
  assert.ok(cmd && cmd.slot >= 4 && cmd.type === 'cast', 'item command');
});

test('sell: 100% within 10 s of buying, 50% after; only near the shop', () => {
  const m = match();
  const a = m.rules.spawnHero('sela', 0);
  run(m, 1);
  const rec = m.rules.heroes[0];
  rec.gold = 2000;
  m.rules.onBuy(a, 'bramble-band');
  const k = rec.items.findIndex((x) => x && x.id === 'bramble-band');
  run(m, T(9));
  let g = rec.gold;
  const s1 = m.rules.onSell(a, k);
  assert.equal(s1.gold, 400, 'full refund within 10 s');
  assert.ok(near(rec.gold - g, 400));
  m.rules.onBuy(a, 'bramble-band');
  const k2 = rec.items.findIndex((x) => x && x.id === 'bramble-band');
  run(m, T(10.5));
  g = rec.gold;
  assert.equal(m.rules.onSell(a, k2).gold, 200, 'half after 10 s');
  // a stack sells per charge
  m.rules.onBuy(a, 'watcher-seed'); m.rules.onBuy(a, 'watcher-seed');
  run(m, T(11));
  assert.equal(m.rules.onSell(a, rec.items.findIndex((x) => x && x.id === 'watcher-seed')).gold, 75, 'two seeds at half');
  m.rules.onBuy(a, 'copper-knife');
  const [fx, fz] = m.rules.state().fountains[0];
  tp(m, a, fx + 20, fz);
  assert.equal(m.rules.onSell(a, rec.items.findIndex((x) => x && x.id === 'copper-knife')).reason, 'far');
  assert.equal(m.rules.onSell(a, 5).ok, false, 'empty slot');
});

// ---------- finishing rule and hard stop ----------
test('finishing rule from 13:00: creeps +50% damage to buildings, Crownstones lose 5 armor per minute', () => {
  const m = match();
  const hero = m.rules.spawnHero('brannoc', 0);
  run(m, 1);
  const crown = struct(m, 1, 'crownstone'), watch = struct(m, 1, 'watch', 0);
  const c = S.spawnUnit(m.ctx, C.CREEPS_BY_TEAM[0].melee, 0, watch.x - 30, watch.z);
  m.ctx.world.commit();
  S.issue(m.ctx, c, { type: 'hold' });
  run(m, 1);
  let h0 = hpOf(m, watch.id);
  hit(m, c, watch.id, 100, DMG.ATTACK); run(m, 1);
  assert.ok(near(h0 - hpOf(m, watch.id), 100), 'before 13:00 full and no more');
  assert.equal(m.f.armor[I(m, crown.id)], 15);
  m.rules.setTime(779.9);
  run(m, 1);
  assert.equal(m.f.armor[I(m, crown.id)], 15, 'not before 13:00');
  run(m, 4);
  assert.equal(m.f.armor[I(m, crown.id)], 10, '-5 at 13:00');
  h0 = hpOf(m, watch.id);
  hit(m, c, watch.id, 100, DMG.ATTACK); run(m, 1);
  assert.ok(near(h0 - hpOf(m, watch.id), 150), 'creeps +50% to buildings: ' + (h0 - hpOf(m, watch.id)));
  h0 = hpOf(m, watch.id);
  hit(m, hero, watch.id, 100, DMG.ATTACK); run(m, 1);
  assert.ok(near(h0 - hpOf(m, watch.id), 100), 'heroes unchanged');
  m.rules.setTime(840.5); run(m, 1);
  assert.equal(m.f.armor[I(m, crown.id)], 5, '14:00');
  m.rules.setTime(900.5); run(m, 1);
  assert.equal(m.f.armor[I(m, crown.id)], 0, '15:00');
  m.rules.setTime(1000); run(m, 1);
  assert.equal(m.f.armor[I(m, crown.id)], 0, 'floor 0');
  assert.equal(m.f.armor[I(m, struct(m, 0, 'crownstone').id)], 0, 'both Crownstones');
});

test('Spire stage end from 13:00: Spires lose 5 armor a minute and the backdoor guard; one Spire down opens the Crownstone', () => {
  const m = match();
  const hero = m.rules.spawnHero('brannoc', 0);
  run(m, 1);
  const crown = struct(m, 1, 'crownstone');
  const spires = m.rules.state().structures.filter((s) => s.team === 1 && s.type === 'spire');
  assert.equal(spires.length, 2);
  // Open the Spires: one Gate down.
  hit(m, hero, struct(m, 1, 'watch', 0).id, 1e6); run(m, 2);
  hit(m, hero, struct(m, 1, 'keep', 0).id, 1e6); run(m, 2);
  hit(m, hero, struct(m, 1, 'gate', 0).id, 1e6); run(m, 2);
  const st = () => m.rules.state().structures;
  const sp = (id) => st().find((s) => s.id === id);
  assert.equal(sp(spires[0].id).protected, false, 'Spires open after a Gate');
  assert.equal(m.f.armor[I(m, spires[0].id)], 14);
  hit(m, hero, spires[0].id, 1e6); run(m, 2);
  assert.equal(sp(spires[0].id).alive, false);
  assert.equal(sp(crown.id).protected, true, 'before 13:00 the Crownstone needs both Spires');
  assert.equal(sp(spires[1].id).backdoor, true, 'backdoor guard before 13:00 with no creeps near');
  m.rules.setTime(780.2); run(m, 7);
  assert.equal(m.f.armor[I(m, spires[1].id)], 9, '-5 at 13:00');
  assert.equal(sp(spires[1].id).backdoor, false, 'no backdoor guard from 13:00');
  assert.equal(sp(crown.id).protected, false, 'from 13:00 one Spire down opens the Crownstone');
  const i = I(m, spires[1].id);
  m.f.hp[i] = m.f.hpMax[i] - 500; run(m, T(1));
  assert.equal(m.f.hp[i], m.f.hpMax[i] - 500, 'no Spire regen from 13:00');
  m.rules.setTime(840.5); run(m, 1);
  assert.equal(m.f.armor[i], 4, '14:00');
  m.rules.setTime(900.5); run(m, 1);
  assert.equal(m.f.armor[i], 0, 'floor 0');
  assert.equal(m.f.armor[I(m, struct(m, 0, 'spire').id)], 0, 'both teams');
  hit(m, hero, crown.id, 1e6); run(m, 2);
  assert.equal(m.rules.winner(), 0, 'breaking the open Crownstone wins');
});

test('hard stop at 20:00: more buildings standing wins, then more building HP, then kills', () => {
  const m = match();
  const hero = m.rules.spawnHero('brannoc', 0);
  run(m, 1);
  hit(m, hero, struct(m, 1, 'watch', 2).id, 1e6); run(m, 2);
  m.rules.setTime(1199.5);
  run(m, T(0.4));
  assert.equal(m.rules.winner(), -1, 'not before 20:00');
  run(m, T(0.2));
  assert.equal(m.rules.winner(), 0, 'one more building standing');
  assert.equal(m.rules.state().endReason, 'time');
  const n = m.ctx.tick;
  run(m, 5);
  assert.equal(m.rules.state().time, (m.ctx.tick - n) / 30 + m.rules.state().time - (m.ctx.tick - n) / 30, 'stopped');
  // equal buildings: more HP wins
  const m2 = match();
  const h2 = m2.rules.spawnHero('brannoc', 1);
  run(m2, 1);
  hit(m2, h2, struct(m2, 0, 'watch', 1).id, 500); run(m2, 1);
  m2.rules.setTime(1200); run(m2, 1);
  assert.equal(m2.rules.winner(), 1, 'more building HP');
  // all equal: kills
  const m3 = match();
  const x = m3.rules.spawnHero('brannoc', 0), y = m3.rules.spawnHero('wren', 1);
  run(m3, 1);
  hit(m3, y, x, 1e6); run(m3, 1);
  m3.rules.setTime(1200); run(m3, 1);
  assert.equal(m3.rules.winner(), 1, 'more kills');
});

// ---------- vision ----------
test('vision: heroes see 13 by day and 7 by night (Sela 9), blended at dusk and dawn', () => {
  const m = match();
  const a = m.rules.spawnHero('gorrum', 0), s = m.rules.spawnHero('sela', 0);
  const v = () => getBase(m.ctx, a, 'vision');
  m.rules.setTime(60); run(m, 3);
  assert.equal(v(), 13, 'day 13');
  m.rules.setTime(165); run(m, 3);
  assert.ok(near(v(), 10, 0.05), 'dusk blend halfway: ' + v());
  m.rules.setTime(200); run(m, 3);
  assert.equal(v(), 7, 'night 7');
  assert.equal(getBase(m.ctx, s, 'vision'), 9, 'Sela 9 at night');
  assert.equal(m.rules.state().cycle.night, true);
  m.rules.setTime(315); run(m, 3);
  assert.ok(near(v(), 10, 0.05), 'dawn blend: ' + v());
  m.rules.setTime(400); run(m, 3);
  assert.equal(v(), 13, 'second day');
  run(m, 1);
  assert.equal(m.f.vision[I(m, a)], 13);
  // the night flag feeds Night-born and Moth Flit
  const mi = m.rules.spawnHero('mirrow', 1);
  m.rules.setTime(160); run(m, 3);
  assert.equal(statusCount(m.ctx, mi, 'night-born-on'), 1, 'night from 2:30');
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.stack)); process.exitCode = 1; }
}
console.log(`${passed}/${tests.length} rule checks passed`);
