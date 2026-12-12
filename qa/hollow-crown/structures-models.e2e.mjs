// Structure model checks (package G2c, BUILD_PLAN "G2c Structure models").
// Run: node qa/hollow-crown/structures-models.e2e.mjs
// Node part (pure engine code):
//   1. Fourteen recipes (Watch, Keep, Gate, Spire, Crownstone, fountain, shop for both factions), keyed by
//      the model names of content/structures.js, pass validateRecipe within the structure budget (12k
//      triangles) at every damage stage (100, 66, 33, 0) and with the Hold Fast shell variant.
//      Each stage changes the mesh; the Crownstones' four stages each differ.
//   2. Lights: every glowing structure has stepped lights (3 or 4 steps). The Hearthstone is the
//      strongest warm light (#ffd27a, radius 14, 4 steps) and the Bloomstone the strongest cool light
//      (#5ff2e0, radius 14, 4 steps). Lights dim per stage and are gone at 0.
//   3. The Emberhold Watch, Keep and Spire brazier beam: no beam lights by day or dusk (nightness up to
//      0.5), beam pools at night that turn with time. Veilwood pods pulse: the Watch has one pod, the
//      Keep two, each pod with a pulsing teal light. The Bloomstone shard is lifted about one tile.
//   4. The Gate arch runs along the lane: the arch opening is open from front (+Z) to back (-Z).
// Browser part (SwiftShader, under games/hollow-crown/tools/serve.mjs, with the model viewer's preview
// renderer and metric code from tools/model.js, the same code compare.mjs uses):
//   5. Silhouette IoU against each reference view, at least 0.85 on locked images (also the Hearthstone
//      damage stages against emb-heart-stages); palette fit at least 90%; outline at least 95%.
//      Recipes with `ref.locked: false` (Veilwood towers, Gate, Bloomstone: no locked image) report IoU only.
//      The reference mask is the background key of the crop; `ref.ignore` rects are painted over first,
//      and `keep` (rects [x, y, w, h], ellipses { e: [cx, cy, rx, ry] } and polygons { p: [[x, y], ...] }, sheet
//      px) limits it to the building where a light pool, paving or figures on the ground touch it. With
//      `solid: true` the keep shapes are a hand-traced silhouette and are the whole reference mask.
//   6. Game camera (50 deg, 14 px a tile, recipe display height): Watches, Keeps and Spires 55 to 70 px
//      tall; Crownstones about 90 (their recipe screenHeight, 85 to 95). A recipe screenHeight wins over the
//      kind band; null means no target.
//   7. Hearthstone pool: stepped rings counted along rays out from the plinth on a flat ground in our render
//      of the Hearthstone light (game camera, raw bands): 4 steps, as the 4-step pool of emb-heart
//      (LOCKED.md). The painted bands of emb-heart are counted the same way and reported (the image model
//      softens some steps into two bands).
// Env: ONLY=watch-emberhold,... runs some recipes; OUT=<dir> for the PNGs (default log/shots/g2c); NOBROWSER=1.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUB = path.join(ROOT, 'public/hollow-crown');
const imp = (p) => import(pathToFileURL(path.join(PUB, p)).href);
const { buildRecipe, validateRecipe } = await imp('engine/mesh/index.js');
const { RECIPES, IDS, STAGES, stageFor, structureLights } = await imp('game/content/models/structures/index.js');
const { STRUCTURES, STRUCTURE_IDS } = await imp('game/content/structures.js');

const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const OUT = path.resolve(process.env.OUT || path.join(ROOT, 'games/hollow-crown/log/shots/g2c'));
const IOU_PASS = 0.85, FIT_PASS = 0.9, OUTLINE_PASS = 0.95;
const TOWER_BAND = [55, 70], CROWN_BAND = [81, 99];
const TOWERS = ['watch', 'keep', 'spire'];
let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) failed++; };
const note = (msg) => console.log(`     ${msg}`);
const kindOf = (id) => id.split('-')[0], factionOf = (id) => id.split('-')[1];

