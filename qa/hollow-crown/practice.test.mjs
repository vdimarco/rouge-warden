// R5 P5F (M-ONBOARD): the guided practice match. A scripted new player plays the real match (view/match.js,
// practice tier) with the guide from game/ui/screens/practice.js, reads each step and does it with the
// same orders the page sends (move, attack, rules.learn, cast, waystone and buy, recall).
// Checks: the scripted player completes all eight steps (move, tower range, last hit, learn, cast, shop for
// a Mending Draught, drink it, recall) on every seed; no scripted new player dies to a tower before 1:00 (or at all in the practice);
// tower range is taught before the hero first reaches an enemy tower; the practice tier is calm.
// Two players: 'reader' follows the steps; 'rusher' walks at the enemy tower whenever it has nothing to do
// and only backs off when the guide warns it (a new player who reads the warnings, not the panel).
// Run: node qa/hollow-crown/practice.test.mjs [seeds=6] [firstSeed=1]
import fs from 'node:fs';
import assert from 'node:assert/strict';

const R = new URL('../../public/hollow-crown/', import.meta.url);
const { createMatch } = await import(new URL('game/view/match.js', R));
const P = await import(new URL('game/ui/screens/practice.js', R));
const { KNOBS, knobsFor, DIFFICULTIES } = await import(new URL('game/bots/knobs.js', R));
const C = await import(new URL('game/content/index.js', R));
const levelText = fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8');

const TPS = 30, MASK_CREEP = 8;
const N = Number(process.argv[2] || 6), SEED = Number(process.argv[3] || 1);
const LIMIT = 6 * 60 * TPS; // a practice should be done well inside 6 minutes

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}


