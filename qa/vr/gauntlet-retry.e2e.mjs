// A live, uninterrupted touch session. No teleporting, clock control, stat
// changes or combat hooks. Timings are diagnostics on the host browser.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { close, launch, serve, SHOTS } from "./lib.mjs";

const out = SHOTS || "/tmp/swing-qa";
await mkdir(out, { recursive:true });
const report = { ok:false, attempts:[], errors:[] };
let page;
try {
  const browser = await launch();
  report.browser = browser.version();
  page = await browser.newPage({
    viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true,
  });
  page.on("pageerror", e => report.errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") report.errors.push(m.text()); });
  await page.goto(new URL("?nosw&gauntlet&debug", await serve()).href);
  await page.waitForFunction(() => window.G?.viewDone && G.hero.model === "glb");
  await page.locator("#playFlat").tap();
  await page.waitForFunction(() => G.state === "play" || G.state === "cutscene");
  assert.equal(await page.evaluate(() => G.state), "play", "Gauntlet launches directly");
  report.device = await page.evaluate(() => {
    const gl = G.renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
    return {viewport:[innerWidth, innerHeight, devicePixelRatio], version:G.version,
      gpu:ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)};
  });
  const retry = page.locator("#actBanner button");
  for (let n = 1; n <= 2; n++) {
    const row = { n, ok:false };
    report.attempts.push(row);
    await page.waitForFunction(() => G.jobs.active?.type === "gauntlet" && G.jobs.active.data.round === 1);
    row.start = await page.evaluate(() => {
      G.test.resetPerformance();
      const a = G.test.arena(), h = G.P.pos, c = G.combat;
      return { fade:G.ui.info().fade.value, distance:Math.hypot(h.x-a.x,h.y-a.y,h.z-a.z), hp:c.hp, onRoof:G.P.onGround,
        foes:c.group("job").filter(c.alive).length, hits:c.stats.punches+c.stats.kicks, losses:c.stats.knockouts };
    });
    assert(row.start.fade === 0 && row.start.onRoof && row.start.distance < 1 && row.start.foes === 3 && row.start.hp === 5,
      "round one must put the hero and three opponents on the roof");
    assert.equal(row.start.losses, n-1, "a retry must start exactly one new attempt");
    assert(await retry.isHidden(), "consume the previous retry");
    await page.waitForFunction(() => !!G.combat.inReach(G.P.pos));
    await page.locator(".phone-swing").tap();
    await page.waitForFunction(hits => G.combat.stats.punches + G.combat.stats.kicks > hits, row.start.hits);
    // Stop attacking and take the loss naturally. Retry even before the
    // move to safety has finished. Waiting for click stability hides the race.
    await page.waitForFunction(() => !document.querySelector("#actBanner button").hidden);
    row.end = await page.evaluate(() => {
      const r = document.querySelector("#actBanner button").getBoundingClientRect();
      return {job:G.jobs.active?.type || null, losses:G.combat.stats.knockouts, best:G.save.best.gauntlet || 0,
        bonus:G.save.bonus, x:r.x+r.width/2, y:r.y+r.height/2, timing:G.test.performance()};
    });
    if (n === 1) await page.touchscreen.tap(row.end.x, row.end.y);
    assert.equal(row.end.job, null);
    assert.equal(row.end.losses, n);
    assert.equal(row.end.bonus, 0, "no reward for zero completed rounds");
    assert.equal(row.end.best, 0);
    assert(row.end.timing.frames > 0 && row.end.timing.inputs > 0, "require live frames and touch submissions");
    row.ok = true;
    console.log("PASS touch attempt", n, "roof distance", row.start.distance, "timing", row.end.timing);
  }
  await page.waitForTimeout(850);
  await page.screenshot({path:join(out,"retry-phone.png")});
  await page.setViewportSize({width:568,height:320});
  await page.waitForFunction(() => innerWidth === 568 && innerHeight === 320);
  report.landscape = await retry.evaluate(button => {
    const r = button.getBoundingClientRect(), banner = button.parentElement.getBoundingClientRect();
    const obstructions = Array.from(document.querySelectorAll(".fs-top,.fs-toast,.fs-sub,.phone-hint,.phone-coach,.phone-target"))
      .filter(el => {
        const s = getComputedStyle(el), b = el.getBoundingClientRect();
        return s.visibility === "visible" && +s.opacity > 0 && b.width && b.height &&
          b.left < banner.right && b.right > banner.left && b.top < banner.bottom && b.bottom > banner.top;
      }).map(el => el.className);
    return {obstructions, fits:banner.top >= 0 && banner.bottom <= innerHeight &&
      banner.left >= 0 && banner.right <= innerWidth, target:r.width >= 44 && r.height >= 44 &&
      document.elementFromPoint(r.x+r.width/2, r.y+r.height/2) === button};
  });
  assert.deepEqual(report.landscape, {obstructions:[], fits:true, target:true});
  await page.screenshot({path:join(out,"retry-landscape.png")});
  await retry.waitFor({state:"hidden"});
  assert.equal(await page.evaluate(() => G.jobs.active?.type || null), null, "ignored retry returns to free play");
  assert.deepEqual(report.errors, []);
  report.ok = true;
} catch (e) {
  report.failure = e.message;
  await page?.screenshot({path:join(out,"retry-failure.png"),timeout:4000}).catch(()=>{});
  throw e;
} finally {
  await close();
  await writeFile(join(out,"retry-report.json"),JSON.stringify(report,null,2));
}
