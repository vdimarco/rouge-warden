// The tower warning for new heroes (R6 P6F, R5 playtest problem 9), node only.
// Run: node qa/hollow-crown/towerwarn.test.mjs [runs]
// A scripted new player (level 1, a normal Normal match, 3v3) walks straight at the nearest enemy tower of
// its lane at 0:10. The HUD model (view/hud-model.js) must show m.towerWarn before the hero is inside the
// tower's reach. The new player heeds it: it walks back to its own tower when the warning shows, as the
// line says. The match runs to 1:00. Checks, over `runs` seeds and both sides:
//  - the warning shows every run, while the hero is still outside the reach (distance > 0);
//  - no hero dies to a tower before 1:00 (heroKilled with a structure as killer).
// A second part: the warning does not show in the guided practice tier, nor at level 3.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createMatch } from '../../public/hollow-crown/game/view/match.js';
import { createHudModel, TOWER_WARN } from '../../public/hollow-crown/game/view/hud-model.js';

const RUNS = Number(process.argv[2] || 10);
const level = JSON.parse(fs.readFileSync(new URL('../../public/hollow-crown/game/content/map/ardenmere.json', import.meta.url), 'utf8'));
let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n     ') : e)); }
}
const MIRROR = { count: 0, f: { seen: new Uint8Array(4096) } };

function run(seed, side) {
  const m = createMatch({ level, seed, side, difficulty: 'normal', size: 3 });
  const hud = createHudModel(m, MIRROR);
  const me = m.player.id, w = m.ctx.world, f = w.f, i = w.idx(me);
  const team = m.player.team;
  const towers = m.rules.structures.filter((s) => s.type === 'watch');
  const foes = towers.filter((s) => s.team !== team), own = towers.filter((s) => s.team === team);
  const reach = (s) => f.range[s.idx] + f.radius[s.idx] + 1;
  const towerDeaths = [];
  const isTower = new Set(m.rules.structures.map((s) => s.id));
  m.ctx.events.on('heroKilled', (e) => { if (isTower.has(e.killer) && m.time() < 60) towerDeaths.push({ t: m.time(), hero: e.hero }); });
  let target = null, warnedAt = null, home = null;
  while (m.time() < 60) {
    m.step();
    hud.update({ touch: true });
    const t = m.time();
    if (!target && t >= 10) {
      target = foes.reduce((a, s) => (Math.hypot(f.x[i] - s.x, f.z[i] - s.z) < Math.hypot(f.x[i] - a.x, f.z[i] - a.z) ? s : a));
      home = own.reduce((a, s) => (Math.hypot(target.x - s.x, target.z - s.z) < Math.hypot(target.x - a.x, target.z - a.z) ? s : a));
      m.queue({ unit: me, type: 'move', x: target.x, z: target.z });
    }
    if (target && !warnedAt && hud.m.towerWarn) {
      warnedAt = { t, d: Math.hypot(f.x[i] - target.x, f.z[i] - target.z) - reach(target), text: hud.m.towerWarn.text };
      m.queue({ unit: me, type: 'move', x: home.x, z: home.z }); // the new player heeds the line
    }
  }
  return { warnedAt, towerDeaths, warns: hud.m.towerWarns };
}

await check(`a level-1 hero that walks at an enemy tower is warned before its reach (${RUNS} runs), and no hero dies to a tower before 1:00`, () => {
  const rows = [];
  for (let k = 0; k < RUNS; k++) rows.push({ seed: 1 + k, side: k % 2 ? 'veilwood' : 'emberhold', ...run(1 + k, k % 2 ? 'veilwood' : 'emberhold') });
  const missed = rows.filter((r) => !r.warnedAt || !(r.warnedAt.d > 0));
  assert.equal(missed.length, 0, 'not warned in time: ' + missed.map((r) => `seed ${r.seed} ${r.warnedAt ? 'd ' + r.warnedAt.d.toFixed(2) : 'never'}`).join(', '));
  const dead = rows.filter((r) => r.towerDeaths.length);
  assert.equal(dead.length, 0, 'tower deaths before 1:00: ' + dead.map((r) => `seed ${r.seed} ${r.towerDeaths.map((d) => d.hero + '@' + d.t.toFixed(0)).join(' ')}`).join(', '));
  const ds = rows.map((r) => r.warnedAt.d);
  return `warned ${rows.length}/${rows.length}, ${Math.min(...ds).toFixed(1)} to ${Math.max(...ds).toFixed(1)} tiles before the reach; "${rows[0].warnedAt.text}"; no tower deaths`;
});

await check('no warning in the guided practice, none at level 3 and up', () => {
  const m = createMatch({ level, seed: 3, side: 'emberhold', difficulty: 'practice', allies: 'practice', size: 3 });
  const hud = createHudModel(m, MIRROR);
  const me = m.player.id, f = m.ctx.world.f;
  const foe = m.rules.structures.find((s) => s.type === 'watch' && s.team !== m.player.team);
  for (let k = 0; k < 900; k++) { if (k === 300) m.queue({ unit: me, type: 'move', x: foe.x, z: foe.z }); m.step(); hud.update({}); }
  assert.equal(hud.m.towerWarns, 0, 'practice warnings ' + hud.m.towerWarns);
  const n = createMatch({ level, seed: 3, side: 'emberhold', difficulty: 'normal', size: 3 });
  const h2 = createHudModel(n, MIRROR);
  n.step();
  n.rules.giveXp(n.player.id, 5000);
  const foe2 = n.rules.structures.find((s) => s.type === 'watch' && s.team !== n.player.team);
  for (let k = 0; k < 900; k++) { if (k === 300) n.queue({ unit: n.player.id, type: 'move', x: foe2.x, z: foe2.z }); n.step(); h2.update({}); }
  assert.ok(n.rules.heroInfo(n.player.id).level >= TOWER_WARN.level, 'level');
  assert.equal(h2.m.towerWarns, 0, 'warnings at level ' + n.rules.heroInfo(n.player.id).level);
  return `practice 0, level ${n.rules.heroInfo(n.player.id).level} 0; f ok ${!!f}`;
});

console.log(`\ntowerwarn: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
