// Frames where an attack clip plays while the unit travels (> 1 tile/s), per unit, and the foot slide then.
import { runMatch, jointWorld, A, PX, TABLES } from './match_harness.mjs';
const fps = +(process.argv[2] || 60), from = +(process.argv[3] || 5400), secs = +(process.argv[4] || 20);
const last = new Map(); const agg = {};
runMatch({ seed: 1, fps, seconds: secs, fromTick: from, seeAll: true, onFrame({ n, units }) {
  for (const u of units) {
    const p = last.get(u.simId); last.set(u.simId, [u.x, u.z]);
    if (!p || n < 2) continue;
    const sp = Math.hypot(u.x - p[0], u.z - p[1]) * fps;
    const a = agg[u.a.unit] || (agg[u.a.unit] = { atk: 0, atkMove: 0, loco: 0, locoSlow: 0, idle: 0, idleMove: 0, maxSp: 0, rateMin: 9, rateMax: 0 });
    if (/^attack/.test(u.a.clip)) { a.atk++; if (sp > 1) { a.atkMove++; a.maxSp = Math.max(a.maxSp, sp); } }
    else if (u.a.clip === 'walk' || u.a.clip === 'run') { a.loco++; a.rateMin = Math.min(a.rateMin, u.a.rate); a.rateMax = Math.max(a.rateMax, u.a.rate); const clip = u.def.clips[u.a.clip]; const v0 = clip.stride / clip.length; if (sp < 0.7 * v0) a.locoSlow++; }
    else if (u.a.clip === 'idle') { a.idle++; if (sp > 0.5) a.idleMove++; }
  }
} });
for (const [u, a] of Object.entries(agg)) console.log(`${u.padEnd(13)} attack frames ${a.atk}, travelling > 1 tile/s ${a.atkMove} (${(a.atkMove / Math.max(1, a.atk) * 100).toFixed(1)}%, max ${a.maxSp.toFixed(2)} t/s) | loco frames ${a.loco}, below 0.7x clip speed ${a.locoSlow}, rate ${a.rateMin.toFixed(2)}..${a.rateMax.toFixed(2)} | idle frames ${a.idle}, travelling > 0.5 t/s ${a.idleMove}`);
