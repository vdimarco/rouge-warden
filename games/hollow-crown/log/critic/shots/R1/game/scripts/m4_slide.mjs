import { A, units, CONFIG } from './common.mjs';
const PX = CONFIG.pxPerTile;
// Contact by height: the foot's world height within 0.5 low-res px of its clip's lowest height (planted or not).
function scenario(id, clipName, { fps = 60, speedK = 1, turn = 0, script = null, secs = 3 } = {}) {
  const def = units[id], clip = def.clips[clipName];
  const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, {});
  const scale = A.displayScaleFor(def), place = { x: 0, z: 0, yaw: 0, scale };
  const legs = an.planter ? an.planter.legs : [];
  if (!legs.length) return null;
  const v0 = clip.stride / clip.length * speedK;
  an.play(clipName, { fade: 0, loop: true }); an.setGroundSpeed(v0);
  const dt = 1 / fps, P = new Float32Array(3), W = new Float32Array(2);
  const ground = legs.map(l => l.ground);
  const open = legs.map(() => null), runs = []; let pop = 0; const last = legs.map(() => null);
  let v = v0;
  for (let i = 0, t = 0; t < secs; i++, t += dt) {
    if (script) v = script(t, an, v0) ?? v; else v = v0;
    if (an.current && def.clips[an.current].stride) an.setGroundSpeed(v);
    place.yaw += turn * dt;
    place.x += Math.sin(place.yaw) * v * dt; place.z += Math.cos(place.yaw) * v * dt;
    an.update(dt, { place }); rig.fk();
    legs.forEach((l, k) => {
      rig.jointPos(l.end, P); A.toWorld(place, P[0], P[2], W);
      const hPx = (P[1] - ground[k]) * scale * PX;
      if (last[k] && t > 0.5) pop = Math.max(pop, Math.hypot(W[0] - last[k][0], W[1] - last[k][1]) * PX);
      last[k] = [W[0], W[1]];
      if (t < 0.5) return;
      if (hPx <= 0.5) { if (!open[k]) open[k] = { x: W[0], z: W[1], max: 0, n: 0 }; open[k].max = Math.max(open[k].max, Math.hypot(W[0]-open[k].x, W[1]-open[k].z)); open[k].n++; }
      else if (open[k]) { runs.push(open[k].max * PX); open[k] = null; }
    });
  }
  return { max: Math.max(0, ...runs), runs: runs.length, pop };
}
const LOCO = [['brannoc','run'],['sela','run'],['oriel','run'],['mirrow','run'],['gorrum','run'],['barkling','walk'],['sparkslinger','walk'],['bellows-ram','walk'],['thornback','walk'],['thornback','charge'],['cindermaw','run']];
const fmt = (r) => r ? `${r.max.toFixed(2)}px/${r.runs}` : 'n/a';
console.log('contact = foot within 0.5 low-res px of its ground height; value = worst world slide during one contact (px) / contacts; pop = largest foot move in one frame (px)');
for (const [id, c] of LOCO) {
  const cols = [];
  for (const fps of [30, 60, 144]) cols.push(`${fps}fps ${fmt(scenario(id, c, { fps }))}`);
  cols.push(`slow x0.5 ${fmt(scenario(id, c, { speedK: 0.5 }))}`);
  cols.push(`haste x1.4 ${fmt(scenario(id, c, { speedK: 1.4 }))}`);
  cols.push(`turn 1.5rad/s ${fmt(scenario(id, c, { turn: 1.5 }))}`);
  console.log(`${(id+'.'+c).padEnd(18)} ${cols.join(' | ')}`);
}
// transitions: idle -> run at 1.0 s (fade 0.12), run -> idle at 2.0 s, run -> attack at 2.0 s
console.log('--- transitions (pop = largest single-frame foot jump in world, px)');
for (const [id, c] of LOCO) {
  const def = units[id]; const atk = Object.keys(def.clips).find(n => /^attack/.test(n));
  const st = scenario(id, c, { script: (t, an, v0) => { if (t < 1) { if (an.current !== 'idle' && def.clips.idle) an.play('idle'); return 0; } if (t < 2) { if (an.current !== c) an.play(c); return v0; } if (an.current === c) an.play('idle'); return 0; } });
  const sa = scenario(id, c, { script: (t, an, v0) => { if (t < 2) return v0; if (an.current === c) an.play(atk); return 0; } });
  const steady = scenario(id, c, {});
  console.log(`${(id+'.'+c).padEnd(18)} steady pop ${steady.pop.toFixed(2)} | idle>run>idle slide ${st.max.toFixed(2)} pop ${st.pop.toFixed(2)} | run>${atk} slide ${sa.max.toFixed(2)} pop ${sa.pop.toFixed(2)}`);
}
