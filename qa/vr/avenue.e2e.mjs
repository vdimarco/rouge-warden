// Full, unstaged pursuit with a single thumb. CDP touch timestamps describe
// real holds even when our simulation runs faster than the wall clock.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { serve, close } from "./lib.mjs";

const browser = await chromium.launch({
  channel:"chromium", args:["--enable-gpu","--ignore-gpu-blocklist","--use-gl=angle","--use-angle=gl"],
});
const cases = [ // width, simulation Hz, time between holds, reaction to gold (seconds)
  [390,60,1,.12], [568,30,.48,.18], [320,60,.66,.1], [390,60,.8,.2],
  [844,30,.9,.28], [320,60,1.2,.16], [568,30,1.5,.2], [390,60,.25,.1],
  [568,60,1,.12], [390,60,2,.22], [390,60,.55,.09], [390,60,.98,.3],
];
const base = process.env.SKYLINE_BASE || await serve();
try {
  const errors = [];
  const page = await browser.newPage({isMobile:true,hasTouch:true});
  page.on("pageerror",e => errors.push(e.message));
  const cdp = await page.context().newCDPSession(page);
  for (const [width,hz,gap,reaction] of cases) {
    const height = {568:320,320:568,390:844,844:390}[width];
    await page.setViewportSize({width,height});
    await page.goto(new URL("?nosw",base).href);
    await page.waitForFunction(() => window.G?.viewDone && G.hero.model==="glb");
    await page.locator("#playFlat").tap();
    await page.waitForFunction(() => G.state==="play");
    await page.evaluate(() => {
      G.renderer.setAnimationLoop(null);
      G.test.hold();
      G.test.step(1/60,4);
    });
    const epoch = Date.now()/1000;
    const flight = [];
    for (let shot=0;shot<4;shot++) {
      const box = await page.locator(".phone-swing").boundingBox();
      await cdp.send("Input.dispatchTouchEvent", {
        type:"touchStart",timestamp:epoch+shot*2,
        touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}],
      });
      const arc = await page.evaluate(({hz,reaction}) => {
        let hand, hook, visible = 0;
        for (let i=0;i<5*hz && !G.jobs.active.data.crew;i++) {
          G.test.step(1/hz,1);
          const r = G.P.ropes.find(q => q.state==="attached");
          if (r) {
            hand = r.side;
            hook = G.city.cranes.find(c => c.id===r.target.id)?.y;
            if (hook === G.city.cranes[0].y) {
              G.camera.updateMatrixWorld();
              const tip = G.camera.position.clone().copy(r.anchor).project(G.camera);
              if (Math.abs(tip.x)<.92 && Math.abs(tip.y)<.8 && Math.abs(tip.z)<1) visible++;
            }
          }
          if (document.querySelector("#phoneControls.gold")) {
            G.test.step(1/hz,Math.round(reaction*hz));
            break;
          }
        }
        return {height:Math.round(G.P.pos.y),hand,hook,visible,crew:G.jobs.active.data.crew};
      },{hz,reaction});
      flight.push(arc);
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",timestamp:epoch+shot*2+1,touchPoints:[]});
      if (arc.crew) break;
      await page.evaluate(({hz,gap}) => G.test.step(1/hz,Math.round(gap*hz)),{hz,gap});
    }
    const outcome = await page.evaluate(() => ({
      crew:G.jobs.active?.data?.crew,
      locked:G.test.events().some(e => e.type==="intercept"),
      launched:G.test.events().filter(e => e.type==="boost" && e.perfect).length,
    }));
    console.log(width,height,hz,gap,reaction,flight.map(a=>a.height),outcome);
    assert(flight[0].hook > flight[1].hook,"two solid, descending crane hooks");
    assert(flight[0].visible >= hz * .15,"first line attachment comes into frame");
    assert.notEqual(flight[0].hand,flight[1].hand,"handoff to other wrist");
    assert(flight[1].height < flight[0].height-25,"spend height on the approach");
    assert(outcome.launched && outcome.locked && outcome.crew,"timed releases reach the fight");
    await page.evaluate(() => localStorage.clear());
  }
  assert.deepEqual(errors,[]);
  console.log("PASS: "+cases.length+" touch approaches");
} finally {
  await browser.close();
  await close();
}
