// Frames where the chest moves in model space with no joint rotation change (between pose steps): what
// the animator is doing then (clip, time, mode, stepped) in the match at 60 fps.
import { runMatch, PX } from './match_harness.mjs';
const prev = new Map(); const hist = {}; let tot = 0;
runMatch({ seed: 1, fps: 60, seconds: 12, fromTick: 5400, seeAll: true, onFrame({ units, n }) {
  for (const u of units) { const p = prev.get(u.simId); prev.set(u.simId, { skin: u.skin, clip: u.a.clip, mode: u.a.mode }); if (!p || n < 60) continue;
    const chest = u.def.index.chest ?? u.def.index.spine; let dr = 0; for (const q of [0,1,2,4,5,6,8,9,10]) dr = Math.max(dr, Math.abs(u.skin[chest*12+q] - p.skin[chest*12+q])); const ch = []; for (let j = 0; j < u.def.jointCount; j++) { let c = false; for (const q of [0,1,2,4,5,6,8,9,10]) if (Math.abs(u.skin[j*12+q] - p.skin[j*12+q]) > 1e-4) c = true; if (c) ch.push(u.rig.names[j]); }
    const R = u.rest, o = chest * 12; const pos = (S) => [S[o]*R[o+3]+S[o+1]*R[o+7]+S[o+2]*R[o+11]+S[o+3], S[o+4]*R[o+3]+S[o+5]*R[o+7]+S[o+6]*R[o+11]+S[o+7], S[o+8]*R[o+3]+S[o+9]*R[o+7]+S[o+10]*R[o+11]+S[o+11]];
    const a = pos(u.skin), b = pos(p.skin); const dp = Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]) * u.scale * PX;
    if (dr <= 1e-4 && dp > 0.25) { tot++; const k = `${u.a.unit} ${p.clip}->${u.a.clip} stepped:${u.a.stepped} changed:${ch.slice(0,6).join(',')}`; hist[k] = (hist[k] || 0) + 1; }
  } } });
console.log('frames with chest move > 0.25 px and no chest rotation change:', tot);
for (const [k, v] of Object.entries(hist).sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(' ', v, k);
