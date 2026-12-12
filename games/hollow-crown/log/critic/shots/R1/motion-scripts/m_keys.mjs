// In-game joint angles against the pose table. On frames where the game takes a pose step (any joint
// rotation changes), each joint's local rotation (from the drawn skin matrices) is compared with the
// table sampled at the animator's clip time +- one pose period (best match, like m1). IK-driven joints
// (legs, arms, hands, weapon) are left out. Reports joints more than 5 deg from every table pose.
import { runMatch, A, TABLES } from './match_harness.mjs';
const scene = 'match', fps = +(process.argv[3] || 60), secs = +(process.argv[4] || 10);
const IK = /^(thigh|shin|foot|toe|upperArm|foreArm|hand|weapon|finger|claw)/;
function q2m(q, o, m) { const x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
  m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - z * w); m[2] = 2 * (x * z + y * w);
  m[3] = 2 * (x * y + z * w); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - x * w);
  m[6] = 2 * (x * z - y * w); m[7] = 2 * (y * z + x * w); m[8] = 1 - 2 * (x * x + y * y); return m; }
const ang = (a, b) => { let tr = 0; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) tr += a[r * 3 + c] * b[r * 3 + c]; return Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2))) * 180 / Math.PI; };
const cache = new Map();
function tableLocal(id, clip, t) {
  const k = id + clip + t.toFixed(4); if (cache.has(k)) return cache.get(k);
  const def = TABLES[id], S = A.createSample(def.jointCount); A.sampleClip(def.clips[clip], t, S);
  const q = new Float32Array(def.jointCount * 4); A.anglesToQuats(def, S.angles, q);
  const ms = []; for (let j = 0; j < def.jointCount; j++) ms.push(q2m(q, j * 4, new Float64Array(9)));
  cache.set(k, ms); return ms;
}
const res = new Map();
const prev = new Map();
runMatch({ seed: 1, fromTick: 5400, seeAll: true, fps, seconds: secs, onFrame({ n, units }) {
  if (n < fps) return;
  for (const u of units) {
    const def = TABLES[u.a.unit], rig = u.rig, S = u.skin, J = def.jointCount;
    const p = prev.get(u.simId); prev.set(u.simId, S);
    if (!p) continue;
    let stepped = false; for (let j = 0; j < J && !stepped; j++) for (const q of [0, 1, 2, 4, 5, 6, 8, 9, 10]) if (Math.abs(S[j * 12 + q] - p[j * 12 + q]) > 1e-4) { stepped = true; break; }
    if (!stepped) continue;
    const clip = def.clips[u.a.clip]; if (!clip) continue; if (u.a.time < 0.16) continue; // skip crossfade frames
    const per = 1 / def.poseHz, L = clip.length;
    const W = (j) => [S[j * 12], S[j * 12 + 1], S[j * 12 + 2], S[j * 12 + 4], S[j * 12 + 5], S[j * 12 + 6], S[j * 12 + 8], S[j * 12 + 9], S[j * 12 + 10]];
    const mt = (a, b) => { const o = new Float64Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { let s = 0; for (let k = 0; k < 3; k++) s += a[k * 3 + r] * b[k * 3 + c]; o[r * 3 + c] = s; } return o; };
    const samples = []; for (let dt = -per; dt <= per + 1e-9; dt += per / 6) { let t = u.a.time + dt; if (clip.loop) t = ((t % L) + L) % L; else t = Math.max(0, Math.min(L, t)); samples.push(tableLocal(u.a.unit, u.a.clip, t)); }
    for (let j = 0; j < J; j++) {
      const par = rig.parent[j]; if (par < 0) continue;
      const name = rig.names[j]; if (IK.test(name)) continue;
      const loc = mt(W(par), W(j));
      let best = 1e9; for (const s of samples) best = Math.min(best, ang(loc, s[j]));
      const key = u.a.unit + ' ' + name;
      const r = res.get(key) || { max: 0, at: '', over: 0, n: 0 }; r.n++;
      if (best > 5) r.over++;
      if (best > r.max) { r.max = best; r.at = u.a.clip + '@' + u.a.time.toFixed(2) + ' ' + u.a.mode; }
      res.set(key, r);
    }
  }
} });
const rows = [...res.entries()].filter(([, r]) => r.max > 5).sort((a, b) => b[1].max - a[1].max);
console.log(`${scene} @${fps} fps: joints (outside IK chains) more than 5 deg from every table pose within +- one pose period, on pose-step frames`);
for (const [k, r] of rows) console.log(`  ${k.padEnd(26)} worst ${r.max.toFixed(1)} deg at ${r.at}; ${r.over}/${r.n} step frames over 5 deg`);
console.log(`  joints checked: ${res.size}, within 5 deg on every step frame: ${[...res.values()].filter((r) => r.max <= 5).length}`);
