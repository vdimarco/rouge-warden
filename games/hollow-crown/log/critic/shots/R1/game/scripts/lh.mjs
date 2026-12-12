import fs from 'node:fs';
const R = new URL('file:///home/user/rouge-warden/public/hollow-crown/');
const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const res = { easy: [], normal: [], hard: [] }, den = { easy: [], normal: [], hard: [] };
for (const pair of [['easy', 'hard'], ['hard', 'easy'], ['easy', 'normal'], ['normal', 'hard']]) for (let seed = 1; seed <= 3; seed++) {
  const m = createHeadlessMatch({ level, seed, difficulty: pair, size: 5 });
  while (m.rules.winner() < 0 && m.ticks < 600 * 30) m.step();
  for (const h of m.rules.state().heroes.filter(Boolean)) { res[pair[h.team]].push(h.lastHits); den[pair[h.team]].push(h.denies || 0); }
}
for (const d of Object.keys(res)) console.log(d, 'LH by 10:00 mean', (res[d].reduce((a, b) => a + b, 0) / res[d].length).toFixed(1), 'n', res[d].length, 'denies', (den[d].reduce((a, b) => a + b, 0) / den[d].length).toFixed(1));
