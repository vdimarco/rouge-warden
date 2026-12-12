// Creep, monster and boss model checks (package G2b, BUILD_PLAN "G2b Creep, monster and boss models").
// Run: node qa/hollow-crown/units-models.e2e.mjs
// Node part (pure engine code):
//   1. Twelve recipes in game/content/models/units pass validateRecipe on their rig (units.json or
//      units-2.json), within the creep, monster or boss triangle budget; every rig joint has parts (or a
//      socket) or is listed in `pivots`; the six creeps have an `empowered` variant that builds within
//      the creep budget.
//   2. units-2.json holds Kilnguard, Sporecaster, Geode Beetle, Lampmoth, Cairnback, Pebbling and Mirefin
//      with joint offset and tip, passes check_anim.py, and the game copy (sync.mjs) equals it.
//   3. Look rules: every glowing unit has a stepped light (3 or 4 steps); the Kilnguard shield emblem is a
//      plain broken ring; the Sporecaster spots are lilac #c8b0ff with no halo part; Cindermaw carries one
//      curved shard.
//   4. Every clip, sampled at every pose step, keeps the parts together: at each joint the parts of the
//      child bone stay within 1 low-res px (game zoom) of the parts of the parent bone.
// Browser part (SwiftShader, under games/hollow-crown/tools/serve.mjs, with the model viewer's preview
// renderer and metric code from tools/model.js, the same code compare.mjs uses):
//   5. Silhouette IoU against each reference view, at least 0.80 on locked sheets; palette fit at least
//      90%; signature color under 0.08. Recipes with `ref.locked: false` (Kilnguard, Sporecaster,
//      Cindermaw: sheets not locked) report IoU and signature only. `ref.mirror` (true, or a list of
//      views) compares with the sheet flipped left to right: the sheet draws the Barkling shield on its
//      right arm in three views (and on the left in the back view), the pose table keys it on the left.
//      `ref.pose` ({ joint: [x, y, z] degrees }) skins the mesh to the sheet's pose for these views (the
//      Sparkslinger holds the ember out at the hip); the game camera below uses the rest pose.
//   6. Game camera (50 deg, 14 px a tile, recipe display height): creeps and Pebblings 12 to 15 px tall,
//      siege creeps and camp monsters 18 to 26 px, Cindermaw 54 to 66 px long (seen from the side).
//      Empowered creeps stay in their band.
//   7. Creep heights over every pose step of idle, walk and attack in the same camera (R1 CR-style 11:
//      shield up and sling up): the tallest step at most 15 px, the shortest step of idle and attack at
//      least 12 px (walk is sampled with unplanted feet, so its low steps lift both feet and are not
//      held to the floor of the band). Empowered variants too.
// Env: ONLY=barkling,lampmoth runs some units; OUT=<dir> for the PNGs (default log/shots/g2b); NOBROWSER=1.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUB = path.join(ROOT, 'public/hollow-crown');
const imp = (p) => import(pathToFileURL(path.join(PUB, p)).href);
const { buildRecipe, validateRecipe } = await imp('engine/mesh/index.js');
const { loadPoseTables, createRig, createAnimator } = await imp('engine/anim/index.js');
const { RECIPES, IDS } = await imp('game/content/models/units/index.js');

const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const OUT = path.resolve(process.env.OUT || path.join(ROOT, 'games/hollow-crown/log/shots/g2b'));
const PX_PER_TILE = 14, GAP_PX = 1, IOU_PASS = 0.8, FIT_PASS = 0.9, SIG_PASS = 0.08;
const CREEPS = ['kilnguard', 'sparkslinger', 'bellows-ram', 'barkling', 'sporecaster', 'geode-beetle'];
const BAND = { small: [12, 15], big: [18, 26] };
const SIZE = { kilnguard: 'small', sparkslinger: 'small', barkling: 'small', sporecaster: 'small', pebbling: 'small',
  'bellows-ram': 'big', 'geode-beetle': 'big', thornback: 'big', lampmoth: 'big', cairnback: 'big', mirefin: 'big' };
