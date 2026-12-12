// Hollow Crown model viewer and editor (ARCHITECTURE 4.2, package E4).
// Builds a recipe with engine/mesh, draws it as low-res pixels (banded light, palette snap, dark
// outline) next to its locked reference crop for each view, plus the game camera, and measures the
// critic metrics of ARCHITECTURE 4.5. Edit the JSON on the right to rebuild live.
// URL: model.html?recipe=/_proof/watch.js (references come from /_refs/ under games/hollow-crown/tools/serve.mjs).
// The preview pipeline here is a small stand-in for the full renderer (engine/render, E2): same vertex
// format, same toon bands per material, palette snap in OKLab and a 1 px outline. Test API: window.__model.
import { createGL, program } from '../engine/gl/index.js';
import { buildRecipe, validateRecipe, bounds as meshBounds } from '../engine/mesh/index.js';
import { MOOD_TABLE, sunDirection, MATERIALS, SHINY } from '../engine/light/index.js';
import { hex, toOklab, m4 } from '../engine/core/index.js';
import { packVertices, VERTEX_BYTES } from '../engine/render/meshes.js';

export const VIEWS = ['front', 'threeQuarter', 'side', 'back'];
export const DEFAULT_YAW = { front: 0, threeQuarter: -40, side: 90, back: 180 };
export const INK = '#0b0e24';
const GAME_PITCH = 50, GAME_PX_PER_TILE = 14;
// ARCHITECTURE 0.2 screen heights in low-res px at default zoom; 4.5 pass marks.
export const SCREEN_HEIGHT = { hero: [20, 24], creep: [12, 15], monster: [18, 26], structure: [55, 70] };
export const IOU_PASS = { structure: 0.85, boss: 0.85 }, IOU_DEFAULT = 0.8, FIT_PASS = 0.9, FIT_DIST = 0.06, SIGNATURE_PASS = 0.08;

// ---------- pure image helpers (also used by compare.mjs through the page) ----------
const labOf = (r, g, b) => toOklab([r / 255, g / 255, b / 255]);

// Object mask of an image on a flat background: flood the background from the border with a color
// tolerance (so dark fills inside a dark outline stay object), then keep the largest 4-connected
// object part (drops loose ground tiles and sparks). -> Uint8Array w*h of 0/1.
export function objectMask(rgba, w, h, { tol = 18, bg = null } = {}) {
  let br = 0, bgc = 0, bb = 0, n = 0;
  if (bg) [br, bgc, bb] = bg;
  else {
    const edge = [];
    for (let x = 0; x < w; x++) edge.push(x, x + (h - 1) * w);
    for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1);
    const rs = [], gs = [], bs = [];
    for (const i of edge) { rs.push(rgba[i * 4]); gs.push(rgba[i * 4 + 1]); bs.push(rgba[i * 4 + 2]); n++; }
    const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
    br = med(rs); bgc = med(gs); bb = med(bs);
  }
  const t2 = tol * tol, near = (i) => { const dr = rgba[i * 4] - br, dg = rgba[i * 4 + 1] - bgc, db = rgba[i * 4 + 2] - bb; return dr * dr + dg * dg + db * db <= t2; };
  const back = new Uint8Array(w * h), q = new Int32Array(w * h);
  let qh = 0, qt = 0;
  const seed = (i) => { if (!back[i] && near(i)) { back[i] = 1; q[qt++] = i; } };
  for (let x = 0; x < w; x++) { seed(x); seed(x + (h - 1) * w); }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  while (qh < qt) {
    const i = q[qh++], x = i % w, y = (i / w) | 0;
    if (x > 0) seed(i - 1); if (x < w - 1) seed(i + 1); if (y > 0) seed(i - w); if (y < h - 1) seed(i + w);
  }
  const lab = new Int32Array(w * h);
  let best = 0, bestSize = 0, cur = 0;
  for (let s = 0; s < w * h; s++) {
    if (back[s] || lab[s]) continue;
    cur++; qh = 0; qt = 0; q[qt++] = s; lab[s] = cur;
    while (qh < qt) {
      const i = q[qh++], x = i % w, y = (i / w) | 0;
      const push = (j) => { if (!back[j] && !lab[j]) { lab[j] = cur; q[qt++] = j; } };
      if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (y > 0) push(i - w); if (y < h - 1) push(i + w);
    }
    if (qt > bestSize) { bestSize = qt; best = cur; }
  }
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = lab[i] === best && best ? 1 : 0;
  return m;
}

function bboxOf(mask, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// Silhouette IoU: both masks scaled (nearest) to the same bounding-box height H, aligned on the box
// top and the box centre line. -> { iou, H, a, b, W } (a, b: the scaled masks on a shared W x H grid).
export function silhouetteIoU(ma, wa, ha, mb, wb, hb, H = 160) {
  const A = bboxOf(ma, wa, ha), Bb = bboxOf(mb, wb, hb);
  if (!A || !Bb) return { iou: 0 };
  const sa = H / A.h, sb = H / Bb.h, Wa = Math.round(A.w * sa), Wb = Math.round(Bb.w * sb), W = Math.max(Wa, Wb) + 2;
  const grid = (m, w, box, s, Ww) => {
    const g = new Uint8Array(W * H), off = ((W - Ww) / 2) | 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < Ww; x++) {
      const sx = box.x0 + Math.min(box.w - 1, Math.floor((x + 0.5) / s)), sy = box.y0 + Math.min(box.h - 1, Math.floor((y + 0.5) / s));
      g[y * W + x + off] = m[sy * w + sx];
    }
    return g;
  };
  const a = grid(ma, wa, A, sa, Wa), b = grid(mb, wb, Bb, sb, Wb);
  let inter = 0, uni = 0;
  for (let i = 0; i < W * H; i++) { if (a[i] && b[i]) inter++; if (a[i] || b[i]) uni++; }
  return { iou: uni ? inter / uni : 0, a, b, W, H };
}

