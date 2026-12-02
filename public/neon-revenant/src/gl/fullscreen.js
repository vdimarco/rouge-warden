// gl/fullscreen.js: the full-screen triangle. Lane A.
// One static 3-vertex buffer (clip-space positions) on attribute 0. A single triangle that covers
// the viewport has no diagonal seam and is clipped by the rasterizer.
//
// The buffer and vertex array live on the context record and are rebuilt when ctx.generation
// changes (context restore or recreate), so this module needs no registry and no restore hook.

/**
 * Vertex shader that goes with drawFullscreen. Use it as a raw piece: `vs: [FULLSCREEN_VS]`.
 * vUv is 0..1 with (0, 0) at the first texel of the target, so for a low-res target
 * `vUv * PV_LOW` is the texel coordinate and row 0 is the top of the padded view (CONTRACTS 2.4).
 */
export const FULLSCREEN_VS = `layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const VERTS = new Float32Array([-1, -1, 3, -1, -1, 3]);

function build(ctx) {
  const gl = ctx.gl;
  const fs = ctx._fs || (ctx._fs = { generation: -1, vao: null, vbo: null });
  fs.vbo = gl.createBuffer();
  fs.vao = gl.createVertexArray();
  gl.bindVertexArray(fs.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, fs.vbo);
  gl.bufferData(gl.ARRAY_BUFFER, VERTS, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  fs.generation = ctx.generation;
  return fs;
}

/**
 * Draw one triangle covering the current viewport with the current program and framebuffer.
 * Leaves the vertex array bound to null. No allocation after the first call per context life.
 * @param {import('./context.js').GLContext} ctx
 */
export function drawFullscreen(ctx) {
  const gl = ctx.gl;
  let fs = ctx._fs;
  if (!fs || fs.generation !== ctx.generation) fs = build(ctx);
  gl.bindVertexArray(fs.vao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);
}
