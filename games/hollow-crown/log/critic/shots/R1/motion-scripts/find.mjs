const { runMatchFast } = {};
import fs from 'node:fs';
const PUB = '/home/user/rouge-warden/public/hollow-crown';
const { createMatch } = await import(PUB + '/game/view/match.js');
const m = createMatch({ level: JSON.parse(fs.readFileSync(PUB + '/game/content/map/ardenmere.json', 'utf8')), seed: 1, side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, playerBot: true });
const pid = m.player.id; const ev = [];
m.ctx.events.on('*', (e, type) => { if ((type === 'cast' || type === 'castStart' || type === 'attack') && e.unit === pid) ev.push([m.ctx.tick, type, e.ability || '']); if (type === 'killed' && e.target === pid) ev.push([m.ctx.tick, 'died', '']); });
while (m.ctx.tick < 30 * 60 * 8 && m.step()) {}
const casts = ev.filter((e) => e[1] === 'cast'); console.log('player', m.player, 'casts', casts.length, casts.slice(0, 20).map((e) => e[0] + ':' + e[2]).join(' '));
// densest 120-tick windows of attacks+casts
const att = ev.filter((e) => e[1] !== 'castStart');
let best = []; for (const e of att) { const n = att.filter((x) => x[0] >= e[0] && x[0] < e[0] + 120); best.push([e[0], n.length, n.filter((x) => x[1] === 'cast').length]); }
best.sort((a, b) => (b[2] * 5 + b[1]) - (a[2] * 5 + a[1])); console.log(best.slice(0, 8));
console.log('deaths', ev.filter((e) => e[1] === 'died').map((e) => e[0]).join(' '));
