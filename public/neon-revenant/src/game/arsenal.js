// game/arsenal.js: lane ARSENAL. The hero's travelling shots, their charged forms, status effects (burn,
// bleed, freeze), the deployable turret, the hardlight aegis and the razor fan.
//
//   const ars = createArsenal({ combat, sound(name, x, y, gain), onLight(x, y, r, R, G, B, i, ticks), camera })
//   ars.setRoom(tiles, vfx)    the room's REAL collision (shots stop on it, thin roofs too) and this load's vfx
//   ars.fire(def, p, x0, y0, ax, ay, charged) -> bool
//                              a ranged weapon fires from the muzzle (x0, y0) along the aim (ax, ay). True when the
//                              shot was made here: every weapon with a `shot` block, and every charged shot.
//                              False sends the player back to its own hitscan (laser, scatter, rail uncharged).
//   ars.cast(def, p) -> bool   skill types 'turret', 'aegis', 'fan' (game/skills.js hands them over)
//   ars.update(dt, p)          once per tick after combat.resolve (TIMEGROUP.WORLD dt; 0 freezes)
//   ars.forEachDraw(fn)        fn(kind, x, y, angle, facing, glow, ramp) per thing to draw (see DRAW_KINDS)
//   ars.clear()                room swap or new run: everything lapses
//
// Shot kinds (weapon JSON `shot.kind`, or `charged.shot.kind`):
//   arrow   gravity arc (`lift` px/s up at release), passes through `pierce` enemies; `split` shatters into shards
//   bolt    sticks in the first enemy or wall, blinks, goes off after `fuse` s ('blast' attack, `radius` px)
//   knife   straight, spins, passes through `pierce` enemies
//   disc    flies out for `outTime` s slowing down, may hang and `grind` there, then flies back to the hand;
//           each leg hits each enemy once. One disc per owner at a time.
//   puff    a burst of `count` flame puffs, one every `every` ticks from the hero's nozzle; drag, swell, burn
//   glob    lobbed; where it lands it leaves a burning pool ('pool' attack) for `poolTime` s
//   shell   lobbed, bounces `bounces` times, goes off on the next touch, on an enemy, or at the end of `life`
//           ('blast'); `bomblets` throws small shells from the blast ('chargedBlast')
//   lash    no travel: a crack along `reach` px, then arcs to `chains` more enemies ('chain'); `pull` drags
//   slug    the turret's round: straight, one hit
// Charged hitscan weapons (`charged.mode`): 'lance' (one wide piercing beam), 'blast' (a wide fan of
// pellets), 'rail' (a piercing slug that ends in a blast).
// Status (`shot.status`): 'burn' (BURN every 20 ticks), 'bleed' (every 15 ticks), 'freeze' (the hit's stun
// holds the enemy; frost sparkles while it lasts).
// Every hit is the hero's (owner = player id): rally, lifesteal, OVERDRIVE and kill credit all work.
// Deterministic: no random numbers; spreads and wobbles follow the tick and slot. No allocation after
// createArsenal() in fire/update/draw.

import { TEAM, DMG_FLAG } from '../contracts.js';
import { TILE as TS } from '../config.js';
import { itemAttack } from './items.js';

/** Charged attacks (player.js): hold time to full charge, the glow shows after `show`, walk speed while charging, release buffer. */
export const CHARGE = Object.freeze({ time: 0.6, show: 0.12, walk: 0.55, buffer: 0.25 });

/** Light colours by ramp name (as main.js GLOW_RGB). */
export const RAMP_RGB = Object.freeze({
  flame: [1.0, 0.48, 0.1], neon_cyan: [0.21, 0.84, 0.91], neon_green: [0.24, 1.0, 0.54], neon_magenta: [1.0, 0.25, 0.82],
  neon_purple: [0.62, 0.36, 1.0], hud_blue: [0.16, 0.55, 1.0], danger_red: [1.0, 0.2, 0.25],
});

const K = { ARROW: 1, BOLT: 2, KNIFE: 3, DISC: 4, PUFF: 5, GLOB: 6, SHELL: 7, SLUG: 8, SHARD: 9, BOMBLET: 10 };
/** forEachDraw kind names by K (puffs are drawn as flames, not rigs). */
export const DRAW_KINDS = Object.freeze(['', 'arrow', 'bolt', 'knife', 'disc', '', 'glob', 'shell', 'slug', 'shard', 'bomblet']);
const KIND_OF = { arrow: K.ARROW, bolt: K.BOLT, knife: K.KNIFE, disc: K.DISC, puff: K.PUFF, glob: K.GLOB, shell: K.SHELL, slug: K.SLUG };
const ST = { BURN: 1, BLEED: 2, FREEZE: 3 };
const STATUS_OF = { burn: ST.BURN, bleed: ST.BLEED, freeze: ST.FREEZE };

const MAX_SHOTS = 64, SEEN = 10, MAX_STATUS = 32, MAX_POOLS = 4, MAX_HITS = 16;
const STEP_PX = 5;                     // a shot moves in sub-steps of at most this many px (no tunnelling)
const BURN_EVERY = 20, BURN_DMG = 4, BURN_TICKS = 100;
const BLEED_EVERY = 15, BLEED_DMG = 3, BLEED_TICKS = 90;
const POOL_EVERY = 15;
const PUFF_WOBBLE = [0, -0.07, 0.05, -0.03, 0.08, -0.05, 0.02];     // rad, by puff index (no randomness)
const SHARD_SPEED = 300, SHARD_LIFE = 0.32;
const BOMBLET_VX = [-130, -55, 55, 130];

