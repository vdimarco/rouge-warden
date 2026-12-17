// Hero kit checks for Hollow Crown (package G3): each of the 24 abilities and the 6 traits against its
// BIBLE 4 row. The row (target, shape size, range, damage per rank, cooldown, mana, statuses and durations)
// is written out below; the static part is compared with the content data, then a scripted scenario per
// ability plays it in an empty arena with the real content and kit hooks, at ranks 1, 2 and 3.
// Run: node qa/hollow-crown/kits.test.mjs
import assert from 'node:assert/strict';

const R = '../../public/hollow-crown/';
const S = await import(R + 'engine/sim/index.js');
const C = await import(R + 'game/content/index.js');
const K = await import(R + 'game/rules/hooks.js');
const {
  createSimContext, stepSim, spawnUnit, issue, setRank, setBase, getBase, recompute, applyStatus, statusCount, statusInfo,
  hasFlag, queueDamage, cooldownLeft, FLAG, DMG,
} = S;
const { installHooks, markHero, stepTraits, setNight, setDaylight } = K;

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const T = (s) => Math.ceil(s * 30 - 1e-9); // seconds to ticks
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const RANKS = [1, 2, 3];
const AR = 0.85; // arcane after the 15% base magic resist

// ---------- BIBLE 4 rows ----------
// shape: radius (circle), width (line), angle + length (cone). dmg: per rank. statuses: [id, seconds per rank].
const BIBLE = {
  'brannoc.q': { target: 'point', radius: 2.5, telegraph: 0.4, range: 7, cd: 9, mana: 80, dmg: [70, 120, 170], statuses: [['brannoc.burn', 3], ['slow', 2]] },
  'brannoc.w': { target: 'direction', angle: 90, range: 4, cd: 12, mana: 90, dmg: [50, 90, 130], knock: 2.5 },
  'brannoc.e': { target: 'passive', radius: 2, dmg: [60, 100, 140], statuses: [['stun', 0.8]] },
  'brannoc.r': { target: 'point', radius: 3.5, range: 8, cd: [80, 70, 60], mana: [150, 175, 200], dmg: [150, 250, 350], ground: 30, groundFor: 3 },
  'sela.q': { target: 'direction', width: 0.8, range: 10, cd: 8, mana: 70, dmg: [80, 130, 180], pop: 1.5, popRadius: 1.5, popAfter: 0.8 },
  'sela.w': { target: 'point', radius: 6, range: 12, cd: 20, mana: 60, amp: [10, 15, 20], lasts: 6 },
  'sela.e': { target: 'direction', range: 3.5, cd: [11, 9, 7], mana: 50, bonus: [40, 70, 100], window: 3 },
  'sela.r': { target: 'direction', angle: 60, range: 8, cd: [75, 65, 55], mana: [120, 150, 180], dmg: [45, 65, 85], bolts: 10, channel: 2.5 },
  'oriel.q': { target: 'direction', width: 1, range: 9, cd: 10, mana: 90, dmg: [90, 150, 210], heal: [60, 100, 140], focus: 0.5 },
  'oriel.w': { target: 'unit', range: 7, cd: 14, mana: 80, shield: [100, 160, 220], lasts: 4, dmg: [40, 70, 100], shardRadius: 2 },
  'oriel.e': { target: 'point', radius: 1.5, range: 8, cd: 13, mana: 85, dmg: [40, 70, 100], statuses: [['root', [1.0, 1.3, 1.6]]] },
  'oriel.r': { target: 'point', radius: 4, range: 6, cd: [90, 80, 70], mana: [150, 175, 200], heal: [50, 75, 100], lasts: [4, 5, 6] },
  'mirrow.q': { target: 'none', radius: 3, range: 3, cd: 14, mana: 75, miss: 50, statuses: [['mirrow.blind', 2], ['mirrow.veiled', [1.5, 2, 2.5]]] },
  'mirrow.w': { target: 'unit', range: 1.8, cd: 6, mana: 50, dmg: [50, 85, 120], bleed: [10, 15, 20], statuses: [['mirrow.bleed', 4]] },
  'mirrow.e': { target: 'point', range: [6, 7, 8], cd: [12, 10, 8], mana: 60, nightRange: 2, nightCd: 0.5 },
  'mirrow.r': { target: 'unit', range: 5, cd: [70, 60, 50], mana: [120, 140, 160], dmg: [120, 200, 280], missingPct: 10, vision: 2, statuses: [['mirrow.snuffed', [1.5, 2, 2.5]]] },
  'gorrum.q': { target: 'direction', width: 1.2, range: 8, cd: 11, mana: 80, dmg: [60, 100, 140], drag: 2, statuses: [['root', [1.0, 1.3, 1.6]]] },
  'gorrum.w': { target: 'none', radius: 2.8, range: 2.8, cd: 7, mana: 60, dmg: [70, 120, 170], statuses: [['slow', 1.5]], slow: 35 },
  'gorrum.e': { target: 'toggle', cd: 2, upkeep: 8, regenPct: [2, 4, 6], speedPct: -15 },
  'gorrum.r': { target: 'none', cd: [85, 75, 65], mana: [100, 125, 150], lasts: [8, 10, 12], size: 1.5, dmgPct: 30, hp: [300, 450, 600], cleave: 0.5 },
  'wren.q': { target: 'direction', width: 0.8, range: 11, cd: 7, mana: 70, dmg: [80, 130, 180], statuses: [['wren.resonating', 3]] },
  'wren.w': { target: 'point', radius: 2.2, telegraph: 0.6, range: 9, cd: 11, mana: 95, dmg: [90, 150, 210], statuses: [['stun', 1.0]] },
  'wren.e': { target: 'none', cd: 16, mana: 60, shield: [80, 130, 180], lasts: 2.5, burstRadius: 2, slow: 40, slowFor: 1.5 },
  'wren.r': { target: 'point', radius: 5, range: 10, cd: [90, 80, 70], mana: [160, 190, 220], dmg: [110, 170, 230], pulses: 3, every: 0.66, channel: 2, statuses: [['stun', 1.0]] },
};
const TRAITS = { brannoc: 'heavy-frame', sela: 'candlehat', oriel: 'warm-breath', mirrow: 'night-born', gorrum: 'deep-roots', wren: 'resonance' };
const rv = (v, r) => (Array.isArray(v) ? v[r - 1] : v);
const CP = (id) => C.ABILITIES.find((x) => x.id === id).castPoint;

// ---------- arena ----------
const content = C.simContent();
content.kinds = {
  ...content.kinds,
  dummy: { mask: ['UNIT', 'HERO', 'MOVER'], radius: 0.5, mass: 4, stats: { hpMax: 5000, speed: 5, turnRate: 12, damage: 0, atkInterval: 99, range: 0.5, vision: 8 } },
  'dummy-small': { mask: ['UNIT', 'HERO', 'MOVER'], radius: 0.3, mass: 4, stats: { hpMax: 5000, speed: 5, turnRate: 12, damage: 0, atkInterval: 99, range: 0.5, vision: 8 } },
  'dummy-creep': { mask: ['UNIT', 'CREEP', 'MOVER'], radius: 0.5, mass: 2, stats: { hpMax: 5000, speed: 5, turnRate: 12, damage: 0, atkInterval: 99, range: 0.5, vision: 8 } },
  'dummy-tower': { mask: ['UNIT', 'STRUCTURE'], radius: 1, mass: 0, stats: { hpMax: 9000, damage: 0, atkInterval: 99, range: 1, vision: 8 } },
};
const I = (ctx, id) => ctx.world.idx(id);
const f = (ctx) => ctx.world.f;
const hp = (ctx, id) => f(ctx).hp[I(ctx, id)];
const lost = (ctx, id) => f(ctx).hpMax[I(ctx, id)] - hp(ctx, id);
function step(ctx, n = 1) { for (let k = 0; k < n; k++) { stepSim(ctx); stepTraits(ctx); } }
const SLOT = { q: 0, w: 1, e: 2, r: 3 };

