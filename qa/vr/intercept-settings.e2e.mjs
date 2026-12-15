// Run with node qa/vr/intercept-settings.e2e.mjs. VR_URL can point at a preview.
import assert from "node:assert/strict";
import { close, launch, serve, watchdog } from "./lib.mjs";

watchdog(240000, "intercept settings");
try {
  const base = await serve(), browser = await launch();
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const city = async () => {
    await page.goto(base + "?nosw&skipintro&nocut");
    await page.waitForFunction(() => window.G?.viewDone && G.ready);
  };
  const ride = async () => {
    await page.goto(base + "skyline.html?nosw");
    await page.waitForFunction(() => !!document.querySelector("#pause").onclick);
    await tap("#pause");
    assert(await page.locator("dialog").isVisible());
  };
  const tap = selector => page.locator(selector).tap();
  const pressed = selector => page.locator(selector).getAttribute("aria-pressed");
  const motion = () => page.evaluate(() => [G.settings.motionPreference, G.settings.verse]);

  // A build 1.36 profile had an implicit full-motion default, no preference field.
  await page.addInitScript(() => {
    if (!localStorage.getItem("plungerd.vr.v1")) {
      localStorage.setItem("plungerd.vr.v1", JSON.stringify({ v: 1, settings: { verse: "full", cue: false } }));
    }
  });
  await city();
  assert.deepEqual(await motion(), ["system", "calm"]);
  await tap("#howBtn");
  assert(await page.evaluate(() => {
    const dialog = document.querySelector("#how"), first = dialog.querySelector('[data-for="touch"] li');
    return document.activeElement.id === "howTitle" && !dialog.scrollTop &&
      first.getBoundingClientRect().bottom < dialog.getBoundingClientRect().bottom && !/gold/i.test(first.innerText);
  }));
  await page.keyboard.press("Tab");
  assert(await page.locator("#how [data-close]").evaluate(el => document.activeElement === el));
  await page.keyboard.press("Enter");
  await tap("#comfortBtn");
  assert(await page.locator("#comfort .presets").isHidden());
  assert(!(await page.locator("#releaseCue").isChecked()));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForFunction(() => G.settings.verse === "full");
  await page.selectOption("#comicMotion", "off");
  await tap("#comfort [data-close]");
  await tap("#soundBtn");
  assert.equal(await pressed("#soundBtn"), "false");
  await tap("#playFlat");
  await page.waitForFunction(() => G.state === "play");
  await page.evaluate(() => {
    G.renderer.setAnimationLoop(null);
    G.test.hold(true);
    const start = G.city.start;
    G.test.teleport(start.x, start.y, start.z);
    G.test.step(1 / 60, 4);
    const pos = G.P.pos;
    G.combat.spawn(pos.x + 1, pos.y, pos.z, "test");
    G.combat.focus = 1;
    G.test.step(1 / 60, 2);
  });
  assert.equal(await pressed('[data-action="motion"]'), "false");
  await tap(".phone-finish");
  assert.deepEqual(await page.evaluate(() => {
    G.test.step(1 / 60, 8);
    return [G.combat.focus, G.test.events().filter(e => e.type === "finisher").length];
  }), [0, 1]);
  assert(await page.locator(".phone-finish").isHidden());
  assert.doesNotMatch(await page.evaluate(() => G.ui.sayLine("tutorial", 1, "touch")), /gold/i);

  // The pause menu starts linked. Explicitly unlink, change the ride's
  // sound and make sure the city stays muted while the shared cue changes.
  await ride();
  assert.equal(await pressed("#sound"), "false");
  assert.equal(await pressed("#hints"), "false");
  await tap("#syncSound");
  await tap("#sound");
  await tap("#hints");
  await tap("#resume");
  assert(!(await page.locator("dialog").isVisible()));
  await city();
  assert.deepEqual(await motion(), ["off", "off"]);
  assert.equal(await pressed("#soundBtn"), "false");
  assert(await page.evaluate(() => G.settings.cue));
  await ride();
  assert.equal(await pressed("#sound"), "true");
  await tap("#syncSound");
  assert.equal(await pressed("#sound"), "false");
  await tap("#sound");
  await city();
  assert.equal(await pressed("#soundBtn"), "true");
  assert.deepEqual(errors, []);
  console.log("PASS: phone help, system motion, quiet cues, one-touch finish, shared timing, and linked or independent sound");
} finally {
  await close();
}
