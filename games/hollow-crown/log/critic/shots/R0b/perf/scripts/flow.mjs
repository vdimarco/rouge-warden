import { performance } from 'node:perf_hooks';
const R = '/home/user/rouge-warden/public/hollow-crown/engine/';
const { createNavGrid, buildLaneField, refresh } = await import(R + 'nav/index.js');
const { makeSampleLevel } = await import(R + 'level/index.js');
const level = makeSampleLevel();
const g = createNavGrid(level);
console.log('grid', g.w, g.h);
for (const budget of [Infinity, 4000, 1000]) {
  const res = [];
  for (let rep = 0; rep < 5; rep++) {
    for (const li of [0, 1, 2]) {
      const lane = level.lanes[li];
      const field = buildLaneField(g, lane.points, 0);
      const p = lane.points[1];
      const rect = g.block({ x0: p[0] - 6, z0: p[1] - 1.5, x1: p[0] + 1.5, z1: p[1] + 1.5 });
      const d = g.takeDirty();
      let calls = 0, worst = 0, total = 0, done = false;
      while (!done) { const t = performance.now(); done = refresh(field, d[0], budget); const ms = performance.now() - t; calls++; worst = Math.max(worst, ms); total += ms; }
      g.unblock(rect); const d2 = g.takeDirty();
      let w2 = 0, done2 = false; while (!done2) { const t = performance.now(); done2 = refresh(field, d2[0], budget); w2 = Math.max(w2, performance.now() - t); }
      res.push({ calls, worst: +worst.toFixed(2), total: +total.toFixed(2), unblockWorst: +w2.toFixed(2) });
    }
  }
  const worst = Math.max(...res.map(r => r.worst)), med = res.map(r=>r.worst).sort((a,b)=>a-b)[res.length>>1];
  console.log('budget', budget, 'per-call worst max', worst, 'median', med, 'calls', res.map(r=>r.calls).join(','), 'unblock worst', Math.max(...res.map(r=>r.unblockWorst)));
}
// full build time per lane field
let tb = []; for (let k=0;k<6;k++){ const t=performance.now(); buildLaneField(g, level.lanes[k%3].points, k&1); tb.push(performance.now()-t); }
console.log('buildLaneField ms', tb.map(x=>x.toFixed(1)).join(' '));
