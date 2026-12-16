// VR_GPU=1 node qa/vr/wall-corners.e2e.mjs
// Mirror the approach on opposite faces of the same tower. After staging
// the approach, play using only a held direction and a second swing input.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { close, launch, serve, SHOTS, watchdog } from "./lib.mjs";

watchdog(240000, "wall-corners");
const cases = [];

function stage(sign) {
  const { test, P, city, flatcam, hero } = G;
  const wall = city.colliders[948];
  if (wall?.tag !== "building" || wall.type !== "box") throw Error("missing test tower");
  const x = sign > 0 ? wall.maxX : wall.minX;
  test.teleport(x + sign * 2, 44, wall.maxZ - 14);
  G.rigYaw = sign * Math.PI / 2;
  flatcam.reset(G.rigYaw);
  hero.setYaw(G.rigYaw);
  Object.assign(P.vel, {x:-sign * 7, y:0, z:18});
}

function trace({ sign, hz, swing, capture }) {
  const { test, camera, city, P, renderer } = G;
  const tower = city.colliders[948], edge = sign > 0 ? tower.maxX : tower.minX;
  const dt = 1 / hz, images = {}, start = {...P.pos}, point = camera.position.clone();
  const previous = point.clone(), before = camera.quaternion.clone(), round = n => +n.toFixed(4);
  function shot(name) {
    test.render(dt);
    if (capture) images[name] = renderer.domElement.toDataURL("image/jpeg", .94).split(",")[1];
  }
  function strand(name, line) {
    shot(name);
    const mesh = G.scene.getObjectByName("easyWeb");
    require(mesh?.visible && mesh.count, "missing swing strand");
    const m = mesh.instanceMatrix.array, end = (mesh.count - 1) * 16;
    const hand = G.hero.hand(line.side);
    const tip = point.copy(line.from).lerp(line.anchor, line.state === "attached" ? 1 : line.flyT / line.flyDur);
    require(Math.hypot(m[12]-hand.x, m[13]-hand.y, m[14]-hand.z) < .002, "strand detached from wrist");
    require(Math.hypot(m[end+12]+m[end+4]-tip.x, m[end+13]+m[end+5]-tip.y, m[end+14]+m[end+6]-tip.z) < .002,
      "strand missed the travelling tip or building contact");
    if (name === "fire") {
      // A non-zero instance count alone misses a blank first GPU draw.
      const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const pixels = () => {
        const data = new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
        return data;
      };
      const shown = pixels();
      mesh.visible = false;
      test.render(dt);
      const hidden = pixels();
      mesh.visible = true;
      let changed = 0;
      for (let i = 0; i < shown.length; i+=4) if (Math.abs(shown[i]-hidden[i]) > 48) changed++;
      stats.firstPixels = changed;
      require(changed > 25, "strand missing on the first frame");
    }
    return mesh.count;
  }
  const stats = { frames:0, clipped:0, cameraHit:0, cameraTurn:0, center:0, minSpeed:Infinity };
  const gap = ([x,,z]) => Math.max(x - tower.maxX, tower.minX - x, z - tower.maxZ, tower.minZ - z);
  let error;
  function require(ok, message) { if (!ok) throw Error(message); }
  try {
    const speed = () => Math.hypot(P.vel.x, P.vel.z);
    const initial = speed();
    let attached = -1;
    for (let i = 0; i < 2 * hz; i++) {
      test.step(dt, 1);
      const { pos:p, vel:v, wall:w } = P;
      require(G.state === "play" && !P.dead && !P.onGround, "unexpected interruption");
      if (!swing && !stats.frames && !w) { before.copy(camera.quaternion); continue; }
      stats.frames++;
      stats.minSpeed = Math.min(stats.minSpeed, round(speed()));
      camera.updateMatrixWorld(true);
      point.set(p.x, p.y + 1.1, p.z).project(camera);
      stats.center = Math.max(stats.center, round(Math.abs(point.x)), round(Math.abs(point.y)));
      stats.cameraTurn = Math.max(stats.cameraTurn, round(before.angleTo(camera.quaternion)));
      before.copy(camera.quaternion);
      const c = camera.position;
      if (city.collideSphere(c.x, c.y, c.z, .24, {})) stats.cameraHit++;
      if (city.collideSphere(p.x, p.y + P.chest, p.z, P.cfg.chestRadius - .002, {})) stats.clipped++;
      if (!swing) {
        require(w && P.wallRun?.lateral, "lost the lateral run before the cast");
        const pose = G.hero.info();
        stats.palm = round(Math.min(stats.palm ?? Infinity, ...pose.hands.map(gap)));
        stats.ankle = round(Math.min(stats.ankle ?? Infinity, ...pose.feet.map(gap)));
        if (stats.frames === 1) {
          require(sign * w.nx > .98 && v.z > 12, "catch the side of the tower at running speed");
          stats.entry = round(speed());
          shot("run");
        } else {
          const step = previous.distanceTo(point.copy(p));
          require(step < dt * P.speedCap + .01, "body skipped across the corner");
        }
        previous.copy(p);
        if (!stats.curve && w.nz > .2 && sign * w.nx > .2) {
          stats.curve = i;
          shot("turn");
        }
        if (w.nz > .99 && (edge - p.x) * sign >= 4) {
          require(stats.curve && -sign * v.x > 12 && p.z >= tower.maxZ, "round onto the next wall");
          stats.exit = round(speed());
          shot("exit");
          break;
        }
      } else {
        const line = P.ropes.find(r => r.state !== "idle");
        require(!w && line, "swing must leave the wall on the first frame and stay free");
        const forward = -sign * v.x;
        if (!i) {
          stats.carry = round(forward / initial);
          stats.webStart = strand("fire", line);
        }
        if (attached < 0) stats.lowCarry = round(Math.min(stats.lowCarry ?? Infinity, forward / initial));
        if (line.state === "attached" && attached < 0) {
          attached = i;
          stats.catchCarry = round(forward / initial);
          stats.target = line.target.id;
          const a = line.anchor, dx = a.x - start.x, dy = a.y - start.y - P.chest, dz = a.z - start.z;
          const d = Math.hypot(dx,dy,dz);
          const hit = city.raycast(start.x, start.y + P.chest, start.z, dx,dy,dz, d + .1, {});
          require(-sign * dx > 0 && dy > 0 && d <= P.cfg.ropeRange * P.cfg.rangeGrace, "anchor ahead and in range");
          require(hit?.collider.tag === "building" && hit.collider.id === stats.target && Math.abs(hit.t - d) < .1,
            "anchor must be on the first visible building surface");
          stats.web = strand("catch", line);
        }
        if (attached >= 0 && i - attached >= Math.round(.15 * hz)) {
          stats.advance = round(-sign * (p.x - start.x));
          stats.clearance = round(p.z - tower.maxZ);
          stats.webLate = strand("swing", line);
          break;
        }
      }
    }
    if (swing) {
      require(stats.lowCarry >= .9 && stats.catchCarry >= .9, "retain at least 90% through fire and catch");
      require(stats.webStart && stats.web && stats.webLate, "draw the string from the cast through attachment");
      require(stats.advance > 1.5 && stats.clearance > .45, "keep moving forward away from the wall");
    } else {
      require(stats.exit && stats.minSpeed >= stats.entry * .85, "carry speed around a supported corner");
      require(stats.palm > 0 && stats.ankle > .05, "palms and ankles must stay clear of the building");
    }
    require(!stats.clipped && !stats.cameraHit, "rider and camera must clear the walls");
    require(stats.center < 1 && stats.cameraTurn < 12 * dt, "keep rider in frame without a camera cut");
  } catch (e) { error = e.message; shot("failure"); }
  return { stats, images, error };
}

