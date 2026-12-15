// Run with NODE_PATH=qa/browser/node_modules node qa/vr/intercept-missions.e2e.mjs
import { createRequire } from "node:module";
import { serve, close, checker } from "./lib.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const { check, done } = checker("intercept-missions");
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl"] });
try {
  const url = await serve();
  for (const [width, height] of [[320, 568], [568, 320]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(120000);
    await page.addInitScript(() => {
      for (const event of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) {
        if (event) event.requestPermission = () => Promise.resolve("denied");
      }
    });
    const cdp = await page.context().newCDPSession(page);
    async function swing() {
      const b = await page.locator(".phone-swing").boundingBox();
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
      await page.evaluate(() => G.test.step(1 / 60, 10));
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    const chapters = ["sludge", "thief", "catch", "brawl", "pizza", null];
    for (const [index, type] of chapters.entries()) {
      if (index) await page.evaluate((route) => {
        G.save.jobs = { sludge: true, route, done: {} };
        G.save.seen.phoneCoach = true;
        G.saveNow();
      }, index - 1);
      await page.goto(url + "?nosw");
      await page.waitForFunction(() => window.G?.viewDone && G.hero.model !== "loading");
      await page.locator("#playFlat").tap();
      await page.waitForFunction(() => G.state === "play");
      const initial = await page.evaluate(() => {
        G.renderer.setAnimationLoop(null); G.test.hold(true); G.test.step(1 / 60, 180);
        const a = G.jobs.active, pill = document.querySelector(".fs-mission");
        const box = pill.getBoundingClientRect(), text = pill.innerText;
        return { chapter: a?.type || null, timer: a?.timer, budget: a?.budget, t: a?.t, text,
          visible: G.game.progress.trainHush && box.width > 0 && box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight,
          badge: document.querySelector("#actGoal").innerText };
      });
      if (type) {
        check(initial.chapter === type && initial.t === 0 && initial.timer === initial.budget, width + " " + type + " waits for input", initial);
        check(initial.visible && (index ? /move to start/i : /m to drain/i).test(initial.text), width + " " + type + " card is readable", initial);
        if (!index) {
          const range = await page.evaluate(() => {
            const g = G.jobs.active.data.runner;
            G.test.teleport(g.x + 6, g.y + 197, g.z); G.test.step(1 / 60, 2);
            const badge = () => document.querySelector("#actGoal").innerText;
            const above = badge();
            // Across the street corner a building blocks an otherwise reachable shot.
            G.test.teleport(g.x + 60, g.y, g.z - 50);
            G.rigYaw = Math.atan2(60, -50); G.flatcam.reset(G.rigYaw, -.12);
            G.test.step(1 / 60, 8);
            const blocked = badge();
            G.test.teleport(g.x + 26, g.y, g.z);
            G.rigYaw = Math.PI / 2; G.flatcam.reset(G.rigYaw, -.15);
            G.test.step(1 / 60, 8);
            const street = badge();
            G.test.teleport(g.x + 26, g.y + 48, g.z); G.test.step(1 / 60, 3);
            return { above, street, blocked };
          });
          check(/REPOSITION/.test(range.blocked) && !/SWING/.test(range.blocked), width + " line of sight blocks the catch", range);
          check(/197 m/.test(range.above) && /DIVE/.test(range.above) && !/SWING/.test(range.above) && /SWING/.test(range.street), width + " overhead and clear street guidance", range);
        }
        await swing();
        if (!index) {
          const lock = await page.evaluate(() => {
            for (let i = 0; i < 45; i++) {
              const a = G.test.action();
              if (a.zip?.intercept) return document.querySelector("#actGoal").innerText;
              G.test.step(1 / 60, 1);
            }
            return "no intercept";
          });
          check(/LOCKED/.test(lock) && !/SWING/.test(lock), width + " the aerial catch replaces the swing prompt", lock);
        }
        check(await page.evaluate(() => !G.jobs.active || G.jobs.active.t > 0), width + " " + type + " swing starts play");
      }
      if (!index || !type) {
        const trial = await page.evaluate(() => {
          const s = G.city.trials[1].start;
          G.test.teleport(s.x, s.y, s.z);
          G.test.step(1 / 60, 180);
          return { active: !!G.game.progress.trial, mission: G.jobs.active?.type, offers: G.jobs.offersOn, labels: G.game.meshes.labels.visible, markers: G.actionView.info().markers };
        });
        check(type ? !trial.active && !trial.labels && trial.mission === "sludge" : trial.active && trial.labels && !trial.mission && !trial.offers && trial.markers === 0, width + " trial pad honours mission state " + type, trial);
      }
      if (!type) {
        const switchMode = await page.evaluate(() => {
          G.test.gauntlet(); G.test.step(1 / 60, 60);
          return { mission: G.jobs.active?.type, trial: !!G.game.progress.trial };
        });
        check(switchMode.mission === "gauntlet" && !switchMode.trial, width + " entering the Gauntlet ends the trial", switchMode);
      }
    }
    check(!errors.length, width + " no page errors", errors);
    await page.close();
  }
} finally {
  await browser.close();
  await close();
}
done();
