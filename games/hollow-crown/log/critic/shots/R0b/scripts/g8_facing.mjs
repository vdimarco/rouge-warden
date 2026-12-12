// Attackers in clash-night: angle between the unit's facing (yaw) and its nearest enemy (the head's look-at target).
import { runScene } from './game_harness.mjs';
const out = new Map();
runScene('clash-night', { fps: 30, seconds: 2, onFrame({ units, world }) {
  const f = world.f;
  for (const u of units) {
    if (!f.atkEvery[u.i]) continue;
    let best = -1, bd = 1e9; world.each((k) => { if (f.team[k] !== f.team[u.i]) { const d = (f.x[k] - f.x[u.i]) ** 2 + (f.z[k] - f.z[u.i]) ** 2; if (d < bd) { bd = d; best = k; } } });
    const want = Math.atan2(f.x[best] - f.x[u.i], f.z[best] - f.z[u.i]);
    let d = Math.abs(((want - u.yaw) * 180 / Math.PI + 540) % 360 - 180);
    out.set(u.i, `${u.a.unit} off-facing ${d.toFixed(0)} deg, target ${Math.sqrt(bd).toFixed(1)} tiles away`);
  }
} });
for (const [i, s] of out) console.log('#' + i, s);
