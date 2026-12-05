// game/world.js: the entity store. Lane L.
//
// One fixed-capacity table of entities (player, enemies, bosses, turrets, props). An id is a
// slot index and stays valid until destroy(); slots are reused through a free list. Nothing
// here allocates after createWorld().
//
// Per entity: kind (ENTITY), team (TEAM), actorId (physics/actor.js id or -1), hp, maxHp, a
// hurtbox (x, y = bottom centre in world px; w, h), flags (WFLAG), spawnIndex (index into
// room.spawns, or -1) and `data` (a free int for the owner). `world.refs[id]` holds one object
// per entity for the owner lane (animator, enemy def); the world never reads it.
//
// Pickups, interactables and projectiles keep their own pools (game/pickups.js,
// game/interact.js, physics/projectile.js). They hang off the world as world.pickups,
// world.interact and world.projectiles so one object reaches all of them.
//
// Room state for backtracking (G3): setRoom(room) binds the loaded room. kill() then records the
// death in room.state (kills, dead[spawnIndex]) so run.enterRoom() does not respawn it.

import { POOLS } from '../config.js';
import { ENTITY, TEAM, EVENT } from '../contracts.js';

/** Bits of world.flags[id]. */
export const WFLAG = Object.freeze({ ELITE: 1, INVULNERABLE: 2, NO_DROP: 4, EXPLOSIVE: 8 });

const KIND_COUNT = 8;

/**
 * Fill in the fields this lane keeps on room.state. Lane K creates
 * { visited, cleared, kills, opened, decals }; this adds the per-index lists.
 * Called at room swaps only.
 */
export function ensureRoomState(room) {
  let s = room.state;
  if (!s || typeof s !== 'object') s = room.state = {};
  if (typeof s.visited !== 'boolean') s.visited = false;
  if (typeof s.cleared !== 'boolean') s.cleared = false;
  if (typeof s.kills !== 'number') s.kills = 0;
  if (!Array.isArray(s.dead)) s.dead = [];          // by index into room.spawns: 1 = killed
  if (!Array.isArray(s.used)) s.used = [];          // by interactable slot: 1 = opened, read or destroyed
  if (!Array.isArray(s.looted)) s.looted = [];      // by index into room.loot: 1 = placed once already
  if (!Array.isArray(s.pickups)) s.pickups = [];    // flat [kind, amount, x, y, ...] left on the floor
  return s;
}

/**
 * @param {number} [capacity]  default config.POOLS.entities (512)
 * @param {{bus?: {emit: Function}}} [opts]
 */
