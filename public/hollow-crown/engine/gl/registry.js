// Tracks GPU objects per context so destroyAll() can free them, and a generation number that
// goes up on each context restore so caches know their handles are dead.
const regs = new WeakMap();

function reg(gl) {
  let r = regs.get(gl);
  if (!r) { r = { gen: 0, items: new Set(), caches: [] }; regs.set(gl, r); }
  return r;
}

// kind: 'buffer' | 'texture' | 'framebuffer' | 'renderbuffer' | 'vao' | 'program' | 'shader' | 'query'
export function track(gl, kind, handle) {
  reg(gl).items.add({ kind, handle, gen: reg(gl).gen });
  return handle;
}

export function generation(gl) { return reg(gl).gen; }

// A per-context cache (Map) that is emptied when the context is lost or destroyed.
export function cacheFor(gl, name) {
  const r = reg(gl);
  let c = r.caches.find((x) => x.name === name);
  if (!c) { c = { name, map: new Map() }; r.caches.push(c); }
  return c.map;
}

// Called on context loss: handles are gone, forget them.
export function resetContext(gl) {
  const r = reg(gl);
  r.gen++;
  r.items.clear();
  for (const c of r.caches) c.map.clear();
}

export function destroyAll(gl) {
  const r = reg(gl);
  if (!gl.isContextLost()) {
    for (const it of r.items) {
      const h = it.handle;
      switch (it.kind) {
        case 'buffer': gl.deleteBuffer(h); break;
        case 'texture': gl.deleteTexture(h); break;
        case 'framebuffer': gl.deleteFramebuffer(h); break;
        case 'renderbuffer': gl.deleteRenderbuffer(h); break;
        case 'vao': gl.deleteVertexArray(h); break;
        case 'program': gl.deleteProgram(h); break;
        case 'shader': gl.deleteShader(h); break;
        case 'query': gl.deleteQuery(h); break;
      }
    }
  }
  r.items.clear();
  for (const c of r.caches) c.map.clear();
}
