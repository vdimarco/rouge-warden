// game/gear.js: lane ITEMS2. The new item types: four melee classes' extra effects (pike, maul, fangs, whip),
// the two parry shields' counters, the magnet hook, and seven skills (jaw trap, gravity well, holo decoy,
// orbit blades, shock tether, stasis field, siphon pylon).
//
//   const gear = createGear({ combat, actors, ai?, arsenal?, boss?: () => boss, sound, onLight, camera })
//   gear.setRoom(tiles, vfx, particles)   the room's real collision and this load's effects
//   gear.cast(def, p) -> bool             skills.js hands these skill types over (through the arsenal's default)
//   gear.fire(def, p, x0, y0, ax, ay, charged) -> bool      the magnet hook (weapon `fire: 'gear'`)
//   gear.swing(def, atk, charged, p)      player.js, when a melee hit window opens
//   gear.onHit(att, tgt, atk, crit, killed)                  chained onto combat.onHit
//   gear.onParry(defender, attacker, x, y, reflected, p)     chained onto combat.onParry
//   gear.pulse(def, p)                    the mirror shield's charged flash
//   gear.update(dt, p)                    once per tick after combat.resolve
//   gear.timeScale(x, y, kind, id)        game/ai.js and boss: 0 enemy, 1 enemy shot, 2 boss
//   gear.lureAt(x, y) / gear.lureRect / gear.decoyHit(x, y)  the holo decoy, read by game/ai.js
//   gear.forEachDraw(fn)                  fn(kind, x, y, angle, facing, glow) (rigs: game/gearrigs.js)
//   gear.clear()                          room swap or new run
//
// Every hit is the hero's. Damage that repeats (orbit, tether, well, siphon, flurry ticks) goes through
// combat.damage so it never stacks hitstop. Heavy targets (bosses, super armour, fixed turrets) are never
// moved or rooted. No random numbers, no allocation after createGear() in update/draw.

import { TEAM, DMG_FLAG, ENTITY } from '../contracts.js';
import { TILE as TS } from '../config.js';
import { itemDef, itemAttack } from './items.js';
import { EMITTER } from './particles.js';
import { segmentRect } from './ai.js';
import { RAMP_RGB } from './arsenal.js';

const MAX_JAWS = 2, MAX_CD = 24, MAX_CATCH = 6, PARRY_Q = 8;
const ARMOUR = 2 | 4;                       // TARGET_FLAG SUPER_ARMOR | NO_KNOCKBACK

