// Isolated clips on the engine animator at the real model's display scale (as scene.js computes it):
// foot slide per contact, foot lift, chest move between pose steps, per-joint change rate, at 30/60/144 fps.
import { A, MODELS, TABLES, PX } from './match_harness.mjs';
function scaleOf(id) { const rec = MODELS.recipes[id]; if (!rec) return null; const b = MODELS.build(rec, { rig: TABLES[id], lod: 1 }); const dh = MODELS.displayHeight(id) || b.displayHeight; return dh / (b.displayHeight / b.displayScale); }
function run(id, clipName, fps, secs = 3) {
  const def = TABLES[id], clip = def.clips[clipName]; const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, {});
  const scale = scaleOf(id); const place = { x: 0, z: 0, yaw: 0, scale };
  const legs = an.planter ? an.planter.legs : A.autoLegs(def);
  const v = clip.stride ? clip.stride / clip.length : 0;
  an.play(clipName, { fade: 0, loop: !!clip.loop || !!clip.stride }); if (v) an.setGroundSpeed(v);
  const dt = 1 / fps, P = new Float32Array(3), W = new Float32Array(2); const hist = legs.map(() => []);
  let prevSkin = null, rot = 0, bob = 0, bobPx = 0, frames = 0; const chest = def.index.chest ?? def.index.spine; const jc = new Map();
  for (let t = 0; t < secs; t += dt) {
    place.z += v * dt; an.update(dt, { place }); const skin = rig.solve().slice();
    legs.forEach((l, k) => { rig.jointPos(l.end, P); A.toWorld(place, P[0], P[2], W); hist[k].push([W[0], P[1] * scale, W[1]]); });
    if (t > 0.5 && prevSkin) { frames++;
      let ch = false; for (let j = 0; j < def.jointCount; j++) { let c = false; for (const q of [0,1,2,4,5,6,8,9,10]) if (Math.abs(skin[j*12+q]-prevSkin[j*12+q]) > 1e-4) { c = true; break; } if (c) { ch = true; jc.set(j, (jc.get(j)||0)+1); } }
      const R = rig.rest, o = chest * 12; const pos = (S) => [S[o]*R[o+3]+S[o+1]*R[o+7]+S[o+2]*R[o+11]+S[o+3], S[o+4]*R[o+3]+S[o+5]*R[o+7]+S[o+6]*R[o+11]+S[o+7], S[o+8]*R[o+3]+S[o+9]*R[o+7]+S[o+10]*R[o+11]+S[o+11]];
      const a = pos(skin), b = pos(prevSkin); const dp = Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]) * scale * PX;
      if (ch) rot++; else if (dp > 1e-3) { bob++; bobPx = Math.max(bobPx, dp); } }
    prevSkin = skin;
  }
  let slide = 0, lift = 0;
  hist.forEach((h) => { const hh = h.slice(Math.round(0.5 * fps)); const lo = Math.min(...hh.map((p) => p[1])); lift = Math.max(lift, (Math.max(...hh.map((p) => p[1])) - lo) * PX); let st = null; for (const p of hh) { if (p[1] <= lo + 0.5 / PX) { if (!st) st = p; slide = Math.max(slide, Math.hypot(p[0]-st[0], p[2]-st[2]) * PX); } else st = null; } });
  let jmax = 0, jn = ''; const sec = frames / fps; for (const [j, c] of jc) if (c / sec > jmax) { jmax = c / sec; jn = rig.names[j]; }
  return { slide, lift, rot: rot / sec, bob: bob / sec, bobPx, jmax, jn, scale };
}
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(TABLES).filter((id) => MODELS.recipes[id]);
for (const id of ids) {
  const def = TABLES[id];
  for (const c of Object.keys(def.clips).filter((c) => /^(walk|run|attack|attackA|charge)$/.test(c))) {
    const cols = [30, 60, 144].map((fps) => { const r = run(id, c, fps); return `${fps}: slide ${r.slide.toFixed(2)} lift ${r.lift.toFixed(1)} chest-move-only ${r.bob.toFixed(1)}/s max ${r.bobPx.toFixed(2)} | fastest joint ${r.jmax.toFixed(1)}/s ${r.jn}`; });
    console.log(`${(id + '.' + c).padEnd(20)} poseHz ${def.poseHz} scale ${scaleOf(id).toFixed(3)} | ${cols.join(' || ')}`);
  }
}
