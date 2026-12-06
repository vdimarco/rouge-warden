// Hero model checks (package G2a, BUILD_PLAN "G2a Hero models"): node qa/hollow-crown/heroes-models.e2e.mjs
// Node part (pure engine code):
//   1. Six recipes in game/content/models/heroes pass validateRecipe on their rig, and every joint of the
//      pose table has parts (or a socket) or is listed in the recipe's `pivots` (a pure pivot).
//   2. Each recipe carries the hero's personal light (BIBLE 4, content/heroes.js light) as a stepped
//      pool: same color and radius, 3 or 4 steps. scale.js holds the recipe display height.
//   3. Every clip of the hero, sampled at every pose step, keeps the parts together: at each joint the
//      parts of the child bone stay within 1 low-res px (game zoom) of the parts of the parent bone.
//      A bone let go by a clip event (`dropWeapon`, `hatOff`) is not checked after that event.
// Browser part (SwiftShader, under games/hollow-crown/tools/serve.mjs, with the model viewer's own
// preview renderer and metric code from tools/model.js):
//   4. Silhouette IoU against the reference views (pass 0.80 on locked turnarounds, 0.75 for Wren's
//      closeup front) and palette fit at least 90% in each view (the per-view signature is reported).
//      A recipe with `ref.shapes` (a closeup on a busy ground) takes the reference outline from those
//      hand-traced polygons instead of the background key.
//      A recipe with `ref.clip` is measured in that clip's first pose (the sheet stance of heroes-1;
//      their rest pose is the straight bind pose). Recipes with `ref.locked: false` report only.
//   5. Game camera (50 deg, 14 px a tile, display height from scale.js): 20 to 24 px tall in the
//      idle pose, and the signature color (the largest non-outline palette cluster, OKLab mean; ARCHITECTURE
//      4.5) within 0.08 of the sheet's over all its views. The outline ring is eroded before counting.
//      Without a locked sheet the target is the recipe's `signature`, the BIBLE main color.
// Env: ONLY=brannoc,wren runs some heroes; NOGAP=1 skips check 3; OUT=<dir> for the PNGs (default log/shots/g2a); NOBROWSER=1.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUB = path.join(ROOT, 'public/hollow-crown');
const imp = (p) => import(pathToFileURL(path.join(PUB, p)).href);
const { buildRecipe, validateRecipe } = await imp('engine/mesh/index.js');
const { loadPoseTables, createRig, createAnimator } = await imp('engine/anim/index.js');
const { RECIPES, IDS } = await imp('game/content/models/heroes/index.js');
const { DISPLAY_HEIGHT, displayHeight } = await imp('game/content/scale.js');
const { HEROES } = await imp('game/content/heroes.js');

const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const OUT = path.resolve(process.env.OUT || path.join(ROOT, 'games/hollow-crown/log/shots/g2a'));
const PX_PER_TILE = 14, HEIGHT_BAND = [20, 24], GAP_PX = 1, FIT_PASS = 0.9, SIG_PASS = 0.08;
let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) failed++; };
const note = (msg) => console.log(`     ${msg}`);

const tables = {};
for (const set of ['heroes-1', 'heroes-2']) tables[set] = loadPoseTables(JSON.parse(fs.readFileSync(path.join(PUB, `game/content/anim/${set}.json`), 'utf8')));
const defOf = (r) => { const [set, unit] = r.rig.split('#'); return tables[set].units[unit]; };

