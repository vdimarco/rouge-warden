// Neon Stack heist in a browser: the title card and its job picker, what the player can see (the runner, the
// lights, the goal) at every camera turn, the detection meter, shards, the hack and its checkpoint, the dash,
// escaping, stars and saved progress, the result card, sound and mute, phone and short-window layouts, and the
// autopilot clearing all five jobs with three stars.
// The site must be served (python3 -m http.server 8765 --bind 127.0.0.1 --directory public).
// NODE_PATH=qa/browser/node_modules node qa/neon/heist.e2e.mjs   (URL=... for another port, SHOTS=/dir saves pictures)
import fs from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const GAME = process.env.URL || "http://127.0.0.1:8765/neon-stack/";
const SHOTS = process.env.SHOTS || "";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const exe = process.env.CHROME || "/usr/local/bin/chrome";
let failed = 0;
const check = (ok, msg) => { console.log((ok ? "  ok   " : "  FAIL ") + msg); if (!ok) failed++; };
const browser = await chromium.launch({
  executablePath: fs.existsSync(exe) ? exe : undefined,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"],
});
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

async function open(w, h, { touch = false, keepProgress = false, ctx: reuse = null } = {}) {
  const ctx = reuse || await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  if (!keepProgress) {
    await page.addInitScript(() => {
      try { for (const k of ["neon-stack-jobs", "neon-stack-last", "neon-stack-muted"]) localStorage.removeItem(k); } catch {}
    });
  }
  await page.goto(GAME);
  // __test.ready() is a scene check and switches the heist off; heist checks wait on heistReady().
  await page.waitForFunction(() => window.__test && __test.heistReady(), null, { timeout: 90000 });
  return { ctx, page, errs };
}
const H = (page) => page.evaluate(() => __test.heist());
const until = (page, fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 50 }).then(() => true).catch(() => false);
// Art-buffer pixels near world points (world units): does any match the colour test? Read from the drawn frame.
async function seen(page, pts, test, frames = 3) {
  for (let f = 0; f < frames; f++) {
    const hit = await page.evaluate(([pts, test]) => {
      const v = __test.view();
      const ok = new Function("c", "return " + test);
      for (const [x, y, z] of pts) {
        const q = __test.project(x / 32, y / 32, z || 0);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const px = Math.round(q.x) + dx, py = Math.round(q.y) + dy;
          if (px < 0 || py < 0 || px >= v.artW || py >= v.artH) continue;
          if (ok(__test.pixel(px, py))) return true;
        }
      }
      return false;
    }, [pts, test]);
    if (hit) return true;
    await page.waitForTimeout(80);
  }
  return false;
}
const CYAN = "c[0] < 140 && c[1] > 170 && c[2] > 170";
const BRIGHT = "c[0] > 190 && c[1] > 200 && c[2] > 210";
const AMBER = "c[0] > 220 && c[1] > 150 && c[1] < 215 && c[2] < 120";
const LIME = "c[0] > 150 && c[1] > 210 && c[2] < 120";
const T = 32;
const ring = (x, y, r, z = 0.33, n = 12) => Array.from({ length: n }, (_, i) => [(x + Math.cos(i / n * 6.283) * r) * T, (y + Math.sin(i / n * 6.283) * r) * T, z]);
const inView = async (page, sel) => page.evaluate((sel) => {
  const el = document.querySelector(sel);
  if (!el || el.hidden) return null;
  const r = el.getBoundingClientRect();
  return { ok: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, w: r.width, h: r.height };
}, sel);
const minButton = (page, sel) => page.evaluate((sel) => Math.min(...[...document.querySelectorAll(sel)].filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); })), sel);
const place = (page, x, y) => page.evaluate(([x, y]) => __test.heistPlace(x, y), [x, y]);