// Share of pixels (where mask = 1) within OKLab `dist` of a palette color.
export function paletteFit(rgba, mask, palette, dist = FIT_DIST) {
  const labs = palette.map((c) => toOklab(hex(c)));
  let n = 0, ok = 0;
  const memo = new Map();
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    n++;
    const k = (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2];
    let v = memo.get(k);
    if (v === undefined) {
      const L = labOf(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
      v = labs.some((p) => Math.hypot(p[0] - L[0], p[1] - L[1], p[2] - L[2]) <= dist) ? 1 : 0;
      memo.set(k, v);
    }
    ok += v;
  }
  return n ? ok / n : 0;
}

// Largest color cluster: pixels grouped by their nearest palette color; returns the mean OKLab of the
// biggest group and its share.
export function signatureColor(rgba, mask, palette) {
  const labs = palette.map((c) => toOklab(hex(c))), sum = labs.map(() => [0, 0, 0, 0]);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const L = labOf(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
    let best = 0, bd = Infinity;
    for (let k = 0; k < labs.length; k++) { const d = (labs[k][0] - L[0]) ** 2 + (labs[k][1] - L[1]) ** 2 + (labs[k][2] - L[2]) ** 2; if (d < bd) { bd = d; best = k; } }
    sum[best][0] += L[0]; sum[best][1] += L[1]; sum[best][2] += L[2]; sum[best][3]++;
  }
  let k = 0; for (let i = 1; i < sum.length; i++) if (sum[i][3] > sum[k][3]) k = i;
  const s = sum[k], total = sum.reduce((a, b) => a + b[3], 0) || 1;
  return { lab: s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : [0, 0, 0], key: palette[k], share: s[3] / total };
}

// Outline metric: border pixels of the object (a 4-neighbour is background) that are darker (OKLab L)
// than the pixel one step inside and not lighter than the ground.
export function outlineShare(rgba, mask, w, h, bg) {
  const Lbg = labOf(bg[0], bg[1], bg[2])[0];
  let n = 0, ok = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (!mask[i]) continue;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const out = dirs.find(([dx, dy]) => !mask[i + dx + dy * w]);
    if (!out) continue;
    n++;
    const j = i - out[0] - out[1] * w;
    const L = labOf(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2])[0];
    const Lin = mask[j] ? labOf(rgba[j * 4], rgba[j * 4 + 1], rgba[j * 4 + 2])[0] : 1;
    if ((L < Lin || Math.abs(L - Lin) < 1e-6 && L < 0.25) && L <= Lbg + 1e-6) ok++;
  }
  return n ? ok / n : 0;
}

// ---------- shaders ----------
const VS = `
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aNrm;
layout(location=2) in vec4 aCol;
layout(location=3) in uvec4 aAttr;
uniform mat4 uModel, uViewProj;
out vec3 vN; out vec3 vW; out vec4 vCol; flat out uint vMat;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(uModel) * aNrm.xyz);
  vCol = aCol; vMat = aAttr.x;
  gl_Position = uViewProj * w;
}`;
const FS = `
in vec3 vN; in vec3 vW; in vec4 vCol; flat in uint vMat;
uniform vec3 uL, uKey, uSky, uTint;
uniform float uKeyI, uPart, uHL, uLightsOn;
uniform vec4 uLights[4]; uniform vec4 uLightCol[4];
uniform uint uShiny;
layout(location=0) out vec4 oColor;
layout(location=1) out vec4 oInfo;
void main() {
  vec3 base = vCol.rgb;
  vec3 c;
  if (vCol.a < 0.99) {
    c = base;                                   // emissive: shown at full color
  } else {
    vec3 n = normalize(vN);
    // same light value as engine/light/lightpass.js: key n.l plus a little sky from above
    float u = clamp(max(dot(n, uL), 0.0) * 0.78 * mix(0.55, 1.0, uKeyI) + (n.y * 0.5 + 0.5) * 0.22, 0.0, 1.0);
    float pool = 0.0; vec3 poolCol = vec3(0.0);
    if (uLightsOn > 0.5) for (int i = 0; i < 4; i++) {
      if (uLights[i].w <= 0.0) continue;
      float f = 1.0 - length(vW - uLights[i].xyz) / uLights[i].w;
      if (f <= 0.0) continue;
      float steps = uLightCol[i].w;
      f = ceil(f * steps) / steps;              // stepped rings, not a smooth falloff
      pool = max(pool, f * 0.35); poolCol += uLightCol[i].rgb * f * 0.12;
    }
    u = clamp(u + pool, 0.0, 1.0);
    bool shiny = ((uShiny >> vMat) & 1u) == 1u;
    vec3 shadow = mix(base * 0.6, base * uTint * 1.6, 0.25);
    vec3 lit = mix(base * 1.2, uKey, 0.08);
    if (u < 0.34) c = shadow;
    else if (u < 0.62) c = base * mix(vec3(1.0), uSky * 1.1, 0.06);
    else if (shiny && u > 0.9) c = mix(base, vec3(1.0), 0.45);
    else c = lit;
    c += poolCol;
  }
  c = mix(c, vec3(1.0, 0.85, 0.2), uHL * 0.5);
  oColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  float d = gl_FragCoord.z * 65535.0;
  oInfo = vec4(uPart / 255.0, floor(d / 256.0) / 255.0, mod(floor(d), 256.0) / 255.0, 1.0);
}`;

