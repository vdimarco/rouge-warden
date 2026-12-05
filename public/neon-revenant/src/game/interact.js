// game/interact.js: things the player uses with E, and breakable props. Lane L, then R5-meta.
//
//   portal    walk into the oval (no button): run.usePortal(index) (iris wipe, room swap). An exit
//             behind a rune the player lacks stays shut and prompts "NEEDS <RUNE>"; an open exit
//             prompts where it leads.
//   runeAltar usable once the room holds no enemy (the elite guard): interact.onRune(bit)
//   terminal  press E: one line of lore in interact.message for MESSAGE_TICKS ticks
//   chest     press E once: Bits, Neural Cells and one of stat chip / medkit / energy
//   box       a breakable crate (room.crates): a PROP with a combat hurtbox; one hit spills Bits
//   crate     (G5) the red barrel, 'barrel' in room.crates: a PROP with 1 HP. When it is hit it
//             flashes for COMBAT.crateFuseTicks, then blasts COMBAT.crateBlastTiles tiles and hurts
//             both teams. Barrels chain.
//
// The store is a small set of parallel arrays (slot = interactable id). Positions are the
// bottom centre in world px. Opened chests, read terminals, taken runes and broken props are
// written to room.state.used so they stay that way when the player comes back (G3) and in saves.
//
// Template coordinates: a portal, loot or interact entry is { x, y } in TILES ('P', 'c', 'T'
// anchors of the grid, bottom centre of that cell) unless it carries px and py in world pixels.
// Pass deps.units = 'px' when the level generator already stores x, y in pixels.

import { TILE as TILE_PX, COMBAT, FX } from '../config.js';
import { INTERACT_KINDS, ENTITY, TEAM, EVENT, PICKUP, PORTAL_ROLE, PORTAL_ROLE_NAMES, PORTAL_ROLE_RAMP, DMG_FLAG, RUNE, hash2i } from '../contracts.js';
import { BIOMES } from '../world/biomes.js';
import { TARGET_FLAG } from './combat.js';
import { WFLAG, ensureRoomState } from './world.js';

/** Kind indices: contracts.INTERACT_KINDS order, then the props this lane adds. */
export const IKIND = Object.freeze({
  DOOR: 0, CHEST: 1, CURSED_CHEST: 2, SHOP: 3, COLLECTOR: 4, TELEPORTER: 5, RUNE_ALTAR: 6, ELEVATOR: 7, TERMINAL: 8, PORTAL: 9,
  CRATE: 10, BOX: 11,
});
export const ISTATE = Object.freeze({ IDLE: 0, USED: 1, FUSE: 2, GONE: 3 });

export const INTERACT_TUNE = Object.freeze({
  capacity: 96,
  messageTicks: 240,
  portalReachX: 14, portalReachUp: 40, portalReachDown: 6,
  doorWalkX: 10,                    // walking this close to an open door's centre goes through it
  doorArmTicks: 12,                 // ticks away from a door before it takes you (so arriving never bounces back)
  useReachX: 18, useReachY: 22,
  crateDamage: 40,
  crateW: 16, crateH: 16,
  boxBits: 4, boxBitsSpread: 5, boxCellChance: 0.12, boxFoodChance: 0.05, boxFood: 10,   // wave 1A: were 0.08 and 12
  chestBits: 30, chestCells: 2,
});

export const RUNE_NAMES = Object.freeze({
  [RUNE.MAG_GRIPS]: 'MAG GRIPS', [RUNE.PHASE_DASH]: 'PHASE DASH', [RUNE.GRAPPLE_LINE]: 'GRAPPLE LINE', [RUNE.CORE_OVERLOAD]: 'CORE OVERLOAD',
});
/** The line shown when a rune is taken. */
export const RUNE_LINES = Object.freeze({
  [RUNE.MAG_GRIPS]: 'MAG GRIPS: PUSH INTO A WALL TO CLING, JUMP TO KICK OFF.',
  [RUNE.PHASE_DASH]: 'PHASE DASH: HIDDEN WAYS NOW OPEN TO YOU.',
  [RUNE.GRAPPLE_LINE]: 'GRAPPLE LINE ACQUIRED.',
  [RUNE.CORE_OVERLOAD]: 'CORE OVERLOAD ACQUIRED.',
});
const NEEDS = Object.freeze(Object.fromEntries(Object.entries(RUNE_NAMES).map(([k, v]) => [k, 'NEEDS ' + v])));
const BIOME_TITLES = Object.freeze(Object.fromEntries(Object.keys(BIOMES).map((id) => [id, String(BIOMES[id].title || id).toUpperCase()])));

