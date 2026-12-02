// render/water.js: water pools into the G-buffer. Lane F.
// A pool is physics/watersim.js's WaterPool: a rest line plus one spring offset per 2 px column.
// Each pool is one scissored full-target triangle; the column offsets go up in one row of a
// 1024 x 8 R32F data texture (texelFetch, never filtered, G9). The surface is a hard 1 px bright
// line, the body is three flat depth bands with sparse drifting glints, all flagged WET so the
// composite can add its mirror and streaks. Opaque, drawn behind entities
// (LAYER.DECOR_BACK, top of its sort range): a wading character stays readable.
//
// Wiring (TD): createProgramSet(ctx, [..., waterProgramDef()]);
//   waterDraw = createWaterDraw(ctx, registry, programs, { rampId: palette.rampId })
//   in the 'gbuffer' pass: waterDraw.draw(view, room.water)
// A pool may carry `ramp` (palette ramp id) to override the default 'glass' ramp (Undercroft
// brown water: pool.ramp = palette.rampId('rust')).

import { LAYER, GFLAG, DEPTH_SORT_RANGE, depthZ } from '../contracts.js';
import { LOW_W, LOW_H, PAD_X, PAD_Y } from '../config.js';
import { drawFullscreen } from '../gl/fullscreen.js';
import { MR, matRampTable } from '../shaders/chunks/materials.glsl.js';

export const WATER_PROGRAM = 'water';
export const WATER_UNIFORMS = Object.freeze(['uCols', 'uPool', 'uInfo', 'uDepth']);
export const WATER_MAX_POOLS = 8;
export const WATER_MAX_COLS = 1024;
/** Rows above the rest line that a splash can reach (watersim MAX_OFFSET). */
const SPLASH_PAD = 12;

export const WATER_VS = `
// ---- water: vertex ----
layout(location = 0) in vec2 aPos;
uniform float uDepth;
void main() { gl_Position = vec4(aPos, pvClipZ(uDepth), 1.0); }
`;

export const WATER_FS = `
// ---- water: fragment ----
uniform sampler2D uCols;   // R32F, row = pool slot, x = column
uniform vec4 uPool;        // x, rest y, w, h
uniform ivec4 uInfo;       // texture row, column count, column width px, ramp id
void main() {
  vec2 wpf = pvWorld(gl_FragCoord.xy);
  ivec2 wp = pvWorldPx(gl_FragCoord.xy);
  vec2 q = wpf - uPool.xy;
  if (q.x < 0.0 || q.x >= uPool.z || q.y >= uPool.w) discard;
  int col = clamp(int(q.x) / max(uInfo.z, 1), 0, uInfo.y - 1);
  float off = floor(texelFetch(uCols, ivec2(col, uInfo.x), 0).r + 0.5);
  float d = q.y - off;                       // px below the surface, 0.5 on the surface row
  if (d < 0.0) discard;
  int step6 = int(floor(uTime.x / 10.0));    // 6 Hz
  int shade; vec3 n = vec3(0.0, 1e-5, 1.0);
  if (d < 1.0) { shade = 2; n = normalize(vec3(0.0, 0.6, 0.8)); }
  else if (d < 2.0) shade = 0;
  else {
    shade = d < 7.0 ? -1 : (d < 18.0 ? -2 : -3);
    // Glints: 3 px dashes that drift one pixel per step, thinner with depth.
    float h = pvRand3(ivec3((wp.x + step6) >> 2, wp.y, (wp.x + step6) >> 6));
    if (((wp.x + step6) & 3) != 3 && h < (d < 7.0 ? 0.06 : 0.025)) shade += 1;
  }
  oG0 = pvPackG0(uInfo.w, shade, 0.0, 0);
  oG1 = pvPackG1(n, 2.0, ${GFLAG.WET | GFLAG.RECV_SHADOW});
  oG2 = pvNoEmissive();
}
`;

export function waterProgramDef() {
  return { name: WATER_PROGRAM, vs: ['contract', WATER_VS], fs: ['contract', 'gbufferOut', WATER_FS], uniforms: WATER_UNIFORMS.slice(), blocks: ['Frame'] };
}

/**
 * @param {{gl: WebGL2RenderingContext}} ctx
 * @param {import('../gl/resources.js').Registry} registry
 * @param {{use: (name:string) => {u: object}}} programs set that contains waterProgramDef()
 * @param {{rampId?: (name:string) => number, ramp?: number, unit?: number}} [opts]
 */
export function createWaterDraw(ctx, registry, programs, opts) {
  const o = opts || {};
  const unit = o.unit === undefined ? 0 : o.unit;
  const defaultRamp = o.ramp || matRampTable(o.rampId || null)[MR.GLASS];
  const cols = registry.texture2D('water.cols', { w: WATER_MAX_COLS, h: WATER_MAX_POOLS, format: 'R32F', filter: 'nearest', wrap: 'clamp' });
  const z = depthZ(LAYER.DECOR_BACK, DEPTH_SORT_RANGE * 0.999);

  const waterDraw = {
    /** Pools skipped by the last draw (more than WATER_MAX_POOLS in view, or wider than 2048 px). */
    skipped: 0,

    /**
     * Draw every pool that touches the padded view. One draw call and one 1-row upload per
     * visible pool. No allocation.
     * @param {{camIntX:number, camIntY:number}} view
     * @param {import('../physics/watersim.js').WaterPool[]} pools
     */
    draw(view, pools) {
      waterDraw.skipped = 0;
      if (!pools || pools.length === 0) return;
      const gl = ctx.gl;
      const ox = view.camIntX - PAD_X, oy = view.camIntY - PAD_Y;
      let prog = null, slot = 0;
      for (let i = 0; i < pools.length; i++) {
        const p = pools[i];
        let sx0 = Math.floor(p.x - ox), sy0 = Math.floor(p.y - SPLASH_PAD - oy);
        let sx1 = Math.ceil(p.x + p.w - ox), sy1 = Math.ceil(p.y + p.h - oy);
        if (sx0 < 0) sx0 = 0; if (sy0 < 0) sy0 = 0; if (sx1 > LOW_W) sx1 = LOW_W; if (sy1 > LOW_H) sy1 = LOW_H;
        if (sx1 <= sx0 || sy1 <= sy0) continue;
        if (slot >= WATER_MAX_POOLS || p.n > WATER_MAX_COLS) { waterDraw.skipped++; continue; }
        if (!prog) {
          prog = programs.use(WATER_PROGRAM);
          gl.uniform1i(prog.u.uCols, unit);
          gl.uniform1f(prog.u.uDepth, z);
          gl.enable(gl.SCISSOR_TEST);
        }
        cols.sub(0, slot, p.n, 1, p.off, 0);     // binds on the registry's scratch unit
        cols.bind(unit);
        gl.uniform4f(prog.u.uPool, p.x, p.y, p.w, p.h);
        gl.uniform4i(prog.u.uInfo, slot, p.n, p.colW, p.ramp || defaultRamp);
        gl.scissor(sx0, sy0, sx1 - sx0, sy1 - sy0);   // row 0 of a low-res target is the top of the view (no flip)
        drawFullscreen(ctx);
        slot++;
      }
      if (prog) { gl.disable(gl.SCISSOR_TEST); gl.activeTexture(gl.TEXTURE0); }
    },
  };
  return waterDraw;
}
