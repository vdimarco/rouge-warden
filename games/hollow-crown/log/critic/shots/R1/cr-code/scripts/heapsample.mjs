// CR-code R1: sampling heap profile of match ticks (bots + sim + rules) after a warm-up; top allocating functions.
// node --expose-gc heapsample.mjs [seed] [warm] [ticks]
import fs from 'node:fs';
import { Session } from 'node:inspector/promises';
const R = new URL('../../../../../../../../public/hollow-crown/', import.meta.url);
const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const seed = +(process.argv[2] || 1), warm = +(process.argv[3] || 3000), N = +(process.argv[4] || 3000);
const m = createHeadlessMatch({ level, seed, difficulty: 'normal', size: 5 });
m.step(warm);
const s = new Session(); s.connect();
await s.post('HeapProfiler.enable');
await s.post('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
m.step(N);
const { profile } = await s.post('HeapProfiler.stopSampling');
const self = new Map();
(function walk(n, parent) {
  const cf = n.callFrame; let key = `${cf.functionName || '(anon)'} ${cf.url.replace(/.*hollow-crown\//, '')}:${cf.lineNumber + 1}`;
  const own = key; if (!cf.url && parent) key = `${cf.functionName} <- ${parent}`;
  const b = n.selfSize; if (b) self.set(key, (self.get(key) || 0) + b);
  for (const c of n.children) walk(c, cf.url ? own : parent);
})(profile.head);
const tot = [...self.values()].reduce((a, b) => a + b, 0);
console.log(`ticks ${N} after ${warm}; sampled total ${(tot / N).toFixed(0)} B/tick`);
for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`${(v / N).toFixed(0).padStart(7)} B/tick  ${k}`);
process.exit(0);
