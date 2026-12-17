// Hollow Crown renderer (ARCHITECTURE 2.3 and 3). Owns the frame graph:
//   0 prep (camera snap, instance + bone upload)   2 sun shadow (engine/light, when attached)
//   3 G-buffer (+ grass)   4 light (engine/light, or the stand-in below)   5 water
//   6 effects (decals, particles)   7 glow   8 composite   8b unit marks   8c world UI (bars, numbers, names)   9 upscale   10 UI (engine/ui)
// Everything draws into a low-res target (about 240 rows, 1-texel margin) and is upscaled by a
// whole number with the camera's sub-texel shift (research/rendering.md 2.1, 2.2).
//
// engine/light hook (E3): renderer.setLighting(lighting). Per frame the renderer calls
//   lighting.shadowPass(draw, camera)              before the G-buffer (when shadows are on);
//                                                  draw(lightViewProj) draws the list depth-only
//   lighting.lightPass(gbuffer, camera, fog, litA) instead of the stand-in light pass; it writes
//                                                  lit color and glow seed into litA
// with gbuffer = { target, albedo, normal, depth, low, frame, frameBinding }: `target` is the lit
// target (attachment 0 lit RGBA8, attachment 1 glow seed RGBA8); albedo/normal/depth are texture
// objects ({ tex }); `frame` is the per-frame UBO (bound at frameBinding, layout FRAME_LAYOUT).
// The shadow pass can draw the scene depth-only with renderer.drawDepth(drawList, viewProj).
import { createLog } from '../core/log.js';
import { QUALITY, pickQuality } from '../core/quality.js';
import { hex } from '../core/color.js';
import { createGL, program, target, tex2D, dataTexture, ubo, createGpuTimer, drawFullscreen, FULLSCREEN_VS, track } from '../gl/index.js';
import { lowResSize, canvasDpr } from './size.js';
import { createPixelCamera } from './camera.js';
import { FRAME_LAYOUT, FRAME_BINDING } from './shaders/common.glsl.js';
import { BASICLIGHT_FS } from './shaders/basiclight.glsl.js';
import { PARTICLE_VS, PARTICLE_FS } from './shaders/effects.glsl.js';
import { createDrawList } from './draw.js';
import { uploadMesh, freeMesh, restoreMeshes, getMesh } from './meshes.js';
import { createBones } from './bones.js';
import { createGBufferPass } from './gbuffer.js';
import { createWaterPass } from './water.js';
import { createFoliage } from './foliage.js';
import { createParticles, PARTICLE_FLOATS } from './particles.js';
import { createDecalPass } from './decals.js';
import { createWorldUIPass, setLabelKeepOut, uiScale } from './worldui.js';
import { createGlowPass } from './glow.js';
import { createCompositePass } from './composite.js';
import { MAX_CLEAN_RECTS } from './shaders/composite.glsl.js';
import { INSTANCE_FLOATS, FLAG_UNIT, FLAG_ALLY, FLAG_ENEMY, FLAG_SELF, FLAG_HERO, FLAG_SCALED } from './draw.js';
import { CONFIG } from '../core/config.js';
import { createUpscalePass, VIEW_MODES } from './upscale.js';
import { buildPaletteAtlas, DEFAULT_PALETTE, LUT_N } from './palette.js';
import { createPoolMap } from './poolmap.js';
import { createUnitMarks } from './unitmarks.js';
import { MAX_HERO_PROXY } from './shaders/unitmarks.glsl.js';

export { lowResSize } from './size.js';
export { createPixelCamera } from './camera.js';
export { createDrawList, writeInstance, INSTANCE_FLOATS, FLAG_UNIT, FLAG_NO_OUTLINE, FLAG_ALLY, FLAG_ENEMY, FLAG_SELF, FLAG_HERO, FLAG_SCALED, TERRAIN_ID } from './draw.js';
export { uploadMesh, freeMesh, packVertices, VERTEX_BYTES } from './meshes.js';
export { createParticles, PARTICLE_FLOATS } from './particles.js';
export { buildPaletteLUT, lookupPalette, nearestPalette, buildPaletteAtlas, DEFAULT_PALETTE } from './palette.js';
export { BONES_PER_ROW } from './bones.js';
export { GRASS_FLOATS } from './foliage.js';
export { packDecals } from './decals.js';
export { buildWorldUI, FONT3X5, LETTERS3X5, lastLabels, lastNumbers } from './worldui.js';
export { FRAME_LAYOUT, FRAME_BINDING } from './shaders/common.glsl.js';
export { TEAM_RIM, HIDDEN_LINE } from './unitmarks.js';

const log = createLog('render');
const MAX_FALLBACK_LIGHTS = 64;
// Unit cleanup boxes (unitRects): the mesh's model-space extent grown for animated parts (weapons,
// capes and swings past the bind pose); DEFAULT_EXT for a mesh with no extent.
const UNIT_GROW = 1.3, UNIT_PAD = 0.3, DEFAULT_EXT = [1.6, -0.5, 4.0], FULL_SHARE = 0.7;
const RECT_ID = 4096;
const boxes = new Float32Array(MAX_CLEAN_RECTS * 4), cleanRects = new Float32Array(MAX_CLEAN_RECTS * 4);
const PASSES = ['albedo', 'normal', 'id', 'material', 'depth', 'lit', 'glow', 'edges', 'water', 'final'];

// Character scale (R4 P4A, M-SIZE, user decision D4). The scale at a tile size: config.charScale, and more
// below charRefPpt px a tile (phones and the far zoom step).
export function charScaleAt(ppt, cfg = CONFIG) {
  const boost = ppt > 0 && ppt < cfg.charRefPpt ? Math.min(cfg.charPptMax, Math.pow(cfg.charRefPpt / ppt, cfg.charPptExp)) : 1;
  return cfg.charScale * boost;
}
// Bars and hit numbers over scaled units (R4 P4A): a bar sits BAR_GAP low-res px over the unit's model top
// (the higher of the scaled display height the view gave and the scaled bind-pose top), and is at most
// BAR_FIT of the unit's drawn width (its bind-pose width, 2 x the mesh's xz radius, where the radius is
// capped at BAR_R x its height: a weapon or tail held out does not widen the bar). The 50 deg camera shows the
// back of the unit's top higher than its centre: the bar goes BAR_BACK x half width (uncapped, so wide camp
// monsters too) x tan(pitch) higher.
const UNIT_LIGHT_MAX = 4.5, UNIT_LIGHT_EXP = 0.4; // lights up to this radius may be a unit's own light; radius x k^EXP
const BAR_GAP = 2, BAR_FIT = 0.6, BAR_R = 0.3, BAR_MIN = 6, BAR_BACK = 0.5;
const MAX_UNITS = 1024;

// Default mood until setMood (BIBLE 9.1 dusk). sunDir points toward the light.
const DUSK = {
  sunDir: [-0.82, 0.26, 0.34], keyColor: '#ff9a5a', keyIntensity: 0.75, sky: '#7b5fa8', ground: '#4a3040',
  shadowTint: '#2b1f4a', haze: '#c07a8a', isNight: false,
};
const rgb = (c) => (typeof c === 'string' ? hex(c) : c || [0, 0, 0]);

