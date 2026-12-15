// VR_GPU=1 node qa/vr/building-anchor.e2e.mjs
// Compare failed casts with an untouched fall, then require actual contact
// with the same city tower from both below and above its roof.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { launch, serve, close, SHOTS, watchdog } from "./lib.mjs";

watchdog(240000, "building-anchor");
const places = [
  {name:"water", x:0, y:30, z:425, empty:true},
  {name:"above-city", x:0, y:550, z:100, empty:true},
  {name:"near-face", x:-283, y:5, z:-465, forward:true},
  {name:"wall", x:-79.5, y:205.5, z:-149.5},
  {name:"roof", x:-102.5, y:228.5, z:-149.5},
];
const cases = [];
const hold = 30, coast = 15;

async function position(page, place) {
  return page.evaluate(({x,y,z,empty,forward}) => {
    G.test.teleport(x,y,z);
    const alongZ = empty || forward;
    G.test.face(x + (alongZ ? 0 : 100), z + (alongZ ? 100 : 0));
    if (alongZ) G.P.vel.z = 8; else G.P.vel.x = 8;
    G.test.step(1/60, 3);
    if (G.state !== "play" || G.P.onGround || G.P.wall) throw Error("fixture must begin in free flight");
    return { frame:G.frame, water:G.city.isWater(x,z) };
  }, place);
}

// Record every step, including a line that only flashes on screen for one frame.
function trace(n) {
  const path = [], lines = [];
  for (let i = 0; i < n; i++) {
    G.test.step(1/60, 1);
    const {pos:p, vel:v} = G.P;
    path.push([p.x,p.y,p.z,v.x,v.y,v.z]);
    for (const r of G.P.ropes) if (r.state !== "idle") {
      const a = r.anchor, id = r.target?.id, c = G.city.colliders[id];
      const q = { state:r.state, tag:r.target?.tag, id };
      if (c?.type === "box" && c.tag === "building") {
        q.roof = c.maxY;
        q.point = [a.x,a.y,a.z];
        // A signed distance to the box boundary also rejects a point buried
        // inside the right collider, unlike nearestSurface's zero inside.
        q.offset = Math.max(c.minX-a.x,a.x-c.maxX,c.minY-a.y,a.y-c.maxY,c.minZ-a.z,a.z-c.maxZ);
      }
      lines.push(q);
    }
  }
  return { path, lines };
}

async function cast(page, press, place, row) {
  let control;
  if (place.empty) {
    await position(page, place);
    control = await page.evaluate(trace, hold + coast);
    assert.equal(control.lines.length, 0, "untreated control must be rope-free");
    assert(control.path.at(-1)[1] < place.y - 1, "untreated control must fall");
  }
  const start = await position(page, place);
  assert.equal(start.water, place.name === "water", "unexpected terrain");
  await press(true);
  let held;
  try {
    held = await page.evaluate(trace, hold);
    if (place.empty && row.id.startsWith("anchor/touch/")) {
      const cue = page.locator("#launchPraise");
      assert(await cue.isVisible() && /out of reach/i.test(await cue.innerText()), "show the missed cast on touch");
    }
  }
  finally { await press(false); }
  const released = await page.evaluate(trace, coast);
  const lines = held.lines.concat(released.lines);
  const events = await page.evaluate(frame => G.test.events().filter(e => e.frame > frame).map(e => e.type), start.frame);
  row.events = events;
  row.activeFrames = lines.length;
  row.contact = lines.find(q => q.state === "attached") || null;
  if (place.empty) {
    const path = held.path.concat(released.path);
    row.drift = Math.max(...path.flatMap((p,i) => p.map((value,k) => Math.abs(value - control.path[i][k]))));
    assert.equal(lines.length, 0, "an empty cast must leave both hands idle");
    assert(!events.some(e => ["fire","attach","kick","hop","boost","fling"].includes(e)), "no cast, kick or release boost");
    assert.equal(events.filter(e => e === "dry").length, 1, "give one miss cue for the held input");
    assert(row.drift < 1e-5, "casting must not change the fall or velocity");
  } else {
    assert(row.contact && events.includes("attach"), "a reachable surface must catch");
    assert(lines.every(q => q.tag === "building" && Number.isInteger(q.id) && Math.abs(q.offset) < .1),
      "every line must end on its own solid building surface");
    if (place.name === "near-face") {
      assert.equal(row.contact.id, 362);
      assert(Math.abs(row.contact.point[2] + 456) < .01, "catch the front wall before reaching the roof behind it");
    }
    if (place.name === "roof") assert(row.contact.roof < place.y, "a reachable roof below the player must work");
    else assert(row.contact.point[1] > place.y, "a wall above the player must work");
  }
}

async function run(browser, url, touch) {
  const mode = touch ? "touch" : "desktop";
  const page = await browser.newPage({ viewport:touch ? {width:390,height:844} : {width:1280,height:800}, hasTouch:touch, isMobile:touch });
  const cdp = await page.context().newCDPSession(page);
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
      G.test.step(1/60,30);
      G.game.skipTutorial();
      return !!G.input.easySwing;
    }), touch, mode + " must exercise its real input path");
    let timestamp = Date.now()/1000;
    const press = async down => {
      if (!touch) return down ? page.keyboard.down("e") : page.keyboard.up("e");
      const box = await page.locator(".phone-swing").boundingBox();
      assert(box, "swing pad visible");
      timestamp += down ? 1 : hold/60;
      await cdp.send("Input.dispatchTouchEvent", { type:down ? "touchStart" : "touchEnd", timestamp,
        touchPoints:down ? [{x:box.x+box.width/2, y:box.y+box.height/2}] : [] });
    };
    for (const place of places) {
      const row = { id:"anchor/" + mode + "/" + place.name, ok:false };
      cases.push(row);
      try {
        await cast(page, press, place, row);
        assert.deepEqual(errors.splice(0), [], "no page errors");
        row.ok = true;
      } catch (error) {
        row.error = error.message;
        process.exitCode = 1;
      }
      console.log(row.ok ? "PASS" : "FAIL", JSON.stringify(row));
    }
  } finally { await page.close(); }
}

try {
  const url = await serve(), browser = await launch();
  await run(browser, url, false);
  await run(browser, url, true);
  assert.equal(cases.length, places.length * 2);
} finally {
  if (SHOTS) {
    await mkdir(SHOTS, {recursive:true});
    await writeFile(join(SHOTS,"building-anchor-report.json"), JSON.stringify({cases}, null, 2));
  }
  await close();
}
