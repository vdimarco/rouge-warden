// The illustrated shelf is the default. Named views and cabinet links still open the original arcade.
// Serve public/ first: python3 -m http.server 8765 --directory public
// Run: NODE_PATH=qa/browser/node_modules node qa/arcade/default-view.e2e.mjs   (SHOTS=/tmp/dir saves screenshots; CHROME or CHROMIUM_PATH picks the browser)
import { createRequire } from "module";
import path from "path";
import { readFileSync } from "fs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = (process.env.ARCADE_URL || "http://localhost:8765/").replace(/\/?$/, "/");
const SHOTS = process.env.SHOTS || "";
const WALK = BASE + "corridor/", ALLEY = BASE + "lab/riftwalk/";
const SMALL = readFileSync(new URL("../../public/lab/riftwalk/worlds/rooms/gta/150k.spz", import.meta.url));
const SIZES = [
  { name: "1280", width: 1280, height: 800, touch: false },
  { name: "390", width: 390, height: 844, touch: true },
  { name: "320", width: 320, height: 640, touch: true },
];
let failures = 0;
const check = (ok, what) => { console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) failures++; };
const isHall = (page) => page.evaluate(() => !!document.querySelector("#row .cab"));
const settle = (page) => page.waitForTimeout(600);
async function checkShelf(page, label, hash = "") {
  await page.goto(BASE + hash);
  await page.waitForSelector("body.shelf #stage #read[href]");
  const state = await page.evaluate(() => {
    const link = document.querySelector("#read");
    return {
      play: link.href, index: document.querySelector("#index")?.getBoundingClientRect().width > 0,
      covered: !!document.querySelector("#row, .gsw.scoreboard:not([hidden])"),
      wide: document.documentElement.scrollWidth > innerWidth
    };
  });
  check(page.url() === BASE + hash && state.index && !state.covered && !state.wide, label);
  if (hash) check(state.play === BASE + "fish/", "the fish cover links to Reel It In on this site");
}

