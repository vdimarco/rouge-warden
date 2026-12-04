// The boss: Latch-up. A parasitic PNPN thyristor between the wells (BIBLE.md section 10).
//
// What is real, and how the fight uses it:
// - The two parasitic transistors feed each other. The loop gain is the meter (boss.gain, 0 to 1).
//   In phases 2 and 3 the gain grows faster the higher it is: that is the regeneration.
// - At gain 1 the structure latches. The current column holds for as long as the supply is on.
//   Nothing the hero does to the boss ends it. Only a power cycle (the supply switch) does.
// - Well taps lower the base resistance. A plugged tap takes 0.25 off the gain.
// - More loop gain means more current: the boss attacks sooner and its hits are up to 50 percent harder.
// - Each phase needs one power cycle. So the kill needs three.
// Game license: the hit points, the rings, the sweep and the timing.

import { DAMAGE, reflectDamage } from './damage.js';
import { setBox, setCircle, setRing, setSeg } from './hit.js';

const DT = 1 / 60;

export const BOSS = Object.freeze({
  hp: 900, r: 18, w: 28, h: 56,
  armor: 0.5,                     // share of a hit that gets through while it is not staggered
  floors: Object.freeze([0.7, 0.35, 0]),   // phase ends: 100 to 70, 70 to 35, 35 to 0 percent
  gainP1: 0.00025,                // per tick: phase 1, trigger. Slow leak.
  gainP2: Object.freeze([0.0003, 0.0006]),   // per tick: base + k x gain (regeneration)
  gainP3: Object.freeze([0.0005, 0.001]),
  gainAtFloor: 0.004,             // per tick when the phase has no hit points left: it runs away
  gainRing: 0.06,                 // a ring that hits adds this, a parried ring takes it off
  tapHold: 120, tapDrop: 0.25, tapReach: 12,
  latchTell: 40, column: 30, columnMax: 70, columnGrow: 4 / 60, columnEvery: 20,
  stagger: 240,                   // 4 s after a power cycle, with full damage
  surge: 0.5,                     // a hit is this much harder at gain 1: more loop gain, more current
  cooldown: 90, cooldownGain: 45, recover: 30,
  ringTell: 30, rings: 3, ringGap: 60, ringSpeed: 150, ringThick: 4, waveSpeed: 130,
  ringDisc: 30,                   // a ring starts as a full disc at the vent; past this radius it is a band
  sweepTell: 30, sweepTicks: 100, sweepWidth: 5, sweepWave: 190,
  volleyTell: 18, shots: 3, shotGap: 10, shotSpeed: 170, latchedVolley: 90,
  addEvery: 600, maxAdds: 2, switchReach: 24,
  switchArm: 30,                  // ticks after the latch before the supply switch is live
});

const hpFloor = (e) => (e.d ? 0 : Math.max(1, BOSS.floors[e.bossPhase - 1] * e.hpMax));

// Put the boss, its four well taps and the supply switch in the room.
// where: { x, y, taps: [{x,y} x4], switches: [{x,y}] }. Missing parts are placed from the room size.
export function placeBoss(G, where = {}) {
  const W = G.room.widthPx, H = G.room.heightPx, T = G.room.tileSize;
  const cx = where.x ?? W / 2;
  let cy = where.y ?? H / 2;
  if (G.side) cy = G.floor(cx, where.y ?? H / 2);
  const e = G.spawn('boss', 'latchup', cx, G.side ? cy - BOSS.h / 2 : cy);
  const taps = where.taps || (G.side
    ? [0.14, 0.32, 0.68, 0.86].map((k) => ({ x: W * k, y: cy }))
    : [[0.2, 0.22], [0.8, 0.22], [0.2, 0.78], [0.8, 0.78]].map(([a, b]) => ({ x: W * a, y: H * b })));
  const sw = where.switches || (G.side
    ? [{ x: T + 12, y: cy - 14 }, { x: W - T - 12, y: cy - 14 }]
    : [{ x: cx, y: T + 14 }]);
  const S = { e, taps: [], switches: [], column: null, cx, cy: G.side ? cy : cy, reach: Math.hypot(W, H) / 2 };
  for (const t of taps) {
    const p = G.spawn('prop', 'tap', t.x, t.y);
    p.r = BOSS.tapReach; p.team = 2; G.setState(p, 'open');
    S.taps.push(p);
  }
  for (const s of sw) {
    const p = G.spawn('prop', 'switch', s.x, s.y);
    p.r = 9; p.team = 1; G.setState(p, 'off'); setCircle(p.hurt, p.x, p.y, p.r);
    S.switches.push(p);
  }
  G.boss = S;
  G.run.bossPhase = 1;
  return e;
}

