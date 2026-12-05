// Hero combat tests. Run: node qa/hairline/game.hero.test.mjs
// The 3 hit combo and its cancel windows, the roll, the parry and block, hurt, death, flasks, hit stop and shake.
import assert from 'node:assert/strict';
import { createGame, HERO, DAMAGE, HIT, MISS, PARRIED, BLOCKED, HERO_POSES, inputFromCore } from '../../public/hairline/engine/game/index.js';
import { createInput } from '../../public/hairline/engine/core/index.js';
import { HITSTOP } from '../../public/hairline/engine/phys/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const VIEWS = ['side', 'plan'];

// A game with the hero at rest on the floor (side) or in the open (plan).
function start(view, opts = {}) {
  const g = createGame({ seed: 5, view, ...opts });
  for (let i = 0; i < 4; i++) g.step({});
  return g;
}
// Step with the buttons held for n ticks. Returns the event types seen.
function hold(g, keys, ticks = 1) {
  const seen = [];
  for (let i = 0; i < ticks; i++) for (const ev of g.step(keys)) seen.push(ev.type);
  return seen;
}
const tap = (g, key) => { const s = hold(g, { [key]: true }); return s; };
// Ticks until pred(g) is true. Steps with `keys`.
function until(g, pred, keys = {}, max = 600) {
  for (let i = 0; i < max; i++) { if (pred(g)) return i; g.step(keys); }
  throw new Error('until: did not happen in ' + max + ' ticks');
}

