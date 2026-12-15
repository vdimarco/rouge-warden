// VR_GPU=1 SHOTS=/tmp/wall-pose node qa/vr/wall-pose.e2e.mjs
// Approach the +X face of the building at (-112, 44, 138), then let the
// real movement solver and chase camera run uninterrupted through contact.
import assert from "node:assert/strict";
import { writeFile, mkdir } from "node:fs/promises";
import { newPage, open, close, enterXR, waitState, waitFor, SHOTS } from "./lib.mjs";

function trace({ hz, kind, capture }) {
  const { P, camera, hero, city, test, flatcam } = G;
  const [vx, vy, vz] = {
    run: [-28, 5, 0], diagonal: [-20, 2, 17], slide: [-20, -18, 0], brush: [-5, 0, 23],
  }[kind];
  const face = city.raycast(-108, 45, 138, -1, 0, 0, 6, {});
  if (!face || Math.abs(face.x + 112) > .001) throw Error("Missing test facade");
  const yaw = Math.PI / 2;
  test.teleport(face.x + (vz ? 4 : 8), 44, 138);
  G.rigYaw = yaw;
  flatcam.reset(yaw);
  hero.setYaw(yaw);
  Object.assign(P.vel, { x: vx, y: vy, z: vz });
  const dt = 1 / hz, images = [], samples = [];
  const screens = [.016, .1, .3, .55];
  const hips = hero.root.getObjectByName("Hips"), point = camera.position.clone();
  let first = -1;
  for (let i = 0; i < hz * 2; i++) {
    test.step(dt);
    if (first < 0 && (P.wallHit || P.wall)) first = i;
    if (first < 0) continue;
    const time = (i - first) * dt;
    const h = hero.info(), c = h.climb;
    camera.updateMatrixWorld(true);
    const center = point.set(P.pos.x, P.pos.y + 1.1, P.pos.z).project(camera).y;
    const p = camera.position;
    samples.push({
      time, center, grab: c.grab, cling: c.on, run: !!P.wallRun,
      hands: h.hands.map(a => a[0] - face.x), feet: h.feet.map(a => a[0] - face.x),
      head: h.head[0] - face.x, hip: hips.getWorldPosition(point).y - P.pos.y,
      clipped: city.collideSphere(p.x, p.y, p.z, .25, {}), opacity: flatcam.opacity,
    });
    if (capture && screens.length && time >= screens[0]) {
      screens.shift();
      test.render(dt);
      images.push(G.renderer.domElement.toDataURL("image/jpeg", .94).split(",")[1]);
    }
    if (time >= .85) break;
  }
  return { samples, images };
}

async function layout(width, height, hz, phone) {
  const page = await newPage({ width, height });
  if (phone) await page.addInitScript(() => {
    Object.defineProperty(navigator, "maxTouchPoints", { get: () => 5 });
    window.DeviceOrientationEvent.requestPermission = () => Promise.resolve("denied");
    window.DeviceMotionEvent.requestPermission = () => Promise.resolve("denied");
  });
  await open(page, "skipintro&god&debug&nosw");
  await enterXR(page, "desktop");
  await waitState(page, { mode: "desktop", state: "play" });
  await waitFor(page, () => G.hero?.model === "glb");
  await page.evaluate(() => { G.renderer.setAnimationLoop(null); G.test.hold(true); });
  const label = width + "x" + height + "-" + hz;
  assert.equal(await page.evaluate(() => !!G.input.easySwing), phone);
  for (const kind of ["run", "diagonal", "slide", "brush"]) {
    const { samples, images } = await page.evaluate(trace, { hz, kind, capture: !!SHOTS });
    for (let i = 0; i < images.length; i++)
      await writeFile(SHOTS + "/" + label + "-" + kind + "-" + i + ".jpg", Buffer.from(images[i], "base64"));
    const name = label + " " + kind;
    assert.ok(samples.length >= hz * .85, name + " reaches the facade");
    const min = k => Math.min(...samples.flatMap(s => s[k]));
    const max = k => Math.max(...samples.flatMap(s => s[k]));
    const drift = (max("center") - min("center")) * 50;
    assert.ok(drift < 6 && min("center") > -.25, name + " stays centered on contact");
    assert.ok(samples.every(s => !s.clipped && s.opacity === 1), name + " keeps the chase camera unobstructed");
    assert.ok(min("hands") > 0 && min("feet") > .05 && min("head") > .1,
      name + " clears the wall with hands, shoes and head " + [min("hands"), min("feet"), min("head")]);
    if (kind === "brush") {
      assert.ok(samples.every(s => !s.cling) && min("hands") < .07, name + " skims glass without switching to a climb");
    } else {
      assert.ok(samples.every(s => s.cling), name + " keeps wall contact");
      assert.ok(samples.every((s, i) => !i || s.grab > samples[i-1].grab), name + " never restarts the grab");
      assert.ok(samples[0].hip - min("hip") > .1, name + " absorbs impact with a crouch");
      assert.ok(samples[0].feet.every(x => x > Math.min(...samples[0].hands)), name + " lands palms first");
      if (kind !== "slide") {
        const run = samples.filter(s => s.run && s.time >= .2);
        assert.ok(run.length > hz * .5, name + " sustains a wall run");
        for (const side of [0, 1]) {
          assert.ok(run.some(s => s.hands[side] < .08 && s.feet[1-side] < .19 &&
            s.hands[1-side] > .13 && s.feet[side] > .25), name + " loads diagonal pair " + side);
        }
      }
    }
    console.log("PASS", name, samples.length, "frames, minimum hand gap", min("hands").toFixed(3),
      "m, vertical camera drift", drift.toFixed(1) + "%");
  }
  assert.deepEqual(page.errors, []);
  await page.close();
}

try {
  if (SHOTS) await mkdir(SHOTS, { recursive: true });
  await layout(390, 844, 60, true);
  await layout(844, 390, 30, true);
  await layout(1280, 720, 60, false);
} finally {
  await close();
}