// ---------- the preview renderer ----------
export function createPreview(canvas) {
  const ctx = createGL(canvas, { onRestored: () => { uploaded = null; fb = null; } });
  const gl = ctx.gl;
  let prog = program(gl, VS, FS, { name: 'model-preview' });
  let uploaded = null, fb = null;
  const shinyMask = SHINY.reduce((m, name) => m | (1 << MATERIALS[name]), 0);

  function upload(built) {
    if (uploaded && uploaded.built === built) return uploaded;
    if (uploaded) { gl.deleteBuffer(uploaded.vbo); gl.deleteBuffer(uploaded.ibo); gl.deleteVertexArray(uploaded.vao); }
    const m = built.mesh, vao = gl.createVertexArray(), vbo = gl.createBuffer(), ibo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, packVertices(m), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VERTEX_BYTES, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, VERTEX_BYTES, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, VERTEX_BYTES, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, VERTEX_BYTES, 20);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    uploaded = { built, vao, vbo, ibo, type: m.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, bytes: m.indices.BYTES_PER_ELEMENT };
    return uploaded;
  }

  function target(w, h) {
    if (fb && fb.w === w && fb.h === h) return fb;
    if (fb) { gl.deleteFramebuffer(fb.fb); fb.tex.forEach((t) => gl.deleteTexture(t)); gl.deleteRenderbuffer(fb.depth); }
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    const tex = [0, 1].map((i) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      return t;
    });
    const depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    fb = { fb: f, tex, depth, w, h, color: new Uint8Array(w * h * 4), info: new Uint8Array(w * h * 4) };
    return fb;
  }

  // Camera for a view: yaw turns the model about +Y, pitch looks down. -> view matrix (no projection).
  function viewMatrix(yawDeg, pitchDeg, scale) {
    const r = Math.PI / 180, m = m4.fromEuler(m4.create(), pitchDeg * r, 0, 0);
    const y = m4.fromEuler(m4.create(), 0, yawDeg * r, 0);
    const s = m4.create(); s[0] = s[5] = s[10] = scale;
    return m4.mul(m4.create(), m, m4.mul(m4.create(), y, s));
  }

  // Draw a view. o: { yaw, pitch, scale (model -> world), pxPerUnit or height (low-res px of the box),
  // hidden: Set, highlight, mood, lights, margin }. -> { w, h, color, info, view, proj } (rows bottom-up as GL reads them).
  function render(built, o) {
    const up = upload(built), view = viewMatrix(o.yaw, o.pitch, o.scale || 1);
    // project the bounds of the mesh to fit the camera
    const P = built.mesh.positions, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], v = [0, 0, 0];
    for (let i = 0; i < P.length; i += 3) {
      v[0] = P[i]; v[1] = P[i + 1]; v[2] = P[i + 2];
      m4.mulPoint(v, view, v);
      for (let a = 0; a < 3; a++) { if (v[a] < lo[a]) lo[a] = v[a]; if (v[a] > hi[a]) hi[a] = v[a]; }
    }
    if (!P.length) { lo.fill(-1); hi.fill(1); }
    const margin = o.margin ?? 2;
    const ppu = o.pxPerUnit || (o.height - 2 * margin) / Math.max(1e-6, hi[1] - lo[1]);
    const w = Math.max(4, Math.ceil((hi[0] - lo[0]) * ppu) + 2 * margin), h = Math.max(4, Math.ceil((hi[1] - lo[1]) * ppu) + 2 * margin);
    const cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2;
    const proj = m4.ortho(m4.create(), cx - w / 2 / ppu, cx + w / 2 / ppu, cy - h / 2 / ppu, cy + h / 2 / ppu, -hi[2] - 10, -lo[2] + 10);
    const vp = m4.mul(m4.create(), proj, view);
    const t = target(w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.viewport(0, 0, w, h);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.useProgram(prog.prog);
    const U = prog.u, mood = o.mood;
    const ident = m4.create();
    gl.uniformMatrix4fv(U.uModel, false, ident);
    gl.uniformMatrix4fv(U.uViewProj, false, vp);
    // light direction in model space: studio light is fixed to the camera (upper left, front)
    let L = mood.dir;
    if (mood.camera) {
      const inv = m4.invert(m4.create(), view), d = mood.dir;
      L = [inv[0] * d[0] + inv[4] * d[1] + inv[8] * d[2], inv[1] * d[0] + inv[5] * d[1] + inv[9] * d[2], inv[2] * d[0] + inv[6] * d[1] + inv[10] * d[2]];
      const l = Math.hypot(L[0], L[1], L[2]); L = [L[0] / l, L[1] / l, L[2] / l];
    }
    gl.uniform3fv(U.uL, L); gl.uniform3fv(U.uKey, mood.key); gl.uniform3fv(U.uSky, mood.sky); gl.uniform3fv(U.uTint, mood.tint);
    gl.uniform1f(U.uKeyI, mood.intensity);
    gl.uniform1ui(U.uShiny, shinyMask);
    const lights = new Float32Array(16), lcol = new Float32Array(16);
    (built.lights || []).slice(0, 4).forEach((l, i) => {
      const c = hex(l.color || '#ffd27a');
      lights.set([l.at[0], l.at[1], l.at[2], (l.radius || 2) * (o.lightScale || 0.35)], i * 4); lcol.set([c[0], c[1], c[2], l.steps || 3], i * 4);
    });
    gl.uniform4fv(U['uLights[0]'] || U.uLights, lights); gl.uniform4fv(U['uLightCol[0]'] || U.uLightCol, lcol);
    gl.uniform1f(U.uLightsOn, o.lights ? 1 : 0);
    gl.bindVertexArray(up.vao);
    built.parts.forEach((p, i) => {
      if (o.hidden && o.hidden.has(p.name)) return;
      gl.uniform1f(U.uPart, i + 1);
      gl.uniform1f(U.uHL, o.highlight === p.name ? 1 : 0);
      gl.drawElements(gl.TRIANGLES, p.count, up.type, p.first * up.bytes);
    });
    gl.bindVertexArray(null);
    gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, t.color);
    gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, t.info);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { w, h, color: t.color.slice(), info: t.info.slice(), view, vp, ppu };
  }
  return { gl, caps: ctx.caps, render };
}

