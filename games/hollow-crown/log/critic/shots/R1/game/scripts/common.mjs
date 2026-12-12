import fs from 'node:fs';
import path from 'node:path';
export const ROOT = '/home/user/rouge-warden';
export const A = await import(ROOT + '/public/hollow-crown/engine/anim/index.js');
export const { CONFIG } = await import(ROOT + '/public/hollow-crown/engine/core/index.js');
const DESIGN = ROOT + '/games/hollow-crown/design/anim';
export const units = {};
for (const f of fs.readdirSync(DESIGN).filter((f) => f.endsWith('.json'))) Object.assign(units, A.loadPoseTables(JSON.parse(fs.readFileSync(path.join(DESIGN, f), 'utf8'))).units);
export function qang(a, ao, b, bo) { // angle between quats in degrees
  let d = Math.abs(a[ao]*b[bo]+a[ao+1]*b[bo+1]+a[ao+2]*b[bo+2]+a[ao+3]*b[bo+3]); d = Math.min(1, d);
  return 2*Math.acos(d)*180/Math.PI;
}
export function keyQuats(def, clip, k) {
  const S = A.createSample(def.jointCount); A.sampleClip(clip, clip.keys[k].t, S);
  const q = new Float32Array(def.jointCount*4); A.anglesToQuats(def, S.angles, q);
  const rq = new Float32Array(4); A.rootQuat(def, S.root, rq);
  // root: q0 * rq
  const o=0, ax=q[0],ay=q[1],az=q[2],aw=q[3], bx=rq[0],by=rq[1],bz=rq[2],bw=rq[3];
  q[0]=aw*bx+ax*bw+ay*bz-az*by; q[1]=aw*by-ax*bz+ay*bw+az*bx; q[2]=aw*bz+ax*by-ay*bx+az*bw; q[3]=aw*bw-ax*bx-ay*by-az*bz;
  return q;
}
