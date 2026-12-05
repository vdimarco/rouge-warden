// game/ai.js (lane J): the shared enemy state machine.
//
// One SoA store of enemies, one update per tick. Every type runs the same states:
//   IDLE, PATROL, NOTICE, CHASE (aggro), TELEGRAPH, ATTACK, RECOVER, HURT, STAGGER, DEAD.
// A type differs only by the numbers in its EnemyDef (game/enemies.js, data/enemies/*.json).
//
// Fairness rules enforced here (config.ENEMY, SYNTHESIS 6.2):
//   - attack tokens: 2 melee + 1 ranged, and never more than `maxAttackers` (2) at once.
//     A token is held from the start of the wind-up to the start of RECOVER. While a melee enemy
//     is closing on the target, a ranged one may not take the second token, so two melee
//     enemies can attack together.
//   - no attack starts while the enemy is outside the view, within 0.4 s of entering it,
//     or within 0.5 s of a room load.
//   - every attack has a wind-up, and `telegraph[slot]` is non-zero for all of it.
//   - shots fly at 120 to 200 px/s.
//
// Positions: an enemy is a physics actor (integer top-left box). "Feet" = bottom centre.
// World y is down. Nothing here allocates after createAI and spawn.

import { TILE as TS, DT, ENEMY, COMBAT, PLAYER } from '../config.js';
import { AI_STATE, EVENT, TEAM, ACTOR_FLAG, DMG_FLAG, FLOAT_TEXT, TIMEGROUP, TILE } from '../contracts.js';

/** FSM states. The first eight are contracts.AI_STATE; IDLE and HURT are lane J additions. */
export const AI = Object.freeze({ ...AI_STATE, IDLE: 8, HURT: 9 });
export const AI_NAMES = Object.freeze(['patrol', 'notice', 'chase', 'telegraph', 'attack', 'recover', 'stagger', 'dead', 'idle', 'hurt']);
/** How a type moves and keeps its distance. */
export const BEHAVIOUR = Object.freeze({ MELEE: 0, RANGED: 1, FLYER: 2, TURRET: 3, SWARM: 4 });
export const ATTACK_KIND = Object.freeze({ MELEE: 0, BURST: 1, HITSCAN: 2 });
export const TOKEN = Object.freeze({ NONE: 0, MELEE: 1, RANGED: 2 });
/** Clip the rig should show; index into the names every enemy rig provides. */
export const ENEMY_CLIP = Object.freeze({ IDLE: 0, WALK: 1, WINDUP: 2, ATTACK: 3, HURT: 4, DEATH: 5 });
export const ENEMY_CLIP_NAMES = Object.freeze(['idle', 'walk', 'windup', 'attack', 'hurt', 'death']);

const BIG = 1e9;
const SHOT_RADIUS = 2;
const SHOT_LIFE = 4;         // s
const POISE_REGEN = COMBAT.breachDecay;   // per s, after POISE_REGEN_DELAY without a hit
const POISE_REGEN_DELAY = 1.0;
const SEPARATE_REACH = 0.75;               // two enemies push apart while their centres are nearer than this x their mean width
const SEPARATE_SPEED = 90;                 // px/s at full overlap, shared between the two
const COUNTER_WINDOW = 0.7;              // s after a hit in which def.counterReach applies
const HOLD_RECOVER = 0.4;                // wave 1A: s an enemy whose wind-up a story line called off waits
const ELITE_ENRAGE_COOLDOWN = 0.6;        // cooldown multiplier below COMBAT.eliteBurstAt of max HP
const MELEE_NEAR_X = 56, MELEE_NEAR_Y = 28; // px: a melee enemy this close has first claim on a free token
const WADE_HOP = 250;                     // px/s: a ground enemy chasing through water jumps out of the pit

function approach(v, target, maxDelta) {
  if (v < target) { v += maxDelta; return v > target ? target : v; }
  v -= maxDelta; return v < target ? target : v;
}

/**
 * Where the segment (x0, y0)-(x1, y1) enters the rect, as t in 0..1, or -1 when it misses.
 * A segment that starts inside returns 0.
 */
export function segmentRect(x0, y0, x1, y1, rx, ry, rw, rh) {
  const dx = x1 - x0, dy = y1 - y0;
  let t0 = 0, t1 = 1;
  if (dx === 0) { if (x0 < rx || x0 > rx + rw) return -1; } else {
    let a = (rx - x0) / dx, b = (rx + rw - x0) / dx;
    if (a > b) { const s = a; a = b; b = s; }
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
    if (t0 > t1) return -1;
  }
  if (dy === 0) { if (y0 < ry || y0 > ry + rh) return -1; } else {
    let a = (ry - y0) / dy, b = (ry + rh - y0) / dy;
    if (a > b) { const s = a; a = b; b = s; }
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
    if (t0 > t1) return -1;
  }
  return t0;
}

/**
 * @param {object|null} world lane L entity store (game/world.js). Enemies get their id from
 *        world.create(kind, TEAM.ENEMY, actorId); world.x/y/w/h/hp are mirrored every tick; a death
 *        is recorded in world.roomState and reported to world.onKill; the slot is freed with
 *        world.destroy when the death clip ends. null: ids come from an internal counter (opts.entityBase).
 * @param {object} tiles physics/tiles.js Tiles of the loaded room (see ai.setTiles)
 * @param {object|null} spatial not read by the AI (the only target is the player); kept for the contract
 * @param {object|null} combat lane I (game/combat.js). Every enemy is registered as a target with a
 *        damage handler, so the player's hit windows reach it through combat. An enemy attack that
 *        lands goes through combat.projectileHit (dodge, parry, reflect) or, without it,
 *        combat.damage. null: only ai.onHitTarget and EVENT.HIT fire, and hits come in by ai.damage.
 * @param {object|null} bus core/events.js Bus
 * @param {{actors: object, solids?: object, stream?: {float: () => number}, vfx?: object,
 *          clock?: object, capacity?: number, shotCapacity?: number, maxAttackers?: number, entityBase?: number,
 *          seed?: number}} opts  `actors` (physics/actor.js) is required. `clock` (core/time.js): an enemy
 *          in hitstop (clock.dtFor(TIMEGROUP.ENEMY, id) === 0) skips its tick; ai.frozen[slot] says so.
 */
