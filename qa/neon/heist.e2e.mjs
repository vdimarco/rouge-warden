// Neon Stack heist in a browser: the title card, the hack, the alarm and its gate light, a catch, shards, medals,
// restart, sound and mute, and the autopilot playing whole runs.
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

async function open(w, h, seed) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.addInitScript(() => { try { localStorage.removeItem("neon-stack-best"); localStorage.removeItem("neon-stack-muted"); } catch {} });
  await page.goto(GAME + "?seed=" + seed);
  // Do not call __test.ready(): any call other than heist*, hud, state and roofs switches the heist off.
  await page.waitForFunction(() => window.__test && __test.hud && !document.querySelector("#title").hidden, null, { timeout: 90000 });
  return { ctx, page, errs };
}
const H = (page) => page.evaluate(() => __test.heist());

for (const [w, h] of [[390, 844], [1280, 800]]) {
  console.log(w + " × " + h);
  const { ctx, page, errs } = await open(w, h, 7);
  const tag = String(w);

  // title card
  const title = await page.evaluate(() => ({ text: document.querySelector("#title").innerText, hud: __test.hud() }));
  check(/NEON STACK/.test(title.text) && /drop in/.test(title.text) && /Gold: all 3 ◆ and under 7\.5 s/.test(title.text), tag + " the title card names the game, the gold time and how to drop in");
  check(title.hud === "", tag + " no HUD line behind the title card");
  await shot(page, "heist-" + tag + "-title");
  const medals = await page.evaluate(() => __test.heistMedals());
  check(medals.map((m) => m.name).join() === "gold,silver,bronze" && medals[0].shards === 3 && medals[0].t < medals[1].t && medals[2].t === null, tag + " gold needs 3 shards and the fastest time, bronze any finish (" + medals.map((m) => m.name + " " + (m.t ?? "any") + "/" + m.shards).join(", ") + ")");

  // sound: nothing before a gesture, then a running context; the button mutes and says so
  let snd = await page.evaluate(() => __test.heistSound());
  check(!snd.started, tag + " no sound before the first press");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  snd = await page.evaluate(() => __test.heistSound());
  check(snd.started && snd.state === "running", tag + " Enter drops in and starts the sound (" + snd.state + ")");
  check(await page.locator("#title").isHidden(), tag + " the title card hides after dropping in");
  await page.locator("#mute").click();
  snd = await page.evaluate(() => ({ ...__test.heistSound(), label: document.querySelector("#mute").textContent, pressed: document.querySelector("#mute").getAttribute("aria-pressed") }));
  check(snd.muted && snd.label === "Sound off" && snd.pressed === "true", tag + " the sound button mutes (" + snd.label + ")");
  await page.keyboard.press("Enter");
  snd = await page.evaluate(() => ({ ...__test.heistSound(), focus: document.activeElement && document.activeElement.id }));
  check(snd.muted && snd.focus !== "mute", tag + " after a mute click, Enter does not press the button again (muted " + snd.muted + ", focus " + (snd.focus || "body") + ")");
  await page.keyboard.down("m");
  await page.keyboard.down("m");
  await page.keyboard.down("m");
  await page.keyboard.up("m");
  snd = await page.evaluate(() => __test.heistSound());
  check(!snd.muted, tag + " M unmutes once, however long it is held");

  await page.evaluate(() => { __test.heistOn(); __test.heistSweep(3.5, true); });
  await page.waitForTimeout(300);
  let hud = await page.evaluate(() => __test.hud());
  check(/◇◇◇/.test(hud) && /Hack the terminal/.test(hud), tag + " the HUD shows three empty shards and the first goal (" + hud.replace("\n", " / ") + ")");
  // the lights' reach, sampled over 300 s: the waiting places are out of reach, the curbs are not, the gate holds the alley
  const reach = await page.evaluate(() => ({ r: __test.heistCatchR(), pts: __test.heistReach([[2.5, 0.95], [2.5, 5.2], [0.5, 4.5], [1.5, 2.5], [0.5, 2.5], [4.5, 4.5], [2.05, 3.0], [3.95, 3.0], [2.5, 4.5], [2.5, 3.5], [1.5, 4.5]]) }));
  const at = (x, y) => reach.pts.find((p) => p.x === x && p.y === y);
  const safeStreet = [[2.5, 0.95], [2.5, 5.2], [0.5, 4.5], [1.5, 2.5], [0.5, 2.5], [4.5, 4.5]].every(([x, y]) => at(x, y).street > reach.r);
  check(safeStreet, tag + " the street light never reaches the hack zone, the spawn, the exit or the side-alley tiles (" + [[2.5, 0.95], [2.5, 5.2], [0.5, 4.5], [1.5, 2.5]].map(([x, y]) => at(x, y).street).join(", ") + ")");
  check(at(2.05, 3.0).street < reach.r && at(3.95, 3.0).street < reach.r, tag + " the street light reaches both curbs (" + at(2.05, 3.0).street + ", " + at(3.95, 3.0).street + ")");
  check([[2.5, 5.2], [0.5, 4.5], [2.5, 4.5], [2.5, 3.5]].every(([x, y]) => at(x, y).gate > reach.r) && at(1.5, 4.5).gate < reach.r, tag + " the gate light holds the alley and never reaches the spawn, the exit or the street");
  // a route never goes through the corridor machine: the east alley behind it has no path
  const blocked = await page.evaluate(async () => {
    const a = { ...__test.heist() };
    const before = __test.state().player;
    __test.heistGo(5.5, 2.5);
    await new Promise((r) => setTimeout(r, 600));
    const after = __test.state().player;
    return Math.hypot(after.x - before.x, after.y - before.y);
  });
  check(blocked < 0.01, tag + " a tap behind the machine finds no path through it (moved " + blocked.toFixed(2) + ")");
  const shardsOk = await page.evaluate(() => __test.heistShards().every((s) => !(s.x === 5.5 && s.y === 2.5)));
  check(shardsOk, tag + " no shard sits behind the machine");
  const budget = await page.evaluate(() => { const s = __test.state(); return { draws: s.drawCalls, slices: s.slices, grade: s.grade, on: __test.heist().on }; });
  check(budget.grade === 1, tag + " playing draws the night grade");
  check(budget.on && budget.draws === 3 && budget.slices <= 900, tag + " with the heist on: " + budget.draws + " draws, " + budget.slices + " slices");
  await shot(page, "heist-" + tag + "-start");

  // hack: the doors open, the alarm starts and the gate light comes on
  const term = await page.evaluate(() => __test.heist().terminal);
  await page.evaluate((t) => __test.heistGo(t.x, t.y), term);
  await page.waitForFunction(() => __test.heist().phase === "exit" || __test.heist().spotted > 0, null, { timeout: 60000 });
  let st = await H(page);
  check(st.phase === "exit" && st.spotted === 0, tag + " standing at the terminal hacks it (phase " + st.phase + ", spotted " + st.spotted + ")");
  hud = await page.evaluate(() => __test.hud());
  check(/ALARM/.test(hud), tag + " the HUD raises the alarm (" + hud.replace("\n", " / ") + ")");
  const lights = await page.evaluate(() => __test.heistLights().length);
  check(lights === 2, tag + " the alarm adds the gate light (" + lights + " lights)");
  snd = await page.evaluate(() => __test.heistSound());
  check(snd.siren, tag + " the siren plays during the alarm");
  check(st.started && st.t > 0, tag + " the run clock started on the first step (" + st.t.toFixed(1) + " s)");
  await page.waitForTimeout(250);
  await shot(page, "heist-" + tag + "-alarm");

  // a catch by the street light: hit-stop, spotted, back at the start, the terminal stays hacked
  await page.evaluate(() => { __test.heistSweep(2.2575, true); __test.heistGate(0, true); __test.heistGo(2.5, 4.5); });
  await page.waitForFunction(() => __test.heist().spotted > 0, null, { timeout: 60000 }).catch(() => {});
  st = await H(page);
  check(st.spotted === 1 && (st.stop > 0 || st.caught > 0), tag + " walking into the street light is spotted (spotted " + st.spotted + ")");
  hud = await page.evaluate(() => __test.hud());
  check(/Spotted/.test(hud), tag + " the HUD says spotted");
  await shot(page, "heist-" + tag + "-spotted");
  await page.waitForFunction(() => __test.heist().caught === 0 && __test.heist().stop === 0, null, { timeout: 30000 });
  st = await H(page);
  check(st.phase === "exit", tag + " the terminal stays hacked after a catch (" + st.phase + ")");

  // the gate light: pinned across the alley, it catches the runner on the way to the exit
  await page.evaluate(() => { __test.heistSweep(3.5, true); __test.heistGate(0.9, true); const e = __test.heist().exit; __test.heistGo(e.x, e.y); });
  await page.waitForFunction(() => __test.heist().spotted > 1 || __test.heist().phase === "done", null, { timeout: 60000 });
  st = await H(page);
  check(st.spotted === 2 && st.phase === "exit", tag + " the gate light guards the alley (spotted " + st.spotted + ", " + st.phase + ")");
  await page.waitForFunction(() => __test.heist().caught === 0 && __test.heist().stop === 0, null, { timeout: 30000 });

  // gate up: walk out with a press held across the finish
  await page.evaluate(() => { __test.heistGate(0, true); });
  const exit = await page.evaluate(() => __test.heist().exit);
  const box = await page.locator("canvas").boundingBox();
  const mid = [box.x + box.width / 2, box.y + box.height * 0.8];
  await page.mouse.move(mid[0], mid[1]);
  await page.mouse.down();
  await page.evaluate((e) => __test.heistGo(e.x, e.y), exit);
  await page.waitForFunction(() => __test.heist().phase === "done" || __test.heist().spotted > 2, null, { timeout: 60000 });
  st = await H(page);
  check(st.phase === "done", tag + " reaching the open exit ends the run (" + st.phase + ")");
  hud = await page.evaluate(() => __test.hud());
  check(/Out in \d+:\d\d\.\d/.test(hud) && /Best \d+:\d\d\.\d/.test(hud), tag + " the HUD shows the time and the best (" + hud.replace("\n", " / ") + ")");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("neon-stack-best") || "null"));
  check(!!saved && Math.abs(saved.t - st.final) < 0.01 && saved.m === st.medal, tag + " the best run is saved (" + JSON.stringify(saved) + ")");
  check(st.got.length < 3 ? st.medal !== "gold" : true, tag + " no gold without all three shards (" + st.got.length + "◆, " + st.medal + ")");
  check(Math.abs(st.final - Math.max(0, Math.round((st.last - 2 * st.got.length) * 10) / 10)) < 0.001, tag + " the final time is the run time less 2 s a shard (" + st.last.toFixed(1) + " − " + st.got.length + "◆ = " + st.final.toFixed(1) + ")");
  snd = await page.evaluate(() => __test.heistSound());
  check(!snd.siren, tag + " the siren stops at the exit");
  await shot(page, "heist-" + tag + "-done");
  await page.mouse.up();
  await page.waitForTimeout(200);
  st = await H(page);
  check(st.phase === "done", tag + " a press held across the finish does not restart on release (" + st.phase + ")");
  if (w >= 800) {
    await page.mouse.click(mid[0], mid[1], { button: "right" });
    await page.waitForTimeout(200);
    st = await H(page);
    check(st.phase === "done", tag + " a right click does not restart on desktop (" + st.phase + ")");
    await page.keyboard.press("r");
  } else {
    await page.mouse.click(mid[0], mid[1]);
  }
  await page.waitForTimeout(200);
  st = await H(page);
  check(st.phase === "terminal" && st.t === 0 && !st.started && st.got.length === 0, tag + " " + (w >= 800 ? "R" : "a tap") + " starts a new run with the shards back (" + st.phase + ")");

  // the autopilot plays a whole run with the lights moving
  await page.evaluate(() => { __test.heistUnpin(); __test.heistAuto(true); });
  await page.waitForFunction(() => __test.heist().phase === "done", null, { timeout: 240000, polling: 500 }).catch(() => {});
  st = await H(page);
  check(st.phase === "done" && (st.medal === "gold" || st.medal === "silver"), tag + " the autopilot finishes a run with gold or silver (" + st.phase + ", " + st.last.toFixed(1) + " s, " + st.got.length + "◆, final " + st.final.toFixed(1) + ", " + (st.medal || "none") + ", spotted " + st.spotted + ")");
  check(st.got.length === 3, tag + " the autopilot collects all three shards (" + st.got.length + ")");

  // the outer ring sits back: filler roofs read darker than the block's tallest roof
  const roofs = await page.evaluate(() => {
    const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    const v = __test.view();
    const r = __test.roofs();
    const at = (p) => { const q = __test.project(p.x, p.y, p.z); const x = Math.round(q.x), y = Math.round(q.y); return x >= 0 && y >= 0 && x < v.artW && y < v.artH ? lum(__test.pixel(x, y)) : null; };
    const pts = [[0, 0], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]].map(([dx, dy]) => at({ ...r.block, x: r.block.x + dx, y: r.block.y + dy })).filter((x) => x != null).sort((a, b) => a - b);
    const block = pts.length ? pts[Math.floor(pts.length / 2)] : null;
    const fill = r.fillers.map(at).filter((x) => x != null).sort((a, b) => a - b);
    return { block, n: fill.length, median: fill.length ? fill[Math.floor(fill.length / 2)] : null };
  });
  check(roofs.block != null && roofs.n > 0 && roofs.median < roofs.block, tag + " graded: filler roofs read darker than the block roof (median " + (roofs.median ?? "-") + " of " + roofs.n + " vs " + (roofs.block ?? "-") + ")");
  // a scene check switches the heist off: the HUD and the title hide
  await page.evaluate(() => __test.ready());
  await page.waitForTimeout(200);
  const on = await page.evaluate(() => __test.heist().on);
  check(!on && !(await page.locator("#hud").isVisible()), tag + " a scene check turns the heist and its HUD off");
  // graded while playing, the base palette in scene-check mode
  const grade = await page.evaluate(() => __test.state().grade);
  check(grade === 0, tag + " scene-check mode draws the base palette (grade " + grade + ")");

  check(errs.length === 0, tag + " no page errors " + errs.slice(0, 2).join(" | "));
  await ctx.close();
}

// the autopilot on more seeds: every run finishes inside the bronze time
const finals = [];
for (const seed of [2, 4]) {
  const { ctx, page, errs } = await open(390, 844, seed);
  await page.keyboard.press("Enter");
  await page.evaluate(() => { __test.heistOn(); __test.heistAuto(true); });
  await page.waitForFunction(() => __test.heist().phase === "done", null, { timeout: 240000, polling: 500 }).catch(() => {});
  const st = await H(page);
  finals.push(st.final);
  check(st.phase === "done" && st.got.length === 3 && (st.medal === "gold" || st.medal === "silver"), "seed " + seed + " autopilot " + st.phase + " in " + st.last.toFixed(1) + " s, final " + st.final.toFixed(1) + " (" + (st.medal || "none") + ", spotted " + st.spotted + ")");
  check(errs.length === 0, "seed " + seed + " no page errors " + errs.slice(0, 2).join(" | "));
  await ctx.close();
}
await browser.close();
if (failed) { console.log("FAIL " + failed); process.exit(1); }
console.log("PASS neon stack heist");
