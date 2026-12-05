// game/loadout.js: what the hero carries in a run, what lies on the floor, augments, OVERDRIVE. Lane LOOT.
//
//   const lo = createLoadout({ combat, sound(name, x, y, gain), onLight(x, y, r, R, G, B, i, ticks), camera? })
//   lo.reset(seed)                    a new run: the starting loadout, no augments, no charge
//   lo.bind(player)                   a new hero object: equip, augment stats, hooks (ULT, thorns, second chance)
//   lo.setRoom(room, vfx)             the room's floor items (room.state.items) and this load's vfx
//   lo.onHit(att, tgt, def, crit, killed)    chain it onto combat.onHit
//   lo.onKill(id, kind, elite, x, y, killer) chain it onto world.onKill
//   lo.onRoomClear(room)              the first cleared combat room, and challenge rooms, queue an augment offer
//   lo.update(dt, player, pressE, pressQ)  once per tick after combat.resolve: OVERDRIVE, queued effects,
//                                     the floor item in reach; returns true when a press took an item
//   lo.offer() -> ids | null          the cards of the next queued offer (null when none is due)
//   lo.pick(id)                       the hero takes augment `id` from the open offer
//   lo.serialize() / lo.restore(obj, player)   kept in the run save (game/run.js hero record, field `loot`)
//
// Augments without a stat (game/augments.js) work here:
//   leech_coil      a hit by the hero heals LEECH of the damage dealt (at least 1)
//   targeting_chip  combat.critChance of the hero
//   arc_coupler     a hit arcs to the CHAIN_MAX nearest other enemies within CHAIN_RANGE for CHAIN_FRAC of it
//   volatile_core   an enemy the hero kills blows up (BOOM_RADIUS, BOOM_DAMAGE)
//   barbed_plating  a melee hit on the hero hurts its attacker for THORNS of it and stuns it
//   mag_coil        pickups.magnetScale and pickups.bitsMul
//   backup_heart    player.secondChance once per run
//   rage_driver     combat.bonusMul while under half health
//   executioner     combat.staggerMul
//   overclock       OVERDRIVE charge per kill
// Chain, explosion and thorn damage is queued and dealt in update(), never inside a hit (no recursion).
//
// Floor items ("pods"): { id, x, y } in room.state.items, saved with the room. One is in reach when
// the hero's feet are within REACH px; E takes it (Q too, for a skill when both slots are full:
// Q puts it in slot 1, E in slot 2). The item it replaces is left on the floor in its place.
// Deterministic: drops and offers come from hashes of the run seed, never from a shared stream.

import { TEAM, DMG_FLAG, hash2i } from '../contracts.js';
import { COMBAT } from '../config.js';
import { itemDef, hasItem, ITEM_INFO, LOOT_POOL, STARTING_LOADOUT, weightedPick } from './items.js';

const ANY_SLOTS = Object.freeze(['melee', 'ranged', 'skill', 'ranged', 'skill']);
// Lane ITEMS2: the first area shows the new types early: the entrance pod is a new class, shield or hook; the
// next rooms each add one more category (a trap or field, the other weapon slot, a tether, field or pylon).
export const EARLY = Object.freeze({
  melee: Object.freeze(['longshore_pike', 'piledriver', 'twin_fangs', 'cable_whip']),
  ranged: Object.freeze(['mirror_guard', 'ram_bulwark', 'mag_hook']),
  gadget: Object.freeze(['jaw_trap', 'gravity_well', 'holo_decoy', 'orbit_blades']),
  power: Object.freeze(['shock_tether', 'stasis_field', 'siphon_pylon']),
});
import { AUGMENTS, rollOffer } from './augments.js';
import { loadWeapon } from './combat.js';

export const LOOT_TUNE = Object.freeze({
  ultPerKill: 0.125, ultPerElite: 0.375, chargeMul: 1.6,
  ultTime: 7, ultRadius: 112, ultDamageMul: 1.5, ultSpeed: 1.2, ultAttackSpeed: 1.3,
  leech: 0.06, critChance: 0.2, chainFrac: 0.35, chainRange: 88, chainMax: 2,
  boomRadius: 40, boomDamage: 28, thorns: 0.6, thornStun: 36, rageMul: 1.35, execMul: 1.5,
  magnetScale: 3, bitsMul: 1.25,
  reach: 18, offerDelay: 50,
  price: { melee: 140, ranged: 140, skill: 110 },
});