function play({ seed, side, hero, style }) {
  const m = createMatch({ level: JSON.parse(levelText), seed, side, hero, difficulty: 'practice', allies: 'practice', size: 3 });
  const g = P.createPracticeGuide(m, { touch: false });
  const { ctx, rules } = m, w = ctx.world, f = w.f, me = m.player.id, i = me & 4095;
  const T = g.enemyTower;
  let castFails = 0;
  ctx.events.on('castFailed', (e) => { if (e.unit === me) castFails++; });
  let think = 0, holdUntil = -1, learned = -1, recallSent = -1, reachedTowerAt = -1, towerTaughtAt = -1;
  const shooters = rules.structures.filter((s) => s.team !== m.player.team && f.range[s.idx] > 0);
  const reachOf = (s) => f.range[s.idx] + f.radius[s.idx] + 1;
  const outOfRings = (x, z, pad = 0.5) => shooters.every((s) => !s.alive || Math.hypot(x - s.x, z - s.z) > reachOf(s) + pad);
  const q = (o) => m.queue({ unit: me, ...o });
  function creeps(team, r) {
    const out = [];
    w.each(MASK_CREEP, (j) => { if (f.team[j] === team && Math.hypot(f.x[j] - f.x[i], f.z[j] - f.z[i]) <= r) out.push(j); });
    return out;
  }
  function act() {
    if (f.dead[i]) return;
    const t = rules.time(), step = g.stepId, info = rules.heroInfo(me);
    if (ctx.tick < holdUntil) { q({ type: 'stop' }); return; }
    if (step === 'recall' && recallSent >= 0 && ctx.tick - recallSent < (C.ECONOMY.recall.seconds + 1) * TPS) return; // stand still
    // a reader and a rusher both back off when the guide warns
    if (style !== 'reckless' && (g.warn === 'in' || (g.warn === 'near' && style === 'reader'))) { q({ type: 'move', x: g.spot[0], z: g.spot[1] }); return; }
    if (step === 'move') { q({ type: 'move', x: g.spot[0], z: g.spot[1] }); return; }
    if (step === 'tower') return;
    if (step === 'learn') { for (const s of [0, 1, 2]) if (rules.learn(me, s).ok) { learned = s; break; } return; }
    const foes = creeps(1 - m.player.team, 11).filter((j) => outOfRings(f.x[j], f.z[j], 1));
    if (step === 'cast') {
      // a spell for allies (a heal or a shield) is cast on the hero itself after a refused try on a creep
      const slot = learned >= 0 ? learned : 0;
      if (castFails % 2 === 1 || !foes.length) { q({ type: 'cast', slot, x: f.x[i], z: f.z[i], target: me }); castFails++; return; }
      const j = foes[0];
      q({ type: 'cast', slot, x: f.x[j], z: f.z[j], target: w.id(j) });
      return;
    }
    if (step === 'shop') {
      if (info.nearShop) { rules.onBuy(me, 'mending-draught'); return; } // ITEMS (R7): the step asks for a draught
      if (info.waystone === 'ready') { if (rules.waystone(me).ok) holdUntil = ctx.tick + Math.ceil(C.ECONOMY.waystone.seconds * TPS) + 3; return; }
      if (info.waystone !== 'channel') { q({ type: 'move', x: g.own.x, z: g.own.z }); return; }
      return;
    }
    // ITEMS (R7): drink the draught with the same order the page sends for its slot key
    if (step === 'item') { const k = info.items.findIndex((x) => x && x.id === 'mending-draught'); const o = k >= 0 && rules.itemCommand(me, k, {}); if (o) m.queue(o); return; }
    if (step === 'recall') { q({ type: 'recall' }); recallSent = ctx.tick; return; }
    // last hit (and the time between steps): hit a low enemy creep, else stand by the front
    const low = foes.filter((j) => f.hp[j] <= f.damage[i] * 0.9).sort((a, b) => f.hp[a] - f.hp[b]);
    if (low.length && !(style !== 'reader' && (t * 10 | 0) % 3 === 0)) { q({ type: 'attack', target: w.id(low[0]) }); return; }
    // the rusher walks at the tower until the guide's warning starts; the reckless one walks in anyway
    if ((style === 'rusher' && !g.warn) || style === 'reckless') { q({ type: 'attackMove', x: T.x, z: T.z }); return; }
    const mine = creeps(m.player.team, 14).filter((j) => outOfRings(f.x[j], f.z[j], 1.5));
    if (mine.length) { const j = mine[0]; q({ type: 'move', x: f.x[j] + (g.own.x - f.x[j]) * 0.08, z: f.z[j] + (g.own.z - f.z[j]) * 0.08 }); }
    else q({ type: 'move', x: g.spot[0], z: g.spot[1] });
  }
  // the practice, then one more minute of play with the guide's tips (the towers still guarded)
  while (!(g.done && rules.time() >= g.doneAt + 60) && m.ticks < LIMIT && m.winner() < 0) {
    if (++think >= 6) { think = 0; act(); }
    m.step();
    g.update(1 / TPS);
    if (g.stepId !== 'move' && towerTaughtAt < 0) towerTaughtAt = rules.time();
    if (reachedTowerAt < 0 && !f.dead[i] && Math.hypot(f.x[i] - T.x, f.z[i] - T.z) <= T.r) reachedTowerAt = rules.time();
  }
  g.dispose();
  return { seed, side, hero, style, done: g.done, doneAt: g.doneAt, stepAt: g.stepAt.slice(), towerHits: g.towerHits, towerDeaths: g.towerDeaths, towerDeathAt: g.towerDeathAt,
    firstTowerHitAt: g.firstTowerHitAt, deaths: g.deaths, reachedTowerAt, towerTaughtAt, step: g.stepId, lastHits: g.lastHits };
}

