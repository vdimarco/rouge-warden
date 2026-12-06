// Render targets (framebuffers) with one or more color textures and an optional depth texture.
import { track } from './registry.js';
import { tex2D, depthTex, isIntegerFormat } from './texture.js';

// { w, h, color: ['rgba8', ...] or [{ format, filter }], depth: false | true | 16 | 24 | 32 | depthTex object }
export function target(gl, o) {
  const specs = (o.color || []).map((c) => (typeof c === 'string' ? { format: c } : c));
  const t = {
    fb: null, w: o.w, h: o.h,
    color: specs.map((s) => tex2D(gl, { w: o.w, h: o.h, format: s.format, filter: s.filter || 'nearest', wrap: 'clamp' })),
    depth: null,
    attachments: specs.map((_, i) => gl.COLOR_ATTACHMENT0 + i),
    bind() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      gl.viewport(0, 0, t.w, t.h);
    },
    // Clear every attachment: color to `rgba` (default 0), depth to 1.
    clear(rgba) {
      for (let i = 0; i < specs.length; i++) {
        if (isIntegerFormat(specs[i].format)) { clearU[0] = clearU[1] = clearU[2] = clearU[3] = 0; gl.clearBufferuiv(gl.COLOR, i, clearU); }
        else {
          clearF[0] = rgba ? rgba[0] : 0; clearF[1] = rgba ? rgba[1] : 0; clearF[2] = rgba ? rgba[2] : 0; clearF[3] = rgba ? rgba[3] : 0;
          gl.clearBufferfv(gl.COLOR, i, clearF);
        }
      }
      if (t.depth) gl.clearBufferfv(gl.DEPTH, 0, ONE);
    },
    // Tell tilers the depth is no longer needed (after its last read).
    invalidateDepth() {
      if (!t.depth) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, DEPTH_ATT);
    },
    resize(w, h) {
      if (w === t.w && h === t.h) return;
      t.w = w; t.h = h;
      for (const c of t.color) c.resize(w, h);
      if (t.depth && t.ownDepth) t.depth.resize(w, h);
      attach();
    },
  };
  const clearF = new Float32Array(4), clearU = new Uint32Array(4);
  const ONE = new Float32Array([1]);
  const DEPTH_ATT = [gl.DEPTH_ATTACHMENT];
  if (o.depth) {
    if (typeof o.depth === 'object') { t.depth = o.depth; t.ownDepth = false; }
    else { t.depth = depthTex(gl, o.w, o.h, o.depth === true ? 24 : o.depth, false); t.ownDepth = true; }
  }
  function attach() {
    if (!t.fb) t.fb = track(gl, 'framebuffer', gl.createFramebuffer());
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    t.color.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.tex, 0));
    if (t.depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.depth.tex, 0);
    gl.drawBuffers(t.attachments.length ? t.attachments : [gl.NONE]);
    if (!t.attachments.length) gl.readBuffer(gl.NONE);
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (st !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) {
      throw new Error(`render target ${t.w}x${t.h} [${specs.map((s) => s.format).join(',')}] incomplete: 0x${st.toString(16)}`);
    }
  }
  attach();
  return t;
}
