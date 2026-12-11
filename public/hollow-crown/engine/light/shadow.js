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
const SUN_HOLD = Math.cos(0.25 * Math.PI / 180); // the shadow's light direction follows the sun in 0.25 deg steps
const PAD_SHARE = 0.125; // extra map texels on each side, as a share of the nominal size (grid of the corner snap)
const UP_Y = [0, 1, 0], UP_Z = [0, 0, -1], ORIGIN = [0, 0, 0];

export function createShadow(gl, opts = {}) {
  let size = opts.size || 2048;
  // pad: extra texels on each side; mapSize: the depth texture's real size (size + 2 pad).
  const padOf = (n) => (opts.pad !== undefined ? opts.pad : Math.max(1, Math.round(n * PAD_SHARE)));
  let pad = padOf(size), mapSize = size + 2 * pad;
  const litDir = new Float64Array([0, 1, 0]);
  const casterHeight = opts.casterHeight || 12;   // Crownstone is 10 tiles tall
  const margin = opts.margin === undefined ? 3 : opts.margin;
  // High (2048) reads one tap with a nearest compare: a 2048 map is finer than the low-res pixel, so the
  // edge stays hard. Nearest against linear measured no time difference in SwiftShader (R0b); it is kept
  // because real GPUs skip the 2 x 2 filter. Medium and Low keep the linear compare for their 4 taps.
  function makeDepth() {
    const d = depthTex(gl, mapSize, mapSize, 16, true); // 16 bit: half the read width, about 1.2 ms off the light pass at 720p (measured)
    const f = size >= 2048 ? gl.NEAREST : gl.LINEAR;
    gl.bindTexture(gl.TEXTURE_2D, d.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return d;
  }
  let depth = makeDepth();
  let fb = target(gl, { w: mapSize, h: mapSize, color: [], depth });

  const view = m4.create(), proj = m4.create(), inv = m4.create();
  const viewProj = m4.create();
  const matrix = m4.create();       // world -> shadow texture space (xy 0..1, z depth 0..1)
  const BIAS = new Float32Array([0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0.5, 0, 0.5, 0.5, 0.5, 1]);
  const pts = new Float64Array(16 * 3);
  const tmp = new Float64Array(6), tmpQ = new Float64Array(3); // fit() scratch (no garbage a frame)
  const s = { size, mapSize, texelWorld: 0, extent: 0, view, proj, viewProj, matrix, bounds: new Float64Array(6) };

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
    for (let c = 0; c < 4; c++) {
      const x = c & 1 ? 1 : -1, y = c & 2 ? 1 : -1;
      mulPoint(inv, x, y, -1, tmp, 0);
      mulPoint(inv, x, y, 1, tmp, 3);
      const dy = tmp[4] - tmp[1];
      for (let hk = 0; hk < 2; hk++) {
        const h = hk ? casterHeight : 0, t = Math.abs(dy) > 1e-9 ? (h - tmp[1]) / dy : 0;
        pts[n * 3] = tmp[0] + (tmp[3] - tmp[0]) * t;
        pts[n * 3 + 1] = h;
        pts[n * 3 + 2] = tmp[2] + (tmp[5] - tmp[2]) * t;
        n++;
      }
    }
    // Light view: rotation only (eye on the unit sphere, looking at the origin). R2b (GFX-perf, R2-CR-perf-2):
    // the shadow keeps its light direction until the sun has moved more than SUN_HOLD (0.25 deg), so a
    // mood blend does not change the light matrix (and miss the cache) in every frame.
    const sd = sunDir;
    if (litDir[0] * sd[0] + litDir[1] * sd[1] + litDir[2] * sd[2] < SUN_HOLD) { litDir[0] = sd[0]; litDir[1] = sd[1]; litDir[2] = sd[2]; }
    const up = Math.abs(litDir[1]) > 0.99 ? UP_Z : UP_Y;
    m4.lookAt(view, litDir, ORIGIN, up);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    const q = tmpQ;
    for (let i = 0; i < n; i++) {
      mulPoint(view, pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], q, 0);
      if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0];
      if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1];
      if (q[2] < z0) z0 = q[2]; if (q[2] > z1) z1 = q[2];
    }
    // Fixed extent (rounded up) and texel-snapped corner. R2b (GFX-perf, R2-CR-perf-2 and 6): the map has
    // PAD extra texels on each side (map size size + 2 PAD, same texel size), and its corner snaps to a
    // grid of PAD texels, not to 1 texel. The fitted window always lies inside the map, and the light
    // matrix changes only when the camera crosses a grid line (every PAD texels, about 1/8 of the view),
    // not in every frame of a pan. The texel lattice in world space is the same as before (the corner is
    // still a whole number of texels), so a world point reads the same texel.
    const ext0 = Math.ceil((Math.max(x1 - x0, y1 - y0) + 2 * margin) / EXTENT_STEP) * EXTENT_STEP;
    const texel = ext0 / size, g = pad * texel, ext = ext0 + 2 * g;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const l = Math.floor((cx - ext0 / 2) / g) * g, b = Math.floor((cy - ext0 / 2) / g) * g;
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

  // Cache (R2 GFX-perf). key: a hash of the static casters (no bone rows), given by the caller, or null
  // (no cache: draw every caster). dynamic: animated casters (units on Medium and High) are in the list.
  // - No animated casters (Low): the map is drawn again only when the key, the light matrix or the map
  //   size changes. A still camera and sun skip the whole draw.
  // - High (2048, one nearest compare tap): while the matrix holds, the static casters stay in this map
  //   (kept as above) and the animated casters go to a second map (s.dynTexture), cleared and drawn each
  //   frame; on a new matrix one map takes every caster (see render). The light pass
  //   multiplies the two taps. One nearest tap of each map gives the same result as one tap of a map with
  //   both, so the picture is the same. (A depth copy, blitFramebuffer, of the kept map cost about 20 ms a
  //   frame in SwiftShader, more than the static draw; measured and dropped.)
  // - Medium (4 linear taps): a filtered tap of two maps is not the same as one of the combined map, so
  //   every caster is drawn each frame (no cache).
  // s.cached: true when this frame kept the static depth.
  const lastVP = new Float32Array(16);
  // mapPure: the map holds only the static casters of lastKey and lastVP.
  let lastKey = null, mapPure = false, dynDepth = null, dynFb = null, split = false;
  s.cached = false;
  function sameView() {
    for (let i = 0; i < 16; i++) if (lastVP[i] !== viewProj[i]) return false;
    return true;
  }
  function freeDyn() {
    if (!dynDepth) return;
    gl.deleteTexture(dynDepth.tex); gl.deleteFramebuffer(dynFb.fb);
    dynDepth = dynFb = null;
  }
  // part for draw: 0 every caster, 1 static casters only, 2 animated casters only.
  function call(draw, part) {
    if (typeof draw === 'function') draw(viewProj, s, part);
    else if (draw && draw.drawDepth) draw.drawDepth(viewProj, s, part);
  }

  // Render casters. draw: function(lightViewProj, shadow, part) or an object with drawDepth(lightViewProj,
  // shadow, part). key: static caster key (number) or null. dynamic: animated casters are in the list.
  // -> true when the static casters were drawn.
  s.render = function render(draw, key = null, dynamic = false) {
    // R2b (GFX-perf, R2-CR-perf-6): on High the split (static map kept, animated casters in a second map)
    // is used only while the key and the light matrix are the same as in the last frame. On the first
    // frame of a new matrix every caster goes into one map (one draw, one tap), as with no cache. The
    // frame after, the static map is drawn alone, and from then on only the animated casters.
    const stable = key !== null && key === lastKey && sameView();
    const canSplit = dynamic && key !== null && size >= 2048;
    split = canSplit && stable;
    const keep = stable && mapPure;
    if (keep && !split) { s.cached = true; return false; }
    const cull = gl.isEnabled(gl.CULL_FACE), dt = gl.isEnabled(gl.DEPTH_TEST), blend = gl.isEnabled(gl.BLEND);
    gl.depthMask(true);
    gl.colorMask(false, false, false, false);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    s.cached = keep;
    if (!keep) {
      fb.bind();
      gl.clear(gl.DEPTH_BUFFER_BIT);
      call(draw, split ? 1 : 0);
      lastKey = key; lastVP.set(viewProj); mapPure = key !== null && (split || !dynamic);
    }
    if (split) {
      if (!dynFb) { dynDepth = makeDepth(); dynFb = target(gl, { w: mapSize, h: mapSize, color: [], depth: dynDepth }); }
      dynFb.bind();
      gl.clear(gl.DEPTH_BUFFER_BIT);
      call(draw, 2);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.cullFace(gl.BACK);
    if (!cull) gl.disable(gl.CULL_FACE);
    if (!dt) gl.disable(gl.DEPTH_TEST);
    if (blend) gl.enable(gl.BLEND);
    gl.colorMask(true, true, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return !keep;
  };

  s.setSize = function setSize(n) {
    if (n === size) return;
    size = s.size = n;
    pad = padOf(n); mapSize = s.mapSize = n + 2 * pad;
    lastKey = null; mapPure = split = false;
    freeDyn();
    gl.deleteTexture(depth.tex);
    gl.deleteFramebuffer(fb.fb);
    depth = makeDepth();
    fb = target(gl, { w: mapSize, h: mapSize, color: [], depth });
  };
  Object.defineProperty(s, 'texture', { get: () => depth });
  // The animated casters' map on High (see the cache), or null: the light pass then reads texture alone.
  Object.defineProperty(s, 'dynTexture', { get: () => (split ? dynDepth : null) });
  s.destroy = () => { gl.deleteTexture(depth.tex); gl.deleteFramebuffer(fb.fb); freeDyn(); };
  return s;
}
