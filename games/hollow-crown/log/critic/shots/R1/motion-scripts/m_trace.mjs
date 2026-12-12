// Trace one unit kind's feet, speed and clip per frame in the match.
import { runMatch, jointWorld, A, PX, TABLES } from './match_harness.mjs';
const want = process.argv[2] || 'kilnguard', fps = +(process.argv[3] || 60), from = +(process.argv[4] || 5400), secs = +(process.argv[5] || 12);
const P = new Float64Array(3); const tr = new Map();
runMatch({ seed: 1, fps, seconds: secs, fromTick: from, seeAll: true, onFrame({ n, units, tick }) {
  for (const u of units) { if (u.a.unit !== want) continue;
    const legs = A.autoLegs(u.def); const t = tr.get(u.simId) || []; tr.set(u.simId, t);
    const feet = legs.map((l) => { jointWorld(u, l.end, P); return [P[0], P[1], P[2]]; });
    t.push({ n, tick, x: u.x, z: u.z, clip: u.a.clip, time: u.a.time, rate: u.a.rate, feet, stepped: u.a.stepped, sc: u.scale }); }
} });
// find the unit with the worst contiguous foot slide
let best = null;
for (const [id, t] of tr) {
  for (let k = 0; k < 2; k++) { const lo = Math.min(...t.map((r) => r.feet[k][1])); let st = null;
    for (const r of t) { if (r.feet[k][1] <= lo + 0.5 / PX) { if (!st) st = r; const d = Math.hypot(r.feet[k][0] - st.feet[k][0], r.feet[k][2] - st.feet[k][2]) * PX; if (!best || d > best.d) best = { id, k, d, st, end: r }; } else st = null; } }
}
console.log('worst', best.id, 'leg', best.k, best.d.toFixed(2), 'px from frame', best.st.n, 'to', best.end.n);
const t = tr.get(best.id); const lo = Math.min(...t.map((r) => r.feet[best.k][1]));
for (const r of t.filter((r) => r.n >= best.st.n - 4 && r.n <= best.end.n + 2).filter((_, i) => i % 3 === 0)) {
  const prev = t[t.indexOf(r) - 1];
  const sp = prev ? Math.hypot(r.x - prev.x, r.z - prev.z) * fps : 0;
  console.log(`n ${r.n} tick ${r.tick} ${r.clip}@${r.time.toFixed(3)} rate ${r.rate.toFixed(2)} speed ${sp.toFixed(2)} t/s footY ${((r.feet[best.k][1] - lo) * PX).toFixed(2)} px footXZ ${(r.feet[best.k][0] * PX).toFixed(1)},${(r.feet[best.k][2] * PX).toFixed(1)} other footY ${((r.feet[1 - best.k][1] - lo) * PX).toFixed(2)}`);
}
// lift range per leg over the walk clip
const walk = t.filter((r) => r.clip === 'walk' || r.clip === 'run');
for (let k = 0; k < 2; k++) { const ys = walk.map((r) => (r.feet[k][1] - lo) * PX); console.log('leg', k, 'walk foot height range', Math.min(...ys).toFixed(2), Math.max(...ys).toFixed(2), 'px'); }
