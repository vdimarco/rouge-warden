// Upscale to the canvas: nearest, integer scale S, shifted by the camera remainder (frac * S
// device pixels), margin cropped. Also the pass-view shader used by setDebug({ pass }).
import { program, drawFullscreen, FULLSCREEN_VS } from '../gl/index.js';
import { UPSCALE_FS, VIEW_FS } from './shaders/upscale.glsl.js';

export const VIEW_MODES = { copy: 0, normal: 1, id: 2, depthPacked: 3, depthGray: 4, material: 6 };

export function createUpscalePass(gl) {
  let up, view;
  return {
    build() {
      up = program(gl, FULLSCREEN_VS, UPSCALE_FS, { name: 'upscale' });
      view = program(gl, FULLSCREEN_VS, VIEW_FS, { name: 'pass-view' });
    },
    // src: final low-res texture; device: [w, h]; frac: camera remainder in texels.
    draw(src, device, scale, frac, stats) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, device[0], device[1]);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(up.prog);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(up.u.uSrc, 0);
      gl.uniform4f(up.u.uUp, scale, frac[0], frac[1], 1);
      drawFullscreen(gl);
      if (stats) stats.draws++;
    },
    // Draw a pass view of `src` (or of the depth texture) into the bound target.
    view(src, depthTex, mode) {
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(view.prog);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(view.u.uSrc, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depthTex); gl.uniform1i(view.u.uDepthSrc, 1);
      gl.uniform1i(view.u.uMode, mode);
      drawFullscreen(gl);
    },
  };
}
