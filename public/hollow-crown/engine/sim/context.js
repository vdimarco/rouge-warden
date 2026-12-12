// The sim context and the fixed system order of one tick (research/engine.md 3):
// commands, AI think, orders and casts, attacks, statuses and delayed effects, stats, movement,
// zones and projectiles, damage, stats again, vision (10 Hz), timed lives, then spawns and despawns.
import { CONFIG, createRng, createEvents, sinT, cosT, atan2T, wrapAngle, prdChance } from '../core/index.js';
import { createWorld, MASK } from './world.js';
import { createHash } from './hash.js';
import { createStatStore, resetBase, recompute, stepStats, STAT, NS } from './stats.js';
import { createStatusStore, stepStatuses, SLOTS } from './status.js';
import { createDamageQueue, resolveDamage, stepAttacks } from './combat.js';
import { createProjectileStore, spawnAttackShot, stepProjectiles } from './projectile.js';
import { loadAbilities, createEffectState, createAbilityStore, runFrom, runAt, stepDelays, stepZones, setAbility, SLOT_COUNT } from './ability.js';
import { stepOrders, command } from './orders.js';
import { createMoveState, stepMovement } from './move.js';
import { createVision, stepVision } from './vision.js';
import { EV, takeEvent, createEventPool, swapEventPool } from './evpool.js';

// opts: { level, content: { abilities, statuses, kinds } or a loaded table, seed, nav, path, flow, hooks, cap, map }
// nav (optional): { walkable(cx, cy, r), cell } as in nav/grid.js. Without it only the map edge blocks.
// path (optional): a pathfinder from nav/astar.js ({ request, step, result }).
// flow (optional): { sample(field, x, z, out) -> [dx, dz] } for lane orders.
export function createSimContext(opts = {}) {
  const cap = opts.cap || CONFIG.maxEntities;
  const map = opts.map || (opts.level && opts.level.size ? { w: opts.level.size[0], h: opts.level.size[1] } : CONFIG.map);
  const content = opts.content || {};
  const table = content.list && content.statuses ? content : loadAbilities({ abilities: content.abilities || [], statuses: content.statuses || [], kinds: content.kinds });
  const world = createWorld(cap);
  const rng = createRng(opts.seed === undefined ? 1 : opts.seed);
  const ctx = {
    world, level: opts.level || null, content, seed: rng.seed, rng, rngSim: rng.stream('sim'),
    nav: opts.nav || null, path: opts.path || null, flow: opts.flow || null,
    hooks: opts.hooks || {}, events: createEvents(), evp: createEventPool(),
    tick: 0, dt: CONFIG.dt, map, teams: 3,
    // statuses: the status table, as ARCHITECTURE 2.8 names it; statusDefs is the same object.
    abilities: table, statuses: table.statuses, statusDefs: table.statuses,
    hash: createHash(map.w, map.h, CONFIG.hashCell, cap), hashTick: -1, hashVersion: -1,
    stats: createStatStore(cap), status: createStatusStore(cap), dq: createDamageQueue(),
    proj: createProjectileStore(cap), fx: createEffectState(cap), ab: createAbilityStore(cap),
    move: createMoveState(cap), vision: createVision(map.w, map.h),
    channeling: new Uint8Array(cap), queues: new Array(cap).fill(null),
    blockZones: { idx: new Int32Array(256), n: 0 },
    acqOut: new Int32Array(cap), acqR: new Float64Array(2), chainHit: new Int32Array(cap), // acqR: search reach for hooks.acquire
    tmpOpts: { duration: undefined, value: 0, rank: 1, shield: undefined, ticks: undefined },
    tmpProj: {}, tmpXZ: new Float64Array(2), xz: new Float64Array(2),
    counters: { kills: 0, casts: 0 },
    commands: [],
    kinds: new Map(), kindList: [],
    sin: sinT, cos: cosT, atan2: atan2T, wrap: wrapAngle, prd: prdChance,
  };
  for (const name in content.kinds || {}) addKind(ctx, name, content.kinds[name]);
  const navCell = ctx.nav ? (ctx.nav.navCell || ctx.nav.cell || CONFIG.navCell) : CONFIG.navCell;
  ctx.blocked = (x, z, r) => {
    if (x < r || z < r || x > map.w - r || z > map.h - r) return true;
    return ctx.nav ? !ctx.nav.walkable(Math.floor(x / navCell), Math.floor(z / navCell), r) : false;
  };
  // The same test for unit index i at (ctx.xz[0], ctx.xz[1]), used by the hot movement loops.
  // The point comes in a scratch array and the unit by index, so no double is boxed on the call.
  // With an E6 grid (clearance, w, h, need) it reads the clearance layer itself, with the unit's
  // needed cells cached per radius; any other nav goes through walkable.
  const XZ = ctx.xz, needR = new Float64Array(cap).fill(-1), needN = new Uint8Array(cap);
  ctx.blockedI = (i) => {
    const x = XZ[0], z = XZ[1], r = world.f.radius[i];
    if (x < r || z < r || x > map.w - r || z > map.h - r) return true;
    const nav = ctx.nav;
    if (!nav) return false;
    const cx = Math.floor(x / navCell), cy = Math.floor(z / navCell);
    if (nav.clearance === undefined || nav.need === undefined) return !nav.walkable(cx, cy, r);
    if (cx < 0 || cy < 0 || cx >= nav.w || cy >= nav.h) return true;
    if (needR[i] !== r) { needR[i] = r; needN[i] = nav.need(r); }
    return nav.clearance[cy * nav.w + cx] < needN[i];
  };
  ctx.ensureHash = () => {
    if (ctx.hashTick !== ctx.tick || ctx.hashVersion !== world.version) {
      ctx.hash.rebuild(world); ctx.hashTick = ctx.tick; ctx.hashVersion = world.version;
    }
    return ctx.hash;
  };
  ctx.runFrom = (fx, caster, target, rank, value, slot = -1, team = -1) => runFrom(ctx, fx, caster, target, rank, value, slot, team);
  ctx.runAt = (fx, caster, target, rank, value, x, z, dx, dz, team, ability) => runAt(ctx, fx, caster, target, rank, value, x, z, dx, dz, team, ability);
  ctx.spawnAttackShot = (i, j, amount) => spawnAttackShot(ctx, i, j, amount);
  ctx.spawnUnit = (kind, team, x, z) => spawnUnit(ctx, kind, team, x, z);
  ctx.issueCommand = (o) => command(ctx, o);
  if (ctx.path) ctx.requestPath = (i, x, z) => requestPath(ctx, i, x, z);
  return ctx;
}

