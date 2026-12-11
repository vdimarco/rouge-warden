// Hand to held weapon on the real models: closest distance from any hand vertex to any weapon TRIANGLE
// (point-triangle distance, so a long shaft counts along its length), over every pose step of every clip.
import { A, MODELS, TABLES, PX } from './match_harness.mjs';
function cpt(p, a, b, c) { // closest point on triangle (Ericson)
  const ab = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], ac = [c[0]-a[0], c[1]-a[1], c[2]-a[2]], ap = [p[0]-a[0], p[1]-a[1], p[2]-a[2]];
  const dot = (u, v) => u[0]*v[0]+u[1]*v[1]+u[2]*v[2];
  const d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return a;
  const bp = [p[0]-b[0], p[1]-b[1], p[2]-b[2]], d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1*d4 - d3*d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1/(d1-d3); return [a[0]+v*ab[0], a[1]+v*ab[1], a[2]+v*ab[2]]; }
  const cp = [p[0]-c[0], p[1]-c[1], p[2]-c[2]], d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5*d2 - d1*d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2/(d2-d6); return [a[0]+w*ac[0], a[1]+w*ac[1], a[2]+w*ac[2]]; }
  const va = d3*d6 - d5*d4; if (va <= 0 && (d4-d3) >= 0 && (d5-d6) >= 0) { const w = (d4-d3)/((d4-d3)+(d5-d6)); return [b[0]+w*(c[0]-b[0]), b[1]+w*(c[1]-b[1]), b[2]+w*(c[2]-b[2])]; }
  const den = 1/(va+vb+vc), v = vb*den, w = vc*den; return [a[0]+ab[0]*v+ac[0]*w, a[1]+ab[1]*v+ac[1]*w, a[2]+ab[2]*v+ac[2]*w];
}
const want = { brannoc: ['handL', 'handR'], oriel: ['handL', 'handR'], wren: ['handR'], sela: ['handR', 'handL'] };
for (const [id, hands] of Object.entries(want)) {
  const def = TABLES[id]; const b = MODELS.build(MODELS.recipes[id], { rig: def, lod: 0 });
  const scale = (MODELS.displayHeight(id) || b.displayHeight) / (b.displayHeight / b.displayScale);
  const P = b.mesh.positions, AT = b.mesh.attrs, I = b.mesh.indices, nv = P.length / 3; const rig0 = A.createRig(def); const w = rig0.weapon;
  const tris = []; for (let t = 0; t < I.length; t += 3) if (AT[I[t]*4+1] === w && AT[I[t+1]*4+1] === w && AT[I[t+2]*4+1] === w) tris.push([I[t], I[t+1], I[t+2]]);
  const res = [];
  for (const h of hands) {
    const hj = def.index[h]; const hv = []; for (let v = 0; v < nv; v++) if (AT[v*4+1] === hj) hv.push(v);
    let idle = null, worst = { d: 0, at: '' }; let n = 0, over = 0;
    for (const c of Object.keys(def.clips)) { if (/^death|victory/.test(c)) continue;
      const r2 = A.createRig(def), an = A.createAnimator(r2, def.clips, {}); const clip = def.clips[c]; an.play(c, { fade: 0, loop: false });
      for (let t = 0; t <= clip.length + 1e-6; t += 1 / 60) { an.update(1 / 60); if (!an.stepped && t > 0) continue; const S = r2.solve();
        const T = (bo, v) => { const o = bo*12, x = P[v*3], y = P[v*3+1], z = P[v*3+2]; return [S[o]*x+S[o+1]*y+S[o+2]*z+S[o+3], S[o+4]*x+S[o+5]*y+S[o+6]*z+S[o+7], S[o+8]*x+S[o+9]*y+S[o+10]*z+S[o+11]]; };
        const wt = tris.map(([a, bb, cc]) => [T(w, a), T(w, bb), T(w, cc)]);
        let best = 1e9; for (const v of hv) { const p = T(hj, v); for (const [a, bb, cc] of wt) { const q = cpt(p, a, bb, cc); const d = Math.hypot(p[0]-q[0], p[1]-q[1], p[2]-q[2]); if (d < best) best = d; } }
        const px = best * scale * PX; n++; if (px > 1) over++; if (c === 'idle' && idle == null) idle = px; if (px > worst.d) worst = { d: px, at: `${c}@${an.time.toFixed(2)}` }; } }
    res.push(`${h}: idle ${idle.toFixed(2)} px, worst ${worst.d.toFixed(2)} px at ${worst.at}, pose steps over 1 px ${over}/${n}`);
  }
  console.log(`${id.padEnd(8)} grips ${JSON.stringify(def.rig?.grips || null)} | ${res.join(' | ')}`);
}
