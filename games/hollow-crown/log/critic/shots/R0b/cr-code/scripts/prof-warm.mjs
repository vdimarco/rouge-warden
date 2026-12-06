const S = await import('/home/user/rouge-warden/public/hollow-crown/engine/sim/index.js'); const { createRng } = await import('/home/user/rouge-warden/public/hollow-crown/engine/core/index.js'); const { createSimContext, stepSim, spawnUnit, MASK, issue, spawnProjectile } = S;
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
function scenario(withProj) {
  const ctx = mk(); const rng = createRng(5).stream('t'); const units = [];
  for (let k = 0; k < 120; k++) { const team = k & 1; units.push(spawnUnit(ctx, k % 4 === 3 ? 'archer' : 'grunt', team, 50 + rng.range(-12, 12) + (team ? 6 : -6), 64 + rng.range(-12, 12))); }
  const heroes = []; for (let k = 0; k < 10; k++) heroes.push(spawnUnit(ctx, 'hero', k & 1, 50 + (k & 1 ? 8 : -8), 56 + k * 1.6));
  ctx.world.commit();
  for (const h of heroes) { S.setRank(ctx, h, 0, 1); S.setRank(ctx, h, 1, 1); }
  for (const id of [...units, ...heroes]) issue(ctx, id, { type: 'attackMove', x: ctx.world.f.team[ctx.world.idx(id)] ? 30 : 70, z: 64 });
  const keepUp = () => {
    let n = 0; ctx.world.each(MASK.PROJECTILE, () => n++);
    if (withProj) for (; n < 200; n++) { const team = n & 1; spawnProjectile(ctx, { kind: 'free', team, x: team ? 80 : 20, z: rng.range(40, 88), dx: team ? -1 : 1, dz: rng.range(-0.2, 0.2), speed: 18, radius: 0.3, range: 60, pierce: 0, damage: 1, dtype: 'true' }); }
    let u = 0; ctx.world.each(MASK.CREEP, () => u++);
    for (; u < 120; u++) { const team = u & 1; const id = spawnUnit(ctx, 'grunt', team, team ? 70 : 30, rng.range(52, 76)); issue(ctx, id, { type: 'attackMove', x: team ? 30 : 70, z: 64 }); }
  };
  keepUp(); ctx.world.commit();
  for (let k = 0; k < 300; k++) { keepUp(); stepSim(ctx); }
  let gcs = 0; const { PerformanceObserver } = await_po; const obs = new PerformanceObserver((l) => { gcs += l.getEntries().length; }); obs.observe({ entryTypes: ['gc'] });
  const N = 600; let bytes = 0, zero = 0, maxB = 0;
  for (let k = 0; k < N; k++) { keepUp(); ctx.world.commit(); const h0 = process.memoryUsage().heapUsed; stepSim(ctx); const d = process.memoryUsage().heapUsed - h0; if (d > 0) bytes += d; if (d <= 0) zero++; if (d > maxB) maxB = d; }
  obs.disconnect();
  return { withProj, meanBytesPerTick: Math.round(bytes / N), maxBytes: maxB, ticksNoAlloc: zero, N, gcs };
}
const await_po = await import('node:perf_hooks');
// baseline: cost of memoryUsage itself
{ let b = 0; for (let k = 0; k < 600; k++) { const h0 = process.memoryUsage().heapUsed; const d = process.memoryUsage().heapUsed - h0; if (d > 0) b += d; } console.log('baseline memoryUsage bytes/call', Math.round(b / 600)); }
const insp = await import("node:inspector/promises"); const ses = new insp.Session(); ses.connect(); await ses.post("HeapProfiler.enable"); globalThis.__start = async()=>{ await ses.post("HeapProfiler.startSampling",{samplingInterval:256, includeObjectsCollectedByMinorGC:true, includeObjectsCollectedByMajorGC:true}); }; globalThis.__stop = async()=>{ const {profile}=await ses.post("HeapProfiler.stopSampling"); return profile; };

// profile stepSim only on the projectile scenario
{
  const ctx = mk(); const rng = createRng(5).stream('t'); const units = [];
  for (let k = 0; k < 120; k++) { const team = k & 1; units.push(spawnUnit(ctx, k % 4 === 3 ? 'archer' : 'grunt', team, 50 + rng.range(-12, 12) + (team ? 6 : -6), 64 + rng.range(-12, 12))); }
  const heroes = []; for (let k = 0; k < 10; k++) heroes.push(spawnUnit(ctx, 'hero', k & 1, 50 + (k & 1 ? 8 : -8), 56 + k * 1.6));
  ctx.world.commit();
  for (const h of heroes) { S.setRank(ctx, h, 0, 1); S.setRank(ctx, h, 1, 1); }
  for (const id of [...units, ...heroes]) issue(ctx, id, { type: 'attackMove', x: ctx.world.f.team[ctx.world.idx(id)] ? 30 : 70, z: 64 });
  for (let k = 0; k < 1500; k++) stepSim(ctx);
  console.log("live after warm-up", ctx.world.count); await globalThis.__start();
  for (let k = 0; k < 600; k++) stepSim(ctx);
  const p = await globalThis.__stop();
  const self = new Map();
  (function walk(n, stack) { const f = n.callFrame; const key = (f.functionName || '(anon)') + ' ' + f.url.replace(/.*hollow-crown\//, '') + ':' + (f.lineNumber + 1); if (n.selfSize) self.set(key, (self.get(key) || 0) + n.selfSize); for (const c of n.children) walk(c); })(p.head, []);
  const rows = [...self].sort((a, b) => b[1] - a[1]).slice(0, 25);
  let tot = 0; for (const v of self.values()) tot += v;
  console.log('sampled bytes over 600 ticks (no spawns):', tot, 'per tick', Math.round(tot / 600));
  for (const [k, v] of rows) console.log(String(Math.round(v / 600)).padStart(7), 'B/tick', k);
}