// kind def: { mask: ['UNIT', ...] or a number, radius, mass, stats: { hpMax, ... }, abilities: [ids], projectile: { speed }, aggro }
export function addKind(ctx, name, def) {
  let mask = 0;
  if (typeof def.mask === 'number') mask = def.mask;
  else for (const m of def.mask || ['UNIT']) { if (!(m in MASK)) throw new Error(`kind ${name}: mask: unknown ${m}`); mask |= MASK[m]; }
  const base = new Float64Array(NS);
  for (const s in def.stats || {}) { if (!(s in STAT)) throw new Error(`kind ${name}: stats.${s}: unknown stat`); base[STAT[s]] = def.stats[s]; }
  const k = {
    name, index: ctx.kindList.length, mask, radius: def.radius || 0.5, mass: def.mass === undefined ? 1 : def.mass,
    stats: def.stats || {}, base, abilities: (def.abilities || []).map((a) => {
      if (!ctx.abilities.byId.has(a)) throw new Error(`kind ${name}: abilities: unknown ability ${a}`);
      return ctx.abilities.byId.get(a);
    }),
    projSpeed: def.projectile ? def.projectile.speed || 18 : 0, aggro: def.aggro || 0, src: def,
  };
  ctx.kinds.set(name, k);
  ctx.kindList.push(k);
  return k;
}

// Spawn a unit of a content kind. It joins the loops at the next commit (tick end or start).
export function spawnUnit(ctx, kind, team, x, z, extra) {
  const k = ctx.kinds.get(kind);
  if (!k) throw new Error('unknown kind ' + kind);
  const w = ctx.world, f = w.f;
  const id = w.spawn(k.index, { x, z, team, mask: k.mask, radius: k.radius, mass: k.mass });
  if (id < 0) return -1;
  const i = w.idx(id);
  resetBase(ctx, i);
  const o = i * NS;
  for (const s in k.stats) ctx.stats.base[o + STAT[s]] = k.stats[s];
  f.projSpeed[i] = k.projSpeed;
  f.aggro[i] = k.aggro;
  f.yaw[i] = f.pyaw[i] = extra && extra.yaw !== undefined ? extra.yaw : 0;
  for (let s = 0; s < SLOT_COUNT; s++) ctx.ab.def[i * SLOT_COUNT + s] = -1;
  for (let s = 0; s < k.abilities.length && s < SLOT_COUNT; s++) setAbility(ctx, id, s, k.abilities[s]);
  ctx.status.count[i] = 0;
  for (let s = i * SLOTS; s < (i + 1) * SLOTS; s++) ctx.status.def[s] = -1;
  ctx.channeling[i] = 0;
  if (ctx.queues[i]) ctx.queues[i].length = 0;
  recompute(ctx, i);
  f.hp[i] = f.hpMax[i];
  f.mana[i] = f.manaMax[i];
  if (extra) for (const key in extra) if (f[key] !== undefined) f[key][i] = extra[key];
  const ev = takeEvent(ctx.evp, EV.spawned);
  ev.id = id; ev.kind = kind; ev.team = team;
  ctx.events.emit('spawned', ev);
  return id;
}

