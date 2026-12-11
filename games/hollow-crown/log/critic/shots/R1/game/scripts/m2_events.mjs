import { A, units, qang, keyQuats } from './common.mjs';
const IV = { brannoc: 1.6, sela: 1.4, oriel: 1.5, mirrow: 1.35, gorrum: 1.5, wren: 1.5, barkling: 1.0, sparkslinger: 1.2, 'bellows-ram': 2.5, thornback: 1.1, cindermaw: 2.0 };
const TICK = 1 / 30;
for (const fps of [60, 30]) {
  console.log(`--- fps ${fps}`);
  for (const [id, iv] of Object.entries(IV)) {
    const def = units[id];
    for (const clip of Object.values(def.clips)) {
      const ev = clip.events.find((e) => e.name === 'hit' || e.name === 'release');
      if (!/^attack/.test(clip.name) || !ev) continue;
      const ki = clip.keys.findIndex((k) => Math.abs(k.t - ev.t) < 1e-6);
      const want = 0.35 * iv;
      const natural = ev.t * iv / clip.length; // played to fill the interval, no warp
      const out = [];
      for (const ivs of [1, 0.6]) {
        const I = iv * ivs, at = 0.35 * I;
        const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, { feet: false });
        an.play(clip.name, { fade: 0, warpEventTo: { event: ev.name, at } });
        let t = 0, evT = null, poseT = null; const dt = 1 / fps;
        const kq = ki >= 0 ? keyQuats(def, clip, ki) : null;
        an.update(0); an.events();
        while (t < I && (evT == null || poseT == null)) {
          an.update(dt); t += dt;
          for (const e of an.events()) if (e.name === ev.name && evT == null) evT = t; // frame the event is delivered
          if (kq && poseT == null) { let m = 0; for (let j = 0; j < def.jointCount; j++) m = Math.max(m, qang(an.pose.quats, j*4, kq, j*4)); if (m <= 5) poseT = t; }
        }
        out.push(`x${ivs}: event frame ${(evT - at) * 1000 | 0} ms after sim, key pose ${poseT == null ? 'NEVER' : ((poseT - at) * 1000).toFixed(0) + ' ms'}`);
      }
      console.log(`${(id + '.' + clip.name).padEnd(22)} key@${ev.t} len ${clip.length} iv ${iv}: unwarped ${(natural).toFixed(3)} vs ${want.toFixed(3)} (${((natural - want) / TICK).toFixed(2)} ticks); hit key ${ki >= 0 ? (clip.keys[ki].impact ? 'impact' : 'plain') : 'none'}; ${out.join('; ')}`);
    }
  }
}
