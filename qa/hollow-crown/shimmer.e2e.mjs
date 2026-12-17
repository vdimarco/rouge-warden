// Pixel stability check for the Hollow Crown renderer (package E2), headless Chromium + SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/shimmer.e2e.mjs
// A 10 s camera pan at 3 tiles/s (30 frames a second, 300 frames) over the render testbed with time
// held still. Checks:
// 1. Static pixels are identical between consecutive low-res frames after undoing the camera's
//    whole-texel shift (ARCHITECTURE 5 "Pixel stability"), with palette, outlines, glow and water on.
// 2. The on-screen shift follows the camera by fractions of a texel: the remainder frac takes many
//    values and texel + frac equals the true camera position; the canvas image moves by whole device
//    pixels matching frac * S (checked by mapping canvas pixels back to world texels).
// 3. A slow pan (0.3 tiles/s) changes the on-screen offset by less than a texel per frame.
// 4. The real game scene lane-dusk (game page with ?test, 1280x720, High): a slow diagonal pan of
//    15 steps. The final low-res image may only change where the lit input from the light pass
//    (package E3) changed nearby; any other change comes from the renderer's own passes (palette,
//    outlines, halo, dither) and fails. Total changes are reported, with the lit changes beside them.
import assert from 'node:assert/strict';
import { openTestbed } from './render.e2e.mjs';

const { browser, page, errors } = await openTestbed({ width: 640, height: 360 });
let passed = 0, failed = 0;
const check = async (name, fn) => {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
};

await page.evaluate(async () => {
  const { createTestbed } = await import('/hollow-crown/__render_testbed.js');
  window.tb = createTestbed(document.getElementById('c'));
});

