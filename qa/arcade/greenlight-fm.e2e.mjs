// Serve public/ and set ARCADE_URL. Default checks Rush and Advanced.
// ONLY=cab tests the classic row (SHOTS keeps screenshots). ONLY=views checks the other views.
// ART=/tmp exports live screen captures for the Corridor, classic cabinet, thumbnail and cover.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = (process.env.ARCADE_URL || "http://localhost:8765/").replace(/\/?$/, "/");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
async function pageAt(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: width < 800, hasTouch: width < 800 });
  page.setDefaultTimeout(20000);
  page.on("pageerror", error => { errors.push(error.message); console.error(error.message); });
  await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
  return page;
}
async function play(width, height, advanced) {
  const page = await pageAt(width, height);
  await page.goto(base + "greenlight-fm/");
  assert.equal(await page.locator('script[src="/arcade/analytics.js"]').getAttribute("data-game"), "greenlight-fm");
  if (advanced) {
    await page.click("#advanced");
    await page.waitForSelector("#beats[open]");
    await page.click("#runMix");
  } else await page.click("#go");
  await page.waitForFunction(() => mode === "play" && ac.state === "running" && images.every(i => i.naturalWidth));
  assert.equal(await page.evaluate(() => composing()), advanced);
  if (process.env.ART && width === 740) {
    // Capture the live scene alone, without the HTML controls.
    await page.waitForFunction(() => visual > 2);
    for (const [w,h] of [[448,370],[480,396],[350,206],[960,792]]) {
      const data = await page.evaluate(([w,h]) => {
        const screen = document.createElement("canvas");
        screen.width = w; screen.height = h;
        const c = screen.getContext("2d"), scale = Math.max(w / arena.width, h / arena.height);
        c.imageSmoothingQuality = "high";
        c.drawImage(arena,(w-arena.width*scale)/2,(h-arena.height*scale)/2,arena.width*scale,arena.height*scale);
        return screen.toDataURL("image/webp", 0.88).split(",")[1];
      }, [w,h]);
      // The Corridor reads bare VP8. Chromium may include an optional ICC profile.
      const file = Buffer.from(data, "base64");
      let offset = 12;
      while (offset < file.length && file.toString("ascii", offset, offset + 4) !== "VP8 ") {
        const size = file.readUInt32LE(offset + 4);
        offset += 8 + size + (size % 2);
      }
      assert.ok(offset < file.length);
      const vp8 = Buffer.concat([file.subarray(0, 12), file.subarray(offset)]);
      vp8.writeUInt32LE(vp8.length - 8, 4);
      writeFileSync(process.env.ART + "/" + w + ".webp", vp8);
    }
  }
  const touch = await page.isVisible("#more");
  if (touch) await page.click("#more");
  await page.click(touch ? "#swap" : "#other");
  await page.waitForSelector(".gsw .here");
  assert.equal(await page.evaluate(() => mode), "pause");
  await page.click(".gsw-close");
  await page.click("#again");
  await page.waitForFunction(() => mode === "play");
  console.log("PASS play, switch and resume", width, advanced ? "Advanced" : "Rush");
  await page.close();
}
const route = "/greenlight-fm/";
async function launched(page, from) {
  await page.waitForURL(url => url.pathname === route);
  await page.waitForSelector("#advanced");
  await page.waitForFunction(() => document.querySelector("#go").textContent && images.every(i => i.naturalWidth));
  console.log("PASS launch", from);
  await page.close();
}
async function cabinet(width, height) {
  const page = await pageAt(width, height);
  await page.goto(base + "?machines#strategy");
  await page.selectOption("#machinePicker", "greenlight-fm");
  const cab = page.locator(".cab.on.greenlight-fm");
  await cab.waitFor();
  await page.evaluate(() => document.fonts.ready);
  await cab.locator("img").evaluate(img => img.decode());
  await page.waitForTimeout(750);
  const fits = await cab.locator(".marquee").evaluate(m => {
    const box = m.getBoundingClientRect(), block = m.firstElementChild.getBoundingClientRect();
    const range = new Range();
    range.selectNodeContents(m.querySelector("b"));
    const text = [...range.getClientRects()];
    return [Math.round(box.width), Math.round(box.height), text.length, m.querySelector("small").offsetHeight,
      Math.max(box.top - block.top, block.bottom - box.bottom, ...text.map(r => Math.max(box.left - r.left, r.right - box.right)))];
  });
  console.log("Marquee", width, height, fits);
  if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + "/greenlight-fm-" + width + ".jpg",quality:90});
  assert.ok(fits[4] <= 0.5 && Boolean(fits[3]) === (height > 660));
  for (const button of await cab.locator(".slot, .start").all()) {
    const box = await button.boundingBox();
    assert.ok(Math.min(box.width, box.height) >= 44);
  }
  await cab.locator(".slot").first().click();
  await page.waitForFunction(() => document.querySelector(".cab.on .credit")?.textContent === "CREDIT 1");
  await cab.locator(".start").click();
  await launched(page, "Strategy " + width);
}
async function views() {
  const { games } = await (await fetch(base + "arcade/game-dates.json")).json();
  const afterRootfall = key => Date.parse(games["greenlight-fm"][key]) < Date.parse(games.rootfall[key]);
  const home = await pageAt(390,844);
  await home.goto(base);
  await home.click("#index");
  await home.selectOption("#category",{label:"Strategy"});
  await home.fill("#search","Greenlight FM");
  await home.click('#titles [data-id="greenlight-fm"]');
  await home.waitForSelector('#read[href="/greenlight-fm/"]');
  await home.waitForSelector('#land img.current[src*="greenlight-fm"]');
  await home.click("#read");
  await launched(home,"homepage");
  const alley = await pageAt(1280,800);
  await alley.goto(base + "lab/riftwalk/?zone=strategy", {waitUntil:"domcontentloaded"});
  const link = alley.locator('#list a[href="/greenlight-fm/"]');
  await link.focus();
  await link.press("Enter");
  await launched(alley,"Alley links");
  for (const metric of ["added","updated"]) {
    const board = await pageAt(1280,800);
    await board.goto(base + "?view=board");
    await board.click('[data-metric="' + metric + '"]');
    const game = board.locator('.board-launch[href="/greenlight-fm/"]');
    await game.waitFor();
    const order = await board.locator(".board-launch").evaluateAll(links => links.map(a => a.pathname));
    assert.ok(order.includes("/rootfall/") && order.includes(route));
    assert.equal(order.indexOf(route) > order.indexOf("/rootfall/"), afterRootfall(metric));
    for (const term of ["Greenlight FM","traffic lights and live music"]) {
      await board.fill(".gsw input",term);
      await game.waitFor();
    }
    await game.click();
    await launched(board,"All Games " + metric);
  }
  for (const order of ["arcade","new","updated"]) {
    const walk = await pageAt(390,844);
    await walk.emulateMedia({reducedMotion:"reduce"});
    await walk.addInitScript(o => localStorage.setItem("corridor-order",o),order);
    await walk.goto(base + "corridor/");
    await walk.locator("#index-btn").press("Enter");
    const titles = await walk.locator("#index .cr-list-b").allTextContents();
    const i = titles.indexOf("Greenlight FM");
    assert.ok(i >= 0);
    if (order === "arcade") assert.equal(titles[i-1],"Rootfall");
    else assert.equal(i > titles.indexOf("Rootfall"), afterRootfall(order === "new" ? "added" : "updated"));
    await walk.locator("#index .cr-list-b").nth(i).locator("..").press("Enter");
    await walk.locator("#cta").press("Enter");
    await launched(walk,"Corridor " + order);
  }
}
try {
  if (process.env.ART) await play(740, 730, false);
  else if (process.env.ONLY === "views") await views();
  else if (process.env.ONLY === "cab") {
    for (const [w,h] of [[390,844],[320,700],[1280,720],[360,640],[800,600]]) await cabinet(w,h);
  } else {
    for (const advanced of [false, true]) {
      await play(1280, 800, advanced);
      await play(390, 844, advanced);
    }
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
