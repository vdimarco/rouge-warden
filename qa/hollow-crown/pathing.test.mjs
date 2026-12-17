// Pathing checks for Hollow Crown (package P3D, R3): units never stand frozen. Each check builds a
// small scene where an older build froze a unit, and asserts the unit gets through.
// Run: node qa/hollow-crown/pathing.test.mjs
import assert from 'node:assert/strict';

const S = await import('../../public/hollow-crown/engine/sim/index.js');
const nav = await import('../../public/hollow-crown/engine/nav/index.js');
const { createSimContext, stepSim, spawnUnit, issue } = S;
const { createNavGrid, buildLaneField, sample } = nav;

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

const KINDS = {
  grunt: { mask: ['UNIT', 'CREEP', 'MOVER', 'VISION'], radius: 0.5, mass: 1,
    stats: { hpMax: 420, damage: 20, atkInterval: 1.0, armor: 2, range: 1.2, speed: 4.5, vision: 8, turnRate: 12 } },
  dummy: { mask: ['UNIT', 'MOVER'], radius: 0.5, mass: 1, stats: { hpMax: 100000, speed: 0, turnRate: 12 } },
  heavy: { mask: ['UNIT', 'MOVER'], radius: 0.5, mass: 50, stats: { hpMax: 100000, speed: 0, turnRate: 12 } },
  tower: { mask: ['UNIT', 'STRUCTURE', 'VISION'], radius: 1.5, mass: 0,
    stats: { hpMax: 100000, damage: 0, atkInterval: 1.0, armor: 10, range: 0.1, vision: 10 } },
};
const CONTENT = { abilities: [], statuses: [], kinds: KINDS };
const MAP = { w: 64, h: 64 };
const mk = (o = {}) => createSimContext({ seed: 1, content: CONTENT, map: MAP, ...o });
const pos = (ctx, id) => { const i = ctx.world.idx(id); return [ctx.world.f.x[i], ctx.world.f.z[i]]; };

// Steps until done() or n ticks; returns the ticks used (n + 1 when not done).
function run(ctx, n, done) {
  for (let t = 0; t < n; t++) { stepSim(ctx); if (done()) return t + 1; }
  return n + 1;
}

test('a unit walks a diagonal way one cell wide without freezing on a corner', () => {
  // only the cells on the diagonal cx == cy are open: every step clips a closed corner
  const navStub = { cell: 0.5, walkable(cx, cy) { return cx === cy && cx > 2 && cx < 120; } };
  const ctx = mk({ nav: navStub });
  // the line from start to goal runs a little off the cell centres, so steps clip the corners
  const id = spawnUnit(ctx, 'grunt', 0, 5.3, 5.2);
  ctx.world.commit();
  issue(ctx, id, { type: 'move', x: 25.2, z: 25.3 });
  const t = run(ctx, 300, () => { const [x, z] = pos(ctx, id); return Math.hypot(x - 25.2, z - 25.3) < 0.6; });
  const [x, z] = pos(ctx, id);
  console.log(`    28 tiles of one-cell stair: ${t <= 300 ? `${(t / 30).toFixed(1)} s` : 'not done'}; at ${x.toFixed(2)}, ${z.toFixed(2)}`);
  assert.ok(t <= 300, 'did not get through');
});

test('a unit gets round a building that stands between it and its goal', () => {
  const ctx = mk();
  spawnUnit(ctx, 'tower', 1, 32, 32);
  const id = spawnUnit(ctx, 'grunt', 0, 26, 32.02);
  ctx.world.commit();
  issue(ctx, id, { type: 'move', x: 38, z: 32 });
  const t = run(ctx, 300, () => { const [x, z] = pos(ctx, id); return Math.hypot(x - 38, z - 32) < 0.3; });
  console.log(`    12 tiles round a building in ${(t / 30).toFixed(1)} s`);
  assert.ok(t <= 120, 'took over 4 s');
});