// Palette snap in OKLab with a cache per color.
function snapper(palette) {
  const cols = palette.map((c) => hex(c).map((v) => Math.round(v * 255))), labs = palette.map((c) => toOklab(hex(c))), memo = new Map();
  return (r, g, b) => {
    const k = (r << 16) | (g << 8) | b;
    let i = memo.get(k);
    if (i === undefined) {
      const L = labOf(r, g, b); let bd = Infinity; i = 0;
      for (let j = 0; j < labs.length; j++) { const d = (labs[j][0] - L[0]) ** 2 + (labs[j][1] - L[1]) ** 2 + (labs[j][2] - L[2]) ** 2; if (d < bd) { bd = d; i = j; } }
      memo.set(k, i);
    }
    return cols[i];
  };
}

// Home colors of each part, like the game's material ramps (E2 render/palette.js): the part's own
// colors plus palette colors of a near hue (within 50 deg in OKLab) or near grey. A shaded pixel snaps
// inside this set, so a dark green shadow stays green instead of jumping to a dark brown.
// -> array indexed by part id (1-based, as the info buffer stores it): palette subset or null.
const HOMES = new WeakMap();
export function partHomes(recipe, built) {
  const hit = HOMES.get(built);
  if (hit && hit.recipe === recipe) return hit.homes;
  const homes = partHomesOf(recipe, built);
  HOMES.set(built, { recipe, homes });
  return homes;
}
function partHomesOf(recipe, built) {
  const pal = recipe.palette || [], lab = (c) => toOklab(hex(c)), hue = (l) => Math.atan2(l[2], l[1]), chroma = (l) => Math.hypot(l[1], l[2]);
  const byName = new Map();
  for (const p of recipe.parts || []) {
    byName.set(p.name, p);
    if (p.mirror) byName.set(String(p.mirror).split(':')[0] || p.name + 'Mirror', p);
  }
  return [null, ...built.parts.map((bp) => {
    const p = byName.get(bp.name);
    if (!p || p.op === 'ref' || p.op === 'voxels') return null;
    const own = [p.color, ...((p.paint && p.paint.colors) || []), ...(p.bands || []).map((b) => b.color)].filter((c) => typeof c === 'string').map((c) => c.toLowerCase());
    const ownLab = own.map(lab).filter((l) => chroma(l) > 0.03);
    if (!ownLab.length) return null;
    return pal.filter((c) => {
      const l = lab(c);
      if (own.includes(c.toLowerCase()) || chroma(l) < 0.015) return true;
      return ownLab.some((o) => { let d = Math.abs(hue(l) - hue(o)); if (d > Math.PI) d = 2 * Math.PI - d; return d < (50 * Math.PI) / 180; });
    });
  })];
}

// GL output (bottom-up) -> final top-down RGBA on the background: outline, inner lines, palette snap.
// homes: optional partHomes() result; each covered pixel snaps inside its part's home colors.
// -> { rgba (final), raw (banded, no snap, no outline), cover, outline, part (part id + 1 per pixel) }
export function composite(r, { bg, palette, snap = true, outlines = true, homes = null }) {
  const { w, h, color, info } = r, n = w * h;
  const raw = new Uint8ClampedArray(n * 4), out = new Uint8ClampedArray(n * 4), cover = new Uint8Array(n), part = new Uint8Array(n), depth = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((h - 1 - y) * w + x) * 4, d = (y * w + x) * 4, i = y * w + x;
    part[i] = info[s]; cover[i] = info[s] ? 1 : 0; depth[i] = info[s + 1] * 256 + info[s + 2];
    if (cover[i]) { raw[d] = color[s]; raw[d + 1] = color[s + 1]; raw[d + 2] = color[s + 2]; raw[d + 3] = 255; }
    else { raw[d] = bg[0]; raw[d + 1] = bg[1]; raw[d + 2] = bg[2]; raw[d + 3] = 255; }
  }
  const snapTo = snapper([...palette, INK]);
  const homeSnap = homes ? homes.map((h) => (h && h.length ? snapper([...h, INK]) : null)) : [];
  const darkest = palette.map((c) => [c, toOklab(hex(c))[0]]).sort((a, b) => a[1] - b[1])[0][0];
  const line = hex(darkest).map((v, k) => Math.round((v * 0.5 + hex(INK)[k] * 0.5) * 255));
  const lineC = snap ? snapTo(line[0], line[1], line[2]) : line;
  const outline = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, d = i * 4;
    out[d + 3] = 255;
    if (cover[i]) {
      let c = [raw[d], raw[d + 1], raw[d + 2]];
      if (outlines) { // inner line on the far side where a nearer part starts
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = yy * w + xx;
          if (cover[j] && part[j] !== part[i] && depth[j] < depth[i] - 260) { c = [c[0] * 0.45 + 6, c[1] * 0.45 + 7, c[2] * 0.45 + 18]; break; }
        }
      }
      if (snap) c = (homeSnap[part[i]] || snapTo)(c[0] | 0, c[1] | 0, c[2] | 0);
      out[d] = c[0]; out[d + 1] = c[1]; out[d + 2] = c[2];
      continue;
    }
    let edge = false;
    if (outlines) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h && cover[yy * w + xx]) { edge = true; break; }
    }
    if (edge) { outline[i] = 1; out[d] = lineC[0]; out[d + 1] = lineC[1]; out[d + 2] = lineC[2]; }
    else { out[d] = bg[0]; out[d + 1] = bg[1]; out[d + 2] = bg[2]; }
  }
  return { w, h, rgba: out, raw, cover, outline, part };
}

