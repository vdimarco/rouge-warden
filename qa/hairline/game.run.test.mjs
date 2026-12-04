// Run state, drops, the damage table, the API shape and determinism. Run: node qa/hairline/game.run.test.mjs
import assert from 'node:assert/strict';
import {
  createGame, createBot, makeArena, inputFromCore, heroDamage, reflectDamage,
  HERO, DAMAGE, DROPS, ENEMIES, BOSS, BUTTONS, EVENT_TYPES, HERO_POSES,
} from '../../public/hairline/engine/game/index.js';

import { HITSTOP, TRAUMA } from '../../public/hairline/engine/phys/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const VIEWS = ['side', 'plan'];
const TYPES = ['killer_particle', 'via_void', 'seu_strike', 'hot_carrier'];
const spawnAt = (view) => (view === 'side' ? { x: 60, y: 256 } : { x: 60, y: 136 });
const foeAt = (view) => (view === 'side' ? { x: 300, y: 200 } : { x: 300, y: 136 });
const play = (g, bot, ticks) => { for (let i = 0; i < ticks && g.run.status === 'playing'; i++) g.step(bot.act(g)); };

t('the damage table: every row has the same fields and sane numbers', () => {
  const rows = Object.keys(DAMAGE);
  for (const id of ['hero_light1', 'hero_light2', 'hero_heavy3', 'reflect', 'particle_dash', 'carrier_dart', 'seu_strike', 'void_bead', 'void_pit', 'boss_ring', 'boss_sweep', 'boss_volley', 'boss_column']) assert.ok(rows.includes(id), id);
  for (const id of rows) {
    const d = DAMAGE[id];
    for (const k of ['amount', 'knock', 'stagger']) assert.equal(typeof d[k], 'number', id + '.' + k);
    for (const k of ['parry', 'roll']) assert.equal(typeof d[k], 'boolean', id + '.' + k);
    assert.ok(d.amount >= 0 && d.amount <= 30, id);
    assert.ok(HITSTOP[d.stop] >= 1 && HITSTOP[d.stop] <= 8, id + ' hit stop is a kind of the fx module');
    assert.ok(TRAUMA[d.shake] > 0, id + ' shake is a kind of the fx module');
    assert.ok(Object.isFrozen(d));
  }
  assert.ok(Object.isFrozen(DAMAGE));
  assert.ok(DAMAGE.hero_heavy3.amount > DAMAGE.hero_light1.amount);
  assert.ok(HITSTOP[DAMAGE.hero_heavy3.stop] > HITSTOP[DAMAGE.hero_light1.stop], 'the heavy hit holds longer');
  // No enemy hit kills a full-health hero in one hit, also with the boss surge.
  for (const id of rows) if (!id.startsWith('hero_')) assert.ok(DAMAGE[id].amount * (1 + BOSS.surge) < HERO.hp / 3, id);
});

t('hero damage: each Fabrication point adds 15 percent', () => {
  assert.equal(HERO.statBonus, 0.15);
  assert.equal(heroDamage('hero_light1'), DAMAGE.hero_light1.amount);
  assert.ok(Math.abs(heroDamage('hero_light1', { fabrication: 2 }) - DAMAGE.hero_light1.amount * 1.3) < 1e-9);
  assert.ok(reflectDamage(10) > 0);
  for (const view of VIEWS) {
    const hit = (stats) => {
      const g = createGame({ seed: 4, view, stats, spawn: spawnAt(view), enemies: [{ type: 'via_void', x: 86, y: view === 'side' ? 249 : 136 }] });
      const e = g.entities.find((x) => x.type === 'via_void');
      for (let i = 0; i < 31; i++) g.step({});
      const hp = e.hp;
      for (let i = 0; i < 40 && e.hp === hp; i++) g.step({ attack: i === 0, right: i === 0 });
      return hp - e.hp;
    };
    assert.equal(hit({}), DAMAGE.hero_light1.amount, view);
    assert.ok(Math.abs(hit({ fabrication: 1 }) / hit({}) - 1.15) < 1e-9, view);
  }
});

t('the drop table covers every enemy and the boss', () => {
  for (const id of [...TYPES, 'latchup']) {
    const d = DROPS[id];
    assert.ok(d && d.scrap[0] <= d.scrap[1] && d.cell >= 0 && d.cell <= 1, id);
    assert.ok(ENEMIES[id] || id === 'latchup');
  }
  assert.equal(DROPS.latchup.cells, 10);
});