for (const view of VIEWS) {
  t(`${view}: light attack is 4 wind-up, 3 active, 8 recovery`, () => {
    const g = start(view), h = g.hero;
    tap(g, 'attack');
    assert.equal(h.act, 'attack'); assert.equal(h.pose, 'attack1');
    const phases = [h.phase];
    for (let i = 0; i < 20 && h.act === 'attack'; i++) { g.step({}); phases.push(h.act === 'attack' ? h.phase : 'done'); }
    const count = (p) => phases.filter((x) => x === p).length;
    const A = HERO.attacks[0];
    assert.equal(count('windup'), A.windup);
    assert.equal(count('active'), A.active);
    assert.equal(count('recover'), A.recover);
    assert.equal(h.act, 'free');
  });

  t(`${view}: the hit box is on for the active frames only`, () => {
    const g = start(view);
    tap(g, 'attack');
    const on = [g.hits.count];
    for (let i = 0; i < 16; i++) { g.step({}); on.push(g.hits.count); }
    assert.equal(on.filter((c) => c === 1).length, HERO.attacks[0].active);
    assert.equal(on.indexOf(1), HERO.attacks[0].windup);
  });

  t(`${view}: three presses make three strikes and the third is heavier`, () => {
    const g = start(view), h = g.hero;
    const poses = new Set(); const swings = [];
    for (let i = 0; i < 70; i++) {
      for (const ev of g.step({ attack: i % 4 < 2 && swings.length < 3 })) if (ev.type === 'swing') swings.push(ev.kind);
      poses.add(h.pose);
    }
    assert.deepEqual(swings, ['hero_light1', 'hero_light2', 'hero_heavy3']);
    assert.ok(poses.has('attack1') && poses.has('attack2') && poses.has('attack3'));
    assert.ok(DAMAGE.hero_heavy3.amount > DAMAGE.hero_light1.amount);
    assert.ok(HERO.attacks[2].recover > HERO.attacks[0].recover);
    assert.equal(g.run.swings, 3);
  });

  t(`${view}: the next hit starts on recovery frame ${HERO.chainFrom}, not sooner`, () => {
    const g = start(view), h = g.hero, A = HERO.attacks[0];
    tap(g, 'attack');                               // tick 0: wind-up frame 1
    hold(g, {}, A.windup + A.active - 1);           // the last active frame is done
    assert.equal(h.pose, 'attack1'); assert.equal(h.phase, 'active');
    g.step({ attack: true });                       // recovery frame 0: the press
    const at = [];
    for (let rt = 1; rt <= 5; rt++) { g.step({}); at.push(h.pose); }
    assert.deepEqual(at, ['attack1', 'attack1', 'attack2', 'attack2', 'attack2']);
    assert.equal(HERO.chainFrom, 3);
  });

  t(`${view}: a press after the combo window starts the combo again`, () => {
    const g = start(view), h = g.hero, A = HERO.attacks[0];
    tap(g, 'attack');
    hold(g, {}, A.windup + A.active + HERO.comboWindow + 2);
    assert.equal(h.act, 'free');
    tap(g, 'attack');
    assert.equal(h.pose, 'attack1');
    // Inside the window (the recovery is 8, the window is 10) the press continues the combo.
    const g2 = start(view), h2 = g2.hero;
    tap(g2, 'attack');
    hold(g2, {}, A.windup + A.active + A.recover);
    assert.equal(h2.act, 'free');
    tap(g2, 'attack');
    assert.equal(h2.pose, 'attack2');
  });

  t(`${view}: a roll cancels the recovery from frame ${HERO.rollCancelFrom}, and not the wind-up`, () => {
    const g = start(view), h = g.hero, A = HERO.attacks[0];
    tap(g, 'attack');
    hold(g, { roll: true, right: true }, 2);       // roll pressed in the wind-up
    hold(g, { right: true }, A.windup + A.active - 3);
    assert.equal(h.rolling, false, 'no roll before the recovery');
    assert.equal(h.act, 'attack');
    const g2 = start(view), h2 = g2.hero;
    tap(g2, 'attack');
    hold(g2, {}, A.windup + A.active - 1);
    const ev = [];
    let k = 0;
    while (!h2.rolling && k < 10) { ev.push(...hold(g2, { roll: true, right: true })); k++; }
    assert.ok(h2.rolling, 'the roll starts in the recovery');
    assert.ok(k <= HERO.rollCancelFrom + 2, 'it starts at once: ' + k);
    assert.equal(h2.act, 'free');
    assert.equal(h2.pose, 'roll');
    assert.ok(ev.includes('roll'));
    assert.ok(k < A.recover, 'before the recovery ends');
  });

  t(`${view}: the roll has i-frames, and a rollable hit misses in them`, () => {
    const g = start(view), h = g.hero;
    hold(g, { roll: true, right: true });
    const frames = [];
    for (let i = 0; i < 30; i++) { frames.push(h.iframes); g.step({ right: true }); }
    const from = view === 'side' ? 13 : 12;
    assert.equal(frames.filter(Boolean).length, from);
    const g2 = start(view), h2 = g2.hero;
    hold(g2, { roll: true, right: true }); hold(g2, { right: true }, 4);
    assert.ok(h2.iframes);
    assert.equal(h2.takeHit(DAMAGE.particle_dash, 14, h2.cx - 10, h2.cy), MISS);
    assert.equal(g2.run.dodges, 1);
    assert.equal(h2.hp, HERO.hp);
    // The latched column ignores the roll.
    assert.equal(h2.takeHit(DAMAGE.boss_column, 20, h2.cx - 10, h2.cy), HIT);
    assert.equal(h2.hp, HERO.hp - 20);
  });

  t(`${view}: parry window is ${HERO.parryWindow} frames, then a recovery`, () => {
    const g = start(view), h = g.hero;
    tap(g, 'parry');
    let on = 0, total = 0;
    while (h.act === 'parry' && total < 60) { if (h.parrying) on++; total++; g.step({}); }
    assert.equal(on, HERO.parryWindow);
    assert.equal(total, HERO.parryWindow + HERO.parryRecover);
  });

  t(`${view}: a parry takes no damage and gives i-frames`, () => {
    const g = start(view), h = g.hero;
    tap(g, 'parry'); hold(g, {}, 5);
    assert.equal(h.takeHit(DAMAGE.carrier_dart, 15, h.cx + 10, h.cy), PARRIED);
    assert.equal(h.hp, HERO.hp);
    assert.equal(h.act, 'free');
    assert.ok(h.ctrl.state.iframes);
    assert.equal(g.run.parries, 1);
    // A hit that cannot be parried goes through the parry.
    const g2 = start(view), h2 = g2.hero;
    tap(g2, 'parry'); hold(g2, {}, 3);
    assert.equal(h2.takeHit(DAMAGE.boss_column, 20, h2.cx + 10, h2.cy), HIT);
  });

  t(`${view}: a held block after the window takes 30 percent`, () => {
    const g = start(view), h = g.hero;
    hold(g, { parry: true }, HERO.parryWindow + 4);
    assert.equal(h.pose, 'block'); assert.ok(h.blocking);
    assert.equal(h.takeHit(DAMAGE.carrier_dart, 20, h.cx + 10, h.cy), BLOCKED);
    assert.ok(Math.abs(h.hp - (HERO.hp - 20 * HERO.blockTake)) < 1e-9);
    assert.equal(HERO.blockTake, 0.3);
    assert.equal(h.act, 'parry', 'a block does not stagger the hero');
    hold(g, {}, HERO.parryRecover + 2);
    assert.equal(h.act, 'free');
  });

  t(`${view}: hurt stuns for ${HERO.hurtStun} frames and gives ${HERO.hurtIframes} i-frames`, () => {
    const g = start(view), h = g.hero;
    assert.equal(h.takeHit(DAMAGE.particle_dash, 14, h.cx + 10, h.cy), HIT);
    assert.equal(h.act, 'hurt'); assert.equal(h.hp, 86); assert.equal(g.run.hp, 86); assert.equal(g.run.damageTaken, 14);
    assert.equal(h.takeHit(DAMAGE.particle_dash, 14, h.cx + 10, h.cy), MISS, 'i-frames after a hit');
    let stun = 0;
    const x0 = h.x;
    while (h.act === 'hurt' && stun < 60) { g.step({ attack: true, right: true }); stun++; }
    assert.equal(stun, HERO.hurtStun);
    assert.ok(h.x < x0, 'knocked away from the hit');
    let inv = stun;
    while (h.iframes && inv < 90) { g.step({}); inv++; }
    assert.ok(inv >= HERO.hurtIframes - 2 && inv <= HERO.hurtIframes + 1, 'i-frames ' + inv);
  });

  t(`${view}: death, then the run ends and the scrap is lost`, () => {
    const g = start(view), h = g.hero;
    g.run.scrap = 7; g.run.cells = 3;
    const ev = [];
    h.takeHit(DAMAGE.boss_column, 500, h.cx + 10, h.cy);
    assert.equal(h.act, 'dead'); assert.equal(h.alive, false); assert.equal(h.hp, 0);
    assert.equal(g.run.status, 'playing');
    for (let i = 0; i < HERO.deathFrames + 2; i++) { for (const e of g.step({ attack: true, jump: true, roll: true })) ev.push(e.type + ':' + e.kind); assert.equal(h.pose, 'death'); }
    assert.equal(g.run.status, 'dead');
    assert.ok(ev.includes('run:end:dead'));
    assert.equal(g.run.scrap, 0); assert.equal(g.run.scrapLost, 7); assert.equal(g.run.cells, 3, 'cells are kept');
  });

  t(`${view}: a flask heals ${HERO.flaskHeal} at frame ${HERO.flaskAt}, and a hit stops the drink`, () => {
    const g = start(view), h = g.hero;
    h.takeHit(DAMAGE.particle_dash, 60, h.cx + 10, h.cy);
    hold(g, {}, 40);
    tap(g, 'heal');
    assert.equal(h.pose, 'flask');
    hold(g, {}, HERO.flaskAt - 2);
    assert.equal(h.hp, 40);
    hold(g, {}, 2);
    assert.equal(h.hp, 80); assert.equal(g.run.flasks, HERO.flasks - 1);
    hold(g, {}, HERO.flaskFrames);
    assert.equal(h.act, 'free');
    // Interrupted drink: no heal, and the flask is kept.
    tap(g, 'heal'); hold(g, {}, 5);
    h.takeHit(DAMAGE.particle_dash, 10, h.cx + 10, h.cy);
    hold(g, {}, 60);
    assert.equal(h.hp, 70); assert.equal(g.run.flasks, HERO.flasks - 1);
    tap(g, 'heal'); hold(g, {}, HERO.flaskFrames + 1);
    assert.equal(g.run.flasks, 0); assert.equal(h.hp, 100, 'capped at the maximum');
    h.takeHit(DAMAGE.particle_dash, 10, h.cx + 10, h.cy); hold(g, {}, 40);
    tap(g, 'heal');
    assert.notEqual(h.pose, 'flask', 'no flask left');
  });

  t(`${view}: a hit on an enemy asks for hit stop and shake, and freezes both`, () => {
    const g = createGame({ seed: 5, view, spawn: view === 'side' ? { x: 200, y: 256 } : { x: 200, y: 136 } });
    const e = g.spawnEnemy('via_void', 226, view === 'side' ? 250 : 136);
    hold(g, {}, 32);
    const h = g.hero;
    hold(g, { attack: true, right: true });
    let ev = null, seen = [];
    for (let i = 0; i < 12 && !ev; i++) for (const x of g.step({ right: false })) { seen.push(x.type); if (x.type === 'hitstop') ev = { ...x }; }
    assert.ok(ev, 'hit stop event');
    assert.equal(ev.kind, 'light'); assert.equal(ev.amount, HITSTOP.light);
    assert.ok(seen.includes('hit') && seen.includes('shake'));
    assert.equal(h.stop, HITSTOP.light); assert.equal(e.stop, HITSTOP.light);
    assert.ok(g.fx.hitStop.frozen);
    assert.ok(g.fx.trauma.trauma > 0);
    const t0 = h.t, x0 = h.x;
    g.step({}); g.step({});
    assert.equal(h.t, t0, 'the hero does not advance in hit stop'); assert.equal(h.x, x0);
    g.step({}); g.step({});
    assert.ok(h.t > t0);
    assert.equal(e.hp, e.hpMax - DAMAGE.hero_light1.amount);
    assert.equal(g.run.hitsLanded, 1);
  });

  t(`${view}: one swing hits one enemy one time`, () => {
    const g = createGame({ seed: 5, view, spawn: view === 'side' ? { x: 200, y: 256 } : { x: 200, y: 136 } });
    const e = g.spawnEnemy('via_void', 224, view === 'side' ? 250 : 136);
    hold(g, {}, 32);
    hold(g, { attack: true, right: true });
    hold(g, {}, 24);
    assert.equal(e.hp, e.hpMax - DAMAGE.hero_light1.amount);
  });

  t(`${view}: every pose name is in HERO_POSES`, () => {
    const g = start(view), h = g.hero, seen = new Set();
    const script = [[{ right: true }, 20], [{ jump: true, right: true }, 30], [{ attack: true }, 2], [{}, 20], [{ roll: true, left: true }, 2], [{ left: true }, 30],
      [{ parry: true }, 30], [{}, 15], [{ attack: true, up: true }, 2], [{}, 20]];
    for (const [k, c] of script) for (let i = 0; i < c; i++) { g.step(k); seen.add(h.pose); }
    h.takeHit(DAMAGE.seu_strike, 5, h.cx + 5, h.cy); h.stun(20); g.step({}); seen.add(h.pose);
    for (const p of seen) assert.ok(HERO_POSES.includes(p), 'pose ' + p);
    assert.ok(seen.has('idle') && seen.has('run') && seen.has('roll') && seen.has('attack1') && seen.has('parry') && seen.has('block') && seen.has('stun'));
    if (view === 'side') assert.ok(seen.has('jump') && seen.has('fall') && seen.has('attack_up'));
  });
}