const BOSS_LENGTH = [54, 66]; // about 60 px long (ARCHITECTURE 0.2), +-10%
const GLOWS = ['kilnguard', 'sparkslinger', 'bellows-ram', 'barkling', 'sporecaster', 'geode-beetle', 'lampmoth', 'mirefin', 'cindermaw'];
const UNITS2 = ['kilnguard', 'sporecaster', 'geode-beetle', 'lampmoth', 'cairnback', 'pebbling', 'mirefin'];
let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) failed++; };
const note = (msg) => console.log(`     ${msg}`);

const tables = {};
for (const set of ['units', 'units-2']) tables[set] = loadPoseTables(JSON.parse(fs.readFileSync(path.join(PUB, `game/content/anim/${set}.json`), 'utf8')));
const defOf = (r) => { const [set, unit] = String(r.rig).split('#'); return tables[set] && tables[set].units[unit]; };

// ---------- 2: units-2.json ----------
{
  const src = path.join(ROOT, 'games/hollow-crown/design/anim/units-2.json');
  const r = spawnSync('python3', ['-I', path.join(ROOT, 'games/hollow-crown/tools/anim/check_anim.py'), src], { encoding: 'utf8' });
  check(r.status === 0, `check_anim.py units-2.json: ${(r.stdout + r.stderr).trim().split('\n').pop()}`);
  const d = JSON.parse(fs.readFileSync(src, 'utf8'));
  check(UNITS2.every((u) => d.units[u]) && Object.keys(d.units).length === UNITS2.length, `units-2.json units: ${Object.keys(d.units).join(' ')}`);
  const noRig = [];
  for (const [u, def] of Object.entries(d.units)) for (const j of def.rig.joints) if (!j.offset || !j.tip) noRig.push(`${u}.${j.name}`);
  check(!noRig.length, `every units-2 joint has offset and tip${noRig.length ? ': missing ' + noRig.join(' ') : ''}`);
  check(fs.readFileSync(path.join(PUB, 'game/content/anim/units-2.json'), 'utf8') === fs.readFileSync(src, 'utf8'), 'sync.mjs copy of units-2.json matches the design table');
  check(tables['units-2'].errors.length === 0, `loadPoseTables units-2: ${tables['units-2'].errors.length} errors`);
}