// ---------- 1, 2: recipes, pivots, lights, scale ----------
check(IDS.length === 6 && IDS.every((id) => RECIPES[id]), `six hero recipes in RECIPES (${Object.keys(RECIPES).join(', ')})`);
const ids = IDS.filter((id) => RECIPES[id] && (!ONLY || ONLY.includes(id)));
for (const id of ids) {
  const r = RECIPES[id], def = defOf(r);
  check(!!def, `${id}: rig ${r.rig} found`);
  if (!def) continue;
  const errs = validateRecipe(r, { rig: def });
  check(errs.length === 0, `${id}: validateRecipe ${errs.length ? errs.join('; ') : 'ok'}`);
  const used = new Set();
  for (const p of r.parts) { used.add(p.bone); if (p.mirror) used.add(String(p.mirror).split(':')[1]); }
  for (const s of Object.values(r.sockets || {})) used.add(s.bone);
  const pivots = new Set(r.pivots || []);
  const loose = def.rig.joints.map((j) => j.name).filter((n) => !used.has(n) && !pivots.has(n));
  const fake = [...pivots].filter((n) => used.has(n) || !def.rig.joints.some((j) => j.name === n));
  check(!loose.length && !fake.length, `${id}: every joint has parts or is a pure pivot (pivots: ${[...pivots].join(' ') || 'none'}${loose.length ? '; no parts: ' + loose.join(' ') : ''}${fake.length ? '; wrong pivots: ' + fake.join(' ') : ''})`);
  const hl = HEROES[id].light, ls = r.lights || [];
  const lit = ls.length && ls.every((l) => l.color.toLowerCase() === hl.color.toLowerCase() && l.radius === hl.radius && l.steps >= 3 && l.steps <= 4 && r.sockets[l.socket]);
  check(lit && ls.length === (hl.count || 1), `${id}: personal light ${hl.color} radius ${hl.radius} x${hl.count || 1}, stepped (${ls.map((l) => `${l.color} r${l.radius} ${l.steps} steps on ${l.socket}`).join(', ')})`);
  check(DISPLAY_HEIGHT[id] === r.displayHeight && displayHeight(id) === r.displayHeight, `${id}: scale.js display height ${DISPLAY_HEIGHT[id]} = recipe ${r.displayHeight}`);
  check(r.kind === 'hero', `${id}: kind hero`);
}

