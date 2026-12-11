import fs from 'node:fs';
const PUB = '/home/user/rouge-warden/public/hollow-crown';
const { createMatch } = await import(PUB + '/game/view/match.js');
const m = createMatch({ level: JSON.parse(fs.readFileSync(PUB + '/game/content/map/ardenmere.json', 'utf8')), seed: 1, side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, playerBot: true });
const w = m.ctx.world; const att = [];
m.ctx.events.on('attack', (e) => { const n = m.ctx.kindList[w.f.kind[w.idx(e.unit)]].name; if (n === 'cindermaw') att.push(m.ctx.tick); });
while (m.ctx.tick < 30 * 60 * 16 && m.step()) {}
console.log('cindermaw attacks', att.length, att.slice(0, 30).join(' '));
