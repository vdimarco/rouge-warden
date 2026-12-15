// Two staged Gauntlet attempts per layout. The fixed-step bot assists
// facing and movement, and uses the attack hook on the phone layout.
// Timings describe this simulation harness only. Capture real frame
// pacing and touch input separately with the live animation loop.
// VR_GPU=1 SHOTS=/tmp/swing-qa node qa/vr/gauntlet.e2e.mjs
import { SAVE_KEY } from "../../public/vr/js/config.js";
import { mkdir, writeFile } from "node:fs/promises";
import { newPage, open, close, checker, watchdog, SHOTS } from "./lib.mjs";

const { check, done, fails } = checker("gauntlet");
watchdog(1500000, "gauntlet");
const out = SHOTS || "/tmp/swing-qa";
await mkdir(out, { recursive: true });
const quiet = () => {
  window.AudioContext = window.webkitAudioContext = undefined;
  Object.defineProperty(navigator, "getGamepads", { value: () => [] });
  // Combat takes a random function during boot. Start its seeded sequence
  // only after the animation loop stops, independent of asset load time.
  const random = Math.random;
  let seed;
  window.seedFight = n => { seed = n; };
  Math.random = () => {
    if (seed === undefined) return random();
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
};
const SETUP = () => {
  window.QA = {
    step(n = 1) { G.test.step(1 / 60, n); },
    key(code, on) { window.dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { code })); },
    tap(code) { QA.key(code, true); QA.step(1); QA.key(code, false); QA.step(1); },
    act: () => G.test.action(),
    live: () => G.combat.group("job").filter(g => G.combat.alive(g)),
    // fadeMove resolves the teleport in a promise after the fade-out.
    // Let that run before advancing the fade-in and checking the arena.
    async settle() { QA.step(30); await Promise.resolve(); QA.step(30); },
    face(g) { const yaw = Math.atan2(-(g.x - G.P.pos.x), -(g.z - G.P.pos.z)); G.rigYaw = yaw; G.flatcam.reset(yaw); G.hero.setYaw(yaw); },
    // Each decision can advance several fixed steps. Stop at the stamp
    // so that a successful round cannot carry over to the next one.
    fight(n, react = 14) {
      const C = G.combat, did = { dodge: 0, finish: 0, press: 0 };
      let seen = "", at = 0, walking = false;
      for (let i = 0; i < n; i++) {
        if (G.jobs.active?.type !== "gauntlet" || G.jobs.active.data.rest > 0) break;
        const h = { x: G.P.pos.x, y: G.P.pos.y, z: G.P.pos.z, yaw: G.hero.yaw };
        const th = C.threat(h), key = th ? th.id + ":" + (th.charge ? th.state : "") : "";
        if (key !== seen) { seen = key; at = i + react; }
        const live = QA.live();
        if (th && i >= at && !(th.charge && th.state === "windup")) { if (walking) { QA.key("KeyW", false); walking = false; } QA.dodge(); did.dodge++; at = i + 30; continue; }
        if (C.focus >= 1 && C.inReach(h)) {
          if (!G.input.easySwing) { QA.tap("KeyF"); did.finish++; continue; }
          const finish = document.querySelector(".phone-finish:not([hidden])");
          if (finish) { finish.click(); QA.step(2); did.finish++; continue; }
        }
        const g = C.inReach(h);
        if (g) {
          if (walking) { QA.key("KeyW", false); walking = false; }
          QA.face(g); QA.hit(); QA.step(9); did.press++; continue;
        }
        if (live.length) {
          const q = live.reduce((b, c) => (Math.hypot(c.x - h.x, c.z - h.z) < Math.hypot(b.x - h.x, b.z - h.z) ? c : b));
          QA.face(q);
          if (!walking) { QA.key("KeyW", true); walking = true; }
        } else if (walking) { QA.key("KeyW", false); walking = false; }
        QA.step(1);
      }
      if (walking) QA.key("KeyW", false);
      return did;
    },
    // The phone layout dispatches Dodge and invokes the attack hook.
    dodge() { if (!G.input.easySwing) return QA.tap("Space"); const b = document.querySelector("#actTouch .dodge"); if (b && !b.hidden) b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); QA.step(2); },
    hit() { if (G.input.easySwing) { G.test.attack(); QA.step(1); return; } G.test.press(0, true); QA.step(1); G.test.press(0, false); },
    // frames until the Gauntlet's round is n (or it ends)
    untilRound(n, max = 2400) { for (let i = 0; i < max; i++) { const A = G.jobs.active; if (!A || (A.data.round >= n && A.data.rest <= 0)) return i; QA.step(1); } return -1; },
    // the pixels of a box of the canvas, as drawn now
    pixels(x0, y0, w, h) {
      const c = G.renderer.domElement, gl = G.renderer.getContext(), px = new Uint8Array(w * h * 4);
      G.test.render();
      gl.readPixels(x0, c.height - y0 - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    },
    // pixels that turned the telegraph's red from a (before) to b (after)
    redder(a, b) {
      const red = (p, i) => p[i] > 160 && p[i + 1] < 90 && p[i + 2] < 90;
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (red(b, i) && !red(a, i)) n++;
      return n;
    },
  };
};
const report = {
  at: new Date().toISOString(),
  seed: 4711,
  diagnostic: "Host milliseconds per fixed 1/60 s simulation step including bot decisions and excluding sampled renders.",
  layouts: {},
};

