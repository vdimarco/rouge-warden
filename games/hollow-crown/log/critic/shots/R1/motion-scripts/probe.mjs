import { runMatch } from './match_harness.mjs';
const t0 = Date.now();
const seen = new Map();
const simTypes = {};
runMatch({ seed: 1, fromTick: 30 * 60 * 3, seconds: 20, fps: 30, seeAll: true,
  onSim(e, type) { simTypes[type] = (simTypes[type] || 0) + 1; },
  onFrame({ units, mirror }) { for (const u of units) { const k = u.a.unit; const s = seen.get(k) || new Set(); s.add(u.a.clip); seen.set(k, s); } } });
console.log('ms', Date.now() - t0);
for (const [k, s] of seen) console.log(k, [...s].join(','));
console.log(simTypes);
