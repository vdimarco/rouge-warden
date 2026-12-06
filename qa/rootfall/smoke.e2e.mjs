// Rootfall in a browser: serve public/ at http://127.0.0.1:8765/ first, then
//   NODE_PATH=qa/browser/node_modules node qa/rootfall/smoke.e2e.mjs
// SHOTS=<folder> saves a screenshot of each layout. Covers the title, hero setup, mouse and keyboard play, pause,
// the shop, touch play at phone sizes, and the end screen (openspec/changes/add-rootfall/specs/rootfall/spec.md).
import { createRequire } from "module";
import path from "path";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const BASE = process.env.ROOTFALL_URL || "http://127.0.0.1:8765/rootfall/";
const SHOTS = process.env.SHOTS || "";
const fails = [];
const check = (ok, msg) => { console.log((ok ? "  ok   " : "  FAIL ") + msg); if (!ok) fails.push(msg); return ok; };

const browser = await chromium.launch();
async function open(opts, query = "?test") {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(BASE + query);
  return { ctx, page, errors };
}
const visible = (page, sel) => page.evaluate((sel) => { const e = document.querySelector(sel); return !!e && !e.closest("[hidden]") && e.getClientRects().length > 0; }, sel);
const within = (page, sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && !e.closest("[hidden]")).every((e) => {
  const r = e.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
}), sel);
const overlap = (page, a, b) => page.evaluate(([a, b]) => {
  const ea = document.querySelector(a), eb = document.querySelector(b);
  if (!ea || !eb || !ea.getClientRects().length || !eb.getClientRects().length || ea.closest("[hidden]") || eb.closest("[hidden]")) return false;
  const A = ea.getBoundingClientRect(), B = eb.getBoundingClientRect();
  return !(A.right <= B.left || B.right <= A.left || A.bottom <= B.top || B.bottom <= A.top);
}, [a, b]);
const minSide = (page, sel) => page.evaluate((sel) => Math.min(...[...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && !e.closest("[hidden]")).map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); })), sel);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `rootfall-${name}.png`) }); };
const mode = (page) => page.evaluate(() => window.__rootfall && window.__rootfall.mode);
const waitMode = (page, m) => page.waitForFunction((m) => window.__rootfall && window.__rootfall.mode === m, m, { timeout: 30000 });
// end the match now: the rival Heartwood falls to the player
const fellHeart = (page, rival = true) => page.evaluate((rival) => {
  const g = window.__rootfall.game, h = g.playerHero, side = rival ? 1 - h.team : h.team;
  const heart = g.units.find((u) => u.kind === "heart" && u.team === side);
  heart.hp = 0; heart.alive = false; g.kill(heart, rival ? h : null);
}, rival);

