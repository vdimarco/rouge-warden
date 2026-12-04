// game/player.js: the hero controller. Lane I.
//
// States (player.state, PSTATE): IDLE RUN JUMP FALL LAND (the free states) ROLL LADDER LEDGE
// ATTACK SHOOT PARRY HURT DEAD USE.
// Movement numbers: config.PLAYER (G1). Health, shield, energy: config.COMBAT (G2). Ladders: G5.
// Assists (player.assists, each a boolean that can be switched at run time):
//   coyote, buffer, corner, stepUp, ledgeClimb, ledgeSnap, autoFace, rollCancel
// Jump priority: ledge climb > down slam (airborne: Down + Jump, or a fresh Down press) > ground jump > coyote jump > wall jump > double jump.
// Down slam: a short hang, a straight dive the hero cannot be hit out of, and a shockwave where he lands.
// Charged attacks (lane ARSENAL): a tap of MELEE or RANGED is the plain attack; holding it CHARGE.time s
// (game/arsenal.js) fills a charge (glow, ready cue, slower walk); letting go when full starts the weapon's
// charged move (melee: its `charged` attack, a lunge; ranged: its charged shot, made by game/arsenal.js).
// Roll and jump keep the charge; a hit that lands cancels it until the button comes up.
//
// createPlayer(world, actors, animator, input, deps)
//   deps (each also looked up on `world` when missing; all but tiles are optional):
//     tiles, solids, bus, combat, feel, vfx, particles, camera, grenades,
//     sfx(name, x, y, gain), melee, ranged, skill1, medkit (WeaponDefs from items.js),
//     entityId, x, y (spawn, feet centre), materialAt(x, y)
// Per tick:  player.update(clock.dtFor(TIMEGROUP.PLAYER, player.id))     // 0 during hitstop
// The controller drives the animator itself (animator.update is called inside update()).
// No allocation in update().

import { PLAYER, INPUT, COMBAT, ASSISTS, TILE as TS, TICK_RATE } from '../config.js';
import { ACTION, ANIM, CANCEL, CLIP_EVENT, EVENT, TILE, TEAM, ENTITY, ACTOR_FLAG, RUNE, DMG_FLAG } from '../contracts.js';
import { rigAttachIndex } from '../art/rig.js';
import { EMITTER } from './particles.js';
import { loadWeapon } from './combat.js';
import { itemAttack } from './items.js';
import { CHARGE } from './arsenal.js';

const SHIELD_SLIDE = 0.07;                    // round 10: s after a charged shield is lowered in which MELEE still fires it
const DT_SIM = 1 / 60;

export const PSTATE = Object.freeze({ IDLE: 0, RUN: 1, JUMP: 2, FALL: 3, LAND: 4, ROLL: 5, LADDER: 6, LEDGE: 7, ATTACK: 8, SHOOT: 9, PARRY: 10, HURT: 11, DEAD: 12, USE: 13 });
export const PSTATE_NAMES = Object.freeze(['idle', 'run', 'jump', 'fall', 'land', 'roll', 'ladder', 'ledge', 'attack', 'shoot', 'parry', 'hurt', 'dead', 'use']);

const M = { FREE: 0, ROLL: 1, LADDER: 2, LEDGE: 3, ATTACK: 4, SHOOT: 5, PARRY: 6, HURT: 7, DEAD: 8, USE: 9, SLAM: 10 };
const M_TO_STATE = [PSTATE.IDLE, PSTATE.ROLL, PSTATE.LADDER, PSTATE.LEDGE, PSTATE.ATTACK, PSTATE.SHOOT, PSTATE.PARRY, PSTATE.HURT, PSTATE.DEAD, PSTATE.USE, PSTATE.FALL];
const BODY = ACTOR_FLAG.GRAVITY | ACTOR_FLAG.COLLIDE_TILES | ACTOR_FLAG.COLLIDE_SOLIDS | ACTOR_FLAG.ONEWAY | ACTOR_FLAG.RIDER | ACTOR_FLAG.PUSHABLE;

// Timers and other per-tick doubles, in one Float64Array (no boxed numbers in the hot path).
const T = {
  COYOTE: 0, DROP: 1, ROLL: 2, ROLL_CD: 3, HURT: 4, IFRAME: 5, SHIELD_DELAY: 6, ENERGY: 7, RALLY_DELAY: 8,
  HEAT: 9, HEAT_IDLE: 10, LEDGE: 11, LEDGE_CD: 12, LADDER_CD: 13, PARRY: 14, USE: 15, SKILL_CD: 16,
  LX0: 17, LY0: 18, LX1: 19, LY1: 20, WALL_LOCK: 21, WALL_T: 22, WALL_COYOTE: 23, PREV_X: 24, PREV_Y: 25,
  FALL_SPEED: 26, ATK_OPEN: 27, ATK_CLOSE: 28, ATK_END: 29, GLITCH: 30, DEAD_T: 31, SKILL2_CD: 32,
  SLAM: 33, SLAM_Y: 34, SLAM_REC: 35,
  // Lane ARSENAL: hold time of melee and ranged (s), a full charge released and waiting to start, the aegis, the lunge streaks.
  CHG_M: 36, CHG_R: 37, PEND_M: 38, PEND_R: 39, GUARD: 40, CHG_FX: 41, SH_ARM: 42, SH_CD: 43, COUNT: 44,
};
// Slag (round 6): 12 instead of 20, and a hit pops the hero up and out toward the nearer bank.
// The old knock (120 px/s back, 140 up) peaked 12 px, under the 16 px pit, so the hero sat in
// the pool until the next hit; facing away from the bank it also pushed him further in.
const HAZARD_DAMAGE = 12, HAZARD_POP_X = 150, HAZARD_POP_Y = 300, HAZARD_POP_TIME = 0.3, HAZARD_SCAN = 8;
const LADDER_EXIT_SAFE = 10 / TICK_RATE;   // s of protection after climbing off the top of a ladder
const AIR_DASH_SCALE = 1.15;               // lane LOOT: an air roll with the air dash augment (a plain one is PLAYER.airRollScale)
const ARC_SAMPLES = 9;
// Down slam. Times in s, speed in px/s, distances in px.
const SLAM_HANG = 0.09, SLAM_SPEED = 620, SLAM_RECOVER = 0.2, SLAM_MAX_TIME = 2;
const SLAM_MIN_HEIGHT = 20;                // no slam closer to the floor than this: the press stays a jump
// A Down press alone slams only when Down was up at least this long first. A touch stick resting on its Down edge
// (core/input has no hysteresis for touch) flickers off for a tick or two; that is not a press. 4 ticks at 60 Hz.
const DOWN_TAP_REST = 0.06;
const SLAM_BIG_FALL = 56;                  // a dive this long lands the big shockwave
const SLAM_RADIUS = 44, SLAM_BIG_RADIUS = 60;
const slamHit = { startup: 0, active: 0, recovery: 0, knockY: 200, flags: ['EXPLOSION', 'UNBLOCKABLE'] };
const SLAM_DEF = loadWeapon({ id: 'down_slam', attacks: [
  Object.assign({ damage: 22, kind: 'light', knockX: 150, breach: 40, stun: 30 }, slamHit),
  Object.assign({ damage: 38, kind: 'heavy', knockX: 220, breach: 80, stun: 60 }, slamHit),
] });
const NULL_BUS = { emit() {} };

function approach(v, target, maxDelta) { return v < target ? Math.min(v + maxDelta, target) : Math.max(v - maxDelta, target); }

/**
 * @param {object|null} world   entity store or any bag of systems (see the header)
 * @param {object} actors       physics/actor.js store
 * @param {object} animator     art/animator.js instance for the hero rig
 * @param {object} input        core/input.js
 * @param {object} [deps]
 */
