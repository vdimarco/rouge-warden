// Secondary motion settle in the match: after a spring passes 2 deg, the time until it stays under 0.5 deg.
import { runMatch } from './match_harness.mjs';
const fps = 60; const tr = new Map(); let T = 0;
runMatch({ seed: 1, fps, seconds: 15, fromTick: 5400, seeAll: true, onFrame({ units, time }) { T = time; for (const u of units) for (const s of u.a.springs) { const k = u.simId + ' ' + u.a.unit + ' ' + s.joint; const l = tr.get(k) || []; l.push([time, Math.abs(s.angle) * 180 / Math.PI]); tr.set(k, l); } } });
const res = {};
for (const [k, l] of tr) { const unit = k.split(' ')[1] + '.' + k.split(' ')[2];
  for (let i = 0; i < l.length; i++) { if (l[i][1] < 2 || (i && l[i - 1][1] >= 2)) continue; let j = i; let last = -1; for (; j < l.length && l[j][0] - l[i][0] < 2; j++) if (l[j][1] >= 0.5) last = j; if (j >= l.length) continue; const s = l[last][0] - l[i][0];
    const r = res[unit] || (res[unit] = { n: 0, max: 0, over: 0 }); r.n++; r.max = Math.max(r.max, s); if (s > 0.5) r.over++; } }
for (const [u, r] of Object.entries(res).sort((a, b) => b[1].max - a[1].max)) console.log(`${u.padEnd(22)} kicks ${r.n}, worst settle ${r.max.toFixed(2)} s, over 0.5 s ${r.over}`);