/* ---------- desktop: mouse and keyboard from the title to the end ---------- */
{
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 720 } });
  await waitMode(page, "title");
  check(await visible(page, "#title .logo"), "desktop: the title shows the name");
  check(await page.evaluate(() => !!document.querySelector("#title [data-switch]")), "desktop: the title has an Other games button for the switcher");
  await shot(page, "title");
  await page.keyboard.press("Enter");
  await waitMode(page, "setup");
  check(await page.evaluate(() => document.querySelectorAll("#heroes .hcard").length) === 6, "desktop: setup offers six heroes");
  await page.click('#heroes .hcard[data-hero="cinder"]');
  await page.click('[data-side="1"]');
  await page.click('[data-diff="easy"]');
  check(await page.evaluate(() => { const c = window.__rootfall.choice; return c.hero === "cinder" && c.team === 1 && c.diff === "easy"; }), "desktop: clicks pick the hero, the side and the bots");
  await shot(page, "setup");
  await page.click("#startBtn");
  await waitMode(page, "match");
  check(await visible(page, "#hud") && await visible(page, "#mini") && await visible(page, "#abs"), "desktop: the match shows the HUD, the minimap and the skills");
  check(await page.evaluate(() => { const g = window.__rootfall.game; return g.playerHero.def.id === "cinder" && g.playerHero.team === 1; }), "desktop: the match starts with the chosen hero and side");
  check(!(await visible(page, "#stickZone")), "desktop: the touch stick is hidden with a mouse");

  // right-click moves the hero
  const before = await page.evaluate(() => { const h = window.__rootfall.game.playerHero; return [h.x, h.y]; });
  await page.mouse.click(640 + 220, 360 - 120, { button: "right" });
  await page.waitForTimeout(1200);
  const after = await page.evaluate(() => { const h = window.__rootfall.game.playerHero; return [h.x, h.y]; });
  check(Math.hypot(after[0] - before[0], after[1] - before[1]) > 60, `desktop: right-click moves the hero (${Math.round(Math.hypot(after[0] - before[0], after[1] - before[1]))} units)`);

  // Ctrl+W learns Ash Field, then W aims and its release casts at the pointer (Q needs an enemy in range)
  await page.keyboard.down("Control"); await page.keyboard.press("w"); await page.keyboard.up("Control");
  check(await page.evaluate(() => window.__rootfall.game.playerHero.ranks[1] === 1), "desktop: Ctrl+W learns the skill");
  await page.mouse.move(640 + 200, 360);
  await page.keyboard.down("w");
  check(await page.evaluate(() => !!window.__rootfall.aim), "desktop: holding W shows the aim");
  await page.keyboard.up("w");
  const cast = await page.waitForFunction(() => { const h = window.__rootfall.game.playerHero; return h.cds[1] > 0 || !!h.cast; }, null, { timeout: 2000 }).then(() => true, () => false);
  check(cast, "desktop: releasing W casts the skill");

  // the shop opens at the fountain and buys
  await page.keyboard.press("b");
  check(await visible(page, "#shop"), "desktop: B opens the shop");
  await shot(page, "shop");
  const gold0 = await page.evaluate(() => window.__rootfall.game.playerHero.gold);
  await page.click("#shopGrid button:not([disabled])");
  await page.waitForTimeout(100);
  const buy = await page.evaluate(() => ({ gold: window.__rootfall.game.playerHero.gold, items: window.__rootfall.game.playerHero.items.filter(Boolean).length }));
  check(buy.items >= 1 || buy.gold < gold0, "desktop: picking an item in the shop at the fountain buys it");
  await page.keyboard.press("Escape");
  check(!(await visible(page, "#shop")), "desktop: Esc closes the shop");

  // Tab holds the scoreboard open
  await page.keyboard.down("Tab");
  check(await visible(page, "#board"), "desktop: holding Tab shows the scoreboard");
  await page.keyboard.up("Tab");
  check(!(await visible(page, "#board")), "desktop: letting go of Tab hides it");

  // pause stops game time
  await page.keyboard.press("Escape");
  check(await mode(page) === "pause", "desktop: Esc pauses");
  const t0 = await page.evaluate(() => window.__rootfall.game.t);
  await page.waitForTimeout(600);
  check(await page.evaluate((t0) => window.__rootfall.game.t === t0, t0), "desktop: game time stands still while paused");
  await shot(page, "pause");
  await page.click("#resumeBtn");
  check(await mode(page) === "match", "desktop: Resume returns to the match");

  // a fight is drawn and the frame time is fine: 60 game seconds of bots, then 2 s of drawing
  await page.evaluate(() => { const R = window.__rootfall; R.game.playerHero.bot = true; R.step(30 * 60); });
  const fps = await page.evaluate(() => new Promise((done) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else done(n / 2); }; requestAnimationFrame(f); }));
  check(fps > 20, `desktop: the match draws at ${fps.toFixed(0)} frames a second in this browser (over 20)`);
  await shot(page, "match");

  await fellHeart(page);
  await waitMode(page, "end");
  check(await page.evaluate(() => document.querySelector("#endTitle").textContent) === "Victory", "desktop: felling the rival Heartwood shows Victory");
  check(await page.evaluate(() => document.querySelectorAll("#endBody tr").length >= 10), "desktop: the end screen lists the ten heroes");
  await shot(page, "end");
  await page.click("#againBtn");
  await waitMode(page, "match");
  check(await page.evaluate(() => window.__rootfall.game.t < 5), "desktop: Play again starts a new match");
  check(errors.length === 0, `desktop: no page errors${errors.length ? " (" + errors.slice(0, 3).join(" | ") + ")" : ""}`);
  await ctx.close();
}

/* ---------- phones: touch play in portrait and landscape ---------- */
for (const [name, dev] of [["portrait", devices["iPhone 13"]], ["landscape", devices["iPhone 13 landscape"]], ["small", { ...devices["iPhone SE"] }]]) {
  const { ctx, page, errors } = await open(dev, "?test&start=moss,0,normal");
  await waitMode(page, "match");
  await page.tap("#world").catch(() => {});
  await page.evaluate(() => window.__rootfall.setDevice("touch"));
  await page.waitForTimeout(300);
  check(await visible(page, "#stickZone") && await visible(page, "#atkBtn"), `${name}: touch shows the stick and the attack button`);
  check(await within(page, "#hud button, #mini, #bar"), `${name}: the HUD fits on the screen`);
  check(await minSide(page, "#atkBtn, #abs button, #topBtns button, #shopBtn, #recallBtn") >= 40, `${name}: touch buttons are at least 40 px on the short side`);
  check(!(await overlap(page, "#feed", "#cluster")) && !(await overlap(page, "#mini", "#bar")), `${name}: the feed and the minimap stay clear of the controls`);
  // drag the stick: the hero walks
  const before = await page.evaluate(() => { const h = window.__rootfall.game.playerHero; return [h.x, h.y]; });
  const box = await page.evaluate(() => { const r = document.querySelector("#stickZone").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  await touch("touchStart", box[0], box[1]);
  for (let i = 1; i <= 6; i++) await touch("touchMove", box[0] + i * 8, box[1] - i * 8);
  await page.waitForTimeout(900);
  await touch("touchEnd");
  const after = await page.evaluate(() => { const h = window.__rootfall.game.playerHero; return [h.x, h.y]; });
  check(Math.hypot(after[0] - before[0], after[1] - before[1]) > 40, `${name}: dragging the stick walks the hero (${Math.round(Math.hypot(after[0] - before[0], after[1] - before[1]))} units)`);
  await shot(page, name);
  await fellHeart(page, false);
  await waitMode(page, "end");
  check(await page.evaluate(() => document.querySelector("#endTitle").textContent) === "Defeat", `${name}: losing the Heartwood shows Defeat`);
  check(await within(page, "#end button"), `${name}: the end screen buttons fit`);
  check(errors.length === 0, `${name}: no page errors${errors.length ? " (" + errors.slice(0, 3).join(" | ") + ")" : ""}`);
  await ctx.close();
}

await browser.close();
console.log(fails.length ? `\nrootfall smoke: ${fails.length} failed` : "\nrootfall smoke: all checks passed");
process.exit(fails.length ? 1 : 0);
