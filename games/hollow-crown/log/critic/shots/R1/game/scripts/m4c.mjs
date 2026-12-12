import { A, units, CONFIG } from './common.mjs';
const PX = CONFIG.pxPerTile;
for (const [id, c, to] of [['gorrum','run','attackA'],['mirrow','run','attackA'],['sela','run','attackA'],['brannoc','run','idle'],['cindermaw','run','idle'],['barkling','walk','attack']]) {
  for (const fade of [0.12]) {
  const def = units[id], rig = A.createRig(def), an = A.createAnimator(rig, def.clips, {});
  const scale = A.displayScaleFor(def), place = { x: 0, z: 0, yaw: 0, scale }, v = def.clips[c].stride / def.clips[c].length;
  an.play(c, { fade: 0, loop: true }); an.setGroundSpeed(v);
  const P = new Float32Array(3), W = new Float32Array(2); let last = null, worst = { d: 0 }, steady = 0;
  for (let t = 0; t < 3; t += 1 / 60) {
    const moving = t < 2;
    if (!moving && an.current === c) an.play(to, { fade });
    if (moving) place.z += v / 60;
    an.update(1 / 60, { place }); rig.fk();
    const now = an.planter.legs.map((l) => { rig.jointPos(l.end, P); A.toWorld(place, P[0], P[2], W); return [W[0], P[1] * scale, W[1]]; });
    if (last) now.forEach((p, k) => { const d = Math.hypot(p[0]-last[k][0], p[1]-last[k][1], p[2]-last[k][2]) * PX; if (t > 0.5 && t < 2) steady = Math.max(steady, d); if (t >= 2 && d > worst.d) worst = { d, t: +(t - 2).toFixed(3), leg: an.planter.legs[k].name }; });
    last = now;
  }
  console.log(`${id}.${c} -> ${to} (fade ${fade}): largest single-frame foot move after the switch ${worst.d.toFixed(1)} px (${worst.leg}, ${worst.t}s after) vs steady running max ${steady.toFixed(1)} px`);
  }
}
