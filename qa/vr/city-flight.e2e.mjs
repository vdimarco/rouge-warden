// Exercise the actual touch pad in the opening mission, with the renderer
// paused so that the timing test is independent of machine and display speed.
// VR_GPU=1 node qa/vr/city-flight.e2e.mjs
import { launch, serve, close } from "./lib.mjs";
import assert from "node:assert/strict";

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  await page.addInitScript(() => {
    window.motionPrompted = false;
    for (const C of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) {
      if (C) C.requestPermission = async () => { window.motionPrompted = true; return "granted"; };
    }
  });
  await page.goto(new URL("?nosw", process.env.SKYLINE_BASE || await serve()).href);
  await page.waitForFunction(() => window.G?.viewDone && G.hero.model === "glb");
  await page.locator("#playFlat").tap();
  await page.waitForFunction(() => G.state === "play");
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const advance = (frames) => page.evaluate(n => G.test.step(1/60, n), frames);
  await page.evaluate(() => { G.renderer.setAnimationLoop(null); G.test.hold(true); G.test.step(1/60, 2); });
  assert.equal(await page.evaluate(() => window.motionPrompted), false, "tilt is opt-in");
  const deck = await page.evaluate(() => ({
    grounded: G.P.onGround, altitude: G.P.pos.y, pitch: G.flatcam.pitch, third: !G.flatcam.firstPerson,
  }));
  assert(deck.grounded && deck.altitude > 150 && deck.pitch < -.55 && deck.third, "start over the city on a solid lookout");
  const box = await page.locator(".phone-swing").boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await touch("touchStart", { x, y });
  await advance(5);
  assert.match(await page.locator("#launchCue span").innerText(), /crane/i, "the meter identifies the opening hoist");
  const windowFrames = await page.evaluate(() => {
    for (let i = 0; i < 165; i++) {
      G.test.step(1/60, 1);
      if (document.querySelector("#phoneControls.gold") && !document.querySelector("#launchCue").hidden) return i;
    }
    return -1;
  });
  assert(windowFrames > 10, "rise into a real release window from the starting roof");
  await advance(7);
  assert(await page.locator("#launchCue").isVisible(), "the timing cue lasts long enough to act");
  await touch("touchMove", { x, y: y - 65 });
  await touch("touchEnd");
  await advance(3);
  const launch = await page.evaluate(() => ({
    pose: G.hero.pose, up: G.P.vel.y, attached: G.P.ropes.some(r => r.state !== "idle"),
    perfect: G.test.events().some(e => e.type === "boost" && e.perfect),
    mission: G.test.action().jobs.active?.type,
  }));
  assert.equal(launch.pose, "flip");
  assert(launch.perfect && !launch.attached && launch.up > 7, "perfect lift adds momentum");
  assert.equal(launch.mission, "sludge");
  assert.match(await page.locator("#launchPraise").innerText(), /perfect.*flip/i);
  await advance(54);
  await touch("touchStart", { x, y });
  await advance(3);
  const heading = () => page.evaluate(() => Math.atan2(G.P.vel.x, -G.P.vel.z));
  const start = await heading();
  await touch("touchMove", { x: x + 46, y });
  await advance(15);
  const turn = (await heading()) - start;
  assert(Math.atan2(Math.sin(turn), Math.cos(turn)) > .07, "drag turns right at speed");
  await touch("touchEnd");
  await advance(12);
  assert(await page.evaluate(() => G.P.turn > .1 && G.P.coil > .1), "release rolls into the right corkscrew");
  await advance(60);
  assert(await page.evaluate(() => !G.P.turn && !G.P.coil && !G.P.bank), "reset after the trick");
  // Near the lower rim of the pad in landscape there is little travel before the screen edge.
  await page.setViewportSize({ width: 568, height: 320 });
  await advance(4);
  const compact = await page.locator(".phone-swing").boundingBox();
  const thumb = { x: compact.x + compact.width / 2, y: compact.y + compact.height * .9 };
  await touch("touchStart", thumb);
  await advance(24);
  const catchBeforeDive = await page.evaluate(() => {
    const r = G.P.ropes.find(r => r.state === "attached");
    if (!r) return false;
    const a = r.anchor, c = G.city.colliders[r.target.id];
    return c?.type === "box" && a.y < G.P.pos.y && Math.abs(a.y - c.maxY) < .01 &&
      a.x >= c.minX && a.x <= c.maxX && a.z >= c.minZ && a.z <= c.maxZ;
  });
  assert(catchBeforeDive, "a high corkscrew can catch a real lower roof before diving");
  await touch("touchMove", { x: thumb.x + 3, y: thumb.y + 34 });
  await touch("touchEnd");
  await advance(18);
  const dive = await page.evaluate(() => ({
    pose: G.hero.pose, speed: G.P.vel.y, released: G.P.ropes.every(r => r.state === "idle"),
    repeated: G.input.phoneDive.some(Boolean),
  }));
  assert.equal(dive.pose, "dive");
  assert(dive.released && dive.speed < -15 && !dive.repeated, "a short downward swipe releases once into a dive");
  assert.deepEqual(errors, []);
  console.log("PASS: mission, hold, release cue, launch boost, flip, steering, corkscrew, recovery and dive");
} finally {
  await close();
}
