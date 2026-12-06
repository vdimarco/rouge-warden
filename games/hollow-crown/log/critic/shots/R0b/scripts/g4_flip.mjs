// Trace one walking unit around its turn-arounds (the stand-in world flips yaw 180 deg in one tick).
import { runScene, jointWorld, A, PX } from './game_harness.mjs';
const scene = process.argv[2] || 'clash-night', id = +(process.argv[3] || 3), fps = +(process.argv[4] || 144);
const P = new Float64Array(3);
let prevYaw = null, prevFeet = null, flips = [], maxJump = 0, jumpAt = '';
const rows = [];
runScene(scene, { fps, seconds: 12, onFrame({ n, time, units }) {
  const u = units.find((u) => u.i === id); if (!u) return;
  const legs = A.autoLegs(u.def);
  const feet = legs.map((l) => Array.from(jointWorld(u, l.end, P)));
  if (prevYaw != null && Math.abs(u.yaw - prevYaw) > 0.5) flips.push(time.toFixed(3));
  if (prevFeet && n > fps) feet.forEach((f, k) => { const d = Math.hypot(f[0] - prevFeet[k][0], f[2] - prevFeet[k][2]) * PX; if (d > maxJump) { maxJump = d; jumpAt = `${legs[k].name} t=${time.toFixed(3)} clip ${u.a.clip} h=${(f[1] * PX).toFixed(2)}px`; } });
  rows.push([time, u.yaw, u.a.clip, ...feet.map((f) => (f[1] * PX).toFixed(2))]);
  prevYaw = u.yaw; prevFeet = feet;
} });
console.log(`${scene} unit ${id} @${fps}: yaw flips at ${flips.join(', ')}; largest one-frame foot move in the world ${maxJump.toFixed(2)} px (${jumpAt})`);
