// Emissive glow levels: the glow seed is cut to half and quarter low res (2x2 max on a grid
// anchored to the world), then each level gets one Kawase step. A half-res mask (3 x 3 max of the
// half level before its blur) marks where an emitter is within 2 px; the composite takes the
// stepped halo only there and scales it by the levels. Levels: 0 off, 1 half, 2 half + quarter
// (QUALITY.glow). CR-perf R0b 3: the two full-res halo passes cost 2.9 to 6.9 ms in SwiftShader.
import { program, target, drawFullscreen, FULLSCREEN_VS } from '../gl/index.js';
import { GLOW_DOWN_FS, GLOW_KAWASE_FS, GLOW_MASK_FS } from './shaders/glow.glsl.js';
import { FRAME_BINDING } from './shaders/common.glsl.js';

const pmod = (a, m) => ((a % m) + m) % m;

export function createGlowPass(gl) {
  let down, kawase, maskProg, half, halfB, quarter, quarterB, mask;
  const pass = {
    build(lowW, lowH) {
      down = program(gl, FULLSCREEN_VS, GLOW_DOWN_FS, { name: 'glow-down' });
      down.block('Frame', FRAME_BINDING);
      kawase = program(gl, FULLSCREEN_VS, GLOW_KAWASE_FS, { name: 'glow-kawase' });
      const hw = (lowW >> 1) + 2, hh = (lowH >> 1) + 2, qw = (lowW >> 2) + 2, qh = (lowH >> 2) + 2;
      const mk = (w, h) => target(gl, { w, h, color: [{ format: 'rgba8', filter: 'linear' }] });
      half = mk(hw, hh); halfB = mk(hw, hh); quarter = mk(qw, qh); quarterB = mk(qw, qh);
      maskProg = program(gl, FULLSCREEN_VS, GLOW_MASK_FS, { name: 'glow-mask' });
      mask = target(gl, { w: hw, h: hh, color: ['rgba8'] });
    },
    get half() { return half; },
    get quarter() { return quarter; },
    get mask() { return mask; },
    resize(lowW, lowH) {
      const hw = (lowW >> 1) + 2, hh = (lowH >> 1) + 2, qw = (lowW >> 2) + 2, qh = (lowH >> 2) + 2;
      half.resize(hw, hh); halfB.resize(hw, hh); quarter.resize(qw, qh); quarterB.resize(qw, qh);
      mask.resize(hw, hh);
    },
    // seedTex: the glow seed (low res). camTexel: snapped camera texel [x, y].
    draw(seedTex, levels, camTexel, stats) {
      if (levels <= 0) return;
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      const sx = camTexel[0], sy = camTexel[1];
      const step = (src, dst, off) => {
        dst.bind();
        gl.useProgram(down.prog);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(down.u.uSrc, 0);
        gl.uniform2i(down.u.uOff, off[0], off[1]);
        drawFullscreen(gl);
        if (stats) stats.draws++;
      };
      const blur = (a, b) => {
        b.bind();
        gl.useProgram(kawase.prog);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.color[0].tex); gl.uniform1i(kawase.u.uSrc, 0);
        drawFullscreen(gl);
        a.bind();
        gl.bindTexture(gl.TEXTURE_2D, b.color[0].tex);
        drawFullscreen(gl);
        if (stats) stats.draws += 2;
      };
      // Half texel h covers low pixels 2h - (s mod 2) .. +1, so the grid follows the world.
      step(seedTex, half, [pmod(sx, 2), pmod(sy, 2)]);
      // Halo mask from the unblurred half level (same world-anchored half grid).
      mask.bind();
      gl.useProgram(maskProg.prog);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, half.color[0].tex); gl.uniform1i(maskProg.u.uSrc, 0);
      drawFullscreen(gl);
      if (stats) stats.draws++;
      blur(half, halfB);
      if (levels > 1) {
        // Quarter texel q covers half texels 2q - (floor(s / 2) mod 2) .. +1.
        step(half.color[0].tex, quarter, [pmod(Math.floor(sx / 2), 2), pmod(Math.floor(sy / 2), 2)]);
        blur(quarter, quarterB);
      }
    },
  };
  return pass;
}
