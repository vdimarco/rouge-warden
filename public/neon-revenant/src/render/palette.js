// render/palette.js: ramp texture and grade LUT from a palette JSON. Lane E.
// Ramp texture: 8 x 256 RGBA8, NEAREST. x = level 0 (dark) .. 7 (light), y = ramp id.
// LUT: 16^3 RGBA8 3D texture built from def.grade (lift, gamma, gain, saturation).
// PaletteDef is described in docs/CONTRACTS.md section 2.9.
//
// The byte builders (buildRampBytes, buildLutBytes) are pure and run in node.
//
// GL state: ctx.gl is read at the top of every function (gl/context.js rule; recreateContext swaps
// it). Uploads bind on the scratch unit (gl/resources.js SCRATCH_UNIT) only and leave unit 0
// active, so palette.update(dt) may run in the middle of a frame.

import { LIGHT_BANDS, LUT_SIZE } from '../config.js';
import { RAMP_TEX } from '../contracts.js';
import { hexToRgb8 } from '../art/ramps.js';
import { SCRATCH_UNIT } from '../gl/resources.js';

export const RAMP_BYTES = RAMP_TEX.W * RAMP_TEX.H * 4;

/**
 * Fill the ramp texture bytes from a palette definition. Row = ramp.id, column = level.
 * Rows no ramp defines get a magenta / black stripe so a wrong ramp id is visible on screen.
 * @param {object} def PaletteDef
 * @param {Uint8Array} [out] RAMP_BYTES long
 * @returns {Uint8Array}
 */
export function buildRampBytes(def, out) {
  const bytes = out || new Uint8Array(RAMP_BYTES);
  for (let y = 0; y < RAMP_TEX.H; y++) {
    for (let x = 0; x < RAMP_TEX.W; x++) {
      const o = (y * RAMP_TEX.W + x) * 4, on = x & 1;
      bytes[o] = on ? 255 : 0; bytes[o + 1] = 0; bytes[o + 2] = on ? 255 : 0; bytes[o + 3] = 255;
    }
  }
  const ramps = (def && def.ramps) || [];
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const id = typeof r.id === 'number' ? r.id : i;
    if (!(id >= 0 && id < RAMP_TEX.H)) throw new Error(`palette ${def.id}: ramp id ${id} is outside 0..${RAMP_TEX.H - 1}`);
    const colors = r.colors || [];
    if (colors.length !== LIGHT_BANDS) throw new Error(`palette ${def.id}: ramp "${r.name}" has ${colors.length} colours, needs ${LIGHT_BANDS}`);
    for (let x = 0; x < LIGHT_BANDS; x++) {
      const o = (id * RAMP_TEX.W + x) * 4;
      if (!hexToRgb8(colors[x], bytes, o)) throw new Error(`palette ${def.id}: ramp "${r.name}" entry ${x} is not a #rrggbb colour: ${colors[x]}`);
      bytes[o + 3] = 255;
    }
  }
  return bytes;
}

/**
 * Grade LUT bytes, RGBA8, n^3 entries, index = ((b * n + g) * n + r) * 4. Input and output are
 * gamma-encoded sRGB. Per channel: out = pow(max(gain * (in + lift * (1 - in)), 0), 1 / gamma),
 * then saturation about Rec.709 luma. lift 0, gamma 1, gain 1, saturation 1 is the identity.
 */
export function buildLutBytes(grade, n = LUT_SIZE, out) {
  const g = grade || {};
  const lift = g.lift || [0, 0, 0], gamma = g.gamma || [1, 1, 1], gain = g.gain || [1, 1, 1];
  const sat = g.saturation === undefined ? 1 : g.saturation;
  const bytes = out || new Uint8Array(n * n * n * 4);
  const c = [0, 0, 0];
  for (let b = 0; b < n; b++) for (let gg = 0; gg < n; gg++) for (let r = 0; r < n; r++) {
    c[0] = r / (n - 1); c[1] = gg / (n - 1); c[2] = b / (n - 1);
    for (let k = 0; k < 3; k++) c[k] = Math.pow(Math.max(gain[k] * (c[k] + lift[k] * (1 - c[k])), 0), 1 / Math.max(gamma[k], 1e-3));
    const luma = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const o = ((b * n + gg) * n + r) * 4;
    for (let k = 0; k < 3; k++) {
      const v = luma + (c[k] - luma) * sat;
      bytes[o + k] = Math.round((v < 0 ? 0 : v > 1 ? 1 : v) * 255);
    }
    bytes[o + 3] = 255;
  }
  return bytes;
}

/** name -> ramp id for a palette definition. */
export function rampNameTable(def) {
  const map = new Map();
  const ramps = (def && def.ramps) || [];
  for (let i = 0; i < ramps.length; i++) map.set(ramps[i].name, typeof ramps[i].id === 'number' ? ramps[i].id : i);
  return map;
}

/**
 * The WebGLTexture behind a registry TexHandle. Lane A's handle shape was not fixed when this
 * was written, so the common field names are tried in turn.
 */
export function unwrapTexture(h) {
  if (!h) return null;
  if (typeof WebGLTexture !== 'undefined' && h instanceof WebGLTexture) return h;
  return h.tex || h.texture || h.glTexture || h.handle || h.object || h.obj || h.gl || null;
}

/**
 * @param {{gl: WebGL2RenderingContext}} ctx
 * @param {object} registry gl/resources.js registry (may be null in tools: raw textures are made)
 * @returns {Palette}
 */