export function createPlayer(world, actors, animator, input, deps) {
  const d = deps || {};
  const pick = (k) => (d[k] !== undefined && d[k] !== null ? d[k] : (world && world[k] !== undefined ? world[k] : null));
  let tiles = pick('tiles');
  // Shots and aim rays use the room's real collision: the hero's own grid lets him pass up through thin roofs (world/traversal.js).
  let rayTiles = d.rayTiles || tiles;
  const solids = pick('solids'), bus = pick('bus') || NULL_BUS, combat = pick('combat'), feel = pick('feel');
  const vfx = pick('vfx'), particles = pick('particles'), camera = pick('camera'), grenades = pick('grenades');
  const skills = pick('skills');                          // lane LOOT: game/skills.js, casts every skill but the grenade
  const arsenal = pick('arsenal');                        // lane ARSENAL: game/arsenal.js, travelling shots and charged shots
  const gear = pick('gear');                              // lane ITEMS2: game/gear.js, extra effects of the new classes and the hook
  const EM = EMITTER;
  const sfxFn = d.sfx || (feel ? feel.sound : null);
  const materialAt = d.materialAt || null;
  if (!tiles) throw new Error('createPlayer: deps.tiles (or world.tiles) is required');

  const t = new Float64Array(T.COUNT);
  const a = actors, an = animator;
  const sx = d.x !== undefined ? d.x : 0, sy = d.y !== undefined ? d.y : 0;
  const actor = a.spawn(sx - PLAYER.colliderW / 2, sy - PLAYER.colliderH, PLAYER.colliderW, PLAYER.colliderH, BODY);
  const id = d.entityId !== undefined ? d.entityId : (world && typeof world.create === 'function' ? world.create(ENTITY.PLAYER, TEAM.PLAYER, actor) : 1);

  const rig = an.rig || null;
  const attachChest = rig ? rigAttachIndex(rig, 'chest') : -1;
  const attachTip = rig ? rigAttachIndex(rig, 'weaponTip') : -1;
  const attachBase = rig ? rigAttachIndex(rig, 'weaponBase') : -1;
  // Integrator (wave 3): the crescent is vfx.slash, built from the blade of the contact pose. Clip
  // events fire before that tick's pose is solved, so the event is kept and drawn after an.update.
  let slashEv = null;
  const v2 = new Float32Array(2);
  const arcBuf = new Float32Array(ARC_SAMPLES * 4);
  const animCtx = { vx: 0, vy: 0, onGround: true, facing: 1, x: 0, y: 0, tiles: null };

  let mode = M.FREE, grounded = false, small = false;
  let safeLong = false;   // gamedev cheatsheet: these i-frames are a real safety window (hurt, Second Chance, Phase Blink), so the hero blinks
  let combo = 0, atk = null, hitHandle = -1, atkPhase = 0;
  let airRolls = 0, airJumps = 0, rollAir = false, jumped = false, popT = 0, popDir = 0;
  let overheated = false, shotFired = false;
  let ladderCol = -1;                                     // tile column of the ladder being climbed
  let ladderRide = 0;                                     // lane TUTOR: px climbed on this ride (a ride counts once)
  let hover = false;                                      // this tick is an air dash: no gravity
  // Lane ARSENAL, charged attacks: [melee, ranged]. lock: the charge was cancelled (a hit) and waits for the
  // button to come up; ready: the charge is full (the cue has played). chargedShot: the SHOOT clip now playing
  // fires the charged shot. guardStun: stagger ticks the aegis puts on a melee attacker it blocks.
  const chargeLock = [false, false], chargeReady = [false, false];
  let chargedShot = false, guardStun = 40;
  let chargedAtk = false;                                 // the ATTACK now playing is a charged strike (it lunges to the end of its hit)
  // Lane ITEMS2, a shield in the ranged slot: raised while RANGED is held (parry first, then block).
  let shieldUp = false;
  const isShield = () => !!(weaponRanged && weaponRanged.type === 'shield');
  let shieldHeld = false, shieldParry = false;
  // FIX8: the charged lunge stops at the first enemy its box reaches (lungeStop), or for a `through` strike the
  // hit sweeps back over the ground it crossed (lungeX0: where the lunge began). strikeRestart: a jump in the
  // strike's wind-up re-queued it (it starts again in the air without counting twice). jumpWaitT: a jump pressed
  // while the strike's hit is open waits for it to close; noCut: that late jump is not cut short by a lifted thumb.
  let lungeStop = false, lungeX0 = 0, strikeRestart = false, jumpWaitT = 0, noCut = false;
  let ledgeTime = PLAYER.ledgeClimbTime;   // wave 1C: the climb in progress takes this long (a mantle is slower)
  let downUpT = DOWN_TAP_REST;                // s Down has been up (a Down press alone slams after DOWN_TAP_REST)
  const lungeBox = new Float32Array(4);
  let weaponMelee = d.melee || null, weaponRanged = d.ranged || null, skill1 = d.skill1 || null, skill2 = d.skill2 || null, medkitDef = d.medkit || null;

  function sfx(name, gain) { if (sfxFn) sfxFn(name, a.x[actor] + a.w[actor] / 2, a.y[actor] + a.h[actor] - 14, gain === undefined ? 1 : gain); }
  function setAnim(s) { if (an.state !== s && an.hasState(s)) an.play(s); }
  function playAnim(s) { if (an.hasState(s)) { an.play(s, true); return true; } return false; }

  function animate(dt, onGround) {
    animCtx.vx = a.vx[actor]; animCtx.vy = a.vy[actor];
    animCtx.onGround = onGround; animCtx.facing = p.facing;
    animCtx.x = a.x[actor] + a.w[actor] / 2; animCtx.y = a.y[actor] + a.h[actor];
    animCtx.tiles = tiles;
    an.update(dt, animCtx);
    if (slashEv) {
      const ev = slashEv; slashEv = null;
      an.attachPos(attachChest, v2); const cx = v2[0], cy = v2[1];
      an.attachPos(attachBase, v2); const bx = v2[0], by = v2[1];
      an.attachPos(attachTip, v2);
      const tr = weaponMelee && weaponMelee.trail && vfx.ramps ? (vfx.ramps[weaponMelee.trail] || 0) : 0;   // lane LOOT: the blade's colour
      vfx.slash(cx, cy, bx, by, v2[0], v2[1], p.facing, ev.to < ev.from, !!ev.heavy, tr);
    }
  }

  /** Back to the standing box. False when there is no headroom (the hero stays low). */
  function tryStand() {
    if (!small) return true;
    if (!a.setSize(actor, PLAYER.colliderW, PLAYER.colliderH, tiles, solids)) return false;
    small = false;
    return true;
  }

  function closeHit() { if (hitHandle >= 0 && combat) combat.closeHit(hitHandle); hitHandle = -1; }

  function setMode(m) {
    if (mode === m) return;
    if (mode === M.ATTACK || mode === M.SHOOT) { closeHit(); atk = null; }
    if (mode === M.SHOOT) chargedShot = false;           // a charged shot cut off before it fired is lost
    chargedAtk = false;
    if (mode === M.LADDER) { a.flags[actor] &= ~ACTOR_FLAG.IGNORE_ONEWAY; ladderRide = 0; }
    if (mode === M.PARRY && combat) combat.setParry(id, 0);
    mode = m;
    p.state = M_TO_STATE[m];
    if (m !== M.ROLL) tryStand();
  }

  function gainEnergy(n) {
    const before = p.energy;
    p.energy = Math.max(0, Math.min(p.maxEnergy, p.energy + n));
    if (p.energy !== before) bus.emit(EVENT.ENERGY, id, p.energy - before, p.energy, 0);
  }

  function face(ax) { if (ax !== 0) p.facing = ax < 0 ? -1 : 1; }

  /** May an action with these CANCEL bits start now? */
  function canAct(bit) {
    switch (mode) {
      case M.FREE: return true;
      case M.ROLL: case M.ATTACK: case M.SHOOT: case M.PARRY: return an.done || (an.cancelMask & bit) !== 0;
      default: return false;
    }
  }

  // ---- the saber crescent: a ribbon about the chest that ends at the clip's `to` angle
  function slashArc(fromDeg, toDeg, ticks) {
    if (!vfx || !vfx.slashTrail || attachChest < 0) return;
    an.attachPos(attachChest, v2);
    const cx = v2[0], cy = v2[1], f = p.facing;
    const rising = toDeg < fromDeg;
    const a1 = (toDeg + (rising ? -8 : 8)) * Math.PI / 180, a0 = a1 + (rising ? 1 : -1) * 1.4;
    for (let k = 0; k < ARC_SAMPLES; k++) {
      const u = k / (ARC_SAMPLES - 1), ang = a0 + (a1 - a0) * u;
      const c = Math.cos(ang) * f, s = Math.sin(ang);
      const r0 = 15 + 3 * u, r1 = 24 + 7 * Math.sin(u * Math.PI * 0.85);
      arcBuf[k * 4] = cx + f * 7 + c * r0; arcBuf[k * 4 + 1] = cy + s * r0 * 0.85;
      arcBuf[k * 4 + 2] = cx + f * 7 + c * r1; arcBuf[k * 4 + 3] = cy + s * r1 * 0.85;
    }
    vfx.slashTrail(arcBuf, vfx.ramps ? vfx.ramps.flame : 0, ticks);
  }

  function fireBlaster() {
    const def = weaponRanged;
    if (!def || shotFired) return;
    shotFired = true;
    const charged = chargedShot;
    chargedShot = false;
    const x0 = a.x[actor] + a.w[actor] / 2 + p.facing * 8, y0 = a.y[actor] + a.h[actor] - 15;
    // Lane ITEMS2: weapons with fire 'gear' (the magnet hook) are made by game/gear.js.
    if (def.fire === 'gear') {
      if (!gear || !combat) return;
      combat.critHint[id] = 0; combat.facing[id] = p.facing;
      aimBlaster(def, x0, y0);
      if (!gear.fire(def, p, x0, y0, combat.aimDir[0], combat.aimDir[1], charged)) return;
      const c = charged ? def.charged : null;
      a.vx[actor] -= p.facing * (c && c.recoil ? c.recoil : (def.recoil || 0));
      t[T.HEAT] += (c && c.heat ? c.heat : def.heatPerShot) * p.heatMul; t[T.HEAT_IDLE] = def.coolDelay;
      if (t[T.HEAT] >= 1) { t[T.HEAT] = 1; overheated = true; sfx('ui_move', 0.8); }
      p.shots++;
      if (charged) p.chargedShots++;
      return;
    }
    // Lane ARSENAL: travelling shots (every weapon with a `shot` block) and every charged shot are made by game/arsenal.js.
    if (arsenal && combat && (charged || def.fire === 'shot')) {
      combat.critHint[id] = 0;
      combat.facing[id] = p.facing;
      aimBlaster(def, x0, y0);
      if (arsenal.fire(def, p, x0, y0, combat.aimDir[0], combat.aimDir[1], charged)) {
        const c = charged ? def.charged : null;
        a.vx[actor] -= p.facing * (c && c.recoil ? c.recoil : (def.recoil || 0));
        t[T.HEAT] += (c && c.heat ? c.heat : def.heatPerShot) * p.heatMul; t[T.HEAT_IDLE] = def.coolDelay;
        if (t[T.HEAT] >= 1) { t[T.HEAT] = 1; overheated = true; sfx('ui_move', 0.8); }
        p.shots++;
        if (charged) p.chargedShots++;
        return;
      }
    }
    let x1 = x0 + p.facing * def.range, y1 = y0;
    const ramp = vfx && vfx.ramps ? (vfx.ramps[def.beamRamp] || 0) : 0, bw = def.beamWidth || 2, bt = def.beamTicks || COMBAT.beamTicks;
    let beamDone = false;
    if (combat) {
      combat.critHint[id] = t[T.HEAT] >= (def.critHeat || 2) ? 1 : 0;
      combat.facing[id] = p.facing;
      aimBlaster(def, x0, y0);
      const ax = combat.aimDir[0], ay = combat.aimDir[1];
      if (def.fire === 'spread') {
        // Lane LOOT, Scatter Gun: one ray per pellet in a fan about the aim.
        const n = def.pellets || 5, half = (def.spreadDeg || 24) * Math.PI / 360, base = Math.atan2(ay, ax);
        for (let k = 0; k < n; k++) {
          const ang = base + (n > 1 ? -half + (2 * half * k) / (n - 1) : 0);
          const dx = Math.cos(ang), dy = Math.sin(ang);
          combat.hitscan(id, x0, y0, dx, dy, def.range, def.attacks[0], rayTiles);
          if (vfx && vfx.beam) vfx.beam(x0, y0, combat.rayEnd[0], combat.rayEnd[1], ramp, bw, bt);
        }
        beamDone = true;
      } else if (def.fire === 'pierce') {
        // Lane LOOT, Rail Driver: through every enemy on the line, stopped by a wall.
        combat.hitscanPierce(id, x0, y0, ax, ay, def.range, def.attacks[0], rayTiles, def.pierce || 8);
        x1 = combat.rayEnd[0]; y1 = combat.rayEnd[1];
      } else {
        combat.hitscan(id, x0, y0, ax, ay, def.range, def.attacks[0], rayTiles);
        x1 = combat.rayEnd[0]; y1 = combat.rayEnd[1];
      }
    }
    if (!beamDone && vfx && vfx.beam) vfx.beam(x0, y0, x1, y1, ramp, bw, bt);
    if (def.shotSound) sfx(def.shotSound, 1);
    if (def.shake && camera) camera.shake(def.shake);
    a.vx[actor] -= p.facing * (def.recoil || 40);         // recoil
    t[T.HEAT] += def.heatPerShot * p.heatMul; t[T.HEAT_IDLE] = def.coolDelay;
    if (t[T.HEAT] >= 1) { t[T.HEAT] = 1; overheated = true; sfx('ui_move', 0.8); }
    p.shots++;
  }

  /** Round 4, finding 3: the blaster points at the nearest target in a forward cone, else level. */
  function aimBlaster(def, x0, y0) {
    combat.aim(x0, y0, p.facing, def.range, (def.aimConeDeg || 0) * Math.PI / 180, TEAM.PLAYER, rayTiles);
  }

  // ---- animation events of the hero's clips
  an.onEvent = (type, ev) => {
    const fx = a.x[actor] + a.w[actor] / 2, fy = a.y[actor] + a.h[actor];
    switch (type) {
      case CLIP_EVENT.HIT_OPEN:
        if (mode === M.ATTACK && atk && combat) {
          closeHit(); hitHandle = combat.openHit(id, atk, typeof ev.box === 'number' ? ev.box : 0);
          if (chargedAtk && atk.through && combat.sweepBack) combat.sweepBack(hitHandle, a.x[actor] - lungeX0);   // FIX8
          if (gear) { const w = chargedAtk && atk.weapon !== (weaponMelee && weaponMelee.id) ? null : weaponMelee; if (w) gear.swing(w, atk, chargedAtk, p); }   // lane ITEMS2
        }
        atkPhase = 1;
        break;
      case CLIP_EVENT.HIT_CLOSE: closeHit(); atkPhase = 2; break;
      case CLIP_EVENT.SFX:
        // Lane LOOT: a weapon with its own swing sound replaces the saber's.
        // Lane ARSENAL: a weapon with travelling shots plays its own sound when it fires, not the blaster's.
        if (mode === M.SHOOT && weaponRanged && weaponRanged.fire === 'shot' && ev.sound === 'blaster_shot') break;
        sfx(mode === M.ATTACK && weaponMelee && weaponMelee.swingSound && typeof ev.sound === 'string' && ev.sound.startsWith('saber_swing') ? weaponMelee.swingSound : ev.sound, 1);
        break;
      case CLIP_EVENT.FOOTSTEP:
        sfx('footstep', 0.7);
        if (particles && EM) particles.emit(EM.DUST, fx - p.facing * 3, fy - 1, -p.facing, -0.4, 2);
        bus.emit(EVENT.FOOTSTEP, id, fx, fy, materialAt ? materialAt(fx, fy + 1) : 0);
        break;
      case CLIP_EVENT.IMPULSE:
        if (mode === M.ATTACK && !chargedAtk) { a.vx[actor] = p.facing * ev.vx; if (ev.vy) a.vy[actor] = ev.vy; }   // a charged strike keeps its own lunge
        break;
      case CLIP_EVENT.SHAKE: if (camera) camera.shake(ev.trauma); break;
      case CLIP_EVENT.PROJECTILE: if (mode === M.SHOOT) fireBlaster(); break;
      case CLIP_EVENT.VFX: {
        const name = ev.vfx;
        if (name === 'slashArc' && mode === M.ATTACK && ((weaponMelee && weaponMelee.noSlash) || (atk && weaponMelee && atk.weapon !== weaponMelee.id))) { /* lane ITEMS2: a thrust, a hammer, a whip or a shield draws its own */ }
        else if (name === 'slashArc') {
          if (vfx && vfx.slash && attachChest >= 0 && attachBase >= 0 && attachTip >= 0) slashEv = ev;
          else slashArc(ev.from, ev.to, ev.heavy ? 12 : 9);
        }
        else if (name === 'landDust' || name === 'jumpDust') { if (particles && EM) particles.emit(EM.DUST, fx, fy - 1, 0, -1, 7); }
        else if (name === 'rollDust') { if (particles && EM) particles.emit(EM.DUST, fx, fy - 1, -p.facing, -0.5, 6); }
        else if (name === 'groundSpark') { if (vfx && vfx.hitSpark && attachTip >= 0) { an.attachPos(attachTip, v2); vfx.hitSpark(v2[0], Math.min(v2[1], fy - 1), p.facing, -0.6, 2); } }
        if (p.onVfx) p.onVfx(name, ev);
        break;
      }
      default: break;
    }
  };

  /** Reads tOpen, tClose and the length of the clip that was just played, for the per-phase time scale. */
  function readAttackClip() {
    const clip = an.clip;
    t[T.ATK_OPEN] = -1; t[T.ATK_CLOSE] = -1; t[T.ATK_END] = clip ? clip.ticks : 0;
    if (!clip) return;
    const evs = clip.events;
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      if (e.type === CLIP_EVENT.HIT_OPEN && t[T.ATK_OPEN] < 0) t[T.ATK_OPEN] = e.t;
      else if (e.type === CLIP_EVENT.HIT_CLOSE && t[T.ATK_CLOSE] < 0) t[T.ATK_CLOSE] = e.t;
    }
  }

  /** Clip time scale so the clip's startup / active / recovery last what the weapon's frame data says. */
  function attackScale() {
    if (!atk || t[T.ATK_OPEN] < 0 || t[T.ATK_CLOSE] < 0) return 1;
    const open = t[T.ATK_OPEN], close = t[T.ATK_CLOSE], end = t[T.ATK_END];
    if (atkPhase === 0) return atk.startup > 0 ? open / atk.startup : 1;
    if (atkPhase === 1) return atk.active > 0 ? (close - open) / atk.active : 1;
    return atk.recovery > 0 ? (end - close) / atk.recovery : 1;
  }

  function startAttack(index, ax) {
    const def = weaponMelee;
    if (!def) return false;
    const next = def.attacks[index];
    if (!next || !an.hasState(ANIM[next.anim])) return false;
    if (mode === M.ROLL && !tryStand()) return false;
    input.consume(ACTION.MELEE);
    setMode(M.ATTACK);
    chargedAtk = false;                                   // a combo press out of a charged strike's cancel window
    closeHit();
    face(ax);
    if (ax === 0 && p.assists.autoFace && combat) {
      const cx = a.x[actor] + a.w[actor] / 2;
      if (combat.nearest(cx, a.y[actor] + a.h[actor] / 2, COMBAT.autoFaceTiles * TS, 24, TEAM.PLAYER) >= 0) p.facing = combat.lastX < cx ? -1 : 1;
    }
    combo = index; atk = next; atkPhase = 0;
    if (next.lunge > 0) a.vx[actor] = p.facing * next.lunge;          // lane LOOT: the katana steps into its cut
    if (combat) { combat.facing[id] = p.facing; combat.critHint[id] = 0; }
    an.play(ANIM[next.anim], true);
    readAttackClip();
    p.attacks++;
    if (index === 2) p.combos++;                          // lane TUTOR: a third blow in a row (FIX9: not the weapon's last)
    return true;
  }

  /** Lane ARSENAL: the weapon's glow ramp for the charge (melee trail, ranged beam). */
  function chargeRampName(k) { return k === 0 ? (weaponMelee && weaponMelee.trail) || 'flame' : (weaponRanged && weaponRanged.beamRamp) || 'neon_cyan'; }

  /** Lane ARSENAL: the released full charge of the melee weapon. A lunging heavy strike from the weapon's `charged` attack.
   *  Lane ITEMS2: `from` is a shield whose charged move is a ram. */
  function startChargedAttack(ax, from) {
    const def = from || weaponMelee, next = def ? itemAttack(def.id, 'charged') : null;
    if (!next || !an.hasState(ANIM[next.anim])) return false;
    if (mode === M.ROLL && !tryStand()) return false;
    if (from) t[T.PEND_R] = 0; else t[T.PEND_M] = 0;
    setMode(M.ATTACK);
    closeHit();
    face(ax);
    // FIX8 (round 8, finding 1): the same auto-face as the plain attack, so a charged strike turns to an enemy behind.
    if (ax === 0 && p.assists.autoFace && combat) {
      const cx = a.x[actor] + a.w[actor] / 2;
      if (combat.nearest(cx, a.y[actor] + a.h[actor] / 2, COMBAT.autoFaceTiles * TS, 24, TEAM.PLAYER) >= 0) p.facing = combat.lastX < cx ? -1 : 1;
    }
    combo = (weaponMelee || def).attacks.length - 1;    // the next press starts the combo again
    atk = next; atkPhase = 0; chargedAtk = true;
    lungeX0 = a.x[actor]; lungeStop = !next.through && lungeContact(next);
    if (next.lunge > 0) a.vx[actor] = lungeStop ? 0 : p.facing * next.lunge;
    if (combat) { combat.facing[id] = p.facing; combat.critHint[id] = 0; }
    an.play(ANIM[next.anim], true);
    readAttackClip();
    if (!strikeRestart) { p.attacks++; if (from) p.chargedShots++; else p.chargedMelee++; }
    strikeRestart = false;
    t[T.CHG_FX] = 0.3;
    if (vfx) {
      const r = vfx.ramps ? (vfx.ramps[chargeRampName(0)] || 0) : 0, cx = a.x[actor] + a.w[actor] / 2, cy = a.y[actor] + 10;
      if (vfx.glint) vfx.glint(cx + p.facing * 10, cy, 18, r, 8, 8);
      if (vfx.wake) vfx.wake(cx, cy + 2, p.facing, true, r);
      if (vfx.hitSpark) { vfx.hitSpark(cx - p.facing * 6, cy + 14, -p.facing, -0.4, 2); }
    }
    if (camera) camera.shake(0.35);
    sfx('charge_release', 1);
    return true;
  }

  /**
   * FIX8: true when an enemy is inside the near part of the strike's first box (its back edge to 45% of its
   * width, plus one tick of lunge ahead): the lunge has closed in, it stops there, and the hit lands on that enemy
   * instead of sliding past it. A target further off is still lunged at.
   */
  function lungeContact(def, full) {
    if (!combat || !combat.anyIn || !def || !def.boxes[0]) return false;
    const b = def.boxes[0], cx = a.x[actor] + a.w[actor] / 2, fy = a.y[actor] + a.h[actor], ahead = def.lunge / TICK_RATE;
    const reach = (full ? b.w : b.w * 0.45) + ahead;              // once the hit is open, anything in the whole box stops it
    lungeBox[0] = p.facing >= 0 ? cx + b.x : cx - b.x - reach;
    lungeBox[1] = fy + b.y; lungeBox[2] = reach; lungeBox[3] = b.h;
    return combat.anyIn(lungeBox[0], lungeBox[1], lungeBox[2], lungeBox[3], TEAM.PLAYER) >= 0;
  }

  /** Start the SHOOT clip; the shot leaves on its PROJECTILE event (charged: the weapon's charged shot). */
  function beginShot(charged) {
    setMode(M.SHOOT);
    atk = null; atkPhase = 0; shotFired = false; chargedShot = !!charged;
    an.play(ANIM[weaponRanged.attacks[0].anim], true);
    if (vfx && vfx.beam) {                                         // aim line for the wind-up (G5)
      const x0 = a.x[actor] + a.w[actor] / 2 + p.facing * 8, y0 = a.y[actor] + a.h[actor] - 15;
      let ax1 = p.facing, ay1 = 0;
      if (combat) { aimBlaster(weaponRanged, x0, y0); ax1 = combat.aimDir[0]; ay1 = combat.aimDir[1]; }
      vfx.beam(x0, y0, x0 + ax1 * weaponRanged.range, y0 + ay1 * weaponRanged.range, vfx.ramps ? (vfx.ramps[weaponRanged.beamRamp] || 0) : 0, charged ? 2 : 1, COMBAT.blasterAimTicks);
    }
  }

  /** Lane ARSENAL: drop both charges (a hit landed, death). A held button must come up before it charges again. */
  function cancelCharge() {
    t[T.CHG_M] = 0; t[T.CHG_R] = 0; t[T.PEND_M] = 0; t[T.PEND_R] = 0;
    chargeReady[0] = chargeReady[1] = false;
    chargeLock[0] = input.down(ACTION.MELEE); chargeLock[1] = input.down(ACTION.RANGED);
  }

  /**
   * Lane ARSENAL: one tick of both charges. Holding MELEE or RANGED fills it while the hero may act (running,
   * jumping, rolling, attacking, shooting all keep it; a ladder or a ledge climb holds it still). Letting go
   * at full charge queues the charged move for CHARGE.buffer s; letting go earlier does nothing.
   */
  function updateCharge(dt) {
    const canHold = mode === M.FREE || mode === M.ROLL || mode === M.ATTACK || mode === M.SHOOT || mode === M.PARRY;
    for (let k = 0; k < 2; k++) {
      const act = k === 0 ? ACTION.MELEE : ACTION.RANGED, slot = k === 0 ? T.CHG_M : T.CHG_R;
      const shield = k === 1 && isShield();
      const has = k === 0 ? !!(weaponMelee && itemAttack(weaponMelee.id, 'charged')) : !!(weaponRanged && weaponRanged.charged) && !(shield && (t[T.SH_CD] > 0 || overheated));
      if (!input.down(act)) {
        // Round 10: lowering a charged shield never fires it. The release only leaves SHIELD_SLIDE for a MELEE press
        // that comes with it (a thumb sliding from the shield button onto the blade).
        if (t[slot] >= CHARGE.time && !chargeLock[k] && has) { if (shield) t[T.SH_ARM] = SHIELD_SLIDE; else t[k === 0 ? T.PEND_M : T.PEND_R] = CHARGE.buffer; }
        t[slot] = 0; chargeLock[k] = false; chargeReady[k] = false;
        continue;
      }
      if (!has || chargeLock[k] || !canHold) continue;
      const before = t[slot];
      t[slot] += dt;
      if (before < CHARGE.time && t[slot] >= CHARGE.time) {
        chargeReady[k] = true;
        sfx('charge_ready', 0.9);
        if (vfx && vfx.glint && attachTip >= 0) {
          an.attachPos(k === 0 ? attachTip : attachChest, v2);
          vfx.glint(k === 0 ? v2[0] : v2[0] + p.facing * 8, v2[1], 14, vfx.ramps ? (vfx.ramps[chargeRampName(k)] || 0) : 0, 10, 8);
        }
      }
    }
    // Lane ITEMS2: a weapon whose swing outlasts the buffer (holdPend, the maul) keeps the released charge until the swing ends.
    if (t[T.PEND_M] > 0 && !(mode === M.ATTACK && weaponMelee && weaponMelee.holdPend)) t[T.PEND_M] -= dt;
    if (t[T.PEND_R] > 0) t[T.PEND_R] -= dt;
    if (t[T.SH_CD] > 0) t[T.SH_CD] -= dt;
  }

  /** Round 10: the shield's charged move is its own input: MELEE while a fully charged shield is held. */
  function shieldStrikeInput() {
    if (isShield() && !overheated && t[T.SH_CD] <= 0 && ((chargeReady[1] && input.down(ACTION.RANGED)) || t[T.SH_ARM] > 0) && input.buffered(ACTION.MELEE, INPUT.attackBuffer)) {
      input.consume(ACTION.MELEE);
      t[T.PEND_R] = CHARGE.buffer; t[T.SH_ARM] = 0; t[T.CHG_R] = 0; t[T.CHG_M] = 0; chargeReady[0] = chargeReady[1] = false;
      chargeLock[0] = true; chargeLock[1] = input.down(ACTION.RANGED);
    }
    if (t[T.SH_ARM] > 0) t[T.SH_ARM] -= DT_SIM;
  }

  /** Round 10: what the charged shield move costs. */
  function payShieldStrike() {
    const c = weaponRanged.charged;
    p.shieldStrikes++;
    t[T.SH_CD] = c.cooldown || 0; t[T.HEAT] += c.heat || 0; t[T.HEAT_IDLE] = weaponRanged.coolDelay;
    if (t[T.HEAT] >= 1) { t[T.HEAT] = 1; overheated = true; shieldHeld = false; }
  }

  /**
   * The side (-1 or 1) of the nearer bank of the hazard the hero is in: from the cell under his
   * centre, the first cell left and right on the lowest hazard row he overlaps that is not hazard.
   * Ties and a pool wider than the scan go back the way he faces from (-facing).
   */
  function hazardExit() {
    const x0 = a.x[actor], y0 = a.y[actor], w = a.w[actor], h = a.h[actor];
    const cx = Math.floor((x0 + w * 0.5) / TS);
    let row = -1;
    for (let ty = Math.floor((y0 + h - 1) / TS); ty >= Math.floor(y0 / TS) && row < 0; ty--) {
      for (let tx = Math.floor(x0 / TS); tx <= Math.floor((x0 + w - 1) / TS); tx++) if (tiles.at(tx, ty) === TILE.HAZARD) { row = ty; break; }
    }
    if (row < 0) return -p.facing;
    let l = HAZARD_SCAN + 1, r = HAZARD_SCAN + 1;
    for (let k = 0; k <= HAZARD_SCAN; k++) if (tiles.at(cx - k, row) !== TILE.HAZARD) { l = k; break; }
    for (let k = 0; k <= HAZARD_SCAN; k++) if (tiles.at(cx + k, row) !== TILE.HAZARD) { r = k; break; }
    // Distance to the bank in px from the centre, so a hero near one edge goes to that edge.
    const fx = x0 + w * 0.5 - cx * TS;
    const dl = fx + (l - 1) * TS, dr = r * TS - fx;
    if (l > HAZARD_SCAN && r > HAZARD_SCAN) return -p.facing;
    return dl < dr ? -1 : dr < dl ? 1 : -p.facing;
  }

  function startRoll(ax) {
    if (mode !== M.ROLL && !a.setSize(actor, PLAYER.rollColliderW, PLAYER.rollColliderH, tiles, solids)) return false;
    input.consume(ACTION.ROLL);
    const air = !grounded;
    setMode(M.ROLL);
    small = true;
    face(ax);
    rollAir = air;
    if (air) airRolls--;
    t[T.ROLL] = 0; t[T.GLITCH] = 0;
    playAnim(ANIM.ROLL);
    bus.emit(EVENT.ROLL, id, a.x[actor], a.y[actor], p.facing);
    p.rolls++;
    if (air) { if (p.airDash) p.airDashes++; else p.rollsInAir++; }
    return true;
  }

  function doJump(kind) {
    input.consume(ACTION.JUMP);
    if (mode === M.ROLL && !tryStand()) return false;
    setMode(M.FREE);
    let vy = -(kind === 3 ? PLAYER.doubleJumpSpeed : kind === 2 ? PLAYER.wallJumpVy : PLAYER.jumpSpeed);
    // lift: a moving solid hands its speed over (capped)
    if (a.liftT[actor] > 0) {
      const lx = Math.max(-PLAYER.liftCapX, Math.min(PLAYER.liftCapX, a.liftX[actor]));
      const ly = Math.max(-PLAYER.liftCapY, Math.min(0, a.liftY[actor]));
      a.vx[actor] += lx; vy += ly;
    }
    a.vy[actor] = vy;
    t[T.COYOTE] = 0; t[T.WALL_COYOTE] = 0;
    jumped = true; grounded = false;
    if (an.hasState(ANIM.JUMP)) an.play(ANIM.JUMP, true);
    sfx('jump', 0.8);
    bus.emit(EVENT.JUMP, id, a.x[actor], a.y[actor], kind);
    p.jumps++;
    if (kind === 2) p.wallJumps++;
    else if (kind === 3) p.doubleJumps++;
    else if (Math.abs(a.vx[actor]) > 40) p.runJumps++;
    return true;
  }

  /** True when nothing to land on lies within SLAM_MIN_HEIGHT under the feet. */
  function highEnoughToSlam() {
    const feet = a.y[actor] + a.h[actor];
    const txL = Math.floor(a.x[actor] / TS), txR = Math.floor((a.x[actor] + a.w[actor] - 1) / TS);
    for (let ty = Math.ceil(feet / TS); ty * TS <= feet + SLAM_MIN_HEIGHT; ty++) {
      if (tiles.solidCell(txL, ty) || tiles.solidCell(txR, ty) || tiles.onewayCell(txL, ty) || tiles.onewayCell(txR, ty)) return false;
    }
    return true;
  }

  function startSlam() {
    if (input.pressed(ACTION.JUMP) || input.buffered(ACTION.JUMP, INPUT.jumpBuffer)) input.consume(ACTION.JUMP);
    setMode(M.SLAM);
    t[T.SLAM] = 0; t[T.SLAM_REC] = 0; t[T.SLAM_Y] = a.y[actor]; t[T.COYOTE] = 0; t[T.GLITCH] = 0;
    a.vx[actor] = 0; a.vy[actor] = 0;
    popT = 0;
    setAnim(ANIM.FALL);
    sfx('jump', 1);
    p.slams++;
  }

  /** The dive reached the floor: the shockwave, then a short crouch. */
  function slamImpact() {
    const x = a.x[actor] + a.w[actor] / 2, y = a.y[actor] + a.h[actor];
    const big = a.y[actor] - t[T.SLAM_Y] >= SLAM_BIG_FALL ? 1 : 0;
    const radius = big ? SLAM_BIG_RADIUS : SLAM_RADIUS;
    t[T.SLAM_REC] = SLAM_RECOVER;
    if (combat) combat.explosion(x, y - 8, radius, SLAM_DEF.attacks[big], TEAM.PLAYER, id);
    if (vfx) {
      const ramp = vfx.ramps ? (vfx.ramps.flame || 0) : 0;
      if (vfx.burst) vfx.burst(x, y - 4, radius, ramp, big ? 16 : 12);
      if (vfx.hitSpark) { vfx.hitSpark(x - 10, y - 2, -1, -0.5, 2); vfx.hitSpark(x + 10, y - 2, 1, -0.5, 2); }
    }
    if (particles && EM) { particles.emit(EM.DUST, x - 8, y - 1, -1, -0.5, 10); particles.emit(EM.DUST, x + 8, y - 1, 1, -0.5, 10); }
    if (camera) camera.shake(big ? 0.5 : 0.3);
    sfx('explosion', big ? 0.7 : 0.45);
    if (!playAnim(ANIM.LAND)) setAnim(ANIM.IDLE);
  }

  /** True when column tx holds a ladder cell in the body's rows (plus `reach` px under the feet). */
  function ladderInColumn(tx, reach) {
    const ty0 = Math.floor(a.y[actor] / TS), ty1 = Math.floor((a.y[actor] + a.h[actor] - 1 + reach) / TS);
    for (let ty = ty0; ty <= ty1; ty++) if (tiles.at(tx, ty) === TILE.LADDER) return true;
    return false;
  }

  /**
   * Centre x of the nearest ladder the hero may grab: his centre column, or the column
   * `catchPx` to either side (PLAYER.ladderCatch for Up). -1 when there is none.
   */
  function ladderNear(reach, catchPx) {
    const cx = a.x[actor] + a.w[actor] / 2;
    let best = -1, bd = 1e9;
    for (let k = -1; k <= 1; k++) {
      const tx = Math.floor((cx + k * catchPx) / TS);
      if (!ladderInColumn(tx, reach)) continue;
      const lx = tx * TS + TS / 2, dd = Math.abs(lx - cx);
      if (dd < bd) { bd = dd; best = lx; }
    }
    return best;
  }

  /** Centre x of the grabbed ladder while the body (plus `reach`) still overlaps it, else -1. */
  function ladderOn(reach) { return ladderCol >= 0 && ladderInColumn(ladderCol, reach) ? ladderCol * TS + TS / 2 : -1; }

  /** World y of the top edge of the grabbed ladder column (the cell under its top is a one-way top), or -1. */
  function ladderTopY() {
    if (ladderCol < 0) return -1;
    let ty = Math.floor((a.y[actor] + a.h[actor] + 2) / TS);
    if (tiles.at(ladderCol, ty) !== TILE.LADDER) return -1;
    while (ty > 0 && tiles.at(ladderCol, ty - 1) === TILE.LADDER) ty--;
    return ty * TS;
  }

  /** Near the top of a ladder (feet within 20 px under it) letting go puts the hero on top of it. */
  function snapToLadderTop(centreX) {
    const feet = a.y[actor] + a.h[actor], tx = Math.floor(centreX / TS), ty = Math.floor((feet - 1) / TS);
    if (tiles.at(tx, ty) !== TILE.LADDER || tiles.at(tx, ty - 1) === TILE.LADDER) return;
    const up = feet - ty * TS;
    if (up > 0 && up <= 20 && !tiles.rectHitsSolid(a.x[actor], ty * TS - a.h[actor], a.w[actor], a.h[actor])) a.setPos(actor, a.x[actor], ty * TS - a.h[actor]);
  }

  /** Corner correction: nudge sideways by up to `cornerCorrection` px so a clipped head corner slides past. */
  function cornerNudge() {
    const x = a.x[actor], y = a.y[actor], w = a.w[actor], h = a.h[actor];
    const first = a.vx[actor] < 0 ? -1 : 1;
    for (let k = 1; k <= PLAYER.cornerCorrection; k++) {
      for (let n = 0; n < 2; n++) {
        const s = n === 0 ? first : -first;
        if (!tiles.rectHitsSolid(x + s * k, y - 1, w, h) && !tiles.rectHitsSolid(x + s * k, y, w, h)) { a.x[actor] = x + s * k; return true; }
      }
    }
    return false;
  }

  /**
   * Ledge auto-climb. Looks for a lip (the top of a solid or one-way cell with nothing solid
   * above it) whose top is within +10 / -6 px of the hand: in the column the hero is pressing
   * into, or, for a one-way slab, in the hero's own column while rising with Up held.
   * Wave 1C: while the jump tops out (vy > -mantleVy) the window reaches PLAYER.mantleAbove px higher;
   * a lip caught up there is a mantle (a slower climb, counted in p.mantles).
   * On success the climb starts and true is returned.
   */
  function tryLedge(ax, vy) {
    const x = a.x[actor], y = a.y[actor], w = a.w[actor], h = a.h[actor];
    const handY = y + 4;
    const above = PLAYER.ledgeClimbAbove + (vy > -PLAYER.mantleVy ? PLAYER.mantleAbove : 0);
    const ty0 = Math.floor((handY - above) / TS), ty1 = Math.floor((handY + PLAYER.ledgeClimbBelow) / TS);
    const dir = ax > 0 ? 1 : ax < 0 ? -1 : 0;
    if (dir !== 0) {
      const tx = Math.floor((dir > 0 ? x + w + 1 : x - 2) / TS);
      for (let ty = ty0; ty <= ty1; ty++) {
        const lipY = ty * TS;
        if (lipY < handY - above || lipY > handY + PLAYER.ledgeClimbBelow) continue;
        const solid = tiles.solidCell(tx, ty);
        if (!solid && !tiles.onewayCell(tx, ty)) continue;
        if (tiles.solidCell(tx, ty - 1)) continue;
        if (!solid && vy < 0 && y + h <= lipY) continue;               // already above a one-way: just land on it
        // Round 4, finding 5: under the slab (not just beside its end) only Up climbs it.
        if (!solid && y + h > lipY && !input.down(ACTION.UP) && tiles.onewayCell(Math.floor((x + w / 2) / TS), ty)) continue;
        const ex = dir > 0 ? tx * TS + 2 : (tx + 1) * TS - 2 - w, ey = lipY - h;
        if (tiles.rectHitsSolid(ex, ey, w, h) || tiles.rectHitsSolid(x, ey, w, h)) continue;
        return beginLedge(ex, ey, dir, lipY < handY - PLAYER.ledgeClimbAbove);
      }
    }
    // from beneath a one-way slab
    if (vy <= 40 && vy > -200 && input.down(ACTION.UP)) {
      const tx = Math.floor((x + w / 2) / TS);
      for (let ty = ty0; ty <= ty1; ty++) {
        const lipY = ty * TS;
        if (lipY < handY - above || lipY > handY + PLAYER.ledgeClimbBelow) continue;
        if (!tiles.onewayCell(tx, ty) || y + h <= lipY) continue;
        const ey = lipY - h;
        if (tiles.rectHitsSolid(x, ey, w, h)) continue;
        return beginLedge(x, ey, p.facing, lipY < handY - PLAYER.ledgeClimbAbove);
      }
    }
    return false;
  }

  /**
   * Wave 1C: Up + Jump on the floor under a one-way floor whose top is at most PLAYER.popReach over the feet
   * (nothing solid between): a full jump that lifts the feet PLAYER.popClear over it and is not cut short by
   * a lifted thumb, so a tapped jump still gets there. The slab is one-way, so he rises through it and lands.
   * Returns true when the pop was made.
   */
  function tryPop() {
    const x = a.x[actor], y = a.y[actor], w = a.w[actor], h = a.h[actor], feet = y + h;
    const tx = Math.floor((x + w / 2) / TS);
    for (let ty = Math.floor((y - 1) / TS); ty * TS >= feet - PLAYER.popReach; ty--) {
      if (tiles.solidCell(tx, ty)) return false;
      if (!tiles.onewayCell(tx, ty)) continue;
      const lipY = ty * TS;
      if (tiles.rectHitsSolid(x, lipY - h, w, h)) return false;       // no room to stand on it
      const rise = feet - lipY + PLAYER.popClear;
      if (!doJump(0)) return false;
      a.vy[actor] = Math.min(a.vy[actor], -Math.sqrt(2 * PLAYER.gravityRise * rise));
      noCut = true;
      p.pops++;
      return true;
    }
    return false;
  }

  function beginLedge(ex, ey, dir, mantle) {
    setMode(M.LEDGE);
    ledgeTime = mantle ? PLAYER.mantleTime : PLAYER.ledgeClimbTime;
    if (mantle) p.mantles++;
    p.facing = dir;
    t[T.LEDGE] = 0; t[T.LX0] = a.x[actor]; t[T.LY0] = a.y[actor]; t[T.LX1] = ex; t[T.LY1] = ey;
    a.vx[actor] = 0; a.vy[actor] = 0;
    playAnim(ANIM.LEDGE_CLIMB);
    p.ledgeClimbs++;
    return true;
  }

  /** Lane ITEMS2: the shield comes up with a parry window of `ticks`. */
  function raiseShield(ax, ticks) {
    setMode(M.FREE); setMode(M.PARRY);
    shieldParry = true; face(ax);
    t[T.PARRY] = ticks / TICK_RATE + 0.06;
    if (combat) { combat.facing[id] = p.facing; combat.setParry(id, ticks + 1); }
    an.play(ANIM.PARRY, true);
  }

  /** Lane ITEMS2: a held shield takes a hit from the front. Returns the damage that got through. */
  function blockHit(amount, dir, knockX, flags, sourceId) {
    const s = weaponRanged.shield, got = amount * (1 - s.block);
    p.blockedHits++; p.blockedDamage += amount - got;
    t[T.HEAT] += s.heatPerBlock; t[T.HEAT_IDLE] = weaponRanged.coolDelay;
    if (t[T.HEAT] >= 1) { t[T.HEAT] = 1; overheated = true; shieldHeld = false; sfx('shield_break', 1); }
    else sfx('shield_block', 1);
    const absorbed = Math.min(p.shield, got);
    p.shield -= absorbed;
    t[T.SHIELD_DELAY] = Math.max(t[T.SHIELD_DELAY], COMBAT.shieldDelay * p.shieldDelayMul);
    if (t[T.IFRAME] <= 0) safeLong = false;
    t[T.IFRAME] = Math.max(t[T.IFRAME], 0.2);
    if (!(flags & DMG_FLAG.NO_KNOCKBACK)) a.vx[actor] = dir * knockX * 0.35;
    if (vfx) { vfx.hitSpark(a.x[actor] + a.w[actor] / 2 + p.facing * 11, a.y[actor] + 12, p.facing, -0.3, 2); }
    const rest = got - absorbed;
    p.damageTaken += got;
    if (rest > 0) { p.hp -= rest; if (p.hp <= 0) { if (p.secondChance > 0) { p.secondChance--; p.hp = Math.ceil(p.maxHp * 0.4); if (p.onSecondChance) p.onSecondChance(); } else die(dir, sourceId === undefined ? -1 : sourceId); } }
    return Math.max(0.001, got);
  }

  function die(dirX, sourceId) {
    setMode(M.DEAD);
    p.hp = 0; p.recoverable = 0; p.dead = true;
    t[T.DEAD_T] = 0;
    a.vx[actor] = dirX * 120; a.vy[actor] = -160;
    playAnim(ANIM.DEATH);
    bus.emit(EVENT.PLAYER_DIE, a.x[actor] + a.w[actor] / 2, a.y[actor] + a.h[actor], sourceId, 0);
  }

  /**
   * One of the two skill slots (lane LOOT: each slot has its own cooldown). The grenade is thrown
   * here; every other skill type is cast by deps.skills (game/skills.js).
   * @param {object} def @param {number} slot 1 or 2
   */
  function useSkill(def, slot) {
    const cd = slot === 2 ? T.SKILL2_CD : T.SKILL_CD;
    if (!def || t[cd] > 0) return false;
    const cost = def.energyCost || COMBAT.skillCostMin;
    if (p.energy < cost) { sfx('ui_move', 0.6); return false; }
    if (def.type === 'thrown') {
      if (!grenades) return false;
      const x = a.x[actor] + a.w[actor] / 2 + p.facing * 6, y = a.y[actor] + 8;
      if (grenades.throw(def, id, TEAM.PLAYER, x, y, p.facing, a.vx[actor]) < 0) return false;
    } else if (!skills || !skills.cast(def, p)) return false;
    if (!p.freeSkills) gainEnergy(-cost);
    t[cd] = (def.cooldown || 1) * p.cooldownMul;
    if (slot === 2) p.skill2CdMax = t[cd]; else p.skill1CdMax = t[cd];
    p.skillsUsed++;
    if (slot === 2) p.skill2Uses++; else p.skill1Uses++;
    return true;
  }

  const p = {
    id, actor,
    hp: COMBAT.playerHp, maxHp: COMBAT.playerHp, recoverable: 0,
    shield: COMBAT.shieldMax, maxShield: COMBAT.shieldMax,
    energy: COMBAT.energyPips, maxEnergy: COMBAT.energyPips,
    state: PSTATE.IDLE, facing: 1,
    /** RUNE bitset. MAG_GRIPS enables wall slide and wall jump. */
    abilities: d.abilities | 0,
    /** Off by default (brief). Set true to allow one air jump. */
    doubleJump: false,
    assists: Object.assign({}, ASSISTS),
    dead: false,
    medkits: medkitDef ? medkitDef.charges : 0,
    /** Stat chips per SCROLL colour. */
    chips: new Int32Array(3),
    /** Set by the interact system while the hero stands in an interact zone: E then interacts and skill 2 does not fire (G17). */
    inInteractZone: false,
    /** Counters for tests, stats screens and the HUD. */
    jumps: 0, slams: 0, rolls: 0, attacks: 0, shots: 0, ledgeClimbs: 0, skillsUsed: 0, damageTaken: 0,
    // wave 1C: ledge climbs that were mantles (a lip caught above the normal window); Up + Jump pops through a one-way floor
    mantles: 0, pops: 0,
    // FIX11 (round 11, finding 11): hits the hero landed on an enemy (combat.onHit), for the cold open's ATTACK step
    hitsDealt: 0,
    // lane TUTOR: moves the tutorial counts (game/tutor.js)
    runJumps: 0, wallJumps: 0, doubleJumps: 0, rollsInAir: 0, airDashes: 0, drops: 0, ladders: 0, combos: 0, parries: 0, parriesLanded: 0, skill1Uses: 0, skill2Uses: 0, heals: 0,
    // merge: the shield's own counts (RANGED raised it; its charged move was paid for, which is not a charged shot)
    shieldRaises: 0, shieldStrikes: 0,
    get shieldCarried() { return isShield(); },
    /** @type {((name:string, ev:object) => void) | null} extra handler for clip VFX events */
    onVfx: null,

    // ---- lane LOOT: what augments and OVERDRIVE change (game/augments.js, game/loadout.js set these)
    /** Run speed multiplier. */
    speedMul: 1,
    /** Divides the time per energy pip (2 = twice as fast). */
    energyRegenMul: 1,
    /** Multiplies the heat a shot adds. */
    heatMul: 1,
    /** Multiplies the delay before the shield regenerates. */
    shieldDelayMul: 1,
    /** Multiplies skill cooldowns. */
    cooldownMul: 1,
    /** Multiplies the speed of melee attack clips (OVERDRIVE). */
    attackSpeed: 1,
    /** Air rolls per jump, and true for the air dash (no gravity while it lasts, a longer dash). */
    airRollsMax: PLAYER.airRolls, airDash: false,
    /** Saves left that stop a killing blow (Second Chance). */
    secondChance: 0,
    /** True while skills cost no energy (OVERDRIVE). */
    freeSkills: false,
    /** Full length of the last cooldown of each skill slot, s (HUD rings). */
    skill1CdMax: 1, skill2CdMax: 1,
    /** @type {(() => boolean) | null} ACTION.ULT was pressed: true when it was used (loadout). */
    onUltimate: null,
    /** @type {((amount:number, sourceId:number, flags:number) => void) | null} the hero took damage (thorns). */
    onHurt: null,
    /** @type {(() => void) | null} a Second Chance was spent. */
    onSecondChance: null,

    // ---- lane ARSENAL
    /** Counters: charged melee strikes and charged shots made, hits the aegis blocked. */
    chargedMelee: 0, chargedShots: 0, blocks: 0,
    /** Lane TUTOR: blows in the carried melee weapon's combo (0 without one). */
    get comboLength() { return weaponMelee ? weaponMelee.attacks.length : 0; },
    /** @type {((sourceId:number, flags:number, counterStun:number) => void) | null} the aegis blocked a hit. */
    onBlock: null,
    /** Melee and ranged charge 0..1 (1 = full), and true once full (the ready cue has played). */
    get chargeMelee() { return Math.min(1, t[T.CHG_M] / CHARGE.time); },
    get chargeRanged() { return Math.min(1, t[T.CHG_R] / CHARGE.time); },
    get chargeReadyMelee() { return chargeReady[0]; },
    get chargeReadyRanged() { return chargeReady[1]; },
    /** Round 10: a charged shield is held: MELEE now fires its move. And seconds until it can charge again. */
    get shieldArmed() { return chargeReady[1] && isShield() && input.down(ACTION.RANGED); },
    get shieldCooldown() { return Math.max(0, t[T.SH_CD]); },
    /** True while a charge has been held long enough to show (glow, slower walk). */
    get charging() { return t[T.CHG_M] >= CHARGE.show || t[T.CHG_R] >= CHARGE.show; },
    // ---- lane ITEMS2: the shield
    /** True while a shield is in the hero's guard: held, or in its parry window. */
    get shieldRaised() { return !p.dead && isShield() && (shieldHeld || (mode === M.PARRY && shieldParry)); },
    /** True while the shield's parry window is running. */
    get parryOpen() { return mode === M.PARRY && shieldParry; },
    /** True when the last parry was the shield's (game/gear.js adds its counter). Hits a held shield took. */
    lastParryShield: false, blockedHits: 0, blockedDamage: 0,
    /** Seconds the hardlight aegis stays up. */
    get guardT() { return t[T.GUARD] > 0 ? t[T.GUARD] : 0; },
    /** Raise the aegis for `seconds`; a melee attacker it blocks is staggered for `counterStun` ticks. */
    setGuard(seconds, counterStun) { t[T.GUARD] = seconds; guardStun = counterStun | 0; },

    /** Feet centre in world px. */
    get x() { return a.x[actor] + a.w[actor] / 2; },
    get y() { return a.y[actor] + a.h[actor]; },
    /** Where the feet centre was before the last update (for render interpolation). */
    get prevX() { return t[T.PREV_X]; },
    get prevY() { return t[T.PREV_Y]; },
    get vx() { return a.vx[actor]; },
    get vy() { return a.vy[actor]; },
    get grounded() { return grounded; },
    /** True from the hang of a down slam until its landing crouch ends. */
    get slamming() { return mode === M.SLAM; },
    get stateName() { return PSTATE_NAMES[p.state]; },
    /** Blaster heat 0..1 and the overheat lock. */
    get heat() { return t[T.HEAT]; },
    get overheated() { return overheated; },
    /** Combo step of the current melee attack (0-based), -1 when not attacking. */
    get combo() { return mode === M.ATTACK ? combo : -1; },
    /** True while a melee hit window is open. */
    get hitActive() { return hitHandle >= 0 || (mode === M.ATTACK && atkPhase === 1); },
    get invulnerable() { return t[T.IFRAME] > 0 || (mode === M.ROLL && t[T.ROLL] >= PLAYER.rollIFrameStart && t[T.ROLL] < PLAYER.rollIFrameEnd) || mode === M.LEDGE || mode === M.SLAM; },
    /** True while the hero should blink: a hurt, Second Chance or Phase Blink safety window is running. */
    get safeBlink() { return safeLong && t[T.IFRAME] > 0 && mode !== M.DEAD; },
    get weapons() { return { melee: weaponMelee, ranged: weaponRanged, skill1, skill2, medkit: medkitDef }; },
    /** Cooldown left on skills, seconds (slot 1, slot 2). */
    get skillCooldown() { return t[T.SKILL_CD]; },
    get skill2Cooldown() { return t[T.SKILL2_CD]; },
    /** Seconds until the next energy pip, 0..COMBAT.energyRegenTime / energyRegenMul. */
    get energyTimer() { return t[T.ENERGY]; },
    /** Gives i-frames for `seconds` (Phase Blink, Second Chance). */
    protect(seconds) { if (t[T.IFRAME] < seconds) { if (t[T.IFRAME] <= 0) safeLong = false; t[T.IFRAME] = seconds; if (seconds >= 0.5) safeLong = true; } },
    /** Clears both skill cooldowns (OVERDRIVE starts). */
    resetCooldowns() { t[T.SKILL_CD] = 0; t[T.SKILL2_CD] = 0; },
    /**
     * Phase Blink: move the body `dx` px along x at once, stopped by walls of the hero's grid.
     * Keeps the vertical speed at 0 for the tick. Returns the px moved (signed).
     */
    blinkBy(dx) {
      const x0 = a.x[actor];
      a.moveExactX(actor, Math.round(dx), tiles, solids);
      const moved = a.x[actor] - x0;
      a.vy[actor] = 0;
      if (an.shift && moved !== 0) an.shift(moved, 0);
      return moved;
    },

    /** slot: 'melee' | 'ranged' | 'skill1' | 'skill2' | 'medkit'. */
    equip(slot, def) {
      if (slot === 'melee') weaponMelee = def;
      else if (slot === 'ranged') weaponRanged = def;
      else if (slot === 'skill1') skill1 = def;
      else if (slot === 'skill2') skill2 = def;
      else if (slot === 'medkit') { medkitDef = def; p.medkits = def ? def.charges : 0; }
    },

    /** Room swap or respawn: new collision grid, hero at (x, y) (feet centre). */
    setRoom(newTiles, x, y, newRayTiles) {
      tiles = newTiles; rayTiles = newRayTiles || newTiles;
      p.teleport(x, y);
    },

    teleport(x, y) {
      const ox = a.x[actor] + a.w[actor] / 2, oy = a.y[actor] + a.h[actor];
      if (mode !== M.DEAD) setMode(M.FREE);
      tryStand();
      a.setPos(actor, x - a.w[actor] / 2, y - a.h[actor]);
      a.vx[actor] = 0; a.vy[actor] = 0;
      t[T.PREV_X] = x; t[T.PREV_Y] = y;
      if (an.shift) an.shift(x - ox, y - oy);
    },

    /** Full reset for a new run or a respawn. */
    reset(x, y) {
      mode = M.FREE; small = false; overheated = false; atk = null; hitHandle = -1; combo = 0;
      t.fill(0);
      chargeLock[0] = chargeLock[1] = false; chargeReady[0] = chargeReady[1] = false; chargedShot = false;
      lungeStop = false; strikeRestart = false; jumpWaitT = 0; noCut = false;   // FIX8
      downUpT = DOWN_TAP_REST;
      shieldHeld = false; shieldParry = false;
      a.w[actor] = PLAYER.colliderW; a.h[actor] = PLAYER.colliderH; a.flags[actor] = BODY;
      popT = 0;
      p.hp = p.maxHp; p.recoverable = 0; p.shield = p.maxShield; p.energy = p.maxEnergy; p.dead = false;
      p.medkits = medkitDef ? medkitDef.charges : 0;
      p.teleport(x, y);
      p.registerCombat();
      setAnim(ANIM.IDLE);
      p.state = PSTATE.IDLE;
    },

    /** (Re)adds the hero's hurtbox to combat. Call after combat.clear(). */
    registerCombat() {
      if (!combat) return;
      combat.register(id, TEAM.PLAYER, actor, p.hp, ENTITY.PLAYER, 0);
      combat.setHandler(id, p);
      p.refreshDamage();
    },

    refreshDamage() { if (combat) combat.damageMul[id] = Math.pow(COMBAT.chipDamageMul, p.chips[0]); },

    /** Heals and clears that much recoverable health. */
    heal(amount) {
      p.hp = Math.min(p.maxHp, p.hp + amount);
      if (p.recoverable > p.maxHp - p.hp) p.recoverable = p.maxHp - p.hp;
    },

    gainEnergy,

    /**
     * Health model (G2). Called by combat (this object is the hero's damage handler) and by hazards.
     * Shield absorbs first; the rest comes off health and 80% of it becomes recoverable (rally).
     * @returns {number} damage dealt (0 when ignored)
     */
    takeDamage(amount, dirX, knockX, knockY, flags, sourceId) {
      if (mode === M.DEAD || amount <= 0) return 0;
      if (p.invulnerable && !(flags & DMG_FLAG.UNBLOCKABLE)) return 0;
      const dir = dirX >= 0 ? 1 : -1;
      // Lane ITEMS2: a raised shield takes most of a hit from the front, without a flinch; each block heats it.
      if (shieldHeld && isShield() && !(flags & DMG_FLAG.UNBLOCKABLE) && p.facing === -dir) return blockHit(amount, dir, knockX, flags, sourceId);
      // Lane ARSENAL: the hardlight aegis blocks every hit from the front (dir pushes away from the attacker).
      if (t[T.GUARD] > 0 && !(flags & DMG_FLAG.UNBLOCKABLE) && p.facing === -dir) {
        p.blocks++;
        if (p.onBlock) p.onBlock(sourceId === undefined ? -1 : sourceId, flags, guardStun);
        return 0;
      }
      cancelCharge();                                    // lane ARSENAL: a hit that lands ends both charges
      const absorbed = Math.min(p.shield, amount);
      if (absorbed > 0) {
        p.shield -= absorbed;
        // The word floats over the damage number. Wave 1A: the last argument is who broke it (-1 none), for the freeze.
        if (p.shield <= 0) { p.shield = 0; bus.emit(EVENT.SHIELD_BREAK, id, p.x, p.y - 56, sourceId === undefined ? -1 : sourceId); }
      }
      const rest = amount - absorbed;
      // Round 4, finding 2: being shot holds the shield down longer than a melee hit does.
      t[T.SHIELD_DELAY] = Math.max(t[T.SHIELD_DELAY], ((flags & DMG_FLAG.PROJECTILE) ? COMBAT.shieldDelayShot : COMBAT.shieldDelay) * p.shieldDelayMul);
      p.damageTaken += amount;
      if (mode === M.USE) { setMode(M.FREE); t[T.USE] = 0; }
      if (rest <= 0) {                                   // the shield took all of it: no flinch
        if (t[T.IFRAME] <= 0) safeLong = false;
        t[T.IFRAME] = Math.max(t[T.IFRAME], 0.25);
        if (!(flags & DMG_FLAG.NO_KNOCKBACK)) a.vx[actor] = dir * knockX * 0.3;
        return amount;
      }
      p.hp -= rest;
      if (p.onHurt) p.onHurt(rest, sourceId === undefined ? -1 : sourceId, flags);
      if (p.hp <= 0 && p.secondChance > 0) {
        // Lane LOOT, Second Chance: the killing blow leaves 40% health and two seconds of safety.
        p.secondChance--;
        p.hp = Math.ceil(p.maxHp * 0.4); p.recoverable = 0;
        t[T.IFRAME] = Math.max(t[T.IFRAME], 2); safeLong = true;
        if (p.onSecondChance) p.onSecondChance();
        return amount;
      }
      if (p.hp <= 0) { die(dir, sourceId === undefined ? -1 : sourceId); return amount; }
      p.recoverable = Math.min(p.maxHp - p.hp, p.recoverable + rest * COMBAT.rallyFraction);
      t[T.RALLY_DELAY] = COMBAT.rallyDrainDelay;
      setMode(M.HURT);
      t[T.HURT] = COMBAT.hurtLock; t[T.IFRAME] = COMBAT.hurtIFrames; safeLong = true;
      if (!(flags & DMG_FLAG.NO_KNOCKBACK)) { a.vx[actor] = dir * Math.min(knockX, 180); a.vy[actor] = -Math.min(knockY, 140); }
      playAnim(ANIM.HURT);
      return amount;
    },

    /** Wire these to combat.onHit / combat.onParry (createPlayer chains them itself when deps.combat is given). */
    onCombatHit(attackerId, targetId, def, isCrit, killed) {
      if (attackerId !== id) return;
      if (!combat || combat.team[targetId] === TEAM.ENEMY) p.hitsDealt++;
      // rally: dealing damage wins back recoverable health
      if (p.recoverable > 0 && combat) {
        const back = Math.min(p.recoverable, combat.lastDealt * COMBAT.rallyRegain);
        p.hp += back; p.recoverable -= back;
        t[T.RALLY_DELAY] = COMBAT.rallyDrainDelay;
      }
      if (killed && combat && (combat.flags[targetId] & 1)) gainEnergy(COMBAT.energyPerEliteKill);
    },
    onCombatParry(defenderId) {
      if (defenderId !== id) return;
      p.parriesLanded++;                                 // lane TUTOR
      p.lastParryShield = mode === M.PARRY && shieldParry && isShield();   // lane ITEMS2
      gainEnergy(COMBAT.energyPerParry);
      t[T.IFRAME] = Math.max(t[T.IFRAME], 0.35);
      t[T.PARRY] = 0;                                    // no whiff lock: the hero may act at once
      if (mode === M.PARRY) setMode(M.FREE);
    },

    /** Convenience for tick slot 11: camera.follow with this hero's numbers. */
    cameraFollow(cam) {
      cam.follow(p.x, p.y, a.vx[actor], a.vy[actor], p.facing, grounded, mode === M.LADDER || mode === M.LEDGE);
    },

    /** One fixed tick. dt = clock.dtFor(TIMEGROUP.PLAYER, player.id); 0 holds everything (hitstop). */
    update(dt) {
      if (dt <= 0) { animate(0, grounded); return; }
      hover = false;
      t[T.PREV_X] = a.x[actor] + a.w[actor] / 2; t[T.PREV_Y] = a.y[actor] + a.h[actor];

      // ---- timers and resources
      if (t[T.ROLL_CD] > 0) t[T.ROLL_CD] -= dt;
      if (t[T.IFRAME] > 0) t[T.IFRAME] -= dt;
      if (t[T.LEDGE_CD] > 0) t[T.LEDGE_CD] -= dt;
      if (t[T.LADDER_CD] > 0) t[T.LADDER_CD] -= dt;
      if (t[T.SKILL_CD] > 0) t[T.SKILL_CD] -= dt;
      if (t[T.SKILL2_CD] > 0) t[T.SKILL2_CD] -= dt;
      if (t[T.WALL_LOCK] > 0) t[T.WALL_LOCK] -= dt;
      if (t[T.DROP] > 0) { t[T.DROP] -= dt; if (t[T.DROP] <= 0 && mode !== M.LADDER) a.flags[actor] &= ~ACTOR_FLAG.IGNORE_ONEWAY; }
      const downRest = downUpT;                  // how long Down was up before this tick (read by the slam below)
      downUpT = input.down(ACTION.DOWN) ? 0 : downUpT + dt;
      if (mode !== M.DEAD) {
        if (t[T.SHIELD_DELAY] > 0) t[T.SHIELD_DELAY] -= dt;
        else if (p.shield < p.maxShield) p.shield = Math.min(p.maxShield, p.shield + COMBAT.shieldRegen * dt);
        if (p.energy < p.maxEnergy) { t[T.ENERGY] += dt; if (t[T.ENERGY] >= COMBAT.energyRegenTime / p.energyRegenMul) { t[T.ENERGY] = 0; gainEnergy(1); } } else t[T.ENERGY] = 0;
        if (p.recoverable > 0) {
          if (t[T.RALLY_DELAY] > 0) t[T.RALLY_DELAY] -= dt;
          else { p.recoverable -= COMBAT.rallyDrainRate * p.maxHp * dt; if (p.recoverable < 0) p.recoverable = 0; }
        }
        const rd = weaponRanged;
        if (t[T.HEAT_IDLE] > 0) t[T.HEAT_IDLE] -= dt;
        else if (t[T.HEAT] > 0 && rd) {
          t[T.HEAT] -= (overheated ? rd.overheatCoolRate : rd.coolRate) * dt;
          if (t[T.HEAT] <= 0) { t[T.HEAT] = 0; overheated = false; }
        }
      }

      const wasGrounded = grounded;
      grounded = mode !== M.LADDER && mode !== M.LEDGE && a.onGround(actor, tiles, solids);
      const ax = mode === M.DEAD ? 0 : input.axisX();
      const axDir = ax > 0.01 ? 1 : ax < -0.01 ? -1 : 0;
      let vx = a.vx[actor], vy = a.vy[actor];
      if (grounded) { airRolls = p.airRollsMax; airJumps = p.doubleJump ? 1 : 0; t[T.WALL_T] = 0; }

      // ---- ledge climb in progress: the body is moved along a fixed path, nothing else runs
      if (mode === M.LEDGE) {
        t[T.LEDGE] += dt;
        const u = Math.min(1, t[T.LEDGE] / ledgeTime);
        const uy = Math.min(1, u / 0.6), ux = u <= 0.6 ? 0 : (u - 0.6) / 0.4;
        a.setPos(actor, t[T.LX0] + (t[T.LX1] - t[T.LX0]) * ux, t[T.LY0] + (t[T.LY1] - t[T.LY0]) * uy);
        a.vx[actor] = 0; a.vy[actor] = 0;
        if (u >= 1) { setMode(M.FREE); grounded = true; t[T.LEDGE_CD] = 0.1; setAnim(axDir !== 0 ? ANIM.RUN : ANIM.IDLE); }
        animate(dt, u >= 1);
        finish();
        return;
      }

      // ---- dead: fall, slide to a stop, hold the last frame
      if (mode === M.DEAD) {
        t[T.DEAD_T] += dt;
        vx = approach(vx, 0, (grounded ? PLAYER.groundDecel : PLAYER.airDecel) * dt);
        move(vx, vy, dt, false, 0);
        animate(dt, grounded);
        finish();
        return;
      }

      // ---- hazards
      if (t[T.IFRAME] <= 0 && mode !== M.ROLL && a.touches(actor, TILE.HAZARD, tiles)) {
        const out = hazardExit();
        if (combat) combat.damage(id, HAZARD_DAMAGE, out, 120, 200, DMG_FLAG.UNBLOCKABLE, -1);
        else p.takeDamage(HAZARD_DAMAGE, out, 120, 200, DMG_FLAG.UNBLOCKABLE, -1);
        if (mode === M.DEAD) { animate(dt, grounded); finish(); return; }
        a.vx[actor] = out * HAZARD_POP_X; a.vy[actor] = -HAZARD_POP_Y; grounded = false;
        popT = HAZARD_POP_TIME; popDir = out;
        vx = a.vx[actor]; vy = a.vy[actor];
      }

      // ---- hurt lock
      if (mode === M.HURT) {
        t[T.HURT] -= dt;
        if (t[T.HURT] <= 0) setMode(M.FREE);
      }

      // ---- ladder (G5, play-test 1): Up or Down near a ladder grabs it. The catch is wide
      // (PLAYER.ladderCatch px each side of the centre line), so a thumb stick that drifts does not miss it.
      if (mode === M.FREE && t[T.LADDER_CD] <= 0) {
        const up = input.down(ACTION.UP), down = input.down(ACTION.DOWN) && !input.down(ACTION.JUMP);
        // Up catches wide. Down catches only on the centre line, and not while dropping through a slab
        // (Down + Jump next to a ladder must not end on the ladder).
        let lx = up ? ladderNear(0, PLAYER.ladderCatch) : down && !grounded && t[T.DROP] <= 0 ? ladderNear(0, 0) : -1;
        if (lx < 0 && down && grounded && ladderNear(0, 0) < 0) lx = ladderNear(2, 0);   // standing on its top: Down climbs in
        if (lx >= 0) {
          setMode(M.LADDER);
          ladderCol = Math.floor(lx / TS);
          a.flags[actor] |= ACTOR_FLAG.IGNORE_ONEWAY;
          t[T.DROP] = 0;
          grounded = false;
        }
      }
      if (mode === M.LADDER) {
        const lx = ladderOn(2);
        const dirY = (input.down(ACTION.DOWN) ? 1 : 0) - (input.down(ACTION.UP) ? 1 : 0);
        let leave = lx < 0;
        // Round 4, finding 11: an attack, shot, parry or roll lets go of the ladder and starts at once.
        if (!leave && (input.buffered(ACTION.MELEE, INPUT.attackBuffer) || input.buffered(ACTION.RANGED, INPUT.attackBuffer) ||
            input.buffered(ACTION.PARRY, INPUT.attackBuffer) || input.buffered(ACTION.ROLL, INPUT.rollBuffer))) {
          snapToLadderTop(lx);
          t[T.LADDER_CD] = 0.35;
          face(axDir);
          setMode(M.FREE);
          a.vx[actor] = 0; a.vy[actor] = 0;
        } else if (!leave) {
          const want = Math.round(lx - a.w[actor] / 2);
          a.moveX(actor, approach(a.x[actor], want, TS / PLAYER.ladderSnapTicks) - a.x[actor], tiles, solids);
          a.vx[actor] = 0; a.vy[actor] = 0;
          const rideY = a.y[actor];
          const blocked = a.moveY(actor, dirY * PLAYER.ladderSpeed * dt, tiles, solids);
          if (ladderRide >= 0 && (ladderRide += Math.abs(a.y[actor] - rideY)) >= 32) { ladderRide = -1; p.ladders++; }
          if (blocked && dirY > 0) leave = true;                          // reached the floor
          if (ladderOn(0) < 0) {                                          // climbed off the top: it is a one-way
            leave = true;
            if (dirY < 0) {
              // Step off on top by itself: feet on the ladder's top edge, standing.
              const top = ladderTopY();
              if (top >= 0 && top <= a.y[actor] + a.h[actor] + 3 && !tiles.rectHitsSolid(a.x[actor], top - a.h[actor], a.w[actor], a.h[actor])) a.setPos(actor, a.x[actor], top - a.h[actor]);
              t[T.IFRAME] = Math.max(t[T.IFRAME], LADDER_EXIT_SAFE);
            }
          }
          face(axDir);
          if ((p.assists.buffer ? input.buffered(ACTION.JUMP, INPUT.jumpBuffer) : input.pressed(ACTION.JUMP))) {
            input.consume(ACTION.JUMP);
            t[T.LADDER_CD] = 0.25;
            setMode(M.FREE);
            if (!input.down(ACTION.DOWN)) { a.vx[actor] = axDir * PLAYER.runSpeed * 0.6; doJump(0); }
            leave = false;
          } else if (!leave) {
            setAnim(ANIM.LADDER);
            a.vy[actor] = dirY * PLAYER.ladderSpeed;                      // for the animator and the camera only
            animate(dirY !== 0 ? dt * 2 * PLAYER.ladderSpeed / 80 : 0, false);   // the clip was timed for 80 px/s
            a.vy[actor] = 0;
            finish();
            return;
          }
        }
        if (leave) { setMode(M.FREE); t[T.LADDER_CD] = 0.12; }
        grounded = a.onGround(actor, tiles, solids);
        vx = a.vx[actor]; vy = a.vy[actor];
      }

      // ---- lane ARSENAL: charges, the aegis, the streaks of a charged lunge
      updateCharge(dt);
      if (t[T.GUARD] > 0) t[T.GUARD] -= dt;
      if (t[T.CHG_FX] > 0) {
        t[T.CHG_FX] -= dt;
        if (((t[T.CHG_FX] * 60) | 0) % 2 === 0 && vfx && vfx.glitchTrail) vfx.glitchTrail(id, a.x[actor] + a.w[actor] / 2 - 9 - p.facing * 8, a.y[actor] - 2, 18, 24);
      }

      shieldStrikeInput();
      // ---- actions, in priority order. Input stays buffered through hitstop and locked states.
      const acting = mode !== M.HURT && mode !== M.USE;
      if (acting) {
        // roll
        if (input.buffered(ACTION.ROLL, INPUT.rollBuffer) && t[T.ROLL_CD] <= 0 && (grounded || airRolls > 0) && mode !== M.ROLL &&
            (canAct(CANCEL.ROLL) || (p.assists.rollCancel && (mode === M.ATTACK || mode === M.SHOOT || mode === M.PARRY) && hitHandle < 0))) {
          startRoll(axDir);
        }
        // parry
        if (input.buffered(ACTION.PARRY, INPUT.attackBuffer) && mode !== M.PARRY && canAct(CANCEL.PARRY) && an.hasState(ANIM.PARRY)) {
          if (mode !== M.ROLL || tryStand()) {
            input.consume(ACTION.PARRY);
            shieldParry = false;
            setMode(M.PARRY);
            face(axDir);
            t[T.PARRY] = COMBAT.parryWhiffLock;
            if (combat) { combat.facing[id] = p.facing; combat.setParry(id, Math.round(COMBAT.parryWindow * TICK_RATE) + 1); }
            an.play(ANIM.PARRY, true);
            p.parries++;
          }
        }
        // melee: start, or chain inside the ATTACK cancel window
        if (input.buffered(ACTION.MELEE, INPUT.attackBuffer) && weaponMelee) {
          if (mode === M.ATTACK) {
            if ((an.cancelMask & CANCEL.ATTACK) !== 0 || an.done) startAttack(combo + 1 < weaponMelee.attacks.length ? combo + 1 : 0, axDir);
          } else if (canAct(CANCEL.ATTACK)) startAttack(0, axDir);
        }
        // ranged
        if (input.buffered(ACTION.RANGED, INPUT.attackBuffer) && isShield()) {   // lane ITEMS2: raise the shield (a parry window)
          if (!(mode === M.PARRY && shieldParry) && canAct(CANCEL.PARRY)) {
            if (overheated) { input.consume(ACTION.RANGED); sfx('ui_move', 0.6); }
            else if ((mode !== M.ROLL || tryStand()) && an.hasState(ANIM.PARRY)) { input.consume(ACTION.RANGED); raiseShield(axDir, weaponRanged.shield.parryTicks); sfx('shield_up', 0.8); p.shieldRaises++; }
          }
        } else if (input.buffered(ACTION.RANGED, INPUT.attackBuffer) && weaponRanged && mode !== M.SHOOT && canAct(CANCEL.ATTACK)) {
          if (overheated) { input.consume(ACTION.RANGED); sfx('ui_move', 0.6); }
          else if ((mode !== M.ROLL || tryStand()) && an.hasState(ANIM[weaponRanged.attacks[0].anim])) {
            input.consume(ACTION.RANGED);
            face(axDir);
            beginShot(false);
          }
        }
        // Lane ARSENAL: a full charge let go starts the charged move as soon as the hero may act.
        if (t[T.PEND_M] > 0 && weaponMelee && (mode !== M.ATTACK || atk !== itemAttack(weaponMelee.id, 'charged')) && canAct(CANCEL.ATTACK)) startChargedAttack(axDir);
        if (t[T.PEND_R] > 0 && isShield() && canAct(CANCEL.ATTACK)) {          // lane ITEMS2: the shield's charged move
          if (weaponRanged.charged.mode === 'ram') { if (startChargedAttack(axDir, weaponRanged)) payShieldStrike(); }
          else if (gear) { t[T.PEND_R] = 0; raiseShield(axDir, 10); p.chargedShots++; gear.pulse(weaponRanged, p); payShieldStrike(); }
          else t[T.PEND_R] = 0;
        } else if (t[T.PEND_R] > 0 && weaponRanged && canAct(CANCEL.ATTACK) && !(mode === M.SHOOT && !shotFired)) {
          t[T.PEND_R] = 0;
          if (overheated) sfx('ui_move', 0.6);
          else if ((mode !== M.ROLL || tryStand()) && an.hasState(ANIM[weaponRanged.attacks[0].anim])) { face(axDir); beginShot(true); }
        }
        // lane LOOT: OVERDRIVE, from any state the hero can act in
        if (input.pressed(ACTION.ULT) && p.onUltimate && mode !== M.LADDER) { if (p.onUltimate()) input.consume(ACTION.ULT); }
        // skills and the medkit
        // FIX7 (finding 6): skills are buffered like attacks and may start in an attack's cancel window, so a
        // press during a swing, shot, parry or roll is not lost. One try per press: a refused cast uses it up.
        const castOk = mode === M.FREE || ((mode === M.ATTACK || mode === M.SHOOT || mode === M.PARRY) && canAct(CANCEL.ATTACK));
        if (castOk) {
          if (input.buffered(ACTION.SKILL1, INPUT.skillBuffer) && skill1) { useSkill(skill1, 1); input.consume(ACTION.SKILL1); }
          if (input.buffered(ACTION.SKILL2, INPUT.skillBuffer) && skill2 && !p.inInteractZone) { useSkill(skill2, 2); input.consume(ACTION.SKILL2); }
        }
        if (mode === M.FREE) {
          if (input.pressed(ACTION.MEDKIT) && medkitDef && p.medkits > 0 && p.hp < p.maxHp && grounded) {
            input.consume(ACTION.MEDKIT);
            setMode(M.USE);
            t[T.USE] = medkitDef.useTicks / TICK_RATE;
            sfx('medkit', 1);
          }
        }
      }
      if (mode === M.USE) {
        t[T.USE] -= dt;
        if (t[T.USE] <= 0) { p.medkits--; p.heal(p.maxHp * medkitDef.heal); setMode(M.FREE); p.heals++; }
      }

      shieldHeld = isShield() && input.down(ACTION.RANGED) && !overheated && mode === M.FREE;   // lane ITEMS2

      // ---- horizontal velocity
      const water = a.touches(actor, TILE.WATER, tiles);
      const runSpeed = PLAYER.runSpeed * p.speedMul * (water ? PLAYER.waterRunScale : 1);
      if (mode === M.ROLL) {
        t[T.ROLL] += dt;
        const scale = rollAir ? (p.airDash ? AIR_DASH_SCALE : PLAYER.airRollScale) : 1;
        if (rollAir && p.airDash && t[T.ROLL] <= PLAYER.rollBoostTime) { vy = 0; hover = true; }   // the air dash holds its height
        if (t[T.ROLL] <= PLAYER.rollBoostTime) vx = p.facing * PLAYER.rollSpeed * scale;
        else vx = approach(vx, p.facing * runSpeed * scale, PLAYER.groundDecel * dt);
        t[T.GLITCH] -= 1;
        if (t[T.GLITCH] <= 0 && vfx && vfx.glitchTrail) { t[T.GLITCH] = 2; vfx.glitchTrail(id, a.x[actor] + 5 - p.facing * 16 - 9, a.y[actor] - 4, 18, 16); }
        if (t[T.ROLL] >= PLAYER.rollTime) {
          if (tryStand()) { setMode(M.FREE); t[T.ROLL_CD] = PLAYER.rollCooldown; }
          else vx = p.facing * runSpeed * 0.6;                            // no headroom: keep crawling
        }
      } else if (mode === M.ATTACK && chargedAtk && atkPhase < 2 && atk && atk.lunge > 0) {
        // lane ARSENAL: the charged strike lunges until its hit closes. FIX8: it stops at the first enemy it reaches.
        if (!lungeStop && !atk.through && lungeContact(atk, atkPhase === 1)) lungeStop = true;
        vx = lungeStop ? approach(vx, 0, PLAYER.groundDecel * 4 * dt) : p.facing * atk.lunge;
      } else if (mode === M.ATTACK || mode === M.SHOOT || mode === M.PARRY || mode === M.USE) {
        if (grounded) vx = approach(vx, 0, PLAYER.groundDecel * 0.35 * dt);
        else vx = approach(vx, axDir * runSpeed * 0.6, PLAYER.airAccel * 0.5 * dt);
        if (mode === M.PARRY) { t[T.PARRY] -= dt; if (an.done || t[T.PARRY] <= 0) setMode(M.FREE); }
        else if (mode !== M.USE && (an.done || (axDir !== 0 && (an.cancelMask & CANCEL.MOVE) !== 0))) setMode(M.FREE);
      } else if (mode === M.SLAM) {
        vx = 0;
        if (t[T.SLAM_REC] > 0) {                                          // the landing crouch
          t[T.SLAM_REC] -= dt;
          if (t[T.SLAM_REC] <= 0) setMode(M.FREE);
        } else {
          t[T.SLAM] += dt;
          if (t[T.SLAM] < SLAM_HANG) { vy = 0; hover = true; }
          else {
            vy = SLAM_SPEED;
            t[T.GLITCH] -= 1;
            if (t[T.GLITCH] <= 0 && vfx && vfx.glitchTrail) { t[T.GLITCH] = 2; vfx.glitchTrail(id, a.x[actor] + a.w[actor] / 2 - 9, a.y[actor] - 14, 18, 26); }
            if (t[T.SLAM] > SLAM_MAX_TIME) setMode(M.FREE);
          }
        }
      } else if (mode === M.HURT) {
        vx = approach(vx, 0, (grounded ? COMBAT.knockFriction : PLAYER.airDecel) * dt);
      } else {
        if (t[T.WALL_LOCK] <= 0) {
          face(axDir);
          // Lane ARSENAL: the hero walks while a charge he can see builds.
          const target = ax * runSpeed * (grounded && shieldHeld ? weaponRanged.shield.walk : grounded && (t[T.CHG_M] >= CHARGE.show || t[T.CHG_R] >= CHARGE.show) ? CHARGE.walk : 1);
          let accel;
          if (grounded) accel = axDir === 0 ? PLAYER.groundDecel : (vx !== 0 && (vx < 0) !== (ax < 0) ? PLAYER.groundTurn : PLAYER.groundAccel);
          else accel = axDir === 0 ? PLAYER.airDecel : PLAYER.airAccel;
          vx = approach(vx, target, accel * dt);
        }
      }

      // ---- jump. Priority: ledge climb > ground > coyote > wall > double.
      if (grounded) t[T.COYOTE] = p.assists.coyote ? INPUT.coyote : 0;
      else if (t[T.COYOTE] > 0) t[T.COYOTE] -= dt;
      jumped = false;
      // A slag pop carries the hero sideways for its first part, whatever the pit wall or the
      // hurt friction did to vx (a hero against the pit wall would otherwise go straight up and back in).
      if (popT > 0) { popT -= dt; if (mode === M.HURT || axDir === 0) vx = popDir * HAZARD_POP_X; }
      a.vx[actor] = vx; a.vy[actor] = vy;
      const free = mode === M.FREE;
      if (free && !grounded && p.assists.ledgeClimb && t[T.LEDGE_CD] <= 0 && t[T.DROP] <= 0 && !input.down(ACTION.DOWN) && tryLedge(axDir, vy)) {
        animate(dt, false);
        finish();
        return;
      }
      // FIX8 (round 8, finding 8): a jump is not lost to a charged strike. In its wind-up the jump goes at once and
      // the strike starts again in the air; while its hit is open the press waits; in its recovery the jump cancels it.
      const inStrike = mode === M.ATTACK && chargedAtk;
      if (inStrike && atkPhase === 1 && input.buffered(ACTION.JUMP, INPUT.jumpBuffer)) { input.consume(ACTION.JUMP); jumpWaitT = 0.35; }
      if (jumpWaitT > 0) jumpWaitT -= dt;
      const lateJump = jumpWaitT > 0 && inStrike && atkPhase === 2;
      const strikeJump = inStrike && hitHandle < 0 && atkPhase !== 1;
      const wantJump = (p.assists.buffer ? input.buffered(ACTION.JUMP, INPUT.jumpBuffer) : input.pressed(ACTION.JUMP)) || lateJump;
      // Play-test (2026-12-03): "jump, then press down" slams too. Only a fresh Down press counts, so Down held
      // from a drop-through or a ladder never starts one, nor does Down flickering back on (DOWN_TAP_REST);
      // Down + Jump in the air still does.
      const downTap = input.pressed(ACTION.DOWN) && downRest >= DOWN_TAP_REST && t[T.DROP] <= 0 && t[T.LADDER_CD] <= 0;
      if ((wantJump && input.down(ACTION.DOWN) || downTap) && !grounded && mode !== M.HURT && mode !== M.USE && mode !== M.LADDER && canAct(CANCEL.JUMP) && highEnoughToSlam()) {
        startSlam();
      } else if (wantJump && strikeJump && (grounded || t[T.COYOTE] > 0) && !canAct(CANCEL.JUMP)) {
        if (atkPhase === 0) { t[T.PEND_M] = CHARGE.buffer; strikeRestart = true; }   // the strike starts again in the air
        jumpWaitT = 0;
        if (doJump(0)) noCut = lateJump;
      } else if (wantJump && mode !== M.HURT && mode !== M.USE && canAct(CANCEL.JUMP)) {
        const onFloor = grounded || t[T.COYOTE] > 0;
        if (onFloor && input.down(ACTION.DOWN) && grounded) {
          // Down + Jump drops through a one-way (or a ladder top); on solid ground it is a plain jump.
          const feetTy = Math.floor((a.y[actor] + a.h[actor]) / TS);
          const txL = Math.floor(a.x[actor] / TS), txR = Math.floor((a.x[actor] + a.w[actor] - 1) / TS);
          const oneway = (tiles.onewayCell(txL, feetTy) || tiles.onewayCell(txR, feetTy)) && !tiles.solidCell(txL, feetTy) && !tiles.solidCell(txR, feetTy);
          if (oneway) {
            input.consume(ACTION.JUMP);
            a.flags[actor] |= ACTOR_FLAG.IGNORE_ONEWAY;
            t[T.DROP] = PLAYER.onewayDropIgnore; t[T.COYOTE] = 0; t[T.LEDGE_CD] = 0.3;
            grounded = false;
            p.drops++;
          } else doJump(0);
        } else if (onFloor && grounded && free && input.down(ACTION.UP) && tryPop()) {
          // wave 1C: Up + Jump under a one-way floor pops up onto it
        } else if (onFloor) {
          doJump(grounded ? 0 : 1);
        } else if ((p.abilities & RUNE.MAG_GRIPS) && free && (t[T.WALL_COYOTE] > 0)) {
          const dir = t[T.WALL_T] >= 0 ? 1 : -1;                          // side the wall is on
          if (doJump(2)) { a.vx[actor] = -dir * PLAYER.wallJumpVx; p.facing = -dir; t[T.WALL_LOCK] = PLAYER.wallJumpLock; }
        } else if (p.doubleJump && airJumps > 0 && free) {
          airJumps--;
          doJump(3);
        }
      }
      vx = a.vx[actor]; vy = a.vy[actor];

      // variable height: releasing Jump cuts the rise
      if (noCut && (vy >= 0 || grounded && !jumped)) noCut = false;
      if (vy < -PLAYER.jumpCutSpeed && !input.down(ACTION.JUMP) && mode !== M.HURT && popT <= 0 && !noCut) vy = -PLAYER.jumpCutSpeed;   // a slag pop is not a jump to cut

      // ---- wall slide (Mag Grips)
      let maxFall = input.down(ACTION.DOWN) && !grounded ? PLAYER.fastFall : PLAYER.maxFall;
      if ((p.abilities & RUNE.MAG_GRIPS) && free && !grounded) {
        const wr = a.onWall(actor, 1, tiles, solids), wl = a.onWall(actor, -1, tiles, solids);
        if ((wr && axDir > 0) || (wl && axDir < 0)) {
          t[T.WALL_COYOTE] = PLAYER.wallCoyote;
          t[T.WALL_T] = wr ? Math.abs(t[T.WALL_T]) + dt : -(Math.abs(t[T.WALL_T]) + dt);
          if (vy > 0) {
            const k = Math.min(1, Math.abs(t[T.WALL_T]) / PLAYER.wallSlideRamp);
            maxFall = PLAYER.wallSlideMin + (PLAYER.wallSlideMax - PLAYER.wallSlideMin) * k;
            setAnim(an.hasState(ANIM.WALL_SLIDE) ? ANIM.WALL_SLIDE : ANIM.FALL);
          }
        } else if (t[T.WALL_COYOTE] > 0) t[T.WALL_COYOTE] -= dt;
      }
      if (mode === M.SLAM) maxFall = SLAM_SPEED;
      if (water) maxFall = PLAYER.waterMaxFall;

      move(vx, vy, dt, water, maxFall);

      // ---- after the move: landing, animation state
      const nowGround = a.onGround(actor, tiles, solids);
      if (nowGround && !wasGrounded && !jumped && t[T.FALL_SPEED] > 60) {
        bus.emit(EVENT.LAND, id, p.x, p.y, t[T.FALL_SPEED]);
        if (feel) feel.land(p.x, p.y, t[T.FALL_SPEED]);
      }
      if (mode === M.SLAM && t[T.SLAM_REC] <= 0 && t[T.SLAM] >= SLAM_HANG && nowGround) slamImpact();
      if (mode === M.FREE) {
        const s = an.state;
        if (!nowGround) {
          if (a.vy[actor] < 0) { if (s !== ANIM.JUMP && s !== ANIM.FALL && s !== ANIM.WALL_SLIDE) setAnim(ANIM.JUMP); }
          else if (s !== ANIM.WALL_SLIDE || a.vy[actor] <= 0) setAnim(ANIM.FALL);
        } else if (!grounded && !jumped || s === ANIM.JUMP || s === ANIM.FALL || s === ANIM.WALL_SLIDE) {
          if (!playAnim(ANIM.LAND)) setAnim(ANIM.IDLE);
        } else if (s === ANIM.LAND && !an.done && (an.cancelMask & CANCEL.MOVE) === 0) {
          // hold the landing crouch until its MOVE window opens
        } else {
          setAnim(axDir !== 0 || Math.abs(a.vx[actor]) > 12 ? ANIM.RUN : ANIM.IDLE);
        }
        if (camera && camera.peek) camera.peek(nowGround && axDir === 0 && Math.abs(a.vx[actor]) < 1 ? (input.down(ACTION.UP) ? -1 : input.down(ACTION.DOWN) ? 1 : 0) : 0);
      } else if (mode === M.USE) setAnim(an.hasState(ANIM.INTERACT) ? ANIM.INTERACT : ANIM.IDLE);
      grounded = nowGround;
      animate(mode === M.ATTACK ? dt * attackScale() * p.attackSpeed : dt, nowGround);
      finish();
    },
  };

  /** Gravity and the X then Y move, with step-up, ledge snap and corner correction. */
  function move(vx, vy, dt, water, maxFall) {
    let vy1 = vy;
    if (hover) vy1 = 0;                                   // lane LOOT: an air dash does not fall
    else if (!grounded || vy < 0) {
      let g = vy < 0 ? PLAYER.gravityRise : PLAYER.gravityFall;
      if (Math.abs(vy) < PLAYER.apexHangSpeed && input.down(ACTION.JUMP) && mode !== M.DEAD) g *= PLAYER.apexHangGravityScale;
      if (water) g *= PLAYER.waterGravityScale;
      vy1 = vy + g * dt;
      const cap = maxFall > 0 ? maxFall : PLAYER.maxFall;
      if (vy1 > cap) vy1 = Math.max(cap, vy1 - PLAYER.gravityFall * 2 * dt);   // ease down to a lower cap
    } else vy1 = 0;
    t[T.FALL_SPEED] = vy1 > 0 ? vy1 : (vy > 0 ? vy : 0);
    a.vx[actor] = vx;
    // X: step-up on the ground, ledge snap (a lip up to 6 px above the feet) while falling
    const lift = grounded ? (p.assists.stepUp ? PLAYER.stepUp : 0) : (vy1 >= 0 && p.assists.ledgeSnap ? PLAYER.ledgeSnap : 0);
    const blockedX = lift > 0 ? a.moveXStep(actor, vx * dt, lift, tiles, solids) : a.moveX(actor, vx * dt, tiles, solids);
    if (blockedX || (vx !== 0 && a.onWall(actor, vx > 0 ? 1 : -1, tiles, solids))) a.vx[actor] = 0;
    // Y: average of the old and new speed, so the jump arc is the exact parabola
    const dy = (grounded && vy >= 0) ? 0 : (vy + vy1) * 0.5 * dt;
    a.vy[actor] = vy1;
    if (dy !== 0 && a.moveY(actor, dy, tiles, solids)) {
      if (dy < 0 && p.assists.corner) {
        const left = a.leftY[actor];
        if (left !== 0 && cornerNudge()) { if (a.moveExactY(actor, left, tiles, solids)) a.vy[actor] = 0; }
        else a.vy[actor] = 0;
      } else a.vy[actor] = 0;
    }
  }

  /** End of every update: public state, combat mirrors. */
  function finish() {
    if (mode === M.FREE) {
      const s = an.state;
      p.state = s === ANIM.RUN ? PSTATE.RUN : s === ANIM.JUMP ? PSTATE.JUMP : s === ANIM.FALL || s === ANIM.WALL_SLIDE ? PSTATE.FALL : s === ANIM.LAND ? PSTATE.LAND : PSTATE.IDLE;
    } else p.state = M_TO_STATE[mode];
    if (combat) {
      combat.facing[id] = p.facing;
      combat.hp[id] = p.hp;
      // combat.resolve() counts i-frames down before it tests hits, so 2 means "this tick".
      // Only the roll and the ledge climb count as a dodge; hurt i-frames are refused by takeDamage.
      if ((mode === M.LEDGE || mode === M.SLAM || (mode === M.ROLL && t[T.ROLL] >= PLAYER.rollIFrameStart && t[T.ROLL] < PLAYER.rollIFrameEnd)) && combat.iframe[id] < 2) combat.iframe[id] = 2;
    }
  }

  // ---- wiring into combat: hurtbox, damage handler, hit and parry callbacks (chained, not replaced)
  if (combat) {
    p.registerCombat();
    const prevHit = combat.onHit, prevParry = combat.onParry;
    combat.onHit = (att, tgt, def, crit, killed) => { if (prevHit) prevHit(att, tgt, def, crit, killed); p.onCombatHit(att, tgt, def, crit, killed); };
    combat.onParry = (def, att, x, y, refl) => { if (prevParry) prevParry(def, att, x, y, refl); p.onCombatParry(def, att, x, y, refl); };
  }
  t[T.PREV_X] = sx; t[T.PREV_Y] = sy;
  if (an.hasState(ANIM.IDLE)) an.play(ANIM.IDLE);
  return p;
}