// ---------- 1: recipes, stages, Hold Fast ----------
const want = [];
for (const s of STRUCTURE_IDS) for (const f of ['emberhold', 'veilwood']) want.push(STRUCTURES[s].models[f]);
check(want.every((id) => RECIPES[id]) && IDS.length === want.length, `${want.length} structure recipes keyed by the STRUCTURES model names (missing: ${want.filter((id) => !RECIPES[id]).join(' ') || 'none'})`);
const ids = IDS.filter((id) => !ONLY || ONLY.includes(id));
const sigOf = (b) => `${b.mesh.indices.length}:${b.parts.map((p) => p.name + p.count).join(',')}`;
for (const id of ids) {
  const r = RECIPES[id];
  const errs = validateRecipe(r);
  check(r.kind === 'structure' && errs.length === 0, `${id}: kind ${r.kind}, validateRecipe ${errs.length ? errs.join('; ') : 'ok'} (${buildRecipe(r).mesh.indices.length / 3} triangles)`);
  const keys = Object.keys(r.stages || {}).map(Number).sort((a, b) => b - a);
  const tri = {}, sig = {}, bad = [];
  for (const st of STAGES) {
    try { const b = buildRecipe(r, { stage: st === 100 ? null : st }); tri[st] = b.mesh.indices.length / 3; sig[st] = sigOf(b); if (tri[st] > 12000) bad.push(`stage ${st} ${tri[st]} triangles`); } catch (e) { bad.push(`stage ${st}: ${e.message}`); }
  }
  const differ = STAGES.filter((st) => st !== 100).every((st) => sig[st] && sig[st] !== sig[100]);
  check(keys.join(',') === '66,33,0' && differ && !bad.length, `${id}: stages ${keys.join(', ')} each change the mesh (${STAGES.map((st) => `${st}: ${tri[st]}`).join(', ')} triangles)${bad.length ? ': ' + bad.join('; ') : ''}`);
  if (kindOf(id) === 'crownstone') check(new Set(STAGES.map((st) => sig[st])).size === 4, `${id}: four distinct damage stages`);
  const hf = r.variants && r.variants.holdFast;
  let hft = 0, herr = '';
  try { hft = buildRecipe(r, { variant: 'holdFast' }).mesh.indices.length / 3; } catch (e) { herr = e.message; }
  check(Array.isArray(hf) && hf.length > 0 && !herr && hft <= 12000 && hft > tri[100], `${id}: Hold Fast shell variant (${Array.isArray(hf) ? hf.length : 0} parts, ${hft} triangles)${herr ? ': ' + herr : ''}`);
}

// ---------- 2: lights ----------
for (const id of ids) {
  const r = RECIPES[id], ls = r.lights || [];
  check(ls.length > 0 && ls.every((l) => l.steps >= 3 && l.steps <= 4 && (!l.socket || r.sockets[l.socket])), `${id}: stepped lights (${ls.map((l) => `${l.color} r${l.radius}/${l.steps}${l.pulse ? ' pulse' : ''}${l.flicker ? ' flicker' : ''}`).join(', ')})`);
  const b = buildRecipe(r), base = structureLights(r, b, { stage: 100 }).map((l) => l.intensity);
  const at66 = structureLights(r, b, { stage: 66 }).map((l) => l.intensity), at0 = structureLights(r, b, { stage: 0, nightness: 1 }).length;
  check(at66.every((v, i) => v < base[i]) && at0 === 0, `${id}: lights dim at 66 (${base[0]} -> ${at66[0]}) and die at 0 (${at0} lights)`);
}
for (const [id, color, warm] of [['crownstone-emberhold', '#ffd27a', true], ['crownstone-veilwood', '#5ff2e0', false]]) {
  if (!ids.includes(id)) continue;
  const top = RECIPES[id].lights[0];
  let strongest = true;
  // the two Crownstones are mirrors: each must beat every other structure light
  for (const o of IDS) if (o !== id && !o.startsWith('crownstone-')) for (const l of RECIPES[o].lights || []) if (l.radius >= top.radius) strongest = false;
  check(top.color.toLowerCase() === color && top.radius === 14 && top.steps === 4 && strongest, `${id}: main light ${top.color} radius ${top.radius} with ${top.steps} steps, the strongest ${warm ? 'warm' : 'cool'} light of the structures`);
}

