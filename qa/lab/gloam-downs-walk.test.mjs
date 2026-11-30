// Gloam Downs: walking with the blade (openspec/changes/gloam-downs-walk-icons). On flat ground, for each blade, with the stick full
// forward or tilted 0.55:
//   a held Attack string keeps most of the free walk (72% for the Lamp blade, Hook blade and Twin knives, 60% for the Bell maul, whose
//   held Attack is its slam, so its string is tapped);
//   one cut with the stick held never drops under 45% of the free walk, and it ends at 75% or more of it (no dead stop);
//   the lunge, the timings and the hits stay as they were: with no stick a cut still stops dead, a held string with the stick still
//   lands its hits on the same steps, the facing holds while the stick walks sideways, and the lunge still stops 0.25 m short.
// Run: node qa/lab/gloam-downs-walk.test.mjs
import assert from 'node:assert/strict';
import { makeWalk, makeBody, PARAMS } from '../../public/lab/gloam-downs/play.js';
import { HITS, MOVES, makeFighter, makePost } from '../../public/lab/gloam-downs/moves.js';
import { BLADES, bladeHit } from '../../public/lab/gloam-downs/gear.js';
import { hitOf } from '../../public/lab/gloam-downs/moves.js';

let n = 0;
const pass = (name, data) => { n++; console.log('PASS ' + name + (data ? ' ' + JSON.stringify(data) : '')); };
const info = { x0: -80, z0: -80, step: 0.5, nx: 321, nz: 321 };
const FLAT = makeWalk(info, new Int16Array(2 * info.nx * info.nz));
const speed = s => Math.hypot(s.vx, s.vz);
// a fighter on flat ground holding a plain blade, walked 1 s first so it is at its free speed. camYaw 0: forward is -z
function fighter(blade, tilt) {
  const body = makeBody(FLAT, { p: [0, 0.5, 60], yaw: 0 }, 60, { ...PARAMS });
  const st = { blade: { id: blade, tier: 'plain', traits: [] } };
  const F = makeFighter(body, FLAT, { stats: () => st });
  for (let i = 0; i < 60; i++) F.step({ mz: tilt }, 0, [], []);
  return { F, s: body.s };
}
// metres a second over 4 s of input
function pace(blade, tilt, inp) {
  const { F, s } = fighter(blade, tilt), z0 = s.z, N = 240;
  for (let i = 0; i < N; i++) F.step(inp(i), 0, [], []);
  return (z0 - s.z) / (N / 60);
}
const SHARE = { lamp: 0.72, hook: 0.72, twin: 0.72, bell: 0.6 };
const out = {};
for (const tilt of [1, 0.55]) for (const B of BLADES) {
  const free = pace(B.id, tilt, () => ({ mz: tilt }));
  // the Bell maul's held Attack is its slam (gear-play.js), so its string is a press every 20 steps; the others hold Attack
  const held = B.id === 'bell' ? pace(B.id, tilt, i => ({ mz: tilt, attack: i % 20 === 0 })) : pace(B.id, tilt, () => ({ mz: tilt, attack: true }));
  assert(held >= SHARE[B.id] * free, `${B.name}, stick ${tilt}: ${held.toFixed(2)} m/s with Attack, ${free.toFixed(2)} free`);
  // one cut, then Attack let go: the slowest step while it plays and the speed as it ends
  const { F, s } = fighter(B.id, tilt);
  F.step({ mz: tilt, attack: true }, 0, [], []);
  let min = Infinity, k = 0;
  while (F.f.move && k++ < 200) { F.step({ mz: tilt }, 0, [], []); min = Math.min(min, speed(s)); }
  assert(min >= 0.45 * free, `${B.name}, stick ${tilt}: a cut drops the walk to ${min.toFixed(2)} m/s`);
  assert(speed(s) >= 0.75 * free, `${B.name}, stick ${tilt}: the cut ends at ${speed(s).toFixed(2)} m/s`);
  out[`${B.id}@${tilt}`] = { free: +free.toFixed(2), held: +held.toFixed(2), slowest: +min.toFixed(2), end: +speed(s).toFixed(2) };
}
pass('a held string keeps most of the walk, and a cut slows it but never stops it', out);

