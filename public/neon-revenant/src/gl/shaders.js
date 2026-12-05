// gl/shaders.js: GLSL chunk registry and the program set. Lane A.
// Spec: SYNTHESIS 2.4, G10 (pollReady must work without KHR_parallel_shader_compile).
//
// Building a shader source
//   A stage is a list of pieces: `vs: ['contract', 'sdf', mySource]`. A piece that is the name of
//   a defined chunk is replaced by that chunk; any other piece is raw GLSL (it must contain a
//   space or a newline, so a misspelt chunk name throws instead of compiling as code).
//   Inside any source, a line `#include <name>` pulls in a chunk at that point.
//   Each chunk is included at most once per shader, by name. Note 'contract' already contains
//   every 'contract.<piece>'; including both duplicates the piece and fails to compile.
//   Final source = GLSL_VERSION + GLSL_PRECISION + pieces in order.
//
// Compile flow (compile all, then check)
//   createProgramSet() compiles and links every program and reads no status. pollReady() then
//   checks programs: with KHR_parallel_shader_compile every program that reports completion, and
//   without it exactly one program per call (that call may block on the driver; the loading
//   screen redraws between calls). A failed program throws an Error whose message carries the
//   info log with every `0:LINE` mapped back to `chunk:line` plus the offending source line.

import { GLSL_VERSION, GLSL_PRECISION, registerContractChunks } from '../shaders/chunks/contract.glsl.js';
import { UBO } from '../contracts.js';
import { PROGRAM_MAX } from '../config.js';

/** @type {Map<string, string>} */
const chunks = new Map();
/** Uniform block name -> binding point. */
const blockBindings = new Map();

const NAME_RE = /^[A-Za-z0-9_.\-]+$/;
const INCLUDE_RE = /^\s*#include\s+[<"]([A-Za-z0-9_.\-]+)[>"]\s*$/;

/**
 * Register (or replace) a GLSL chunk. Programs already built keep their old source.
 * @param {string} name letters, digits, '_', '.', '-'
 * @param {string} source
 */
export function defineChunk(name, source) {
  if (!NAME_RE.test(name)) throw new Error(`shaders: bad chunk name '${name}'`);
  if (typeof source !== 'string') throw new Error(`shaders: chunk '${name}' source is not a string`);
  chunks.set(name, source);
}

/** True when a chunk of this name exists. */
export function hasChunk(name) { return chunks.has(name); }

/**
 * Give a uniform block a binding point. 'Frame' (0) and 'Biome' (1) come from contracts.UBO.
 * A linked program with an active block that has no binding here fails in pollReady.
 */
export function defineBlockBinding(blockName, binding) { blockBindings.set(blockName, binding); }

registerContractChunks(defineChunk);
for (const k in UBO) defineBlockBinding(UBO[k].name, UBO[k].binding);

function addText(st, name, text) {
  const lines = text.split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  for (let i = 0; i < lines.length; i++) {
    const m = INCLUDE_RE.exec(lines[i]);
    if (m) {
      if (!chunks.has(m[1])) throw new Error(`shaders: ${st.label}: ${name}:${i + 1} includes unknown chunk '${m[1]}'`);
      addChunk(st, m[1]);
    } else {
      st.lines.push(lines[i]); st.mapName.push(name); st.mapLine.push(i + 1);
    }
  }
}
function addChunk(st, name) {
  if (st.seen.has(name)) return;
  st.seen.add(name);
  if (st.stack.indexOf(name) >= 0) throw new Error(`shaders: ${st.label}: chunk '${name}' includes itself`);
  st.stack.push(name);
  addText(st, name, chunks.get(name));
  st.stack.pop();
}

/**
 * Build one stage's final source and its line map. Pure (no GL); exported for tools and tests.
 * @param {string[]} pieces chunk names and raw sources
 * @param {string} label used in error messages and as the name of raw pieces, e.g. 'terrain.fs'
 * @returns {{source: string, mapName: string[], mapLine: number[]}}
 */
export function assembleSource(pieces, label) {
  if (!Array.isArray(pieces) || pieces.length === 0) throw new Error(`shaders: ${label}: no source pieces`);
  const st = { label, lines: [], mapName: [], mapLine: [], seen: new Set(), stack: [] };
  addText(st, '<header>', GLSL_VERSION + GLSL_PRECISION);
  let raw = 0;
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    if (typeof p !== 'string') throw new Error(`shaders: ${label}: piece ${i} is not a string`);
    if (chunks.has(p)) addChunk(st, p);
    else if (/\s/.test(p)) { addText(st, raw ? `${label}#${raw}` : label, p); raw++; }
    else throw new Error(`shaders: ${label}: unknown chunk '${p}'`);
  }
  return { source: st.lines.join('\n') + '\n', mapName: st.mapName, mapLine: st.mapLine };
}

