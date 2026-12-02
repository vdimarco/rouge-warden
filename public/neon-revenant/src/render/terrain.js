// render/terrain.js: draws a room's tile arrays into the G-buffer. Lane F.
// No bake: one full-target triangle per layer, evaluated per world pixel. The fragment shader
// reads the tile and its 8 neighbours from an RGBA8UI map (1 texel per tile: r collision,
// g material, b back, a reserved), builds the exact signed distance to the nearest open cell
// (exact to 16 px) with its outward direction and the four face distances, and hands them to
// the 'materials' chunk. Callers only see setLevel / setTile / draw, so a baked path could
// replace this later without changing them. The room theme (street, sewer, bazaar, foundry) is read from the
// room's materials (world/biomes.js roomTheme), so no caller has to pass the biome in.
//
// Layers: draw(view, 'back') writes BACK.WALL panels and BACK.GIRDER lattices at LAYER.WALL_BACK;
// draw(view, 'solid') writes solids, breakables, one-way slabs, ladders and hazards at
// LAYER.TERRAIN. Water cells are left to render/water.js. Cells outside the room are solid.
// Flags: solid, breakable and one-way plates set OCCLUDER | RECV_SHADOW; gratings, ladders,
// hazards, gussets and everything on the back layer set RECV_SHADOW only.
//
// Wiring (TD):
//   registerMaterialChunks(defineChunk)            once, before createProgramSet
//   createProgramSet(ctx, [..., terrainProgramDef()])
//   terrain = createTerrain(ctx, registry, programs, { rampId: palette.rampId, rampTex: palette.rampTex })
//   per room: terrain.setLevel(w, h, collision, material, back)
//   in the 'gbuffer' pass (depth test LEQUAL, depth write on, blend off):
//     terrain.draw(view, 'back'); terrain.draw(view, 'solid')

import { LAYER, TILE as TILE_KIND, BACK, depthZ } from '../contracts.js';
import { TILE } from '../config.js';
import { drawFullscreen } from '../gl/fullscreen.js';
import { unwrapTexture } from './palette.js';
import { MATERIAL_UNIFORMS, MAT_THEME, SEWER_RAMPS, BAZAAR_RAMPS, FOUNDRY_RAMPS, matRampTable, setMaterialUniforms, registerMaterialChunks } from '../shaders/chunks/materials.glsl.js';
import { SLUDGE_GLSL } from './water.js';
import { roomTheme } from '../world/biomes.js';

export { registerMaterialChunks };

export const TERRAIN_PROGRAM = 'terrain';
export const TERRAIN_UNIFORMS = Object.freeze(['uMap', 'uRampTex', 'uLevel', 'uPass', 'uDepth', ...MATERIAL_UNIFORMS]);

export const TERRAIN_VS = `
// ---- terrain: vertex ----
layout(location = 0) in vec2 aPos;
uniform float uDepth;
void main() { gl_Position = vec4(aPos, pvClipZ(uDepth), 1.0); }
`;

