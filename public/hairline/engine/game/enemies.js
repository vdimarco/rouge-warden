// The four enemies. Each has the states spawn, patrol, aggro, windup, attack, recover, stagger, death.
// The pose name is the state name. `tell` runs 0 to 1 in a wind-up, for the flash.
// All four are circles and move the same way in side and plan coordinates. Physics notes: BIBLE.md section 9.
// A wind-up starts only with the attack token (G.askWindup, index.js). An enemy without it waits and asks again.
// tell(G, e, tells) gives the danger shape of the tick (tells.js).

import { DAMAGE, reflectDamage } from './damage.js';
import { MOVE, moveCircle, setBox, setCircle, lineOfSight } from './hit.js';

const DT = 1 / 60;

export const ENEMIES = Object.freeze({
  // Contamination particle. Brownian drift, sticks to walls, charges on sight, lodges on the hero.
  killer_particle: Object.freeze({
    r: 7, hp: 45, sight: 150, lose: 260, kick: 14, approach: 48, dashRange: 95,
    windup: 24, lockAt: 18, dash: 250, dashTicks: 22, recover: 36, defectAfter: 300,
  }),
  // Electromigration void. It does not move. It grows for 6 s, then opens a pit for 3 s and spits beads.
  via_void: Object.freeze({
    r: 14, hp: 70, near: 140, far: 190, grow: 360, heat: 2, windup: 30, pit: 180, pitHalf: 20,
    beads: 5, beadEvery: 12, hurtShrink: 0.15,
  }),
  // Soft error. It marks the floor for 36 frames, then strikes. Three strikes, then a rest.
  seu_strike: Object.freeze({
    r: 8, hp: 60, sight: 200, lose: 300, speed: 40, sink: 60, keepMin: 80, keepMax: 130, think: 50,
    windup: 36, ring: 26, active: 4, gap: 10, strikes: 3, recover: 80, lead: 0.25, stun: 20, hover: 24,
  }),
  // Hot carrier. It bounces between walls, locks on after 2 bounces, then darts.
  hot_carrier: Object.freeze({
    r: 6, hp: 40, sight: 170, lose: 320, speed: 140, bounces: 2, patience: 150,
    windup: 18, lockAt: 12, dart: 300, dartTicks: 45, recover: 40,
  }),
});

