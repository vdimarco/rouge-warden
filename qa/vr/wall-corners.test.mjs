// Run with node qa/vr/wall-corners.test.mjs. Drive all four sides without resetting the camera input.
import assert from "node:assert/strict";
import test from "node:test";
import { generate } from "../../public/vr/js/city.js";
import { CLIMB, MOVES, SWING } from "../../public/vr/js/config.js";
import { createPlayer, fire, step, teleport } from "../../public/vr/js/physics.js";

const city = generate(), tower = city.colliders[948], dt = SWING.fixedDt;
const drive = (sign, amount = 1) => ({
  move:{x:0,z:amount}, climb:{up:0,x:0,z:amount,strafe:-sign*amount}
});
const speed = p => Math.hypot(p.vel.x, p.vel.z);

function approach(sign, along = 18, into = 7, world = city) {
  const p = createPlayer(world, {...SWING, climb:CLIMB, moves:MOVES});
  const x = sign > 0 ? tower.maxX : tower.minX;
  teleport(p, x + sign * 2, 44, tower.maxZ - (along ? 14 : 36));
  Object.assign(p.vel, {x:-sign * into,z:along});
  for (let i = 0; !p.wall && i < 120; i++) step(p, dt, along ? drive(sign) : {});
  assert.equal(p.wall?.collider?.id, tower.id);
  return p;
}

for (const sign of [1, -1]) test(`continuous full circuit from the ${sign > 0 ? "east" : "west"} side`, () => {
  const p = approach(sign), input = drive(sign), entry = speed(p);
  let turns = 0;
  for (let i = 0; i < 15/dt && turns < 4; i++) {
    const {x,z} = p.pos;
    step(p, dt, input);
    assert.ok(p.wallRun?.lateral && p.wall.collider === tower);
    assert.ok(!city.collideSphere(p.pos.x, p.pos.y + p.chest, p.pos.z, SWING.chestRadius - .001));
    const distance = Math.hypot(p.pos.x-x, p.pos.z-z);
    assert.ok(distance > .94*entry*dt && distance < 1.06*entry*dt, "stall or teleport at the turn");
    assert.ok(Math.abs(speed(p)-entry) < .01, "speed lost around a corner");
    turns = p.events.filter(e => e.type === "wallcorner").length;
  }
  assert.equal(turns, 4);
  assert.equal(p.wall.nx, sign);
  assert.ok(p.vel.z > .99*entry);
});

test("light input climbs, full input runs and letting go coasts to a grip", () => {
  const p = approach(1, 0, 5);
  for (let i = 0; i < 120; i++) step(p, dt, drive(1,.75));
  assert.ok(p.wall && !p.wallRun && speed(p) <= CLIMB.speed);
  for (let i = 0; i < 144; i++) step(p, dt, drive(1));
  assert.ok(p.wallRun.lateral && speed(p) >= CLIMB.traverse.cruise);
  for (let i = 0; i < 24; i++) step(p, dt, {});
  assert.ok(speed(p) >= CLIMB.traverse.cruise);
  for (let i = 0; i < 120; i++) step(p, dt, {});
  assert.ok(p.wall && !p.wallRun && speed(p) < .01);
});

test("a rising runner can turn onto a sideways stride without a stop", () => {
  const p = approach(1, 0, 25);
  assert.equal(p.wallRun.dir, 1);
  for (let i = 0; i < 70; i++) step(p, dt, drive(1));
  assert.ok(p.wallRun.lateral && p.vel.y > 1 && p.vel.z > CLIMB.speed);
});

test("missing the shot mid-turn keeps the run, jumping carries the travel speed", () => {
  for (const t of [.16, .5, .9]) {
    const p = approach(1);
    for (let i = 0; i < 200 && !(p.wallRun.corner?.t >= t); i++) step(p, dt, drive(1));
    const run = p.wallRun, v = speed(p);
    assert.ok(run.corner);
    assert.equal(fire(p, 0, p.pos, {sky:true}), null);
    assert.equal(p.wallRun, run);
    step(p, dt, {jump:true});
    assert.ok(!p.wall && !p.wallRun && p.vel.y > 0 && speed(p) >= v*.95);
  }
});

test("a missing next face ends the run at the edge", () => {
  const world = Object.create(city);
  world.raycast = (x,y,z,dx,dy,dz,...args) =>
    dz === -1 && z > tower.maxZ ? null : city.raycast(x,y,z,dx,dy,dz,...args);
  const p = approach(1,18,7,world);
  for (let i = 0; i < 120 && p.wall; i++) step(p,dt,drive(1));
  assert.ok(!p.wall && p.vel.z > 16 && !p.events.some(e => e.type === "wallcorner"));
  assert.ok(p.events.some(e => e.type === "unclimb" && e.why === "edge"));
});
