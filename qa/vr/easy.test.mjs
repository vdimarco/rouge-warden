// Easy swinging on the seeded city. Run with node qa/vr/easy.test.mjs.
import assert from "node:assert/strict";
import { generate } from "../../public/vr/js/city.js";
import { createPlayer, easyAnchor, armEasy, easyBoost, fire, release, step, teleport, swingAssist } from "../../public/vr/js/physics.js";
import { SWING, WORLD } from "../../public/vr/js/config.js";

const H = SWING.bodyH, dt = SWING.fixedDt;
const city = generate(WORLD.seed);
const speed = v => Math.hypot(v.x, v.y, v.z);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const chest = P => ({ ...P.pos, y: P.pos.y + P.chest });
function rider(x, y, z) {
  const P = createPlayer(city);
  P.speedCap = P.fallCap = 48;
  teleport(P, x, y, z);
  P.vel.z = 16;
  P.events.length = 0;
  return P;
}
function tick(P, holding, forward = true) {
  step(P, dt, {
    move: { x: 0, z: Number(forward) }, forward, jump: false,
    hands: [holding, false].map(held => ({
      pos: chest(P), velRel: { x: 0, y: 0, z: 0 }, yank: 0, grip: 0, holding: held, reeling: false,
    })),
  });
}
// Verify the endpoint against the first actual surface seen from the chest.
function surface(P, point) {
  const f = chest(P);
  const hit = city.raycast(f.x, f.y, f.z, point.x - f.x, point.y - f.y, point.z - f.z, dist(f, point) + .1, {});
  assert.ok(hit && dist(point, hit) < 1e-5, "the anchor is on an unobstructed surface");
  return { x: hit.x, y: hit.y, z: hit.z, nx: hit.nx, ny: hit.ny, nz: hit.nz,
    id: hit.collider.id, bid: hit.collider.bid, tag: hit.collider.tag };
}

{
  // A miss over open water must follow the same trajectory as a free fall.
  const P = rider(0, 40, 400), control = rider(0, 40, 400);
  const miss = easyAnchor(P, 0, 1);
  assert.equal(miss, null);
  const point = { x: 0, y: 60, z: 418, tag: "building", id: 1 };
  assert.equal(easyAnchor(P, 0, 1, { marked: { ...point, sky: true }, lesson: { ...point, tag: "sky" } }), null);
  assert.equal(easyAnchor(P, 0, 1, { marked: point, lesson: point }), null, "a real ID does not validate a point in empty air");
  for (const target of [miss, { ...point, pad:true }, { ...point, easy:true }, { ...point, valid: false }, { ...point, sky: true },
    { ...point, tag: "sky" }, { ...point, id: "sky" }, { ...point, x: NaN }]) {
    for (const side of [0, 1]) assert.equal(fire(P, side, chest(P), target), null);
    assert.ok(P.ropes.every(r => r.state === "idle"));
  }
  for (let i = 0; i < Math.ceil((SWING.flyMax + .2) / dt); i++) {
    tick(P, true);
    tick(control, false);
    assert.ok(P.ropes.every(r => r.state === "idle"));
    assert.deepEqual(P.vel, control.vel);
    assert.deepEqual(P.pos, control.pos);
  }
  assert.equal(P.events.some(e => e.type === "attach" || e.type === "detach"), false);
  console.log("PASS open-water misses leave momentum and both grips unchanged");
}

{
  // Follow the avenue south. Aim alternately at its two sides, correcting
  // for drift toward the previous building. Keep the real position and
  // velocity between catches, including 150 ms of flight after release.
  const lane = -162, P = rider(lane, 10, -540);
  const start = speed(P.vel), r = P.ropes[0];
  let previous, low = Infinity, arc = Infinity, sum = 0, samples = 0, pumped = 0;
  const buildings = new Set();
  const advance = (held, index) => {
    tick(P, held);
    assert.equal(r.state, held ? "attached" : "idle");
    assert.ok(!P.dead && !P.wall && !P.onGround, "the rider stays airborne");
    const grade = city.groundY(P.pos.x, P.pos.z);
    low = Math.min(low, P.pos.y - grade);
    if (held) arc = Math.min(arc, r.anchor.y - r.len - P.chest - grade);
    if (index < 10) { sum += speed(P.vel); samples++; }
  };
  for (let i = 0; i < 20; i++) {
    const aim = (i % 2 ? .5 : -.5) + (lane - P.pos.x) / WORLD.street;
    const a = easyAnchor(P, aim, 1, { avoid: previous });
    assert.ok(a && a.tag === "building", "swing " + (i + 1) + " has a building");
    const face = surface(P, a);
    assert.equal(a.id, face.id);
    assert.equal(a.bid, face.bid);
    assert.notEqual(a.bid, previous);
    buildings.add(a.bid);
    previous = a.bid;
    armEasy(fire(P, 0, chest(P), a), H);
    for (let j = 0; j < Math.round(1 / dt); j++) {
      advance(true, i);
      assert.equal(r.target.id, face.id);
      assert.ok(dist(r.anchor, face) < 1e-5, "the endpoint stays fixed throughout the hold");
      if (i === 0 && j === 0) {
        assert.equal(fire(P, 1, chest(P), null), null);
        assert.equal(P.ropes[1].state, "idle");
        assert.equal(r.state, "attached", "a miss with the free hand preserves the held line");
        assert.equal(fire(P, 0, chest(P), null), null);
        assert.equal(r.state, "attached", "a missed recast preserves the previous grip");
      }
    }
    if (r.pumped) pumped++;
    release(P, 0);
    assert.equal(r.state, "idle");
    const before = speed(P.vel), vy = P.vel.y;
    easyBoost(P);
    assert.ok(Math.abs(P.vel.y - vy - .1 * before) < 1e-6, "a supported release adds lift once");
    for (let j = 0; j < Math.round(.15 / dt); j++) advance(false, i);
  }
  assert.equal(P.events.filter(e => e.type === "attach").length, 20);
  assert.equal(P.events.filter(e => e.type === "detach" && e.easy).length, 20);
  assert.ok(buildings.size >= 10 && pumped > 0, "the chain crosses the district and pumps through the low point");
  assert.ok(low >= 1.5 * H - .05 && arc >= 1.5 * H - .05, "both feet and the bottom of each arc clear the street");
  assert.ok(sum / samples >= start - .1, "ten chained swings maintain the initial speed");
  console.log("PASS 20 swings on " + buildings.size + " buildings, " + pumped + " pumps, " +
    low.toFixed(2) + " m minimum foot clearance, " + (sum / samples).toFixed(2) + " m/s first-ten average");
}