/**
 * Rewrite a driver info log so each `0:LINE` reads `chunk:line`, followed by the source line.
 * Pure; exported for tests.
 * @param {string} log @param {{source: string, mapName: string[], mapLine: number[]}} info
 */
export function mapLog(log, info) {
  const src = info.source.split('\n');
  const out = [];
  const rows = String(log || '').split('\n');
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i].replace(/\0/g, '').trimEnd();
    if (!row) continue;
    const m = /^(\s*(?:ERROR|WARNING):\s*)(\d+):(\d+)(.*)$/.exec(row);
    if (!m) { out.push(row); continue; }
    const n = +m[3];
    if (n >= 1 && n <= info.mapName.length) {
      out.push(`${m[1]}${info.mapName[n - 1]}:${info.mapLine[n - 1]}${m[4]}`);
      out.push('    > ' + src[n - 1].trim());
    } else out.push(row);
  }
  return out.join('\n');
}

/**
 * @typedef {Object} Program
 * @property {string} name
 * @property {WebGLProgram} program
 * @property {{[uniform: string]: WebGLUniformLocation|null}} u  read at use time; refilled on restore
 * @property {boolean} ready
 * @property {string[]} missing  listed uniforms the linker removed (unused in the shader)
 */

export class ProgramSet {
  /**
   * @param {import('./context.js').GLContext} ctx
   * @param {{name: string, vs: string[], fs: string[], uniforms: string[], blocks?: string[]}[]} defs
   */
  constructor(ctx, defs) {
    this.ctx = ctx;
    /** @type {any[]} */ this.list = [];
    /** @type {Map<string, any>} */ this.byName = new Map();
    this.ready = false;
    this.cursor = 0;
    /** GL errors seen by warmUp(), as text. Empty when every program drew cleanly. */
    this.warmUpErrors = [];
    if (defs.length > PROGRAM_MAX) console.warn(`shaders: ${defs.length} programs in one set, budget is ${PROGRAM_MAX}`);
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      if (this.byName.has(d.name)) throw new Error(`shaders: duplicate program name '${d.name}'`);
      const u = {};
      for (let k = 0; k < d.uniforms.length; k++) u[d.uniforms[k]] = null;
      if (d.blocks) for (let k = 0; k < d.blocks.length; k++) {
        if (!blockBindings.has(d.blocks[k])) throw new Error(`shaders: program '${d.name}' lists uniform block '${d.blocks[k]}' which has no binding (defineBlockBinding)`);
      }
      const p = {
        name: d.name, program: null, u, ready: false, missing: [], def: d,
        vsInfo: assembleSource(d.vs, d.name + '.vs'), fsInfo: assembleSource(d.fs, d.name + '.fs'),
        vs: null, fs: null,
      };
      this.list.push(p); this.byName.set(d.name, p);
    }
    this._build();
  }

  /** Compile and link everything. Reads no status (that is pollReady's job). */
  _build() {
    const gl = this.ctx.gl;
    /** @type {Map<string, WebGLShader>} */
    const cache = new Map();
    const shader = (type, src) => {
      const key = type + src;
      let s = cache.get(key);
      if (!s) { s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); cache.set(key, s); }
      return s;
    };
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      p.ready = false; p.missing.length = 0;
      p.vs = shader(gl.VERTEX_SHADER, p.vsInfo.source);
      p.fs = shader(gl.FRAGMENT_SHADER, p.fsInfo.source);
      p.program = gl.createProgram();
      gl.attachShader(p.program, p.vs);
      gl.attachShader(p.program, p.fs);
    }
    // Link in a second loop so drivers with parallel compile get every shader queued first.
    for (let i = 0; i < this.list.length; i++) gl.linkProgram(this.list[i].program);
    this._shaders = cache;
    this.ready = this.list.length === 0;
    this.cursor = 0;
  }

  /** Check one linked program, fill its uniform table and block bindings. Throws on failure. */
  _finish(p) {
    const gl = this.ctx.gl;
    if (!gl.getProgramParameter(p.program, gl.LINK_STATUS)) {
      if (gl.isContextLost()) return false;
      let msg = `shaders: program '${p.name}' failed to link`;
      if (!gl.getShaderParameter(p.vs, gl.COMPILE_STATUS)) msg += `\n--- vertex shader ---\n${mapLog(gl.getShaderInfoLog(p.vs), p.vsInfo)}`;
      if (!gl.getShaderParameter(p.fs, gl.COMPILE_STATUS)) msg += `\n--- fragment shader ---\n${mapLog(gl.getShaderInfoLog(p.fs), p.fsInfo)}`;
      const plog = (gl.getProgramInfoLog(p.program) || '').replace(/\0/g, '').trim();
      if (plog) msg += `\n--- link ---\n${plog}`;
      throw new Error(msg);
    }
    const names = p.def.uniforms;
    for (let i = 0; i < names.length; i++) {
      const loc = gl.getUniformLocation(p.program, names[i]);
      p.u[names[i]] = loc;
      if (loc === null) p.missing.push(names[i]);
    }
    const nb = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORM_BLOCKS);
    for (let i = 0; i < nb; i++) {
      const bn = gl.getActiveUniformBlockName(p.program, i);
      const binding = blockBindings.get(bn);
      if (binding === undefined) throw new Error(`shaders: program '${p.name}' uses uniform block '${bn}' which has no binding (defineBlockBinding)`);
      gl.uniformBlockBinding(p.program, i, binding);
    }
    p.ready = true;
    return true;
  }

  /** All programs checked: shader objects are no longer needed. */
  _release() {
    const gl = this.ctx.gl;
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      if (p.vs) gl.detachShader(p.program, p.vs);
      if (p.fs) gl.detachShader(p.program, p.fs);
      p.vs = null; p.fs = null;
    }
    if (this._shaders) for (const s of this._shaders.values()) gl.deleteShader(s);
    this._shaders = null;
  }

  /** A program became ready outside pollReady (use, warmUp): when it was the last one, finish the set. */
  _settle() {
    if (this.ready) return;
    for (let i = 0; i < this.list.length; i++) if (!this.list[i].ready) return;
    this.ready = true;
    this.cursor = this.list.length;
    this._release();
  }

  /**
   * Call once per animation frame while loading. Returns true when every program is linked and
   * ready. Throws with the mapped log when one failed.
   */
  pollReady() {
    if (this.ready) return true;
    if (this.ctx.lost) return false;
    const gl = this.ctx.gl;
    const ext = this.ctx.ext.parallel;
    const list = this.list;
    while (this.cursor < list.length) {
      const p = list[this.cursor];
      if (!p.ready) {
        if (ext && !gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR)) return false;
        if (!this._finish(p)) return false;
        this.cursor++;
        if (!ext) break;            // G10: one blocking status read per call
      } else this.cursor++;
    }
    if (this.cursor >= list.length) { this.ready = true; this._release(); }
    return this.ready;
  }

  /** Program by name without binding it. Not checked for readiness. */
  get(name) {
    const p = this.byName.get(name);
    if (!p) throw new Error(`shaders: no program named '${name}'`);
    return p;
  }

  /**
   * Bind a program and return it. `program.u[name]` is the uniform location (null when the
   * shader does not use it). A program pollReady has not reached yet is checked here, blocking.
   * @returns {Program}
   */
  use(name) {
    const p = this.byName.get(name);
    if (!p) throw new Error(`shaders: no program named '${name}'`);
    if (!p.ready && this._finish(p)) this._settle();
    this.ctx.gl.useProgram(p.program);
    return p;
  }

  /**
   * Draw one zero-area triangle with every program into a 1x1 target so the driver builds its
   * pipelines now and not on the first real draw. Boot-time only (allocates). Afterwards the
   * framebuffer, vertex array and program bindings are null, texture units 0..15 are unbound and
   * the viewport is 1x1; uniform-buffer bindings are put back. GL errors are collected in
   * `warmUpErrors`, not thrown.
   */
  warmUp() {
    const gl = this.ctx.gl;
    this.warmUpErrors.length = 0;
    for (let i = 0; i < this.list.length; i++) if (!this.list[i].ready) this._finish(this.list[i]);
    this._settle();
    while (gl.getError() !== gl.NO_ERROR) { /* drain */ }

    const tex = gl.createTexture();
    for (let u = 0; u < 16; u++) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindTexture(gl.TEXTURE_3D, null); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, 1, 1);
    gl.bindVertexArray(null);

    // A zeroed buffer behind every block binding in use, or the draw is rejected.
    let maxBinding = -1, blockBytes = 16;
    for (let i = 0; i < this.list.length; i++) {
      const prog = this.list[i].program;
      const nb = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORM_BLOCKS);
      for (let b = 0; b < nb; b++) {
        maxBinding = Math.max(maxBinding, gl.getActiveUniformBlockParameter(prog, b, gl.UNIFORM_BLOCK_BINDING));
        blockBytes = Math.max(blockBytes, gl.getActiveUniformBlockParameter(prog, b, gl.UNIFORM_BLOCK_DATA_SIZE));
      }
    }
    const saved = [];
    const prevUbo = gl.getParameter(gl.UNIFORM_BUFFER_BINDING);
    let scratch = null;
    if (maxBinding >= 0) {
      for (let b = 0; b <= maxBinding; b++) saved.push(gl.getIndexedParameter(gl.UNIFORM_BUFFER_BINDING, b));
      scratch = gl.createBuffer();
      gl.bindBuffer(gl.UNIFORM_BUFFER, scratch);
      gl.bufferData(gl.UNIFORM_BUFFER, blockBytes, gl.STATIC_DRAW);
      for (let b = 0; b <= maxBinding; b++) gl.bindBufferBase(gl.UNIFORM_BUFFER, b, scratch);
    }

    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      gl.useProgram(p.program);
      // Constant attribute values of the right base type (WebGL2 rejects a type mismatch).
      const na = gl.getProgramParameter(p.program, gl.ACTIVE_ATTRIBUTES);
      for (let a = 0; a < na; a++) {
        const info = gl.getActiveAttrib(p.program, a);
        const loc = info ? gl.getAttribLocation(p.program, info.name) : -1;
        if (loc < 0) continue;
        const t = info.type;
        if (t === gl.INT || t === gl.INT_VEC2 || t === gl.INT_VEC3 || t === gl.INT_VEC4) gl.vertexAttribI4i(loc, 0, 0, 0, 0);
        else if (t === gl.UNSIGNED_INT || t === gl.UNSIGNED_INT_VEC2 || t === gl.UNSIGNED_INT_VEC3 || t === gl.UNSIGNED_INT_VEC4) gl.vertexAttribI4ui(loc, 0, 0, 0, 0);
        else gl.vertexAttrib4f(loc, 0, 0, 0, 1);
      }
      // Samplers of different targets may not share a unit; park non-2D ones on 14 and 15.
      const nu = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS);
      const parked = [];
      for (let k = 0; k < nu; k++) {
        const info = gl.getActiveUniform(p.program, k);
        if (!info) continue;
        const is3D = info.type === gl.SAMPLER_3D;
        const isArr = info.type === gl.SAMPLER_2D_ARRAY;
        if (!is3D && !isArr) continue;
        const loc = gl.getUniformLocation(p.program, info.name);
        if (!loc) continue;
        parked.push(loc, gl.getUniform(p.program, loc));
        gl.uniform1i(loc, is3D ? 15 : 14);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      for (let k = 0; k < parked.length; k += 2) gl.uniform1i(parked[k], parked[k + 1]);
      const err = gl.getError();
      if (err !== gl.NO_ERROR) this.warmUpErrors.push(`${p.name}: GL error 0x${err.toString(16)}`);
    }
    gl.finish();

    for (let a = 0; a < 8; a++) gl.vertexAttrib4f(a, 0, 0, 0, 1);
    if (scratch) {
      for (let b = 0; b <= maxBinding; b++) gl.bindBufferBase(gl.UNIFORM_BUFFER, b, saved[b]);
      gl.bindBuffer(gl.UNIFORM_BUFFER, prevUbo);
      gl.deleteBuffer(scratch);
    }
    gl.useProgram(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
    gl.deleteTexture(tex);
  }

  /**
   * After a context restore: compile and link everything again. `ready` is false until pollReady()
   * has been polled to true again (or every program went through use()), exactly as at boot. The
   * owner of the frame loop must run that poll after a restore; nothing here does it.
   */
  restore() { this._build(); }
}

/**
 * @param {import('./context.js').GLContext} ctx
 * @param {{name: string, vs: string[], fs: string[], uniforms: string[], blocks?: string[]}[]} defs
 * @returns {ProgramSet}
 */
export function createProgramSet(ctx, defs) { return new ProgramSet(ctx, defs); }
