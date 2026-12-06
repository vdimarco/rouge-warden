// M1: is each key pose shown (held pose within 5 deg on every joint) at any displayed frame within +-1 pose period of its time?
// M1b: pose-step lag: at the key's exact time, how far is the displayed pose from the key.
import { A, units, qang, keyQuats } from './common.mjs';
const FPS = +(process.argv[2] || 60), dt = 1 / FPS;
const rows = []; let nKeys = 0, nMiss = 0, nAtMiss = 0;
const byUnit = {};
for (const def of Object.values(units)) for (const clip of Object.values(def.clips)) {
  if (clip.additive) continue;
  const rig = A.createRig(def);
  const an = A.createAnimator(rig, def.clips, { feet: false });
  an.play(clip.name, { fade: 0, loop: false });
  const per = 1 / def.poseHz;
  const frames = [];
  let t = 0;
  frames.push({ t: 0, q: Float32Array.from(an.update(0).pose.quats) });
  while (t < clip.length + per) { an.update(dt); t += dt; frames.push({ t, q: Float32Array.from(an.pose.quats) }); }
  clip.keys.forEach((k, ki) => {
    const kq = keyQuats(def, clip, ki);
    let best = Infinity, at = Infinity, atT = 0;
    for (const f of frames) {
      if (Math.abs(f.t - k.t) > per + 1e-6) continue;
      let m = 0; for (let j = 0; j < def.jointCount; j++) m = Math.max(m, qang(f.q, j*4, kq, j*4));
      best = Math.min(best, m);
    }
    // the frame shown at the key's time (first frame with f.t >= k.t)
    const f = frames.find((f) => f.t >= k.t - 1e-9) || frames[frames.length-1];
    let m = 0, worstJ = ''; for (let j = 0; j < def.jointCount; j++) { const a = qang(f.q, j*4, kq, j*4); if (a > m) { m = a; worstJ = def.rig.joints[j].name; } }
    nKeys++; if (best > 5) nMiss++; if (m > 5) nAtMiss++;
    const u = byUnit[def.id] ||= { keys: 0, neverShown: 0, offAtTime: 0, worstAt: 0, worstWhere: '' };
    u.keys++; if (best > 5) u.neverShown++; if (m > 5) u.offAtTime++;
    if (m > u.worstAt) { u.worstAt = m; u.worstWhere = `${clip.name}@${k.t} ${worstJ} (${k.impact ? 'impact' : 'plain'})`; }
    rows.push({ unit: def.id, clip: clip.name, t: k.t, best, atTime: m, onGrid: Math.abs(k.t*def.poseHz - Math.round(k.t*def.poseHz)) < 1e-3, impact: k.impact });
  });
}
console.log(`fps ${FPS}: keys ${nKeys}; never shown within 5 deg (+-1 pose period): ${nMiss}; off by >5 deg at the key's own time: ${nAtMiss}`);
for (const [id, u] of Object.entries(byUnit)) console.log(`  ${id.padEnd(12)} poseHz ${units[id].poseHz} keys ${u.keys} neverShown ${u.neverShown} offAtTime ${u.offAtTime} worst ${u.worstAt.toFixed(1)} deg at ${u.worstWhere}`);
const off = rows.filter(r => !r.onGrid); console.log(`  keys off the poseHz grid: ${off.length}/${rows.length}`);
const never = rows.filter(r => r.best > 5).sort((a,b)=>b.best-a.best).slice(0,12);
for (const r of never) console.log(`  NEVER ${r.unit}.${r.clip}@${r.t} best ${r.best.toFixed(1)} deg`);