// Round 11 (user: "do all", the simple foes of a first cave): the first room's foes are simple kinds of two types.
// They never wind up and never take the attack token. They hurt by touch (DAMAGE.stray_touch) and die in a few hits.
//   killer_particle, simple: a stray particle. It bobs in a loop by its home and drifts at the hero it sees.
//   hot_carrier, simple: a cold carrier. It sits on the floor and hops at the hero (side view; in the plan view it
//   bobs as the particle does).
export const STRAY = Object.freeze({
  killer_particle: Object.freeze({ r: 6, hp: 20, sight: 140, lose: 240, drift: 42, bobX: 22, bobY: 9, back: 40, backSpeed: 70 }),
  hot_carrier: Object.freeze({ r: 6, hp: 24, sight: 160, lose: 260, rest: 50, hopX: 85, hopY: 230, grav: 900, back: 30 }),
});
// Touch: a fresh blow every 40 ticks, so a hero who stays in contact is hurt again after the i-frames.
function touch(G, e) {
  if (e.t % 40 === 0 || !e.serial) e.serial = G.nextSerial();
  setCircle(G.hits.add(e, 1, DAMAGE.stray_touch, DAMAGE.stray_touch.amount, e.serial), e.x, e.y, e.r + 1);
}
function strayFlier(G, e) {
  const S = STRAY.killer_particle, hero = G.hero;
  e.a += 1;
  if (e.state === 'patrol') {
    toward(G, e, e.hx + Math.sin(e.a * 0.03) * S.bobX, e.hy + Math.sin(e.a * 0.09) * S.bobY, 40);
    if (G.seesHero(e, S.sight)) { G.setState(e, 'aggro'); G.emit('aggro', e.x, e.y, e); }
  } else if (e.state === 'aggro') {
    if (!hero.alive || G.heroDist(e) > S.lose) { e.hx = e.x; e.hy = e.y; G.setState(e, 'patrol'); return; }
    toward(G, e, hero.cx, hero.cy + Math.sin(e.a * 0.09) * 14, S.drift);
  } else if (e.state === 'recover') {
    const dx = e.x - hero.cx, dy = e.y - hero.cy, l = Math.hypot(dx, dy) || 1;
    toward(G, e, e.x + (dx / l) * 20, e.y + (dy / l) * 20 - 6, S.backSpeed);
    if (e.t + 1 >= S.back) G.setState(e, 'aggro');
  }
  if (e.state !== 'recover') touch(G, e);
}
function strayHopper(G, e) {
  const S = STRAY.hot_carrier, hero = G.hero;
  if (!G.side) { strayFlier(G, e); return; }
  e.vy += S.grav * DT;
  const wall = moveCircle(G.world, e, e.vx * DT, e.vy * DT);
  const ground = wall && MOVE.ny < -0.5;
  if (wall && MOVE.ny > 0.5 && e.vy < 0) e.vy = 0;                     // a head bump
  if (wall && Math.abs(MOVE.nx) > 0.5) e.vx = -e.vx * 0.3;
  if (ground && e.vy > 0) { e.vy = 0; e.vx *= 0.5; e.c = 0; }
  if (e.vx) e.facing = e.vx > 0 ? 1 : -1;
  if (e.state === 'patrol') {
    if (G.seesHero(e, S.sight)) { G.setState(e, 'aggro'); G.emit('aggro', e.x, e.y, e); }
  } else if (e.state === 'aggro') {
    if (!hero.alive || G.heroDist(e) > S.lose) { G.setState(e, 'patrol'); return; }
    if (ground && e.t >= S.rest) {
      const dir = hero.cx >= e.x ? 1 : -1;
      e.vx = dir * S.hopX; e.vy = -S.hopY; e.c = 1; e.facing = dir; e.t = -1;
    }
  } else if (e.state === 'recover') {
    if (e.t + 1 >= S.back) G.setState(e, 'aggro');
  }
  if (e.state !== 'recover') touch(G, e);
}

function aimAtHero(G, e) {
  const dx = G.hero.cx - e.x, dy = G.hero.cy - e.y, l = Math.hypot(dx, dy) || 1;
  e.tx = dx / l; e.ty = dy / l;
  if (dx) e.facing = dx > 0 ? 1 : -1;
}
function toward(G, e, x, y, speed) {
  const dx = x - e.x, dy = y - e.y, l = Math.hypot(dx, dy);
  if (l < 0.5) return false;
  const k = Math.min(speed * DT, l) / l;
  if (dx) e.facing = dx > 0 ? 1 : -1;
  return moveCircle(G.world, e, dx * k, dy * k);
}
function base(G, e, K) { e.r = K.r; e.hp = K.hp; e.hpMax = K.hp; e.team = 1; G.setState(e, 'spawn'); }

