// Single-thumb pursuit from the lookout, including the street fight in both
// orientations. Only the clock is driven by G.test. All controls are touches.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { SAVE_KEY } from "../../public/vr/js/config.js";
import { JOB } from "../../public/vr/js/jobs.js";
import { serve, close, SHOTS } from "./lib.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const cases = [ // width, simulation Hz, time between holds, reaction to gold (seconds), finish the mission
  [390,60,1,.12,true], [568,30,.48,.18,true], [320,60,.66,.1], [390,60,.8,.2],
  [844,30,.9,.28], [320,60,1.2,.16], [568,30,1.5,.2], [390,60,.25,.1],
  [568,60,1,.12], [390,60,2,.22], [390,60,.55,.09], [390,60,.98,.3],
].map(([width,hz,gap,reaction,finish = false]) => {
  const height = {568:320,320:568,390:844,844:390}[width];
  const id = `${width}x${height}-${hz}hz-gap${gap}-react${reaction}`;
  return { id, width, height, hz, gap, reaction, finish, flight: [], ok: false };
});

async function play(page) {
  await page.waitForFunction(() => window.G?.viewDone && G.hero.model === "glb");
  await page.locator("#playFlat").tap();
  await page.waitForFunction(() => G.state === "play");
  await page.evaluate(() => {
    G.renderer.setAnimationLoop(null);
    G.test.hold();
    G.test.step(1 / 60, 4);
  });
}

// Keep touch timestamps on the same clock as the physics, including the
// time actually spent holding a line, waiting to cast and tapping in combat.
async function controls(page, hz) {
  const cdp = await page.context().newCDPSession(page);
  const epoch = Date.now() / 1000;
  let frame = 0;
  const send = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints, timestamp: epoch + frame / hz });
  return {
    get frame() { return frame; },
    async down(selector) {
      const box = await page.locator(selector).boundingBox();
      assert(box && box.width && box.height, selector + " must be visible");
      await send("touchStart", [{ x:box.x + box.width/2, y:box.y + box.height/2 }]);
    },
    up() { return send("touchEnd", []); },
    elapsed(frames) { frame += frames; },
    async step(frames) {
      await page.evaluate(({hz,frames}) => { G.test.step(1/hz, frames); }, {hz,frames});
      frame += frames;
    },
  };
}

async function chase(page, pad, result) {
  const { hz, gap, reaction, flight } = result;
  for (let shot = 0; shot < 4; shot++) {
    await pad.down(".phone-swing");
    const arc = await page.evaluate(({hz,reaction}) => {
      let hand, hook, visible = 0, frames = 0, cueFrame = null, closest = Infinity;
      for (; frames < 5 * hz && !G.jobs.active?.data?.crew;) {
        G.test.step(1/hz, 1);
        frames++;
        const runner = G.jobs.active?.data?.runner, p = G.P.pos;
        if (!runner) break;
        closest = Math.min(closest, Math.hypot(runner.x-p.x, runner.y-p.y, runner.z-p.z));
        const rope = G.P.ropes.find(q => q.state === "attached");
        if (rope) {
          hand = rope.side;
          hook = G.city.cranes.find(c => c.id === rope.target.id)?.y;
          if (hook === G.city.cranes[0].y) {
            G.camera.updateMatrixWorld();
            const tip = G.camera.position.clone().copy(rope.anchor).project(G.camera);
            if (Math.abs(tip.x)<.92 && Math.abs(tip.y)<.8 && Math.abs(tip.z)<1) visible++;
          }
        }
        if (document.querySelector("#phoneControls.gold")) {
          cueFrame = frames;
          const wait = Math.round(reaction*hz);
          G.test.step(1/hz, wait);
          frames += wait;
          break;
        }
      }
      return { frames, cueFrame, height:Math.round(G.P.pos.y), hand, hook, visible, closest:Math.round(closest), crew:!!G.jobs.active?.data?.crew };
    }, {hz,reaction});
    flight.push(arc);
    pad.elapsed(arc.frames);
    await pad.up();
    if (arc.crew) break;
    await pad.step(Math.round(gap*hz));
  }
  result.outcome = await page.evaluate(() => ({
    crew: !!G.jobs.active?.data?.crew,
    locked: G.test.events().some(e => e.type === "intercept"),
    launched: G.test.events().filter(e => e.type === "boost" && e.perfect).length,
  }));
  result.chaseFrames = pad.frame;
  assert(flight.length >= 2 && flight[0].hook > flight[1].hook, "two solid, descending crane hooks");
  assert(flight[0].visible >= hz * .15, "first line attachment comes into frame");
  assert(flight.slice(0,2).every(a => a.hand === 0 || a.hand === 1) && flight[0].hand !== flight[1].hand, "handoff to other wrist");
  assert(flight[1].height < flight[0].height-25, "spend height on the approach");
  assert(flight[0].cueFrame > 0 && flight[1].cueFrame > 0, "both crane arcs offer a release cue");
  assert(result.outcome.launched > 0 && result.outcome.locked && result.outcome.crew, "timed releases reach the fight");
}

