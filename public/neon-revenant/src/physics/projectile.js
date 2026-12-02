// physics/projectile.js (lane H)
// Point projectiles with a small radius against entities. Each tick the path is one segment:
// rayDDA against the tiles (exact at any speed) and a segment query against the spatial grid.

import { POOLS } from '../config.js';

const MAX_KINDS = 32;
const MAX_CAND = 16;
const HIT_SLOTS = 8; // entity ids a piercing projectile remembers; the oldest is forgotten first

/**
 * @typedef {object} Projectiles  SoA store. Index = projectile id.
 * @property {number} capacity
 * @property {number} count          high-water mark
 * @property {number} active         live projectiles
 * @property {Float32Array} x        centre, world px
 * @property {Float32Array} y
 * @property {Float32Array} vx       px/s
 * @property {Float32Array} vy
 * @property {Uint8Array} kind
 * @property {Uint8Array} team       contracts.TEAM
 * @property {Float32Array} damage
 * @property {Int32Array} owner      entity id that fired it (never hit), or -1
 * @property {Float32Array} life     seconds left
 * @property {Uint8Array} alive
 * @property {Uint8Array|null} entityTeam  optional: team per entity id; same-team entities are skipped
 * @property {number} hitNX          tile hit normal during onHitTile (x right, y up)
 * @property {number} hitNY
 */

/**
 * @param {number} [capacity]
 * @returns {Projectiles}
 */
