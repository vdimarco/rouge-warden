// gl/resources.js: every GPU object is made through this registry. Lane A.
// Each handle keeps a create() that rebuilds its GL object from its spec, so a context restore is
// one loop (SYNTHESIS 1.1). Handles are stable: other modules keep the handle and read `.obj`
// when they use it; `.obj` changes on restore and on re-spec.
//
// Rules:
//   - Names are unique per kind: a texture and a framebuffer may both be called 'scene' (2D and 3D
//     textures share one namespace). Calling a creator again with an existing name
//     re-specs that same handle in place (new size or format) and rebuilds every FBO that uses it.
//   - Textures are immutable-storage (texStorage), one level, never mipmapped.
//   - A full upload through handle.set(data) keeps a reference to `data` (no copy) and re-uploads
//     it on restore. Keep the array alive and current, or call set() again after a restore.
//   - handle.sub() partial uploads are not remembered: mirror them in your own CPU array.
//   - Creators leave ARRAY_BUFFER, RENDERBUFFER, FRAMEBUFFER and the vertex array bound to null.
//   - Texture units: create(), set() and sub() bind on SCRATCH_UNIT (31) and nothing else, then
//     make unit 0 the active unit. The texture bindings of units 0..30 are never touched by an
//     upload, so a pass may upload in the middle of a frame without losing its inputs. No sampler
//     may be assigned to unit 31. Only handle.bind(unit) binds on a unit a shader reads.
//   - Re-speccing a buffer deletes the old GL buffer, so every vertex array is rebuilt after it.

/** Texture unit used for every upload and texture creation. WebGL2 guarantees at least 32 combined units. */
export const SCRATCH_UNIT = 31;
const GL_TEXTURE0 = 0x84C0;

// [internalFormat, format, type, bytes per texel, 'f' float | 'i' integer | 'n' normalized]
const GL_RED = 0x1903, GL_RG = 0x8227, GL_RGB = 0x1907, GL_RGBA = 0x1908;
const GL_RED_INT = 0x8D94, GL_RG_INT = 0x8228, GL_RGBA_INT = 0x8D99;
const GL_UBYTE = 0x1401, GL_USHORT = 0x1403, GL_UINT = 0x1405, GL_FLOAT = 0x1406;
const FORMATS = {
  R8:       [0x8229, GL_RED,  GL_UBYTE, 1, 'n'],
  RG8:      [0x822B, GL_RG,   GL_UBYTE, 2, 'n'],
  RGB8:     [0x8051, GL_RGB,  GL_UBYTE, 3, 'n'],
  RGBA8:    [0x8058, GL_RGBA, GL_UBYTE, 4, 'n'],
  R16F:     [0x822D, GL_RED,  GL_FLOAT, 2, 'f'],
  RG16F:    [0x822F, GL_RG,   GL_FLOAT, 4, 'f'],
  RGBA16F:  [0x881A, GL_RGBA, GL_FLOAT, 8, 'f'],
  R32F:     [0x822E, GL_RED,  GL_FLOAT, 4, 'f'],
  RG32F:    [0x8230, GL_RG,   GL_FLOAT, 8, 'f'],
  RGBA32F:  [0x8814, GL_RGBA, GL_FLOAT, 16, 'f'],
  R8UI:     [0x8232, GL_RED_INT,  GL_UBYTE, 1, 'i'],
  RG8UI:    [0x8238, GL_RG_INT,   GL_UBYTE, 2, 'i'],
  RGBA8UI:  [0x8D7C, GL_RGBA_INT, GL_UBYTE, 4, 'i'],
  R16UI:    [0x8234, GL_RED_INT,  GL_USHORT, 2, 'i'],
  RGBA16UI: [0x8D76, GL_RGBA_INT, GL_USHORT, 8, 'i'],
  R32UI:    [0x8236, GL_RED_INT,  GL_UINT, 4, 'i'],
};
const RB_FORMATS = { DEPTH_COMPONENT16: 0x81A5, DEPTH_COMPONENT24: 0x81A6, DEPTH_COMPONENT32F: 0x8CAC, DEPTH24_STENCIL8: 0x88F0, RGBA8: 0x8058 };
const FBO_STATUS = {
  0x8CD6: 'INCOMPLETE_ATTACHMENT', 0x8CD7: 'INCOMPLETE_MISSING_ATTACHMENT', 0x8CD9: 'INCOMPLETE_DIMENSIONS',
  0x8CDD: 'UNSUPPORTED', 0x8D56: 'INCOMPLETE_MULTISAMPLE',
};

