// Round 10 play feel (Cave Story level 1 traits): a killed foe may drop a repair heart. The hero picks it up and
// heals; an untaken heart goes away; a boss fight drops none. Run: node qa/hairline/game.hearts.test.mjs
import assert from 'node:assert/strict';
import { createGame, HERO, DROPS } from '../../public/hairline/engine/game/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const killAll = (g) => { for (const e of g.entities) if (e.kind === 'enemy' && e.alive) for (let i = 0; i < 50 && g.damage(e, 'hero_heavy3', 999) !== 2; i++) g.step({}); };
const hearts = (g) => g.entities.filter((d) => d.alive && d.kind === 'drop' && d.type === 'heart');

t('each foe type has a heart chance, and the boss has none', () => {
  for (const type of ['killer_particle', 'via_void', 'seu_strike', 'hot_carrier']) assert.ok(DROPS[type].heart > 0 && DROPS[type].heart < 1, type);
  assert.equal(DROPS.latchup.heart, 0);
});

t('plan: hearts drop at about the table rate, and a heart heals the hero by HERO.heart', () => {
  let made = 0, tries = 0, healed = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const g = createGame({ seed, view: 'plan', enemies: [{ type: 'killer_particle', x: 200, y: 140 }], spawn: { x: 200, y: 136 } });
    g.hero.ctrl.state.hp = 50;
    killAll(g); tries++;
    let got = null;
    for (let i = 0; i < 120 && !got; i++) for (const ev of g.step({})) if (ev.type === 'pickup' && ev.kind === 'heart') got = ev;
    if (got) { made++; assert.equal(got.amount, HERO.heart); healed += g.hero.ctrl.state.hp - 50; }
  }
  const rate = made / tries;
  assert.ok(Math.abs(rate - DROPS.killer_particle.heart) < 0.2, 'rate ' + rate);
  assert.ok(healed >= made * HERO.heart - 1e-9, 'each heart heals');
});

t('a heart the hero does not take is gone after HERO.heartLife ticks', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const g = createGame({ seed, view: 'plan', enemies: [{ type: 'via_void', x: 330, y: 70 }], spawn: { x: 60, y: 200 } });
    killAll(g);
    if (!hearts(g).length) continue;
    for (let i = 0; i < HERO.heartLife + 5; i++) { g.hero.ctrl.spawn(60, 200); g.step({}); }
    assert.equal(hearts(g).length, 0);
    return;
  }
  assert.fail('no heart in 40 seeds');
});

t('no heart drops in a boss fight', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const g = createGame({ seed, view: 'plan', boss: true, enemies: [{ type: 'killer_particle', x: 200, y: 140 }], spawn: { x: 200, y: 136 } });
    assert.ok(g.boss, 'the room has the boss');
    killAll(g);
    assert.equal(hearts(g).length, 0, 'seed ' + seed);
  }
});

console.log(n, 'tests passed');