t('side: the hero stays put in a ground attack and lunges on the active frame', () => {
  const g = start('side'), h = g.hero, x0 = h.x;
  hold(g, { attack: true, right: true });
  hold(g, { right: true }, HERO.attacks[0].windup - 1);
  assert.ok(Math.abs(h.x - x0) <= 4, 'no run in the wind-up: ' + (h.x - x0));
  hold(g, { right: true }, 6);
  assert.ok(h.x > x0, 'the lunge moves it');
  assert.ok(h.x - x0 < 16);
});

t('side: a jump cancels the recovery, and an attack in the air keeps air control', () => {
  const g = start('side'), h = g.hero, A = HERO.attacks[0];
  tap(g, 'attack'); hold(g, {}, A.windup + A.active + HERO.jumpCancelFrom);
  hold(g, { jump: true });
  hold(g, { jump: true }, 2);
  assert.equal(h.act, 'free'); assert.equal(h.pose, 'jump');
  hold(g, { jump: true }, 6);
  const x0 = h.x;
  hold(g, { attack: true, right: true }); hold(g, { right: true }, 6);
  assert.equal(h.act, 'attack'); assert.ok(!h.ground);
  assert.ok(h.x > x0 + 4, 'moves in the air while it attacks');   // round 11: the hero speeds up slower (HERO.move)
});