/** Name of a texture format given as a name ('RGBA16F') or a GL internal-format enum. */
export function formatName(format) {
  if (typeof format === 'string') {
    if (!FORMATS[format]) throw new Error(`resources: unknown texture format '${format}'`);
    return format;
  }
  for (const k in FORMATS) if (FORMATS[k][0] === format) return k;
  throw new Error('resources: unknown texture format 0x' + Number(format).toString(16));
}

function filterEnum(gl, f) {
  if (f === undefined || f === 'nearest' || f === gl.NEAREST) return gl.NEAREST;
  if (f === 'linear' || f === gl.LINEAR) return gl.LINEAR;
  throw new Error(`resources: unknown filter '${f}' (use 'nearest' or 'linear')`);
}
function usageEnum(gl, u) {
  if (u === undefined || u === 'static' || u === gl.STATIC_DRAW) return gl.STATIC_DRAW;
  if (u === 'dynamic' || u === gl.DYNAMIC_DRAW) return gl.DYNAMIC_DRAW;
  if (u === 'stream' || u === gl.STREAM_DRAW) return gl.STREAM_DRAW;
  throw new Error(`resources: unknown buffer usage '${u}'`);
}

class Handle {
  constructor(reg, name, kind) {
    /** @type {Registry} */ this.reg = reg;
    this.name = name;
    this.kind = kind;
    /** The live GL object. Null while the context is lost. */
    this.obj = null;
    this.w = 0; this.h = 0;
  }
}

/** 2D texture handle. `wrap`: 'clamp' | 'repeat' | 'repeatX' (REPEAT in s, CLAMP in t; the shadow atlas). */
class TexHandle extends Handle {
  constructor(reg, name) {
    super(reg, name, 'tex2d');
    this.format = 'RGBA8'; this.internalFormat = 0; this.glFormat = 0; this.glType = 0; this.texelBytes = 4;
    this.filter = 'nearest'; this.wrap = 'clamp';
    /** @type {ArrayBufferView|null} */ this.data = null;
  }
  create() {
    const gl = this.reg.ctx.gl;
    const f = FORMATS[this.format];
    this.internalFormat = f[0]; this.glFormat = f[1]; this.glType = f[2]; this.texelBytes = f[3];
    const filter = filterEnum(gl, this.filter);
    const t = gl.createTexture();
    gl.activeTexture(GL_TEXTURE0 + SCRATCH_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, this.internalFormat, this.w, this.h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    const ws = this.wrap === 'repeat' || this.wrap === 'repeatX' || this.wrap === gl.REPEAT ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    const wt = this.wrap === 'repeat' || this.wrap === gl.REPEAT ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, ws);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wt);
    if (this.data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.w, this.h, this.glFormat, this.glType, this.data);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(GL_TEXTURE0);
    this.obj = t;
  }
  /** Upload the whole texture. Keeps a reference to `data` for context restore. No allocation. */
  set(data) {
    const gl = this.reg.ctx.gl;
    this.data = data;
    gl.activeTexture(GL_TEXTURE0 + SCRATCH_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, this.obj);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.w, this.h, this.glFormat, this.glType, data);
    gl.activeTexture(GL_TEXTURE0);
  }
  /**
   * Upload a rectangle. `data` holds w x h texels starting at element `srcOffset`. Not remembered
   * for restore. Binds on SCRATCH_UNIT only and leaves unit 0 active. No allocation.
   */
  sub(x, y, w, h, data, srcOffset) {
    const gl = this.reg.ctx.gl;
    gl.activeTexture(GL_TEXTURE0 + SCRATCH_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, this.obj);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, this.glFormat, this.glType, data, srcOffset || 0);
    gl.activeTexture(GL_TEXTURE0);
  }
  /** Bind to a texture unit (unit index, not the enum). */
  bind(unit) {
    const gl = this.reg.ctx.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.obj);
  }
}