function setGain(G, e, g) { e.gain = g < 0 ? 0 : g > 1 ? 1 : g; e.a = e.gain; G.run.bossGain = e.gain; }

function powerCycle(G, by) {
  const S = G.boss, e = S.e;
  if (e.state !== 'latched') return;
  if (S.column) { S.column.alive = false; S.column = null; }
  for (const t of S.taps) { t.c = 0; t.life = 0; t.tell = 0; G.setState(t, 'open'); }
  for (const s of S.switches) { s.hurt.on = false; G.setState(s, 'off'); }
  setGain(G, e, 0);
  e.cycles++; e.d = 1; G.run.bossCycles = e.cycles;
  G.setState(e, 'stagger'); e.stagT = BOSS.stagger;
  G.emit('powercycle', e.x, e.y, by, e, e.cycles);
  G.stopBoth(e, null, 'heavy'); G.shake('kill');
}

function latch(G, e) {
  const S = G.boss;
  setGain(G, e, 1);
  G.setState(e, 'latched');
  const c = G.spawn('zone', 'column', S.cx, S.cy);
  c.owner = e; c.r = BOSS.column; c.serial = G.nextSerial(); G.setState(c, 'on');
  S.column = c;
  for (const s of S.switches) G.setState(s, 'arming');
  G.emit('latch', e.x, e.y, e);
  G.shake('heavy');
}

const surge = (e, def) => def.amount * (1 + BOSS.surge * (e.state === 'latched' ? 0 : e.gain));

function volleyShot(G, e) {
  const hero = G.hero, a = Math.atan2(hero.cy - e.y, hero.cx - e.x) + (G.rng.float() - 0.5) * 0.16;
  const p = G.shoot(e, 'carrier_shot', DAMAGE.boss_volley, e.x, e.y, Math.cos(a) * BOSS.shotSpeed, Math.sin(a) * BOSS.shotSpeed, 0, 200, 4);
  p.amount = surge(e, DAMAGE.boss_volley);
}
function ring(G, e) {
  const S = G.boss;
  if (G.side) {
    for (let d = -1; d <= 1; d += 2) {
      const w = G.spawn('zone', 'wave', S.cx + d * 14, S.cy - 8);
      w.owner = e; w.facing = d; w.vx = d * BOSS.waveSpeed; w.w = 10; w.h = 16; w.def = DAMAGE.boss_wave; w.amount = surge(e, w.def); w.serial = G.nextSerial();
      w.c = Math.round(e.t / BOSS.ringGap);
      G.setState(w, 'on');
    }
  } else {
    const r = G.spawn('zone', 'ring', S.cx, S.cy);
    r.owner = e; r.r = BOSS.r; r.def = DAMAGE.boss_ring; r.amount = surge(e, r.def); r.serial = G.nextSerial();
    r.c = Math.round(e.t / BOSS.ringGap);       // which ring of the string: 0, 1 or 2
    G.setState(r, 'on');
  }
  G.emit('shot', e.x, e.y, e, null, 0, 'ring');
}
function sweep(G, e) {
  const S = G.boss;
  if (G.side) {
    for (let d = -1; d <= 1; d += 2) {
      const w = G.spawn('zone', 'wave', S.cx + d * 14, S.cy - 13);
      w.owner = e; w.facing = d; w.vx = d * BOSS.sweepWave; w.w = 12; w.h = 26; w.def = DAMAGE.boss_sweep; w.amount = surge(e, w.def); w.serial = G.nextSerial();
      G.setState(w, 'on');
    }
  } else {
    const z = G.spawn('zone', 'sweep', S.cx, S.cy);
    // The start angle and the turn were set when the wind-up began (pickSweep), so the tell can show them.
    z.owner = e; z.a = e.tx; z.b = e.ty;
    z.r = BOSS.sweepWidth; z.def = DAMAGE.boss_sweep; z.amount = surge(e, z.def); z.serial = G.nextSerial();
    z.x2 = z.x + Math.cos(z.a) * S.reach; z.y2 = z.y + Math.sin(z.a) * S.reach;
    G.setState(z, 'on');
  }
  G.emit('shot', e.x, e.y, e, null, 0, 'sweep');
}

// The sweep starts on the far side from the hero, so there is time to read it.
function pickSweep(G, e) {
  const S = G.boss;
  e.tx = Math.atan2(G.hero.cy - S.cy, G.hero.cx - S.cx) + Math.PI; e.ty = G.rng.chance(0.5) ? 1 : -1;
}
const tellOf = (move) => (move === 'latch' ? BOSS.latchTell : move === 'rings' ? BOSS.ringTell : move === 'sweep' ? BOSS.sweepTell : BOSS.volleyTell);