export function createPalette(ctx, registry) {
  const n = LUT_SIZE;
  const rampBytes = new Uint8Array(RAMP_BYTES);
  const lutBytes = new Uint8Array(n * n * n * 4);
  const rampFrom = new Uint8Array(RAMP_BYTES), rampTo = new Uint8Array(RAMP_BYTES);
  const lutFrom = new Uint8Array(lutBytes.length), lutTo = new Uint8Array(lutBytes.length);
  buildRampBytes(null, rampBytes);
  buildLutBytes(null, n, lutBytes);

  function rawTexture(is3D, into) {
    const gl = ctx.gl;
    const target = is3D ? gl.TEXTURE_3D : gl.TEXTURE_2D;
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT);
    gl.bindTexture(target, tex);
    if (target === gl.TEXTURE_2D) gl.texStorage2D(target, 1, gl.RGBA8, RAMP_TEX.W, RAMP_TEX.H);
    else gl.texStorage3D(target, 1, gl.RGBA8, n, n, n);
    const f = target === gl.TEXTURE_2D ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (target === gl.TEXTURE_3D) gl.texParameteri(target, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    if (into) { into.tex = tex; return into; }   // same record, new GL object (after a restore)
    return { tex, raw: true };
  }

  // The registry keeps `data` and re-uploads it on context restore, so the same arrays are
  // mutated in place for the life of the palette.
  const rampTex = registry && typeof registry.texture2D === 'function'
    ? registry.texture2D('palette.ramp', { w: RAMP_TEX.W, h: RAMP_TEX.H, format: ctx.gl.RGBA8, filter: ctx.gl.NEAREST, wrap: ctx.gl.CLAMP_TO_EDGE, data: rampBytes })
    : rawTexture(false, null);
  const lutTex = registry && typeof registry.texture3D === 'function'
    ? registry.texture3D('palette.lut', n, lutBytes)
    : rawTexture(true, null);

  let names = new Map();
  let blendT = 1, blendDur = 0;

  function upload() {
    const gl = ctx.gl;
    // Raw (non-registry) textures do not restore themselves: make new ones when the old are dead.
    if (rampTex.raw && !gl.isContextLost()) {
      if (!gl.isTexture(rampTex.tex)) rawTexture(false, rampTex);
      if (!gl.isTexture(lutTex.tex)) rawTexture(true, lutTex);
    }
    const rt = unwrapTexture(rampTex), lt = unwrapTexture(lutTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT);
    if (rt) {
      gl.bindTexture(gl.TEXTURE_2D, rt);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RAMP_TEX.W, RAMP_TEX.H, gl.RGBA, gl.UNSIGNED_BYTE, rampBytes);
    }
    if (lt) {
      gl.bindTexture(gl.TEXTURE_3D, lt);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, n, n, n, gl.RGBA, gl.UNSIGNED_BYTE, lutBytes);
    }
    gl.activeTexture(gl.TEXTURE0);
  }

  const palette = {
    rampTex,
    lutTex,
    /** CPU copy of the ramp texture (RAMP_BYTES). Read-only for callers. */
    rampBytes,
    lutBytes,
    /** The definition last passed to load() or blendTo(). */
    def: null,
    /** True while a blendTo() crossfade is running. */
    blending: false,

    /** Build both textures from a palette definition and upload them. */
    load(def) {
      buildRampBytes(def, rampBytes);
      buildLutBytes(def && def.grade, n, lutBytes);
      names = rampNameTable(def);
      palette.def = def; palette.blending = false; blendT = 1;
      upload();
    },

    /**
     * Crossfade to another palette over `seconds`. Ramp names resolve against the new palette at
     * once. Call palette.update(dt) once per frame while palette.blending is true.
     */
    blendTo(def, seconds) {
      if (!(seconds > 0) || !palette.def) { palette.load(def); return; }
      rampFrom.set(rampBytes); lutFrom.set(lutBytes);
      buildRampBytes(def, rampTo); buildLutBytes(def && def.grade, n, lutTo);
      names = rampNameTable(def);
      palette.def = def; palette.blending = true; blendT = 0; blendDur = seconds;
    },

    /** Advance a running crossfade. No allocation. Does nothing when no blend is running. */
    update(dt) {
      if (!palette.blending) return;
      blendT = Math.min(1, blendT + dt / blendDur);
      const t = blendT;
      for (let i = 0; i < RAMP_BYTES; i++) rampBytes[i] = rampFrom[i] + (rampTo[i] - rampFrom[i]) * t + 0.5;
      for (let i = 0; i < lutBytes.length; i++) lutBytes[i] = lutFrom[i] + (lutTo[i] - lutFrom[i]) * t + 0.5;
      if (blendT >= 1) palette.blending = false;
      upload();
    },

    /** Ramp id for a ramp name of the current palette. Throws on an unknown name. */
    rampId(name) {
      const id = names.get(name);
      if (id === undefined) throw new Error(`palette ${palette.def ? palette.def.id : '(none)'}: no ramp named "${name}"`);
      return id;
    },
    hasRamp(name) { return names.has(name); },

    /** Colour of (ramp, level) as floats 0..1 in out[0..2]. */
    color(rampId, level, out) {
      const o = (rampId * RAMP_TEX.W + (level < 0 ? 0 : level > LIGHT_BANDS - 1 ? LIGHT_BANDS - 1 : level)) * 4;
      out[0] = rampBytes[o] / 255; out[1] = rampBytes[o + 1] / 255; out[2] = rampBytes[o + 2] / 255;
    },

    /** Re-upload the CPU copies (after a context restore; raw textures are made again first). */
    reupload: upload,
  };
  upload();
  return palette;
}
