// A held swing button keeps the building rope until the player lets go. Letting go does not catch another building.
import { mkdir } from "node:fs/promises";
import { newPage, open, close, enterXR, checker, watchdog, SHOTS } from "./lib.mjs";

const { check, done } = checker("holdchain");
watchdog(240000, "holdchain");
const out = SHOTS || "/tmp/swing-holdchain";
await mkdir(out, { recursive: true });

const page = await newPage({ width: 1280, height: 800 });
await page.addInitScript(() => {
  window.AudioContext = window.webkitAudioContext = undefined;
  Object.defineProperty(navigator, "getGamepads", { value: () => [] });
});
try {
  await open(page, "?nosw&skipintro");
  await page.waitForFunction(() => window.G && G.viewDone, null, { timeout: 300000 });
  await enterXR(page, "desktop");
  await page.evaluate(() => { G.renderer.setAnimationLoop(null); G.test.hold(true); G.test.step(1 / 60, 20); });

  // Run along the avenue, just west of the lesson tower. Use ordinary auto-aim.
  await page.evaluate(() => G.game.skipTutorial());
  const approach = () => page.evaluate(() => {
    const R = G.city.goldRing;
    G.test.teleport(R.x - 8, R.y - 6, R.z - 19);
    G.rigYaw = Math.PI; G.desktop.level(0); G.flatcam.reset(G.rigYaw);
    G.P.onGround = false;
    G.P.vel.z = 8; G.P.vel.y = -4;
    G.test.step(1 / 60, 15);
  });
  await approach();
  const held = await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
    const mark = G.frame;
    const log = [], seen = new Set();
    const take = () => {
      for (const e of G.test.events()) {
        if (!(e.frame > mark)) continue;
        if (e.type !== "attach" && e.type !== "fire" && e.type !== "detach" && e.type !== "dry" && !(e.type === "input" && e.edge === "triggerUp")) continue;
        const key = e.frame + ":" + e.type + ":" + (e.side ?? "") + ":" + (e.target && e.target.id);
        if (seen.has(key)) continue;
        seen.add(key);
        const id = e.target && e.target.id;
        const col = typeof id === "number" ? G.city.colliders[id] : null;
        const bid = col && col.bid >= 0 ? col.bid : id;
        log.push({ t: e.type, tag: e.target && e.target.tag, id, bid, frame: e.frame });
      }
    };
    let frames = 0, cue = 0, wallAt = -1, contact = null, lostAt = -1;
    for (; frames < 300; frames++) {
      G.test.step(1 / 60, 1);
      take();
      const rope = G.P.ropes.find((r) => r.state === "attached");
      if (rope && !contact) {
        const c = G.city.colliders[rope.target.id], a = rope.anchor;
        const onFace = c?.type === "box" && c.tag === "building" && Math.abs(a.x - c.minX) < 0.01 &&
          a.y >= c.minY && a.y <= c.maxY && a.z >= c.minZ && a.z <= c.maxZ;
        contact = { id: rope.target.id, ...a, onFace };
      }
      if (contact && lostAt < 0 && (!rope || rope.target.id !== contact.id ||
          Math.hypot(rope.anchor.x - contact.x, rope.anchor.y - contact.y, rope.anchor.z - contact.z) > 0.01)) lostAt = frames;
      const act = G.test.action();
      if (act.cueAir[0] || act.cueAir[1]) cue++;
      if (G.P.wall && wallAt < 0) wallAt = frames;
    }
    const still = G.P.ropes.some((r) => r.state === "attached");
    G.test.render(0);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE" }));
    const attaches = log.filter((e) => e.t === "attach");
    const first = attaches[0] || null;
    return {
      frames, cue, wallAt, first, still, contact, lostAt,
      detaches: log.filter((e) => e.t === "detach").length,
      buildings: new Set(attaches.filter((e) => e.tag === "building").map((e) => e.id)).size,
      ups: log.filter((e) => e.t === "input").length,
      drys: log.filter((e) => e.t === "dry").length,
      fires: log.filter((e) => e.t === "fire").length,
      log: log.slice(0, 14),
      air: !G.P.onGround, wall: !!G.P.wall,
      y: +G.P.pos.y.toFixed(1),
    };
  });
  await page.screenshot({ path: out + "/chain.png" });
  console.log("chain", JSON.stringify({ frames: held.frames, cue: held.cue, wallAt: held.wallAt, first: held.first, still: held.still, fires: held.fires, y: held.y, log: held.log }));
  check(held.first?.tag === "building" && held.contact?.onFace && held.lostAt < 0 && held.still && held.detaches === 0 && held.fires === 1 && held.wallAt < 0, "holding E keeps one rope fixed to the building face for five seconds", held);
  check(held.ups === 0 && held.drys === 0, "a held rope does not dry-fire and does not take a second press", held);

  await page.keyboard.up("KeyE");
  await page.evaluate(() => G.test.step(1 / 60, 5));
  await approach();
  await page.keyboard.down("KeyE");
  const letGo = await page.evaluate(() => {
    let n = 0;
    for (; n < 90 && !G.P.ropes.some((r) => r.state === "attached"); n++) G.test.step(1 / 60, 1);
    const attached = G.P.ropes.some((r) => r.state === "attached");
    const cue = !!G.test.action().cueAir[0] || !!G.test.action().cueAir[1];
    return { n, attached, cue };
  });
  await page.keyboard.up("KeyE");
  const after = await page.evaluate((letGo) => {
    const mark = G.test.events().length;
    G.test.step(1 / 60, 45);
    const ev = G.test.events().slice(mark);
    return {
      attached: letGo.attached, cue: letGo.cue,
      fires: ev.filter((e) => e.type === "fire").length,
      idle: G.test.state().ropes.every((r) => r.state === "idle"),
    };
  }, letGo);
  check(after.attached && after.idle && after.fires === 0, "letting E up lets the rope go and does not catch another building", after);

  await page.mouse.move(640, 400);
  await page.keyboard.up("KeyE");
  const water = await page.evaluate(() => {
    // Start high enough to remain airborne for all four seconds, beyond the shore's reach.
    G.test.teleport(0, 180, 400);
    G.rigYaw = Math.PI; G.desktop.level(0); G.flatcam.reset(G.rigYaw);
    G.P.onGround = false; G.P.wall = null;
    G.P.vel.x = 0; G.P.vel.y = 0; G.P.vel.z = 16;
    G.test.step(1 / 60, 5);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
    const mark = G.frame;
    let active = 0;
    for (let n = 0; n < 240; n++) {
      G.test.step(1 / 60, 1);
      if (G.P.ropes.some((r) => r.state !== "idle")) active++;
    }
    const events = G.test.events().filter((e) => e.frame > mark);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE" }));
    G.test.render(0);
    return { active, dead: G.P.dead, dry: events.filter((e) => e.type === "dry").length,
      fires: events.filter((e) => e.type === "fire" || e.type === "attach").length, y: G.P.pos.y };
  });
  await page.screenshot({ path: out + "/water.png" });
  console.log("water", JSON.stringify(water));
  check(!water.dead && water.y > 0 && water.y < 150 && !water.active && !water.fires && water.dry === 1,
    "one held press over open water misses once and leaves both hands free as the player falls", water);
  check(page.errors.length === 0, "no page errors", page.errors);
} catch (e) {
  check(false, "the hold-chain run threw", e.stack || String(e));
} finally {
  await close();
  done();
}
