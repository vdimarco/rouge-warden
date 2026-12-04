// Enemy tests. Run: node qa/hairline/game.enemies.test.mjs
// Each of the four enemies, in side and plan coordinates: spawn, patrol, aggro, wind-up, attack, stagger, death.
import assert from 'node:assert/strict';
import { createGame, ENEMIES, DAMAGE, HERO, makeArena, reflectDamage } from '../../public/hairline/engine/game/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const VIEWS = ['side', 'plan'];
const TYPES = ['killer_particle', 'via_void', 'seu_strike', 'hot_carrier'];
const FLOOR = 256;

// Hero at hx. One enemy at ex. Side: both near the floor. Plan: both on the middle row.
function duel(view, type, hx, ex, opts = {}) {
  const g = createGame({ seed: opts.seed ?? 11, view, spawn: view === 'side' ? { x: hx, y: FLOOR } : { x: hx, y: 136 }, ...opts });
  const e = g.spawnEnemy(type, ex, view === 'side' ? FLOOR - 14 : 136);
  return { g, e, h: g.hero };
}
// Step until pred, collect events. Throws when it does not happen.
function until(g, pred, keys = {}, max = 2000) {
  const ev = [];
  for (let i = 0; i < max; i++) {
    if (pred()) return { ticks: i, ev };
    for (const x of g.step(typeof keys === 'function' ? keys(i) : keys)) ev.push({ ...x });
  }
  throw new Error('until: did not happen in ' + max + ' ticks');
}
const types = (ev) => ev.map((x) => x.type);
const ticksIn = (g, e, state, keys = {}) => { until(g, () => e.state === state, keys); return until(g, () => e.state !== state, keys).ticks; };