async function fight(page, pad, result) {
  const { hz } = result;
  const start = pad.frame;
  const before = await page.evaluate(() => ({ bonus:G.save.bonus, stats:G.combat.info().stats }));
  const combat = result.combat = { taps:0, finishes:0 };
  // Let the crew close in. Tap the same swing pad to punch, or the actual
  // finisher button when it lights up. No teleport, forced yaw or direct hits.
  while (pad.frame - start < 40 * hz) {
    const { frames, action } = await page.evaluate(hz => {
      for (let frames = 0; frames < hz; frames++) {
        if (!G.jobs.active?.data?.crew || G.jobs.failed.sludge) return { frames, action:"end" };
        if (G.combat.cool <= 0 && G.combat.inReach(G.P.pos)) {
          return { frames, action:document.querySelector(".phone-finish:not([hidden])") ? "finish" : "swing" };
        }
        G.test.step(1/hz, 1);
      }
      return { frames:hz };
    }, hz);
    pad.elapsed(frames);
    if (action === "end") break;
    if (!action) continue;
    await pad.down(".phone-" + action);
    await pad.step(Math.round(hz * .07));
    await pad.up();
    combat.taps++;
    if (action === "finish") combat.finishes++;
    await pad.step(Math.round(hz * .25));
  }
  combat.frames = pad.frame - start;
  const won = await page.evaluate(() => ({
    stats:G.combat.info().stats, failed:G.jobs.failed.sludge || 0, hp:G.combat.hp,
    job:G.test.action().win?.job, completed:G.save.jobs.done.sludge, bonus:G.save.bonus,
  }));
  Object.assign(combat, { hp:won.hp, failed:won.failed, completed:won.completed, reward:won.bonus-before.bonus,
    strikes:won.stats.punches + won.stats.kicks - before.stats.punches - before.stats.kicks,
    finishers:won.stats.finishers-before.stats.finishers });
  assert(combat.taps > 0 && combat.strikes > 0, "touch attacks must land");
  assert.equal(combat.strikes, combat.taps - combat.finishes, "each swing-pad tap must register as a strike");
  assert.equal(combat.finishers, combat.finishes, "each finisher tap must register");
  assert(won.hp > 0 && !won.failed && won.job === "sludge" && won.completed === 1, "win the street fight on this attempt");
  assert.equal(combat.reward, JOB.sludge.reward, "the mission pays exactly once");

  result.next = await page.evaluate(({hz,key}) => {
    for (let i = 0; i < 20*hz && G.jobs.active?.type !== "thief"; i++) G.test.step(1/hz,1);
    G.test.step(1/hz, 3);
    const save = JSON.parse(localStorage.getItem(key));
    return { mission:G.jobs.active?.type, card:G.game.progress.objective?.tag, saved:save?.jobs?.sludge,
      route:save?.jobs?.route, completed:save?.jobs?.done?.sludge, bonus:save?.bonus };
  }, {hz,key:SAVE_KEY});
  const next = result.next;
  assert(next.mission === "thief" && next.card === "thief", "the next mission must start and show its objective");
  assert(next.saved && next.route === 0 && next.completed === 1 && next.bonus === won.bonus, "persist the win and reward");
  await page.reload();
  await play(page);
  result.reload = await page.evaluate(() => ({ mission:G.jobs.active?.type, ready:G.jobs.active?.ready, bonus:G.save.bonus }));
  assert.deepEqual(result.reload, {mission:"thief", ready:true, bonus:won.bonus}, "reload at the next mission without paying twice");
}

let browser;
try {
  if (SHOTS) await mkdir(SHOTS, { recursive:true });
  assert.equal(cases.length, 12, "all twelve approaches are required");
  assert.equal(new Set(cases.map(c => c.id)).size, cases.length, "case IDs must be unique");
  assert(cases.some(c => c.finish && c.width < c.height) && cases.some(c => c.finish && c.width > c.height), "complete both orientations");
  const base = process.env.SKYLINE_BASE || await serve();
  browser = await chromium.launch({ channel:"chromium", args:["--enable-gpu","--ignore-gpu-blocklist","--use-gl=angle","--use-angle=gl"] });
  for (const result of cases) {
    let page;
    const errors = [];
    try {
      const { width, height, hz } = result;
      page = await browser.newPage({ viewport:{ width,height }, isMobile:true, hasTouch:true });
      page.on("pageerror", e => errors.push(e.message));
      await page.goto(new URL("?nosw",base).href);
      await play(page);
      const pad = await controls(page, hz);
      await chase(page, pad, result);
      if (result.finish) await fight(page, pad, result);
      assert.deepEqual(errors, [], "no page errors");
      result.ok = true;
      console.log("PASS", result.id, result.flight.map(a => a.height), result.combat || result.outcome);
    } catch (error) {
      result.error = error.message;
      if (errors.length) result.pageErrors = errors;
      console.error("FAIL", result.id, error.message);
      if (SHOTS && page) {
        await page.evaluate(() => window.G?.test?.render()).catch(() => {});
        await page.screenshot({path:join(SHOTS, "avenue-" + result.id + ".png"), timeout:5000}).catch(() => {});
      }
    } finally {
      await page?.close();
    }
  }
} finally {
  if (SHOTS) await writeFile(join(SHOTS, "avenue-report.json"), JSON.stringify({ cases }, null, 2));
  await browser?.close();
  await close();
}
const failed = cases.filter(c => !c.ok);
assert.equal(failed.length, 0, "failed approaches: " + failed.map(c => c.id).join(", "));
console.log("PASS: " + cases.length + " touch approaches");
