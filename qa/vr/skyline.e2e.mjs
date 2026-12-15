// Run against the public directory served on :8765.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chromium",
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl"],
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  // Drive the real solver at a fixed timestep without adding a debug API to the game.
  await page.route("**/js/skyline.js", async (route) => {
    const response = await route.fetch();
    const body =
      (await response.text()).split("renderer.setAnimationLoop")[0] +
      `window.tick=(frames)=>{
 for(let i=0;i<frames;i++){step(1/120); if(i%2===1 && i+1<frames) hero.update(1/60,player,null,input);}
 render(1/60);
 return {angle:arc?.angle,perfect:gold(),boost,maneuver,x:pos.x,y:pos.y,vy:vel.y,attached:!!arc,launches,model:hero.model,pose:hero.pose,coil:player.coil};
 };`;
    await route.fulfill({ response, body });
  });
  // Keep the deterministic route above in control across reloads.
  await page.goto(new URL("skyline.html?nosw", process.env.SKYLINE_BASE || "http://localhost:8765/vr/").href);
  await page.waitForFunction(() => typeof window.tick === "function");
  const tick = (n) => page.evaluate((frames) => window.tick(frames), n);
  assert.equal((await tick(330)).attached, true);
  const rise = await tick(250);
  assert(!rise.attached && rise.vy > 0);
  await page.mouse.move(150, 420);
  await page.mouse.down();
  await page.mouse.move(240, 420);
  let state;
  for (let i = 0; i < 75; i++) {
    state = await tick(12);
    if (state.attached) break;
  }
  assert(state.attached && state.x > 5);
  await page.mouse.up();
  await page.mouse.move(245, 420);
  assert.equal((await tick(1)).attached, false);
  await page.locator("#pause").tap();
  assert(await page.locator("dialog").isVisible());
  await page.locator("#resume").tap();
  assert(!(await page.locator("dialog").isVisible()));
  await page.setViewportSize({ width: 844, height: 390 });
  await page.reload();
  await page.waitForFunction(() => typeof window.tick === "function");
  await page.waitForFunction(() => window.tick(0).model === "glb");
  const first = await tick(640);
  assert(first.launches === 1 && first.coil > 0.35);
  const second = await tick(752);
  assert(second.launches === 2 && second.pose === "flip");
  const recovered = await tick(200);
  assert(recovered.pose !== "flip" && recovered.y > 42);
  await page.keyboard.down("Space");
  let swing;
  for (let i = 0; i < 80; i++) {
    swing = await tick(12);
    if (swing.attached) break;
  }
  assert(swing.attached);
  await page.keyboard.up("Space");
  assert(!(await tick(1)).attached);

  // Use touch events for a real swipe, then earn a second launch from
  // the keyboard. Both paths share a high score with auto-catch excluded.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.waitForFunction(() => window.tick?.(0).model === "glb");
  const client = await page.context().newCDPSession(page);
  const touch = (type, points) => client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  const waitGold = async () => {
    for (let i = 0; i < 80; i++) {
      const current = await tick(16);
      if (current.perfect) {
        assert(await page.locator("#cue.ready").isVisible());
        return current;
      }
    }
    assert.fail("Missed timing window");
  };
  await touch("touchStart", [{ x: 180, y: 625 }]);
  const before = await waitGold();
  await touch("touchMove", [{ x: 180, y: 525 }]);
  await touch("touchEnd", []);
  const after = await tick(2);
  assert(after.boost > 0.95 && after.vy > before.vy && !after.attached && after.pose === "flip");
  await page.keyboard.down("Space");
  await waitGold();
  await page.keyboard.down("ArrowLeft");
  await page.keyboard.up("Space");
  await page.keyboard.up("ArrowLeft");
  assert.equal((await tick(8)).maneuver, "twist");
  await page.locator("#pause").tap();
  assert.match(await page.locator("#stats").innerText(), /streak 2.*best 2/i);
  await page.locator("#hints").tap();
  await page.locator("#sound").tap();
  await page.reload();
  await page.waitForFunction(() => typeof window.tick === "function");
  assert(await page.locator("#prompts").isHidden());
  await page.locator("#pause").tap();
  assert.equal(await page.locator("#sound").getAttribute("aria-pressed"), "false");
  assert.match(await page.locator("#stats").innerText(), /streak 0.*best 2/i);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: Skyline automatic catch, climb, steering, manual release, pause and successive aerial poses",
  );
} finally {
  await browser.close();
}