// ---- killer particle ----
const particle = {
  init(G, e) { base(G, e, ENEMIES.killer_particle); e.c = 0; },
  update(G, e) {
    if (e.simple) { strayFlier(G, e); return; }
    const K = ENEMIES.killer_particle, hero = G.hero;
    if (e.state === 'patrol') {
      if (e.c === 0) {
        e.vx = (e.vx + (G.rng.float() - 0.5) * K.kick + (e.hx - e.x) * 0.02) * 0.94;
        e.vy = (e.vy + (G.rng.float() - 0.5) * K.kick + (e.hy - e.y) * 0.02) * 0.94;
        if (moveCircle(G.world, e, e.vx * DT, e.vy * DT)) {
          e.c = 1; e.d = 0; e.vx = 0; e.vy = 0; e.pose = 'stuck';
          G.emit('stick', e.x, e.y, e);
        }
      } else if (++e.d === K.defectAfter) G.emit('defect', e.x, e.y, e);
      if (G.seesHero(e, K.sight)) { e.c = 0; G.setState(e, 'aggro'); G.emit('aggro', e.x, e.y, e); }
    } else if (e.state === 'aggro') {
      const d = G.heroDist(e);
      if (!hero.alive || d > K.lose) { e.hx = e.x; e.hy = e.y; G.setState(e, 'patrol'); return; }
      if (d > K.dashRange || !lineOfSight(G.world, e.x, e.y, hero.cx, hero.cy)) toward(G, e, hero.cx, hero.cy, K.approach);
      else if (e.t >= 12 && G.askWindup(e)) { aimAtHero(G, e); G.setState(e, 'windup'); G.emit('telegraph', e.x, e.y, e, null, K.windup, e.type); }
    } else if (e.state === 'windup') {
      e.tell = (e.t + 1) / K.windup;
      if (e.t === K.lockAt) aimAtHero(G, e);
      if (e.t + 1 >= K.windup) { e.serial = G.nextSerial(); e.vx = e.tx * K.dash; e.vy = e.ty * K.dash; G.setState(e, 'attack'); G.emit('attack', e.x, e.y, e, null, 0, e.type); }
    } else if (e.state === 'attack') {
      const wall = moveCircle(G.world, e, e.vx * DT, e.vy * DT);
      setCircle(G.hits.add(e, 1, DAMAGE.particle_dash, DAMAGE.particle_dash.amount, e.serial), e.x, e.y, e.r + 1);
      if (wall || e.t + 1 >= K.dashTicks) { e.vx = 0; e.vy = 0; G.setState(e, 'recover'); }
    } else if (e.state === 'recover') {
      if (e.t + 1 >= K.recover) G.setState(e, 'aggro');
    }
  },
  onHitHero(G, e) { if (!e.simple) G.hero.lodge(); e.vx = 0; e.vy = 0; G.setState(e, 'recover'); },
  onParried(G, e) { G.damage(e, reflectDamage(DAMAGE.particle_dash.amount, G.run.stats), DAMAGE.reflect, G.hero.cx, G.hero.cy, G.hero); },
  tell(G, e, tells) { if (e.state === 'windup') dashTell(G, e, tells, ENEMIES.killer_particle, 'dash', ENEMIES.killer_particle.dash * ENEMIES.killer_particle.dashTicks * DT); },
};
// The line of a dash. Until the lock frame it follows the hero, as the dash will.
function dashTell(G, e, tells, K, move, len) {
  let ux = e.tx, uy = e.ty;
  const locked = e.t > K.lockAt;
  if (!locked) {
    const dx = G.hero.cx - e.x, dy = G.hero.cy - e.y, l = Math.hypot(dx, dy) || 1;
    ux = dx / l; uy = dy / l;
  }
  const r = tells.windup(tells.ray(tells.add(e, move), e.x, e.y, ux, uy, len, e.r + 1), e.t, K.windup);
  r.locked = locked;
}

