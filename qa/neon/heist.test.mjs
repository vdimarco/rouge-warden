// The heist rules in node: every job is beatable with all three stars by the autopilot, its checkpoints are
// out of every light's reach, and par is neither loose nor out of reach.
// node qa/neon/heist.test.mjs [--pars]
import assert from "node:assert/strict";
import { build, pathfind, hitsMachine } from "../../public/neon-stack/world.mjs";
import { JOBS, createHeist, lightAt, WALK, DASH_S, starsFor, shown, readProgress, saveProgress, unlocked, totalStars, CLOSE } from "../../public/neon-stack/heist.mjs";

const world = build(1);
const solid = (tx, ty) => tx < 0 || ty < 0 || tx >= 6 || ty >= 6 || world.blocked[tx][ty];
const walkBlocked = (tx, ty) => solid(tx, ty) || hitsMachine(tx + 0.5, ty + 0.5);
const free = (x, y) => !solid(Math.floor(x), Math.floor(y)) && !hitsMachine(x, y);

// Every tile but the lots and the machine's is reachable from the spawn.
const reach = new Set();
{
  const todo = [[2, 5]];
  while (todo.length) {
    const [x, y] = todo.pop();
    const k = x + "," + y;
    if (reach.has(k) || walkBlocked(x, y)) continue;
    reach.add(k);
    todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
}
assert.equal(reach.size, 19, "walkable tiles " + reach.size);

// Light time at which a point is closest to any light, over a long run, with alarm lights optionally on.
function closest(job, x, y, alarm) {
  let m = 9;
  for (let t = 0; t < 120; t += 0.02) {
    for (const L of job.lights) {
      if (L.alarm && !alarm) continue;
      const p = lightAt(L, t);
      m = Math.min(m, Math.hypot(x - p.x, y - p.y) - L.r);
    }
  }
  return m;
}

function play(jobIndex, { shards = true, limit = 120 } = {}) {
  const h = createHeist({ walkBlocked, pathfind });
  h.load(jobIndex);
  if (!shards) h.shards.length = 0;
  const p = { x: h.job.spawn.x, y: h.job.spawn.y };
  let route = null, tile = null, backTo = null;
  const dt = 1 / 60;
  let steps = 0;
  while (h.phase !== "done" && h.t < limit && steps < limit * 120) {
    steps++;
    const c = [Math.floor(p.x) + 0.5, Math.floor(p.y) + 0.5];
    if (!tile || tile[0] !== c[0] || tile[1] !== c[1]) { backTo = tile; tile = c; }
    if (!route && !h.frozen()) route = h.autoNext(p, backTo);
    let moving = false;
    if (route && !h.frozen()) {
      const [wx, wy] = route[0];
      const dx = wx - p.x, dy = wy - p.y;
      const d = Math.hypot(dx, dy);
      const s = WALK * dt;
      moving = d > 1e-6;
      if (d <= s) { p.x = wx; p.y = wy; route.shift(); if (!route.length) route = null; }
      else {
        const nx = p.x + dx / d * s, ny = p.y + dy / d * s;
        assert.ok(free(nx, ny), "job " + jobIndex + " route crosses a wall at " + nx.toFixed(2) + "," + ny.toFixed(2));
        p.x = nx; p.y = ny;
      }
    } else if (h.frozen()) route = null;
    for (const e of h.step(dt, p, moving, false)) if (e.type === "respawn") route = null;
  }
  return h;
}

const pars = process.argv.includes("--pars");
JOBS.forEach((job, i) => {
  const tag = "job " + (i + 1) + " " + job.name;
  // Checkpoints: the spawn is clear of every light before the hack, the terminal of every light after it.
  const s = closest(job, job.spawn.x, job.spawn.y, false);
  const term = closest(job, job.terminal.x, job.terminal.y, true);
  assert.ok(s > 0.2, tag + " spawn too close to a light (" + s.toFixed(2) + ")");
  assert.ok(term > 0.2, tag + " terminal too close to a light (" + term.toFixed(2) + ")");
  for (const g of [job.spawn, job.terminal, job.exit, ...job.shards.map(([x, y]) => ({ x, y }))]) {
    assert.ok(reach.has(Math.floor(g.x) + "," + Math.floor(g.y)), tag + " unreachable point " + g.x + "," + g.y);
  }
  // Every light reaches the walkable street at some point, so none is decoration.
  for (const L of job.lights) {
    let hit = false;
    for (let t = 0; t < 30 && !hit; t += 0.05) { const p = lightAt(L, t); hit = reach.has(Math.floor(p.x) + "," + Math.floor(p.y)); }
    assert.ok(hit, tag + " a light never crosses a walkable tile");
  }
  const all = play(i);
  const none = play(i, { shards: false });
  assert.equal(all.phase, "done", tag + " autopilot did not escape with shards (t " + all.t.toFixed(1) + ")");
  assert.equal(none.phase, "done", tag + " autopilot did not escape without shards");
  assert.equal(all.got.length, 3, tag + " autopilot got " + all.got.length + " shards");
  console.log(`  ${tag}: all shards ${all.final}s (spotted ${all.spotted}, near ${all.closes}), no shards ${none.final}s, par ${job.par}` +
    (pars ? `  suggested par ${Math.ceil(all.final * 1.5)}` : ""));
  if (!pars) {
    assert.ok(all.stars.every(Boolean), tag + " autopilot missed a star: " + all.stars + " final " + all.final);
    assert.equal(all.spotted, 0, tag + " the careful autopilot was spotted");
    // Par is not loose: a run with no thought (the autopilot's time) must use at least 60% of it.
    assert.ok(all.final >= job.par * 0.6, tag + " par " + job.par + " is loose for " + all.final);
  }
});

// Stars and progress.
assert.deepEqual(starsFor(15.94, 3, 3, 16), [true, true, true]);
assert.deepEqual(starsFor(15.96, 3, 3, 16), [true, true, false], "a shown 16.0 misses a par of 16");
assert.deepEqual(starsFor(10, 2, 3, 16), [true, false, true]);
assert.equal(shown(9.96), 10);
const mem = new Map();
const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
assert.deepEqual(readProgress(store), {});
assert.equal(unlocked({}, 0), true);
assert.equal(unlocked({}, 1), false);
saveProgress(store, { "first-job": { stars: [true, false, true], t: 12 } });
const pr = readProgress(store);
assert.equal(unlocked(pr, 1), true);
assert.equal(unlocked(pr, 2), false);
assert.equal(totalStars(pr), 2);
mem.set("neon-stack-jobs", "{broken");
assert.deepEqual(readProgress(store), {});

// Detection: a light needs time to catch, and the meter drains outside it.
{
  const h = createHeist({ walkBlocked, pathfind });
  h.load(0);
  const L = h.job.lights[0];
  h.pin = 0;
  const at = lightAt(L, 0);
  const p = { x: at.x, y: at.y };
  let ev = [];
  for (let k = 0; k < 12; k++) ev = ev.concat(h.step(1 / 60, p, false, false)); // 0.2 s
  assert.ok(h.sus > 0.4 && h.sus < 0.6, "half a meter after 0.2 s (" + h.sus.toFixed(2) + ")");
  assert.ok(!ev.some((e) => e.type === "spotted"), "not caught after 0.2 s");
  p.x = 2.5; p.y = 4.5;
  for (let k = 0; k < 60; k++) h.step(1 / 60, p, false, false);
  assert.equal(h.sus, 0, "meter drains out of the light");
  p.x = at.x; p.y = at.y;
  for (let k = 0; k < 30; k++) ev = ev.concat(h.step(1 / 60, p, false, false));
  assert.ok(ev.some((e) => e.type === "spotted"), "caught after 0.5 s in the light");
  for (let k = 0; k < 80; k++) ev = ev.concat(h.step(1 / 60, p, false, false));
  assert.ok(ev.some((e) => e.type === "respawn"), "respawned");
  assert.deepEqual([p.x, p.y], [h.job.spawn.x, h.job.spawn.y], "back to the spawn before the hack");
  // Dashing fills half as fast.
  const d = createHeist({ walkBlocked, pathfind });
  d.load(0); d.pin = 0;
  const q = { x: at.x, y: at.y };
  for (let k = 0; k < 12; k++) d.step(1 / 60, q, true, true);
  assert.ok(d.sus > 0.2 && d.sus < 0.3, "a dash fills at half rate (" + d.sus.toFixed(2) + ")");
  assert.ok(CLOSE > 0 && DASH_S > 0);
}
console.log("heist.test ok");