export function createProjectiles(capacity = POOLS.projectiles) {
  const x = new Float32Array(capacity), y = new Float32Array(capacity);
  const vx = new Float32Array(capacity), vy = new Float32Array(capacity);
  const kind = new Uint8Array(capacity), team = new Uint8Array(capacity);
  const damage = new Float32Array(capacity), life = new Float32Array(capacity);
  const owner = new Int32Array(capacity);
  const hitIds = new Int32Array(capacity * HIT_SLOTS); // per projectile: entities already hit (ring)
  const hitN = new Uint8Array(capacity);               // hits recorded; wraps inside HIT_SLOTS..2*HIT_SLOTS-1 when full
  const gen = new Uint32Array(capacity);               // bumped on every spawn into the slot
  const alive = new Uint8Array(capacity);
  const free = new Int32Array(capacity);
  let freeN = 0;

  // per-kind tuning
  const kRadius = new Float32Array(MAX_KINDS).fill(2);
  const kGravity = new Float32Array(MAX_KINDS);
  const kLife = new Float32Array(MAX_KINDS).fill(3);
  const kPierce = new Uint8Array(MAX_KINDS);

  const hit = new Float32Array(4);
  const candId = new Int32Array(MAX_CAND), candT = new Float32Array(MAX_CAND);
  let candN = 0, curOwner = -1, curTeam = 0, curBase = 0, curHitN = 0;
  const curMaxT = new Float64Array(1); // a closure variable holding a double allocates on every write

  // Bound once; keeps the candidates sorted by t (nearest first).
  function collect(id, t) {
    if (id === curOwner || t > curMaxT[0]) return;
    for (let h = 0; h < curHitN; h++) if (hitIds[curBase + h] === id) return; // a pierce hits each entity once
    const et = projectiles.entityTeam;
    if (et !== null && et[id] === curTeam) return;
    if (candN === MAX_CAND) { // full: drop the farthest, or this one if it is farther
      if (candT[MAX_CAND - 1] <= t) return;
      candN--;
    }
    let i = candN++;
    while (i > 0 && candT[i - 1] > t) { candT[i] = candT[i - 1]; candId[i] = candId[i - 1]; i--; }
    candT[i] = t; candId[i] = id;
  }

  const projectiles = {
    capacity, count: 0, active: 0,
    x, y, vx, vy, kind, team, damage, owner, life, alive,
    entityTeam: null,
    hitNX: 0, hitNY: 0,

    /**
     * Tuning for a kind (0..31). Defaults: radius 2 px, no gravity, life 3 s, no pierce.
     * @param {{radius?:number, gravity?:number, life?:number, pierce?:boolean}} def
     */
    defineKind(k, def) {
      if (def.radius !== undefined) kRadius[k] = def.radius;
      if (def.gravity !== undefined) kGravity[k] = def.gravity;
      if (def.life !== undefined) kLife[k] = def.life;
      if (def.pierce !== undefined) kPierce[k] = def.pierce ? 1 : 0;
    },

    /** @returns {number} id, or -1 when the pool is full */
    spawn(k, px, py, pvx, pvy, t, dmg, ownerId) {
      let id;
      if (freeN > 0) id = free[--freeN];
      else if (projectiles.count < capacity) id = projectiles.count++;
      else return -1;
      kind[id] = k; x[id] = px; y[id] = py; vx[id] = pvx; vy[id] = pvy;
      team[id] = t; damage[id] = dmg; owner[id] = ownerId; hitN[id] = 0; gen[id]++;
      life[id] = kLife[k & (MAX_KINDS - 1)]; alive[id] = 1;
      projectiles.active++;
      return id;
    },

    kill(id) {
      if (id < 0 || id >= capacity || !alive[id]) return;
      alive[id] = 0;
      free[freeN++] = id;
      projectiles.active--;
    },

    clear() {
      for (let i = 0; i < projectiles.count; i++) alive[i] = 0;
      projectiles.count = 0; projectiles.active = 0; freeN = 0;
    },

    /**
     * Advances every projectile by dt.
     * onHitEntity(pid, eid): called for the nearest entity on the path that is not the owner (and
     *   not on the same team when entityTeam is set). Return false to say "not a hit, keep flying"
     *   (the next entity on the path is offered). Any other return consumes the projectile, unless
     *   its kind pierces. A piercing projectile hits each entity once in its life (it remembers its
     *   last 8 hits). x[pid], y[pid] hold the impact point during the call.
     *   A callback may kill pid and spawn projectiles; one that reuses the slot is left alone until
     *   the next step.
     * onHitTile(pid, x, y): the path ended on a solid tile at (x, y); hitNX / hitNY hold the normal.
     * `tiles` or `spatial` may be null to skip that test.
     */
    step(dt, tiles, spatial, onHitEntity, onHitTile) {
      for (let i = 0; i < projectiles.count; i++) {
        if (!alive[i]) continue;
        life[i] -= dt;
        if (life[i] <= 0) { projectiles.kill(i); continue; }
        const k = kind[i] & (MAX_KINDS - 1);
        if (kGravity[k] !== 0) vy[i] += kGravity[k] * dt;
        const x0 = x[i], y0 = y[i];
        const x1 = x0 + vx[i] * dt, y1 = y0 + vy[i] * dt;

        let tTile = 2;
        if (tiles && tiles.rayDDA(x0, y0, x1, y1, hit)) tTile = tiles.hitT;

        let consumed = false;
        const g = gen[i];
        if (spatial) {
          candN = 0; curOwner = owner[i]; curTeam = team[i];
          curBase = i * HIT_SLOTS; curHitN = hitN[i] < HIT_SLOTS ? hitN[i] : HIT_SLOTS;
          curMaxT[0] = tTile < 1 ? tTile : 1;
          spatial.querySegment(x0, y0, x1, y1, kRadius[k], collect);
          const n = candN; // the callback may spawn or run queries, so read the list by index
          for (let c = 0; c < n && alive[i] && gen[i] === g; c++) {
            const eid = candId[c], t = candT[c];
            x[i] = x0 + (x1 - x0) * t; y[i] = y0 + (y1 - y0) * t;
            if (onHitEntity && onHitEntity(i, eid) === false) continue;
            if (!alive[i] || gen[i] !== g) break;
            if (kPierce[k]) {
              const hn = hitN[i];
              hitIds[i * HIT_SLOTS + hn % HIT_SLOTS] = eid;
              hitN[i] = hn + 1 < 2 * HIT_SLOTS ? hn + 1 : HIT_SLOTS; // full ring: keep overwriting the oldest
              continue;
            }
            consumed = true;
            break;
          }
        }
        if (!alive[i] || gen[i] !== g) continue; // killed inside a callback (the slot may hold a new projectile)
        if (consumed) { projectiles.kill(i); continue; }
        if (tTile <= 1) {
          x[i] = hit[0]; y[i] = hit[1];
          projectiles.hitNX = hit[2]; projectiles.hitNY = hit[3];
          if (onHitTile) onHitTile(i, hit[0], hit[1]);
          if (alive[i] && gen[i] === g) projectiles.kill(i);
          continue;
        }
        x[i] = x1; y[i] = y1;
      }
    },
  };
  return projectiles;
}