export function createArsenal(deps) {
  const combat = deps.combat;
  const sound = deps.sound || null, onLight = deps.onLight || null;
  let tiles = null, vfx = null, player = null;

  // ---- shots (structure of arrays)
  const on = new Uint8Array(MAX_SHOTS), kind = new Uint8Array(MAX_SHOTS), phase = new Uint8Array(MAX_SHOTS), chg = new Uint8Array(MAX_SHOTS);
  const x = new Float32Array(MAX_SHOTS), y = new Float32Array(MAX_SHOTS), vx = new Float32Array(MAX_SHOTS), vy = new Float32Array(MAX_SHOTS);
  const age = new Float32Array(MAX_SHOTS), life = new Float32Array(MAX_SHOTS), size = new Float32Array(MAX_SHOTS), fuse = new Float32Array(MAX_SHOTS);
  const timer = new Float32Array(MAX_SHOTS), spin = new Float32Array(MAX_SHOTS);
  const pierce = new Int16Array(MAX_SHOTS), bounces = new Int8Array(MAX_SHOTS), owner = new Int32Array(MAX_SHOTS);
  const stick = new Int32Array(MAX_SHOTS).fill(-1), sox = new Float32Array(MAX_SHOTS), soy = new Float32Array(MAX_SHOTS);
  const seen = new Int32Array(MAX_SHOTS * SEEN), seenN = new Uint8Array(MAX_SHOTS);
  const wdef = new Array(MAX_SHOTS).fill(null), atk = new Array(MAX_SHOTS).fill(null), spec = new Array(MAX_SHOTS).fill(null);
  const rampName = new Array(MAX_SHOTS).fill('neon_cyan');
  let cur = 0;
  const skipSeen = (id) => { const s = cur * SEEN, n = seenN[cur]; for (let k = 0; k < n; k++) if (seen[s + k] === id) return true; return false; };

  // ---- flame bursts (Pyre Hose): one at a time per owner is enough (the trigger cannot outrun the clip)
  const burst = { left: 0, every: 2, timer: 0, n: 0, def: null, atk: null, spec: null, p: null };
  // ---- burning pools (Napalm Glob)
  const poolOn = new Uint8Array(MAX_POOLS), poolX = new Float32Array(MAX_POOLS), poolY = new Float32Array(MAX_POOLS), poolW = new Float32Array(MAX_POOLS);
  const poolT = new Float32Array(MAX_POOLS), poolTick = new Int32Array(MAX_POOLS), poolOwner = new Int32Array(MAX_POOLS);
  const poolAtk = new Array(MAX_POOLS).fill(null);
  // ---- status effects
  const sId = new Int32Array(MAX_STATUS).fill(-1), sKind = new Uint8Array(MAX_STATUS), sLeft = new Int16Array(MAX_STATUS), sOwner = new Int32Array(MAX_STATUS);
  // ---- the turret (one)
  const turret = { on: false, x: 0, y: 0, facing: 1, life: 0, fire: 0, def: null, shots: 0, t: 0 };
  // ---- scratch
  const c2 = new Float32Array(2), ray = new Float32Array(4), hitIds = new Int32Array(MAX_HITS);
  let tick = 0;

  /** Counters for tests and the play-test page. */
  const stats = { fired: 0, chargedShots: 0, hits: 0, kills: 0, blasts: 0, pools: 0, burns: 0, bleeds: 0, freezes: 0, catches: 0, shards: 0, chains: 0, blocks: 0, turretShots: 0, casts: { turret: 0, aegis: 0, fan: 0 }, byWeapon: {} };

  function play(name, px, py, gain) { if (sound && name) sound(name, px, py, gain === undefined ? 1 : gain); }
  function rampId(name) { return vfx && vfx.ramps ? (vfx.ramps[name] || 0) : 0; }
  function light(px, py, r, name, i, ticks) { if (!onLight) return; const c = RAMP_RGB[name] || RAMP_RGB.neon_cyan; onLight(px, py, r, c[0], c[1], c[2], i, ticks || 1); }
  function solid(px, py) { return tiles ? tiles.solidAt(px, py) : false; }
  /** A floor under a falling point: solid, or a one-way top crossed this step (from y0 to y1). */
  function floorAt(px, y0, y1) {
    if (!tiles) return false;
    if (tiles.solidAt(px, y1)) return true;
    const tx = Math.floor(px / TS), t0 = Math.floor(y0 / TS), t1 = Math.floor(y1 / TS);
    return t1 > t0 && tiles.onewayCell(tx, t1);
  }
  function countHit(defId) { stats.hits++; stats.byWeapon[defId] = (stats.byWeapon[defId] || 0) + 1; }

  function spawn(k, d, a, sp, px, py, svx, svy, charged, ownerId) {
    let i = -1;
    for (let s = 0; s < MAX_SHOTS; s++) if (!on[s]) { i = s; break; }
    if (i < 0) return -1;
    on[i] = 1; kind[i] = k; phase[i] = 0; chg[i] = charged ? 1 : 0;
    x[i] = px; y[i] = py; vx[i] = svx; vy[i] = svy;
    age[i] = 0; life[i] = sp && sp.life > 0 ? sp.life : 1; size[i] = sp && sp.size > 0 ? sp.size : 3; fuse[i] = sp && sp.fuse > 0 ? sp.fuse : 0;
    timer[i] = 0; spin[i] = 0;
    pierce[i] = sp && sp.pierce > 0 ? sp.pierce : 0; bounces[i] = sp && sp.bounces > 0 ? sp.bounces : 0;
    owner[i] = ownerId; stick[i] = -1; seenN[i] = 0;
    wdef[i] = d; atk[i] = a; spec[i] = sp; rampName[i] = (sp && sp.ramp) || (d && d.ramp) || 'neon_cyan';
    return i;
  }
  function kill(i) { on[i] = 0; wdef[i] = null; atk[i] = null; spec[i] = null; stick[i] = -1; }

  function addStatus(target, st, ownerId, ticks) {
    let slot = -1;
    for (let k = 0; k < MAX_STATUS; k++) {
      if (sId[k] === target && sKind[k] === st) { slot = k; break; }
      if (slot < 0 && sId[k] < 0) slot = k;
    }
    if (slot < 0) return;
    sId[slot] = target; sKind[slot] = st; sOwner[slot] = ownerId;
    sLeft[slot] = ticks > 0 ? ticks : st === ST.BURN ? BURN_TICKS : st === ST.BLEED ? BLEED_TICKS : 60;
    if (st === ST.BURN) stats.burns++; else if (st === ST.BLEED) stats.bleeds++; else stats.freezes++;
  }

  /** After a hitRect: count, remember (for pierce and legs), apply the shot's status. Returns hits. */
  function afterHits(i, n) {
    const sp = spec[i], st = sp && sp.status ? STATUS_OF[sp.status] : 0;
    for (let k = 0; k < n; k++) {
      const t = combat.rectHits[k];
      if (seenN[i] < SEEN) seen[i * SEEN + seenN[i]++] = t;
      countHit(wdef[i] ? wdef[i].id : '');
      if (st && combat.alive[t]) addStatus(t, st, owner[i], st === ST.FREEZE ? (atk[i].stun || 60) : 0);
    }
    if (n > 0 && sp && sp.hitSound) play(sp.hitSound, x[i], y[i], 0.8);
    return n;
  }

  /** Hit test of shot i at its position; returns the number of enemies hit. */
  function touch(i, dirX) {
    cur = i;
    const s = size[i] + 2;
    const n = combat.hitRect(owner[i], x[i] - s, y[i] - s, s * 2, s * 2, atk[i], dirX, skipSeen);
    return afterHits(i, n);
  }
  /** True when any live enemy overlaps shot i (no damage). */
  function overlapsEnemy(i) {
    const s = size[i] + 2, list = combat.list, n = combat.count;
    for (let k = 0; k < n; k++) {
      const t = list[k];
      if (!combat.alive[t] || combat.team[t] !== TEAM.ENEMY) continue;
      combat.center(t, c2);
      if (Math.abs(c2[0] - x[i]) <= s + 6 && Math.abs(c2[1] - y[i]) <= s + 12) return t;
    }
    return -1;
  }

  function blast(px, py, radius, a, ownerId, name) {
    combat.explosion(px, py, radius, a, TEAM.PLAYER, ownerId);
    if (vfx) { vfx.explosion(px, py, radius * 0.7); vfx.burst(px, py, radius, rampId(name || 'flame'), 10); }
    if (deps.camera) deps.camera.shake(0.3);
    play('explosion', px, py, 0.8);
    stats.blasts++;
  }

  function shatter(i) {
    const sp = spec[i], d = wdef[i];
    const blastAtk = itemAttack(d.id, 'chargedBlast'), shardAtk = itemAttack(d.id, 'chain') || atk[i];
    if (blastAtk) {
      combat.explosion(x[i], y[i], sp.radius || 40, blastAtk, TEAM.PLAYER, owner[i]);
      for (let k = 0; k < combat.count; k++) {
        const t = combat.list[k];
        if (!combat.alive[t] || combat.team[t] !== TEAM.ENEMY || combat.stagger[t] <= 0) continue;
        combat.center(t, c2);
        const dx = c2[0] - x[i], dy = c2[1] - y[i];
        if (dx * dx + dy * dy <= (sp.radius + 12) * (sp.radius + 12)) addStatus(t, ST.FREEZE, owner[i], blastAtk.stun);
      }
    }
    const n = sp.split | 0;
    for (let k = 0; k < n; k++) {
      const ang = (k / n) * Math.PI * 2 + 0.3;
      const j = spawn(K.SHARD, d, shardAtk, SHARD_SPEC, x[i], y[i], Math.cos(ang) * SHARD_SPEED, Math.sin(ang) * SHARD_SPEED, false, owner[i]);
      if (j >= 0) { life[j] = SHARD_LIFE; size[j] = 2; rampName[j] = 'neon_cyan'; for (let q = 0; q < seenN[i] && q < SEEN; q++) seen[j * SEEN + q] = seen[i * SEEN + q]; seenN[j] = seenN[i]; }
      stats.shards++;
    }
    if (vfx) vfx.burst(x[i], y[i], sp.radius || 40, rampId('neon_cyan'), 14);
    if (deps.camera) deps.camera.shake(0.25);
    play('cryo_blast', x[i], y[i], 0.9);
  }

  function shellBlast(i) {
    const d = wdef[i], sp = spec[i];
    const isBomblet = kind[i] === K.BOMBLET;
    const a = isBomblet ? itemAttack(d.id, 'chargedBlast') : itemAttack(d.id, 'blast');
    blast(x[i], y[i] - 2, isBomblet ? 30 : (sp.radius || 44), a || atk[i], owner[i], 'hud_blue');
    if (!isBomblet && sp.bomblets > 0) {
      for (let k = 0; k < sp.bomblets && k < BOMBLET_VX.length; k++) {
        const j = spawn(K.BOMBLET, d, atk[i], sp, x[i], y[i] - 4, BOMBLET_VX[k], -230 - (k & 1) * 40, false, owner[i]);
        if (j >= 0) { life[j] = 0.45 + k * 0.12; size[j] = 3; bounces[j] = 1; }
      }
    }
  }

  function makePool(px, py, sp, ownerId, d) {
    let k = -1;
    for (let s = 0; s < MAX_POOLS; s++) if (!poolOn[s]) { k = s; break; }
    if (k < 0) { k = 0; for (let s = 1; s < MAX_POOLS; s++) if (poolT[s] < poolT[k]) k = s; }
    poolOn[k] = 1; poolX[k] = px; poolY[k] = py; poolW[k] = sp.poolWidth || 48; poolT[k] = sp.poolTime || 3; poolTick[k] = 0; poolOwner[k] = ownerId;
    poolAtk[k] = itemAttack(d.id, 'pool');
    stats.pools++;
    if (vfx) vfx.burst(px, py - 6, 30, rampId('flame'), 10);
    play('flame_wave', px, py, 0.8);
  }

  /** y of the floor at or below (px, py) within 12 tiles, or py. */
  function floorBelow(px, py) {
    if (!tiles) return py;
    for (let yy = py; yy < py + 12 * TS; yy += 2) if (tiles.solidAt(px, yy) || tiles.onewayCell(Math.floor(px / TS), Math.floor(yy / TS)) && Math.floor((yy - 2) / TS) < Math.floor(yy / TS)) return Math.floor(yy / TS) * TS;
    return py;
  }

  // ---- the lash (no travel)
  function lash(d, p, x0, y0, a, sp, charged) {
    const f = p.facing, reach0 = sp.reach || 100;
    let reach = reach0;
    if (tiles && tiles.rayDDA(x0, y0, x0 + f * reach0, y0, ray)) reach = Math.abs(ray[0] - x0);
    const lo = f > 0 ? x0 : x0 - reach;
    const n = combat.hitRect(p.id, lo, y0 - 12, reach, 22, a, sp.pull ? -f : f, null);
    let first = -1, m = 0;
    for (let k = 0; k < n; k++) { const t = combat.rectHits[k]; if (m < MAX_HITS) hitIds[m++] = t; countHit(d.id); if (first < 0) first = t; }
    // Grapple: yank each enemy hit up to `pull` px toward the hero (half for super armour), stopped by walls.
    if (sp.pull > 0 && deps.actors) {
      const acts = deps.actors;
      for (let k = 0; k < m; k++) {
        const t = hitIds[k], ai = combat.actorOf[t];
        if (ai < 0 || !combat.alive[t]) continue;
        combat.center(t, c2);
        const want = (p.x + f * 16) - c2[0], max = (combat.flags[t] & 2) ? sp.pull * 0.5 : sp.pull;
        const mv = Math.sign(want) * Math.min(Math.abs(want), max);
        if (mv !== 0) acts.moveX(ai, mv, tiles, null);
        if (vfx) { combat.center(t, c2); vfx.beam(x0, y0, c2[0], c2[1], rampId(sp.ramp || 'neon_purple'), 2, 6); }
      }
    }
    // the crack: a jagged line out to the reach, brightest on the hit
    if (vfx) {
      const r = rampId(sp.ramp || 'neon_purple'), segs = 5;
      let px = x0, py = y0;
      for (let s = 1; s <= segs; s++) {
        const nx = x0 + f * reach * s / segs, ny = y0 + (s === segs ? 0 : ((s + tick) & 1 ? -3 : 3));
        vfx.beam(px, py, nx, ny, r, s === segs || charged ? 2 : 1, charged ? 8 : 5);
        if (s < segs && (s & 1)) vfx.glint(nx, ny, 4, r, 4, 0);
        px = nx; py = ny;
      }
    }
    light(x0 + f * reach * 0.5, y0, 60, sp.ramp || 'neon_purple', charged ? 2 : 1.3, 4);
    // arcs from the first enemy hit to the nearest others
    const chainAtk = itemAttack(d.id, 'chain');
    if (first >= 0 && chainAtk && sp.chains > 0) {
      combat.center(first, c2);
      let sx = c2[0], sy = c2[1], from = first;
      for (let pass = 0; pass < sp.chains; pass++) {
        let best = -1, bd = (sp.chainRange || 70) * (sp.chainRange || 70);
        for (let k = 0; k < combat.count; k++) {
          const t = combat.list[k];
          if (!combat.alive[t] || combat.team[t] !== TEAM.ENEMY || t === from) continue;
          let used = false;
          for (let q = 0; q < m; q++) if (hitIds[q] === t) used = true;
          if (used) continue;
          combat.center(t, c2);
          const dx = c2[0] - sx, dy = c2[1] - sy, dd = dx * dx + dy * dy;
          if (dd < bd) { bd = dd; best = t; }
        }
        if (best < 0) break;
        combat.center(best, c2);
        if (vfx) vfx.beam(sx, sy, c2[0], c2[1], rampId(sp.ramp || 'neon_purple'), 2, 5);
        combat.projectileHit(p.id, best, chainAtk, c2[0], c2[1], c2[0] >= sx ? 1 : -1);
        stats.chains++; countHit(d.id);
        if (m < MAX_HITS) hitIds[m++] = best;
        sx = c2[0]; sy = c2[1]; from = best;
      }
      play('chain_zap', sx, sy, 0.6);
    }
  }

  // ---- charged hitscan weapons
  function chargedHitscan(d, p, x0, y0, ax, ay, a) {
    const c = d.charged, r = rampId(d.beamRamp);
    if (c.mode === 'blast') {
      const n = c.pellets || 9, half = (c.spreadDeg || 50) * Math.PI / 360, base = Math.atan2(ay, ax);
      for (let k = 0; k < n; k++) {
        const ang = base - half + (2 * half * k) / (n - 1);
        const hit = combat.hitscan(p.id, x0, y0, Math.cos(ang), Math.sin(ang), c.range || 120, a, tiles);
        if (hit >= 0) countHit(d.id);
        if (vfx) vfx.beam(x0, y0, combat.rayEnd[0], combat.rayEnd[1], r, k === (n >> 1) ? 3 : 2, c.beamTicks || 4);
      }
    } else {
      const hits = combat.hitscanPierce(p.id, x0, y0, ax, ay, c.range || 360, a, tiles, c.pierce || 8);
      for (let k = 0; k < hits; k++) countHit(d.id);
      const ex = combat.rayEnd[0], ey = combat.rayEnd[1];
      if (vfx) { vfx.beam(x0, y0, ex, ey, r, c.beamWidth || 5, c.beamTicks || 9); vfx.beam(x0, y0 - 1, ex, ey - 1, rampId('pale'), 1, (c.beamTicks || 9) - 2); }
      if (c.mode === 'rail') {
        const b = itemAttack(d.id, 'chargedBlast');
        if (b) blast(ex - ax * 4, ey - ay * 4, c.radius || 40, b, p.id, d.beamRamp);
      }
    }
    return true;
  }

  const ars = {
    stats, turret,
    get shots() { let n = 0; for (let i = 0; i < MAX_SHOTS; i++) n += on[i]; return n; },
    get pools() { let n = 0; for (let i = 0; i < MAX_POOLS; i++) n += poolOn[i]; return n; },
    /** Live status effects: { burn, bleed, freeze } counts. Allocates (tests only). */
    statusCounts() { const o = { burn: 0, bleed: 0, freeze: 0 }; for (let k = 0; k < MAX_STATUS; k++) if (sId[k] >= 0) o[sKind[k] === ST.BURN ? 'burn' : sKind[k] === ST.BLEED ? 'bleed' : 'freeze']++; return o; },
    /** Live shots as plain objects. Allocates (tests only). */
    list() { const out = []; for (let i = 0; i < MAX_SHOTS; i++) if (on[i]) out.push({ kind: DRAW_KINDS[kind[i]] || 'puff', x: x[i], y: y[i], vx: vx[i], vy: vy[i], phase: phase[i], stuck: phase[i] === 1 && kind[i] === K.BOLT, charged: !!chg[i], weapon: wdef[i] ? wdef[i].id : '' }); return out; },
    /** Lane ITEMS2: put a status ('burn' | 'bleed') on a live enemy for `ticks`. */
    status(target, name, ownerId, ticks) { if (STATUS_OF[name] && combat.alive[target]) addStatus(target, STATUS_OF[name], ownerId, ticks); },
    /** True while a disc of this owner is in the air. */
    discOut(ownerId) { for (let i = 0; i < MAX_SHOTS; i++) if (on[i] && kind[i] === K.DISC && owner[i] === ownerId) return true; return false; },

    setRoom(t, v) { tiles = t; vfx = v; },

    fire(d, p, x0, y0, ax, ay, charged) {
      const sp = charged ? (d.charged && d.charged.shot) : d.shot;
      const a = charged ? itemAttack(d.id, 'charged') : d.attacks[0];
      if (!a) return false;
      player = p;
      if (!sp) {
        if (!charged || !d.charged || !d.charged.mode) return false;
        chargedHitscan(d, p, x0, y0, ax, ay, a);
      } else {
        const k = KIND_OF[sp.kind] || (sp.kind === 'lash' ? -1 : 0);
        if (k === 0) return false;
        const f = p.facing;
        if (k === -1) lash(d, p, x0, y0, a, sp, charged);
        else if (k === K.DISC) {
          if (ars.discOut(p.id)) { play('ui_move', x0, y0, 0.5); return true; }
          spawn(K.DISC, d, a, sp, x0, y0, ax * sp.speed, ay * sp.speed * 0.6, charged, p.id);
        } else if (k === K.PUFF) {
          burst.left = sp.count || 6; burst.every = sp.every || 2; burst.timer = 0; burst.n = 0; burst.def = d; burst.atk = a; burst.spec = sp; burst.p = p;
        } else {
          const n = sp.count || 1, spread = (sp.spreadDeg || 0) * Math.PI / 180, base = Math.atan2(ay, ax);
          for (let q = 0; q < n; q++) {
            const ang = base + (n > 1 ? -spread / 2 + spread * q / (n - 1) : 0);
            const lift = sp.lift || 0;
            spawn(k, d, a, sp, x0, y0, Math.cos(ang) * sp.speed, Math.sin(ang) * sp.speed - lift, charged, p.id);
          }
        }
      }
      if (charged && vfx) vfx.glint(x0 + p.facing * 4, y0, 14, rampId((sp && sp.ramp) || d.beamRamp), 8, 8);
      stats.fired++;
      if (charged) {
        stats.chargedShots++;
        play('charged_shot', x0, y0, 0.9);
        if (d.charged.shake && deps.camera) deps.camera.shake(d.charged.shake);
        light(x0, y0, 70, d.beamRamp || 'neon_cyan', 2.2, 4);
      } else light(x0, y0, 36, d.beamRamp || 'neon_cyan', 1.2, 2);
      play(d.shotSound, x0, y0, 1);
      return true;
    },

    cast(d, p) {
      player = p;
      const f = p.facing;
      switch (d.type) {
        case 'turret': {
          const tx = p.x + f * 16;
          let ty = floorBelow(tx, p.y - 4);
          if (solid(tx, ty - 8)) ty = p.y;
          const was = turret.on;
          turret.on = true; turret.x = tx; turret.y = ty; turret.facing = f; turret.life = d.lifeTime || 12; turret.fire = 0.35; turret.def = d; turret.t = 0;
          if (vfx) vfx.burst(tx, ty - 8, 20, rampId(d.ramp), 8);
          play(was ? 'ui_select' : 'item_take', tx, ty, 0.9);
          break;
        }
        case 'aegis': {
          p.setGuard(d.time || 2.5, d.counterStun || 40);
          const bx = f > 0 ? p.x : p.x - 30;
          const n = combat.hitRect(p.id, bx, p.y - 30, 30, 30, d.attacks[0], f, null);
          for (let k = 0; k < n; k++) countHit(d.id);
          if (vfx) vfx.burst(p.x + f * 12, p.y - 15, 22, rampId(d.ramp), 8);
          if (deps.camera) deps.camera.shake(0.2);
          play(d.sound, p.x, p.y, 1);
          break;
        }
        case 'fan': {
          const n = d.count || 3, spread = (d.spreadDeg || 20) * Math.PI / 180, x0 = p.x + f * 8, y0 = p.y - 16;
          for (let q = 0; q < n; q++) {
            const ang = (f > 0 ? 0 : Math.PI) + (n > 1 ? -spread / 2 + spread * q / (n - 1) : 0);
            spawn(K.KNIFE, d, d.attacks[0], d.shot, x0, y0, Math.cos(ang) * d.shot.speed, Math.sin(ang) * d.shot.speed, false, p.id);
          }
          play(d.sound, x0, y0, 1);
          break;
        }
        default: return false;
      }
      stats.casts[d.type]++;
      return true;
    },

    /** The aegis blocked a hit (player.js calls it): a spark, a sound, and a melee attacker staggered. */
    onBlock(p, sourceId, flags, counterStun) {
      stats.blocks++;
      const bx = p.x + p.facing * 10, by = p.y - 16;
      if (vfx) { vfx.hitSpark(bx, by, p.facing, -0.3, 2); vfx.burst(bx, by, 12, rampId('hud_blue'), 6); }
      light(bx, by, 40, 'hud_blue', 1.8, 4);
      play('aegis_block', bx, by, 1);
      if (sourceId > 0 && !(flags & (DMG_FLAG.PROJECTILE | DMG_FLAG.EXPLOSION)) && combat.alive[sourceId] && combat.team[sourceId] === TEAM.ENEMY) combat.setStagger(sourceId, counterStun);
    },

    update(dt, p) {
      if (dt <= 0) return;
      tick++;
      if (p) player = p;
      const pid = p ? p.id : -1;
      // ---- the flame burst follows the nozzle
      if (burst.left > 0 && burst.p) {
        if (burst.p.dead) burst.left = 0;
        else if (--burst.timer <= 0) {
          const bp = burst.p, f = bp.facing, sp = burst.spec;
          const ang = (f > 0 ? 0 : Math.PI) + PUFF_WOBBLE[burst.n % PUFF_WOBBLE.length] * f;
          const j = spawn(K.PUFF, burst.def, burst.atk, sp, bp.x + f * 11, bp.y - 15, Math.cos(ang) * sp.speed + bp.vx * 0.5, Math.sin(ang) * sp.speed, false, bp.id);
          if (j >= 0) size[j] = sp.size || 4;
          burst.n++; burst.left--; burst.timer = burst.every;
          if (burst.n === 1) light(bp.x + f * 14, bp.y - 15, 48, 'flame', 1.6, 3);
        }
      }
      // ---- shots
      for (let i = 0; i < MAX_SHOTS; i++) {
        if (!on[i]) continue;
        const k = kind[i], sp = spec[i];
        age[i] += dt;
        spin[i] += dt * (k === K.DISC ? 28 : k === K.KNIFE ? 22 : 6);
        if (k === K.BOLT && phase[i] === 1) {                      // stuck: ride the target, blink, go off
          if (stick[i] >= 0 && combat.alive[stick[i]]) { combat.center(stick[i], c2); x[i] = c2[0] + sox[i]; y[i] = c2[1] + soy[i]; }
          fuse[i] -= dt;
          const blink = ((fuse[i] * 60) | 0) % (fuse[i] < 0.2 ? 4 : 10) < 2;
          if (blink) { light(x[i], y[i], 26, 'danger_red', 1.4, 1); if (((fuse[i] * 60) | 0) % 10 === 0) play('bolt_beep', x[i], y[i], 0.5); }
          if (fuse[i] <= 0) { const b = itemAttack(wdef[i].id, 'blast'); blast(x[i], y[i], sp.radius || 38, b || atk[i], owner[i], 'flame'); kill(i); }
          continue;
        }
        if (k === K.DISC) { updateDisc(i, dt, p); continue; }
        if (age[i] >= life[i]) {
          if (k === K.SHELL || k === K.BOMBLET) shellBlast(i);
          else if (k === K.GLOB) makePool(x[i], floorBelow(x[i], y[i]), sp, owner[i], wdef[i]);
          else if (k === K.ARROW && chg[i] && sp.split) shatter(i);
          kill(i); continue;
        }
        // gravity, drag
        const g = k === K.PUFF ? 0 : k === K.SHELL || k === K.BOMBLET || k === K.GLOB ? (sp.gravity || 640) : k === K.SHARD ? 200 : (sp && sp.gravity) || 0;
        if (k === K.PUFF) { const dr = Math.pow(sp.drag || 0.93, dt * 60); vx[i] *= dr; vy[i] = vy[i] * dr - 18 * dt; size[i] = (sp.size || 4) + ((sp.grow || 8) - (sp.size || 4)) * Math.min(1, age[i] / life[i]); }
        vy[i] += g * dt;
        const mx = vx[i] * dt, my = vy[i] * dt;
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(my)) / STEP_PX));
        const sx = mx / steps, sy = my / steps, dirX = vx[i] >= 0 ? 1 : -1;
        let dead = false;
        for (let s = 0; s < steps && !dead; s++) {
          const nx = x[i] + sx, ny = y[i] + sy;
          if (k === K.SHELL || k === K.BOMBLET || k === K.GLOB) {
            // bounce (shells) or land (glob)
            let hitWall = solid(nx, y[i]), hitFloor = sy > 0 ? floorAt(nx, y[i], ny) : solid(nx, ny);
            if (hitWall || hitFloor) {
              if (k === K.GLOB) { makePool(x[i], hitFloor && sy > 0 ? Math.floor(ny / TS) * TS : floorBelow(x[i], y[i]), sp, owner[i], wdef[i]); kill(i); dead = true; break; }
              if (bounces[i] <= 0) { shellBlast(i); kill(i); dead = true; break; }
              bounces[i]--;
              if (hitWall) vx[i] = -vx[i] * (sp.bounce || 0.5);
              if (hitFloor) { if (sy > 0) { vy[i] = Math.abs(vy[i]) > 60 ? -vy[i] * (sp.bounce || 0.5) : 0; vx[i] *= 0.8; } else vy[i] = -vy[i] * 0.4; }
              play('ui_move', x[i], y[i], 0.25);
              break;                                             // re-step next tick with the new speed
            }
            x[i] = nx; y[i] = ny;
            const e = overlapsEnemy(i);
            if (e >= 0) {
              if (k === K.GLOB) { cur = i; afterHits(i, combat.hitRect(owner[i], x[i] - 6, y[i] - 6, 12, 12, atk[i], dirX, skipSeen)); makePool(x[i], floorBelow(x[i], y[i]), sp, owner[i], wdef[i]); }
              else { touch(i, dirX); shellBlast(i); }
              kill(i); dead = true;
            }
            continue;
          }
          if (solid(nx, ny)) {                                   // a wall stops the shot
            if (k === K.BOLT) { phase[i] = 1; stick[i] = -1; x[i] = nx - sx * 0.5; y[i] = ny - sy * 0.5; play('bolt_beep', x[i], y[i], 0.6); if (vfx) vfx.hitSpark(x[i], y[i], -dirX, -0.2, 1); }
            else {
              if (k === K.ARROW && chg[i] && sp.split) shatter(i);
              else if (vfx && k !== K.PUFF) vfx.hitSpark(x[i], y[i], -dirX, -0.3, 1);
              kill(i);
            }
            dead = true; break;
          }
          x[i] = nx; y[i] = ny;
          const n = touch(i, dirX);
          if (n > 0) {
            if (k === K.BOLT) {
              const t = combat.rectHits[0];
              phase[i] = 1; stick[i] = t; combat.center(t, c2); sox[i] = Math.max(-4, Math.min(4, x[i] - c2[0])); soy[i] = Math.max(-8, Math.min(6, y[i] - c2[1]));
              play('bolt_beep', x[i], y[i], 0.6);
              dead = true; break;
            }
            if (k === K.PUFF || k === K.SLUG || k === K.SHARD) { if (k !== K.PUFF) { kill(i); dead = true; } break; }
            pierce[i] -= n;
            if (pierce[i] < 0) {
              if (k === K.ARROW && chg[i] && sp.split) shatter(i);
              kill(i); dead = true;
            }
          }
        }
        if (dead || !on[i]) continue;
        // looks and light
        if (k === K.PUFF) {
          if (vfx) vfx.flame(x[i], y[i] + size[i] * 0.5, vx[i], 2, vy[i]);
          if ((i & 1) === 0) light(x[i], y[i], 20 + size[i] * 2, 'flame', 0.9, 1);
        } else {
          light(x[i], y[i], k === K.SLUG || k === K.SHARD ? 18 : chg[i] ? 44 : 30, rampName[i], chg[i] ? 1.6 : 1.0, 1);
          if (chg[i] && vfx && (tick & 1) === 0 && (k === K.ARROW || k === K.BOLT)) vfx.beam(x[i] - vx[i] * 0.03, y[i] - vy[i] * 0.03, x[i], y[i], rampId(rampName[i]), 1, 4);
        }
      }
      // ---- burning pools
      for (let k = 0; k < MAX_POOLS; k++) {
        if (!poolOn[k]) continue;
        poolT[k] -= dt;
        if (poolT[k] <= 0) { poolOn[k] = 0; continue; }
        const w = poolW[k];
        if (vfx) for (let q = 0; q < 3; q++) vfx.flame(poolX[k] - w / 2 + ((tick * 7 + q * 19 + k * 5) % (w | 0)), poolY[k], 0, 2, 0);
        light(poolX[k], poolY[k] - 6, w, 'flame', 1.1, 1);
        if (poolTick[k]++ % POOL_EVERY === 0 && poolAtk[k]) {
          const n = combat.hitRect(poolOwner[k], poolX[k] - w / 2, poolY[k] - 16, w, 16, poolAtk[k], 1, null);
          for (let q = 0; q < n; q++) { const t = combat.rectHits[q]; countHit('pyre_hose'); if (combat.alive[t]) addStatus(t, ST.BURN, poolOwner[k], 0); }
        }
      }
      // ---- status effects
      for (let k = 0; k < MAX_STATUS; k++) {
        const t = sId[k];
        if (t < 0) continue;
        if (!combat.alive[t]) { sId[k] = -1; continue; }
        sLeft[k]--;
        const st = sKind[k];
        if (st === ST.BURN && sLeft[k] % BURN_EVERY === 0) {
          combat.damage(t, BURN_DMG, 0, 0, 0, DMG_FLAG.BURN | DMG_FLAG.NO_KNOCKBACK, sOwner[k]);
          if (vfx && combat.alive[t]) { combat.center(t, c2); vfx.flame(c2[0], c2[1] + 6, 0, 2); }
        } else if (st === ST.BLEED && sLeft[k] % BLEED_EVERY === 0) {
          combat.damage(t, BLEED_DMG, 0, 0, 0, DMG_FLAG.NO_KNOCKBACK, sOwner[k]);
          if (vfx && combat.alive[t]) { combat.center(t, c2); vfx.hitSpark(c2[0], c2[1], 0, 1, 1); }
        } else if (st === ST.FREEZE) {
          if (combat.stagger[t] <= 0) sLeft[k] = 0;
          else if (vfx && (sLeft[k] & 7) === 0) { combat.center(t, c2); vfx.burst(c2[0], c2[1], 10, rampId('neon_cyan'), 6); }
          if (sLeft[k] > 0 && (sLeft[k] & 1) === 0) { combat.center(t, c2); light(c2[0], c2[1], 30, 'neon_cyan', 1.2, 2); }
        }
        if (sLeft[k] <= 0) sId[k] = -1;
      }
      // ---- the turret
      if (turret.on) {
        turret.life -= dt; turret.t++;
        if (turret.life <= 0 || !p || p.dead) { turret.on = false; if (vfx && turret.def) vfx.burst(turret.x, turret.y - 8, 16, rampId(turret.def.ramp), 6); }
        else {
          const d = turret.def, mx = turret.x + turret.facing * 2, my = turret.y - 11;
          turret.fire -= dt;
          if (turret.fire <= 0) {
            let best = -1, bd = d.range * d.range, bx = 0, by = 0;
            for (let k = 0; k < combat.count; k++) {
              const t = combat.list[k];
              if (!combat.alive[t] || combat.team[t] !== TEAM.ENEMY) continue;
              combat.center(t, c2);
              const dx = c2[0] - mx, dy = c2[1] - my, dd = dx * dx + dy * dy;
              if (dd >= bd || (tiles && tiles.rayDDA(mx, my, c2[0], c2[1], ray))) continue;
              bd = dd; best = t; bx = c2[0]; by = c2[1];
            }
            if (best >= 0) {
              const dx = bx - mx, dy = by - my, l = Math.sqrt(dx * dx + dy * dy) || 1;
              turret.facing = dx < 0 ? -1 : 1;
              spawn(K.SLUG, d, d.attacks[0], d.shot, mx + turret.facing * 6, my, dx / l * d.shot.speed, dy / l * d.shot.speed, false, pid);
              turret.fire = d.fireEvery; turret.shots++; stats.turretShots++;
              light(mx + turret.facing * 8, my, 36, d.ramp, 1.6, 2);
              play(d.sound, mx, my, 0.6);
            } else turret.fire = 0.1;
          }
          light(mx, my - 2, 28, d.ramp, 0.7, 1);
        }
      }
      // ---- the aegis pane
      if (p && p.guardT > 0) light(p.x + p.facing * 11, p.y - 15, 40, 'hud_blue', 0.9, 1);
    },

    /** fn(kind, x, y, angle, facing, glow 0..1, rampName) per thing to draw. */
    forEachDraw(fn) {
      for (let i = 0; i < MAX_SHOTS; i++) {
        if (!on[i]) continue;
        const k = kind[i];
        if (k === K.PUFF) continue;
        let ang = 0;
        if (k === K.ARROW || k === K.SHARD || k === K.SLUG || (k === K.BOLT && phase[i] === 0)) ang = Math.atan2(vy[i], vx[i]);
        else if (k === K.BOLT) ang = vx[i] >= 0 ? 0 : Math.PI;
        else if (k === K.DISC || k === K.KNIFE || k === K.SHELL || k === K.BOMBLET) ang = spin[i];
        const glow = k === K.BOLT && phase[i] === 1 ? ((((fuse[i] * 60) | 0) % (fuse[i] < 0.2 ? 4 : 10)) < 2 ? 1 : 0.3) : chg[i] ? 1 : 0.6;
        fn(k === K.DISC && chg[i] ? 'disc_big' : DRAW_KINDS[k], x[i], y[i], ang, 1, glow, rampName[i]);
      }
      if (turret.on) fn('turret', turret.x, turret.y, 0, turret.facing, turret.life < 2 ? ((turret.t >> 3) & 1) : 1, 'neon_cyan');
      if (player && player.guardT > 0 && !player.dead) fn('aegis', player.x + player.facing * 11, player.y, 0, player.facing, player.guardT < 0.5 ? ((tick >> 2) & 1) : 1, 'hud_blue');
    },

    clear() {
      on.fill(0); for (let i = 0; i < MAX_SHOTS; i++) { wdef[i] = null; atk[i] = null; spec[i] = null; }
      poolOn.fill(0); sId.fill(-1); burst.left = 0; burst.p = null;
      turret.on = false; turret.shots = 0;
      // the counters are per room (tests read them after a load)
      for (const k in stats) if (typeof stats[k] === 'number') stats[k] = 0;
      stats.casts.turret = stats.casts.aegis = stats.casts.fan = 0;
      for (const k in stats.byWeapon) stats.byWeapon[k] = 0;
    },
  };

  /** One disc: out (slowing), maybe grind, back to the hand. */
  function updateDisc(i, dt, p) {
    const sp = spec[i];
    if (age[i] >= life[i] || !p || p.dead) { kill(i); return; }
    if (phase[i] === 0) {
      const u = Math.min(1, age[i] / (sp.outTime || 0.34));
      const k = 1 - u;
      const mx = vx[i] * k * dt, my = vy[i] * k * dt;
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(my)) / STEP_PX));
      let wall = false;
      for (let s = 0; s < steps; s++) {
        const nx = x[i] + mx / steps, ny = y[i] + my / steps;
        if (solid(nx, ny)) { wall = true; break; }
        x[i] = nx; y[i] = ny;
        touch(i, vx[i] >= 0 ? 1 : -1);
      }
      if (wall && vfx) vfx.hitSpark(x[i], y[i], vx[i] >= 0 ? -1 : 1, -0.3, 1);
      if (u >= 1 || wall) { phase[i] = sp.grind > 0 && !wall ? 1 : 2; timer[i] = 0; seenN[i] = 0; }
    } else if (phase[i] === 1) {
      timer[i] += dt;
      if (((timer[i] * 60) | 0) % (sp.grindEvery || 8) === 0) seenN[i] = 0;
      touch(i, vx[i] >= 0 ? 1 : -1);
      if (vfx && (tick & 3) === 0) vfx.hitSpark(x[i], y[i] + 2, 0, 1, 1);
      if (timer[i] >= sp.grind) { phase[i] = 2; seenN[i] = 0; timer[i] = 0; }
    } else {
      timer[i] += dt;
      const hx = p.x, hy = p.y - 16, dx = hx - x[i], dy = hy - y[i], l = Math.sqrt(dx * dx + dy * dy) || 1;
      const sp2 = (sp.returnSpeed || 420) * (1 + timer[i] * 1.5);
      if (l <= Math.max(10, sp2 * dt)) { kill(i); stats.catches++; play('ui_select', hx, hy, 0.4); return; }
      const mvx = dx / l * sp2, mvy = dy / l * sp2;
      const steps = Math.max(1, Math.ceil(sp2 * dt / STEP_PX));
      for (let s = 0; s < steps; s++) { x[i] += mvx * dt / steps; y[i] += mvy * dt / steps; touch(i, mvx >= 0 ? 1 : -1); }
      vx[i] = mvx; vy[i] = mvy;
    }
    light(x[i], y[i], chg[i] ? 44 : 30, rampName[i], chg[i] ? 1.5 : 1.0, 1);
  }

  return ars;
}