// Pan and compare in the page (frames are large). speed in tiles/s, dir normalized on the ground.
const pan = (speed, seconds) => page.evaluate(({ speed, seconds }) => {
  const tb = window.tb, r = tb.r, gl = r.gl;
  const [W, H] = r.size.low, S = r.size.scale, [DW, DH] = r.size.device;
  const B = 12, DB = Math.ceil((B + 1) * S); // border left out, in low-res and device pixels
  const dir = [0.8, 0.6], fps = 30, frames = Math.round(seconds * fps);
  const start = [60, 63];
  let prev = null, prevCam = null, prevCanvas = null;
  const res = { frames, compared: 0, mismatched: 0, worstFrame: 0, fracs: new Set(), offsetErr: 0, canvasCompared: 0, canvasMismatch: 0, maxStep: 0, minStep: 1e9, timeMs: 0 };
  const t0 = performance.now();
  const canvas = new Uint8Array(DW * DH * 4);
  for (let f = 0; f <= frames; f++) {
    const d = (speed * f) / fps;
    tb.target = [start[0] + dir[0] * d, start[1] + dir[1] * d];
    tb.render(0);
    const img = r.readLowRes();
    const c = r.camera;
    const cam = { tx: c.texel[0], ty: c.texel[1], fx: c.frac[0], fy: c.frac[1], cx: c.center[0], cy: c.center[1], tw: c.texelWorld };
    res.fracs.add(cam.fx.toFixed(3) + ',' + cam.fy.toFixed(3));
    res.offsetErr = Math.max(res.offsetErr, Math.abs(cam.tx + cam.fx - cam.cx / cam.tw), Math.abs(cam.ty + cam.fy - cam.cy / cam.tw));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, DW, DH, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    if (prev) {
      // 1. low-res frames: pixel p in this frame shows the same world texel as p + (t - t0) before.
      const dx = cam.tx - prevCam.tx, dy = cam.ty - prevCam.ty;
      // Pixels within B of the image edge are left out: there the glow levels (quarter size, then a
      // blur: about 12 texels of reach) and the outline neighbours see past the image, and triangles
      // cut by the clip planes get new corner points, so their content can change as the edge moves.
      let bad = 0, n = 0;
      for (let y = B; y < H - B; y++) for (let x = B; x < W - B; x++) {
        const xp = x + dx, yp = y + dy;
        if (xp < B || yp < B || xp >= W - B || yp >= H - B) continue;
        const i = (y * W + x) * 4, j = (yp * W + xp) * 4;
        n++;
        if (img[i] !== prev[j] || img[i + 1] !== prev[j + 1] || img[i + 2] !== prev[j + 2]) bad++;
      }
      res.compared += n; res.mismatched += bad;
      if (bad > res.worstFrame) res.worstFrame = bad;
      const step = Math.hypot(cam.cx / cam.tw - prevCam.cx / prevCam.tw, cam.cy / cam.tw - prevCam.cy / prevCam.tw);
      res.maxStep = Math.max(res.maxStep, step); res.minStep = Math.min(res.minStep, step);
      // 2. canvas: device pixel x shows world texel floor(x / S + frac + 1) + texel (both axes).
      // The upscale is sharp-bilinear (shaders/upscale.glsl.js): a device pixel whose footprint crosses a
      // texel edge blends the two, so only interior pixels (footprint inside one texel in both frames)
      // must match exactly.
      const wtex = (x, fr, t) => Math.floor((x + 0.5) / S + fr + 1) + t;
      const inner = (x, fr) => { const l = (x + 0.5) / S + fr + 1, f = l - Math.floor(l), r = 0.5 / S - 1e-6; return f >= r && f <= 1 - r; };
      for (let y = DB; y < DH - DB; y += 7) for (let x = DB; x < DW - DB; x += 5) {
        if (!inner(x, cam.fx) || !inner(y, cam.fy)) continue;
        const Wx = wtex(x, cam.fx, cam.tx), Wy = wtex(y, cam.fy, cam.ty);
        // the device pixel nearest that texel's centre in the previous frame
        const xp = Math.round(S * (Wx - prevCam.tx - prevCam.fx - 0.5) - 0.5), yp = Math.round(S * (Wy - prevCam.ty - prevCam.fy - 0.5) - 0.5);
        if (xp < DB || yp < DB || xp >= DW - DB || yp >= DH - DB) continue;
        if (wtex(xp, prevCam.fx, prevCam.tx) !== Wx || wtex(yp, prevCam.fy, prevCam.ty) !== Wy) { res.canvasMismatch++; continue; }
        if (!inner(xp, prevCam.fx) || !inner(yp, prevCam.fy)) continue;
        const i = (y * DW + x) * 4, j = (yp * DW + xp) * 4;
        res.canvasCompared++;
        if (canvas[i] !== prevCanvas[j] || canvas[i + 1] !== prevCanvas[j + 1] || canvas[i + 2] !== prevCanvas[j + 2]) res.canvasMismatch++;
      }
    }
    prev = img; prevCam = cam;
    prevCanvas = canvas.slice();
  }
  res.timeMs = performance.now() - t0;
  res.fracs = res.fracs.size;
  res.low = [W, H]; res.scale = S; res.border = B;
  return res;
}, { speed, seconds });

const fast = await pan(3, 10);
await check('10 s pan at 3 tiles/s: static pixels identical after undoing the whole-texel shift', async () => {
  assert.ok(fast.compared > fast.frames * 1000, `compared only ${fast.compared}`);
  assert.equal(fast.mismatched, 0, `${fast.mismatched} of ${fast.compared} pixels changed (worst frame ${fast.worstFrame})`);
  return `${fast.frames} frames at low ${fast.low.join('x')} x${fast.scale} (outer ${fast.border} px left out); ${fast.compared} pixel pairs compared, 0 changed; ${(fast.timeMs / fast.frames).toFixed(0)} ms per frame with read-back`;
});
await check('the on-screen shift follows the camera by fractions of a texel', async () => {
  assert.ok(fast.fracs > 50, `only ${fast.fracs} distinct remainders`);
  assert.ok(fast.offsetErr < 1e-6, `texel + frac off by ${fast.offsetErr}`);
  assert.ok(fast.canvasCompared > 1000, `canvas samples ${fast.canvasCompared}`);
  assert.equal(fast.canvasMismatch, 0, `${fast.canvasMismatch} canvas pixels did not follow frac * S`);
  return `${fast.fracs} distinct remainders; per-frame shift ${fast.minStep.toFixed(3)} to ${fast.maxStep.toFixed(3)} texels; ${fast.canvasCompared} canvas samples follow frac * S`;
});
const slow = await pan(0.3, 3);
await check('slow pan (0.3 tiles/s): offset moves under one texel per frame, still no shimmer', async () => {
  assert.ok(slow.maxStep < 1, `step ${slow.maxStep}`);
  assert.equal(slow.mismatched, 0, `${slow.mismatched} changed pixels`);
  assert.equal(slow.canvasMismatch, 0, `${slow.canvasMismatch} canvas mismatches`);
  return `per-frame shift ${slow.maxStep.toFixed(3)} texels (${(slow.maxStep * slow.scale).toFixed(2)} device px)`;
});

