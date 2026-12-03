// game/skills.js: the active skills other than the grenade. Lane LOOT.
//
//   const skills = createSkills({ combat, sound(name, x, y, gain), onLight(x, y, r, R, G, B, i, ticks), camera })
//   skills.setRoom(tiles, vfx)          the room's REAL collision (shots, mines and waves stop on it) and this load's vfx
//   skills.cast(def, player) -> bool    player.js useSkill() calls this for every type but 'thrown'
//   skills.update(dt, player)           once per tick, after combat.resolve (TIMEGROUP.WORLD dt; 0 freezes)
//   skills.forEachDraw(fn)              fn(kind, x, y, facing, glow) per thing to draw: 'drone' | 'mine'
//   skills.clear()                      room swap or new run: everything lapses
//   skills.serialize() / restore(o)     not needed: nothing here outlives a room
//
// Types (src/data/weapons/<id>.json, field "type"):
//   emp     ring of static around the hero: combat.explosion with a stun (the attack's "stun" ticks)
//   drone   an ally drone at the hero's shoulder for lifeTime s, a hitscan at the nearest enemy in sight
//   blink   the hero jumps `distance` px forward (stopped by walls), cutting what he passes; i-frames
//   mine    a mine on the floor under the hero; armed after armTicks; an enemy within `trigger` sets it off
//   wave    a wall of fire along the floor; burns what it touches once, then keeps burning it
// Every hit is the hero's (owner = player.id): rally, lifesteal, OVERDRIVE charge and kill credit all work.
// Deterministic: no randomness; everything follows the tick. Allocation only in createSkills().

import { TEAM, DMG_FLAG, TILE } from '../contracts.js';
import { TILE as TS } from '../config.js';

const MAX_MINES = 3, MAX_WAVES = 3, MAX_BURNS = 24, WAVE_SEEN = 16;
const BURN_EVERY = 20;               // ticks between burn ticks
const DRONE_BOB = 0.12;              // rad per tick of the hover bob