// ---- hot carrier ----
function launch(G, e, speed) {
  const a = G.rng.range(0, Math.PI * 2);
  // Keep away from the pure axes, so it does not bounce on one line for ever.
  const b = a + (Math.abs(Math.sin(a * 2)) < 0.35 ? 0.5 : 0);
  e.vx = Math.cos(b) * speed; e.vy = Math.sin(b) * speed;
}
const carrier = {
  init(G, e) { base(G, e, ENEMIES.hot_carrier); e.b = 0; launch(G, e, ENEMIES.hot_carrier.speed); },
  update(G, e) {
    if (e.simple) { strayHopper(G, e); return; }
    const K = ENEMIES.hot_carrier, hero = G.hero;
    if (e.state === 'patrol' || e.state === 'aggro') {
      if (moveCircle(G.world, e, e.vx * DT, e.vy * DT)) {
        const vn = e.vx * MOVE.nx + e.vy * MOVE.ny;
        if (vn < 0) { e.vx -= 2 * vn * MOVE.nx; e.vy -= 2 * vn * MOVE.ny; } else if (MOVE.nx === 0 && MOVE.ny === 0) { e.vx = -e.vx; e.vy = -e.vy; }
        e.b++;
        G.emit('scar', e.x - MOVE.nx * e.r, e.y - MOVE.ny * e.r, e);
      }
      e.facing = e.vx >= 0 ? 1 : -1;
      if (e.state === 'patrol') {
        if (G.seesHero(e, K.sight)) { e.b = 0; G.setState(e, 'aggro'); G.emit('aggro', e.x, e.y, e); }
      } else {
        const d = G.heroDist(e);
        if (!hero.alive || d > K.lose) { G.setState(e, 'patrol'); return; }
        if ((e.b >= K.bounces || e.t > K.patience) && d < 230 && lineOfSight(G.world, e.x, e.y, hero.cx, hero.cy) && G.askWindup(e)) {
          aimAtHero(G, e); G.setState(e, 'windup'); G.emit('telegraph', e.x, e.y, e, null, K.windup, e.type);
        }
      }
    } else if (e.state === 'windup') {
      e.tell = (e.t + 1) / K.windup;
      if (e.t === K.lockAt) aimAtHero(G, e);
      if (e.t + 1 >= K.windup) { e.serial = G.nextSerial(); e.vx = e.tx * K.dart; e.vy = e.ty * K.dart; G.setState(e, 'attack'); G.emit('attack', e.x, e.y, e, null, 0, e.type); }
    } else if (e.state === 'attack') {
      const wall = moveCircle(G.world, e, e.vx * DT, e.vy * DT);
      setCircle(G.hits.add(e, 1, DAMAGE.carrier_dart, DAMAGE.carrier_dart.amount, e.serial), e.x, e.y, e.r + 1);
      if (wall) G.emit('scar', e.x - MOVE.nx * e.r, e.y - MOVE.ny * e.r, e);
      if (wall || e.t + 1 >= K.dartTicks) { e.vx = 0; e.vy = 0; G.setState(e, 'recover'); }
    } else if (e.state === 'recover') {
      if (e.t + 1 >= K.recover) { e.b = 0; launch(G, e, K.speed); G.setState(e, 'aggro'); }
    }
  },
  afterStagger: 'recover',
  onHitHero(G, e) { if (!e.simple || !G.side) e.vx = 0; if (!e.simple) e.vy = 0; G.setState(e, 'recover'); },
  // The mirror sends back 70 percent of the hit.
  onParried(G, e) {
    G.emit('reflect', e.x, e.y, G.hero, e, reflectDamage(DAMAGE.carrier_dart.amount, G.run.stats), e.type);
    G.damage(e, reflectDamage(DAMAGE.carrier_dart.amount, G.run.stats), DAMAGE.reflect, G.hero.cx, G.hero.cy, G.hero);
  },
  tell(G, e, tells) { if (e.state === 'windup') dashTell(G, e, tells, ENEMIES.hot_carrier, 'dart', ENEMIES.hot_carrier.dart * ENEMIES.hot_carrier.dartTicks * DT); },
};