/** n x n x n RGBA8 LUT, LINEAR, CLAMP. */
class Tex3DHandle extends Handle {
  constructor(reg, name) {
    super(reg, name, 'tex3d');
    this.n = 0; this.d = 0;
    /** @type {Uint8Array|null} */ this.data = null;
    this.channels = 4;
  }
  create() {
    const gl = this.reg.ctx.gl;
    const n = this.n;
    const t = gl.createTexture();
    gl.activeTexture(GL_TEXTURE0 + SCRATCH_UNIT);
    gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texStorage3D(gl.TEXTURE_3D, 1, this.channels === 3 ? gl.RGB8 : gl.RGBA8, n, n, n);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    if (this.data) gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, n, n, n, this.channels === 3 ? gl.RGB : gl.RGBA, gl.UNSIGNED_BYTE, this.data);
    gl.bindTexture(gl.TEXTURE_3D, null);
    gl.activeTexture(GL_TEXTURE0);
    this.obj = t;
  }
  /** Replace the LUT contents (same n and channel count). Keeps a reference for restore. */
  set(data) {
    const gl = this.reg.ctx.gl;
    const n = this.n;
    if (data.length !== n * n * n * this.channels) throw new Error(`resources: LUT '${this.name}' expects ${n * n * n * this.channels} bytes`);
    this.data = data;
    gl.activeTexture(GL_TEXTURE0 + SCRATCH_UNIT);
    gl.bindTexture(gl.TEXTURE_3D, this.obj);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, n, n, n, this.channels === 3 ? gl.RGB : gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.activeTexture(GL_TEXTURE0);
  }
  bind(unit) {
    const gl = this.reg.ctx.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_3D, this.obj);
  }
}

class RbHandle extends Handle {
  constructor(reg, name) { super(reg, name, 'rb'); this.format = 'DEPTH_COMPONENT24'; this.internalFormat = 0; }
  create() {
    const gl = this.reg.ctx.gl;
    const rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, this.internalFormat, this.w, this.h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    this.obj = rb;
  }
}

class FboHandle extends Handle {
  constructor(reg, name) {
    super(reg, name, 'fbo');
    /** @type {TexHandle[]} */ this.color = [];
    /** @type {RbHandle|null} */ this.depth = null;
    /** @type {number[]} */ this.drawBuffers = [];
  }
  create() {
    const gl = this.reg.ctx.gl;
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    this.drawBuffers.length = 0;
    for (let i = 0; i < this.color.length; i++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, this.color[i].obj, 0);
      this.drawBuffers.push(gl.COLOR_ATTACHMENT0 + i);
    }
    if (this.depth) {
      const at = this.depth.format === 'DEPTH24_STENCIL8' ? gl.DEPTH_STENCIL_ATTACHMENT : gl.DEPTH_ATTACHMENT;
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, this.depth.obj);
    }
    gl.drawBuffers(this.drawBuffers);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.obj = fb;
    this.w = this.color.length ? this.color[0].w : this.depth ? this.depth.w : 0;
    this.h = this.color.length ? this.color[0].h : this.depth ? this.depth.h : 0;
    if (status !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) {
      const fmts = this.color.map((c) => `${c.name}:${c.format} ${c.w}x${c.h}`).join(', ');
      throw new Error(`resources: framebuffer '${this.name}' is ${FBO_STATUS[status] || '0x' + status.toString(16)} [${fmts}]`);
    }
  }
  /** Bind for drawing and set the viewport to the whole target. No allocation. */
  bind() {
    const gl = this.reg.ctx.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.obj);
    gl.viewport(0, 0, this.w, this.h);
  }
}

