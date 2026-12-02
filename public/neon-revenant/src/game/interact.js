// game/interact.js: things the player uses with E, and explosive crates. Lane L.
//
//   portal    walk into the oval and press E: run.usePortal(index) (iris wipe, room swap)
//   terminal  press E: one line of lore in interact.message for MESSAGE_TICKS ticks
//   chest     press E once: Bits, Neural Cells and one of stat chip / medkit / energy
//   crate     (G5) a world PROP entity with 1 HP. When its hp reaches 0 it flashes for
//             COMBAT.crateFuseTicks, then blasts COMBAT.crateBlastTiles tiles and hurts both teams.
//             Crates chain.
//
// The store is a small set of parallel arrays (slot = interactable id). Positions are the
// bottom centre in world px. Opened chests, read terminals and blown crates are written to
// room.state.used so they stay that way when the player comes back (G3).
//
// Template coordinates: a portal, loot or interact entry is { x, y } in TILES ('P', 'c', 'T'
// anchors of the grid, bottom centre of that cell) unless it carries px and py in world pixels.
// Pass deps.units = 'px' when the level generator already stores x, y in pixels.

import { TILE as TILE_PX, COMBAT, FX } from '../config.js';
import { INTERACT_KINDS, ENTITY, TEAM, EVENT, PICKUP, PORTAL_ROLE, PORTAL_ROLE_NAMES, PORTAL_ROLE_RAMP, DMG_FLAG, hash2i } from '../contracts.js';
import { WFLAG, ensureRoomState } from './world.js';

/** Kind indices: contracts.INTERACT_KINDS order, then the props this lane adds. */
export const IKIND = Object.freeze({
  DOOR: 0, CHEST: 1, CURSED_CHEST: 2, SHOP: 3, COLLECTOR: 4, TELEPORTER: 5, RUNE_ALTAR: 6, ELEVATOR: 7, TERMINAL: 8, PORTAL: 9,
  CRATE: 10,
});
export const ISTATE = Object.freeze({ IDLE: 0, USED: 1, FUSE: 2, GONE: 3 });

export const INTERACT_TUNE = Object.freeze({
  capacity: 96,
  messageTicks: 240,
  portalReachX: 14, portalReachUp: 40, portalReachDown: 6,
  useReachX: 18, useReachY: 22,
  crateDamage: 40,
  crateW: 16, crateH: 16,
  chestBits: 30, chestCells: 2,
});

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

const PROMPTS = ['OPEN', 'OPEN', 'OPEN', 'SHOP', 'BANK', 'TRAVEL', 'TAKE', 'RIDE', 'ACCESS', 'ENTER', ''];
const NOUNS = ['door', 'chest', 'chest', 'vendor', 'cells', 'teleporter', 'rune', 'elevator', 'terminal', 'portal', ''];
const LOOT_KIND = { bits: PICKUP.BITS, gold: PICKUP.BITS, cell: PICKUP.CELL, cells: PICKUP.CELL, medkit: PICKUP.MEDKIT, flask: PICKUP.MEDKIT,
  food: PICKUP.FOOD, chip: PICKUP.CHIP, scroll: PICKUP.CHIP, energy: PICKUP.ENERGY, rune: PICKUP.RUNE, weapon: PICKUP.WEAPON, skill: PICKUP.SKILL };
