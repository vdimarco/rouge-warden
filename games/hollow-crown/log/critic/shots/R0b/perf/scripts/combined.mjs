const S = await import('/home/user/rouge-warden/public/hollow-crown/engine/sim/index.js');
const { createRng } = await import('/home/user/rouge-warden/public/hollow-crown/engine/core/index.js');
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
const ctx = mk();
const rng = createRng(5).stream('t');
for (let k = 0; k < 120; k++) { const team = k & 1; spawnUnit(ctx, k % 4 === 3 ? 'archer' : 'grunt', team, 50 + rng.range(-12, 12) + (team ? 6 : -6), 64 + rng.range(-12, 12)); }
const heroes = []; for (let k = 0; k < 10; k++) heroes.push(spawnUnit(ctx, 'hero', k & 1, 50 + (k & 1 ? 8 : -8), 56 + k * 1.6));
ctx.world.commit();
for (const h of heroes) { S.setRank(ctx, h, 0, 1); S.setRank(ctx, h, 1, 1); }
ctx.world.each(MASK.UNIT, (i, id) => {});
for (let i = 0; i < ctx.world.f.team.length; i++) {}
const all = []; ctx.world.each(MASK.UNIT, (i) => all.push(i));
// issue attack-move via ids from spawn list: reuse heroes only and creeps spawned below
const keepUp = () => {
  let n = 0; ctx.world.each(MASK.PROJECTILE, () => n++);
  for (; n < 200; n++) { const team = n & 1; spawnProjectile(ctx, { kind: 'free', team, x: team ? 80 : 20, z: rng.range(40, 88), dx: team ? -1 : 1, dz: rng.range(-0.2, 0.2), speed: 18, radius: 0.3, range: 60, pierce: 0, damage: 1, dtype: 'true' }); }
  let u = 0; ctx.world.each(MASK.CREEP, () => u++);
  for (; u < 120; u++) { const team = u & 1; const id = spawnUnit(ctx, 'grunt', team, team ? 70 : 30, rng.range(52, 76)); issue(ctx, id, { type: 'attackMove', x: team ? 30 : 70, z: 64 }); }
};
for (const h of heroes) issue(ctx, h, { type: 'attackMove', x: 50, z: 64 });
keepUp(); ctx.world.commit();
for (let k = 0; k < 300; k++) { keepUp(); stepSim(ctx); }
const NAV = await import('/home/user/rouge-warden/public/hollow-crown/engine/nav/index.js');
const { makeSampleLevel } = await import('/home/user/rouge-warden/public/hollow-crown/engine/level/index.js');
const lv = makeSampleLevel(); const g = NAV.createNavGrid(lv); const pf = NAV.createPathfinder(g);
const r2 = createRng(9).stream('p');
const rw = () => { for (;;) { const x = r2.int(0, g.w - 1), y = r2.int(0, g.h - 1); if (g.walkable(x, y, 0)) return g.toWorld(x, y); } };
let hs = [];
const N = 600; const tot = [], simT = [], pT = [];
for (let k = 0; k < N; k++) {
  keepUp(); ctx.world.commit();
  // keep 200 path requests in flight (a burst like a wave retargeting)
  hs = hs.filter((h) => { if (pf.result(h).status === 'pending') return true; pf.release(h); return false; });
  while (hs.length < 200) hs.push(pf.request(rw(), rw(), 0));
  const t0 = process.hrtime.bigint(); stepSim(ctx); const t1 = process.hrtime.bigint(); pf.step(); const t2 = process.hrtime.bigint();
  simT.push(Number(t1 - t0) / 1e6); pT.push(Number(t2 - t1) / 1e6); tot.push(Number(t2 - t0) / 1e6);
}
const st = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; const s = a.slice().sort((x, y) => x - y); return `mean ${m.toFixed(2)} p95 ${s[Math.floor(.95 * (s.length - 1))].toFixed(2)} max ${s[s.length - 1].toFixed(2)}`; };
const big = pT.map((v,i)=>[i,v]).filter(x=>x[1]>8).map(x=>x[0]+":"+x[1].toFixed(1)); console.log("path steps over 8 ms at tick:", big.join(" ")); const w=30; console.log("after warm-up", st(pT.slice(w)), "| total", st(tot.slice(w)));
console.log("sim", st(simT)); console.log('path step (default budget)', st(pT)); console.log('tick total', st(tot));
