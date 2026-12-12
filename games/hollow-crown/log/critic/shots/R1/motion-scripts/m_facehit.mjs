// Facing at the frame of each attack's anim hit/release: angle between the drawn body yaw and the target.
import { runMatch, PX } from './match_harness.mjs';
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const fps = 60; let seen = 0; const out = {}; const startFace = {};
runMatch({ seed: 1, fps, seconds: 20, fromTick: 5400, seeAll: true, onFrame({ units, animEv, mirror }) {
  const fresh = animEv.slice(seen); seen = animEv.length;
  for (const e of fresh) {
    if (!(e.name === 'hit' || e.name === 'release') || !/^attack/.test(e.clip)) continue;
    const u = units.find((v) => v.i === e.i); if (!u) continue;
    const t = mirror.f.tgt[e.i]; if (t < 0 || !mirror.f.alive[t]) continue;
    const d = Math.abs(wrap(Math.atan2(mirror.f.x[t] - u.x, mirror.f.z[t] - u.z) - u.yaw)) * 180 / Math.PI;
    const dist = Math.hypot(mirror.f.x[t] - u.x, mirror.f.z[t] - u.z);
    const b = out[u.a.unit] || (out[u.a.unit] = { n: 0, o15: 0, o30: 0, max: 0, ds: [] }); b.n++; if (d > 15) b.o15++; if (d > 30) b.o30++; b.max = Math.max(b.max, d); b.ds.push(d);
  }
} });
for (const [u, b] of Object.entries(out)) { b.ds.sort((x, y) => x - y); console.log(`${u.padEnd(13)} hits ${b.n}: median ${b.ds[b.ds.length >> 1].toFixed(1)} deg, >15 deg ${b.o15}, >30 deg ${b.o30}, max ${b.max.toFixed(1)}`); }
