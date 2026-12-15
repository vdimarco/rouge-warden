// Serve public/ as for city-flight.e2e.mjs. Sample the actual posed joints,
// independent of easing in the chase camera or randomness in the route.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  channel: "chromium",
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl"],
});
try {
  for (const width of [390, 844]) {
    const height = width === 390 ? 844 : 390;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0, 350)); });
    await page.goto(new URL("?nosw", process.env.SKYLINE_BASE || "http://localhost:8765/vr/").href);
    await page.waitForFunction(() => window.G?.viewDone && G.hero.model === "glb");
    await page.locator("#playFlat").tap();
    await page.waitForFunction(() => G.state === "play");
    const result = await page.evaluate(async () => {
      G.renderer.setAnimationLoop(null);
      G.test.hold(true);
      G.test.step(1/60, 2);
      const { SUN_DIR } = await import("./js/config.js");
      const { createFlightMoves } = await import("./js/skyline-moves.js");
      const H = G.hero, p = G.P;
      const actor = {
        city: G.city, chest: p.chest, onGround: true, ground: p.ground, pos: { ...p.pos },
        vel: { x: 0, y: 0, z: 0 }, ropes: p.ropes.map(() => ({ state: "idle", anchor: {} })),
      };
      const tick = (frames = 1) => { for (let i = 0; i < frames; i++) H.update(1/60, actor); };
      const body = () => {
        const axis = H.head.clone().sub(H.feet[0].clone().lerp(H.feet[1], .5));
        return {
          pose: H.pose, pitch: Math.atan2(axis.y, Math.hypot(axis.x, axis.z)) * 180/Math.PI,
          span: H.hand(0).distanceTo(H.hand(1)), contact: H.info().contact,
        };
      };
      tick(60);
      G.test.render();
      const idle = body();
      const contact = G.scene.getObjectByName("hero:contact");
      const soles = ["leftSole", "rightSole"].map(name => contact.material.uniforms[name].value.z);
      actor.onGround = false;
      actor.ground = null;
      actor.vel.z = -24;
      actor.vel.y = 8;
      H.setYaw(0);
      tick();
      const launch = body();
      actor.pos.y = 280;
      actor.vel.y = -14;
      tick(60);
      const entry = body();
      for (let i = 1; i <= 120; i++) {
        actor.vel.y = -14 - 26 * i / 120;
        actor.pos.y += actor.vel.y / 60;
        tick();
      }
      const fast = body();
      actor.vel.y = -4;
      H.setGlide(true);
      tick(60);
      const glide = body();
      H.setGlide(false);
      // Load first one shoulder, then the other, without interrupting
      // forward travel. Compare each extended arm to its actual anchor.
      const grips = [];
      for (const side of [1, 0]) {
        const r = actor.ropes[side];
        r.anchor = H.head.clone().copy(actor.pos).add({ x: side ? 22 : -22, y: 35, z: -8 });
        r.state = "attached";
        tick(6);
        actor.ropes[1 - side].state = "idle";
        tick(26);
        const shoulder = H.root.getObjectByName(side ? "RightArm" : "LeftArm").getWorldPosition(H.head.clone());
        const arm = H.hand(side).clone().sub(shoulder).normalize();
        grips.push(arm.dot(r.anchor.clone().sub(shoulder).normalize()));
      }
      actor.ropes[0].state = "idle";
      const moves = createFlightMoves();
      moves.launch("twist", 1);
      for (let i = 0; i < 20; i++) moves.update(1/60, actor, true);
      const peak = actor.turn;
      moves.update(1/60, actor, false);
      const first = actor.turn;
      for (let i = 0; i < 26; i++) moves.update(1/60, actor, false);
      const end = actor.turn;
      // Probe above every roof, then beneath the east edge of a tower.
      // The world sun lies to the west.
      actor.pos.y = 700;
      tick(48);
      const day = H.info().sunlit;
      H.setSun(SUN_DIR, 1);
      tick(48);
      const blueHour = H.info().sunlit;
      H.setSun(SUN_DIR);
      const tower = G.city.colliders.find(c => c.type === "box" && c.maxY - c.minY > 40 && c.maxZ - c.minZ > 10);
      actor.pos = { x: tower.maxX + 1, y: tower.maxY - 8, z: (tower.minZ + tower.maxZ) / 2 };
      tick(48);
      const shade = H.info().sunlit;
      return { idle, soles, launch, entry, fast, glide, grips, peak, first, end, day, blueHour, shade };
    });
    console.log(width, result);
    const { idle, soles, launch, entry, fast, glide, grips, peak, first, end, day, blueHour, shade } = result;
    assert(idle.contact && soles.every(s => s > .5), "both planted shoes have contact");
    assert(Math.abs(launch.pitch - idle.pitch) < 8, "leaving the deck keeps the first frame close to the standing pose");
    assert(entry.pose === "dive" && fast.pose === "dive" && !fast.contact);
    assert(fast.pitch < -30 && fast.pitch > -70 && fast.pitch < entry.pitch - 10, "the accelerating dive pitches down");
    assert(fast.span < entry.span - .3, "the wrists draw in during the dive");
    assert(glide.pose === "glide" && glide.pitch > -10 && glide.span > fast.span + .5, "glide reopens the silhouette");
    assert(grips.every(dot => dot > .98), "each arm follows the new line after handoff");
    assert(peak > 1 && first > .9 * peak && first < peak && Math.abs(end) < .01, "interrupted trick returns smoothly");
    assert(day > .95 && blueHour < .4 && blueHour > .1 && shade < .05, "direct light follows the sky and blockers");
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
