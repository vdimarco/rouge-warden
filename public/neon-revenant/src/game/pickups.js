// game/pickups.js: things on the floor the player walks into. Lane L.
//
// Kinds (contracts.PICKUP) and what they do on collect:
//   BITS    run.gold += amount                      magnet
//   CELL    run.cells += amount (Neural Cells)      magnet
//   ENERGY  player.energy += amount, capped         magnet
//   MEDKIT  run.flask += amount, capped; when the medkit is full it heals 20% instead
//   FOOD    player.hp += amount, capped
//   CHIP    stat chip; amount = SCROLL colour       run.scrolls[colour]++, then deps.applyScroll
//   RUNE    amount = RUNE bit                       meta.grantRune, player.abilities |= bit
//   WEAPON, SKILL  amount = item id                 deps.onItem(kind, amount)
//
// A pickup pops out, falls, bounces once or twice on tiles and rests. Magnet kinds fly to the
// player once he is within PICKUP_TUNE.magnetRadius; the others need a touch.
// One SoA pool, dense rows 0 .. count - 1, no allocation after creation. Positions are the
// pickup centre in world px.
//
// Deviation from CONTRACTS: pickups are not rows of the world entity table (512 entities would
// not hold a few bursts of Bits). spawn() returns the pool row at spawn time, not a stable id.

import { createSoA } from '../core/pool.js';
import { TILE as TILE_PX, COMBAT, PLAYER } from '../config.js';
import { PICKUP, EVENT, TILE, SCROLL } from '../contracts.js';

export const PICKUP_TUNE = Object.freeze({
  capacity: 256,
  gravity: 760,           // px/s^2
  bounce: 0.38,
  restSpeed: 40,          // below this a bounce becomes rest
  friction: 0.82,         // vx per bounce
  magnetRadius: 56,       // px, from the player's centre
  magnetDelay: 0.35,      // s after spawn before the magnet or a touch works
  magnetAccel: 1600,
  magnetMaxSpeed: 340,
  collectRadius: 9,       // px, magnet kinds
  touchPad: 3,            // px added around the player box for touch kinds
  popSpeedX: 70, popSpeedY: 150,
  medkitHealFraction: 0.2,       // wave 1A: was 0.3
  // Wave 1A (danger pass): enemy food drops are rarer and smaller (were 5% for 15% of max health).
  foodChance: 0.03,
  foodFraction: 0.1,
});

const MAGNET = new Uint8Array(16);
MAGNET[PICKUP.BITS] = 1; MAGNET[PICKUP.CELL] = 1; MAGNET[PICKUP.ENERGY] = 1;

const F_REST = 1, F_PULL = 2;

/**
 * @param {object} world   game/world.js world; this sets world.pickups
 * @param {{bus?: {emit: Function}, stream?: {u32: () => number}, seed?: number, capacity?: number,
 *          applyScroll?: (player:object, colour:number) => void,
 *          onItem?: (kind:number, amount:number, x:number, y:number) => void,
 *          meta?: object}} [deps]
 */