// ---------- 3: beam, pods, Bloomstone lift ----------
for (const t of TOWERS) {
  const id = `${t}-emberhold`;
  if (!ids.includes(id)) continue;
  const r = RECIPES[id], b = buildRecipe(r);
  const count = (o) => structureLights(r, b, o).filter((l) => l.beam).length;
  const day = count({ nightness: 0, t: 3 }), dusk = count({ nightness: 0.5, t: 3 }), night = count({ nightness: 1, t: 3 });
  const p1 = structureLights(r, b, { nightness: 1, t: 1 }).filter((l) => l.beam).map((l) => [...l.at]);
  const p2 = structureLights(r, b, { nightness: 1, t: 1 + r.beam.period / 4 }).filter((l) => l.beam).map((l) => [...l.at]);
  const turn = p1.length ? ((((Math.atan2(p2[0][2], p2[0][0]) - Math.atan2(p1[0][2], p1[0][0])) * 180) / Math.PI) % 360 + 360) % 360 : 0;
  check(r.beam && day === 0 && dusk === 0 && night >= 3 && Math.abs(turn - 90) < 2,
    `${id}: brazier beam off by day and dusk (${day}, ${dusk} pools), ${night} pools at night, turns ${turn.toFixed(0)} deg in a quarter period (${r.beam ? r.beam.period : '?'} s)`);
}
for (const [t, n] of [['watch', 1], ['keep', 2]]) {
  const id = `${t}-veilwood`;
  if (!ids.includes(id)) continue;
  const r = RECIPES[id], pods = r.parts.filter((p) => /^pod\d*$/.test(p.name));
  const podLights = r.lights.filter((l) => /^pod/.test(l.socket || ''));
  check(pods.length === n && podLights.length === n && podLights.every((l) => l.pulse && l.color.toLowerCase() === '#5ff2e0') && pods.every((p) => p.emissive),
    `${id}: ${pods.length} glowing pod(s) (want ${n}), pod lights pulse: ${podLights.map((l) => `${l.color} every ${l.pulse} s`).join(', ')}`);
}
for (const id of ['spire-veilwood', 'gate-veilwood']) {
  if (!ids.includes(id)) continue;
  const ls = RECIPES[id].lights;
  check(ls.some((l) => l.pulse), `${id}: cool light pulses (${ls.filter((l) => l.pulse).map((l) => l.color).join(', ')})`);
}
if (ids.includes('crownstone-veilwood')) {
  const r = RECIPES['crownstone-veilwood'], b = buildRecipe(r);
  const sh = b.parts.find((p) => p.name === 'shard');
  let lo = Infinity;
  for (let k = sh.first; k < sh.first + sh.count; k++) lo = Math.min(lo, b.mesh.positions[b.mesh.indices[k] * 3 + 1]);
  const tiles = lo * b.displayScale;
  check(tiles >= 0.8 && tiles <= 1.6, `crownstone-veilwood: the shard is lifted ${tiles.toFixed(2)} tiles off the ground by the roots (want about 1)`);
}

// ---------- 4: the Gate arch runs along the lane ----------
for (const id of ['gate-emberhold', 'gate-veilwood']) {
  if (!ids.includes(id)) continue;
  const r = RECIPES[id], b = buildRecipe(r), P = b.mesh.positions, I = b.mesh.indices;
  const g = r.passage; // { w, h }: the lane opening, centred on x = 0, from z = +inf to -inf
  // any triangle crossing the box |x| < w/2 - 0.05, 0.05 < y < h - 0.05 blocks the passage
  let hits = 0;
  for (let k = 0; k < I.length; k += 3) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let j = 0; j < 3; j++) { const v = I[k + j] * 3; x0 = Math.min(x0, P[v]); x1 = Math.max(x1, P[v]); y0 = Math.min(y0, P[v + 1]); y1 = Math.max(y1, P[v + 1]); }
    if (x1 > -g.w / 2 + 0.05 && x0 < g.w / 2 - 0.05 && y1 > 0.15 && y0 < g.h - 0.05) hits++;
  }
  const zs = []; for (let v = 0; v < P.length; v += 3) zs.push(P[v + 2]);
  const depth = Math.max(...zs) - Math.min(...zs);
  check(g && hits === 0 && depth > 1, `${id}: the arch opening (${g ? `${g.w} x ${g.h}` : '?'} model units) is clear from front to back through the ${depth.toFixed(1)} deep building (${hits} triangles inside)`);
}

