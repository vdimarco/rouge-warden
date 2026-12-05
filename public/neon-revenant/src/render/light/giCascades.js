// render/light/giCascades.js: GI tier B, radiance cascades over the SDF. Lane D.
// Spec: SYNTHESIS G8 (this file follows it line by line), 1.4 item 4 tier B.
//
// Six textures rc0..rc5, 576x352 RGBA16F, LINEAR, CLAMP. Cascade i: probe spacing 2^i px,
// 4^(i+1) rays, interval [(4^i - 1) / 3, (4^i - 1) / 3 + 4^i] px, rays pre-averaged in groups of
// 4, direction-first storage (a 2^i x 2^i grid of tiles, one tile per stored direction, one texel
// per probe). Passes run 5 down to 0; each ray takes at most 8 SDF steps and stops at sd < 0.5;
// a hit reads g2, a miss reads cascade i + 1 with one LINEAR fetch clamped inside its tile;
// cascade 5 misses return the ambient colour; rays that leave the target are misses.
// Linear light: values are stored as square roots.
// Cascade 0 also writes `rcDir`: rg = sum(dir_k * luma_k) / max(sum(luma_k), eps), dir in world
// axes with y DOWN (the composite flips y against the normal).
// Addition to G8: G8 only lets occluders emit. Most emitters here are not occluders, so each ray
// sample also tests the emissive buffer and stops on a lit texel. Cascades 0 and 1 read g2;
// cascades 2 to 5 take up to interval / 8 px per step and read a 144x88 average of g2 (program
// 'giInject' from giFlood.js, target 'rcE') so a thin emitter is not stepped over.
// Not built: quality.rcProbeSpacing0 = 2 (cascade 0 always runs at spacing 1).

import { LOW_W, LOW_H, LIGHTING } from '../../config.js';
import { FULLSCREEN_VS, drawFullscreen } from '../../gl/fullscreen.js';
import { GI_RANGE } from './giFlood.js';

const f = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

const CASCADE_FS = `
// ---- GI cascades: one cascade ----
uniform sampler2D uSdf;     // LINEAR
uniform sampler2D uG2;      // emissive, or the 144x88 averaged emissive for cascades >= 2
uniform sampler2D uUpper;   // cascade i + 1 (LINEAR)
uniform ivec4 uCascade;     // n = 2^i (tiles per side), rays = 4^(i+1), 1 when this is the top cascade, 1 when uG2 is the averaged texture
uniform vec4 uInterval;     // start px, length px, 0, 0
uniform vec3 uRcAmbient;
layout(location = 0) out vec4 oRad;
layout(location = 1) out vec4 oDir;
vec3 emit(vec2 p) {
  if (uCascade.w != 0) { vec3 v = texture(uG2, (p + mod(uOrigin.xy, 4.0)) / PV_LOW).rgb; return v * v * ${f(GI_RANGE)}; }
  vec4 g = texelFetch(uG2, ivec2(p), 0);
  return g.rgb * (g.a * PV_EMISSIVE_MAX);
}
void main() {
  int n = uCascade.x;
  ivec2 tsz = ivec2(PV_LOW) / n;
  ivec2 fc = ivec2(gl_FragCoord.xy);
  ivec2 tile = fc / tsz;
  vec2 pos = (vec2(fc - tile * tsz) + 0.5) * float(n);     // probe position, low-res px
  int j = tile.y * n + tile.x;
  float da = PV_TAU / float(uCascade.y);
  int n2 = n * 2;
  vec2 tsz2 = PV_LOW / float(n2);
  vec2 up = clamp(pos / float(n2), vec2(0.5), tsz2 - 0.5);
  vec3 sum = vec3(0.0);
  vec2 dsum = vec2(0.0);
  float lsum = 0.0;
  for (int q = 0; q < 4; q++) {
    int k = j * 4 + q;
    float ang = (float(k) + 0.5) * da;
    vec2 dir = vec2(cos(ang), sin(ang));
    float t = uInterval.x, tEnd = uInterval.x + uInterval.y;
    bool hit = false;
    vec3 rad = vec3(0.0);
    float stepMax = max(uInterval.y * (1.0 / ${f(LIGHTING.rcStepsPerInterval)}), 1.0);
    for (int s = 0; s < ${LIGHTING.rcStepsPerInterval}; s++) {
      vec2 p = pos + dir * t;
      if (any(lessThan(p, vec2(0.0))) || any(greaterThanEqual(p, PV_LOW))) break;
      // Emitters that are not occluders (signs, lamps, blades) are hit where a sample lands on them.
      vec3 e = emit(p);
      if (max(e.r, max(e.g, e.b)) > 0.02) { hit = true; rad = e; break; }
      float sd = texture(uSdf, p / PV_LOW).b;
      if (sd < ${f(LIGHTING.rcHitDistance)}) {
        // A cascade 0 probe on an occluder pixel: step out once, so surface pixels still receive.
        if (s == 0 && uInterval.x == 0.0) { t += 1.0; continue; }
        hit = true; rad = emit(p + dir); break;
      }
      t += clamp(sd, 0.5, stepMax);
      if (t > tEnd) break;
    }
    if (hit) {
    } else if (uCascade.z != 0) {
      rad = uRcAmbient;
    } else {
      vec2 t2 = vec2(float(k % n2), float(k / n2)) * tsz2;
      vec3 v = texture(uUpper, (t2 + up) / PV_LOW).rgb;
      rad = v * v;
    }
    sum += rad;
    float l = dot(rad, vec3(0.2126, 0.7152, 0.0722));
    dsum += dir * l; lsum += l;
  }
  oRad = vec4(sqrt(sum * 0.25), 1.0);
  oDir = vec4(dsum / max(lsum, 1e-4), 0.0, 1.0);
}
`;