t('side: a lodged particle slows the run until a roll shakes it off', () => {
  const g = start('side'), h = g.hero;
  h.lodge();
  hold(g, { right: true }, 30);
  const v = h.vx;
  assert.ok(Math.abs(v - 189 * HERO.lodgeSlow) < 1, 'slow run ' + v);
  const ev = hold(g, { right: true, roll: true }, 2);
  assert.ok(ev.includes('shake_off'));
  hold(g, { right: true }, 60);
  assert.ok(Math.abs(h.vx - 189) < 1);
});

t('inputFromCore maps the core actions: parry is skill1, the flask is skill2', () => {
  const core = createInput();
  core.setAction('skill1', true); core.setAction('left', true); core.poll();
  const out = inputFromCore(core, {});
  assert.equal(out.parry, true); assert.equal(out.left, true); assert.equal(out.heal, false); assert.equal(out.attack, false);
});
t('inputFromCore: a quick click (down and up between two ticks) attacks for one tick', () => {
  const core = createInput();
  core.setAction('attack', true); core.setAction('attack', false); core.poll();
  assert.equal(inputFromCore(core, {}).attack, true, 'the tick of the click');
  core.poll();
  assert.equal(inputFromCore(core, {}).attack, false, 'the next tick');
});

// Round 10 (user: "combat is weird"): a left click swings toward the cursor. The shell sets the aim point with
// aimAge -1 on the click tick (views/game.js).
t('side: a left click swings toward the cursor, and up when the cursor is well above', () => {
  const click = (g, dx, dy) => { const h = g.hero; g.input.aimX = h.x + dx; g.input.aimY = h.cy + dy; g.input.aimAge = -1; g.step({ attack: true }); };
  let g = start('side'); assert.equal(g.hero.facing, 1);
  click(g, -60, 0); assert.equal(g.hero.act, 'attack'); assert.equal(g.hero.facing, -1); assert.equal(g.hero.aimX, -1); assert.equal(g.hero.aimUp, false);
  g = start('side'); click(g, 10, -80); assert.equal(g.hero.aimUp, true, 'up');
  g = start('side'); click(g, 60, -20); assert.equal(g.hero.aimUp, false, 'a little above and to the side is a forward swing');
  // Held keys win over the cursor.
  g = start('side'); g.input.aimX = g.hero.x - 60; g.input.aimY = g.hero.cy; g.input.aimAge = -1; g.step({ attack: true, right: true });
  assert.equal(g.hero.facing, 1);
  // A keyboard attack long after a click does not use the old point.
  g = start('side'); g.input.aimX = g.hero.x - 60; g.input.aimY = g.hero.cy; g.input.aimAge = -1;
  for (let i = 0; i < HERO.aimTicks + 4; i++) g.step({});
  g.step({ attack: true }); assert.equal(g.hero.facing, 1, 'a stale click is ignored');
});
t('plan: a left click aims the swing at the cursor', () => {
  const g = start('plan'), h = g.hero;
  g.input.aimX = h.x; g.input.aimY = h.y + 50; g.input.aimAge = -1; g.step({ attack: true });
  assert.ok(Math.abs(h.aimX) < 1e-9 && Math.abs(h.aimY - 1) < 1e-9, `aim ${h.aimX}, ${h.aimY}`);
});

