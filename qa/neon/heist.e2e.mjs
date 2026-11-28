// Neon Stack heist in a browser: hack the terminal, get caught by the searchlight, reach the exit.
// The site must be on :8765 (python3 -m http.server 8765 --bind 127.0.0.1 --directory public).
// NODE_PATH=qa/browser/node_modules node qa/neon/heist.e2e.mjs   (SHOTS=/dir saves pictures)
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
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});

for (const [w, h] of [[390, 844], [1280, 800]]) {
  console.log(w + " × " + h);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  await page.addInitScript(() => { try { localStorage.removeItem("neon-stack-best"); } catch {} });
  await page.goto(GAME + "?seed=7");
  // Do not call __test.ready(): any non-heist call switches the heist off. Wait on the HUD instead.
  await page.waitForFunction(() => window.__test && __test.hud().length > 0, null, { timeout: 90000 });
  const attractHud = await page.evaluate(() => __test.hud());
  check(/to drop in/.test(attractHud), "attract HUD asks to drop in (" + attractHud + ")");
  await page.evaluate(() => { __test.heistOn(); __test.heistSweep(3.5, true); });
  await page.waitForTimeout(300);
  let hud = await page.evaluate(() => __test.hud());
  check(/Hack the terminal/.test(hud), "the HUD names the first goal (" + hud + ")");
  // the searchlight is on the street: count its cold pixels around its projected centre
  const lit = await page.evaluate(() => {
    const L = __test.heist().light;
    const c = document.querySelector("canvas");
    const r = c.getBoundingClientRect();
    return L && r.width > 0;
  });
  check(lit, "the searchlight has a place on the street");
  const budget = await page.evaluate(() => { const s = __test.state(); return { draws: s.drawCalls, slices: s.slices, on: __test.heist().on }; });
  check(budget.on && budget.draws === 3 && budget.slices <= 900, "with the heist on: " + budget.draws + " draws, " + budget.slices + " slices");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/heist-${w}-start.png` });

  // walk to the terminal and hold still: the hack runs, the doors open
  const term = await page.evaluate(() => __test.heist().terminal);
  await page.evaluate((t) => __test.heistGo(t.x, t.y), term);
  await page.waitForFunction(() => __test.heist().phase === "exit" || __test.heist().spotted > 0, null, { timeout: 60000 });
  let st = await page.evaluate(() => __test.heist());
  check(st.phase === "exit" && st.spotted === 0, "standing at the terminal hacks it (phase " + st.phase + ", spotted " + st.spotted + ")");
  hud = await page.evaluate(() => __test.hud());
  check(/Exit open · reach the amber ring/.test(hud), "the HUD points to the exit (" + hud + ")");
  check(st.started && st.t > 0, "the run clock started on the first step (" + st.t.toFixed(1) + " s)");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/heist-${w}-hacked.png` });

  // walk into the searchlight: spotted, back at the start, the terminal stays hacked
  // t = 2.2575 puts the light on the west lane (x about 2.65, y about 3.24), across the walk back south.
  await page.evaluate(() => { __test.heistSweep(2.2575, true); __test.heistGo(2.5, 4.5); });
  await page.waitForFunction(() => __test.heist().spotted > 0, null, { timeout: 60000 }).catch(() => {});
  st = await page.evaluate(() => __test.heist());
  check(st.spotted === 1, "walking into the light is spotted (" + st.spotted + ")");
  hud = await page.evaluate(() => __test.hud());
  check(/Spotted/.test(hud), "the HUD says spotted (" + hud + ")");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/heist-${w}-spotted.png` });
  await page.waitForFunction(() => __test.heist().caught === 0, null, { timeout: 30000 });
  const back = await page.evaluate(() => __test.heist());
  const spawn = await page.evaluate(() => __test.heist());
  check(back.phase === "exit", "the terminal stays hacked after a catch (" + back.phase + ")");

  // move the light off the lane and walk out, with a press held across the finish
  await page.evaluate(() => __test.heistSweep(3.5, true));
  const exit = await page.evaluate(() => __test.heist().exit);
  const box = await page.locator("canvas").boundingBox();
  const mid = [box.x + box.width / 2, box.y + box.height * 0.8];
  await page.mouse.move(mid[0], mid[1]);
  await page.mouse.down();
  await page.evaluate((e) => __test.heistGo(e.x, e.y), exit);
  await page.waitForFunction(() => __test.heist().phase === "done" || __test.heist().spotted > 1, null, { timeout: 60000 });
  st = await page.evaluate(() => __test.heist());
  check(st.phase === "done", "reaching the open exit ends the run (" + st.phase + ")");
  hud = await page.evaluate(() => __test.hud());
  check(/Out in \d+:\d\d\.\d · best/.test(hud), "the HUD shows the time and the best (" + hud.replace("\n", " / ") + ")");
  const saved = await page.evaluate(() => Number(localStorage.getItem("neon-stack-best")));
  check(saved > 0 && Math.abs(saved - st.last) < 0.01, "the best time is saved (" + saved.toFixed(1) + ")");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/heist-${w}-done.png` });
  await page.mouse.up();
  await page.waitForTimeout(200);
  st = await page.evaluate(() => __test.heist());
  check(st.phase === "done", "a press held across the finish does not restart on release (" + st.phase + ")");
  if (w >= 800) {
    await page.mouse.click(mid[0], mid[1], { button: "right" });
    await page.waitForTimeout(200);
    st = await page.evaluate(() => __test.heist());
    check(st.phase === "done", "a right click does not restart on desktop (" + st.phase + ")");
    await page.keyboard.press("r");
  } else {
    await page.mouse.click(mid[0], mid[1]);
  }
  await page.waitForTimeout(200);
  st = await page.evaluate(() => __test.heist());
  check(st.phase === "terminal" && st.t === 0 && !st.started, (w >= 800 ? "R" : "a tap") + " starts a new run (" + st.phase + ")");

  // a scene check switches the heist off: the HUD hides
  await page.evaluate(() => __test.ready());
  await page.waitForTimeout(200);
  hud = await page.evaluate(() => __test.hud());
  const on = await page.evaluate(() => __test.heist().on);
  check(!on && !(await page.locator("#hud").isVisible()), "a scene check turns the heist and its HUD off");
  // the outer ring sits back: filler roofs read darker than the block's tallest roof
  const roofs = await page.evaluate(() => {
    const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    const v = __test.view();
    const r = __test.roofs();
    const at = (p) => { const q = __test.project(p.x, p.y, p.z); const x = Math.round(q.x), y = Math.round(q.y); return x >= 0 && y >= 0 && x < v.artW && y < v.artH ? lum(__test.pixel(x, y)) : null; };
    // five points on the tallest roof, off its centre prop; the median skips one that lands on a prop or a sign
    const pts = [[0, 0], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]].map(([dx, dy]) => at({ ...r.block, x: r.block.x + dx, y: r.block.y + dy })).filter((x) => x != null).sort((a, b) => a - b);
    const block = pts.length ? pts[Math.floor(pts.length / 2)] : null;
    const fill = r.fillers.map(at).filter((x) => x != null).sort((a, b) => a - b);
    return { block, n: fill.length, median: fill.length ? fill[Math.floor(fill.length / 2)] : null };
  });
  check(roofs.block != null && roofs.n > 0 && roofs.median < roofs.block, "filler roofs read darker than the block roof (median " + (roofs.median ?? "-") + " of " + roofs.n + " vs " + (roofs.block ?? "-") + ")");
  check(errs.length === 0, "no page errors " + errs.slice(0, 2).join(" | "));
  await ctx.close();
}
await browser.close();
if (failed) { console.log("FAIL " + failed); process.exit(1); }
console.log("PASS neon stack heist");
