import { A, units, CONFIG } from './common.mjs';
const PX = CONFIG.pxPerTile;
function run(id, clipName, fps, moving) {
  const def = units[id], clip = def.clips[clipName];
  const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, {});
  an.play(clipName, { fade: 0, loop: true });
  const scale = A.displayScaleFor(def);
  const place = { x: 0, z: 0, yaw: 0, scale };
  const speed = moving ? clip.stride / clip.length : 0;
  if (moving) an.setGroundSpeed(speed);
  const dt = 1 / fps; let prev = null, prevFeet = null, holds = [], run = 0, footMoves = 0, frames = 0, bodyChanges = 0;
  const legs = an.planter ? an.planter.legs : [];
  const P = new Float32Array(3);
  const legJ = new Set(); legs.forEach(l => { legJ.add(l.upper); legJ.add(l.lower); legJ.add(l.end); });
  for (let i = 0; i < fps * 3; i++) {
    place.z += speed * dt; an.update(dt, { place });
    const q = an.pose.quats;
    // body joints only (not legs)
    let changed = false;
    if (prev) for (let j = 0; j < def.jointCount; j++) { if (legJ.has(j)) continue; for (let c = 0; c < 4; c++) if (Math.abs(q[j*4+c] - prev[j*4+c]) > 1e-6) changed = true; }
    const feet = legs.map(l => { rig.jointPos(l.end, P); return [P[0], P[1], P[2]]; });
    let fm = false;
    if (prevFeet) feet.forEach((f, k) => { if (Math.hypot(f[0]-prevFeet[k][0], f[1]-prevFeet[k][1], f[2]-prevFeet[k][2]) * scale * PX > 0.05) fm = true; });
    if (i > fps) { frames++; if (fm) footMoves++; if (changed) { bodyChanges++; holds.push(run); run = 1; } else run++; }
    prev = Float32Array.from(q); prevFeet = feet;
  }
  holds.shift();
  const hist = {}; holds.forEach(h => hist[h] = (hist[h] || 0) + 1);
  return `${(id+'.'+clipName).padEnd(20)} poseHz ${def.poseHz} @${fps}fps: body pose changes ${(bodyChanges / (frames / fps)).toFixed(1)}/s, hold lengths (frames:count) ${JSON.stringify(hist)}; frames where a foot moves >0.05 px in model space: ${footMoves}/${frames} (${(footMoves/(frames/fps)).toFixed(1)}/s)`;
}
for (const fps of [60, 30, 144]) for (const [id, c, m] of [['brannoc','run',1],['mirrow','run',1],['gorrum','run',1],['barkling','walk',1],['cindermaw','run',1],['wren','idle',0]]) console.log(run(id, c, fps, m));