const exe = process.env.CHROME || process.env.CHROMIUM_PATH;
const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const size of SIZES) {
  console.log(size.name);
  // a visitor's browser: the page cannot tell it is automated
  const visitor = async () => {
    const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch });
    await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
    return ctx;
  };
  let ctx = await visitor();
  // The Alley's world file is 29 MB and 2,000,000 splats. A small world stands in for it here: this check is about the views.
  await ctx.route("**/worlds/hall/*.spz", (r) => r.fulfill({ contentType: "application/octet-stream", body: SMALL }));
  let page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await checkShelf(page, "the home opens the shelf with the All Games control");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, size.name + "-shelf.png") });
  await page.click("#index");
  await page.click('#library a[href="/?view=alley"]');
  await page.waitForURL(ALLEY);
  await page.waitForFunction(() => !!window.__riftwalk, null, { timeout: 30000 });
  check(page.url() === ALLEY, "All Games can still open the Alley");
  // the Views menu of the Alley: a button of 44 px or more, three views, the Alley marked as the current one
  const menu = await page.evaluate(() => {
    const b = document.getElementById("views"), r = b.getBoundingClientRect(); b.click();
    const links = [...document.querySelectorAll("#viewsMenu a")], box = document.getElementById("viewsMenu").getBoundingClientRect();
    return { w: r.width, h: r.height, inView: r.left >= 0 && r.right <= innerWidth, open: !document.getElementById("viewsMenu").hidden && b.getAttribute("aria-expanded") === "true",
      names: links.map((a) => a.querySelector("b").textContent), hrefs: links.map((a) => a.getAttribute("href")), current: links.filter((a) => a.hasAttribute("aria-current")).map((a) => a.querySelector("b").textContent),
      tall: Math.min(...links.map((a) => a.getBoundingClientRect().height)), fits: box.left >= 0 && box.right <= innerWidth, wide: document.documentElement.scrollWidth > innerWidth };
  });
  check(menu.inView && menu.w >= 44 && menu.h >= 28, `Views button is on screen and ${Math.round(menu.w)}x${Math.round(menu.h)}`);
  check(menu.open && menu.names.join() === "Alley,Corridor,All games" && menu.current.join() === "Alley", "Views lists the Alley, the Corridor and All games, with the Alley current");
  check(menu.tall >= 44 && menu.fits && !menu.wide, "the menu's links are 44 px tall and the menu fits the screen");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, size.name + "-alley-views.png") });
  await page.keyboard.press("Escape");
  check(await page.evaluate(() => document.getElementById("viewsMenu").hidden), "Esc closes the menu");
  // force: software WebGL draws the Alley at a frame in seconds, so the page never looks "stable" to the click
  await page.click("#views", { force: true }); await page.click('#viewsMenu a[href="/?view=corridor"]', { force: true });
  await page.waitForURL(WALK);
  await page.waitForSelector(".cr.is-ready", { timeout: 20000 });
  check(page.url() === WALK, "Views opens the Corridor");
  const walk = await page.evaluate(() => {
    const a = document.querySelector(innerWidth <= 760 ? "#classic-pill" : "#classic-link"), b = a.getBoundingClientRect();
    const play = [...document.querySelectorAll("a[href]")].map((x) => x.getAttribute("href")).filter((h) => /^https?:\/\/arcade\./.test(h));
    return { canvas: !!document.querySelector("canvas"), w: b.width, h: b.height, inView: b.left >= 0 && b.right <= innerWidth && b.top >= 0, offsite: play.length, wide: document.documentElement.scrollWidth > innerWidth };
  });
  check(walk.canvas, "the corridor draws on a canvas");
  check(walk.inView && walk.h >= 30 && walk.w >= 44, `All games control is on screen and ${Math.round(walk.w)}x${Math.round(walk.h)}`);
  const alley = await page.evaluate(() => { const a = document.querySelector(innerWidth <= 760 ? "#alley-pill" : "#alley-link"), b = a.getBoundingClientRect(); return { w: b.width, h: b.height, inView: b.left >= 0 && b.right <= innerWidth && b.top >= 0, href: a.getAttribute("href") }; });
  check(alley.inView && alley.h >= 30 && alley.w >= 44 && alley.href === "/?view=alley", `Alley control is on screen and ${Math.round(alley.w)}x${Math.round(alley.h)}`);
  check(!walk.wide, "the corridor has no sideways scroll");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, size.name + "-corridor.png") });

  await page.click(size.width <= 760 ? "#classic-pill" : "#classic-link");
  await page.waitForURL(BASE + "?view=classic");
  await page.waitForSelector(".gsw.scoreboard:not([hidden]) .board-launch");
  check(await isHall(page), "All games opens the hall page");
  // wide screens show the control in the bar; a phone keeps it in Menu
  const inBar = size.width > 480;
  if (!inBar) await page.click(".board-menu summary");
  const nav = await page.evaluate((sel) => {
    const a = document.querySelector(sel), b = a.getBoundingClientRect(), t = document.querySelector(".board-head h2");
    const tb = t.getBoundingClientRect();
    // every control shown in the bar starts to the right of the title, or on another line
    const clear = [...document.querySelectorAll(".board-nav > *")].map((x) => x.getBoundingClientRect()).filter((x) => x.width > 0)
      .every((x) => x.left >= tb.right - 1 || x.top >= tb.bottom || x.bottom <= tb.top);
    return { w: b.width, h: b.height, inView: b.left >= 0 && b.right <= innerWidth && b.width > 0, clear };
  }, inBar ? ".board-nav .walk-link" : ".board-menu .walk-menu");
  check(nav.inView && nav.h >= (inBar ? 24 : 36) && nav.w >= 44, `Corridor control is on screen and ${Math.round(nav.w)}x${Math.round(nav.h)}`);
  check(nav.clear, "the bar's controls do not cover its title");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, size.name + "-hall.png") });
  await page.click(inBar ? ".board-nav .walk-link" : ".board-menu .walk-menu");
  await page.waitForURL(WALK);
  check(page.url() === WALK, "the classic board opens the Corridor");
  await page.waitForSelector(".cr.is-ready", { timeout: 20000 });
  await page.click(size.width <= 760 ? "#alley-pill" : "#alley-link");
  await page.waitForURL(ALLEY);
  await checkShelf(page, "visiting the root after the Alley opens the shelf");
  for (const old of ["classic", "corridor"]) {
    await page.evaluate((value) => localStorage.setItem("arcade.view", value), old);
    await checkShelf(page, `a previous ${old} preference leaves the shelf visible`);
  }
  await page.goto(BASE + "?view=walk", { waitUntil: "commit" });
  await page.waitForURL(WALK);
  check(page.url() === WALK, "?view=walk remains a Corridor alias");
  await ctx.close();

  ctx = await visitor();
  page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE + "#strategy");
  await settle(page);
  check(page.url() === BASE + "#strategy" && await isHall(page), "a group link stays in the hall");
  check(await page.locator('.cab[data-game="breakthrough"]').isVisible(), "Strategy shows its first cabinet");
  await page.goto(BASE + "?machines");
  check(await isHall(page) && !(await page.isVisible(".gsw.scoreboard")), "?machines opens the cabinet hall directly");
  await checkShelf(page, "a game hash opens the shelf", "#game=fish");
  await ctx.close();

  // Block graphics contexts on the landing document only, so the destination still runs normally.
  ctx = await visitor();
  await ctx.addInitScript(() => {
    if (location.pathname !== "/") return;
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type.includes("webgl")) return null;
      return get.call(this, type, ...args);
    };
  });
  page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await checkShelf(page, "the shelf works without WebGL");
  await page.goto(BASE + "?view=alley", { waitUntil: "commit" });
  await page.waitForURL(WALK);
  check(page.url() === WALK, "an explicit Alley request falls back to the Corridor without WebGL2");
  await ctx.close();

  // a cabinet in the corridor leads to its game on this site
  ctx = await visitor();
  page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(WALK);
  await page.waitForSelector(".cr.is-ready", { timeout: 20000 });
  await page.click("#index-btn");
  await settle(page);
  const hrefs = await page.evaluate(() => [...document.querySelectorAll("a[href]")].map((x) => x.getAttribute("href")));
  check(!hrefs.some((h) => /^https?:\/\/arcade\.uptick\.systems/.test(h)), "no link leaves for the production address");
  await ctx.close();

  check(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));

  // A clean browser leaves webdriver on and has no stored choice.
  ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch });
  await ctx.route("**/worlds/hall/*.spz", (r) => r.fulfill({ contentType: "application/octet-stream", body: SMALL }));
  page = await ctx.newPage();
  const cleanErrors = [];
  page.on("pageerror", (e) => cleanErrors.push(e.message));
  await checkShelf(page, "a clean / opens the shelf");
  const hit = (sel) => page.evaluate((sel) => {
    const el = document.querySelector(sel), b = el.getBoundingClientRect();
    const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return { self: top === el, id: top && top.id, cls: top && String(top.className || "") };
  }, sel);
  const boardUp = () => page.locator(".gsw.scoreboard").isVisible();
  if (size.width === 390 || size.width === 1280) {
    await page.goto(BASE + "?view=board");
    await page.waitForSelector(".gsw.scoreboard:not([hidden]) .board-launch");
    check(new URL(page.url()).searchParams.get("view") === "board" && await boardUp(), "?view=board opens the leaderboard");
    const over = await hit(".all-games");
    check(over.self, `${size.name}: with the board open, All Games is the element at its centre (hit ${over.id || over.cls})`);
    if (SHOTS && size.width === 390) await page.screenshot({ path: path.join(SHOTS, "clean-390-board.png") });

    await page.getByRole("button", { name: "Close", exact: true }).click();
    check(!(await boardUp()), "X closes the board");
    await page.locator("#scores-btn").click();
    await page.waitForSelector(".gsw.scoreboard:not([hidden])");
    check(await boardUp(), "Scores opens the board");
    await page.keyboard.press("Escape");
    check(!(await boardUp()), "Esc closes the board");
    await page.locator("#scores-btn").click();
    await page.waitForSelector(".gsw.scoreboard:not([hidden])");
    await page.locator(".sign h1").click();
    check(!(await boardUp()), "a tap outside closes the board");
    await page.locator("#scores-btn").click();
    await page.waitForSelector(".gsw.scoreboard:not([hidden]) .board-launch");
    const still = await hit(".all-games");
    check(still.self, `${size.name}: All Games stays on top after Scores reopens the board`);
    const t1 = Date.now();
    await page.locator(".all-games").click({ timeout: 1000 });
    await page.waitForSelector(".gsw.scoreboard .board-launch", { timeout: 1000 });
    check(Date.now() - t1 <= 1000 && await boardUp(), `${size.name}: All Games still opens the list while the board is up (${Date.now() - t1} ms)`);
  }
  check(cleanErrors.length === 0, "no page errors on a clean visit" + (cleanErrors.length ? ": " + cleanErrors.join(" | ") : ""));
  await ctx.close();
}
await browser.close();
console.log(failures ? failures + " failed" : "all passed");
process.exit(failures ? 1 : 0);
