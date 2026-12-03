// A bot that plays the game with the same buttons as a player. It reads game.entities only.
// skill 0..1 sets how late it reacts, how often it reads a tell right, and whether it parries.
// Use: const bot = createBot({ skill, seed }); game.step(bot.act(game));

import { createRng } from '../core/rng.js';
import { ENEMIES } from './enemies.js';
import { BOSS } from './boss.js';
import { DAMAGE } from './damage.js';

// A ring or a wave is seen from this far (px). It is drawn on the floor for its whole run (game.tells).
const RING_SIGHT = 70;
const RING_DEF = DAMAGE.boss_ring;
const RING_PX = BOSS.ringSpeed / 60;      // px a ring grows per tick

export function createBot({ skill = 1, seed = 1 } = {}) {
  const rng = createRng((seed ^ 0x0b07b07) >>> 0);
  const react = Math.round(18 - 14 * skill);        // ticks before a new danger is seen
  const pRead = 0.5 + 0.48 * skill;                 // chance to read one tell right
  const parries = skill >= 0.7;
  const jumps = skill >= 0.5;                       // it knows that a floor wave can be jumped; below that it rolls
  const healAt = 30 + 25 * skill;
  const out = { left: false, right: false, up: false, down: false, jump: false, attack: false, roll: false, parry: false, heal: false, interact: false };
  const seen = new Map();                            // danger id -> { since, ok, mark }
  let tick = 0, rollHeld = false, parryHeld = false, healHeld = false, jumpHeld = false;

  // True when the bot has seen danger `id` for long enough, and read it right.
  function notice(id) {
    let s = seen.get(id);
    if (!s) { s = { since: tick, ok: rng.chance(pRead), mark: tick }; seen.set(id, s); }
    s.mark = tick;
    return s.ok && tick - s.since >= react;
  }
  function go(dx, dy, side) {
    if (side) { out.left = dx < -0.5; out.right = dx > 0.5; return; }
    const l = Math.hypot(dx, dy);
    if (l < 1e-6) return;
    out.left = dx / l < -0.38; out.right = dx / l > 0.38; out.up = dy / l < -0.38; out.down = dy / l > 0.38;
  }
  // Ticks until a moving thing comes within `reach` of the hero. -1 when it does not, in 12 ticks.
  function timeToHit(e, hero, reach) {
    let x = e.x, y = e.y, vy = e.vy;
    for (let k = 1; k <= 12; k++) {
      vy += e.g / 60; x += e.vx / 60; y += vy / 60;
      if (Math.hypot(x - hero.cx, y - hero.cy) < reach) return k;
    }
    return -1;
  }

  function act(game) {
    tick++;
    for (const k in out) out[k] = false;
    const hero = game.hero, side = game.view === 'side', S = game.boss;
    if (!hero.alive || game.run.status !== 'playing') return out;
    const list = game.entities;

    let fleeX = 0, fleeY = 0, flee = false;          // an area to leave
    let evade = 0, evadeParry = true, evX = 0, evY = 0, evRing = false;   // a hit to dodge: ticks until it lands
    let target = null, best = 1e9, soon = false, holdFire = false;

    for (let i = 1; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;
      const dx = e.x - hero.cx, dy = e.y - hero.cy, d = Math.hypot(dx, dy);
      if (e.kind === 'enemy' || e.kind === 'boss') {
        if (e.state === 'death') continue;
        if (e.kind === 'enemy' && d < best) { best = d; target = e; }
        if (e.kind === 'boss' && !target) target = e;
        if (e.state === 'windup' && e.type !== 'via_void' && e.type !== 'latchup') { notice(e.id); if (e.tell > 0.4 && d < 130) soon = true; }
        if (e.state === 'windup' && (e.type === 'killer_particle' || e.type === 'hot_carrier') && notice(e.id)) {
          // The tell says when the dash starts. Add the flight time.
          const K = ENEMIES[e.type], sp = (K.dash || K.dart) / 60;
          const k = Math.round((1 - e.tell) * K.windup + Math.max(0, d - e.r - 12) / sp);
          if (d < 140 && (evade === 0 || k < evade)) { evade = Math.max(1, k); evadeParry = true; evX = dx; evY = dy; }
        }
        if (e.state === 'attack' && (e.type === 'killer_particle' || e.type === 'hot_carrier')) {
          const k = timeToHit(e, hero, e.r + 12);
          if (k > 0 && notice(e.id) && (evade === 0 || k < evade)) { evade = k; evadeParry = true; evX = dx; evY = dy; }
        }
        if (e.type === 'via_void' && (e.state === 'windup' || e.state === 'attack')) {
          const half = ENEMIES.via_void.pitHalf + 11;
          if ((side ? Math.abs(e.x - hero.x) : d) < half && notice(e.id)) { flee = true; fleeX -= dx || 1; fleeY -= dy; }
        }
        if (e.type === 'latchup' && e.state === 'windup' && e.move !== 'latch') {
          // The boss shows its move. Count the ticks to the first hit.
          notice(e.id);
          const left = (1 - e.tell) * (e.move === 'rings' ? BOSS.ringTell : e.move === 'sweep' ? BOSS.sweepTell : BOSS.volleyTell);
          if (left < 14) soon = true;
          if (e.move === 'sweep' && side && notice(e.id)) {
            const k = Math.round(left + Math.max(0, Math.abs(dx) - 28) / 3.2);
            if (evade === 0 || k < evade) { evade = Math.max(1, k); evadeParry = false; evX = dx; evY = 0; }
          }
          if (e.move === 'rings' && notice(e.id + 0.1)) {
            const k = Math.round(left + Math.max(0, (side ? Math.abs(dx) - 28 : d - BOSS.r - 8)) / RING_PX);
            if (evade === 0 || k < evade) { evade = Math.max(1, k); evadeParry = true; evX = dx; evY = dy; evRing = true; }
          }
        }
        if (e.type === 'latchup' && e.state === 'attack' && e.move === 'rings' && e.t > 0) {
          // More rings follow, one per ringGap ticks. The vent shows the count down (game.tells).
          const j = Math.ceil(e.t / BOSS.ringGap);
          if (j < BOSS.rings && notice(e.id + 0.1 + 0.1 * j)) {      // the same key as the ring zone that comes of it
            const left = j * BOSS.ringGap - e.t;
            const k = Math.round(left + Math.max(0, (side ? Math.abs(dx) - 28 : d - BOSS.r - 8)) / RING_PX);
            if (evade === 0 || k < evade) { evade = Math.max(1, k); evadeParry = true; evX = dx; evY = dy; evRing = true; }
          }
        }
        if (e.type === 'latchup' && e.state === 'windup' && e.move === 'latch') {
          if ((side ? Math.abs(dx) : d) < BOSS.column + 26 && notice(e.id + 0.5)) { flee = true; fleeX -= dx || 1; fleeY -= dy; }
        }
      } else if (e.kind === 'projectile') {
        if (e.team !== 1) continue;
        const k = timeToHit(e, hero, e.r + 11);
        if (k > 0 && notice(e.id) && (evade === 0 || k < evade)) { evade = k; evadeParry = e.def.parry; evX = dx; evY = dy; }
      } else if (e.kind === 'zone') {
        if (e.type === 'seu_mark') {
          const r = ENEMIES.seu_strike.ring + 22;
          if ((side ? Math.abs(e.x - hero.x) : Math.hypot(e.x - hero.x, e.y - hero.y)) < r && notice(e.id)) {
            flee = true; fleeX -= (e.x - hero.x) || (hero.facing || 1); fleeY -= side ? 0 : e.y - hero.y;
          }
        } else if (e.type === 'column') {
          if ((side ? Math.abs(dx) : d) < e.r + 22) { flee = true; fleeX -= dx || 1; fleeY -= dy; }
        } else if (e.type === 'ring') {
          const gap = d - e.r - 8;
          if (gap > -4 && gap < RING_SIGHT && notice(e.owner && e.owner.type === 'latchup' ? e.owner.id + 0.1 + 0.1 * e.c : e.id)) { const k = Math.max(1, Math.round(gap / RING_PX)); if (evade === 0 || k < evade) { evade = k; evadeParry = true; evX = dx; evY = dy; evRing = true; } }
        } else if (e.type === 'wave') {
          const gap = Math.abs(e.x - hero.x) - 14, toHero = (hero.x - e.x) * e.vx > 0;
          if (toHero && gap < RING_SIGHT && notice(e.owner && e.def === RING_DEF ? e.owner.id + 0.1 + 0.1 * e.c : e.id)) { const k = Math.max(1, Math.round(gap / (Math.abs(e.vx) / 60))); if (evade === 0 || k < evade) { evade = k; evadeParry = e.def.parry; evX = dx; evY = 0; } }
        } else if (e.type === 'sweep') {
          const th = Math.atan2(hero.cy - e.y, hero.cx - e.x), w = Math.PI * 2 / BOSS.sweepTicks;
          let da = (th - e.a) * e.b; da = ((da % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          const k = Math.round(da / w - 14 / Math.max(8, d * w));
          if (k <= 10 && da < Math.PI && notice(e.id)) {
            if (evade === 0 || k < evade) { evade = Math.max(1, k); evadeParry = false; evX = -(hero.cy - e.y) * -e.b; evY = (hero.cx - e.x) * -e.b; }
          }
        }
      }
    }
    for (const [id, s] of seen) if (s.mark !== tick) seen.delete(id);

    // Boss fight goals.
    let stand = null, hitSwitch = false;
    if (S && S.e.alive && S.e.state !== 'death') {
      const b = S.e, floor = BOSS.floors[b.bossPhase - 1] * b.hpMax;
      const atFloor = !b.d && b.hp <= Math.max(1, floor) + 0.01;
      if (b.state === 'latched' || (b.state === 'windup' && b.move === 'latch') || atFloor) {
        let bd = 1e9;
        for (const s of S.switches) {
          const d = Math.hypot(s.x - hero.cx, s.y - hero.cy), blocked = side && (s.x - b.x) * (hero.x - b.x) < 0;
          if (d + (blocked ? 1e4 : 0) < bd) { bd = d + (blocked ? 1e4 : 0); stand = s; }
        }
        hitSwitch = b.state === 'latched';
        if (!(target && target.kind === 'enemy' && best < 70)) target = hitSwitch ? stand : null;
      } else if (parries && b.bossPhase >= 2 && b.state !== 'stagger' && b.gain > 0.45 && b.gain < 0.9 && !(target && target.kind === 'enemy' && best < 70)) {
        let bd = 1e9;
        for (const t of S.taps) { const d = Math.hypot(t.x - hero.x, t.y - hero.y); if (!t.c && d < bd) { bd = d; stand = t; } }
        if (stand) target = null;
      }
    }

    // 1. Leave a marked area.
    if (flee) {
      // Do not run into the room edge: turn round and cross the area.
      const W = game.room.widthPx, H = game.room.heightPx, T = game.room.tileSize, m = T + 46;
      if ((fleeX > 0 && hero.x > W - m) || (fleeX < 0 && hero.x < m)) fleeX = -fleeX;
      if (!side && ((fleeY > 0 && hero.y > H - m) || (fleeY < 0 && hero.y < m))) fleeY = -fleeY;
      go(fleeX, fleeY, side);
      if (side && !out.left && !out.right) out.right = true;
      return out;
    }
    // 2. Dodge a hit that is about to land.
    const busy = hero.act === 'attack' || hero.act === 'hurt' || hero.act === 'stun' || hero.rolling;
    if (evade > 0 && (!hero.iframes || evade >= 4)) {
      if (parries && evadeParry && evade <= 9) {
        // One press per hit. A second press would start a parry that ends in its recovery.
        if (hero.act !== 'parry' && !(hero.iframes && evade < 4)) { out.parry = !parryHeld; parryHeld = out.parry; }
        return out;
      }
      if (!evadeParry || !parries) {
        if (evRing && side && jumps) {
          // A ring is a low wave on the floor: jump it.
          if (evade <= 8 && hero.ground) { out.jump = !jumpHeld; jumpHeld = out.jump; return out; }
        } else if (evade <= (evRing && !side ? 6 : 7)) {
          // Roll through it, toward where it comes from.
          if (evRing && !side) {
            // A ring: roll along a chord of it, so the roll ends as far from the vent as it began and the band
            // crosses in the i-frames. Close to the vent: roll straight across.
            const d = Math.hypot(evX, evY) || 1, c = Math.min(1, 34 / d), sn = Math.sqrt(1 - c * c), T = game.room.tileSize;
            const ix = evX / d, iy = evY / d;
            let rx = ix * c - iy * sn, ry = iy * c + ix * sn;
            if (game.world.solidAt(Math.floor((hero.x + rx * 67) / T), Math.floor((hero.y + ry * 67) / T))) { rx = ix * c + iy * sn; ry = iy * c - ix * sn; }
            evX = rx; evY = ry;
          }
          go(evX, evY, side);
          if (side && !out.left && !out.right) out.right = true;
          out.roll = !rollHeld; rollHeld = out.roll;
          return out;
        }
      }
      if (evade <= (evRing ? 28 : 18) && skill >= 0.5) holdFire = true;          // wait for the moment, do not start a swing
    }
    rollHeld = false; parryHeld = false;

    // 3. Drink when it is quiet.
    if (hero.hp <= healAt && game.run.flasks > 0 && evade === 0 && !soon && hero.act !== 'flask') {
      if (hero.act === 'free' && (!side || hero.ground)) { out.heal = !healHeld; healHeld = out.heal; }
      return out;                                   // stop the swings, so the flask can start
    } else healHeld = false;
    if (hero.act === 'flask') return out;

    // 4. Stand on a tap, or wait by the switch.
    if (stand && !target) {
      const dx = stand.x - hero.x, dy = (side ? 0 : stand.y - hero.y), d = Math.hypot(dx, dy);
      const keep = stand.type === 'switch' ? 26 : 3;
      if (d > keep) steer(S, hero, dx, dy, side);
      return out;
    }
    if (!target) return out;

    // 5. Close in and attack.
    const tx = target.x, ty = target.y;
    const dx = tx - hero.cx, dy = ty - hero.cy, d = Math.hypot(dx, dy);
    const tr = target.kind === 'boss' ? (side ? BOSS.w / 2 : BOSS.r) : target.r;
    let inReach, wantUp = false;
    if (side) {
      const front = Math.abs(dx) < 22 + tr && ty > hero.y - 40 - tr && ty < hero.y + 4 + tr;
      wantUp = !front && Math.abs(dx) < 12 + tr && ty <= hero.y - 24 && ty > hero.y - 64 - tr;
      inReach = front || wantUp;
      if (!inReach && Math.abs(dx) < 20 + tr && ty < hero.y - 50 && ty > hero.y - 130 && hero.ground) { out.jump = !jumpHeld; }
      jumpHeld = out.jump;
    } else inReach = d < 24 + tr;
    const hold = target.type === 'via_void' && (target.state === 'windup' || target.state === 'attack');
    const keepOff = hold ? ENEMIES.via_void.pitHalf + 13 : 0;
    if (hitSwitch && target === stand && d < BOSS.switchReach - 4) { out.interact = (tick & 1) === 0; }
    if (inReach && (side ? Math.abs(dx) : d) >= keepOff) {
      // Face the target, but do not walk into the middle of the boss: its rings start there.
      if (side || target.kind !== 'boss' || d > tr + 14) go(dx, dy, side);
      else if (d < tr + 8) go(-dx, -dy, side);
      if (wantUp) { out.up = true; out.left = false; out.right = false; }
      if (!holdFire && !(skill >= 0.7 && soon && (target.kind === 'boss' || target.state !== 'windup'))) out.attack = (tick & 1) === 0;
    } else if ((side ? Math.abs(dx) : d) < keepOff) go(-dx || 1, -dy, side);
    else steer(S, hero, dx, dy, side);
    return out;
  }

  // Walk toward a point. In the plan view, go round the current column.
  function steer(S, hero, dx, dy, side) {
    const c = S && S.column;
    if (c && !side) {
      const hx = hero.cx - c.x, hy = hero.cy - c.y, hd = Math.hypot(hx, hy) || 1, safe = c.r + 30;
      const l = Math.hypot(dx, dy) || 1, along = -(hx * dx + hy * dy) / (hd * l);
      if (hd < safe + 30 && along > 0.2) {
        // Slide along the circle, on the side that is nearer to the goal.
        let tx = -hy / hd, ty = hx / hd;
        if (tx * dx + ty * dy < 0) { tx = -tx; ty = -ty; }
        const push = hd < safe ? 0.8 : 0;
        go(tx + (hx / hd) * push, ty + (hy / hd) * push, false);
        return;
      }
    }
    go(dx, dy, side);
  }

  return { act, skill, react };
}