export function createSkills(deps) {
  const combat = deps.combat;
  const sound = deps.sound || null, onLight = deps.onLight || null;
  let tiles = null, vfx = null;
  const ray = new Float32Array(4);

  // ---- drone (one)
  const drone = { on: false, t: 0, life: 0, fire: 0, x: 0, y: 0, facing: 1, def: null, shots: 0 };
  // ---- mines
  const mx = new Float32Array(MAX_MINES), my = new Float32Array(MAX_MINES), mAge = new Float32Array(MAX_MINES);
  const mOn = new Uint8Array(MAX_MINES), mDef = new Array(MAX_MINES).fill(null), mOrder = new Int32Array(MAX_MINES);
  let mineSeq = 0;
  // ---- waves
  const wx = new Float32Array(MAX_WAVES), wy = new Float32Array(MAX_WAVES), wDir = new Int8Array(MAX_WAVES), wT = new Float32Array(MAX_WAVES);
  const wOn = new Uint8Array(MAX_WAVES), wDef = new Array(MAX_WAVES).fill(null);
  const wSeen = new Int32Array(MAX_WAVES * WAVE_SEEN), wSeenN = new Uint8Array(MAX_WAVES);
  let curWave = 0;
  const skipSeen = (id) => { const s = curWave * WAVE_SEEN, n = wSeenN[curWave]; for (let k = 0; k < n; k++) if (wSeen[s + k] === id) return true; return false; };
  // ---- burns
  const bId = new Int32Array(MAX_BURNS).fill(-1), bLeft = new Int16Array(MAX_BURNS), bDmg = new Float32Array(MAX_BURNS), bOwner = new Int32Array(MAX_BURNS);
  let blinkX0 = 0;
  const blinkSkip = () => false;

  function play(name, x, y, gain) { if (sound && name) sound(name, x, y, gain === undefined ? 1 : gain); }
  function ramp(def) { return vfx && vfx.ramps ? (vfx.ramps[def.ramp] || 0) : 0; }

  /** y of the floor (top of the first solid or one-way cell) at or below world y in column x, or -1. */
  function floorBelow(x, y) {
    if (!tiles) return y;
    const tx = Math.floor(x / TS);
    for (let ty = Math.floor((y - 1) / TS); ty < tiles.h; ty++) {
      const c = tiles.at(tx, ty);
      if (c === TILE.SOLID || c === TILE.BREAKABLE || c === TILE.ONEWAY || (c === TILE.LADDER && tiles.onewayCell(tx, ty))) return ty * TS;
      if (ty * TS > y + 12 * TS) break;
    }
    return -1;
  }

  /** Nearest live enemy in sight of (x, y) within range: id or -1; nearestX/Y hold its centre. */
  const near = new Float32Array(2);
  function nearestEnemy(x, y, range) {
    let best = -1, bd = range * range;
    const list = combat.list, n = combat.count;
    for (let i = 0; i < n; i++) {
      const t = list[i];
      if (!combat.alive[t] || combat.team[t] !== TEAM.ENEMY) continue;
      combat.center(t, near);
      const dx = near[0] - x, dy = near[1] - y, d = dx * dx + dy * dy;
      if (d >= bd) continue;
      if (tiles && tiles.rayDDA(x, y, near[0], near[1], ray)) continue;
      bd = d; best = t; nx = near[0]; ny = near[1];
    }
    return best;
  }
  let nx = 0, ny = 0;

  function addBurn(target, owner, dmg, ticks) {
    let slot = -1;
    for (let k = 0; k < MAX_BURNS; k++) { if (bId[k] === target) { slot = k; break; } if (slot < 0 && bId[k] < 0) slot = k; }
    if (slot < 0) return;
    bId[slot] = target; bLeft[slot] = ticks; bDmg[slot] = dmg; bOwner[slot] = owner;
  }

  const skills = {
    drone,
    get mines() { let n = 0; for (let i = 0; i < MAX_MINES; i++) n += mOn[i]; return n; },
    get waves() { let n = 0; for (let i = 0; i < MAX_WAVES; i++) n += wOn[i]; return n; },
    get burns() { let n = 0; for (let i = 0; i < MAX_BURNS; i++) if (bId[i] >= 0) n++; return n; },
    /** Counters for tests: casts by type. */
    casts: { emp: 0, drone: 0, blink: 0, mine: 0, wave: 0 },
    /** Lane ARSENAL: game/arsenal.js, set by main.js; casts the skill types this file does not know. */
    arsenal: null,
    /** Lane ITEMS2: game/gear.js, casts the skill types neither this file nor the arsenal knows. */
    gear: null,

    setRoom(t, v) { tiles = t; vfx = v; },

    cast(def, p) {
      const x = p.x, y = p.y, f = p.facing;
      switch (def.type) {
        case 'emp': {
          const cy = y - 13;
          combat.explosion(x, cy, def.radius, def.attacks[0], TEAM.PLAYER, p.id);
          if (vfx) vfx.burst(x, cy, def.radius, ramp(def), 14);
          if (deps.camera) deps.camera.shake(0.25);
          play(def.sound, x, cy, 1);
          break;
        }
        case 'drone': {
          const wasOn = drone.on;
          drone.on = true; drone.def = def; drone.life = def.lifeTime; drone.fire = 0.3; drone.t = 0;
          if (!wasOn) { drone.x = x - f * 14; drone.y = y - 38; }
          drone.facing = f;
          if (vfx) vfx.burst(drone.x, drone.y, 18, ramp(def), 8);
          play('ui_select', x, y, 0.8);
          break;
        }
        case 'blink': {
          blinkX0 = x;
          const moved = p.blinkBy(f * def.distance);
          const x1 = blinkX0 + moved;
          p.protect(def.iframes || 0.3);
          const lo = Math.min(blinkX0, x1) - 6, w = Math.abs(moved) + 12;
          combat.hitRect(p.id, lo, y - 28, w, 28, def.attacks[0], f, blinkSkip);
          if (vfx) {
            for (let k = 0; k <= 4; k++) vfx.glitchTrail(p.id, blinkX0 + moved * k / 4 - 9, y - 26, 18, 24);
            vfx.beam(blinkX0, y - 14, x1, y - 14, ramp(def), 1, 6);
            vfx.burst(x1, y - 14, 16, ramp(def), 6);
          }
          play(def.sound, x1, y - 14, 1);
          break;
        }
        case 'mine': {
          let slot = -1, oldest = -1;
          for (let i = 0; i < MAX_MINES; i++) { if (!mOn[i]) { slot = i; break; } if (oldest < 0 || mOrder[i] < mOrder[oldest]) oldest = i; }
          if (slot < 0) slot = oldest;
          const fx = x + f * 10, fy = floorBelow(fx, y);
          mx[slot] = fx; my[slot] = fy >= 0 ? fy : y; mAge[slot] = 0; mOn[slot] = 1; mDef[slot] = def; mOrder[slot] = ++mineSeq;
          play(def.sound, fx, y, 0.9);
          break;
        }
        case 'wave': {
          let slot = -1;
          for (let i = 0; i < MAX_WAVES; i++) if (!wOn[i]) { slot = i; break; }
          if (slot < 0) return false;
          const fx = x + f * 10, fy = floorBelow(fx, y);
          wx[slot] = fx; wy[slot] = fy >= 0 ? fy : y; wDir[slot] = f; wT[slot] = 0; wOn[slot] = 1; wDef[slot] = def; wSeenN[slot] = 0;
          if (deps.camera) deps.camera.shake(0.15);
          play(def.sound, fx, y, 1);
          break;
        }
        // Lane ARSENAL: the turret, the aegis and the razor fan live in game/arsenal.js.
        default: return !!((skills.arsenal && skills.arsenal.cast(def, p)) || (skills.gear && skills.gear.cast(def, p)));
      }
      skills.casts[def.type]++;
      return true;
    },

    update(dt, p) {
      if (dt <= 0) return;
      const pid = p ? p.id : -1;
      // drone: follows the hero's shoulder, bobbing; shoots the nearest enemy in sight
      if (drone.on) {
        drone.life -= dt; drone.t += 1;
        if (drone.life <= 0 || !p || p.dead) { drone.on = false; if (vfx && drone.def) vfx.burst(drone.x, drone.y, 12, ramp(drone.def), 6); }
        else {
          const tx = p.x - p.facing * 14, ty = p.y - 38 + Math.sin(drone.t * DRONE_BOB) * 3;
          drone.x += (tx - drone.x) * 0.15; drone.y += (ty - drone.y) * 0.15;
          drone.fire -= dt;
          if (drone.fire <= 0) {
            const def = drone.def, e = nearestEnemy(drone.x, drone.y, def.range);
            if (e >= 0) {
              drone.fire = def.fireEvery;
              const dx = nx - drone.x, dy = ny - drone.y, l = Math.sqrt(dx * dx + dy * dy) || 1;
              drone.facing = dx < 0 ? -1 : 1;
              combat.hitscan(pid, drone.x, drone.y, dx / l, dy / l, def.range, def.attacks[0], tiles);
              if (vfx) vfx.beam(drone.x, drone.y, combat.rayEnd[0], combat.rayEnd[1], ramp(def), 2, 3);
              drone.shots++;
              play(def.sound, drone.x, drone.y, 0.6);
            } else drone.fire = 0.1;
          }
          if (onLight) onLight(drone.x, drone.y, 40, 0.24, 1.0, 0.54, 0.8, 1);
        }
      }
      // mines: arm, wait, blow
      for (let i = 0; i < MAX_MINES; i++) {
        if (!mOn[i]) continue;
        const def = mDef[i];
        mAge[i] += dt;
        const armed = mAge[i] * 60 >= def.armTicks;
        let boom = mAge[i] >= def.lifeTime;
        if (armed && !boom) {
          const list = combat.list, n = combat.count;
          for (let k = 0; k < n && !boom; k++) {
            const t = list[k];
            if (!combat.alive[t] || combat.team[t] !== TEAM.ENEMY) continue;
            combat.center(t, near);
            if (Math.abs(near[0] - mx[i]) <= def.trigger + 6 && Math.abs(near[1] - (my[i] - 8)) <= def.trigger + 14) boom = true;
          }
        }
        if (boom) {
          mOn[i] = 0;
          combat.explosion(mx[i], my[i] - 6, def.radius, def.attacks[0], TEAM.PLAYER, pid);
          if (vfx) vfx.burst(mx[i], my[i] - 6, def.radius, ramp(def), 16);
          if (deps.camera) deps.camera.shake(0.2);
          play(def.blastSound, mx[i], my[i], 1);
        } else if (armed && onLight && ((mAge[i] * 60) | 0) % 30 < 6) onLight(mx[i], my[i] - 3, 24, 0.21, 0.84, 0.91, 0.9, 1);
      }
      // waves: run along the floor, stop at a wall or an edge
      for (let i = 0; i < MAX_WAVES; i++) {
        if (!wOn[i]) continue;
        const def = wDef[i], dir = wDir[i];
        wT[i] += dt;
        const nxp = wx[i] + dir * def.speed * dt;
        const wall = tiles && tiles.solidAt(nxp + dir * 6, wy[i] - 8);
        const fl = tiles ? tiles.at(Math.floor(nxp / TS), Math.floor((wy[i] + 2) / TS)) : TILE.SOLID;
        const edge = !(fl === TILE.SOLID || fl === TILE.BREAKABLE || fl === TILE.ONEWAY || fl === TILE.LADDER);
        if (wT[i] >= def.lifeTime || wall || edge) { wOn[i] = 0; continue; }
        wx[i] = nxp;
        curWave = i;
        const n = combat.hitRect(pid, wx[i] - 9, wy[i] - def.height, 18, def.height, def.attacks[0], dir, skipSeen);
        for (let k = 0; k < n; k++) {
          const t = combat.rectHits[k];
          if (wSeenN[i] < WAVE_SEEN) wSeen[i * WAVE_SEEN + wSeenN[i]++] = t;
          addBurn(t, pid, def.burnDamage, def.burnTicks);
        }
        if (vfx) for (let k = -2; k <= 2; k++) vfx.flame(wx[i] + k * 5 - dir * (k + 2) * 3, wy[i], dir * def.speed * 0.25, k === 0 ? 3 : 2);
      }
      // burns
      for (let k = 0; k < MAX_BURNS; k++) {
        const t = bId[k];
        if (t < 0) continue;
        if (!combat.alive[t]) { bId[k] = -1; continue; }
        bLeft[k]--;
        if (bLeft[k] % BURN_EVERY === 0) {
          combat.damage(t, bDmg[k], 0, 0, 0, DMG_FLAG.BURN | DMG_FLAG.NO_KNOCKBACK, bOwner[k]);
          if (vfx && combat.alive[t]) { combat.center(t, near); vfx.flame(near[0], near[1] + 6, 0, 2); }
        }
        if (bLeft[k] <= 0) bId[k] = -1;
      }
    },

    /** fn(kind, x, y, facing, glow 0..1) for the drone and each mine. */
    forEachDraw(fn) {
      if (drone.on) fn('drone', drone.x, drone.y, drone.facing, drone.life < 2 ? ((drone.t >> 3) & 1) : 1);
      for (let i = 0; i < MAX_MINES; i++) if (mOn[i]) fn('mine', mx[i], my[i], 1, mAge[i] * 60 >= mDef[i].armTicks ? ((((mAge[i] * 60) | 0) % 30) < 6 ? 1 : 0.35) : 0);
    },

    clear() {
      drone.on = false; drone.shots = 0; drone.x = drone.y = 0;
      mOn.fill(0); wOn.fill(0); bId.fill(-1);
    },
  };
  return skills;
}
