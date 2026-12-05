// Bot runs: 20 seeded fights against each enemy and the boss, in side and plan coordinates, at two skill levels.
// Run: node qa/hairline/game.bot.test.mjs   (BOT_RUNS=50 for more seeds, BOT_SKILLS=0.25,0.6,0.9 for more levels)
// It prints the win rate table. It fails when the expert bot loses, when the novice does better than the
// expert, or when a fight is not the same twice.
import assert from 'node:assert/strict';
import { createGame, createBot, HERO } from '../../public/hairline/engine/game/index.js';

const RUNS = Number(process.env.BOT_RUNS || 20);
const SKILLS = (process.env.BOT_SKILLS || '0.25,0.9').split(',').map(Number);
const NOVICE = SKILLS[0], EXPERT = SKILLS[SKILLS.length - 1];
const FOES = ['killer_particle', 'via_void', 'seu_strike', 'hot_carrier', 'latchup'];
const VIEWS = ['side', 'plan'];
const PACK = 3;                       // an enemy fight is a pack of three
const LIMIT = { enemy: 60 * 90, boss: 60 * 300 };   // ticks

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

// One fight. The places of the pack come from the seed.
function fight(type, view, skill, seed) {
  const boss = type === 'latchup';
  const enemies = [];
  if (!boss) {
    let r = seed * 7919;
    const rnd = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < PACK; i++) enemies.push({ type, x: 220 + rnd() * 220, y: view === 'side' ? 120 + rnd() * 100 : 40 + rnd() * 190 });
  }
  const g = createGame({ seed, view, enemies, boss });
  const bot = createBot({ skill, seed });
  const limit = boss ? LIMIT.boss : LIMIT.enemy;
  let ticks = 0;
  for (; ticks < limit; ticks++) {
    g.step(bot.act(g));
    if (g.run.status !== 'playing' || (!boss && g.run.cleared)) break;
  }
  const win = boss ? g.run.status === 'won' : g.run.cleared && g.run.status !== 'dead';
  return { win, dead: g.run.status === 'dead', ticks, hp: g.run.hp, flasks: g.run.flasksMax - g.run.flasks, taken: g.run.damageTaken, cycles: g.run.bossCycles, phase: g.run.bossPhase, hash: g.hash() };
}

const table = {};
for (const type of FOES) for (const view of VIEWS) for (const skill of SKILLS) {
  const row = { type, view, skill, wins: 0, dead: 0, timeout: 0, ticks: 0, hp: 0, taken: 0, flasks: 0, cycles: 0 };
  for (let seed = 1; seed <= RUNS; seed++) {
    const r = fight(type, view, skill, seed);
    row.wins += r.win ? 1 : 0; row.dead += r.dead ? 1 : 0; row.timeout += !r.win && !r.dead ? 1 : 0;
    row.ticks += r.ticks; row.hp += r.hp; row.taken += r.taken; row.flasks += r.flasks; row.cycles += r.cycles;
  }
  table[type + '|' + view + '|' + skill] = row;
}
const get = (type, view, skill) => table[type + '|' + view + '|' + skill];

console.log(`\nWin rate over ${RUNS} seeded fights. An enemy fight is a pack of ${PACK}. Hero: ${HERO.hp} Integrity, ${HERO.flasks} flasks.`);
console.log('foe              view  skill  wins   dead  timeout  avg s  avg damage taken  flasks used');
for (const type of FOES) for (const view of VIEWS) for (const skill of SKILLS) {
  const r = get(type, view, skill);
  console.log(`${type.padEnd(16)} ${view}  ${String(skill).padEnd(5)}  ${String(r.wins).padStart(2)}/${RUNS}  ${String(r.dead).padStart(4)}  ${String(r.timeout).padStart(7)}  ${(r.ticks / RUNS / 60).toFixed(1).padStart(5)}  ${(r.taken / RUNS).toFixed(0).padStart(16)}  ${(r.flasks / RUNS).toFixed(1).padStart(11)}`);
}
console.log('');

