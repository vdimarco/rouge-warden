// Fog of war textures (research/rendering.md 2.10). The sim decides who is seen; this only draws it.
// - `now` (R8, 256 x 256 over the map): cleared, then each vision disc is drawn as an instanced quad.
//   Blocker discs are drawn after with 0 (cut-outs, for example bushes the viewer is not inside).
// - state (RG8, ping-pong, linear filtered): R = visible (moves toward `now` by at most dt / 0.2 per
//   update, so edges ease over 0.2 s), G = explored (max of everything seen).
// update() is meant to run at 10 Hz. The light pass samples state with world XZ / map size.
import { program, target, dynamicBuffer, vao, drawFullscreen, FULLSCREEN_VS } from '../gl/index.js';

// Edge ramp width in fog texels (pixel-size follow-up, 2026-12-13): 2, was 1. With the fine grid a fog texel
// (half a tile) is about 11 screen texels, and a 1-texel ramp read through the bilinear filter left kinks at
// every texel (half-tile stairs along the edge). The wider ramp keeps the 0.5 contour on the radius and,
// with the smooth sampling in lightpass.js, makes it a round line.
export const FOG_RAMP = 2;
const DISC_VS = `
const float RAMP = ${FOG_RAMP.toFixed(1)};
layout(location = 0) in vec3 aDisc;   // x, z, radius (world tiles)
uniform vec2 uMap;
uniform float uTexels;   // fog texels per world tile
out vec2 vLocal;
out float vR;            // disc radius in fog texels
void main() {
  int v = gl_VertexID;
  vec2 c = vec2((v == 1 || v == 2 || v == 4) ? 1.0 : -1.0, (v == 2 || v == 4 || v == 5) ? 1.0 : -1.0);
  vLocal = c * (1.0 + RAMP / max(aDisc.z * uTexels, 1.0)); // room for the edge ramp
  vR = aDisc.z * uTexels;
  vec2 w = aDisc.xy + vLocal * aDisc.z;
  gl_Position = vec4(w / uMap * 2.0 - 1.0, 0.0, 1.0);
}`;
const DISC_FS = `
const float RAMP = ${FOG_RAMP.toFixed(1)};
in vec2 vLocal;
in float vR;
uniform float uValue;
out vec4 o;
// G6: a vision disc writes its edge as a one-texel ramp (a distance field), blended with MAX, so the
// linear-filtered state has a smooth 0.5 contour instead of half-tile stairs (Chris Green, Valve,
// "Improved Alpha-Tested Magnification for Vector Textures and Special Effects", SIGGRAPH 2007).
// Blockers (value 0) stay hard cut-outs.
void main() {
  float d = length(vLocal);
  if (uValue < 0.5) { if (d > 1.0) discard; o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float v = clamp((1.0 - d) * vR / RAMP + 0.5, 0.0, 1.0);
  if (v <= 0.0) discard;
  o = vec4(v, 0.0, 0.0, 1.0);
}`;
const EASE_FS = `
uniform sampler2D uPrev;
uniform sampler2D uNow;
uniform float uStep;
in vec2 vUv;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 prev = texelFetch(uPrev, p, 0).rg;
  float now = texelFetch(uNow, p, 0).r;
  float v = prev.r + clamp(now - prev.r, -uStep, uStep);
  o = vec4(v, max(prev.g, now), 0.0, 1.0);
}`;

// createFogTextures(gl, { size, mapW, mapH, ease }) -> { update(discs, blockers, dt), textures, mapSize, reset() }
// discs and blockers: arrays of { x, z, r } or a Float32Array of (x, z, r) triples.
export function createFogTextures(gl, opts = {}) {
  const size = opts.size || 256, mapW = opts.mapW || 128, mapH = opts.mapH || 128, ease = opts.ease || 0.2;
  const now = target(gl, { w: size, h: size, color: ['r8'] });
  const state = [0, 1].map(() => target(gl, { w: size, h: size, color: [{ format: 'rg8', filter: 'linear' }] }));
  let cur = 0;
  const discProg = program(gl, DISC_VS, DISC_FS, { name: 'fog-disc' });
  const easeProg = program(gl, FULLSCREEN_VS, EASE_FS, { name: 'fog-ease' });
  let buf = dynamicBuffer(gl, 256 * 12);
  let va = vao(gl, [{ buf, loc: 0, size: 3, stride: 12, divisor: 1 }]);
  let scratch = new Float32Array(256 * 3);

  function pack(list) {
    if (!list) return 0;
    if (list instanceof Float32Array) {
      if (buf.ensure(list.byteLength)) va = vao(gl, [{ buf, loc: 0, size: 3, stride: 12, divisor: 1 }]);
      buf.write(list);
      return (list.length / 3) | 0;
    }
    if (scratch.length < list.length * 3) scratch = new Float32Array(list.length * 6);
    for (let i = 0; i < list.length; i++) { scratch[i * 3] = list[i].x; scratch[i * 3 + 1] = list[i].z; scratch[i * 3 + 2] = list[i].r; }
    if (buf.ensure(list.length * 12)) va = vao(gl, [{ buf, loc: 0, size: 3, stride: 12, divisor: 1 }]);
    buf.write(scratch.subarray(0, list.length * 3));
    return list.length;
  }

  function drawDiscs(list, value) {
    const n = pack(list);
    if (!n) return;
    gl.uniform1f(discProg.u.uValue, value);
    va.bind();
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
    gl.bindVertexArray(null);
  }

  const fog = {
    mapSize: [mapW, mapH],
    size,
    // GPU timer (the light module hands its own over) and the CPU time of the last update.
    timer: opts.timer || null,
    cpuMs: 0,
    get textures() { return { fog: state[cur].color[0], now: now.color[0] }; },
    // Draw this update's vision, then ease the state toward it.
    update(discs, blockers, dt = 0.1) {
      const t0 = performance.now(), tm = fog.timer;
      if (tm) tm.begin('fog');
      const blend = gl.isEnabled(gl.BLEND), depth = gl.isEnabled(gl.DEPTH_TEST), cull = gl.isEnabled(gl.CULL_FACE);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      now.bind();
      now.clear([0, 0, 0, 1]);
      gl.useProgram(discProg.prog);
      gl.uniform2f(discProg.u.uMap, mapW, mapH);
      gl.uniform1f(discProg.u.uTexels, size / mapW);
      gl.enable(gl.BLEND); gl.blendEquation(gl.MAX);
      drawDiscs(discs, 1);
      gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
      drawDiscs(blockers, 0);
      const next = 1 - cur;
      state[next].bind();
      gl.useProgram(easeProg.prog);
      state[cur].color[0].bind(0);
      now.color[0].bind(1);
      gl.uniform1i(easeProg.u.uPrev, 0);
      gl.uniform1i(easeProg.u.uNow, 1);
      gl.uniform1f(easeProg.u.uStep, Math.min(1, dt / ease));
      drawFullscreen(gl);
      cur = next;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (blend) gl.enable(gl.BLEND); if (depth) gl.enable(gl.DEPTH_TEST); if (cull) gl.enable(gl.CULL_FACE);
      if (tm) tm.end('fog');
      fog.cpuMs = performance.now() - t0;
    },
    // Back to unknown everywhere.
    reset() {
      for (const s of state) { s.bind(); s.clear([0, 0, 0, 1]); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
  };
  fog.reset();
  return fog;
}
