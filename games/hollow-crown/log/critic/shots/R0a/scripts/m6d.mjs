import { A, units, CONFIG } from './common.mjs';
const P = new Float32Array(3), U = new Float32Array(3), F = new Float32Array(3);
for (const [id, cn, tt] of [['sela','idle',0.5],['brannoc','attackA',0.6],['oriel','castE',0.18],['brannoc','victory',1]]) {
  const def = units[id], rig = A.createRig(def), an = A.createAnimator(rig, def.clips, { feet: false, poseHz: 0 });
  an.play(cn, { fade: 0 }); an.update(tt); rig.fk();
  const key = def.clips[cn].keys.filter(k => k.t <= an.time + 1e-9).pop();
  for (const hand of Object.keys(key.ik || {})) {
    const s = hand.slice(-1), w = rig.weapon, m = rig.world, o = w*12, tip = rig.tip.subarray(w*3, w*3+3), tl = Math.hypot(...tip), kk = def.rig.grips[hand]/tl;
    const G = [m[o+3] + (m[o]*tip[0]+m[o+1]*tip[1]+m[o+2]*tip[2])*kk, m[o+7] + (m[o+4]*tip[0]+m[o+5]*tip[1]+m[o+6]*tip[2])*kk, m[o+11] + (m[o+8]*tip[0]+m[o+9]*tip[1]+m[o+10]*tip[2])*kk];
    rig.jointPos(rig.index('upperArm'+s), U); rig.jointPos(rig.index('foreArm'+s), F); rig.jointPos(rig.index(hand), P);
    const reach = Math.hypot(F[0]-U[0],F[1]-U[1],F[2]-U[2]) + Math.hypot(P[0]-F[0],P[1]-F[1],P[2]-F[2]);
    const need = Math.hypot(G[0]-U[0],G[1]-U[1],G[2]-U[2]);
    console.log(`${id}.${cn}@${tt} ${hand}: shoulder->grip ${need.toFixed(3)} vs arm reach ${reach.toFixed(3)} (model units, H ${def.height}); hand miss ${Math.hypot(P[0]-G[0],P[1]-G[1],P[2]-G[2]).toFixed(3)}`);
  }
}
