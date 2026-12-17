// Simulation checks for Hollow Crown (package E7): entity ids, spatial hash, crowd movement,
// projectiles, damage queue, armor, status stacking, determinism, heap growth, allocation per tick and tick time.
// Run: node qa/hollow-crown/sim.test.mjs
// The test restarts itself with --expose-gc so it can measure heap growth.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (typeof globalThis.gc !== 'function') {
  // Measure steady-state simulation heap use without Maglev's mid-tier
  // compilation during the sample. The separate early-fight process still
  // uses the runtime's default compiler for its cold-start allocation test.
  const flags = Number(process.versions.node.split('.')[0]) >= 24 ? ['--no-maglev'] : [];
  const r = spawnSync(process.execPath, [...flags, '--expose-gc', fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

const S = await import('../../public/hollow-crown/engine/sim/index.js');
const { createRng } = await import('../../public/hollow-crown/engine/core/index.js');
const {
  createSimContext, stepSim, spawnUnit, createWorld, createHash, MASK, FLAG, issue,
  queueDamage, resolveDamage, armorMult, applyStatus, dispel, hasFlag, statusCount, spawnProjectile,
  stateHash, createReplay, revive,
} = S;

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// ---------- shared test content ----------
const STATUSES = [
  { id: 'slow', duration: 2, stack: 'strongest', dispel: 'basic', debuff: true, mods: [{ stat: 'speed', pct: '-value' }] },
  { id: 'stun', duration: 1, stack: 'strongest', dispel: 'strong', debuff: true, flags: ['STUN'] },
  { id: 'burn', duration: 3, stack: 'refresh', dispel: 'basic', debuff: true, tickEvery: 1, onTick: [{ op: 'damage', type: 'true', amount: 'value' }] },
  { id: 'chill', duration: 4, stack: 'add', maxStacks: 3, dispel: 'basic', debuff: true, mods: [{ stat: 'speed', pct: -10 }] },
  { id: 'bleed', duration: 3, stack: 'independent', dispel: 'basic', debuff: true, tickEvery: 1, onTick: [{ op: 'damage', type: 'true', amount: 'value' }] },
  { id: 'might', duration: 5, stack: 'refresh', dispel: 'basic', mods: [{ stat: 'damage', flat: 'value' }] },
  { id: 'ward', duration: 5, stack: 'refresh', dispel: 'none', mods: [{ stat: 'armor', flat: 10 }] },
  { id: 'veil', duration: 2, stack: 'refresh', dispel: 'none', flags: ['UNTARGETABLE'] },
];
const ABILITIES = [
  { id: 'bolt', slot: 'Q', target: 'direction', range: 9, castPoint: 0.2, backswing: 0.2, cooldown: 4, cost: { mana: 40 },
    effects: [{ op: 'projectile', kind: 'free', speed: 18, radius: 0.5, range: 9, pierce: 0, mask: 'enemy',
      onHit: [{ op: 'damage', type: 'arcane', amount: [60, 90, 120] }, { op: 'status', id: 'slow', duration: 1.5, value: 20 }] }] },
  { id: 'nova', slot: 'W', target: 'none', castPoint: 0.3, backswing: 0.3, cooldown: 9, cost: { mana: 70 },
    effects: [{ op: 'area', radius: 2.5, mask: 'enemy', effects: [{ op: 'damage', type: 'arcane', amount: 70 }, { op: 'status', id: 'stun', duration: 0.6 }] }] },
];
const KINDS = {
  grunt: { mask: ['UNIT', 'CREEP', 'MOVER', 'VISION'], radius: 0.5, mass: 1,
    stats: { hpMax: 420, damage: 20, atkInterval: 1.0, armor: 2, range: 1.2, speed: 4.5, vision: 8, turnRate: 12 } },
  archer: { mask: ['UNIT', 'CREEP', 'MOVER', 'VISION'], radius: 0.45, mass: 1, projectile: { speed: 18 },
    stats: { hpMax: 300, damage: 24, atkInterval: 1.2, armor: 0, range: 5.5, speed: 4.5, vision: 8, turnRate: 12 } },
  hero: { mask: ['UNIT', 'HERO', 'MOVER', 'VISION'], radius: 0.6, mass: 4, abilities: ['bolt', 'nova'],
    stats: { hpMax: 600, manaMax: 300, manaRegen: 2, hpRegen: 1.5, damage: 50, atkInterval: 1.5, armor: 3, range: 1.6, speed: 5.4, vision: 13, turnRate: 5 } },
  tower: { mask: ['UNIT', 'STRUCTURE', 'VISION'], radius: 1.5, mass: 0, projectile: { speed: 18 },
    stats: { hpMax: 1600, damage: 110, atkInterval: 1.0, armor: 10, range: 7.5, vision: 10 } },
  dummy: { mask: ['UNIT', 'MOVER'], radius: 0.5, mass: 1, stats: { hpMax: 1000, speed: 4.5, turnRate: 12 } },
};
const CONTENT = { abilities: ABILITIES, statuses: STATUSES, kinds: KINDS };
const mk = (o = {}) => createSimContext({ seed: 1, content: CONTENT, ...o });
const step = (ctx, n = 1) => { for (let i = 0; i < n; i++) stepSim(ctx); };

// Heap bytes allocated under stepSim per tick, sampled by the V8 heap profiler (64 B interval, short-lived
// objects included). Returns { perTick, top } where top lists the three largest sites.
async function sampleStep(ctx, n, before) {
  const { Session } = await import('node:inspector/promises');
  const ses = new Session(); ses.connect();
  await ses.post('HeapProfiler.enable');
  await ses.post('HeapProfiler.startSampling', { samplingInterval: 64, includeObjectsCollectedByMinorGC: true, includeObjectsCollectedByMajorGC: true });
  for (let k = 0; k < n; k++) { if (before) before(); stepSim(ctx); }
  const { profile } = await ses.post('HeapProfiler.stopSampling');
  await ses.post('HeapProfiler.disable'); ses.disconnect();
  let bytes = 0;
  const sites = new Map();
  (function walk(node, inStep) {
    const fr = node.callFrame, s = inStep || fr.functionName === 'stepSim';
    if (s && node.selfSize) {
      bytes += node.selfSize;
      const key = `${fr.functionName || '(anon)'} ${fr.url.split('/engine/')[1] || fr.url}:${fr.lineNumber + 1}`;
      sites.set(key, (sites.get(key) || 0) + node.selfSize);
    }
    for (const c of node.children) walk(c, s);
  })(profile.head, false);
  const top = [...sites].sort((a, b) => b[1] - a[1]).slice(0, +(process.env.TOP || 3)).map(([k, v]) => `${k} ${Math.round(v / n)}`).join(', ');
  return { perTick: bytes / n, top };
}

// Child mode for the early-match allocation check: a fresh process, so no earlier test has warmed the
// JIT. The fight of CR-code R0a and R0b (120 creeps with archers, 10 heroes with ranks, attack-move, no
// spawns), 300 ticks, then ticks 300 to 900 sampled.
if (process.argv.includes('--early-alloc')) {
  const ctx = mk();
  const rng = createRng(5).stream('t');
  const ids = [];
  for (let k = 0; k < 120; k++) { const team = k & 1; ids.push(spawnUnit(ctx, k % 4 === 3 ? 'archer' : 'grunt', team, 50 + rng.range(-12, 12) + (team ? 6 : -6), 64 + rng.range(-12, 12))); }
  for (let k = 0; k < 10; k++) ids.push(spawnUnit(ctx, 'hero', k & 1, 50 + (k & 1 ? 8 : -8), 56 + k * 1.6));
  ctx.world.commit();
  for (let k = 120; k < 130; k++) { S.setRank(ctx, ids[k], 0, 1); S.setRank(ctx, ids[k], 1, 1); }
  for (const id of ids) issue(ctx, id, { type: 'attackMove', x: ctx.world.f.team[ctx.world.idx(id)] ? 30 : 70, z: 64 });
  step(ctx, 300);
  const r = await sampleStep(ctx, 600);
  console.log(JSON.stringify(r));
  process.exit(0);
}

// ---------- ids ----------
test('generational ids reject stale ids', () => {
  const w = createWorld(8);
  const a = w.spawn(0, { x: 1, z: 1, mask: MASK.UNIT });
  w.commit();
  assert.ok(w.alive(a));
  w.despawn(a);
  assert.ok(!w.alive(a), 'despawned id is not alive');
  w.commit();
  const b = w.spawn(0, { x: 2, z: 2, mask: MASK.UNIT });
  w.commit();
  assert.equal(w.idx(b), w.idx(a), 'slot is reused');
  assert.notEqual(a, b);
  assert.ok(!w.alive(a), 'stale id rejected after reuse');
  assert.ok(w.alive(b));
  assert.equal(w.idx(a), w.idx(b));
  // fill to capacity: the next spawn fails cleanly
  const ids = [];
  for (let i = 0; i < 7; i++) ids.push(w.spawn(0, { mask: MASK.UNIT }));
  assert.ok(ids.every((id) => id >= 0));
  assert.equal(w.spawn(0, {}), -1);
  assert.ok(!w.alive(-1) && !w.alive(123456789));
});

test('spawn and despawn take effect at tick end', () => {
  const w = createWorld(16);
  const a = w.spawn(0, { mask: MASK.UNIT });
  let n = 0; w.each(MASK.UNIT, () => n++);
  assert.equal(n, 0, 'new entity not iterated before commit');
  w.commit();
  n = 0; w.each(MASK.UNIT, () => n++);
  assert.equal(n, 1);
  w.despawn(a);
  n = 0; w.each(MASK.UNIT, () => n++);
  assert.equal(n, 0, 'despawned entity is skipped at once');
});

// ---------- spatial hash ----------
test('hash queries equal brute force on 1000 random units', () => {
  const rng = createRng(42).stream('t');
  const w = createWorld(2048);
  const masks = [MASK.UNIT, MASK.UNIT | MASK.HERO, MASK.UNIT | MASK.CREEP, MASK.STRUCTURE];
  for (let i = 0; i < 1000; i++) {
    w.spawn(0, { x: rng.range(0, 128), z: rng.range(0, 128), radius: rng.range(0.3, 2.0), mask: masks[rng.int(0, 3)] });
  }
  w.commit();
  const h = createHash(128, 128, 4);
  h.rebuild(w);
  const out = new Int32Array(2048);
  const f = w.f;
  const live = [];
  w.each(0xffffffff, (i) => live.push(i));
  const qm = [MASK.UNIT, MASK.HERO, MASK.STRUCTURE, MASK.CREEP | MASK.HERO];
  let checks = 0;
  for (let q = 0; q < 300; q++) {
    const x = rng.range(-5, 133), z = rng.range(-5, 133), r = rng.range(0, 12), m = qm[q % 4];
    const n = h.queryCircle(x, z, r, m, out);
    const got = Array.from(out.subarray(0, n)).sort((a, b) => a - b);
    const want = live.filter((i) => (f.mask[i] & m) && Math.hypot(f.x[i] - x, f.z[i] - z) <= r + f.radius[i]);
    assert.deepEqual(got, want, 'circle query ' + q);
    checks += want.length;
  }
  for (let q = 0; q < 200; q++) {
    const x0 = rng.range(0, 128), z0 = rng.range(0, 128), x1 = rng.range(0, 128), z1 = rng.range(0, 128), wd = rng.range(0, 2);
    const m = qm[q % 4];
    const n = h.queryRay(x0, z0, x1, z1, wd, m, out);
    const got = Array.from(out.subarray(0, n)).sort((a, b) => a - b);
    const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz;
    const want = live.filter((i) => {
      if (!(f.mask[i] & m)) return false;
      let t = L2 > 0 ? ((f.x[i] - x0) * dx + (f.z[i] - z0) * dz) / L2 : 0;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(f.x[i] - (x0 + dx * t), f.z[i] - (z0 + dz * t)) <= wd / 2 + f.radius[i];
    });
    assert.deepEqual(got, want, 'ray query ' + q);
    // ray results come sorted by distance along the ray
    const ts = Array.from(out.subarray(0, n)).map((i) => (L2 > 0 ? Math.max(0, Math.min(1, ((f.x[i] - x0) * dx + (f.z[i] - z0) * dz) / L2)) : 0));
    for (let k = 1; k < ts.length; k++) assert.ok(ts[k] >= ts[k - 1] - 1e-12, 'ray order');
  }
  for (let q = 0; q < 200; q++) {
    const x = rng.range(0, 128), z = rng.range(0, 128), r = rng.range(0, 10);
    const pred = (i) => (i & 1) === 0;
    const got = h.nearest(x, z, r, pred);
    let best = -1, bd = Infinity;
    for (const i of live) {
      const d = Math.hypot(f.x[i] - x, f.z[i] - z);
      if (d <= r + f.radius[i] && pred(i)) { const e = d - f.radius[i]; if (e < bd) { bd = e; best = i; } }
    }
    assert.equal(got, best, 'nearest ' + q);
  }
  assert.ok(checks > 1000, 'queries found units');
});

// ---------- crowd ----------
function crowdCheck(ctx, ids) {
  const f = ctx.world.f;
  let worst = 0;
  for (let a = 0; a < ids.length; a++) {
    for (let b = a + 1; b < ids.length; b++) {
      const i = ctx.world.idx(ids[a]), j = ctx.world.idx(ids[b]);
      const d = Math.hypot(f.x[i] - f.x[j], f.z[i] - f.z[j]);
      const over = (f.radius[i] + f.radius[j] - d) / Math.min(f.radius[i], f.radius[j]);
      if (over > worst) worst = over;
    }
  }
  let stuck = 0;
  for (const id of ids) if (ctx.world.f.stuck[ctx.world.idx(id)] >= 30) stuck++;
  return { worst, stuck };
}

test('120 units crossing: no overlap above 5% of radius, none stuck', () => {
  const ctx = mk();
  const ids = [], goals = [];
  for (let g = 0; g < 2; g++) {
    for (let k = 0; k < 60; k++) {
      const x = (g ? 78 : 42) + (k % 6) * 1.2, z = 52 + Math.floor(k / 6) * 1.2;
      const id = spawnUnit(ctx, 'grunt', 0, x, z);
      ids.push(id); goals.push([g ? x - 30 : x + 30, z]);
    }
  }
  ctx.world.commit();
  ids.forEach((id, k) => issue(ctx, id, { type: 'move', x: goals[k][0], z: goals[k][1] }));
  step(ctx, 300);
  const { worst, stuck } = crowdCheck(ctx, ids);
  // then let the crowd settle: every unit ends near its own goal, on the far side
  step(ctx, 300);
  let far = 0, moving = 0, worstGoal = 0;
  ids.forEach((id, k) => {
    const i = ctx.world.idx(id);
    const d = Math.hypot(ctx.world.f.x[i] - goals[k][0], ctx.world.f.z[i] - goals[k][1]);
    if (d > 1.5) far++;
    if (d > worstGoal) worstGoal = d;
    if (ctx.world.f.order[i] !== 0) moving++;
  });
  const after = crowdCheck(ctx, ids);
  console.log(`     crossing at 300 ticks: worst overlap ${(worst * 100).toFixed(2)}% of radius, stuck ${stuck}`);
  console.log(`     at 600 ticks: ${moving} still moving, ${far} more than 1.5 tiles from goal, worst ${worstGoal.toFixed(2)} tiles, overlap ${(after.worst * 100).toFixed(2)}%`);
  assert.ok(worst <= 0.05, 'overlap ' + worst);
  assert.equal(stuck, 0);
  assert.equal(moving, 0, 'everyone settled');
  assert.ok(worstGoal < 4, 'every unit ends within 4 tiles of its goal');
  assert.ok(after.worst <= 0.05 && after.stuck === 0);
});

test('120 units sent to one point: no overlap above 5%, none stuck', () => {
  const ctx = mk();
  const ids = [];
  const rng = createRng(3).stream('t');
  for (let k = 0; k < 120; k++) ids.push(spawnUnit(ctx, 'grunt', 0, 64 + rng.range(-20, 20), 64 + rng.range(-20, 20)));
  ctx.world.commit();
  // spread the spawn overlap first
  step(ctx, 10);
  for (const id of ids) issue(ctx, id, { type: 'move', x: 64, z: 64 });
  step(ctx, 300);
  const { worst, stuck } = crowdCheck(ctx, ids);
  let moving = 0;
  for (const id of ids) if (ctx.world.f.order[ctx.world.idx(id)] !== 0) moving++;
  console.log(`     converge: worst overlap ${(worst * 100).toFixed(2)}% of radius, stuck ${stuck}, still ordered ${moving}`);
  assert.ok(worst <= 0.05, 'overlap ' + worst);
  assert.equal(stuck, 0);
  assert.equal(moving, 0, 'every unit settled');
});

test('walls stop movers and they slide along them', () => {
  // a stub nav grid: a wall at x in [60, 62) for z in [40, 90)
  const nav = { cell: 0.5, walkable(cx, cy, r) { const x = (cx + 0.5) * 0.5, z = (cy + 0.5) * 0.5; return !(x > 60 - r && x < 62 + r && z > 40 - r && z < 90 + r); } };
  const ctx = mk({ nav });
  const id = spawnUnit(ctx, 'grunt', 0, 55, 60);
  ctx.world.commit();
  issue(ctx, id, { type: 'move', x: 70, z: 50 });
  let minGap = Infinity;
  for (let t = 0; t < 120; t++) {
    step(ctx);
    const i = ctx.world.idx(id);
    const x = ctx.world.f.x[i], z = ctx.world.f.z[i];
    if (z > 40 && z < 90) minGap = Math.min(minGap, 60 - x);
  }
  const i = ctx.world.idx(id);
  assert.ok(ctx.world.f.x[i] < 60, 'did not pass the wall');
  assert.ok(ctx.world.f.z[i] < 59, 'slid along the wall toward the goal z');
  assert.ok(minGap >= 0.5 - 1e-9, 'kept its radius off the wall');
});

// ---------- projectiles ----------
test('the movement wall test (blockedI) matches ctx.blocked on a real E6 grid and on a stub', async () => {
  const { createNavGrid } = await import('../../public/hollow-crown/engine/nav/index.js');
  const W = 256; // 128 tiles at 0.5 per cell
  const walk = new Uint8Array(W * W).fill(1);
  const r0 = createRng(21).stream('walls');
  for (let k = 0; k < 60; k++) { // random blocked boxes
    const x0 = r0.int(0, W - 20), y0 = r0.int(0, W - 20), bw = r0.int(1, 18), bh = r0.int(1, 18);
    for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) walk[y * W + x] = 0;
  }
  const grid = createNavGrid({ w: W, h: W, navCell: 0.5, walk });
  const stub = { cell: 0.5, walkable: (cx, cy, r) => grid.walkable(cx, cy, r) }; // no clearance: the slow path
  for (const nav of [grid, stub]) {
    const ctx = mk({ nav });
    const radii = [0, 0.15, 0.45, 0.5, 0.6, 1.5, 2.2];
    const ids = radii.map((r, k) => ctx.world.spawn(0, { x: 10 + k, z: 10, radius: r }));
    let n = 0, hits = 0;
    for (let k = 0; k < 20000; k++) {
      const q = k % ids.length, i = ctx.world.idx(ids[q]);
      if (k % 997 === 0) ctx.world.f.radius[i] = radii[(q + 1) % radii.length]; // a radius change
      const x = r0.range(-2, 130), z = r0.range(-2, 130);
      ctx.xz[0] = x; ctx.xz[1] = z;
      const a = ctx.blockedI(i), b = ctx.blocked(x, z, ctx.world.f.radius[i]);
      assert.equal(a, b, `at ${x}, ${z}, r ${ctx.world.f.radius[i]}`);
      n++; if (a) hits++;
    }
    assert.ok(hits > 1000 && hits < n - 1000, 'both open and blocked points were tried: ' + hits);
  }
});

test('tracking projectiles hit a moving target', () => {
  const ctx = mk();
  const a = spawnUnit(ctx, 'archer', 0, 10, 10);
  const t = spawnUnit(ctx, 'dummy', 1, 15, 10);
  ctx.world.commit();
  issue(ctx, t, { type: 'move', x: 40, z: 25 });
  const ti = ctx.world.idx(t);
  const hp0 = ctx.world.f.hp[ti];
  const p = spawnProjectile(ctx, { kind: 'tracking', owner: a, target: t, speed: 18, damage: 50, dtype: 'true' });
  ctx.world.commit();
  let hitTick = -1;
  for (let k = 0; k < 90 && hitTick < 0; k++) { step(ctx); if (ctx.world.f.hp[ti] < hp0) hitTick = k; }
  assert.ok(hitTick > 0, 'hit');
  assert.equal(ctx.world.f.hp[ti], hp0 - 50);
  assert.ok(!ctx.world.alive(p), 'projectile gone after the hit');
});

test('tracking projectiles miss a target that turns untargetable', () => {
  const ctx = mk();
  const a = spawnUnit(ctx, 'archer', 0, 10, 10);
  const t = spawnUnit(ctx, 'dummy', 1, 18, 10);
  ctx.world.commit();
  const ti = ctx.world.idx(t);
  const p = spawnProjectile(ctx, { kind: 'tracking', owner: a, target: t, speed: 18, damage: 50, dtype: 'true' });
  ctx.world.commit();
  step(ctx, 3);
  applyStatus(ctx, t, 'veil', a);
  step(ctx, 60);
  assert.equal(ctx.world.f.hp[ti], ctx.world.f.hpMax[ti], 'no damage');
  assert.ok(!ctx.world.alive(p), 'projectile ended at the last known point');
});

test('free projectiles do not tunnel at 40 tiles/s', () => {
  let hits = 0, trials = 0, doubles = 0;
  for (let k = 0; k < 40; k++) {
    const ctx = mk();
    const a = spawnUnit(ctx, 'archer', 0, 10, 50);
    const d = 2 + k * 0.37; // the target sits at every phase of the 1.33-tile step
    const t = spawnUnit(ctx, 'dummy', 1, 10 + d, 50);
    ctx.world.commit();
    const ti = ctx.world.idx(t);
    ctx.world.f.radius[ti] = 0.2;
    spawnProjectile(ctx, { kind: 'free', owner: a, x: 10, z: 50, dx: 1, dz: 0, speed: 40, radius: 0.1, range: 30, pierce: 9, damage: 10, dtype: 'true' });
    ctx.world.commit();
    step(ctx, 30);
    trials++;
    const lost = ctx.world.f.hpMax[ti] - ctx.world.f.hp[ti];
    if (lost >= 10) hits++;
    if (lost > 10) doubles++;
  }
  assert.equal(hits, trials, 'every shot hit');
  assert.equal(doubles, 0, 'a unit is hit once per projectile');
});

// ---------- damage ----------
test('damage queue resolves in a fixed order (insertion order)', () => {
  const run = (order) => {
    const ctx = mk();
    const s1 = spawnUnit(ctx, 'grunt', 0, 10, 10), s2 = spawnUnit(ctx, 'grunt', 0, 11, 10);
    const t = spawnUnit(ctx, 'dummy', 1, 12, 10);
    ctx.world.commit();
    const ti = ctx.world.idx(t);
    ctx.world.f.hp[ti] = 100;
    const log = [];
    ctx.events.on('damaged', (e) => log.push(e.source));
    let killer = -1;
    ctx.events.on('killed', (e) => { killer = e.source; });
    for (const s of order === 'ab' ? [s1, s2] : [s2, s1]) queueDamage(ctx, { source: s, target: t, amount: 60, type: 'true' });
    resolveDamage(ctx);
    ctx.events.flush();
    return { s1, s2, killer, log };
  };
  const r1 = run('ab'), r2 = run('ab'), r3 = run('ba');
  assert.equal(r1.killer, r1.s2, 'second in queue lands the kill');
  assert.deepEqual(r1.log, [r1.s1, r1.s2]);
  assert.deepEqual(r1, r2, 'same queue, same result');
  assert.equal(r3.killer, r3.s1);
});

test('armor uses 15 / (15 + armor); arcane uses resist; true ignores both', () => {
  for (let a = 0; a <= 40; a += 0.5) assert.ok(Math.abs(armorMult(a) - 15 / (15 + a)) < 1e-12);
  assert.ok(armorMult(-5) > 1 && armorMult(-5) < 2, 'negative armor raises damage, capped below 2x');
  const ctx = mk();
  const s = spawnUnit(ctx, 'grunt', 0, 10, 10);
  const t = spawnUnit(ctx, 'dummy', 1, 12, 10);
  ctx.world.commit();
  const ti = ctx.world.idx(t);
  const f = ctx.world.f;
  // armor goes through the stat API: recompute caches the armor factor used by resolveDamage
  S.setBase(ctx, t, 'armor', 5); S.recompute(ctx, ti);
  assert.equal(f.armor[ti], 5);
  assert.equal(f.armorMul[ti], armorMult(5), 'recompute caches the armor factor');
  const hp = () => f.hp[ti];
  let h0 = hp();
  queueDamage(ctx, { source: s, target: t, amount: 100, type: 'steel' }); resolveDamage(ctx);
  assert.ok(Math.abs(h0 - hp() - 75) < 1e-9, 'steel 100 vs armor 5 = 75');
  h0 = hp();
  queueDamage(ctx, { source: s, target: t, amount: 100, type: 'arcane' }); resolveDamage(ctx);
  assert.ok(Math.abs(h0 - hp() - 85) < 1e-9, 'arcane 100 vs 15% resist = 85');
  h0 = hp();
  queueDamage(ctx, { source: s, target: t, amount: 100, type: 'true' }); resolveDamage(ctx);
  assert.ok(Math.abs(h0 - hp() - 100) < 1e-9, 'true 100 = 100');
});

test('an attack lands at 35% of the interval and repeats at the interval', () => {
  const ctx = mk();
  const a = spawnUnit(ctx, 'grunt', 0, 10, 10);
  const t = spawnUnit(ctx, 'dummy', 1, 11, 10);
  ctx.world.commit();
  issue(ctx, a, { type: 'attack', target: t });
  const ti = ctx.world.idx(t);
  const hits = [];
  let last = ctx.world.f.hp[ti];
  for (let k = 1; k <= 75; k++) { step(ctx); if (ctx.world.f.hp[ti] < last) { hits.push(k); last = ctx.world.f.hp[ti]; } }
  // interval 1.0 s = 30 ticks, windup ceil(0.35 * 30) = 11 ticks
  assert.equal(hits.length, 3);
  assert.equal(hits[1] - hits[0], 30);
  assert.ok(hits[0] >= 11 && hits[0] <= 13, 'first hit after the windup: ' + hits[0]);
});

// ---------- statuses ----------
test('status stacking follows each rule', () => {
  const ctx = mk();
  const s = spawnUnit(ctx, 'grunt', 0, 10, 10);
  const s2 = spawnUnit(ctx, 'grunt', 0, 10, 12);
  const t = spawnUnit(ctx, 'dummy', 1, 12, 10);
  ctx.world.commit();
  const ti = ctx.world.idx(t), f = ctx.world.f;
  const left = (id) => S.statusInfo(ctx, t, id);

  // refresh: one instance, timer resets, value replaced
  applyStatus(ctx, t, 'burn', s, { value: 10 });
  step(ctx, 30);
  applyStatus(ctx, t, 'burn', s2, { value: 20 });
  assert.equal(statusCount(ctx, t, 'burn'), 1);
  assert.equal(left('burn').ticks, 90);
  assert.equal(left('burn').value, 20);

  // add: stacks to maxStacks, mods scale by stacks
  const sp0 = f.speed[ti];
  for (let k = 0; k < 5; k++) applyStatus(ctx, t, 'chill', s);
  step(ctx);
  assert.equal(statusCount(ctx, t, 'chill'), 1);
  assert.equal(left('chill').stacks, 3);
  assert.ok(Math.abs(f.speed[ti] - sp0 * 0.7) < 1e-9, 'three stacks of -10% speed');

  // independent: each application is its own instance with its own timer
  applyStatus(ctx, t, 'bleed', s, { value: 5 });
  step(ctx, 15);
  applyStatus(ctx, t, 'bleed', s, { value: 5 });
  applyStatus(ctx, t, 'bleed', s2, { value: 5 });
  assert.equal(statusCount(ctx, t, 'bleed'), 3);
  step(ctx, 80);
  assert.equal(statusCount(ctx, t, 'bleed'), 2, 'first bleed ended on its own timer');

  // strongest: keeps the largest value and the longest time
  applyStatus(ctx, t, 'slow', s, { value: 20, duration: 3 });
  applyStatus(ctx, t, 'slow', s2, { value: 40, duration: 1 });
  assert.equal(statusCount(ctx, t, 'slow'), 1);
  assert.equal(left('slow').value, 40);
  assert.equal(left('slow').ticks, 90);
  applyStatus(ctx, t, 'slow', s2, { value: 10, duration: 4 });
  assert.equal(left('slow').value, 40);
  assert.equal(left('slow').ticks, 120);
});

test('status flags, periodic ticks, expiry, dispel and resistance', () => {
  const ctx = mk();
  const s = spawnUnit(ctx, 'grunt', 0, 10, 10);
  const t = spawnUnit(ctx, 'dummy', 1, 12, 10);
  ctx.world.commit();
  const ti = ctx.world.idx(t), f = ctx.world.f;
  applyStatus(ctx, t, 'stun', s, { duration: 1 });
  assert.ok(hasFlag(ctx, t, FLAG.STUN));
  step(ctx, 30);
  assert.ok(!hasFlag(ctx, t, FLAG.STUN), 'stun expired after 30 ticks');
  const hp0 = f.hp[ti];
  applyStatus(ctx, t, 'burn', s, { value: 10 });
  step(ctx, 95);
  assert.equal(hp0 - f.hp[ti], 30, 'burn ticks once per second for 3 s');
  // dispel
  applyStatus(ctx, t, 'slow', s, { value: 30 });
  applyStatus(ctx, t, 'stun', s);
  applyStatus(ctx, t, 'ward', s);
  dispel(ctx, t, 'basic');
  assert.equal(statusCount(ctx, t, 'slow'), 0);
  assert.equal(statusCount(ctx, t, 'stun'), 1, 'basic dispel keeps a strong status');
  dispel(ctx, t, 'strong');
  assert.equal(statusCount(ctx, t, 'stun'), 0);
  assert.equal(statusCount(ctx, t, 'ward'), 1, 'undispellable stays');
  // flat mods and dirty recompute
  const d0 = f.damage[ti];
  applyStatus(ctx, t, 'might', s, { value: 12 });
  step(ctx);
  assert.equal(f.damage[ti], d0 + 12);
  // status resistance shortens debuffs
  S.setBase(ctx, t, 'statusResist', 0.5);
  step(ctx);
  applyStatus(ctx, t, 'slow', s, { value: 10, duration: 2 });
  assert.equal(S.statusInfo(ctx, t, 'slow').ticks, 30);
});

// ---------- mini match: determinism, heap, tick time ----------
// Two teams, three lanes, waves every 25 s, a tower per lane per team, 10 heroes driven by a scripted
// command log (generated from its own rng and recorded as a replay).
function makeMatch(seed, log = null) {
  const flow = {
    sample(field, x, z, out) {
      const team = field >> 2, lane = field & 3;
      const laneZ = 24 + lane * 40;
      out[0] = team === 0 ? 1 : -1;
      out[1] = (laneZ - z) * 0.3;
      const l = Math.sqrt(out[0] * out[0] + out[1] * out[1]);
      out[0] /= l; out[1] /= l;
      return out;
    },
  };
  const heroes = [];
  const respawn = new Map();
  const hooks = {
    onDeath(ctx, victim) {
      if (ctx.world.has(victim, MASK.HERO)) { respawn.set(victim, ctx.tick + 150); return true; }
      return false;
    },
  };
  const ctx = createSimContext({ seed, content: CONTENT, flow, hooks });
  for (let team = 0; team < 2; team++) {
    for (let lane = 0; lane < 3; lane++) spawnUnit(ctx, 'tower', team, team ? 92 : 36, 24 + lane * 40);
    for (let k = 0; k < 5; k++) heroes.push(spawnUnit(ctx, 'hero', team, team ? 110 : 18, 30 + k * 16));
  }
  ctx.world.commit();
  for (const h of heroes) { S.setRank(ctx, h, 0, 1); S.setRank(ctx, h, 1, 1); }
  const wave = () => {
    for (let team = 0; team < 2; team++) {
      for (let lane = 0; lane < 3; lane++) {
        for (let k = 0; k < 4; k++) {
          const kind = k === 3 ? 'archer' : 'grunt';
          const id = spawnUnit(ctx, kind, team, (team ? 112 : 16) + (k % 2) * (team ? 1.3 : -1.3), 24 + lane * 40 + (k - 1.5) * 1.2);
          issue(ctx, id, { type: 'lane', field: team * 4 + lane });
        }
      }
    }
  };
  const replay = createReplay();
  const player = log ? createReplay(seed, log) : null; // the contract name: record, then play
  const crng = createRng(seed ^ 0x5eed).stream('cmd');
  return {
    ctx, heroes, replay,
    tick() {
      const tk = ctx.tick;
      if (tk % 750 === 15) wave();
      for (const [h, at] of respawn) {
        if (at === tk) { const team = ctx.world.f.team[ctx.world.idx(h)]; revive(ctx, h, team ? 110 : 18, 64); respawn.delete(h); }
      }
      if (player) {
        player.play(tk, (order) => S.command(ctx, order));
      } else if (tk % 20 === 0) {
        const h = heroes[crng.int(0, heroes.length - 1)];
        const r = crng.float();
        let order;
        if (r < 0.5) order = { unit: h, type: 'attackMove', x: crng.range(20, 108), z: crng.range(14, 114) };
        else if (r < 0.8) order = { unit: h, type: 'cast', slot: 0, x: crng.range(20, 108), z: crng.range(14, 114) };
        else order = { unit: h, type: 'cast', slot: 1 };
        replay.record(tk, 0, order);
        S.command(ctx, order);
      }
      stepSim(ctx);
    },
  };
}

test('same seed and commands give the same stateHash after 9000 ticks', () => {
  const run = (m) => {
    const hs = [];
    for (let k = 0; k < 9000; k++) { m.tick(); if (m.ctx.tick % 300 === 0) hs.push(stateHash(m.ctx)); }
    return hs;
  };
  const a = makeMatch(7);
  const ha = run(a);
  const hb = run(makeMatch(7));
  const hc = run(makeMatch(7, a.replay.log)); // played from the recorded command log
  assert.equal(ha.length, 30);
  assert.deepEqual(hb, ha, 'second run: hash every 300 ticks matches');
  assert.deepEqual(hc, ha, 'replay run: hash every 300 ticks matches');
  const d = makeMatch(8);
  for (let k = 0; k < 600; k++) d.tick();
  assert.notEqual(stateHash(d.ctx), ha[1], 'another seed differs');
  const stats = matchStats(a.ctx);
  console.log(`     after 9000 ticks: hash ${ha[29].toString(16)}, ${stats.units} units, ${stats.kills} kills, ${stats.casts} casts, ${a.replay.log.length} commands`);
  assert.ok(stats.kills > 50, 'the match had fighting');
  assert.ok(stats.casts > 50, 'heroes cast abilities');
});
function matchStats(ctx) {
  let units = 0;
  ctx.world.each(MASK.UNIT, () => units++);
  return { units, kills: ctx.counters.kills, casts: ctx.counters.casts };
}

test('no heap growth over 1 MB after warm-up in a 9000-tick run', () => {
  const m = makeMatch(11);
  for (let k = 0; k < 1500; k++) m.tick();
  m.replay.keep = false; // the command log is test data, not sim state
  globalThis.gc(); globalThis.gc();
  const h0 = process.memoryUsage().heapUsed;
  for (let k = 1500; k < 9000; k++) m.tick();
  globalThis.gc(); globalThis.gc();
  const grow = process.memoryUsage().heapUsed - h0;
  console.log(`     heap growth after warm-up: ${(grow / 1024).toFixed(0)} KB`);
  assert.ok(grow < 1024 * 1024, 'grew ' + grow);
});

test('mean tick under 3 ms with 120 units, 10 heroes and 200 projectiles', () => {
  const ctx = mk();
  const rng = createRng(5).stream('t');
  const units = [];
  for (let k = 0; k < 120; k++) {
    const team = k & 1;
    const id = spawnUnit(ctx, k % 4 === 3 ? 'archer' : 'grunt', team, 50 + rng.range(-12, 12) + (team ? 6 : -6), 64 + rng.range(-12, 12));
    units.push(id);
  }
  const heroes = [];
  for (let k = 0; k < 10; k++) heroes.push(spawnUnit(ctx, 'hero', k & 1, 50 + (k & 1 ? 8 : -8), 56 + k * 1.6));
  ctx.world.commit();
  for (const h of heroes) { S.setRank(ctx, h, 0, 1); S.setRank(ctx, h, 1, 1); }
  for (const id of [...units, ...heroes]) issue(ctx, id, { type: 'attackMove', x: ctx.world.f.team[ctx.world.idx(id)] ? 30 : 70, z: 64 });
  const keepUp = () => {
    let n = 0; ctx.world.each(MASK.PROJECTILE, () => n++);
    for (; n < 200; n++) {
      const team = n & 1;
      spawnProjectile(ctx, { kind: 'free', team, x: team ? 80 : 20, z: rng.range(40, 88), dx: team ? -1 : 1, dz: rng.range(-0.2, 0.2), speed: 18, radius: 0.3, range: 60, pierce: 0, damage: 1, dtype: 'true' });
    }
    // keep the unit count steady
    let u = 0; ctx.world.each(MASK.CREEP, () => u++);
    for (; u < 120; u++) {
      const team = u & 1;
      const id = spawnUnit(ctx, 'grunt', team, team ? 70 : 30, rng.range(52, 76));
      issue(ctx, id, { type: 'attackMove', x: team ? 30 : 70, z: 64 });
    }
  };
  keepUp(); ctx.world.commit();
  for (let k = 0; k < 120; k++) { keepUp(); stepSim(ctx); }
  const N = 600;
  let total = 0, max = 0;
  let pmin = Infinity;
  for (let k = 0; k < N; k++) {
    keepUp();
    ctx.world.commit(); // count the new shots too
    let p = 0; ctx.world.each(MASK.PROJECTILE, () => p++);
    if (p < pmin) pmin = p;
    const t0 = process.hrtime.bigint();
    stepSim(ctx);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    total += ms; if (ms > max) max = ms;
  }
  console.log(`     mean tick ${(total / N).toFixed(3)} ms, max ${max.toFixed(2)} ms, projectiles at least ${pmin}`);
  assert.ok(pmin >= 190, 'about 200 projectiles in flight');
  assert.ok(total / N < 3, 'mean tick ' + total / N);
});

test('trig.js scratch forms give the same bits as core sinT, cosT, atan2T and wrapAngle', async () => {
  const T = await import('../../public/hollow-crown/engine/sim/trig.js');
  const C = await import('../../public/hollow-crown/engine/core/index.js');
  const r = createRng(77).stream('trig');
  const A = new Float64Array(2);
  let n = 0;
  const same = (a, b, what) => { if (!Object.is(a, b)) assert.fail(`${what}: ${a} vs ${b}`); n++; };
  const specials = [0, -0, 1e-12, -1e-12, Math.PI, -Math.PI, Math.PI / 2, 2 * Math.PI, 1e6, -1e6, 1, -1];
  for (let k = 0; k < 40000; k++) {
    const a = k < specials.length ? specials[k] : r.range(-40, 40);
    A[0] = a; T.sinQ(A, 0); same(A[0], C.sinT(a), 'sin ' + a);
    A[0] = a; T.cosQ(A, 0); same(A[0], C.cosT(a), 'cos ' + a);
    A[0] = a; T.wrapQ(A, 0); same(A[0], C.wrapAngle(a), 'wrap ' + a);
    const y = k < specials.length ? specials[k] : r.range(-9, 9), x = k < specials.length ? specials[(k + 3) % specials.length] : r.range(-9, 9);
    A[0] = y; A[1] = x; T.atan2Q(A, 0); same(A[0], C.atan2T(y, x), `atan2 ${y} ${x}`);
  }
  A[0] = 0; A[1] = 0; T.atan2Q(A, 0); same(A[0], C.atan2T(0, 0), 'atan2 0 0');
  console.log(`     ${n} results bit-identical to core`);
});

test('event payloads are pooled records, valid in the listener, delivered once per tick', () => {
  const ctx = mk();
  const a = spawnUnit(ctx, 'grunt', 0, 40, 40), b = spawnUnit(ctx, 'grunt', 1, 41.5, 40);
  ctx.world.commit();
  issue(ctx, a, { type: 'attack', target: b }); issue(ctx, b, { type: 'attack', target: a });
  const seen = [], objs = new Set();
  let nested = 0, spawnedInFlush = -1;
  ctx.events.on('damaged', (e) => {
    seen.push([ctx.tick, e.source, e.target, e.amount]); objs.add(e);
    // an event emitted by a listener during a flush is delivered at the next flush with its own data
    if (seen.length === 1) spawnedInFlush = spawnUnit(ctx, 'dummy', 0, 20, 20);
  });
  ctx.events.on('spawned', (e) => { if (e.id === spawnedInFlush) { nested++; assert.equal(e.kind, 'dummy'); } });
  step(ctx, 200);
  assert.ok(seen.length >= 10, 'damage events seen: ' + seen.length);
  for (const [, src, tgt, amt] of seen) {
    assert.ok((src === a && tgt === b) || (src === b && tgt === a), 'source and target as emitted');
    assert.ok(amt > 0 && amt < 30, 'amount as emitted: ' + amt);
  }
  assert.equal(nested, 1, 'spawn from inside a listener delivered once, with its data');
  assert.ok(objs.size <= 4, 'records are reused: ' + objs.size + ' objects for ' + seen.length + ' events');
});

// ---------- allocation inside the tick (critic findings CR-perf 10 and CR-code 2) ----------
// V8 boxes a fractional number passed to or returned from a call it does not inline, and a new object
// per event adds up. Once the JIT has settled, a tick should allocate (almost) nothing.
// Both checks warm up first: while V8 re-optimizes a function after a deopt, the slower tiers box
// numbers too, and that is JIT warm-up, not the sim's steady state.

// The perf crowd above (120 creeps kept up, 10 heroes, 200 shots kept in flight). Specs and orders
// are built once, so the test itself allocates little.
function perfCrowd() {
  const ctx = mk();
  const rng = createRng(5).stream('t');
  const ids = [];
  for (let k = 0; k < 120; k++) {
    const team = k & 1;
    ids.push(spawnUnit(ctx, k % 4 === 3 ? 'archer' : 'grunt', team, 50 + rng.range(-12, 12) + (team ? 6 : -6), 64 + rng.range(-12, 12)));
  }
  for (let k = 0; k < 10; k++) ids.push(spawnUnit(ctx, 'hero', k & 1, 50 + (k & 1 ? 8 : -8), 56 + k * 1.6));
  ctx.world.commit();
  for (let k = 120; k < 130; k++) { S.setRank(ctx, ids[k], 0, 1); S.setRank(ctx, ids[k], 1, 1); }
  const orders = [{ type: 'attackMove', x: 70, z: 64 }, { type: 'attackMove', x: 30, z: 64 }];
  for (const id of ids) issue(ctx, id, orders[ctx.world.f.team[ctx.world.idx(id)]]);
  const specs = [];
  for (let k = 0; k < 1024; k++) {
    const team = k & 1;
    specs.push({ kind: 'free', team, x: team ? 80 : 20, z: rng.range(40, 88), dx: team ? -1 : 1, dz: rng.range(-0.2, 0.2), speed: 18, radius: 0.3, range: 60, pierce: 0, damage: 1, dtype: 'true' });
  }
  let si = 0, pc = 0, cc = 0;
  const countP = () => { pc++; }, countC = () => { cc++; };
  const keepUp = () => {
    pc = 0; ctx.world.each(MASK.PROJECTILE, countP);
    for (; pc < 200; pc++) spawnProjectile(ctx, specs[si++ & 1023]);
    cc = 0; ctx.world.each(MASK.CREEP, countC);
    for (; cc < 120; cc++) { const team = cc & 1; issue(ctx, spawnUnit(ctx, 'grunt', team, team ? 70 : 30, rng.range(52, 76)), orders[team]); }
  };
  return { ctx, keepUp };
}

test('a tick allocates under 1 KB (sampled under stepSim, crowd with spawns and 200 projectiles)', async () => {
  const { ctx, keepUp } = perfCrowd();
  for (let k = 0; k < 3000; k++) { keepUp(); stepSim(ctx); }
  const N = 1000;
  const { perTick, top } = await sampleStep(ctx, N, keepUp);
  console.log(`     sampled under stepSim: ${Math.round(perTick)} B per tick over ${N} ticks${top ? ' (' + top + ')' : ''}`);
  assert.ok(perTick < 1024, 'allocated ' + Math.round(perTick) + ' B per tick');
});

test('early in a fight a tick allocates under 256 B (fresh process, ticks 300 to 900 sampled under stepSim)', () => {
  // Code that V8 has not optimized yet makes a heap number for each float it reads or computes, and
  // code that runs once per hit is optimized only after thousands of hits. This covers that window.
  const r = spawnSync(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url), '--early-alloc'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const { perTick, top } = JSON.parse(r.stdout.trim().split('\n').pop());
  console.log(`     ticks 300 to 900: ${Math.round(perTick)} B per tick${top ? ' (' + top + ')' : ''}`);
  assert.ok(perTick < 256, 'allocated ' + Math.round(perTick) + ' B per tick');
});

test('heap use rises under 64 KB over 1,000 ticks with no gc between readings (endless fight)', async () => {
  // A fight that does not end: units with huge HP, melee and ranged, heroes in the middle, so the
  // window sees attacks, shots, damage events, avoidance and the overlap fix every tick, and no spawns
  // from the test. Same method as core.test: no gc() between the two readings.
  const kinds = {
    ...KINDS,
    brute: { mask: ['UNIT', 'CREEP', 'MOVER', 'VISION'], radius: 0.5, mass: 1, stats: { hpMax: 1e9, damage: 20, atkInterval: 1.0, armor: 2, range: 1.2, speed: 4.5, vision: 8, turnRate: 12 } },
    bowman: { mask: ['UNIT', 'CREEP', 'MOVER', 'VISION'], radius: 0.45, mass: 1, projectile: { speed: 18 }, stats: { hpMax: 1e9, damage: 24, atkInterval: 1.2, range: 5.5, speed: 4.5, vision: 8, turnRate: 12 } },
    champ: { ...KINDS.hero, stats: { ...KINDS.hero.stats, hpMax: 1e9 } },
  };
  const ctx = createSimContext({ seed: 3, content: { abilities: ABILITIES, statuses: STATUSES, kinds } });
  const rng = createRng(9).stream('t');
  const ids = [];
  for (let k = 0; k < 120; k++) {
    const team = k & 1;
    ids.push(spawnUnit(ctx, k % 4 === 3 ? 'bowman' : 'brute', team, 50 + rng.range(-12, 12) + (team ? 6 : -6), 64 + rng.range(-12, 12)));
  }
  for (let k = 0; k < 10; k++) ids.push(spawnUnit(ctx, 'champ', k & 1, 50 + (k & 1 ? 8 : -8), 56 + k * 1.6));
  ctx.world.commit();
  const orders = [{ type: 'attackMove', x: 70, z: 64 }, { type: 'attackMove', x: 30, z: 64 }];
  for (const id of ids) issue(ctx, id, orders[ctx.world.f.team[ctx.world.idx(id)]]);
  for (let k = 0; k < 4000; k++) stepSim(ctx);
  const { PerformanceObserver } = await import('node:perf_hooks');
  let gcs = 0;
  const obs = new PerformanceObserver((list) => { gcs += list.getEntries().length; });
  obs.observe({ entryTypes: ['gc'] });
  let grow = Infinity, tries = 0;
  // A gc inside the window would hide garbage, so such a window does not count; take up to 4.
  while (tries < 4) {
    tries++;
    const g0 = gcs;
    const before = process.memoryUsage().heapUsed;
    for (let k = 0; k < 1000; k++) stepSim(ctx);
    const d = process.memoryUsage().heapUsed - before;
    await new Promise((r) => setTimeout(r, 0)); // let the gc observer report
    if (gcs === g0) { grow = d; break; }
  }
  obs.disconnect();
  let attacks = 0; ctx.world.each(MASK.UNIT, (i) => { if (ctx.world.f.atkCd[i] > 0) attacks++; });
  console.log(`     heap rise over 1000 ticks: ${(grow / 1024).toFixed(1)} KB (windows tried ${tries}, ${attacks} units attacking at the end)`);
  assert.ok(attacks > 40, 'the fight goes on');
  assert.ok(grow < 64 * 1024, 'heap rose ' + grow + ' bytes');
});

test('contract names: ctx.statuses, replay record and play (R0b CR-code 10)', () => {
  const ctx = mk();
  assert.equal(ctx.statuses, ctx.statusDefs, 'ctx.statuses is the status table');
  assert.ok(ctx.statuses.byId.has('slow') && ctx.statuses.list.length === STATUSES.length);
  for (const n of ['world', 'hash', 'nav', 'path', 'flow', 'rng', 'events', 'tick', 'teams', 'abilities', 'statuses', 'hooks']) assert.ok(n in ctx, 'ctx.' + n);
  const r = createReplay(4);
  r.record(1, 0, { unit: 5, type: 'stop' }); r.record(1, 1, { unit: 6, type: 'hold' }); r.record(3, 0, { unit: 5, type: 'move', x: 2, z: 3 });
  const p = createReplay(4, r.log), got = [];
  for (let t = 0; t <= 4; t++) p.play(t, (o, player) => got.push([t, player, o.type]));
  assert.deepEqual(got, [[1, 0, 'stop'], [1, 1, 'hold'], [3, 0, 'move']]);
  assert.ok(p.done);
});

test('getBase, abilityAt and rankAt read what setBase, setAbility and setRank wrote (R0b CR-code 11)', () => {
  const ctx = mk();
  const h = spawnUnit(ctx, 'hero', 0, 20, 20), g = spawnUnit(ctx, 'grunt', 1, 30, 20);
  ctx.world.commit();
  assert.equal(S.getBase(ctx, h, 'armor'), 3, 'kind base armor');
  assert.equal(S.getBase(ctx, g, 'mres'), 0.15, 'default magic resist');
  S.setBase(ctx, h, 'armor', 7.5);
  assert.equal(S.getBase(ctx, h, 'armor'), 7.5);
  assert.equal(ctx.world.f.dirty[ctx.world.idx(h)], 1, 'setBase marks the unit dirty');
  step(ctx);
  assert.equal(ctx.world.f.armor[ctx.world.idx(h)], 7.5, 'the final stat follows after a tick');
  assert.equal(S.abilityAt(ctx, h, 0).id, 'bolt');
  assert.equal(S.abilityAt(ctx, h, 'W').id, 'nova', 'slot by key');
  assert.equal(S.abilityAt(ctx, h, 2), null, 'empty slot');
  assert.equal(S.abilityAt(ctx, g, 0), null, 'a creep has none');
  assert.equal(S.rankAt(ctx, h, 0), 0, 'unlearned');
  S.setRank(ctx, h, 0, 2); S.setRank(ctx, h, 'W', 1);
  assert.equal(S.rankAt(ctx, h, 'Q'), 2);
  assert.equal(S.rankAt(ctx, h, 1), 1);
});

test('visionDiscs and seenCell match what stepVision painted (R0b CR-code 11)', () => {
  const ctx = mk();
  const a = spawnUnit(ctx, 'grunt', 0, 20.5, 30.5), b = spawnUnit(ctx, 'hero', 0, 60.25, 40.75);
  const e = spawnUnit(ctx, 'grunt', 1, 100.5, 100.5), d = spawnUnit(ctx, 'dummy', 0, 40, 40); // dummy: no VISION mask
  ctx.world.commit();
  S.stepVision(ctx, true);
  const out = new Float32Array(30);
  const n0 = S.visionDiscs(ctx, 0, out);
  assert.equal(n0, 2, 'two seeing units on team 0');
  const discs = [];
  for (let k = 0; k < n0; k++) discs.push([out[k * 3], out[k * 3 + 1], out[k * 3 + 2]]);
  const f = ctx.world.f;
  for (const id of [a, b]) {
    const i = ctx.world.idx(id);
    assert.ok(discs.some(([x, z, r]) => x === Math.fround(f.x[i]) && z === Math.fround(f.z[i]) && r === Math.fround(f.vision[i])), 'disc of unit ' + id);
  }
  assert.equal(S.visionDiscs(ctx, 1, out), 1, 'one disc on team 1');
  assert.equal(S.visionDiscs(ctx, 0, new Float32Array(3)), 1, 'stops when out is full');
  // every cell centre inside a team-0 disc is seen by team 0, and no cell outside all discs
  let inside = 0, outside = 0;
  for (let z = 0; z < ctx.map.h; z++) for (let x = 0; x < ctx.map.w; x++) {
    const cx = x + 0.5, cz = z + 0.5;
    const inDisc = discs.some(([dx, dz, r]) => (cx - dx) ** 2 + (cz - dz) ** 2 <= r * r);
    assert.equal(S.seenCell(ctx, 0, cx, cz), inDisc, `cell ${x},${z}`);
    if (inDisc) inside++; else outside++;
  }
  assert.ok(inside > 300 && outside > 1000);
  assert.equal(S.seenCell(ctx, 1, 100.5, 100.5), true);
  assert.equal(S.seenCell(ctx, 1, 20.5, 30.5), false, 'team 1 does not see team 0 ground');
  assert.equal(S.seenCell(ctx, 0, -5, -5), S.seenCell(ctx, 0, 0, 0), 'points off the map clamp to the edge');
  void d; void e;
});

test('index re-exports the contract names', () => {
  const names = ['createSimContext', 'stepSim', 'spawnUnit', 'createWorld', 'createHash', 'stepMovement', 'issue', 'stepOrders',
    'armorMult', 'applyStatus', 'dispel', 'stepStatuses', 'hasFlag', 'loadAbilities', 'canCast', 'cast', 'runEffects', 'registerHook',
    'spawnProjectile', 'stepProjectiles', 'queueDamage', 'resolveDamage', 'stepAttacks', 'stepVision', 'canSee', 'stateHash',
    'createReplay', 'MASK', 'FLAG'];
  for (const n of names) assert.ok(n in S, 'missing ' + n);
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.stack)); process.exitCode = 1; }
}
console.log(`${passed}/${tests.length} sim checks passed`);
