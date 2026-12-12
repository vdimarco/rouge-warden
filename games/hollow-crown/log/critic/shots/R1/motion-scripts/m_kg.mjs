import { A, MODELS, TABLES, PX } from './match_harness.mjs';
const id = process.argv[2] || 'kilnguard', c = process.argv[3] || 'walk', fps = +(process.argv[4] || 60);
const def = TABLES[id], clip = def.clips[c]; const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, {});
const b = MODELS.build(MODELS.recipes[id], { rig: def, lod: 1 }); const scale = (MODELS.displayHeight(id) || b.displayHeight) / (b.displayHeight / b.displayScale);
const place = { x: 0, z: 0, yaw: 0, scale }; const v = clip.stride / clip.length; an.play(c, { fade: 0, loop: true }); an.setGroundSpeed(v);
const legs = an.planter.legs; const P = new Float32Array(3), W = new Float32Array(2); const rows = [];
for (let t = 0; t < 3; t += 1 / fps) { place.z += v / fps; an.update(1 / fps, { place }); rig.fk(); const r = [t, an.time];
  legs.forEach((l) => { rig.jointPos(l.end, P); A.toWorld(place, P[0], P[2], W); r.push(P[1] * scale * PX, W[1] * PX); }); rows.push(r); }
const lo = [0, 1].map((k) => Math.min(...rows.slice(fps).map((r) => r[2 + k * 2])));
for (const r of rows.slice(fps, fps + Math.round(fps * clip.length) + 2)) console.log(`t ${r[1].toFixed(3)} L h ${(r[2] - lo[0]).toFixed(2)} z ${r[3].toFixed(2)} | R h ${(r[4] - lo[1]).toFixed(2)} z ${r[5].toFixed(2)}`);