{ // the strides: the cuts keep 90%, the finisher 80%, the Bell maul 85% of that; the other rows of the string stay as they were
  assert.deepEqual(HITS.map(h => h.stride), [0.9, 0.9, 0.8]);
  for (const B of BLADES) for (const i of [0, 1, 2, 4]) {
    const row = bladeHit({ id: B.id, tier: 'bright', traits: [] }, i, hitOf);
    if (!row) continue;
    assert(Math.abs(row.stride - hitOf(i === 4 ? 0 : i).stride * B.stride) < 1e-9, `${B.id} row ${i}: stride ${row.stride}`);
  }
  pass('the strides: 0.9 for a cut, 0.8 for the finisher, times 0.85 with the Bell maul');
}
{ // with no stick a cut stops dead after its lunge, as before
  const { F, s } = fighter('lamp', 1);
  for (let i = 0; i < 30; i++) F.step({}, 0, [], []);
  const z0 = s.z;
  F.step({ attack: true }, 0, [], []);
  for (let i = 1; i < HITS[0].wind; i++) F.step({}, 0, [], []);
  const lunge = z0 - s.z;
  F.step({}, 0, [], []);
  assert(Math.abs(lunge - HITS[0].lunge) < 0.1 && speed(s) < 1e-6, `lunge ${lunge}, then ${speed(s)} m/s`);
  pass('no stick: the lunge, then a dead stop', { lunge: +lunge.toFixed(3) });
}
{ // a held string with the stick held: each hit starts on the same step as with no stick (the string's own pace)
  const starts = inp => {
    const { F } = fighter('lamp', 0), at = [];
    for (let i = 0; i < 120; i++) {
      const ev = [];
      F.step(inp, 0, [], ev);
      if (ev.some(e => e.type === 'cue' && e.cue === 'swing')) at.push(i);
    }
    return at;
  };
  const still = starts({ attack: true }), walking = starts({ attack: true, mz: 1 }), side = starts({ attack: true, mx: 0.6 });
  assert.deepEqual(walking, still, `the hits start on ${walking} with the stick, ${still} without`);
  assert.deepEqual(side, still, `and on ${side} with the stick to the side`);
  pass('the stick does not move the string: each hit starts on the same step', { starts: still });
}
{ // the facing holds while the stick walks sideways through a cut's recovery
  const { F, s } = fighter('lamp', 1);
  F.step({ mz: 1, attack: true }, 0, [], []);
  const yaw = s.yaw, x0 = s.x;
  for (let i = 0; i < HITS[0].wind + 2; i++) F.step({ mz: 1 }, 0, [], []);
  while (F.f.move) F.step({ mx: 1 }, 0, [], []);
  assert(Math.abs(s.yaw - yaw) < 1e-9, `the facing turned from ${yaw} to ${s.yaw}`);
  assert(s.x - x0 > 0.5, `it walked sideways ${s.x - x0} m`);
  pass('the facing holds while the stick walks the cut sideways', { side: +(s.x - x0).toFixed(2) });
}
{ // the lunge with the stick toward a post still stops 0.25 m short of its edge
  const body = makeBody(FLAT, { p: [0, 0.5, 0], yaw: Math.PI }, 60, { ...PARAMS });
  const F = makeFighter(body, FLAT, { stats: () => ({}) });
  const post = makePost(FLAT, 0, -0.9, { r: 0.4 });
  F.step({ attack: true, mz: 1 }, 0, [post], []);
  for (let i = 1; i < HITS[0].wind; i++) F.step({ mz: 1 }, 0, [post], []);
  const gap = body.s.z - (post.z + post.r);
  assert(Math.abs(gap - MOVES.aim.short) < 0.05, `the lunge stops ${gap} from the edge`);
  pass('the lunge with the stick still stops 0.25 m short', { gap: +gap.toFixed(3) });
}
{ // a cut begun as the feet leave a 2 m drop: the stick still steers in the air, at the cut's stride, and the cut plays on
  const cells = new Int16Array(2 * info.nx * info.nz);
  for (let j = 0; j < info.nz; j++) for (let i = 0; i < info.nx; i++) { const z = info.z0 + j * info.step; if (z <= 0) cells[j * info.nx + i] = cells[info.nx * info.nz + j * info.nx + i] = -200; }
  const DROP = makeWalk(info, cells);
  const body = makeBody(DROP, { p: [0, 0.5, 6], yaw: 0 }, 60, { ...PARAMS });
  const F = makeFighter(body, DROP, { stats: () => ({}) });
  let k = 0;
  while (body.s.ground && k++ < 200) F.step({ mz: 1 }, 0, [], []);
  F.step({ mz: 1, attack: true }, 0, [], []);
  let slowest = Infinity, air = 0;
  while (!body.s.ground && F.f.move === 'hit') { F.step({ mz: 1 }, 0, [], []); slowest = Math.min(slowest, speed(body.s)); air++; }
  assert(air > 5 && slowest >= 0.75 * PARAMS.run, `in the air for ${air} steps of the cut, the slowest ${slowest.toFixed(2)} m/s`);
  pass('a cut off a drop: the stick still steers it in the air', { air, slowest: +slowest.toFixed(2) });
}
{ /* the string stays on its target: a post 1.6 m ahead, Attack held 3 s with the stick straight at it or off the line (keys give up
     to 22.5° of error), lands as many hits as with no stick, and the lamplighter ends near the post, not walked past it */
  const out = {};
  for (const B of BLADES) for (const deg of [0, 10, 22.5, 45]) {
    const hitsWith = mv => {
      const body = makeBody(FLAT, { p: [0, 0.5, 0], yaw: Math.PI }, 60, { ...PARAMS });
      const st = { blade: { id: B.id, tier: 'plain', traits: [] } };
      const F = makeFighter(body, FLAT, { stats: () => st });
      const post = makePost(FLAT, 0, -1.6, { r: 0.4 });
      for (let i = 0; i < 180; i++) F.step(B.id === 'bell' ? { ...mv, attack: i % 20 === 0 } : { ...mv, attack: true }, 0, [post], []);
      return { hits: post.hits.length, gap: Math.hypot(post.x - body.s.x, post.z - body.s.z) };
    };
    const a = deg * Math.PI / 180, still = hitsWith({}), walk = hitsWith({ mx: Math.sin(a), mz: Math.cos(a) });
    assert(walk.hits >= still.hits, `${B.name}, stick ${deg}° off the post: ${walk.hits} hits, ${still.hits} with no stick`);
    assert(walk.gap < 1.6, `${B.name}, stick ${deg}° off: it ends ${walk.gap.toFixed(2)} m from the post`);
    out[`${B.id}@${deg}`] = `${walk.hits}/${still.hits} ${walk.gap.toFixed(2)}m`;
  }
  pass('the string stays on its target with the stick on or off the line', out);
}
console.log(`\n${n} checks passed`);