const OVERDRIVE_DEF = loadWeapon({ id: 'overdrive', name: 'Overdrive', attacks: [
  { anim: 'SKILL', startup: 0, active: 0, recovery: 0, damage: 40, kind: 'heavy', knockX: 260, knockY: 180, breach: 100, stun: 60, flags: ['EXPLOSION', 'UNBLOCKABLE'], boxes: [] }] }).attacks[0];
const BOOM_DEF = loadWeapon({ id: 'volatile_core', name: 'Volatile Core', attacks: [
  { anim: 'SKILL', startup: 0, active: 0, recovery: 0, damage: LOOT_TUNE.boomDamage, kind: 'heavy', knockX: 200, knockY: 140, breach: 40, flags: ['EXPLOSION'], boxes: [] }] }).attacks[0];
const SECOND_DEF = loadWeapon({ id: 'backup_heart', name: 'Backup Heart', attacks: [
  { anim: 'SKILL', startup: 0, active: 0, recovery: 0, damage: 1, kind: 'heavy', knockX: 300, knockY: 200, breach: 0, stun: 90, flags: ['EXPLOSION', 'UNBLOCKABLE'], boxes: [] }] }).attacks[0];

const Q = 16;   // queued effects per kind

export function createLoadout(deps) {
  const combat = deps.combat;
  const sound = deps.sound || null, onLight = deps.onLight || null;
  let vfx = null, room = null, player = null, seed = 1;
  const c2 = new Float32Array(2);

  const L = {
    melee: STARTING_LOADOUT.melee, ranged: STARTING_LOADOUT.ranged, skill1: STARTING_LOADOUT.skill1, skill2: '',
    augments: /** @type {string[]} */ ([]),
    /** OVERDRIVE charge 0..1, and seconds left while it runs. */
    ult: 0, ultT: 0,
    /** Augment offers waiting, offers made so far, the first one given, Second Chance spent. */
    pending: 0, offers: 0, firstOffer: false, secondUsed: false,
    /** biomesEntered of the last biome exit that gave an offer (once per exit). */
    exitN: 0,
    /** Ticks since the last offer was queued (the offer opens after LOOT_TUNE.offerDelay). */
    sinceQueued: 0,
    /** Floor items of the loaded room (the room's own array), and the one in reach (-1). */
    drops: /** @type {{id:string, x:number, y:number}[]} */ ([]),
    focus: -1,
    /** Lane ITEMS2: new-type pods laid in this run's first area, and the slot of the entrance pod. */
    scouts: 0, starter: '',
    /** For a skill pod when both slots are full: the skill slot E replaces (Q replaces slot 1). */
    focusSlot: '',
    /** Counters for tests. */
    taken: 0, chains: 0, booms: 0, thorns: 0, leeched: 0, ultUses: 0,
    /** The vendor's stock in the safehouse: [{id, price, sold}]. */
    stock: /** @type {{id:string, price:number, sold:boolean}[]} */ ([]),
  };

  // ---- queues (filled during combat, emptied in update)
  const chainSrc = new Int32Array(Q), chainAmt = new Float32Array(Q); let chainN = 0;
  const boomX = new Float32Array(Q), boomY = new Float32Array(Q); let boomN = 0;
  const thornId = new Int32Array(Q), thornAmt = new Float32Array(Q); let thornN = 0;
  const hitScratch = new Int32Array(4);

  const has = (id) => L.augments.indexOf(id) >= 0;
  function play(name, x, y, gain) { if (sound) sound(name, x, y, gain === undefined ? 1 : gain); }
  function rampOf(name) { return vfx && vfx.ramps ? (vfx.ramps[name] || 0) : 0; }

  /** The item def of a slot id, or null. */
  function def(id) { return id && hasItem(id) ? itemDef(id) : null; }

  /** Give the bound hero what the loadout holds and what the augments do to his numbers. */
  function apply() {
    const p = player;
    if (!p) return;
    p.equip('melee', def(L.melee)); p.equip('ranged', def(L.ranged));
    p.equip('skill1', def(L.skill1)); p.equip('skill2', def(L.skill2));
    // Augment stats start from the hero's own numbers each time (a fresh hero, or a re-apply after a pick).
    p.doubleJump = false; p.airDash = false; p.airRollsMax = 1; p.speedMul = 1; p.energyRegenMul = 1; p.heatMul = 1;
    p.shieldDelayMul = 1; p.cooldownMul = 1;
    const shieldBase = COMBAT.shieldMax;
    if (p.maxShield !== shieldBase) { p.shield = Math.min(p.shield, shieldBase); p.maxShield = shieldBase; }
    for (const id of L.augments) { const a = AUGMENTS[id]; if (a && a.stat) a.stat(p); }
    L.baseSpeed = p.speedMul;
    p.secondChance = has('backup_heart') && !L.secondUsed ? 1 : 0;
    if (deps.pickups) { deps.pickups.magnetScale = has('mag_coil') ? LOOT_TUNE.magnetScale : 1; deps.pickups.bitsMul = has('mag_coil') ? LOOT_TUNE.bitsMul : 1; }
  }

  /** Round 10: an x near `x` that is not on top of another drop, over open air with floor under it. */
  function apart(items, x, y) {
    const free = (v) => !items.some((o) => Math.abs(o.x - v) < 13 && Math.abs(o.y - y) < 14);
    const c = room.collision;
    const stands = (v) => { if (!c) return true; const cx = Math.floor(v / 16), cy = Math.floor((y + 1) / 16); if (cx < 0 || cy < 1 || cx >= room.w || cy >= room.h) return false; const under = c[cy * room.w + cx], at = c[(cy - 1) * room.w + cx]; return under !== 0 && at !== 1; };
    if (free(x)) return x;
    for (let d = 16; d <= 64; d += 16) for (const v of [x + d, x - d]) if (free(v) && stands(v)) return v;
    return x;
  }

  /** Put an item on the floor of the loaded room at (x, y) (feet). */
  function drop(id, x, y) {
    if (!room || !id) return null;
    const st = room.state || (room.state = {});
    if (!st.items) st.items = [];
    const it = { id, x: Math.round(apart(st.items, x, y)), y: Math.round(y) };
    st.items.push(it);
    L.drops = st.items;
    return it;
  }

  /** A hashed item of `slot` ('melee' | 'ranged' | 'skill' | 'any'), not the one held in that slot when possible. */
  function rollItem(slot, salt) {
    const h = hash2i(seed | 0, salt | 0) >>> 0;
    let s = slot;
    // Lane ARSENAL: a chest or an elite gives a secondary (ranged or skill) four times in five.
    if (s === 'any') s = ANY_SLOTS[h % ANY_SLOTS.length];
    const held = s === 'melee' ? [L.melee] : s === 'ranged' ? [L.ranged] : [L.skill1, L.skill2];
    let pool = LOOT_POOL[s].filter((id) => hasItem(id) && !held.includes(id));
    if (pool.length === 0) pool = LOOT_POOL[s].filter((id) => hasItem(id));
    return weightedPick(pool, h >>> 4);
  }

  function take(i, skillSlot) {
    const it = L.drops[i];
    if (!it) return false;
    const info = ITEM_INFO[it.id];
    if (!info) return false;
    let old = '';
    if (info.slot === 'melee') { old = L.melee; L.melee = it.id; }
    else if (info.slot === 'ranged') { old = L.ranged; L.ranged = it.id; }
    else if (!L.skill1) L.skill1 = it.id;
    else if (!L.skill2) L.skill2 = it.id;
    else if (skillSlot === 1) { old = L.skill1; L.skill1 = it.id; }
    else { old = L.skill2; L.skill2 = it.id; }
    if (old) { it.id = old; } else L.drops.splice(i, 1);    // the old item lies where the new one was
    apply();
    L.taken++;
    if (vfx && player) vfx.burst(player.x, player.y - 14, 18, rampOf(info.ramp), 8);
    play('item_take', player ? player.x : 0, player ? player.y : 0, 1);
    L.focus = -1;
    return true;
  }

  function startOverdrive() {
    const p = player;
    if (!p || p.dead || L.ult < 1 || L.ultT > 0) return false;
    L.ult = 0; L.ultT = LOOT_TUNE.ultTime; L.ultUses++;
    const x = p.x, y = p.y - 13;
    combat.explosion(x, y, LOOT_TUNE.ultRadius, OVERDRIVE_DEF, TEAM.PLAYER, p.id);
    p.energy = p.maxEnergy; p.resetCooldowns(); p.protect(0.6);
    if (vfx) { vfx.burst(x, y, LOOT_TUNE.ultRadius, rampOf('neon_magenta'), 18); vfx.burst(x, y, 40, rampOf('flame'), 10); }
    if (deps.camera) deps.camera.shake(0.6);
    play('overdrive', x, y, 1);
    return true;
  }

  function charge(amount) { if (L.ultT <= 0) L.ult = Math.min(1, L.ult + amount * (has('overclock') ? LOOT_TUNE.chargeMul : 1)); }

  const lo = {
    state: L,
    has,
    /** Items of the current loadout as ids ('' = empty). */
    get slots() { return { melee: L.melee, ranged: L.ranged, skill1: L.skill1, skill2: L.skill2 }; },
    get overdrive() { return L.ultT > 0; },

    reset(runSeed) {
      seed = runSeed >>> 0;
      L.melee = STARTING_LOADOUT.melee; L.ranged = STARTING_LOADOUT.ranged; L.skill1 = STARTING_LOADOUT.skill1; L.skill2 = '';
      L.augments = []; L.ult = 0; L.ultT = 0; L.pending = 0; L.offers = 0; L.firstOffer = false; L.secondUsed = false; L.sinceQueued = 0; L.exitN = 0;
      L.focus = -1; L.focusSlot = ''; L.stock = []; L.scouts = 0; L.starter = '';
      L.taken = L.chains = L.booms = L.thorns = L.leeched = L.ultUses = 0;
      chainN = boomN = thornN = 0;
    },

    bind(p) {
      player = p;
      p.onUltimate = startOverdrive;
      p.onHurt = (amount, src, flags) => {
        if (!has('barbed_plating') || src <= 0 || (flags & (DMG_FLAG.PROJECTILE | DMG_FLAG.EXPLOSION | DMG_FLAG.BURN)) || thornN >= Q) return;
        thornId[thornN] = src; thornAmt[thornN] = amount * LOOT_TUNE.thorns; thornN++;
      };
      p.onSecondChance = () => {
        L.secondUsed = true;
        combat.explosion(p.x, p.y - 13, 72, SECOND_DEF, TEAM.PLAYER, p.id);
        if (vfx) vfx.burst(p.x, p.y - 13, 72, rampOf('danger_red'), 20);
        play('overdrive', p.x, p.y, 0.8);
      };
      apply();
    },

    setRoom(rm, v) {
      room = rm; vfx = v;
      const st = rm ? (rm.state || (rm.state = {})) : null;
      L.drops = st ? (st.items || (st.items = [])) : [];
      L.focus = -1;
      chainN = boomN = thornN = 0;
    },
    setVfx(v) { vfx = v; },

    /** Drop an item (id) or a hashed one of a slot ('melee' | 'ranged' | 'skill' | 'any') at (x, y). */
    drop(idOrSlot, x, y, salt) {
      const id = ITEM_INFO[idOrSlot] ? idOrSlot : rollItem(idOrSlot, salt === undefined ? (L.taken * 7919 + 1) : salt);
      return drop(id, x, y);
    },

    /** Carry `id` now (tests, the vendor). A skill goes to `slot` 1 or 2 (default: an empty slot, else 2). */
    give(id, slot) {
      const info = ITEM_INFO[id];
      if (!info || !hasItem(id)) return false;
      if (info.slot === 'melee') L.melee = id;
      else if (info.slot === 'ranged') L.ranged = id;
      else if (slot === 1 || (slot !== 2 && !L.skill1)) L.skill1 = id;
      else L.skill2 = id;
      apply();
      return true;
    },

    /** The first room of the run gets a weapon on the floor near the arrival point. Once per room. */
    seedStarter(rm, x, y) {
      const st = rm.state || (rm.state = {});
      if (st.seeded) return null;
      st.seeded = true;
      L.starter = hash2i(seed | 0, 3) & 1 ? 'melee' : 'ranged';
      const pool = EARLY[L.starter].filter(hasItem);
      return drop(pool[(hash2i(seed | 0, 0x51a7) >>> 3) % pool.length], x, y);
    },

    /**
     * Lane ITEMS2: a room of the first area (not the entrance) gets one more new type a few steps from where
     * the hero arrives, three times a run, each of a different category. Once per room (room state).
     */
    scout(rm, tiles, x, y, facing) {
      const st = rm.state || (rm.state = {});
      if (st.scouted || L.scouts >= 3 || !L.starter) return null;
      const kind = L.scouts === 0 ? 'gadget' : L.scouts === 1 ? (L.starter === 'melee' ? 'ranged' : 'melee') : 'power';
      const held = [L.melee, L.ranged, L.skill1, L.skill2];
      const pool = EARLY[kind].filter((id) => hasItem(id) && !held.includes(id));
      if (!pool.length) return null;
      for (const d of [56, 40, 72, 24, 88, -24, 0]) {
        const px = Math.round(x + facing * d);
        if (tiles.solidAt(px, y - 8) || tiles.solidAt(px, y - 20)) continue;
        for (let fy = Math.floor(y) - 2; fy < y + 80; fy++) {
          if (!(tiles.solidAt(px, fy) || tiles.onewayCell(Math.floor(px / 16), Math.floor(fy / 16)))) continue;
          const top = Math.floor(fy / 16) * 16;
          if (tiles.solidAt(px, top - 8) || (st.items && st.items.some((i) => Math.abs(i.x - px) < 24 && Math.abs(i.y - top) < 24))) break;
          st.scouted = true; L.scouts++;
          const it = drop(pool[(hash2i(seed | 0, 0x5c07 + L.scouts) >>> 2) % pool.length], px, top);
          if (it) it.scout = 1;
          return it;
        }
      }
      return null;
    },

    onHit(att, tgt, d, crit, killed) {
      if (!player || att !== player.id || tgt === player.id) return;
      const dealt = combat.lastDealt;
      if (has('leech_coil') && dealt > 0) { const h = Math.max(1, dealt * LOOT_TUNE.leech); player.heal(h); L.leeched += h; }
      if (has('arc_coupler') && !killed && chainN < Q) { chainSrc[chainN] = tgt; chainAmt[chainN] = dealt * LOOT_TUNE.chainFrac; chainN++; }
      if (d && d.weapon === 'shock_baton') { combat.center(tgt, c2); play('baton_zap', c2[0], c2[1], 0.7); }
    },

    onKill(id, kind, elite, x, y, killer) {
      if (!player || killer !== player.id) { if (elite) L.pending++; return; }
      charge(elite ? LOOT_TUNE.ultPerElite : LOOT_TUNE.ultPerKill);
      if (has('volatile_core') && boomN < Q) { boomX[boomN] = x; boomY[boomN] = y - 12; boomN++; }
      if (elite) { L.pending++; L.sinceQueued = 0; drop(rollItem('any', hash2i(id, L.offers + 31) | 0), x, y); }
    },

    onRoomClear(rm) {
      const t = rm ? rm.tag : '';
      if (!L.firstOffer && t === 'combat') { L.firstOffer = true; L.pending++; L.sinceQueued = 0; }
      else if (t === 'challenge') { L.pending++; L.sinceQueued = 0; }
    },

    /** A biome exit was taken: one offer before the safehouse. */
    onBiomeExit(n) { if (L.exitN === n) return; L.exitN = n; L.pending++; L.sinceQueued = LOOT_TUNE.offerDelay; },

    /** The cards of the next offer, once it is due; null otherwise. */
    offer() {
      if (L.pending <= 0 || L.sinceQueued < LOOT_TUNE.offerDelay) return null;
      return rollOffer(seed, L.offers, L.augments);
    },
    /** Take augment `id` from the open offer. */
    pick(id) {
      if (!AUGMENTS[id] || has(id) || L.pending <= 0) return false;
      L.augments.push(id); L.pending--; L.offers++; L.sinceQueued = 0;
      apply();
      if (player && vfx) vfx.burst(player.x, player.y - 14, 30, rampOf('neon_cyan'), 12);
      play('augment_pick', player ? player.x : 0, player ? player.y : 0, 1);
      return true;
    },
    /** Skip an offer (no card left to show). */
    skipOffer() { if (L.pending > 0) { L.pending--; L.offers++; } },

    /** The safehouse vendor: three items for Bits, the same for the same run and biome. */
    restock(biomesEntered) {
      L.stock = [];
      const slots = ['melee', 'ranged', 'skill'];
      for (let k = 0; k < 3; k++) {
        const id = rollItem(slots[k], 0x7e1d + biomesEntered * 13 + k);
        L.stock.push({ id, price: LOOT_TUNE.price[slots[k]], sold: false });
      }
      return L.stock;
    },
    /** Buy stock[k] with the run's Bits: it is equipped at once. Returns '' or why not. */
    buy(k, run) {
      const s = L.stock[k];
      if (!s || s.sold) return 'SOLD';
      if (!run || run.gold < s.price) return 'NOT ENOUGH BITS';
      run.gold -= s.price; s.sold = true;
      const info = ITEM_INFO[s.id];
      if (info.slot === 'melee') L.melee = s.id;
      else if (info.slot === 'ranged') L.ranged = s.id;
      else if (!L.skill2) L.skill2 = s.id;
      else L.skill2 = s.id;
      apply();
      play('item_take', 0, 0, 1);
      return '';
    },

    update(dt, p, pressE, pressQ) {
      if (!p) return false;
      if (L.pending > 0) L.sinceQueued++;
      // ---- OVERDRIVE
      let dmg = 1;
      if (L.ultT > 0) {
        L.ultT -= dt;
        dmg *= LOOT_TUNE.ultDamageMul;
        p.speedMul = (L.baseSpeed || 1) * LOOT_TUNE.ultSpeed; p.attackSpeed = LOOT_TUNE.ultAttackSpeed; p.freeSkills = true;
        if (onLight) onLight(p.x, p.y - 16, 72, 1.0, 0.25, 0.82, 1.4, 1);
        if (vfx && ((L.ultT * 60) | 0) % 4 === 0) vfx.glitchTrail(p.id, p.x - 9, p.y - 26, 18, 24);
        if (L.ultT <= 0) { L.ultT = 0; p.speedMul = L.baseSpeed || 1; p.attackSpeed = 1; p.freeSkills = false; }
      }
      if (has('rage_driver') && p.hp < p.maxHp * 0.5) dmg *= LOOT_TUNE.rageMul;
      combat.bonusMul[p.id] = dmg;
      combat.critChance[p.id] = has('targeting_chip') ? LOOT_TUNE.critChance : 0;
      combat.staggerMul[p.id] = has('executioner') ? LOOT_TUNE.execMul : 1;
      // ---- queued effects
      for (let k = 0; k < chainN; k++) {
        const src = chainSrc[k];
        combat.center(src, c2);
        const sx = c2[0], sy = c2[1];
        let n = 0;
        for (let pass = 0; pass < LOOT_TUNE.chainMax; pass++) {
          let best = -1, bd = LOOT_TUNE.chainRange * LOOT_TUNE.chainRange;
          for (let i = 0; i < combat.count; i++) {
            const t = combat.list[i];
            if (t === src || !combat.alive[t] || combat.team[t] !== TEAM.ENEMY) continue;
            let seen = false;
            for (let j = 0; j < n; j++) if (hitScratch[j] === t) seen = true;
            if (seen) continue;
            combat.center(t, c2);
            const dx = c2[0] - sx, dy = c2[1] - sy, d = dx * dx + dy * dy;
            if (d < bd) { bd = d; best = t; }
          }
          if (best < 0) break;
          hitScratch[n++] = best;
          combat.center(best, c2);
          if (vfx) vfx.beam(sx, sy, c2[0], c2[1], rampOf('neon_cyan'), 2, 4);
          combat.damage(best, chainAmt[k], c2[0] >= sx ? 1 : -1, 0, 0, DMG_FLAG.NO_KNOCKBACK, p.id);
          L.chains++;
        }
        if (n > 0) play('chain_zap', sx, sy, 0.6);
      }
      chainN = 0;
      for (let k = 0; k < boomN && k < Q; k++) {
        combat.explosion(boomX[k], boomY[k], LOOT_TUNE.boomRadius, BOOM_DEF, TEAM.PLAYER, p.id);
        if (vfx) vfx.explosion(boomX[k], boomY[k], LOOT_TUNE.boomRadius * 0.6);
        play('explosion', boomX[k], boomY[k], 0.6);
        L.booms++;
      }
      boomN = 0;
      for (let k = 0; k < thornN; k++) {
        const t = thornId[k];
        if (!combat.alive[t]) continue;
        combat.center(t, c2);
        combat.damage(t, thornAmt[k], c2[0] >= p.x ? 1 : -1, 120, 40, 0, p.id);
        combat.setStagger(t, LOOT_TUNE.thornStun);
        if (vfx) vfx.hitSpark(c2[0], c2[1], c2[0] >= p.x ? 1 : -1, -0.3, 2);
        L.thorns++;
      }
      thornN = 0;
      // ---- the floor item in reach
      L.focus = -1; L.focusSlot = '';
      if (p.dead) return false;
      let bd = LOOT_TUNE.reach + 1;
      for (let i = 0; i < L.drops.length; i++) {
        const it = L.drops[i], dx = Math.abs(it.x - p.x), dy = Math.abs(it.y - p.y);
        if (dx < bd && dy <= 20) { bd = dx; L.focus = i; }
      }
      if (L.focus < 0) return false;
      const info = ITEM_INFO[L.drops[L.focus].id];
      if (info && info.slot === 'skill' && L.skill1 && L.skill2) L.focusSlot = 'both';
      if (onLight && info) onLight(L.drops[L.focus].x, L.drops[L.focus].y - 10, 36, 1, 1, 1, 0.6, 1);
      if (pressQ && L.focusSlot === 'both') return take(L.focus, 1);
      if (pressE) return take(L.focus, 2);
      return false;
    },

    /** What the compare card shows for the item in reach, or null. Allocates: call on a change only. */
    /** True when a floor item is within reach of the hero (the same box update() focuses with). */
    reach(p) { for (let i = 0; i < L.drops.length; i++) { const it = L.drops[i]; if (Math.abs(it.x - p.x) <= LOOT_TUNE.reach && Math.abs(it.y - p.y) <= 20) return true; } return false; },
    focusInfo() {
      if (L.focus < 0) return null;
      const it = L.drops[L.focus], info = ITEM_INFO[it.id];
      const cur = info.slot === 'melee' ? [L.melee] : info.slot === 'ranged' ? [L.ranged] : L.focusSlot === 'both' ? [L.skill1, L.skill2] : [L.skill1 ? L.skill2 : L.skill1].filter(Boolean);
      return { id: it.id, x: it.x, y: it.y, slot: info.slot, current: cur, both: L.focusSlot === 'both' };
    },

    serialize() {
      return { melee: L.melee, ranged: L.ranged, skill1: L.skill1, skill2: L.skill2, augments: L.augments.slice(), ult: Math.round(L.ult * 1000) / 1000,
        pending: L.pending, offers: L.offers, first: L.firstOffer, second: L.secondUsed, exit: L.exitN, scouts: L.scouts, starter: L.starter };
    },

    /** A saved record (serialize()); items or augments this build does not know are dropped. */
    restore(o, p) {
      if (!o || typeof o !== 'object') return false;
      const ok = (id, slot) => typeof id === 'string' && ITEM_INFO[id] && ITEM_INFO[id].slot === slot && hasItem(id);
      if (ok(o.melee, 'melee')) L.melee = o.melee;
      if (ok(o.ranged, 'ranged')) L.ranged = o.ranged;
      L.skill1 = ok(o.skill1, 'skill') ? o.skill1 : '';
      L.skill2 = ok(o.skill2, 'skill') ? o.skill2 : '';
      L.augments = Array.isArray(o.augments) ? o.augments.filter((id, i, a) => AUGMENTS[id] && a.indexOf(id) === i) : [];
      L.ult = typeof o.ult === 'number' && o.ult > 0 ? Math.min(1, o.ult) : 0; L.ultT = 0;
      L.pending = o.pending > 0 ? o.pending | 0 : 0; L.offers = o.offers > 0 ? o.offers | 0 : 0;
      L.firstOffer = !!o.first; L.secondUsed = !!o.second; L.exitN = o.exit | 0; L.sinceQueued = LOOT_TUNE.offerDelay;
      L.scouts = o.scouts > 0 ? o.scouts | 0 : 0; L.starter = o.starter === 'melee' || o.starter === 'ranged' ? o.starter : '';
      if (p) lo.bind(p); else apply();
      return true;
    },
  };
  return lo;
}