// ---------- 1, 3: recipes ----------
check(IDS.length === 12 && IDS.every((id) => RECIPES[id]), `twelve unit recipes in RECIPES (${Object.keys(RECIPES).join(', ')})`);
const ids = IDS.filter((id) => RECIPES[id] && (!ONLY || ONLY.includes(id)));
for (const id of ids) {
  const r = RECIPES[id], def = defOf(r);
  check(!!def, `${id}: rig ${r.rig} found`);
  if (!def) continue;
  const want = id === 'cindermaw' ? 'boss' : CREEPS.includes(id) || id === 'pebbling' ? 'creep' : 'monster';
  check(r.kind === want, `${id}: kind ${r.kind} (want ${want})`);
  const errs = validateRecipe(r, { rig: def });
  const tris = buildRecipe(r, { rig: def }).mesh.indices.length / 3;
  check(errs.length === 0, `${id}: validateRecipe ${errs.length ? errs.join('; ') : 'ok'} (${tris} triangles)`);
  const used = new Set();
  for (const p of r.parts) { used.add(p.bone); if (p.mirror) used.add(String(p.mirror).split(':')[1]); }
  for (const s of Object.values(r.sockets || {})) used.add(s.bone);
  const pivots = new Set(r.pivots || []);
  const loose = def.rig.joints.map((j) => j.name).filter((n) => !used.has(n) && !pivots.has(n));
  const fake = [...pivots].filter((n) => used.has(n) || !def.rig.joints.some((j) => j.name === n));
  check(!loose.length && !fake.length, `${id}: every joint has parts or is a pure pivot (pivots: ${[...pivots].join(' ') || 'none'}${loose.length ? '; no parts: ' + loose.join(' ') : ''}${fake.length ? '; wrong pivots: ' + fake.join(' ') : ''})`);
  if (CREEPS.includes(id)) {
    const v = r.variants && r.variants.empowered;
    let etris = 0;
    const verr = Array.isArray(v) && v.length ? (() => { try { etris = buildRecipe(r, { rig: def, variant: 'empowered' }).mesh.indices.length / 3; return etris > 2000 ? [`${etris} triangles, over the creep budget of 2000`] : []; } catch (e) { return [e.message]; } })() : ['no empowered variant'];
    check(!verr.length, `${id}: empowered variant (${Array.isArray(v) ? v.map((o) => o.name).join(', ') : 'none'}; ${etris} triangles)${verr.length ? ': ' + verr.join('; ') : ''}`);
  }
  if (GLOWS.includes(id)) {
    const ls = r.lights || [];
    check(ls.length > 0 && ls.every((l) => l.steps >= 3 && l.steps <= 4 && r.sockets[l.socket]), `${id}: stepped light (${ls.map((l) => `${l.color} r${l.radius} ${l.steps} steps on ${l.socket}`).join(', ') || 'none'})`);
  }
}
if (RECIPES.kilnguard && (!ONLY || ONLY.includes('kilnguard'))) {
  // the emblem: a swept arc around the shield centre that leaves a gap (a broken ring, no face dots)
  const e = RECIPES.kilnguard.parts.find((p) => p.name === 'emblem');
  let span = 0;
  if (e && e.op === 'sweep') {
    const a = e.path.map((q) => Math.atan2(q[1], q[0]));
    for (let i = 1; i < a.length; i++) { let d = a[i] - a[i - 1]; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; span += d; }
    span = Math.abs(span) * 180 / Math.PI;
  }
  const dots = RECIPES.kilnguard.parts.filter((p) => /emblem/i.test(p.name) && p !== e);
  check(e && span > 240 && span < 340 && !dots.length, `kilnguard: shield emblem is one broken ring (arc ${span.toFixed(0)} deg, gap ${(360 - span).toFixed(0)} deg, other emblem parts ${dots.length})`);
}
if (RECIPES.sporecaster && (!ONLY || ONLY.includes('sporecaster'))) {
  const r = RECIPES.sporecaster, spots = r.parts.filter((p) => /^spot/.test(p.name));
  check(spots.length >= 6 && spots.every((p) => p.color.toLowerCase() === '#c8b0ff'), `sporecaster: ${spots.length} cap spots, all lilac #c8b0ff`);
  check(!r.parts.some((p) => /halo|glow ?ring/i.test(p.name)) && (r.lights || []).every((l) => l.color.toLowerCase() === '#b07aff'), 'sporecaster: no halo parts; spore light #b07aff');
}
if (RECIPES.cindermaw && (!ONLY || ONLY.includes('cindermaw'))) {
  const sh = RECIPES.cindermaw.parts.filter((p) => /shard/i.test(p.name));
  check(sh.length === 1 && sh[0].op === 'sweep' && sh[0].bone === 'shard', `cindermaw: one curved crown shard (${sh.map((p) => `${p.name} ${p.op} on ${p.bone}`).join(', ')})`);
}

