// VR_GPU=1 node qa/vr/wall-flow.e2e.mjs
// Fly into a real city wall. Only the initial position, velocity and facing
// are staged. The wall response and the player's jump use the normal game.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { serve, launch, close, SHOTS, watchdog } from "./lib.mjs";

watchdog(180000, "wall-flow");
const cases = [];
const approaches = [
  { name:"brush", distance:4, vx:-12, vz:22 },
  // This distance puts contact at the end of a frame at both rates, so the
  // next physics step can't conceal a frame of lost momentum.
  { name:"run", distance:4.3, vx:-25, vz:0 },
  { name:"grip", distance:3, vx:-6, vz:0 },
  { name:"fast-jump", distance:4.3, vx:-25, vz:0, onImpact:true },
];

function approach({ distance, vx, vz, hz, onImpact = false }) {
  const { city, P, test } = G, z = 138, y = 44;
  const hit = city.raycast(-100, y + P.chest, z, -1, 0, 0, 20, {});
  const wall = hit?.collider;
  if (wall?.tag !== "building" || wall.type !== "box" || hit.nx < .99) throw Error("missing east-facing city wall");
  const x = wall.maxX + distance;
  test.teleport(x, y, z);
  test.face(x + vx, z + vz);
  P.vel.x = vx; P.vel.z = vz;

  const dt = 1 / hz;
  let first, impact = -1, minGap = Infinity, maxOut = 0, minSide = Infinity, minSpeed = Infinity;
  let grips = 0, runs = 0, samples = 0, maxDrift = 0, lateSpeed = 0;
  for (let i = 0; i < hz; i++) {
    const incoming = P.vel.z;
    test.step(dt, 1);
    const { pos:p, vel:v } = P;
    if (G.state !== "play" || P.dead || P.onGround || !(p.z > wall.minZ && p.z < wall.maxZ &&
        p.y > wall.minY && p.y + P.chest < wall.maxY)) throw Error("flight left the test face");
    const gap = p.x - wall.maxX - P.cfg.chestRadius;
    minGap = Math.min(minGap, gap);
    if (!first) {
      if (gap > .08 || v.x < -1) continue;
      first = { x:p.x, y:p.y, z:p.z, vy:v.y, retained:vz ? v.z/incoming : null };
      impact = i;
    }
    samples++;
    if (P.wall) grips++;
    if (P.wallRun) runs++;
    maxOut = Math.max(maxOut, v.x);
    minSide = Math.min(minSide, v.z);
    const speed = Math.hypot(v.x,v.y,v.z);
    minSpeed = Math.min(minSpeed, speed);
    if (i - impact >= Math.round(.2 * hz)) lateSpeed = Math.max(lateSpeed, speed);
    maxDrift = Math.max(maxDrift, Math.hypot(p.x-first.x, p.y-first.y, p.z-first.z));
    if (onImpact || i - impact === Math.round(.4 * hz)) break;
  }
  if (!first) throw Error("never met the wall");
  const round = n => +n.toFixed(4);
  return { impact, samples, grips, runs, retained:first.retained == null ? null : round(first.retained), minGap:round(minGap), maxOut:round(maxOut),
    minSide:round(minSide), minSpeed:round(minSpeed), lateSpeed:round(lateSpeed), upAtContact:round(first.vy),
    rise:round(P.pos.y-first.y), travel:round(P.pos.z-first.z), drift:round(maxDrift) };
}