// ---------------------------------------------------------------- desktop: the whole loop
{
  console.log("1280 × 800");
  const { ctx, page, errs } = await open(1280, 800);
  const tag = "desk";
  check(await page.locator("#title").isVisible(), tag + " the title card shows on load");
  const card = await page.evaluate(() => ({
    h1: document.querySelector("#title h1").textContent,
    goal: document.querySelector("#title .goal").textContent,
    legend: document.querySelectorAll("#title .legend span").length,
    job: document.querySelector("#title .job").textContent,
    total: document.querySelector("#title .total").textContent,
    start: document.querySelector("#title .start").disabled,
  }));
  check(card.h1 === "NEON STACK" && /Hack the terminal/.test(card.goal), tag + " the card says what to do: " + card.goal);
  check(card.legend === 5, tag + " the legend names you, terminal, exit, shards and searchlight (" + card.legend + ")");
  check(card.job === "Job 1 of 5 · First Job" && card.total === "Stars 0 / 15" && !card.start, tag + " job 1 is picked and open: " + card.job + " · " + card.total);
  check((await minButton(page, "#title button")) >= 44, tag + " title buttons are at least 44 px");
  await shot(page, "desk-title");
  // job 2 is locked until job 1 is escaped
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(80);
  const locked = await page.evaluate(() => ({ job: document.querySelector("#title .job").textContent, stars: document.querySelector("#title .stars").textContent, start: document.querySelector("#title .start").disabled }));
  check(/Job 2/.test(locked.job) && locked.stars === "Locked" && locked.start, tag + " job 2 shows locked: " + locked.job + " · " + locked.stars);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(100);
  let st = await H(page);
  check(st.attract === true, tag + " Enter on a locked job does not start it");
  check((await page.evaluate(() => __test.heistSound())).started, tag + " the first key starts the sound");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  st = await H(page);
  check(!st.attract && st.job === 0 && st.phase === "terminal", tag + " Enter starts job 1");
  const hud = await page.evaluate(() => __test.hud());
  check(/Job 1 · First Job/.test(hud) && /par 0:13\.0/.test(hud) && /Hack the terminal/.test(hud), tag + " the HUD names the job, the par and the next step: " + hud.replace(/\s+/g, " "));
  check(!(await page.locator("#title").isVisible()), tag + " the title card hides in play");
  check((await page.evaluate(() => __test.state().grade)) === 1, tag + " play draws the night grade");

  // sound and mute
  await page.locator("#mute").click();
  check((await page.evaluate(() => __test.heistSound())).muted, tag + " the sound button mutes");
  await page.keyboard.down("m");
  await page.waitForTimeout(400);
  await page.keyboard.up("m");
  check(!(await page.evaluate(() => __test.heistSound())).muted, tag + " holding M toggles once");

  // what the player can see: the runner's ring, the light's catch ring and the goal, at four camera turns
  await page.evaluate(() => __test.heistPin(0));
  for (let turn = 0; turn < 4; turn++) {
    await page.waitForTimeout(150);
    const s = await H(page);
    const L = (await page.evaluate(() => __test.heistLights()))[0];
    const yaw = Math.round(await page.evaluate(() => __test.state().yaw));
    check(await seen(page, ring(s.player.x, s.player.y, 0.4), CYAN), tag + " yaw " + yaw + " the runner's cyan ring is on screen");
    check(await seen(page, ring(L.x, L.y, L.r * 0.93, 0.4), BRIGHT), tag + " yaw " + yaw + " the searchlight's catch ring is on screen");
    check(await seen(page, ring(s.terminal.x, s.terminal.y, 0.4, 0.35), AMBER), tag + " yaw " + yaw + " the terminal's amber ring is on screen");
    if (turn === 0) await shot(page, "desk-play");
    await page.keyboard.down("e");
    await page.waitForTimeout(1000);
    await page.keyboard.up("e");
  }
  // up by the tower, from four turns: nothing hides the runner at the back of the block
  await place(page, 2.5, 1.0);
  for (let turn = 0; turn < 4; turn++) {
    await page.waitForTimeout(150);
    const yaw = Math.round(await page.evaluate(() => __test.state().yaw));
    check(await seen(page, ring(2.5, 1.0, 0.4), CYAN), tag + " yaw " + yaw + " the runner by the tower is on screen");
    await page.keyboard.down("e");
    await page.waitForTimeout(1000);
    await page.keyboard.up("e");
  }

  // detection: a light needs time to catch, and a meter shows it filling
  await page.evaluate(() => { __test.heistOn(0); __test.heistPin(0); });
  const L0 = (await page.evaluate(() => __test.heistLights()))[0];
  await place(page, L0.x, L0.y);
  await until(page, () => __test.heist().sus > 0.15, null, 3000);
  st = await H(page);
  check(st.sus > 0.15 && st.sus < 1 && st.caught <= 0, tag + " standing in the light fills the meter without a catch yet (" + st.sus.toFixed(2) + ")");
  check(await page.locator("#alert").isVisible(), tag + " the ! meter shows over the runner");
  await place(page, 2.5, 4.5);
  check(await until(page, () => __test.heist().sus === 0, null, 3000), tag + " the meter drains out of the light");
  check(await until(page, () => document.querySelector("#alert").hidden, null, 1000), tag + " the ! meter hides when empty");
  // a near miss: just outside the catch ring
  const closesBefore = (await H(page)).closes;
  await place(page, L0.x, L0.y + L0.r + 0.12);
  await until(page, (n) => __test.heist().closes > n, closesBefore, 2000);
  st = await H(page);
  check(st.closes > closesBefore && st.sus === 0, tag + " just outside the ring counts a near miss and fills nothing");
  // caught: hit-stop, a red flash, back to the start
  await place(page, L0.x, L0.y);
  check(await until(page, () => __test.heist().caught > 0, null, 3000), tag + " staying in the light gets the runner caught");
  st = await H(page);
  check(st.spotted === 1 && /Spotted/.test(st.toast), tag + " the catch says so: " + st.toast);
  await shot(page, "desk-caught");
  check(await until(page, () => __test.heist().caught <= 0 && __test.heist().spotted === 1 && __test.heist().pose !== "spotted", null, 4000), tag + " the catch ends");
  st = await H(page);
  check(Math.hypot(st.player.x - st.spawn.x, st.player.y - st.spawn.y) < 0.01, tag + " back to the start before the hack");

  // shard, hack, alarm, checkpoint
  await page.evaluate(() => { __test.heistOn(0); __test.heistPin(2.5); }); // the light at the far end of its swing
  const shards = await page.evaluate(() => __test.heistShards());
  await place(page, shards[2].x, shards[2].y);
  check(await until(page, () => __test.heist().got.length === 1, null, 2000), tag + " walking onto a shard picks it up");
  st = await H(page);
  check(/◆ 1 \/ 3/.test(st.toast), tag + " the shard says so: " + st.toast);
  await place(page, st.terminal.x, st.terminal.y);
  check(await until(page, () => __test.heist().hackT > 0.3, null, 3000), tag + " standing on the terminal hacks it");
  check(/Hacking/.test(await page.evaluate(() => __test.hud())), tag + " the HUD shows the hack bar");
  check(await until(page, () => __test.heist().phase === "exit", null, 4000), tag + " the hack finishes");
  st = await H(page);
  check(/Hacked/.test(st.toast) && (await page.evaluate(() => __test.heistSound())).siren, tag + " the hack says so and the siren starts: " + st.toast);
  check(/Run to the exit/.test(await page.evaluate(() => __test.hud())), tag + " the HUD points at the exit");
  check(await seen(page, ring(st.exit.x, st.exit.y, 0.45, 0.35), LIME), tag + " the exit's green ring is on screen");
  await page.evaluate(() => __test.heistPin(0));
  await place(page, L0.x, L0.y);
  check(await until(page, () => __test.heist().caught > 0, null, 3000), tag + " caught after the hack");
  check(await until(page, () => __test.heist().caught <= 0 && __test.heist().pose !== "spotted", null, 4000), tag + " the catch ends");
  st = await H(page);
  check(Math.hypot(st.player.x - st.terminal.x, st.player.y - st.terminal.y) < 0.01 && st.phase === "exit", tag + " after the hack a catch goes back to the terminal, still hacked");

  // dash: a burst, then a cooldown
  await page.evaluate(() => __test.heistUnpin());
  await place(page, 2.5, 4.5);
  await page.waitForTimeout(1300);
  const d0 = await H(page);
  await page.keyboard.down("d");
  await page.waitForTimeout(60);
  await page.keyboard.press("Shift");
  await page.waitForTimeout(40);
  const d1 = await H(page);
  await page.keyboard.press("Shift");
  await page.waitForTimeout(200);
  await page.keyboard.up("d");
  const d2 = await H(page);
  check(d1.dashes === d0.dashes + 1 && d1.dashCool > 0.5, tag + " Shift dashes and starts the cooldown");
  check(d2.dashes === d1.dashes, tag + " a second dash in the cooldown does nothing");
  // A dash covers more ground than a walk over the same game time.
  const speed = await page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    // Fresh job, lights pinned away from row 2, from the row 2 junction: walking right stays in the alley.
    __test.heistOn(0);
    __test.heistPin(0);
    const run = async (dash) => {
      __test.heistPlace(2.5, 2.5);
      await new Promise((r) => setTimeout(r, 1100));
      dispatchEvent(new KeyboardEvent("keydown", { key: "d" }));
      await frame();
      await frame();
      const a = __test.heist().player, t0 = __test.heist().t;
      if (dash) __test.heistDash();
      for (let n = 0; n < 120 && __test.heist().t - t0 < 0.15; n++) await frame();
      const b = __test.heist().player, t1 = __test.heist().t;
      dispatchEvent(new KeyboardEvent("keyup", { key: "d" }));
      return Math.hypot(b.x - a.x, b.y - a.y) / (t1 - t0);
    };
    return { walk: await run(false), dash: await run(true) };
  });
  check(speed.dash > speed.walk * 1.6, tag + " a dash is much faster than a walk (" + speed.dash.toFixed(1) + " vs " + speed.walk.toFixed(1) + " tiles/s)");

  // escape: stars, the result card, progress. The clock is set, since teleporting does not start it.
  await page.evaluate(() => { __test.heistOn(0); __test.heistPin(2.5); __test.heistClock(6); });
  for (const sp of shards) { await place(page, sp.x, sp.y); await page.waitForTimeout(100); }
  await page.waitForTimeout(100);
  st = await H(page);
  await place(page, st.terminal.x, st.terminal.y);
  await until(page, () => __test.heist().phase === "exit", null, 4000);
  await place(page, st.exit.x, st.exit.y);
  check(await until(page, () => __test.heist().phase === "done", null, 3000), tag + " reaching the exit escapes");
  st = await H(page);
  check(st.stars.join() === "true,true,true" && st.final >= 6 && st.final < st.par, tag + " a run with all shards under par earns three stars (" + st.final + " s, par " + st.par + ", " + st.got.length + " shards)");
  check(await until(page, () => !document.querySelector("#result").hidden, null, 1000), tag + " the result card shows");
  const res = await page.evaluate(() => ({ head: document.querySelector("#result .head").textContent, stars: [...document.querySelectorAll("#result .star")].map((s) => s.textContent), time: document.querySelector("#result .time").textContent }));
  check(/Escaped/.test(res.head) && res.stars.length === 3 && res.stars.every((s) => s.startsWith("★")) && /new best/.test(res.time), tag + " the card lists the stars and a new best: " + res.stars.join(" | ") + " · " + res.time);
  check((await minButton(page, "#result button")) >= 44, tag + " result buttons are at least 44 px");
  await shot(page, "desk-result");
  const prog = await page.evaluate(() => __test.heistProgress());
  check(prog["first-job"] && prog["first-job"].stars.every(Boolean), tag + " the stars are saved");
  // R retries the same job; a slow run without shards earns only the escape star
  await page.waitForTimeout(600);
  await page.keyboard.press("r");
  await page.waitForTimeout(100);
  await page.evaluate(() => { __test.heistPin(2.5); __test.heistClock(20); });
  st = await H(page);
  await place(page, st.terminal.x, st.terminal.y);
  await until(page, () => __test.heist().phase === "exit", null, 4000);
  await place(page, st.exit.x, st.exit.y);
  await until(page, () => __test.heist().phase === "done", null, 3000);
  st = await H(page);
  check(st.stars.join() === "true,false,false", tag + " a slow run without shards earns only the escape star (" + st.final + " s, " + st.stars + ")");
  const kept1 = await page.evaluate(() => __test.heistProgress()["first-job"]);
  check(kept1.stars.every(Boolean) && kept1.t < 20, tag + " a worse run keeps the stars and best time already earned");
  await page.waitForTimeout(600);
  await page.keyboard.press("r");
  await page.waitForTimeout(100);
  st = await H(page);
  check(st.phase === "terminal" && st.job === 0 && !st.attract, tag + " R retries the job");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
  st = await H(page);
  check(st.attract && (await page.locator("#title").isVisible()), tag + " Esc goes back to the job list");
  const title2 = await page.evaluate(() => ({ stars: document.querySelector("#title .stars").textContent, total: document.querySelector("#title .total").textContent }));
  check(/★★★/.test(title2.stars) && title2.total === "Stars 3 / 15", tag + " the card shows the stars earned: " + title2.stars + " · " + title2.total);
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(80);
  check(!(await page.evaluate(() => document.querySelector("#title .start").disabled)), tag + " escaping job 1 opens job 2");
  // Enter on the result card starts the next job
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await page.evaluate(() => __test.heistAuto(true));
  await until(page, () => __test.heist().phase === "done", null, 120000);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(100);
  check((await H(page)).phase === "done", tag + " a key in the first half second does not skip the result card");
  await page.waitForTimeout(600);
  await page.keyboard.press(" ");
  await page.waitForTimeout(100);
  check((await H(page)).phase === "done", tag + " Space (the dash) does not skip the result card");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  st = await H(page);
  check(st.job === 1 && st.phase === "terminal" && !st.attract, tag + " Enter on the result card starts the next job (" + st.name + ")");
  check(errs.length === 0, tag + " no page errors " + errs.slice(0, 2).join(" | "));
  await page.close();

  // progress survives a reload
  const again = await open(1280, 800, { ctx, keepProgress: true });
  const kept = await again.page.evaluate(() => __test.heistProgress());
  check(kept["first-job"] && kept["first-job"].stars.every(Boolean), tag + " progress survives a reload");
  // a scene check turns the heist off: the cards and HUD hide and the base palette draws
  await again.page.evaluate(() => __test.ready());
  await again.page.waitForTimeout(200);
  const off = await again.page.evaluate(() => ({ on: __test.heist().on, grade: __test.state().grade, title: !document.querySelector("#title").hidden }));
  check(!off.on && off.grade === 0 && !off.title, tag + " a scene check turns the heist off and draws the base palette");
  check(again.errs.length === 0, tag + " no page errors after reload " + again.errs.slice(0, 2).join(" | "));
  await ctx.close();
}