const need = Math.ceil(RUNS * 0.9);
for (const view of VIEWS) {
  for (const type of FOES) {
    t(`${view}: the expert bot beats ${type} in at least ${need} of ${RUNS} fights`, () => {
      const r = get(type, view, EXPERT);
      assert.ok(r.wins >= need, `${r.wins}/${RUNS}`);
      assert.equal(r.timeout, 0, 'no fight runs out of time');
    });
    t(`${view}: the novice bot does not do better than the expert against ${type}`, () => {
      const a = get(type, view, NOVICE), b = get(type, view, EXPERT);
      assert.ok(a.wins <= b.wins, `${a.wins} > ${b.wins}`);
      assert.equal(a.timeout, 0, 'no fight runs out of time');
    });
  }
  t(`${view}: the novice bot can clear every enemy pack most of the time`, () => {
    for (const type of FOES) if (type !== 'latchup') assert.ok(get(type, view, NOVICE).wins >= RUNS * 0.6, `${type}: ${get(type, view, NOVICE).wins}/${RUNS}`);
  });
  t(`${view}: skill shows: over the four packs the novice takes more damage than the expert`, () => {
    let a = 0, b = 0;
    for (const type of FOES) if (type !== 'latchup') { a += get(type, view, NOVICE).taken; b += get(type, view, EXPERT).taken; }
    assert.ok(a > b * 1.25, `novice ${(a / RUNS).toFixed(0)} against expert ${(b / RUNS).toFixed(0)}`);
  });
  t(`${view}: the boss is the skill check: the novice wins fewer than half, the expert at least ${need}`, () => {
    const a = get('latchup', view, NOVICE), b = get('latchup', view, EXPERT);
    assert.ok(a.wins < RUNS / 2, `novice ${a.wins}/${RUNS}`);
    assert.ok(b.wins >= need, `expert ${b.wins}/${RUNS}`);
  });
  t(`${view}: every boss win took three power cycles or more`, () => {
    for (const skill of SKILLS) for (let seed = 1; seed <= Math.min(RUNS, 8); seed++) {
      const r = fight('latchup', view, skill, seed);
      if (r.win) { assert.ok(r.cycles >= 3, `skill ${skill} seed ${seed}: ${r.cycles} cycles`); assert.equal(r.phase, 3); }
    }
  });
  t(`${view}: a fight is the same when it is played again`, () => {
    for (const type of FOES) for (const skill of SKILLS) {
      const a = fight(type, view, skill, 5), b = fight(type, view, skill, 5);
      assert.deepEqual(a, b, type + ' ' + skill);
    }
    assert.notEqual(fight('latchup', view, EXPERT, 5).hash, fight('latchup', view, EXPERT, 6).hash);
  });
}

// ---- Round 6: the moderate bot against Latch-up (REVIEWS round 5: the fight must be fair to a player who reads it).
// Skill 0.5: it reacts after 11 ticks, reads 74 percent of the tells, rolls and jumps, and does not parry.
// The rule: it wins 40 to 70 percent of the seeded fights. Three rooms: the shipped one (the solid room's floor
// plane with the stack, the taps, the switch and the hot carrier of views/game.js), and the two open arenas.
const MOD = Number(process.env.BOT_MODERATE || 0.5), MOD_RUNS = Number(process.env.BOT_MODERATE_RUNS || 40);
let shipped = { plane: { ox: 50, oz: 220, w: 100, h: 440, tile: 2 }, stack: { x: -32, z: -102, w: 64, d: 64 }, spawn: { x: 50, y: 380 },
  foes: { enemies: [{ type: 'hot_carrier', x: 50, y: 300 }], boss: { x: 50, y: 194, taps: [{ x: 14, y: 262 }, { x: 86, y: 262 }, { x: 14, y: 414 }, { x: 86, y: 414 }], switches: [{ x: 50, y: 424 }] } } };