test('a chaser walks round a building to a target on its far side', () => {
  const ctx = mk();
  spawnUnit(ctx, 'tower', 0, 32, 32);
  const tgt = spawnUnit(ctx, 'dummy', 1, 34.1, 32);
  const id = spawnUnit(ctx, 'grunt', 0, 27, 32.05);
  ctx.world.commit();
  issue(ctx, id, { type: 'attack', target: tgt });
  const reach = 1.2 + 0.5 + 0.5;
  const t = run(ctx, 300, () => { const [x, z] = pos(ctx, id); return Math.hypot(x - 34.1, z - 32) <= reach + 0.05; });
  console.log(`    in reach of the target behind the building after ${(t / 30).toFixed(1)} s`);
  assert.ok(t <= 90, 'took over 3 s (straight at the building, then round it by chance)');
});

test('a standing creep gives way to an ally that walks a narrow way', () => {
  // a corridor 1.5 tiles wide along z = 32
  const navStub = { cell: 0.5, walkable(cx, cy, r) { const z = (cy + 0.5) * 0.5; return Math.abs(z - 32) + r <= 0.75 + 1e-9; } };
  const ctx = mk({ nav: navStub });
  const stand = spawnUnit(ctx, 'grunt', 0, 32, 32);
  const id = spawnUnit(ctx, 'grunt', 0, 26, 32);
  ctx.world.commit();
  issue(ctx, stand, { type: 'stop' });
  issue(ctx, id, { type: 'move', x: 38, z: 32 });
  const t = run(ctx, 300, () => pos(ctx, id)[0] > 34);
  console.log(`    past the standing ally after ${(t / 30).toFixed(1)} s`);
  assert.ok(t <= 150, 'took over 5 s');
});

test('a walker whose goal spot an ally holds settles, though re-ordered every 25 ticks', () => {
  // P3D fix round (hard seed 23): a bot re-ordered its hero to a stand spot an ally hero held, about
  // once a second. Each order reset the sim's stuck check, so the hero pushed into the ally for 8 s.
  const ctx = mk();
  const hold = spawnUnit(ctx, 'heavy', 0, 32, 32);
  const id = spawnUnit(ctx, 'grunt', 0, 28, 32.05);
  ctx.world.commit();
  issue(ctx, hold, { type: 'stop' });
  // bot.mjs's stand-still measure: every second, a unit with a move goal that covered under 0.3 tiles
  const f = ctx.world.f, i = ctx.world.idx(id);
  let px = f.x[i], pz = f.z[i], acc = 0, worst = 0;
  for (let t = 1; t <= 300; t++) {
    if (t % 25 === 1) issue(ctx, id, { type: 'move', x: 32.3, z: 32 });
    stepSim(ctx);
    if (t % 30) continue;
    const moved = Math.hypot(f.x[i] - px, f.z[i] - pz);
    acc = f.moveMode[i] !== 0 && moved < 0.3 ? acc + 1 : 0;
    worst = Math.max(worst, acc);
    px = f.x[i]; pz = f.z[i];
  }
  console.log(`    longest stand with a move goal: ${worst} s`);
  assert.ok(worst <= 2, 'pushed into the ally for over 2 s');
});

test('flow: a unit off the routed field (in a wall cell) is led back to the field', () => {
  const W = 80, walk = new Uint8Array(W * W).fill(1);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (y < 30 || y > 50) walk[y * W + x] = 0;
  const grid = createNavGrid({ w: W, h: W, navCell: 0.5, walk });
  const field = buildLaneField(grid, [[2, 20], [38, 20]], 0);
  // a point inside the wall just south of the open band, a cell with no route
  const out = new Float64Array(2);
  const v = sample(field, 10.25, 14.25, out);
  const l = Math.hypot(v[0], v[1]);
  console.log(`    direction out of the wall: ${v[0].toFixed(2)}, ${v[1].toFixed(2)}`);
  assert.ok(Math.abs(l - 1) < 1e-6, 'no direction');
  assert.ok(v[1] > 0.5, 'does not point back toward the open band');
});

