// Boss tests: Latch-up. Run: node qa/hairline/game.boss.test.mjs
// Three phases, the loop gain, the well taps, the latch, the power cycle. Side and plan coordinates.
import assert from 'node:assert/strict';
import { createGame, BOSS, DAMAGE, HERO, HIT, MISS } from '../../public/hairline/engine/game/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const VIEWS = ['side', 'plan'];

function fight(view, opts = {}) {
  const g = createGame({ seed: opts.seed ?? 21, view, boss: true, spawn: view === 'side' ? { x: 60, y: 256 } : { x: 60, y: 136 }, ...opts });
  const S = g.boss, b = S.e;
  return { g, S, b, h: g.hero };
}
function until(g, pred, keys = {}, max = 3000) {
  const ev = [];
  for (let i = 0; i < max; i++) {
    if (pred()) return { ticks: i, ev };
    for (const x of g.step(typeof keys === 'function' ? keys(i) : keys)) ev.push({ ...x });
  }
  throw new Error('until: did not happen in ' + max + ' ticks');
}
const types = (ev) => ev.map((x) => x.type);
const put = (g, x, y) => { g.hero.ctrl.spawn(x, g.view === 'side' ? 256 : y); g.step({}); };
const safe = (g) => { g.hero.ctrl.state.hp = HERO.hp; };
// Take the boss down to the floor of its phase with plain hits.
function toFloor(g, b) { for (let i = 0; i < 400 && g.damage(b, 'hero_heavy3') === 1 && b.hp > BOSS.floors[b.bossPhase - 1] * b.hpMax + 0.5; i++); }
// Force the latch, wait for the switch, and hit it. Returns the events.
function cycle(g, S, b) {
  b.gain = 1;
  const a = until(g, () => b.state === 'latched', () => { safe(g); b.gain = 1; return {}; }, 600);
  const sw = S.switches[0];
  const c = until(g, () => sw.state === 'live', () => { safe(g); return {}; }, 100);
  assert.equal(g.damage(sw, 'hero_light1'), 1);
  const d = [];
  for (const x of g.events) d.push({ ...x });
  return [...a.ev, ...c.ev, ...d];
}

