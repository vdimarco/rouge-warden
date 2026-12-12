import { runMatch } from './match_harness.mjs';
const fps = 60; const rows = []; const py = new Map();
runMatch({ seed: 1, fps, seconds: 8, fromTick: 5400, seeAll: true, onFrame({ units, time }) { for (const u of units) { if (u.a.unit !== 'mirrow') continue; const p = py.get(u.simId); py.set(u.simId, u.yaw); const s = u.a.springs.find((x) => x.joint === 'wingL'); let d = p == null ? 0 : u.yaw - p; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; rows.push([u.simId, time, s.angle * 180 / Math.PI, d * fps * 180 / Math.PI, u.a.clip]); } } });
const id = rows[0][0]; const mine = rows.filter((r) => r[0] === id);
let still = 0, stillHi = 0; for (const r of mine) { if (Math.abs(r[3]) < 1) { still++; if (Math.abs(r[2]) > 0.5) stillHi++; } }
console.log('mirrow', id, 'frames', mine.length, 'frames with yaw rate < 1 deg/s', still, 'of which wing spring > 0.5 deg', stillHi);
for (const r of mine.filter((_, i) => i % 20 === 0).slice(0, 24)) console.log(`t ${r[1].toFixed(2)} wingL ${r[2].toFixed(2)} deg yawRate ${r[3].toFixed(0)} deg/s ${r[4]}`);