const CRATE_NAMES = { crate: 1, explosive: 1, explosiveCrate: 1, barrel: 1 };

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
 *          damage?: (targetId:number, amount:number, dirX:number, knockX:number, knockY:number, flags:number) => void}} [deps]
 *        damage: combat.damage. Without it a blast lowers world.hp and kills non-player entities at 0.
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

  function markUsed(i) {
    state[i] = ISTATE.USED;
    if (slot[i] >= 0 && world.roomState) world.roomState.used[slot[i]] = 1;
    interact.dirty = true;
  }

  function explode(i) {
    const cx = x[i], cy = y[i] - T.crateH * 0.5;
    const r = COMBAT.crateBlastTiles * TILE_PX;
    blastX = cx; blastSelf = entity[i];
    if (entity[i] >= 0) { world.destroy(entity[i]); entity[i] = -1; }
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
    /** Terminal line on screen while messageTicks > 0. */
    message: '',
    messageTicks: 0,
    /** Set when a chest opened or a crate blew: the drawn props changed. The integrator clears it. */
    dirty: false,
    explosions: 0,
    /** Set by game/run.js: (portalIndex) => boolean, and (portalIndex) => locked. */
    onPortal: null,
    portalLocked: null,

    /**
     * @param {string} kindName  one of contracts.INTERACT_KINDS, or 'crate'
     * @param {number} px        bottom centre, world px
     * @param {object|null} dat  portal: { index, role }; terminal: { text }; chest: { loot, colour, amount }
     * @returns {number} slot id, or -1 when full or the kind is unknown
     */
    register(kindName, px, py, dat) {
      let k = INTERACT_KINDS.indexOf(kindName);
      if (k < 0) { if (CRATE_NAMES[kindName]) k = IKIND.CRATE; else return -1; }
      if (interact.count >= cap) return -1;
      const i = interact.count++;
      kind[i] = k; state[i] = ISTATE.IDLE; x[i] = px; y[i] = py; timer[i] = 0; slot[i] = -1; entity[i] = -1;
      data[i] = dat || null;
      if (k === IKIND.CRATE && world) {
        const e = world.spawn(ENTITY.PROP, TEAM.NEUTRAL, px, py, T.crateW, T.crateH, 1);
        if (e >= 0) { world.flags[e] = WFLAG.EXPLOSIVE | WFLAG.NO_DROP; world.data[e] = i; }
        entity[i] = e;
      }
      return i;
    },

    /** Drop everything (room swap). Crate entities are freed by world.clearRoom(). */
    clear() {
      for (let i = 0; i < interact.count; i++) { data[i] = null; entity[i] = -1; }
      interact.count = 0; interact.focus = -1; interact.prompt = ''; interact.promptNoun = ''; interact.focusLocked = false;
      interact.dirty = true;
    },

    /**
     * Build the interactables of a room: its portals, room.interact entries and room.loot.
     * Loot that is not a chest becomes pickups the first time only. Call after world.setRoom(room)
     * and world.clearRoom().
     */
    loadRoom(room) {
      interact.clear();
      const st = ensureRoomState(room);
      const portals = room.portals || [];
      for (let p = 0; p < portals.length; p++) {
        anchorPos(portals[p], units, pos2);
        interact.register('portal', pos2[0], pos2[1], { index: p, role: portalRole(portals[p].role) });
      }
      const list = room.interact || [];
      for (let j = 0; j < list.length; j++) {
        const it = list[j];
        const isCrate = CRATE_NAMES[it.kind] === 1;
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
        interact.message = (data[i] && data[i].text) || LORE[0];
        interact.messageTicks = T.messageTicks;
        if (state[i] === ISTATE.IDLE) markUsed(i);
      } else if (k === IKIND.CHEST || k === IKIND.CURSED_CHEST) {
        if (state[i] !== ISTATE.IDLE) return false;
        openChest(i);
      } else return false;
      if (bus) bus.emit(EVENT.INTERACT, i, k, x[i], y[i]);
      return true;
    },

    /**
     * One tick. (px, py) is the player's bottom centre. `pressed` is input.pressed(ACTION.INTERACT).
     * Sets focus and prompt; uses the focused thing when pressed.
     * @returns {boolean} true when the press was used (G17: the player lane must then not fire skill 2)
     */
    update(px, py, pressed) {
      if (interact.messageTicks > 0 && --interact.messageTicks === 0) interact.message = '';
      let best = -1, bestD = 1e9;
      for (let i = 0; i < interact.count; i++) {
        const k = kind[i], s = state[i];
        if (k === IKIND.CRATE) {
          if (s === ISTATE.IDLE) {
            const e = entity[i];
            // The slot may have been freed (combat killed the prop) and reused by something else.
            const mine = e >= 0 && world.alive[e] === 1 && world.kind[e] === ENTITY.PROP && world.data[e] === i && (world.flags[e] & WFLAG.EXPLOSIVE) !== 0;
            if (!mine || world.hp[e] <= 0) {
              if (!mine) entity[i] = -1; else world.flags[e] |= WFLAG.INVULNERABLE;
              state[i] = ISTATE.FUSE; timer[i] = COMBAT.crateFuseTicks;
            }
          } else if (s === ISTATE.FUSE && --timer[i] <= 0) explode(i);
          continue;
        }
        if (s === ISTATE.GONE) continue;
        if ((k === IKIND.CHEST || k === IKIND.CURSED_CHEST) && s !== ISTATE.IDLE) continue;
        const dx = px - x[i];
        const adx = dx < 0 ? -dx : dx;
        if (k === IKIND.PORTAL) {
          if (adx > T.portalReachX || py < y[i] - T.portalReachUp || py > y[i] + T.portalReachDown) continue;
        } else {
          const dy = py - y[i];
          if (adx > T.useReachX || dy > T.useReachY || dy < -T.useReachY) continue;
        }
        if (adx < bestD) { bestD = adx; best = i; }
      }
      interact.focus = best;
      if (best < 0) { interact.prompt = ''; interact.promptNoun = ''; interact.focusLocked = false; return false; }
      interact.promptNoun = NOUNS[kind[best]];
      const locked = kind[best] === IKIND.PORTAL && interact.portalLocked !== null && data[best] !== null && interact.portalLocked(data[best].index);
      interact.focusLocked = locked;
      interact.prompt = locked ? 'LOCKED' : PROMPTS[kind[best]];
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
