import { A, units, CONFIG } from './common.mjs';
const PX = CONFIG.pxPerTile;
const P = new Float32Array(3), Q = new Float32Array(3);
console.log('(a) static gap between a parent bone tip and its chained child joint, low-res px at display scale (>0.5 px listed)');
for (const def of Object.values(units)) {
  const rig = A.createRig(def), k = A.displayScaleFor(def) * PX, gaps = [];
  for (let i = 0; i < rig.count; i++) {
    const p = rig.parent[i]; if (p < 0) continue;
    // only children the parent bone points at (tip ~ along offset direction) or chain pairs
    const pn = rig.names[p], cn = rig.names[i];
    const chain = { spine: 'chest', chest: 'neck', neck: 'head', upperArmL: 'foreArmL', upperArmR: 'foreArmR', foreArmL: 'handL', foreArmR: 'handR', thighL: 'shinL', thighR: 'shinR', shinL: 'footL', shinR: 'footR' };
    if (chain[pn] !== cn) continue;
    const t = rig.tip.subarray(p*3, p*3+3), o = rig.offset.subarray(i*3, i*3+3);
    const g = Math.hypot(t[0]-o[0], t[1]-o[1], t[2]-o[2]) * k;
    if (g > 0.5) gaps.push(`${pn}->${cn} ${g.toFixed(1)}`);
  }
  console.log(`  ${def.id.padEnd(12)} (${def.restPose}) ${gaps.length ? gaps.join(', ') : 'none'}`);
}
console.log('(b) closest approach of left and right knees and ankles during each locomotion cycle (planting on), px; and grip gaps after IK');
const IV = { };
for (const def of Object.values(units)) {
  for (const c of A.strideClips(def)) {
    const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, {}), sc = A.displayScaleFor(def), place = { x: 0, z: 0, yaw: 0, scale: sc };
    const v = def.clips[c].stride / def.clips[c].length; an.play(c, { fade: 0, loop: true }); an.setGroundSpeed(v);
    const pairs = [['shinL','shinR'],['footL','footR']].filter(([a,b]) => rig.index(a) >= 0 && rig.index(b) >= 0);
    const mins = pairs.map(() => Infinity);
    for (let t = 0; t < 2; t += 1/60) { place.z += v/60; an.update(1/60, { place }); rig.fk(); if (t < 0.5) continue;
      pairs.forEach(([a,b], i) => { rig.jointPos(rig.index(a), P); rig.jointPos(rig.index(b), Q); mins[i] = Math.min(mins[i], Math.hypot(P[0]-Q[0], P[2]-Q[2]) * sc * PX); }); }
    // rest spacing
    const r = A.createRig(def); r.fk(); const rest = pairs.map(([a,b]) => { r.jointPos(r.index(a), P); r.jointPos(r.index(b), Q); return Math.hypot(P[0]-Q[0], P[2]-Q[2]) * sc * PX; });
    console.log(`  ${(def.id+'.'+c).padEnd(18)} ` + pairs.map(([a], i) => `${a.replace(/L$/,'')} min ${mins[i].toFixed(1)} px (rest ${rest[i].toFixed(1)})`).join(', '));
  }
}
// (c) grip: hands vs their grip point on the weapon, all clips with ik keys
console.log('(c) grip IK: worst distance hand -> grip point over every frame of clips with ik keys, px');
for (const def of Object.values(units)) {
  if (!def.rig.grips) continue;
  let worst = { d: 0 };
  for (const clip of Object.values(def.clips)) {
    if (!clip.keys.some(k => k.ik)) continue;
    const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, { feet: false }), sc = A.displayScaleFor(def);
    an.play(clip.name, { fade: 0 });
    for (let t = 0; t <= clip.length; t += 1/60) {
      an.update(1/60); rig.fk();
      const key = clip.keys.filter(k => k.t <= an.time + 1e-9).pop(); if (!key || !key.ik) continue;
      const w = rig.weapon, m = rig.world, o = w*12, tip = rig.tip.subarray(w*3, w*3+3), tl = Math.hypot(...tip);
      for (const hand of Object.keys(key.ik)) {
        const g = def.rig.grips[hand]; if (g == null) continue; const kk = g / tl;
        const G = [m[o+3] + (m[o]*tip[0]+m[o+1]*tip[1]+m[o+2]*tip[2])*kk, m[o+7] + (m[o+4]*tip[0]+m[o+5]*tip[1]+m[o+6]*tip[2])*kk, m[o+11] + (m[o+8]*tip[0]+m[o+9]*tip[1]+m[o+10]*tip[2])*kk];
        rig.jointPos(rig.index(hand), P); const d = Math.hypot(P[0]-G[0], P[1]-G[1], P[2]-G[2]) * sc * PX;
        if (d > worst.d) worst = { d, where: `${clip.name}@${an.time.toFixed(3)} ${hand}` };
      }
    }
  }
  console.log(`  ${def.id.padEnd(12)} worst ${worst.d.toFixed(2)} px at ${worst.where}`);
}
