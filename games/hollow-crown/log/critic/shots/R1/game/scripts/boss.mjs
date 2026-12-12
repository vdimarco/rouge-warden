import fs from 'node:fs';
const R = new URL('file:///home/user/rouge-warden/public/hollow-crown/');
const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const [s0, s1] = process.argv.slice(2).map(Number);
for (let seed = s0; seed <= s1; seed++) {
  const m = createHeadlessMatch({ level, seed, difficulty: 'normal', size: 5 });
  const { ctx, rules } = m; const w = ctx.world, f = w.f;
  let minPct = 1, attempts = 0, inFight = false, deathsInLair = 0, gMin = 1, gHit = 0;
  const heroIds = new Set(m.heroes.map((h) => h.id));
  ctx.events.on('heroKilled', (e) => { const i = w.idx(e.unit); if (Math.hypot(f.x[i] - rules.boss.x, f.z[i] - rules.boss.z) < 8) deathsInLair++; });
  ctx.events.on('damaged', (e) => { if (rules.guardian && e.target === rules.guardian.id && heroIds.has(e.source)) gHit++; });
  while (rules.winner() < 0 && m.ticks < 1205 * 30) {
    m.step();
    if (m.ticks % 15 === 0 && rules.boss && w.alive(rules.boss.id)) {
      const i = w.idx(rules.boss.id); const pct = f.hp[i] / f.hpMax[i];
      if (pct < minPct) minPct = pct;
      const fighting = pct < 0.98; if (fighting && !inFight) attempts++; inFight = fighting;
    }
    if (m.ticks % 15 === 0 && rules.guardian && w.alive(rules.guardian.id)) { const i = w.idx(rules.guardian.id); gMin = Math.min(gMin, f.hp[i] / f.hpMax[i]); }
  }
  console.log(JSON.stringify({ seed, end: (rules.time() / 60).toFixed(1), bossMinHpPct: Math.round(minPct * 100), attempts, heroDeathsInLair: deathsInLair, mirefinMinHpPct: Math.round(gMin * 100), mirefinHeroHits: gHit }));
}
