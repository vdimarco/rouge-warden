// Body (chest joint) moves in model space between pose steps at BIBLE move speed, engine animator alone.
import { A, TABLES, PX } from './game_harness.mjs';
const KH = { barkling: 1.2, sparkslinger: 1.2, 'bellows-ram': 2.0, cindermaw: 4.3 };
const P = new Float32Array(3);
for (const [id, clip] of [['brannoc', 'run'], ['mirrow', 'run'], ['gorrum', 'run'], ['sela', 'run'], ['barkling', 'walk'], ['cindermaw', 'run']]) {
  const def = TABLES[id], c = def.clips[clip], v = c.stride / c.length;
  const line = [];
  for (const fps of [30, 60, 144]) {
    const rig = A.createRig(def), an = A.createAnimator(rig, def.clips);
    const scale = (KH[id] || 1.9) / def.height, place = { x: 0, z: 0, yaw: 0, scale };
    an.play(clip, { fade: 0, loop: true }); an.setGroundSpeed(v);
    let prevRot = null, prev = null, mx = 0, cnt = 0, frames = 0;
    const j = def.index.chest ?? def.index.spine;
    for (let n = 0; n < 4 * fps; n++) {
      place.z += v / fps; an.update(1 / fps, { place }); rig.fk(); rig.jointPos(j, P);
      const rot = Array.from(rig.world.subarray(j * 12, j * 12 + 12)).filter((_, q) => q % 4 !== 3).map((x) => x.toFixed(5)).join();
      if (n > fps && prev && rot === prevRot) { const d = Math.hypot(P[0] - prev[0], P[1] - prev[1], P[2] - prev[2]) * scale * PX; if (d > 1e-3) cnt++; if (d > mx) mx = d; }
      if (n > fps) frames++;
      prevRot = rot; prev = [P[0], P[1], P[2]];
    }
    line.push(`@${fps} ${(cnt / 3).toFixed(1)}/s max ${mx.toFixed(2)} px`);
  }
  console.log(`${id}.${clip} at ${v.toFixed(2)} tiles/s: chest moves between pose steps ${line.join(' | ')}`);
}
