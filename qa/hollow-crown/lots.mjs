// Drawn Lots bot runs (R6 P6E): the second mode played by bots, with the stuck gate.
// node qa/hollow-crown/lots.mjs <matches> <difficulty> <seed> [--size 3|5] [--jobs N] [--quiet]
//   Each match: drawLots({ seed, size }) (modes/lots.js), the redraw taken on odd seeds, then
//   lotStart(lot, { difficulty }) handed to view/match.js createMatch, exactly as main.js does, with the
//   player's hero played by a bot (playerBot). The match runs to its end (at most 10:05).
// Checks:
//   - every lineup is two teams of <size> with no hero on both sides, and the player's hero is in its team
//   - every match ends with a result, at 10:00 or before (D3), and at most 2 of 10 on the time limit
//   - stuck gate: no unit stuck over 5 s (the sim's 'stuck' event), and no unit that wants to move stands
//     still over 5 s (the stand-still measure of bot.mjs, which new orders do not reset)
//   - every hero casts at least one ability in each match (the mode does not leave a hero idle)
// Info: winner, end reason, length, kills, structures lost, worst stand-still unit, sim ms a tick.
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const R = process.env.HC_ROOT ? new URL('file://' + process.env.HC_ROOT.replace(/\/?$/, '/')) : new URL('../../public/hollow-crown/', import.meta.url);
const STUCK_LIMIT = 150; // ticks: 5 s

async function play({ seed, difficulty, size }) {
  const { createMatch } = await import(new URL('game/view/match.js', R));
  const { drawLots, redrawLot, lotStart } = await import(new URL('game/modes/lots.js', R));
  const C = await import(new URL('game/content/index.js', R));
  const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
  let lot = drawLots({ seed, size });
  if (seed % 2) lot = redrawLot(lot);
  const p = lotStart(lot, { difficulty });
  const m = createMatch({ level, seed, side: p.side, hero: p.hero, difficulty: p.difficulty, allies: p.allies, size: p.size, playerBot: true, picks: p.draft.picks, bans: [] });
  const { ctx, rules } = m, w = ctx.world, f = w.f;
  const heroOf = new Map(m.heroes.map((h) => [h.id, h]));
  const casts = new Map(m.heroes.map((h) => [h.id, 0]));
  let stuckWorst = 0, stuckUnit = '';
  const kills = [0, 0], lost = [0, 0];
  ctx.events.on('cast', (e) => { if (casts.has(e.unit)) casts.set(e.unit, casts.get(e.unit) + 1); });
  ctx.events.on('heroKilled', (e) => { if (e.killer >= 0) kills[1 - e.team]++; });
  ctx.events.on('structureDestroyed', (e) => { lost[e.team]++; });
  ctx.events.on('stuck', (e) => {
    if (e.ticks > stuckWorst && w.alive(e.unit)) { stuckWorst = e.ticks; const i = w.idx(e.unit); stuckUnit = `${ctx.kindList[f.kind[i]].name}@${f.x[i].toFixed(1)},${f.z[i].toFixed(1)}`; }
  });
  // stand-still (bot.mjs): a unit with a move order, no cast, no scripted motion, under 0.3 tiles in a second
  const cap = f.x.length, acc = new Int32Array(cap), seen = new Int32Array(cap).fill(-1);
  const px = new Float32Array(cap), pz = new Float32Array(cap);
  const still = { s: 0, at: '' };
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function sampleStill() {
    for (let k = 0; k < w.count; k++) {
      const i = w.live[k];
      if (!(f.mask[i] & (4 | 8 | 16)) || !(f.mask[i] & 1) || (f.mask[i] & 32)) continue;
      const id = w.id(i), dx = f.x[i] - px[i], dz = f.z[i] - pz[i];
      const wants = !f.dead[i] && f.moveMode[i] !== 0 && f.castPhase[i] === 0 && f.mvKind[i] === 0;
      if (seen[i] !== id || !wants || dx * dx + dz * dz >= 0.09) acc[i] = 0; else acc[i] += 30;
      seen[i] = id; px[i] = f.x[i]; pz[i] = f.z[i];
      if (acc[i] > still.s) { still.s = acc[i]; still.at = `${ctx.kindList[f.kind[i]].name}@${f.x[i].toFixed(1)},${f.z[i].toFixed(1)} ${clock(rules.time())}`; }
    }
  }
  const LIMIT = (C.ECONOMY.hardStop + 5) * 30, t0 = performance.now();
  while (rules.winner() < 0 && m.ticks < LIMIT) { m.step(); if (m.ticks % 30 === 0) sampleStill(); }
  const st = rules.state();
  const picks = m.picks.map((t) => t.slice());
  const disjoint = picks[0].every((h) => !picks[1].includes(h)) && picks.every((t) => t.length === size && new Set(t).size === size);
  return {
    seed, difficulty, size, picks, hero: m.player.heroId, team: m.player.team, lotHero: lot.hero, lotTeam: lot.team, redrawn: !!lot.was,
    disjoint, playerOk: m.player.heroId === lot.hero && m.player.team === lot.team && picks[lot.team][0] === lot.hero,
    winner: rules.winner(), reason: st.endReason, length: rules.time(), kills, lost, stuckWorst, stuckUnit, still,
    idleHeroes: [...casts].filter(([, n]) => n === 0).map(([id]) => heroOf.get(id).heroId), tickMs: (performance.now() - t0) / m.ticks,
  };
}

