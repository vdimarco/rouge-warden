import fs from 'node:fs';
const R = new URL('file:///home/user/rouge-warden/public/hollow-crown/');
const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
const C = await import(new URL('game/content/index.js', R));
const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const [diff, s0, s1] = process.argv.slice(2);
for (let seed = +s0; seed <= +s1; seed++) {
  const m = createHeadlessMatch({ level, seed, difficulty: diff, size: 5 });
  const { ctx, rules } = m; const w = ctx.world, f = w.f;
  const heroIdx = new Map();
  let neutralKills = [0, 0], creepKillsByHero = 0, creepDeaths = 0, bossDmg = 0;
  const fountain = [[4, 124], [124, 4]];
  ctx.events.on('killed', (e) => {
    const vi = w.idx(e.unit ?? e.target ?? e.id); 
  });
  let low = 0, lowRetreat = 0;
  const prev = new Map();
  const LIMIT = 1205 * 30;
  while (rules.winner() < 0 && m.ticks < LIMIT && m.ticks < 900 * 30) {
    m.step();
    if (m.ticks % 30 === 0) {
      for (const h of m.heroes) {
        const i = w.idx(h.id); if (f.dead[i]) { prev.delete(h.id); continue; }
        const fx = fountain[h.team], d = Math.hypot(f.x[i] - fx[0], f.z[i] - fx[1]);
        const p = prev.get(h.id);
        if (p && p.low) { low++; if (d < p.d - 0.5 || d < 12) lowRetreat++; }
        prev.set(h.id, { d, low: f.hp[i] / f.hpMax[i] < 0.25 });
      }
    }
  }
  const st = rules.state();
  const hs = st.heroes.filter(Boolean);
  const lh = hs.reduce((a, h) => a + h.lastHits, 0) / hs.length;
  const deaths = hs.reduce((a, h) => a + h.deaths, 0);
  const gold = hs.reduce((a, h) => a + h.gold, 0) / hs.length;
  console.log(JSON.stringify({ diff, seed, at: (rules.time() / 60).toFixed(1), lhPerHero: lh.toFixed(1), lhPerMin: (lh / (rules.time() / 60)).toFixed(2), deaths, lowSeconds: low, retreatPct: low ? (100 * lowRetreat / low).toFixed(0) : '-', meanLvl: (hs.reduce((a, h) => a + h.level, 0) / hs.length).toFixed(1), denies: hs.reduce((a, h) => a + (h.denies || 0), 0) }));
}
