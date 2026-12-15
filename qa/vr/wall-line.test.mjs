// Real phone swing contacts against a seeded tower. Run with node qa/vr/wall-line.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { generate } from "../../public/vr/js/city.js";
import { CLIMB, COMFORT, MOVES, PHONE, SWING } from "../../public/vr/js/config.js";
import { createPlayer, fire, step, teleport } from "../../public/vr/js/physics.js";

const city = generate(), tower = city.colliders[952], dt = SWING.fixedDt;

function approach({ inward = 24, along = 0, anchorY = 70, flying = false, pressed = true } = {}) {
  const p = createPlayer(city, { ...SWING, ...PHONE.physics, climb: CLIMB, moves: MOVES });
  p.speedCap = COMFORT.presets.phone.speedCap;
  p.fallCap = COMFORT.presets.phone.fallCap;
  const gap = inward === 2 ? 0.65 : 2;
  teleport(p, tower.minX - gap, 35, 148);
  const hand = { holding: true, pressed }, input = { hands: [hand, {}] };
  const from = { ...p.pos, y: p.pos.y + p.chest };
  const face = city.raycast(from.x, from.y, from.z, gap, anchorY - from.y, 0, 45);
  assert.equal(face?.collider.id, tower.id);
  assert.equal(face.nx, -1);
  const line = fire(p, 0, from, { ...face, tag: tower.tag, id: tower.id });
  assert.equal(line.state, "flying");
  if (!flying) {
    // Let the cast land before moving, using the same rope state machine as play.
    p.frozen = true;
    for (let i = 0; i <= SWING.flyMax / dt && line.state === "flying"; i++) step(p, dt, input);
    p.frozen = false;
    assert.equal(line.state, "attached");
  }
  p.events.length = 0;
  Object.assign(p.vel, { x: inward, y: 0, z: along });

  let hit, impacts = 0;
  for (let i = 0; i < 1 / dt; i++) {
    const { x, y, z } = p.pos, before = line.state;
    step(p, dt, input);
    assert.notEqual(line.state, "idle", `lost the held line on step ${i}`);
    assert.equal(line.target.id, tower.id);
    assert.deepEqual(line.anchor, { x: face.x, y: face.y, z: face.z });
    assert.ok(!p.wall && !p.wallRun, "contact grabbed the wall during a swing");
    assert.ok(p.pos.x + p.cfg.chestRadius <= tower.minX + 1e-6, "body entered the wall");
    const moved = Math.hypot(p.pos.x - x, p.pos.y - y, p.pos.z - z);
    assert.ok(moved <= p.stepSpeed * dt + 1e-6, `position jumped on step ${i}`);
    if (p.touch.on) {
      if (p.touch.into > 4) impacts++;
      const speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
      assert.ok(speed <= p.stepSpeed + 1e-6, `contact gained speed: ${p.stepSpeed} to ${speed}`);
      hit ??= { i, before, after: line.state, y: p.pos.y, vy: p.vel.y, vz: p.vel.z };
    }
    if (hit && (i - hit.i) * dt >= 0.25) break;
  }
  assert.ok(hit, "missed the tower");
  assert.ok(impacts <= 1, "repeated hard impacts against the same face");
  assert.equal(line.state, "attached");
  return { hit, p };
}

for (const pressed of [true, false]) {
  test(`a high ${pressed ? "held" : "tap-latched"} line redirects a direct hit upward, then eases off`, () => {
    const { hit, p } = approach({ pressed });
    assert.ok(hit.vy > CLIMB.speed, `only ${hit.vy} m/s upward on impact`);
    assert.ok(p.pos.y - hit.y > 1, "upward motion ended immediately");
    assert.ok(p.vel.y < hit.vy, "wall kept accelerating the rider");
  });
}

test("a line anchored below the rider cannot launch them up the wall", () => {
  const { hit } = approach({ anchorY: 20 });
  assert.ok(hit.vy <= 0, `low anchor launched rider upward at ${hit.vy} m/s`);
});

for (const inward of [2, 10]) {
  test(`a held line preserves a 20 m/s pass with ${inward} m/s into the wall`, () => {
    const { hit, p } = approach({ inward, along: 20 });
    assert.ok(hit.vz >= 18, `only ${hit.vz} m/s along the wall`);
    assert.ok(Math.abs(hit.vy) < CLIMB.speed, "glance turned into a vertical launch");
    assert.ok(p.vel.z > 16, "stalled after brushing the wall");
  });
}

test("a held cast still in flight at impact lands once on the original face", () => {
  const { hit, p } = approach({ flying: true });
  assert.equal(hit.before, "flying");
  assert.equal(hit.after, "flying");
  assert.equal(p.events.filter(e => e.type === "attach").length, 1);
});
