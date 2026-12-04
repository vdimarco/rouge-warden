// Round 11 (user: "do all"): the play feel of a first cave, part two. The bolt, the momentum and the floatier jump,
// and the simple foes of the first room. Run: node qa/hairline/game.feel.test.mjs
import assert from 'node:assert/strict';
import { createGame, HERO, DAMAGE, STRAY, BUTTONS, inputFromCore } from '../../public/hairline/engine/game/index.js';
import { SIDE } from '../../public/hairline/engine/phys/index.js';
import { DEFAULT_KEYS, DEFAULT_MOUSE } from '../../public/hairline/engine/core/input.js';
import { FOES } from '../../public/hairline/engine/views/game.js';
import { ROOMS } from '../../public/hairline/engine/content/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
function start(view, opts = {}) { const g = createGame({ seed: 5, view, ...opts }); for (let i = 0; i < 4; i++) g.step({}); return g; }
const bolts = (g) => g.entities.filter((e) => e.alive && e.kind === 'projectile' && e.owner === g.hero);
const safe = (g) => { g.hero.ctrl.state.hp = HERO.hp; };

t('the shot is a button: X or O, the middle mouse button, the pad trigger; inputFromCore passes it on', () => {
  assert.ok(BUTTONS.includes('shoot'));
  assert.deepEqual(DEFAULT_KEYS.shoot, ['KeyX', 'KeyO']);
  assert.equal(DEFAULT_MOUSE[1], 'shoot');
  const core = { down: (a) => a === 'shoot', pressed: () => false };
  assert.equal(inputFromCore(core).shoot, true);
});

for (const view of ['side', 'plan']) {
  t(`${view}: a press sends one bolt the way the hero faces; the hero does not stop`, () => {
    const g = start(view), h = g.hero;
    g.step({ shoot: true, right: true });
    const b = bolts(g);
    assert.equal(b.length, 1);
    assert.ok(b[0].vx > 0 && Math.abs(b[0].vy) < 1e-9, 'to the right');
    assert.equal(b[0].team, 0); assert.equal(b[0].def, DAMAGE.hero_shot);
    assert.equal(h.act, 'free', 'a bolt is no state');
    g.step({ right: true }); g.step({ right: true });
    assert.ok(h.vx > 0, 'still running');
  });

  t(`${view}: HERO.shot.cool ticks between two bolts, and HERO.shot.max in the air`, () => {
    const g = start(view);
    let fired = 0;
    for (let i = 0; i < 60; i++) { const ev = g.step({ shoot: i % 2 === 0 }); for (const e of ev) if (e.type === 'shot') fired++; assert.ok(bolts(g).length <= HERO.shot.max); }
    assert.ok(fired >= 3 && fired <= Math.ceil(60 / HERO.shot.cool) + 1, 'fired ' + fired);
  });

  t(`${view}: a bolt hurts a foe for DAMAGE.hero_shot and is gone`, () => {
    const g = createGame({ seed: 3, view, enemies: [{ type: 'seu_strike', x: 250, y: view === 'side' ? 240 : 136 }], spawn: view === 'side' ? { x: 200, y: 256 } : { x: 200, y: 136 } });
    const e = g.entities.find((x) => x.type === 'seu_strike');
    for (let i = 0; i < 31; i++) { safe(g); g.step({}); }
    const hp = e.hp;
    let hit = null;
    for (let i = 0; i < 30 && !hit; i++) { safe(g); for (const ev of g.step({ shoot: i === 0, right: i === 0 })) if (ev.type === 'hit' && ev.target === e.id) hit = ev; }
    assert.ok(hit, 'the bolt hit');
    assert.equal(hp - e.hp, DAMAGE.hero_shot.amount);
    assert.equal(bolts(g).length, 0);
  });
}

t('side: up held shoots up; down held in the air shoots down', () => {
  const g = start('side');
  g.step({ shoot: true, up: true });
  assert.ok(bolts(g)[0].vy < 0 && bolts(g)[0].vx === 0);
  const g2 = start('side');
  for (let i = 0; i < 8; i++) g2.step({ jump: true });
  g2.step({ shoot: true, down: true });
  assert.ok(bolts(g2)[0].vy > 0);
});

t('side: the hero uses HERO.move (momentum): slower to speed up and to stop than the phys defaults', () => {
  const g = start('side'), h = g.hero;
  g.step({ right: true }); g.step({ right: true }); g.step({ right: true });
  const v3 = h.vx;
  assert.ok(Math.abs(v3 - 3 * HERO.move.accel / 60) < 1, 'speed after 3 ticks ' + v3);
  assert.ok(v3 < 3 * SIDE.accel / 60, 'slower than the phys default');
  for (let i = 0; i < 30; i++) g.step({ right: true });
  const x0 = h.x;
  let ticks = 0;
  while (h.vx > 0 && ticks < 60) { g.step({}); ticks++; }
  assert.ok(h.x - x0 >= 10, 'it slides to a stop: ' + (h.x - x0) + ' px');
});