// 3b. Fine pixels (user 2026-12-13): pixelSize 'fine' on a 1280x720 canvas draws 854x480 texels at 1.5 device
// px each, through the sharp-bilinear upscale. Static texels still match after the whole-texel shift, and the
// interior device pixels of every texel follow frac * S.
await page.evaluate(() => { const c = document.getElementById('c'); c.style.width = '1280px'; c.style.height = '720px'; window.tb.r.setPixelSize('fine'); });
const fine = await pan(3, 4);
await check('fine pixels (scale 1.5, sharp-bilinear): a pan keeps static pixels and follows frac * S', async () => {
  assert.ok(fine.scale > 1 && !Number.isInteger(fine.scale), `scale ${fine.scale}`);
  assert.ok(fine.compared > fine.frames * 1000, `compared only ${fine.compared}`);
  assert.equal(fine.mismatched, 0, `${fine.mismatched} of ${fine.compared} pixels changed`);
  assert.ok(fine.canvasCompared > 1000, `canvas samples ${fine.canvasCompared}`);
  assert.equal(fine.canvasMismatch, 0, `${fine.canvasMismatch} canvas pixels did not follow frac * S`);
  return `${fine.frames} frames at low ${fine.low.join('x')} x${fine.scale}; ${fine.compared} pixel pairs, ${fine.canvasCompared} canvas samples, 0 changed`;
});

// 3c. High pixels (user 2026-12-14, "higher res"): pixelSize 'high' aims at 540 texel rows. On a 1920x1080
// canvas that is 960x540 at exactly 2 device px (whole: the upscale is plain nearest); on 1280x720 it is
// 960x540 at 1.333 (sharp-bilinear). Both pans keep static pixels and follow frac * S. Allowed: at most
// 3 changed pixels a million pairs, all ground marks (material ground, no edge): at D 2.25 and 2.5 (24.75 and
// 27.5 texels a tile) a mark-cell edge of the G-buffer pattern (floor of world x and texel row) can pass
// through a texel centre, and float rounding of the interpolated world position flips it (18 of 58M pairs at
// 1280x720, 122 at 1920x1080; the classic and fine grids have 0). About one grass texel a second at 1080p.
// The pan runs at 2.9 tiles/s: at 3 tiles/s and scale 4/3 the sub-texel remainders never put a sampled
// device pixel inside one texel in both frames (0 canvas samples).
for (const [w, h, want] of [[1920, 1080, 2], [1280, 720, 4 / 3]]) {
  await page.evaluate(([w, h]) => { const c = document.getElementById('c'); c.style.width = w + 'px'; c.style.height = h + 'px'; window.tb.r.setPixelSize('high'); }, [w, h]);
  const hp = await pan(2.9, 4);
  await check(`high pixels at ${w}x${h} (scale ${want.toFixed(3)}): a pan keeps static pixels and follows frac * S`, async () => {
    assert.ok(Math.abs(hp.scale - want) < 1e-6, `scale ${hp.scale}`);
    assert.ok(hp.compared > hp.frames * 1000, `compared only ${hp.compared}`);
    assert.ok(hp.mismatched <= hp.compared * 3e-6, `${hp.mismatched} of ${hp.compared} pixels changed`);
    assert.ok(hp.canvasCompared > 1000, `canvas samples ${hp.canvasCompared}`);
    // the same ground-mark flips, seen by the sparse canvas samples (every 5th column, 7th row)
    assert.ok(hp.canvasMismatch <= Math.ceil(hp.mismatched / 10), `${hp.canvasMismatch} canvas pixels did not follow frac * S`);
    return `${hp.frames} frames at low ${hp.low.join('x')} x${hp.scale.toFixed(3)}; ${hp.compared} pixel pairs (${hp.mismatched} changed), ${hp.canvasCompared} canvas samples (${hp.canvasMismatch} changed)`;
  });
}

