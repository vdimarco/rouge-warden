// Projectiles: tracking shots always reach their target unless it turns untargetable or dies;
// free shots sweep a capsule from the old to the new point each tick, so they never tunnel;
// arc shots fly to a fixed point and act on landing. Each shot keeps a hit set (max 16 units).
// Zones with blocksProjectiles stop enemy shots that cross their wall.
// Source: research/engine.md 7; Christer Ericson, "Real-Time Collision Detection" (swept tests).
import { MASK, FLAG, DMG, kindOk } from './world.js';
import { pushDamage, DTYPE } from './combat.js';
import { EV, takeEvent } from './evpool.js';
import { atan2Q } from './trig.js';

export const PKIND = Object.freeze({ tracking: 1, free: 2, arc: 3 });
const HITS = 16;
export const REL = Object.freeze({ enemy: 1, ally: 2, any: 3 });

export function createProjectileStore(cap) {
  return {
    hits: new Int32Array(cap * HITS),
    onHit: new Array(cap).fill(null),
    onEnd: new Array(cap).fill(null),
    out: new Int32Array(cap),
    seg: new Float64Array(4), // x0, z0, x1, z1 of this tick's step, read by blockedSeg
  };
}

// spec: { kind, owner, team, target, x, z, dx, dz, tx, tz, speed, radius, range, pierce,
//         damage, dtype, flags, onHit, onEnd, rel, kinds, ability, rank, value }
export function spawnProjectile(ctx, spec) {
  const w = ctx.world, f = w.f;
  const owner = spec.owner !== undefined && w.alive(spec.owner) ? spec.owner : -1;
  const oi = owner >= 0 ? w.idx(owner) : -1;
  const team = spec.team !== undefined ? spec.team : oi >= 0 ? f.team[oi] : 0;
  const kind = typeof spec.kind === 'number' ? spec.kind : PKIND[spec.kind || 'free'];
  const id = w.spawn(0, null); // fields set here: an options object would be a new object per shot
  if (id < 0) return -1;
  const i = w.idx(id);
  // start point: the spec's, else the owner's. Written straight to the arrays: a value that is either a
  // spec number or an array number would be boxed.
  if (spec.x !== undefined) f.x[i] = spec.x; else f.x[i] = f.x[oi];
  if (spec.z !== undefined) f.z[i] = spec.z; else f.z[i] = f.z[oi];
  const x = f.x[i], z = f.z[i];
  f.px[i] = x; f.pz[i] = z; f.team[i] = team; f.mask[i] = MASK.PROJECTILE; f.radius[i] = spec.radius || 0.2;
  f.owner[i] = owner;
  f.pKind[i] = kind;
  f.pSpeed[i] = spec.speed || 18;
  f.pLeft[i] = spec.range || 30;
  f.pPierce[i] = spec.pierce === undefined ? 0 : spec.pierce;
  f.pHitN[i] = 0;
  f.pDamage[i] = spec.damage || 0;
  f.pDtype[i] = typeof spec.dtype === 'number' ? spec.dtype : DTYPE[spec.dtype || 'steel'];
  f.pRel[i] = spec.rel || REL.enemy;
  f.pMask[i] = spec.kinds || MASK.UNIT; // structures only when named (kindOk)
  f.pAb[i] = spec.ability === undefined ? -1 : spec.ability;
  f.pRank[i] = spec.rank || 1;
  f.ordSlot[i] = spec.flags | 0; // damage flags ride in a spare field
  f.hpMax[i] = spec.value || 0; // status value for onHit effects
  ctx.proj.onHit[i] = spec.onHit || null;
  ctx.proj.onEnd[i] = spec.onEnd || null;
  if (kind === PKIND.tracking) {
    f.target[i] = spec.target;
    const ti = w.idx(spec.target);
    f.pTx[i] = f.x[ti]; f.pTz[i] = f.z[ti];
  } else if (kind === PKIND.arc) {
    f.pTx[i] = spec.tx; f.pTz[i] = spec.tz;
    const d = Math.sqrt((spec.tx - x) * (spec.tx - x) + (spec.tz - z) * (spec.tz - z));
    f.pArcT[i] = Math.max(1, Math.ceil(d / f.pSpeed[i] * 30 - 1e-9));
    f.vx[i] = (spec.tx - x) / f.pArcT[i] * 30; f.vz[i] = (spec.tz - z) / f.pArcT[i] * 30;
  } else {
    let dx = spec.dx, dz = spec.dz;
    if (dx === undefined) { dx = spec.tx - x; dz = spec.tz - z; }
    const l = Math.sqrt(dx * dx + dz * dz) || 1;
    f.vx[i] = dx / l * f.pSpeed[i]; f.vz[i] = dz / l * f.pSpeed[i];
  }
  const ev = takeEvent(ctx.evp, EV.projectile);
  ev.id = id; ev.kind = kind; ev.owner = owner; ev.x = x; ev.z = z;
  ctx.events.emit('projectile', ev);
  return id;
}