class BufHandle extends Handle {
  constructor(reg, name) {
    super(reg, name, 'buf');
    this.byteLength = 0; this.usage = 0;
    /** @type {ArrayBufferView|null} */ this.data = null;
  }
  create() {
    const gl = this.reg.ctx.gl;
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    if (this.data) gl.bufferData(gl.ARRAY_BUFFER, this.data, this.usage);
    else gl.bufferData(gl.ARRAY_BUFFER, this.byteLength, this.usage);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.obj = b;
  }
}

class VaoHandle extends Handle {
  constructor(reg, name) { super(reg, name, 'vao'); /** @type {(gl: WebGL2RenderingContext) => void} */ this.build = null; }
  create() {
    const gl = this.reg.ctx.gl;
    const v = gl.createVertexArray();
    gl.bindVertexArray(v);
    this.build(gl);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.obj = v;
  }
}

/** Handle kind -> name prefix in the registry map. */
const NS = { tex2d: 'tex:', tex3d: 'tex:', fbo: 'fbo:', rb: 'rb:', buf: 'buf:', vao: 'vao:' };
const KINDS = ['tex', 'fbo', 'rb', 'buf', 'vao'];

export class Registry {
  /** @param {import('./context.js').GLContext} ctx */
  constructor(ctx) {
    this.ctx = ctx;
    /** @type {Map<string, Handle>} */ this.byName = new Map();
    /** Creation order; restoreAll() walks it, so dependencies come first. @type {Handle[]} */
    this.order = [];
  }

  /** Existing handle of this name and kind, or a new one appended to the order. */
  _slot(name, kind, Ctor) {
    const key = NS[kind] + name;
    const old = this.byName.get(key);
    if (old) {
      if (old.kind !== kind) throw new Error(`resources: '${name}' already exists as ${old.kind}, asked for ${kind}`);
      this._release(old);
      return old;
    }
    const h = new Ctor(this, name);
    this.byName.set(key, h);
    this.order.push(h);
    return h;
  }

  _release(h) {
    const gl = this.ctx.gl;
    if (!h.obj) return;
    if (h.kind === 'tex2d' || h.kind === 'tex3d') gl.deleteTexture(h.obj);
    else if (h.kind === 'rb') gl.deleteRenderbuffer(h.obj);
    else if (h.kind === 'fbo') gl.deleteFramebuffer(h.obj);
    else if (h.kind === 'buf') gl.deleteBuffer(h.obj);
    else if (h.kind === 'vao') gl.deleteVertexArray(h.obj);
    h.obj = null;
  }

  /** After a buffer was re-specced: every vertex array may point at the deleted buffer, so rebuild them all. */
  _rebuildVaos() {
    for (let i = 0; i < this.order.length; i++) {
      const v = this.order[i];
      if (v.kind === 'vao') { this._release(v); v.create(); }
    }
  }

  /** After a texture or renderbuffer was re-specced: rebuild the FBOs that attach it. */
  _rebuildUsers(h) {
    for (let i = 0; i < this.order.length; i++) {
      const f = this.order[i];
      if (f.kind !== 'fbo') continue;
      const fb = /** @type {FboHandle} */ (f);
      if (fb.depth === h || fb.color.indexOf(/** @type {any} */ (h)) >= 0) { this._release(fb); fb.create(); }
    }
  }