const runs = [];
const heroesOf = (side) => C.HERO_IDS.filter((h) => C.HEROES[h].faction === side);
for (let k = 0; k < N; k++) {
  const seed = SEED + k, side = k % 2 ? 'veilwood' : 'emberhold', hs = heroesOf(side);
  for (const style of ['reader', 'rusher', 'reckless']) {
    const hero = hs[(k * 3 + ['reader', 'rusher', 'reckless'].indexOf(style)) % hs.length];
    runs.push(play({ seed, side, hero, style }));
  }
}
const mmss = (t) => (t < 0 ? '-' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
for (const r of runs) console.log(`  seed ${r.seed} ${r.side} ${r.hero} ${r.style}: ${r.done ? 'done ' + mmss(r.doneAt) : 'stuck at ' + r.step} steps ${r.stepAt.map(mmss).join(' ')} ` +
  `| tower shots ${r.towerHits} (first ${mmss(r.firstTowerHitAt)}), deaths ${r.deaths} (tower ${r.towerDeaths}), at tower ring ${mmss(r.reachedTowerAt)}, taught ${mmss(r.towerTaughtAt)}`);

await test('the practice tier is a knob set the bots read, not one of the tier series', () => {
  assert.equal(knobsFor('practice').name, 'practice');
  assert.ok(KNOBS.practice && !DIFFICULTIES.includes('practice'));
  assert.equal(P.PRACTICE_KNOBS.gank, false);
  assert.ok(P.PRACTICE_KNOBS.fightRatio > 10 && P.PRACTICE_KNOBS.towerHits === 0 && P.PRACTICE_KNOBS.boss === false);
});
await test('the steps teach move, tower range, last hit, learn, cast, shop, item use and recall, in that order', () => {
  assert.deepEqual([...P.PRACTICE_STEP_IDS], ['move', 'tower', 'lasthit', 'learn', 'cast', 'shop', 'item', 'recall']);
  const shop = P.PRACTICE_STEPS.find((x) => x.id === 'shop'), item = P.PRACTICE_STEPS.find((x) => x.id === 'item');
  assert.ok(shop.desk.some((l) => /Mending Draught/.test(l)) && shop.touch.some((l) => /Mending Draught/.test(l)), 'the shop step asks for a draught');
  assert.ok(item.desk.some((l) => /\{draught\}/.test(l)) && item.touch.some((l) => /Tap the draught/.test(l)), 'the item step says how to drink it');
  for (const s of P.PRACTICE_STEPS) { assert.ok(s.desk.length && s.touch.length, s.id); for (const l of [...s.desk, ...s.touch]) assert.ok(l.length <= 48, 'short line: ' + l); }
});
// 'reckless' ignores every warning and walks into the tower: it is shown, not gated (a player who reads
// nothing cannot be taught by text).
const taught = runs.filter((r) => r.style !== 'reckless');
await test(`a scripted player completes the practice on every run (${taught.length} runs)`, () => {
  const bad = taught.filter((r) => !r.done);
  assert.equal(bad.length, 0, bad.map((r) => `seed ${r.seed} ${r.style} stuck at ${r.step}`).join('; '));
});
await test('no scripted new player dies to a tower before 1:00', () => {
  const bad = taught.filter((r) => r.towerDeathAt >= 0 && r.towerDeathAt < 60);
  assert.equal(bad.length, 0, bad.map((r) => `seed ${r.seed} ${r.style}`).join('; '));
});
await test('no scripted new player dies to a tower in the practice and the minute after', () => {
  const bad = taught.filter((r) => r.towerDeaths > 0);
  assert.equal(bad.length, 0, bad.map((r) => `seed ${r.seed} ${r.style}: ${r.towerDeaths}`).join('; '));
});
await test('tower range is taught before the hero first stands in an enemy tower ring', () => {
  const bad = runs.filter((r) => r.reachedTowerAt >= 0 && !(r.towerTaughtAt >= 0 && r.towerTaughtAt <= r.reachedTowerAt));
  assert.equal(bad.length, 0, bad.map((r) => `seed ${r.seed} ${r.style}`).join('; '));
});
await test('the reader takes no tower shot before 1:00', () => {
  const bad = runs.filter((r) => r.style === 'reader' && r.firstTowerHitAt >= 0 && r.firstTowerHitAt < 60);
  assert.equal(bad.length, 0, bad.map((r) => `seed ${r.seed} first shot ${mmss(r.firstTowerHitAt)}`).join('; '));
});

const rk = runs.filter((r) => r.style === 'reckless');
console.log(`  reckless (info): ${rk.filter((r) => r.done).length}/${rk.length} done, tower deaths ${rk.reduce((a, r) => a + r.towerDeaths, 0)}, ` +
  `before 1:00 ${rk.filter((r) => r.towerDeathAt >= 0 && r.towerDeathAt < 60).length}`);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
