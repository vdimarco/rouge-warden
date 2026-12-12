import fs from 'node:fs';
const R = new URL('file:///home/user/rouge-warden/public/hollow-crown/');
const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
const { createLaneMap } = await import(new URL('game/bots/map.js', R));
const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const lm = createLaneMap(level.lanes);
const lens = level.lanes.map((ln) => { let s = 0; for (let j = 1; j < ln.points.length; j++) s += Math.hypot(ln.points[j][0] - ln.points[j - 1][0], ln.points[j][1] - ln.points[j - 1][1]); return s; });
for (let seed = 1; seed <= 3; seed++) {
  const m = createHeadlessMatch({ level, seed, difficulty: 'normal', size: 5 });
  const { ctx, rules } = m; const w = ctx.world, f = w.f;
  const met = [null, null, null]; let spawn = null;
  while (m.ticks < 90 * 30 && met.some((x) => !x)) {
    m.step();
    const cs = [];
    for (let k = 0; k < w.count; k++) { const i = w.live[k]; if (f.mask[i] & 8 && !f.dead[i]) cs.push(i); }
    if (!spawn && cs.length) spawn = (rules.time()).toFixed(1) + 's ' + cs.length + ' creeps';
    for (let L = 0; L < 3; L++) if (!met[L]) {
      for (const i of cs) for (const j of cs) if (f.team[i] === 0 && f.team[j] === 1 && Math.hypot(f.x[i] - f.x[j], f.z[i] - f.z[j]) < 5.5) {
        const [s, d] = lm.project(L, (f.x[i] + f.x[j]) / 2, (f.z[i] + f.z[j]) / 2); if (d < 6) { met[L] = (s / lens[L]).toFixed(2) + '@' + rules.time().toFixed(0) + 's'; }
      }
    }
  }
  console.log(seed, 'first creeps', spawn, 'lane lengths', lens.map(Math.round).join('/'), 'first contact (progress@time)', met.join(' '));
}
