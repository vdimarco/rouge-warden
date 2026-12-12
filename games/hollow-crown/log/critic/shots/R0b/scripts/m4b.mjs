import { A, units, CONFIG } from './common.mjs';
const PX = CONFIG.pxPerTile;
function sc(id, clipName, { fps = 60, speedK = 1, turn = 0, secs = 3 } = {}) {
  const def = units[id], clip = def.clips[clipName];
  const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, {});
  const scale = A.displayScaleFor(def), place = { x: 0, z: 0, yaw: 0, scale };
  const legs = an.planter.legs, v = clip.stride / clip.length * speedK;
  an.play(clipName, { fade: 0, loop: true }); an.setGroundSpeed(v);
  const dt = 1 / fps, P = new Float32Array(3), W = new Float32Array(2), rec = [];
  for (let t = 0; t < secs; t += dt) {
    place.yaw += turn * dt; place.x += Math.sin(place.yaw) * v * dt; place.z += Math.cos(place.yaw) * v * dt;
    an.update(dt, { place }); rig.fk();
    rec.push(legs.map((l) => { rig.jointPos(l.end, P); A.toWorld(place, P[0], P[2], W); return { x: W[0], z: W[1], y: P[1] * scale, pl: l.planted, t }; }));
  }
  const res = { planted: 0, skate: 0, skateLeg: '' };
  legs.forEach((l, k) => {
    const s = rec.filter((r) => r[k].t > 0.5).map((r) => r[k]);
    const g = Math.min(...s.map((r) => r.y));
    let o = null, sk = null;
    for (const r of s) {
      const low = (r.y - g) * PX <= 0.5;
      if (r.pl) { if (!o) o = r; res.planted = Math.max(res.planted, Math.hypot(r.x - o.x, r.z - o.z) * PX); } else o = null;
      // skate: not planted, but within 0.5 px of the ground: horizontal travel along the ground
      if (!r.pl && low) { if (!sk) sk = r; const d = Math.hypot(r.x - sk.x, r.z - sk.z) * PX; if (d > res.skate) { res.skate = d; res.skateLeg = l.name; } } else sk = null;
    }
  });
  return res;
}
const LOCO = [['brannoc','run'],['sela','run'],['oriel','run'],['mirrow','run'],['gorrum','run'],['barkling','walk'],['sparkslinger','walk'],['bellows-ram','walk'],['thornback','walk'],['thornback','charge'],['cindermaw','run']];
console.log('planted = world slide while the planter says planted (px); skate = world travel while unplanted but within 0.5 px of the ground (px)');
for (const [id, c] of LOCO) {
  const cols = [];
  for (const [lab, o] of [['30fps', { fps: 30 }], ['60fps', {}], ['144fps', { fps: 144 }], ['x0.5', { speedK: 0.5 }], ['x1.4', { speedK: 1.4 }], ['turn', { turn: 1.5 }]]) {
    const r = sc(id, c, o); cols.push(`${lab} ${r.planted.toFixed(2)}/${r.skate.toFixed(2)}${r.skate > 1 ? ' ' + r.skateLeg : ''}`);
  }
  console.log(`${(id + '.' + c).padEnd(18)} ${cols.join(' | ')}`);
}