/** Terminal lines (one per terminal, picked by hash). Upper case: the fonts have no lower case. */
export const LORE = Object.freeze([
  'SHIFT 4 REPORT: THE DEAD CLOCK IN ON TIME.',
  'LATTICE NOTICE: YOUR CELLS ARE ON LOAN.',
  'CHASSIS 0931 RETURNED. CORE NOT FOUND.',
  'FOREMAN LOG: QUOTA UP 12%. STAFFING: NONE LIVING.',
  'SCAFFOLD ROW IS SAFE. THIS MESSAGE IS 9 YEARS OLD.',
  'DO NOT FEED THE WIRE RATS. THEY REMEMBER.',
  'RAIN INDEX 100%. FORECAST: RAIN.',
  'MAG GRIPS RECALLED. SEE UNDERCROFT STORES.',
  'A FLAME WAS SEEN WALKING. REPORT IT. DO NOT FOLLOW.',
  'NEURAL CELLS BANK AT THE EXIT. NOT BEFORE.',
  'TURRET 7 HAS NOT SLEPT. NEITHER SHOULD YOU.',
  'THE BAZAAR SELLS YOUR OLD ARMS BACK TO YOU.',
  'ACCESS DENIED. ACCESS DENIED. ACCESS GRANTED?',
  'IF YOU CAN READ THIS, YOU ARE OVERDUE.',
  'PHASE DASH TEST 14: SUBJECT PASSED THE GRATE. MOSTLY.',
  'FOUNDRY DECK: 0 DAYS SINCE LAST INCIDENT.',
]);

const PROMPTS = ['OPEN', 'OPEN', 'OPEN', 'SHOP', 'BANK', 'TRAVEL', 'TAKE', 'RIDE', 'ACCESS', 'ENTER', '', ''];
const NOUNS = ['door', 'chest', 'chest', 'vendor', 'cells', 'teleporter', 'rune', 'elevator', 'terminal', 'portal', '', ''];
const LOOT_KIND = { bits: PICKUP.BITS, gold: PICKUP.BITS, cell: PICKUP.CELL, cells: PICKUP.CELL, medkit: PICKUP.MEDKIT, flask: PICKUP.MEDKIT,
  food: PICKUP.FOOD, chip: PICKUP.CHIP, scroll: PICKUP.CHIP, energy: PICKUP.ENERGY, rune: PICKUP.RUNE, weapon: PICKUP.WEAPON, skill: PICKUP.SKILL };
const CRATE_NAMES = { crate: IKIND.CRATE, explosive: IKIND.CRATE, explosiveCrate: IKIND.CRATE, barrel: IKIND.CRATE, box: IKIND.BOX };

const pos2 = new Float32Array(2);

/**
 * World px of a template anchor (bottom centre). out[0] = x, out[1] = y.
 * @param {{x:number, y:number, px?:number, py?:number}} a
 * @param {'tile'|'px'} units
 */
export function anchorPos(a, units, out) {
  if (typeof a.px === 'number' && typeof a.py === 'number') { out[0] = a.px; out[1] = a.py; }
  else if (units === 'px') { out[0] = a.x; out[1] = a.y; }
  else { out[0] = (a.x + 0.5) * TILE_PX; out[1] = (a.y + 1) * TILE_PX; }
}

/** PORTAL_ROLE number from a role given as a name or a number. */
export function portalRole(role) {
  if (typeof role === 'number') return role;
  const i = PORTAL_ROLE_NAMES.indexOf(role);
  return i < 0 ? PORTAL_ROLE.FORWARD : i;
}