export const TERRAIN_FS = `
// ---- terrain: fragment ----
uniform highp usampler2D uMap;
uniform sampler2D uRampTex;
uniform ivec2 uLevel;      // room size in tiles
uniform int uPass;         // 0 back layer, 1 solid layer

const int T_EMPTY = ${TILE_KIND.EMPTY}; const int T_SOLID = ${TILE_KIND.SOLID}; const int T_ONEWAY = ${TILE_KIND.ONEWAY};
const int T_HAZARD = ${TILE_KIND.HAZARD}; const int T_LADDER = ${TILE_KIND.LADDER}; const int T_WATER = ${TILE_KIND.WATER};
const int T_BREAKABLE = ${TILE_KIND.BREAKABLE};

ivec4 tcell(ivec2 t) {
  if (any(lessThan(t, ivec2(0))) || any(greaterThanEqual(t, uLevel))) return ivec4(T_SOLID, 0, 0, 0);
  return ivec4(texelFetch(uMap, t, 0));
}
bool tsolid(int k) { return k == T_SOLID || k == T_BREAKABLE; }

void temit(PvMat m) {
  if (m.ramp < 0) discard;
  vec3 n = m.normal;
  if (abs(n.y) < 1e-5) n.y = 1e-5;      // SwiftShader atan(-0, x < 0), see docs/log/INTEGRATION.md
  oG0 = pvPackG0(m.ramp, m.shade, m.dither, 0);
  oG1 = pvPackG1(n, m.height, m.flags);
  oG2 = m.emissive > 0.0 ? pvPackG2(pvRamp(uRampTex, m.ramp, m.emLevel), m.emissive) : pvNoEmissive();
}

void main() {
  vec2 wpf = pvWorld(gl_FragCoord.xy);
  ivec2 wp = pvWorldPx(gl_FragCoord.xy);
  ivec2 t = ivec2(floor(wpf / PV_TILE));
  vec2 f = wpf - vec2(t) * PV_TILE;
  ivec4 c = tcell(t);

  if (uPass == 0) {
    // Outside the room there is no back layer (the solid layer covers it).
    if (any(lessThan(t, ivec2(0))) || any(greaterThanEqual(t, uLevel)) || c.b == ${BACK.NONE}) discard;
    int bl = tcell(t + ivec2(-1, 0)).b, br = tcell(t + ivec2(1, 0)).b;
    int bu = tcell(t + ivec2(0, -1)).b, bd = tcell(t + ivec2(0, 1)).b;
    if (c.b == ${BACK.GIRDER}) {
      bool vertical = bu == ${BACK.GIRDER} || bd == ${BACK.GIRDER} || !(bl == ${BACK.GIRDER} || br == ${BACK.GIRDER});
      temit(matGirder(matLattice(f, PV_TILE, vertical), -1));
      return;
    }
    vec4 e = vec4(bl == c.b ? 99.0 : f.x, bu == c.b ? 99.0 : f.y, br == c.b ? 99.0 : PV_TILE - f.x, bd == c.b ? 99.0 : PV_TILE - f.y);
    temit(matBackWall(wp, e));
    return;
  }

  int kind = c.r;
  if (kind == T_EMPTY) discard;
  if (kind == T_WATER) {
    temit(matSludge(wp, f, tcell(t + ivec2(0, -1)).r != T_WATER));
    return;
  }
  int kl = tcell(t + ivec2(-1, 0)).r, kr = tcell(t + ivec2(1, 0)).r;
  int ku = tcell(t + ivec2(0, -1)).r, kd = tcell(t + ivec2(0, 1)).r;

  if (kind == T_ONEWAY) {
    bool jl = kl == T_ONEWAY || tsolid(kl), jr = kr == T_ONEWAY || tsolid(kr);
    temit(matOneWay(c.g, wp, f, vec4(jl ? 99.0 : f.x, f.y, jr ? 99.0 : PV_TILE - f.x, 5.0 - f.y)));
    return;
  }
  if (kind == T_LADDER) { temit(matLadderMat(matLadder(f))); return; }
  if (kind == T_HAZARD) { temit(matHazard(wp, f, !tsolid(kd) && tsolid(ku))); return; }

  // Solid or breakable: distance to the nearest open cell of the 3x3 neighbourhood.
  bool sl = tsolid(kl), sr = tsolid(kr), su = tsolid(ku), sd_ = tsolid(kd);
  bool sul = tsolid(tcell(t + ivec2(-1, -1)).r), sur = tsolid(tcell(t + ivec2(1, -1)).r);
  bool sdl = tsolid(tcell(t + ivec2(-1, 1)).r), sdr = tsolid(tcell(t + ivec2(1, 1)).r);
  vec2 lo = f, hi = vec2(PV_TILE) - f;
  float best = 1e4; vec2 dir = vec2(0.0);
  if (!sl && lo.x < best) { best = lo.x; dir = vec2(-1.0, 0.0); }
  if (!sr && hi.x < best) { best = hi.x; dir = vec2(1.0, 0.0); }
  if (!su && lo.y < best) { best = lo.y; dir = vec2(0.0, -1.0); }
  if (!sd_ && hi.y < best) { best = hi.y; dir = vec2(0.0, 1.0); }
  float d;
  if (!sul) { d = length(lo); if (d < best) { best = d; dir = -lo / d; } }
  if (!sur) { d = length(vec2(hi.x, lo.y)); if (d < best) { best = d; dir = vec2(hi.x, -lo.y) / d; } }
  if (!sdl) { d = length(vec2(lo.x, hi.y)); if (d < best) { best = d; dir = vec2(-lo.x, hi.y) / d; } }
  if (!sdr) { d = length(hi); if (d < best) { best = d; dir = hi / d; } }
  float sd = -min(best, PV_TILE);
  vec4 e = vec4(sl ? 99.0 : lo.x, su ? 99.0 : lo.y, sr ? 99.0 : hi.x, sd_ ? 99.0 : hi.y);
  PvMat m = materialEx(c.g, wp, sd, dir, e);
  if (kind == T_BREAKABLE && m.ramp >= 0) {
    // A breakable block reads as its own cracked tile: dark tile border and two jagged cracks.
    int fx = int(f.x), fy = int(f.y);
    int j = int(pvHash2(ivec2(t.x * 7 + (fy >> 2), t.y)) % 3u) - 1;
    if (fx == 0 || fy == 0 || fx == 15 || fy == 15) m.shade = min(m.shade, -1);
    else if (fx == 5 + j + (fy >> 3) * 4 || (fy == 9 + j && fx > 8)) m.shade = -2;
  }
  temit(m);
}
`;

/** Program definition for createProgramSet. Needs the 'materials' chunk registered. */
export function terrainProgramDef() {
  return { name: TERRAIN_PROGRAM, vs: ['contract', TERRAIN_VS], fs: ['contract', 'gbufferOut', 'materials', SLUDGE_GLSL, TERRAIN_FS], uniforms: TERRAIN_UNIFORMS.slice(), blocks: ['Frame'] };
}

