// game/combat.js: hitboxes, hurtboxes, teams, damage, crit rules, knockback, i-frames, parry. Lane I.
//
// Combat keeps its own target table, indexed by entity id (0 .. POOLS.entities - 1). Whoever owns
// an entity registers it once:
//   combat.register(id, team, actorId, hp, kind, flags)     // hurtbox = that actor's box
// and unregisters it when it is destroyed. Enemy hp lives here (combat.hp[id]). An entity with
// its own health model (the player: shield, rally) installs a handler:
//   combat.setHandler(id, { takeDamage(amount, dirX, knockX, knockY, flags, sourceId) -> dealt, hp })
// While a hit resolves, combat.hitDef is its attack record (null for a raw combat.damage()): a handler reads it
// to tell a charged strike or a slam from a light hit (wave 1B, the boss break bar).
// combat.setExposed(id, mul) (wave 1B): every hit on that target crits, for at least `mul` x (0 ends it).
//
// Attack boxes are rects in px from the owner's feet centre, x forward (mirrored by
// combat.facing[owner]), y down. openHit() makes a window; resolve() tests it every tick against
// every live hurtbox of another team, swept from the box's last position, and hits each target once.
//
// No allocation after createCombat().

import { POOLS, COMBAT, TICK_RATE } from '../config.js';
import { EVENT, TEAM, HIT_KIND, DMG_FLAG, FLOAT_TEXT, ENTITY, hash2i, hashToFloat } from '../contracts.js';

/** combat.register(..., flags) bits. */
export const TARGET_FLAG = Object.freeze({ ELITE: 1, SUPER_ARMOR: 2, NO_KNOCKBACK: 4, INVULNERABLE: 8 });

const MAX_HITS = 32;      // open hit windows
const HITSET = 16;        // targets one window can hit
const STAGGER_TICKS = Math.round(COMBAT.breachStun * TICK_RATE);
const PARRY_STAGGER_TICKS = 50;
const KIND_OF = { light: HIT_KIND.LIGHT, heavy: HIT_KIND.HEAVY, projectile: HIT_KIND.PROJECTILE };

function flagBits(list) {
  if (typeof list === 'number') return list;
  let f = 0;
  if (Array.isArray(list)) for (const n of list) { if (!(n in DMG_FLAG)) throw new Error(`loadWeapon: unknown flag "${n}"`); f |= DMG_FLAG[n]; }
  return f;
}

/**
 * Turns a weapon JSON (src/data/weapons/*.json) into a WeaponDef. Checks it; throws on bad data.
 * Each attack: { index, anim (ANIM name), startup, active, recovery (ticks), damage, kind, hitKind,
 * knockX, knockY, breach, flags (DMG_FLAG bits), boxes [{x, y, w, h}], critRule, critMul, weapon }.
 */
export function loadWeapon(json) {
  if (!json || typeof json.id !== 'string') throw new Error('loadWeapon: missing id');
  const crit = json.crit || { rule: 'none', mul: 1 };
  const attacks = (json.attacks || []).map((a, index) => {
    for (const k of ['startup', 'active', 'recovery', 'damage']) {
      if (typeof a[k] !== 'number' || a[k] < 0) throw new Error(`loadWeapon ${json.id}: attack ${index} needs a number "${k}"`);
    }
    const boxes = (a.boxes || []).map((b) => Object.freeze({ x: +b.x, y: +b.y, w: +b.w, h: +b.h }));
    return {
      index, anim: a.anim || 'ATTACK1', startup: a.startup, active: a.active, recovery: a.recovery,
      damage: a.damage, kind: a.kind || 'light', hitKind: KIND_OF[a.kind || 'light'] ?? HIT_KIND.LIGHT,
      knockX: a.knockX ?? COMBAT.knockXMin, knockY: a.knockY ?? COMBAT.knockYMin, breach: a.breach ?? 10,
      flags: flagBits(a.flags) | ((a.kind === 'heavy') ? DMG_FLAG.HEAVY : 0),
      boxes: Object.freeze(boxes), critRule: crit.rule || 'none', critMul: crit.mul || 1, weapon: json.id,
      // Lane LOOT: ticks of stun a hit puts on a non-player target (half on an elite), a forward step
      // when the attack starts (px/s), and for crit rule 'close' the distance in px that crits.
      stun: a.stun | 0, lunge: +a.lunge || 0, critRange: +json.critRange || 0,
      // FIX8: a charged lunge that dashes through (the katana) instead of stopping at the first enemy it reaches.
      through: !!a.through,
    };
  });
  const def = Object.assign({}, json, { attacks, crit });
  for (const a of attacks) Object.freeze(a);
  return Object.freeze(def);
}