// ---------- 3: no part separation at joints in any clip ----------
// Skin one point by its bone rows (render/bones.js layout: row-major 3x4).
function skinPoint(S, b, x, y, z, out) {
  const o = b * 12;
  out[0] = S[o] * x + S[o + 1] * y + S[o + 2] * z + S[o + 3];
  out[1] = S[o + 4] * x + S[o + 5] * y + S[o + 6] * z + S[o + 7];
  out[2] = S[o + 8] * x + S[o + 9] * y + S[o + 10] * z + S[o + 11];
  return out;
}
// Surface samples of each bone's parts at rest, at most `step` apart, plus per part the face planes (a
// convex inside test: a point behind every plane of a part is inside it).
function boneSamples(built, step) {
  const m = built.mesh, P = m.positions, I = m.indices, A = m.attrs, byBone = new Map();
  for (const part of built.parts) {
    const b = part.boneIndex, pts = [], planes = [];
    for (let t = part.first; t < part.first + part.count; t += 3) {
      const a = I[t] * 3, c = I[t + 1] * 3, d = I[t + 2] * 3;
      if (A[I[t] * 4 + 3] !== 0) continue; // soft strips are left out (none in the hero recipes)
      const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[c], by = P[c + 1], bz = P[c + 2], cx = P[d], cy = P[d + 1], cz = P[d + 2];
      const L = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - bx, cy - by, cz - bz), Math.hypot(ax - cx, ay - cy, az - cz));
      const n = Math.max(1, Math.ceil(L / step));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const u = i / n, v = j / n, w = 1 - u - v;
        pts.push(ax * w + bx * u + cx * v, ay * w + by * u + cy * v, az * w + bz * u + cz * v);
      }
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz);
      if (nl > 1e-12) { nx /= nl; ny /= nl; nz /= nl; planes.push(nx, ny, nz, nx * ax + ny * ay + nz * az); }
    }
    if (!byBone.has(b)) byBone.set(b, { pts: [], parts: [] });
    const e = byBone.get(b);
    for (const v of pts) e.pts.push(v);
    e.parts.push({ name: part.name, planes: Float64Array.from(planes) });
  }
  for (const e of byBone.values()) e.pts = Float64Array.from(e.pts);
  return byBone;
}
// Partner bones of each bone with parts: the nearest ancestor with parts; from the root, the body chain
// (spine, chest) when the root has none. Weapons also count as joined when they touch a hand.
function partners(def, has, exempt) {
  const J = def.rig.joints, idx = def.index, par = (n) => J[idx[n]].parent;
  const out = new Map();
  for (const j of J) {
    const b = idx[j.name];
    if (!has.has(b) || exempt.has(j.name)) continue;
    let p = j.parent, found = null;
    while (p != null) { if (has.has(idx[p])) { found = idx[p]; break; } p = par(p); }
    if (found == null) for (const n of ['spine', 'chest']) if (n !== j.name && idx[n] != null && has.has(idx[n])) { found = idx[n]; break; }
    if (found == null) continue; // the body itself
    const list = [found];
    if (j.name === 'weapon') for (const h of ['handL', 'handR']) if (idx[h] != null && has.has(idx[h])) list.push(idx[h]);
    out.set(b, list);
  }
  return out;
}
function insideRest(planes, x, y, z) {
  for (let k = 0; k < planes.length; k += 4) if (planes[k] * x + planes[k + 1] * y + planes[k + 2] * z - planes[k + 3] > 1e-6) return false;
  return planes.length > 0;
}
// Invert a rigid 3x4 row (rotation transpose).
function invRow(S, b, out) {
  const o = b * 12;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out[r * 4 + c] = S[o + c * 4 + r];
  for (let r = 0; r < 3; r++) out[r * 4 + 3] = -(out[r * 4] * S[o + 3] + out[r * 4 + 1] * S[o + 7] + out[r * 4 + 2] * S[o + 11]);
  return out;
}
// Gap in model units between bone b's parts and the partner bone's parts in the current pose
// (0 when touching or inside), searched up to `limit`.
function gapOf(S, sam, b, q, limit) {
  const A = sam.get(b).pts, B = sam.get(q).pts, cell = limit, grid = new Map(), p = [0, 0, 0];
  const key = (x, y, z) => `${x},${y},${z}`;
  const pb = new Float64Array(B.length);
  for (let i = 0; i < B.length; i += 3) {
    skinPoint(S, q, B[i], B[i + 1], B[i + 2], p); pb[i] = p[0]; pb[i + 1] = p[1]; pb[i + 2] = p[2];
    const k = key(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell));
    let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(i);
  }
  const inv = invRow(S, q, new Float64Array(12)), qparts = sam.get(q).parts;
  let best = Infinity;
  for (let i = 0; i < A.length; i += 3) {
    skinPoint(S, b, A[i], A[i + 1], A[i + 2], p);
    const gx = Math.floor(p[0] / cell), gy = Math.floor(p[1] / cell), gz = Math.floor(p[2] / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const l = grid.get(key(gx + dx, gy + dy, gz + dz));
      if (l) for (const k of l) { const d = Math.hypot(pb[k] - p[0], pb[k + 1] - p[1], pb[k + 2] - p[2]); if (d < best) best = d; }
    }
    if (best <= 1e-9) return 0;
    // inside a partner part: back to the partner's rest space
    const rx = inv[0] * p[0] + inv[1] * p[1] + inv[2] * p[2] + inv[3], ry = inv[4] * p[0] + inv[5] * p[1] + inv[6] * p[2] + inv[7], rz = inv[8] * p[0] + inv[9] * p[1] + inv[10] * p[2] + inv[11];
    for (const qp of qparts) if (insideRest(qp.planes, rx, ry, rz)) return 0;
  }
  return best;
}
// Clip events that let a part go on purpose: after `dropWeapon` the weapon (and what hangs on it) lies
// on the ground, after `hatOff` the hat flies as a body. Those bones are not checked from then on.
const FREES = { dropWeapon: ['weapon'], hatOff: ['hat'] };
function freed(clip, t, name, def) {
  for (const e of clip.events || []) {
    const bones = FREES[e.name];
    if (!bones || t < e.t) continue;
    for (let n = name; n != null; n = def.rig.joints[def.index[n]].parent) if (bones.includes(n)) return true;
  }
  return false;
}
for (const id of process.env.NOGAP ? [] : ids) {
  const r = RECIPES[id], def = defOf(r);
  if (!def) continue;
  const built = buildRecipe(r, { rig: def });
  const pxPerUnit = PX_PER_TILE * built.displayScale, step = 0.5 / pxPerUnit, limit = GAP_PX / pxPerUnit;
  const sam = boneSamples(built, step), has = new Set(sam.keys());
  const pairs = partners(def, has, new Set(r.floating || []));
  const rig = createRig(def), anim = createAnimator(rig, def.clips, { feet: false });
  let worst = { gap: 0 }, frames = 0;
  const perClip = [];
  for (const [name, clip] of Object.entries(def.clips)) {
    if (clip.additive) continue;
    rig.resetPose();
    anim.play(name, { fade: 0, loop: false });
    const hz = def.poseHz || 12, n = Math.max(1, Math.ceil(clip.length * hz));
    let cw = { gap: 0 };
    for (let f = 0; f <= n; f++) {
      anim.update(f === 0 ? 0 : 1 / hz, { place: { x: 0, z: 0, yaw: 0, scale: built.displayScale }, plant: false });
      const S = rig.solve();
      frames++;
      for (const [b, list] of pairs) {
        if (freed(clip, f / hz, def.rig.joints[b].name, def)) continue;
        let g = Infinity;
        for (const q of list) g = Math.min(g, gapOf(S, sam, b, q, limit * 4));
        const px = (g === Infinity ? 4 * GAP_PX + 1 : g * pxPerUnit);
        if (px > cw.gap) cw = { gap: px, joint: def.rig.joints[b].name, t: +(f / hz).toFixed(3) };
      }
    }
    perClip.push(`${name} ${cw.gap.toFixed(2)}${cw.gap > GAP_PX ? ` (${cw.joint} at ${cw.t} s)` : ''}`);
    if (cw.gap > worst.gap) worst = { ...cw, clip: name };
  }
  check(worst.gap <= GAP_PX, `${id}: ${Object.keys(def.clips).length} clips, ${frames} pose steps, largest joint gap ${worst.gap.toFixed(2)} px (limit ${GAP_PX})${worst.gap > GAP_PX ? ` at ${worst.joint}, ${worst.clip} ${worst.t} s` : ''}`);
  if (worst.gap > GAP_PX || process.env.VERBOSE) note(perClip.join(' | '));
}