// 4. lane-dusk on the game page. Frame pairs are aligned by the whole-texel shift that matches best.
const game = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const gameErrors = [];
game.on('pageerror', (e) => gameErrors.push(e.message));
await game.goto(new URL('/hollow-crown/?test', page.url()).href);
await game.waitForFunction(() => window.__hc, null, { timeout: 60000 });
await game.evaluate(async () => { await window.__hc.ready; });
const dusk = await game.evaluate(() => {
  const hc = window.__hc;
  hc.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null });
  hc.scene('lane-dusk'); hc.setQuality('high'); hc.step(45);
  const c0 = hc.cameraInfo().target.slice();
  const fr = [];
  for (let k = 0; k < 16; k++) {
    hc.camera(c0[0] + k * 0.037, c0[1] - k * 0.021); hc.render();
    const f = hc.readLowRes(), l = hc.readPass('lit');
    fr.push({ w: f.w, h: f.h, d: f.data.slice(), l: l.data.slice() });
  }
  hc.camera(c0[0], c0[1]);
  const B = 12, R = 2; // border left out; lit changes within R texels count as the cause
  const res = { pairs: 0, shifted: 0, n: 0, finalChanged: 0, litChanged: 0, own: 0, ownRows: {} };
  const diff = (a, b, i, j, k) => { for (let c = 0; c < k; c++) if (a[i + c] !== b[j + c]) return true; return false; };
  for (let k = 1; k < fr.length; k++) {
    const a = fr[k - 1], b = fr[k], W = a.w, H = a.h;
    let best = null;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      let mis = 0;
      for (let y = B; y < H - B; y += 2) for (let x = B; x < W - B; x += 2) {
        const i = (y * W + x) * 4, j = ((y + dy) * W + x + dx) * 4;
        if (diff(a.d, b.d, i, j, 3)) mis++;
      }
      if (!best || mis < best.mis) best = { mis, dx, dy };
    }
    res.pairs++; if (best.dx || best.dy) res.shifted++;
    for (let y = B; y < H - B; y++) for (let x = B; x < W - B; x++) {
      const i = (y * W + x) * 4, j = ((y + best.dy) * W + x + best.dx) * 4;
      res.n++;
      const fd = diff(a.d, b.d, i, j, 3);
      if (fd) res.finalChanged++;
      if (diff(a.l, b.l, i, j, 4)) res.litChanged++;
      if (!fd) continue;
      let cause = false;
      for (let oy = -R; oy <= R && !cause; oy++) for (let ox = -R; ox <= R && !cause; ox++) {
        const ii = ((y + oy) * W + x + ox) * 4, jj = ((y + oy + best.dy) * W + x + ox + best.dx) * 4;
        cause = diff(a.l, b.l, ii, jj, 4);
      }
      if (!cause) { res.own++; res.ownRows[y] = (res.ownRows[y] || 0) + 1; }
    }
  }
  return res;
});
await check('lane-dusk pan: the final image changes only where the lit input changed', async () => {
  assert.ok(dusk.shifted >= 5, `only ${dusk.shifted} of ${dusk.pairs} frame pairs moved by a texel`);
  assert.equal(dusk.own, 0, `${dusk.own} pixels changed with no lit change within 2 texels (rows ${JSON.stringify(dusk.ownRows)})`);
  const pc = (v) => (100 * v / dusk.n).toFixed(3) + '%';
  return `${dusk.pairs} frame pairs (${dusk.shifted} moved), ${dusk.n} pixels compared; final changed ${dusk.finalChanged} (${pc(dusk.finalChanged)}), lit input changed ${dusk.litChanged} (${pc(dusk.litChanged)}), renderer-only changes 0`;
});
await check('no page errors', async () => { assert.deepEqual(errors, []); assert.deepEqual(gameErrors, []); });
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