// Ask the pathfinder for a path; movement follows straight until the result arrives.
function requestPath(ctx, i, x, z) {
  const f = ctx.world.f;
  f.pathN[i] = 0; f.pathI[i] = 0;
  const dx = x - f.x[i], dz = z - f.z[i];
  // Free the old request first, so slots are not held by replaced orders.
  if (f.pathH[i] >= 0 && ctx.path.release) ctx.path.release(f.pathH[i]);
  if (dx * dx + dz * dz < 4) { f.pathH[i] = -1; return; }
  f.pathH[i] = ctx.path.request([f.x[i], f.z[i]], [x, z], f.radius[i]);
}

function stepPaths(ctx) {
  if (!ctx.path) return;
  ctx.path.step();
  const w = ctx.world, f = w.f, live = w.live, n = w.count, P = ctx.move.paths;
  for (let k = 0; k < n; k++) {
    const i = live[k];
    if (f.pathH[i] < 0) continue;
    const h = f.pathH[i];
    if (f.dead[i]) { if (ctx.path.release) ctx.path.release(h); f.pathH[i] = -1; continue; }
    const r = ctx.path.result(h);
    // E6 slots carry status 'pending' until the search ends; they are reused, so copy then release.
    if (!r || r.status === 'pending') continue;
    f.pathH[i] = -1;
    const pts = r.points || r;
    const ok = !r.status || r.status === 'done';
    if (!ok || !pts || !pts.length) { if (ctx.path.release) ctx.path.release(h); continue; }
    // points as [x, z] pairs, {x, z} objects or a flat list (E6: flat, pointCount pairs)
    let m = 0;
    const flat = typeof pts[0] === 'number';
    const count = r.pointCount !== undefined ? r.pointCount : flat ? pts.length >> 1 : pts.length;
    for (let q = 0; q < count && m < 32; q++, m++) {
      const p = flat ? null : pts[q];
      P[i * 64 + m * 2] = flat ? pts[q * 2] : p.x !== undefined ? p.x : p[0];
      P[i * 64 + m * 2 + 1] = flat ? pts[q * 2 + 1] : p.z !== undefined ? p.z : p[1];
    }
    f.pathN[i] = m; f.pathI[i] = 0;
    if (ctx.path.release) ctx.path.release(h);
  }
}

// Timed lives: summons, zones, lights and reveals end here.
function stepLife(ctx) {
  const w = ctx.world, f = w.f, live = w.live, n = w.count;
  for (let k = 0; k < n; k++) {
    const i = live[k];
    if (f.life[i] <= 0 || f.dead[i] || !w.isLive(i)) continue;
    if (--f.life[i] === 0) {
      const ev = takeEvent(ctx.evp, EV.expired);
      ev.id = w.id(i); ev.kind = f.kind[i];
      ctx.events.emit('expired', ev);
      ctx.fx.zoneFx[i] = null;
      w.despawn(w.id(i));
    }
  }
}

// Queue a command for the next tick: { unit, type, ... } as orders.issue takes.
export function queueCommand(ctx, order) { ctx.commands.push(order); }

export function stepSim(ctx) {
  const w = ctx.world, f = w.f;
  ctx.tick++;
  w.commit();
  for (let k = 0, n = w.count; k < n; k++) { const i = w.live[k]; f.px[i] = f.x[i]; f.pz[i] = f.z[i]; f.pyaw[i] = f.yaw[i]; }
  if (ctx.commands.length) {
    for (let k = 0; k < ctx.commands.length; k++) ctx.issueCommand(ctx.commands[k]);
    ctx.commands.length = 0;
  }
  ctx.ensureHash();
  if (ctx.hooks.think) ctx.hooks.think(ctx);
  stepPaths(ctx);
  stepOrders(ctx);
  stepAttacks(ctx);
  stepStatuses(ctx);
  stepDelays(ctx);
  stepStats(ctx);
  stepMovement(ctx);
  stepZones(ctx);
  stepProjectiles(ctx);
  resolveDamage(ctx);
  stepStats(ctx);
  stepVision(ctx);
  stepLife(ctx);
  if (ctx.hooks.afterStep) ctx.hooks.afterStep(ctx);
  w.commit();
  swapEventPool(ctx.evp);
  ctx.events.flush();
}