// ---- single-event upset ----
const seu = {
  init(G, e) { base(G, e, ENEMIES.seu_strike); e.a = G.rng.range(0, Math.PI * 2); e.b = 0; },
  update(G, e) {
    const K = ENEMIES.seu_strike, hero = G.hero;
    if (e.state === 'patrol') {
      e.a += 0.02;
      toward(G, e, e.hx + Math.cos(e.a) * 14, e.hy + Math.sin(e.a) * 14, 20);
      if (G.seesHero(e, K.sight)) { e.b = 0; G.setState(e, 'aggro'); G.emit('aggro', e.x, e.y, e); }
    } else if (e.state === 'aggro') {
      const d = G.heroDist(e);
      if (!hero.alive || d > K.lose) { e.hx = e.x; e.hy = e.y; G.setState(e, 'patrol'); return; }
      const dx = (hero.cx - e.x) / (d || 1), dy = (hero.cy - e.y) / (d || 1);
      const dir = d < K.keepMin ? -1 : d > K.keepMax ? 1 : 0;
      if (G.side) {
        // Side view: it hovers one reach above the floor and keeps its range along x.
        const fy = G.floor(e.x, e.y) - K.hover;
        toward(G, e, e.x + Math.sign(dx) * dir * 40, fy, K.sink);
      } else if (dir) toward(G, e, e.x + dx * dir * 40, e.y + dy * dir * 40, K.speed);
      if (e.t + 1 >= K.think && G.askWindup(e)) { G.setState(e, 'windup'); mark(G, e); }
    } else if (e.state === 'windup') {
      e.tell = (e.t + 1) / K.windup;
      if (e.t + 1 >= K.windup) { G.setState(e, 'attack'); G.emit('attack', e.x, e.y, e, null, 0, e.type); }
    } else if (e.state === 'attack') {
      if (e.t + 1 >= K.gap) {
        if (++e.b < K.strikes && hero.alive) { G.setState(e, 'windup'); mark(G, e); }
        else { e.b = 0; G.setState(e, 'recover'); }
      }
    } else if (e.state === 'recover') {
      if (G.side) toward(G, e, e.x, G.floor(e.x, e.y) - K.hover, K.sink);     // it sinks to the hero's reach while it rests
      if (e.t + 1 >= K.recover) G.setState(e, 'aggro');
    }
  },
  // The token stays with it between the strikes of one string.
  holdsToken(e) { return e.state === 'attack'; },
};
function mark(G, e) {
  const K = ENEMIES.seu_strike, hero = G.hero, lead = e.b === 0 ? 0 : K.lead;
  let x = hero.cx + hero.vx * lead, y = hero.cy + (G.side ? 0 : hero.vy * lead);
  x = Math.max(K.ring, Math.min(G.room.widthPx - K.ring, x));
  if (G.side) y = G.floor(x, hero.cy);
  const m = G.spawn('zone', 'seu_mark', x, y);
  m.owner = e; m.team = 1; m.r = 0; m.serial = G.nextSerial();
  G.setState(m, 'windup');
  G.emit('telegraph', x, y, e, m, K.windup, 'seu_mark');
}
// The mark on the floor. It grows for 36 frames. Then the strike is on for 4 frames.
const seuMark = {
  first: 'windup',
  update(G, m) {
    const K = ENEMIES.seu_strike, o = m.owner;
    if (m.state === 'windup') {
      if (!o || !o.alive || o.state === 'stagger' || o.state === 'death') { m.alive = false; G.emit('fizzle', m.x, m.y, m); return; }
      m.tell = (m.t + 1) / K.windup; m.r = K.ring * m.tell;
      if (m.t + 1 >= K.windup) { m.r = K.ring; G.setState(m, 'attack'); G.emit('strike', m.x, m.y, o, m, K.ring, G.view); }
    } else {
      const hb = G.hits.add(m, 1, DAMAGE.seu_strike, DAMAGE.seu_strike.amount, m.serial, true);
      if (G.side) setBox(hb, m.x - K.ring, m.y - 220, K.ring * 2, 220); else setCircle(hb, m.x, m.y, K.ring);
      if (m.t + 1 >= K.active) m.alive = false;
    }
  },
  sync() {},
  onHitHero(G) { G.hero.stun(ENEMIES.seu_strike.stun); },
  // Plan: the whole struck disc from the first tick. Side: the struck column above the floor.
  tell(G, m, tells) {
    const K = ENEMIES.seu_strike, r = tells.add(m, 'strike');
    if (G.side) tells.box(r, m.x - K.ring, m.y - 220, K.ring * 2, 220); else tells.disc(r, m.x, m.y, K.ring);
    r.r = K.ring;
    if (m.state === 'windup') tells.windup(r, m.t, K.windup); else tells.live(r);
  },
};

