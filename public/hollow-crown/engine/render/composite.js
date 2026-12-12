// Composite pass on the low-res target: outlines, creases and rim, glow halo, light-colored ramps,
// world-anchored Bayer dither and the palette LUT with ramps. Writes the final low-res color, an edge
// mask (for the 'edges' pass view and tests) and the picked palette index with packed edges. Then the
// unit cleanup pass fixes lone unit pixels from those indices, drawn only over the units' screen boxes
// (R2 GFX-light; it was a full-screen copy of both final targets, 1.8 ms a frame in perf.e2e).
// Shaders and rules: shaders/composite.glsl.js.
import { program, drawFullscreen, FULLSCREEN_VS, track } from '../gl/index.js';
import { COMPOSITE_FS, UNIT_CLEAN_FS, UNIT_CLEAN_VS, MAX_CLEAN_RECTS } from './shaders/composite.glsl.js';
import { FRAME_BINDING } from './shaders/common.glsl.js';

// Pool strength as in engine/light (uPoolK), the light share that switches to the light's ramp
// (CR-style R0b 1: "over about 40%") and the lowest luma of a unit interior pixel before the pick
// (above the outline inks #0b0e24 to #151c33; CR-style R0b 11).
export const POOL_K = 1.3, LIGHT_SHARE = 0.4, UNIT_FLOOR = 0.16;

export function createCompositePass(gl) {
  let prog, clean, rectVao;
  const rectData = new Float32Array(MAX_CLEAN_RECTS * 4);
  const bindTex = (pr, unit, name, tex) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(pr.u[name], unit);
  };
  return {
    build() {
      prog = program(gl, FULLSCREEN_VS, COMPOSITE_FS, { name: 'composite' });
      prog.block('Frame', FRAME_BINDING);
      clean = program(gl, UNIT_CLEAN_VS, UNIT_CLEAN_FS, { name: 'unit-clean' });
      rectVao = track(gl, 'vao', gl.createVertexArray());
    },
    // dst: framebuffer with 3 color attachments (final color, final edges, palette index);
    // cleanDst: framebuffer over the final color and edges. t.idx: dst's index texture.
    // t: { lit, albedo, normal, depth, seed, haloMask, glowH, glowQ, atlas, palCol, palLab, place, info, pool, idx } textures;
    // o: { outlines, glow (levels), palette, dither, placeW, placeH, placeCell, pool (map on), dusk (mood weight 0..1) }
    draw(dst, t, o, stats) {
      dst.bind();
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(prog.prog);
      bindTex(prog, 0, 'uLitTex', t.lit); bindTex(prog, 1, 'uAlb', t.albedo); bindTex(prog, 2, 'uNrm', t.normal);
      bindTex(prog, 3, 'uDepthTex', t.depth); bindTex(prog, 4, 'uSeed', t.seed); bindTex(prog, 5, 'uGlowH', t.glowH);
      bindTex(prog, 6, 'uGlowQ', t.glowQ); bindTex(prog, 7, 'uAtlas', t.atlas); bindTex(prog, 8, 'uPalCol', t.palCol);
      bindTex(prog, 9, 'uPalLab', t.palLab); bindTex(prog, 10, 'uPlace', t.place);
      bindTex(prog, 11, 'uHaloMask', t.haloMask); bindTex(prog, 12, 'uInfo', t.info); bindTex(prog, 13, 'uPool', t.pool);
      gl.uniform4i(prog.u.uOpt, o.outlines ? 1 : 0, o.glow | 0, o.palette ? 1 : 0, o.dither ? 1 : 0);
      gl.uniform4f(prog.u.uPlaceInfo, o.placeW, o.placeH, o.placeCell, o.dusk || 0);
      gl.uniform4f(prog.u.uPoolInfo, POOL_K, LIGHT_SHARE, UNIT_FLOOR, o.pool ? 1 : 0);
      drawFullscreen(gl);
      if (stats) stats.draws++;
    },
    // rects: Float32Array of x0, y0, x1, y1 (low-res px) per unit box, n boxes (at most MAX_CLEAN_RECTS).
    clean: (cleanDst, t, o, stats, rects, n) => cleanPass(cleanDst, t, o, stats, rects, n),
  };
  function cleanPass(cleanDst, t, o, stats, rects, n) {
      // Palette or outlines off: the composite's own output is final (as the old copy pass with uOn 0).
      if (!(o.palette && o.outlines) || !n) return;
      cleanDst.bind();
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(clean.prog);
      bindTex(clean, 0, 'uIdx', t.idx); bindTex(clean, 1, 'uPalCol', t.palCol); bindTex(clean, 2, 'uPalLab', t.palLab); bindTex(clean, 3, 'uNrm', t.normal);
      rectData.set(rects.subarray(0, n * 4));
      gl.uniform4fv(clean.u.uRects, rectData);
      gl.uniform2f(clean.u.uSize, cleanDst.w, cleanDst.h);
      gl.bindVertexArray(rectVao);
      gl.drawArrays(gl.TRIANGLES, 0, n * 6);
      gl.bindVertexArray(null);
      if (stats) stats.draws++;
  }
}