// Round 10 (user: "parry feels off"): a parry pressed up to parryWindow ticks before the blow lands works; it faces
// the blow, hurts the foe for at least parryMin times reflect, and opens a riposte.
t('side: the parry window, the turn to the blow and the riposte', () => {
  const mk = () => createGame({ seed: 4, view: 'side', enemies: [{ type: 'killer_particle', x: 300, y: 242 }], spawn: { x: 220, y: 256 } });
  let g = mk(), T0 = -1;
  for (let t = 0; t < 1500 && T0 < 0; t++) if (g.step({}).some((e) => e.type === 'hurt')) T0 = t;
  assert.ok(T0 > 0, 'the dash lands');
  const run = (k, after) => {
    const g2 = mk(); let parried = false, hurt = false;
    for (let t = 0; t <= T0 + 2; t++) { const ev = g2.step({ parry: t === T0 - k }); parried ||= ev.some((e) => e.type === 'parry'); hurt ||= ev.some((e) => e.type === 'hurt'); }
    if (after) after(g2);
    return { parried, hurt, g: g2 };
  };
  for (let k = 0; k < HERO.parryWindow; k++) assert.ok(run(k).parried, 'parried when pressed ' + k + ' ticks before');
  assert.ok(!run(HERO.parryWindow + 2).parried && run(HERO.parryWindow + 2).hurt, 'too early is a miss');
  // Turned to face the blow: the hero is pushed to face left first.
  const r = run(4); const e = r.g.entities.find((x) => x.type === 'killer_particle');
  assert.equal(r.g.hero.facing, e.x > r.g.hero.x ? 1 : -1, 'faces the foe');
  assert.ok(e.hpMax - e.hp >= HERO.parryMin * HERO.reflect - 1e-9, 'the parry hurts the foe for at least parryMin x reflect');
  assert.equal(r.g.hero.riposteT > 0, true, 'a riposte is open');
  // The riposte: the next swing does riposte times the damage with a heavy hit.
  const hp0 = e.hp; const g3 = r.g; let hit = null;
  for (let t = 0; t < 30 && !hit; t++) hit = g3.step({ attack: t === 0 }).find((x) => x.type === 'hit' || x.type === 'kill') || null;
  assert.ok(hit, 'the riposte lands');
  assert.ok(Math.abs(hp0 - Math.max(0, e.hp) - Math.min(hp0, DAMAGE.hero_light1.amount * HERO.riposte)) < 1e-9, `riposte damage ${hp0 - e.hp}`);
  assert.equal(g3.hero.riposteT, 0, 'used up');
});

console.log(`game.hero: ${n} tests passed`);