export function createRenderer(canvas, opts = {}) {
  const listeners = [];
  let lost = false;
  const glc = createGL(canvas, {
    attrs: opts.test ? { preserveDrawingBuffer: true } : undefined,
    onLost: () => { lost = true; },
    onRestored: () => { lost = false; restoreMeshes(gl); build(); for (const fn of listeners) fn(gl); log.info('rebuilt after context restore'); },
  });
  const gl = glc.gl;
  let qualityName = typeof opts.quality === 'string' && QUALITY[opts.quality] ? opts.quality : pickQuality(gl, glc.caps, opts.quality ? { user: opts.quality } : {});
  let pixelSize = opts.pixelSize || 'medium'; // the game sets its setting ('fine' by default, game/ui/settings.js)

  // scale: device px a texel (may be fractional); base: the whole-number classic scale (UI and zoom steps are
  // measured in base texels); detail: texels a base texel (size.js).
  const size = { css: [0, 0], device: [0, 0], low: [0, 0], view: [0, 0], scale: 1, base: 1, detail: 1, line: 1, thin: false, dpr: 1 };
  // viewCull and shadowCache (R2 GFX-perf, default on): the G-buffer view cull and the Low shadow map
  // cache, off for before and after reads. passTimes (R2 GFX-perf): each timed pass waits for the GPU (gl.finish) before and after, and its wall
  // time goes in stats.passMs. For SwiftShader and other targets with no timer queries; it slows the frame.
  const debug = { palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null, wind: 1, bars: true, passTimes: false, viewCull: true, shadowCache: true, teamRims: true, hiddenHeroes: true, heroHalo: true };
  const stats = { cpuMs: 0, gpuMs: {}, passMs: {}, draws: 0, tris: 0, lights: 0, particles: 0 };
  const timer = {};
  const gb = createGBufferPass(gl), water = createWaterPass(gl), foliage = createFoliage(gl);
  const decals = createDecalPass(gl), worldui = createWorldUIPass(gl), glow = createGlowPass(gl);
  const comp = createCompositePass(gl), up = createUpscalePass(gl), pools = createPoolMap(gl);
  const bones = createBones(gl);
  const marks = createUnitMarks(gl);
  let frame, gbuf, litA, litB, fin, idxT, viewT, fxDepth, fxFlat, finView, finUI, finBoth, compFb, lightProg, partProg, partVao = new Map();
  let lightTex, lightData = new Float32Array(MAX_FALLBACK_LIGHTS * 8);
  let glowBuilt = false;
  let palettes = { places: [DEFAULT_PALETTE] }, atlas = null;
  let placeMap = { w: 128, h: 128, cell: 1, data: new Uint8Array(128 * 128) }, placeTex = null;

  // Frame state.
  let cam = null, camInfo = null, time = 0, dt = 0, frameStart = 0, drawList = null;
  let lights = [], fx = null, ui = null, lighting = null, fog = null, mood = DUSK;
  // engine/light reads light colors as [r, g, b] in 0..1; lights may give '#rrggbb'. The output
  // objects and their color arrays are reused by slot, so this allocates nothing per frame
  // (CR-perf R0a 9). Parsed hex colors are cached.
  // R4 P4A: a light that a unit carries (at the unit's feet point) grows with the unit's drawn scale: height
  // over the ground x U.k, radius x U.k^UNIT_LIGHT_EXP, so its pool keeps its rings round the larger body.
  const lightOut = [], hexCache = new Map();
  function lightsRGB() {
    lightOut.length = lights.length;
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      const j = U.k !== 1 && U.n && l.radius <= UNIT_LIGHT_MAX ? unitAt(l.x, l.z, 0.02) : -1;
      if (typeof l.color !== 'string' && j < 0) { lightOut[i] = l; continue; }
      let o = lightOut[i];
      if (!o || !o._own) o = lightOut[i] = { _own: true, color: [0, 0, 0] };
      const col = o.color;
      for (const k in l) if (k !== 'color') o[k] = l[k];
      let c = l.color;
      if (typeof c === 'string') { c = hexCache.get(l.color); if (!c) { c = rgb(l.color); hexCache.set(l.color, c); } }
      col[0] = c[0]; col[1] = c[1]; col[2] = c[2];
      if (j >= 0) { o.radius = l.radius * Math.pow(U.k, UNIT_LIGHT_EXP); o.y = U.y[j] + (l.y - U.y[j]) * U.k; }
    }
    return lightOut;
  }
  // Palette ramp of a light for the pool map: the home ramp of its color (brightest channel at 1) in
  // the palette of the place under it; -1 for a torch while torches are out (as engine/light).
  const nc = [0, 0, 0];
  function lightRamp(l) {
    if (l.torch && mood.torchesOn === false) return -1;
    const c = l.color, m = Math.max(c[0], c[1], c[2], 1e-4);
    const cell = placeMap.cell || 1;
    const px = Math.min(placeMap.w - 1, Math.max(0, Math.floor(l.x / cell))), pz = Math.min(placeMap.h - 1, Math.max(0, Math.floor(l.z / cell)));
    const lut = atlas.luts[placeMap.data[pz * placeMap.w + px]] || atlas.luts[0];
    const N = LUT_N;
    for (let k = 0; k < 3; k++) nc[k] = Math.min(N - 1, Math.max(0, Math.floor((c[k] / m) * (N - 1) + 0.5)));
    return lut.homeCells[(nc[2] * N + nc[1]) * N + nc[0]];
  }
  // Unit LOD hook (R3 P3E, M-PERF): setUnitLod({ meshes, qualities }) maps a unit mesh id to a lighter mesh id
  // (same skeleton and bone rows; R4 makes the meshes). On the listed qualities (default ['low']) the
  // G-buffer and shadow passes draw each mapped group with its LOD mesh. The draw list itself is not
  // touched: a second Map and order array, reused every frame, point the LOD ids at the same instance
  // groups (same instance data and offsets). A LOD id whose mesh is not uploaded, or that is already in
  // the list, keeps the full mesh. setUnitLod(null) turns it off. stats.lodGroups counts mapped groups.
  const lod = { map: null, qualities: ['low'], groups: new Map(), order: [], view: { groups: null, order: null, waterGroups: null, grassChunks: null } };
  function lodList(dl) {
    stats.lodGroups = 0;
    if (!lod.map || !lod.map.size || !lod.qualities.includes(qualityName)) return dl;
    const G = lod.groups, O = lod.order;
    G.clear(); O.length = 0;
    for (const id of dl.order) {
      const l = lod.map.get(id);
      let key = id;
      if (l != null && l !== id && !dl.groups.has(l) && !G.has(l) && getMesh(gl, l)) { key = l; stats.lodGroups++; }
      G.set(key, dl.groups.get(id)); O.push(key);
    }
    if (!stats.lodGroups) return dl;
    const v = lod.view;
    v.groups = G; v.order = O; v.waterGroups = dl.waterGroups; v.grassChunks = dl.grassChunks;
    return v;
  }
  let lodDl = null;
  let liftMaskOnly = false;   // fillFrame: the pool map is drawn for the night lift's mask only
  // engine/light's shadow pass calls this with its light matrix; it draws the current list depth-only.
  const drawShadow = (lightViewProj, sh, part = 0) => gb.drawDepth(lodDl || drawList || EMPTY, lightViewProj, bones.tex.tex, stats, qualityName === 'low', part);

  // Caster key for the shadow map cache (R2 GFX-perf): a hash of the mesh ids and instance words of the
  // static casters (groups that are not skinned and cast a shadow at this quality), so the same key means
  // the same static depth. null (no cache) when a static caster has a bone row or debug.shadowCache is
  // off. casterDyn: skinned casters are in the list (Medium and High), drawn each frame over the kept
  // static depth. Words are read through a Uint32 view of each group's data (kept per buffer).
  const u32Views = new WeakMap();
  let casterDyn = false;
  function casterKey(dl) {
    const low = qualityName === 'low';
    casterDyn = false;
    let h = 2166136261 >>> 0;
    for (const id of dl.order) {
      const g = dl.groups.get(id);
      if (!g.count || g.noShadow || (low && g.noLowShadow)) continue;
      if (g.skinned) { casterDyn = true; continue; }
      let u = u32Views.get(g.data.buffer);
      if (!u) { u = new Uint32Array(g.data.buffer); u32Views.set(g.data.buffer, u); }
      h = Math.imul(h ^ id, 16777619) ^ g.count;
      // Only the depth inputs: the model matrix (words 0-15) and the bone row (19). Tint, flash and
      // emissive (torch flicker) do not change the depth.
      const d = g.data;
      for (let o = 0; o < g.count * INSTANCE_FLOATS; o += INSTANCE_FLOATS) {
        if (d[o + 19] >= 0) return null;
        for (let k = 0; k < 16; k++) h = Math.imul(h ^ u[o + k], 16777619);
      }
    }
    return debug.shadowCache ? h >>> 0 : null;
  }

  // View cull for the G-buffer (R2 GFX-perf). Instances whose model box, projected with the camera, is
  // fully off the low-res target (with a 2 px margin for the 1/16 texel vertex snap) go to the end of
  // their group in a stable order, and g.visCount counts the rest; the G-buffer draws only those. The
  // shadow pass still draws every instance (off-screen casters throw shadows into the view). Skinned
  // instances (bone row) and meshes with no box stay in. Same picture: an instance with no pixel on the
  // target writes nothing, and the visible instances keep their order. In the R1 fight about 2 of 3
  // prop instances (a third of the triangles) were off screen.
  let cullTmp = new Float32Array(INSTANCE_FLOATS * 64);
  const CULL_PX = 2;
  function viewCull(dl) {
    const m = camInfo.viewProj, mx = 1 + (2 * CULL_PX) / size.low[0], my = 1 + (2 * CULL_PX) / size.low[1];
    for (const id of dl.order) {
      const g = dl.groups.get(id), d = g.data;
      g.visCount = g.count;
      const rec = getMesh(gl, id), b = rec && rec.box;
      if (!debug.viewCull || !b || !g.count) continue;
      if (cullTmp.length < g.count * INSTANCE_FLOATS) cullTmp = new Float32Array(g.count * INSTANCE_FLOATS * 2);
      let nv = 0, nh = 0;
      for (let i = 0; i < g.count; i++) {
        const o = i * INSTANCE_FLOATS;
        let on = d[o + 19] >= 0;
        if (!on) {
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
          for (let k = 0; k < 8 && !on; k++) {
            const lx = b[k & 1 ? 3 : 0], ly = b[k & 2 ? 4 : 1], lz = b[k & 4 ? 5 : 2];
            const X = d[o] * lx + d[o + 4] * ly + d[o + 8] * lz + d[o + 12];
            const Y = d[o + 1] * lx + d[o + 5] * ly + d[o + 9] * lz + d[o + 13];
            const Z = d[o + 2] * lx + d[o + 6] * ly + d[o + 10] * lz + d[o + 14];
            const cw = m[3] * X + m[7] * Y + m[11] * Z + m[15];
            if (!(cw > 0)) { on = true; break; }
            const sx = (m[0] * X + m[4] * Y + m[8] * Z + m[12]) / cw, sy = (m[1] * X + m[5] * Y + m[9] * Z + m[13]) / cw;
            if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
          }
          if (!on) on = !(x1 < -mx || x0 > mx || y1 < -my || y0 > my);
        }
        // Plain loops, no subarray views (a view per instance was 17 KB of garbage a frame).
        if (on) {
          if (nh) { const t = nv * INSTANCE_FLOATS; for (let k = 0; k < INSTANCE_FLOATS; k++) d[t + k] = d[o + k]; }
          nv++;
        } else {
          const t = nh * INSTANCE_FLOATS;
          for (let k = 0; k < INSTANCE_FLOATS; k++) cullTmp[t + k] = d[o + k];
          nh++;
        }
      }
      if (nh) { const t = nv * INSTANCE_FLOATS, n = nh * INSTANCE_FLOATS; for (let k = 0; k < n; k++) d[t + k] = cullTmp[k]; }
      g.visCount = nv;
    }
  }

  // Units this frame (R4 P4A): feet point, scaled model top and half width (tiles), object id and flags.
  // Filled by scaleUnits; fitBars and unitmarks read it. Typed arrays, so a frame allocates nothing.
  const U = { n: 0, k: 1, x: new Float32Array(MAX_UNITS), y: new Float32Array(MAX_UNITS), z: new Float32Array(MAX_UNITS),
    top: new Float32Array(MAX_UNITS), half: new Float32Array(MAX_UNITS), deep: new Float32Array(MAX_UNITS), id: new Uint8Array(MAX_UNITS), flags: new Uint8Array(MAX_UNITS),
    team: new Uint8Array(MAX_UNITS) };
  let charScaleOverride = null;
  // Scale every unit instance (flag FLAG_UNIT) about its feet by the character scale, once (FLAG_SCALED),
  // and fill U. The G-buffer, the shadow map, the view cull and the unit boxes then all see the scaled unit.
  function scaleUnits(dl) {
    const k = charScaleOverride ?? charScaleAt((camInfo.pxPerTile || CONFIG.zoomPxPerTile[1] * size.detail) / size.detail);
    U.k = k; U.n = 0;
    for (const id of dl.order) {
      const g = dl.groups.get(id), d = g.data;
      let ext;
      for (let i = 0; i < g.count; i++) {
        const o = i * INSTANCE_FLOATS, f = d[o + 17];
        if ((f & FLAG_UNIT) === 0) continue;
        if ((f & FLAG_SCALED) === 0) {
          if (k !== 1) for (let c = 0; c < 11; c++) if ((c & 3) !== 3) d[o + c] *= k;
          d[o + 17] = f | FLAG_SCALED;
        }
        if (U.n >= MAX_UNITS) continue;
        if (ext === undefined) { const rec = getMesh(gl, id); ext = (rec && rec.ext) || DEFAULT_EXT; }
        const sc = Math.hypot(d[o + 4], d[o + 5], d[o + 6]) || 1, j = U.n++;
        const h = (ext[2] - Math.min(0, ext[1])) * sc;
        U.x[j] = d[o + 12]; U.y[j] = d[o + 13]; U.z[j] = d[o + 14];
        U.top[j] = ext[2] * sc; U.half[j] = Math.min(ext[0] * sc, BAR_R * h); U.deep[j] = Math.max(ext[0] * sc, U.half[j]);
        U.id[j] = d[o + 16] & 255; U.flags[j] = f & 255;
        U.team[j] = f & FLAG_SELF ? 3 : f & FLAG_ENEMY ? 2 : f & FLAG_ALLY ? 1 : 0;
      }
    }
  }
  // The unit under a bar or number: the same feet point (bars), or the nearest within r tiles (numbers).
  function unitAt(x, z, r) {
    let best = -1, bd = r * r;
    for (let j = 0; j < U.n; j++) {
      const dx = U.x[j] - x, dz = U.z[j] - z, d2 = dx * dx + dz * dz;
      if (d2 < bd) { bd = d2; best = j; }
    }
    return best;
  }
  // Bars (fx.bars) over the scaled units. The view rewrites its bar records every frame; a record this
  // frame already moved (its y and w are still the ones written here) is fitted again from its first values.
  // A bar also gives its unit's team and hero mark when the draw did not (unitmarks.js).
  const TEAM_CODE = { ally: 1, enemy: 2, self: 3 };
  function fitBars(bars, numbers) {
    // ppt in base texels: bar sizes are base texels, and the world UI draws each one round(detail) texels (worldui.js).
    const k = U.k, ppt = (camInfo.pxPerTile || CONFIG.zoomPxPerTile[1] * size.detail) / size.detail, pitchC = Math.cos(camInfo.pitch || 0.87);
    const gap = BAR_GAP / (ppt * pitchC), back = BAR_BACK * Math.tan(camInfo.pitch || 0.87); // BAR_GAP low-res px as world height
    if (bars) for (let b = 0; b < bars.length; b++) {
      const B = bars[b];
      if (B._fy === B.y && B._fw === B.w && B._fx === B.x) { B.y = B._y0; B.w = B._w0; }
      B._y0 = B.y; B._w0 = B.w; B._fx = B.x;
      const j = unitAt(B.x, B.z, 0.02);
      if (j >= 0) {
        const gy = U.y[j], shown = (B.y - 0.25 - gy) * k;
        B.y = gy + Math.max(shown, U.top[j]) + gap + back * U.deep[j];
        const fit = Math.max(BAR_MIN, Math.floor(2 * U.half[j] * ppt * BAR_FIT));
        if (B.w > fit) B.w = fit;
        const t = TEAM_CODE[B.team] || 0;
        if (!U.team[j] && t) U.team[j] = t;
        // the view's hero bars are 16 px (20 for the player's own); creeps 10, siege and camps 14, the boss 28
        if ((U.flags[j] & FLAG_HERO) === 0 && B._w0 >= 15 && B._w0 <= 22) U.flags[j] |= FLAG_HERO;
      }
      B._fy = B.y; B._fw = B.w;
    }
    // Hit numbers sit over their unit's bar: lifted with it.
    if (numbers) for (let q = 0; q < numbers.length; q++) {
      const N = numbers[q];
      if (N._fy === N.y && N._fx === N.x) N.y = N._y0;
      N._y0 = N.y; N._fx = N.x;
      const j = unitAt(N.x, N.z, 0.6);
      if (j >= 0) { const gy = U.y[j], shown = (N.y - 0.25 - gy) * k; N.y = gy + Math.max(shown, U.top[j]) + gap + back * U.deep[j]; }
      N._fy = N.y;
    }
  }

  // Groups (in the drawn list) that hold a hero (R4 P4A, unitmarks.js). Reused array.
  const heroIds = [], marksT = { normal: null, depth: null, edges: null, lit: null }, marksO = { rims: true, hidden: true };
  function heroGroups(dl) {
    heroIds.length = 0;
    for (const id of dl.order) {
      const g = dl.groups.get(id), d = g.data;
      for (let i = 0; i < g.count; i++) {
        const o = i * INSTANCE_FLOATS;
        if ((d[o + 17] & FLAG_UNIT) !== 0 && marks.isHero(d[o + 16] & 255)) { heroIds.push(id); break; }
      }
    }
    return heroIds;
  }

  // Heroes as capsules for the hidden-hero line on Low (unitmarks.js): per hero 7 floats (centre x, feet y,
  // radius, height in low-res px with y up; the window depth of the body's front; team code; object id).
  const proxyList = new Float32Array(MAX_HERO_PROXY * 7);
  function project(x, y, z, out) {
    const m = camInfo.viewProj, W = size.low[0], H = size.low[1];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
    out[0] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / cw * 0.5 + 0.5) * W;
    out[1] = ((m[1] * x + m[5] * y + m[9] * z + m[13]) / cw * 0.5 + 0.5) * H;
    out[2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) / cw * 0.5 + 0.5;
  }
  const pf = [0, 0, 0], pt = [0, 0, 0], pc = [0, 0, 0];
  // R5 P5E fix: the capsules' screen boxes (x0, y0, x1, y1 low-res px, 2 px margin) for the hidden-line draw on Low.
  const proxyBoxes = new Float32Array(MAX_HERO_PROXY * 4);
  let nProxy = 0;
  function proxyRects() {
    const W = size.low[0], H = size.low[1];
    let n = 0;
    for (let k = 0; k < nProxy; k++) {
      const o = k * 7, cx = proxyList[o], fy = proxyList[o + 1], r = proxyList[o + 2], h = proxyList[o + 3];
      const x0 = Math.max(0, Math.floor(cx - r) - 2), x1 = Math.min(W, Math.ceil(cx + r) + 2);
      const y0 = Math.max(0, Math.floor(fy) - 2), y1 = Math.min(H, Math.ceil(fy + h) + 2);
      if (x0 >= x1 || y0 >= y1) continue;
      proxyBoxes[n * 4] = x0; proxyBoxes[n * 4 + 1] = y0; proxyBoxes[n * 4 + 2] = x1; proxyBoxes[n * 4 + 3] = y1; n++;
    }
    return n;
  }
  function heroProxies() {
    const ppt = camInfo.pxPerTile || CONFIG.zoomPxPerTile[1], f = camInfo.forward || [0, -0.77, -0.64];
    let n = 0;
    for (let j = 0; j < U.n && n < MAX_HERO_PROXY; j++) {
      if ((U.flags[j] & FLAG_HERO) === 0) continue;
      const x = U.x[j], y = U.y[j], z = U.z[j], d = U.deep[j];
      project(x, y, z, pf); project(x, y + U.top[j], z, pt);
      // the body's front: its middle, moved toward the camera by its depth
      project(x - f[0] * d, y + U.top[j] * 0.5 - f[1] * d, z - f[2] * d, pc);
      const o = n * 7, r = Math.max(1.5, U.half[j] * ppt);
      proxyList[o] = pf[0]; proxyList[o + 1] = pf[1]; proxyList[o + 2] = r; proxyList[o + 3] = Math.max(2 * r, pt[1] - pf[1]);
      proxyList[o + 4] = pc[2]; proxyList[o + 5] = U.team[j]; proxyList[o + 6] = U.id[j];
      n++;
    }
    return n;
  }

  // A framebuffer over existing textures. colors: texture objects; depth: texture object or null.
  function fbo(colors, depth) {
    const fb = track(gl, 'framebuffer', gl.createFramebuffer());
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    colors.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.tex, 0));
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.tex, 0);
    const bufs = colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i);
    gl.drawBuffers(bufs);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const w = colors[0].w, h = colors[0].h;
    return { fb, w, h, bufs, bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); } };
  }

  // Free the old targets before a resize (textures and framebuffers).
  function freeTargets() {
    if (!gbuf || gl.isContextLost()) return;
    for (const t of [gbuf, litA, litB, fin, idxT, viewT]) {
      for (const c of t.color) gl.deleteTexture(c.tex);
      if (t.depth) gl.deleteTexture(t.depth.tex);
      gl.deleteFramebuffer(t.fb);
    }
    for (const f of [fxDepth, fxFlat, finView, finUI, finBoth, compFb]) gl.deleteFramebuffer(f.fb);
  }

  // Screen boxes of the unit instances (flag FLAG_UNIT) for the unit cleanup pass (R2 GFX-light): the
  // box of the mesh's grown extent round each unit's root (times the instance scale), projected to
  // low-res px with a 2 px margin. Boxes may overlap (the pass is idempotent; a merged
  // bounding box of a clump covered far more of the frame). Over MAX_CLEAN_RECTS boxes, or boxes that sum
  // to over FULL_SHARE of the frame (a dense fight): one full-frame box. Returns the box count (boxes in
  // cleanRects).
  function unitRects(dl) {
    const m = camInfo.viewProj, W = size.low[0], H = size.low[1];
    let n = 0, area = 0, full = false;
    // Union of all unit boxes: the fallback box (R2b GFX-light, R2-CR-perf-4). In a dense fight the boxes
    // overlap or are too many, so one box is drawn; it is the units' union, not the whole frame.
    let ux0 = W, uy0 = H, ux1 = 0, uy1 = 0;
    for (const id of dl.order) {
      const g = dl.groups.get(id);
      let ext = null;
      for (let i = 0; i < g.count; i++) {
        const o = i * INSTANCE_FLOATS, d = g.data;
        if ((d[o + 17] & FLAG_UNIT) === 0) continue;
        if (!ext) { const rec = getMesh(gl, id); ext = (rec && rec.ext) || DEFAULT_EXT; }
        // Animated parts swing past the bind pose: the extent grows by UNIT_GROW and UNIT_PAD tiles.
        const sc = Math.hypot(d[o + 4], d[o + 5], d[o + 6]) || 1, r = (ext[0] * UNIT_GROW + UNIT_PAD) * sc;
        const bot = (ext[1] - UNIT_PAD) * sc, top = (ext[2] * UNIT_GROW + UNIT_PAD) * sc;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let k = 0; k < 8; k++) {
          const x = d[o + 12] + (k & 1 ? r : -r), y = d[o + 13] + (k & 2 ? top : bot), z = d[o + 14] + (k & 4 ? r : -r);
          const cw = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
          const sx = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / cw * 0.5 + 0.5) * W, sy = ((m[1] * x + m[5] * y + m[9] * z + m[13]) / cw * 0.5 + 0.5) * H;
          if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
        }
        // Keep the full box for colour sampling. Clipping it here would stretch
        // the sample grid whenever a hero crossed the edge of the window.
        const left = Math.floor(x0) - 2, bottom = Math.floor(y0) - 2, right = Math.ceil(x1) + 2, topPx = Math.ceil(y1) + 2;
        x0 = Math.max(0, left); y0 = Math.max(0, bottom); x1 = Math.min(W, right); y1 = Math.min(H, topPx);
        if (x0 >= x1 || y0 >= y1) continue;
        if (x0 < ux0) ux0 = x0; if (y0 < uy0) uy0 = y0; if (x1 > ux1) ux1 = x1; if (y1 > uy1) uy1 = y1;
        if (full) continue;
        area += (x1 - x0) * (y1 - y0);
        if (n >= MAX_CLEAN_RECTS || area > FULL_SHARE * W * H) { full = true; continue; }
        // x0 carries the unit's object id + 1 in steps of RECT_ID (R2 GFX-units: the pass reads the ground
        // round this box and treats only this unit's pixels in it; 0 = no id, the union box).
        const packed = Math.abs(left) + RECT_ID * ((d[o + 16] & 255) + 1);
        boxes[n * 4] = left < 0 ? -packed : packed;
        boxes[n * 4 + 1] = bottom; boxes[n * 4 + 2] = right; boxes[n * 4 + 3] = topPx; n++;
      }
    }
    if (full) { cleanRects[0] = ux0; cleanRects[1] = uy0; cleanRects[2] = ux1; cleanRects[3] = uy1; return 1; }
    cleanRects.set(boxes.subarray(0, n * 4));
    return n;
  }

  function makeTargets() {
    const [w, h] = size.low;
    gbuf = target(gl, { w, h, color: ['rgba8', 'rgba8'], depth: 24 });
    litA = target(gl, { w, h, color: ['rgba8', 'rgba8'] });
    litB = target(gl, { w, h, color: ['rgba8', 'rgba8'] });
    // Final: color and edges, written by the composite (with the palette index in idxT) and fixed on
    // unit pixels by the unit cleanup pass, which reads idxT.
    fin = target(gl, { w, h, color: ['rgba8', 'rgba8'] });
    idxT = target(gl, { w, h, color: ['rgba8'] });
    viewT = target(gl, { w, h, color: ['rgba8'] });
    // Effects also write their cover into litB attachment 1 (water and effects info, b channel).
    fxDepth = fbo([litB.color[0], litA.color[1], litB.color[1]], gbuf.depth);
    fxFlat = fbo([litB.color[0], litB.color[1]], null);
    finView = fbo([fin.color[0]], null);
    // World UI: the final color, and its cover in the effects info target (b), as when it drew with the
    // effects; the composite has read that target already, so this only keeps checks that read it working.
    finUI = fbo([fin.color[0], litB.color[1]], null);
    finBoth = fbo([fin.color[0], fin.color[1]], null);
    compFb = fbo([fin.color[0], fin.color[1], idxT.color[0]], null);
    pools.resize(w, h);
    marks.resize(w, h);
    if (!glowBuilt) { glow.build(w, h); glowBuilt = true; } else glow.resize(w, h);
  }

  function makePalette() {
    atlas = buildPaletteAtlas(gl, palettes.places, { tex2D, dataTexture });
    placeTex = tex2D(gl, { w: placeMap.w, h: placeMap.h, format: 'r8', data: placeMap.data, filter: 'nearest', wrap: 'clamp' });
  }

  function build() {
    // Free and pending queries both belong to the lost context, as does its timer extension.
    // Lighting and fog both keep this reference. Swap its methods in place.
    Object.assign(timer, createGpuTimer(gl, glc.ext.timer));
    glowBuilt = false;
    gbuf = null;
    frame = ubo(gl, FRAME_LAYOUT);
    gb.build(); water.build(); foliage.build(); decals.build(); worldui.build(); comp.build(); up.build(); pools.build(); marks.build();
    bones.build();
    lightProg = program(gl, FULLSCREEN_VS, BASICLIGHT_FS, { name: 'basic-light' });
    lightProg.block('Frame', FRAME_BINDING);
    partProg = program(gl, PARTICLE_VS, PARTICLE_FS, { name: 'particles' });
    partProg.block('Frame', FRAME_BINDING);
    partVao = new Map();
    lightTex = dataTexture(gl, MAX_FALLBACK_LIGHTS * 2, 1, 'rgba32f', lightData);
    makePalette();
    if (size.low[0]) makeTargets();
  }

  function resize() {
    const cssW = canvas.clientWidth || canvas.width, cssH = canvas.clientHeight || canvas.height;
    // Drawing-buffer DPR (size.js canvasDpr: at most MAX_DPR on every quality).
    const dpr = canvasDpr(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, qualityName);
    const d = glc.resize(cssW, cssH, dpr);
    size.dpr = d.dpr;
    const s = lowResSize(d.w, d.h, { pixelSize, quality: qualityName });
    size.css[0] = cssW; size.css[1] = cssH; size.device[0] = d.w; size.device[1] = d.h; size.scale = s.scale;
    size.base = s.base; size.detail = s.detail; size.line = s.line; size.thin = s.thin;
    size.view[0] = s.view[0]; size.view[1] = s.view[1];
    if (s.low[0] !== size.low[0] || s.low[1] !== size.low[1] || !gbuf) {
      size.low[0] = s.low[0]; size.low[1] = s.low[1];
      freeTargets();
      makeTargets();
    }
    return size;
  }

  function fillFrame() {
    const c = camInfo, m = mood;
    frame.set('uViewProj', c.viewProj);
    frame.set('uInvViewProj', c.invViewProj);
    frame.set('uTexelView', c.texelView);
    frame.set('uLow', [size.low[0], size.low[1], 1 / size.low[0], 1 / size.low[1]]);
    frame.set('uCam', [c.texel[0], c.texel[1], c.frac[0], c.frac[1]]);
    frame.set('uCamFwd', [c.forward[0], c.forward[1], c.forward[2], c.texelWorld]);
    const sd = m.sunDir || DUSK.sunDir, l = Math.hypot(sd[0], sd[1], sd[2]) || 1;
    frame.set('uSunDir', [sd[0] / l, sd[1] / l, sd[2] / l, m.keyIntensity ?? 1]);
    const k = rgb(m.keyColor);
    frame.set('uKey', [k[0], k[1], k[2], m.isNight ? 1 : 0]);
    for (const [f, n] of [['uSky', 'sky'], ['uGround', 'ground'], ['uShadowTint', 'shadowTint'], ['uHaze', 'haze']]) {
      const v = rgb(m[n]); frame.set(f, [v[0], v[1], v[2], 1]);
    }
    // w: the mood's night weight (R4 P4A carry-over: the composite lifts the dark toe at night).
    // Plus 2 when the pool map is drawn only for the night lift's mask (lights off in the debug flags), so the
    // ground round a lamp is lifted the same with its light on and off (P4A fix, dusk.e2e green halo).
    const nightW = Math.min(1, Math.max(0, m.weights ? m.weights.night || 0 : m.isNight ? 1 : 0));
    liftMaskOnly = nightW > 0 && debug.palette && !debug.lights && lights.length > 0;
    frame.set('uTime', [time, Math.floor(time * 8) / 8, dt, nightW + (liftMaskOnly ? 2 : 0)]);
    frame.set('uDepth', [c.near, c.far, Math.sin(c.pitch), Math.cos(c.pitch)]);
    // y: unit line width in texels (size.js line: 1 at 'high', round(detail) elsewhere); z: 1 at 'high' (thin).
    frame.set('uPix', [size.detail, size.line, size.thin ? 1 : 0, 0]);
    frame.upload();
    frame.bind(FRAME_BINDING);
  }

  function basicLight() {
    litA.bind();
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    let n = 0;
    if (debug.lights) {
      for (const L of lights) {
        if (n >= MAX_FALLBACK_LIGHTS) break;
        const o = n * 8, c = rgb(L.color), I = L.intensity ?? 1;
        lightData[o] = L.x; lightData[o + 1] = L.y; lightData[o + 2] = L.z; lightData[o + 3] = L.radius || 4;
        lightData[o + 4] = c[0] * I; lightData[o + 5] = c[1] * I; lightData[o + 6] = c[2] * I; lightData[o + 7] = L.steps || 4;
        n++;
      }
      if (n) lightTex.upload(lightData.subarray(0, n * 8), 0, 0, n * 2, 1);
    }
    gl.useProgram(lightProg.prog);
    const u = lightProg.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gbuf.color[0].tex); gl.uniform1i(u.uAlb, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gbuf.color[1].tex); gl.uniform1i(u.uNrm, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, gbuf.depth.tex); gl.uniform1i(u.uDepthTex, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, lightTex.tex); gl.uniform1i(u.uLights, 3);
    gl.uniform1i(u.uLightCount, n);
    gl.uniform1i(u.uLightsOn, debug.lights ? 1 : 0);
    drawFullscreen(gl);
    stats.draws++;
    stats.lights = n;
  }

  function drawParticles(list) {
    gl.useProgram(partProg.prog);
    for (const ps of list) {
      const r = ps.upload(gl);
      if (!r.cut && !r.add) continue;
      let vao = partVao.get(r.buf);
      if (!vao) {
        vao = track(gl, 'vao', gl.createVertexArray());
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, r.buf);
        for (let k = 0; k < 2; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, PARTICLE_FLOATS * 4, k * 16); gl.vertexAttribDivisor(k, 1); }
        gl.bindVertexArray(null);
        partVao.set(r.buf, vao);
      }
      gl.bindVertexArray(vao);
      if (r.cut) { gl.disable(gl.BLEND); gl.depthMask(true); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, r.cut); stats.draws++; }
      if (r.add) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
        // Skip the cut particles: re-point the attributes past them.
        gl.bindBuffer(gl.ARRAY_BUFFER, r.buf);
        for (let k = 0; k < 2; k++) gl.vertexAttribPointer(k, 4, gl.FLOAT, false, PARTICLE_FLOATS * 4, r.cut * PARTICLE_FLOATS * 4 + k * 16);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, r.add);
        for (let k = 0; k < 2; k++) gl.vertexAttribPointer(k, 4, gl.FLOAT, false, PARTICLE_FLOATS * 4, k * 16);
        stats.draws++;
      }
      stats.particles += r.cut + r.add;
      gl.bindVertexArray(null);
    }
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  // The world UI's camera: worldui.js projects bars and numbers with it (world point -> low-res pixel).
  const uiCam = { m: null, w: 0, h: 0, px: 1, lpx: 1, bw: 1, d: 0 };
  // Texels a pixel of the hero name labels: at least LABEL_CSS css px for the 5 rows of a letter (phones).
  const LABEL_CSS = 12;

  function effects() {
    const f = fx || {};
    // Decals blend over the lit image; particles test the scene depth (the world UI draws later, worldUI).
    if (f.decals && f.decals.length) {
      fxFlat.bind();
      gl.disable(gl.DEPTH_TEST);
      // Alpha keeps the destination alpha (the water flag of the info target).
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      decals.draw(f.decals, gbuf.depth, stats, gbuf.color[1]);
      gl.disable(gl.BLEND);
    }
    if (f.particles && f.particles.length) {
      fxDepth.bind();
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      drawParticles(f.particles);
      gl.disable(gl.DEPTH_TEST);
    }
  }

  // World UI (bars, hit numbers, hero name plates) after every world pass: glow, composite, unit cleanup and
  // the marks (team rims, hidden-hero line, night halo). It draws straight into the final low-res image, so
  // no spell glyph, glow, outline or mark lands on a name or a bar (playtest follow-up "who the heroes are").
  // Only the upscale and the HUD come after it. The colours are the UI colours as given (no palette match).
  function worldUI() {
    const f = fx || {};
    // bars false (debug, checks): no world bars or numbers, so frame graders read the art alone (R2 GFX-units).
    if (debug.bars && ((f.bars && f.bars.length) || (f.numbers && f.numbers.length))) {
      finUI.bind();
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      uiCam.m = camInfo.viewProj; uiCam.w = size.low[0]; uiCam.h = size.low[1]; if (uiCam.d !== size.detail) { const us = uiScale(size.detail); uiCam.d = size.detail; uiCam.px = us.px; uiCam.bw = us.bw; } // on a size change only (no garbage a frame)
      { const cssTexel = size.scale / Math.max(1e-6, size.device[0] / Math.max(1, size.css[0])); uiCam.lpx = Math.max(uiCam.px, Math.ceil(LABEL_CSS / 5 / cssTexel - 1e-6)); }
      worldui.draw(f.bars, f.numbers, uiCam, stats); // projected inside worldui, no allocation
      gl.disable(gl.BLEND);
    }
  }

  function passView(name) {
    const V = VIEW_MODES;
    const src = {
      albedo: [gbuf.color[0], V.copy], normal: [gbuf.color[1], V.normal], id: [gbuf.color[1], V.id], material: [gbuf.color[1], V.material],
      depth: [gbuf.color[0], V.depthGray], lit: [litB.color[0], V.copy], glow: [litA.color[1], V.copy], edges: [fin.color[1], V.copy],
      water: [litB.color[1], V.copy],
    }[name];
    if (!src) return;
    finView.bind();
    up.view(src[0].tex, gbuf.depth.tex, src[1]);
  }

  function readTex(t, att) {
    const out = new Uint8Array(t.w * t.h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.readBuffer(gl.COLOR_ATTACHMENT0 + att);
    gl.readPixels(0, 0, t.w, t.h, gl.RGBA, gl.UNSIGNED_BYTE, out);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return out;
  }

  // gl.finish does not wait in Chromium; a 1-pixel read of the default framebuffer does.
  const syncPx = new Uint8Array(4);
  const gpuSync = () => {
    const rb = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, syncPx);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rb);
  };
  const timed = (name, fn) => {
    if (debug.passTimes) { gpuSync(); const t0 = performance.now(); fn(); gpuSync(); stats.passMs[name] = performance.now() - t0; return; }
    timer.begin(name); fn(); timer.end(name);
  };
  const drawUiNow = () => { if (typeof ui === 'function') ui(gl, size); else if (ui.draw) ui.draw(gl, size); };

  const R = {
    gl, get caps() { return glc.caps; }, get ext() { return glc.ext; }, size, debug, timer,
    get quality() { return qualityName; },
    get camera() { return camInfo; },
    get targets() { return { gbuf, litA, litB, final: fin, glowHalf: glow.half, glowQuarter: glow.quarter }; },
    get frame() { return frame; },
    get drawList() { return drawList; },   // the list of the last frame (checks read its groups)
    get lodGroups() { return stats.lodGroups || 0; },   // groups drawn with a LOD mesh in the last frame
    get palette() { return atlas; },
    createCamera: (o) => createPixelCamera({ detail: () => size.detail, ...o }),
    createDrawList,
    createParticles,
    uploadMesh: (meshData) => uploadMesh(gl, meshData),
    freeMesh: (id) => freeMesh(gl, id),
    boneRow: () => bones.boneRow(),
    writeBones: (row, m) => bones.writeBones(row, m),
    setGrass: (chunkId, data) => foliage.setGrass(chunkId, data),
    setTrample: (units) => foliage.setTrample(units),
    onRestored(fn) { listeners.push(fn); },
    setLighting(l) { lighting = l; },
    setFog(f) { fog = f; },
    setQuality(name) { if (QUALITY[name] && name !== qualityName) { qualityName = name; if (size.low[0]) resize(); } },
    setPixelSize(p) { pixelSize = p; resize(); },
    // R4 P4A: the character scale. k: a number (fixed, for checks and tools) or null (config.charScale with
    // the small-tile boost). -> the scale of the last frame.
    setCharScale(k) { charScaleOverride = k == null ? null : +k; return U.k; },
    get charScale() { return U.k; },
    // o: { meshes: Map or object meshId -> LOD meshId, qualities: ['low'] } or null (off). -> the active map size.
    setUnitLod(o) {
      if (!o || !o.meshes) { lod.map = null; return 0; }
      lod.map = o.meshes instanceof Map ? new Map(o.meshes) : new Map(Object.entries(o.meshes).map(([k, v]) => [isNaN(+k) ? k : +k, v]));
      if (Array.isArray(o.qualities)) lod.qualities = o.qualities.slice();
      return lod.map.size;
    },

    // paletteSet: array of place palettes, or { places: [...], placeMap: { w, h, cell, data }, groundMap }.
    setPalette(set) {
      palettes = Array.isArray(set) ? { places: set } : { places: set.places || [DEFAULT_PALETTE] };
      if (set.placeMap) placeMap = set.placeMap;
      // groundMap: per terrain cell ramp for the ground blend (gbuffer.glsl.js), null turns it off.
      if (!Array.isArray(set) && 'groundMap' in set) gb.setGround(set.groundMap);
      if (!lost) makePalette();
    },
    setPlaceMap(data, w, h, cell = 1) { placeMap = { data, w, h, cell }; if (!lost) placeTex = tex2D(gl, { w, h, format: 'r8', data, filter: 'nearest', wrap: 'clamp' }); },
    setMood(m) { mood = { ...DUSK, ...m }; },

    beginFrame(camera, alpha, t) {
      frameStart = performance.now();
      if (!size.low[0]) resize();
      cam = camera;
      dt = Math.max(0, (t ?? time) - time);
      time = t ?? time;
      camInfo = cam.update(size.low[0], size.low[1]);
      stats.draws = 0; stats.tris = 0; stats.lights = 0; stats.particles = 0;
      bones.beginFrame();
      drawList = null; lights = []; fx = null; ui = null;
      return camInfo;
    },
    submit(dl) { drawList = dl; },
    addLights(list) { lights = lights.length ? lights.concat(list) : list; },
    drawEffects(fxList) { fx = fxList; },
    drawUI(batch) { ui = batch; },

    endFrame(opaqueUI = false) {
      if (lost || gl.isContextLost()) return stats;
      if (opaqueUI && ui && (!debug.pass || debug.pass === 'final')) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        timed('ui', drawUiNow);
        stats.cpuMs = performance.now() - frameStart;
        stats.gpuMs = timer.results();
        return stats;
      }
      const q = QUALITY[qualityName];
      const dl = drawList || EMPTY;
      scaleUnits(dl);
      if (fx) fitBars(fx.bars, fx.numbers);
      // The caster key reads the list before the view cull reorders it (the same casters give the same key).
      const ckey = lighting && debug.shadows ? casterKey(dl) : null;
      timed('prep', () => { fillFrame(); bones.upload(); viewCull(dl); gb.upload(dl); lodDl = lodList(dl); });
      if (lighting) {
        lighting.setLights && lighting.setLights(debug.lights ? lightsRGB() : []);
        if (debug.shadows && lighting.shadowPass) timed('shadow', () => lighting.shadowPass(drawShadow, camInfo, ckey, casterDyn));
        stats.shadowCached = !!(lighting.shadow && lighting.shadow.cached);
      }
      timed('gbuffer', () => gb.draw(gbuf, lodDl, camInfo.viewProj, bones.tex.tex, stats));
      const marksOn = debug.outlines && (debug.teamRims || debug.hiddenHeroes || debug.heroHalo);
      // Low draws no second hero pass: heroes are capsules there (heroProxies; R4 P4A fix, perf.e2e).
      if (marksOn) timed('heroes', () => {
        marks.setTeams(U, FLAG_HERO);
        if (qualityName === 'low') marks.setProxies(proxyList, nProxy = debug.hiddenHeroes ? heroProxies() : 0);
        else marks.drawHeroes(gb, lodDl.groups, debug.hiddenHeroes ? heroGroups(lodDl) : EMPTY_IDS, camInfo.viewProj, bones.tex.tex, stats);
      });
      timed('grass', () => foliage.draw(dl.grassChunks, q.grass, debug.wind, stats));
      gl.disable(gl.DEPTH_TEST);
      timed('light', () => {
        if (lighting && lighting.lightPass) {
          lighting.lightPass({ albedo: gbuf.color[0], normal: gbuf.color[1], depth: gbuf.depth, w: size.low[0], h: size.low[1], line: size.line }, camInfo, debug.fog ? fog : null, litA);
          frame.bind(FRAME_BINDING);
        } else basicLight();
      });
      timed('water', () => water.draw(gb, dl, litA, litB, gbuf.depth, camInfo.viewProj, bones.tex.tex, q.water === 'full', stats, gbuf.color[1]));
      timed('effects', effects);
      const glowLevels = debug.glow ? q.glow : 0;
      timed('glow', () => glow.draw(litA.color[1].tex, glowLevels, camInfo.texel, stats));
      const poolOn = debug.palette && debug.lights && lights.length > 0;
      if (poolOn || liftMaskOnly) timed('pools', () => pools.draw(lightsRGB(), lightRamp, stats));
      const compT = {
        lit: litB.color[0].tex, albedo: gbuf.color[0].tex, normal: gbuf.color[1].tex, depth: gbuf.depth.tex, seed: litA.color[1].tex,
        haloMask: glow.mask.color[0].tex, pool: pools.tex, info: litB.color[1].tex, glowH: glow.half.color[0].tex, glowQ: glow.quarter.color[0].tex, atlas: atlas.atlas.tex, palCol: atlas.colorTex.tex,
        palLab: atlas.labTex.tex, place: placeTex.tex, idx: idxT.color[0].tex,
      };
      const compO = {
        outlines: debug.outlines, glow: glowLevels, palette: debug.palette, dither: debug.dither,
        placeW: placeMap.w, placeH: placeMap.h, placeCell: placeMap.cell || 1, pool: poolOn && pools.count > 0,
        dusk: mood.weights ? mood.weights.dusk || 0 : mood.name === 'dusk' ? 1 : 0,
      };
      timed('composite', () => comp.draw(compFb, compT, compO, stats));
      const nRects = unitRects(dl);
      timed('unitClean', () => comp.clean(finBoth, compT, compO, stats, cleanRects, nRects));
      if (marksOn) {
        // The team line judges the final colours (unitmarks.glsl.js finalAt): a copy of the final colour after the
        // unit cleanup, which can move a unit's colour after the composite picked it (track U fix round: reading
        // the composite's palette index missed those, render.e2e clash-night 97.3% with units darker in pools).
        // viewT is free here (pass views draw after this).
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, finView.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, viewT.fb);
        gl.blitFramebuffer(0, 0, size.low[0], size.low[1], 0, 0, size.low[0], size.low[1], gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        marksT.normal = gbuf.color[1].tex; marksT.depth = gbuf.depth.tex; marksT.edges = fin.color[1].tex; marksT.lit = viewT.color[0].tex;
        marksO.rims = debug.teamRims; marksO.hidden = debug.hiddenHeroes;
        // hero night halo from night weight 0.5 (night, or deep dusk; unitmarks.js)
        const nw = mood.weights ? (mood.weights.night || 0) + 0.5 * (mood.weights.dusk || 0) : mood.isNight || mood.name === 'night' ? 1 : 0;
        marksO.halo = !!debug.heroHalo && nw >= 0.5;
        // R5 P5E fix (perf): on Low the hidden-hero line walks every hero capsule at each pixel that is not a
        // unit, so it is drawn on its own over the capsules' boxes, and the team rims over the unit boxes
        // without it. The two never touch the same pixel (rims only on unit pixels, the line only off
        // them), so the picture is the same; the marks pass took about 1.9 ms, now about 1.1 ms (software).
        if (qualityName === 'low' && marksO.hidden && nProxy) timed('marks', () => {
          marksO.hidden = false;
          if (marksO.rims || marksO.halo) marks.draw(finView, marksT, cleanRects, nRects, marksO, stats);
          marksO.rims = false; marksO.hidden = true; marksO.halo = false;
          marks.draw(finView, marksT, proxyBoxes, proxyRects(), marksO, stats);
        });
        else timed('marks', () => marks.draw(finView, marksT, cleanRects, nRects, marksO, stats));
      }
      timed('worldui', worldUI);
      if (debug.pass && debug.pass !== 'final') passView(debug.pass);
      timed('upscale', () => up.draw(fin.color[0].tex, size.device, size.scale, camInfo.frac, stats));
      if (ui) timed('ui', drawUiNow);
      if (lighting && lighting.stats) stats.lights = lighting.stats().lights;
      if (!opts.test) gbuf.invalidateDepth(); // tests read depth after the frame
      stats.gpuMs = timer.results();
      stats.cpuMs = performance.now() - frameStart;
      lodDl = null;
      return stats;
    },

    // Depth-only draw of a draw list's solid meshes with another view-projection (shadow maps).
    // The caller binds its target.
    drawDepth(dl, viewProj) { gb.drawDepth(dl, viewProj, bones.tex.tex, stats); },

    readLowRes() { return readTex(fin, 0); },
    readPass(name) {
      if (name === 'final') return readTex(fin, 0);
      if (name === 'albedo') return readTex(gbuf, 0);
      if (name === 'normal' || name === 'id' || name === 'material') return readTex(gbuf, 1);
      if (name === 'lit') return readTex(litB, 0);
      if (name === 'glow') return readTex(litA, 1);
      if (name === 'edges') return readTex(fin, 1);
      if (name === 'water') return readTex(litB, 1);
      if (name === 'depth') {
        // Depth cannot be read directly: pack 24 bits into RGB (r high byte).
        viewT.bind();
        up.view(gbuf.color[0].tex, gbuf.depth.tex, VIEW_MODES.depthPacked);
        return readTex(viewT, 0);
      }
      throw new Error('readPass: unknown pass ' + name + ' (' + PASSES.join(', ') + ')');
    },
    // flags: { palette, outlines, glow, shadows, lights, fog, dither, pass, wind }
    setDebug(flags) {
      for (const k of Object.keys(flags)) if (k in debug) debug[k] = flags[k];
      if (debug.pass && !PASSES.includes(debug.pass)) { log.warn('unknown pass view ' + debug.pass); debug.pass = null; }
      return { ...debug };
    },
    // HUD boxes the hero name labels keep out of (worldui.js): rects [{ x, y, w, h } css px], n of them,
    // passing[k] true for a passing box (banner, hint, card) the player's own label does not avoid.
    setLabelKeepOut(rects, n, passing) {
      const k = size.device[0] / Math.max(1, size.css[0]), s = size.scale, low = size.low[1];
      const top = (cy) => low - ((cy * k - size.device[1]) / s + 1 + size.view[1]);
      const m = Math.min(n | 0, KO_LIST.length / 4);
      for (let i = 0; i < m; i++) {
        const r = rects[i], o = i * 4;
        KO_LIST[o] = r.x * k / s + 1; KO_LIST[o + 2] = (r.x + r.w) * k / s + 1;
        KO_LIST[o + 1] = top(r.y + r.h); KO_LIST[o + 3] = top(r.y);
        KO_PASS[i] = passing && passing[i] ? 1 : 0;
      }
      setLabelKeepOut(KO_LIST, KO_PASS, m);
    },
    // Canvas CSS pixel -> low-res view pixel (the space of camera.screenToWorld).
    screenToLow(cssX, cssY) {
      const k = size.device[0] / Math.max(1, size.css[0]);
      const dx = cssX * k, dy = cssY * k;
      return [dx / size.scale, dy / size.scale + (size.view[1] - size.device[1] / size.scale)];
    },
    resize,
    destroy() { glc.destroyAll(); },
  };
  build();
  resize();
  log.info(`renderer ${size.device[0]}x${size.device[1]} -> low ${size.low[0]}x${size.low[1]} x${size.scale}, quality ${qualityName}`);
  return R;
}

const KO_LIST = new Float64Array(48 * 4), KO_PASS = new Uint8Array(48);
const EMPTY = createDrawList();
const EMPTY_IDS = [];
