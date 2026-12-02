// game/run.js: one run from seed to death or win. Lane L.
//
// A run walks the fixed biome graph (contracts.WORLD_GRAPH_DEF). Each biome is a Level from
// world/generate.js: separate rooms joined by portals (G3). One room is loaded at a time.
//
//   createRun(seed, meta, deps)   nothing is loaded yet
//   run.enterBiome(biomeId)       generate the level, enter its entrance room
//   run.usePortal(portalIndex)    start the iris wipe; the room swaps when the iris is shut
//   run.enterRoom(room, portal)   the swap itself (immediate); the iris then opens
//   run.update()                  once per tick: timer, wipe, room-clear check
//   run.takeExit(exitIndex)       bank Neural Cells, refill the medkit, enter the next biome
//   run.die() / run.restart()     lose the cells in hand, start again from the first biome
//
// The run owns no rendering and no physics. The integrator passes hooks:
//   hooks.onRoom(room, roomIndex, portalIndex, x, y, facing)
//       load the room everywhere else (tiles, terrain, decor, lights, rain, camera bounds) and
//       put the player's feet at (x, y) facing `facing`. Runs after the room's interactables
//       and stored pickups are in place and before enemies are spawned.
//   hooks.spawnEnemy(spawn, index, room) -> world entity id (or -1)
//       make one enemy from room.spawns[index]. Not called for spawns already killed.
//   hooks.freeEntity(id)          free the actor and animator of an entity the room swap removes
//   hooks.onBiome(level, biomeId) palette, music, reverb
//   hooks.onDeath(run), hooks.onRestart(run), hooks.onWin(run)
//
// Iris: `run.iris` is 0 (open) .. 1 (shut). It shuts over FX.irisWipeTicks (12) ticks, the
// room swaps, and it opens over the same time. `run.busy` is true for the whole wipe; the
// player takes no input and no damage then.

import { FX } from '../config.js';
import { EVENT, ENTITY, PORTAL_ROLE, ROOM_TYPE, ROOM_TYPE_NAMES, BIOME_IDS, WORLD_GRAPH_DEF, hash2i, hashU32 } from '../contracts.js';
import { writeSave, clearSave } from '../core/save.js';
import { ensureRoomState, WFLAG } from './world.js';
import { anchorPos, portalRole } from './interact.js';

export const RUN_TUNE = Object.freeze({
  startBiome: 'undercroft',
  portalInset: 12,          // px the player stands inside the room from the portal anchor
  medkitHeal: 0.6,          // of max HP per charge
  deathLockTicks: 45,       // before restart() is accepted
  startBitsUnlock: 50,
  recyclerKeep: 0.2,
});