// ---- via void ----
const voidE = {
  moves: false,
  init(G, e) {
    base(G, e, ENEMIES.via_void); e.size = 0.15;
    if (G.side) { e.y = G.floor(e.x, e.y) - 3; e.hy = e.y; e.py = e.y; }
  },
  update(G, e) {
    const K = ENEMIES.via_void, hero = G.hero, d = G.heroDist(e);
    if (e.state === 'patrol' || e.state === 'aggro') {
      // The hero's carrier is warm. Heat speeds the growth (BIBLE E2).
      e.size = Math.min(1, e.size + (e.state === 'aggro' ? K.heat : 1) / K.grow);
      if (e.state === 'patrol' && hero.alive && d < K.near) { G.setState(e, 'aggro'); G.emit('aggro', e.x, e.y, e); }
      else if (e.state === 'aggro' && (!hero.alive || d > K.far)) G.setState(e, 'patrol');
      if (e.size >= 1 && G.askWindup(e)) { G.setState(e, 'windup'); G.emit('telegraph', e.x, e.y, e, null, K.windup, e.type); }
    } else if (e.state === 'windup') {
      e.tell = (e.t + 1) / K.windup;
      if (e.t + 1 >= K.windup) { e.serial = G.nextSerial(); e.c = 1; G.setState(e, 'attack'); G.emit('pit:open', e.x, e.y, e, null, K.pitHalf * 2, G.view); }
    } else if (e.state === 'attack') {
      if (e.t % 30 === 0) e.serial = G.nextSerial();
      const hb = G.hits.add(e, 1, DAMAGE.void_pit, DAMAGE.void_pit.amount, e.serial);
      if (G.side) setBox(hb, e.x - K.pitHalf, e.y, K.pitHalf * 2, 12); else setCircle(hb, e.x, e.y, K.pitHalf);
      const k = e.t - 10;
      if (k >= 0 && k % K.beadEvery === 0 && k / K.beadEvery < K.beads && hero.alive) bead(G, e);
      if (e.t + 1 >= K.pit) { e.size = 0.2; e.c = 0; G.setState(e, 'patrol'); G.emit('pit:close', e.x, e.y, e); }
    }
  },
  sync(G, e) { setCircle(e.hurt, e.x, e.y, 5 + 9 * e.size); },
  canStagger(G, e) { return e.state === 'patrol' || e.state === 'aggro'; },
  afterStagger: 'patrol',
  onHurt(G, e) { if (e.state === 'stagger') e.size = Math.max(0.1, e.size - ENEMIES.via_void.hurtShrink); },
  onDeath(G, e) { if (e.c) G.emit('pit:close', e.x, e.y, e); },
  tell(G, e, tells) {
    if (e.state !== 'windup' && e.state !== 'attack') return;
    const K = ENEMIES.via_void, r = tells.add(e, 'pit');
    if (G.side) tells.box(r, e.x - K.pitHalf, e.y, K.pitHalf * 2, 12); else tells.disc(r, e.x, e.y, K.pitHalf);
    r.r = K.pitHalf;
    if (e.state === 'windup') tells.windup(r, e.t, K.windup); else tells.live(r);
  },
};
function bead(G, e) {
  const hero = G.hero;
  if (G.side) {
    const vy = -230, g = 620, T = (2 * -vy) / g;
    const vx = Math.max(-220, Math.min(220, (hero.cx - e.x) / T + (G.rng.float() - 0.5) * 60));
    G.shoot(e, 'bead', DAMAGE.void_bead, e.x, e.y - 8, vx, vy, g, 240, 3);
  } else {
    const a = Math.atan2(hero.cy - e.y, hero.cx - e.x) + (G.rng.float() - 0.5) * 0.7;
    G.shoot(e, 'bead', DAMAGE.void_bead, e.x, e.y, Math.cos(a) * 110, Math.sin(a) * 110, 0, 110, 3);
  }
}

export const ENEMY_TYPES = {
  killer_particle: particle, hot_carrier: carrier, seu_strike: seu, via_void: voidE, seu_mark: seuMark,
};