/**
 * @param {{gl: WebGL2RenderingContext}} ctx
 * @param {import('../gl/resources.js').Registry} registry
 * @param {{use: (name:string) => {u: object}}} programs set that contains terrainProgramDef()
 * @param {{rampId?: (name:string) => number, rampTex?: object, ramps?: object, units?: [number, number]}} [opts]
 *        rampId = palette.rampId; rampTex = palette.rampTex (emissive trims read their colour from it);
 *        ramps = slot overrides for matRampTable (other biomes); units = texture units for map, ramp.
 */
export function createTerrain(ctx, registry, programs, opts) {
  const o = opts || {};
  const units = o.units || [0, 1];
  // One ramp table per room theme, indexed by MAT_THEME.
  const THEME_RAMPS = [null, SEWER_RAMPS, BAZAAR_RAMPS, FOUNDRY_RAMPS];
  const tablesFor = (rampId, ramps) => THEME_RAMPS.map((t) => matRampTable(rampId, t ? { ...ramps, ...t } : ramps));
  let tables = tablesFor(o.rampId || null, o.ramps);
  let theme = MAT_THEME.STREET;
  let rampTex = o.rampTex || null;
  let map = null;                 // TexHandle, RGBA8UI
  let data = null;                // Uint8Array w * h * 4, kept for context restore
  let lw = 0, lh = 0;
  const one = new Uint8Array(4);
  const zBack = depthZ(LAYER.WALL_BACK, 0), zSolid = depthZ(LAYER.TERRAIN, 0);

  const terrain = {
    /** Room size in tiles, 0 before setLevel. */
    get width() { return lw; },
    get height() { return lh; },

    setRampTexture(tex) { rampTex = tex; },
    /** Replace the ramp table (biome change). `ramps` as in matRampTable overrides. */
    setRamps(rampId, ramps) {
      tables = tablesFor(rampId || o.rampId || null, ramps);
    },

    /**
     * Load a room (G3: called once per room). Arrays are w * h bytes, row-major, row 0 at the top.
     * `back` may be null (no back layer). The arrays are copied.
     */
    setLevel(w, h, collision, material, back) {
      const n = w * h;
      if (collision.length < n || material.length < n) throw new Error(`terrain.setLevel: arrays are shorter than ${w}x${h}`);
      if (!data || data.length !== n * 4) data = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) {
        data[i * 4] = collision[i]; data[i * 4 + 1] = material[i]; data[i * 4 + 2] = back ? back[i] : 0; data[i * 4 + 3] = 0;
      }
      if (!map || lw !== w || lh !== h) map = registry.texture2D('terrain.map', { w, h, format: 'RGBA8UI', filter: 'nearest', wrap: 'clamp', data });
      else map.set(data);
      lw = w; lh = h;
      theme = roomTheme(collision, material, n);
    },

    /** Change one tile (breakables). One 1x1 texSubImage; the CPU copy is kept in step for restore. */
    setTile(tx, ty, collision, material) {
      if (!map || tx < 0 || ty < 0 || tx >= lw || ty >= lh) return;
      const i = (ty * lw + tx) * 4;
      data[i] = collision; data[i + 1] = material;
      one[0] = collision; one[1] = material; one[2] = data[i + 2]; one[3] = 0;
      map.sub(tx, ty, 1, 1, one, 0);
    },

    /** Change the back byte of one tile. */
    setBack(tx, ty, back) {
      if (!map || tx < 0 || ty < 0 || tx >= lw || ty >= lh) return;
      const i = (ty * lw + tx) * 4;
      data[i + 2] = back;
      one[0] = data[i]; one[1] = data[i + 1]; one[2] = back; one[3] = 0;
      map.sub(tx, ty, 1, 1, one, 0);
    },

    /**
     * Draw one layer into the bound G-buffer. One draw call. No allocation.
     * @param {object} view unused today (the Frame block carries the origin); kept for the contract
     * @param {'back'|'solid'} layer
     */
    draw(view, layer) { // eslint-disable-line no-unused-vars
      if (!map) return;
      const gl = ctx.gl;
      const prog = programs.use(TERRAIN_PROGRAM);
      const u = prog.u;
      map.bind(units[0]);
      if (rampTex) {
        gl.activeTexture(gl.TEXTURE0 + units[1]);
        gl.bindTexture(gl.TEXTURE_2D, unwrapTexture(rampTex));
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(u.uMap, units[0]);
      gl.uniform1i(u.uRampTex, units[1]);
      gl.uniform2i(u.uLevel, lw, lh);
      const back = layer === 'back';
      gl.uniform1i(u.uPass, back ? 0 : 1);
      gl.uniform1f(u.uDepth, back ? zBack : zSolid);
      setMaterialUniforms(gl, prog, tables[theme] || tables[MAT_THEME.STREET], lw * TILE, lh * TILE, theme);
      drawFullscreen(ctx);
    },
  };
  return terrain;
}
