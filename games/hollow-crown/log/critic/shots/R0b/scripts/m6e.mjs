import { A, units, CONFIG } from './common.mjs';
const PX = CONFIG.pxPerTile, P = new Float32Array(3), O = new Float32Array(3), T = new Float32Array(3);
const def = units.wren, sc = A.displayScaleFor(def);
for (const cn of ['idle','attackA','castQ','castW']) {
  const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, { feet: false, poseHz: 0 }); an.play(cn, { fade: 0 });
  let worst = 0, sum = 0, n = 0;
  for (let t = 0; t < def.clips[cn].length; t += 1/30) { an.update(1/30); rig.fk();
    rig.jointPos(rig.weapon, O); rig.tipPos(rig.weapon, T); rig.jointPos(rig.index('handR'), P);
    const d = [T[0]-O[0],T[1]-O[1],T[2]-O[2]], L2 = d[0]**2+d[1]**2+d[2]**2; let u = ((P[0]-O[0])*d[0]+(P[1]-O[1])*d[1]+(P[2]-O[2])*d[2])/L2; u = Math.max(0, Math.min(1, u));
    const dist = Math.hypot(P[0]-O[0]-u*d[0], P[1]-O[1]-u*d[1], P[2]-O[2]-u*d[2]) * sc * PX; worst = Math.max(worst, dist); sum += dist; n++; }
  console.log(`wren.${cn}: handR to staff segment mean ${(sum/n).toFixed(1)} px, worst ${worst.toFixed(1)} px`);
}