// ---------- 4, 5: browser compare ----------
// Runs in the page: builds the recipe, poses it (ref.clip), renders each reference view and the game
// camera with tools/model.js, and measures them.
async function pageMeasure({ url, clip, gameClip }) {
  const M = await import('/hollow-crown/tools/model.js');
  const { buildRecipe } = await import('/hollow-crown/engine/mesh/index.js');
  const A = await import('/hollow-crown/engine/anim/index.js');
  const { hex, toOklab } = await import('/hollow-crown/engine/core/index.js');
  const { DISPLAY_HEIGHT } = await import('/hollow-crown/game/content/scale.js');
  const recipe = (await import(url)).default;
  const [set, unit] = recipe.rig.split('#');
  const def = A.loadPoseTables(await (await fetch(`/hollow-crown/game/content/anim/${set}.json`)).json()).units[unit];
  const built = buildRecipe(recipe, { rig: def });
  function posed(name) {
    if (!name) return built;
    const rig = A.createRig(def), anim = A.createAnimator(rig, def.clips, { feet: false });
    anim.play(name, { fade: 0 });
    anim.update(0, { place: { x: 0, z: 0, yaw: 0, scale: 1 }, plant: false });
    const S = rig.solve(), m = built.mesh, P = m.positions, N = m.normals, At = m.attrs;
    const pos = new Float32Array(P.length), nrm = new Float32Array(N.length);
    const tf = (o, x, y, z, w) => [S[o] * x + S[o + 1] * y + S[o + 2] * z + S[o + 3] * w, S[o + 4] * x + S[o + 5] * y + S[o + 6] * z + S[o + 7] * w, S[o + 8] * x + S[o + 9] * y + S[o + 10] * z + S[o + 11] * w];
    for (let v = 0; v < P.length / 3; v++) {
      const b = At[v * 4 + 1] * 12, b2 = At[v * 4 + 2] * 12, w = At[v * 4 + 3] / 255;
      const p1 = tf(b, P[v * 3], P[v * 3 + 1], P[v * 3 + 2], 1), p2 = tf(b2, P[v * 3], P[v * 3 + 1], P[v * 3 + 2], 1);
      const n1 = tf(b, N[v * 3], N[v * 3 + 1], N[v * 3 + 2], 0);
      for (let k = 0; k < 3; k++) { pos[v * 3 + k] = p1[k] * (1 - w) + p2[k] * w; nrm[v * 3 + k] = n1[k]; }
    }
    const lights = built.lights.map((l) => ({ ...l, at: tf(l.boneIndex * 12, l.at[0], l.at[1], l.at[2], 1) }));
    return { ...built, mesh: { ...m, positions: pos, normals: nrm }, lights };
  }
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
  const prev = window.__g2aPrev || (window.__g2aPrev = M.createPreview(canvas));
  const bg = hex((recipe.ref && recipe.ref.bg) || '#2e3142').map((v) => Math.round(v * 255));
  const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = '/_refs/locked/' + recipe.ref.file; });
  const toPng = (parts, H = 240) => {
    const W = parts.reduce((a, p) => a + Math.round((p.w * H) / p.h) + 8, 0), c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d'); g.fillStyle = '#141018'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = false;
    let x = 0;
    for (const p of parts) {
      const t = document.createElement('canvas'); t.width = p.w; t.height = p.h;
      t.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.rgba), p.w, p.h), 0, 0);
      const w = Math.round((p.w * H) / p.h); g.drawImage(t, x, 0, w, H); x += w + 8;
    }
    return c.toDataURL('image/png');
  };
  // signature color = the largest non-outline color cluster (ARCHITECTURE 4.5): drop the outline ring
  // (1 px on our render, one art pixel = ref.px sheet px on the sheet) before counting
  const erode = (mask, w, h, n) => {
    let m = mask;
    for (let k = 0; k < n; k++) {
      const o = new Uint8Array(w * h);
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; o[i] = m[i] && m[i - 1] && m[i + 1] && m[i - w] && m[i + w] ? 1 : 0; }
      m = o;
    }
    return m;
  };
  const mesh = posed(clip), pal = recipe.palette, homes = M.partHomes(recipe, mesh), px = recipe.ref.px || 3;
  const views = {}, refPool = [], maskPool = [];
  for (const view of M.VIEWS) {
    const rect = recipe.ref.views[view];
    if (!rect || !img) continue;
    const yaw = (recipe.ref.yaw && recipe.ref.yaw[view]) ?? M.DEFAULT_YAW[view], pitch = recipe.ref.pitch ?? 10;
    const r = prev.render(mesh, { yaw, pitch, height: Math.round(rect[3] / px), mood: M.moodState('studio'), lights: true, hidden: new Set(recipe.ref.hide || []) });
    const ours = M.composite(r, { bg, palette: pal, homes });
    const c = document.createElement('canvas'); c.width = rect[2]; c.height = rect[3];
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, rect[0], rect[1], rect[2], rect[3], 0, 0, rect[2], rect[3]);
    g.fillStyle = `rgb(${bg[0]},${bg[1]},${bg[2]})`;
    for (const q of recipe.ref.ignore || []) g.fillRect(q[0] - rect[0], q[1] - rect[1], q[2], q[3]);
    const ref = { w: rect[2], h: rect[3], rgba: g.getImageData(0, 0, rect[2], rect[3]).data };
    // a busy background (a closeup in the scene) gives the hero's outline as polygons in sheet px
    const shapes = recipe.ref.shapes && recipe.ref.shapes[view];
    let refMask;
    if (shapes) {
      const mc = document.createElement('canvas'); mc.width = rect[2]; mc.height = rect[3];
      const mg = mc.getContext('2d', { willReadFrequently: true }); mg.fillStyle = '#fff';
      for (const poly of shapes) { mg.beginPath(); poly.forEach(([x, y], k) => (k ? mg.lineTo : mg.moveTo).call(mg, x - rect[0], y - rect[1])); mg.closePath(); mg.fill(); }
      const md = mg.getImageData(0, 0, rect[2], rect[3]).data;
      refMask = new Uint8Array(rect[2] * rect[3]);
      for (let i = 0; i < refMask.length; i++) refMask[i] = md[i * 4] > 127 ? 1 : 0;
    } else refMask = M.objectMask(ref.rgba, ref.w, ref.h, { tol: recipe.ref.tol || 18 });
    refPool.push(ref.rgba); maskPool.push(erode(refMask, ref.w, ref.h, px));
    const ourMask = M.objectMask(ours.rgba, ours.w, ours.h, { bg });
    const io = M.silhouetteIoU(ourMask, ours.w, ours.h, refMask, ref.w, ref.h);
    const fit = M.paletteFit(ours.raw, ours.cover, pal);
    const sa = M.signatureColor(ours.rgba, erode(ours.cover, ours.w, ours.h, 1), pal), sb = M.signatureColor(ref.rgba, erode(refMask, ref.w, ref.h, px), pal);
    const sig = Math.hypot(sa.lab[0] - sb.lab[0], sa.lab[1] - sb.lab[1], sa.lab[2] - sb.lab[2]);
    const diff = new Uint8ClampedArray(io.W * io.H * 4);
    for (let i = 0; i < io.W * io.H; i++) diff.set(io.a[i] && io.b[i] ? [95, 216, 95, 255] : io.a[i] ? [255, 75, 75, 255] : io.b[i] ? [74, 138, 255, 255] : [20, 16, 24, 255], i * 4);
    views[view] = { iou: io.iou, fit, sig, sigKey: sa.key, refKey: sb.key, outline: M.outlineShare(ours.rgba, ourMask, ours.w, ours.h, bg),
      png: toPng([ours, ref, { w: io.W, h: io.H, rgba: diff }]) };
  }
  // game camera: yaw 0, pitch 50, 14 px a tile, display height from scale.js
  const gm = posed(gameClip);
  const scale = (DISPLAY_HEIGHT[recipe.id] ?? built.displayHeight) / built.height;
  const r = prev.render(gm, { yaw: 0, pitch: 50, scale, pxPerUnit: 14, margin: 2, mood: M.moodState('dusk'), lights: true, lightScale: 1 });
  const gi = M.composite(r, { bg: [36, 28, 52], palette: pal, homes });
  let top = gi.h, bottom = -1, left = gi.w, right = -1;
  for (let y = 0; y < gi.h; y++) for (let x = 0; x < gi.w; x++) if (gi.cover[y * gi.w + x]) { top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x); }
  // game signature: the model's main color in the game camera against the sheet's main color over all views
  const n = maskPool.reduce((a, m) => a + m.length, 0), poolRgba = new Uint8ClampedArray(n * 4), poolMask = new Uint8Array(n);
  let o = 0;
  for (let k = 0; k < maskPool.length; k++) { poolRgba.set(refPool[k], o * 4); poolMask.set(maskPool[k], o); o += maskPool[k].length; }
  // with no locked sheet (`ref.locked: false`) the target is the BIBLE main color in `recipe.signature`
  const ga = M.signatureColor(gi.rgba, erode(gi.cover, gi.w, gi.h, 1), pal);
  let gb = M.signatureColor(poolRgba, poolMask, pal);
  if (recipe.ref.locked === false && recipe.signature) gb = { lab: toOklab(hex(recipe.signature)), key: recipe.signature + ' (BIBLE)' };
  const gameSig = { sig: Math.hypot(ga.lab[0] - gb.lab[0], ga.lab[1] - gb.lab[1], ga.lab[2] - gb.lab[2]), key: ga.key, refKey: gb.key };
  return { views, gameSig, height: bottom - top + 1, width: right - left + 1, game: toPng([gi], gi.h * 6), tris: built.mesh.indices.length / 3 };
}