let shippedFrom = 'a copy of round 6 (the page modules did not load in node)';
try {
  const [{ FOES: F, SOLID_PLANE }, { ROOMS }] = await Promise.all([import('../../public/hairline/engine/views/game.js'), import('../../public/hairline/engine/content/rooms.js')]);
  const st = ROOMS.demo_solid.boxes.find((b) => b.id === 'stack');
  const sp = (ROOMS.demo_solid.entities.find((e) => e.type === 'spawn') || { args: { px: [0, 0, 160] } }).args.px;
  shipped = { plane: SOLID_PLANE, stack: st, spawn: { x: sp[0] + SOLID_PLANE.ox, y: sp[2] + SOLID_PLANE.oz }, foes: F.solid };
  shippedFrom = 'views/game.js FOES.solid and content/rooms.js demo_solid';
} catch (err) { console.log('note: ' + shippedFrom + ': ' + err.message); }
function planeRoom() {
  const P = shipped.plane, st = shipped.stack, T = P.tile, w = P.w / T, h = P.h / T;
  const x0 = (st.x + P.ox) / T, x1 = (st.x + st.w + P.ox) / T, y0 = (st.z + P.oz) / T, y1 = (st.z + st.d + P.oz) / T;
  const rows = [];
  for (let y = 0; y < h; y++) { let r = ''; for (let x = 0; x < w; x++) r += x >= x0 && x < x1 && y >= y0 && y < y1 ? '#' : '.'; rows.push(r); }
  return { schema: 'hairline.room/1', id: 'demo_solid_plane', view: 'plan', biome: 'B1', size: [w, h], tileSize: T, tiles: rows,
    legend: { '.': 'empty', '#': 'solid' }, entities: [], lights: [], doors: [], variants: [], graph: { enter: [], exit: [], links: [] } };
}
function bossFight(room, skill, seed) {
  const g = room === 'shipped'
    ? createGame({ seed, view: 'plan', room: planeRoom(), spawn: shipped.spawn, enemies: shipped.foes.enemies, boss: shipped.foes.boss })
    : createGame({ seed, view: room, boss: true });
  const bot = createBot({ skill, seed });
  let ticks = 0;
  for (; ticks < LIMIT.boss; ticks++) { g.step(bot.act(g)); if (g.run.status !== 'playing') break; }
  return { win: g.run.status === 'won', dead: g.run.status === 'dead', ticks, taken: g.run.damageTaken, cycles: g.run.bossCycles, hash: g.hash() };
}
const ROOMS3 = ['shipped', 'plan', 'side'];
const mod = {};
for (const room of ROOMS3) for (const skill of [NOVICE, MOD, EXPERT]) {
  const row = { wins: 0, dead: 0, timeout: 0, ticks: 0, taken: 0 };
  for (let seed = 1; seed <= MOD_RUNS; seed++) {
    const r = bossFight(room, skill, seed);
    row.wins += r.win ? 1 : 0; row.dead += r.dead ? 1 : 0; row.timeout += !r.win && !r.dead ? 1 : 0; row.ticks += r.ticks; row.taken += r.taken;
  }
  mod[room + '|' + skill] = row;
}
console.log(`\nLatch-up over ${MOD_RUNS} seeded fights. The shipped room is ${shippedFrom}.`);
console.log('room     skill  wins    dead  timeout  avg s  avg damage taken');
for (const room of ROOMS3) for (const skill of [NOVICE, MOD, EXPERT]) {
  const r = mod[room + '|' + skill];
  console.log(`${room.padEnd(8)} ${String(skill).padEnd(5)}  ${String(r.wins).padStart(2)}/${MOD_RUNS}  ${String(r.dead).padStart(5)}  ${String(r.timeout).padStart(7)}  ${(r.ticks / MOD_RUNS / 60).toFixed(1).padStart(5)}  ${(r.taken / MOD_RUNS).toFixed(0).padStart(16)}`);
}
console.log('');
for (const room of ROOMS3) {
  t(`Latch-up, ${room} room: the moderate bot (skill ${MOD}) wins 40 to 70 percent of ${MOD_RUNS} seeded fights`, () => {
    const r = mod[room + '|' + MOD];
    assert.ok(r.wins >= MOD_RUNS * 0.4 && r.wins <= MOD_RUNS * 0.7, `${r.wins}/${MOD_RUNS}`);
    assert.ok(r.timeout <= MOD_RUNS * 0.05, 'fights that ran out of time: ' + r.timeout);
  });
  t(`Latch-up, ${room} room: skill orders the result: novice below moderate below expert`, () => {
    const a = mod[room + '|' + NOVICE], b = mod[room + '|' + MOD], c = mod[room + '|' + EXPERT];
    assert.ok(a.wins < b.wins && b.wins < c.wins, `${a.wins} ${b.wins} ${c.wins}`);
    assert.ok(a.taken > b.taken && b.taken > c.taken, 'damage taken falls with skill');
    assert.ok(c.wins >= MOD_RUNS * 0.9, `expert ${c.wins}/${MOD_RUNS}`);
  });
}
t('Latch-up, shipped room: a fight is the same when it is played again', () => {
  assert.deepEqual(bossFight('shipped', MOD, 3), bossFight('shipped', MOD, 3));
});

console.log(`game.bot: ${n} tests passed`);