export function createGear(deps) {
  const combat = deps.combat, actors = deps.actors;
  const sound = deps.sound || null, onLight = deps.onLight || null;
  let ai = deps.ai || null, arsenal = deps.arsenal || null;
  let tiles = null, vfx = null, particles = null, hero = null, animator = null, attachHand = -1, attachTip = -1;
  const c2 = new Float32Array(2), d2 = new Float32Array(2), ray = new Float32Array(4), v2 = new Float32Array(2), v3 = new Float32Array(2);
  let tick = 0;

  // ---- jaw traps
  const jaws = { on: new Uint8Array(MAX_JAWS), x: new Float32Array(MAX_JAWS), y: new Float32Array(MAX_JAWS), age: new Float32Array(MAX_JAWS), shut: new Int16Array(MAX_JAWS), victim: new Int32Array(MAX_JAWS).fill(-1), pin: new Float32Array(MAX_JAWS), order: new Int32Array(MAX_JAWS), def: [null, null] };
  let jawSeq = 0;
  const well = { on: false, x: 0, y: 0, vx: 0, t: 0, life: 0, def: null };
  const decoy = { on: false, x: 0, y: 0, facing: 1, life: 0, hits: 0, age: 0, def: null, bones: null, flash: 0 };
  const orbit = { on: false, t: 0, life: 0, def: null };
  const tether = { on: false, target: -1, life: 0, t: 0, def: null };
  const stasis = { on: false, x: 0, y: 0, life: 0, t: 0, def: null };
  const siphon = { on: false, x: 0, y: 0, life: 0, t: 0, healed: 0, def: null };
  const hook = { state: 0, x: 0, y: 0, vx: 0, vy: 0, left: 0, t: 0, def: null, atk: null, charged: false, caught: new Int32Array(MAX_CATCH), n: 0, zip: -1 };
  const flurry = { left: 0, timer: 0, atk: null, every: 3 };
  // per-enemy cooldowns of the repeating hits (orbit blades and the tether arc)
  const cdId = new Int32Array(MAX_CD).fill(-1), cdUntil = new Int32Array(MAX_CD);
  // parry counters queued from inside a hit
  const pq = new Int32Array(PARRY_Q), pqDmg = new Float32Array(PARRY_Q); let pqN = 0;
  let fangCount = 0;
  const lureRect = new Float32Array(4);

  const stats = { casts: { jaws: 0, well: 0, decoy: 0, orbit: 0, tether: 0, stasis: 0, siphon: 0 }, hits: 0, byItem: {}, snaps: 0, roots: 0, pulled: 0, reeled: 0, zips: 0, quakes: 0, bleeds: 0, flurryHits: 0, yanks: 0, counters: 0, reflects: 0, pulses: 0, shotsCut: 0, healed: 0, decoyHits: 0, decoyBursts: 0, arcs: 0, orbitHits: 0, wellTicks: 0, swings: 0 };

  function play(name, x, y, gain) { if (sound && name) sound(name, x, y, gain === undefined ? 1 : gain); }
  function ramp(name) { return vfx && vfx.ramps ? (vfx.ramps[name] || 0) : 0; }
  function light(x, y, r, name, i, ticks) { if (!onLight) return; const c = RAMP_RGB[name] || RAMP_RGB.neon_cyan; onLight(x, y, r, c[0], c[1], c[2], i, ticks || 1); }
  function beam(x0, y0, x1, y1, name, w, t) { if (vfx) vfx.beam(x0, y0, x1, y1, ramp(name), w, t); }
  function solid(x, y) { return tiles ? tiles.solidAt(x, y) : false; }
  function floorBelow(x, y) {
    if (!tiles) return y;
    for (let yy = Math.floor(y); yy < y + 12 * TS; yy += 2) if (tiles.solidAt(x, yy) || (tiles.onewayCell(Math.floor(x / TS), Math.floor(yy / TS)) && Math.floor((yy - 2) / TS) < Math.floor(yy / TS))) return Math.floor(yy / TS) * TS;
    return y;
  }
  function count(id, n) { stats.hits += n === undefined ? 1 : n; stats.byItem[id] = (stats.byItem[id] || 0) + (n === undefined ? 1 : n); }
  const isEnemy = (t) => combat.alive[t] && combat.team[t] === TEAM.ENEMY;
  /** True when the point (x, y) lies within (mx, my) px of the target's hurtbox: right for a rat and for a boss. */
  function within(t, x, y, mx, my) {
    const a = combat.actorOf[t];
    if (a < 0 || !actors) { combat.center(t, d2); return Math.abs(d2[0] - x) <= mx + 5 && Math.abs(d2[1] - y) <= my + 12; }
    return x >= actors.x[a] - mx && x <= actors.x[a] + actors.w[a] + mx && y >= actors.y[a] - my && y <= actors.y[a] + actors.h[a] + my;
  }
  function widthOf(t) { const a = combat.actorOf[t]; return a >= 0 && actors ? actors.w[a] : 12; }
  function fixedEnemy(t) { if (!ai) return false; const s = ai.slotOf(t); return s >= 0 && !!ai.defs[s].fixed; }
  /** A target that is never moved or rooted: a boss, super armour, a fixed turret. */
  function heavy(t) { return combat.kind[t] === ENTITY.BOSS || (combat.flags[t] & ARMOUR) !== 0 || fixedEnemy(t); }
  function isBoss(t) { return combat.kind[t] === ENTITY.BOSS; }
  function flying(t) { if (!ai) return false; const s = ai.slotOf(t); return s >= 0 && !!ai.defs[s].flying; }
  function stun(t, ticks) { if (combat.alive[t] && !isBoss(t)) combat.setStagger(t, (combat.flags[t] & 1) ? ticks >> 1 : ticks); }
  /** Repeating damage: the hero's multipliers, no hitstop. */
  function tickHit(t, atk, dirX, pid, id, x, y) {
    const mul = pid >= 0 ? combat.damageMul[pid] * combat.bonusMul[pid] : 1;
    const dealt = combat.damage(t, atk.damage * mul, dirX, atk.knockX, atk.knockY, atk.flags, pid);
    if (dealt <= 0) return 0;
    count(id);
    if (vfx) vfx.hitSpark(x, y, dirX, -0.3, 1);
    if (combat.alive[t] && atk.stun > 0) stun(t, atk.stun);
    return dealt;
  }
  /** Move a light enemy by (dx, dy) px, stopped by walls. */
  function drag(t, dx, dy) {
    const a = combat.actorOf[t];
    if (a < 0 || !actors) return;
    if (dx !== 0) actors.moveX(a, dx, tiles, null);
    if (dy !== 0 && flying(t)) actors.moveY(a, dy, tiles, null);
    actors.vx[a] = 0;
  }
  function cooled(id) { for (let k = 0; k < MAX_CD; k++) if (cdId[k] === id) return tick >= cdUntil[k]; return true; }
  function cool(id, ticks) {
    let slot = 0;
    for (let k = 0; k < MAX_CD; k++) { if (cdId[k] === id) { slot = k; break; } if (cdId[k] < 0 || cdUntil[k] <= tick) slot = k; }
    cdId[slot] = id; cdUntil[slot] = tick + ticks;
  }
  function nearest(x, y, range, facing, needSight) {
    let best = -1, bd = range * range;
    for (let k = 0; k < combat.count; k++) {
      const t = combat.list[k];
      if (!isEnemy(t)) continue;
      combat.center(t, d2);
      const dx = d2[0] - x, dy = d2[1] - y, dd = dx * dx + dy * dy;
      if (dd >= bd || (facing && dx * facing < -14)) continue;
      if (needSight && tiles && tiles.rayDDA(x, y, d2[0], d2[1], ray)) continue;
      bd = dd; best = t;
    }
    return best;
  }
  /** Enemy bullets and boss globs within r of (x, y) are destroyed; returns how many. owners: who fired them. */
  const cutOwners = new Int32Array(24); let cutN = 0;
  const onCut = (owner) => { if (cutN < cutOwners.length) cutOwners[cutN++] = owner; };
  function cutShots(x, y, r) {
    cutN = 0;
    let n = 0;
    if (ai && ai.cutShots) n += ai.cutShots(x, y, r, onCut);
    const b = deps.boss ? deps.boss() : null;
    if (b && b.cutShots) n += b.cutShots(x, y, r, onCut);
    stats.shotsCut += n;
    return n;
  }

  /** The whip's line from the hand to the tip, sagging and cracking. */
  function whipLine(x0, y0, x1, y1, bend, width, ticks) {
    let px = x0, py = y0;
    for (let s = 1; s <= 6; s++) {
      const u = s / 6, nx = x0 + (x1 - x0) * u, ny = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * bend;
      beam(px, py, nx, ny, 'neon_green', s === 6 ? width + 1 : width, ticks);
      px = nx; py = ny;
    }
    if (vfx) vfx.glint(x1, y1, 7, ramp('neon_green'), 6, 4);
  }

  function quake(d, key, radius, p) {
    const a = itemAttack(d.id, key);
    if (!a) return;
    const f = p.facing, x = p.x + f * 14, y = p.y;
    const n = combat.hitRect(p.id, x - radius, y - 24, radius * 2, 28, a, f, null);
    count(d.id, n); stats.quakes++;
    if (particles) { particles.emit(EMITTER.DUST, x, y - 1, 0, -1, 10); for (let s = -3; s <= 3; s++) if (s) particles.emit(EMITTER.DUST, x + s * radius / 3.4, y - 1, s > 0 ? 0.6 : -0.6, -1, 3); }
    if (vfx) {
      beam(x - radius, y - 1, x + radius, y - 1, 'flame', 3, 9);
      for (let s = 1; s <= 3; s++) { const dx = radius * s / 3, h = 16 - s * 3; beam(x - dx, y - 1, x - dx - 3, y - h, 'flame', 2, 8 + s); beam(x + dx, y - 1, x + dx + 3, y - h, 'flame', 2, 8 + s); }
      vfx.glint(x, y - 4, radius * 0.45, ramp('flame'), 8, 6);
    }
    light(x, y - 8, radius * 1.4, 'flame', 2, 6);
    if (deps.camera) deps.camera.shake(radius > 90 ? 0.55 : 0.35);
    play('maul_quake', x, y, 1);
  }

  function endDecoy(burst) {
    if (!decoy.on) return;
    decoy.on = false;
    if (!burst || !decoy.def) return;
    const d = decoy.def, x = decoy.x, y = decoy.y - 14;
    const n = combat.explosion(x, y, d.blastRadius, d.attacks[0], TEAM.PLAYER, hero ? hero.id : -1);
    count(d.id, n); stats.decoyBursts++;
    if (vfx) { vfx.burst(x, y, d.blastRadius, ramp(d.ramp), 14); for (let k = 0; k < 5; k++) vfx.glitchTrail(decoy.bones ? 7 : 6, x - 14 + k * 4, y - 14, 18, 26); }
    light(x, y, 90, d.ramp, 2.2, 8);
    if (deps.camera) deps.camera.shake(0.25);
    play('decoy_burst', x, y, 1);
  }

  function snapJaw(i, t) {
    const d = jaws.def[i], pid = hero ? hero.id : -1;
    const boss = isBoss(t), a = boss ? itemAttack(d.id, 'boss') : d.attacks[0];
    if (combat.projectileHit(pid, t, a, jaws.x[i], jaws.y[i] - 8, 1) === 1) count(d.id);
    stats.snaps++;
    jaws.shut[i] = 30;
    if (combat.alive[t] && !heavy(t)) {
      const ticks = (combat.flags[t] & 1) ? d.rootTicks >> 1 : d.rootTicks;
      combat.setStagger(t, ticks);
      combat.center(t, c2);
      jaws.victim[i] = t; jaws.pin[i] = c2[0]; jaws.shut[i] = ticks; stats.roots++;
    }
    if (combat.alive[t] && arsenal && arsenal.status) arsenal.status(t, 'bleed', pid, 90);
    if (vfx) { vfx.glint(jaws.x[i], jaws.y[i] - 6, 14, ramp('flame'), 8, 6); vfx.hitSpark(jaws.x[i], jaws.y[i] - 6, 0, -1, 3); }
    if (deps.camera) deps.camera.shake(0.25);
    play('jaw_snap', jaws.x[i], jaws.y[i], 1);
  }

  function startHook(d, p, x0, y0, ax, ay, charged) {
    const a = charged ? itemAttack(d.id, 'charged') : d.attacks[0];
    if (!a) return false;
    hook.state = 1; hook.def = d; hook.atk = a; hook.charged = charged; hook.n = 0; hook.zip = -1; hook.t = 0;
    hook.x = x0; hook.y = y0; hook.vx = ax * d.shot.speed; hook.vy = ay * d.shot.speed;
    hook.left = charged ? d.charged.range : d.shot.range;
    play(d.shotSound, x0, y0, 1);
    return true;
  }
  function caughtAlready(t) { for (let k = 0; k < hook.n; k++) if (hook.caught[k] === t) return true; return false; }
  function updateHook(dt, p) {
    if (!hook.state) return;
    const d = hook.def, hx = p.x + p.facing * 8, hy = p.y - 15;
    hook.t += dt;
    if (p.dead || hook.t > 2) { hook.state = 0; return; }
    if (hook.state === 1) {                                              // flying out
      const sp = Math.hypot(hook.vx, hook.vy), move = sp * dt, steps = Math.max(1, Math.ceil(move / 5));
      for (let s = 0; s < steps && hook.state === 1; s++) {
        const nx = hook.x + hook.vx * dt / steps, ny = hook.y + hook.vy * dt / steps;
        if (solid(nx, ny)) { hook.state = 2; if (vfx) vfx.hitSpark(hook.x, hook.y, -p.facing, -0.3, 1); break; }
        hook.x = nx; hook.y = ny; hook.left -= move / steps;
        for (let k = 0; k < combat.count; k++) {
          const t = combat.list[k];
          if (!isEnemy(t) || caughtAlready(t) || hook.n >= MAX_CATCH) continue;
          if (!within(t, hook.x, hook.y, 5, 4)) continue;
          if (combat.projectileHit(p.id, t, hook.atk, hook.x, hook.y, hook.vx >= 0 ? 1 : -1) !== 1) continue;
          count(d.id);
          hook.caught[hook.n++] = t;
          play('hook_bite', hook.x, hook.y, 0.9);
          if (vfx) vfx.glint(hook.x, hook.y, 10, ramp(d.beamRamp), 7, 4);
          const pierce = hook.charged ? d.charged.pierce : 1;
          if (heavy(t)) {                                                // too heavy to move: the winch moves you
            if (hook.n === 1) { hook.state = 3; hook.zip = t; stats.zips++; p.protect(0.45); }
          } else if (hook.n >= pierce) hook.state = 2;
        }
        if (hook.state === 1 && hook.left <= 0) hook.state = 2;
      }
    }
    if (hook.state === 2) {                                              // reeling in: light catches come with it
      const dx = hx - hook.x, dy = hy - hook.y, l = Math.hypot(dx, dy);
      const step = Math.min(l, d.shot.reel * dt);
      if (l > 0.5) { hook.x += dx / l * step; hook.y += dy / l * step; }
      let busy = false;
      for (let k = 0; k < hook.n; k++) {
        const t = hook.caught[k];
        if (!isEnemy(t) || heavy(t)) continue;
        combat.center(t, c2);
        const want = p.x + p.facing * (20 + k * 7), ex = want - c2[0];
        if (Math.abs(ex) < 3 && Math.abs(c2[1] - hy) < 20) continue;
        const m = Math.sign(ex) * Math.min(Math.abs(ex), d.shot.reel * dt);
        drag(t, m, Math.max(-6, Math.min(6, hy - c2[1])));
        stats.pulled += Math.abs(m); busy = true;
        stun(t, 20);
        beam(hx, hy, c2[0], c2[1], d.beamRamp, 1, 2);
      }
      if (l <= 10 && (!busy || hook.t > 0.9)) { hook.state = 0; if (hook.n) stats.reeled += hook.n; }
    } else if (hook.state === 3) {                                       // zip to a heavy catch
      if (!isEnemy(hook.zip)) { hook.state = 0; return; }
      combat.center(hook.zip, c2);
      const dir = c2[0] >= p.x ? 1 : -1, gap = Math.abs(c2[0] - p.x), stop = widthOf(hook.zip) / 2 + 16;
      hook.x = c2[0]; hook.y = c2[1];
      if (gap <= stop || hook.t > 0.8) { hook.state = 0; return; }
      const moved = p.blinkBy(dir * Math.min(gap - stop, d.shot.zip * dt));
      p.protect(0.2);
      if (moved === 0) hook.state = 0;
      else if ((tick & 1) === 0 && vfx) vfx.glitchTrail(p.id, p.x - 9, p.y - 26, 18, 24);
    }
    if (hook.state) {
      beam(hx, hy, hook.x, hook.y, d.beamRamp, 1, 2);
      light(hook.x, hook.y, 26, d.beamRamp, 1.1, 1);
    }
  }

  const gear = {
    stats, jaws, well, decoy, orbit, tether, stasis, siphon, hook, lureRect,
    set ai(a) { ai = a; }, set arsenal(a) { arsenal = a; },
    setRoom(t, v, parts) { tiles = t; vfx = v; particles = parts || null; },
    /** The hero's animator (held weapons, the decoy's silhouette). */
    setAnimator(a, hand, tip) { animator = a; attachHand = hand; attachTip = tip; decoy.bones = new Float32Array(a.bones.length); },
    setHero(p) { hero = p; },
    get jawCount() { let n = 0; for (let i = 0; i < MAX_JAWS; i++) n += jaws.on[i]; return n; },

    cast(d, p) {
      hero = p;
      const f = p.facing, x = p.x, y = p.y;
      switch (d.type) {
        case 'jaws': {
          let slot = -1, old = -1;
          for (let i = 0; i < MAX_JAWS; i++) { if (!jaws.on[i]) { slot = i; break; } if (old < 0 || jaws.order[i] < jaws.order[old]) old = i; }
          if (slot < 0) slot = old;
          const jx = solid(x + f * 22, y - 6) ? x : x + f * 22;
          jaws.on[slot] = 1; jaws.x[slot] = jx; jaws.y[slot] = floorBelow(jx, y - 4); jaws.age[slot] = 0; jaws.shut[slot] = 0; jaws.victim[slot] = -1; jaws.def[slot] = d; jaws.order[slot] = ++jawSeq;
          break;
        }
        case 'well':
          well.on = true; well.def = d; well.x = x + f * 8; well.y = y - 22; well.vx = f * d.travel; well.t = 0; well.life = d.travelTime + d.lifeTime;
          break;
        case 'decoy':
          if (decoy.on) endDecoy(true);
          decoy.on = true; decoy.def = d; decoy.x = x; decoy.y = y; decoy.facing = f; decoy.life = d.lifeTime; decoy.hits = d.hits; decoy.age = 0; decoy.flash = 0;
          if (animator && decoy.bones) decoy.bones.set(animator.bones);
          p.protect(0.5);
          if (vfx) vfx.burst(x, y - 14, 22, ramp(d.ramp), 8);
          break;
        case 'orbit':
          orbit.on = true; orbit.def = d; orbit.life = d.lifeTime; orbit.t = 0; cdId.fill(-1);
          break;
        case 'tether': {
          const t = nearest(x, y - 15, d.range, f, true);
          if (t < 0) { play('ui_move', x, y, 0.6); return false; }        // nothing to clip to: no energy spent
          tether.on = true; tether.def = d; tether.target = t; tether.life = d.lifeTime; tether.t = 0; cdId.fill(-1);
          break;
        }
        case 'stasis':
          stasis.on = true; stasis.def = d; stasis.x = x; stasis.y = y - 14; stasis.life = d.lifeTime; stasis.t = 0;
          if (vfx) vfx.burst(x, y - 14, d.radius, ramp(d.ramp), 12);
          break;
        case 'siphon': {
          const sx = solid(x + f * 18, y - 6) ? x : x + f * 18;
          siphon.on = true; siphon.def = d; siphon.x = sx; siphon.y = floorBelow(sx, y - 4); siphon.life = d.lifeTime; siphon.t = 0; siphon.healed = 0;
          break;
        }
        default: return false;
      }
      stats.casts[d.type]++;
      play(d.sound, x, y - 14, 1);
      return true;
    },

    fire(d, p, x0, y0, ax, ay, charged) {
      if (d.type !== 'hook') return false;
      hero = p;
      if (hook.state) { play('ui_move', x0, y0, 0.5); return false; }     // one winch: wait for it
      return startHook(d, p, x0, y0, ax, ay, charged);
    },

    swing(d, atk, charged, p) {
      hero = p; stats.swings++;
      const f = p.facing, x = p.x, y = p.y;
      if (d.id === 'longshore_pike') {
        const b = atk.boxes[0], reach = b ? b.x + b.w : 70;
        beam(x + f * 12, y - 16, x + f * reach, y - 16, 'neon_cyan', charged ? 4 : 2, charged ? 9 : 5);
        beam(x + f * (reach - 12), y - 20, x + f * reach, y - 16, 'neon_cyan', 1, 6);
        beam(x + f * (reach - 12), y - 12, x + f * reach, y - 16, 'neon_cyan', 1, 6);
        if (vfx) vfx.glint(x + f * reach, y - 16, charged ? 14 : 8, ramp('neon_cyan'), 6, 4);
      } else if (d.id === 'piledriver') {
        quake(d, charged ? 'chargedQuake' : 'quake', charged ? d.chargedQuakeRadius : d.quakeRadius, p);
      } else if (d.id === 'cable_whip') {
        const hx = x + f * 8, hy = y - 18;
        if (charged) {
          whipLine(hx, hy, x + f * 92, y - 14, -22, 2, 10);
          whipLine(x - f * 8, hy, x - f * 92, y - 12, 18, 2, 12);
          if (vfx) vfx.burst(x, y - 14, 60, ramp('neon_green'), 8);
          if (deps.camera) deps.camera.shake(0.3);
        } else {
          const b = atk.boxes[0];
          whipLine(hx, hy, x + f * (b.x + b.w), y + b.y + b.h * 0.5, atk.index === 1 ? -20 : 10, 2, 8);
        }
        play('whip_crack', x + f * 70, y - 16, 0.9);
      } else if (d.id === 'twin_fangs') {
        const r = charged ? 20 : 14 + atk.index * 2;
        beam(x + f * 6, y - 28, x + f * (r + 14), y - 8, 'neon_magenta', 1, 5);
        beam(x + f * 6, y - 6, x + f * (r + 12), y - 26, 'pale', 1, 4);
        if (charged) { flurry.left = d.flurryCount; flurry.timer = d.flurryEvery; flurry.every = d.flurryEvery; flurry.atk = itemAttack(d.id, 'flurry'); play('fang_flurry', x, y, 1); }
      }
    },

    onHit(att, tgt, atk, crit, killed) {
      if (!hero || att !== hero.id || !atk || killed || !combat.alive[tgt]) return;
      if (atk.weapon === 'twin_fangs') {
        const d = itemDef('twin_fangs');
        if (++fangCount >= d.bleedEvery) { fangCount = 0; if (arsenal && arsenal.status) { arsenal.status(tgt, 'bleed', att, 90); stats.bleeds++; } }
      } else if (atk.weapon === 'cable_whip' && crit && !heavy(tgt)) {
        const d = itemDef('cable_whip');
        combat.center(tgt, c2);
        const dir = c2[0] >= hero.x ? 1 : -1;
        drag(tgt, -dir * Math.min(d.yank, Math.max(0, Math.abs(c2[0] - hero.x) - 24)), 0);
        stats.yanks++;
      }
    },

    onParry(defender, attacker, x, y, reflected, p) {
      const w = p && p.weapons.ranged;
      if (!w || w.type !== 'shield' || defender !== p.id || !p.lastParryShield) return;
      hero = p;
      let extra = 0;
      if (reflected) {
        extra = Math.max(0, (w.shield.reflectMul - 1) * 14); stats.reflects++;
        if (combat.alive[attacker]) { combat.center(attacker, c2); beam(p.x + p.facing * 11, p.y - 15, c2[0], c2[1], w.beamRamp, 2, 8); }
      }
      if (pqN < PARRY_Q && attacker >= 0) { pq[pqN] = attacker; pqDmg[pqN] = extra; pqN++; }
      if (vfx) vfx.glint(p.x + p.facing * 12, p.y - 15, 18, ramp(w.beamRamp), 9, 8);
      light(p.x + p.facing * 12, p.y - 15, 70, w.beamRamp, 2.4, 6);
      play('shield_parry', x, y, 1);
    },

    /** The mirror's charged flash: enemy shots around are destroyed and go home, enemies around are thrown and stunned. */
    pulse(d, p) {
      hero = p;
      const a = itemAttack(d.id, 'charged'), r = d.charged.radius, x = p.x, y = p.y - 14;
      const cut = cutShots(x, y, r + 24);
      for (let k = 0; k < cutN; k++) {
        const o = cutOwners[k];
        if (o >= 0 && combat.alive[o]) { combat.center(o, c2); beam(x, y, c2[0], c2[1], d.beamRamp, 2, 9); count(d.id); tickHit(o, d.attacks[0], c2[0] >= x ? 1 : -1, p.id, d.id, c2[0], c2[1]); stats.reflects++; }
      }
      const n = combat.explosion(x, y, r, a, TEAM.PLAYER, p.id);
      count(d.id, n); stats.pulses++;
      p.protect(0.3);
      if (vfx) { vfx.burst(x, y, r, ramp(d.beamRamp), 12); vfx.glint(x, y, r * 0.5, ramp('pale'), 7, 8); }
      light(x, y, r * 1.5, d.beamRamp, 2.6, 8);
      if (deps.camera) deps.camera.shake(0.35);
      play('shield_pulse', x, y, 1);
      return n + cut;
    },

    timeScale(x, y, kind, id) {
      let s = 1;
      if (stasis.on) {
        const dx = x - stasis.x, dy = y - stasis.y, r = stasis.def.radius;
        if (dx * dx + dy * dy <= r * r) s = kind === 1 ? stasis.def.shotSlow : kind === 2 ? stasis.def.bossSlow : stasis.def.slow;
      }
      if (kind === 0 && tether.on && id === tether.target && tether.def.slow < s) s = tether.def.slow;
      return s;
    },

    /** True when the enemy at (x, y) is fooled by the decoy; lureRect then holds the decoy's box. */
    lureAt(x, y) {
      if (!decoy.on) return false;
      const dx = x - decoy.x, dy = y - decoy.y, r = decoy.def.radius;
      if (dx * dx + dy * dy > r * r) return false;
      lureRect[0] = decoy.x - 5; lureRect[1] = decoy.y - 28; lureRect[2] = 10; lureRect[3] = 28;
      return true;
    },
    /** A boss is fooled only for the first bossTime s of a decoy. */
    bossLured(x, y) { return decoy.on && decoy.age < decoy.def.bossTime && gear.lureAt(x, y); },
    decoyHit(x, y) {
      if (!decoy.on) return;
      decoy.hits--; decoy.flash = 8; stats.decoyHits++;
      if (vfx) vfx.hitSpark(x, y, 0, -1, 2);
      play('decoy_hit', x, y, 0.8);
      if (decoy.hits <= 0) endDecoy(true);
    },

    update(dt, p) {
      if (dt <= 0) return;
      tick++;
      if (p) hero = p;
      if (!p) return;
      const pid = p.id;
      if (p.shieldArmed && (tick % 14) === 0 && vfx && p.weapons.ranged) { vfx.glint(p.x + p.facing * 12, p.y - 15, 12, ramp(p.weapons.ranged.beamRamp), 8, 6); light(p.x + p.facing * 12, p.y - 15, 40, p.weapons.ranged.beamRamp, 1.6, 8); }
      // ---- parry counters
      for (let k = 0; k < pqN; k++) {
        const t = pq[k], w = p.weapons.ranged;
        if (!w || w.type !== 'shield' || !combat.alive[t]) continue;
        const a = itemAttack(w.id, 'counter');
        combat.center(t, c2);
        const dir = c2[0] >= p.x ? 1 : -1;
        const near = Math.abs(c2[0] - p.x) < 90;
        if (near) { if (combat.projectileHit(pid, t, a, c2[0], c2[1], dir) === 1) { count(w.id); stats.counters++; } }
        if (pqDmg[k] > 0 && combat.alive[t]) { combat.damage(t, pqDmg[k], dir, 0, 0, DMG_FLAG.NO_KNOCKBACK, pid); count(w.id); if (!near) stats.counters++; stun(t, 30); }
      }
      pqN = 0;
      // ---- fang flurry
      if (flurry.left > 0) {
        if (p.dead) flurry.left = 0;
        else if (--flurry.timer <= 0) {
          flurry.timer = flurry.every; flurry.left--;
          const f = p.facing, lo = f > 0 ? p.x - 2 : p.x - 42;
          for (let k = 0; k < combat.count; k++) {
            const t = combat.list[k];
            if (!isEnemy(t)) continue;
            combat.center(t, c2);
            if (c2[0] < lo - 6 || c2[0] > lo + 50 || Math.abs(c2[1] - (p.y - 15)) > 28) continue;
            if (tickHit(t, flurry.atk, f, pid, 'twin_fangs', c2[0], c2[1] - 4 + (flurry.left & 3) * 3) > 0) stats.flurryHits++;
          }
          const o = (flurry.left & 1) ? 1 : -1;
          beam(p.x + f * 6, p.y - 16 - o * 12, p.x + f * 36, p.y - 16 + o * 10, o > 0 ? 'neon_magenta' : 'pale', 1, 4);
          play('fang_swing', p.x, p.y, 0.4);
        }
      }
      updateHook(dt, p);
      // ---- jaw traps
      for (let i = 0; i < MAX_JAWS; i++) {
        if (!jaws.on[i]) continue;
        const d = jaws.def[i];
        jaws.age[i] += dt;
        if (jaws.shut[i] > 0) {
          const v = jaws.victim[i];
          if (v >= 0 && isEnemy(v) && combat.stagger[v] > 0) { combat.center(v, c2); drag(v, jaws.pin[i] - c2[0], 0); if ((tick & 15) === 0) light(jaws.x[i], jaws.y[i] - 6, 34, d.ramp, 1.2, 4); }
          else if (v >= 0) jaws.shut[i] = Math.min(jaws.shut[i], 20);
          if (--jaws.shut[i] <= 0) { jaws.on[i] = 0; jaws.victim[i] = -1; }
          continue;
        }
        if (jaws.age[i] >= d.lifeTime) { jaws.on[i] = 0; continue; }
        if (jaws.age[i] * 60 < d.armTicks) continue;
        if ((tick & 31) === 0) light(jaws.x[i], jaws.y[i] - 3, 20, d.ramp, 0.9, 4);
        for (let k = 0; k < combat.count; k++) {
          const t = combat.list[k];
          if (!isEnemy(t)) continue;
          if (within(t, jaws.x[i], jaws.y[i] - 3, d.trigger - 2, 5)) { snapJaw(i, t); break; }
        }
      }
      // ---- gravity well
      if (well.on) {
        const d = well.def;
        well.t += dt; well.life -= dt;
        const flying2 = well.t <= d.travelTime;
        if (flying2) { const nx = well.x + well.vx * dt; if (!solid(nx + Math.sign(well.vx) * 6, well.y)) well.x = nx; }
        else {
          let ticked = false;
          const every = ((((well.t - d.travelTime) * 60) | 0) % d.tickEvery) === 0;
          for (let k = 0; k < combat.count; k++) {
            const t = combat.list[k];
            if (!isEnemy(t)) continue;
            combat.center(t, c2);
            const dx = well.x - c2[0], dy = well.y - c2[1], r = d.radius + (isBoss(t) ? 24 : 0);
            if (dx * dx + dy * dy > r * r) continue;
            if (!heavy(t)) {
              const k2 = (combat.flags[t] & 1) ? 0.5 : 1, m = Math.sign(dx) * Math.min(Math.abs(dx), d.pull * k2 * dt);
              drag(t, m, Math.sign(dy) * Math.min(Math.abs(dy), d.pull * k2 * dt)); stats.pulled += Math.abs(m);
            }
            if (every) { tickHit(t, d.attacks[0], dx >= 0 ? -1 : 1, pid, d.id, c2[0], c2[1]); ticked = true; }
          }
          if (ticked) stats.wellTicks++;
          if ((tick % 5) === 0 && vfx) for (let s = 0; s < 3; s++) { const a = tick * 0.17 + s * 2.1, r = d.radius * (1 - ((tick % 20) / 24)); beam(well.x + Math.cos(a) * r, well.y + Math.sin(a) * r * 0.6, well.x + Math.cos(a + 0.35) * (r - 12), well.y + Math.sin(a + 0.35) * (r - 12) * 0.6, d.ramp, 1, 5); }
        }
        light(well.x, well.y, flying2 ? 30 : 74, d.ramp, flying2 ? 1.2 : 1.6, 1);
        if (well.life <= 0) {
          well.on = false;
          const n = combat.explosion(well.x, well.y, d.blastRadius, itemAttack(d.id, 'blast'), TEAM.PLAYER, pid);
          count(d.id, n);
          if (vfx) { vfx.burst(well.x, well.y, d.blastRadius, ramp(d.ramp), 14); vfx.explosion(well.x, well.y, d.blastRadius * 0.5); }
          if (deps.camera) deps.camera.shake(0.35);
          play('well_collapse', well.x, well.y, 1);
        }
      }
      // ---- holo decoy
      if (decoy.on) {
        decoy.life -= dt; decoy.age += dt;
        if (decoy.flash > 0) decoy.flash--;
        light(decoy.x, decoy.y - 16, 54, decoy.def.ramp, 1.1 + (decoy.flash > 0 ? 1.2 : 0), 1);
        if ((tick % 9) === 0 && vfx) vfx.glitchTrail(5, decoy.x - 8, decoy.y - 28 + ((tick % 27) / 3) * 3, 16, 3);
        if (decoy.life <= 0) endDecoy(true);
      }
      // ---- orbit blades
      if (orbit.on) {
        const d = orbit.def;
        orbit.life -= dt; orbit.t += dt;
        if (orbit.life <= 0 || p.dead) { orbit.on = false; if (vfx) vfx.burst(p.x, p.y - 15, d.radius, ramp(d.ramp), 8); }
        else {
          for (let b = 0; b < d.blades; b++) {
            const a = orbit.t * 7 + b * Math.PI * 2 / d.blades, bx = p.x + Math.cos(a) * d.radius, by = p.y - 15 + Math.sin(a) * d.radius * 0.72;
            for (let k = 0; k < combat.count; k++) {
              const t = combat.list[k];
              if (!isEnemy(t) || !cooled(t)) continue;
              if (!within(t, bx, by, 5, 4)) continue;
              combat.center(t, c2);
              cool(t, d.every);
              if (tickHit(t, d.attacks[0], c2[0] >= p.x ? 1 : -1, pid, d.id, bx, by) > 0) { stats.orbitHits++; play('orbit_cut', bx, by, 0.6); }
            }
            if ((b === 0 || (tick & 1) === 0) && onLight) light(bx, by, 22, d.ramp, 0.9, 1);
            if ((tick & 1) === 0) beam(bx, by, p.x + Math.cos(a - 0.4) * d.radius, p.y - 15 + Math.sin(a - 0.4) * d.radius * 0.72, d.ramp, 1, 2);
          }
          if (cutShots(p.x, p.y - 15, d.cut) > 0) { play('orbit_cut', p.x, p.y - 15, 1); if (vfx) vfx.glint(p.x, p.y - 15, 16, ramp(d.ramp), 6, 4); }
        }
      }
      // ---- shock tether
      if (tether.on) {
        const d = tether.def;
        tether.life -= dt; tether.t++;
        const hx = p.x + p.facing * 6, hy = p.y - 16;
        if (!isEnemy(tether.target)) tether.target = tether.life > 0.3 ? nearest(hx, hy, d.range, 0, true) : -1;
        if (tether.life <= 0 || p.dead || tether.target < 0) tether.on = false;
        else {
          combat.center(tether.target, c2);
          const tx = c2[0], ty = c2[1];
          if (Math.hypot(tx - hx, ty - hy) > d.breakRange) tether.on = false;
          else {
            if (tether.t % d.tickEvery === 0) { if (tickHit(tether.target, d.attacks[0], tx >= hx ? 1 : -1, pid, d.id, tx, ty) > 0) play('tether_zap', tx, ty, 0.5); }
            const arc = itemAttack(d.id, 'arc');
            for (let k = 0; k < combat.count; k++) {
              const t = combat.list[k];
              if (!isEnemy(t) || t === tether.target || !cooled(t)) continue;
              combat.center(t, d2);
              const hw = isBoss(t) ? 24 : 7, hh = isBoss(t) ? 32 : 14;
              if (segmentRect(hx, hy, tx, ty, d2[0] - hw, d2[1] - hh, hw * 2, hh * 2) < 0) continue;
              cool(t, 24);
              if (tickHit(t, arc, d2[0] >= hx ? 1 : -1, pid, d.id, d2[0], d2[1]) > 0) { stats.arcs++; play('tether_zap', d2[0], d2[1], 0.8); }
            }
            let px = hx, py = hy;
            for (let s = 1; s <= 4; s++) { const u = s / 4, j = s === 4 ? 0 : ((tick + s * 3) % 5) - 2; const nx = hx + (tx - hx) * u, ny = hy + (ty - hy) * u + j * 2; beam(px, py, nx, ny, d.ramp, tether.t % d.tickEvery < 4 ? 2 : 1, 2); px = nx; py = ny; }
            light((hx + tx) / 2, (hy + ty) / 2, 56, d.ramp, 1.2, 1);
          }
        }
      }
      // ---- stasis field
      if (stasis.on) {
        stasis.life -= dt; stasis.t++;
        light(stasis.x, stasis.y, stasis.def.radius * 1.2, stasis.def.ramp, 0.75, 1);
        if (stasis.life <= 0) { stasis.on = false; if (vfx) vfx.burst(stasis.x, stasis.y, stasis.def.radius, ramp(stasis.def.ramp), 8); play('ui_move', stasis.x, stasis.y, 0.6); }
      }
      // ---- siphon pylon
      if (siphon.on) {
        const d = siphon.def;
        siphon.life -= dt; siphon.t++;
        const sx = siphon.x, sy = siphon.y - 20;
        light(sx, sy, 40, d.ramp, 0.9, 1);
        if (siphon.t % d.every === 0) {
          let taken = 0, drained = 0;
          for (let k = 0; k < combat.count && taken < d.targets; k++) {
            const t = combat.list[k];
            if (!isEnemy(t)) continue;
            combat.center(t, c2);
            const dx = c2[0] - sx, dy = c2[1] - sy, r = d.radius + (isBoss(t) ? 24 : 0);
            if (dx * dx + dy * dy > r * r) continue;
            const tx = c2[0], ty = c2[1];
            const dealt = tickHit(t, d.attacks[0], dx >= 0 ? 1 : -1, pid, d.id, tx, ty);
            if (dealt <= 0) continue;
            taken++; drained += dealt;
            beam(tx, ty, sx, sy, 'danger_red', 2, 9);
          }
          const hx = p.x - sx, hy = p.y - 15 - sy;
          if (drained > 0 && hx * hx + hy * hy <= (d.radius + 20) * (d.radius + 20) && !p.dead) {
            const h = Math.min(drained * d.heal, d.healCap - siphon.healed, p.maxHp - p.hp);
            if (h > 0) { p.heal(h); siphon.healed += h; stats.healed += h; beam(sx, sy, p.x, p.y - 15, d.ramp, 2, 10); if (vfx) vfx.glint(p.x, p.y - 30, 8, ramp(d.ramp), 8, 4); }
          }
          if (taken) play('siphon_pulse', sx, sy, 0.7);
          if (vfx) vfx.glint(sx, sy, 9, ramp(d.ramp), 6, 0);
        }
        if (siphon.life <= 0) { siphon.on = false; if (vfx) vfx.burst(sx, sy, 16, ramp(d.ramp), 6); }
      }
    },

    /** fn(kind, x, y, angle, facing, glow 0..1) per thing to draw (rigs: game/gearrigs.js). */
    forEachDraw(fn) {
      for (let i = 0; i < MAX_JAWS; i++) if (jaws.on[i]) fn(jaws.shut[i] > 0 ? 'jaws_shut' : 'jaws_open', jaws.x[i], jaws.y[i], 0, 1, jaws.shut[i] > 0 ? 1 : jaws.age[i] * 60 >= jaws.def[i].armTicks ? 0.6 : 0.2);
      if (well.on) fn('well', well.x, well.y, tick * 0.22, 1, 1);
      if (siphon.on) fn('pylon', siphon.x, siphon.y, 0, 1, siphon.life < 1.2 ? (tick >> 3) & 1 : 1);
      if (stasis.on) fn('dome', stasis.x, stasis.y, 0, 1, stasis.life < 1 ? (tick >> 3) & 1 : 1);
      if (tether.on && isEnemy(tether.target)) { combat.center(tether.target, v3); fn('node', v3[0], v3[1], tick * 0.3, 1, 1); }
      if (hook.state) fn('hookhead', hook.x, hook.y, hook.state === 2 && hero ? Math.atan2(hook.y - (hero.y - 15), hook.x - hero.x) : Math.atan2(hook.vy, hook.vx), 1, 1);
      if (orbit.on && hero) for (let b = 0; b < orbit.def.blades; b++) { const a = orbit.t * 7 + b * Math.PI * 2 / orbit.def.blades; fn('blade', hero.x + Math.cos(a) * orbit.def.radius, hero.y - 15 + Math.sin(a) * orbit.def.radius * 0.72, tick * 0.5, 1, 1); }
      if (decoy.on) fn('decoy', decoy.x, decoy.y, 0, decoy.facing, decoy.flash > 0 || (decoy.life < 1.2 && (tick >> 2) & 1) ? 1 : 0.5);
      gear.forEachHeld(fn);
    },
    /** What the hero holds, for the items whose shape is the point: the pike, the maul, the second fang, a raised shield. */
    forEachHeld(fn) {
      const p = hero;
      if (!p || p.dead || !animator || attachHand < 0) return;
      const w = p.weapons, f = p.facing;
      if (w.ranged && w.ranged.type === 'shield' && p.shieldRaised) fn(w.ranged.id === 'mirror_guard' ? 'shield_mirror' : 'shield_ram', p.x + f * 11, p.y - 14, 0, f, p.parryOpen ? 1 : 0.5);
      if (p.combo < 0 || !w.melee) return;
      const id = w.melee.id;
      if (id !== 'longshore_pike' && id !== 'piledriver' && id !== 'twin_fangs' && id !== 'cable_whip') return;
      animator.attachPos(attachHand, v2);
      const hx = v2[0], hy = v2[1];
      animator.attachPos(attachTip, v3);
      const ang = Math.atan2(v3[1] - hy, v3[0] - hx);
      if (id === 'longshore_pike') fn('held_pike', hx + f * (p.hitActive ? 12 : -4), p.y - 16, f > 0 ? 0 : Math.PI, 1, p.hitActive ? 1 : 0.5);
      else if (id === 'piledriver') fn('held_maul', hx, hy, ang, 1, p.hitActive ? 1 : 0.4);
      else if (id === 'twin_fangs') fn('held_fang', hx - f * 5, hy + 5, f > 0 ? (p.hitActive ? -0.5 : 0.5) : Math.PI - (p.hitActive ? -0.5 : 0.5), 1, 0.8);
      else fn('held_whip', hx, hy, ang, 1, 0.6);
    },

    clear() {
      jaws.on.fill(0); jaws.victim.fill(-1); jaws.shut.fill(0);
      well.on = decoy.on = orbit.on = tether.on = stasis.on = siphon.on = false;
      hook.state = 0; flurry.left = 0; pqN = 0; cdId.fill(-1); fangCount = 0;
      for (const k in stats) if (typeof stats[k] === 'number') stats[k] = 0;
      for (const k in stats.casts) stats.casts[k] = 0;
      for (const k in stats.byItem) stats.byItem[k] = 0;
    },
  };
  return gear;
}
