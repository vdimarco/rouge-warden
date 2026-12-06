// Pool map (CR-style R0b 1): which light colors a pixel, and how strongly, for the composite's
// light-ramp pick. A 1/POOL_CELL-res target on a world-anchored grid (like the glow levels, so it does
// not shimmer while panning). Each texel takes the ground point under its POOL_CELL square block (the y = 0
// plane, so moving units never change it) and sums the falloff of every point light the way
// engine/light makes floor pools (1 - d / radius, with the first POOL_DROP tiles of height skipped).
//   r = palette ramp of the strongest light at that point (255 = none)
//   g = falloff sum, clamped to 1
//   b = luma of the summed light color / 2 (intensity included)
// The ramp of each light (its color's home ramp in the place palette) is found on the CPU.
// Sources: tiled light lists in screen space are the usual way (Olsson and Assarsson, "Tiled
// Shading", 2011); here the map only needs the dominant light per texel, so a plain loop over at
// most MAX_POOL_LIGHTS lights at 1/8 res is cheap enough.
import { program, ubo, target, drawFullscreen, FULLSCREEN_VS } from '../gl/index.js';
import { COMMON_GLSL, FRAME_BINDING } from './shaders/common.glsl.js';

export const MAX_POOL_LIGHTS = 256;
// Low-res pixels per map texel. 8, not 4: the map pass was about 1 ms a frame at 4 in SwiftShader
// (perf.e2e); the falloff is read bilinear, so the ring edges stay smooth.
export const POOL_CELL = 8;
export const POOL_DROP = 1.6; // as engine/light tiles.js: floors skip this much light height
export const POOL_BINDING = 3; // uniform block binding (Frame is 0)

const POOL_FS = COMMON_GLSL + `
in vec2 vUv;
// 2 vectors per light: (x, y, z, radius), (luma * intensity, ramp, 0, 0). A uniform block, not a
// data texture: a texelFetch per light per texel was most of this pass in software GL.
layout(std140) uniform Pools { vec4 uPL[${MAX_POOL_LIGHTS * 2}]; ivec4 uPCount; };
out vec4 oCol;
ivec2 fdiv(ivec2 a, int b) { return ivec2(floor(vec2(a) / float(b))); }
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy);
  ivec2 cam = ivec2(uCam.xy);
  // Anchored block of this texel: low pixels A0 .. A0 + 3 (anchored); its centre in low-res pixels.
  ivec2 A0 = (q - 1 + fdiv(cam, ${POOL_CELL})) * ${POOL_CELL};
  vec2 pix = vec2(A0 - cam) + ${POOL_CELL / 2}.0;
  vec3 w0 = worldAt(pix, 0.0), w1 = worldAt(pix, 1.0);
  vec3 wp = mix(w0, w1, w0.y / (w0.y - w1.y));
  float sum = 0.0, lum = 0.0, best = 0.0, ramp = 255.0;
  for (int i = 0; i < ${MAX_POOL_LIGHTS}; i++) {
    if (i >= uPCount.x) break;
    vec4 a = uPL[i * 2];
    vec3 L = a.xyz - wp;
    L.y = max(abs(L.y) - ${POOL_DROP.toFixed(2)}, 0.0);
    float d2 = dot(L, L);
    if (d2 >= a.w * a.w) continue;
    vec4 b = uPL[i * 2 + 1];
    float x = 1.0 - sqrt(d2) / a.w;
    sum += x;
    lum += b.x * x;
    if (x * b.x > best) { best = x * b.x; ramp = b.y; }
  }
  oCol = vec4(ramp / 255.0, min(sum, 1.0), sum > 0.0 ? clamp(lum / sum * 0.5, 0.0, 1.0) : 0.0, 1.0);
}`;

export function createPoolMap(gl) {
  let prog, block = null, i32 = null, map = null, count = 0;
  const mapSize = (w, h) => [Math.ceil(w / POOL_CELL) + 3, Math.ceil(h / POOL_CELL) + 3];
  return {
    build() {
      prog = program(gl, FULLSCREEN_VS, POOL_FS, { name: 'pool-map' });
      prog.block('Frame', FRAME_BINDING);
      prog.block('Pools', POOL_BINDING);
      block = ubo(gl, [['uPL', `vec4[${MAX_POOL_LIGHTS * 2}]`], ['uPCount', 'ivec4']]);
      i32 = new Int32Array(block.data.buffer);
      map = null;
    },
    get tex() { return map ? map.color[0].tex : null; },
    get count() { return count; },
    resize(lowW, lowH) {
      const [w, h] = mapSize(lowW, lowH);
      if (!map) map = target(gl, { w, h, color: [{ format: 'rgba8', filter: 'linear' }] });
      else map.resize(w, h);
    },
    // lights: [{ x, y, z, radius, intensity, color: [r, g, b] }]; rampOf(light) -> ramp index or -1.
    draw(lights, rampOf, stats) {
      count = 0;
      const data = block.data;
      for (let i = 0; i < lights.length && count < MAX_POOL_LIGHTS; i++) {
        const l = lights[i], r = rampOf(l);
        const rad = l.radius || 4;
        if (r < 0 || Math.abs(l.y || 0) - POOL_DROP >= rad) continue; // no pool on the ground
        const c = l.color, I = l.intensity ?? 1, o = count * 8;
        data[o] = l.x; data[o + 1] = l.y || 0; data[o + 2] = l.z; data[o + 3] = rad;
        data[o + 4] = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) * I; data[o + 5] = r; data[o + 6] = 0; data[o + 7] = 0;
        count++;
      }
      map.bind();
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      i32[block.fields.uPCount.offset >> 2] = count;
      block.upload();
      block.bind(POOL_BINDING);
      gl.useProgram(prog.prog);
      drawFullscreen(gl);
      if (stats) stats.draws++;
    },
  };
}