/**
 * @param {object} world   game/world.js world; this sets world.interact
 * @param {{bus?: {emit: Function}, pickups?: object, units?: 'tile'|'px', stream?: {u32: () => number}, seed?: number,
 *          damage?: (targetId:number, amount:number, dirX:number, knockX:number, knockY:number, flags:number) => void,
 *          combat?: object}} [deps]
 *        damage: combat.damage. Without it a blast lowers world.hp and kills non-player entities at 0.
 *        combat: game/combat.js. With it boxes and barrels get hurtboxes, so the saber and blaster break them.
 */
export function createInteract(world, deps) {
  const d = deps || {};
  const bus = d.bus || (world && world.bus) || null;
  const units = d.units === 'px' ? 'px' : 'tile';
  const T = INTERACT_TUNE;
  const cap = T.capacity;
  const kind = new Uint8Array(cap);
  const state = new Uint8Array(cap);
  const x = new Float32Array(cap);
  const y = new Float32Array(cap);
  const timer = new Int16Array(cap);
  const away = new Uint8Array(cap);                // doors: ticks the player has been clear of this one
  const slot = new Int16Array(cap).fill(-1);       // index into room.state.used, or -1
  const entity = new Int32Array(cap).fill(-1);     // world entity (crates), or -1
  const data = new Array(cap).fill(null);
  const rs = new Uint32Array(1);
  rs[0] = ((d.seed === undefined ? 0x7c3a91e5 : d.seed) >>> 0) || 1;
  function rnd() {
    if (d.stream) return (d.stream.u32() >>> 8) * (1 / 16777216);
    rs[0] ^= rs[0] << 13; rs[0] ^= rs[0] >>> 17; rs[0] ^= rs[0] << 5;
    return (rs[0] >>> 8) * (1 / 16777216);
  }

  // Blast scratch: set before world.forEachInRadius(…, blastOne) so the callback needs no closure.
  let blastX = 0, blastSelf = -1;
  function blastOne(id) {
    if (id === blastSelf) return;
    if (world.flags[id] & WFLAG.EXPLOSIVE) { world.hp[id] = 0; return; }   // chain: its own fuse starts next tick
    if (world.flags[id] & WFLAG.INVULNERABLE) return;
    const dirX = world.x[id] >= blastX ? 1 : -1;
    if (d.damage) d.damage(id, T.crateDamage, dirX, 200, -160, DMG_FLAG.EXPLOSION | DMG_FLAG.UNBLOCKABLE);
    else {
      world.hp[id] -= T.crateDamage;
      if (world.hp[id] <= 0 && world.kind[id] !== ENTITY.PLAYER) world.kill(id, -1);
    }
  }

  // A box takes any hit: it reports 1 damage (so a hit on it wins back next to no rally health) and dies.
  const boxHandler = { hp: 1, takeDamage() { boxHandler.hp = 0; return 1; } };
  const barrelHandler = { hp: 1, takeDamage() { barrelHandler.hp = 0; return 1; } };

  /** World entity (and combat hurtbox) of a box or barrel at bottom centre (px, py). */
  function propEntity(i, px, py, explosive) {
    let e = world.spawn(ENTITY.PROP, TEAM.NEUTRAL, px, py, T.crateW, T.crateH, 1);
    // World id 0 means "no entity" to combat and the AI: leave a dummy on it and take another.
    if (e === 0) { world.data[0] = -1; e = world.spawn(ENTITY.PROP, TEAM.NEUTRAL, px, py, T.crateW, T.crateH, 1); }
    if (e < 0) return -1;
    world.flags[e] = (explosive ? WFLAG.EXPLOSIVE : 0) | WFLAG.NO_DROP;
    world.data[e] = i;
    if (d.combat) {
      d.combat.register(e, TEAM.NEUTRAL, -1, 1, ENTITY.PROP, TARGET_FLAG.NO_KNOCKBACK);
      d.combat.setRect(e, px - T.crateW * 0.5, py - T.crateH, T.crateW, T.crateH);
      d.combat.setHandler(e, explosive ? barrelHandler : boxHandler);
      boxHandler.hp = 1; barrelHandler.hp = 1;
    }
    return e;
  }

  /** Drop the hurtbox of slot i, unless its id has since gone to someone else. */
  function dropHurtbox(i) {
    const e = entity[i];
    if (e < 0 || !d.combat) return;
    if (!world.alive[e] || (world.kind[e] === ENTITY.PROP && world.data[e] === i)) d.combat.unregister(e);
  }

  /** False once slot i's entity was hit, killed or reused. */
  function propWhole(i) {
    const e = entity[i];
    if (e < 0 || world.alive[e] !== 1 || world.kind[e] !== ENTITY.PROP || world.data[e] !== i) return false;
    if (world.hp[e] <= 0) return false;
    return !d.combat || d.combat.alive[e] === 1;
  }

  function breakBox(i) {
    const cx = x[i], cy = y[i] - T.crateH * 0.5;
    dropHurtbox(i);
    const e = entity[i];
    if (e >= 0 && world.alive[e] && world.kind[e] === ENTITY.PROP && world.data[e] === i) world.destroy(e);
    entity[i] = -1;
    state[i] = ISTATE.GONE;
    if (slot[i] >= 0 && world.roomState) world.roomState.used[slot[i]] = 1;
    interact.dirty = true;
    interact.broken++;
    if (d.pickups) {
      d.pickups.burst(PICKUP.BITS, cx, cy, T.boxBits + Math.floor(rnd() * T.boxBitsSpread), 3);
      const r = rnd();
      if (r < T.boxCellChance) d.pickups.spawn(PICKUP.CELL, cx, cy, 1);
      else if (r < T.boxCellChance + T.boxFoodChance) d.pickups.spawn(PICKUP.FOOD, cx, cy, T.boxFood);
    }
    if (bus) {
      bus.emit(EVENT.TILE_BREAK, Math.floor(cx / TILE_PX), Math.floor(cy / TILE_PX), 8, 0);
      bus.emit(EVENT.SHAKE, 120, 0, 0, 0);
    }
  }

  function takeRune(i) {
    const bit = data[i] ? data[i].rune | 0 : 0;
    if (!bit) return false;
    if (interact.onRune) interact.onRune(bit);
    else if (d.pickups) d.pickups.spawn(PICKUP.RUNE, x[i], y[i] - 10, bit, 0, -120);
    else return false;
    markUsed(i);
    interact.message = RUNE_LINES[bit] || '';
    interact.messageTicks = T.messageTicks * 2;
    return true;
  }

  function markUsed(i) {
    state[i] = ISTATE.USED;
    if (slot[i] >= 0 && world.roomState) world.roomState.used[slot[i]] = 1;
    interact.dirty = true;
  }

  function explode(i) {
    const cx = x[i], cy = y[i] - T.crateH * 0.5;
    const r = COMBAT.crateBlastTiles * TILE_PX;
    blastX = cx; blastSelf = entity[i];
    if (entity[i] >= 0) { dropHurtbox(i); world.destroy(entity[i]); entity[i] = -1; }
    state[i] = ISTATE.GONE;
    if (slot[i] >= 0 && world.roomState) world.roomState.used[slot[i]] = 1;
    interact.dirty = true;
    interact.explosions++;
    world.forEachInRadius(cx, cy, r, blastOne);
    if (d.pickups) d.pickups.burst(PICKUP.BITS, cx, cy, 4, 2);
    if (bus) {
      bus.emit(EVENT.EXPLOSION, cx, cy, r, TEAM.NEUTRAL);
      bus.emit(EVENT.SHAKE, 450, 0, 0, 0);
    }
  }

  function openChest(i) {
    const cx = x[i], cy = y[i] - 10;
    markUsed(i);
    if (interact.onChestOpen) interact.onChestOpen(cx, y[i], slot[i], kind[i] === IKIND.CURSED_CHEST);   // lane LOOT: a weapon or skill too
    const p = d.pickups;
    if (!p) return;
    const dat = data[i];
    p.burst(PICKUP.BITS, cx, cy, T.chestBits + Math.floor(rnd() * 16), 6);
    p.burst(PICKUP.CELL, cx, cy, T.chestCells + Math.floor(rnd() * 2), 2);
    let k = dat && typeof dat.loot === 'string' ? LOOT_KIND[dat.loot] : undefined;
    if (kind[i] === IKIND.CURSED_CHEST) k = PICKUP.CHIP;
    if (k === undefined) { const r = rnd(); k = r < 0.4 ? PICKUP.CHIP : (r < 0.7 ? PICKUP.MEDKIT : PICKUP.ENERGY); }
    let amount = 1;
    if (k === PICKUP.CHIP) amount = dat && typeof dat.colour === 'number' ? dat.colour : Math.floor(rnd() * 3);
    else if (k === PICKUP.ENERGY) amount = 2;
    else if (dat && typeof dat.amount === 'number') amount = dat.amount;
    p.spawn(k, cx, cy, amount, 0, -170);
  }

  const interact = {
    capacity: cap,
    kind, state, x, y, timer, slot, entity, data,
    count: 0,
    /** Slot the player can use right now, or -1. prompt is the HUD word for it ('' when none). */
    focus: -1,
    prompt: '',
    /** Noun for the HUD tag: hud.prompt('E', interact.prompt, interact.promptNoun). */
    promptNoun: '',
    /** True when focus is a portal that is locked (prompt reads LOCKED). */
    focusLocked: false,
    itemHere: false, yielded: false,
    /** Terminal line on screen while messageTicks > 0. */
    message: '',
    messageTicks: 0,
    /** Set when a chest opened or a crate blew: the drawn props changed. The integrator clears it. */
    dirty: false,
    explosions: 0,
    /** Boxes broken since creation. */
    broken: 0,
    /** Set by game/run.js: (portalIndex) => boolean, and (portalIndex) => locked. */
    onPortal: null,
    /** Set by game/run.js: (bit) => void (take a rune), (bit) => boolean (held), () => void (something was used up). */
    onRune: null,
    hasRune: null,
    onUsed: null,
    portalLocked: null,
    /** Lane LOOT: (x, y, slot, cursed) => void when a chest opens (feet x, y of the chest). */
    onChestOpen: null,
    /** Lane STORY: (x, y) => string, the line a terminal shows ('' = its own); storyLine is true while that line is the story's. */
    onTerminal: null,
    storyLine: false,

    /**
     * @param {string} kindName  one of contracts.INTERACT_KINDS, 'box', or 'crate' / 'barrel' (explosive)
     * @param {number} px        bottom centre, world px
     * @param {object|null} dat  portal: { index, role }; terminal: { text }; chest: { loot, colour, amount }
     * @returns {number} slot id, or -1 when full or the kind is unknown
     */
    register(kindName, px, py, dat) {
      if (interact.count < cap) away[interact.count] = 0;
      let k = INTERACT_KINDS.indexOf(kindName);
      if (k < 0) { if (CRATE_NAMES[kindName]) k = CRATE_NAMES[kindName]; else return -1; }
      if (interact.count >= cap) return -1;
      const i = interact.count++;
      kind[i] = k; state[i] = ISTATE.IDLE; x[i] = px; y[i] = py; timer[i] = 0; slot[i] = -1; entity[i] = -1;
      data[i] = dat || null;
      if ((k === IKIND.CRATE || k === IKIND.BOX) && world) entity[i] = propEntity(i, px, py, k === IKIND.CRATE);
      return i;
    },

    /** Drop everything (room swap). Prop entities are freed by world.clearRoom(); their hurtboxes here. */
    clear() {
      for (let i = 0; i < interact.count; i++) { dropHurtbox(i); data[i] = null; entity[i] = -1; }
      interact.count = 0; interact.focus = -1; interact.prompt = ''; interact.promptNoun = ''; interact.focusLocked = false;
      interact.message = ''; interact.messageTicks = 0;            // a line belongs to the room it was read in
      interact.dirty = true;
    },

    /**
     * Build the interactables of a room: its portals, room.interact entries, room.loot and room.crates.
     * Loot that is not a chest becomes pickups the first time only. Call after world.setRoom(room)
     * and world.clearRoom().
     */
    loadRoom(room) {
      interact.clear();
      const st = ensureRoomState(room);
      const portals = room.portals || [];
      for (let p = 0; p < portals.length; p++) {
        anchorPos(portals[p], units, pos2);
        const pt = portals[p];
        interact.register('portal', pos2[0], pos2[1], { index: p, role: portalRole(pt.role), rune: pt.rune | 0, locked: !!pt.locked, to: pt.to || '', side: pt.side === 'L' ? -1 : pt.side === 'R' ? 1 : 0 });
      }
      const list = room.interact || [];
      for (let j = 0; j < list.length; j++) {
        const it = list[j];
        const isCrate = CRATE_NAMES[it.kind] !== undefined;
        if (isCrate && st.used[j]) continue;
        anchorPos(it, units, pos2);
        let dat = it.data || null;
        if (it.kind === 'terminal' && !(dat && typeof dat.text === 'string')) {
          dat = { text: LORE[hash2i(j * 7 + (room.id | 0) * 131, room.w | 0) % LORE.length] };
        }
        const i = interact.register(it.kind, pos2[0], pos2[1], dat);
        if (i < 0) continue;
        slot[i] = j;
        if (st.used[j]) state[i] = ISTATE.USED;
      }
      const loot = room.loot || [];
      for (let k = 0; k < loot.length; k++) {
        const l = loot[k];
        anchorPos(l, units, pos2);
        const pk = LOOT_KIND[l.kind];
        if (pk === undefined) {
          const i = interact.register(l.kind === 'cursedChest' ? 'cursedChest' : 'chest', pos2[0], pos2[1], l.data || null);
          if (i < 0) continue;
          slot[i] = list.length + k;
          if (st.used[slot[i]]) state[i] = ISTATE.USED;
        } else if (!st.looted[k]) {
          st.looted[k] = 1;
          const amount = typeof l.amount === 'number' ? l.amount : (pk === PICKUP.BITS ? 15 : 1);
          if (d.pickups) d.pickups.spawn(pk, pos2[0], pos2[1] - 6, amount, 0, 0);
        }
      }
      const crates = room.crates || [];
      for (let c = 0; c < crates.length; c++) {
        const at = list.length + loot.length + c;
        if (st.used[at]) continue;
        anchorPos(crates[c], units, pos2);
        const i = interact.register(crates[c].kind, pos2[0], pos2[1], null);
        if (i >= 0) slot[i] = at;
      }
      interact.dirty = true;
    },

    /** Start a crate's fuse by its world entity id (combat can call this instead of zeroing hp). */
    hitEntity(entityId) {
      if (entityId >= 0 && world.alive[entityId] && (world.flags[entityId] & WFLAG.EXPLOSIVE)) world.hp[entityId] = 0;
    },

    /** Use a slot now. @returns {boolean} true when something happened */
    use(i) {
      if (i < 0 || i >= interact.count) return false;
      const k = kind[i];
      if (k === IKIND.PORTAL) {
        const idx = data[i] ? data[i].index : -1;
        if (!interact.onPortal || !interact.onPortal(idx)) return false;
      } else if (k === IKIND.TERMINAL) {
        // Lane STORY: the story picks the line (bible 11.5 terminals) and shows it as a bubble; the room's own
        // line is the fallback when there is no story or it has nothing for this biome.
        const told = interact.onTerminal ? interact.onTerminal(x[i], y[i]) : '';
        interact.storyLine = !!told;
        interact.message = told || (data[i] && data[i].text) || LORE[0];
        interact.messageTicks = T.messageTicks;
        if (state[i] === ISTATE.IDLE) markUsed(i);
      } else if (k === IKIND.CHEST || k === IKIND.CURSED_CHEST) {
        if (state[i] !== ISTATE.IDLE) return false;
        openChest(i);
      } else if (k === IKIND.RUNE_ALTAR) {
        if (state[i] !== ISTATE.IDLE || world.hostileCount() > 0 || !takeRune(i)) return false;
      } else return false;
      if (bus) bus.emit(EVENT.INTERACT, i, k, x[i], y[i]);
      if (k !== IKIND.PORTAL && interact.onUsed) interact.onUsed();
      return true;
    },

    /**
     * One tick. (px, py) is the player's bottom centre. `pressed` is input.pressed(ACTION.INTERACT).
     * Sets focus and prompt; uses the focused thing when pressed.
     * `walk` (FIX7): the direction the player is steering on purpose, -1 left, 1 right, 0 none (also 0 while
     * rolling, blinking or knocked back). An open door takes the hero only when that is toward its wall.
     * Left out (undefined) by callers that do not track intent, such as the lane L tests: any approach counts.
     * @returns {boolean} true when the press was used (G17: the player lane must then not fire skill 2)
     */
    update(px, py, pressed, walk) {
      if (interact.messageTicks > 0 && --interact.messageTicks === 0) interact.message = '';
      let best = -1, bestD = 1e9;
      for (let i = 0; i < interact.count; i++) {
        const k = kind[i], s = state[i];
        if (k === IKIND.BOX) { if (s === ISTATE.IDLE && !propWhole(i)) breakBox(i); continue; }
        if (k === IKIND.CRATE) {
          if (s === ISTATE.IDLE) {
            if (!propWhole(i)) {
              const e = entity[i];
              if (e >= 0 && world.alive[e] && world.kind[e] === ENTITY.PROP && world.data[e] === i) world.flags[e] |= WFLAG.INVULNERABLE;
              else entity[i] = -1;
              state[i] = ISTATE.FUSE; timer[i] = COMBAT.crateFuseTicks;
            }
          } else if (s === ISTATE.FUSE && --timer[i] <= 0) explode(i);
          continue;
        }
        if (s === ISTATE.GONE) continue;
        if ((k === IKIND.CHEST || k === IKIND.CURSED_CHEST || k === IKIND.RUNE_ALTAR) && s !== ISTATE.IDLE) continue;
        const dx = px - x[i];
        const adx = dx < 0 ? -dx : dx;
        if (k === IKIND.PORTAL) {
          if (adx > T.portalReachX || py < y[i] - T.portalReachUp || py > y[i] + T.portalReachDown) { if (away[i] < T.doorArmTicks) away[i]++; continue; }
        } else {
          const dy = py - y[i];
          if (adx > T.useReachX || dy > T.useReachY || dy < -T.useReachY) continue;
        }
        if (adx < bestD) { bestD = adx; best = i; }
      }
      interact.focus = best; interact.yielded = false;
      if (best < 0) { interact.prompt = ''; interact.promptNoun = ''; interact.focusLocked = false; return false; }
      const bk = kind[best], bd = data[best];
      let verb = PROMPTS[bk], noun = NOUNS[bk], locked = false;
      if (bk === IKIND.PORTAL && bd !== null) {
        const lacks = bd.rune !== 0 && (interact.hasRune ? !interact.hasRune(bd.rune) : bd.locked);
        if (bd.to && BIOME_TITLES[bd.to]) noun = BIOME_TITLES[bd.to];
        if (lacks) { locked = true; verb = NEEDS[bd.rune] || 'LOCKED'; noun = ''; }
        else if (interact.portalLocked !== null && interact.portalLocked(bd.index)) { locked = true; verb = 'LOCKED'; }
      } else if (bk === IKIND.RUNE_ALTAR && bd !== null) {
        if (world.hostileCount() > 0) { locked = true; verb = 'GUARDED:'; noun = 'KILL THE ELITE'; }
        else noun = RUNE_NAMES[bd.rune] || 'rune';
      }
      interact.focusLocked = locked;
      interact.prompt = verb; interact.promptNoun = noun;
      // Doors need no button: an open one takes the player who walks into it.
      // A door in a side wall is entered by steering toward that wall (the hero may stand past its centre).
      const side = bk === IKIND.PORTAL && bd ? bd.side | 0 : 0;
      const meant = walk === undefined || (walk !== 0 && (side !== 0 ? walk === side : (x[best] - px) * walk >= 0));
      if (bk === IKIND.PORTAL && !locked && !pressed && meant && away[best] >= T.doorArmTicks && bestD <= T.doorWalkX) {
        if (interact.use(best)) away[best] = 0;
        return false;
      }
      // Lane ITEMS2 (round 10): a floor item in reach takes E from a door (the card says SWAP; doors are walked into).
      interact.yielded = bk === IKIND.PORTAL && interact.itemHere;
      if (interact.yielded) { interact.prompt = ''; interact.promptNoun = ''; return false; }
      if (!pressed || locked) return false;
      return interact.use(best);
    },

    /** 0..1 flash amount of a crate in its fuse (for the drawer), 0 otherwise. */
    fuseFlash(i) {
      return state[i] === ISTATE.FUSE ? ((timer[i] & 1) ? 1 : 0.4) : 0;
    },

    /**
     * Decor items (render/decor.js DecorItem, type by name) for what this module owns and the
     * room's own decor may not hold: chests and crates. Pass portals or terminals = true when
     * the level generator does not put them in room.decor. Allocates; call when `dirty` is set.
     */
    decorItems(out, opts) {
      const o = opts || {};
      for (let i = 0; i < interact.count; i++) {
        const k = kind[i], s = state[i];
        if (k === IKIND.CRATE) {
          if (s !== ISTATE.GONE) out.push({ type: 'barrel', x: x[i] - 6, y: y[i] - 16, ramp: 'armour_red' });
        } else if (k === IKIND.BOX) {
          if (s !== ISTATE.GONE) out.push({ type: 'crate', x: x[i] - 8, y: y[i] - 16, w: 16, h: 16, variant: (slot[i] & 1) ? 3 : 0 });
        } else if (k === IKIND.RUNE_ALTAR) {
          // A plinth, and over it the rune's glyph while it is there to take.
          out.push({ type: 'crate', x: x[i] - 10, y: y[i] - 10, w: 20, h: 10, variant: 1, ramp: 'steel' });
          if (s === ISTATE.IDLE) out.push({ type: 'sign', x: x[i] - 9, y: y[i] - 34, w: 18, h: 18, seed: 77 + (data[i] ? data[i].rune : 0), ramp: 'neon_magenta' });
        } else if (k === IKIND.CHEST || k === IKIND.CURSED_CHEST) {
          out.push({ type: 'crate', x: x[i] - 8, y: y[i] - (s === ISTATE.IDLE ? 14 : 9), w: 16, h: s === ISTATE.IDLE ? 14 : 9, variant: 1,
            ramp: s === ISTATE.IDLE ? (k === IKIND.CURSED_CHEST ? 'neon_magenta' : 'hazard') : 'steel' });
        } else if (k === IKIND.PORTAL && o.portals) {
          const role = data[i] ? data[i].role : PORTAL_ROLE.FORWARD;
          out.push({ type: 'portal', x: x[i] - FX.portalW * 0.5, y: y[i] - FX.portalH, w: FX.portalW, h: FX.portalH, ramp: PORTAL_ROLE_RAMP[role] });
        } else if (k === IKIND.TERMINAL && o.terminals) {
          out.push({ type: 'terminal', x: x[i] - 7, y: y[i] - 26, seed: i + 3, ramp: 'neon_cyan' });
        }
      }
      return out;
    },
  };
  if (world) world.interact = interact;
  return interact;
}

/** CONTRACTS form. Needs createInteract(world, ...) to have run. */
export function registerInteractable(world, kindName, x, y, data) {
  return world.interact ? world.interact.register(kindName, x, y, data) : -1;
}
