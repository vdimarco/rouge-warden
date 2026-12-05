// render/framegraph.js: every render target and the pass order of SYNTHESIS 1.3 (with G7, G18). Lane C.
//
// Pass order of render(view). "drawers" are functions other lanes add with addDrawer(); "stage"
// is one function another lane sets with setStage().
//
//   0  stage 'prepare'       before the uniform blocks are filled (light culling, setLightCount)
//      Frame + Biome blocks   filled from the view and uploaded; bound to bindings 0 and 1
//   1  parallax              built-in city (parallax.js) into par0..2, then drawers 'parallax'
//   2  gbuffer               clear, then drawers 'gbuffer'  -> g0, g1, g2 + depth
//   3  stage 'occluder'      seed + JFA + SDF resolve (passes 3 and 4)  -> sdf
//   5  stage 'atlas'         shadow atlas                    -> atlas
//   6  stage 'gi'            flood or cascades               -> gi
//   7  stage 'direct'        direct lights                   -> light, fogLight
//   8  stage 'composite'     quantize, outline, grade        -> scene   (built-in stand-in when unset)
//      coverage              makes `scene` premultiplied: alpha 1 on drawn and outline pixels, 0 elsewhere
//      debug view            replaces `scene` when a view other than 'lit' is selected (then no FX)
//   9  drawers 'fx'          forward FX into `scene`, G-buffer depth read-only, blend on
//  10  bloom                 scene + g2 + parallax -> bloom0..3
//  11  present               sky, parallax, scene, bloom, vignette -> backbuffer
//  12  drawers 'hud'         backbuffer, through hudlayer.js
//
// Contracts this file sets for other lanes (also in docs/log/C.md):
//   - G-buffer clear: g0 = (0, 128, 0, 0) / 255, g1 = (0, 0, 0, 0), g2 = 0, depth 1. g1.rg = 0 marks
//     "nothing drawn here" (chunk 'fg.empty': fgEmpty(g1)).
//   - `scene` holds premultiplied alpha after pass 8. Empty pixels are (0, 0, 0, 0) and show the
//     parallax city and the sky in present. FX blend state on entry to an 'fx' drawer is
//     blendFuncSeparate(SRC_ALPHA, ONE_MINUS_SRC_ALPHA, ONE, ONE_MINUS_SRC_ALPHA), which keeps it so.
//   - Drawers and stages may change program, textures, VAO and uniforms freely. The frame graph
//     re-applies blend, depth, scissor and colour mask state before every 'gbuffer' and 'fx' drawer,
//     so those drawers may leave them changed. A drawer on another pass that changes blend, depth,
//     scissor, colour mask or the bound framebuffer must put them back.
//   - Texture unit 0 is active when a drawer or stage is called. The framebuffer of the pass is
//     bound again before every drawer.
//
// Context loss: every GPU object here is a registry handle, the uniform blocks are uploaded every
// frame and no GL object or `gl` reference is kept, so registry.restoreAll() + programs.restore()
// is all a restore needs. render() returns at once while the context is lost or programs are not
// ready.

import {
  INTERNAL_W, INTERNAL_H, LOW_W, LOW_H, PAD_X, PAD_Y, TILE, DT, RENDER, LIGHTING, SCALE_MODE,
} from '../config.js';
import { UBO, DRAW_PASSES, TARGETS, DEBUG_VIEWS } from '../contracts.js';
import { createPresent, presentProgramDef, LAYOUT } from './present.js';
import { createBloom, bloomProgramDef } from './bloom.js';
import { createParallax, parallaxProgramDef } from './parallax.js';
import { createDebugViews, utilProgramDef, debugViewId, setDebugView, DEBUG_SOURCE } from './debugviews.js';
import { createHudLayer, hudFillProgramDef } from './hudlayer.js';