if (!isMainThread) { parentPort.postMessage(await play(workerData)); }
else {
  const args = process.argv.slice(2), pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && ['--size', '--jobs'].includes(args[i - 1])));
  const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
  const matches = +(pos[0] || 10), difficulty = pos[1] || 'normal', seed = +(pos[2] || 1), size = +flag('--size', 3);
  const jobs = Math.max(1, +flag('--jobs', Math.min(4, os.cpus().length))), quiet = args.includes('--quiet');
  const specs = Array.from({ length: matches }, (_, k) => ({ seed: seed + k, difficulty, size }));
  console.log(`Drawn Lots: ${matches} matches, ${difficulty}, ${size}v${size}, seeds ${seed}..${seed + matches - 1}, ${jobs} at once`);
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const res = new Array(specs.length);
  await new Promise((resolve, reject) => {
    let next = 0, running = 0;
    const launch = () => {
      if (next >= specs.length) { if (!running) resolve(); return; }
      const k = next++; running++;
      const wk = new Worker(new URL(import.meta.url), { workerData: specs[k] });
      wk.once('message', (r) => { res[k] = r; });
      wk.once('error', reject);
      wk.once('exit', () => {
        running--;
        const r = res[k];
        if (r && !quiet) console.log(`  seed ${r.seed}: ${r.picks[r.team].join(' ')} vs ${r.picks[1 - r.team].join(' ')} (player ${r.hero}${r.redrawn ? ', redrawn' : ''}, team ${r.team}); winner ${r.winner} (${r.reason}) at ${mmss(r.length)}; kills ${r.kills.join('-')}; lost ${r.lost.join('-')}; stuck ${(r.stuckWorst / 30).toFixed(1)} s ${r.stuckUnit}; still ${(r.still.s / 30).toFixed(0)} s ${r.still.at}; ${r.tickMs.toFixed(2)} ms a tick`);
        launch();
      });
    };
    for (let k = 0; k < jobs; k++) launch();
  });
  const checks = [];
  const check = (name, ok, info) => { checks.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${info}`); };
  check('lineups are two disjoint teams with the drawn hero first', res.every((r) => r.disjoint && r.playerOk), `${res.filter((r) => r.disjoint && r.playerOk).length}/${res.length}`);
  const ended = res.filter((r) => r.winner >= 0 && r.length <= 600.5);
  check('every match ends by 10:00 (D3)', ended.length === res.length, `${ended.length}/${res.length}; lengths ${res.map((r) => mmss(r.length)).join(' ')}`);
  const limit = res.filter((r) => r.reason !== 'crownstone' && r.reason !== 'surrender').length;
  check('at most 2 in 10 on the time limit', limit <= Math.floor(res.length / 5), `${limit}/${res.length} (${[...new Set(res.map((r) => r.reason))].join(', ')})`);
  const band = res.filter((r) => r.length >= 420 && r.length <= 600.5).length;
  console.log(`INFO 7:00 to 10:00: ${band}/${res.length}`);
  const sw = Math.max(...res.map((r) => r.stuckWorst));
  check('no unit stuck over 5 s (sim)', sw <= STUCK_LIMIT, `worst ${(sw / 30).toFixed(1)} s ${res.find((r) => r.stuckWorst === sw).stuckUnit}`);
  const st = Math.max(...res.map((r) => r.still.s));
  check('no unit stands still over 5 s while it wants to move', st <= STUCK_LIMIT, `worst ${(st / 30).toFixed(0)} s ${res.find((r) => r.still.s === st).still.at}`);
  const idle = res.filter((r) => r.idleHeroes.length);
  check('every hero casts in every match', !idle.length, idle.length ? idle.map((r) => `seed ${r.seed}: ${r.idleHeroes.join(' ')}`).join('; ') : `${res.length}/${res.length}`);
  const wins = [0, 0];
  for (const r of res) if (r.winner === 0 || r.winner === 1) wins[r.winner]++;
  const pw = res.filter((r) => r.winner === r.team).length;
  console.log(`INFO side wins ${wins.join('-')}; the drawn player's team won ${pw}/${res.length}; heroes seen ${new Set(res.flatMap((r) => r.picks.flat())).size}`);
  process.exit(checks.every(Boolean) ? 0 : 1);
}