const S = city.start, G = city.goldRing;
const dx = G.x - S.x, dz = G.z - S.z, hl = Math.hypot(dx, dz);
const lesson = surface(createPlayer(city), G);
{
  const P = createPlayer(city);
  for (let i = 0; i < 30; i++) {
    const a = easyAnchor(P, dx, dz, { lesson });
    assert.ok(a && a.id === lesson.id && dist(a, lesson) < .01, "the lesson takes the tower");
  }
  // A real tower can be farther than the marker priority radius. Its
  // rope starts at the actual distance, subject to street clearance.
  const length = dist(chest(P), lesson);
  assert.ok(length > 16 * H);
  armEasy(fire(P, 0, chest(P), lesson), H);
  tick(P, true, false);
  assert.equal(P.ropes[0].state, "attached");
  assert.ok(Math.abs(P.ropes[0].len - length) < 1e-5, "the rope reaches the distant tower");
  console.log("PASS the long lesson rope spans " + length.toFixed(2) + " m");
}
{
  // The search centre falls inside the tower. A nearby mark wins,
  // while a distant mark leaves the nearest wall in control.
  const P = createPlayer(city);
  teleport(P, S.x + dx / hl * 35, S.y, S.z + dz / hl * 35);
  const near = surface(P, { ...G, y: S.y + 6 });
  assert.ok(dist(chest(P), near) < 16 * H && dist(chest(P), lesson) > 16 * H);
  for (let i = 0; i < 30; i++) {
    const face = easyAnchor(P, dx, dz);
    assert.ok(face && face.id === lesson.id && Math.abs(face.x - G.x) < .01);
    const fallback = { ...face };
    assert.ok(dist(fallback, near) > 1);
    assert.ok(dist(easyAnchor(P, dx, dz, { marked: near }), near) < .01);
    assert.ok(dist(easyAnchor(P, dx, dz, { marked: lesson }), fallback) < .01);
  }
  console.log("PASS nearby marks win and distant marks preserve the building face");
}
{
  const P = createPlayer(city), r = P.ropes[0];
  fire(P, 0, chest(P), lesson);
  for (let i = 0; i < 80 && r.state === "flying"; i++) tick(P, true, false);
  assert.equal(r.state, "attached");
  for (let i = 0; i < Math.round(8 / dt); i++) {
    tick(P, true, false);
    assert.equal(r.state, "attached");
  }
  tick(P, false, false);
  assert.equal(r.state, "idle");
  assert.equal(P.events.some(e => e.type === "snap"), false);
  console.log("PASS a held tower line lasts eight seconds and releases on button-up");
}
{
  // The gold-ring tower is past 16 body-heights. Chase view still gets a short
  // line aimed at it. Open water and the sky above the city stay empty.
  const P = createPlayer(city);
  const dx = -Math.sin(S.yaw), dz = -Math.cos(S.yaw);
  const a = swingAssist(P, dx, dz, chest(P));
  const length = dist(chest(P), a);
  assert.ok(a && a.assist && length > 0 && length <= 16 * H, "the lesson line stays inside 16 body-heights (" + length.toFixed(2) + " m)");
  assert.ok((a.x - S.x) * dx + (a.z - S.z) * dz > 0, "the lesson line aims along the start facing");
  armEasy(fire(P, 0, chest(P), a), H);
  tick(P, true, false);
  assert.equal(P.ropes[0].state, "attached");
  assert.ok(P.ropes[0].len > 0 && P.ropes[0].len <= 16 * H);
  const water = rider(0, 40, 400), high = rider(0, 550, 100);
  assert.equal(swingAssist(water, 0, 1, chest(water)), null);
  assert.equal(swingAssist(high, 0, 1, chest(high)), null);
  assert.equal(fire(water, 0, chest(water), { ...a, assist: false, easy: true }), null, "an air point is not a structure");
  console.log("PASS the far lesson swings within 16 body-heights (" + P.ropes[0].len.toFixed(2) + " m) and empty air does not");
}