// One tick of the attack state. e.t counts from 0 on the tick the tell ends. Returns true when the move is over.
function attackStep(G, e) {
  if (e.move === 'rings') {
    if (e.t % BOSS.ringGap === 0 && e.t / BOSS.ringGap < BOSS.rings) ring(G, e);
    return e.t >= BOSS.ringGap * (BOSS.rings - 1);
  }
  if (e.move === 'sweep') {
    if (e.t === 0) sweep(G, e);
    return e.t >= (G.side ? 30 : BOSS.sweepTicks);
  }
  if (e.t % BOSS.shotGap === 0 && e.t / BOSS.shotGap < BOSS.shots) volleyShot(G, e);
  return e.t >= BOSS.shotGap * (BOSS.shots - 1);
}

const boss = {
  moves: false, first: 'idle', afterStagger: 'idle', deathT: 90,
  init(G, e) {
    e.r = BOSS.r; e.w = BOSS.w; e.h = BOSS.h; e.hp = BOSS.hp; e.hpMax = BOSS.hp; e.team = 1;
    e.bossPhase = 1; e.cycles = 0; e.d = 0; e.life = 60; e.c = 0;
    setGain(G, e, 0);
    G.setState(e, 'spawn');
  },
  sync(G, e) {
    if (G.side) setBox(e.hurt, e.x - BOSS.w / 2, e.y - BOSS.h / 2, BOSS.w, BOSS.h); else setCircle(e.hurt, e.x, e.y, BOSS.r);
  },
  canStagger() { return false; },
  // Latched: the current holds, a hit does nothing. Staggered: full damage. Else the slabs take half.
  // A phase cannot lose its last hit points before its power cycle.
  armor(G, e, amount) {
    if (e.state === 'latched') return 0;
    const a = e.state === 'stagger' ? amount : amount * BOSS.armor;
    return Math.max(0, Math.min(a, e.hp - hpFloor(e)));
  },
  onHurt(G, e) {
    while (e.bossPhase < 3 && e.d && e.hp <= BOSS.floors[e.bossPhase - 1] * e.hpMax) {
      e.bossPhase++; e.d = 0; G.run.bossPhase = e.bossPhase;
      G.emit('boss:phase', e.x, e.y, e, null, e.bossPhase);
    }
  },
  onDeath(G, e) {
    const S = G.boss;
    for (let i = 1; i < G.entities.length; i++) {
      const o = G.entities[i];
      if (o.kind === 'zone' || o.kind === 'projectile') o.alive = false;
      else if (o.kind === 'enemy' && o.owner === e && o.state !== 'death') G.damage(o, 1e6, DAMAGE.reflect, e.x, e.y, null);
    }
    S.column = null;
    G.run.reward = 'tunnel';
    G.emit('reward', e.x, e.y, e, null, 0, 'tunnel');
    G.endRun('won');
  },
  update(G, e) {
    const S = G.boss, hero = G.hero, P = e.bossPhase;
    if (e.state !== 'latched') {
      // Loop gain. It leaks up in phase 1 and feeds itself in phases 2 and 3.
      const atFloor = !e.d && e.hp <= hpFloor(e) + 1e-6;
      const g = e.gain;
      let rate = atFloor ? BOSS.gainAtFloor : P === 1 ? BOSS.gainP1 : P === 2 ? BOSS.gainP2[0] + BOSS.gainP2[1] * g : BOSS.gainP3[0] + BOSS.gainP3[1] * g;
      if (!hero.alive) rate = 0;
      setGain(G, e, g + rate);
      // Well taps. Stand on one for 2 s. A hit breaks the hold.
      for (let i = 0; i < S.taps.length; i++) {
        const t = S.taps[i];
        if (t.c) continue;
        const on = hero.alive && hero.act !== 'hurt' && hero.act !== 'stun' && Math.abs(hero.x - t.x) < BOSS.tapReach
          && (G.side ? hero.ground && Math.abs(hero.y - t.y) < 6 : Math.abs(hero.y - t.y) < BOSS.tapReach);
        t.life = on ? t.life + 1 : 0; t.tell = t.life / BOSS.tapHold;   // life: ticks held (the entity clock t runs on its own)
        if (t.life >= BOSS.tapHold) {
          t.c = 1; t.tell = 1; G.setState(t, 'plugged');
          setGain(G, e, e.gain - BOSS.tapDrop);
          G.emit('tap', t.x, t.y, hero, t, e.gain);
        }
      }
      if (e.gain >= 1 && e.state !== 'windup') { e.move = 'latch'; G.setState(e, 'windup'); G.emit('telegraph', e.x, e.y, e, null, BOSS.latchTell, 'latch'); return; }
      // Hot carrier adds in phase 2. They break tap holds.
      if (P === 2 && ++e.c >= BOSS.addEvery) {
        e.c = 0;
        let adds = 0;
        for (let i = 1; i < G.entities.length; i++) if (G.entities[i].owner === e && G.entities[i].kind === 'enemy' && G.entities[i].state !== 'death') adds++;
        if (adds < BOSS.maxAdds) {
          const a = G.rng.range(0, Math.PI * 2);
          const add = G.spawnEnemy('hot_carrier', e.x + Math.cos(a) * 40, e.y - (G.side ? 30 : -Math.sin(a) * 40));
          add.owner = e;
        }
      }
    }

    if (e.state === 'idle') {
      // The boss waits for the attack token like any enemy. The latch does not: the physics forces it.
      if (--e.life <= 0 && hero.alive && G.askWindup(e)) {
        const k = G.rng.float();
        e.move = P === 1 ? 'rings' : P === 2 ? (k < 0.5 ? 'rings' : 'sweep') : (k < 0.35 ? 'rings' : k < 0.65 ? 'sweep' : 'volley');
        if (e.move === 'sweep') pickSweep(G, e);
        G.setState(e, 'windup');
        G.emit('telegraph', e.x, e.y, e, null, tellOf(e.move), e.move);
      }
    } else if (e.state === 'windup') {
      const n = tellOf(e.move);
      e.tell = (e.t + 1) / n;
      if (e.t + 1 >= n) {
        if (e.move === 'latch') latch(G, e);
        else {
          // The first ring, the sweep or the first shot starts on the tick the tell ends.
          G.setState(e, 'attack'); G.emit('attack', e.x, e.y, e, null, 0, e.move);
          attackStep(G, e); e.t = 1; e.poseT = 1;
        }
      }
    } else if (e.state === 'attack') {
      if (attackStep(G, e)) G.setState(e, 'recover');
    } else if (e.state === 'recover') {
      if (e.t >= BOSS.recover) { e.life = Math.round(BOSS.cooldown - BOSS.cooldownGain * e.gain); e.move = ''; G.setState(e, 'idle'); }
    } else if (e.state === 'latched') {
      e.move = 'column';
      if (e.t + 1 === BOSS.switchArm) for (const s of S.switches) { s.hurt.on = true; G.setState(s, 'live'); }
      if (e.t > 0 && e.t % BOSS.latchedVolley === 0 && hero.alive) volleyShot(G, e);
      if (e.t >= BOSS.switchArm && G.input.pressed.interact && hero.alive) {
        for (const s of S.switches) if (Math.hypot(hero.cx - s.x, hero.cy - s.y) < BOSS.switchReach) { powerCycle(G, hero); return; }
      }
    }
  },
  // The danger shape of the move that is coming. Plan: on the floor round the vent. Side: where the waves start.
  tell(G, e, tells) {
    const S = G.boss;
    let left = 0, total = 0, move = e.move;
    if (e.state === 'windup') { total = tellOf(move); left = e.t; }
    else if (e.state === 'attack' && move === 'rings' && e.t <= BOSS.ringGap * (BOSS.rings - 1)) {
      // The next ring starts on the update that finds e.t at a whole ringGap. Count down to it.
      total = BOSS.ringGap; left = (e.t - 1) % BOSS.ringGap;
    } else return;
    const r = tells.add(e, move);
    if (move === 'rings') {
      if (G.side) tells.box(r, S.cx - 19, S.cy - 16, 38, 16); else tells.disc(r, S.cx, S.cy, BOSS.ringDisc);
    } else if (move === 'sweep') {
      if (G.side) tells.box(r, S.cx - 20, S.cy - 26, 40, 26);
      else { tells.line(r, S.cx, S.cy, S.cx + Math.cos(e.tx) * S.reach, S.cy + Math.sin(e.tx) * S.reach, BOSS.sweepWidth); r.turn = e.ty; r.locked = true; }
    } else if (move === 'volley') {
      const dx = G.hero.cx - e.x, dy = G.hero.cy - e.y, l = Math.hypot(dx, dy) || 1;
      tells.ray(r, e.x, e.y, dx / l, dy / l, BOSS.shotSpeed * 200 * DT, 4);
    } else if (G.side) tells.box(r, S.cx - BOSS.column, S.cy - 400, BOSS.column * 2, 400);
    else tells.disc(r, S.cx, S.cy, BOSS.column);
    tells.windup(r, left, total);
  },
};