// The gates on the map (playtest 2026-12-13, "I can't go through the metal gate ... Middle"): a gate body
// of radius 2 filled the diagonal middle lane, so the move router (standSpot and routeAround, as
// game/main.js orders a hero) found no way past either Crownscar gate and sent the hero about 87 tiles
// round by another lane. Each check runs on the real map, both sides, all three lanes.
const HC = await import('../../public/hollow-crown/game/bots/headless.js');
const NAV = await import('../../public/hollow-crown/engine/nav/index.js');
const MAPJSON = JSON.parse((await import('node:fs')).readFileSync(new URL('../../public/hollow-crown/game/content/map/ardenmere.json', import.meta.url), 'utf8'));
const MASK_STRUCT = 32;
function mapMatch() {
  const m = HC.createHeadlessMatch({ level: MAPJSON, seed: 1, size: 1 });
  m.ctx.world.commit();
  return m;
}
const routeLen = (a, pts) => { let L = 0, p = a; for (const q of pts) { L += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } return L; };
// A move order as game/main.js gives it: the stand spot, then the corner points round the buildings.
function order(m, from, to, B = []) {
  const grid = m.ctx.nav;
  const sp = NAV.standSpot(grid, to[0], to[1], 0.5, { maxR: 4, from, bodies: NAV.structureBodies(m.ctx.world, MASK_STRUCT, B) });
  if (!sp) return null;
  const r = NAV.routeAround(grid, from, sp, 0.5, B);
  if (!r) return null;
  const pts = r.length ? r : [sp];
  return { pts, len: routeLen(from, pts), straight: Math.hypot(sp[0] - from[0], sp[1] - from[1]) };
}
// Each lane's points in a team's walking order (team 1 walks it from the far end).
const lanePts = (m, k, team) => { const P = m.ctx.level.lanes[k].points.map((p) => p.slice(0, 2)); return team === 0 ? P : P.reverse(); };
// The point 6 tiles before and after a gate along its lane, in a team's walking order.
function aroundGate(m, g) {
  const P = m.ctx.level.lanes[g.lane].points;
  let best = null;
  for (let k = 0; k + 1 < P.length; k++) {
    const [ax, az] = P[k], dx = P[k + 1][0] - ax, dz = P[k + 1][1] - az, L = Math.hypot(dx, dz);
    const t = Math.max(0, Math.min(1, ((g.x - ax) * dx + (g.z - az) * dz) / (L * L)));
    const d = Math.hypot(ax + dx * t - g.x, az + dz * t - g.z);
    if (!best || d < best.d) best = { d, ux: dx / L, uz: dz / L };
  }
  return [[g.x - best.ux * 6, g.z - best.uz * 6], [g.x + best.ux * 6, g.z + best.uz * 6]];
}
function checkGates(m, why) {
  const gates = m.rules.state().structures.filter((s) => s.type === 'gate');
  assert.equal(gates.length, 6, 'six gates');
  const notes = [];
  for (const g of gates) for (const [a, b] of [aroundGate(m, g), aroundGate(m, g).reverse()]) {
    const o = order(m, a, b);
    assert.ok(o, `${why}: no way past the team ${g.team} gate at ${g.x}, ${g.z}`);
    assert.ok(o.len <= o.straight * 1.25 + 1, `${why}: past the team ${g.team} gate at ${g.x}, ${g.z} the hero walks ${o.len.toFixed(1)} tiles for ${o.straight.toFixed(1)}`);
    notes.push(o.len.toFixed(1));
  }
  return notes;
}