export function createWorld(capacity = POOLS.entities, opts) {
  const bus = (opts && opts.bus) || null;
  const alive = new Uint8Array(capacity);
  const kind = new Uint8Array(capacity);
  const team = new Uint8Array(capacity);
  const flags = new Uint8Array(capacity);
  const actorId = new Int32Array(capacity).fill(-1);
  const hp = new Float32Array(capacity);
  const maxHp = new Float32Array(capacity);
  const x = new Float32Array(capacity);
  const y = new Float32Array(capacity);
  const w = new Float32Array(capacity);
  const h = new Float32Array(capacity);
  const spawnIndex = new Int16Array(capacity).fill(-1);
  const data = new Int32Array(capacity);
  const refs = new Array(capacity).fill(null);
  const freeList = new Int32Array(capacity);
  const kindCount = new Int32Array(KIND_COUNT);
  let freeCount = 0;
  let high = 0;                 // one past the highest slot ever used

  const world = {
    capacity,
    alive, kind, team, flags, actorId, hp, maxHp, x, y, w, h, spawnIndex, data, refs,
    bus,
    /** Live entities. */
    count: 0,
    /** create() calls refused because the table was full. */
    dropped: 0,
    /** Id of the player entity, or -1. Set by create(ENTITY.PLAYER, ...). */
    playerId: -1,
    /** The loaded room (run.enterRoom sets it) and its state object. */
    room: null,
    roomState: null,
    /** Other pools, attached by their creators. */
    pickups: null,
    interact: null,
    projectiles: null,
    /**
     * Called from kill() before the slot is freed: (id, kind, isElite, x, y, killerId).
     * One owner: game/run.js sets it (counts, room state, drops).
     */
    onKill: null,

    /** One past the highest slot in use; loops over all entities run 0 .. high - 1 and test alive[]. */
    get high() { return high; },

    /** @returns {number} id, or -1 when the table is full */
    create(k, t, actor) {
      let id;
      if (freeCount > 0) id = freeList[--freeCount];
      else if (high < capacity) id = high++;
      else { world.dropped++; return -1; }
      alive[id] = 1; kind[id] = k; team[id] = t; flags[id] = 0;
      actorId[id] = actor === undefined ? -1 : actor;
      hp[id] = 1; maxHp[id] = 1; x[id] = 0; y[id] = 0; w[id] = 0; h[id] = 0;
      spawnIndex[id] = -1; data[id] = 0; refs[id] = null;
      world.count++;
      if (k < KIND_COUNT) kindCount[k]++;
      if (k === ENTITY.PLAYER) world.playerId = id;
      return id;
    },

    /** create() plus position, hurtbox and health; emits SPAWN. (x, y) is the bottom centre. */
    spawn(k, t, px, py, bw, bh, health, actor) {
      const id = world.create(k, t, actor);
      if (id < 0) return -1;
      x[id] = px; y[id] = py; w[id] = bw; h[id] = bh;
      hp[id] = health; maxHp[id] = health;
      if (bus) bus.emit(EVENT.SPAWN, id, k, px, py);
      return id;
    },

    /** Free the slot now. No events, no room state. */
    destroy(id) {
      if (id < 0 || id >= capacity || !alive[id]) return;
      alive[id] = 0;
      const k = kind[id];
      if (k < KIND_COUNT) kindCount[k]--;
      refs[id] = null; actorId[id] = -1; spawnIndex[id] = -1;
      world.count--;
      if (id === world.playerId) world.playerId = -1;
      freeList[freeCount++] = id;
    },

    /**
     * An entity died in play: record it in the room state, tell the run (onKill), emit KILL and
     * DESPAWN, free the slot. The caller frees its own actor and animator.
     */
    kill(id, killerId) {
      if (id < 0 || id >= capacity || !alive[id]) return;
      const k = kind[id];
      const elite = (flags[id] & WFLAG.ELITE) ? 1 : 0;
      const st = world.roomState;
      if (st && k !== ENTITY.PLAYER) {
        if (k === ENTITY.ENEMY || k === ENTITY.BOSS || k === ENTITY.TURRET) st.kills++;
        const si = spawnIndex[id];
        if (si >= 0) st.dead[si] = 1;
      }
      const killer = killerId === undefined ? -1 : killerId;
      if (world.onKill) world.onKill(id, k, elite, x[id], y[id], killer);
      if (bus) {
        bus.emit(EVENT.KILL, killer, id, elite, k);
        bus.emit(EVENT.DESPAWN, id, k, x[id], y[id]);
      }
      world.destroy(id);
    },

    isAlive(id) { return id >= 0 && id < capacity && alive[id] === 1; },

    /** Live entities of one kind. */
    countOf(k) { return k < KIND_COUNT ? kindCount[k] : 0; },

    /** Live things the player has to kill to clear a room. */
    hostileCount() { return kindCount[ENTITY.ENEMY] + kindCount[ENTITY.BOSS] + kindCount[ENTITY.TURRET]; },

    /** fn(id) for every live entity of the kind. fn may kill or destroy the entity it was given. */
    forEach(k, fn) {
      for (let id = 0; id < high; id++) if (alive[id] && kind[id] === k) fn(id);
    },

    /** fn(id) for every live entity whose hurtbox touches the circle. Linear scan. */
    forEachInRadius(cx, cy, r, fn) {
      for (let id = 0; id < high; id++) {
        if (!alive[id]) continue;
        const hw = w[id] * 0.5;
        const nx = cx < x[id] - hw ? x[id] - hw : (cx > x[id] + hw ? x[id] + hw : cx);
        const top = y[id] - h[id];
        const ny = cy < top ? top : (cy > y[id] ? y[id] : cy);
        const dx = cx - nx, dy = cy - ny;
        if (dx * dx + dy * dy <= r * r) fn(id);
      }
    },

    /** Bind the loaded room; kill() writes into its state from now on. Pass null to unbind. */
    setRoom(room) {
      world.room = room || null;
      world.roomState = room ? ensureRoomState(room) : null;
    },

    /**
     * Free every entity except the player (room swap). No events. fn(id), when given, runs
     * first for each one so the caller can free its actor and animator.
     */
    clearRoom(fn) {
      for (let id = 0; id < high; id++) {
        if (!alive[id] || kind[id] === ENTITY.PLAYER) continue;
        if (fn) fn(id);
        world.destroy(id);
      }
    },

    /** Free everything, the player too. */
    clear() {
      for (let id = 0; id < high; id++) if (alive[id]) world.destroy(id);
      freeCount = 0; high = 0; world.count = 0; world.playerId = -1;
      kindCount.fill(0);
    },
  };
  return world;
}

export { ENTITY, TEAM };
