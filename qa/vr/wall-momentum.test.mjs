// Run with node qa/vr/wall-momentum.test.mjs. All contacts use the seeded city.
import assert from "node:assert/strict";
import test from "node:test";
import { generate } from "../../public/vr/js/city.js";
import { CLIMB, MOVES, SWING } from "../../public/vr/js/config.js";
import { createPlayer, step, teleport } from "../../public/vr/js/physics.js";

const city = generate(), dt = SWING.fixedDt, tower = city.colliders[48];

function fly(x, y, z, vx, vy, vz) {
  const p = createPlayer(city, { ...SWING, climb: CLIMB, moves: MOVES });
  teleport(p, x, y, z);
  Object.assign(p.vel, { x: vx, y: vy, z: vz });
  p.events.length = 0;
  return p;
}

function contact(p, input = {}) {
  for (let i = 0; i < 1 / dt; i++) {
    step(p, dt, input);
    if (p.touch.on) return;
  }
  assert.fail("missed the wall");
}

test("a tangent chest keeps falling after a glancing hit", () => {
  const b = city.colliders[948], radius = SWING.chestRadius;
  assert.ok(!city.collideSphere(b.maxX + radius, 45, 138, radius), "exact tangency registered as penetration");
  const p = fly(b.maxX + 4, 44, 138, -12, 0, 22);
  contact(p);
  assert.ok(p.vel.z > 19.8 && p.vel.y < 0, "glance lost sideways or downward speed");
  const { y } = p.pos;
  for (let i = 0; i < 48; i++) {
    const vy = p.vel.y;
    step(p, dt, {});
    assert.ok(!p.wall && !p.onGround && p.vel.y < vy, "gravity stalled beside the wall");
  }
  assert.ok(y - p.pos.y > 1.5 && p.vel.z > 18, "glance failed to continue in free flight");
});

test("a diagonal run carries sideways motion through a jump", () => {
  const p = fly(tower.maxX + 0.6, 34, tower.minZ + 8, -21, 1, 13);
  contact(p);
  assert.equal(p.wallRun?.dir, 1);
  assert.ok(p.vel.y > CLIMB.speed && p.vel.z > 11, "stopped or turned straight up at contact");
  const { y, z } = p.pos;
  for (let i = 0; i < 12; i++) step(p, dt, {});
  assert.ok(p.pos.y - y > 1 && p.pos.z - z > 1, "run lost diagonal motion");
  const along = p.vel.z;
  step(p, dt, { jump: true });
  assert.ok(!p.wall && !p.wallRun && p.vel.x > 0 && p.vel.y > CLIMB.jump.up);
  assert.ok(along > 9 && p.vel.z >= 0.9 * along, "jump discarded the run's sideways momentum");
});

test("steering into a wall during a fall brakes to a grip without bouncing up", () => {
  const p = fly(tower.maxX + 0.6, 34, tower.minZ + 8, -3, -14, 0);
  contact(p, { move: { x: -1, z: 0 } });
  assert.equal(p.wallRun?.dir, -1);
  assert.ok(p.vel.y > -14 && p.vel.y < -CLIMB.speed, "contact should slow the fall progressively");
  const { y } = p.pos;
  for (let i = 0; i < 60; i++) {
    const vy = p.vel.y;
    step(p, dt, {});
    assert.ok(p.wall && p.vel.y >= vy - 1e-6 && p.vel.y <= 0, "slide reversed or accelerated");
  }
  assert.ok(!p.wallRun && Math.abs(p.vel.y) < 1e-6, "failed to settle into a grip");
  assert.ok(y - p.pos.y > 1 && y - p.pos.y < 4, "unexpected braking distance");
});

test("a diagonal run clears an open side edge with upward and sideways speed", () => {
  const p = fly(tower.maxX + 0.6, 34, tower.maxZ - 3, -21, 1, 13);
  contact(p);
  assert.equal(p.wallRun?.dir, 1);
  for (let i = 0; i < 60 && p.wall; i++) step(p, dt, {});
  assert.ok(p.events.some(e => e.type === "unclimb" && e.why === "edge"));
  assert.ok(!p.wall && !p.wallRun && p.pos.z > tower.maxZ);
  assert.ok(p.vel.y > CLIMB.speed && p.vel.z > CLIMB.speed, "edge stopped the runner");
  for (let i = 0; i < 12; i++) step(p, dt, {});
  assert.ok(!p.wall && p.pos.z > tower.maxZ + 0.6, "caught again on the corner");
});

test("a rounded corner changes the contact normal without a speed spike or clipping", () => {
  const b = city.colliders[1];
  const p = fly(b.maxX + 1.35, 10, b.maxZ - 3, -5, 0, 13);
  let turning = false;
  for (let i = 0; i < 84; i++) {
    const { x, y, z } = p.pos;
    step(p, dt, {});
    const moved = Math.hypot(p.pos.x - x, p.pos.y - y, p.pos.z - z);
    assert.ok(moved <= p.speedCap * dt + 1e-6 && p.stepSpeed <= p.speedCap, `speed spike on step ${i}`);
    assert.ok(!city.collideSphere(p.pos.x, p.pos.y + p.chest, p.pos.z, p.cfg.chestRadius - 0.001),
      `chest entered a building on step ${i}`);
    if (p.wall && p.wall.nx < -0.3 && p.wall.nz < -0.3) turning = true;
  }
  assert.ok(turning && p.wall?.nx < -0.99, "did not turn onto the adjoining face");
});