export const STAGES = Object.freeze(['prepare', 'occluder', 'atlas', 'gi', 'direct', 'composite']);
/** Stages 3 to 7, in order, with the profiler name of each. */
const LIGHT_STAGES = Object.freeze(['occluder', 'atlas', 'gi', 'direct']);

/** Every program lane C needs. Spread into the list given to createProgramSet. Five programs. */
export function frameGraphProgramDefs() {
  return [parallaxProgramDef(), utilProgramDef(), bloomProgramDef(), presentProgramDef(), hudFillProgramDef()];
}

/** Biome block values used until setBiome() gives others. Colours are the scaffold palette's. */
export const BIOME_DEFAULTS = Object.freeze({
  ambient: Object.freeze([0.10, 0.12, 0.16]), ambientFloor: 0.3,
  void: '#05070d', outlineMix: RENDER.outlineVoidMix,
  fog: Object.freeze({ color: '#1f5e63', density: 0, falloff: 0.01, noiseScale: 1 / 48, scrollX: 4, scrollY: 0 }),
  haze: Object.freeze({ top: '#05070d', bottom: '#1f5e63' }),
  bloom: Object.freeze({ strength: (RENDER.bloomStrengthMin + RENDER.bloomStrengthMax) * 0.5, threshold: RENDER.bloomThreshold }),
  tint: Object.freeze([1, 1, 1]), tintAmount: RENDER.tintAmount,
  weather: Object.freeze({ rain: 0, angle: 0.26, wetness: 0, wind: 0 }),
});

const CLEAR_G0 = new Float32Array([0, 128 / 255, 0, 0]);   // ramp 0 (void), shade 0, no dither, terrain
const CLEAR_G1 = new Float32Array([0, 0, 0, 0]);           // the "empty" marker, see fgEmpty
const CLEAR_ZERO = new Float32Array([0, 0, 0, 0]);
const CLEAR_DEPTH = new Float32Array([1]);

/** '#rrggbb' or [r, g, b] in 0..1 -> out[o..o+2]. Unknown input leaves `out` unchanged. */
function putRgb(v, out, o) {
  if (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) {
    const n = parseInt(v.slice(1), 16);
    out[o] = ((n >> 16) & 255) / 255; out[o + 1] = ((n >> 8) & 255) / 255; out[o + 2] = (n & 255) / 255;
  } else if (v && v.length >= 3) { out[o] = +v[0]; out[o + 1] = +v[1]; out[o + 2] = +v[2]; }
}
const num = (v, d) => (typeof v === 'number' && v === v ? v : d);

/**
 * @param {import('../gl/context.js').GLContext} ctx
 * @param {import('../gl/resources.js').Registry} registry
 * @param {import('../gl/shaders.js').ProgramSet} programs a set that contains frameGraphProgramDefs()
 * @param {object} quality one of config.QUALITY
 * @param {{rampId?: (name: string) => number, scaleMode?: 'fill'|'integer', profiler?: object}} [opts]
 * @returns {FrameGraph}
 */