export function moodState(name) {
  if (name === 'studio' || !name) return { name: 'studio', camera: true, dir: norm([-0.55, 0.65, 0.55]), key: [1, 0.97, 0.9], sky: [0.85, 0.88, 1], tint: hex('#34406e'), intensity: 1 };
  const m = MOOD_TABLE.find((x) => x.name === name);
  return { name, camera: false, dir: sunDirection(m.az, m.el), key: hex(m.key), sky: hex(m.sky), tint: hex(m.shadowTint), intensity: m.intensity };
}
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
const bgOf = (recipe) => hex((recipe.ref && recipe.ref.bg) || '#2e3142').map((v) => Math.round(v * 255));

// Rest positions of rig joints in model space (bone axes overlay). Root y is a fraction of the height
// when the table says so (design/anim README).
export function jointRest(rig, height) {
  const joints = (rig && (rig.rig ? rig.rig.joints : rig.joints)) || [], pos = {};
  for (const j of joints) {
    const o = j.offset || [0, 0, 0], p = j.parent ? pos[j.parent] || [0, 0, 0] : [0, 0, 0];
    const k = !j.parent && height ? height : 1;
    pos[j.name] = [p[0] + o[0], p[1] + o[1] * k, p[2] + o[2]];
  }
  return { pos, joints };
}

// ---------- page ----------
const state = {
  recipe: null, built: null, rig: null, refImg: null, refStatus: 'none', errors: [],
  opts: { palette: true, outlines: true, lights: true, bones: false, mood: 'studio' },
  hidden: new Set(), highlight: null, last: null, lastBuildMs: 0, lastRenderMs: 0,
};
let preview = null;

async function loadRig(recipe) {
  if (!recipe.rig) return null;
  const [set, unit] = recipe.rig.split('#');
  for (const url of [`../game/content/anim/${set}.json`, `/_anim/${set}.json`]) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      const j = await r.json();
      if (j.units && j.units[unit]) return j.units[unit];
    } catch { /* try the next place */ }
  }
  return null;
}
function loadRef(recipe) {
  return new Promise((ok) => {
    if (!recipe.ref || !recipe.ref.file) { state.refStatus = 'no reference in recipe'; ok(null); return; }
    const img = new Image();
    img.onload = () => { state.refStatus = 'ok'; ok(img); };
    img.onerror = () => { state.refStatus = 'reference not served (run games/hollow-crown/tools/serve.mjs)'; ok(null); };
    img.src = '/_refs/locked/' + recipe.ref.file;
  });
}
// Crop a view from the sheet. ignore: [[x, y, w, h], ...] in sheet pixels painted with the background
// first (cast shadows and loose ground tiles that touch the object).
function refCrop(img, rect, ignore, bg) {
  const [x, y, w, h] = rect, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, x, y, w, h, 0, 0, w, h);
  if (ignore) { g.fillStyle = `rgb(${bg[0]},${bg[1]},${bg[2]})`; for (const r of ignore) g.fillRect(r[0] - x, r[1] - y, r[2], r[3]); }
  return { w, h, rgba: g.getImageData(0, 0, w, h).data };
}

function viewList(recipe) {
  const refViews = (recipe.ref && recipe.ref.views) || {};
  return VIEWS.map((name) => ({ name, rect: refViews[name] || null }));
}
const yawOf = (recipe, view) => ((recipe.ref && recipe.ref.yaw && recipe.ref.yaw[view]) ?? DEFAULT_YAW[view]);
const pitchOf = (recipe) => (recipe.ref && recipe.ref.pitch) ?? 10;

// Render one reference view and measure it against the crop.
function measureView(recipe, built, view, rect) {
  const bg = bgOf(recipe), pal = recipe.palette || [], px = (recipe.ref && recipe.ref.px) || 3;
  const height = rect ? Math.round(rect[3] / px) : 120;
  const base = { yaw: yawOf(recipe, view), pitch: pitchOf(recipe), height, mood: moodState(state.opts.mood), lights: state.opts.lights, hidden: state.hidden, highlight: state.highlight };
  const r = preview.render(built, base);
  const img = composite(r, { bg, palette: pal, snap: state.opts.palette, outlines: state.opts.outlines, homes: partHomes(recipe, built) });
  const out = { view, rect, img, r, metrics: null, ref: null };
  if (rect && state.refImg) {
    const ref = refCrop(state.refImg, rect, recipe.ref.ignore, bgOf(recipe));
    const refMask = objectMask(ref.rgba, ref.w, ref.h, { tol: recipe.ref.tol || 18 });
    const ourMask = objectMask(img.rgba, img.w, img.h, { bg });
    const io = silhouetteIoU(ourMask, img.w, img.h, refMask, ref.w, ref.h);
    // palette fit on the raw banded render (before the snap): does the recipe palette hold its shades?
    const inner = img.cover;
    const fit = paletteFit(img.raw, inner, pal);
    const sigM = signatureColor(img.rgba, inner, pal), sigR = signatureColor(ref.rgba, refMask, pal);
    const sig = Math.hypot(sigM.lab[0] - sigR.lab[0], sigM.lab[1] - sigR.lab[1], sigM.lab[2] - sigR.lab[2]);
    const outl = outlineShare(img.rgba, ourMask, img.w, img.h, bg);
    out.ref = { ...ref, mask: refMask };
    out.metrics = { iou: +io.iou.toFixed(4), paletteFit: +fit.toFixed(4), signature: +sig.toFixed(4), signatureKey: sigM.key, refSignatureKey: sigR.key, outline: +outl.toFixed(4), bands: partBands(recipe, built, img) };
    out.iouGrid = io;
  }
  return out;
}

