import fs from 'node:fs'; import path from 'node:path';
const A = await import('/home/user/rouge-warden/public/hollow-crown/engine/anim/index.js');
const D = '/home/user/rouge-warden/games/hollow-crown/design/anim';
const units = {}; for (const f of ['units.json','heroes-1.json','heroes-2.json']) Object.assign(units, A.loadPoseTables(JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'))).units);
// 10 heroes + 120 creeps animated per frame at 60 fps, with feet on for locomotion
const heroes = ['brannoc','sela','oriel','mirrow','gorrum','wren'];
const creeps = Object.keys(units).filter(k => !heroes.includes(k));
const list = [];
for (let i = 0; i < 130; i++) { const id = i < 10 ? heroes[i % 6] : creeps[i % creeps.length]; const u = units[id]; const rig = A.createRig(u); const an = A.createAnimator(rig, u.clips, {});
  const loco = Object.keys(u.clips).find(c => /run|walk/.test(c)) || Object.keys(u.clips)[0]; an.play(loco, { fade: 0 });
  list.push({ an, place: { x: i, z: 0, yaw: 0, scale: 1 } }); }
const MODE = +process.argv[2]; const N0 = +process.argv[3] || 130; list.length = N0; const dt = 1 / 60; const times = [];
for (let f = 0; f < 600; f++) { const t = performance.now(); for (const o of list) { o.place.x += 0.08; o.an.update(dt, MODE===1 ? null : { place: o.place }); } times.push(performance.now() - t); }
const s = times.slice(60).sort((a,b)=>a-b);
console.log('creep ids', creeps.join(','), '| 130 animators/frame: median', s[s.length>>1].toFixed(2), 'ms p95', s[Math.floor(.95*s.length)].toFixed(2), 'max', s[s.length-1].toFixed(2));
