// Exercise the easy swing, the shaded, tapered world-space strand and its release.
// Run from the repo root with VR_GPU=1 node qa/vr/web-line.e2e.mjs
import { mkdir } from "node:fs/promises";
import { newPage, open, close, checker, watchdog } from "./lib.mjs";

const { check, done } = checker("web-line");
watchdog(300000, "web-line");
const out = process.env.SHOTS || "/tmp/swing-qa";
await mkdir(out, { recursive: true });

const page = await newPage({ width: 1280, height: 800 });
await page.addInitScript(() => {
  window.AudioContext = window.webkitAudioContext = undefined;
  Object.defineProperty(navigator, "getGamepads", { value: () => [] });
});

try {
  await open(page, "?nosw&skipintro");
  await page.waitForFunction(() => window.G && G.viewDone, null, { timeout: 300000 });
  await page.locator("#playFlat").click();
  await page.waitForFunction(() => G.state === "play" && G.hero?.model === "glb", null, { timeout: 120000 });

  const shot = await page.evaluate(() => {
    const { test, P, renderer, city, camera, flatcam } = G;
    renderer.setAnimationLoop(null);
    test.hold(true);
    test.settings({ verse: "off", bloom: "off", cue: false });
    G.game.skipTutorial();
    test.step(1 / 60, 20);
    // Fire from the avenue at the marked tower, allowing easy aim to pick the contact.
    const ring = city.goldRing;
    const tower = city.colliders.find(c => c.type === "box" && c.tag === "building" &&
      c.minX === ring.x && ring.z > c.minZ && ring.z < c.maxZ && ring.y < c.maxY);
    if (!tower) throw Error("Missing gold-ring tower");
    const z = (tower.minZ + tower.maxZ) / 2;
    test.teleport(tower.minX - 26, ring.y - 7, z);
    test.face(tower.minX, z);
    flatcam.shakeOn = flatcam.bankOn = false;
    flatcam.reset(G.rigYaw, -.2);
    Object.assign(P.vel, { x: 4, y: 0, z: 0 });
    test.step(1 / 60, 2); // Let the camera and hand effects catch up after teleporting.
    test.press(0, true);
    const r = P.ropes[0];
    for (let i = 0; i < 20 && r.state !== "attached"; i++) test.step(1 / 60, 1);
    // A slight side view exposes the bow and keeps both ends in frame.
    G.rigYaw += .18;
    flatcam.reset(G.rigYaw, .21);
    test.step(1 / 60, 5);
    const mesh = G.scene.getObjectByName("easyWeb");
    if (!mesh?.visible || !mesh.count) throw Error("Missing strand on " + r.state + " rope");
    const a = r.anchor;
    const gap = Math.max(tower.minX - a.x, a.x - tower.maxX, tower.minY - a.y,
      a.y - tower.maxY, tower.minZ - a.z, a.z - tower.maxZ);

    // Compare two renders of the exact same pose. This excludes the wall, shadows
    // and hero from the count even where their colors match the strand.
    const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const pixels = () => {
      test.render(0);
      const data = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
      return data;
    };
    mesh.visible = false;
    const bare = pixels();
    mesh.visible = true;
    const shown = pixels();
    camera.updateMatrixWorld(true);
    const matrix = mesh.instanceMatrix.array;
    const points = [];
    for (let i = 0; i <= mesh.count; i++) {
      // Each instance stores its start and span in the fourth and second columns.
      const at = 16 * Math.min(i, mesh.count - 1);
      const pos = camera.position.clone().fromArray(matrix, at + 12);
      if (i === mesh.count) pos.add(camera.position.clone().fromArray(matrix, at + 4));
      const v = pos.clone().project(camera);
      const t = i === mesh.count ? 1 : matrix[at + 3];
      points.push({ x: (v.x + 1) * innerWidth / 2, y: (v.y + 1) * innerHeight / 2, pos, t });
    }
    const first = points[0], last = points.at(-1);
    const dx = last.x - first.x, dy = last.y - first.y;
    // Measure the actual bend relative to the world-space chord. The same bow
    // can cover very different pixel distances as the chase camera turns.
    const sag = Math.max(...points.map(p => p.pos.distanceTo(first.pos.clone().lerp(last.pos, p.t))));
    const sagPx = Math.max(...points.map(p => Math.sign(dx) *
      ((p.x - first.x) * dy - (p.y - first.y) * dx) / Math.hypot(dx, dy)));
    const near = { rows: 0, width: 0 }, far = { rows: 0, width: 0 };
    let rows = 0, visible = 0, pearl = 0, shaded = 0;
    const sx = w / innerWidth, sy = h / innerHeight;
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1], q = points[i];
      if (p.t < .02 || q.t > .95) continue; // Skip the wrist and the contact.
      const group = q.t <= .2 ? near : p.t >= .55 ? far : null;
      const slope = (q.x - p.x) / (q.y - p.y);
      // One profile per framebuffer row, projected onto the local normal in CSS pixels.
      for (let y = Math.ceil(p.y * sy - .5); y + .5 < q.y * sy; y++) {
        const x = Math.floor((p.x + ((y + .5) / sy - p.y) * slope) * sx);
        let count = 0, light = false, dark = false;
        for (let j = -Math.ceil(4 * sx); j <= Math.ceil(4 * sx); j++) {
          const k = 4 * (y * w + x + j);
          const red = shown[k], green = shown[k + 1], blue = shown[k + 2];
          if (Math.max(Math.abs(red - bare[k]), Math.abs(green - bare[k + 1]), Math.abs(blue - bare[k + 2])) < 20) continue;
          count++;
          if (red > 130 && green > 155 && blue > 165 && blue >= red - 30) light = true;
          if (Math.max(red, green, blue) < 145) dark = true;
        }
        rows++;
        if (count) visible++;
        if (light) pearl++;
        if (light && dark) shaded++;
        if (group) {
          group.rows++;
          group.width += count / (sx * Math.hypot(1, slope));
        }
      }
    }
    for (const g of [near, far]) g.width /= g.rows;
    const cv = document.getElementById("webLine");
    return {
      attached: r.state === "attached" && r.easy,
      supported: r.target?.tag === "building" && r.target.id === tower.id && Math.abs(gap) < .01,
      framed: points.every(p => p.x > 5 && p.x < innerWidth - 5 && p.y > 5 && p.y < innerHeight - 5),
      canvasHidden: !cv || cv.hidden, speed: Math.hypot(P.vel.x, P.vel.y, P.vel.z),
      reach: last.pos.distanceTo(a), rows, visible, pearl, shaded, sag, sagPx, near, far,
    };
  });
  console.log("INFO web-line", JSON.stringify(shot));
  await page.screenshot({ path: out + "/web-line-1280.png" });

  const fade = await page.evaluate(() => {
    const mesh = G.scene.getObjectByName("easyWeb"), m = mesh.instanceMatrix.array;
    const anchor = G.camera.position.clone().copy(G.P.ropes[0].anchor);
    const point = anchor.clone(), span = point.fromArray(m, 12).distanceTo(anchor);
    const trace = [];
    G.test.press(0, false);
    for (let i = 1; i <= 10; i++) {
      G.test.step(1 / 60, 1);
      if (!mesh.visible || !mesh.count) continue;
      const k = 16 * (mesh.count - 1);
      const end = point.fromArray(m, k + 12).add(anchor.clone().fromArray(m, k + 4));
      const gap = end.distanceTo(anchor);
      const remaining = point.fromArray(m, 12).distanceTo(anchor) / span;
      trace.push({ i, gap, remaining, alpha: mesh.geometry.attributes.aFade.getX(0) });
    }
    return { trace, idle: G.P.ropes[0].state === "idle", gone: !mesh.visible && !mesh.count };
  });
  console.log("INFO web-fade", JSON.stringify(fade));

  check(shot.attached && shot.supported && shot.reach < .002, "easy swing reaches the actual tower face", shot);
  check(shot.canvasHidden || shot.speed > 12, "the overlay stays hidden until the paper speed lines come on", shot);
  check(shot.framed && shot.rows > 150 && shot.visible > .95 * shot.rows, "a continuous strand is visible in the 3D scene", shot);
  check(shot.pearl > .7 * shot.rows && shot.shaded > .25 * shot.rows, "the strand has a pearl core and shaded rim", shot);
  const { near, far } = shot;
  check(near.rows > 30 && far.rows > 15 && near.width < 3.6 && far.width > 1.1 && near.width > far.width + .15,
    "the strand tapers from wrist to building in CSS pixels", { near, far });
  check(shot.sag > .1 && shot.sag < 1 && shot.sagPx > 1, "the initial bow is visible and under a metre", shot);
  const { trace } = fade;
  check(fade.idle && trace.length === 8 && trace.every((s, j) => s.i === j + 1 && s.gap < .002),
    "the released strand stays pinned to the building", fade);
  check(trace.length === 8 && fade.gone && trace.at(-1).remaining < .1 && trace.every((s, j) =>
    s.remaining < (trace[j - 1]?.remaining ?? 1) && s.alpha < (trace[j - 1]?.alpha ?? 1)),
    "the free end retracts and fades over 150 ms", fade);
  check(page.errors.length === 0, "no page errors", page.errors);
} finally {
  await close();
}
done();