// One hero (team 0) at (20, 20) facing +x, units as [kind, team, x, z]. Regen off so numbers are exact.
function arena(heroId, units = [], opts = {}) {
  const ctx = createSimContext({ seed: 11, content });
  installHooks(ctx);
  const me = spawnUnit(ctx, heroId, 0, opts.x ?? 20, opts.z ?? 20);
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
// Issue a cast and step until it goes off; returns the number of ticks it took.
function castNow(a, slot, aim = {}, who = a.me) {
  const n0 = a.cast.length;
  issue(a.ctx, who, { type: 'cast', slot, ...aim });
  for (let k = 1; k < 120; k++) { step(a.ctx); if (a.cast.length > n0) return k; }
  throw new Error('cast did not go off');
}
function costCheck(a, id, rank, manaBefore) {
  const row = BIBLE[id], i = I(a.ctx, a.me);
  if (row.mana !== undefined) assert.ok(near(f(a.ctx).mana[i], manaBefore - rv(row.mana, rank)), `${id} mana ${rv(row.mana, rank)}`);
  if (row.cd !== undefined) {
    const left = cooldownLeft(a.ctx, a.me, SLOT[id.split('.')[1]]);
    assert.ok(left <= T(rv(row.cd, rank)) && left >= T(rv(row.cd, rank)) - 2, `${id} cooldown ${rv(row.cd, rank)} s (left ${left} ticks)`);
  }
}
function prep(a, id, rank) {
  setRank(a.ctx, a.me, SLOT[id.split('.')[1]], rank);
  return f(a.ctx).mana[I(a.ctx, a.me)];
}
const ticksLeft = (ctx, id, st) => { const s = statusInfo(ctx, id, st); return s ? s.ticks : 0; };

// ---------- static rows ----------
test('every BIBLE row matches the content data (target, size, range, cooldown, mana, ranks)', () => {
  assert.equal(Object.keys(BIBLE).length, 24);
  for (const [id, row] of Object.entries(BIBLE)) {
    const a = C.ABILITY_BY_ID[id];
    assert.ok(a, id + ' exists');
    assert.equal(a.target, row.target, id + ' target');
    const info = C.abilityInfo(id);
    if (row.radius !== undefined && row.target !== 'passive') assert.equal(info.radius, row.radius, id + ' radius');
    if (row.width !== undefined) assert.equal(info.width, row.width, id + ' width');
    if (row.angle !== undefined) assert.equal(info.angle, row.angle, id + ' cone angle');
    if (row.telegraph !== undefined) assert.equal(info.telegraph, row.telegraph, id + ' telegraph');
    for (const r of RANKS) {
      if (row.range !== undefined && row.target !== 'passive') assert.equal(rv(a.range, r), rv(row.range, r), `${id} range r${r}`);
      if (row.cd !== undefined) assert.equal(rv(a.cooldown, r), rv(row.cd, r), `${id} cooldown r${r}`);
      if (row.mana !== undefined) assert.equal(rv(a.cost.mana, r), rv(row.mana, r), `${id} mana r${r}`);
    }
    const slot = id.split('.')[1];
    assert.equal(a.levels, 3, id + ' has 3 ranks');
    assert.equal(C.HEROES[id.split('.')[0]].slots[slot.toUpperCase()], id, id + ' sits in slot ' + slot.toUpperCase());
  }
  for (const [hero, st] of Object.entries(TRAITS)) assert.equal(C.HEROES[hero].traitStatus, st, hero + ' trait');
});

// ---------- Brannoc ----------
test('Brannoc Q Shovelful of Coals: radius 2.5 after 0.4 s, burn 3 s, slow 20% for 2 s', () => {
  for (const r of RANKS) {
    const a = arena('brannoc', [['dummy', 1, 25, 20], ['dummy', 1, 25, 22.9], ['dummy', 1, 25, 23.1]]);
    const m0 = prep(a, 'brannoc.q', r), [c, edge, out] = a.ids;
    const sp0 = f(a.ctx).speed[I(a.ctx, c)];
    castNow(a, 0, { x: 25, z: 20 });
    costCheck(a, 'brannoc.q', r, m0);
    step(a.ctx, T(0.4) - 1);
    assert.equal(lost(a.ctx, c), 0, 'nothing before the 0.4 s telegraph');
    step(a.ctx, 1);
    const d = BIBLE['brannoc.q'].dmg[r - 1] * AR;
    assert.ok(near(lost(a.ctx, c), d), `rank ${r} hit ${lost(a.ctx, c)} vs ${d}`);
    assert.ok(near(lost(a.ctx, edge), d), 'edge of the circle');
    assert.equal(lost(a.ctx, out), 0, 'outside 2.5');
    assert.equal(ticksLeft(a.ctx, c, 'brannoc.burn'), T(3), 'burn 3 s');
    assert.equal(ticksLeft(a.ctx, c, 'slow'), T(2), 'slow 2 s');
    step(a.ctx, 1);
    assert.ok(near(f(a.ctx).speed[I(a.ctx, c)], sp0 * 0.8), 'slowed 20%');
    step(a.ctx, T(3.2));
    assert.ok(near(lost(a.ctx, c), d + [15, 20, 25][r - 1] * 3 * AR), 'burn 3 s at 15 / 20 / 25 per s');
    assert.ok(near(f(a.ctx).speed[I(a.ctx, c)], sp0), 'slow gone');
  }
});

test('Brannoc W Bellows Blast: cone 90 deg length 4, pushes 2.5 tiles', () => {
  for (const r of RANKS) {
    const a = arena('brannoc', [['dummy', 1, 22, 20], ['dummy', 1, 20, 23], ['dummy', 1, 24.7, 21.3]]);
    const m0 = prep(a, 'brannoc.w', r), [front, side, far] = a.ids;
    castNow(a, 1, { x: 30, z: 20 });
    costCheck(a, 'brannoc.w', r, m0);
    step(a.ctx, 1);
    assert.ok(near(lost(a.ctx, front), BIBLE['brannoc.w'].dmg[r - 1] * AR), 'front hit');
    assert.equal(lost(a.ctx, side), 0, 'outside the 90 deg cone');
    assert.equal(lost(a.ctx, far), 0, 'beyond length 4');
    let maxX = 0;
    for (let k = 0; k < T(0.5); k++) { step(a.ctx); maxX = Math.max(maxX, f(a.ctx).x[I(a.ctx, front)]); }
    assert.ok(near(maxX, 22 + 2.5, 0.05), 'pushed 2.5 tiles: ' + maxX);
  }
});

test('Brannoc E Banked Heat: 1 Heat per hero or tower hit, at 10 the next attack bursts radius 2 and stuns 0.8 s', () => {
  for (const r of RANKS) {
    const a = arena('brannoc', [['dummy', 1, 21.4, 20], ['dummy', 1, 20, 21.9], ['dummy', 1, 20, 23], ['dummy-creep', 1, 14, 20]]);
    prep(a, 'brannoc.e', r);
    const [tgt, inR, outR, creep] = a.ids, i = I(a.ctx, a.me);
    issue(a.ctx, a.me, { type: 'hold' });
    for (let k = 0; k < 3; k++) { queueDamage(a.ctx, { source: creep, target: a.me, amount: 1, type: 'true', flags: DMG.ATTACK }); step(a.ctx); }
    assert.equal(a.ctx.hc.heat[i], 0, 'creep hits give no Heat');
    for (let k = 0; k < 9; k++) { queueDamage(a.ctx, { source: tgt, target: a.me, amount: 1, type: 'true', flags: DMG.ATTACK }); step(a.ctx); }
    assert.equal(a.ctx.hc.heat[i], 9);
    assert.equal(statusCount(a.ctx, a.me, 'heat-ready'), 0);
    queueDamage(a.ctx, { source: tgt, target: a.me, amount: 1, type: 'true', flags: DMG.ATTACK });
    queueDamage(a.ctx, { source: tgt, target: a.me, amount: 1, type: 'true', flags: DMG.ATTACK });
    step(a.ctx);
    assert.equal(a.ctx.hc.heat[i], 10, 'max 10 Heat');
    assert.equal(statusCount(a.ctx, a.me, 'heat-ready'), 1, 'ready marker');
    issue(a.ctx, a.me, { type: 'attack', target: tgt });
    for (let k = 0; k < 90 && lost(a.ctx, inR) === 0; k++) step(a.ctx);
    const d = BIBLE['brannoc.e'].dmg[r - 1] * AR;
    assert.ok(near(lost(a.ctx, inR), d), `burst ${lost(a.ctx, inR)} vs ${d}`);
    assert.equal(lost(a.ctx, outR), 0, 'outside radius 2');
    assert.ok(hasFlag(a.ctx, inR, FLAG.STUN), 'stunned');
    assert.ok(ticksLeft(a.ctx, inR, 'stun') >= T(0.8) - 1 && ticksLeft(a.ctx, inR, 'stun') <= T(0.8), 'stun 0.8 s');
    assert.equal(a.ctx.hc.heat[i], 0, 'Heat resets');
    const before = lost(a.ctx, inR);
    step(a.ctx, T(1.6));
    assert.equal(lost(a.ctx, inR), before, 'the next attack does not burst');
  }
});

test('Brannoc R Furnace Drop: leap to 8, radius 3.5 stun, burning ground 3 s at 30 per s', () => {
  for (const r of RANKS) {
    const a = arena('brannoc', [['dummy', 1, 27, 20], ['dummy', 1, 27, 23.9], ['dummy', 1, 27, 24.2]]);
    const m0 = prep(a, 'brannoc.r', r), [c, edge, out] = a.ids;
    castNow(a, 3, { x: 27, z: 20 });
    costCheck(a, 'brannoc.r', r, m0);
    for (let k = 0; k < 40 && lost(a.ctx, c) === 0; k++) step(a.ctx);
    const d = BIBLE['brannoc.r'].dmg[r - 1] * AR;
    assert.ok(near(lost(a.ctx, c), d), `land ${lost(a.ctx, c)} vs ${d}`);
    assert.ok(near(f(a.ctx).x[I(a.ctx, a.me)], 27, 0.6), 'Brannoc landed at the point');
    assert.ok(near(lost(a.ctx, edge), d), 'edge of 3.5');
    assert.equal(lost(a.ctx, out), 0, 'outside 3.5');
    assert.ok(hasFlag(a.ctx, c, FLAG.STUN), 'stunned');
    step(a.ctx, T(3.5));
    assert.ok(near(lost(a.ctx, c) - d, 30 * 3 * AR), `ground 3 s at 30 per s: ${(lost(a.ctx, c) - d) / AR}`);
  }
});

// ---------- Sela ----------
test('Sela Q Fuse Bolt: width 0.8 to 10, sticks in the first enemy, pops after 0.8 s for 50% more in radius 1.5', () => {
  for (const r of RANKS) {
    const a = arena('sela', [['dummy', 1, 26, 20], ['dummy', 1, 28, 20], ['dummy', 1, 26, 22.1]]);
    const m0 = prep(a, 'sela.q', r), [first, behind, side] = a.ids;
    castNow(a, 0, { x: 40, z: 20 });
    costCheck(a, 'sela.q', r, m0);
    for (let k = 0; k < 60 && lost(a.ctx, first) === 0; k++) step(a.ctx);
    const d = BIBLE['sela.q'].dmg[r - 1] * AR;
    assert.ok(near(lost(a.ctx, first), d), 'hit');
    assert.equal(lost(a.ctx, behind), 0, 'first enemy only');
    assert.ok(statusCount(a.ctx, first, 'sela.fuse'), 'fuse sticks');
    step(a.ctx, T(0.8));
    assert.ok(near(lost(a.ctx, first), d + d * 1.5), 'pop 150%');
    assert.ok(near(lost(a.ctx, behind), d * 1.5), 'pop reaches 1.5 tiles');
    assert.equal(lost(a.ctx, side), 0, 'outside the pop');
  }
});

test('Sela W Flare: radius 6 for 6 s, lights and reveals, enemies inside take +10/15/20% from Sela only', () => {
  for (const r of RANKS) {
    const a = arena('sela', [['dummy', 1, 30, 20], ['dummy', 0, 18, 20], ['dummy', 1, 30, 26.7]]);
    const m0 = prep(a, 'sela.w', r), [foe, ally, out] = a.ids;
    castNow(a, 1, { x: 30, z: 20 });
    costCheck(a, 'sela.w', r, m0);
    // the zone marks enemies inside every 0.5 s
    for (let k = 0; k < T(0.6) && !statusCount(a.ctx, foe, 'sela.flared'); k++) step(a.ctx);
    let lights = 0;
    a.ctx.world.each(S.MASK.LIGHT, () => lights++);
    assert.ok(lights >= 1, 'a light at the flare');
    assert.ok(S.canSee(a.ctx, 0, foe), 'the area is revealed');
    queueDamage(a.ctx, { source: a.me, target: foe, amount: 100, type: 'true', flags: 0 });
    queueDamage(a.ctx, { source: ally, target: foe, amount: 100, type: 'true', flags: 0 });
    queueDamage(a.ctx, { source: a.me, target: out, amount: 100, type: 'true', flags: 0 });
    step(a.ctx);
    assert.ok(near(lost(a.ctx, foe), 100 * (1 + BIBLE['sela.w'].amp[r - 1] / 100) + 100), 'amplified from Sela only: ' + lost(a.ctx, foe));
    assert.equal(lost(a.ctx, out), 100, 'outside radius 6 is not amplified');
    step(a.ctx, T(6) + 20);
    const l0 = lost(a.ctx, foe);
    queueDamage(a.ctx, { source: a.me, target: foe, amount: 100, type: 'true', flags: 0 });
    step(a.ctx);
    assert.equal(lost(a.ctx, foe) - l0, 100, 'flare over after 6 s');
  }
});

test('Sela E Quick Step: dash 3.5, next attack within 3 s deals +40/70/100', () => {
  for (const r of RANKS) {
    const a = arena('sela', [['dummy', 1, 28, 20]]);
    const m0 = prep(a, 'sela.e', r), [foe] = a.ids;
    castNow(a, 2, { x: 30, z: 20 });
    costCheck(a, 'sela.e', r, m0);
    step(a.ctx, T(0.3));
    assert.ok(near(f(a.ctx).x[I(a.ctx, a.me)], 23.5, 0.05), 'dashed 3.5: ' + f(a.ctx).x[I(a.ctx, a.me)]);
    assert.ok(ticksLeft(a.ctx, a.me, 'sela.quick-step') > 0 && ticksLeft(a.ctx, a.me, 'sela.quick-step') <= T(3), 'window 3 s');
    issue(a.ctx, a.me, { type: 'attack', target: foe });
    for (let k = 0; k < 90 && lost(a.ctx, foe) === 0; k++) step(a.ctx);
    assert.ok(near(lost(a.ctx, foe), 52 + BIBLE['sela.e'].bonus[r - 1]), 'first attack ' + lost(a.ctx, foe));
    const l1 = lost(a.ctx, foe);
    for (let k = 0; k < 90 && lost(a.ctx, foe) === l1; k++) step(a.ctx);
    assert.ok(near(lost(a.ctx, foe) - l1, 52), 'second attack has no bonus');
    // unused, it fades after 3 s
    const b = arena('sela', []);
    prep(b, 'sela.e', r);
    castNow(b, 2, { x: 30, z: 20 });
    step(b.ctx, T(3) + 1);
    assert.equal(statusCount(b.ctx, b.me, 'sela.quick-step'), 0, 'gone after 3 s');
  }
});

test('Sela R Wickstorm: 10 bolts over 2.5 s across a 60 deg cone of length 8; a stun or a move ends it', () => {
  const ang = (p) => (-30 + 60 * (p - 1) / 9) * Math.PI / 180;
  for (const r of RANKS) {
    const units = [];
    for (let p = 1; p <= 10; p++) units.push(['dummy-small', 1, 20 + 7.3 * Math.cos(ang(p)), 20 + 7.3 * Math.sin(ang(p))]);
    units.push(['dummy', 1, 20 + 9.5, 20]);
    const a = arena('sela', units);
    const m0 = prep(a, 'sela.r', r);
    castNow(a, 3, { x: 30, z: 20 });
    costCheck(a, 'sela.r', r, m0);
    step(a.ctx, T(2.5) + 20);
    const d = BIBLE['sela.r'].dmg[r - 1] * AR;
    for (let p = 0; p < 10; p++) assert.ok(near(lost(a.ctx, a.ids[p]), d), `bolt ${p + 1} hit once: ${lost(a.ctx, a.ids[p]) / AR}`);
    assert.equal(lost(a.ctx, a.ids[10]), 0, 'beyond length 8');
  }
  // a stun after 1 s ends the channel early
  const b = arena('sela', [['dummy', 1, 25, 20]]);
  prep(b, 'sela.r', 1);
  castNow(b, 3, { x: 30, z: 20 });
  step(b.ctx, T(1));
  S.applyStatus(b.ctx, b.me, 'stun', b.ids[0], { duration: 0.5 });
  step(b.ctx, 2);
  const l0 = lost(b.ctx, b.ids[0]);
  step(b.ctx, T(2));
  assert.ok(lost(b.ctx, b.ids[0]) - l0 <= 45 * AR + 1e-6, 'no bolts after the stun (one in flight at most)');
  // a move order ends it
  const c = arena('sela', [['dummy', 1, 25, 20]]);
  prep(c, 'sela.r', 1);
  castNow(c, 3, { x: 30, z: 20 });
  step(c.ctx, T(0.5));
  issue(c.ctx, c.me, { type: 'move', x: 10, z: 20 });
  step(c.ctx, 2);
  const m0 = lost(c.ctx, c.ids[0]);
  step(c.ctx, T(2));
  assert.ok(lost(c.ctx, c.ids[0]) - m0 <= 45 * AR + 1e-6, 'moving ends it');
});

// ---------- Oriel ----------
test('Oriel Q Lens Beam: 0.5 s focus, line width 1 length 9, hurts enemies and heals allies', () => {
  for (const r of RANKS) {
    const a = arena('oriel', [['dummy', 1, 27, 20], ['dummy', 0, 24, 20], ['dummy', 1, 24, 21.6], ['dummy', 1, 30.1, 20]]);
    const m0 = prep(a, 'oriel.q', r), [foe, ally, side, far] = a.ids;
    f(a.ctx).hp[I(a.ctx, ally)] -= 1000;
    const k = castNow(a, 0, { x: 40, z: 20 });
    assert.ok(k >= T(0.5), '0.5 s focus before it fires');
    costCheck(a, 'oriel.q', r, m0);
    step(a.ctx, 1);
    assert.ok(near(lost(a.ctx, foe), BIBLE['oriel.q'].dmg[r - 1] * AR), 'enemy on the line');
    assert.ok(near(lost(a.ctx, ally), 1000 - BIBLE['oriel.q'].heal[r - 1]), 'ally healed ' + (1000 - lost(a.ctx, ally)));
    assert.equal(lost(a.ctx, side), 0, 'off the 1 wide line');
    assert.equal(lost(a.ctx, far), 0, 'beyond 9');
  }
});

test('Oriel W Glass Bulwark: ally shield 4 s, breaking shards hit enemies in radius 2', () => {
  for (const r of RANKS) {
    const a = arena('oriel', [['dummy', 0, 23, 20], ['dummy', 1, 24.5, 20], ['dummy', 1, 23, 22.6]]);
    const m0 = prep(a, 'oriel.w', r), [ally, near2, far2] = a.ids;
    castNow(a, 1, { target: ally });
    costCheck(a, 'oriel.w', r, m0);
    step(a.ctx, 1);
    const sh = BIBLE['oriel.w'].shield[r - 1];
    assert.equal(statusInfo(a.ctx, ally, 'oriel.bulwark').shield, sh, 'shield amount');
    assert.ok(ticksLeft(a.ctx, ally, 'oriel.bulwark') <= T(4) && ticksLeft(a.ctx, ally, 'oriel.bulwark') >= T(4) - 2, 'lasts 4 s');
    queueDamage(a.ctx, { source: near2, target: ally, amount: sh + 50, type: 'true', flags: 0 });
    step(a.ctx, 2);
    assert.ok(near(lost(a.ctx, ally), 50), 'shield absorbed its amount');
    assert.ok(near(lost(a.ctx, near2), BIBLE['oriel.w'].dmg[r - 1] * AR), 'shards in radius 2');
    assert.equal(lost(a.ctx, far2), 0, 'no shards outside 2');
    // not broken: it fades after 4 s
    const b = arena('oriel', [['dummy', 0, 23, 20]]);
    prep(b, 'oriel.w', r);
    castNow(b, 1, { target: b.ids[0] });
    step(b.ctx, T(4) + 1);
    assert.equal(statusCount(b.ctx, b.ids[0], 'oriel.bulwark'), 0, 'gone after 4 s');
  }
});

test('Oriel E Molten Bead: point radius 1.5, roots 1.0 / 1.3 / 1.6 s', () => {
  for (const r of RANKS) {
    const a = arena('oriel', [['dummy', 1, 26, 20], ['dummy', 1, 26, 21.9], ['dummy', 1, 26, 22.1]]);
    const m0 = prep(a, 'oriel.e', r), [c, edge, out] = a.ids;
    castNow(a, 2, { x: 26, z: 20 });
    costCheck(a, 'oriel.e', r, m0);
    for (let k = 0; k < 60 && lost(a.ctx, c) === 0; k++) step(a.ctx);
    const d = BIBLE['oriel.e'].dmg[r - 1] * AR;
    assert.ok(near(lost(a.ctx, c), d), 'bead');
    assert.ok(near(lost(a.ctx, edge), d), 'edge of 1.5');
    assert.equal(lost(a.ctx, out), 0, 'outside 1.5');
    assert.ok(hasFlag(a.ctx, c, FLAG.ROOT));
    assert.equal(ticksLeft(a.ctx, c, 'root'), T([1.0, 1.3, 1.6][r - 1]), 'root time');
  }
});

test('Oriel R Prism Dome: radius 4 for 4 / 5 / 6 s, allies heal each second, enemy projectiles stop at the wall', () => {
  for (const r of RANKS) {
    const a = arena('oriel', [['dummy', 0, 24, 20]]);
    const m0 = prep(a, 'oriel.r', r), [ally, sela, ally2] = a.ids;
    f(a.ctx).hp[I(a.ctx, ally)] -= 2000;
    castNow(a, 3, { x: 24, z: 21 });
    costCheck(a, 'oriel.r', r, m0);
    const lasts = BIBLE['oriel.r'].lasts[r - 1];
    step(a.ctx, T(lasts) + 15);
    assert.ok(near(2000 - lost(a.ctx, ally), lasts * BIBLE['oriel.r'].heal[r - 1]), `healed ${2000 - lost(a.ctx, ally)} over ${lasts} s`);
    // projectiles: a Fuse Bolt from outside at an ally inside
    const b = arena('oriel', [['dummy', 0, 24, 22], ['sela', 1, 12, 22]]);
    prep(b, 'oriel.r', r);
    castNow(b, 3, { x: 24, z: 21 });
    setRank(b.ctx, b.ids[1], 0, 1);
    castNow(b, 0, { x: 30, z: 22 }, b.ids[1]);
    step(b.ctx, 45);
    assert.equal(lost(b.ctx, b.ids[0]), 0, 'the bolt stops at the dome');
  }
});

// ---------- Mirrow ----------
test('Mirrow Q Dust Veil: radius 3, enemies miss 50% for 2 s, Mirrow hidden 1.5 / 2 / 2.5 s until she attacks', () => {
  for (const r of RANKS) {
    const a = arena('mirrow', [['dummy', 1, 22.9, 20], ['dummy', 1, 23.6, 20]]);
    const m0 = prep(a, 'mirrow.q', r), [inR, out] = a.ids;
    castNow(a, 0, {});
    costCheck(a, 'mirrow.q', r, m0);
    step(a.ctx, 1);
    assert.equal(f(a.ctx).miss[I(a.ctx, inR)], 50, 'miss 50%');
    assert.equal(f(a.ctx).miss[I(a.ctx, out)], 0, 'outside 3');
    assert.ok(ticksLeft(a.ctx, inR, 'mirrow.blind') >= T(2) - 2, 'blind 2 s');
    assert.ok(hasFlag(a.ctx, a.me, FLAG.HIDDEN), 'hidden');
    const veil = [1.5, 2, 2.5][r - 1];
    assert.ok(ticksLeft(a.ctx, a.me, 'mirrow.veiled') <= T(veil) && ticksLeft(a.ctx, a.me, 'mirrow.veiled') >= T(veil) - 2, 'hidden time');
    issue(a.ctx, a.me, { type: 'attack', target: inR });
    for (let k = 0; k < 60 && lost(a.ctx, inR) === 0; k++) step(a.ctx);
    assert.ok(!hasFlag(a.ctx, a.me, FLAG.HIDDEN), 'attacking reveals her');
  }
});

test('Mirrow W Hook Rend: two slashes at range 1.8, the second bleeds 4 s', () => {
  for (const r of RANKS) {
    const a = arena('mirrow', [['dummy', 1, 21.7, 20]]);
    const m0 = prep(a, 'mirrow.w', r), [foe] = a.ids;
    castNow(a, 1, { target: foe });
    costCheck(a, 'mirrow.w', r, m0);
    step(a.ctx, 1);
    const d = BIBLE['mirrow.w'].dmg[r - 1] * AR;
    assert.ok(near(lost(a.ctx, foe), d), 'first slash');
    assert.equal(statusCount(a.ctx, foe, 'mirrow.bleed'), 0);
    step(a.ctx, T(0.3));
    assert.ok(near(lost(a.ctx, foe), 2 * d), 'second slash');
    assert.equal(ticksLeft(a.ctx, foe, 'mirrow.bleed') > T(4) - 10, true, 'bleed 4 s');
    issue(a.ctx, a.me, { type: 'hold' });
    issue(a.ctx, a.me, { type: 'stop' });
    const l = lost(a.ctx, foe);
    step(a.ctx, T(4.5));
    assert.ok(lost(a.ctx, foe) - l >= 4 * BIBLE['mirrow.w'].bleed[r - 1] * AR - 1e-6, 'bleed 4 s at 10 / 15 / 20');
  }
});

test('Mirrow E Moth Flit: blink 6 / 7 / 8; at night +2 range and half cooldown', () => {
  for (const r of RANKS) {
    const range = [6, 7, 8][r - 1];
    const a = arena('mirrow', []);
    const m0 = prep(a, 'mirrow.e', r);
    const k = castNow(a, 2, { x: 20 + range, z: 20 });
    assert.ok(k <= T(CP('mirrow.e')) + 2, 'no walking inside the range');
    costCheck(a, 'mirrow.e', r, m0);
    step(a.ctx, 1);
    assert.ok(near(f(a.ctx).x[I(a.ctx, a.me)], 20 + range, 0.05), 'blinked ' + f(a.ctx).x[I(a.ctx, a.me)]);
    const n = arena('mirrow', []);
    setNight(n.ctx, true);
    prep(n, 'mirrow.e', r);
    const kn = castNow(n, 2, { x: 20 + range + 2, z: 20 });
    assert.ok(kn <= T(CP('mirrow.e')) + 2, 'night range +2 needs no walk');
    step(n.ctx, 1);
    assert.ok(near(f(n.ctx).x[I(n.ctx, n.me)], 22 + range, 0.05), 'night blink ' + f(n.ctx).x[I(n.ctx, n.me)]);
    const left = cooldownLeft(n.ctx, n.me, 2);
    assert.ok(left <= T([12, 10, 8][r - 1] / 2) && left >= T([12, 10, 8][r - 1] / 2) - 3, 'half cooldown at night');
    setNight(n.ctx, false);
    assert.equal(n.ctx.abilities.list[n.ctx.abilities.byId.get('mirrow.e')].cooldown[r - 1], [12, 10, 8][r - 1], 'day numbers back');
  }
});

test('Mirrow R Lampsnuffer: enemy hero within 5, damage + 10% missing HP, vision 2 and silence 1.5 / 2 / 2.5 s', () => {
  for (const r of RANKS) {
    const a = arena('mirrow', [['gorrum', 1, 24, 20], ['dummy-creep', 1, 22, 21]]);
    const m0 = prep(a, 'mirrow.r', r), [foe] = a.ids;
    const i = I(a.ctx, foe);
    f(a.ctx).hp[i] = f(a.ctx).hpMax[i] - 300;
    castNow(a, 3, { target: foe });
    costCheck(a, 'mirrow.r', r, m0);
    step(a.ctx, 3);
    const d = (BIBLE['mirrow.r'].dmg[r - 1] + 30) * AR; // 10% of 300 missing
    assert.ok(near(lost(a.ctx, foe) - 300, d, 0.2), `damage ${lost(a.ctx, foe) - 300} vs ${d}`);
    assert.ok(hasFlag(a.ctx, foe, FLAG.SILENCE), 'silenced');
    assert.equal(getBase(a.ctx, foe, 'vision'), 2, 'vision 2');
    const sil = [1.5, 2, 2.5][r - 1];
    step(a.ctx, T(sil) + 3);
    assert.ok(!hasFlag(a.ctx, foe, FLAG.SILENCE), 'silence over');
    assert.equal(getBase(a.ctx, foe, 'vision'), 13, 'vision back');
    assert.ok(near(f(a.ctx).x[I(a.ctx, a.me)], 24, 1.2), 'she dived onto the target');
  }
  // creeps are not valid targets
  const b = arena('mirrow', [['dummy-creep', 1, 22, 20]]);
  prep(b, 'mirrow.r', 1);
  issue(b.ctx, b.me, { type: 'cast', slot: 3, target: b.ids[0] });
  step(b.ctx, 30);
  assert.equal(b.cast.length, 0, 'enemy hero only: no cast on a creep');
  assert.equal(lost(b.ctx, b.ids[0]), 0);
});

// ---------- Gorrum ----------
test('Gorrum Q Root Snare: width 1.2 to 8, passes creeps, roots and drags the first hero 2 tiles', () => {
  for (const r of RANKS) {
    const a = arena('gorrum', [['dummy-creep', 1, 23, 20], ['dummy', 1, 26, 20], ['dummy', 1, 27.5, 20]]);
    const m0 = prep(a, 'gorrum.q', r), [creep, hero, behind] = a.ids;
    castNow(a, 0, { x: 40, z: 20 });
    costCheck(a, 'gorrum.q', r, m0);
    for (let k = 0; k < 60 && lost(a.ctx, hero) === 0; k++) step(a.ctx);
    assert.equal(lost(a.ctx, creep), 0, 'creep not hit');
    assert.ok(near(lost(a.ctx, hero), BIBLE['gorrum.q'].dmg[r - 1] * AR));
    assert.equal(lost(a.ctx, behind), 0, 'first hero only');
    assert.equal(ticksLeft(a.ctx, hero, 'root'), T([1.0, 1.3, 1.6][r - 1]), 'root time');
    step(a.ctx, T(0.3));
    assert.ok(near(f(a.ctx).x[I(a.ctx, hero)], 24, 0.05), 'dragged 2 tiles: ' + f(a.ctx).x[I(a.ctx, hero)]);
  }
});

test('Gorrum W Stonefall Slam: radius 2.8 around him, slow 35% for 1.5 s', () => {
  for (const r of RANKS) {
    const a = arena('gorrum', [['dummy', 1, 23.2, 20], ['dummy', 1, 23.4, 20]]);
    const m0 = prep(a, 'gorrum.w', r), [inR, out] = a.ids;
    const sp0 = f(a.ctx).speed[I(a.ctx, inR)];
    castNow(a, 1, {});
    costCheck(a, 'gorrum.w', r, m0);
    step(a.ctx, 1);
    assert.ok(near(lost(a.ctx, inR), BIBLE['gorrum.w'].dmg[r - 1] * AR));
    assert.equal(lost(a.ctx, out), 0, 'outside 2.8');
    assert.ok(near(f(a.ctx).speed[I(a.ctx, inR)], sp0 * 0.65), 'slowed 35%');
    assert.ok(ticksLeft(a.ctx, inR, 'slow') >= T(1.5) - 2, 'slow 1.5 s');
  }
});

test('Gorrum E Overgrowth: toggle; 2 / 4 / 6% max HP per s, -15% speed, 8 mana per s', () => {
  for (const r of RANKS) {
    const a = arena('gorrum', []);
    prep(a, 'gorrum.e', r);
    const i = I(a.ctx, a.me), F = f(a.ctx);
    const sp0 = F.speed[i];
    F.hp[i] = 100;
    const mana0 = F.mana[i];
    let healed = 0;
    a.ctx.events.on('healed', (e) => { if (e.target === a.me) healed += e.amount; });
    castNow(a, 2, {});
    step(a.ctx, 1);
    assert.ok(near(F.speed[i], sp0 * 0.85), 'speed -15%');
    step(a.ctx, T(3));
    const per = F.hpMax[i] * BIBLE['gorrum.e'].regenPct[r - 1] / 100;
    assert.ok(near(healed, 3 * per, 1e-6), `regen ${healed} vs ${3 * per}`);
    assert.ok(near(mana0 - F.mana[i], 3 * 8, 8.01), 'drains about 8 mana per s: ' + (mana0 - F.mana[i]));
    step(a.ctx, T(2));
    castNow(a, 2, {});
    step(a.ctx, 1);
    assert.equal(statusCount(a.ctx, a.me, 'gorrum.overgrowth'), 0, 'toggled off');
    assert.ok(near(F.speed[i], sp0), 'speed back');
    // out of mana: it turns off
    const b = arena('gorrum', []);
    prep(b, 'gorrum.e', r);
    f(b.ctx).mana[I(b.ctx, b.me)] = 12;
    castNow(b, 2, {});
    step(b.ctx, T(3));
    assert.equal(statusCount(b.ctx, b.me, 'gorrum.overgrowth'), 0, 'ends with no mana');
  }
});

test('Gorrum R Elder Rising: 1.5x size for 8 / 10 / 12 s, +30% damage, +300 / 450 / 600 HP, cleave 50%, slow immune', () => {
  for (const r of RANKS) {
    const a = arena('gorrum', [['dummy', 1, 21.4, 20], ['dummy', 1, 21.4, 20.9], ['dummy', 1, 18.6, 20]]);
    const m0 = prep(a, 'gorrum.r', r), [tgt, beside, behind] = a.ids;
    const i = I(a.ctx, a.me), F = f(a.ctx), hp0 = F.hpMax[i], r0 = F.radius[i];
    castNow(a, 3, {});
    costCheck(a, 'gorrum.r', r, m0);
    step(a.ctx, 1);
    assert.ok(near(F.radius[i], r0 * 1.5), 'size 1.5x');
    assert.ok(near(F.damage[i], 56 * 1.3), '+30% damage');
    assert.equal(F.hpMax[i], hp0 + BIBLE['gorrum.r'].hp[r - 1], 'max HP');
    assert.ok(hasFlag(a.ctx, a.me, FLAG.SLOW_IMMUNE), 'slow immune');
    applyStatus(a.ctx, a.me, 'slow', tgt, { duration: 2, value: 50 });
    step(a.ctx, 1);
    assert.ok(near(F.speed[i], 5.4), 'slows do nothing');
    applyStatus(a.ctx, a.me, 'lisle.drift', a.me);
    step(a.ctx, 1);
    assert.ok(near(F.speed[i], 5.4 * 1.25), 'a slow cannot cancel the speed bonus from Drift');
    issue(a.ctx, a.me, { type: 'attack', target: tgt });
    for (let k = 0; k < 90 && lost(a.ctx, tgt) === 0; k++) step(a.ctx);
    step(a.ctx, 1);
    assert.ok(near(lost(a.ctx, tgt), 56 * 1.3), 'main hit');
    assert.ok(near(lost(a.ctx, beside), 56 * 1.3 * 0.5), 'cleave 50% in front: ' + lost(a.ctx, beside));
    assert.equal(lost(a.ctx, behind), 0, 'nothing behind');
    step(a.ctx, T([8, 10, 12][r - 1]) + 5);
    assert.ok(near(F.radius[i], r0), 'back to size');
    assert.equal(F.hpMax[i], hp0, 'HP back');
  }
});

// ---------- Wren ----------
test('Wren Q Resonant Shard: width 0.8 to 11, pierces, marks Resonating 3 s', () => {
  for (const r of RANKS) {
    const a = arena('wren', [['dummy', 1, 24, 20], ['dummy', 1, 28, 20.3], ['dummy', 1, 30, 20], ['dummy', 1, 24, 21.8]]);
    const m0 = prep(a, 'wren.q', r), [x1, x2, x3, off] = a.ids;
    castNow(a, 0, { x: 40, z: 20 });
    costCheck(a, 'wren.q', r, m0);
    step(a.ctx, 40);
    const d = BIBLE['wren.q'].dmg[r - 1] * AR;
    for (const u of [x1, x2, x3]) assert.ok(near(lost(a.ctx, u), d), 'pierced ' + lost(a.ctx, u));
    assert.equal(lost(a.ctx, off), 0, 'off the line');
    assert.ok(statusCount(a.ctx, x3, 'wren.resonating'), 'marked');
    const b = arena('wren', [['dummy', 1, 24, 20]]);
    prep(b, 'wren.q', r);
    castNow(b, 0, { x: 40, z: 20 });
    for (let k = 0; k < 30 && !statusCount(b.ctx, b.ids[0], 'wren.resonating'); k++) step(b.ctx);
    assert.equal(ticksLeft(b.ctx, b.ids[0], 'wren.resonating'), T(3), 'mark 3 s');
  }
});

test('Wren W Echo Note: radius 2.2 after 0.6 s; Resonating enemies are stunned 1.0 s and lose the mark', () => {
  for (const r of RANKS) {
    const a = arena('wren', [['dummy', 1, 26, 20], ['dummy', 1, 26, 22.6], ['dummy', 1, 26, 22.8]]);
    const m0 = prep(a, 'wren.w', r), [marked, edge, out] = a.ids;
    applyStatus(a.ctx, marked, 'wren.resonating', a.me);
    castNow(a, 1, { x: 26, z: 20 });
    costCheck(a, 'wren.w', r, m0);
    step(a.ctx, T(0.6) - 1);
    assert.equal(lost(a.ctx, marked), 0, 'telegraph 0.6 s');
    step(a.ctx, 1);
    const d = BIBLE['wren.w'].dmg[r - 1] * AR;
    assert.ok(near(lost(a.ctx, marked), d));
    assert.ok(near(lost(a.ctx, edge), d), 'edge of 2.2');
    assert.equal(lost(a.ctx, out), 0, 'outside');
    assert.ok(hasFlag(a.ctx, marked, FLAG.STUN), 'marked one stunned');
    assert.equal(ticksLeft(a.ctx, marked, 'stun'), T(1), 'stun 1.0 s');
    assert.equal(statusCount(a.ctx, marked, 'wren.resonating'), 0, 'mark used up');
    assert.ok(!hasFlag(a.ctx, edge, FLAG.STUN), 'unmarked one not stunned');
  }
});

test('Wren E Shatterward: shield for 2.5 s; when it breaks or ends it slows enemies in radius 2 by 40% for 1.5 s', () => {
  for (const r of RANKS) {
    for (const breakIt of [true, false]) {
      const a = arena('wren', [['dummy', 1, 21.4, 20], ['dummy', 1, 23, 20]]);
      const m0 = prep(a, 'wren.e', r), [inR, out] = a.ids;
      const sp0 = f(a.ctx).speed[I(a.ctx, inR)];
      castNow(a, 2, {});
      costCheck(a, 'wren.e', r, m0);
      step(a.ctx, 1);
      const sh = BIBLE['wren.e'].shield[r - 1];
      assert.equal(statusInfo(a.ctx, a.me, 'wren.shatterward').shield, sh, 'shield amount');
      if (breakIt) { queueDamage(a.ctx, { source: inR, target: a.me, amount: sh + 10, type: 'true', flags: 0 }); step(a.ctx, 2); assert.ok(near(lost(a.ctx, a.me), 10)); }
      else step(a.ctx, T(2.5) + 1);
      assert.equal(statusCount(a.ctx, a.me, 'wren.shatterward'), 0, 'shell gone');
      assert.ok(near(f(a.ctx).speed[I(a.ctx, inR)], sp0 * 0.6), 'slowed 40% ' + (breakIt ? 'on break' : 'on end'));
      assert.ok(ticksLeft(a.ctx, inR, 'slow') >= T(1.5) - 5 && ticksLeft(a.ctx, inR, 'slow') <= T(1.5), 'slow 1.5 s: ' + ticksLeft(a.ctx, inR, 'slow'));
      assert.ok(near(f(a.ctx).speed[I(a.ctx, out)], sp0), 'outside radius 2');
    }
  }
});

test('Wren R Grand Chord: radius 5 to 10, three pulses 0.66 s apart, the last stuns 1.0 s; a move ends it', () => {
  for (const r of RANKS) {
    const a = arena('wren', [['dummy', 1, 28, 20], ['dummy', 1, 28, 25.4], ['dummy', 1, 28, 25.6]]);
    const m0 = prep(a, 'wren.r', r), [c, edge, out] = a.ids;
    castNow(a, 3, { x: 28, z: 20 });
    costCheck(a, 'wren.r', r, m0);
    const d = BIBLE['wren.r'].dmg[r - 1] * AR;
    const hits = [];
    for (let k = 0; k < T(2.2); k++) { const l = lost(a.ctx, c); step(a.ctx); if (lost(a.ctx, c) > l) hits.push(k); }
    assert.equal(hits.length, 3, 'three pulses ' + hits);
    assert.ok(Math.abs(hits[1] - hits[0] - T(0.66)) <= 1 && Math.abs(hits[2] - hits[1] - T(0.66)) <= 1, '0.66 s apart');
    assert.ok(near(lost(a.ctx, c), 3 * d), 'per pulse');
    assert.ok(near(lost(a.ctx, edge), 3 * d), 'edge of 5');
    assert.equal(lost(a.ctx, out), 0, 'outside 5');
  }
  const b = arena('wren', [['dummy', 1, 28, 20]]);
  prep(b, 'wren.r', 1);
  castNow(b, 3, { x: 28, z: 20 });
  let stunnedAt = -1;
  for (let k = 0; k < T(2.2) && stunnedAt < 0; k++) { step(b.ctx); if (hasFlag(b.ctx, b.ids[0], FLAG.STUN)) stunnedAt = k; }
  assert.ok(stunnedAt >= T(1.2), 'only the last pulse stuns');
  assert.ok(ticksLeft(b.ctx, b.ids[0], 'stun') >= T(1) - 1, 'stun 1.0 s');
  const c2 = arena('wren', [['dummy', 1, 28, 20]]);
  prep(c2, 'wren.r', 1);
  castNow(c2, 3, { x: 28, z: 20 });
  step(c2.ctx, 2);
  issue(c2.ctx, c2.me, { type: 'move', x: 10, z: 20 });
  step(c2.ctx, T(2));
  assert.ok(lost(c2.ctx, c2.ids[0]) <= 110 * AR + 1e-6, 'a move order ends the channel');
});

// ---------- traits ----------
test('Brannoc trait Heavy Frame: no knockback, 10% less tower damage', () => {
  const a = arena('brannoc', [['brannoc', 1, 22, 20], ['dummy-tower', 1, 15, 20], ['dummy', 1, 25, 20]], { x: 24 });
  const foeB = a.ids[0];
  // the enemy Brannoc blasts ours (team 0) from 22,20 toward +x
  setRank(a.ctx, foeB, 1, 1);
  const x0 = f(a.ctx).x[I(a.ctx, a.me)];
  castNow(a, 1, { x: 30, z: 20 }, foeB);
  step(a.ctx, T(0.5));
  assert.ok(near(f(a.ctx).x[I(a.ctx, a.me)], x0, 0.05), 'not knocked back');
  const l0 = lost(a.ctx, a.me);
  queueDamage(a.ctx, { source: a.ids[1], target: a.me, amount: 100, type: 'true', flags: DMG.ATTACK });
  step(a.ctx);
  assert.ok(near(lost(a.ctx, a.me) - l0, 90), 'tower hit -10%');
  const l1 = lost(a.ctx, a.me);
  queueDamage(a.ctx, { source: a.ids[2], target: a.me, amount: 100, type: 'true', flags: DMG.ATTACK });
  step(a.ctx);
  assert.ok(near(lost(a.ctx, a.me) - l1, 100), 'hero hit full');
});

test('Sela trait Candlehat: night vision 9 (others 7); day 13', () => {
  const a = arena('sela', [['oriel', 0, 10, 10]]);
  step(a.ctx, 3);
  assert.equal(getBase(a.ctx, a.me, 'vision'), 13, 'day 13');
  setDaylight(a.ctx, 0);
  step(a.ctx, 3);
  assert.equal(getBase(a.ctx, a.me, 'vision'), 9, 'Sela night 9');
  assert.equal(getBase(a.ctx, a.ids[0], 'vision'), 7, 'others night 7');
});

test('Oriel trait Warm Breath: allies he heals or shields gain 10% speed for 1.5 s', () => {
  const a = arena('oriel', [['dummy', 0, 23, 20], ['dummy', 0, 22, 25]]);
  const [ally, ally2] = a.ids;
  const sp0 = f(a.ctx).speed[I(a.ctx, ally)];
  setRank(a.ctx, a.me, 1, 1);
  castNow(a, 1, { target: ally });
  step(a.ctx, 1);
  assert.ok(near(f(a.ctx).speed[I(a.ctx, ally)], sp0 * 1.1), 'shield gives +10%');
  assert.ok(ticksLeft(a.ctx, ally, 'warm-breath-speed') <= T(1.5), '1.5 s');
  f(a.ctx).hp[I(a.ctx, ally2)] -= 100;
  queueDamage(a.ctx, { source: a.me, target: ally2, amount: 50, type: 'heal', flags: 0 });
  step(a.ctx, 1);
  assert.ok(near(f(a.ctx).speed[I(a.ctx, ally2)], sp0 * 1.1), 'heal gives +10%');
  step(a.ctx, T(1.5) + 1);
  assert.ok(near(f(a.ctx).speed[I(a.ctx, ally2)], sp0), 'gone after 1.5 s');
});

test('Mirrow trait Night-born: at night +10% speed and +8% damage', () => {
  const a = arena('mirrow', []);
  const i = I(a.ctx, a.me), F = f(a.ctx);
  step(a.ctx, 3);
  assert.ok(near(F.speed[i], 5.8) && near(F.damage[i], 54), 'day');
  setNight(a.ctx, true);
  step(a.ctx, 3);
  assert.ok(near(F.speed[i], 5.8 * 1.1) && near(F.damage[i], 54 * 1.08), 'night');
  setNight(a.ctx, false);
  step(a.ctx, 3);
  assert.ok(near(F.speed[i], 5.8) && near(F.damage[i], 54), 'day again');
});

test('Gorrum trait Deep Roots: +2 HP regen per s after standing still 1 s', () => {
  const a = arena('gorrum', []);
  const i = I(a.ctx, a.me), F = f(a.ctx);
  F.hp[i] = 100;
  step(a.ctx, T(1) - 1);
  assert.equal(F.hpRegen[i], 0, 'not yet');
  step(a.ctx, 2);
  assert.equal(F.hpRegen[i], 2, '+2 regen after 1 s');
  issue(a.ctx, a.me, { type: 'move', x: 30, z: 20 });
  step(a.ctx, 5);
  assert.equal(F.hpRegen[i], 0, 'moving stops it');
});

test('Wren trait Resonance: every 4th ability cast refunds 30 mana', () => {
  const a = arena('wren', []);
  setRank(a.ctx, a.me, 2, 1);
  const i = I(a.ctx, a.me), F = f(a.ctx);
  F.mana[i] = 300;
  const spent = [];
  for (let k = 0; k < 4; k++) {
    a.ctx.ab.cd[i * S.SLOT_COUNT + 2] = 0;
    const m = F.mana[i];
    castNow(a, 2, {});
    step(a.ctx, 1);
    spent.push(m - F.mana[i]);
  }
  assert.deepEqual(spent, [60, 60, 60, 30], 'the 4th cast refunds 30: ' + spent);
});

// R1 CR-motion 4: the sim's cast tick lands within one tick of the clip event the ability names
// (castEvent; 'end' is the end of the clip), and a leap lands within one tick of the clip's 'land'.
test('castPoint matches the pose tables: castEvent within 1 tick, leap land within 1 tick', async () => {
  const fs = await import('node:fs');
  const A = await import(R + 'engine/anim/index.js');
  const dir = new URL(R + 'game/content/anim/', import.meta.url);
  const idx = JSON.parse(fs.readFileSync(new URL('index.json', dir), 'utf8'));
  const units = A.mergeTables(idx.files.map((n) => A.loadPoseTables(JSON.parse(fs.readFileSync(new URL(n, dir), 'utf8'))))).units;
  const bad = [];
  let n = 0;
  for (const a of C.ABILITIES) {
    const hero = a.id.split('.')[0];
    if (!a.anim || !units[hero]) continue;
    n++;
    const clip = units[hero].clips[a.anim];
    if (!clip) { bad.push(a.id + ': no clip ' + a.anim); continue; }
    for (const k of ['animLoop', 'animOut']) if (a[k] && !units[hero].clips[a[k]]) bad.push(a.id + ': no clip ' + a[k]);
    const ev = a.castEvent === 'end' ? { t: clip.length } : clip.events.find((e) => e.name === a.castEvent);
    if (!ev) { bad.push(a.id + ': no event ' + a.castEvent + ' in ' + a.anim); continue; }
    const cast = T(a.castPoint);
    if (Math.abs(cast - ev.t * 30) > 1) bad.push(`${a.id}: cast tick ${cast}, ${a.castEvent} at ${(ev.t * 30).toFixed(1)}`);
    const leap = (a.effects || []).find((e) => e.op === 'leap');
    const land = clip.events.find((e) => e.name === 'land');
    if (leap && land && Math.abs(cast + T(leap.seconds) - land.t * 30) > 1) bad.push(`${a.id}: lands at tick ${cast + T(leap.seconds)}, land at ${(land.t * 30).toFixed(1)}`);
  }
  // 23 for the first six heroes, 16 more for the R5 wave (Pell, Hesper, Fenna, Ossery: every active and passive slot)
  // R6 P6A: 24 more for wave 2 (Corran, Ysolde, Dace, Hollin, Quill, Lisle: 4 actives each)
  assert.equal(n, 63, 'abilities with a clip');
  assert.deepEqual(bad, []);
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.stack)); process.exitCode = 1; }
}
console.log(`${passed}/${tests.length} kit checks passed`);