for (const view of VIEWS) {
  t(`${view}: createGame gives the documented API`, () => {
    const g = createGame({ seed: 1, view });
    for (const k of ['view', 'room', 'world', 'rng', 'run', 'fx', 'entities', 'events', 'hits', 'input', 'hero', 'tick', 'step', 'spawnEnemy', 'damage', 'hash']) assert.ok(k in g, k);
    assert.equal(g.view, view); assert.equal(g.boss, null);
    assert.equal(g.entities[0], g.hero); assert.equal(g.hero.kind, 'hero');
    assert.equal(g.run.status, 'playing'); assert.equal(g.run.hp, HERO.hp); assert.equal(g.run.flasks, HERO.flasks);
    assert.equal(g.run.seed, 1); assert.equal(g.run.view, view);
    assert.ok(HERO_POSES.includes(g.hero.pose));
    assert.deepEqual([...BUTTONS], ['left', 'right', 'up', 'down', 'jump', 'attack', 'roll', 'parry', 'heal', 'interact', 'shoot']);
    const ev = g.step({});
    assert.equal(ev, g.events); assert.equal(g.tick, 1); assert.equal(g.run.tick, 1);
    g.step(); g.step(null);                                    // no input is fine
    assert.equal(g.tick, 3);
  });

  t(`${view}: every entity has the fields the renderer reads`, () => {
    const g = createGame({ seed: 2, view, boss: true, enemies: TYPES.map((type, i) => ({ type, x: 150 + i * 60, y: view === 'side' ? 180 : 60 + i * 40 })) });
    const bot = createBot({ skill: 0.9, seed: 2 });
    const kinds = new Set();
    for (let i = 0; i < 900 && g.run.status === 'playing'; i++) {
      g.hero.ctrl.state.hp = HERO.hp;
      g.step(bot.act(g));
      for (const e of g.entities) {
        kinds.add(e.kind);
        assert.equal(typeof e.id, 'number'); assert.equal(typeof e.type, 'string'); assert.equal(typeof e.pose, 'string');
        assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), e.type + ' position');
        assert.ok(e.facing === 1 || e.facing === -1, e.type + ' facing ' + e.facing);
        assert.ok(Number.isFinite(e.poseT) && Number.isFinite(e.tell) && Number.isFinite(e.flash), e.type);
        assert.ok(e.tell >= 0 && e.tell <= 1.0001, e.type + ' tell ' + e.tell);
      }
    }
    for (const k of ['hero', 'enemy', 'boss', 'prop']) assert.ok(kinds.has(k), k);
    assert.ok(kinds.has('zone') || kinds.has('projectile'));
  });

  t(`${view}: events are of known types and carry tick, place and ids`, () => {
    const g = createGame({ seed: 3, view, enemies: TYPES.map((type, i) => ({ type, x: 180 + i * 60, y: view === 'side' ? 180 : 60 + i * 40 })) });
    const bot = createBot({ skill: 0.9, seed: 3 });
    const seen = new Set();
    // The first spawns are in game.events right after createGame, until the first step.
    assert.equal(g.events.filter((x) => x.type === 'spawn').length, TYPES.length);
    for (const ev of g.events) seen.add(ev.type);
    for (let i = 0; i < 2400 && g.run.status === 'playing' && !g.run.cleared; i++) {
      for (const ev of g.step(bot.act(g))) {
        seen.add(ev.type);
        assert.ok(EVENT_TYPES.includes(ev.type), 'unknown event ' + ev.type);
        assert.equal(ev.tick, g.tick);
        assert.ok(Number.isFinite(ev.x) && Number.isFinite(ev.y) && Number.isFinite(ev.amount), ev.type);
        assert.equal(typeof ev.kind, 'string'); assert.equal(typeof ev.src, 'string'); assert.equal(typeof ev.id, 'number'); assert.equal(typeof ev.target, 'number');
      }
    }
    for (const k of ['spawn', 'aggro', 'telegraph', 'attack', 'swing', 'hit', 'kill', 'hitstop', 'shake', 'drop', 'pickup']) assert.ok(seen.has(k), 'saw ' + k + ': ' + [...seen].join());
  });

  t(`${view}: a kill drops scrap by the table; the hero picks it up`, () => {
    for (const type of TYPES) {
      let cells = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const g = createGame({ seed, view, spawn: spawnAt(view), enemies: [{ type, ...foeAt(view) }] });
        const e = g.entities.find((x) => x.type === type);
        for (let i = 0; i < 31; i++) g.step({});
        let r = 0;
        for (let i = 0; i < 40 && r !== 2; i++) r = g.damage(e, 'hero_heavy3');
        assert.equal(r, 2, type + ' killed');
        const drops = g.events.filter((x) => x.type === 'drop');
        const scrap = drops.filter((x) => x.kind === 'scrap').reduce((a, x) => a + x.amount, 0);
        const cell = drops.filter((x) => x.kind === 'cell').reduce((a, x) => a + x.amount, 0);
        assert.ok(scrap >= DROPS[type].scrap[0] && scrap <= DROPS[type].scrap[1], type + ' scrap ' + scrap);
        assert.ok(cell === 0 || cell === 1); cells += cell;
        assert.equal(g.run.kills, 1); assert.equal(g.run.killsBy[type], 1);
        assert.equal(g.run.scrap, 0, 'not picked up yet');
        // Walk to the place.
        const D = g.entities.filter((x) => x.kind === 'drop');
        assert.ok(D.length >= 1);
        let got = 0, gotCells = 0;
        for (let i = 0; i < 600 && g.entities.some((x) => x.kind === 'drop'); i++) {
          const d = g.entities.find((x) => x.kind === 'drop'), h = g.hero;
          g.hero.ctrl.state.hp = HERO.hp;
          for (const ev of g.step({ right: d.x > h.cx + 3, left: d.x < h.cx - 3, down: view === 'plan' && d.y > h.cy + 3, up: view === 'plan' && d.y < h.cy - 3, jump: view === 'side' && d.y < h.y - 40 && i % 30 === 0 })) {
            if (ev.type === 'pickup') { if (ev.kind === 'cell') gotCells += ev.amount; else if (ev.kind !== 'heart') got += ev.amount; }
          }
        }
        assert.ok(!g.entities.some((x) => x.kind === 'drop'), type + ' seed ' + seed + ': all drops picked up');
        assert.equal(got, scrap); assert.equal(g.run.scrap, scrap); assert.equal(g.run.cells, cell); assert.equal(gotCells, cell);
      }
      assert.ok(cells < 12, type + ': a cell is not sure');
    }
  });

  t(`${view}: run counters follow the fight; the room is cleared when no enemy is left`, () => {
    const g = createGame({ seed: 5, view, enemies: [{ type: 'killer_particle', ...foeAt(view) }, { type: 'hot_carrier', x: 380, y: view === 'side' ? 200 : 100 }] });
    const bot = createBot({ skill: 0.9, seed: 5 });
    assert.equal(g.run.cleared, false);
    for (let i = 0; i < 5400 && !g.run.cleared && g.run.status === 'playing'; i++) g.step(bot.act(g));
    const r = g.run;
    assert.equal(r.cleared, true); assert.equal(r.status, 'playing');
    assert.equal(r.kills, 2); assert.equal(r.killsBy.killer_particle, 1); assert.equal(r.killsBy.hot_carrier, 1);
    assert.ok(r.swings >= 3 && r.hitsLanded >= 4, `swings ${r.swings} hits ${r.hitsLanded}`);   // one swing can hit two enemies
    assert.ok(r.damageDealt >= ENEMIES.killer_particle.hp + ENEMIES.hot_carrier.hp - 1e-6, 'dealt ' + r.damageDealt);
    assert.ok(Math.abs(r.hp - (HERO.hp - r.damageTaken)) < 1e-6 || r.flasks < r.flasksMax, 'hp follows damage taken');
    assert.equal(r.hp, g.hero.hp);
  });

  t(`${view}: death ends the run and takes the scrap; the cells stay`, () => {
    const g = createGame({ seed: 6, view, cells: 3, enemies: [{ type: 'killer_particle', ...foeAt(view) }] });
    g.run.scrap = 17;
    const all = [];
    for (let i = 0; i < 4000 && g.run.status === 'playing'; i++) {
      if (i % 40 === 0) g.hero.takeHit(DAMAGE.void_pit, 30, g.hero.cx + 4, g.hero.cy);
      for (const ev of g.events) if (ev.tick === g.tick && i % 40 === 0) all.push({ ...ev });
      for (const ev of g.step({})) all.push({ ...ev });
    }
    assert.equal(g.run.status, 'dead');
    assert.equal(g.run.scrap, 0); assert.equal(g.run.scrapLost, 17); assert.equal(g.run.cells, 3);
    assert.equal(g.hero.pose, 'death'); assert.equal(g.run.hp, 0);
    assert.equal(all.filter((x) => x.type === 'run:end' && x.kind === 'dead').length, 1);
    assert.ok(all.some((x) => x.type === 'hero:death'));
    const hash = g.hash();
    for (let i = 0; i < 200; i++) g.step({ attack: i % 2 === 0, right: true, jump: true });
    assert.equal(g.run.status, 'dead'); assert.equal(g.hero.act, 'dead');
    void hash;
  });

  t(`${view}: starting values come from the options (hp, flasks, cells, slot)`, () => {
    const g = createGame({ seed: 7, view, hp: 140, flasks: 3, cells: 9, slot: 2, stats: { tolerance: 2 } });
    assert.equal(g.run.hpMax, 140); assert.equal(g.run.flasks, 3); assert.equal(g.run.flasksMax, 3); assert.equal(g.run.cells, 9); assert.equal(g.run.slot, 2);
    assert.equal(g.run.stats.tolerance, 2); assert.equal(g.run.stats.fabrication, 0);
  });

  t(`${view}: the same seed and inputs give the same run; another seed differs`, () => {
    const once = (seed, botSeed) => {
      const g = createGame({ seed, view, boss: true, enemies: [{ type: 'seu_strike', ...foeAt(view) }, { type: 'via_void', x: 400, y: view === 'side' ? 240 : 200 }] });
      const bot = createBot({ skill: 0.6, seed: botSeed });
      const trace = [];
      for (let i = 0; i < 1500 && g.run.status === 'playing'; i++) { g.step(bot.act(g)); if (i % 50 === 0) trace.push(g.hash()); }
      return trace.join() + '|' + g.hash() + '|' + JSON.stringify(g.run);
    };
    assert.equal(once(11, 11), once(11, 11));
    assert.notEqual(once(11, 11), once(12, 11));
  });

  t(`${view}: a replay of the recorded inputs gives the same hash each tick`, () => {
    const mk = () => createGame({ seed: 31, view, enemies: TYPES.map((type, i) => ({ type, x: 200 + i * 55, y: view === 'side' ? 190 : 50 + i * 50 })) });
    const g = mk(), bot = createBot({ skill: 0.5, seed: 31 });
    const tape = [], hashes = [];
    for (let i = 0; i < 1200; i++) { const inp = { ...bot.act(g) }; tape.push(inp); g.step(inp); hashes.push(g.hash()); }
    const g2 = mk();
    for (let i = 0; i < tape.length; i++) { g2.step(tape[i]); assert.equal(g2.hash(), hashes[i], 'tick ' + i); }
  });

  t(`${view}: no new entity or event objects after warm-up (pools)`, () => {
    const g = createGame({ seed: 8, view, boss: true });
    const bot = createBot({ skill: 0.9, seed: 8 });
    const ents = new Set(), evs = new Set(), ids = new Set();
    let maxLive = 0, maxEv = 0;
    for (let i = 0; i < 4500 && g.run.status === 'playing'; i++) {
      g.hero.ctrl.state.hp = HERO.hp;
      g.step(bot.act(g));
      for (const e of g.entities) { ents.add(e); ids.add(e.id); }
      for (const e of g.events) evs.add(e);
      maxLive = Math.max(maxLive, g.entities.length); maxEv = Math.max(maxEv, g.events.length);
    }
    // Objects are reused: there are never more of them than were alive at one time.
    assert.ok(ents.size <= maxLive + 2, `entity objects ${ents.size}, most alive ${maxLive}`);
    assert.ok(ids.size > ents.size + 10, `ids ${ids.size} on ${ents.size} objects`);
    assert.equal(evs.size, maxEv, 'event records are reused');
    assert.ok(maxLive < 80, 'live entities ' + maxLive);
    assert.ok(g.hits.count <= g.hits.pool.length);
  });

  t(`${view}: hit stop freezes the two fighters and screen shake is asked for with the fx modules`, () => {
    const g = createGame({ seed: 9, view, spawn: spawnAt(view), enemies: [{ type: 'via_void', x: 86, y: view === 'side' ? 249 : 136 }] });
    const e = g.entities.find((x) => x.type === 'via_void');
    for (let i = 0; i < 31; i++) g.step({});
    let hitTick = -1, stop = 0, shake = 0;
    for (let i = 0; i < 40 && hitTick < 0; i++) for (const ev of g.step({ attack: i === 0, right: i === 0 })) {
      if (ev.type === 'hit') hitTick = g.tick;
      if (ev.type === 'hitstop') stop = ev.amount;
      if (ev.type === 'shake') shake = ev.amount;
    }
    assert.ok(hitTick > 0, 'the swing lands');
    assert.equal(stop, HITSTOP[DAMAGE.hero_light1.stop]); assert.equal(shake, TRAUMA[DAMAGE.hero_light1.shake]);
    assert.equal(g.hero.stop, stop); assert.equal(e.stop, stop);
    assert.ok(g.fx.trauma.trauma > 0);
    const x = g.hero.x, pt = g.hero.poseT;
    g.step({});
    assert.equal(g.hero.x, x, 'the hero holds in hit stop'); assert.equal(g.hero.poseT, pt);
    // A light hit shakes less than a pixel. The heavy third hit moves the screen.
    let moved = false, heavy = false;
    for (let i = 0; i < 90; i++) {
      const hp = e.hp; g.step({ attack: i % 2 === 0 });
      if (hp - e.hp === DAMAGE.hero_heavy3.amount) heavy = true;
      if (g.fx.shakeX !== 0 || g.fx.shakeY !== 0) moved = true;
      assert.ok(Number.isInteger(g.fx.shakeX) && Number.isInteger(g.fx.shakeY), 'whole pixels');
    }
    assert.ok(heavy, 'the third hit lands');
    assert.ok(moved, 'shake offsets');
    for (let i = 0; i < 240; i++) g.step({});
    assert.equal(g.fx.shakeX, 0); assert.equal(g.fx.shakeY, 0);
    const calm = createGame({ seed: 9, view, shake: false, spawn: spawnAt(view), enemies: [{ type: 'via_void', x: 86, y: view === 'side' ? 249 : 136 }] });
    for (let i = 0; i < 31; i++) calm.step({});
    let any = false;
    for (let i = 0; i < 120; i++) { calm.step({ attack: i % 2 === 0, right: i === 0 }); if (calm.fx.shakeX !== 0 || calm.fx.shakeY !== 0) any = true; }
    assert.equal(any, false, 'shake: false gives no offsets');
  });

  t(`${view}: game events also go to a core event bus as game:<type>`, () => {
    const got = [];
    const bus = { emit: (name, ev) => got.push([name, ev.type]) };
    const g = createGame({ seed: 10, view, events: bus, enemies: [{ type: 'hot_carrier', ...foeAt(view) }] });
    let count = g.events.length;                          // the first spawn
    assert.equal(count, 1);
    for (let i = 0; i < 120; i++) count += g.step({}).length;
    assert.equal(got.length, count); assert.ok(count > 0);
    for (const [name, type] of got) assert.equal(name, 'game:' + type);
  });

  t(`${view}: makeArena gives a closed room that fits the view`, () => {
    const room = makeArena(view);
    const g = createGame({ seed: 1, view, room });
    assert.equal(g.room.widthPx, 480); assert.equal(g.room.heightPx, 272);
    // The hero cannot leave it.
    for (const keys of [{ left: true }, { right: true }, { up: true, jump: true }, { down: true }]) {
      const g2 = createGame({ seed: 1, view, room: makeArena(view) });
      for (let i = 0; i < 400; i++) g2.step({ ...keys, roll: i % 40 === 0 });
      assert.ok(g2.hero.x > 0 && g2.hero.x < 480 && g2.hero.y > 0 && g2.hero.y <= 272, JSON.stringify(keys));
    }
  });

  t(`${view}: spawnEnemy adds an enemy during the run`, () => {
    const g = createGame({ seed: 12, view });
    for (let i = 0; i < 10; i++) g.step({});
    assert.equal(g.run.cleared, true);
    const p = foeAt(view);
    const e = g.spawnEnemy('seu_strike', p.x, p.y);
    assert.equal(e.type, 'seu_strike'); assert.equal(e.state, 'spawn'); assert.equal(e.hp, ENEMIES.seu_strike.hp);
    g.step({});
    assert.equal(g.run.cleared, false);
    assert.throws(() => g.spawnEnemy('no_such', 1, 1));
  });
}

t('inputFromCore maps the engine input to the game buttons', () => {
  const core = { down: (a) => a === 'left' || a === 'down' || a === 'attack' || a === 'skill1' };
  const buf = {};
  const out = inputFromCore(core, buf);
  assert.equal(out, buf, 'it fills the object it is given');
  assert.equal(out.left, true); assert.equal(out.right, false); assert.equal(out.down, true); assert.equal(out.up, false);
  assert.equal(out.attack, true); assert.equal(out.parry, true); assert.equal(out.heal, false); assert.equal(out.roll, false);
});

console.log(`game.run: ${n} tests passed`);