/**
 * @param {object|null} world  not used by combat itself (targets are registered); kept for the contract
 * @param {object|null} spatial not used: the target list is short, resolve() walks it
 * @param {object} bus  core/events.js bus
 * @param {{actors?:object, capacity?:number, feel?:object}} [opts] actors: physics/actor.js store (also read from world.actors)
 */
export function createCombat(world, spatial, bus, opts) {
  const o = opts || {};
  const cap = o.capacity || POOLS.entities;
  let actors = o.actors || (world && world.actors) || null;

  // ---- targets, indexed by entity id
  const alive = new Uint8Array(cap), team = new Uint8Array(cap), kind = new Uint8Array(cap), tflags = new Uint8Array(cap);
  const actorOf = new Int32Array(cap).fill(-1);
  const hp = new Float32Array(cap), maxHp = new Float32Array(cap);
  const iframe = new Int16Array(cap);          // ticks of invulnerability left
  const parry = new Int16Array(cap);           // ticks of open parry window left
  const stagger = new Int16Array(cap);         // ticks of stun left
  const breach = new Float32Array(cap);
  const facing = new Int8Array(cap).fill(1);
  const critHint = new Uint8Array(cap);        // set by the attacker for rule 'heat'
  const damageMul = new Float32Array(cap).fill(1);
  // Lane LOOT, written each tick by the loadout (augments, OVERDRIVE): a chance (0..1) that any hit
  // crits, a multiplier on top of damageMul, and one more on a staggered target.
  const critChance = new Float32Array(cap), bonusMul = new Float32Array(cap).fill(1), staggerMul = new Float32Array(cap).fill(1);
  let critSeq = 0;
  // Wave 1B: an exposed target (a broken boss) takes a crit on every hit, at least this multiplier (0 = not exposed).
  const exposedMul = new Float32Array(cap);
  const rx = new Float32Array(cap), ry = new Float32Array(cap), rw = new Float32Array(cap), rh = new Float32Array(cap);
  const handlers = new Array(cap).fill(null);
  const list = new Int32Array(cap);            // dense list of registered ids
  let listN = 0;

  // ---- open hit windows
  const hOpen = new Uint8Array(MAX_HITS), hOwner = new Int32Array(MAX_HITS), hBox = new Int32Array(MAX_HITS);
  const hDef = new Array(MAX_HITS).fill(null);
  const hPrev = new Float32Array(MAX_HITS * 4), hHas = new Uint8Array(MAX_HITS);
  const hSet = new Int32Array(MAX_HITS * HITSET), hSetN = new Uint8Array(MAX_HITS);
  const _r = new Float32Array(4), _ray = new Float32Array(4);
  const pierceT = new Float32Array(HITSET), pierceId = new Int32Array(HITSET);

  /** Hurtbox of a target into rx/ry/rw/rh. */
  function refreshRect(id) {
    const a = actorOf[id];
    if (a >= 0 && actors) { rx[id] = actors.x[a]; ry[id] = actors.y[a]; rw[id] = actors.w[a]; rh[id] = actors.h[a]; }
  }

  /** World rect of an attack box for an owner, into _r. */
  function boxWorld(owner, box) {
    refreshRect(owner);
    const cx = rx[owner] + rw[owner] * 0.5, fy = ry[owner] + rh[owner];
    _r[0] = facing[owner] >= 0 ? cx + box.x : cx - box.x - box.w;
    _r[1] = fy + box.y; _r[2] = box.w; _r[3] = box.h;
  }

  function ruleCrit(def, owner, target, dirX) {
    switch (def.critRule) {
      case 'back': return facing[target] === (dirX >= 0 ? 1 : -1) && kind[target] !== ENTITY.PROP;
      case 'staggered': return stagger[target] > 0;
      case 'finisher': return true;
      case 'heat': return critHint[owner] === 1;
      case 'close': {
        if (owner < 0) return false;
        refreshRect(owner); refreshRect(target);
        const d = (rx[target] + rw[target] * 0.5) - (rx[owner] + rw[owner] * 0.5);
        return (d < 0 ? -d : d) <= def.critRange;
      }
      case 'far': {                           // lane ARSENAL (Filament Bow): crits from at least critRange px away
        if (owner < 0) return false;
        refreshRect(owner); refreshRect(target);
        const d = (rx[target] + rw[target] * 0.5) - (rx[owner] + rw[owner] * 0.5);
        return (d < 0 ? -d : d) >= def.critRange;
      }
      default: return false;
    }
  }
  function isCrit(def, owner, target, dirX) {
    if (ruleCrit(def, owner, target, dirX)) return true;
    // A chance to crit (the Targeting Chip augment): a hash of a hit counter, so a replay crits on the same hits.
    if (owner >= 0 && critChance[owner] > 0) return hashToFloat(hash2i(++critSeq, target)) < critChance[owner];
    return false;
  }

  function kill(attacker, id, x, y) {
    alive[id] = 0;
    hp[id] = 0;
    bus.emit(EVENT.KILL, attacker, id, (tflags[id] & TARGET_FLAG.ELITE) ? 1 : 0, kind[id]);
  }

  /**
   * One hit of `def` from `owner` on `target` at (x, y). Returns 1 hit, 0 dodged or ignored,
   * 2 parried.
   */
  function applyHit(owner, target, def, x, y, dirX) {
    // Wave 1B: the record of the hit now resolving, for a handler (restored after: a reflect can nest a hit).
    const prevDef = c.hitDef;
    c.hitDef = def;
    const r = resolveHit(owner, target, def, x, y, dirX);
    c.hitDef = prevDef;
    return r;
  }
  function resolveHit(owner, target, def, x, y, dirX) {
    if (!alive[target] || (tflags[target] & TARGET_FLAG.INVULNERABLE)) return 0;
    if (iframe[target] > 0) {
      bus.emit(EVENT.DODGE, target, owner, x, y);
      bus.emit(EVENT.FLOAT_TEXT, FLOAT_TEXT.DODGE, 0, x, y - 8);
      return 0;
    }
    // Parry: the window is open and the defender faces the attack. Guard breaks and unblockables go through.
    if (parry[target] > 0 && facing[target] === (dirX >= 0 ? -1 : 1) && (def.flags & (DMG_FLAG.UNBLOCKABLE | DMG_FLAG.GUARD_BREAK | DMG_FLAG.EXPLOSION)) === 0) {
      parry[target] = 0;
      bus.emit(EVENT.PARRY, target, owner, x, y);
      bus.emit(EVENT.FLOAT_TEXT, FLOAT_TEXT.PARRY, 0, x, y - 8);
      const projectile = (def.flags & DMG_FLAG.PROJECTILE) !== 0;
      if (owner >= 0 && alive[owner]) {
        if (projectile) {
          // Reflect: the shot goes back to its owner.
          c.damage(owner, def.damage, -dirX, def.knockX, def.knockY, def.flags | DMG_FLAG.NO_KNOCKBACK, target);
        } else if (!(tflags[owner] & TARGET_FLAG.SUPER_ARMOR)) {
          c.setStagger(owner, PARRY_STAGGER_TICKS);
        }
      }
      if (c.feel) c.feel.hit('parry', x, y, -dirX, target, owner);
      if (c.onParry) c.onParry(target, owner, x, y, projectile);
      return 2;
    }
    const exposed = exposedMul[target];
    const crit = exposed > 0 || isCrit(def, owner, target, dirX);
    const cm = exposed > def.critMul ? exposed : def.critMul;
    let amount = def.damage * (crit ? cm : 1) * (owner >= 0 ? damageMul[owner] * bonusMul[owner] : 1);
    if (owner >= 0 && stagger[target] > 0) amount *= staggerMul[owner];
    const before = alive[target];
    c.lastX = x; c.lastY = y;
    const dealt = c.damage(target, amount, dirX, def.knockX, def.knockY, def.flags | (crit ? DMG_FLAG.CRIT : 0), owner);
    if (dealt <= 0) return 0;
    const killed = before === 1 && alive[target] === 0;
    // Lane LOOT: stun weapons (baton, EMP, cryo) stagger what they hit; an elite for half as long.
    if (!killed && def.stun > 0 && alive[target] && team[target] !== TEAM.PLAYER) c.setStagger(target, (tflags[target] & TARGET_FLAG.ELITE) ? def.stun >> 1 : def.stun);
    // Breach: enough poise damage stuns.
    if (!killed && !(tflags[target] & TARGET_FLAG.SUPER_ARMOR) && !handlers[target]) {
      breach[target] += def.breach;
      if (breach[target] >= COMBAT.breachPoints) { breach[target] = 0; c.setStagger(target, STAGGER_TICKS); }
    }
    const elite = (tflags[target] & TARGET_FLAG.ELITE) !== 0;
    const hk = killed ? (elite ? HIT_KIND.ELITE_KILL : HIT_KIND.KILL) : crit ? HIT_KIND.CRIT : def.hitKind;
    bus.emit(EVENT.HIT, owner, target, hk, dealt);
    if (c.feel) {
      const name = killed ? (elite ? 'eliteKill' : 'kill') : crit ? 'crit' : team[target] === TEAM.PLAYER ? 'hurt' : def.kind;
      c.feel.hit(name, x, y, dirX, owner, target);
    }
    c.lastDealt = dealt;
    if (c.onHit) c.onHit(owner, target, def, crit, killed);
    return 1;
  }

  const c = {
    capacity: cap,
    alive, team, kind, flags: tflags, actorOf, hp, maxHp, iframe, parry, stagger, breach, facing, critHint, damageMul,
    critChance, bonusMul, staggerMul, exposedMul,
    /** Wave 1B: the attack record of the hit now resolving (in a handler's takeDamage), else null. */
    hitDef: null,
    /** Dense list of registered ids, `count` long. */
    list,
    get count() { return listN; },
    /** game/feel.js instance; set it after both exist. Optional. */
    feel: o.feel || null,
    /** @type {((attackerId:number, targetId:number, def:object, isCrit:boolean, killed:boolean) => void) | null} */
    onHit: null,
    /** @type {((defenderId:number, attackerId:number, x:number, y:number, reflected:boolean) => void) | null} */
    onParry: null,
    /** Result of the last hitscan(): end x, end y of the ray. */
    rayEnd: new Float32Array(2),
    /** Result of the last aim(): unit direction. */
    aimDir: new Float32Array([1, 0]),
    lastX: 0, lastY: 0, lastDealt: 0,

    setActors(a) { actors = a; },

    /** Adds a hurtbox. `actorId` -1 means no actor: give the box with setRect(). */
    register(id, teamId, actorId, hitPoints, entityKind, flags) {
      if (id < 0 || id >= cap) throw new Error(`combat.register: id ${id} out of range`);
      let listed = false;
      for (let i = 0; i < listN; i++) if (list[i] === id) { listed = true; break; }
      if (!listed) list[listN++] = id;
      alive[id] = 1; team[id] = teamId; actorOf[id] = actorId; hp[id] = hitPoints; maxHp[id] = hitPoints;
      kind[id] = entityKind | 0; tflags[id] = flags | 0;
      iframe[id] = 0; parry[id] = 0; stagger[id] = 0; breach[id] = 0; facing[id] = 1; critHint[id] = 0; damageMul[id] = 1;
      critChance[id] = 0; bonusMul[id] = 1; staggerMul[id] = 1; exposedMul[id] = 0;
      handlers[id] = null;
    },

    unregister(id) {
      for (let i = 0; i < listN; i++) {
        if (list[i] === id) { list[i] = list[--listN]; break; }
      }
      alive[id] = 0; actorOf[id] = -1; handlers[id] = null;
      for (let h = 0; h < MAX_HITS; h++) if (hOpen[h] && hOwner[h] === id) hOpen[h] = 0;
    },

    /** Drops every target and every open window (room swap). */
    clear() {
      for (let i = 0; i < listN; i++) { const id = list[i]; alive[id] = 0; actorOf[id] = -1; handlers[id] = null; }
      listN = 0; hOpen.fill(0); critSeq = 0;
    },

    /** Hurtbox for a target with no actor (turret, prop). */
    setRect(id, x, y, w, h) { rx[id] = x; ry[id] = y; rw[id] = w; rh[id] = h; },

    /** Wave 1B: every hit on `id` crits, for at least `mul` x the damage; 0 ends it. */
    setExposed(id, mul) { exposedMul[id] = mul > 0 ? mul : 0; },

    /** Custom health model. handler.takeDamage returns the damage dealt (0 = ignored); handler.hp is read after. */
    setHandler(id, handler) { handlers[id] = handler; },

    setStagger(id, ticks) {
      if (!alive[id]) return;
      if (ticks > stagger[id]) stagger[id] = ticks;
      refreshRect(id);
      bus.emit(EVENT.STAGGER, id, rx[id] + rw[id] * 0.5, ry[id], ticks);
    },

    /** Opens a hit window. Returns a handle (>= 0) or -1 when none is free or the box does not exist. */
    openHit(ownerId, attackDef, boxIndex) {
      const box = attackDef && attackDef.boxes[boxIndex | 0];
      if (!box) return -1;
      for (let h = 0; h < MAX_HITS; h++) {
        if (hOpen[h]) continue;
        hOpen[h] = 1; hOwner[h] = ownerId; hDef[h] = attackDef; hBox[h] = boxIndex | 0; hHas[h] = 0; hSetN[h] = 0;
        return h;
      }
      return -1;
    },

    closeHit(handle) { if (handle >= 0 && handle < MAX_HITS) { hOpen[handle] = 0; hDef[handle] = null; } },

    /** Closes every window an owner has open (interrupt, death). */
    closeOwner(ownerId) { for (let h = 0; h < MAX_HITS; h++) if (hOpen[h] && hOwner[h] === ownerId) { hOpen[h] = 0; hDef[h] = null; } },

    /**
     * FIX8: widen an open window's sweep back over a lunge. dx is how far (px, signed) the owner moved since the
     * lunge began; the first resolve() then tests the union of the box there and the box now, so a target the
     * lunge passed before the window opened is still hit.
     */
    sweepBack(handle, dx) {
      if (handle < 0 || handle >= MAX_HITS || !hOpen[handle]) return;
      boxWorld(hOwner[handle], hDef[handle].boxes[hBox[handle]]);
      const p = handle * 4;
      hPrev[p] = _r[0] - dx; hPrev[p + 1] = _r[1]; hPrev[p + 2] = _r[0] - dx + _r[2]; hPrev[p + 3] = _r[1] + _r[3]; hHas[handle] = 1;
    },

    /**
     * FIX8: id of the first live target of another team (not neutral) whose hurtbox overlaps (x, y, w, h), else -1.
     * Read only: hits nothing.
     */
    anyIn(x, y, w, h, myTeam) {
      for (let i = 0; i < listN; i++) {
        const t = list[i];
        if (!alive[t] || team[t] === myTeam || team[t] === TEAM.NEUTRAL) continue;
        refreshRect(t);
        if (rx[t] >= x + w || rx[t] + rw[t] <= x || ry[t] >= y + h || ry[t] + rh[t] <= y) continue;
        return t;
      }
      return -1;
    },

    /** World rect of an open window's box this tick: out = x, y, w, h. For debug views. */
    hitRect(handle, out) {
      if (handle < 0 || !hOpen[handle]) return false;
      boxWorld(hOwner[handle], hDef[handle].boxes[hBox[handle]]);
      out[0] = _r[0]; out[1] = _r[1]; out[2] = _r[2]; out[3] = _r[3];
      return true;
    },

    /**
     * Once per tick, after movement: counts timers down, then tests every open window (swept from
     * where its box was last tick) against every live hurtbox of another team.
     */
    resolve(tick) {
      for (let i = 0; i < listN; i++) {
        const id = list[i];
        if (iframe[id] > 0) iframe[id]--;
        if (parry[id] > 0) parry[id]--;
        if (stagger[id] > 0) stagger[id]--;
        if (breach[id] > 0) { breach[id] -= COMBAT.breachDecay / TICK_RATE; if (breach[id] < 0) breach[id] = 0; }
        refreshRect(id);
      }
      for (let h = 0; h < MAX_HITS; h++) {
        if (!hOpen[h]) continue;
        const owner = hOwner[h], def = hDef[h];
        if (!alive[owner]) { hOpen[h] = 0; hDef[h] = null; continue; }
        boxWorld(owner, def.boxes[hBox[h]]);
        let x0 = _r[0], y0 = _r[1], x1 = _r[0] + _r[2], y1 = _r[1] + _r[3];
        const cyNow = (y0 + y1) * 0.5;
        const p = h * 4;
        if (hHas[h]) {                         // sweep: the union of last tick's box and this tick's
          if (hPrev[p] < x0) x0 = hPrev[p]; if (hPrev[p + 1] < y0) y0 = hPrev[p + 1];
          if (hPrev[p + 2] > x1) x1 = hPrev[p + 2]; if (hPrev[p + 3] > y1) y1 = hPrev[p + 3];
        }
        hPrev[p] = _r[0]; hPrev[p + 1] = _r[1]; hPrev[p + 2] = _r[0] + _r[2]; hPrev[p + 3] = _r[1] + _r[3]; hHas[h] = 1;
        const ot = team[owner], dirX = facing[owner] >= 0 ? 1 : -1;
        for (let i = 0; i < listN; i++) {
          const t = list[i];
          if (t === owner || !alive[t] || team[t] === ot) continue;
          if (rx[t] >= x1 || rx[t] + rw[t] <= x0 || ry[t] >= y1 || ry[t] + rh[t] <= y0) continue;
          let seen = false;
          const s = h * HITSET, n = hSetN[h];
          for (let k = 0; k < n; k++) if (hSet[s + k] === t) { seen = true; break; }
          if (seen || n >= HITSET) continue;
          hSet[s + n] = t; hSetN[h] = n + 1;
          // Contact point: the target's centre clamped into the box.
          const tx = rx[t] + rw[t] * 0.5, ty = ry[t] + rh[t] * 0.5;
          const px = tx < x0 ? x0 : tx > x1 ? x1 : tx, py = ty < y0 ? y0 : ty > y1 ? y1 : (cyNow + ty) * 0.5;
          const ocx = rx[owner] + rw[owner] * 0.5;
          applyHit(owner, t, def, px, py, tx === ocx ? dirX : (tx > ocx ? 1 : -1));
          if (!hOpen[h]) break;                // the owner was staggered or killed by a parry
        }
      }
    },

    /**
     * Raw damage. Emits HURT and the float text; handles death (KILL). Returns the damage dealt.
     * `sourceId` (optional, -1) is the attacker for events and handlers.
     */
    damage(targetId, amount, dirX, knockX, knockY, flags, sourceId) {
      const id = targetId, src = sourceId === undefined ? -1 : sourceId;
      if (!alive[id] || amount <= 0 || (tflags[id] & TARGET_FLAG.INVULNERABLE)) return 0;
      refreshRect(id);
      const x = rx[id] + rw[id] * 0.5, y = ry[id];
      let dealt = amount;
      const handler = handlers[id];
      if (handler) {
        dealt = handler.takeDamage(amount, dirX, knockX, knockY, flags, src);
        hp[id] = handler.hp;
        if (dealt <= 0) return 0;
      } else {
        hp[id] -= amount;
        if (!(flags & DMG_FLAG.NO_KNOCKBACK) && !(tflags[id] & (TARGET_FLAG.NO_KNOCKBACK | TARGET_FLAG.SUPER_ARMOR))) {
          const a = actorOf[id];
          if (a >= 0 && actors) { actors.vx[a] = (dirX >= 0 ? 1 : -1) * knockX; actors.vy[a] = -knockY; }
        }
      }
      bus.emit(EVENT.HURT, id, dealt, dirX, src);
      bus.emit(EVENT.FLOAT_TEXT, (flags & DMG_FLAG.CRIT) ? FLOAT_TEXT.CRIT : FLOAT_TEXT.DAMAGE, Math.round(dealt), x, y - (team[id] === TEAM.PLAYER ? 14 : 4));   // the hero's number starts clear of his head
      if (hp[id] <= 0) kill(src, id, x, y);
      return dealt;
    },

    /** Starts (or extends) invulnerability. */
    setIFrames(id, ticks) { if (ticks > iframe[id]) iframe[id] = ticks; },
    /** Opens the parry window of a defender for `ticks`. */
    setParry(id, ticks) { parry[id] = ticks; },

    /**
     * Hitscan shot. Clips the ray on tiles, then hits the nearest live hurtbox of another team on
     * the way. A parrying target that faces the shot reflects it to the owner.
     * Returns the id that was hit, or -1. combat.rayEnd holds where the beam stops.
     */
    hitscan(ownerId, x0, y0, dirX, dirY, range, def, tiles) {
      let x1 = x0 + dirX * range, y1 = y0 + dirY * range;
      if (tiles && tiles.rayDDA(x0, y0, x1, y1, _ray)) { x1 = _ray[0]; y1 = _ray[1]; }
      const dx = x1 - x0, dy = y1 - y0;
      const ot = ownerId >= 0 ? team[ownerId] : TEAM.NEUTRAL;
      let best = -1, bestT = 1;
      for (let i = 0; i < listN; i++) {
        const t = list[i];
        if (t === ownerId || !alive[t] || team[t] === ot) continue;
        refreshRect(t);
        // slab test of the segment against the box, grown by 1 px
        let t0 = 0, t1 = 1, ok = true;
        const bx0 = rx[t] - 1, bx1 = rx[t] + rw[t] + 1, by0 = ry[t] - 1, by1 = ry[t] + rh[t] + 1;
        if (dx === 0) { if (x0 < bx0 || x0 > bx1) ok = false; }
        else { let a = (bx0 - x0) / dx, b = (bx1 - x0) / dx; if (a > b) { const s = a; a = b; b = s; } if (a > t0) t0 = a; if (b < t1) t1 = b; }
        if (ok) {
          if (dy === 0) { if (y0 < by0 || y0 > by1) ok = false; }
          else { let a = (by0 - y0) / dy, b = (by1 - y0) / dy; if (a > b) { const s = a; a = b; b = s; } if (a > t0) t0 = a; if (b < t1) t1 = b; }
        }
        if (ok && t0 <= t1 && t0 < bestT) { bestT = t0; best = t; }
      }
      if (best >= 0) { x1 = x0 + dx * bestT; y1 = y0 + dy * bestT; }
      c.rayEnd[0] = x1; c.rayEnd[1] = y1;
      if (best < 0) return -1;
      const r = applyHit(ownerId, best, def, x1, y1, dirX >= 0 ? 1 : -1);
      return r === 0 ? -1 : best;
    },

    /**
     * Lane LOOT: hit every live target of another team whose hurtbox overlaps the rect (x, y, w, h),
     * except ids for which skip(id) is true (a sweep that must hit each target once). dirX is the
     * push direction. Returns the number hit; combat.rectHits[0..n-1] holds their ids.
     */
    hitRect(ownerId, x, y, w, h, def, dirX, skip) {
      const ot = ownerId >= 0 ? team[ownerId] : TEAM.NEUTRAL;
      let n = 0;
      for (let i = 0; i < listN; i++) {
        const t = list[i];
        if (t === ownerId || !alive[t] || team[t] === ot || team[t] === TEAM.NEUTRAL) continue;
        refreshRect(t);
        if (rx[t] >= x + w || rx[t] + rw[t] <= x || ry[t] >= y + h || ry[t] + rh[t] <= y) continue;
        if (skip && skip(t)) continue;
        if (applyHit(ownerId, t, def, rx[t] + rw[t] * 0.5, ry[t] + rh[t] * 0.5, dirX >= 0 ? 1 : -1) === 1 && n < HITSET) c.rectHits[n++] = t;
      }
      return n;
    },
    rectHits: new Int32Array(HITSET),

    /**
     * Lane LOOT: a hitscan that passes through targets (the Rail Driver). Clips the ray on tiles, then
     * hits every live hurtbox of another team along it, nearest first, at most `maxHits`.
     * combat.rayEnd holds the wall end. Returns the number of targets hit.
     */
    hitscanPierce(ownerId, x0, y0, dirX, dirY, range, def, tiles, maxHits) {
      let x1 = x0 + dirX * range, y1 = y0 + dirY * range;
      if (tiles && tiles.rayDDA(x0, y0, x1, y1, _ray)) { x1 = _ray[0]; y1 = _ray[1]; }
      c.rayEnd[0] = x1; c.rayEnd[1] = y1;
      const dx = x1 - x0, dy = y1 - y0;
      const ot = ownerId >= 0 ? team[ownerId] : TEAM.NEUTRAL;
      const max = Math.min(maxHits > 0 ? maxHits : HITSET, HITSET);
      let n = 0;
      for (let i = 0; i < listN; i++) {
        const t = list[i];
        if (t === ownerId || !alive[t] || team[t] === ot || team[t] === TEAM.NEUTRAL) continue;
        refreshRect(t);
        let t0 = 0, t1 = 1, ok = true;
        const bx0 = rx[t] - 1, bx1 = rx[t] + rw[t] + 1, by0 = ry[t] - 1, by1 = ry[t] + rh[t] + 1;
        if (dx === 0) { if (x0 < bx0 || x0 > bx1) ok = false; }
        else { let a = (bx0 - x0) / dx, b = (bx1 - x0) / dx; if (a > b) { const s = a; a = b; b = s; } if (a > t0) t0 = a; if (b < t1) t1 = b; }
        if (ok) {
          if (dy === 0) { if (y0 < by0 || y0 > by1) ok = false; }
          else { let a = (by0 - y0) / dy, b = (by1 - y0) / dy; if (a > b) { const s = a; a = b; b = s; } if (a > t0) t0 = a; if (b < t1) t1 = b; }
        }
        if (!ok || t0 > t1) continue;
        // insertion into the sorted scratch list
        let k;
        if (n < HITSET) k = n++;
        else if (t0 >= pierceT[HITSET - 1]) continue;              // full: keep the nearest HITSET
        else k = HITSET - 1;
        while (k > 0 && pierceT[k - 1] > t0) { pierceT[k] = pierceT[k - 1]; pierceId[k] = pierceId[k - 1]; k--; }
        pierceT[k] = t0; pierceId[k] = t;
      }
      let hits = 0;
      for (let k = 0; k < n && hits < max; k++) {
        const t = pierceId[k];
        if (!alive[t]) continue;
        if (applyHit(ownerId, t, def, x0 + dx * pierceT[k], y0 + dy * pierceT[k], dirX >= 0 ? 1 : -1) === 1) hits++;
      }
      return hits;
    },

    /**
     * A projectile of `ownerId` touched `targetId`. Returns 1 hit, 2 parried (the caller should
     * turn the projectile round or remove it; the owner has already taken the reflected damage),
     * 0 dodged.
     */
    projectileHit(ownerId, targetId, def, x, y, dirX) {
      return applyHit(ownerId, targetId, def, x, y, dirX >= 0 ? 1 : -1);
    },

    /**
     * Blast at (x, y). Hurts every live target within `radius` px whose team differs from
     * `spareTeam` (pass TEAM.NEUTRAL to hurt both teams: explosive crates). Returns the number hit.
     */
    explosion(x, y, radius, def, spareTeam, ownerId) {
      let n = 0;
      bus.emit(EVENT.EXPLOSION, x, y, radius, spareTeam);
      for (let i = 0; i < listN; i++) {
        const t = list[i];
        if (!alive[t] || (spareTeam !== TEAM.NEUTRAL && team[t] === spareTeam)) continue;
        refreshRect(t);
        const cx = rx[t] + rw[t] * 0.5, cy = ry[t] + rh[t] * 0.5;
        const nx = x < rx[t] ? rx[t] : x > rx[t] + rw[t] ? rx[t] + rw[t] : x;
        const ny = y < ry[t] ? ry[t] : y > ry[t] + rh[t] ? ry[t] + rh[t] : y;
        const ddx = nx - x, ddy = ny - y;
        if (ddx * ddx + ddy * ddy > radius * radius) continue;
        if (applyHit(ownerId === undefined ? -1 : ownerId, t, def, cx, cy, cx >= x ? 1 : -1) === 1) n++;
      }
      return n;
    },

    /**
     * Nearest live target of another team within `range` px of (x, y) and at most `dy` px above or
     * below. Returns its id or -1; combat.lastX holds its centre x.
     */
    nearest(x, y, range, dy, myTeam) {
      let best = -1, bestD = range;
      for (let i = 0; i < listN; i++) {
        const t = list[i];
        if (!alive[t] || team[t] === myTeam || team[t] === TEAM.NEUTRAL) continue;
        refreshRect(t);
        const cx = rx[t] + rw[t] * 0.5, cy = ry[t] + rh[t] * 0.5;
        if (Math.abs(cy - y) > dy) continue;
        const d = Math.abs(cx - x);
        if (d < bestD) { bestD = d; best = t; c.lastX = cx; }
      }
      return best;
    },

    /**
     * Aim for a hitscan from (x0, y0) facing `facing`: the nearest live enemy of `myTeam` that is in
     * front, within `range`, within `maxAngle` radians of level and in clear sight. A target the
     * level ray already crosses is shot level. Writes the unit direction to c.aim and returns the
     * id, or -1 (c.aim is then level).
     */
    aim(x0, y0, facing, range, maxAngle, myTeam, tiles) {
      const f = facing < 0 ? -1 : 1;
      let best = -1, bestD = range * range;
      c.aimDir[0] = f; c.aimDir[1] = 0;
      const maxTan = Math.tan(maxAngle);
      for (let i = 0; i < listN; i++) {
        const t = list[i];
        if (!alive[t] || team[t] === myTeam || team[t] === TEAM.NEUTRAL) continue;
        refreshRect(t);
        const dx = rx[t] + rw[t] * 0.5 - x0;
        if (dx * f <= 2) continue;
        const level = y0 > ry[t] + 1 && y0 < ry[t] + rh[t] - 1;
        const dy = level ? 0 : ry[t] + rh[t] * 0.5 - y0;
        if (Math.abs(dy) > dx * f * maxTan) continue;
        const d = dx * dx + dy * dy;
        if (d >= bestD) continue;
        if (tiles && tiles.rayDDA(x0, y0, x0 + dx, y0 + dy, _ray)) continue;
        const l = Math.sqrt(d);
        best = t; bestD = d; c.aimDir[0] = dx / l; c.aimDir[1] = dy / l;
      }
      return best;
    },

    /** Centre of a target's hurtbox: out[0] = x, out[1] = y. */
    center(id, out) { refreshRect(id); out[0] = rx[id] + rw[id] * 0.5; out[1] = ry[id] + rh[id] * 0.5; },
  };
  return c;
}