async function play(browser, url, width, height, hz, touch) {
  const page = await browser.newPage({ viewport:{width,height}, isMobile:touch, hasTouch:touch });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const cdp = await page.context().newCDPSession(page);
  const fingers = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", {type, touchPoints});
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
    }), touch);
    for (const sign of [1, -1]) {
      const id = `corner/${width}x${height}/${hz}/${sign > 0 ? "east" : "west"}`;
      const row = {id, ok:false}, key = sign > 0 ? "a" : "d";
      cases.push(row);
      const phase = async swing => {
        const result = await page.evaluate(trace, {sign, hz, swing, capture:!!SHOTS});
        row[swing ? "swing" : "run"] = result.stats;
        for (const [name, data] of Object.entries(result.images))
          await writeFile(join(SHOTS, id.replaceAll("/", "-") + "-" + name + ".jpg"), Buffer.from(data,"base64"));
        if (result.error) throw Error(result.error);
      };
      try {
        await page.evaluate(stage, sign);
        const stick = {id:1, x:width * .25, y:height * .68};
        if (touch) {
          await fingers("touchStart", stick);
          stick.x -= sign * 60;
          await fingers("touchMove", stick);
        } else await page.keyboard.down(key);
        await phase(false);
        if (touch) {
          const box = await page.locator(".phone-swing").boundingBox();
          assert(box, "SWING must be visible while running");
          await fingers("touchStart", stick, {id:2, x:box.x+box.width/2, y:box.y+box.height/2});
        } else await page.keyboard.down("e");
        await phase(true);
        assert.deepEqual(errors.splice(0), []);
        row.ok = true;
      } catch (e) {
        row.error = e.message;
        process.exitCode = 1;
      } finally {
        if (touch) await fingers("touchEnd");
        else { await page.keyboard.up("e"); await page.keyboard.up(key); }
        await page.evaluate(() => G.test.step(1/60, 4));
      }
      console.log(row.ok ? "PASS" : "FAIL", JSON.stringify(row));
    }
  } finally { await page.close(); }
}

try {
  if (SHOTS) await mkdir(SHOTS, {recursive:true});
  const url = await serve(), browser = await launch();
  await play(browser, url, 1280, 800, 60, false);
  await play(browser, url, 390, 844, 60, true);
  await play(browser, url, 844, 390, 30, true);
  assert.equal(cases.length, 6);
} finally {
  if (SHOTS) await writeFile(join(SHOTS,"wall-corners-report.json"), JSON.stringify({cases}, null, 2));
  await close();
}