for (const view of VIEWS) {
  for (const type of TYPES) {
    t(`${view} ${type}: spawn, patrol, aggro, wind-up, attack, in that order, with a telegraph`, () => {
      const { g, e } = duel(view, type, 120, 220);
      const K = ENEMIES[type];
      assert.equal(e.state, 'spawn'); assert.equal(e.pose, 'spawn'); assert.equal(e.hurt.on, false); assert.equal(e.hp, K.hp);
      const order = [e.state];
      const r = until(g, () => { if (e.state !== order[order.length - 1]) order.push(e.state); return order.includes('attack'); }, {}, 3000);
      assert.deepEqual(order, ['spawn', 'patrol', 'aggro', 'windup', 'attack'], order.join(' '));
      const tele = r.ev.filter((x) => x.type === 'telegraph' && x.id === e.id);
      assert.equal(tele.length, 1); assert.equal(tele[0].amount, K.windup);
      assert.ok(types(r.ev).includes('aggro'));
      assert.ok(K.windup >= 18 && K.windup <= 36, 'wind-up is 18 to 36 frames (DEADCELLS.md)');
      assert.equal(e.pose, 'attack');
    });

    t(`${view} ${type}: the wind-up lasts ${ENEMIES[type].windup} frames and tell runs 0 to 1`, () => {
      const { g, e } = duel(view, type, 120, 220);
      until(g, () => e.state === 'windup', {}, 3000);
      const tells = [];
      const r = until(g, () => { tells.push(e.tell); return e.state !== 'windup'; });
      assert.equal(r.ticks, ENEMIES[type].windup);
      assert.ok(tells[1] > 0 && tells[tells.length - 2] > 0.9 && tells[tells.length - 2] <= 1);
      for (let i = 2; i < tells.length - 1; i++) assert.ok(tells[i] > tells[i - 1]);
    });

    t(`${view} ${type}: a light hit staggers it, and three hits or so kill it with drops`, () => {
      const { g, e, h } = duel(view, type, 200, 226);
      until(g, () => e.state === 'patrol' || e.state === 'aggro');
      const hp0 = e.hp;
      const r = until(g, () => e.hp < hp0, (i) => ({ attack: i % 2 === 0, right: true }), 200);
      assert.equal(e.state, 'stagger'); assert.equal(e.pose, 'stagger'); assert.equal(e.flash > 0, true);
      assert.ok(types(r.ev).includes('hit'));
      const r2 = until(g, () => e.state === 'death', (i) => ({ attack: i % 2 === 0, right: e.x > h.x, left: e.x < h.x, up: view === 'plan' && e.y < h.y - 6, down: view === 'plan' && e.y > h.y + 6 }), 1500);
      const kill = r2.ev.find((x) => x.type === 'kill');
      assert.ok(kill && kill.kind === type && kill.target === e.id);
      assert.equal(e.hurt.on, false);
      assert.ok(r2.ev.some((x) => x.type === 'drop'));
      assert.ok(r2.ev.some((x) => x.type === 'hitstop' && x.kind === 'kill'), 'kill hit stop');
      assert.equal(g.run.kills, 1); assert.equal(g.run.killsBy[type], 1);
      until(g, () => !g.entities.includes(e), {}, 60);
      assert.equal(g.run.cleared, true);
    });
  }

  // ---- killer particle ----
  t(`${view} killer_particle: Brownian drift near home, by the seed`, () => {
    const mk = (seed) => { const { g, e } = duel(view, 'killer_particle', 60, 380, { seed }); for (let i = 0; i < 400; i++) g.step({}); return e; };
    const a = mk(1), b = mk(1), c = mk(2);
    assert.equal(a.state, 'patrol');
    assert.ok(Math.hypot(a.x - a.hx, a.y - a.hy) > 0.5, 'it moves');
    assert.ok(Math.hypot(a.x - a.hx, a.y - a.hy) < 60, 'it stays near home');
    assert.equal(a.x, b.x); assert.equal(a.y, b.y);
    assert.ok(a.x !== c.x || a.y !== c.y, 'another seed, another walk');
  });
  t(`${view} killer_particle: it sticks to a wall, and makes a defect after 5 s`, () => {
    const g = createGame({ seed: 3, view, spawn: view === 'side' ? { x: 60, y: FLOOR } : { x: 60, y: 200 } });
    const e = g.spawnEnemy('killer_particle', 440, 28);
    const r = until(g, () => e.pose === 'stuck', {}, 3000);
    assert.ok(types(r.ev).includes('stick'));
    const x = e.x, y = e.y;
    const r2 = until(g, () => false || r2done(), {}, 400);
    function r2done() { return g.events.some((v) => v.type === 'defect'); }
    assert.ok(r2.ticks >= ENEMIES.killer_particle.defectAfter - 1 && r2.ticks <= ENEMIES.killer_particle.defectAfter + 1, 'ticks ' + r2.ticks);
    assert.equal(e.x, x); assert.equal(e.y, y);
  });
  t(`${view} killer_particle: the dash hits, lodges and slows the hero`, () => {
    const { g, e, h } = duel(view, 'killer_particle', 150, 230);
    const r = until(g, () => h.hp < HERO.hp, {}, 600);
    assert.deepEqual(types(r.ev).filter((x) => ['hurt', 'lodge'].includes(x)), ['hurt', 'lodge']);
    assert.equal(h.hp, HERO.hp - DAMAGE.particle_dash.amount);
    assert.ok(h.lodgeT > 0); assert.equal(h.ctrl.moveMul, 1);
    for (let i = 0; i < 5; i++) g.step({});      // the hit stop, then one free tick
    assert.equal(h.ctrl.moveMul, HERO.lodgeSlow);
    assert.equal(e.state, 'recover');
  });
  t(`${view} killer_particle: a roll goes through the dash`, () => {
    const { g, e, h } = duel(view, 'killer_particle', 150, 230);
    until(g, () => e.state === 'attack', {}, 600);
    const r = until(g, () => e.state !== 'attack', (i) => ({ roll: i === 0, right: true }), 100);
    assert.ok(types(r.ev).includes('dodge'));
    assert.equal(h.hp, HERO.hp); assert.equal(g.run.dodges, 1);
  });
  t(`${view} killer_particle: a parry staggers it and sends back 70 percent`, () => {
    const { g, e, h } = duel(view, 'killer_particle', 150, 230);
    until(g, () => e.state === 'attack', {}, 600);
    const r = until(g, () => e.state !== 'attack', () => ({ parry: Math.hypot(e.x - h.cx, e.y - h.cy) < 45 }), 100);
    assert.ok(types(r.ev).includes('parry'));
    assert.equal(h.hp, HERO.hp);
    assert.equal(e.state, 'stagger');
    assert.ok(Math.abs(e.hp - (e.hpMax - reflectDamage(DAMAGE.particle_dash.amount))) < 1e-9);
  });

  // ---- hot carrier ----
  t(`${view} hot_carrier: it bounces at a steady speed and leaves a scar at each wall`, () => {
    const g = createGame({ seed: 4, view, spawn: view === 'side' ? { x: 40, y: FLOOR } : { x: 40, y: 250 }, room: makeArena(view, view === 'side' ? 60 : 120, view === 'side' ? 17 : 34) });
    const e = g.spawnEnemy('hot_carrier', 800, 60);
    until(g, () => e.state === 'patrol');
    let scars = 0;
    for (let i = 0; i < 600; i++) {
      for (const ev of g.step({})) if (ev.type === 'scar') scars++;
      if (e.state === 'patrol') assert.ok(Math.abs(Math.hypot(e.vx, e.vy) - ENEMIES.hot_carrier.speed) < 1e-6);
    }
    assert.ok(scars >= 3, 'scars ' + scars);
  });
  t(`${view} hot_carrier: it locks on after ${ENEMIES.hot_carrier.bounces} bounces`, () => {
    const { g, e } = duel(view, 'hot_carrier', 120, 220);
    until(g, () => e.state === 'aggro', {}, 600);
    assert.equal(e.b, 0);
    until(g, () => e.state === 'windup', {}, 900);
    assert.ok(e.b >= ENEMIES.hot_carrier.bounces || e.t === 0);
  });
  t(`${view} hot_carrier: the mirror reflects 70 percent and the hero takes none`, () => {
    const { g, e, h } = duel(view, 'hot_carrier', 120, 220);
    until(g, () => e.state === 'attack', {}, 1500);
    // Parry when the dart is close.
    const r = until(g, () => e.state !== 'attack', () => ({ parry: Math.hypot(e.x - h.cx, e.y - h.cy) < 60 }), 100);
    const ref = r.ev.find((x) => x.type === 'reflect');
    assert.ok(ref, types(r.ev).join(','));
    assert.ok(Math.abs(ref.amount - reflectDamage(DAMAGE.carrier_dart.amount)) < 1e-9);
    assert.equal(HERO.reflect, 0.7);
    assert.equal(h.hp, HERO.hp);
    assert.ok(Math.abs(e.hp - (e.hpMax - reflectDamage(DAMAGE.carrier_dart.amount))) < 1e-9);
    assert.equal(e.state, 'stagger');
  });
  t(`${view} hot_carrier: an unguarded dart hits for ${DAMAGE.carrier_dart.amount}`, () => {
    const { g, e, h } = duel(view, 'hot_carrier', 120, 220);
    until(g, () => h.hp < HERO.hp, {}, 3000);
    assert.equal(h.hp, HERO.hp - DAMAGE.carrier_dart.amount);
    assert.equal(e.state, 'recover');
  });

  // ---- single-event upset ----
  t(`${view} seu_strike: a ring grows for 36 frames, then it strikes, three times`, () => {
    const { g, e, h } = duel(view, 'seu_strike', 120, 230);
    const r0 = until(g, () => e.state === 'windup', {}, 600);
    const mark = g.entities.find((x) => x.type === 'seu_mark');
    assert.ok(mark); assert.equal(mark.kind, 'zone');
    assert.ok(r0.ev.some((x) => x.type === 'telegraph' && x.kind === 'seu_mark' && x.amount === 36));
    assert.ok(Math.abs(mark.x - h.cx) < 1, 'the first mark is on the hero');
    const radii = [];
    const r = until(g, () => { radii.push(mark.r); return mark.state === 'attack'; });
    assert.equal(r.ticks, 36);
    assert.ok(radii[5] < radii[20] && radii[20] < radii[35]);
    assert.equal(mark.r, ENEMIES.seu_strike.ring);
    // Count the strikes of one pattern. The hero walks out of each ring.
    let strikes = 1;
    const away = () => { const m = g.entities.find((x) => x.type === 'seu_mark'); return m ? (view === 'side' ? { left: m.x >= h.x && h.x > 60, right: m.x < h.x || h.x <= 60 } : { up: m.y >= h.y && h.y > 60, down: m.y < h.y || h.y <= 60 }) : {}; };
    const r2 = until(g, () => e.state === 'recover', away, 400);
    strikes += r2.ev.filter((x) => x.type === 'strike').length;
    assert.equal(strikes, ENEMIES.seu_strike.strikes);
    assert.equal(ENEMIES.seu_strike.strikes, 3);
  });
  t(`${view} seu_strike: inside the ring the hero is hurt and stunned for 20 frames; a parry does not help`, () => {
    const { g, e, h } = duel(view, 'seu_strike', 120, 230);
    until(g, () => e.state === 'windup', {}, 600);
    const r = until(g, () => h.hp < HERO.hp, (i) => ({ parry: i > 30 && i % 2 === 0 }), 60);
    assert.ok(types(r.ev).includes('strike') && types(r.ev).includes('stun'));
    assert.equal(h.hp, HERO.hp - DAMAGE.seu_strike.amount);
    assert.equal(h.pose, 'stun');
    const s = until(g, () => h.act !== 'stun', { right: true, attack: true }).ticks;
    assert.equal(s, ENEMIES.seu_strike.stun + 6, 'the stun, after the 6 frames of heavy hit stop');
  });
  t(`${view} seu_strike: outside the ring nothing happens`, () => {
    const { g, e, h } = duel(view, 'seu_strike', 120, 230);
    until(g, () => e.state === 'windup', {}, 600);
    const r = until(g, () => e.state === 'attack', view === 'side' ? { left: true } : { up: true });
    assert.ok(types(r.ev).includes('strike'));
    for (let i = 0; i < 6; i++) g.step({});
    assert.equal(h.hp, HERO.hp);
  });
  t(`${view} seu_strike: the strike flips other enemies in the ring too (half damage, stagger)`, () => {
    const { g, e, h } = duel(view, 'seu_strike', 120, 230);
    const p = g.spawnEnemy('via_void', h.cx + 6, view === 'side' ? FLOOR - 4 : h.cy);
    until(g, () => e.state === 'windup', {}, 600);
    until(g, () => e.state === 'attack', view === 'side' ? { left: true } : { up: true });
    for (let i = 0; i < 6; i++) g.step({});
    assert.equal(p.hp, p.hpMax - DAMAGE.seu_strike.amount / 2);
    assert.equal(e.hp, e.hpMax, 'not its own body');
  });
  t(`${view} seu_strike: a heavy hit in the wind-up breaks the strike`, () => {
    const { g, e } = duel(view, 'seu_strike', 120, 230);
    until(g, () => e.state === 'windup', {}, 600);
    g.step({});
    const ev = [];
    const bus = g.entities.find((x) => x.type === 'seu_mark');
    // Light hit: poise holds. Heavy hit: it staggers.
    e.hurt.on = true;
    assert.equal(e.state, 'windup');
    gDamage(g, e, 'hero_light1'); assert.equal(e.state, 'windup', 'a light hit does not break a wind-up');
    gDamage(g, e, 'hero_heavy3'); assert.equal(e.state, 'stagger');
    for (let i = 0; i < 3; i++) for (const x of g.step({})) ev.push(x.type);
    assert.ok(ev.includes('fizzle'));
    assert.ok(!g.entities.includes(bus));
  });

  // ---- via void ----
  t(`${view} via_void: it grows for 6 s, opens a pit for 3 s and spits ${ENEMIES.via_void.beads} beads`, () => {
    const g = createGame({ seed: 2, view, spawn: view === 'side' ? { x: 40, y: FLOOR } : { x: 40, y: 250 }, room: makeArena(view, view === 'side' ? 60 : 120, view === 'side' ? 17 : 34) });
    const e = g.spawnEnemy('via_void', 700, view === 'side' ? 200 : 60);
    if (view === 'side') assert.equal(e.y, FLOOR - 3, 'it sits in the floor');
    const x = e.x, y = e.y, s0 = e.size;
    const grow = until(g, () => e.state === 'windup', {}, 600);
    assert.ok(Math.abs(grow.ticks - (30 + (1 - s0) * ENEMIES.via_void.grow)) <= 2, 'grow ticks ' + grow.ticks);
    assert.equal(ENEMIES.via_void.grow, 360);
    const wind = until(g, () => e.state === 'attack');
    assert.equal(wind.ticks, ENEMIES.via_void.windup);
    assert.ok(wind.ev.some((v) => v.type === 'pit:open'));
    const pit = until(g, () => e.state !== 'attack');
    assert.equal(pit.ticks, ENEMIES.via_void.pit); assert.equal(ENEMIES.via_void.pit, 180);
    assert.equal(pit.ev.filter((v) => v.type === 'shot' && v.kind === 'bead').length, ENEMIES.via_void.beads);
    for (let i = 0; i < 3; i++) for (const v of g.step({})) pit.ev.push(v);
    assert.ok(pit.ev.some((v) => v.type === 'pit:close'));
    assert.equal(e.x, x); assert.equal(e.y, y);
    assert.ok(e.size < 0.3, 'it starts small again');
  });
  t(`${view} via_void: heat from the carrier speeds the growth`, () => {
    const far = duel(view, 'via_void', 60, 400), near = duel(view, 'via_void', 300, 400);
    const a = until(far.g, () => far.e.state === 'windup', {}, 900).ticks;
    const b = until(near.g, () => near.e.state === 'windup', {}, 900).ticks;
    assert.equal(near.e.pose, 'windup');
    assert.ok(b < a * 0.7, `${b} < ${a}`);
  });
  t(`${view} via_void: a hit while it grows shrinks it; a hit on the open pit does not stagger`, () => {
    const { g, e } = duel(view, 'via_void', 300, 400);
    until(g, () => e.size > 0.6, {}, 900);
    const s = e.size;
    gDamage(g, e, 'hero_light1');
    assert.equal(e.state, 'stagger'); assert.ok(Math.abs(e.size - (s - ENEMIES.via_void.hurtShrink)) < 1e-9);
    until(g, () => e.state === 'attack', {}, 900);
    gDamage(g, e, 'hero_heavy3');
    assert.equal(e.state, 'attack');
  });
  t(`${view} via_void: the pit hurts through a roll, every 30 frames`, () => {
    const { g, e, h } = duel(view, 'via_void', 394, 400);
    until(g, () => e.state === 'attack', {}, 900);
    const r = until(g, () => h.hp < HERO.hp, (i) => ({ roll: i === 0 }), 40);
    assert.ok(r.ticks <= 3, 'at once, i-frames or not');
    assert.ok(h.hp <= HERO.hp - DAMAGE.void_pit.amount);
    assert.equal(DAMAGE.void_pit.roll, false); assert.equal(DAMAGE.void_pit.parry, false);
  });
  t(`${view} via_void: a parried bead flies back and hurts the void`, () => {
    const { g, e, h } = duel(view, 'via_void', 330, 400);
    until(g, () => e.state === 'attack', {}, 900);
    const hp0 = e.hp;
    const bead = () => g.entities.find((x) => x.type === 'bead' && x.team === 1 && Math.hypot(x.x - h.cx, x.y - h.cy) < 30);
    let pressed = false;
    const r = until(g, () => e.hp < hp0 || e.state !== 'attack', () => { const p = !pressed && !!bead(); if (p) pressed = true; else if (h.act === 'free') pressed = false; return { parry: p }; }, 400);
    assert.ok(types(r.ev).includes('reflect'), types(r.ev).filter((x) => x !== 'shot').join(','));
    assert.ok(Math.abs(hp0 - e.hp - reflectDamage(DAMAGE.void_bead.amount)) < 1e-9, 'void lost ' + (hp0 - e.hp));
  });
}

