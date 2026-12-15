// Four mid-swing frames with the Verse pass on. Both lines end on the same
// tower. Looking past its near corner puts the line against open sky.
import { mkdir } from "node:fs/promises";
import { newPage, open, close, watchdog, checker, resize } from "./lib.mjs";

const { check, done } = checker("rope-read");
watchdog(300000, "rope-read");
const out = process.env.SHOTS || "/tmp/rope-read";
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
  await page.waitForFunction(() => G.state === "play", null, { timeout: 120000 });
  await page.evaluate(() => {
    G.renderer.setAnimationLoop(null);
    G.test.hold(true);
    G.game.skipTutorial();
    G.test.step(1 / 60, 20);
  });

  for (const [w, h] of [[1280, 800], [390, 844]]) {
    await resize(page, { width: w, height: h });
    // Resizing the drawing buffer clears it. Wait for onResize before the single manual render.
    await page.waitForFunction(() => G.camera.aspect === innerWidth / innerHeight);
    for (const background of ["building", "sky"]) {
      const shot = await page.evaluate((background) => {
        const R = G.city.goldRing;
        const tower = G.city.colliders.find(c => c.type === "box" && c.tag === "building" &&
          c.minX === R.x && R.z > c.minZ && R.z < c.maxZ && R.y < c.maxY);
        const z = background === "sky" ? tower.minZ - 1 : (tower.minZ + tower.maxZ) / 2;
        document.dispatchEvent(new MouseEvent("mouseup", { button: 0, bubbles: true }));
        G.test.step(1 / 60, 15);
        G.test.teleport(tower.minX - 26, R.y - 7, z);
        G.P.vel.x = 8; G.P.vel.y = -4;
        G.test.face(tower.minX, z);
        G.flatcam.bankOn = false; G.flatcam.shakeOn = false; G.flatcam.reset(G.rigYaw);
        G.test.step(1 / 60, 6);
        G.renderer.domElement.dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true, cancelable: true }));
        G.test.step(1 / 60, 19);
        // Frame the contact below the score strip and beside the portrait hint.
        G.rigYaw += 0.34;
        G.flatcam.reset(G.rigYaw, 0.38);
        G.test.step(1 / 60, 1);
        G.test.render(0);

        const r = G.P.ropes.find(q => q.state === "attached"), mesh = G.scene.getObjectByName("easyWeb");
        if (!r || !mesh?.visible || !mesh.count) return { target: r?.target, segments: mesh?.count };
        const a = r.anchor;
        // The signed gap is zero on a face, negative inside and positive outside.
        const gap = Math.max(tower.minX - a.x, a.x - tower.maxX, tower.minY - a.y,
          a.y - tower.maxY, tower.minZ - a.z, a.z - tower.maxZ);
        const supported = r.target.tag === "building" && r.target.id === tower.id && Math.abs(gap) < 0.01;
        const eye = G.camera.position, v = eye.clone(), m = mesh.matrix.clone();
        const inFrame = p => {
          v.copy(p).project(G.camera);
          return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && Math.abs(v.z) < 1;
        };
        // Check the rendered strip, including the background behind each visible segment.
        let matching = 0, reach = Infinity;
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m);
          const e = m.elements;
          const end = Math.hypot(e[12] + e[4] - a.x, e[13] + e[5] - a.y, e[14] + e[6] - a.z);
          reach = Math.min(reach, end);
          const p = { x: e[12] + e[4] / 2, y: e[13] + e[5] / 2, z: e[14] + e[6] / 2 };
          if (!inFrame(p)) continue;
          const hit = G.city.raycast(eye.x, eye.y, eye.z, p.x - eye.x, p.y - eye.y, p.z - eye.z, 1400, {});
          if (background === "sky" ? !hit && p.y > eye.y : hit?.collider.id === tower.id) matching++;
        }
        return { supported, reach, matching, framed: inFrame(a) && inFrame(G.hero.hand(r.side)),
          anchor: a, target: r.target, segments: mesh.count, w: innerWidth, h: innerHeight };
      }, background);
      await page.screenshot({ path: out + "/rope-" + background + "-" + w + ".png" });
      check(shot.supported && shot.reach < 0.1, w + " " + background + " line reaches the actual tower face", shot);
      check(shot.w === w && shot.h === h && shot.framed && shot.matching >= 3,
        w + " shows the hand, the attachment and a visible stretch against " + background, shot);
    }
  }
  check(page.errors.length === 0, "no page errors", page.errors);
} finally { await close(); done(); }
