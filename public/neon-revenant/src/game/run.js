// game/run.js: one run from seed to death or win. Lane L, then R5-meta.
//
// A run walks the fixed biome graph (contracts.WORLD_GRAPH_DEF). Each biome is a Level from
// world/generate.js: separate rooms joined by portals (G3). One room is loaded at a time.
//
//   createRun(seed, meta, deps)   nothing is loaded yet
//   run.enterBiome(biomeId)       generate the level, enter its entrance room
//   run.usePortal(portalIndex)    start the iris wipe; the room swaps when the iris is shut
//   run.enterRoom(room, portal)   the swap itself (immediate); the iris then opens
//   run.update()                  once per tick: timer, wipe, room-clear check
//   run.takeExit(exitIndex)       bank Neural Cells, refill the medkit, go to the safehouse (when
//                                 hooks.onSafehouse is given) or straight into the next biome
//   run.leaveSafehouse()          on into the next biome
//   run.die() / run.restart()     lose the cells in hand, start again from the first biome
//   run.bindPlayer(player, combat)  the hero: gets the runes and bench upgrades; saved with the run
//   run.autosave() / run.resume(obj)  write the run; load a saved one into this run object
//   run.grantRune(bit)            keep a rune for good (meta) and open the exits it opens
//
// The run is saved when a room is entered or cleared, when something is used, when a rune is taken,
// on its first tick, in the safehouse, and whenever the caller asks (page hidden, pause). Nothing is written before the run's first
// tick, so a level built behind the title screen cannot overwrite the save on offer there.
//
// The run owns no rendering and no physics. The integrator passes hooks:
//   hooks.onRoom(room, roomIndex, portalIndex, x, y, facing)
//       load the room everywhere else (tiles, terrain, decor, lights, rain, camera bounds) and
//       put the player's feet at (x, y) facing `facing`. Runs after the room's interactables
//       and stored pickups are in place and before enemies are spawned.
//   hooks.spawnEnemy(spawn, index, room) -> world entity id (or -1)
//       make one enemy from room.spawns[index]. Not called for spawns already killed.
//   hooks.extraEnemies(room, roomIndex) -> number of enemies it spawned that are not in room.spawns
//                                 (your last body). They hold the room until they are killed.
//   hooks.freeEntity(id)          free the actor and animator of an entity the room swap removes
//   hooks.onBiome(level, biomeId) palette, music, reverb
//   hooks.onDeath(run), hooks.onRestart(run), hooks.onWin(run)
//   hooks.onSafehouse(run)        open the safehouse screen; it calls run.leaveSafehouse()
//   hooks.onRune(bit)             a rune was just taken
//
// Iris: `run.iris` is 0 (open) .. 1 (shut). It shuts over FX.irisWipeTicks (12) ticks, the
// room swaps, and it opens over the same time. `run.busy` is true for the whole wipe; the
// player takes no input and no damage then.

import { FX, COMBAT, PLAYER, TILE as TILE_PX } from '../config.js';
import { EVENT, TILE, ENTITY, PORTAL_ROLE,PORTAL_ROLE_RAMP, ROOM_TYPE, ROOM_TYPE_NAMES, BIOME_IDS, WORLD_GRAPH_DEF, hash2i, hashU32 } from '../contracts.js';
import { applyScroll } from './items.js';
import { writeSave, clearSave } from '../core/save.js';
import { ensureRoomState, WFLAG } from './world.js';
import { anchorPos, portalRole } from './interact.js';
import { clampHeat, heatMods } from './heat.js';

export const RUN_TUNE = Object.freeze({
  startBiome: 'undercroft',
  portalInset: 28,          // px the player stands inside the room from the portal anchor
  medkitHeal: 0.6,          // of max HP per charge
  deathLockTicks: 45,       // before restart() is accepted
  startBitsUnlock: 50,
  recyclerKeep: 0.2,
});
/**
 * How far inside the room the arriving hero stands: portalInset, or less where the body would end up
 * in a wall or hazard (a short ledge by the portal). Never under 12 px.
 */