// Attack shot from unit i at unit j: a tracking shot, as spawnProjectile makes from the spec
// { kind: tracking, owner: i, target: j, speed: projSpeed, damage: amount, dtype: steel,
//   flags: ATTACK, radius: 0.15 }, with the fields written straight from the unit arrays.
// Every attack of a ranged unit comes here, a few times a tick: V8 optimizes it late in a match,
// and until then each float read from a spec object or an array is a new heap number.
export function spawnAttackShot(ctx, i, j, amount) {
  const w = ctx.world, f = w.f, P = ctx.proj;
  const id = w.spawn(0, null);
  if (id < 0) return -1;
  const s = w.idx(id), owner = w.id(i), x = f.x[i], z = f.z[i];
  f.x[s] = x; f.z[s] = z; f.px[s] = x; f.pz[s] = z;
  f.team[s] = f.team[i]; f.mask[s] = MASK.PROJECTILE; f.radius[s] = 0.15;
  f.owner[s] = owner;
  f.pKind[s] = PKIND.tracking;
  f.pSpeed[s] = f.projSpeed[i] || 18;
  f.pLeft[s] = 30;
  f.pPierce[s] = 0;
  f.pHitN[s] = 0;
  f.pDamage[s] = amount || 0;
  f.pDtype[s] = DTYPE.steel;
  f.pRel[s] = REL.enemy;
  f.pMask[s] = MASK.UNIT;
  f.pAb[s] = -1;
  f.pRank[s] = 1;
  f.ordSlot[s] = DMG.ATTACK;
  f.hpMax[s] = 0;
  P.onHit[s] = null; P.onEnd[s] = null;
  f.target[s] = w.id(j);
  f.pTx[s] = f.x[j]; f.pTz[s] = f.z[j];
  const ev = takeEvent(ctx.evp, EV.projectile);
  ev.id = id; ev.kind = PKIND.tracking; ev.owner = owner; ev.x = x; ev.z = z;
  ctx.events.emit('projectile', ev);
  return id;
}

function relOk(f, rel, team, j) {
  if (rel === REL.any) return true;
  const same = f.team[j] === team;
  return rel === REL.ally ? same : !same;
}

// Shot i hits unit index j at the unit's place. Takes only indices: V8 boxes double arguments of
// calls it does not inline, and this runs for every hit.
function hitUnit(ctx, i, j) {
  const w = ctx.world, f = w.f;
  const tgt = w.id(j), x = f.x[j], z = f.z[j];
  const dmg = f.pDamage[i]; // read once: each float read is a heap number until V8 optimizes this
  if (dmg > 0) pushDamage(ctx, f.owner[i], tgt, dmg, f.pDtype[i], f.ordSlot[i], f.pAb[i]);
  const fx = ctx.proj.onHit[i];
  if (fx) ctx.runAt(fx, f.owner[i], tgt, f.pRank[i], f.hpMax[i], x, z, f.vx[i], f.vz[i], f.team[i], f.pAb[i]);
  const ev = takeEvent(ctx.evp, EV.projectileHit);
  ev.id = w.id(i); ev.target = tgt; ev.x = x; ev.z = z;
  ctx.events.emit('projectileHit', ev);
}

// The shot ends where it is now (f.x[i], f.z[i]).
function end(ctx, i) {
  const fx = ctx.proj.onEnd[i];
  const f = ctx.world.f, x = f.x[i], z = f.z[i];
  if (fx) ctx.runAt(fx, f.owner[i], -1, f.pRank[i], f.hpMax[i], x, z, f.vx[i], f.vz[i], f.team[i], f.pAb[i]);
  ctx.proj.onHit[i] = null; ctx.proj.onEnd[i] = null;
  ctx.world.despawn(ctx.world.id(i));
}

// True if a blocking zone of another team has its wall between (x0,z0) and (x1,z1),
// read from ctx.proj.seg.
function blockedSeg(ctx, team) {
  const zl = ctx.blockZones, f = ctx.world.f;
  if (zl.n === 0) return false;
  const seg = ctx.proj.seg, x0 = seg[0], z0 = seg[1], x1 = seg[2], z1 = seg[3];
  for (let k = 0; k < zl.n; k++) {
    const zi = zl.idx[k];
    if (f.team[zi] === team || f.dead[zi]) continue;
    const r2 = f.radius[zi] * f.radius[zi];
    const ax = x0 - f.x[zi], az = z0 - f.z[zi], bx = x1 - f.x[zi], bz = z1 - f.z[zi];
    const a = ax * ax + az * az < r2;
    const b = bx * bx + bz * bz < r2;
    if (a !== b) return true;
  }
  return false;
}