  /**
   * @param {string} name
   * @param {{w:number, h:number, format:string|number, filter?:'nearest'|'linear'|number, wrap?:'clamp'|'repeat'|'repeatX'|number, data?:ArrayBufferView}} spec
   * @returns {TexHandle}
   */
  texture2D(name, spec) {
    // Validate before touching the registry, so a bad spec leaves no half-made handle behind.
    const gl = this.ctx.gl;
    const format = formatName(spec.format);
    if (!(spec.w >= 1) || !(spec.h >= 1)) throw new Error(`resources: texture '${name}' has size ${spec.w}x${spec.h}`);
    const linear = filterEnum(gl, spec.filter) === gl.LINEAR;
    if (linear && FORMATS[format][4] === 'i') throw new Error(`resources: texture '${name}' is an integer format and cannot be LINEAR`);
    // G9: nothing 32F is ever filtered (needs OES_texture_float_linear).
    if (linear && (format === 'RGBA32F' || format === 'RG32F' || format === 'R32F')) throw new Error(`resources: texture '${name}' is 32F and must be NEAREST (G9)`);
    const existed = this.byName.has('tex:' + name);
    const h = /** @type {TexHandle} */ (this._slot(name, 'tex2d', TexHandle));
    h.w = spec.w | 0; h.h = spec.h | 0;
    h.format = format;
    h.filter = spec.filter === undefined ? 'nearest' : /** @type {any} */ (spec.filter);
    h.wrap = spec.wrap === undefined ? 'clamp' : /** @type {any} */ (spec.wrap);
    h.data = spec.data || null;
    h.create();
    if (existed) this._rebuildUsers(h);
    return h;
  }

  /** Data texture: NEAREST, CLAMP, read with texelFetch (RGBA32F, RGBA8UI, ...). Fill with handle.set / handle.sub. */
  textureData(name, w, h, internalFormat) {
    return this.texture2D(name, { w, h, format: internalFormat, filter: 'nearest', wrap: 'clamp' });
  }

  /** n^3 LUT, LINEAR, CLAMP. `data` is n*n*n*4 bytes (RGBA) or n*n*n*3 bytes (RGB), x fastest, then y, then z. */
  texture3D(name, n, data) {
    const texels = n * n * n;
    if (data.length !== texels * 4 && data.length !== texels * 3) throw new Error(`resources: LUT '${name}' needs ${texels * 4} (RGBA) or ${texels * 3} (RGB) bytes, got ${data.length}`);
    const h = /** @type {Tex3DHandle} */ (this._slot(name, 'tex3d', Tex3DHandle));
    h.n = n; h.w = n; h.h = n; h.d = n;
    h.channels = data.length === texels * 3 ? 3 : 4;
    h.data = data;
    h.create();
    return h;
  }

  /** @param {string} name @param {number} w @param {number} h @param {string|number} format e.g. 'DEPTH_COMPONENT24' */
  renderbuffer(name, w, h, format) {
    if (typeof format === 'string' && !RB_FORMATS[format]) throw new Error(`resources: unknown renderbuffer format '${format}'`);
    const existed = this.byName.has('rb:' + name);
    const r = /** @type {RbHandle} */ (this._slot(name, 'rb', RbHandle));
    r.w = w | 0; r.h = h | 0;
    if (typeof format === 'string') {
      r.format = format; r.internalFormat = RB_FORMATS[format];
    } else {
      r.internalFormat = format; r.format = 'DEPTH_COMPONENT24';
      for (const k in RB_FORMATS) if (RB_FORMATS[k] === format) r.format = k;
    }
    r.create();
    if (existed) this._rebuildUsers(r);
    return r;
  }

  /**
   * Framebuffer with colour attachments 0..n-1 (all drawn to) and an optional depth renderbuffer.
   * Throws when incomplete. The same texture or renderbuffer may be attached to several FBOs
   * (G18: `scene` shares the G-buffer depth).
   * @param {string} name @param {{color: TexHandle[], depth?: RbHandle}} spec @returns {FboHandle}
   */
  fbo(name, spec) {
    if (spec.color.length > this.ctx.caps.maxDrawBuffers) throw new Error(`resources: framebuffer '${name}' has ${spec.color.length} colour attachments, limit ${this.ctx.caps.maxDrawBuffers}`);
    const existed = this.byName.has('fbo:' + name);
    const f = /** @type {FboHandle} */ (this._slot(name, 'fbo', FboHandle));
    f.color = spec.color.slice();
    f.depth = spec.depth || null;
    try { f.create(); }
    catch (e) { if (!existed) this.remove(name, 'fbo'); throw e; }   // incomplete: keep no handle that would break restoreAll
    return f;
  }