function arrivalInset(room, ax, y, facing) {
  const col = room.collision;
  if (!col) return RUN_TUNE.portalInset;                     // fake rooms of the node tests
  const hw = PLAYER.colliderW / 2 - 0.5;
  for (let d = RUN_TUNE.portalInset; d > 12; d -= 4) {
    const x = ax + facing * d;
    let clear = true;
    for (let k = 0; clear && k < 3; k++) {
      const tx = Math.floor((x + (k - 1) * hw) / TILE_PX);
      for (let py = y - 1; py > y - PLAYER.colliderH; py -= 8) {
        const ty = Math.floor(py / TILE_PX);
        const c = tx < 0 || ty < 0 || tx >= room.w || ty >= room.h ? TILE.SOLID : col[ty * room.w + tx];
        if (c === TILE.SOLID || c === TILE.BREAKABLE || c === TILE.HAZARD) { clear = false; break; }
      }
    }
    const fx = Math.floor(x / TILE_PX), fy = Math.floor((y + 1) / TILE_PX);
    const under = fx < 0 || fy < 0 || fx >= room.w || fy >= room.h ? TILE.SOLID : col[fy * room.w + fx];
    if (clear && under !== TILE.EMPTY && under !== TILE.HAZARD) return d;
  }
  return 12;
}

/** Version of the run record (serialize / resume). */
export const RUN_SAVE_VERSION = 2;

export const RUN_PHASE = Object.freeze({ PLAY: 0, IRIS_CLOSE: 1, IRIS_OPEN: 2, SAFEHOUSE: 3 });

const pos2 = new Float32Array(2);

function roomTypeOf(room) {
  const t = room.type;
  if (typeof t === 'number') return t;
  const i = ROOM_TYPE_NAMES.indexOf(t);
  return i < 0 ? ROOM_TYPE.COMBAT : i;
}

/**
 * @param {number} seed
 * @param {object} meta   game/meta.js meta
 * @param {{world: object, generateLevel: (biomeId:string, seed:number, runes:number, opts:{via:string}) => object,
 *          bus?: {emit: Function}, pickups?: object, interact?: object, hooks?: object, units?: 'tile'|'px',
 *          save?: {write: (key:string, data:object) => boolean, clear: (key:string) => void},
 *          startBiome?: string}} deps
 */
