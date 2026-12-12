import { A, units, CONFIG } from './common.mjs';
const PX = CONFIG.pxPerTile, P = new Float32Array(3);
for (const def of Object.values(units)) {
  if (!def.rig.grips) continue;
  const rows = [];
  for (const clip of Object.values(def.clips)) {
    if (!clip.keys.some(k => k.ik)) continue;
    const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, { feet: false, poseHz: 0 }), sc = A.displayScaleFor(def);
    an.play(clip.name, { fade: 0 }); let n = 0, bad = 0, worst = 0;
    for (let t = 0; t <= clip.length; t += 1/60) {
      an.update(1/60); rig.fk();
      const key = clip.keys.filter(k => k.t <= an.time + 1e-9).pop(); if (!key || !key.ik) continue;
      const w = rig.weapon, m = rig.world, o = w*12, tip = rig.tip.subarray(w*3, w*3+3), tl = Math.hypot(...tip);
      for (const hand of Object.keys(key.ik)) {
        const g = def.rig.grips[hand]; if (g == null) continue; const kk = g / tl;
        const G = [m[o+3] + (m[o]*tip[0]+m[o+1]*tip[1]+m[o+2]*tip[2])*kk, m[o+7] + (m[o+4]*tip[0]+m[o+5]*tip[1]+m[o+6]*tip[2])*kk, m[o+11] + (m[o+8]*tip[0]+m[o+9]*tip[1]+m[o+10]*tip[2])*kk];
        rig.jointPos(rig.index(hand), P); const d = Math.hypot(P[0]-G[0], P[1]-G[1], P[2]-G[2]) * sc * PX;
        n++; if (d > 1) bad++; worst = Math.max(worst, d);
      }
    }
    if (bad) rows.push(`${clip.name} ${bad}/${n} >1px (worst ${worst.toFixed(1)})`);
  }
  console.log(def.id, 'grips', JSON.stringify(def.rig.grips), '\n   ', rows.join('; ') || 'all within 1 px');
}