function gameView(recipe, built) {
  const r = preview.render(built, { yaw: 0, pitch: GAME_PITCH, scale: built.displayScale, pxPerUnit: GAME_PX_PER_TILE, margin: 2, mood: moodState(state.opts.mood === 'studio' ? 'dusk' : state.opts.mood), lights: state.opts.lights, hidden: state.hidden, highlight: state.highlight, lightScale: 1 });
  const img = composite(r, { bg: hex('#241c34').map((v) => Math.round(v * 255)), palette: recipe.palette || [], snap: state.opts.palette, outlines: state.opts.outlines, homes: partHomes(recipe, built) });
  let top = img.h, bottom = -1;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.cover[y * img.w + x]) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
  return { img, r, screenHeight: bottom >= top ? bottom - top + 1 : 0 };
}

function toCanvas(c, img, zoom) {
  c.width = img.w; c.height = img.h;
  c.style.width = img.w * zoom + 'px'; c.style.height = img.h * zoom + 'px';
  c.getContext('2d').putImageData(new ImageData(img.rgba instanceof Uint8ClampedArray ? img.rgba : new Uint8ClampedArray(img.rgba), img.w, img.h), 0, 0);
}
function diffImage(io) {
  const { a, b, W, H } = io, rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const c = a[i] && b[i] ? [95, 216, 95] : a[i] ? [255, 75, 75] : b[i] ? [74, 138, 255] : [20, 16, 24];
    rgba.set([c[0], c[1], c[2], 255], i * 4);
  }
  return { w: W, h: H, rgba };
}

function verdict(recipe, m) {
  const iouPass = IOU_PASS[recipe.kind] ?? IOU_DEFAULT;
  return { iou: m.iou >= iouPass, paletteFit: m.paletteFit >= FIT_PASS, signature: m.signature < SIGNATURE_PASS, iouPass };
}

// Bands metric (ARCHITECTURE 4.5): distinct shades (3% share or more) on each plain lit part, that is a
// part with one color, no paint, no bands and no glow, at least 40 pixels, edge pixels left out.
// -> { partName: shades }
export function partBands(recipe, built, img) {
  const out = {}, { w, h, rgba, part } = img;
  const plain = new Set((recipe.parts || []).filter((p) => !p.paint && !p.bands && !p.emissive && p.op !== 'ref' && p.op !== 'voxels').map((p) => p.name));
  for (const p of recipe.parts || []) if (p.mirror && plain.has(p.name)) plain.add(String(p.mirror).split(':')[0]);
  built.parts.forEach((bp, k) => {
    if (!plain.has(bp.name)) return;
    const id = k + 1, count = new Map();
    let n = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (part[i] !== id || part[i - 1] !== id || part[i + 1] !== id || part[i - w] !== id || part[i + w] !== id) continue;
      const key = (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2];
      count.set(key, (count.get(key) || 0) + 1); n++;
    }
    if (n < 40) return;
    out[bp.name] = [...count.values()].filter((c) => c / n >= 0.03).length;
  });
  return out;
}

// Rebuild and redraw everything. -> { buildMs, renderMs }
function rebuild({ measure = true } = {}) {
  const t0 = performance.now();
  const recipe = state.recipe;
  state.errors = validateRecipe(recipe, { rig: state.rig || undefined, recipes: state.library });
  let built;
  try { built = buildRecipe(recipe, { seed: 0, rig: state.rig || undefined, recipes: state.library }); }
  catch (e) { state.errors.push('build failed: ' + e.message); showErrors(); return null; }
  state.built = built;
  const t1 = performance.now();
  const results = viewList(recipe).map((v) => measureView(recipe, built, v.name, v.rect));
  const game = gameView(recipe, built);
  const t2 = performance.now();
  state.last = { results, game };
  state.lastBuildMs = t1 - t0; state.lastRenderMs = t2 - t1;
  drawPage(recipe, built, results, game);
  showErrors();
  return { buildMs: t1 - t0, renderMs: t2 - t1, totalMs: t2 - t0 };
}