t('side via_void: a jump clears the pit', () => {
  const { g, e, h } = duel('side', 'via_void', 394, 400);
  until(g, () => e.state === 'windup', {}, 900);
  until(g, () => e.state === 'attack', (i) => ({ jump: i > 20 }));
  g.step({ jump: true }); g.step({ jump: true });
  const beadsOff = () => { for (const x of g.entities) if (x.type === 'bead') x.alive = false; };
  for (let i = 0; i < 8; i++) { beadsOff(); g.step({ jump: true }); }
  assert.equal(h.hp, HERO.hp, 'in the air over the pit');
});

t('side seu_strike: it comes down to the hero\'s reach when it sees the hero', () => {
  const g = createGame({ seed: 8, view: 'side', spawn: { x: 120, y: FLOOR } });
  const e = g.spawnEnemy('seu_strike', 230, 120);
  until(g, () => e.state === 'aggro');
  until(g, () => e.state === 'recover', {}, 2000);
  until(g, () => e.state === 'aggro');
  until(g, () => e.state === 'windup', {}, 300);
  assert.ok(Math.abs(e.y - (FLOOR - ENEMIES.seu_strike.hover)) < 30, 'y ' + e.y);
});

t('plan and side use the same brain: the same state names and the same wind-up numbers', () => {
  for (const type of TYPES) {
    const a = duel('side', type, 120, 220), b = duel('plan', type, 120, 220);
    until(a.g, () => a.e.state === 'windup', {}, 3000); until(b.g, () => b.e.state === 'windup', {}, 3000);
    assert.equal(a.e.pose, b.e.pose); assert.equal(a.e.hpMax, b.e.hpMax); assert.equal(a.e.r, b.e.r);
  }
});

// Hurt an enemy with a row of the damage table, as the hero.
function gDamage(g, e, id) {
  assert.ok(g.damage(e, id) > 0, 'gDamage: the hit did not land');
}

console.log(`game.enemies: ${n} tests passed`);
