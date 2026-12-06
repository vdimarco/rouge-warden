// One big triangle that covers the screen, made from gl_VertexID (no buffers).
import { track, cacheFor } from './registry.js';

// Vertex shader for full-screen passes: gives vUv in 0..1.
export const FULLSCREEN_VS = `
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export function drawFullscreen(gl) {
  const cache = cacheFor(gl, 'fullscreen');
  let vao = cache.get('vao');
  if (!vao) { vao = track(gl, 'vao', gl.createVertexArray()); cache.set('vao', vao); }
  gl.bindVertexArray(vao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);
}
