// Rotation changes per second of chosen joints in game (pose stepping): a stepped joint changes at most
// poseHz times a second; a joint that changes every frame is not stepped.
import { runScene, A, TABLES } from './game_harness.mjs';
const want = { mirrow: ['wingL', 'antennaL', 'head', 'upperArmL'], sela: ['hat', 'coatF', 'head'], sparkslinger: ['scarf1', 'slingCord', 'head'], wren: ['robeF', 'halo', 'head'], gorrum: ['mossCap', 'head'] };
for (const [scene, fps] of [['clash-night', 60], ['clash-night', 144], ['fight', 60]]) {
  const cnt = new Map(), prev = new Map(), frames = new Map();
  runScene(scene, { fps, seconds: 6, onFrame({ n, units }) {
    if (n < fps) return;
    for (const u of units) {
      const names = want[u.a.unit]; if (!names) continue;
      const p = prev.get(u.i); prev.set(u.i, u.skin); if (!p) continue;
      frames.set(u.i, (frames.get(u.i) || 0) + 1);
      for (const nm of names) { const j = u.def.index[nm]; if (j == null) continue;
        let ch = false; for (const q of [0, 1, 2, 4, 5, 6, 8, 9, 10]) if (Math.abs(u.skin[j * 12 + q] - p[j * 12 + q]) > 1e-4) ch = true;
        const k = u.i + ' ' + u.a.unit + ' ' + nm; if (ch) cnt.set(k, (cnt.get(k) || 0) + 1); else if (!cnt.has(k)) cnt.set(k, 0); }
    }
  } });
  const seen = new Set();
  const lines = [];
  for (const [k, c] of cnt) { const [i, unit, nm] = k.split(' '); const key = unit + nm; if (seen.has(key)) continue; seen.add(key); lines.push(`${unit}.${nm} ${(c / (frames.get(+i) / fps)).toFixed(1)}/s (poseHz ${TABLES[unit].poseHz})`); }
  console.log(`${scene} @${fps}: ${lines.join('; ')}`);
}
