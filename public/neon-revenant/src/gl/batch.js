// gl/batch.js: the instance batcher. Lane A. Spec: SYNTHESIS 2.4, G13, CONTRACTS 2.1.
//
// One ArrayBuffer of 40-byte records (contracts.INST), split into one fixed region per
// contracts.BATCH kind, sized by config.BATCH_REGION. push(kind) appends inside that kind's
// region, so each kind is one contiguous range and one instanced draw. Order inside a region is
// submit order: FX and HUD callers submit back to front; opaque kinds rely on depth.
//
// WebGL2 has no baseInstance. Each region gets its own vertex array whose instance pointers
// start at the region's byte offset, built once, so draw() is bind + one drawArraysInstanced.
//
// Per frame: begin(), every drawer pushes and writes its records, upload() once, then draw(kind,
// program) from the passes that need it.

import { INST_BYTES, INST_ATTRIBS, ATTR_CORNER, BATCH_COUNT, BATCH_NAMES } from '../contracts.js';
import { BATCH_REGION, POOLS } from '../config.js';

const GL_TYPE = { f32: 0x1406, u16: 0x1403, u8: 0x1401 };

/**
 * Region sizes in instances for a total capacity. At the default capacity these are exactly
 * config.BATCH_REGION; other capacities keep the same proportions (the last region takes the
 * rounding remainder). Pure; exported for tests.
 * @param {number} capacity @param {Uint32Array} outStart @param {Uint32Array} outSize
 */
export function regionLayout(capacity, outStart, outSize) {
  let total = 0;
  for (let k = 0; k < BATCH_COUNT; k++) total += BATCH_REGION[BATCH_NAMES[k]];
  let at = 0;
  for (let k = 0; k < BATCH_COUNT; k++) {
    const want = BATCH_REGION[BATCH_NAMES[k]];
    const size = capacity === total ? want : k === BATCH_COUNT - 1 ? capacity - at : Math.floor(want * capacity / total);
    outStart[k] = at; outSize[k] = size;
    at += size;
  }
}