for (const view of VIEWS) {
  t(`${view}: the arena has the boss, four well taps and the supply switch`, () => {
    const { g, S, b } = fight(view);
    assert.equal(b.kind, 'boss'); assert.equal(b.type, 'latchup'); assert.equal(b.hp, BOSS.hp); assert.equal(b.bossPhase, 1);
    assert.equal(S.taps.length, 4);
    assert.ok(S.switches.length >= 1);
    for (const p of [...S.taps, ...S.switches]) { assert.equal(p.kind, 'prop'); assert.ok(g.entities.includes(p)); }
    assert.equal(g.run.bossPhase, 1);
    assert.equal(b.state, 'spawn');
    until(g, () => b.state === 'idle', {}, 60);
    if (view === 'side') assert.equal(b.y + BOSS.h / 2, 256, 'it stands on the floor');
  });

  t(`${view}: phase 1 uses current rings only: a ${BOSS.ringTell} frame tell, then three`, () => {
    const { g, b } = fight(view);
    const moves = new Set();
    let rings = 0, tell = 0, first = true;
    for (let i = 0; i < 1500; i++) {
      safe(g); if (b.gain > 0.5) b.gain = 0.1;        // a ring that hits feeds the loop; keep it from latching here
      for (const ev of g.step({})) {
        if (ev.type === 'telegraph' && ev.id === b.id) { moves.add(ev.kind); if (first) tell = ev.amount; }
        if (ev.type === 'shot' && ev.kind === 'ring' && first) rings++;
        if (ev.type === 'telegraph' && ev.id === b.id && rings > 0) first = false;
      }
    }
    assert.deepEqual([...moves], ['rings']);
    // Round 6: the ring tell is 30 frames (it was 24), the same as the sweep.
    assert.equal(tell, BOSS.ringTell); assert.equal(BOSS.ringTell, 30); assert.equal(rings, 3);
  });

  t(`${view}: the boss wind-up lasts as long as the telegraph says`, () => {
    const { g, b } = fight(view);
    until(g, () => b.state === 'windup');
    assert.equal(b.pose, 'windup'); assert.equal(b.move, 'rings');
    assert.equal(until(g, () => b.state !== 'windup').ticks, BOSS.ringTell);
    assert.equal(b.state, 'attack');
  });

  t(`${view}: a ring hits; a roll goes through it; a parry sends it back and lowers the gain`, () => {
    const near = view === 'side' ? [190, 256] : [190, 136];
    // 1. Stand still: hit.
    let f = fight(view); put(f.g, ...near);
    let r = until(f.g, () => f.h.hp < HERO.hp);
    // Round 6: in the side view a ring is a floor wave with its own damage row (boss_wave).
    const ringRow = view === 'side' ? DAMAGE.boss_wave : DAMAGE.boss_ring;
    assert.ok(Math.abs(HERO.hp - f.h.hp - ringRow.amount * (1 + BOSS.surge * 0)) < 1, 'ring damage ' + (HERO.hp - f.h.hp));
    // 2. Roll toward the boss as each ring comes.
    f = fight(view); put(f.g, ...near);
    const ringNear = (f, d = 16) => f.g.entities.some((x) => (x.type === 'ring' && Math.abs(Math.hypot(f.h.cx - x.x, f.h.cy - x.y) - x.r) < d) || (x.type === 'wave' && Math.abs(x.x - f.h.x) < d + 6 && (f.h.x - x.x) * x.vx > 0));
    until(f.g, () => f.b.state === 'attack');
    r = until(f.g, () => f.b.state === 'idle', () => { const near = ringNear(f, 26); return { roll: near, right: near && f.h.x < f.b.x, left: near && f.h.x > f.b.x }; }, 400);
    assert.ok(types(r.ev).filter((x) => x === 'dodge').length >= 1, 'dodges');
    // 3. Parry.
    f = fight(view); put(f.g, ...near);
    until(f.g, () => f.b.state === 'attack');
    f.b.gain = 0.5;
    const hp0 = f.b.hp;
    r = until(f.g, () => f.g.run.parries > 0, () => ({ parry: ringNear(f) }), 200);
    assert.equal(f.h.hp, HERO.hp);
    assert.ok(types(r.ev).includes('reflect'));
    assert.ok(f.b.gain < 0.5 - BOSS.gainRing + 0.01, 'gain ' + f.b.gain);
    assert.ok(f.b.hp < hp0, 'the boss takes the reflected hit');
  });

  t(`${view}: the slabs take half of a hit; in the stagger a hit is whole`, () => {
    const { g, S, b } = fight(view);
    until(g, () => b.state === 'idle', {}, 60);
    g.damage(b, 'hero_light1');
    assert.equal(b.hp, BOSS.hp - DAMAGE.hero_light1.amount * BOSS.armor);
    assert.notEqual(b.state, 'stagger', 'a hit does not stagger the boss');
    cycle(g, S, b);
    assert.equal(b.state, 'stagger');
    const hp = b.hp;
    g.damage(b, 'hero_light1');
    assert.equal(b.hp, hp - DAMAGE.hero_light1.amount);
  });

  t(`${view}: a phase keeps its last hit points until its power cycle, and then the gain runs away`, () => {
    const { g, S, b } = fight(view);
    until(g, () => b.state === 'idle', {}, 60);
    toFloor(g, b);
    const floor = BOSS.floors[0] * BOSS.hp;
    assert.ok(Math.abs(b.hp - floor) < 1e-6, 'hp ' + b.hp);
    assert.equal(g.damage(b, 'hero_heavy3'), 1);
    assert.ok(Math.abs(b.hp - floor) < 1e-6, 'still at the floor');
    assert.equal(b.bossPhase, 1);
    const g0 = b.gain;
    const r = until(g, () => b.state === 'latched', () => { safe(g); return {}; }, 600);
    assert.ok(r.ticks < (1 - g0) / BOSS.gainAtFloor + BOSS.latchTell + 150, 'latch in ' + r.ticks);
    assert.ok(types(r.ev).includes('latch'));
    void S;
  });

  t(`${view}: gain: a slow leak in phase 1, regeneration in phases 2 and 3`, () => {
    const rate = (phase, gain) => {
      const { g, b, h } = fight(view);
      until(g, () => b.state === 'idle', {}, 60);
      put(g, view === 'side' ? 40 : 40, 250);
      b.bossPhase = phase; b.gain = gain; b.life = 9999; void h;
      const g0 = b.gain; g.step({});
      return b.gain - g0;
    };
    assert.ok(Math.abs(rate(1, 0.2) - BOSS.gainP1) < 1e-9);
    assert.ok(Math.abs(rate(1, 0.8) - BOSS.gainP1) < 1e-9, 'phase 1 does not feed itself');
    assert.ok(rate(2, 0.8) > rate(2, 0.2) * 1.5, 'phase 2 grows faster the higher it is');
    assert.ok(rate(3, 0.5) > rate(2, 0.5), 'phase 3 is faster than phase 2');
    assert.ok(Math.abs(rate(2, 0.5) - (BOSS.gainP2[0] + BOSS.gainP2[1] * 0.5)) < 1e-9);
  });

  t(`${view}: standing on a well tap for 2 s takes 0.25 off the gain; leaving or a hit breaks the hold`, () => {
    const { g, S, b, h } = fight(view);
    until(g, () => b.state === 'idle', {}, 60);
    b.life = 99999;                                  // no boss move in this test
    const tap = S.taps[1];
    put(g, tap.x, tap.y);
    b.gain = 0.6;
    for (let i = 0; i < 60; i++) g.step({});
    assert.ok(tap.tell > 0.45 && tap.tell < 0.55, 'half way: ' + tap.tell);
    // Leave: the hold starts again.
    put(g, tap.x + 40, tap.y + (view === 'plan' ? 0 : 0));
    assert.equal(tap.life, 0);
    put(g, tap.x, tap.y);
    for (let i = 0; i < 60; i++) g.step({});
    h.takeHit(DAMAGE.void_bead, 1, h.cx + 5, h.cy);
    g.step({});
    assert.equal(tap.life, 0, 'a hit breaks the hold');
    for (let i = 0; i < 40; i++) g.step({});         // hurt stun and knock back
    put(g, tap.x + 40, tap.y); put(g, tap.x, tap.y);
    const g0 = b.gain;
    const r = until(g, () => tap.state === 'plugged', {}, 200);
    assert.ok(r.ticks >= BOSS.tapHold - 2 && r.ticks <= BOSS.tapHold + 1, 'ticks ' + r.ticks);
    assert.equal(BOSS.tapHold, 120); assert.equal(BOSS.tapDrop, 0.25);
    assert.ok(types(r.ev).includes('tap'));
    const drop = g0 + r.ticks * 0 - b.gain;
    assert.ok(drop > 0.2 && drop < 0.26, 'gain fell by ' + drop);
    const g1 = b.gain;
    for (let i = 0; i < 130; i++) g.step({});
    assert.ok(b.gain > g1 - 0.01, 'a plugged tap counts one time');
  });

  t(`${view}: at gain 1 it latches: a 40 frame tell, then the current column`, () => {
    const { g, S, b } = fight(view);
    until(g, () => b.state === 'idle', {}, 60);
    b.gain = 0.9999;
    const r0 = until(g, () => b.state === 'windup' && b.move === 'latch', {}, 50);
    assert.ok(r0.ev.concat([...g.events]).some((x) => x.type === 'telegraph' && x.kind === 'latch' && x.amount === BOSS.latchTell));
    const r = until(g, () => b.state === 'latched');
    assert.equal(r.ticks, BOSS.latchTell);
    assert.ok(S.column && S.column.type === 'column' && g.entities.includes(S.column));
    assert.equal(b.gain, 1); assert.equal(b.pose, 'latched');
  });

  t(`${view}: the column cannot be rolled or parried, and it grows while the supply is on`, () => {
    const { g, S, b, h } = fight(view);
    until(g, () => b.state === 'idle', {}, 60);
    b.gain = 1;
    until(g, () => b.state === 'latched', {}, 100);
    assert.equal(DAMAGE.boss_column.parry, false); assert.equal(DAMAGE.boss_column.roll, false);
    // Roll through the centre.
    put(g, b.x - 50, b.y);
    let r = until(g, () => h.hp < HERO.hp, (i) => ({ roll: i === 0, right: true }), 60);
    assert.ok(h.rolling || types(r.ev).includes('roll'), 'it was rolling');
    assert.ok(Math.abs(HERO.hp - h.hp - DAMAGE.boss_column.amount) < 1e-9);
    // Parry in the column.
    safe(g); for (let i = 0; i < 40; i++) { safe(g); g.step({}); }
    put(g, b.x - 10, b.y); safe(g);
    r = until(g, () => h.hp < HERO.hp, { parry: true }, 60);
    assert.equal(g.run.parries, 0);
    const r0 = S.column.r;
    for (let i = 0; i < 300; i++) { safe(g); put(g, 40, 250); }
    assert.ok(S.column.r > r0 + 8, 'current runaway: ' + r0 + ' to ' + S.column.r);
    assert.ok(S.column.r <= BOSS.columnMax);
  });

  t(`${view}: while it is latched a hit on the boss does nothing`, () => {
    const { g, b } = fight(view);
    until(g, () => b.state === 'idle', {}, 60);
    b.gain = 1;
    until(g, () => b.state === 'latched', {}, 100);
    const hp = b.hp;
    assert.equal(g.damage(b, 'hero_heavy3'), 1);
    assert.equal(b.hp, hp);
    assert.ok(g.events.some((x) => x.type === 'hit' && x.kind === 'immune'));
    for (let i = 0; i < 600; i++) { g.hero.ctrl.state.hp = HERO.hp; g.hero.ctrl.spawn(30, view === 'side' ? 256 : 250); g.step({}); }
    assert.equal(b.state, 'latched', 'it holds until the power is cycled');
  });

  t(`${view}: the switch is dead before the latch and for ${BOSS.switchArm} frames after it`, () => {
    const { g, S, b } = fight(view);
    until(g, () => b.state === 'idle', {}, 60);
    const sw = S.switches[0];
    assert.equal(sw.state, 'off'); assert.equal(g.damage(sw, 'hero_light1'), 0);
    b.gain = 1;
    until(g, () => b.state === 'latched', {}, 100);
    assert.equal(sw.state, 'arming'); assert.equal(g.damage(sw, 'hero_light1'), 0);
    assert.equal(until(g, () => sw.state === 'live', () => { safe(g); return {}; }).ticks, BOSS.switchArm);
    assert.equal(b.state, 'latched');
  });

  t(`${view}: a power cycle ends the latch: gain 0, taps open, 4 s stagger`, () => {
    const { g, S, b } = fight(view);
    until(g, () => b.state === 'idle', {}, 60);
    S.taps[1].c = 1;
    const ev = cycle(g, S, b);
    assert.ok(ev.some((x) => x.type === 'powercycle' && x.amount === 1));
    assert.equal(b.state, 'stagger'); assert.equal(b.gain, 0); assert.equal(b.cycles, 1); assert.equal(g.run.bossCycles, 1);
    assert.equal(S.column, null);
    assert.equal(S.taps[1].c, 0); assert.equal(S.switches[0].state, 'off');
    const r = until(g, () => b.state !== 'stagger', () => { safe(g); return {}; });
    assert.ok(Math.abs(r.ticks - BOSS.stagger) <= 8, 'stagger ' + r.ticks);    // plus the hit stop
    assert.equal(BOSS.stagger, 240);
    assert.ok(!g.entities.some((x) => x.type === 'column'));
  });

  t(`${view}: the hero can throw the switch with interact, or with a hit`, () => {
    let { g, S, b, h } = fight(view);
    until(g, () => b.state === 'idle', {}, 60);
    b.gain = 1;
    until(g, () => S.switches[0].state === 'live', () => { safe(g); return {}; }, 200);
    const sw = S.switches[0];
    put(g, sw.x, sw.y + (view === 'side' ? 0 : 6)); safe(g);
    g.step({ interact: true });
    assert.equal(b.state, 'stagger');
    ({ g, S, b, h } = fight(view));
    until(g, () => b.state === 'idle', {}, 60);
    b.gain = 1;
    until(g, () => S.switches[0].state === 'live', () => { safe(g); return {}; }, 200);
    const s2 = S.switches[0];
    put(g, s2.x + (view === 'side' ? 16 : 0), s2.y + (view === 'side' ? 0 : 20)); safe(g);
    const keys = view === 'side' ? { left: true } : { up: true };
    until(g, () => b.state === 'stagger', (i) => ({ attack: i % 2 === 0, ...keys }), 30);
    assert.equal(b.cycles, 1); void h;
  });

  t(`${view}: the kill needs three power cycles, one per phase`, () => {
    const { g, S, b } = fight(view);
    until(g, () => b.state === 'idle', {}, 60);
    const all = [];
    const hit = () => { safe(g); return g.damage(b, 'hero_heavy3'); };
    // Phase 1.
    toFloor(g, b); assert.equal(b.bossPhase, 1);
    all.push(...cycle(g, S, b));
    hit(); assert.equal(b.bossPhase, 2, 'the first hit after the cycle opens phase 2');
    all.push(...g.events.map((x) => ({ ...x })));
    toFloor(g, b);
    assert.ok(Math.abs(b.hp - BOSS.floors[1] * BOSS.hp) < 1e-6); assert.equal(b.bossPhase, 2);
    all.push(...cycle(g, S, b));
    hit(); assert.equal(b.bossPhase, 3);
    all.push(...g.events.map((x) => ({ ...x })));
    toFloor(g, b);
    assert.equal(b.hp, 1, 'phase 3 keeps 1 hit point before its cycle'); assert.equal(g.run.status, 'playing');
    for (let i = 0; i < 5; i++) assert.equal(hit(), 1);
    assert.equal(b.hp, 1);
    all.push(...cycle(g, S, b));
    assert.equal(b.cycles, 3);
    assert.equal(hit(), 2, 'the kill');
    all.push(...g.events.map((x) => ({ ...x })));
    assert.equal(b.state, 'death');
    assert.equal(g.run.status, 'won'); assert.equal(g.run.reward, 'tunnel'); assert.equal(g.run.killsBy.latchup, 1);
    assert.deepEqual(all.filter((x) => x.type === 'boss:phase').map((x) => x.amount), [2, 3]);
    assert.ok(all.some((x) => x.type === 'reward' && x.kind === 'tunnel'));
    assert.ok(all.some((x) => x.type === 'run:end' && x.kind === 'won'));
    assert.equal(all.filter((x) => x.type === 'drop' && x.kind === 'cell').length, 10, 'KGD cells');
    for (let i = 0; i < 100; i++) g.step({});
    assert.ok(!g.entities.includes(b));
    assert.ok(!g.entities.some((x) => x.kind === 'zone' || x.kind === 'projectile'));
  });

  t(`${view}: phase 2 adds the sweep and hot carrier adds; phase 3 adds the volley`, () => {
    const seen = (phase, ticks) => {
      const { g, S, b } = fight(view);
      until(g, () => b.state === 'idle', {}, 60);
      b.bossPhase = phase; b.d = 1; b.hp = BOSS.hp * (phase === 2 ? 0.6 : 0.3);
      const moves = new Set(); let adds = 0, maxAdds = 0;
      for (let i = 0; i < ticks; i++) {
        safe(g); if (b.gain > 0.5) b.gain = 0.1;
        for (const ev of g.step({})) { if (ev.type === 'telegraph' && ev.id === b.id) moves.add(ev.kind); if (ev.type === 'spawn' && ev.src === 'hot_carrier') adds++; }
        maxAdds = Math.max(maxAdds, g.entities.filter((x) => x.type === 'hot_carrier' && x.state !== 'death').length);
      }
      void S;
      return { moves, adds, maxAdds };
    };
    const p2 = seen(2, 2600), p3 = seen(3, 2600);
    assert.ok(p2.moves.has('rings') && p2.moves.has('sweep') && !p2.moves.has('volley'), [...p2.moves].join());
    assert.ok(p2.adds >= 2, 'adds ' + p2.adds); assert.ok(p2.maxAdds <= BOSS.maxAdds);
    assert.ok(p3.moves.has('rings') && p3.moves.has('sweep') && p3.moves.has('volley'), [...p3.moves].join());
    assert.equal(p3.adds, 0);
  });

  t(`${view}: the sweep cannot be parried; the volley can`, () => {
    assert.equal(DAMAGE.boss_sweep.parry, false); assert.equal(DAMAGE.boss_sweep.roll, true);
    assert.equal(DAMAGE.boss_volley.parry, true); assert.equal(DAMAGE.boss_ring.parry, true);
    const { g, b, h } = fight(view);
    until(g, () => b.state === 'idle', {}, 60);
    b.bossPhase = 3; b.d = 1; b.hp = 200;
    put(g, b.x - 70, b.y);
    let r;
    try { r = until(g, () => h.hp < HERO.hp || g.run.parries > 0, { parry: true }, 2500); } catch (e) { r = null; }
    assert.ok(r, 'something reached the hero');
    // Holding parry: the first press parries, then it blocks. A sweep goes through both.
    const { g: g2, b: b2, h: h2 } = fight(view);
    until(g2, () => b2.state === 'idle', {}, 60);
    b2.bossPhase = 2; b2.d = 1; b2.hp = 500;
    put(g2, b2.x - 60, b2.y);
    let swept = false;
    for (let i = 0; i < 4000 && !swept; i++) {
      const hp = h2.hp;
      const sweeping = g2.entities.some((x) => x.type === 'sweep' || (x.type === 'wave' && x.def === DAMAGE.boss_sweep));
      const ev = g2.step({ parry: sweeping && i % 30 < 28 });
      if (h2.hp < hp && [...ev].some((x) => x.type === 'hurt' && x.kind === '')) { if (sweeping && Math.abs(hp - h2.hp - DAMAGE.boss_sweep.amount * (1 + BOSS.surge * b2.gain)) < 2) swept = true; }
      h2.ctrl.state.hp = HERO.hp; if (b2.gain > 0.6) b2.gain = 0.1;
      if (Math.hypot(h2.cx - b2.x, h2.cy - b2.y) > 110 || Math.hypot(h2.cx - b2.x, h2.cy - b2.y) < 30) { h2.ctrl.spawn(b2.x - 60, view === 'side' ? 256 : b2.y); }
    }
    assert.ok(swept, 'the sweep hit through the guard, at full damage');
  });

  t(`${view}: more gain, more current: hits are up to 50 percent harder`, () => {
    const dmg = (gain) => {
      const { g, b, h } = fight(view);
      until(g, () => b.state === 'windup', {}, 300);
      put(g, b.x - 50, b.y);
      b.gain = gain;
      until(g, () => h.hp < HERO.hp, () => { b.gain = gain; return {}; }, 300);
      return HERO.hp - h.hp;
    };
    const row = view === 'side' ? DAMAGE.boss_wave : DAMAGE.boss_ring;       // round 6: the side wave has its own row
    assert.ok(Math.abs(dmg(0) - row.amount) < 0.2);
    assert.ok(Math.abs(dmg(0.8) - row.amount * 1.4) < 0.2);
  });
}

t('takeHit result codes are stable', () => { assert.equal(MISS, 0); assert.equal(HIT, 1); });

console.log(`game.boss: ${n} tests passed`);