/** Program definitions for createProgramSet. */
export function giCascadesProgramDefs() {
  return [{ name: 'giCascade', vs: [FULLSCREEN_VS], fs: ['contract', CASCADE_FS], uniforms: ['uSdf', 'uG2', 'uUpper', 'uCascade', 'uInterval', 'uRcAmbient'], blocks: ['Frame'] }];
}

/**
 * @param {import('../../gl/context.js').GLContext} ctx
 * @param {object} registry
 * @param {object} programs program set that contains giCascadesProgramDefs()
 * @returns {GI}
 */
export function createGICascades(ctx, registry, programs) {
  if (!ctx.caps.float) throw new Error('giCascades: needs EXT_color_buffer_float (use the flood tier)');
  const N = LIGHTING.rcCascades;
  const spec = { w: LOW_W, h: LOW_H, format: 'RGBA16F', filter: 'linear', wrap: 'clamp' };
  const rc = [], fbos = [];
  for (let i = 0; i < N; i++) rc.push(registry.texture2D('rc' + i, spec));
  const rcDir = registry.texture2D('rcDir', spec);
  for (let i = 0; i < N; i++) fbos.push(registry.fbo('rc' + i, { color: i === 0 ? [rc[0], rcDir] : [rc[i]] }));
  const texE = registry.texture2D('rcE', { w: LIGHTING.floodW, h: LIGHTING.floodH, format: 'RGBA8', filter: 'nearest', wrap: 'clamp' });
  const fboE = registry.fbo('rcE', { color: [texE] });
  const amb3 = new Float32Array(3), interval = new Float32Array(4), casc = new Int32Array(4);
  const gi = {
    tier: 'cascades',
    /** Result: fluence (sqrt-encoded) and mean direction. */
    tex: rc[0],
    dirTex: rcDir,
    rc,
    draws: N + 1,
    run(g2, sdf, ambient) {
      const gl = ctx.gl;
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      let prog = programs.use('giInject');
      fboE.bind();
      g2.bind(0); sdf.bind(1);
      gl.uniform1i(prog.u.uG2, 0); gl.uniform1i(prog.u.uSdf, 1);
      drawFullscreen(ctx);
      prog = programs.use('giCascade');
      sdf.bind(0);
      gl.uniform1i(prog.u.uSdf, 0); gl.uniform1i(prog.u.uG2, 1); gl.uniform1i(prog.u.uUpper, 2);
      // Preallocated arrays: uniform*f with computed doubles boxes them (round-2 code 2.2).
      amb3[0] = ambient[0]; amb3[1] = ambient[1]; amb3[2] = ambient[2];
      gl.uniform3fv(prog.u.uRcAmbient, amb3);
      for (let i = N - 1; i >= 0; i--) {
        const p4 = Math.pow(LIGHTING.rcBase, i);
        fbos[i].bind();
        // The top cascade reads nothing; bind a texture that is not the render target anyway.
        rc[i === N - 1 ? 0 : i + 1].bind(2);
        (i >= 2 ? texE : g2).bind(1);
        casc[0] = 1 << i; casc[1] = p4 * LIGHTING.rcBase; casc[2] = i === N - 1 ? 1 : 0; casc[3] = i >= 2 ? 1 : 0;
        gl.uniform4iv(prog.u.uCascade, casc);
        interval[0] = (p4 - 1) / 3 * LIGHTING.rcT0; interval[1] = p4 * LIGHTING.rcT0;
        gl.uniform4fv(prog.u.uInterval, interval);
        drawFullscreen(ctx);
      }
    },
    bind(unitBase) { rc[0].bind(unitBase); rcDir.bind(unitBase + 1); },
  };
  return gi;
}
