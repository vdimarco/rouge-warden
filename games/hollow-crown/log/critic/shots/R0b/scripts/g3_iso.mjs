// Isolated checks with the engine animator (same settings as game scene.js: createAnimator(rig, clips)).
import { A, TABLES, PX } from './game_harness.mjs';
const P = new Float32Array(3), W = new Float32Array(2);
const KH = { barkling: 1.2, sparkslinger: 1.2, 'bellows-ram': 2.0, brannoc: 1.9, gorrum: 1.9, mirrow: 1.9, sela: 1.9, wren: 1.9, oriel: 1.9 };
function footTrack(id, clip, { speed = 0, fps = 60, secs = 3, plant = true } = {}) {
  const def = TABLES[id], rig = A.createRig(def), an = A.createAnimator(rig, def.clips);
  const scale = KH[id] / def.height, place = { x: 0, z: 0, yaw: 0, scale };
  an.play(clip, { fade: 0, loop: true }); if (speed) an.setGroundSpeed(speed);
  const legs = A.autoLegs(def), out = legs.map(() => []);
  let maxRootMove = 0, prevRoot = null, steps = 0, prevChestRot = null;
  for (let n = 0; n < secs * fps; n++) {
    place.z += speed / fps;
    an.update(1 / fps, plant ? { place } : { place, plant: false });
    rig.fk();
    legs.forEach((l, k) => { rig.jointPos(l.end, P); A.toWorld(place, P[0], P[2], W); out[k].push([W[0], P[1] * scale, W[1]]); });
    const c = def.index.chest ?? def.index.spine; rig.jointPos(c, P);
    const rot = Array.from(rig.world.subarray(c * 12, c * 12 + 11)).filter((_, q) => q % 4 !== 3).join(',');
    const stepped = rot !== prevChestRot; prevChestRot = rot;
    const pos = [P[0], P[1], P[2]];
    if (prevRoot && !stepped && n > fps) { const d = Math.hypot(pos[0] - prevRoot[0], pos[1] - prevRoot[1], pos[2] - prevRoot[2]) * scale * PX; if (d > maxRootMove) maxRootMove = d; }
    if (stepped) steps++;
    prevRoot = pos;
  }
  let skate = 0;
  out.forEach((h) => { const lo = Math.min(...h.map((p) => p[1])); let st = null; for (const p of h) { if (p[1] <= lo + 0.5 / PX) { if (!st) st = p; skate = Math.max(skate, Math.hypot(p[0] - st[0], p[2] - st[2]) * PX); } else st = null; } });
  const range = out.map((h) => { const xs = h.map((p) => p[2]); return ((Math.max(...xs) - Math.min(...xs)) * PX).toFixed(2); });
  return { skate, range, maxRootMove, steps: steps / secs, natural: def.clips[clip].stride ? def.clips[clip].stride / def.clips[clip].length * scale : 0, rate: an.rate };
}
for (const [id, clip] of [['barkling', 'attack'], ['sparkslinger', 'attack'], ['bellows-ram', 'attack'], ['sparkslinger', 'idle'], ['barkling', 'idle'], ['sela', 'attackA'], ['wren', 'attackA']]) {
  for (const plant of [true, false]) { const r = footTrack(id, clip, { plant }); console.log(`${id}.${clip} plant=${plant}: foot skate (low and moving) ${r.skate.toFixed(2)} px; foot z range ${r.range.join(' / ')} px`); }
}
for (const [id, clip, sp] of [['brannoc', 'run', 0.283], ['mirrow', 'run', 0.283], ['barkling', 'walk', 0.212], ['brannoc', 'run', 3.0]]) {
  for (const fps of [30, 60, 144]) { const r = footTrack(id, clip, { speed: sp, fps, secs: 4 }); console.log(`${id}.${clip} at ${sp} tiles/s @${fps}: natural ${r.natural.toFixed(2)} tiles/s (display), rate ${r.rate?.toFixed?.(2)}; chest rotation steps ${r.steps.toFixed(1)}/s; largest chest move between steps ${r.maxRootMove.toFixed(2)} px; skate ${r.skate.toFixed(2)} px`); }
}
