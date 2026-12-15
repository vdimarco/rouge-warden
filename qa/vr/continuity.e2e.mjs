// The real worker, two successive builds, and a missing asset during an
// attempted update. Use a private port so no installed game is changed.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { VERSION } from "../../public/vr/js/config.js";

const pub = fileURLToPath(new URL("../../public/", import.meta.url));
const types = { ".js":"text/javascript", ".html":"text/html", ".css":"text/css", ".json":"application/json", ".webmanifest":"application/manifest+json" };
let build = VERSION;
const server = createServer(async (req, res) => {
  let path = new URL(req.url, "http://localhost").pathname;
  if (path.endsWith("/")) path += "index.html";
  try {
    if (build === "incomplete" && path.endsWith("hero.js")) throw new Error();
    let body = await readFile(join(pub, path));
    if (["/vr/sw.js", "/vr/js/config.js"].includes(path)) body = body.toString().replace(VERSION,build);
    res.writeHead(200, {"Content-Type":types[extname(path)] || "application/octet-stream", "Cache-Control":"no-store"});
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
const base = "http://127.0.0.1:" + server.address().port + "/vr/";
const options = { viewport:{ width:390,height:844 },isMobile:true,hasTouch:true };
const browser = await chromium.launch({ channel:"chromium",args:["--enable-gpu","--ignore-gpu-blocklist","--use-gl=angle","--use-angle=gl"] });
try {
  const p = await browser.newPage(options);
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  await p.goto(base);
  await p.waitForFunction(() => navigator.serviceWorker.controller && window.G?.viewDone);
  await p.evaluate(() => {
    localStorage.setItem("update-test","saved");
    window.titleDraws = 0;
    const draw = G.renderer.render.bind(G.renderer);
    G.renderer.render = (...args) => { window.titleDraws++; return draw(...args); };
  });
  await p.waitForTimeout(4000);
  await p.evaluate(() => { window.titleDraws = 0; });
  await p.waitForTimeout(2200);
  assert.equal(await p.evaluate(() => window.titleDraws),0,"title stops drawing after the opening");
  const update = () => p.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return new Promise((resolve, reject) => {
      reg.addEventListener("updatefound", () => {
        const worker = reg.installing;
        worker.addEventListener("statechange", () => {
          if (["installed","redundant"].includes(worker.state)) resolve(worker.state);
        });
      }, { once:true });
      reg.update().catch(reject);
    });
  });
  build = "incomplete";
  assert.equal(await update(),"redundant");
  assert.equal(await p.locator("#updateBuild").count(),0);
  assert((await p.evaluate(() => fetch("./js/config.js").then(r => r.text()))).includes(VERSION));
  build = "next-build";
  assert.equal(await update(),"installed");
  const button = p.locator("#updateBuild");
  await button.waitFor({state:"visible"});
  assert.equal(await p.locator("#version").textContent(),"v"+VERSION);
  await p.locator("#playFlat").tap();
  await p.waitForFunction(() => G.state === "play");
  assert(await button.isHidden(),"no forced updates mid-swing");
  await p.evaluate(() => { G.renderer.setAnimationLoop(null); G.test.hold(); G.test.step(1/60,2); });
  const cdp = await p.context().newCDPSession(p);
  const pad = await p.locator(".phone-swing").boundingBox();
  const touch = type => cdp.send("Input.dispatchTouchEvent", {type,touchPoints:type==="touchEnd"?[]:[{x:pad.x+pad.width/2,y:pad.y+pad.height/2}]});
  await touch("touchStart");
  const paused = await p.evaluate(() => {
    G.test.step(1/60,25);
    const state = () => ({ p:{...G.P.pos}, rope:G.P.ropes.map(r=>[r.state,r.target?.id]), clock:G.jobs.active.timer });
    const before = state();
    for (const value of [true,false]) {
      Object.defineProperty(document,"hidden",{configurable:true,value});
      document.dispatchEvent(new Event("visibilitychange"));
      G.test.step(1/60,90);
    }
    delete document.hidden;
    return {before,after:state(),mode:G.state};
  });
  assert.equal(paused.mode,"paused");
  assert.deepEqual(paused.before,paused.after);
  await touch("touchEnd");
  await p.locator('#fsMenu button[data-id="resume"]').tap();
  await p.evaluate(() => G.test.step(1/60,18));
  await touch("touchStart");
  await p.evaluate(() => G.test.step(1/60,60));
  const held = await p.evaluate(() => ({rope:G.P.ropes.map(r=>[r.state,r.target?.id]),fires:G.test.events().filter(e=>e.type==="fire").length}));
  assert.deepEqual(held.rope,paused.before.rope);
  assert.equal(held.fires,1,"re-grip keeps the original hand and anchor");
  await touch("touchEnd");
  await p.reload();
  await button.waitFor({state:"visible"});
  await p.context().setOffline(true);
  await button.tap();
  await p.waitForFunction(() => document.querySelector("#version")?.textContent === "vnext-build" && window.G?.viewDone);
  assert.equal(await p.evaluate(() => localStorage.getItem("update-test")),"saved");
  await p.locator("#playFlat").tap();
  await p.waitForFunction(() => G.state === "play");
  await p.locator(".phone-swing").tap();
  await p.waitForFunction(() => G.P.ropes.some(r => r.state === "attached"));
  await p.goto(base+"skyline.html");
  await p.waitForFunction(() => document.querySelector("#load")?.hidden);
  await p.locator("#pause").tap();
  assert(await p.locator("#resume").isVisible());
  assert.deepEqual(errors,[]);
  console.log("PASS: idle, failed and completed upgrades, held-line pause, regrip, offline city and ride");
} finally {
  await browser.close();
  server.close();
}
const blocked = await chromium.launch({ channel:"chromium", args:["--disable-webgl"] });
try {
  const page = await blocked.newPage(options);
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  for (const url of ["?source=pwa&nosw","skyline.html?nosw"]) {
    await page.goto("http://127.0.0.1:"+server.address().port+"/vr/"+url);
    const panel = page.locator("#launchFailure");
    await panel.waitFor();
    assert.match(await panel.innerText(),/WebGL 2/);
    assert(await panel.getByRole("button",{name:"Try again"}).isVisible());
    assert(await panel.getByRole("link",{name:"Exit to arcade"}).isVisible());
  }
  console.log("PASS: WebGL failure in installed city and Skyline");
} finally {
  await blocked.close();
  server.close();
}