export function createAI(world, tiles, spatial, combat, bus, opts) {
  const o = opts || {};
  const actors = o.actors;
  if (!actors) throw new Error('createAI: opts.actors (physics/actor.js store) is required');
  const solids = o.solids || null;
  const vfx = o.vfx || null;
  const stream = o.stream || null;
  const cap = o.capacity || 64;
  const shotCap = o.shotCapacity || 96;
  const maxAttackers = o.maxAttackers === undefined ? 2 : o.maxAttackers;
  const dangerRamp = vfx && vfx.ramps ? vfx.ramps.danger_red : 18;
  let nextEntity = o.entityBase === undefined ? 16 : o.entityBase;

  // --- store -------------------------------------------------------------------------------
  const alive = new Uint8Array(cap);
  const defs = new Array(cap).fill(null);
  const eid = new Int32Array(cap).fill(-1);
  const actorId = new Int32Array(cap).fill(-1);
  const gen = new Uint32Array(cap);           // bumped on every spawn into the slot
  const state = new Uint8Array(cap);
  const seq = new Uint32Array(cap);           // bumped on every state entry
  const clip = new Uint8Array(cap);
  const stateT = new Float32Array(cap);       // s in the state
  const stateDur = new Float32Array(cap);     // s the state lasts (timed states)
  const facing = new Int8Array(cap);
  const hp = new Float32Array(cap), maxHp = new Float32Array(cap);
  const poise = new Float32Array(cap), sinceHit = new Float32Array(cap);
  const dmgMul = new Float32Array(cap);
  const elite = new Uint8Array(cap), enraged = new Uint8Array(cap);
  const attackIdx = new Int8Array(cap);
  const countering = new Uint8Array(cap);     // 1 while the current attack is a swing back after a hit
  const cooldown = new Float32Array(cap);
  const token = new Uint8Array(cap);
  const hitDone = new Uint8Array(cap);
  const burstLeft = new Int16Array(cap), burstN = new Int16Array(cap);
  const burstT = new Float32Array(cap);
  const aimX = new Float32Array(cap), aimY = new Float32Array(cap);
  const loseT = new Float32Array(cap);
  const viewT = new Float32Array(cap);
  const waitT = new Float32Array(cap);        // patrol pause / turn timer
  const patrolDir = new Int8Array(cap);
  const homeX = new Float32Array(cap), homeY = new Float32Array(cap);
  const grounded = new Uint8Array(cap);
  const wading = new Uint8Array(cap);         // 1 while hopping out of a water pit: keeps its forward speed
  const flash = new Uint8Array(cap);          // hit flash ticks left
  const telegraph = new Uint8Array(cap);      // emissive cue 0..255, non-zero for the whole wind-up
  const lastAttacker = new Int32Array(cap);
  // Hurtbox mirror for the spatial grid and for drawing. w = 0 marks a dead slot.
  const bx = new Float32Array(cap), by = new Float32Array(cap), bw = new Float32Array(cap), bh = new Float32Array(cap);
  const prevX = new Float32Array(cap), prevY = new Float32Array(cap);

  // --- shots (enemy bullets) ---------------------------------------------------------------
  const sAlive = new Uint8Array(shotCap);
  const sx = new Float32Array(shotCap), sy = new Float32Array(shotCap);
  const svx = new Float32Array(shotCap), svy = new Float32Array(shotCap);
  const sDmg = new Float32Array(shotCap), sLife = new Float32Array(shotCap);
  const sOwner = new Int32Array(shotCap), sMul = new Float32Array(shotCap);
  const sAtk = new Array(shotCap).fill(null);

  // --- shared scalars ----------------------------------------------------------------------
  const ray = new Float32Array(4);
  const tgt = new Float32Array(4);            // target box x, y, w, h
  const view = new Float32Array(4); view[0] = -BIG; view[1] = -BIG; view[2] = 2 * BIG; view[3] = 2 * BIG;
  const rs = new Uint32Array(1); rs[0] = ((o.seed === undefined ? 0x9e3779b9 : o.seed) >>> 0) || 1;
  let tgtAlive = false, playerId = -1, room = tiles;
  // Other lanes' per-entity arrays, when those lanes are wired.
  const wX = world && world.x && world.y && world.hp ? world.x : null, wY = wX ? world.y : null;
  const cStagger = combat && combat.stagger ? combat.stagger : null;
  const cFacing = combat && combat.facing ? combat.facing : null;
  const viaCombat = new Uint8Array(1);   // 1 while a combat handler is calling in: combat emits HURT and KILL itself
  const handlers = [];
  const rr = new Uint32Array(1);         // round-robin start slot of the update loop
  const clock = o.clock && o.clock.dtFor ? o.clock : null;
  const frozen = new Uint8Array(cap);    // 1 = skipped this tick (hitstop)

  function rnd() {
    if (stream) return stream.float();
    rs[0] ^= rs[0] << 13; rs[0] ^= rs[0] >>> 17; rs[0] ^= rs[0] << 5;
    return (rs[0] >>> 8) * (1 / 16777216);
  }
  function rrange(lo, hi) { return lo + (hi - lo) * rnd(); }

  const tokens = { melee: ENEMY.tokensMelee, ranged: ENEMY.tokensRanged };

  function inUse() { return (ENEMY.tokensMelee - tokens.melee) + (ENEMY.tokensRanged - tokens.ranged); }
  function takeToken(i, kind) {
    if (inUse() >= maxAttackers) return false;
    if (kind === TOKEN.MELEE) { if (tokens.melee <= 0) return false; tokens.melee--; }
    else { if (tokens.ranged <= 0 || (inUse() > 0 && meleeClosing())) return false; tokens.ranged--; }
    token[i] = kind;
    return true;
  }
  function releaseToken(i) {
    if (token[i] === TOKEN.MELEE) tokens.melee++;
    else if (token[i] === TOKEN.RANGED) tokens.ranged++;
    token[i] = TOKEN.NONE;
  }

  /** True when a melee or swarm enemy without a token is chasing close to the target. */
  function meleeClosing() {
    if (tokens.melee <= 0) return false;
    for (let j = 0; j < ai.count; j++) {
      if (!alive[j] || token[j] !== TOKEN.NONE || (state[j] !== AI.CHASE && state[j] !== AI.RECOVER)) continue;
      const b = defs[j].behaviour;
      if (b !== BEHAVIOUR.MELEE && b !== BEHAVIOUR.SWARM) continue;
      if (Math.abs(tcx() - cx(j)) < MELEE_NEAR_X && Math.abs(tcy() - cy(j)) < MELEE_NEAR_Y) return true;
    }
    return false;
  }

  function setState(i, s, dur) {
    state[i] = s; stateT[i] = 0; stateDur[i] = dur; seq[i]++;
    if (s !== AI.TELEGRAPH) telegraph[i] = 0;
  }

  // --- geometry helpers --------------------------------------------------------------------
  function cx(i) { const a = actorId[i]; return actors.x[a] + actors.w[a] * 0.5; }
  function cy(i) { const a = actorId[i]; return actors.y[a] + actors.h[a] * 0.5; }
  function feetY(i) { const a = actorId[i]; return actors.y[a] + actors.h[a]; }
  function eyeY(i) { const a = actorId[i]; const h = actors.h[a]; return actors.y[a] + (h > 12 ? 6 : h * 0.5); }
  function tcx() { return tgt[0] + tgt[2] * 0.5; }
  function tcy() { return tgt[1] + tgt[3] * 0.5; }

  function inView(i) {
    const a = actorId[i];
    return actors.x[a] < view[0] + view[2] && actors.x[a] + actors.w[a] > view[0] &&
           actors.y[a] < view[1] + view[3] && actors.y[a] + actors.h[a] > view[1];
  }

  /** Line of sight from the enemy's eye to the target's centre. */
  function los(i) { return !room.rayDDA(cx(i), eyeY(i), tcx(), tcy(), ray); }

  /** Vision box (ahead / behind / vertical) plus line of sight. An aggro enemy sees both ways. */
  function sees(i, aggro) {
    if (!tgtAlive) return false;
    const d = defs[i];
    const dx = (tcx() - cx(i)) * facing[i], dy = tcy() - cy(i);
    if (dy > d.visionVertical || dy < -d.visionVertical) return false;
    if (dx > d.visionAhead) return false;
    if (dx < -(aggro || d.visionOmni ? d.visionAhead : d.visionBehind)) return false;
    return los(i);
  }

  /** True when there is floor (solid or one-way top) under the leading foot one step ahead. */
  function groundAhead(i, dir) {
    const a = actorId[i];
    const lead = dir > 0 ? actors.x[a] + actors.w[a] + 2 : actors.x[a] - 3;
    const tx = Math.floor(lead / TS), ty = Math.floor((actors.y[a] + actors.h[a] + 1) / TS);
    return room.solidCell(tx, ty) || room.onewayCell(tx, ty);
  }
  function wallAhead(i, dir) { return actors.onWall(actorId[i], dir, room, solids); }

  /** Can i be pushed sideways? Not dead, fixed, frozen or hit back; a walker never off a ledge. */
  function pushable(i, dir) {
    if (!alive[i] || frozen[i] || state[i] === AI.DEAD || state[i] === AI.HURT || state[i] === AI.STAGGER || defs[i].fixed) return false;
    return defs[i].flying || !grounded[i] || groundAhead(i, dir);
  }

  /**
   * Gamedev cheatsheet (steering, separation): two enemies whose bodies overlap by more than a
   * quarter of their width push apart, harder the deeper, so a crowd reads as several bodies and
   * never stacks on one spot. Moves go through moveX, so walls still stop them.
   */
  function separate(dt) {
    const n = ai.count;
    for (let i = 0; i < n; i++) {
      if (!alive[i] || state[i] === AI.DEAD) continue;
      const ai_ = actorId[i];
      for (let j = i + 1; j < n; j++) {
        if (!alive[j] || state[j] === AI.DEAD) continue;
        const aj = actorId[j];
        const dy = cy(i) - cy(j), hh = (actors.h[ai_] + actors.h[aj]) * 0.5;
        if (dy > hh || dy < -hh) continue;
        const reach = (actors.w[ai_] + actors.w[aj]) * 0.5 * SEPARATE_REACH;
        let dx = cx(i) - cx(j);
        if (dx >= reach || dx <= -reach) continue;
        if (dx === 0) dx = (i & 1) ? 0.01 : -0.01;                       // same spot: split by slot
        const dir = dx > 0 ? 1 : -1;
        const push = SEPARATE_SPEED * (1 - Math.abs(dx) / reach) * dt;
        const pi = pushable(i, dir), pj = pushable(j, -dir);
        const share = pi && pj ? 0.5 : 1;
        if (pi) { actors.moveX(ai_, dir * push * share, room, solids); bx[i] = actors.x[ai_]; }
        if (pj) { actors.moveX(aj, -dir * push * share, room, solids); bx[j] = actors.x[aj]; }
      }
    }
  }
  /** Water at the feet row or one tile below, under the leading foot: a pit a ground enemy may wade. */
  function waterAhead(i, dir) {
    const a = actorId[i];
    const lead = dir > 0 ? actors.x[a] + actors.w[a] + 2 : actors.x[a] - 3;
    const tx = Math.floor(lead / TS), ty = Math.floor((actors.y[a] + actors.h[a] + 1) / TS);
    if (!room.at) return false;
    if (room.at(tx, ty) === TILE.WATER) return room.solidCell(tx, ty + 1) || room.at(tx, ty + 1) === TILE.WATER;
    return false;
  }
  function inWater(i) { const a = actorId[i]; return !!room.at && room.at(Math.floor(cx(i) / TS), Math.floor((actors.y[a] + actors.h[a] - 1) / TS)) === TILE.WATER; }

  /** A ground enemy may step in `dir`: on the floor, no wall, no ledge. */
  function canWalk(i, dir) { return grounded[i] === 1 && !wallAhead(i, dir) && groundAhead(i, dir); }

  /** Sets the wanted horizontal speed of a ground enemy; stops at walls and ledges. */
  function walk(i, dir, speed, dt) {
    const a = actorId[i], d = defs[i];
    let want = dir * speed;
    let ok = true;
    if (wading[i]) {
      if (!grounded[i]) { actors.vx[a] = approach(actors.vx[a], want, d.accel * dt); return true; }
      wading[i] = 0;
    }
    // Round 4, finding 16: a chasing enemy wades into a water pit and hops out on the far side.
    if (dir !== 0 && state[i] === AI.CHASE && grounded[i]) {
      if (inWater(i) && wallAhead(i, dir)) { actors.vy[a] = -WADE_HOP; actors.vx[a] = want; wading[i] = 1; grounded[i] = 0; return true; }
      if (!wallAhead(i, dir) && (waterAhead(i, dir) || inWater(i))) { actors.vx[a] = approach(actors.vx[a], want * 0.7, d.accel * dt); return true; }
    }
    if (dir !== 0 && !canWalk(i, dir)) { want = 0; ok = false; }
    actors.vx[a] = approach(actors.vx[a], want, d.accel * dt);
    return ok;
  }
  function brake(i, dt) {
    const a = actorId[i], d = defs[i];
    if (d.flying && state[i] !== AI.DEAD) { actors.vx[a] = approach(actors.vx[a], 0, d.accel * dt); actors.vy[a] = approach(actors.vy[a], 0, d.accel * dt); }
    else if (grounded[i]) actors.vx[a] = approach(actors.vx[a], 0, (state[i] === AI.HURT || state[i] === AI.STAGGER || state[i] === AI.DEAD ? COMBAT.knockFriction : d.accel) * dt);
  }
  function steer(i, wantVx, wantVy, dt) {
    const a = actorId[i], acc = defs[i].accel * dt;
    actors.vx[a] = approach(actors.vx[a], wantVx, acc);
    actors.vy[a] = approach(actors.vy[a], wantVy, acc);
  }
  function faceTarget(i) {
    const dx = tcx() - cx(i);
    if (dx > 2) facing[i] = 1; else if (dx < -2) facing[i] = -1;
  }
  function muzzleX(i, atk) { return cx(i) + facing[i] * atk.muzzleX; }
  function muzzleY(i, atk) { return feetY(i) + atk.muzzleY; }
  function aimAtTarget(i, atk) {
    const dx = tcx() - muzzleX(i, atk), dy = tcy() - muzzleY(i, atk);
    const l = Math.hypot(dx, dy);
    if (l > 0.001) { aimX[i] = dx / l; aimY[i] = dy / l; } else { aimX[i] = facing[i]; aimY[i] = 0; }
    if (atk.aimLevel) { // rifles fire along the floor: clamp the pitch
      const lim = atk.aimLevel;
      if (aimY[i] > lim) aimY[i] = lim; else if (aimY[i] < -lim) aimY[i] = -lim;
      const sgn = aimX[i] < 0 ? -1 : aimX[i] > 0 ? 1 : facing[i];
      aimX[i] = sgn * Math.sqrt(1 - aimY[i] * aimY[i]);
    }
  }

  // --- hits on the target ------------------------------------------------------------------
  /** An attack of `ownerEntity` touched the target at (x, y). Returns false when it was dodged or parried. */
  function hitTarget(ownerEntity, atk, mul, dirX, x, y) {
    if (ai.holdAttacks) { ai.hitsHeld++; return false; }     // wave 1A: nothing lands while a story line is up (a bolt fizzles)
    if (luring) { ai.gear.decoyHit(x, y); return true; }     // lane ITEMS2: the holo decoy takes it
    const amount = atk.damage * mul;
    let landed = true;
    if (combat && combat.projectileHit && playerId >= 0) landed = combat.projectileHit(ownerEntity, playerId, atk.hit, x, y, dirX) === 1;
    else if (combat && combat.damage) combat.damage(playerId, amount, dirX, atk.knockX, atk.knockY, atk.hit.flags, ownerEntity);
    else if (bus) bus.emit(EVENT.HIT, ownerEntity, playerId, atk.hit.hitKind, amount);
    if (ai.onHitTarget) ai.onHitTarget(ownerEntity, amount, dirX, atk.knockX, atk.knockY, atk.hit.flags, x, y);
    if (landed) ai.hitsLanded++;
    return landed;
  }

  function spawnShot(owner, x, y, vx, vy, atk, mul) {
    for (let s = 0; s < shotCap; s++) {
      if (sAlive[s]) continue;
      sAlive[s] = 1; sx[s] = x; sy[s] = y; svx[s] = vx; svy[s] = vy; sDmg[s] = atk.damage * mul; sLife[s] = SHOT_LIFE; sOwner[s] = owner; sMul[s] = mul; sAtk[s] = atk;
      if (s >= ai.shots.count) ai.shots.count = s + 1;
      ai.shots.active++;
      return s;
    }
    return -1;
  }
  function killShot(s) { sAlive[s] = 0; sAtk[s] = null; ai.shots.active--; }

  function stepShots(tickDt) {
    const n = ai.shots.count;
    for (let s = 0; s < n; s++) {
      if (!sAlive[s]) continue;
      const dt = ai.gear ? tickDt * ai.gear.timeScale(sx[s], sy[s], 1, -1) : tickDt;   // lane ITEMS2: the stasis field
      sLife[s] -= dt;
      if (sLife[s] <= 0) { killShot(s); continue; }
      const x0 = sx[s], y0 = sy[s], x1 = x0 + svx[s] * dt, y1 = y0 + svy[s] * dt;
      const wall = room.rayDDA(x0, y0, x1, y1, ray);
      const wallT = wall ? room.hitT : 2;
      const wx = ray[0], wy = ray[1];
      let t = -1;
      if (ai.gear && ai.gear.lureAt(x0, y0)) {                 // lane ITEMS2: a bolt that meets the decoy ends there
        const L = ai.gear.lureRect;
        const u = segmentRect(x0, y0, x1, y1, L[0] - SHOT_RADIUS, L[1] - SHOT_RADIUS, L[2] + 2 * SHOT_RADIUS, L[3] + 2 * SHOT_RADIUS);
        if (u >= 0 && u <= wallT) { ai.gear.decoyHit(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u); killShot(s); continue; }
      }
      if (tgtAlive) t = segmentRect(x0, y0, x1, y1, tgt[0] - SHOT_RADIUS, tgt[1] - SHOT_RADIUS, tgt[2] + 2 * SHOT_RADIUS, tgt[3] + 2 * SHOT_RADIUS);
      if (t >= 0 && t <= wallT) {
        const hx = x0 + (x1 - x0) * t, hy = y0 + (y1 - y0) * t;
        hitTarget(sOwner[s], sAtk[s], sMul[s], svx[s] < 0 ? -1 : 1, hx, hy);
        killShot(s);
        if (bus) bus.emit(EVENT.PROJECTILE_HIT, s, playerId, hx, hy);
        continue;
      }
      if (wall) {
        killShot(s);
        if (vfx) vfx.hitSpark(wx, wy, -svx[s], -svy[s], 1);
        if (bus) bus.emit(EVENT.PROJECTILE_HIT, s, -1, wx, wy);
        continue;
      }
      sx[s] = x1; sy[s] = y1;
      // Tracer: a short streak behind the bolt (lane M may draw ai.shots properly instead).
      if (vfx && ai.drawShots) vfx.beam(x1 - svx[s] * 0.06, y1 - svy[s] * 0.06, x1, y1, dangerRamp, 1, 1);
    }
  }

  // --- attacks -----------------------------------------------------------------------------
  /** First attack of the def that is in reach right now, or -1. */
  function pickAttack(i) {
    const d = defs[i];
    const adx = Math.abs(tcx() - cx(i)), dy = tcy() - cy(i);
    // Just hit: it swings back from further out, so an opening blow does not keep it out of reach.
    const extra = lastAttacker[i] >= 0 && sinceHit[i] < COUNTER_WINDOW ? d.counterReach : 0;
    for (let k = 0; k < d.attacks.length; k++) {
      const atk = d.attacks[k];
      if (adx > atk.range + extra || adx < atk.rangeMin) continue;
      if (dy > atk.rangeY || dy < -atk.rangeY) continue;
      return k;
    }
    return -1;
  }

  /** Every fairness gate for starting a wind-up. Takes the token on success. */
  function tryStartAttack(i, k) {
    if (k < 0 || !tgtAlive) return false;
    if (cooldown[i] > 0 || ai.holdAttacks) return false;     // wave 1A: no wind-up while a story line is up
    if (ai.roomT < ENEMY.noAttackAfterRoomLoad) return false;
    if (viewT[i] < ENEMY.noAttackAfterEnterView) return false;
    const d = defs[i], atk = d.attacks[k];
    if (!d.flying && !d.fixed && !grounded[i]) return false;
    if (atk.kind !== ATTACK_KIND.MELEE && !los(i)) return false;
    if (!takeToken(i, atk.token)) return false;
    attackIdx[i] = k;
    faceTarget(i);
    aimAtTarget(i, atk);
    countering[i] = d.counterReach > 0 && lastAttacker[i] >= 0 && sinceHit[i] < COUNTER_WINDOW ? 1 : 0;
    setState(i, AI.TELEGRAPH, rrange(atk.telegraphMin, atk.telegraphMax) * (countering[i] ? d.counterQuick : 1));
    telegraph[i] = 255;
    const ticks = Math.round(stateDur[i] / DT);
    if (bus) bus.emit(EVENT.TELEGRAPH, eid[i], k, ticks, 0);
    if (vfx && atk.kind === ATTACK_KIND.MELEE) {
      const mid = facing[i] > 0 ? 0 : Math.PI;
      vfx.telegraphArc(cx(i), cy(i), atk.boxX + atk.boxW, mid - 0.8, mid + 0.8, ticks);
    }
    ai.attacksStarted++;
    return true;
  }

  function beginAttack(i) {
    const d = defs[i], atk = d.attacks[attackIdx[i]], a = actorId[i];
    hitDone[i] = 0;
    if (atk.kind === ATTACK_KIND.MELEE) {
      setState(i, AI.ATTACK, atk.active);
      if (atk.lunge !== 0) actors.vx[a] = facing[i] * atk.lunge;
      if (atk.hop !== 0 && grounded[i]) actors.vy[a] = -atk.hop;
    } else if (atk.kind === ATTACK_KIND.BURST) {
      burstLeft[i] = atk.shots; burstN[i] = 0; burstT[i] = atk.delay;
      setState(i, AI.ATTACK, atk.delay + (atk.shots - 1) * atk.interval + 0.1);
    } else {
      setState(i, AI.ATTACK, COMBAT.beamTicks * DT);
    }
  }

  function endAttack(i) {
    const atk = defs[i].attacks[attackIdx[i]];
    releaseToken(i);
    let cd = atk.cooldown * (1 + ENEMY.cooldownJitter * (rnd() * 2 - 1));
    if (enraged[i]) cd *= ELITE_ENRAGE_COOLDOWN;
    cooldown[i] = cd;
    setState(i, AI.RECOVER, rrange(atk.recoverMin, atk.recoverMax));
  }

  function fireHitscan(i, atk) {
    const mx = muzzleX(i, atk), my = muzzleY(i, atk);
    const ex = mx + aimX[i] * atk.maxRange, ey = my + aimY[i] * atk.maxRange;
    const wall = room.rayDDA(mx, my, ex, ey, ray);
    let hx = ray[0], hy = ray[1];
    const wallT = wall ? room.hitT : 1;
    if (tgtAlive) {
      const t = segmentRect(mx, my, ex, ey, tgt[0], tgt[1], tgt[2], tgt[3]);
      if (t >= 0 && t <= wallT) {
        hx = mx + (ex - mx) * t; hy = my + (ey - my) * t;
        hitTarget(eid[i], atk, dmgMul[i], aimX[i] < 0 ? -1 : 1, hx, hy);
      }
    }
    if (vfx) vfx.beam(mx, my, hx, hy, dangerRamp, 2, COMBAT.beamTicks);
    ai.beamsFired++;
  }

  function fireBurstShot(i, atk) {
    if (atk.track && tgtAlive) { faceTarget(i); aimAtTarget(i, atk); }
    const n = burstN[i]++;
    let ang = Math.atan2(aimY[i], aimX[i]);
    if (atk.sweep !== 0 && atk.shots > 1) ang += (n / (atk.shots - 1) - 0.5) * atk.sweep * facing[i];
    if (atk.spread !== 0) ang += (rnd() * 2 - 1) * atk.spread;
    const c = Math.cos(ang), s = Math.sin(ang);
    const mx = muzzleX(i, atk), my = muzzleY(i, atk);
    spawnShot(eid[i], mx, my, c * atk.speed, s * atk.speed, atk, dmgMul[i]);
    if (vfx && n === 0) vfx.hitSpark(mx, my, c, s, 1);   // one muzzle flash per burst; the clips carry the per-shot flash event
    ai.shotsFired++;
  }

  function attackTick(i, dt) {
    const d = defs[i], atk = d.attacks[attackIdx[i]], a = actorId[i];
    if (atk.kind === ATTACK_KIND.MELEE) {
      if (!hitDone[i] && tgtAlive) {
        const fx = cx(i), fy = feetY(i);
        const rx = facing[i] > 0 ? fx + atk.boxX : fx - atk.boxX - atk.boxW, ry = fy + atk.boxY;
        if (rx < tgt[0] + tgt[2] && rx + atk.boxW > tgt[0] && ry < tgt[1] + tgt[3] && ry + atk.boxH > tgt[1]) {
          hitDone[i] = 1;
          hitTarget(eid[i], atk, dmgMul[i], facing[i], tcx(), tcy());
        }
      }
      if (grounded[i] && atk.lunge === 0) actors.vx[a] = approach(actors.vx[a], 0, d.accel * dt);
      else if (grounded[i] && !groundAhead(i, facing[i])) actors.vx[a] = 0;   // a lunge never leaves a ledge
    } else if (atk.kind === ATTACK_KIND.BURST) {
      brake(i, dt);
      burstT[i] -= dt;
      while (burstLeft[i] > 0 && burstT[i] <= 0) { fireBurstShot(i, atk); burstLeft[i]--; burstT[i] += atk.interval; }
    } else {
      brake(i, dt);
      if (!hitDone[i]) { hitDone[i] = 1; fireHitscan(i, atk); }
    }
    if (stateT[i] >= stateDur[i]) endAttack(i);
  }

  function telegraphTick(i, dt) {
    const atk = defs[i].attacks[attackIdx[i]];
    brake(i, dt);
    const left = stateDur[i] - stateT[i];
    // Pulse: brighter toward the release. Never 0 during the wind-up.
    const u = stateDur[i] > 0 ? stateT[i] / stateDur[i] : 1;
    telegraph[i] = 120 + Math.floor(135 * (u > 1 ? 1 : u));
    if (atk.kind !== ATTACK_KIND.MELEE) {
      if (left > atk.aimLock && tgtAlive) { faceTarget(i); aimAtTarget(i, atk); }
      if (vfx && atk.aimLine) {
        const mx = muzzleX(i, atk), my = muzzleY(i, atk);
        room.rayDDA(mx, my, mx + aimX[i] * atk.maxRange, my + aimY[i] * atk.maxRange, ray);
        vfx.beam(mx, my, ray[0], ray[1], dangerRamp, 1, 2);
      }
    }
    if (stateT[i] >= stateDur[i]) beginAttack(i);
  }

  // --- per-behaviour movement while aggro --------------------------------------------------
  function chaseTick(i, dt) {
    const d = defs[i];
    const seen = sees(i, true);
    if (seen) loseT[i] = 0; else loseT[i] += dt;
    const far = Math.abs(cx(i) - homeX[i]) > d.leash;
    if (!tgtAlive || loseT[i] > ENEMY.loseTargetTime || (far && !seen)) {
      homeX[i] = cx(i); homeY[i] = cy(i);
      waitT[i] = rrange(0.6, 1.4);
      setState(i, AI.IDLE, waitT[i]);
      return;
    }
    faceTarget(i);
    const k = pickAttack(i);
    if (tryStartAttack(i, k)) return;

    const dx = tcx() - cx(i), adx = dx < 0 ? -dx : dx, toward = dx < 0 ? -1 : 1;
    const b = d.behaviour;
    if (b === BEHAVIOUR.TURRET) return;
    if (b === BEHAVIOUR.FLYER) {
      // Hover beside and above the target.
      const side = dx < 0 ? 1 : -1;
      const wx = tcx() + side * d.rangeMin, wy = tcy() - d.hoverHeight;
      const ex = wx - cx(i), ey = wy - cy(i);
      const l = Math.hypot(ex, ey);
      if (l > 4) steer(i, ex / l * d.chaseSpeed, ey / l * d.chaseSpeed, dt); else steer(i, 0, 0, dt);
      return;
    }
    const speed = d.chaseSpeed * (enraged[i] ? 1.2 : 1);
    if (b === BEHAVIOUR.RANGED) {
      if (adx < d.rangeMin) walk(i, -toward, speed * 0.75, dt);          // back off, still facing the target
      else if (adx > d.rangeMax) walk(i, toward, speed, dt);
      else walk(i, 0, 0, dt);
      return;
    }
    // MELEE and SWARM: close in until the first attack reaches.
    const reach = d.attacks.length > 0 ? d.attacks[0].range * 0.8 : 12;
    if (adx > reach) walk(i, toward, speed, dt); else walk(i, 0, 0, dt);
  }

  function patrolTick(i, dt) {
    const d = defs[i], a = actorId[i];
    if (sees(i, false)) {
      faceTarget(i);
      setState(i, AI.NOTICE, rrange(ENEMY.noticeMin, ENEMY.noticeMax));
      return;
    }
    if (state[i] === AI.IDLE) {
      brake(i, dt);
      if (stateT[i] >= stateDur[i]) {
        if (d.behaviour === BEHAVIOUR.TURRET) { facing[i] = -facing[i]; setState(i, AI.IDLE, 2.0); }
        else { waitT[i] = rrange(2.0, 4.0); setState(i, AI.PATROL, 0); }
      }
      return;
    }
    // PATROL
    waitT[i] -= dt;
    if (d.flying) {
      if (cx(i) - homeX[i] > 40) patrolDir[i] = -1; else if (cx(i) - homeX[i] < -40) patrolDir[i] = 1;
      if (actors.leftX[a] !== 0) patrolDir[i] = -patrolDir[i];
      facing[i] = patrolDir[i];
      const wy = homeY[i] - cy(i);
      steer(i, patrolDir[i] * d.patrolSpeed, wy > 2 ? 20 : wy < -2 ? -20 : 0, dt);
      return;
    }
    facing[i] = patrolDir[i];
    if (!walk(i, patrolDir[i], d.patrolSpeed, dt) && grounded[i]) {
      patrolDir[i] = -patrolDir[i];
      setState(i, AI.IDLE, rrange(0.5, 1.5));
    } else if (waitT[i] <= 0) {
      if (rnd() < 0.5) patrolDir[i] = -patrolDir[i];
      setState(i, AI.IDLE, rrange(0.5, 1.5));
    }
  }

  /** keepWorld: the world entity is not ours to free (lane L is removing it itself). */
  function freeSlot(i, keepWorld) {
    const a = actorId[i];
    if (bus && !keepWorld) bus.emit(EVENT.DESPAWN, eid[i], defs[i].kind, bx[i], by[i]);
    if (a >= 0) actors.kill(a);
    if (combat && combat.unregister) combat.unregister(eid[i]);
    if (world && world.destroy && !keepWorld) world.destroy(eid[i]);
    releaseToken(i);
    alive[i] = 0; defs[i] = null; actorId[i] = -1; eid[i] = -1; bw[i] = 0; bh[i] = 0; telegraph[i] = 0;
    ai.aliveCount--;
    while (ai.count > 0 && !alive[ai.count - 1]) ai.count--;
  }

  function physics(i, dt) {
    const a = actorId[i], d = defs[i];
    if (d.fixed) { actors.vx[a] = 0; actors.vy[a] = 0; grounded[i] = 1; return; }
    const falls = !d.flying || state[i] === AI.DEAD;   // a dead flyer drops
    if (falls) {
      let v = actors.vy[a] + PLAYER.gravityFall * dt;
      if (v > PLAYER.maxFall) v = PLAYER.maxFall;
      actors.vy[a] = v;
    }
    if (actors.moveX(a, actors.vx[a] * dt, room, solids)) actors.vx[a] = 0;
    if (actors.moveY(a, actors.vy[a] * dt, room, solids)) actors.vy[a] = 0;
    grounded[i] = falls && actors.onGround(a, room, solids) ? 1 : 0;
  }

  function pickClip(i) {
    const s = state[i], a = actorId[i];
    if (s === AI.TELEGRAPH) return ENEMY_CLIP.WINDUP;
    if (s === AI.ATTACK || s === AI.RECOVER) return ENEMY_CLIP.ATTACK;   // the swing plays out through the recovery
    if (s === AI.HURT || s === AI.STAGGER) return ENEMY_CLIP.HURT;
    if (s === AI.DEAD) return ENEMY_CLIP.DEATH;
    if (s === AI.PATROL || s === AI.CHASE) { const v = actors.vx[a]; return v > 4 || v < -4 || defs[i].flying ? ENEMY_CLIP.WALK : ENEMY_CLIP.IDLE; }
    return ENEMY_CLIP.IDLE;
  }

  function updateOne(i, dt) {
    const a = actorId[i], d = defs[i];
    prevX[i] = actors.x[a]; prevY[i] = actors.y[a];
    stateT[i] += dt;
    if (cooldown[i] > 0) cooldown[i] -= dt;
    viewT[i] = inView(i) ? viewT[i] + dt : 0;
    sinceHit[i] += dt;
    if (sinceHit[i] > POISE_REGEN_DELAY && poise[i] < d.poise) { poise[i] += POISE_REGEN * dt; if (poise[i] > d.poise) poise[i] = d.poise; }

    // A parry (lane I) stuns the attacker through combat.setStagger.
    if (cStagger && cStagger[eid[i]] > 0 && state[i] !== AI.STAGGER && state[i] !== AI.DEAD) {
      releaseToken(i);
      setState(i, AI.STAGGER, cStagger[eid[i]] * DT);
    }

    switch (state[i]) {
      case AI.IDLE: case AI.PATROL: patrolTick(i, dt); break;
      case AI.NOTICE:
        brake(i, dt);
        if (tgtAlive) faceTarget(i);
        if (stateT[i] >= stateDur[i]) { loseT[i] = 0; setState(i, AI.CHASE, 0); }
        break;
      case AI.CHASE: chaseTick(i, dt); break;
      case AI.TELEGRAPH:
        // Wave 1A: a story line came up during the wind-up: the attack is called off, the token goes back.
        if (ai.holdAttacks) { releaseToken(i); telegraph[i] = 0; setState(i, AI.RECOVER, HOLD_RECOVER); break; }
        telegraphTick(i, dt); break;
      case AI.ATTACK: attackTick(i, dt); break;
      case AI.RECOVER:
        brake(i, dt);
        if (stateT[i] >= stateDur[i]) { loseT[i] = 0; setState(i, AI.CHASE, 0); }
        break;
      case AI.HURT: case AI.STAGGER:
        brake(i, dt);
        if (stateT[i] >= stateDur[i]) { loseT[i] = 0; setState(i, AI.CHASE, 0); }
        break;
      case AI.DEAD:
        brake(i, dt);
        if (stateT[i] >= stateDur[i]) { freeSlot(i); return; }
        break;
      default: setState(i, AI.IDLE, 1);
    }

    physics(i, dt);
    bx[i] = actors.x[a]; by[i] = actors.y[a];
    clip[i] = pickClip(i);
    const id = eid[i];
    if (wX) { wX[id] = bx[i] + d.w * 0.5; wY[id] = by[i] + d.h; world.hp[id] = hp[i]; }
    if (cFacing) cFacing[id] = facing[i];
  }

  /** The one place an enemy loses health. Returns 0 ignored, 1 hit, 2 killed, 3 blocked by front armour. */
  function damageSlot(i, amount, dirX, knockX, knockY, flags, attackerId) {
    if (!alive[i] || state[i] === AI.DEAD) return 0;
    const d = defs[i], a = actorId[i], f = flags | 0, entityId = eid[i];
    const quiet = viaCombat[0] === 1;   // combat emits HURT, the float text and KILL for its own targets
    const dir = dirX < 0 ? -1 : dirX > 0 ? 1 : 0;
    const blocked = d.armourFront > 0 && dir !== 0 && dir === -facing[i] && (f & (DMG_FLAG.GUARD_BREAK | DMG_FLAG.EXPLOSION)) === 0;
    if (blocked) {
      amount *= 1 - d.armourFront;
      if (bus) bus.emit(EVENT.FLOAT_TEXT, FLOAT_TEXT.BLOCK, 0, cx(i), by[i] - 10);
    }
    ai.lastDealt = amount;
    hp[i] -= amount; sinceHit[i] = 0; flash[i] = COMBAT.flashTicks;
    lastAttacker[i] = attackerId;
    if (bus && !quiet) bus.emit(EVENT.HURT, entityId, amount, dir, attackerId);
    const kb = (f & DMG_FLAG.NO_KNOCKBACK) || blocked ? 0 : d.knockScale;
    if (hp[i] <= 0) {
      hp[i] = 0;
      releaseToken(i);
      if (kb > 0) { actors.vx[a] = dir * (knockX || COMBAT.knockXMin) * kb; actors.vy[a] = -(knockY || COMBAT.knockYMin) * kb; }
      if (d.flying) actors.flags[a] = (actors.flags[a] & ~ACTOR_FLAG.IGNORE_ONEWAY) | ACTOR_FLAG.ONEWAY | ACTOR_FLAG.GRAVITY;   // a dead flyer drops onto the first floor or slab
      setState(i, AI.DEAD, d.deathTime);
      bw[i] = 0;   // no hurtbox while the death clip plays
      if (bus && !quiet) bus.emit(EVENT.KILL, attackerId, entityId, elite[i], d.kind);
      if (!quiet && combat && combat.alive) combat.alive[entityId] = 0;
      if (world) {
        // world.kill() would emit a second KILL; do its bookkeeping and keep the id until the clip ends.
        const st = world.roomState;
        if (st) {
          st.kills = (st.kills || 0) + 1;
          const si = world.spawnIndex ? world.spawnIndex[entityId] : -1;
          if (si >= 0 && st.dead) st.dead[si] = 1;
        }
        if (world.w) world.w[entityId] = 0;
        if (world.onKill) world.onKill(entityId, d.kind, elite[i], cx(i), feetY(i), attackerId);
      }
      ai.kills++;
      return 2;
    }
    if (elite[i] && !enraged[i] && hp[i] <= maxHp[i] * COMBAT.eliteBurstAt) enraged[i] = 1;
    if (blocked) return 3;
    poise[i] -= (f & DMG_FLAG.HEAVY) ? amount * 1.5 : amount;
    const busy = state[i] === AI.TELEGRAPH || state[i] === AI.ATTACK;
    // Hit armour (round 4, finding 1): a committed attack takes the damage and carries on.
    if (d.windupArmour && (state[i] === AI.ATTACK || (state[i] === AI.TELEGRAPH && (countering[i] || stateT[i] >= d.armourAfter))) &&
        (f & (DMG_FLAG.GUARD_BREAK | DMG_FLAG.EXPLOSION)) === 0) {
      if (poise[i] < 1) poise[i] = 1;      // nearly broken: the first hit after the attack staggers it
      return 1;
    }
    if (poise[i] <= 0) {
      poise[i] = d.poise;
      releaseToken(i);
      if (kb > 0) { actors.vx[a] = dir * (knockX || 0) * kb; if (!d.flying && knockY) actors.vy[a] = -knockY * kb; }
      setState(i, AI.STAGGER, d.staggerTime);
      if (bus) bus.emit(EVENT.STAGGER, entityId, cx(i), cy(i), Math.round(d.staggerTime / DT));
    } else if (!(d.superArmor && busy) && state[i] !== AI.STAGGER) {
      releaseToken(i);
      if (kb > 0) actors.vx[a] = dir * (knockX || 0) * kb * 0.5;
      if (cooldown[i] < d.hurtCooldown) cooldown[i] = d.hurtCooldown;
      setState(i, AI.HURT, d.hurtTime);
      if (dir !== 0) facing[i] = -dir;   // turn to the attacker
    }
    return 1;
  }

  // One damage handler per slot for combat.setHandler: combat calls takeDamage and reads hp.
  for (let k = 0; k < cap; k++) {
    const slot = k;
    handlers.push({
      hp: 0,
      takeDamage(amount, dirX, knockX, knockY, flags, src) {
        viaCombat[0] = 1;
        const r = damageSlot(slot, amount, dirX, knockX, knockY, flags, src);
        viaCombat[0] = 0;
        this.hp = hp[slot];
        return r === 0 ? 0 : ai.lastDealt > 0 ? ai.lastDealt : 0.001;
      },
    });
  }

  function slotOf(entityId) {
    for (let i = 0; i < ai.count; i++) if (alive[i] && eid[i] === entityId) return i;
    return -1;
  }

  // lane ITEMS2: the real target kept while an enemy is updated against the decoy.
  const keep = new tgt.constructor(4);
  let luring = false;

  const ai = {
    capacity: cap,
    /** Lane ITEMS2: game/gear.js (time scale and the decoy), or null. */
    gear: null,
    /** Lane ITEMS2: destroy enemy bullets within r of (x, y); onCut(ownerEntity) per bullet. Returns the count. */
    cutShots(x, y, r, onCut) {
      let n = 0;
      for (let s = 0; s < ai.shots.count; s++) {
        if (!sAlive[s] || (sx[s] - x) * (sx[s] - x) + (sy[s] - y) * (sy[s] - y) > r * r) continue;
        if (onCut) onCut(sOwner[s]);
        if (vfx) vfx.hitSpark(sx[s], sy[s], -svx[s], -svy[s], 1);
        killShot(s); n++;
      }
      return n;
    },
    /** Lane ITEMS2, tests and the card demos: fire one bullet of attack `atk` from (x, y). */
    shootAt(owner, x, y, vx, vy, atk) { return spawnShot(owner, x, y, vx, vy, atk, 1); },
    /** High-water mark: slots 0..count-1 may be alive. */
    count: 0,
    aliveCount: 0,
    /** Enemies in NOTICE..RECOVER, HURT or STAGGER this tick (for the music state). */
    aggroCount: 0,
    /** Seconds since the last clear() (room load). */
    roomT: 0,
    /** Free tokens. An attack needs one of its kind and fewer than `maxAttackers` in use. */
    tokens,
    maxAttackers,
    // Counters for tests and the fairness tool.
    attacksStarted: 0, hitsLanded: 0, shotsFired: 0, beamsFired: 0,
    /** Wave 1A: hits that a story line held back (a swing or a bolt that would have landed). */
    hitsHeld: 0,
    /** Wave 1A: true while a story line is on screen (main.js sets it each tick from game/story.js talkHolds):
     *  no wind-up starts, a wind-up under way is called off, and nothing lands on the hero. */
    holdAttacks: false,
    /** Wave 1A: set before spawn() (like spawnIndex): the biome's enemyDamage, multiplied into the damage only. */
    damageBoost: 1,
    /** Draw shot tracers through vfx.beam. Turn off when another lane draws ai.shots. */
    drawShots: true,
    /** Optional: (attackerEntityId, amount, dirX, knockX, knockY, flags, x, y) when an attack lands on the target. */
    onHitTarget: null,

    // Per-slot arrays (read-only for other lanes).
    alive, defs, eid, actorId, gen, state, seq, clip, stateT, stateDur, facing, hp, maxHp, poise, elite, enraged,
    attackIdx, cooldown, token, telegraph, flash, grounded, aimX, aimY, viewT, frozen,
    /** Hurtboxes (left, top, w, h). w = 0 for a free or dying slot: pass to spatial.rebuild(bx, by, bw, bh, ai.count, rect). */
    bx, by, bw, bh, prevX, prevY,
    /** Enemy bullets: centre x, y, velocity, damage. */
    shots: { count: 0, active: 0, alive: sAlive, x: sx, y: sy, vx: svx, vy: svy, damage: sDmg, owner: sOwner },

    /** Tiles of the room now loaded. Call with ai.clear() on every room swap. */
    setTiles(t) { room = t; },

    /** The player's hurtbox this tick (left, top, w, h). alive = false: enemies drop the target. */
    setTarget(x, y, w, h, isAlive) { tgt[0] = x; tgt[1] = y; tgt[2] = w; tgt[3] = h; tgtAlive = !!isAlive; },

    /** The camera rect in world px. Enemies outside it never start an attack. */
    setView(x, y, w, h) { view[0] = x; view[1] = y; view[2] = w; view[3] = h; },

    /**
     * @param {object} def EnemyDef from loadEnemyDef
     * @param {number} x feet centre, world px
     * @param {number} y feet, world px
     * @param {number} [tier] biome depth: HP and damage x COMBAT.depthScale per tier
     * @param {boolean} [isElite] HP x COMBAT.eliteHpMul, enrages at half HP
     * @returns {number} entity id, or -1 when the store is full
     */
    spawn(def, x, y, tier, isElite) {
      let i = -1;
      for (let k = 0; k < cap; k++) if (!alive[k]) { i = k; break; }
      if (i < 0) return -1;
      let flags = ACTOR_FLAG.COLLIDE_TILES | ACTOR_FLAG.COLLIDE_SOLIDS;
      if (def.flying) flags |= ACTOR_FLAG.FLYING | ACTOR_FLAG.IGNORE_ONEWAY;
      else flags |= ACTOR_FLAG.GRAVITY | ACTOR_FLAG.ONEWAY;
      const a = actors.spawn(Math.round(x - def.w / 2), Math.round(y - def.h), def.w, def.h, flags);
      if (a < 0) return -1;
      const id = world && world.create ? world.create(def.kind, TEAM.ENEMY, a) : nextEntity++;
      if (id < 0) { actors.kill(a); return -1; }
      const el = isElite || def.elite ? 1 : 0;
      const scale = Math.pow(COMBAT.depthScale, tier || 0);
      alive[i] = 1; defs[i] = def; eid[i] = id; actorId[i] = a; gen[i]++;
      maxHp[i] = hp[i] = def.hp * scale * (isElite && !def.elite ? COMBAT.eliteHpMul : 1);
      dmgMul[i] = scale * ai.damageBoost; elite[i] = el; enraged[i] = 0;
      poise[i] = def.poise; sinceHit[i] = 0;
      facing[i] = rnd() < 0.5 ? -1 : 1; patrolDir[i] = facing[i];
      attackIdx[i] = 0; cooldown[i] = rrange(0, 0.4); token[i] = TOKEN.NONE; hitDone[i] = 0;
      burstLeft[i] = 0; loseT[i] = 0; viewT[i] = 0; waitT[i] = 0; flash[i] = 0; telegraph[i] = 0; wading[i] = 0;
      homeX[i] = x; homeY[i] = y - def.h / 2; grounded[i] = 0; lastAttacker[i] = -1;
      bx[i] = prevX[i] = actors.x[a]; by[i] = prevY[i] = actors.y[a]; bw[i] = def.w; bh[i] = def.h;
      aimX[i] = facing[i]; aimY[i] = 0;
      state[i] = AI.IDLE; stateT[i] = 0; stateDur[i] = rrange(0.3, 1.2); seq[i]++; clip[i] = ENEMY_CLIP.IDLE;
      if (i >= ai.count) ai.count = i + 1;
      ai.aliveCount++;
      if (wX) {
        world.x[id] = x; world.y[id] = y; world.w[id] = def.w; world.h[id] = def.h; world.hp[id] = hp[i]; world.maxHp[id] = hp[i];
        if (world.flags && el) world.flags[id] |= 1;          // WFLAG.ELITE
        if (world.refs) world.refs[id] = def;
        if (world.spawnIndex && ai.spawnIndex >= 0) world.spawnIndex[id] = ai.spawnIndex;
      }
      if (combat && combat.register) {
        // TARGET_FLAG: ELITE 1, SUPER_ARMOR 2 (a parry does not stun it)
        combat.register(id, TEAM.ENEMY, a, hp[i], def.kind, (el ? 1 : 0) | (def.superArmor ? 2 : 0));
        handlers[i].hp = hp[i];
        if (combat.setHandler) combat.setHandler(id, handlers[i]);
        if (combat.damageMul) combat.damageMul[id] = scale * ai.damageBoost;
      }
      if (bus) bus.emit(EVENT.SPAWN, id, def.kind, x, y);
      return id;
    },

    /** Set before spawn() to tag the enemy with its index in room.spawns (lane L room state); -1 = none. */
    spawnIndex: -1,

    /** Slot of an entity id, or -1. */
    slotOf,

    /** Turn an enemy (spawn records carry a facing). */
    face(entityId, dir) { const i = slotOf(entityId); if (i >= 0) { facing[i] = dir < 0 ? -1 : 1; patrolDir[i] = facing[i]; aimX[i] = facing[i]; } },

    /**
     * Drop the AI row and the actor of an entity that another lane is removing (lane L's
     * hooks.freeEntity at a room swap). Does not call world.destroy and emits nothing.
     * @returns {boolean} true when the id was an enemy of this AI
     */
    release(entityId) { const i = slotOf(entityId); if (i < 0) return false; freeSlot(i, true); return true; },

    /** Calls fn(entityId, slot) for every living enemy whose hurtbox overlaps the rect. */
    queryRect(x, y, w, h, fn) {
      for (let i = 0; i < ai.count; i++) {
        if (!(bw[i] > 0)) continue;
        if (bx[i] < x + w && bx[i] + bw[i] > x && by[i] < y + h && by[i] + bh[i] > y) fn(eid[i], i);
      }
    },

    /**
     * Damage an enemy (the player's hits come in here; combat.damage routes enemy targets to it).
     * dirX: direction the hit travels (+1 = the attacker is on the left). knockX, knockY: px/s,
     * magnitudes (knockY is applied upward).
     * @returns {number} 0 no such living enemy, 1 hit, 2 killed, 3 blocked by front armour
     */
    damage(entityId, amount, dirX, knockX, knockY, flags, attackerId) {
      const i = slotOf(entityId);
      if (i < 0) return 0;
      return damageSlot(i, amount, dirX, knockX, knockY, flags, attackerId === undefined ? playerId : attackerId);
    },

    kills: 0,
    /** Damage the last damage call took off (after front armour). */
    lastDealt: 0,

    /**
     * One fixed tick. Call after the player moved and after setTarget / setView.
     * @param {number} dt seconds (0 freezes everything: hitstop)
     * @param {number} pid entity id of the player, passed to combat.damage
     */
    update(dt, pid) {
      playerId = pid;
      if (dt <= 0) return;
      ai.roomT += dt;
      let aggro = 0;
      // The start slot rotates every tick. With a fixed order, a token freed by slot k always
      // went to the next slot above k, and the low slots never attacked.
      const n = ai.count;
      const start = n > 0 ? (rr[0]++) % n : 0;
      for (let k = 0; k < n; k++) {
        const i = start + k < n ? start + k : start + k - n;
        if (!alive[i]) continue;
        if (flash[i] > 0) flash[i]--;           // the flash is real time: it ends during a hitstop too
        let edt = clock ? clock.dtFor(TIMEGROUP.ENEMY, eid[i]) : dt;
        const g = ai.gear;
        if (g && edt > 0) edt *= g.timeScale(cx(i), cy(i), 0, eid[i]);   // lane ITEMS2: stasis, tether
        if (edt > 0) {
          frozen[i] = 0;
          if (g && state[i] !== AI.DEAD && g.lureAt(cx(i), cy(i))) {     // lane ITEMS2: this one sees the decoy instead
            keep.set(tgt); const was = tgtAlive;
            tgt.set(g.lureRect); tgtAlive = true; luring = true;
            updateOne(i, edt);
            luring = false; tgt.set(keep); tgtAlive = was;
          } else updateOne(i, edt);
        }
        else { frozen[i] = 1; prevX[i] = bx[i]; prevY[i] = by[i]; }
        const s = state[i];
        if (alive[i] && s !== AI.IDLE && s !== AI.PATROL && s !== AI.DEAD) aggro++;
      }
      ai.aggroCount = aggro;
      separate(dt);
      stepShots(dt);
    },

    /**
     * Remove every enemy and shot and reset the room-load timer and the tokens (room swap).
     * keepWorld = true: the world entities are already gone or are freed by lane L (world.clearRoom);
     * without it each one is freed with world.destroy.
     */
    clear(keepWorld) {
      for (let i = 0; i < cap; i++) if (alive[i]) freeSlot(i, !!keepWorld);
      for (let s = 0; s < shotCap; s++) sAlive[s] = 0;
      ai.shots.count = 0; ai.shots.active = 0;
      ai.count = 0; ai.aliveCount = 0; ai.aggroCount = 0; ai.roomT = 0;
      tokens.melee = ENEMY.tokensMelee; tokens.ranged = ENEMY.tokensRanged;
    },
  };
  if (world && typeof world === 'object' && !world.ai) { try { world.ai = ai; } catch { /* frozen world: spawnEnemy(ai, ...) still works */ } }
  void spatial;
  return ai;
}
