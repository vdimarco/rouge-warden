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
const ctx = mk(); const rng = createRng(5).stream('t'); const units = [];
for (let k = 0; k < 120; k++) { const team = k & 1; units.push(spawnUnit(ctx, k % 4 === 3 ? 'archer' : 'grunt', team, 50 + rng.range(-12, 12) + (team ? 6 : -6), 64 + rng.range(-12, 12))); }
const heroes = []; for (let k = 0; k < 10; k++) heroes.push(spawnUnit(ctx, 'hero', k & 1, 50 + (k & 1 ? 8 : -8), 56 + k * 1.6));
ctx.world.commit();
for (const h of heroes) { S.setRank(ctx, h, 0, 1); S.setRank(ctx, h, 1, 1); }
for (const id of [...units, ...heroes]) issue(ctx, id, { type: 'attackMove', x: ctx.world.f.team[ctx.world.idx(id)] ? 30 : 70, z: 64 });
for (let k = 0; k < 60; k++) stepSim(ctx);
const c = {}; ctx.events.on('*', (d, t) => { c[t] = (c[t] || 0) + 1; });
for (let k = 0; k < 300; k++) stepSim(ctx);
let tot = 0; for (const v of Object.values(c)) tot += v;
console.log('events per tick', (tot / 300).toFixed(2), JSON.stringify(c));