// ---------- 4: no part separation at joints in any clip (method of qa/hollow-crown/heroes-models.e2e.mjs) ----------
function skinPoint(S, b, x, y, z, out) {
  const o = b * 12;
  out[0] = S[o] * x + S[o + 1] * y + S[o + 2] * z + S[o + 3];
  out[1] = S[o + 4] * x + S[o + 5] * y + S[o + 6] * z + S[o + 7];
  out[2] = S[o + 8] * x + S[o + 9] * y + S[o + 10] * z + S[o + 11];
  return out;
}
// Surface samples of each bone's parts at rest (at most `step` apart) and per part its face planes.
function boneSamples(built, step) {
  const m = built.mesh, P = m.positions, I = m.indices, byBone = new Map();
  for (const part of built.parts) {
    const b = part.boneIndex, pts = [], planes = [];
    for (let t = part.first; t < part.first + part.count; t += 3) {
      const a = I[t] * 3, c = I[t + 1] * 3, d = I[t + 2] * 3;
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
// Partner of each bone with parts: the nearest ancestor with parts (from the root: spine or chest).
function partners(def, has, exempt) {
  const J = def.rig.joints, idx = def.index, par = (n) => J[idx[n]].parent;
  const out = new Map();
  for (const j of J) {
    const b = idx[j.name];
    if (!has.has(b) || exempt.has(j.name)) continue;
    let p = j.parent, found = null;
    while (p != null) { if (has.has(idx[p])) { found = idx[p]; break; } p = par(p); }
    if (found == null) for (const n of ['spine', 'chest']) if (n !== j.name && idx[n] != null && has.has(idx[n])) { found = idx[n]; break; }
    if (found == null) continue;
    out.set(b, [found]);
  }
  return out;
}
function insideRest(planes, x, y, z) {
  for (let k = 0; k < planes.length; k += 4) if (planes[k] * x + planes[k + 1] * y + planes[k + 2] * z - planes[k + 3] > 1e-6) return false;
  return planes.length > 0;
}
function invRow(S, b, out) {
  const o = b * 12;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out[r * 4 + c] = S[o + c * 4 + r];
  for (let r = 0; r < 3; r++) out[r * 4 + 3] = -(out[r * 4] * S[o + 3] + out[r * 4 + 1] * S[o + 7] + out[r * 4 + 2] * S[o + 11]);
  return out;
}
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
    const rx = inv[0] * p[0] + inv[1] * p[1] + inv[2] * p[2] + inv[3], ry = inv[4] * p[0] + inv[5] * p[1] + inv[6] * p[2] + inv[7], rz = inv[8] * p[0] + inv[9] * p[1] + inv[10] * p[2] + inv[11];
    for (const qp of qparts) if (insideRest(qp.planes, rx, ry, rz)) return 0;
  }
  return best;
}
for (const id of ids) {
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

// ---------- 5, 6: browser compare ----------
// Runs in the page: builds the recipe at its rest (sheet) pose, renders each reference view and the
// game camera with tools/model.js, and measures them.
async function pageMeasure({ url, variant, side }) {
  const M = await import('/hollow-crown/tools/model.js');
  const { buildRecipe } = await import('/hollow-crown/engine/mesh/index.js');
  const A = await import('/hollow-crown/engine/anim/index.js');
  const { hex } = await import('/hollow-crown/engine/core/index.js');
  const recipe = (await import(url)).default;
  const [set, unit] = recipe.rig.split('#');
  const def = A.loadPoseTables(await (await fetch(`/hollow-crown/game/content/anim/${set}.json`)).json()).units[unit];
  const rest = buildRecipe(recipe, { rig: def });
  // ref.pose: the sheet's pose as local joint turns in degrees ({ joint: [x, y, z] }, Y-X-Z order), and
  // ref.poses[view] changes on top of it for one view (each sheet view is drawn on its own); the mesh is
  // skinned to it for the sheet views only (the game camera uses the rest pose).
  const { q4 } = await import('/hollow-crown/engine/core/index.js');
  const posed = (pose) => {
    if (!pose || !Object.keys(pose).length) return rest;
    const rig = A.createRig(def), d = Math.PI / 180, q = [0, 0, 0, 1];
    for (const [j, e] of Object.entries(pose)) { const i = rig.index(j); if (i < 0) continue; q4.fromEuler(q, e[0] * d, e[1] * d, e[2] * d); rig.local.set(q, i * 4); }
    const S = rig.solve(), m = rest.mesh, P = new Float32Array(m.positions.length), N = new Float32Array(m.normals.length);
    for (let v = 0; v < P.length / 3; v++) {
      const ba = m.attrs[v * 4 + 1], bb = m.attrs[v * 4 + 2], w = m.attrs[v * 4 + 3] / 255;
      for (let k = 0; k < 3; k++) {
        const pa = (b, x, y, z, t) => S[b * 12 + k * 4] * x + S[b * 12 + k * 4 + 1] * y + S[b * 12 + k * 4 + 2] * z + (t ? S[b * 12 + k * 4 + 3] : 0);
        const x = m.positions[v * 3], y = m.positions[v * 3 + 1], z = m.positions[v * 3 + 2], nx = m.normals[v * 3], ny = m.normals[v * 3 + 1], nz = m.normals[v * 3 + 2];
        P[v * 3 + k] = (1 - w) * pa(ba, x, y, z, 1) + w * pa(bb, x, y, z, 1);
        N[v * 3 + k] = (1 - w) * pa(ba, nx, ny, nz, 0) + w * pa(bb, nx, ny, nz, 0);
      }
    }
    return { ...rest, mesh: { ...m, positions: P, normals: N } };
  };
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
  const prev = window.__g2bPrev || (window.__g2bPrev = M.createPreview(canvas));
  const bg = hex((recipe.ref && recipe.ref.bg) || '#2e3142').map((v) => Math.round(v * 255));
  const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = '/_refs/' + (recipe.ref.dir || 'locked') + '/' + recipe.ref.file; });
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
  const pal = recipe.palette, homes = M.partHomes(recipe, rest), px = recipe.ref.px || 3;
  const views = {};
  if (!variant) for (const view of M.VIEWS) {
    const rect = recipe.ref.views[view];
    if (!rect || !img) continue;
    const yaw = (recipe.ref.yaw && recipe.ref.yaw[view]) ?? M.DEFAULT_YAW[view], pitch = recipe.ref.pitch ?? 10;
    const built = posed({ ...(recipe.ref.pose || {}), ...((recipe.ref.poses || {})[view] || {}) });
    const r = prev.render(built, { yaw, pitch, height: Math.round(rect[3] / px), mood: M.moodState('studio'), lights: true, hidden: new Set(recipe.ref.hide || []) });
    const ours = M.composite(r, { bg, palette: pal, homes });
    const c = document.createElement('canvas'); c.width = rect[2]; c.height = rect[3];
    const g = c.getContext('2d', { willReadFrequently: true });
    const mir = recipe.ref.mirror === true || (Array.isArray(recipe.ref.mirror) && recipe.ref.mirror.includes(view));
    if (mir) { g.translate(rect[2], 0); g.scale(-1, 1); }
    g.drawImage(img, rect[0], rect[1], rect[2], rect[3], 0, 0, rect[2], rect[3]);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = `rgb(${bg[0]},${bg[1]},${bg[2]})`;
    for (const q of recipe.ref.ignore || []) {
      const x = mir ? rect[0] + rect[2] - (q[0] + q[2]) : q[0] - rect[0];
      g.fillRect(x, q[1] - rect[1], q[2], q[3]);
    }
    const ref = { w: rect[2], h: rect[3], rgba: g.getImageData(0, 0, rect[2], rect[3]).data };
    const refMask = M.objectMask(ref.rgba, ref.w, ref.h, { tol: recipe.ref.tol || 18 });
    const ourMask = M.objectMask(ours.rgba, ours.w, ours.h, { bg });
    const io = M.silhouetteIoU(ourMask, ours.w, ours.h, refMask, ref.w, ref.h);
    const fit = M.paletteFit(ours.raw, ours.cover, pal);
    const sa = M.signatureColor(ours.rgba, ours.cover, pal), sb = M.signatureColor(ref.rgba, refMask, pal);
    const sig = Math.hypot(sa.lab[0] - sb.lab[0], sa.lab[1] - sb.lab[1], sa.lab[2] - sb.lab[2]);
    const diff = new Uint8ClampedArray(io.W * io.H * 4);
    for (let i = 0; i < io.W * io.H; i++) diff.set(io.a[i] && io.b[i] ? [95, 216, 95, 255] : io.a[i] ? [255, 75, 75, 255] : io.b[i] ? [74, 138, 255, 255] : [20, 16, 24, 255], i * 4);
    const refShow = new Uint8ClampedArray(ref.rgba);
    views[view] = { iou: io.iou, fit, sig, sigKey: sa.key, refKey: sb.key, outline: M.outlineShare(ours.rgba, ourMask, ours.w, ours.h, bg),
      png: toPng([ours, { w: ref.w, h: ref.h, rgba: refShow }, { w: io.W, h: io.H, rgba: diff }]) };
  }
  // game camera: pitch 50, 14 px a tile, the recipe display height; the boss also from the side
  const gb = variant ? buildRecipe(recipe, { rig: def, variant }) : rest;
  const scale = gb.displayScale;
  const measure = (yaw) => {
    const r = prev.render(gb, { yaw, pitch: 50, scale, pxPerUnit: 14, margin: 2, mood: M.moodState('dusk'), lights: true, lightScale: 1 });
    const gi = M.composite(r, { bg: [36, 28, 52], palette: pal, homes: M.partHomes(recipe, gb) });
    let top = gi.h, bottom = -1, left = gi.w, right = -1;
    for (let y = 0; y < gi.h; y++) for (let x = 0; x < gi.w; x++) if (gi.cover[y * gi.w + x]) { top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x); }
    return { gi, height: bottom - top + 1, width: right - left + 1 };
  };
  const front = measure(0), sideV = side ? measure(90) : null;
  return { views, height: front.height, width: front.width, length: sideV ? sideV.width : null,
    game: toPng(sideV ? [front.gi, sideV.gi] : [front.gi], Math.max(front.gi.h, sideV ? sideV.gi.h : 0) * 6), tris: gb.mesh.indices.length / 3 };
}

