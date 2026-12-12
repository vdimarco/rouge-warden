// Joint separation on the real recipe models: for each pair of bones whose parts touch in the rest pose
// (closest vertices within 1 low-res px), the largest growth of the closest distance over every pose
// step of every clip (engine animator with planting, IK and grips), in low-res px at display scale.
import { A, MODELS, TABLES, PX } from './match_harness.mjs';
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(TABLES).filter((id) => MODELS.recipes[id]);
for (const id of ids) {
  const def = TABLES[id]; const b = MODELS.build(MODELS.recipes[id], { rig: def, lod: 0 });
  const dh = MODELS.displayHeight(id) || b.displayHeight; const scale = dh / (b.displayHeight / b.displayScale);
  const P = b.mesh.positions, AT = b.mesh.attrs, nv = P.length / 3;
  const byBone = new Map();
  for (let v = 0; v < nv; v++) { if (AT[v * 4 + 3] !== 0) continue; const bo = AT[v * 4 + 1]; if (!byBone.has(bo)) byBone.set(bo, []); byBone.get(bo).push(v); }
  const rig = A.createRig(def);
  // candidate pairs: parent-child and hand-weapon
  const pairs = [];
  for (let j = 0; j < rig.count; j++) { const p = rig.parent[j]; if (p >= 0 && byBone.has(j) && byBone.has(p)) pairs.push([p, j]); }
  const w = rig.weapon; for (const h of ['handR', 'handL']) { const hj = def.index[h]; if (hj != null && w != null && w >= 0 && byBone.has(hj) && byBone.has(w) && rig.parent[w] !== hj) pairs.push([hj, w]); }
  const sub = (list) => list.length > 120 ? list.filter((_, k) => k % Math.ceil(list.length / 120) === 0) : list;
  const minD = (skin, a, bb) => { let best = 1e9; const la = sub(byBone.get(a)), lb = sub(byBone.get(bb)); const pa = la.map((v) => tf(skin, a, v)), pb = lb.map((v) => tf(skin, bb, v)); for (const x of pa) for (const y of pb) { const d = (x[0]-y[0])**2 + (x[1]-y[1])**2 + (x[2]-y[2])**2; if (d < best) best = d; } return Math.sqrt(best) * scale * PX; };
  function tf(S, bo, v) { const o = bo * 12, x = P[v*3], y = P[v*3+1], z = P[v*3+2]; return S ? [S[o]*x+S[o+1]*y+S[o+2]*z+S[o+3], S[o+4]*x+S[o+5]*y+S[o+6]*z+S[o+7], S[o+8]*x+S[o+9]*y+S[o+10]*z+S[o+11]] : [x, y, z]; }
  const d0 = pairs.map(([a, bb]) => minD(null, a, bb));
  const live = pairs.map((p, k) => d0[k] <= 1);
  const worst = pairs.map(() => ({ g: 0, at: '' }));
  for (const c of Object.keys(def.clips)) {
    const r2 = A.createRig(def), an = A.createAnimator(r2, def.clips, {}); const clip = def.clips[c];
    an.play(c, { fade: 0, loop: false }); const place = { x: 0, z: 0, yaw: 0, scale }; const v = clip.stride ? clip.stride / clip.length : 0; if (v) an.setGroundSpeed(v);
    for (let t = 0; t <= clip.length + 1e-6; t += 1 / 60) { place.z += v / 60; an.update(1 / 60, { place }); if (!an.stepped && t > 0) continue; const S = r2.solve();
      pairs.forEach(([a, bb], k) => { if (!live[k]) return; const g = minD(S, a, bb) - d0[k]; if (g > worst[k].g) worst[k] = { g, at: `${c}@${an.time.toFixed(2)}` }; }); }
  }
  const rows = pairs.map(([a, bb], k) => ({ n: rig.names[a] + '-' + rig.names[bb], d0: d0[k], live: live[k], ...worst[k] })).filter((r) => r.live).sort((x, y) => y.g - x.g);
  const over = rows.filter((r) => r.g > 1);
  console.log(`${id.padEnd(13)} touching pairs ${rows.length}, worst ${rows[0] ? rows[0].n + ' +' + rows[0].g.toFixed(2) + ' px at ' + rows[0].at : '-'}; pairs over 1 px: ${over.length ? over.slice(0, 6).map((r) => `${r.n} +${r.g.toFixed(2)} (${r.at})`).join(', ') : 'none'}`);
}