// The latched current column. It cannot be parried or rolled. It grows while the supply is on (runaway).
const column = {
  update(G, c) {
    c.r = Math.min(BOSS.columnMax, BOSS.column + c.t * BOSS.columnGrow);
    if (c.t % BOSS.columnEvery === 0) c.serial = G.nextSerial();
    const hb = G.hits.add(c, 1, DAMAGE.boss_column, DAMAGE.boss_column.amount, c.serial);
    if (G.side) setBox(hb, c.x - c.r, c.y - 400, c.r * 2, 400); else setCircle(hb, c.x, c.y, c.r);
  },
  sync() {},
  tell(G, c, tells) {
    const r = tells.add(c, 'column');
    if (G.side) tells.box(r, c.x - c.r, c.y - 400, c.r * 2, 400); else tells.disc(r, c.x, c.y, c.r);
    tells.live(r);
  },
};
// Plan view: a current ring that grows from the boss.
const ringZ = {
  update(G, z) {
    z.r += BOSS.ringSpeed * DT; z.r0 = z.r > BOSS.ringDisc ? z.r - BOSS.ringThick : 0;
    if (z.r0 > G.boss.reach) { z.alive = false; return; }
    setRing(G.hits.add(z, 1, z.def, z.amount, z.serial), z.x, z.y, z.r, z.r0);
  },
  sync() {},
  onHitHero(G, z) { const e = z.owner; if (e && e.state !== 'latched' && e.state !== 'death') setGain(G, e, e.gain + BOSS.gainRing); },
  onParried(G, z) { z.alive = false; parriedRing(G, z); },
  // Every tick: the band's outer radius r, inner radius r0 and width w.
  tell(G, z, tells) { tells.live(tells.ring(tells.add(z, 'ring'), z.x, z.y, z.r, z.r0)); },
};
// Side view: the ring and the sweep are waves that run along the floor.
const wave = {
  update(G, z) {
    z.x += z.vx * DT;
    const T = G.room.tileSize;
    if (G.world.solidAt(Math.floor(z.x / T), Math.floor((z.y - 2) / T))) { z.alive = false; return; }
    setBox(G.hits.add(z, 1, z.def, z.amount, z.serial), z.x - z.w / 2, z.y + 8 - z.h, z.w, z.h);
  },
  sync() {},
  onHitHero(G, z) { if (z.def === DAMAGE.boss_wave) ringZ.onHitHero(G, z); },
  onParried(G, z) { z.alive = false; parriedRing(G, z); },
  tell(G, z, tells) { tells.live(tells.box(tells.add(z, 'wave'), z.x - z.w / 2, z.y + 8 - z.h, z.w, z.h)); },
};
function parriedRing(G, z) {
  const e = z.owner;
  G.emit('reflect', z.x, z.y, G.hero, z, reflectDamage(z.amount, G.run.stats), z.type);
  if (!e || e.state === 'death') return;
  if (e.state !== 'latched') setGain(G, e, e.gain - BOSS.gainRing);
  G.damage(e, reflectDamage(z.amount, G.run.stats), DAMAGE.reflect, G.hero.cx, G.hero.cy, G.hero);
}
// Plan view: the well sweep. A beam that turns once round the boss. Roll through it.
const sweepZ = {
  update(G, z) {
    z.a += z.b * (Math.PI * 2 / BOSS.sweepTicks);
    z.x2 = z.x + Math.cos(z.a) * G.boss.reach; z.y2 = z.y + Math.sin(z.a) * G.boss.reach;
    if (z.t >= BOSS.sweepTicks) { z.alive = false; return; }
    if (z.t % 30 === 0) z.serial = G.nextSerial();
    setSeg(G.hits.add(z, 1, z.def, z.amount, z.serial), z.x, z.y, z.x2, z.y2, z.r);
  },
  sync() {},
  tell(G, z, tells) { const r = tells.live(tells.line(tells.add(z, 'sweep'), z.x, z.y, z.x2, z.y2, z.r)); r.turn = z.b; r.locked = true; },
};
const tap = { update() {}, sync() {} };
// The supply switch. A hit on it while the boss is latched cycles the power.
const switchP = {
  update() {},
  sync(G, s) { setCircle(s.hurt, s.x, s.y, s.r); },
  canStagger() { return false; },
  armor(G, s) { powerCycle(G, G.hero); return 0; },
};

export const BOSS_TYPES = { latchup: boss, column, ring: ringZ, wave, sweep: sweepZ, tap, switch: switchP };