// Game-camera heights of a creep over every pose step of idle, walk and attack (feet not planted).
async function clipHeights({ url, variant }) {
  const M = await import('/hollow-crown/tools/model.js');
  const { buildRecipe } = await import('/hollow-crown/engine/mesh/index.js');
  const A = await import('/hollow-crown/engine/anim/index.js');
  const recipe = (await import(url)).default;
  const [set, unit] = recipe.rig.split('#');
  const def = A.loadPoseTables(await (await fetch(`/hollow-crown/game/content/anim/${set}.json`)).json()).units[unit];
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
  const prev = window.__g2bPrev || (window.__g2bPrev = M.createPreview(canvas));
  const rest = buildRecipe(recipe, { rig: def, variant: variant || undefined });
  const skin = (S) => {
    const m = rest.mesh, P = new Float32Array(m.positions.length);
    for (let v = 0; v < P.length / 3; v++) {
      const ba = m.attrs[v * 4 + 1], bb = m.attrs[v * 4 + 2], w = m.attrs[v * 4 + 3] / 255, x = m.positions[v * 3], y = m.positions[v * 3 + 1], z = m.positions[v * 3 + 2];
      for (let k = 0; k < 3; k++) {
        const pa = (b) => S[b * 12 + k * 4] * x + S[b * 12 + k * 4 + 1] * y + S[b * 12 + k * 4 + 2] * z + S[b * 12 + k * 4 + 3];
        P[v * 3 + k] = (1 - w) * pa(ba) + w * pa(bb);
      }
    }
    return { ...rest, mesh: { ...m, positions: P } };
  };
  const height = (b) => {
    const r = prev.render(b, { yaw: 0, pitch: 50, scale: rest.displayScale, pxPerUnit: 14, margin: 2, mood: M.moodState('dusk'), lights: true, lightScale: 1 });
    const gi = M.composite(r, { bg: [36, 28, 52], palette: recipe.palette, homes: null });
    let top = gi.h, bottom = -1;
    for (let y = 0; y < gi.h; y++) for (let x = 0; x < gi.w; x++) if (gi.cover[y * gi.w + x]) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
    return bottom - top + 1;
  };
  const out = {};
  for (const c of ['idle', 'walk', 'attack']) {
    const clip = def.clips[c];
    if (!clip) continue;
    const rig = A.createRig(def), an = A.createAnimator(rig, def.clips, { feet: false });
    an.play(c, { fade: 0, loop: false });
    const hz = def.poseHz || 12, n = Math.ceil(clip.length * hz), hs = [];
    for (let f = 0; f <= n; f++) { an.update(f === 0 ? 0 : 1 / hz, { place: { x: 0, z: 0, yaw: 0, scale: rest.displayScale }, plant: false }); hs.push(height(skin(rig.solve()))); }
    out[c] = [Math.min(...hs), Math.max(...hs)];
  }
  return out;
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
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${url}/hollow-crown/tools/index.html`);
    for (const id of ids) {
      const rc = RECIPES[id], file = `/hollow-crown/game/content/models/units/${id}.js`;
      const res = await page.evaluate(pageMeasure, { url: file, variant: null, side: id === 'cindermaw' });
      const save = (name, d) => fs.writeFileSync(path.join(OUT, name), Buffer.from(d.split(',')[1], 'base64'));
      save(`${id}-game.png`, res.game);
      const locked = rc.ref.locked !== false;
      rows[id] = { tris: res.tris, height: res.height, width: res.width, length: res.length, locked, views: {} };
      for (const [view, v] of Object.entries(res.views)) {
        save(`${id}-${view}.png`, v.png);
        rows[id].views[view] = { iou: +v.iou.toFixed(3), fit: +v.fit.toFixed(3), signature: +v.sig.toFixed(3), sigKey: v.sigKey, refKey: v.refKey, outline: +v.outline.toFixed(3) };
        const msg = `${id} ${view}: IoU ${v.iou.toFixed(3)} (pass ${IOU_PASS}), palette fit ${(v.fit * 100).toFixed(1)}%, signature ${v.sig.toFixed(3)} (${v.sigKey} vs ${v.refKey}), outline ${(v.outline * 100).toFixed(0)}%`;
        if (locked) check(v.iou >= IOU_PASS && v.fit >= FIT_PASS && v.sig < SIG_PASS, msg);
        else check(v.fit >= FIT_PASS, msg + ' [sheet not locked: IoU and signature reported only]');
      }
      check(Object.keys(res.views).length > 0, `${id}: reference views measured (${Object.keys(res.views).join(' ')})`);
      if (id === 'cindermaw') check(res.length >= BOSS_LENGTH[0] && res.length <= BOSS_LENGTH[1], `${id}: game camera ${res.length} px long from the side (target ${BOSS_LENGTH.join(' to ')}), ${res.height} px tall from the front, ${res.tris} triangles`);
      else {
        const band = BAND[SIZE[id]];
        check(res.height >= band[0] && res.height <= band[1], `${id}: game camera ${res.height} px tall, ${res.width} px wide (target ${band.join(' to ')}), ${res.tris} triangles`);
      }
      if (CREEPS.includes(id)) {
        const e = await page.evaluate(pageMeasure, { url: file, variant: 'empowered', side: false });
        save(`${id}-empowered-game.png`, e.game);
        const band = BAND[SIZE[id]];
        rows[id].empowered = { height: e.height, width: e.width, tris: e.tris };
        check(e.height >= band[0] && e.height <= band[1], `${id} empowered: game camera ${e.height} px tall (target ${band.join(' to ')}), ${e.tris} triangles`);
      }
      if (SIZE[id] === 'small') for (const variant of [null, ...(CREEPS.includes(id) ? ['empowered'] : [])]) {
        const h = await page.evaluate(clipHeights, { url: file, variant });
        const top = Math.max(...Object.values(h).map((v) => v[1])), low = Math.min(...['idle', 'attack'].filter((c) => h[c]).map((c) => h[c][0]));
        (rows[id].clips || (rows[id].clips = {}))[variant || 'base'] = h;
        check(top <= BAND.small[1] && low >= BAND.small[0], `${id}${variant ? ' ' + variant : ''}: heights over the clips ${Object.entries(h).map(([c, v]) => `${c} ${v[0]}-${v[1]}`).join(', ')} px (tallest at most ${BAND.small[1]}, idle and attack at least ${BAND.small[0]})`);
      }
    }
    check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  } finally {
    await browser.close();
    server.close();
  }
  if (!ONLY) fs.writeFileSync(path.join(OUT, 'metrics.json'), JSON.stringify({ date: new Date().toISOString(), units: rows }, null, 1));
  console.log(`wrote ${path.relative(ROOT, OUT)}/`);
}

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
