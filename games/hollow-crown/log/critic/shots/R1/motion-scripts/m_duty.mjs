// Per locomotion clip on the real display scale, 60 fps: share of frames each foot is down (within 0.5 px
// of its lowest height) and share of frames with no foot down (all feet in the air).
import { A, MODELS, TABLES, PX } from './match_harness.mjs';
for (const id of Object.keys(TABLES).filter((id) => MODELS.recipes[id])) {
  const def = TABLES[id];
  for (const c of Object.keys(def.clips).filter((c) => /^(walk|run|charge)$/.test(c))) {
    const clip = def.clips[c]; const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, {});
    const b = MODELS.build(MODELS.recipes[id], { rig: def, lod: 1 }); const scale = (MODELS.displayHeight(id) || b.displayHeight) / (b.displayHeight / b.displayScale);
    const place = { x: 0, z: 0, yaw: 0, scale }; const v = clip.stride / clip.length; an.play(c, { fade: 0, loop: true }); an.setGroundSpeed(v);
    const legs = an.planter ? an.planter.legs : []; if (!legs.length) continue;
    const P = new Float32Array(3); const H = []; for (let t = 0; t < 4; t += 1 / 60) { place.z += v / 60; an.update(1 / 60, { place }); rig.fk(); if (t < 1) continue; H.push(legs.map((l) => { rig.jointPos(l.end, P); return P[1] * scale * PX; })); }
    const lo = legs.map((_, k) => Math.min(...H.map((h) => h[k])));
    const down = legs.map((_, k) => H.filter((h) => h[k] <= lo[k] + 0.5).length / H.length);
    const air = H.filter((h) => h.every((y, k) => y > lo[k] + 0.5)).length / H.length;
    console.log(`${(id + '.' + c).padEnd(20)} legs ${legs.length} speed ${v.toFixed(2)} t/s | foot down ${down.map((d) => (d * 100).toFixed(0) + '%').join(' ')} | no foot down ${(air * 100).toFixed(0)}% of frames`);
  }
}
