import { A, units, CONFIG } from './common.mjs';
const P = new Float32Array(3), Q = new Float32Array(3), PX = CONFIG.pxPerTile;
const torso = (def, cn, t) => { const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, { feet: false, poseHz: 0 }); an.play(cn, { fade: 0 }); an.update(t); rig.fk();
  rig.jointPos(rig.index('spine'), P); rig.jointPos(rig.index('neck'), Q); return Math.atan2(Q[2]-P[2], Q[1]-P[1]) * 180 / Math.PI; };
const m = units.mirrow;
console.log('mirrow torso lean (spine->neck from vertical, deg): idle@0 (panel 1, 32):', torso(m,'idle',0).toFixed(1), '| run@0 (panel 2, 70):', torso(m,'run',0).toFixed(1), '| attackA@0.4725 (panel 3, 55):', torso(m,'attackA',0.4725).toFixed(1));
// weapon tip lowest height in brannoc attacks
for (const cn of ['attackA','attackB','castQ']) { const def = units.brannoc, rig = A.createRig(def), an = A.createAnimator(rig, def.clips, { feet: false, poseHz: 0 }); an.play(cn, { fade: 0 }); let lo = 9, at = 0;
  for (let t = 0; t < def.clips[cn].length; t += 1/60) { an.update(1/60); rig.fk(); rig.tipPos(rig.weapon, P); if (P[1] < lo) { lo = P[1]; at = an.time; } }
  console.log(`brannoc.${cn}: shovel tip lowest ${(lo * A.displayScaleFor(def) * PX).toFixed(1)} px vs ground at t ${at.toFixed(3)}`); }