export const RUN_PHASE = Object.freeze({ PLAY: 0, IRIS_CLOSE: 1, IRIS_OPEN: 2 });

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
 * @param {{world: object, generateLevel: (biomeId:string, seed:number, runes:number) => object,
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
  let spawnedHere = 0;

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

  function resetCounters() {
    run.cells = 0;
    run.gold = meta.has && meta.has('startBits') ? RUN_TUNE.startBitsUnlock : 0;
    run.scrolls[0] = 0; run.scrolls[1] = 0; run.scrolls[2] = 0;
    run.flaskMax = meta.medkitCharges ? meta.medkitCharges() : 1;
    run.flask = run.flaskMax;
    run.timeTicks = 0; run.kills = 0;
    run.dead = false; run.won = false; run.deathTicks = 0; run.lostCells = 0; run.banked = 0;
    run.biomesEntered = 0;
    run.phase = RUN_PHASE.PLAY; run.iris = 0; run.busy = false;
    run.level = null; run.room = null; run.roomIndex = -1; run.biomeId = ''; run.biomeIndex = -1; run.depth = 0;
    pendingRoom = -1; pendingPortal = -1; pendingExit = -1; wipeTick = 0;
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
    timeTicks: 0, kills: 0,
    banked: 0,            // cells banked by this run
    lostCells: 0,         // cells lost at death (death screen)
    dead: false, won: false, deathTicks: 0,
    phase: RUN_PHASE.PLAY,
    /** 0 open .. 1 shut. */
    iris: 0,
    /** True during the wipe: no input, no damage. */
    busy: false,

    /** Generate the biome's level and enter its entrance room. */
    enterBiome(biomeId) {
      leaveRoom();
      world.setRoom(null);
      const levelSeed = hash2i(run.seed | 0, run.biomesEntered * 7919 + 1);
      const level = deps.generateLevel(biomeId, levelSeed, meta.runes | 0);
      if (!level || !level.rooms || level.rooms.length === 0) throw new Error('run.enterBiome: generateLevel("' + biomeId + '") returned no rooms');
      run.level = level; run.room = null; run.roomIndex = -1;
      run.biomeId = biomeId;
      run.biomeIndex = BIOME_IDS.indexOf(biomeId);
      const g = WORLD_GRAPH_DEF[biomeId];
      run.depth = g ? g.depth : run.biomesEntered;
      run.biomesEntered++;
      if (hooks.onBiome) hooks.onBiome(level, biomeId);
      if (bus) bus.emit(EVENT.BIOME_ENTER, run.biomeIndex, run.depth, 0, 0);
      const en = level.entrance || { room: 0, portal: 0 };
      run.enterRoom(en.room, en.portal);
      save.write('run', run.serialize());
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
      run.room = room; run.roomIndex = roomIndex;
      world.setRoom(room);

      let x, y, facing = 1;
      const p = room.portals ? room.portals[portalIndex] : null;
      if (p) {
        anchorPos(p, units, pos2);
        facing = p.side === 'R' ? -1 : 1;
        x = pos2[0] + facing * RUN_TUNE.portalInset; y = pos2[1];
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
      if (spawnedHere === 0 && world.hostileCount() === 0) st.cleared = true;

      if (bus) bus.emit(EVENT.ROOM_ENTER, roomIndex, portalIndex < 0 ? 0 : portalIndex, 0, 0);
      run.phase = RUN_PHASE.IRIS_OPEN; wipeTick = 0; run.iris = 1; run.busy = true;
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
      if (run.won) return;
      run.timeTicks++;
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
      run.enterBiome(to);
      return true;
    },

    win() {
      if (run.won || run.dead) return;
      run.enterPassage();
      run.won = true; run.busy = false; run.phase = RUN_PHASE.PLAY; run.iris = 0;
      meta.recordRun({ died: false, won: true, timeTicks: run.timeTicks, depth: run.depth + 1, kills: run.kills });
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
      meta.recordRun({ died: true, won: false, timeTicks: run.timeTicks, depth: run.depth, kills: run.kills });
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

    /** What pv.run holds (SYNTHESIS 1.10): written when a biome is entered, cleared on death and win. */
    serialize() {
      return {
        seed: run.seed, biomeId: run.biomeId, biomesEntered: run.biomesEntered,
        cells: run.cells, gold: run.gold, scrolls: [run.scrolls[0], run.scrolls[1], run.scrolls[2]],
        flask: run.flask, timeTicks: run.timeTicks, kills: run.kills, banked: run.banked,
      };
    },
  };

  resetCounters();
  world.onKill = onKill;
  if (interact) { interact.onPortal = run.usePortal; interact.portalLocked = run.portalLocked; }
  return run;
}

/**
 * Rebuild a run from run.serialize() output. The biome is generated again from the same seed
 * and entered at its entrance; room states inside the biome are not kept.
 * Returns null when the object is not a usable save.
 */
export function restoreRun(obj, meta, deps) {
  if (!obj || typeof obj !== 'object' || typeof obj.seed !== 'number' || typeof obj.biomeId !== 'string' || !WORLD_GRAPH_DEF[obj.biomeId]) return null;
  const run = createRun(obj.seed, meta, deps);
  const n = (v) => (typeof v === 'number' && isFinite(v) && v > 0 ? Math.floor(v) : 0);
  run.biomesEntered = Math.max(0, n(obj.biomesEntered) - 1);
  run.enterBiome(obj.biomeId);
  run.cells = n(obj.cells); run.gold = n(obj.gold);
  if (Array.isArray(obj.scrolls)) for (let i = 0; i < 3; i++) run.scrolls[i] = n(obj.scrolls[i]);
  run.flask = Math.min(run.flaskMax, n(obj.flask));
  run.timeTicks = n(obj.timeTicks); run.kills = n(obj.kills); run.banked = n(obj.banked);
  return run;
}