async function play(size, tag, init) {
  const from = fails.length;
  const layout = report.layouts[tag] = {
    ok: false, viewport: size, rounds: [],
    inputMode: tag === "phone" ? "Staged phone layout with test attacks and keyboard movement" : "Desktop keyboard and simulated swing presses",
  };
  let page;
  try {
    page = await newPage({ ...size, clear: false }); // fresh context, preserve storage across reload
    await exercise(page, tag, init, layout);
  } catch (e) {
    check(false, tag + " completed both attempts", String(e.stack || e));
  } finally {
    if (page) check(page.errors.length === 0, tag + " had no page errors", page.errors);
    layout.failures = fails.slice(from);
    layout.ok = layout.failures.length === 0;
    await page?.close();
  }
}

async function exercise(page, tag, init, R) {
  await page.addInitScript(quiet);
  if (init) await page.addInitScript(init);
  await open(page, "?nosw&skipintro&gauntlet");
  await page.waitForFunction(() => G.viewDone, null, { timeout: 300000 });
  await page.locator("#playFlat").click();
  await page.waitForFunction(() => G.state === "play", null, { timeout: 120000 });
  await page.evaluate(() => { G.renderer.setAnimationLoop(null); G.test.hold(true); });
  await page.evaluate(SETUP);
  await page.evaluate(seed => window.seedFight(seed), report.seed);
  check(await page.evaluate(() => !!G.input.easySwing) === (tag === "phone"), tag + " uses the intended control layout");
  const shot = async (name) => { await page.evaluate(() => G.test.render()); await page.screenshot({ path: out + "/gauntlet-" + tag + "-" + name + ".png" }); };

  async function start(attempt, label, retry) {
    if (retry) {
      const button = page.locator("#actBanner button");
      attempt.action = tag === "desktop" ? "Enter" : "Retry button click";
      check(await button.isVisible(), label + " offers a rematch immediately");
      if (tag === "desktop") await page.keyboard.press("Enter");
      else await button.click({ timeout: 5000 });
      check(await button.isHidden(), label + " dismisses the rematch button after one activation");
    }
    attempt.start = await page.evaluate(async retry => {
      if (retry) {
        // The last 14.7 ms step rounds opacity to exactly 1 even though
        // the increment is smaller than the remaining distance.
        G.test.step(.03, 9); G.test.step(.0153); G.test.step(.0147);
        await Promise.resolve();
        QA.step(30);
      } else await QA.settle();
      const n = QA.untilRound(1), a = G.test.arena(), h = G.P.pos;
      return { n, fade: G.ui.info().fade.value, job: G.jobs.active?.type, banner: QA.act().hud.banner, ring: QA.act().view.arena,
        live: QA.live().length, bonus: G.save.bonus, best: G.save.best.gauntlet ?? 0,
        distance: Math.hypot(h.x - a.x, h.z - a.z), height: h.y - a.y,
        onRoof: G.P.onGround && QA.live().every(g => Math.abs(g.y - a.y) < .6) };
    }, retry);
    const x = attempt.start;
    check(x.fade === 0, label + " completes the fade back to play", x);
    check(x.job === "gauntlet" && x.n >= 0 && x.distance < 1 && Math.abs(x.height) < 1.5 && x.onRoof,
      label + " starts on the arena roof without a corrective teleport", x);
    check(/ROUND 1/.test(x.banner) && x.live === 3 && x.ring > .5, label + " opens with three goons, banner and painted ring", x);
    check(x.bonus === (retry ? 30 : 0) && x.best === (retry ? 3 : 0), label + " starts with the expected bank and record", x);
  }
  await start(R, tag, false);
  await shot("1-round");

  /* ---- the telegraph: a red outline on a goon who winds up, none when he stands ---- */
  const tele = await page.evaluate(() => {
    const C = G.combat, g = QA.live()[0];
    for (const q of QA.live()) if (q !== g) { q.state = "stagger"; q.t = 99; }
    // the hero at the roof's clear middle, the goon in open view 4 m ahead and to one side (roof clutter never hides him)
    const a = G.test.arena(), yaw = G.rigYaw;
    G.test.teleport(a.x, a.y, a.z); G.flatcam.reset(yaw); G.hero.setYaw(yaw);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    g.x = a.x + fx * 4.2 + fz * 1.3; g.z = a.z + fz * 4.2 - fx * 1.3; g.y = a.y; g.home = { x: g.x, y: g.y, z: g.z };
    QA.step(120); // the round's banner folds away
    const box = () => {
      const v = new G.camera.position.constructor(g.x, g.y + 1, g.z).project(G.camera), c = G.renderer.domElement;
      const cx = Math.round((v.x * 0.5 + 0.5) * c.width), cy = Math.round((0.5 - v.y * 0.5) * c.height), r = Math.round(c.height * 0.16);
      return [Math.max(0, cx - r), Math.max(0, cy - r), Math.min(2 * r, c.width - cx + r), Math.min(2 * r, c.height - cy + r)];
    };
    g.state = "stagger"; g.t = 99; g.flash = 0; QA.step(2);
    // the clock stands still from here (a frame of 0 s refills the figures and moves nothing), so only the wind-up can
    // turn pixels red: the hero's idle, the crowd and the city's flicker stay as they were
    const B = box(), calm = QA.pixels(...B);
    G.test.step(0, 1);
    const still = QA.pixels(...B), noise = QA.redder(calm, still); // what turns red with nothing changed
    g.state = "windup"; g.t = 99; G.test.step(0, 1);
    const turned = QA.redder(still, QA.pixels(...B));
    return { noise, turned, tele: g.tele, box: B };
  });
  R.telegraph = tele;
  check(tele.turned > Math.max(40, tele.noise * 4), tag + ": a goon who winds up shows a red rim", tele);
  await shot("2-telegraph");

  /* ---- the hit flash ---- */
  const flash = await page.evaluate(() => {
    const g = QA.live()[0];
    g.state = "chase"; g.t = 0; g.cool = 99;
    G.test.teleport(g.x + 1.4, g.y, g.z); QA.face(g); QA.step(1);
    QA.hit();
    const f = g.flash;
    QA.step(30);
    for (const q of QA.live()) { q.state = "chase"; q.t = 0; q.cool = 1; }
    return { f, after: g.flash };
  });
  R.flash = flash;
  check(flash.f > 0.5 && flash.after === 0, tag + ": a goon hit flashes white, then the colour comes back", flash);

  async function fight(attempt, label, target) {
    // Expected totals are independent of the game's payout function.
    const pay = [0, 5, 15, 30], crew = [0, 3, 4, 6, 7];
    for (let n = 1; n <= target; n++) {
      const result = await page.evaluate(n => {
        const job = G.jobs.active, initial = G.frame, before = G.combat.stats.kos;
        const did = { dodge: 0, finish: 0, press: 0 };
        let elapsedMs = 0, renderSamples = 0;
        for (let k = 0; k < 40 && job && G.jobs.active === job && job.data.cleared < n; k++) {
          const t0 = performance.now();
          const actions = QA.fight(60);
          elapsedMs += performance.now() - t0;
          for (const key in did) did[key] += actions[key];
          if (k % 4 === 0) { G.test.render(); renderSamples++; }
        }
        const steps = G.frame - initial;
        const cleared = job?.type === "gauntlet" && G.jobs.active === job && job.data.round === n &&
          job.data.cleared === n && job.data.rest > 0 && QA.live().length === 0;
        return { n, cleared, steps, did, hp: G.combat.hp, banner: QA.act().hud.banner, stats: G.combat.info().stats,
          defeated: G.combat.stats.kos - before, reward: job?.reward,
          inFlight: G.combat.group("job").filter(g => g.state === "pulled").length,
          diagnostic: { elapsedMs: +elapsedMs.toFixed(2), msPerStep: steps ? +(elapsedMs / steps).toFixed(4) : null, renderSamples } };
      }, n);
      attempt.rounds.push(result);
      result.ok = check(result.cleared && result.steps > 0 && result.did.press > 0 &&
        result.inFlight === 0 && result.defeated === crew[n] && result.reward === pay[n] &&
        result.banner.includes("CLEARED!ROUND " + n + " · " + pay[n] + " LOONIES"),
        label + " clears round " + n + " and shows the correct running reward", result);
      if (!result.cleared) break;
      if (n === 1 && target === 3) await shot("3-cleared");
      result.next = await page.evaluate(n => {
        const steps = QA.untilRound(n + 1);
        return { steps, round: G.jobs.active?.data.round, banner: QA.act().hud.banner, ring: QA.act().view.arena,
          live: QA.live().length, brutes: QA.live().filter(g => g.brute).length };
      }, n);
      const next = result.next;
      check(next.steps >= 0 && next.round === n + 1 && next.live === crew[n + 1] && next.banner.includes("ROUND " + (n + 1)),
        label + " advances to round " + (n + 1), next);
      if (n === 2) {
        check(next.brutes === 1, label + " brings a brute into round 3", next);
        await shot("4-brute");
        R.clip = await page.evaluate(() => {
          const b = QA.live().find(g => g.brute);
          if (!b) return null;
          G.test.teleport(b.x + 6, b.y, b.z); QA.face(b);
          b.state = "windup"; b.charge = true; b.t = .05; b.cool = 0; b.pose = 16; QA.step(8);
          return { loaded: G.figures.info().clip, pose: b.pose, phase: +b.poseT.toFixed(2) };
        });
        await shot("5-charge");
        check(R.clip?.loaded >= 2 && R.clip.pose === 16 && R.clip.phase > 1,
          label + " plays the baked MotionBricks charge clip", R.clip);
      }
    }
    check(attempt.rounds.length === target && attempt.rounds.every(r => r.ok),
      label + " completed the expected round count (" + target + ")", attempt.rounds.map(r => r.ok));

    // Stage only the loss. The next wave must be present and deliver the
    // knockout through combat. Missing enemies must not be substituted.
    const end = attempt.end = await page.evaluate(key => {
      const job = G.jobs.active, cleared = job?.data.cleared;
      const before = G.save.bonus, ko = G.combat.stats.knockouts;
      if (job?.type === "gauntlet" && QA.live().length) G.combat.hp = 1;
      for (let i = 0; i < 600 && G.jobs.active; i++) QA.step();
      const stored = JSON.parse(localStorage.getItem(key));
      return { cleared, active: !!G.jobs.active, knockout: G.combat.stats.knockouts === ko + 1,
        payout: G.save.bonus - before, best: G.save.best.gauntlet, bonus: G.save.bonus, banner: QA.act().hud.banner,
        savedBest: stored?.best?.gauntlet, savedBonus: stored?.bonus, done: stored?.jobs?.done?.gauntlet };
    }, SAVE_KEY);
    const total = attempt.start.bonus + pay[target];
    end.ok = check(end.knockout && !end.active && end.cleared === target &&
      end.banner.startsWith(target === 3 ? "3 ROUNDSNEW BEST!" : "1 ROUNDBEST 3") &&
      end.banner.includes("+" + pay[target] + " LOONIES") && end.payout === pay[target] && end.bonus === total &&
      end.savedBonus === total && end.done === (target === 3 ? 1 : 2) && end.best === 3 && end.savedBest === 3,
      label + " knockout awards exactly " + pay[target] + " Loonies and saves the three-round record", end);
  }
  await fight(R, tag, 3);
  await shot("6-over");
  const from = fails.length;
  R.retry = { rounds: [], ok: false };
  await start(R.retry, tag + " retry", true);
  await fight(R.retry, tag + " retry", 1);
  R.retry.ok = fails.length === from;
  await shot("7-retry");

  // Check the restored in-memory state as well as the saved bytes.
  await page.reload();
  await page.waitForFunction(() => window.G?.ready);
  R.reload = await page.evaluate(key => {
    const stored = JSON.parse(localStorage.getItem(key));
    return { best: G.save.best.gauntlet, bonus: G.save.bonus, done: G.save.jobs.done.gauntlet,
      savedBest: stored?.best?.gauntlet, savedBonus: stored?.bonus };
  }, SAVE_KEY);
  const s = R.reload;
  s.ok = check(s.best === 3 && s.savedBest === 3 && s.bonus === 35 && s.savedBonus === 35 && s.done === 2,
    tag + " restores both payouts and the higher record on reload", s);
}

try {
  await play({ width: 960, height: 540 }, "desktop");
  await play({ width: 390, height: 844 }, "phone", () => {
    Object.defineProperty(navigator, "maxTouchPoints", { get: () => 5 });
    if (window.DeviceOrientationEvent) window.DeviceOrientationEvent.requestPermission = () => Promise.resolve("denied");
    if (window.DeviceMotionEvent) window.DeviceMotionEvent.requestPermission = () => Promise.resolve("denied");
  });
} finally {
  report.ok = report.layouts.desktop?.ok === true && report.layouts.phone?.ok === true;
  await writeFile(out + "/gauntlet-report.json", JSON.stringify(report, null, 2));
  console.log("report: " + out + "/gauntlet-report.json");
  await close();
}
done();