if (!process.env.NOBROWSER) {
  const { start } = await import(pathToFileURL(path.join(ROOT, 'games/hollow-crown/tools/serve.mjs')).href);
  const { chromium } = require('playwright');
  const { server, url } = await start(0);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  fs.mkdirSync(OUT, { recursive: true });
  const rows = {};
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${url}/hollow-crown/tools/index.html`);
    for (const id of ids) {
      const rc = RECIPES[id];
      const res = await page.evaluate(pageMeasure, { url: `/hollow-crown/game/content/models/heroes/${id}.js`, clip: rc.ref.clip || null, gameClip: 'idle' });
      const save = (name, d) => fs.writeFileSync(path.join(OUT, name), Buffer.from(d.split(',')[1], 'base64'));
      save(`${id}-game.png`, res.game);
      const locked = rc.ref.locked !== false, pass = rc.ref.iouPass ?? 0.8;
      rows[id] = { tris: res.tris, height: res.height, width: res.width, locked, views: {} };
      for (const [view, v] of Object.entries(res.views)) {
        save(`${id}-${view}.png`, v.png);
        rows[id].views[view] = { iou: +v.iou.toFixed(3), fit: +v.fit.toFixed(3), signature: +v.sig.toFixed(3), sigKey: v.sigKey, refKey: v.refKey, outline: +v.outline.toFixed(3) };
        const msg = `${id} ${view}${rc.ref.clip ? ` (${rc.ref.clip} pose)` : ''}: IoU ${v.iou.toFixed(3)} (pass ${pass}), palette fit ${(v.fit * 100).toFixed(1)}%, signature ${v.sig.toFixed(3)} (${v.sigKey} vs ${v.refKey}), outline ${(v.outline * 100).toFixed(0)}%`;
        // per view: IoU and palette fit; the per-view signature is reported (studio light differs per view)
        if (locked) check(v.iou >= pass && v.fit >= FIT_PASS, msg);
        else { check(v.fit >= FIT_PASS, msg + ' [unlocked sheet: IoU reported only]'); }
      }
      check(Object.keys(res.views).length > 0, `${id}: reference views measured (${Object.keys(res.views).join(' ')})`);
      const gs = res.gameSig;
      rows[id].gameSignature = { sig: +gs.sig.toFixed(3), key: gs.key, refKey: gs.refKey };
      check(gs.sig < SIG_PASS, `${id}: game camera signature ${gs.sig.toFixed(3)} (${gs.key} vs sheet ${gs.refKey}, pass < ${SIG_PASS})`);
      check(res.height >= HEIGHT_BAND[0] && res.height <= HEIGHT_BAND[1], `${id}: game camera idle pose ${res.height} px tall, ${res.width} px wide (target ${HEIGHT_BAND.join(' to ')}), ${res.tris} triangles`);
    }
    check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  } finally {
    await browser.close();
    server.close();
  }
  if (!ONLY) fs.writeFileSync(path.join(OUT, 'metrics.json'), JSON.stringify({ date: new Date().toISOString(), heroes: rows }, null, 1));
  console.log(`wrote ${path.relative(ROOT, OUT)}/`);
}

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
