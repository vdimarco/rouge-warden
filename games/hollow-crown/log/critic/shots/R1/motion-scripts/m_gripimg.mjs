// Vertex plot of hero models in a clip pose (front and side, orthographic): hands red, weapon yellow,
// the rest grey. Writes JSON point lists for gripimg.py.
import fs from 'node:fs';
import { A, MODELS, TABLES, PX } from './match_harness.mjs';
const out = [];
for (const [id, clip, t] of [['brannoc', 'idle', 0], ['brannoc', 'attackA', 0.583], ['oriel', 'idle', 0], ['wren', 'idle', 0], ['wren', 'castQ', 0.3]]) {
  const def = TABLES[id]; const b = MODELS.build(MODELS.recipes[id], { rig: def, lod: 0 });
  const scale = (MODELS.displayHeight(id) || b.displayHeight) / (b.displayHeight / b.displayScale);
  const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, {}); an.play(clip, { fade: 0 }); let tt = 0; while (tt < t) { an.update(1 / 60); tt += 1 / 60; } an.update(0); const S = rig.solve();
  const P = b.mesh.positions, AT = b.mesh.attrs, nv = P.length / 3; const hands = [def.index.handL, def.index.handR], w = rig.weapon;
  const pts = []; for (let v = 0; v < nv; v++) { const bo = AT[v * 4 + 1], o = bo * 12, x = P[v*3], y = P[v*3+1], z = P[v*3+2]; pts.push([S[o]*x+S[o+1]*y+S[o+2]*z+S[o+3], S[o+4]*x+S[o+5]*y+S[o+6]*z+S[o+7], S[o+8]*x+S[o+9]*y+S[o+10]*z+S[o+11], hands.includes(bo) ? 1 : bo === w ? 2 : 0]); }
  out.push({ id, clip, t, k: scale * PX, pts });
}
fs.writeFileSync('/tmp/claude-0/s/880271028283/scratchpad/grip.json', JSON.stringify(out));