export function createFrameGraph(ctx, registry, programs, quality, opts) {
  const o = opts || {};
  const frameData = new Float32Array(UBO.FRAME.vec4s * 4);
  const biomeData = new Float32Array(UBO.BIOME.vec4s * 4);
  /** @type {{[pass: string]: {fn: Function, order: number}[]}} */
  const drawers = { parallax: [], gbuffer: [], fx: [], hud: [] };
  /** @type {{[stage: string]: Function|null}} */
  const stages = { prepare: null, occluder: null, atlas: null, gi: null, direct: null, composite: null };
  let profiler = o.profiler || null;
  let rampTex = null;
  let biomeDef = null;
  let lightCount = 0;

  // ---- targets ------------------------------------------------------------------------------
  const low = (name, format, filter) => registry.texture2D(name, { w: LOW_W, h: LOW_H, format, filter, wrap: 'clamp' });
  const targets = {
    g0: low('g0', 'RGBA8', 'nearest'),
    g1: low('g1', 'RGBA8', 'nearest'),
    g2: low('g2', 'RGBA8', 'nearest'),
    depth: registry.renderbuffer('depth', LOW_W, LOW_H, 'DEPTH_COMPONENT24'),
    sdf: null, atlas: null, light: null, fogLight: null, gi: null,
    scene: low('scene', 'RGBA8', 'linear'),      // LINEAR for the one sharp-bilinear fetch in present
    /** @type {object[]} */ bloom: null,
    /** @type {object[]} */ par: null,
  };
  /**
   * The lighting targets (section 1.3 table, last two columns). Lane D's modules create textures of
   * the same registry names, and the registry hands back the same handle for a name, so whichever
   * side runs first the two lanes share one texture. Rules that keep the frame graph from undoing
   * lane D's specs:
   *   - a name that already exists in the registry is adopted as it is, never re-specced;
   *   - on a quality change a target is re-specced only if its format and size are still the ones
   *     the frame graph gave it last (if lane D re-specced it since, it is lane D's and is left alone).
   */
  const LIGHT_NAMES = ['sdf', 'atlas', 'light', 'fogLight', 'gi'];
  /** name -> 'format WxH' the frame graph last gave it; absent = not ours. */
  const mine = {};
  function specLighting(q) {
    const fl = !!(q.float && ctx.caps.float);
    const half = q.lightScale === 0.5 || !fl;
    const lw = half ? LOW_W / 2 : LOW_W, lh = half ? LOW_H / 2 : LOW_H;
    const specs = {
      sdf: { w: LOW_W, h: LOW_H, format: fl ? 'RGBA16F' : 'RGBA8', filter: fl ? 'linear' : 'nearest', wrap: 'clamp' },
      atlas: { w: LIGHTING.atlasW, h: LIGHTING.atlasH, format: fl ? 'R16F' : 'RGBA8', filter: fl ? 'linear' : 'nearest', wrap: 'repeatX' },
      light: { w: lw, h: lh, format: fl ? 'RGBA16F' : 'RGBA8', filter: 'linear', wrap: 'clamp' },
      fogLight: { w: lw, h: lh, format: fl ? 'RGBA16F' : 'RGBA8', filter: 'linear', wrap: 'clamp' },
      gi: { w: LIGHTING.floodW || LOW_W / 4, h: LIGHTING.floodH || LOW_H / 4, format: 'RGBA8', filter: 'linear', wrap: 'clamp' },
    };
    for (let i = 0; i < LIGHT_NAMES.length; i++) {
      const n = LIGHT_NAMES[i], sp = specs[n];
      const have = registry.get(n, 'tex');
      if (have && (!(n in mine) || mine[n] !== `${have.format} ${have.w}x${have.h}`)) { targets[n] = have; delete mine[n]; continue; }
      targets[n] = registry.texture2D(n, sp);
      mine[n] = `${sp.format} ${sp.w}x${sp.h}`;
    }
  }
  specLighting(quality);

  const fbos = {
    gbuffer: registry.fbo('gbuffer', { color: [targets.g0, targets.g1, targets.g2], depth: targets.depth }),
    scene: registry.fbo('scene', { color: [targets.scene], depth: targets.depth }),   // G18: the G-buffer's depth, mask off
    g0: registry.fbo('read.g0', { color: [targets.g0] }),
    g1: registry.fbo('read.g1', { color: [targets.g1] }),
    g2: registry.fbo('read.g2', { color: [targets.g2] }),
    scratch: null,
  };
  const scratch = low('fg.scratch', 'RGBA8', 'nearest');
  fbos.scratch = registry.fbo('fg.scratch', { color: [scratch] });
  const ubos = {
    frame: registry.buffer('ubo.frame', frameData.byteLength, 'dynamic'),
    biome: registry.buffer('ubo.biome', biomeData.byteLength, 'dynamic'),
  };

  // ---- lane C modules -------------------------------------------------------------------------
  const present = createPresent(ctx, registry, programs);
  const bloom = createBloom(ctx, registry, programs, quality.bloomMips);
  const parallax = createParallax(ctx, registry, programs, { rampId: o.rampId });
  const util = createDebugViews(ctx, registry, programs);
  const hud = createHudLayer(ctx, programs);
  targets.bloom = bloom.tex;
  targets.par = parallax.tex;
  present.parFrac = parallax.frac;
  present.strengthSrc = biomeData;
  present.strengthIndex = UBO.BIOME.HAZE_TOP * 4 + 3;

  function gpuBegin(name) { if (profiler) profiler.gpuBegin(name); }
  function gpuEnd() { if (profiler) profiler.gpuEnd(); }

  function fillBiome(def) {
    const d = def || {}, D = BIOME_DEFAULTS, b = biomeData, pal = d.palette || null;
    let s = UBO.BIOME.AMBIENT * 4;
    putRgb(D.ambient, b, s); putRgb(d.ambient, b, s); b[s + 3] = num(d.ambientFloor, D.ambientFloor);
    s = UBO.BIOME.VOID * 4;
    putRgb(D.void, b, s); if (pal) putRgb(pal.void, b, s); putRgb(d.void, b, s); b[s + 3] = num(d.outlineMix, D.outlineMix);
    const fog = d.fog || {};
    s = UBO.BIOME.FOG_COLOR * 4;
    putRgb(D.fog.color, b, s); putRgb(fog.color, b, s); b[s + 3] = num(fog.density, D.fog.density);
    s = UBO.BIOME.FOG_PARAMS * 4;
    b[s] = num(fog.falloff, D.fog.falloff); b[s + 1] = num(fog.noiseScale, D.fog.noiseScale);
    b[s + 2] = num(fog.scrollX, D.fog.scrollX); b[s + 3] = num(fog.scrollY, D.fog.scrollY);
    const haze = d.haze || (pal && pal.haze) || {}, bl = d.bloom || {};
    s = UBO.BIOME.HAZE_TOP * 4;
    putRgb(D.haze.top, b, s); putRgb(haze.top, b, s); b[s + 3] = num(bl.strength, D.bloom.strength);
    s = UBO.BIOME.HAZE_BOTTOM * 4;
    putRgb(D.haze.bottom, b, s); putRgb(haze.bottom, b, s); b[s + 3] = num(bl.threshold, D.bloom.threshold);
    s = UBO.BIOME.TINT * 4;
    putRgb(D.tint, b, s); putRgb(d.tint, b, s); b[s + 3] = num(d.tintAmount, D.tintAmount);
    const w = d.weather || {};
    s = UBO.BIOME.WEATHER * 4;
    b[s] = num(w.rain, D.weather.rain); b[s + 1] = num(w.angle, D.weather.angle);
    b[s + 2] = num(w.wetness, D.weather.wetness); b[s + 3] = num(w.wind, D.weather.wind);
  }
  fillBiome(null);

  // No double crosses a call boundary here (V8 boxes double arguments and return values): the
  // present scale is read from present.layoutData, not passed in.
  function fillFrame(view) {
    const f = frameData, q = fg.quality;
    let s = UBO.FRAME.VIEW * 4;
    f[s] = view.camIntX; f[s + 1] = view.camIntY; f[s + 2] = view.camFracX; f[s + 3] = view.camFracY;
    s = UBO.FRAME.ORIGIN * 4;
    f[s] = view.camIntX - PAD_X; f[s + 1] = view.camIntY - PAD_Y; f[s + 2] = 1 / LOW_W; f[s + 3] = 1 / LOW_H;
    s = UBO.FRAME.SIZE * 4;
    f[s] = INTERNAL_W; f[s + 1] = INTERNAL_H; f[s + 2] = LOW_W; f[s + 3] = LOW_H;
    s = UBO.FRAME.PAD * 4;
    f[s] = PAD_X; f[s + 1] = PAD_Y; f[s + 2] = view.zoom > 0 ? view.zoom : 1; f[s + 3] = TILE;
    s = UBO.FRAME.TIME * 4;
    f[s] = view.tick; f[s + 1] = view.tick * DT; f[s + 2] = view.alpha; f[s + 3] = fg.frame;
    s = UBO.FRAME.BACK * 4;
    f[s] = view.backW; f[s + 1] = view.backH; f[s + 2] = present.layoutData[LAYOUT.SCALE]; f[s + 3] = lightCount;
    s = UBO.FRAME.QUALITY * 4;
    f[s] = q.shadowSteps; f[s + 1] = q.shadowTaps; f[s + 2] = q.gi === 'cascades' ? 1 : 0; f[s + 3] = bloom.mips;
    s = UBO.FRAME.DEBUG * 4;
    f[s] = debugViewId();
  }

  function uploadBlocks() {
    const gl = ctx.gl;
    gl.bindBuffer(gl.UNIFORM_BUFFER, ubos.frame.obj);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, frameData);
    gl.bindBuffer(gl.UNIFORM_BUFFER, ubos.biome.obj);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, biomeData);
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, UBO.FRAME.binding, ubos.frame.obj);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, UBO.BIOME.binding, ubos.biome.obj);
  }

  /** State every low-res full-screen pass starts from. */
  function flatState() {
    const gl = ctx.gl;
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
    gl.depthMask(false);
    gl.colorMask(true, true, true, true);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** G-buffer pass state: depth test and write, no blend. */
  function gbufferState(gl) {
    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.colorMask(true, true, true, true);
  }
  /** FX pass state: G-buffer depth read-only, straight-alpha source over the premultiplied scene. */
  function fxState(gl) {
    gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
    gl.colorMask(true, true, true, true);
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  // `state` (optional) re-applies the pass state before every drawer, so a drawer that leaves blend
  // or depth changed (fxDraw.flush ends with both off) cannot break the next one (round-2 code 6).
  function runDrawers(list, fbo, view, state) {
    const gl = ctx.gl;
    for (let i = 0; i < list.length; i++) {
      if (fbo) fbo.bind();
      else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, view.backW, view.backH); }
      if (state) state(gl);
      gl.activeTexture(gl.TEXTURE0);
      list[i].fn(view, fg);
    }
  }

  const fg = {
    targets, fbos, ubos,
    present, bloom, parallax, hud, util,
    /** Frame and Biome block contents. Write a slot (contracts.UBO) before render() to override it. */
    frameData, biomeData,
    quality,
    /** 'fill' (snaps to a whole scale when the window is close to one) or 'integer'. */
    scaleMode: o.scaleMode || SCALE_MODE,
    /**
     * Who decides which `scene` pixels are empty (and so show the city).
     *   'graph' (default)  the composite stage may write anything opaque. The frame graph's coverage
     *                      pass keeps drawn pixels and the 1 px ring around OUTLINE entities and
     *                      zeroes the rest. Glow that the stage drew on empty pixels is lost.
     *   'composite'        the stage wrote alpha itself: 1 on geometry and outline pixels, 0 on
     *                      empty ones (lane D's composite does). Its rgb on alpha-0 pixels may be
     *                      "void colour + glow"; the frame graph takes the void colour back out, so
     *                      fog and shafts over the open view are added onto the city in present.
     */
    coverage: 'graph',
    /**
     * Debug views the composite stage draws itself (it reads Frame uDebug.x). For these the frame
     * graph's own decode pass is skipped. Lane D's composite: ['sdf', 'direct', 'gi'].
     */
    stageDebugViews: [],
    /**
     * true: setQuality() re-specs the lighting targets the frame graph owns to the tier's formats
     * (RGBA8 and half size without float). Set to false automatically when a lighting stage is
     * plugged in; set it back to true when lane D has the no-float path.
     */
    lightingFollowsQuality: true,
    /** Names of the lighting targets the frame graph still owns the spec of (see specLighting). */
    ownedLightingTargets() { return LIGHT_NAMES.filter((n) => n in mine); },
    /** Render-call counter in Frame uTime.w. Set it to 0 on scene load; use uTime.x (tick) for anything deterministic. */
    frame: 0,
    /** Full-screen draws issued by lane C in the last render() (add to the profiler's 'draws'). */
    stats: { draws: 0 },

    /**
     * Add a drawer to a pass. Lower `order` runs first; equal orders run in the order added.
     * fn(view, frameGraph). Passes: 'parallax' (par2 bound, premultiplied target), 'gbuffer',
     * 'fx', 'hud' (between hud.begin and hud.end; frameGraph.hud has the layout and projection).
     * @returns {Function} call it to remove the drawer
     */
    addDrawer(pass, fn, order) {
      const list = drawers[pass];
      if (!list) throw new Error(`frameGraph.addDrawer: unknown pass "${pass}" (have ${DRAW_PASSES.join(', ')})`);
      if (typeof fn !== 'function') throw new Error('frameGraph.addDrawer: fn is not a function');
      const rec = { fn, order: order || 0 };
      let i = list.length;
      while (i > 0 && list[i - 1].order > rec.order) i--;
      list.splice(i, 0, rec);
      return () => { const k = list.indexOf(rec); if (k >= 0) list.splice(k, 1); };
    },

    /**
     * Plug one lighting stage in: fn(view, targets, frameGraph), or null to unplug.
     * 'prepare' runs before the uniform blocks are filled. The others run in the order of
     * the table at the top of this file, each inside its own profiler GPU span of the same name.
     */
    setStage(name, fn) {
      if (!(name in stages)) throw new Error(`frameGraph.setStage: unknown stage "${name}" (have ${STAGES.join(', ')})`);
      stages[name] = fn || null;
      // Lane D's modules are float-path only today: once one of them is plugged in, a quality
      // change must not turn its targets into the RGBA8 formats.
      if (fn && LIGHT_STAGES.indexOf(name) >= 0) fg.lightingFollowsQuality = false;
    },

    /** Replace a lighting target with another lane's handle (e.g. the texture occluder.build returns). */
    setTarget(name, handle) {
      if (!(name in targets) || name === 'bloom' || name === 'par') throw new Error(`frameGraph.setTarget: cannot set "${name}"`);
      targets[name] = handle;
    },

    /** Give the ramp texture and ramp-name resolver: setPalette(palette) with lane E's palette object. */
    setPalette(palette) {
      rampTex = palette ? palette.rampTex : null;
      parallax.setRampTexture(rampTex);
      if (palette && typeof palette.rampId === 'function') parallax.setRampResolver((n) => palette.rampId(n));
      parallax.setBiome(biomeDef);
      present.rampTex = rampTex;
      present.skyRamp = parallax.skyRamp;
    },

    /**
     * Fill the Biome block and the parallax settings from a biome definition. Every field is
     * optional (BIOME_DEFAULTS): { ambient: rgb, ambientFloor, void: rgb, outlineMix,
     * fog: { color, density, falloff, noiseScale, scrollX, scrollY }, haze: { top, bottom },
     * bloom: { strength, threshold }, tint: rgb, tintAmount, weather: { rain, angle, wetness, wind },
     * parallax: {...see parallax.js}, palette: PaletteDef }. rgb = '#rrggbb' or [r, g, b] in 0..1.
     */
    setBiome(def) {
      biomeDef = def || null;
      fillBiome(biomeDef);
      parallax.setBiome(biomeDef);
      present.skyRamp = parallax.skyRamp;
    },

    setQuality(q) {
      const floatChanged = !!q.float !== !!fg.quality.float || q.lightScale !== fg.quality.lightScale;
      fg.quality = q;
      bloom.setMips(q.bloomMips);
      if (floatChanged && fg.lightingFollowsQuality) specLighting(q);   // re-spec in place: handles stay, FBOs that use them are rebuilt
    },

    setProfiler(p) { profiler = p || null; },
    /** Visible light count for Frame uBack.w. Call from the 'prepare' stage or before render(). */
    setLightCount(n) { lightCount = n | 0; },
    /** Same as the module function setDebugView(name). */
    setDebugView(name) { setDebugView(name); },

    /** Run passes 1 to 12 for this view. No allocation. */
    render(view) {
      if (ctx.lost || !programs.ready) return;
      const gl = ctx.gl;
      if (!(view.backW > 0)) { view.backW = gl.drawingBufferWidth; view.backH = gl.drawingBufferHeight; }
      if (stages.prepare) stages.prepare(view, targets, fg);
      present.layout(view.backW, view.backH, fg.scaleMode);
      fg.frame++;
      fillFrame(view);
      uploadBlocks();
      let draws = 0;

      // 1. Parallax.
      gpuBegin('parallax');
      flatState();
      parallax.draw(view);
      draws += parallax.draws;
      if (drawers.parallax.length) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);      // premultiplied
        runDrawers(drawers.parallax, parallax.fbo[2], view);
        gl.disable(gl.BLEND);
      }
      gpuEnd();

      // 2. G-buffer.
      gpuBegin('gbuffer');
      flatState();
      fbos.gbuffer.bind();
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.clearBufferfv(gl.COLOR, 0, CLEAR_G0);
      gl.clearBufferfv(gl.COLOR, 1, CLEAR_G1);
      gl.clearBufferfv(gl.COLOR, 2, CLEAR_ZERO);
      gl.clearBufferfv(gl.DEPTH, 0, CLEAR_DEPTH);
      runDrawers(drawers.gbuffer, fbos.gbuffer, view, gbufferState);
      gpuEnd();

      // 3 to 7. Lighting stages (lane D).
      for (let i = 0; i < LIGHT_STAGES.length; i++) {
        const st = stages[LIGHT_STAGES[i]];
        if (!st) continue;
        gpuBegin(LIGHT_STAGES[i]);
        flatState();
        st(view, targets, fg);
        gpuEnd();
      }

      // 8. Composite, then coverage.
      gpuBegin('composite');
      flatState();
      const debug = debugViewId();
      const stageView = debug > 1 && stages.composite !== null && fg.stageDebugViews.indexOf(DEBUG_VIEWS[debug - 1]) >= 0;
      if (stages.composite) {
        fbos.scene.bind();                       // the stage draws into the bound framebuffer
        stages.composite(view, targets, fg);
        if (debug <= 1) {
          flatState(); fbos.scene.bind();
          if (fg.coverage === 'graph') util.coverage(targets); else util.subtractVoid(targets);
          draws++;
        }
      } else {
        fbos.scene.bind();
        util.composite(targets, rampTex);
        draws++;
      }
      if (debug > 1 && !stageView) { flatState(); fbos.scene.bind(); util.view(targets, rampTex, debug); draws++; }
      gpuEnd();

      // 9. Forward FX: scene colour, G-buffer depth read-only.
      if (debug <= 1 && drawers.fx.length) {
        gpuBegin('fx');
        flatState();
        fbos.scene.bind();
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        runDrawers(drawers.fx, fbos.scene, view, fxState);
        gpuEnd();
      }

      // 10. Bloom.
      gpuBegin('bloom');
      flatState();
      const showPar = debug <= 1 ? parallax.draws : 0;
      let bloomTex = null;
      if (debug <= 1) { bloomTex = bloom.run(targets.scene, targets.g2, targets.par, showPar); draws += bloom.draws; }
      gpuEnd();

      // 11. Present.
      gpuBegin('present');
      present.parCount = showPar;
      const skyRamp = present.skyRamp;
      if (debug > 1) present.skyRamp = -1;
      present.draw(view, targets.scene, bloomTex, targets.par, fg.scaleMode);
      present.skyRamp = skyRamp;
      draws++;
      gpuEnd();

      // 12. HUD.
      if (drawers.hud.length) {
        gpuBegin('hud');
        hud.begin(view, present.layoutData);
        for (let i = 0; i < drawers.hud.length; i++) {
          drawers.hud[i].fn(view, fg);
          gl.activeTexture(gl.TEXTURE0);
        }
        hud.end();
        gpuEnd();
      }

      flatState();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      fg.stats.draws = draws;
    },

    /**
     * Harness only. The picture of the last render() at 1:1: sky + parallax + scene, no bloom, no
     * vignette, no sub-pixel shift. `out` gets the 480x270 view window, RGBA, rows top first.
     * (readTarget('scene', ...) gives the raw premultiplied play layer instead.)
     */
    readScene(out) {
      if (out.length < INTERNAL_W * INTERNAL_H * 4) throw new Error(`frameGraph.readScene: out needs ${INTERNAL_W * INTERNAL_H * 4} bytes`);
      const gl = ctx.gl;
      flatState();
      fbos.scratch.bind();
      const debug = debugViewId() > 1;
      util.flatten(targets, rampTex, targets.scene, debug ? 0 : parallax.draws, debug ? -1 : parallax.skyRamp);
      gl.readPixels(PAD_X, PAD_Y, INTERNAL_W, INTERNAL_H, gl.RGBA, gl.UNSIGNED_BYTE, out);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },

    /**
     * Harness only. A whole 576x352 picture of one target of the last render(), RGBA8, rows top first.
     * Names: contracts.TARGETS, plus 'par0' | 'par1' | 'par2' | 'final'.
     *   g0, g1, g2, scene     the raw bytes
     *   par                   sky + all parallax groups; par0..2 one group, raw
     *   bloom                 bloom mip 0 stretched to 576x352
     *   sdf, atlas, light, fogLight, gi   decoded the way the matching debug view shows them
     *   final                 what readScene returns, with the padding
     *   depth                 not readable in WebGL2 (it is a renderbuffer): throws
     */
    readTarget(name, out) {
      if (out.length < LOW_W * LOW_H * 4) throw new Error(`frameGraph.readTarget: out needs ${LOW_W * LOW_H * 4} bytes`);
      const gl = ctx.gl;
      flatState();
      if (name === 'g0' || name === 'g1' || name === 'g2' || name === 'scene') {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[name].obj);
      } else {
        fbos.scratch.bind();
        gl.clearBufferfv(gl.COLOR, 0, CLEAR_ZERO);
        if (name === 'par') util.flatten(targets, rampTex, null, parallax.draws, parallax.skyRamp);
        else if (name === 'final') util.flatten(targets, rampTex, targets.scene, parallax.draws, parallax.skyRamp);
        else if (name === 'par0' || name === 'par1' || name === 'par2') util.copy(targets, targets.par[+name[3]]);
        else if (name === 'bloom') util.copy(targets, targets.bloom[0]);
        else if (name === 'sdf' || name === 'atlas' || name === 'gi') util.decode(targets, name, targets[name]);
        else if (name === 'light' || name === 'fogLight') util.decode(targets, 'direct', targets[name]);
        else if (name === 'depth') throw new Error('frameGraph.readTarget: "depth" is a renderbuffer and cannot be read back');
        else throw new Error(`frameGraph.readTarget: unknown target "${name}" (have ${TARGETS.join(', ')}, par0, par1, par2, final)`);
      }
      gl.readPixels(0, 0, LOW_W, LOW_H, gl.RGBA, gl.UNSIGNED_BYTE, out);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
  };
  return fg;
}

export { setDebugView, DEBUG_SOURCE, DEBUG_VIEWS, LAYOUT };