function drawPage(recipe, built, results, game) {
  const root = document.getElementById('views');
  root.textContent = '';
  const zoomFor = (h) => Math.max(1, Math.floor(220 / Math.max(1, h)));
  for (const res of results) {
    const card = el('div', 'card'); card.dataset.view = res.view;
    card.append(el('h2', '', res.view + `  (yaw ${yawOf(recipe, res.view)}, pitch ${pitchOf(recipe)})`));
    const pair = el('div', 'pair');
    const z = zoomFor(res.img.h);
    const ours = fig('ours'); toCanvas(ours.canvas, res.img, z); pair.append(ours.fig);
    if (state.opts.bones && state.rig) drawBones(ours.canvas, res, built, z);
    if (res.ref) {
      const rz = (res.img.h * z) / res.ref.h;
      const rf = fig('reference'); rf.canvas.width = res.ref.w; rf.canvas.height = res.ref.h;
      rf.canvas.style.width = res.ref.w * rz + 'px'; rf.canvas.style.height = res.ref.h * rz + 'px';
      rf.canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(res.ref.rgba), res.ref.w, res.ref.h), 0, 0);
      rf.canvas.classList.remove('px');
      pair.append(rf.fig);
      const d = fig('silhouettes'); toCanvas(d.canvas, diffImage(res.iouGrid), Math.max(1, (res.img.h * z) / res.iouGrid.H)); pair.append(d.fig);
    } else {
      pair.append(el('div', 'note', res.rect ? state.refStatus : 'no reference crop for this view'));
    }
    card.append(pair);
    if (res.metrics) {
      const v = verdict(recipe, res.metrics), m = res.metrics;
      const met = el('div', 'metrics');
      met.innerHTML = `IoU <span class="${v.iou ? 'pass' : 'fail'}">${m.iou.toFixed(3)}</span> (pass ${v.iouPass})  palette fit <span class="${v.paletteFit ? 'pass' : 'fail'}">${(m.paletteFit * 100).toFixed(1)}%</span>\n`
        + `signature ${m.signatureKey} vs ${m.refSignatureKey}: <span class="${v.signature ? 'pass' : 'fail'}">${m.signature.toFixed(3)}</span>  outline ${(m.outline * 100).toFixed(1)}%`;
      card.append(met);
    }
    root.append(card);
  }
  const gc = el('div', 'card'); gc.dataset.view = 'game';
  gc.append(el('h2', '', `game camera (${GAME_PITCH} deg, ${GAME_PX_PER_TILE} px per tile, display height ${built.displayHeight})`));
  const g = fig('in game'); toCanvas(g.canvas, game.img, 4); gc.append(g.fig);
  const band = SCREEN_HEIGHT[recipe.kind];
  gc.append(el('div', 'metrics', `screen height ${game.screenHeight} px` + (band ? ` (target ${band[0]} to ${band[1]})` : '')));
  root.append(gc);
  // parts list
  const parts = document.getElementById('parts');
  parts.textContent = '';
  for (const p of built.parts) {
    const lab = el('label', state.highlight === p.name ? 'hl' : '');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !state.hidden.has(p.name);
    cb.addEventListener('change', () => { if (cb.checked) state.hidden.delete(p.name); else state.hidden.add(p.name); rebuild(); });
    lab.append(cb, document.createTextNode(`${p.name} (${p.op}, ${p.bone || '-'}, ${p.tris} tris)`));
    lab.addEventListener('mouseenter', () => { state.highlight = p.name; });
    lab.addEventListener('click', (e) => { if (e.target === cb) return; state.highlight = state.highlight === p.name ? null : p.name; rebuild(); });
    parts.append(lab);
  }
  const tris = built.mesh.indices.length / 3, b = meshBounds(built.mesh);
  document.getElementById('summary').textContent = `${recipe.id} (${recipe.kind || '?'})\n${tris} triangles, ${built.mesh.positions.length / 3} vertices, ${built.parts.length} parts\n`
    + `size ${b.size.map((v) => v.toFixed(2)).join(' x ')} model units, display scale ${built.displayScale.toFixed(3)}\n`
    + `build ${state.lastBuildMs.toFixed(1)} ms, draw ${state.lastRenderMs.toFixed(1)} ms\nrig ${recipe.rig || 'none'}${recipe.rig && !state.rig ? ' (not loaded)' : ''}\nreference: ${state.refStatus}`;
}

function drawBones(canvas, res, built, zoom) {
  // overlay on a second canvas layer: draw on top of the pixel canvas at display resolution
  const { pos, joints } = jointRest(state.rig, state.rig.proportions && state.rig.proportions.height);
  const over = document.createElement('canvas'), W = res.img.w * zoom, H = res.img.h * zoom;
  over.width = W; over.height = H;
  const g = over.getContext('2d');
  g.drawImage(canvas, 0, 0, W, H);
  const toPx = (p) => { const v = m4.mulPoint([0, 0, 0], res.r.vp, p); return [(v[0] * 0.5 + 0.5) * W, (0.5 - v[1] * 0.5) * H]; };
  g.lineWidth = 2;
  for (const j of joints) {
    const a = toPx(pos[j.name]);
    if (j.parent) { const b = toPx(pos[j.parent]); g.strokeStyle = '#ffd27a'; g.beginPath(); g.moveTo(b[0], b[1]); g.lineTo(a[0], a[1]); g.stroke(); }
    g.fillStyle = '#5ff2e0'; g.fillRect(a[0] - 2, a[1] - 2, 4, 4);
  }
  canvas.width = W; canvas.height = H; canvas.getContext('2d').drawImage(over, 0, 0);
}

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function fig(caption) { const f = el('figure'), c = el('canvas', 'px'); f.append(c, el('figcaption', '', caption)); return { fig: f, canvas: c }; }
function showErrors() { document.getElementById('errors').textContent = state.errors.join('\n'); }

async function setRecipe(recipe) {
  state.recipe = recipe;
  state.hidden.clear(); state.highlight = null;
  [state.rig, state.refImg] = await Promise.all([loadRig(recipe), loadRef(recipe)]);
  document.getElementById('json').value = JSON.stringify(recipe, null, 1);
  return rebuild();
}
async function loadRecipe(url) {
  const mod = await import(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now());
  return setRecipe(mod.default);
}