t('side: the jump keeps its height (within 6 px of the phys default) and stays up longer', () => {
  function jump(params) {
    const g = createGame({ seed: 5, view: 'side', heroParams: params });
    for (let i = 0; i < 6; i++) g.step({});
    const y0 = g.hero.y;
    let top = y0, up = 0, t2 = 0;
    for (; t2 < 120; t2++) { g.step({ jump: true }); if (g.hero.y < top) { top = g.hero.y; up = t2; } if (t2 > 5 && g.hero.ground) break; }
    return { h: y0 - top, up, air: t2 };
  }
  const base = jump({ accel: SIDE.accel, stop: SIDE.stop, airMult: SIDE.airMult, gravUp: SIDE.gravUp, jump: SIDE.jump, gravDownMul: SIDE.gravDownMul, maxFall: SIDE.maxFall });
  const now = jump(undefined);
  assert.ok(Math.abs(now.h - base.h) <= 6, `height ${now.h} against ${base.h}`);
  assert.ok(now.air > base.air, `air time ${now.air} against ${base.air}`);
});

t('the first room has simple foes only, and a simple foe never winds up', () => {
  const list = FOES.side_a.enemies;
  assert.ok(list.length >= 4 && list.every((o) => o.simple && STRAY[o.type]));
  for (let seed = 1; seed <= 4; seed++) {
    const g = createGame({ seed, view: 'side', room: ROOMS.side_a, enemies: list });
    for (const e of g.entities) if (e.kind === 'enemy') { assert.ok(e.simple); assert.equal(e.hp, STRAY[e.type].hp); }
    for (let i = 0; i < 900; i++) {
      safe(g);
      for (const ev of g.step({})) assert.notEqual(ev.type, 'telegraph', 'no wind-up');
      assert.equal(g.tells.length, 0);
    }
  }
});

t('a stray particle hurts by touch for DAMAGE.stray_touch and does not lodge', () => {
  const g = createGame({ seed: 2, view: 'side', enemies: [{ type: 'killer_particle', x: 260, y: 200, simple: true }], spawn: { x: 200, y: 256 } });
  let hurt = null;
  for (let i = 0; i < 900 && !hurt; i++) for (const ev of g.step({})) if (ev.type === 'hurt') hurt = ev;
  assert.ok(hurt, 'it came and touched');
  assert.equal(hurt.amount, DAMAGE.stray_touch.amount);
  assert.equal(g.hero.lodgeT, 0);
});

t('a cold carrier sits on the floor and hops at the hero', () => {
  const g = createGame({ seed: 2, view: 'side', enemies: [{ type: 'hot_carrier', x: 330, y: 200, simple: true }], spawn: { x: 200, y: 256 } });
  const e = g.entities.find((x) => x.type === 'hot_carrier');
  for (let i = 0; i < 60; i++) { safe(g); g.step({}); }
  const floorY = e.y;
  assert.ok(Math.abs(e.vy) < 1, 'resting on the floor');
  let peak = floorY, x0 = e.x;
  for (let i = 0; i < 120; i++) { safe(g); g.step({}); peak = Math.min(peak, e.y); }
  assert.ok(floorY - peak > 15, 'it hopped ' + (floorY - peak) + ' px');
  assert.ok(e.x < x0, 'toward the hero');
});

t('a foe killed earlier in the tick does not hurt the hero', () => {
  // The hero's swing box comes before the foe's touch box in the tick's list. Put the foe in the swing on the
  // first active frame, with 1 Integrity left: the swing kills it, and its touch of the same tick must not count.
  const g = createGame({ seed: 2, view: 'side', enemies: [{ type: 'killer_particle', x: 420, y: 150, simple: true }], spawn: { x: 220, y: 256 } });
  const e = g.entities.find((x) => x.type === 'killer_particle');
  for (let i = 0; i < 31; i++) g.step({});
  const A = HERO.attacks[0];
  let hurt = 0, killed = false;
  for (let i = 0; i < 30; i++) {
    if (i === A.windup) { e.x = 232; e.y = 240; e.hx = 232; e.hy = 240; e.hp = 1; }
    for (const ev of g.step({ attack: i === 0, right: i === 0 })) { if (ev.type === 'kill') killed = true; if (ev.type === 'hurt') hurt++; }
  }
  assert.ok(killed, 'the swing killed it');
  assert.ok(e.state === 'death' || !e.alive, 'it stays dead');
  assert.equal(hurt, 0);
});

console.log(n, 'tests passed');
