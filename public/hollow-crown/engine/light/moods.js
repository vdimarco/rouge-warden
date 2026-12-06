// Day and night moods (BIBLE 9.1). Pure; runs in node.
// One cycle is 300 s: Dawn 0-30, Day 30-150, Dusk 150-180, Night 180-300.
// Each boundary blends over 20 s, centered on the boundary (10 s each side).
import { hex } from '../core/index.js';

// az: compass bearing of the sun (from the ground toward it), degrees: east 0, south 90, west 180.
// el: degrees above the horizon. World axes: +X east, +Z south, +Y up.
export const MOOD_TABLE = Object.freeze([
  { name: 'dawn', start: 0, az: 22.5, el: 18, key: '#ffc9a1', intensity: 0.8, sky: '#8fa7d6', ground: '#5a4a52', shadowTint: '#3b3a6b', haze: '#e8b8a8' },
  { name: 'day', start: 30, az: 45, el: 50, key: '#fff2d8', intensity: 1.0, sky: '#9cc8ff', ground: '#6a7a4a', shadowTint: '#34406e', haze: '#cfe2f0' },
  { name: 'dusk', start: 150, az: 157.5, el: 15, key: '#ff9a5a', intensity: 0.75, sky: '#7b5fa8', ground: '#4a3040', shadowTint: '#2b1f4a', haze: '#c07a8a' },
  { name: 'night', start: 180, az: 135, el: 40, key: '#9fb8ff', intensity: 0.35, sky: '#1c2546', ground: '#151a24', shadowTint: '#0b0d1c', haze: '#1a2238' },
]);

// Unit vector from the ground toward the sun.
export function sunDirection(azDeg, elDeg) {
  const a = (azDeg * Math.PI) / 180, e = (elDeg * Math.PI) / 180;
  return [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)];
}

function prep(row) {
  return {
    name: row.name, start: row.start, sunDir: sunDirection(row.az, row.el), keyColor: hex(row.key), keyIntensity: row.intensity,
    sky: hex(row.sky), ground: hex(row.ground), shadowTint: hex(row.shadowTint), haze: hex(row.haze),
  };
}

const smooth = (x) => x * x * (3 - 2 * x);

function newState() {
  return {
    name: 'day', sunDir: [0, 1, 0], keyColor: [1, 1, 1], keyIntensity: 1, sky: [0, 0, 0], ground: [0, 0, 0], shadowTint: [0, 0, 0], haze: [0, 0, 0],
    weights: { dawn: 0, day: 0, dusk: 0, night: 0 }, isNight: false, torchesOn: false, cloudShadow: 0, nightness: 0,
  };
}

function lerp3(o, a, b, t) { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; }

// createMoods(table, { cycle, blend }) -> { sample(seconds, out?) -> moodState, cycle, list }
// moodState = { name, sunDir, keyColor, keyIntensity, sky, ground, shadowTint, haze, weights,
//               isNight, torchesOn, cloudShadow (0..1, Day and Dawn), nightness (0..1, for fungus and crystals) }
export function createMoods(table = MOOD_TABLE, opts = {}) {
  const cycle = opts.cycle || 300, half = (opts.blend || 20) / 2;
  const list = table.map(prep);
  const n = list.length;

  function sample(seconds, out) {
    const o = out || newState();
    const t = ((seconds % cycle) + cycle) % cycle;
    // Current mood index i: last start <= t.
    let i = n - 1;
    for (let k = 0; k < n; k++) if (list[k].start <= t) i = k;
    const cur = list[i], next = list[(i + 1) % n], prev = list[(i - 1 + n) % n];
    const nextStart = i + 1 < n ? next.start : cycle;
    // Blend weight toward the neighbor on each side.
    let a = cur, b = cur, w = 0;
    if (t - cur.start < half) { a = prev; b = cur; w = 0.5 + (t - cur.start) / (2 * half); }
    else if (nextStart - t < half) { a = cur; b = next; w = 0.5 - (nextStart - t) / (2 * half); }
    const s = w === 0 ? 0 : smooth(w);
    const ws = o.weights;
    ws.dawn = ws.day = ws.dusk = ws.night = 0;
    if (a === b) ws[a.name] = 1;
    else { ws[a.name] = 1 - s; ws[b.name] = s; }

    lerp3(o.sunDir, a.sunDir, b.sunDir, s);
    const l = Math.hypot(o.sunDir[0], o.sunDir[1], o.sunDir[2]) || 1;
    o.sunDir[0] /= l; o.sunDir[1] /= l; o.sunDir[2] /= l;
    lerp3(o.keyColor, a.keyColor, b.keyColor, s);
    o.keyIntensity = a.keyIntensity + (b.keyIntensity - a.keyIntensity) * s;
    lerp3(o.sky, a.sky, b.sky, s);
    lerp3(o.ground, a.ground, b.ground, s);
    lerp3(o.shadowTint, a.shadowTint, b.shadowTint, s);
    lerp3(o.haze, a.haze, b.haze, s);
    o.name = s < 0.5 ? a.name : b.name;
    o.isNight = (ws.night || 0) > 0.5;
    o.torchesOn = (ws.dusk || 0) + (ws.night || 0) >= 0.5;
    o.cloudShadow = (ws.day || 0) + (ws.dawn || 0);
    o.nightness = (ws.night || 0) + 0.6 * (ws.dusk || 0) + 0.3 * (ws.dawn || 0);
    return o;
  }

  return { sample, cycle, list };
}
