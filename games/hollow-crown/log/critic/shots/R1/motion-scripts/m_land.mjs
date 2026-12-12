import fs from 'node:fs';
const PUB = '/home/user/rouge-warden/public/hollow-crown';
const { createMatch } = await import(PUB + '/game/view/match.js');
const m = createMatch({ level: JSON.parse(fs.readFileSync(PUB + '/game/content/map/ardenmere.json', 'utf8')), seed: 1, side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, playerBot: true });
const w = m.ctx.world, f = w.f; const open = new Map(); const hist = {};
m.ctx.events.on('*', (e, type) => {
  if (type === 'attack') open.set(e.unit, { tick: m.ctx.tick, wind: f.windTicks[w.idx(e.unit)], every: f.atkTicks[w.idx(e.unit)] });
  else if ((type === 'damaged' && e.ability < 0 && open.has(e.source)) || (type === 'projectile' && open.has(e.owner))) { const id = type === 'damaged' ? e.source : e.owner; const o = open.get(id); open.delete(id); const k = `wind ${o.wind}: land after ${m.ctx.tick - o.tick}`; hist[k] = (hist[k] || 0) + 1; }
});
while (m.ctx.tick < 30 * 60 * 4 && m.step()) {}
console.log(hist);