export function stepProjectiles(ctx) {
  const w = ctx.world, f = w.f, live = w.live, n = w.count, P = ctx.proj, out = P.out, seg = P.seg, dt = ctx.dt;
  for (let k = 0; k < n; k++) {
    const i = live[k];
    if (!(f.mask[i] & MASK.PROJECTILE) || f.dead[i] || !w.isLive(i)) continue;
    const x0 = f.x[i], z0 = f.z[i];
    const kind = f.pKind[i];
    if (kind === PKIND.tracking) {
      const tgt = f.target[i];
      let live2 = w.alive(tgt);
      let j = live2 ? w.idx(tgt) : -1;
      if (live2 && (f.dead[j] || (f.flags[j] & FLAG.UNTARGETABLE))) { live2 = false; f.target[i] = -1; }
      if (live2) { f.pTx[i] = f.x[j]; f.pTz[i] = f.z[j]; }
      const dx = f.pTx[i] - x0, dz = f.pTz[i] - z0;
      const d = Math.sqrt(dx * dx + dz * dz);
      const stepLen = f.pSpeed[i] * dt;
      const reach = live2 ? f.radius[j] : 0;
      if (d - reach <= stepLen) {
        const x1 = live2 ? f.x[j] : f.pTx[i], z1 = live2 ? f.z[j] : f.pTz[i];
        seg[0] = x0; seg[1] = z0; seg[2] = x1; seg[3] = z1;
        if (blockedSeg(ctx, f.team[i])) { end(ctx, i); continue; }
        f.x[i] = x1; f.z[i] = z1;
        if (live2) hitUnit(ctx, i, j);
        end(ctx, i);
        continue;
      }
      const x1 = x0 + dx / d * stepLen, z1 = z0 + dz / d * stepLen;
      seg[0] = x0; seg[1] = z0; seg[2] = x1; seg[3] = z1;
      if (blockedSeg(ctx, f.team[i])) { end(ctx, i); continue; }
      f.vx[i] = dx / d * f.pSpeed[i]; f.vz[i] = dz / d * f.pSpeed[i];
      seg[0] = f.vx[i]; seg[1] = f.vz[i]; atan2Q(seg, 0); // same as ctx.atan2, with no boxed number
      f.yaw[i] = seg[0];
      f.x[i] = x1; f.z[i] = z1;
      continue;
    }
    if (kind === PKIND.arc) {
      const x1 = x0 + f.vx[i] * dt, z1 = z0 + f.vz[i] * dt;
      seg[0] = x0; seg[1] = z0; seg[2] = x1; seg[3] = z1;
      if (blockedSeg(ctx, f.team[i])) { end(ctx, i); continue; }
      f.x[i] = x1; f.z[i] = z1;
      if (--f.pArcT[i] <= 0) {
        f.x[i] = f.pTx[i]; f.z[i] = f.pTz[i];
        if (ctx.proj.onHit[i]) ctx.runAt(ctx.proj.onHit[i], f.owner[i], -1, f.pRank[i], f.hpMax[i], f.x[i], f.z[i], f.vx[i], f.vz[i], f.team[i], f.pAb[i]);
        ctx.proj.onHit[i] = null;
        end(ctx, i);
      }
      continue;
    }
    // free: sweep the capsule
    const sp = f.pSpeed[i] * dt;
    const len = sp < f.pLeft[i] ? sp : f.pLeft[i];
    const x1 = x0 + f.vx[i] / f.pSpeed[i] * len, z1 = z0 + f.vz[i] / f.pSpeed[i] * len;
    let stopAt = -1;
    seg[0] = x0; seg[1] = z0; seg[2] = x1; seg[3] = z1;
    if (blockedSeg(ctx, f.team[i])) stopAt = 0;
    const hq = ctx.hash.q;
    hq[0] = x0; hq[1] = z0; hq[2] = x1; hq[3] = z1; hq[4] = f.radius[i] * 2;
    const m = ctx.hash.queryRayQ(f.pMask[i], out);
    const team = f.team[i], rel = f.pRel[i], hb = i * HITS;
    for (let q = 0; q < m && stopAt < 0; q++) {
      const j = out[q];
      if ((f.flags[j] & FLAG.UNTARGETABLE) || !kindOk(f.mask[j], f.pMask[i])) continue;
      if (!relOk(f, rel, team, j)) continue;
      let seen = false;
      for (let h = 0; h < f.pHitN[i]; h++) if (P.hits[hb + h] === j) { seen = true; break; }
      if (seen) continue;
      if (f.pHitN[i] < HITS) P.hits[hb + f.pHitN[i]++] = j;
      hitUnit(ctx, i, j);
      if (--f.pPierce[i] < 0) stopAt = 1;
    }
    if (stopAt === 0) { end(ctx, i); continue; }
    f.x[i] = x1; f.z[i] = z1;
    f.pLeft[i] -= len;
    if (stopAt === 1 || f.pLeft[i] <= 1e-9) end(ctx, i);
  }
}