// Edit the JSON panel. -> ms from the edit to the redrawn views (null if the JSON is bad).
function editJson(text) {
  const t0 = performance.now();
  let obj;
  try { obj = JSON.parse(text); } catch (e) { state.errors = ['JSON: ' + e.message]; showErrors(); return null; }
  state.recipe = obj;
  const r = rebuild();
  return r ? performance.now() - t0 : null;
}

async function listRecipes() {
  const out = [];
  for (const [base, label] of [['/_proof/', 'proof'], ['../game/content/models/', 'game']]) {
    try {
      const r = await fetch(base + 'index.json');
      if (r.ok) for (const it of await r.json()) out.push({ label: `${label}: ${it.id}`, url: base + it.file });
    } catch { /* not served */ }
  }
  return out;
}

async function boot() {
  const glCanvas = document.createElement('canvas');
  glCanvas.width = 4; glCanvas.height = 4;
  preview = createPreview(glCanvas);
  const sel = document.getElementById('recipeSel'), list = await listRecipes();
  const params = new URLSearchParams(location.search);
  let url = params.get('recipe') || (list[0] && list[0].url);
  for (const it of list) { const o = el('option', '', it.label); o.value = it.url; sel.append(o); }
  if (url && !list.some((it) => it.url === url)) { const o = el('option', '', url); o.value = url; sel.append(o); }
  if (url) sel.value = url;
  sel.addEventListener('change', () => loadRecipe(sel.value));
  const bind = (id, key) => document.getElementById(id).addEventListener('change', (e) => { state.opts[key] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; rebuild(); });
  bind('optPalette', 'palette'); bind('optOutline', 'outlines'); bind('optLights', 'lights'); bind('optBones', 'bones'); bind('mood', 'mood');
  let pending = null;
  document.getElementById('json').addEventListener('input', (e) => {
    const t = e.target.value;
    if (pending) cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => { pending = null; const ms = editJson(t); if (ms != null) document.getElementById('status').textContent = `rebuilt in ${ms.toFixed(0)} ms`; });
  });
  document.getElementById('export').addEventListener('click', async () => {
    const text = 'export default ' + JSON.stringify(state.recipe, null, 2) + ';\n';
    try { await navigator.clipboard.writeText(text); document.getElementById('status').textContent = 'recipe copied to the clipboard'; }
    catch { document.getElementById('json').value = text; document.getElementById('status').textContent = 'clipboard blocked: recipe text is in the JSON panel'; }
  });
  if (url) await loadRecipe(url);
  else document.getElementById('views').append(el('div', 'note', 'No recipe. Use ?recipe=<url> or serve games/hollow-crown/tools/model/proof/ at /_proof/.'));
}

// Side-by-side PNG of one view: ours | reference | silhouettes, all at the same height.
function sideBySide(res, H = 240) {
  const z = H / res.img.h, parts = [{ img: res.img, s: z }];
  if (res.ref) { parts.push({ img: res.ref, s: H / res.ref.h }); parts.push({ img: diffImage(res.iouGrid), s: H / res.iouGrid.H }); }
  const W = parts.reduce((a, p) => a + Math.round(p.img.w * p.s) + 8, 0);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.fillStyle = '#141018'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = false;
  let x = 0;
  for (const p of parts) {
    const t = document.createElement('canvas'); t.width = p.img.w; t.height = p.img.h;
    t.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.img.rgba), p.img.w, p.img.h), 0, 0);
    const w = Math.round(p.img.w * p.s);
    g.drawImage(t, x, 0, w, H); x += w + 8;
  }
  return c.toDataURL('image/png');
}

const api = {
  ready: null,
  load: loadRecipe, setRecipe, editJson, rebuild,
  setOption(k, v) { state.opts[k] = v; return rebuild(); },
  state: () => ({ id: state.recipe && state.recipe.id, errors: state.errors.slice(), refStatus: state.refStatus, tris: state.built ? state.built.mesh.indices.length / 3 : 0, parts: state.built ? state.built.parts.map((p) => p.name) : [], buildMs: state.lastBuildMs, renderMs: state.lastRenderMs, rig: !!state.rig }),
  // All metrics of the current recipe, with PNG data URLs for each view.
  compare() {
    const recipe = state.recipe, { results, game } = state.last, views = {};
    for (const r of results) views[r.view] = { metrics: r.metrics, png: sideBySide(r), refCrop: !!r.ref };
    const gc = document.createElement('canvas'); gc.width = game.img.w; gc.height = game.img.h;
    gc.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(game.img.rgba), game.img.w, game.img.h), 0, 0);
    const pass = Object.values(views).filter((v) => v.metrics).every((v) => { const d = verdict(recipe, v.metrics); return d.iou && d.paletteFit; });
    return { id: recipe.id, kind: recipe.kind, tris: state.built.mesh.indices.length / 3, errors: state.errors, iouPass: IOU_PASS[recipe.kind] ?? IOU_DEFAULT, fitPass: FIT_PASS, views, screenHeight: game.screenHeight, screenHeightTarget: SCREEN_HEIGHT[recipe.kind] || null, game: gc.toDataURL('image/png'), pass };
  },
  // Count pixels shown in each view canvas (test helper).
  shown() { return [...document.querySelectorAll('#views .card')].map((c) => ({ view: c.dataset.view, canvases: c.querySelectorAll('canvas').length, note: (c.querySelector('.note') || {}).textContent || null })); },
};
if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.getElementById('views')) {
  window.__model = api;
  api.ready = boot().then(() => true, (e) => { document.getElementById('errors').textContent = String(e && e.stack || e); throw e; });
}