export function createRun(seed, meta, deps) {
  const world = deps.world;
  const bus = deps.bus || world.bus || null;
  const pickups = deps.pickups || world.pickups || null;
  const interact = deps.interact || world.interact || null;
  const hooks = deps.hooks || {};
  const units = deps.units === 'px' ? 'px' : 'tile';
  const save = deps.save || { write: writeSave, clear: clearSave };
  const startBiome = deps.startBiome || RUN_TUNE.startBiome;
  const N = FX.irisWipeTicks;

  let pendingRoom = -1, pendingPortal = -1, pendingExit = -1, wipeTick = 0;
  let spawnedHere = 0, knownRunes = meta.runes | 0, resuming = false, pendingHero = null;

  /** The other end of a portal: fills linkOut[0] = room, [1] = portal. False when it leads nowhere. */
  const linkOut = new Int32Array(2);
  function resolveLink(roomIndex, portalIndex) {
    const links = run.level.links || [];
    for (let i = 0; i < links.length; i++) {
      const l = links[i];
      if (l.fromRoom === roomIndex && l.fromPortal === portalIndex) { linkOut[0] = l.toRoom; linkOut[1] = l.toPortal; return true; }
      if (l.toRoom === roomIndex && l.toPortal === portalIndex) { linkOut[0] = l.fromRoom; linkOut[1] = l.fromPortal; return true; }
    }
    const p = run.room && run.room.portals ? run.room.portals[portalIndex] : null;
    const l = p ? p.link : null;
    if (l && typeof l === 'object') {
      const r = typeof l.toRoom === 'number' ? l.toRoom : l.room;
      const q = typeof l.toPortal === 'number' ? l.toPortal : l.portal;
      if (typeof r === 'number' && typeof q === 'number') { linkOut[0] = r; linkOut[1] = q; return true; }
    }
    return false;
  }

  /** Index into level.exits of the exit at this portal of the loaded room, or -1. */
  function exitAt(portalIndex) {
    const ex = run.level.exits || [];
    for (let i = 0; i < ex.length; i++) if (ex[i].room === run.roomIndex && ex[i].portal === portalIndex) return i;
    return -1;
  }

  function onKill(id, kind, elite, x, y) {
    if (kind === ENTITY.ENEMY || kind === ENTITY.BOSS || kind === ENTITY.TURRET) {
      run.kills++;
      if (pickups && !(world.flags[id] & WFLAG.NO_DROP)) pickups.dropFromEnemy(x, y - world.h[id] * 0.5, elite === 1, run.depth);
    }
  }

  /** Medkit charges when full: the carried medkit's own (run.flaskBase) plus the bench charges. */
  const flaskCap = () => (heatMods(run.heat).noMedkits ? 0 : (run.flaskBase || 1) - 1 + (meta.medkitCharges ? meta.medkitCharges() : 1));

  function resetCounters() {
    run.cells = 0;
    run.gold = meta.has && meta.has('startBits') ? RUN_TUNE.startBitsUnlock : 0;
    run.scrolls[0] = 0; run.scrolls[1] = 0; run.scrolls[2] = 0;
    run.flaskMax = flaskCap();
    run.flask = run.flaskMax;
    run.timeTicks = 0; run.kills = 0;
    run.dead = false; run.won = false; run.deathTicks = 0; run.lostCells = 0; run.banked = 0;
    run.biomesEntered = 0; run.levelRunes = 0; run.via = ''; run.entryPortal = 0; run.safehouse = null;
    knownRunes = meta.runes | 0; pendingHero = null;
    run.phase = RUN_PHASE.PLAY; run.iris = 0; run.busy = false;
    run.level = null; run.room = null; run.roomIndex = -1; run.biomeId = ''; run.biomeIndex = -1; run.depth = 0;
    pendingRoom = -1; pendingPortal = -1; pendingExit = -1; wipeTick = 0;
  }

  /** Bring the loaded level's rune locks (and the look of those portals) up to the runes held now. */
  function refreshLocks() {
    const level = run.level;
    if (!level || !level.exits) return;
    for (const e of level.exits) {
      const need = e.rune | 0;
      if (!need) continue;
      const locked = (meta.runes & need) !== need;
      e.locked = locked;
      const rm = level.rooms[e.room], p = rm && rm.portals[e.portal];
      if (!p) continue;
      p.locked = locked;
      const item = rm.decor && rm.decor.find((it) => it.portal === e.portal);
      if (item) { item.ramp = locked ? 'neon_purple' : PORTAL_ROLE_RAMP[PORTAL_ROLE.EXIT]; item.shade = locked ? -1 : 0; }
    }
  }

  function noticeRunes() {
    const now = meta.runes | 0;
    if (now === knownRunes) return;
    const fresh = now & ~knownRunes;
    knownRunes = now;
    const pl = run.player;
    if (pl) pl.abilities = (pl.abilities | 0) | now;
    refreshLocks();
    if (hooks.onRune && fresh) hooks.onRune(fresh);
    run.autosave();
  }

  /** The runes and the bench upgrades on the bound hero. Safe to call again after buying. */
  function applyMeta() {
    const pl = run.player;
    if (!pl) return;
    pl.abilities = (pl.abilities | 0) | (meta.runes | 0);
    const bonus = meta.bonusHp ? meta.bonusHp() : 0;
    const add = bonus - (pl.benchHp | 0);
    if (add !== 0 && typeof pl.maxHp === 'number') { pl.benchHp = bonus; pl.maxHp += add; pl.hp = Math.min(pl.maxHp, pl.hp + Math.max(0, add)); }
    // Jam build: heat 5 (GLASS CORE) takes a quarter off the hero's maximum health, once per hero.
    const hm = heatMods(run.heat).heroHpMul;
    if (hm < 1 && !pl.heatCut && typeof pl.maxHp === 'number') { pl.heatCut = Math.round(pl.maxHp * (1 - hm)); pl.maxHp -= pl.heatCut; pl.hp = Math.min(pl.hp, pl.maxHp); }
    if (pl.refreshDamage && run.combat) {
      if (!pl.chipDamage) {
        const chips = pl.chipDamage = pl.refreshDamage;
        pl.refreshDamage = () => { chips(); run.combat.damageMul[pl.id] *= meta.damageMul ? meta.damageMul() : 1; };
      }
      pl.refreshDamage();
    }
  }

  /** The hero as a saved record, or null without one. */
  function heroRecord() {
    const pl = run.player;
    if (!pl) return pendingHero;
    return {
      hp: Math.ceil(pl.hp), shield: Math.round(pl.shield || 0), energy: pl.energy || 0,
      chips: pl.chips ? [pl.chips[0], pl.chips[1], pl.chips[2]] : [0, 0, 0],
      loot: run.lootRecord ? run.lootRecord() : undefined,          // lane LOOT: weapons, skills, augments, OVERDRIVE charge
    };
  }

  /** Put a saved hero on the bound one: chips first (they raise max health), then what was left. */
  function applyHero() {
    const pl = run.player, h = pendingHero;
    if (!pl || !h) return;
    pendingHero = null;
    if (pl.chips && Array.isArray(h.chips)) for (let c = 0; c < 3; c++) while (pl.chips[c] < Math.min(99, h.chips[c] | 0)) applyScroll(pl, c);
    // Lane LOOT: the carried items and augments first (an augment can raise the shield cap).
    if (h.loot && run.restoreLoot) run.restoreLoot(h.loot, pl);
    if (h.hp > 0) pl.hp = Math.min(pl.maxHp, h.hp);
    if (typeof h.shield === 'number' && pl.maxShield !== undefined) pl.shield = Math.min(pl.maxShield, Math.max(0, h.shield));
    if (typeof h.energy === 'number') pl.energy = Math.min(COMBAT.energyPips, Math.max(0, h.energy));
    pl.medkits = run.flask;
  }

  /** Generate a biome's level and make it the current one; no room is loaded yet. */
  function loadLevel(biomeId, runes, via) {
    leaveRoom();
    world.setRoom(null);
    const levelSeed = hash2i(run.seed | 0, run.biomesEntered * 7919 + 1);
    const level = deps.generateLevel(biomeId, levelSeed, runes, { via });
    if (!level || !level.rooms || level.rooms.length === 0) throw new Error('run.enterBiome: generateLevel("' + biomeId + '") returned no rooms');
    run.level = level; run.room = null; run.roomIndex = -1;
    run.biomeId = biomeId; run.levelRunes = runes; run.via = via;
    run.biomeIndex = BIOME_IDS.indexOf(biomeId);
    const g = WORLD_GRAPH_DEF[biomeId];
    run.depth = g ? g.depth : run.biomesEntered;
    run.biomesEntered++;
    knownRunes = meta.runes | 0;
    refreshLocks();
    return level;
  }

  function announceBiome() {
    if (hooks.onBiome) hooks.onBiome(run.level, run.biomeId);
    if (bus) bus.emit(EVENT.BIOME_ENTER, run.biomeIndex, run.depth, 0, 0);
  }

  function leaveRoom() {
    if (run.room && world.roomState) { if (pickups) pickups.stash(world.roomState); }
    else if (pickups) pickups.clear();
    world.clearRoom(hooks.freeEntity || null);
    if (interact) interact.clear();
  }

  const run = {
    seed: seed >>> 0,
    meta,
    /** @type {any} */ level: null,
    /** @type {any} */ room: null,
    roomIndex: -1,
    biomeId: '', biomeIndex: -1, depth: 0, biomesEntered: 0,
    cells: 0,             // Neural Cells in hand (lost on death, banked at a biome exit)
    gold: 0,              // Bits
    scrolls: [0, 0, 0],   // stat chips by SCROLL colour
    flask: 1, flaskMax: 1,// medkit charges
    heat: 0,              // jam build: the heat this run is played at (game/heat.js), set by restart from meta.heat
    heatUnlocked: 0,      // the heat this run's win opened, 0 = none
    flaskBase: 1,         // charges of the medkit the hero carries; bench charges add to it
    /** RUNE bits the current level was generated with, how it was entered, and the portal of the last room swap. */
    levelRunes: 0, via: '', entryPortal: 0,
    /** {to, via} while the safehouse is open. */
    safehouse: null,
    /** The hero and combat given to bindPlayer(). */
    player: null, combat: null,
    /** Lane LOOT, set by the integrator: () => record of the loadout, and (record, player) => put it back. */
    lootRecord: null, restoreLoot: null,
    timeTicks: 0, kills: 0,
    banked: 0,            // cells banked by this run
    lostCells: 0,         // cells lost at death (death screen)
    dead: false, won: false, deathTicks: 0,
    phase: RUN_PHASE.PLAY,
    /** 0 open .. 1 shut. */
    iris: 0,
    /** True during the wipe: no input, no damage. */
    busy: false,

    /** Generate the biome's level and enter its entrance room. `via` 'secret': by a hidden way. */
    enterBiome(biomeId, via) {
      run.safehouse = null;
      const level = loadLevel(biomeId, meta.runes | 0, via || '');
      announceBiome();
      const en = level.entrance || { room: 0, portal: 0 };
      run.enterRoom(en.room, en.portal);
      return level;
    },

    /**
     * Swap the loaded room now and stand the player at the portal. portalIndex -1 (or a room
     * without that portal) uses room.spawnX / spawnY, else the room's centre top.
     */
    enterRoom(roomIndex, portalIndex) {
      const level = run.level;
      const room = level.rooms[roomIndex];
      if (!room) throw new Error('run.enterRoom: no room ' + roomIndex);
      leaveRoom();
      const st = ensureRoomState(room);
      st.visited = true;
      run.room = room; run.roomIndex = roomIndex; run.entryPortal = portalIndex;
      world.setRoom(room);

      let x, y, facing = 1;
      const p = room.portals ? room.portals[portalIndex] : null;
      if (p) {
        anchorPos(p, units, pos2);
        facing = p.side === 'R' ? -1 : 1;
        x = pos2[0] + facing * arrivalInset(room, pos2[0], pos2[1], facing); y = pos2[1];
      } else if (typeof room.spawnX === 'number') { x = room.spawnX; y = room.spawnY; }
      else { x = room.w * 8; y = 32; }

      if (pickups) pickups.restore(st);
      if (interact) interact.loadRoom(room);
      if (hooks.onRoom) hooks.onRoom(room, roomIndex, portalIndex, x, y, facing);

      spawnedHere = 0;
      const spawns = room.spawns || [];
      if (hooks.spawnEnemy) {
        for (let i = 0; i < spawns.length; i++) {
          if (st.dead[i]) continue;
          const id = hooks.spawnEnemy(spawns[i], i, room);
          if (typeof id === 'number' && id >= 0 && world.alive[id]) { world.spawnIndex[id] = i; spawnedHere++; }
        }
      }
      if (hooks.extraEnemies) spawnedHere += hooks.extraEnemies(room, roomIndex) | 0;
      if (spawnedHere === 0 && world.hostileCount() === 0) st.cleared = true;

      if (bus) bus.emit(EVENT.ROOM_ENTER, roomIndex, portalIndex < 0 ? 0 : portalIndex, 0, 0);
      run.phase = RUN_PHASE.IRIS_OPEN; wipeTick = 0; run.iris = 1; run.busy = true;
      run.autosave();
      return room;
    },

    /** True when the portal cannot be used yet: challenge and boss rooms hold the player until cleared. */
    portalLocked(portalIndex) {
      const room = run.room;
      if (!room || !room.portals || !room.portals[portalIndex]) return true;
      const st = room.state;
      if (st && st.cleared) return false;
      const t = roomTypeOf(room);
      if (t !== ROOM_TYPE.CHALLENGE && t !== ROOM_TYPE.BOSS) return false;
      return portalRole(room.portals[portalIndex].role) !== PORTAL_ROLE.IN;
    },

    /**
     * Step into a portal of the loaded room. Starts the iris; the swap happens when it is shut.
     * @returns {boolean} false when busy, dead, locked, or the portal leads nowhere
     */
    usePortal(portalIndex) {
      if (run.busy || run.dead || run.won || !run.room) return false;
      if (run.portalLocked(portalIndex)) return false;
      const ex = exitAt(portalIndex);
      if (ex >= 0) {
        const need = run.level.exits[ex].rune | 0;
        if (need && (meta.runes & need) !== need) return false;
        pendingExit = ex; pendingRoom = -1; pendingPortal = -1;
      } else {
        if (!resolveLink(run.roomIndex, portalIndex)) return false;
        pendingExit = -1; pendingRoom = linkOut[0]; pendingPortal = linkOut[1];
        if (bus) bus.emit(EVENT.PORTAL_ENTER, run.roomIndex, portalIndex, pendingRoom, pendingPortal);
      }
      run.phase = RUN_PHASE.IRIS_CLOSE; wipeTick = 0; run.busy = true;
      return true;
    },

    /** Once per tick, after combat and before the HUD. */
    update() {
      if (run.dead) { run.deathTicks++; return; }
      if (run.won || run.phase === RUN_PHASE.SAFEHOUSE) return;
      run.timeTicks++;
      noticeRunes();
      if (run.timeTicks === 1) run.autosave();       // no timer: saves are tied to events (no allocation in steady play)
      if (run.phase === RUN_PHASE.IRIS_CLOSE) {
        wipeTick++;
        run.iris = wipeTick >= N ? 1 : wipeTick / N;
        if (wipeTick >= N) {
          if (pendingExit >= 0) {
            const e = pendingExit; pendingExit = -1;
            if (!run.takeExit(e)) { run.phase = RUN_PHASE.IRIS_OPEN; wipeTick = 0; }
          }
          else { const r = pendingRoom, q = pendingPortal; pendingRoom = -1; run.enterRoom(r, q); }
        }
        return;
      }
      if (run.phase === RUN_PHASE.IRIS_OPEN) {
        wipeTick++;
        run.iris = wipeTick >= N ? 0 : 1 - wipeTick / N;
        if (wipeTick >= N) { run.phase = RUN_PHASE.PLAY; run.busy = false; }
      }
      const st = world.roomState;
      if (st && !st.cleared && world.hostileCount() === 0) {
        st.cleared = true;
        if (bus) bus.emit(EVENT.ROOM_CLEAR, run.roomIndex, 0, 0, 0);
        run.autosave();
      }
    },

    /** The passage between biomes: bank the cells in hand, refill the medkit. */
    enterPassage() {
      if (run.cells > 0) { run.banked += run.cells; meta.bankCells(run.cells); run.cells = 0; }
      run.flask = run.flaskMax;
    },

    /**
     * Leave the biome through level.exits[exitIndex]. Banks, refills, enters the next biome.
     * A biome with no exit, or an exit with no `to`, wins the run.
     * @returns {boolean} false when the exit needs a rune the player does not have
     */
    takeExit(exitIndex) {
      const ex = run.level && run.level.exits ? run.level.exits[exitIndex] : null;
      const need = ex ? (ex.rune | 0) : 0;
      if (need && (meta.runes & need) !== need) return false;
      run.enterPassage();
      const to = ex ? ex.to : null;
      if (!to || !WORLD_GRAPH_DEF[to]) { run.win(); return true; }
      const via = ex.secret ? 'secret' : '';
      if (!hooks.onSafehouse) { run.enterBiome(to, via); return true; }
      run.safehouse = { to, via };
      run.phase = RUN_PHASE.SAFEHOUSE; run.busy = true; run.iris = 1;
      run.autosave();
      hooks.onSafehouse(run);
      return true;
    },

    /** The safehouse is left: take up what was bought and go on. @returns {boolean} false outside it */
    leaveSafehouse() {
      const s = run.safehouse;
      if (!s || run.dead || run.won) return false;
      run.safehouse = null;
      run.refreshUpgrades();
      run.enterBiome(s.to, s.via);
      return true;
    },

    /** Bench upgrades onto the run and the hero; the medkit is filled. */
    refreshUpgrades() {
      run.flaskMax = flaskCap();
      run.flask = run.flaskMax;
      applyMeta();
      if (run.player) run.player.medkits = run.flask;
    },

    /** The hero of this run (call after each new player is made). */
    bindPlayer(player, combat) {
      run.player = player || null; run.combat = combat || null;
      applyMeta();
      applyHero();
    },

    /** A rune taken: permanent from this moment; exits that need it open. */
    grantRune(bit) {
      meta.grantRune(bit);
      if (run.player) run.player.abilities = (run.player.abilities | 0) | bit;
      if (bus) bus.emit(EVENT.RUNE, bit, 0, 0, 0);
      noticeRunes();
    },

    /** Write the run now (see the header for when it is called by itself). @returns {boolean} written */
    autosave() {
      if (resuming || run.dead || run.won || !run.level || run.timeTicks === 0) return false;
      return save.write('run', run.serialize()) !== false;
    },

    win() {
      if (run.won || run.dead) return;
      run.enterPassage();
      run.won = true; run.busy = false; run.phase = RUN_PHASE.PLAY; run.iris = 0;
      run.heatUnlocked = meta.recordRun({ died: false, won: true, timeTicks: run.timeTicks, depth: run.depth + 1, kills: run.kills, heat: run.heat }) | 0;
      save.clear('run');
      if (hooks.onWin) hooks.onWin(run);
    },

    /** The player died: the cells in hand are lost (20% kept with the recycler unlock). */
    die() {
      if (run.dead || run.won) return;
      run.dead = true; run.deathTicks = 0; run.busy = false; run.phase = RUN_PHASE.PLAY; run.iris = 0;
      pendingRoom = -1; pendingPortal = -1; pendingExit = -1;
      const keep = meta.has && meta.has('recycler') ? Math.floor(run.cells * RUN_TUNE.recyclerKeep) : 0;
      run.lostCells = run.cells - keep;
      if (keep > 0) { run.banked += keep; meta.bankCells(keep); }
      run.cells = 0;
      meta.recordRun({ died: true, won: false, timeTicks: run.timeTicks, depth: run.depth, kills: run.kills, heat: run.heat });
      save.clear('run');
      if (hooks.onDeath) hooks.onDeath(run);
    },

    /** True once the death screen may be left. */
    canRestart() { return (run.dead && run.deathTicks >= RUN_TUNE.deathLockTicks) || run.won; },

    /**
     * Start a new run in place: new seed, counters reset, first biome entered.
     * hooks.onRestart runs before the level loads so the player can be reset first.
     */
    restart(newSeed) {
      run.seed = newSeed === undefined ? hashU32((run.seed + 0x9e3779b9 + (meta.runs | 0)) >>> 0) : newSeed >>> 0;
      leaveRoom();
      world.setRoom(null);
      run.heat = clampHeat(meta.heat, meta.heatMax); run.heatUnlocked = 0;
      applyMeta();                                   // a hero bound before the heat was known gets its heat now
      resetCounters();
      if (hooks.onRestart) hooks.onRestart(run);
      return run.enterBiome(startBiome);
    },

    /**
     * Drink a medkit charge. The player lane calls this on ACTION.MEDKIT.
     * @returns {boolean} true when a charge was used
     */
    useMedkit(player) {
      if (run.dead || run.busy || run.flask <= 0 || !player || player.hp >= player.maxHp) return false;
      run.flask--;
      const hp = player.hp + Math.round(player.maxHp * RUN_TUNE.medkitHeal);
      player.hp = hp > player.maxHp ? player.maxHp : hp;
      return true;
    },

    /** Spend Bits (vendors). @returns {boolean} */
    spendGold(n) {
      if (n < 0 || run.gold < n) return false;
      run.gold -= n;
      return true;
    },

    /** What pv.run holds (SYNTHESIS 1.10): the run, where it stands and what its rooms remember. */
    serialize() {
      const level = run.level;
      const rooms = level ? level.rooms.map((rm) => {
        const st = ensureRoomState(rm);
        const floor = rm === run.room && pickups && pickups.snapshot ? pickups.snapshot() : st.pickups.slice();
        return {
          t: rm.template || '', visited: st.visited, cleared: st.cleared, kills: st.kills,
          dead: Array.from(st.dead, (v) => v | 0), used: Array.from(st.used, (v) => v | 0), looted: Array.from(st.looted, (v) => v | 0), pickups: floor,
          // lane LOOT: weapons and skills lying on this room's floor, and whether its starter item was placed
          items: Array.isArray(st.items) ? st.items.map((it) => ({ id: it.id, x: it.x, y: it.y })) : [], seeded: !!st.seeded,
        };
      }) : [];
      return {
        v: RUN_SAVE_VERSION,
        seed: run.seed, biomeId: run.biomeId, biomesEntered: run.biomesEntered, heat: run.heat,
        cells: run.cells, gold: run.gold, scrolls: [run.scrolls[0], run.scrolls[1], run.scrolls[2]],
        flask: run.flask, timeTicks: run.timeTicks, kills: run.kills, banked: run.banked,
        levelRunes: run.levelRunes, via: run.via, room: run.roomIndex, portal: run.entryPortal, rooms,
        safehouse: run.safehouse ? { to: run.safehouse.to, via: run.safehouse.via } : null,
        hero: heroRecord(),
      };
    },

    /**
     * Load a serialize() record into this run: the same level from the same seed, its rooms as they
     * were left, the hero back in the room he was in (at the portal he came in by) with what he had.
     * A record whose rooms no longer match the level (the templates changed) starts the biome again.
     * @returns {boolean} false when the record is not a usable save
     */
    resume(obj) {
      if (!usableSave(obj)) return false;
      const n = (v) => (typeof v === 'number' && isFinite(v) && v > 0 ? Math.floor(v) : 0);
      resuming = true;
      try {
        leaveRoom();
        world.setRoom(null);
        run.heat = clampHeat(obj.heat);
        applyMeta();
        resetCounters();
        run.seed = obj.seed >>> 0;
        run.biomesEntered = Math.max(0, n(obj.biomesEntered) - 1);
        const level = loadLevel(obj.biomeId, obj.levelRunes === undefined ? meta.runes | 0 : n(obj.levelRunes), obj.via === 'secret' ? 'secret' : '');
        const saved = Array.isArray(obj.rooms) ? obj.rooms : [];
        const same = saved.length === level.rooms.length && saved.every((s, i) => s && s.t === (level.rooms[i].template || ''));
        if (same) {
          level.rooms.forEach((rm, i) => {
            const s = saved[i], st = ensureRoomState(rm);
            st.visited = !!s.visited; st.cleared = !!s.cleared; st.kills = n(s.kills);
            for (const k of ['dead', 'used', 'looted', 'pickups']) st[k] = Array.isArray(s[k]) ? s[k].slice() : [];
            st.items = Array.isArray(s.items) ? s.items.filter((it) => it && typeof it.id === 'string' && isFinite(it.x) && isFinite(it.y)).map((it) => ({ id: it.id, x: +it.x, y: +it.y })) : [];
            st.seeded = !!s.seeded || st.visited;   // an old save: a room already seen gets no starter item
          });
        }
        run.cells = n(obj.cells); run.gold = n(obj.gold);
        if (Array.isArray(obj.scrolls)) for (let i = 0; i < 3; i++) run.scrolls[i] = n(obj.scrolls[i]);
        run.flask = Math.min(run.flaskMax, n(obj.flask));
        run.timeTicks = n(obj.timeTicks); run.kills = n(obj.kills); run.banked = n(obj.banked);
        pendingHero = obj.hero && typeof obj.hero === 'object' ? obj.hero : null;
        announceBiome();
        const en = level.entrance || { room: 0, portal: 0 };
        if (same && level.rooms[obj.room]) run.enterRoom(obj.room, typeof obj.portal === 'number' ? obj.portal : -1);
        else run.enterRoom(en.room, en.portal);
        applyHero();
      } finally { resuming = false; }
      const s = obj.safehouse;
      if (s && WORLD_GRAPH_DEF[s.to] && hooks.onSafehouse) {
        run.safehouse = { to: s.to, via: s.via === 'secret' ? 'secret' : '' };
        run.phase = RUN_PHASE.SAFEHOUSE; run.busy = true; run.iris = 1;
        hooks.onSafehouse(run);
      } else if (s && WORLD_GRAPH_DEF[s.to]) run.enterBiome(s.to, s.via);
      return true;
    },
  };

  resetCounters();
  world.onKill = onKill;
  if (interact) {
    interact.onPortal = run.usePortal; interact.portalLocked = run.portalLocked;
    interact.onRune = run.grantRune;
    interact.hasRune = (bit) => (meta.runes & bit) === bit;
    interact.onUsed = run.autosave;
  }
  return run;
}

/**
 * True when the object can be given to run.resume(). A record with no rooms is not one: the older
 * preview build wrote a run record without them, which offered an empty RUN IN PROGRESS (round 5, item 7).
 */
export function usableSave(obj) {
  return !!obj && typeof obj === 'object' && typeof obj.seed === 'number' && typeof obj.biomeId === 'string' && !!WORLD_GRAPH_DEF[obj.biomeId] &&
    Array.isArray(obj.rooms) && obj.rooms.length > 0;
}

/**
 * A new run object from run.serialize() output (run.resume does the work).
 * Returns null when the object is not a usable save.
 */
export function restoreRun(obj, meta, deps) {
  if (!usableSave(obj)) return null;
  const run = createRun(obj.seed, meta, deps);
  run.resume(obj);
  return run;
}

