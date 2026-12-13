// Repeat a level release in a clear stretch above the city. Measure the camera
// relative to the body so changes of position cannot hide a discontinuity.
import assert from 'node:assert/strict';
import { newPage, open, close, enterXR } from './lib.mjs';
const p = await newPage({width: 960, height: 540});
try {
  await open(p, '?nosw&skipintro');
  await p.waitForFunction(() => G.viewDone);
  await enterXR(p, 'desktop');
  const traces = await p.evaluate(() => {
    G.renderer.setAnimationLoop(null);
    G.test.hold(true);
    return [30,60,120].map(hz => {
      const camera = G.flatcam;
      camera.reset(0);
      const body = { pos: {x:0,y:800,z:0}, vel:{x:0,y:0,z:-22}, onGround:false,
        ropes: [{state:'attached'},{state:'idle'}] };
      const advance = dx => camera.update(1/hz, body, null, {dx,dy:0}, {swinging:false});
      for(let i=0;i<hz;i++) advance(0);
      const start = camera.pos.clone(), last = start.clone();
      body.ropes[0].state = 'idle';
      let peak = 0;
      for(let i=0;i<hz;i++) {
        advance(0);
        peak = Math.max(peak, last.distanceTo(camera.pos));
        last.copy(camera.pos);
      }
      advance(.15);
      return {hz,peak,travel:start.distanceTo(last),yaw:camera.yaw};
    });
  });
  console.log(traces);
  for(const t of traces) {
    assert(t.peak < 24/t.hz && t.travel > 2.5, 'continuous release with full framing range');
    assert(Math.abs(t.yaw-.15) < 1e-5, 'manual look applies immediately');
  }
  assert.deepEqual(p.errors, []);
} finally { await close(); }
