// Hand to held-weapon distance on the real models over every pose step of every clip (px).
import { A, MODELS, TABLES, PX } from './match_harness.mjs';
for (const id of ['brannoc', 'sela', 'oriel', 'mirrow', 'gorrum', 'wren', 'sparkslinger', 'kilnguard', 'sporecaster', 'bellows-ram']) {
  const def = TABLES[id]; const b = MODELS.build(MODELS.recipes[id], { rig: def, lod: 0 });
  const dh = MODELS.displayHeight(id) || b.displayHeight; const scale = dh / (b.displayHeight / b.displayScale);
  const P = b.mesh.positions, AT = b.mesh.attrs, nv = P.length / 3; const rig = A.createRig(def); const w = rig.weapon;
  if (w == null || w < 0) { console.log(id, 'no weapon bone'); continue; }
  const wv = []; for (let v = 0; v < nv; v++) if (AT[v * 4 + 1] === w) wv.push(v);
  const out = [];
  for (const h of ['handR', 'handL']) {
    const hj = def.index[h]; if (hj == null) continue;
    let worst = { d: 0, at: '' }, rest = null; const hv = []; for (let v = 0; v < nv; v++) if (AT[v * 4 + 1] === hj) hv.push(v); if (!hv.length) { out.push(h + ': no hand part'); continue; }
    for (const c of Object.keys(def.clips)) {
      const r2 = A.createRig(def), an = A.createAnimator(r2, def.clips, {}); const clip = def.clips[c]; an.play(c, { fade: 0, loop: false });
      for (let t = 0; t <= clip.length + 1e-6; t += 1 / 60) { an.update(1 / 60); if (!an.stepped && t > 0) continue; const S = r2.solve(); const T = (bo, v) => { const o = bo * 12, x = P[v*3], y = P[v*3+1], z = P[v*3+2]; return [S[o]*x+S[o+1]*y+S[o+2]*z+S[o+3], S[o+4]*x+S[o+5]*y+S[o+6]*z+S[o+7], S[o+8]*x+S[o+9]*y+S[o+10]*z+S[o+11]]; };
        const hp = hv.map((v) => T(hj, v)), wp = wv.map((v) => T(w, v)); let best = 1e9; for (const a of hp) for (const q of wp) { const d = Math.hypot(a[0]-q[0], a[1]-q[1], a[2]-q[2]); if (d < best) best = d; }
        const px = best * scale * PX; if (c === 'idle' && rest == null) rest = px; if (px > worst.d && !/^death/.test(c)) worst = { d: px, at: `${c}@${an.time.toFixed(2)}` }; }
    }
    out.push(`${h}: idle ${rest?.toFixed(2)} px, worst (no death) ${worst.d.toFixed(2)} px at ${worst.at}`);
  }
  console.log(`${id.padEnd(13)} weapon parent ${rig.names[rig.parent[w]]}; grips ${JSON.stringify(def.rig?.grips || null)} | ${out.join(' | ')}`);
}