export function createPickups(world, deps) {
  const d = deps || {};
  const bus = d.bus || (world && world.bus) || null;
  const T = PICKUP_TUNE;
  const soa = createSoA(d.capacity || T.capacity, {
    x: 'f32', y: 'f32', vx: 'f32', vy: 'f32', age: 'f32', amount: 'i32', kind: 'u8', flags: 'u8',
  });
  const rs = new Uint32Array(1);
  rs[0] = ((d.seed === undefined ? 0x2f6b8c1d : d.seed) >>> 0) || 1;
  function rnd() {
    if (d.stream) return (d.stream.u32() >>> 8) * (1 / 16777216);
    rs[0] ^= rs[0] << 13; rs[0] ^= rs[0] >>> 17; rs[0] ^= rs[0] << 5;
    return (rs[0] >>> 8) * (1 / 16777216);
  }

  function collect(i, player, run) {
    const k = soa.kind[i], n = soa.amount[i];
    if (k === PICKUP.BITS) { if (run) run.gold += pickups.bitsMul === 1 ? n : Math.round(n * pickups.bitsMul); }
    else if (k === PICKUP.CELL) { if (run) run.cells += n; }
    else if (k === PICKUP.ENERGY) {
      if (player) {
        const e = (player.energy || 0) + n;
        player.energy = e > COMBAT.energyPips ? COMBAT.energyPips : e;
        if (bus) bus.emit(EVENT.ENERGY, player.id === undefined ? -1 : player.id, n, player.energy, 0);
      }
    } else if (k === PICKUP.MEDKIT) {
      if (run && run.flask < run.flaskMax) run.flask = Math.min(run.flaskMax, run.flask + n);
      else if (player) player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * T.medkitHealFraction));
    } else if (k === PICKUP.FOOD) {
      if (player) player.hp = Math.min(player.maxHp, player.hp + n);
    } else if (k === PICKUP.CHIP) {
      const c = n === SCROLL.PURPLE || n === SCROLL.GREEN ? n : SCROLL.RED;
      if (run) run.scrolls[c]++;
      if (d.applyScroll) d.applyScroll(player, c);
      else if (player) {
        const add = Math.round(COMBAT.playerHp * COMBAT.chipHpBonus);
        player.maxHp += add; player.hp += add;
      }
    } else if (k === PICKUP.RUNE) {
      const meta = d.meta || (run && run.meta) || null;
      if (meta) meta.grantRune(n);
      if (player) player.abilities = (player.abilities || 0) | n;
      if (bus) bus.emit(EVENT.RUNE, n, 0, 0, 0);
    } else if (d.onItem) d.onItem(k, n, soa.x[i], soa.y[i]);
    pickups.collected++;
    if (bus) bus.emit(EVENT.PICKUP, k, n, soa.x[i], soa.y[i]);
  }

  const pickups = {
    /** Lane LOOT (Mag Coil augment): magnet radius multiplier and Bits multiplier. */
    magnetScale: 1, bitsMul: 1,
    soa,
    /** Collected since creation (all kinds). */
    collected: 0,
    get count() { return soa.count; },
    get dropped() { return soa.dropped; },

    /**
     * @param {number} kind    contracts.PICKUP
     * @param {number} amount  value, colour, rune bit or item id (see the table at the top)
     * @returns {number} pool row, or -1 when the pool is full
     */
    spawn(kind, x, y, amount, vx, vy) {
      const i = soa.alloc();
      if (i < 0) return -1;
      soa.kind[i] = kind; soa.x[i] = x; soa.y[i] = y;
      soa.amount[i] = amount === undefined ? 1 : amount;
      soa.vx[i] = vx === undefined ? (rnd() * 2 - 1) * T.popSpeedX : vx;
      soa.vy[i] = vy === undefined ? -T.popSpeedY * (0.6 + 0.4 * rnd()) : vy;
      return i;
    },

    /** `total` split over `pieces` pickups that pop out in a fan. */
    burst(kind, x, y, total, pieces) {
      if (total <= 0) return;
      if (pieces > total) pieces = total;
      if (pieces < 1) pieces = 1;
      const each = Math.floor(total / pieces);
      let rest = total - each * pieces;
      for (let p = 0; p < pieces; p++) {
        const a = each + (rest > 0 ? 1 : 0);
        if (rest > 0) rest--;
        pickups.spawn(kind, x, y, a);
      }
    },

    /**
     * Standard enemy drop. depth = biome depth (0..3).
     * Bits always; a Neural Cell 35% of the time (elites: 3 to 5); energy 8%; food 3% (PICKUP_TUNE).
     */
    dropFromEnemy(x, y, elite, depth) {
      const bits = (elite ? 30 : 6) + depth * 3 + Math.floor(rnd() * 5);
      pickups.burst(PICKUP.BITS, x, y, bits, elite ? 6 : 3);
      if (elite) pickups.burst(PICKUP.CELL, x, y, 3 + Math.floor(rnd() * 3), 3);
      else if (rnd() < 0.35) pickups.spawn(PICKUP.CELL, x, y, 1);
      const r = rnd();
      if (r < 0.08) pickups.spawn(PICKUP.ENERGY, x, y, 1);
      else if (r < 0.08 + T.foodChance) pickups.spawn(PICKUP.FOOD, x, y, Math.round(COMBAT.playerHp * T.foodFraction));
    },

    /**
     * One tick. (px, py) is the player's bottom centre; pass player = null to run physics only.
     * @param {number} dt
     * @param {object|null} player  { id, hp, maxHp, energy, abilities }
     * @param {object|null} run     { gold, cells, flask, flaskMax, scrolls }
     * @param {object|null} tiles   physics/tiles.js tiles of the loaded room
     */
    update(dt, player, px, py, run, tiles) {
      const cy = py - PLAYER.colliderH * 0.5;
      const hw = PLAYER.colliderW * 0.5 + T.touchPad;
      const mr = T.magnetRadius * pickups.magnetScale, r2 = mr * mr, c2 = T.collectRadius * T.collectRadius;
      for (let i = soa.count - 1; i >= 0; i--) {
        const age = soa.age[i] + dt;
        soa.age[i] = age;
        const ready = player !== null && age >= T.magnetDelay;
        let x = soa.x[i], y = soa.y[i], vx = soa.vx[i], vy = soa.vy[i], f = soa.flags[i];
        const dx = px - x, dy = cy - y;
        const dist2 = dx * dx + dy * dy;

        if (ready && MAGNET[soa.kind[i]]) {
          if (dist2 <= c2) { collect(i, player, run); soa.free(i); continue; }
          if (dist2 <= r2 || (f & F_PULL)) {
            // Fly to the player through anything; once pulled it stays pulled.
            const inv = 1 / Math.sqrt(dist2);
            vx += dx * inv * T.magnetAccel * dt; vy += dy * inv * T.magnetAccel * dt;
            const sp = Math.sqrt(vx * vx + vy * vy);
            if (sp > T.magnetMaxSpeed) { vx *= T.magnetMaxSpeed / sp; vy *= T.magnetMaxSpeed / sp; }
            // Steer: drop the sideways part so it cannot orbit.
            const along = (vx * dx + vy * dy) * inv;
            vx = vx * 0.8 + dx * inv * along * 0.2; vy = vy * 0.8 + dy * inv * along * 0.2;
            x += vx * dt; y += vy * dt;
            soa.x[i] = x; soa.y[i] = y; soa.vx[i] = vx; soa.vy[i] = vy; soa.flags[i] = F_PULL;
            continue;
          }
        } else if (ready) {
          const top = py - PLAYER.colliderH - T.touchPad;
          if (x >= px - hw && x <= px + hw && y >= top && y <= py + T.touchPad) { collect(i, player, run); soa.free(i); continue; }
        }

        if (f & F_REST) continue;
        if (!tiles) { soa.vx[i] = 0; soa.vy[i] = 0; soa.flags[i] = f | F_REST; continue; }
        vy += T.gravity * dt;
        // Horizontal, then vertical; the pickup is a point 2 px above its rest line.
        let nx = x + vx * dt;
        if (tiles.solidAt(nx, y)) { nx = x; vx = -vx * T.bounce; }
        let ny = y + vy * dt;
        if (vy > 0) {
          const foot = ny + 2;
          const t = tiles.atPx(nx, foot);
          const lineY = Math.floor(foot / TILE_PX) * TILE_PX;
          const hit = t === TILE.SOLID || t === TILE.BREAKABLE || ((t === TILE.ONEWAY) && y + 2 <= lineY);
          if (hit) {
            ny = lineY - 2;
            if (vy < T.restSpeed * 2) { vy = 0; vx = 0; f |= F_REST; }
            else { vy = -vy * T.bounce; vx *= T.friction; }
          }
        } else if (tiles.solidAt(nx, ny - 2)) { ny = y; vy = 0; }
        soa.x[i] = nx; soa.y[i] = ny; soa.vx[i] = vx; soa.vy[i] = vy; soa.flags[i] = f;
      }
    },

    /** fn(kind, x, y, amount, age) for every live pickup (drawing, tests). */
    forEach(fn) {
      for (let i = 0; i < soa.count; i++) fn(soa.kind[i], soa.x[i], soa.y[i], soa.amount[i], soa.age[i]);
    },

    /** Room swap, leaving: move what is on the floor into state.pickups and empty the pool. */
    stash(state) {
      const out = state.pickups;
      out.length = 0;
      for (let i = 0; i < soa.count; i++) out.push(soa.kind[i], soa.amount[i], soa.x[i], soa.y[i]);
      soa.clear();
    },

    /** What is on the floor now, in stash() form, without taking it (run saves). */
    snapshot() {
      const out = [];
      for (let i = 0; i < soa.count; i++) out.push(soa.kind[i], soa.amount[i], Math.round(soa.x[i]), Math.round(soa.y[i]));
      return out;
    },

    /** Room swap, arriving: put back what stash() stored. They come back at rest. */
    restore(state) {
      soa.clear();
      const src = state.pickups;
      for (let o = 0; o + 3 < src.length; o += 4) {
        const i = soa.alloc();
        if (i < 0) break;
        soa.kind[i] = src[o]; soa.amount[i] = src[o + 1]; soa.x[i] = src[o + 2]; soa.y[i] = src[o + 3];
        soa.age[i] = T.magnetDelay; soa.flags[i] = F_REST;
      }
      src.length = 0;
    },

    clear() { soa.clear(); },
  };
  if (world) world.pickups = pickups;
  return pickups;
}

/** CONTRACTS form. Needs createPickups(world, ...) to have run. payload = amount. */
export function spawnPickup(world, kind, x, y, payload) {
  return world.pickups ? world.pickups.spawn(kind, x, y, payload) : -1;
}

/**
 * CONTRACTS form: updatePickups(dt, player). The player's position is read from the world
 * entity (world.x, world.y of player.id), so the player lane must keep that in step.
 */
export function updatePickups(dt, player, world, run, tiles) {
  const w = world || (player && player.world) || null;
  if (!w || !w.pickups) return;
  const id = player ? player.id : -1;
  if (id >= 0 && w.alive[id]) w.pickups.update(dt, player, w.x[id], w.y[id], run || null, tiles || null);
  else w.pickups.update(dt, null, 0, 0, run || null, tiles || null);
}