test('map: a hero walks each lane from its fountain to the enemy end and back, past every gate, both sides', () => {
  const m = mapMatch();
  const notes = [];
  for (const team of [0, 1]) {
    const h = m.heroes.find((x) => x.team === team), i = m.ctx.world.idx(h.id), f = m.ctx.world.f;
    const home = [f.x[i], f.z[i]];
    for (let k = 0; k < m.ctx.level.lanes.length; k++) {
      const way = [home, ...lanePts(m, k, team)];
      const legs = [];
      for (let q = 0; q + 1 < way.length; q++) legs.push([way[q], way[q + 1]]);
      for (let q = way.length - 1; q > 0; q--) legs.push([way[q], way[q - 1]]);
      let walked = 0, line = 0;
      for (const [a, b] of legs) {
        const o = order(m, a, b);
        assert.ok(o, `team ${team} lane ${k}: no way from ${a} to ${b}`);
        assert.ok(o.len <= o.straight * 1.25 + 2, `team ${team} lane ${k}: ${a} to ${b} takes ${o.len.toFixed(1)} tiles for ${o.straight.toFixed(1)}`);
        walked += o.len; line += o.straight;
      }
      notes.push(`${team}/${m.ctx.level.lanes[k].id} ${walked.toFixed(0)} of ${line.toFixed(0)}`);
    }
  }
  console.log(`    there and back, routed tiles of straight tiles: ${notes.join(', ')}`);
});

test('map: a hero gets past each standing gate both ways, and a broken gate never blocks', () => {
  const m = mapMatch();
  console.log(`    6 tiles before to 6 after, standing: ${checkGates(m, 'standing').join(' ')}`);
  const f = m.ctx.world.f;
  for (const s of m.rules.state().structures) if (s.type === 'gate') {
    for (let k = 0; k < m.ctx.world.count; k++) {
      const i = m.ctx.world.live[k];
      if ((f.mask[i] & MASK_STRUCT) && Math.hypot(f.x[i] - s.x, f.z[i] - s.z) < 0.1) S.kill(m.ctx, i, -1);
    }
  }
  stepSim(m.ctx);
  const left = NAV.structureBodies(m.ctx.world, MASK_STRUCT, []);
  for (let b = 0; b < left.length; b += 3) assert.ok(!m.rules.state().structures.some((s) => s.type === 'gate' && Math.hypot(s.x - left[b], s.z - left[b + 1]) < 0.1), 'a broken gate still has a body');
  console.log(`    broken: ${checkGates(m, 'broken').join(' ')}`);
});

test('map: the sim walks a hero past each middle gate in under 4 s, both ways, both sides', () => {
  const m = mapMatch(), ctx = m.ctx, f = ctx.world.f;
  const h = m.heroes.find((x) => x.team === 0), i = ctx.world.idx(h.id);
  const notes = [];
  for (const g of m.rules.state().structures.filter((s) => s.type === 'gate' && ctx.level.lanes[s.lane].id === 'crownscar')) {
    for (const side of [-1.5, 0, 1.5]) for (const [a0, b0] of [aroundGate(m, g), aroundGate(m, g).reverse()]) {
      const dx = (b0[1] - a0[1]) / 12, dz = -(b0[0] - a0[0]) / 12; // across the lane
      const a = [a0[0] + dx * side, a0[1] + dz * side], b = [b0[0] + dx * side, b0[1] + dz * side];
      f.x[i] = a[0]; f.z[i] = a[1];
      issue(ctx, h.id, { type: 'stop' }); stepSim(ctx);
      const o = order(m, a, b);
      assert.ok(o, `no order past the gate at ${g.x}, ${g.z}`);
      let t = 0;
      for (const p of o.pts) {
        issue(ctx, h.id, { type: 'move', x: p[0], z: p[1] });
        for (; t < 120; t++) { f.hp[i] = 1e5; stepSim(ctx); if (Math.hypot(f.x[i] - p[0], f.z[i] - p[1]) < 0.4) break; }
      }
      assert.ok(t < 120, `the hero did not get past the gate at ${g.x}, ${g.z} from ${a.map((v) => v.toFixed(1))} in 4 s (at ${f.x[i].toFixed(1)}, ${f.z[i].toFixed(1)})`);
      notes.push((t / 30).toFixed(1));
    }
  }
  console.log(`    seconds past the middle gates: ${notes.join(' ')}`);
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log(`ok - ${name}`); }
  catch (e) { console.log(`FAIL - ${name}\n${e.stack}`); }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
