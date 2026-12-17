// Pixel-snapped orthographic camera (research/rendering.md 2.2; t3ssel8r "3D Pixel Art Rendering").
// Fixed yaw 0 (looks north, -Z), pitch down `pitchDeg`. The camera centre is rounded to whole
// low-res texels in camera space; the remainder `frac` (texels, -0.5..0.5) goes to the upscale
// pass, which shifts the image by frac * S device pixels. Static geometry therefore lands on the
// same texels every frame, only moved by whole texels.
// Depth is measured from a fixed world origin (not from the target), so depth values of static
// geometry never change while panning.
import { CONFIG } from '../core/config.js';

const DEPTH_ORIGIN = 200; // world units behind the map along the view axis
const NEAR = 1, FAR = 420;

export function createPixelCamera(opts = {}) {
  const pitch = ((opts.pitchDeg ?? CONFIG.pitchDeg) * Math.PI) / 180;
  const zooms = opts.zoomSteps || CONFIG.zoomPxPerTile;
  const sp = Math.sin(pitch), cp = Math.cos(pitch);
  let pxPerTile = opts.pxPerTile || CONFIG.pxPerTile;
  // Detail (size.js): texels a base texel. Zoom steps and setPxPerTile are in base texels a tile; the
  // camera draws pxPerTile x detail texels a tile, so a finer target keeps the same framing.
  const detail = typeof opts.detail === 'function' ? opts.detail : () => 1;
  const tgt = new Float64Array(3); // x, y, z
  // Output (reused, never reallocated).
  const out = {
    view: new Float32Array(16), texelView: new Float32Array(16), proj: new Float32Array(16), viewProj: new Float32Array(16), invViewProj: new Float32Array(16),
    snapped: [0, 0], texel: [0, 0], frac: [0, 0], texelWorld: 1 / pxPerTile, pxPerTile, detail: 1,
    rect: [0, 0, 0, 0], low: [0, 0], view2: [0, 0], forward: [0, -sp, -cp], right: [1, 0, 0], up: [0, cp, -sp],
    pitch, near: NEAR, far: FAR, depthOrigin: DEPTH_ORIGIN, center: [0, 0],
  };
  let cx = 0, cy = 0;

  const cam = {
    setTarget(x, z, y = 0) { tgt[0] = x; tgt[1] = y; tgt[2] = z; },
    setZoom(i) { pxPerTile = zooms[Math.max(0, Math.min(zooms.length - 1, i | 0))]; },
    setPxPerTile(p) { pxPerTile = p; },
    get target() { return [tgt[0], tgt[1], tgt[2]]; },

    // lowW, lowH: low-res target size including the 1-texel margin.
    update(lowW, lowH) {
      const det = detail(), ppt = pxPerTile * det;
      const t = 1 / ppt;
      out.texelWorld = t; out.pxPerTile = ppt; out.detail = det;
      out.low[0] = lowW; out.low[1] = lowH;
      out.view2[0] = lowW - 2; out.view2[1] = lowH - 2;
      cx = tgt[0];
      cy = tgt[1] * cp - tgt[2] * sp;
      const sx = Math.round(cx / t), sy = Math.round(cy / t);
      out.texel[0] = sx; out.texel[1] = sy;
      out.frac[0] = cx / t - sx; out.frac[1] = cy / t - sy;
      out.center[0] = cx; out.center[1] = cy;
      // Snapped target on the target's height plane, in world units.
      out.snapped[0] = sx * t;
      out.snapped[1] = (tgt[1] * cp - sy * t) / sp;

      // View: rows are right, up, back (-forward); translation uses the snapped centre.
      const V = out.view;
      V[0] = 1; V[4] = 0; V[8] = 0; V[12] = -sx * t;
      V[1] = 0; V[5] = cp; V[9] = -sp; V[13] = -sy * t;
      V[2] = 0; V[6] = sp; V[10] = cp; V[14] = -DEPTH_ORIGIN;
      V[3] = 0; V[7] = 0; V[11] = 0; V[15] = 1;
      // Same view in texel units without the x/y translation (constant for a zoom level). Shaders
      // quantize it to 1/16 texel, then subtract the whole-texel camera position: exact in float,
      // so static vertices land on the same subpixel spots every frame (see shaders/common).
      const TV = out.texelView, k = ppt;
      TV.fill(0);
      TV[0] = k; TV[5] = cp * k; TV[9] = -sp * k; TV[6] = sp; TV[10] = cp; TV[14] = -DEPTH_ORIGIN; TV[15] = 1;
      // Ortho: half extents in world units from the low-res size.
      const hw = (lowW * t) / 2, hh = (lowH * t) / 2;
      const P = out.proj;
      P.fill(0);
      P[0] = 1 / hw; P[5] = 1 / hh; P[10] = -2 / (FAR - NEAR); P[14] = -(FAR + NEAR) / (FAR - NEAR); P[15] = 1;
      mul(out.viewProj, P, V);
      invert(out.invViewProj, out.viewProj);

      // Ground rect for culling: camera-plane box mapped to the ground, with room for tall things.
      const x0 = sx * t - hw, x1 = sx * t + hw;
      const yLo = sy * t - hh, yHi = sy * t + hh;
      // camY = y*cp - z*sp -> z = (y*cp - camY) / sp ; allow heights -2..12
      out.rect[0] = x0 - 1; out.rect[2] = x1 + 1;
      out.rect[1] = (-2 * cp - yHi) / sp - 1;
      out.rect[3] = (12 * cp - yLo) / sp + 1;
      return out;
    },

    // Screen coordinates: low-res pixels of the visible image (no margin), origin top-left, y down.
    // The visible image follows the unsnapped target (the upscale shift undoes the snap).
    worldToScreen(x, y, z) {
      const t = out.texelWorld;
      const camX = x, camY = y * cp - z * sp;
      return [(camX - cx) / t + out.view2[0] / 2, out.view2[1] / 2 - (camY - cy) / t];
    },
    screenToWorld(px, py, heightAt) {
      const t = out.texelWorld;
      const camX = cx + (px - out.view2[0] / 2) * t;
      const camY = cy - (py - out.view2[1] / 2) * t;
      // A point with camera coords (camX, camY) at height y: z = (y*cp - camY) / sp.
      let y = 0, z = (y * cp - camY) / sp;
      for (let i = 0; i < 6 && heightAt; i++) { y = heightAt(camX, z); z = (y * cp - camY) / sp; }
      return [camX, y, z];
    },
  };
  return cam;
}

function mul(o, a, b) {
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}

function invert(o, m) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  const d = det ? 1 / det : 0;
  o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * d; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * d;
  o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * d; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * d;
  o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * d; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * d;
  o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * d; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * d;
  o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * d; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * d;
  o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * d; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * d;
  o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * d; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * d;
  o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * d; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * d;
  return o;
}
