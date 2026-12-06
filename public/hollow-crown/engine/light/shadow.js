// Sun shadow map: one orthographic depth map fitted to the camera footprint (research/rendering.md 2.5).
// - The fit covers the view's ground trapezoid from y = 0 up to the tallest caster, plus a margin.
// - The light view is a pure rotation and its bounds snap to whole shadow texels, so edges do not crawl
//   when the camera pans (LearnOpenGL "Cascaded Shadow Mapping", texel snapping; also MJP,
//   "A Sampling of Shadow Techniques", 2013). The extent is rounded up so the texel size stays fixed.
// - Depth only, front-face culling for casters, polygon offset for slope bias.
// - Sampled with sampler2DShadow (hardware compare: 1 nearest tap on High, 4 linear taps below) and then
//   thresholded in the light pass.
import { m4 } from '../core/index.js';
import { depthTex, target } from '../gl/index.js';

const EXTENT_STEP = 4;   // world units: the fitted extent is a multiple of this
const DEPTH_STEP = 8;    // world units: near and far snap to this

export function createShadow(gl, opts = {}) {
  let size = opts.size || 2048;
  const casterHeight = opts.casterHeight || 12;   // Crownstone is 10 tiles tall
  const margin = opts.margin === undefined ? 3 : opts.margin;
  // High (2048) reads one tap with a nearest compare: a 2048 map is finer than the low-res pixel, so the
  // edge stays hard. Nearest against linear measured no time difference in SwiftShader (R0b); it is kept
  // because real GPUs skip the 2 x 2 filter. Medium and Low keep the linear compare for their 4 taps.
  function makeDepth() {
    const d = depthTex(gl, size, size, 16, true); // 16 bit: half the read width, about 1.2 ms off the light pass at 720p (measured)
    const f = size >= 2048 ? gl.NEAREST : gl.LINEAR;
    gl.bindTexture(gl.TEXTURE_2D, d.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return d;
  }
  let depth = makeDepth();
  let fb = target(gl, { w: size, h: size, color: [], depth });

  const view = m4.create(), proj = m4.create(), inv = m4.create();
  const viewProj = m4.create();
  const matrix = m4.create();       // world -> shadow texture space (xy 0..1, z depth 0..1)
  const BIAS = new Float32Array([0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0.5, 0, 0.5, 0.5, 0.5, 1]);
  const pts = new Float64Array(16 * 3);
  const s = { size, texelWorld: 0, extent: 0, view, proj, viewProj, matrix, bounds: new Float64Array(6) };

  function mulPoint(m, x, y, z, o, k) {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    o[k] = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w;
    o[k + 1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
    o[k + 2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) / w;
  }

  // Fit to the camera (any { viewProj }) for a sun direction (unit vector toward the sun).
  s.fit = function fit(camera, sunDir) {
    m4.invert(inv, camera.viewProj);
    // Ground footprint: each screen corner's ray meets y = 0 and y = casterHeight.
    let n = 0;
    const tmp = [0, 0, 0, 0, 0, 0];
    for (let c = 0; c < 4; c++) {
      const x = c & 1 ? 1 : -1, y = c & 2 ? 1 : -1;
      mulPoint(inv, x, y, -1, tmp, 0);
      mulPoint(inv, x, y, 1, tmp, 3);
      const dy = tmp[4] - tmp[1];
      for (const h of [0, casterHeight]) {
        const t = Math.abs(dy) > 1e-9 ? (h - tmp[1]) / dy : 0;
        pts[n * 3] = tmp[0] + (tmp[3] - tmp[0]) * t;
        pts[n * 3 + 1] = h;
        pts[n * 3 + 2] = tmp[2] + (tmp[5] - tmp[2]) * t;
        n++;
      }
    }
    // Light view: rotation only (eye on the unit sphere, looking at the origin).
    const up = Math.abs(sunDir[1]) > 0.99 ? [0, 0, -1] : [0, 1, 0];
    m4.lookAt(view, sunDir, [0, 0, 0], up);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    const q = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      mulPoint(view, pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], q, 0);
      if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0];
      if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1];
      if (q[2] < z0) z0 = q[2]; if (q[2] > z1) z1 = q[2];
    }
    // Fixed extent (rounded up) and texel-snapped corner.
    const ext = Math.ceil((Math.max(x1 - x0, y1 - y0) + 2 * margin) / EXTENT_STEP) * EXTENT_STEP;
    const texel = ext / size;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const l = Math.floor((cx - ext / 2) / texel) * texel, b = Math.floor((cy - ext / 2) / texel) * texel;
    // Depth range: casters up-sun of the footprint must fit, so the near plane is pushed far toward the sun.
    const near = Math.floor((-z1 - 40) / DEPTH_STEP) * DEPTH_STEP;
    const far = Math.ceil((-z0 + 8) / DEPTH_STEP) * DEPTH_STEP;
    m4.ortho(proj, l, l + ext, b, b + ext, near, far);
    m4.mul(viewProj, proj, view);
    m4.mul(matrix, BIAS, viewProj);
    s.texelWorld = texel; s.extent = ext;
    s.bounds[0] = l; s.bounds[1] = l + ext; s.bounds[2] = b; s.bounds[3] = b + ext; s.bounds[4] = near; s.bounds[5] = far;
    return s;
  };

  // Render casters. draw: function(lightViewProj, shadow) or an object with drawDepth(lightViewProj, shadow).
  s.render = function render(draw) {
    const cull = gl.isEnabled(gl.CULL_FACE), dt = gl.isEnabled(gl.DEPTH_TEST), blend = gl.isEnabled(gl.BLEND);
    fb.bind();
    gl.depthMask(true);
    gl.colorMask(false, false, false, false);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    if (typeof draw === 'function') draw(viewProj, s);
    else if (draw && draw.drawDepth) draw.drawDepth(viewProj, s);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.cullFace(gl.BACK);
    if (!cull) gl.disable(gl.CULL_FACE);
    if (!dt) gl.disable(gl.DEPTH_TEST);
    if (blend) gl.enable(gl.BLEND);
    gl.colorMask(true, true, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  s.setSize = function setSize(n) {
    if (n === size) return;
    size = s.size = n;
    gl.deleteTexture(depth.tex);
    gl.deleteFramebuffer(fb.fb);
    depth = makeDepth();
    fb = target(gl, { w: size, h: size, color: [], depth });
  };
  Object.defineProperty(s, 'texture', { get: () => depth });
  s.destroy = () => { gl.deleteTexture(depth.tex); gl.deleteFramebuffer(fb.fb); };
  return s;
}