export class Batcher {
  /**
   * @param {import('./context.js').GLContext} ctx
   * @param {import('./resources.js').Registry} registry
   * @param {number} capacity total instances
   * @param {string} name prefix for registry names (two batchers need two names)
   */
  constructor(ctx, registry, capacity, name) {
    if (!(capacity >= BATCH_COUNT)) throw new Error(`batch: capacity ${capacity} is too small`);
    this.ctx = ctx;
    this.capacity = capacity;
    /** The one instance buffer and its three views. Index with (o + INST.X) >> 2, >> 1, or plain. */
    this.buffer = new ArrayBuffer(capacity * INST_BYTES);
    this.f32 = new Float32Array(this.buffer);
    this.u16 = new Uint16Array(this.buffer);
    this.u8 = new Uint8Array(this.buffer);
    /** First instance index and size of each region, in instances. */
    this.regionStart = new Uint32Array(BATCH_COUNT);
    this.regionSize = new Uint32Array(BATCH_COUNT);
    regionLayout(capacity, this.regionStart, this.regionSize);
    /** Instances pushed this frame, per kind. */
    this.counts = new Uint32Array(BATCH_COUNT);
    /** Instances already sent to the GPU this frame, per kind (upload() may run more than once). */
    this.uploaded = new Uint32Array(BATCH_COUNT);
    /** Pushes refused this frame because the region was full, per kind. The profiler reads this. */
    this.drops = new Uint32Array(BATCH_COUNT);
    /** Refused pushes since creation. */
    this.totalDrops = 0;
    /** bufferSubData calls made by the last frame's upload()s, and draw calls since begin(). */
    this.uploadCalls = 0;
    this.drawCalls = 0;

    this.corner = registry.buffer(name + '.corner', new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 'static');
    this.vbo = registry.buffer(name + '.instances', capacity * INST_BYTES, 'dynamic');
    /** One vertex array per region. @type {any[]} */
    this.vaos = [];
    for (let k = 0; k < BATCH_COUNT; k++) {
      const base = this.regionStart[k] * INST_BYTES;
      this.vaos.push(registry.vao(`${name}.vao.${BATCH_NAMES[k]}`, (gl) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.corner.obj);
        gl.enableVertexAttribArray(ATTR_CORNER);
        gl.vertexAttribPointer(ATTR_CORNER, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo.obj);
        for (let i = 0; i < INST_ATTRIBS.length; i++) {
          const a = INST_ATTRIBS[i];
          gl.enableVertexAttribArray(a.location);
          if (a.integer) gl.vertexAttribIPointer(a.location, a.size, GL_TYPE[a.type], INST_BYTES, base + a.offset);
          else gl.vertexAttribPointer(a.location, a.size, GL_TYPE[a.type], false, INST_BYTES, base + a.offset);
          gl.vertexAttribDivisor(a.location, 1);
        }
      }));
    }
  }

  /** Start a frame: every region is empty again. */
  begin() {
    this.counts.fill(0);
    this.uploaded.fill(0);
    this.drops.fill(0);
    this.uploadCalls = 0;
    this.drawCalls = 0;
  }

  /**
   * Reserve the next record in a kind's region. The record is zeroed. Returns its byte offset
   * into the views, or -1 when the region is full (counted in `drops`).
   * @param {number} kindKey contracts.BATCH.*
   */
  push(kindKey) {
    const n = this.counts[kindKey];
    if (n >= this.regionSize[kindKey]) { this.drops[kindKey]++; this.totalDrops++; return -1; }
    this.counts[kindKey] = n + 1;
    const o = (this.regionStart[kindKey] + n) * INST_BYTES;
    this.u8.fill(0, o, o + INST_BYTES);
    return o;
  }

  /** Instances pushed for a kind this frame. */
  count(kindKey) { return this.counts[kindKey]; }

  /**
   * Send new records to the GPU: one bufferSubData per region that has records not yet sent.
   * Call after all pushes. Calling it again later in the frame (for example after the HUD has
   * pushed) sends only what was added since. Leaves ARRAY_BUFFER bound to null.
   */
  upload() {
    const gl = this.ctx.gl;
    let bound = false;
    for (let k = 0; k < BATCH_COUNT; k++) {
      const from = this.uploaded[k], to = this.counts[k];
      if (to <= from) continue;
      if (!bound) { gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo.obj); bound = true; }
      const byte = (this.regionStart[k] + from) * INST_BYTES;
      gl.bufferSubData(gl.ARRAY_BUFFER, byte, this.u8, byte, (to - from) * INST_BYTES);
      this.uploaded[k] = to;
      this.uploadCalls++;
    }
    if (bound) gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  /**
   * One instanced draw (4-vertex triangle strip per record) for everything pushed to a kind.
   * Binds `program` (set its uniforms before or after programSet.use; it stays bound). Leaves
   * the vertex array bound to null. Does nothing when the region is empty.
   * @param {number} kindKey contracts.BATCH.*
   * @param {{program: WebGLProgram}} program from programSet.use(name)
   */
  draw(kindKey, program) {
    const n = this.counts[kindKey];
    if (n === 0) return;
    const gl = this.ctx.gl;
    gl.useProgram(program.program);
    gl.bindVertexArray(this.vaos[kindKey].obj);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.bindVertexArray(null);
    this.drawCalls++;
  }
}

/**
 * @param {import('./context.js').GLContext} ctx
 * @param {import('./resources.js').Registry} registry
 * @param {number} [capacity] total instances, default config.POOLS.instances (8192)
 * @param {string} [name] registry name prefix, default 'batch'
 * @returns {Batcher}
 */
export function createBatcher(ctx, registry, capacity = POOLS.instances, name = 'batch') {
  return new Batcher(ctx, registry, capacity, name);
}