// ---------- 5 to 7: browser ----------
async function pageMeasure({ url, stage, ringRef, json }) {
  const M = await import('/hollow-crown/tools/model.js');
  const { buildRecipe } = await import('/hollow-crown/engine/mesh/index.js');
  const { hex } = await import('/hollow-crown/engine/core/index.js');
  const recipe = json || (await import(url)).default;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
  const prev = window.__g2cPrev || (window.__g2cPrev = M.createPreview(canvas));
  const ref = recipe.ref;
  const imgs = {};
  const load = (file) => imgs[file] || (imgs[file] = new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = '/_refs/' + (ref.locked === false ? '' : 'locked/') + file; }));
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
  const st = stage === 100 ? null : stage;
  const built = buildRecipe(recipe, { stage: st });
  const pal = recipe.palette, homes = M.partHomes(recipe, built);
  // reference views for this stage: ref.views at 100, ref.stageViews[stage] for the damage stages
  const sv = stage === 100 ? ref.views : (ref.stageViews && ref.stageViews[stage] ? { [`stage${stage}`]: ref.stageViews[stage] } : {});
  const views = {};
  for (const [view, spec] of Object.entries(sv || {})) {
    const file = spec.file || ref.file, rect = spec.rect || spec, img = await load(file);
    if (!img) { views[view] = { missing: file }; continue; }
    // bg: the sheet background (fills `ignore`); ours is drawn on a mid slate so the outline test is fair on
    // the near-black sheets (the outline may not be lighter than the ground)
    const bg = hex(spec.bg || ref.bg || '#2e3142').map((v) => Math.round(v * 255)), obg = hex(ref.renderBg || '#2d3144').map((v) => Math.round(v * 255));
    const yaw = spec.yaw ?? ref.yaw ?? 0, pitch = spec.pitch ?? ref.pitch ?? 26, px = ref.px || 3;
    const r = prev.render(built, { yaw, pitch, height: Math.round(rect[3] / px), mood: M.moodState('studio'), lights: true });
    const ours = M.composite(r, { bg: obg, palette: pal, homes });
    const c = document.createElement('canvas'); c.width = rect[2]; c.height = rect[3];
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, rect[0], rect[1], rect[2], rect[3], 0, 0, rect[2], rect[3]);
    g.fillStyle = `rgb(${bg[0]},${bg[1]},${bg[2]})`;
    for (const q of spec.ignore || []) g.fillRect(q[0] - rect[0], q[1] - rect[1], q[2], q[3]);
    const refImg = { w: rect[2], h: rect[3], rgba: g.getImageData(0, 0, rect[2], rect[3]).data };
    let refMask = M.objectMask(refImg.rgba, refImg.w, refImg.h, { tol: spec.tol || ref.tol || 18 });
    if (spec.keep) {
      const inPoly = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
      const inKeep = (x, y) => spec.keep.some((k) => (k.e ? ((x - k.e[0]) / k.e[2]) ** 2 + ((y - k.e[1]) / k.e[3]) ** 2 <= 1 : k.p ? inPoly(k.p, x, y) : x >= k[0] && y >= k[1] && x < k[0] + k[2] && y < k[1] + k[3]));
      const m2 = new Uint8Array(refMask.length);
      // solid: the keep shapes are a hand-traced silhouette and are the mask by themselves (for sheets whose
      // dark parts match the vignetted background, like the dead Bloomstone cradle)
      for (let y = 0; y < refImg.h; y++) for (let x = 0; x < refImg.w; x++) { const i = y * refImg.w + x; m2[i] = (spec.solid || refMask[i]) && inKeep(x + rect[0], y + rect[1]) ? 1 : 0; }
      refMask = M.objectMask(m2.reduce((a, v, i) => { a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = v * 255; a[i * 4 + 3] = 255; return a; }, new Uint8ClampedArray(m2.length * 4)), refImg.w, refImg.h, { tol: 10, bg: [0, 0, 0] });
    }
    const ourMask = M.objectMask(ours.rgba, ours.w, ours.h, { bg: obg });
    const io = M.silhouetteIoU(ourMask, ours.w, ours.h, refMask, refImg.w, refImg.h);
    const fit = M.paletteFit(ours.raw, ours.cover, pal);
    const diff = new Uint8ClampedArray(io.W * io.H * 4);
    for (let i = 0; i < io.W * io.H; i++) diff.set(io.a[i] && io.b[i] ? [95, 216, 95, 255] : io.a[i] ? [255, 75, 75, 255] : io.b[i] ? [74, 138, 255, 255] : [20, 16, 24, 255], i * 4);
    views[view] = { iou: io.iou, fit, outline: M.outlineShare(ours.rgba, ourMask, ours.w, ours.h, obg),
      png: toPng([ours, refImg, { w: io.W, h: io.H, rgba: diff }]) };
  }
  // game camera: pitch 50, 14 px a tile, the recipe display height, dusk
  const scale = built.displayScale;
  const r = prev.render(built, { yaw: 0, pitch: 50, scale, pxPerUnit: 14, margin: 2, mood: M.moodState('dusk'), lights: true, lightScale: 1 / scale });
  const gi = M.composite(r, { bg: [36, 28, 52], palette: pal, homes });
  let top = gi.h, bottom = -1;
  for (let y = 0; y < gi.h; y++) for (let x = 0; x < gi.w; x++) if (gi.cover[y * gi.w + x]) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
  const out = { views, height: bottom - top + 1, width: gi.w, game: toPng([gi], gi.h * 3), tris: built.mesh.indices.length / 3 };

  // pool steps: count flat runs along rays out from a center; a run is at least `min` px long and differs
  // from the last run by more than `tol` (RGB distance). Stops at the background.
  const runs = (rgba, w, h, cx, cy, dx, dy, from, bgc, tol, min) => {
    let last = null, len = 0, count = 0, cur = null;
    for (let s = from; ; s++) {
      const x = Math.round(cx + dx * s), y = Math.round(cy + dy * s);
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      const i = (y * w + x) * 4, c = [rgba[i], rgba[i + 1], rgba[i + 2]];
      if (Math.hypot(c[0] - bgc[0], c[1] - bgc[1], c[2] - bgc[2]) <= tol) break;
      if (cur && Math.hypot(c[0] - cur[0], c[1] - cur[1], c[2] - cur[2]) <= tol) { len++; continue; }
      if (cur && len >= min && (!last || Math.hypot(cur[0] - last[0], cur[1] - last[1], cur[2] - last[2]) > tol)) { count++; last = cur; }
      cur = c; len = 1;
    }
    if (cur && len >= min && (!last || Math.hypot(cur[0] - last[0], cur[1] - last[1], cur[2] - last[2]) > tol)) count++;
    return count;
  };
  if (ringRef) {
    // reference: emb-heart, rays from the shard foot outward over the ground pool
    const img = await load(ringRef.file), c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data, bgc = ringRef.bg;
    out.refRings = ringRef.rays.map(([dx, dy, from]) => runs(d, img.width, img.height, ringRef.c[0], ringRef.c[1], dx, dy, from, bgc, 20, 4));
    // ours: the main light alone on a flat ground (game camera), raw bands without palette snap
    const ground = { name: 'testGround', op: 'box', size: [44, 0.04, 44], at: [0, -0.02, 0], color: '#151c33', material: 'stone' };
    const gb = buildRecipe({ ...recipe, parts: [...recipe.parts, ground] }, {});
    const main = gb.lights[0];
    const gr = prev.render({ ...gb, lights: [main] }, { yaw: 0, pitch: 50, scale, pxPerUnit: 14, margin: 2, mood: M.moodState('night'), lights: true, lightScale: 1 / scale });
    const gc = M.composite(gr, { bg: [0, 0, 0], palette: pal, snap: false, outlines: false });
    const P = [main.at[0], 0, main.at[2]], v = gr.vp;
    const cx = ((v[0] * P[0] + v[4] * P[1] + v[8] * P[2] + v[12]) * 0.5 + 0.5) * gr.w, cy = (1 - ((v[1] * P[0] + v[5] * P[1] + v[9] * P[2] + v[13]) * 0.5 + 0.5)) * gr.h;
    // the far ground (no light) is the stop color
    const far = [gc.raw[(2 * gc.w + 2) * 4], gc.raw[(2 * gc.w + 2) * 4 + 1], gc.raw[(2 * gc.w + 2) * 4 + 2]];
    // rays start just outside the plinth (ringRef.ours: its radius in model units) and run to the dark ground
    const from = Math.round(ringRef.ours * scale * 14) + 1;
    out.ourRings = [[1, 0], [-1, 0], [0.8, 0.45], [-0.8, 0.45]].map(([dx, dy]) => runs(gc.raw, gc.w, gc.h, cx, cy, dx, dy, from, far, 4, 2));
    out.pool = toPng([gc], gc.h);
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
    const save = (name, d) => fs.writeFileSync(path.join(OUT, name), Buffer.from(d.split(',')[1], 'base64'));
    for (const id of ids) {
      const rc = RECIPES[id], file = `/hollow-crown/game/content/models/structures/${id}.js`, locked = rc.ref.locked !== false;
      rows[id] = { locked, views: {} };
      const stages = rc.ref.stageViews ? STAGES : [100];
      for (const stage of stages) {
        const ringRef = id === 'crownstone-emberhold' && stage === 100 ? rc.ref.pool : null;
        const res = await page.evaluate(pageMeasure, { url: file, stage, ringRef });
        for (const [view, v] of Object.entries(res.views)) {
          if (v.missing) { check(false, `${id} ${view}: reference ${v.missing} not served`); continue; }
          save(`${id}-${view}.png`, v.png);
          rows[id].views[view] = { iou: +v.iou.toFixed(3), fit: +v.fit.toFixed(3), outline: +v.outline.toFixed(3) };
          const msg = `${id} ${view}: IoU ${v.iou.toFixed(3)} (pass ${IOU_PASS}), palette fit ${(v.fit * 100).toFixed(1)}%, outline ${(v.outline * 100).toFixed(1)}%`;
          if (locked) check(v.iou >= IOU_PASS && v.fit >= FIT_PASS && v.outline >= OUTLINE_PASS, msg);
          else check(v.fit >= FIT_PASS && v.outline >= OUTLINE_PASS, msg + ' [no locked image: IoU reported only]');
        }
        if (stage !== 100) continue;
        save(`${id}-game.png`, res.game);
        Object.assign(rows[id], { height: res.height, tris: res.tris });
        const k = kindOf(id);
        // a recipe's own screenHeight [min, max] wins; null means no target (Gates, fountains, shops)
        const own = RECIPES[id].screenHeight;
        const band = Array.isArray(own) ? own : own === null ? null : TOWERS.includes(k) ? TOWER_BAND : k === 'crownstone' ? CROWN_BAND : null;
        if (band) check(res.height >= band[0] && res.height <= band[1], `${id}: game camera ${res.height} px tall (target ${band.join(' to ')}${k === 'crownstone' ? ', about 90' : ''}), ${res.tris} triangles`);
        else note(`${id}: game camera ${res.height} px tall (no target), ${res.tris} triangles`);
        if (ringRef) {
          save(`${id}-pool.png`, res.pool);
          const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
          rows[id].pool = { ref: res.refRings, ours: res.ourRings };
          // the locked sheet is described as a 4-step pool (LOCKED.md); its painted bands are counted and
          // reported (soft edges add bands). Ours must show the 4 steps of the light on the ground.
          const top = RECIPES[id].lights[0];
          check(top.steps === 4 && res.ourRings.every((n) => n === 4), `${id}: Hearthstone pool, ${top.steps} steps in data, ours ${res.ourRings.join(' ')} rings past the plinth (want 4); emb-heart painted bands ${res.refRings.join(' ')} (median ${med(res.refRings)}, reported)`);
        }
      }
    }
    check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  } finally {
    await browser.close();
    server.close();
  }
  if (!ONLY) fs.writeFileSync(path.join(OUT, 'metrics.json'), JSON.stringify({ date: new Date().toISOString(), structures: rows }, null, 1));
  console.log(`wrote ${path.relative(ROOT, OUT)}/`);
}

// stageFor: the hp fraction picks the stage
check(stageFor(2000, 2000) === 100 && stageFor(1200, 2000) === 66 && stageFor(500, 2000) === 33 && stageFor(0, 2000) === 0, 'stageFor maps hp to 100, 66, 33, 0');
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