const SHARD_SPEC = Object.freeze({ kind: 'shard', life: SHARD_LIFE, size: 2, ramp: 'neon_cyan', status: 'freeze' });

/**
 * Rig definitions for the rig drawer (main.js registers them): one bone, pivot = the shot's centre,
 * +x = the way it flies (the bone carries the rotation). Ramps marked SWAP are recoloured per weapon.
 */
export function arsenalRigDefs() {
  const one = (shape, a, b, r0, layer, ramp, shade, flags, emissive) => ({ shape, bone: 'dot', a, b, r0, layer, ramp, shade, flags, emissive });
  const rig = (id, parts) => ({ id, boneCount: 1, bones: [{ name: 'dot' }], parts });
  return {
    // all emissive: drawn with rampSwap = the weapon's ramp
    arrow: rig('shot_arrow', [
      one('CAPSULE', [-8, 0], [3, 0], 0.8, 0, 'neon_green', 0, 8, 2),
      one('CAPSULE', [-9, -1.6], [-7, 0], 0.5, 0, 'neon_green', 0, 8, 1),
      one('CAPSULE', [-9, 1.6], [-7, 0], 0.5, 0, 'neon_green', 0, 8, 1),
      one('CAPSULE', [2, 0], [7, 0], 1.4, 1, 'neon_green', 1, 8, 3),
    ]),
    shard: rig('shot_shard', [one('CAPSULE', [-3, 0], [3, 0], 0.9, 0, 'neon_cyan', 1, 8, 3)]),
    slug: rig('shot_slug', [one('CAPSULE', [-3, 0], [2, 0], 1.1, 0, 'neon_cyan', 1, 8, 3)]),
    knife: rig('shot_knife', [
      one('CAPSULE', [-4, 0], [4, 0], 1.0, 0, 'neon_magenta', 0, 8, 2),
      one('CAPSULE', [0, -4], [0, 4], 1.0, 0, 'neon_magenta', 0, 8, 2),
      one('CIRCLE', [0, 0], undefined, 1.0, 1, 'pale', 1, 8, 2),
    ]),
    // steel bodies with a fixed glow
    bolt: rig('shot_bolt', [
      one('CAPSULE', [-6, 0], [2, 0], 0.8, 0, 'steel', 1, 50, 0),
      one('CAPSULE', [2, 0], [5, 0], 1.6, 1, 'danger_red', 1, 8, 3),
    ]),
    disc: rig('shot_disc', [
      one('CIRCLE', [0, 0], undefined, 4.2, 0, 'steel', 1, 50, 0),
      one('CAPSULE', [-5.5, 0], [5.5, 0], 0.9, 1, 'neon_magenta', 0, 8, 2),
      one('CAPSULE', [0, -5.5], [0, 5.5], 0.9, 1, 'neon_magenta', 0, 8, 2),
      one('CIRCLE', [0, 0], undefined, 1.6, 2, 'neon_magenta', 1, 8, 3),
    ]),
    disc_big: rig('shot_disc_big', [
      one('CIRCLE', [0, 0], undefined, 7.5, 0, 'steel', 1, 50, 0),
      one('CAPSULE', [-9.5, 0], [9.5, 0], 1.2, 1, 'neon_magenta', 0, 8, 2),
      one('CAPSULE', [0, -9.5], [0, 9.5], 1.2, 1, 'neon_magenta', 0, 8, 2),
      one('CAPSULE', [-6.5, -6.5], [6.5, 6.5], 1.0, 1, 'neon_magenta', 0, 8, 2),
      one('CAPSULE', [-6.5, 6.5], [6.5, -6.5], 1.0, 1, 'neon_magenta', 0, 8, 2),
      one('CIRCLE', [0, 0], undefined, 2.6, 2, 'neon_magenta', 1, 8, 3),
    ]),
    shell: rig('shot_shell', [
      one('CIRCLE', [0, 0], undefined, 3.2, 0, 'steel', 0, 50, 0),
      one('CAPSULE', [-3, 0], [3, 0], 0.8, 1, 'hud_blue', 1, 8, 3),
    ]),
    bomblet: rig('shot_bomblet', [
      one('CIRCLE', [0, 0], undefined, 2.2, 0, 'steel', 0, 50, 0),
      one('CIRCLE', [0, 0], undefined, 1.0, 1, 'hud_blue', 1, 8, 3),
    ]),
    glob: rig('shot_glob', [
      one('CIRCLE', [0, 0], undefined, 3.6, 0, 'flame', 1, 8, 3),
      one('CIRCLE', [-0.5, -0.5], undefined, 1.8, 1, 'flame', 3, 8, 4),
    ]),
    // pivot = floor contact, faces +x
    turret: rig('bulwark_turret', [
      one('CAPSULE', [-7, -1.5], [7, -1.5], 1.8, 0, 'steel', 0, 50, 0),
      one('CAPSULE', [-5, -2], [-2, -7], 1.0, 0, 'steel', -1, 50, 0),
      one('CAPSULE', [5, -2], [2, -7], 1.0, 0, 'steel', -1, 50, 0),
      one('CIRCLE', [0, -10], undefined, 4.2, 1, 'drone_shell', 1, 50, 0),
      one('CAPSULE', [2, -11], [11, -11], 1.3, 1, 'steel', 1, 50, 0),
      one('CIRCLE', [1.5, -10.5], undefined, 1.6, 2, 'neon_cyan', 3, 8, 6),
    ]),
    // the hardlight pane: pivot = the floor in front of the hero
    aegis: rig('hardlight_aegis', [
      one('CAPSULE', [0, -30], [0, -3], 2.2, 0, 'hud_blue', 1, 8, 3),
      one('CAPSULE', [1, -28], [1, -5], 0.8, 1, 'pale', 3, 8, 5),
      one('CAPSULE', [-2, -31], [2, -29], 1.0, 1, 'hud_blue', 3, 8, 5),
      one('CAPSULE', [-2, -2], [2, -4], 1.0, 1, 'hud_blue', 3, 8, 5),
    ]),
  };
}
