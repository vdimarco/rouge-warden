// Chain (scarf) settle in game: after each turn-around of a walking Sparkslinger in lane-dusk, the time
// until the scarf tip (world, relative to the scarf root) stays within 0.5 px of where it is 1.0 s
// later (steady state while walking on).
import { runScene, jointWorld, PX } from './game_harness.mjs';
for (const fps of [30, 60, 144]) {
  const rows = []; let py = null; const flips = [];
  runScene('lane-dusk', { fps, seconds: 10, onFrame({ time, units }) {
    const u = units.find((u) => u.a.unit === 'sparkslinger'); if (!u) return;
    const r = u.rig, a = r.names.indexOf('scarf1'), b = r.names.indexOf('scarf2');
    const A0 = jointWorld(u, a), B0 = jointWorld(u, b);
    // tip of scarf2: carried point = rest joint + tip
    const S = u.skin, o = b * 12, R = u.rest, tx = R[o + 3] + r.tip[b * 3], ty = R[o + 7] + r.tip[b * 3 + 1], tz = R[o + 11] + r.tip[b * 3 + 2];
    const mx = S[o] * tx + S[o + 1] * ty + S[o + 2] * tz + S[o + 3], my = S[o + 4] * tx + S[o + 5] * ty + S[o + 6] * tz + S[o + 7], mz = S[o + 8] * tx + S[o + 9] * ty + S[o + 10] * tz + S[o + 11];
    // model space tip relative to scarf1 joint (body frame), px
    const ax = S[a * 12] * R[a * 12 + 3] + S[a * 12 + 1] * R[a * 12 + 7] + S[a * 12 + 2] * R[a * 12 + 11] + S[a * 12 + 3];
    const ay = S[a * 12 + 4] * R[a * 12 + 3] + S[a * 12 + 5] * R[a * 12 + 7] + S[a * 12 + 6] * R[a * 12 + 11] + S[a * 12 + 7];
    const az = S[a * 12 + 8] * R[a * 12 + 3] + S[a * 12 + 9] * R[a * 12 + 7] + S[a * 12 + 10] * R[a * 12 + 11] + S[a * 12 + 11];
    rows.push([time, (mx - ax) * u.scale * PX, (my - ay) * u.scale * PX, (mz - az) * u.scale * PX]);
    if (py != null && Math.abs(u.yaw - py) > 0.5) flips.push(time); py = u.yaw;
  } });
  const out = [];
  for (const f of flips) {
    const ref = rows.find((r) => r[0] >= f + 1.0); if (!ref) continue;
    let last = f;
    for (const r of rows) { if (r[0] < f || r[0] > f + 1.0) continue; if (Math.hypot(r[1] - ref[1], r[2] - ref[2], r[3] - ref[3]) > 0.5) last = r[0]; }
    const peak = Math.max(...rows.filter((r) => r[0] >= f && r[0] <= f + 1).map((r) => Math.hypot(r[1] - ref[1], r[2] - ref[2], r[3] - ref[3])));
    out.push(`flip t=${f.toFixed(2)}: settle ${(last - f).toFixed(2)} s, peak ${peak.toFixed(1)} px`);
  }
  console.log(`@${fps}: ${out.join(' | ')}`);
}