async function check(page, approachCase, touch, hz, row) {
  const r = await page.evaluate(approach, {...approachCase, hz});
  Object.assign(row, r);
  assert.equal(r.samples, approachCase.onImpact ? 1 : 1 + Math.round(.4 * hz), "observe the intended contact window");
  assert(r.minGap >= -.002, "chest must stay outside the solid face");
  if (approachCase.name === "brush") {
    assert(!r.grips && !r.runs, "an oblique pass must not grab the wall");
    assert(r.retained >= .9, "keep at least 90% of sideways speed on contact");
    assert(r.upAtContact < -1 && r.rise < -1, "gravity continues during a wall skim");
    assert(r.maxOut < 1, "do not bounce hard off a glancing hit");
    assert(r.minSide > .8 * approachCase.vz && r.travel > 7, "carry sideways speed along the wall");
  } else if (approachCase.name === "run") {
    assert(r.upAtContact > 8 && r.minSpeed > 8, "redirect into a run without stopping on the impact frame");
    assert(r.runs === r.samples && r.rise > 4, "sustain the wall run");
  } else if (approachCase.name === "fast-jump") {
    assert(r.runs === 1 && r.upAtContact > 8, "a fast contact immediately becomes a run");
  } else {
    // Gravity builds up a little downward speed before contact. Allow the
    // rider to brake briefly and check the entire second half of the grip.
    assert(r.grips === r.samples && r.drift < .55 && r.lateSpeed < .1, "slow approach settles into a steady grip");
  }
  if (approachCase.name === "fast-jump" || approachCase.name === "grip") {
    if (touch) await page.locator('#phoneControls [data-action="hop"]').tap({timeout:2000});
    else await page.keyboard.press("Space");
    row.jump = await page.evaluate(hz => {
      const { P, test } = G, x = P.pos.x;
      test.step(1/hz, 1);
      const out = P.vel.x, up = P.vel.y;
      let regrab = !!P.wall;
      for (let i = 1; i < Math.round(.2 * hz); i++) {
        test.step(1/hz, 1);
        regrab ||= !!P.wall;
      }
      return { out:+out.toFixed(3), up:+up.toFixed(3), regrab, clearance:+(P.pos.x-x).toFixed(3) };
    }, hz);
    const { out, up, regrab, clearance } = row.jump;
    assert(out > 4 && up > 3 && !regrab && clearance > .9, "jump on the first frame and clear the wall");
  }
}

async function play(browser, url, touch) {
  const page = await browser.newPage({ viewport:touch ? {width:390,height:844} : {width:1280,height:800}, isMobile:touch, hasTouch:touch });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  try {
    await page.goto(url + "?nosw&skipintro");
    await page.waitForFunction(() => window.G?.viewDone && G.hero.model === "glb", null, {timeout:90000});
    if (touch) await page.locator("#playFlat").tap();
    else await page.locator(await page.locator("#playMouse").isVisible() ? "#playMouse" : "#playFlat").click();
    await page.waitForFunction(() => G.state === "play");
    assert.equal(await page.evaluate(() => {
      G.renderer.setAnimationLoop(null);
      G.test.hold(true);
      G.test.step(1/60, 20);
      G.game.skipTutorial();
      return !!G.input.easySwing;
    }), touch, "use the intended control scheme");
    const layouts = touch ? [[390,844,60],[844,390,30]] : [[1280,800,60]];
    for (const [width,height,hz] of layouts) {
      await page.setViewportSize({width,height});
      for (const a of approaches) {
        const row = {id:`wall/${width}x${height}/${hz}/${a.name}`, ok:false};
        cases.push(row);
        try {
          await check(page, a, touch, hz, row);
          assert.deepEqual(errors.splice(0), [], "no browser errors");
          row.ok = true;
        } catch (e) {
          row.error = e.message;
          process.exitCode = 1;
        }
        console.log(row.ok ? "PASS" : "FAIL", JSON.stringify(row));
      }
    }
  } finally { await page.close(); }
}

try {
  const url = await serve(), browser = await launch();
  await play(browser, url, false);
  await play(browser, url, true);
  assert.equal(cases.length, 12);
} finally {
  if (SHOTS) {
    await mkdir(SHOTS, {recursive:true});
    await writeFile(join(SHOTS,"wall-flow-report.json"), JSON.stringify({cases},null,2));
  }
  await close();
}