  /**
   * Buffer object. `size` is a byte length, or a typed array whose contents are uploaded and kept
   * for restore. `usage`: 'static' | 'dynamic' | 'stream'. Created through ARRAY_BUFFER; it can be
   * bound as a UNIFORM_BUFFER afterwards (not as an element array).
   * Calling it again with an existing name makes a new GL buffer (the old contents are gone) and
   * rebuilds every vertex array, so their pointers follow. Not for per-frame use.
   * @returns {BufHandle}
   */
  buffer(name, size, usage) {
    const usageGl = usageEnum(this.ctx.gl, usage);
    const existed = this.byName.has('buf:' + name);
    const b = /** @type {BufHandle} */ (this._slot(name, 'buf', BufHandle));
    if (typeof size === 'number') { b.byteLength = size; b.data = null; }
    else { b.byteLength = size.byteLength; b.data = size; }
    b.usage = usageGl;
    b.create();
    if (existed) this._rebuildVaos();
    return b;
  }

  /**
   * Vertex array. `build(gl)` runs with the new VAO bound and must set every pointer it needs,
   * reading buffer handles' `.obj` at call time (it runs again on restore).
   * @returns {VaoHandle}
   */
  vao(name, build) {
    const v = /** @type {VaoHandle} */ (this._slot(name, 'vao', VaoHandle));
    v.build = build;
    v.create();
    return v;
  }

  /**
   * Handle by name, or undefined. Without `kind` the search order is texture, framebuffer,
   * renderbuffer, buffer, vertex array. Not for hot paths (builds a key string).
   * @param {string} name @param {'tex'|'fbo'|'rb'|'buf'|'vao'} [kind]
   */
  get(name, kind) {
    if (kind) return this.byName.get(kind + ':' + name);
    for (let i = 0; i < KINDS.length; i++) {
      const h = this.byName.get(KINDS[i] + ':' + name);
      if (h) return h;
    }
    return undefined;
  }

  /** Delete one object and forget it. FBOs that attach it are not touched; delete those first. */
  remove(name, kind) {
    const h = this.get(name, kind);
    if (!h) return;
    this._release(h);
    this.byName.delete(NS[h.kind] + name);
    this.order.splice(this.order.indexOf(h), 1);
  }

  /**
   * Re-run every create(). Call from onContextRestored, before anything else. Order: textures,
   * renderbuffers and buffers first, then vertex arrays, then framebuffers (a re-specced FBO can
   * sit before its attachments in creation order).
   */
  restoreAll() {
    const order = this.order;
    for (let i = 0; i < order.length; i++) order[i].obj = null;
    for (let i = 0; i < order.length; i++) if (order[i].kind !== 'vao' && order[i].kind !== 'fbo') order[i].create();
    for (let i = 0; i < order.length; i++) if (order[i].kind === 'vao') order[i].create();
    for (let i = 0; i < order.length; i++) if (order[i].kind === 'fbo') order[i].create();
  }

  /** Texture and renderbuffer memory in bytes (estimate, for the profiler). */
  bytes() {
    let n = 0;
    for (let i = 0; i < this.order.length; i++) {
      const h = /** @type {any} */ (this.order[i]);
      if (h.kind === 'tex2d') n += h.w * h.h * h.texelBytes;
      else if (h.kind === 'tex3d') n += h.n * h.n * h.n * h.channels;
      else if (h.kind === 'rb') n += h.w * h.h * 4;
      else if (h.kind === 'buf') n += h.byteLength;
    }
    return n;
  }
}

/** @param {import('./context.js').GLContext} ctx @returns {Registry} */
export function createRegistry(ctx) { return new Registry(ctx); }