// ---------------------------------------------------------------- the autopilot clears every job
{
  console.log("autopilot");
  const { ctx, page, errs } = await open(1280, 800);
  await page.evaluate(() => __test.heistUnlockAll());
  const jobs = await page.evaluate(() => __test.heistJobs());
  check(jobs.length === 5, "five jobs");
  for (let i = 0; i < jobs.length; i++) {
    await page.evaluate((i) => { __test.heistOn(i); __test.heistAuto(true); }, i);
    const done = await until(page, () => __test.heist().phase === "done", null, 120000);
    const st = await H(page);
    check(done && st.stars.every(Boolean) && st.spotted === 0, "job " + (i + 1) + " " + jobs[i].name + ": the autopilot escapes with three stars (" + st.final + " s, par " + st.par + ", spotted " + st.spotted + ")");
  }
  check(errs.length === 0, "autopilot no page errors " + errs.slice(0, 2).join(" | "));
  await ctx.close();
}

// ---------------------------------------------------------------- layouts: phone, small phone, short windows
for (const [w, h, touch] of [[390, 844, true], [320, 568, true], [800, 600, false], [360, 640, true]]) {
  const tag = w + "×" + h;
  console.log(tag);
  const { ctx, page, errs } = await open(w, h, { touch });
  const t = await inView(page, "#title");
  check(t && t.ok, tag + " the title card fits the window (" + (t ? Math.round(t.w) + "×" + Math.round(t.h) : "hidden") + ")");
  check((await minButton(page, "#title button")) >= 44, tag + " title buttons are at least 44 px");
  if (touch) await page.locator("#title .start").tap();
  else await page.locator("#title .start").click();
  await page.waitForTimeout(200);
  const st = await H(page);
  check(!st.attract && st.job === 0, tag + " Start starts job 1");
  const hudBox = await inView(page, "#hud");
  check(hudBox && hudBox.ok, tag + " the HUD fits the window");
  if (touch) {
    const dash = await inView(page, "#dash");
    check(dash && dash.ok && Math.min(dash.w, dash.h) >= 44, tag + " the dash button shows and is at least 44 px");
    const before = (await H(page)).dashes;
    await page.locator("#dash").tap();
    await page.waitForTimeout(80);
    check((await H(page)).dashes === before + 1, tag + " tapping the dash button dashes");
  } else {
    check(!(await page.locator("#dash").isVisible()), tag + " no dash button with a mouse");
  }
  // the runner stays on screen on a narrow screen as it walks the block
  await page.evaluate(() => __test.heistPin(2.5));
  for (const [x, y] of [[2.5, 5.2], [2.5, 0.5], [0.5, 2.5], [5.5, 4.5]]) {
    await place(page, x, y);
    await page.waitForTimeout(150);
    check(await seen(page, ring(x, y, 0.4), CYAN), tag + " runner at " + x + "," + y + " is on screen");
  }
  const sp = (await page.evaluate(() => __test.heistShards())).find((s) => !s.got);
  await place(page, sp.x, sp.y);
  await page.waitForTimeout(150);
  const tb = await inView(page, "#toast");
  check(tb && tb.ok, tag + " a message fits the window");
  await shot(page, "layout-" + w + "x" + h);
  // the result card fits too
  await page.evaluate(() => { __test.heistUnpin(); __test.heistPlace(2.5, 5.2); __test.heistAuto(true); });
  await until(page, () => __test.heist().phase === "done", null, 120000);
  await page.waitForTimeout(150);
  const r = await inView(page, "#result");
  check(r && r.ok, tag + " the result card fits the window");
  check((await minButton(page, "#result button")) >= 44, tag + " result buttons are at least 44 px");
  check(errs.length === 0, tag + " no page errors " + errs.slice(0, 2).join(" | "));
  await ctx.close();
}

await browser.close();
if (failed) { console.log("FAIL " + failed); process.exit(1); }
console.log("PASS neon stack heist");
