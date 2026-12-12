// Critic analysis: lanes, fights, objectives per match. node analyze.mjs seedFrom seedTo [difficulty]
import fs from 'node:fs';
const R = new URL('file:///home/user/rouge-warden/public/hollow-crown/');
const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
const C = await import(new URL('game/content/index.js', R));
const { createLaneMap } = await import(new URL('game/bots/map.js', R));
const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const [a, bb, diff = 'normal'] = process.argv.slice(2);
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const all = [];
for (let seed = +a; seed <= +bb; seed++) {
  const m = createHeadlessMatch({ level, seed, difficulty: diff, size: 5 });
  const { ctx, rules } = m; const w = ctx.world, f = w.f;
  const lm = createLaneMap(level.lanes);
  const heroOf = new Map(m.heroes.map((h) => [h.id, h]));
  const kills = [], guardian = [], boss = [], emp = [], structs = [], camps = [0, 0], holdFast = [];
  let finishing = -1;
  ctx.events.on('heroKilled', (e) => kills.push({ t: rules.time(), team: e.team, n: 1 + (e.assists || []).length }));
  ctx.events.on('guardianKilled', (e) => guardian.push([rules.time(), e.team]));
  ctx.events.on('bossKilled', (e) => boss.push([rules.time(), e.team]));
  ctx.events.on('empowered', (e) => emp.push([rules.time(), e.team, e.lane]));
  ctx.events.on('holdFast', (e) => holdFast.push([rules.time(), e.team]));
  ctx.events.on('finishing', () => { if (finishing < 0) finishing = rules.time(); });
  ctx.events.on('structureDestroyed', (e) => structs.push([rules.time(), e.team, e.structure, e.lane]));
  // lane fronts every 10 s: for each lane, front of team0 creeps (max s) and team1 (min s), as fraction of length
  const fronts = [[], [], []];
  // hero time spent per zone
  const LIMIT = (C.ECONOMY.hardStop + 5) * 30;
  let deadHeroTicks = 0, heroTicks = 0, lowHpDeaths = 0;
  const lens = level.lanes.map((ln, k) => { let s = 0; for (let j = 1; j < ln.points.length; j++) s += Math.hypot(ln.points[j][0] - ln.points[j - 1][0], ln.points[j][1] - ln.points[j - 1][1]); return s; });
  while (rules.winner() < 0 && m.ticks < LIMIT) {
    m.step();
    if (m.ticks % 300 === 0) {
      const mx = [[-1, -1, -1], [1e9, 1e9, 1e9]];
      for (let k = 0; k < w.count; k++) {
        const i = w.live[k];
        if (!(f.mask[i] & 8) || f.dead[i]) continue;
        let bestK = -1, bestD = 6, bestS = 0;
        for (let L = 0; L < 3; L++) { const [s, d] = lm.project(L, f.x[i], f.z[i]); if (d < bestD) { bestD = d; bestK = L; bestS = s; } }
        if (bestK < 0) continue;
        const t = f.team[i];
        if (t === 0) mx[0][bestK] = Math.max(mx[0][bestK], bestS); else if (t === 1) mx[1][bestK] = Math.min(mx[1][bestK], bestS);
      }
      for (let L = 0; L < 3; L++) {
        const a0 = mx[0][L], a1 = mx[1][L];
        fronts[L].push([rules.time(), a0 >= 0 ? a0 / lens[L] : null, a1 < 1e9 ? a1 / lens[L] : null]);
      }
    }
  }
  const t = rules.time(), st = rules.state();
  // teamfights: clusters of kills within 12 s with >= 3 kills
  let fights = 0, i = 0;
  while (i < kills.length) { let j = i; while (j + 1 < kills.length && kills[j + 1].t - kills[j].t <= 12) j++; if (j - i + 1 >= 3) fights++; i = j + 1; }
  // laning: clash point (mid of fronts) for t <= 300 per lane
  const clash = fronts.map((fr) => { const v = fr.filter(([tt, x, y]) => tt > 40 && tt <= 300 && x != null && y != null).map(([, x, y]) => (x + y) / 2); return v.length ? [Math.min(...v), Math.max(...v), v.reduce((s, x) => s + x, 0) / v.length] : null; });
  const heroesSt = st.heroes.filter(Boolean);
  const lvl = heroesSt.map((h) => h.level), lh = heroesSt.map((h) => h.lastHits);
  const killsBy5 = [0, 300, 600, 900, 1200].map((x, k, arr) => k ? kills.filter((q) => q.t > arr[k - 1] && q.t <= x).length : 0).slice(1);
  const r = { seed, winner: rules.winner(), reason: st.endReason, t: fmt(t), secs: t, kills: st.score, killsPer5min: killsBy5, fights, firstBlood: kills.length ? fmt(kills[0].t) : '-',
    mirefin: guardian.map(([x, tm]) => fmt(x) + 'T' + tm).join(' '), boss: boss.length, empowered: emp.map(([x, tm, l]) => fmt(x) + 'T' + tm + 'L' + l).join(' '), holdFast: holdFast.length, finishing: finishing >= 0 ? fmt(finishing) : '-',
    structsLost: [0, 1].map((tm) => structs.filter((s) => s[1] === tm).length), structsByType: structs.map((s) => fmt(s[0]) + ' T' + s[1] + ' ' + s[2] + (s[3] >= 0 ? 'L' + s[3] : '')).join(', '),
    lvl: [Math.min(...lvl), Math.max(...lvl), (lvl.reduce((a, b) => a + b, 0) / lvl.length).toFixed(1)], lastHits: [Math.min(...lh), Math.max(...lh)],
    clash: clash.map((c) => c && c.map((x) => x.toFixed(2)).join('/')) };
  all.push(r);
  console.log(JSON.stringify(r));
}
