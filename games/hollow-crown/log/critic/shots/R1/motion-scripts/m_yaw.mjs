// Drawn yaw change per frame in the match: frames over the 720 deg/s turn rate, per unit kind, at 60 fps.
import { runMatch } from './match_harness.mjs';
const fps = +(process.argv[2] || 60); const py = new Map(); const agg = {};
runMatch({ seed: 1, fps, seconds: 20, fromTick: 5400, seeAll: true, onFrame({ units, n }) { for (const u of units) { const p = py.get(u.simId); py.set(u.simId, u.yaw); if (p == null || n < 2) continue; let d = u.yaw - p; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; const r = Math.abs(d) * fps * 180 / Math.PI;
  const a = agg[u.a.unit] || (agg[u.a.unit] = { n: 0, over: 0, max: 0, big: 0 }); a.n++; if (r > 730) a.over++; if (Math.abs(d) * 180 / Math.PI > 90) a.big++; a.max = Math.max(a.max, Math.abs(d) * 180 / Math.PI); } } });
for (const [u, a] of Object.entries(agg)) console.log(`${u.padEnd(13)} frames ${a.n}: turning faster than 720 deg/s ${a.over}, single-frame turns over 90 deg ${a.big}, largest one-frame turn ${a.max.toFixed(0)} deg`);
