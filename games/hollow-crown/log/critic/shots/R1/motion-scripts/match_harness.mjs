// CR-motion R1: run the real match (game/view/match.js: sim, G3 rules, G4 bots) through the game's own
// mirror (view/mirror.js) and scene view (view/scene.js) with the G2 recipe models, in node. The fake
// renderer only records the bone rows the view writes. Nothing in the game is changed.
import fs from 'node:fs';
export const ROOT = '/home/user/rouge-warden';
const PUB = ROOT + '/public/hollow-crown';
globalThis.performance ??= { now: () => Date.now() };
export const A = await import(PUB + '/engine/anim/index.js');
const V = await import(PUB + '/game/view/scene.js');
const { createMatch } = await import(PUB + '/game/view/match.js');
const { createMirror } = await import(PUB + '/game/view/mirror.js');
export const { CONFIG } = await import(PUB + '/engine/core/index.js');
const { buildRecipe } = await import(PUB + '/engine/mesh/index.js');
const { DISPLAY_HEIGHT } = await import(PUB + '/game/content/scale.js');
const H = await import(PUB + '/game/content/models/heroes/index.js');
const U = await import(PUB + '/game/content/models/units/index.js');
const S = await import(PUB + '/game/content/models/structures/index.js');
const dir = PUB + '/game/content/anim/';
const idx = JSON.parse(fs.readFileSync(dir + 'index.json', 'utf8'));
export const TABLES = A.mergeTables(idx.files.map((f) => A.loadPoseTables(JSON.parse(fs.readFileSync(dir + f, 'utf8'))))).units;
export const MODELS = { recipes: { ...H.RECIPES, ...U.RECIPES, ...S.RECIPES }, build: buildRecipe, displayHeight: (id) => DISPLAY_HEIGHT[id] ?? null, structureLights: S.structureLights, stageFor: S.stageFor, lod: () => 1 };
export const LEVEL = fs.readFileSync(PUB + '/game/content/map/ardenmere.json', 'utf8');
export const PX = 14;

export function fakeRenderer() {
  const rows = []; let used = 0, nid = 1;
  return { rows, resetRows() { used = 0; }, uploadMesh() { return nid++; }, boneRow() { return used < 512 ? used++ : -1; },
    writeBones(row, m) { rows[row] = Float32Array.from(m); }, submit() {}, addLights() {}, drawEffects() {}, quality: 'low' };
}

// opts: seed, hero, side, fps, fromTick (fast-forward without drawing), seconds (drawn), onFrame, onTick, team (view team)
export function runMatch(opts = {}) {
  const m = createMatch({ level: JSON.parse(LEVEL), seed: opts.seed ?? 1, side: opts.side || 'emberhold', hero: opts.hero || 'brannoc', difficulty: 'normal', size: 5, playerBot: true });
  const mirror = createMirror(m.ctx, { team: opts.team ?? m.player.team });
  // see everything: the critic wants every unit (fog off): team stays, but we patch seen after sync
  const R = fakeRenderer();
  const view = V.createSceneView(R, {});
  view.setAnimTables(TABLES);
  view.setModels(opts.models === false ? null : MODELS);
  view.setWorld(mirror);
  const simEv = [];
  m.ctx.events.on('*', (e, type) => { if (opts.onSim) opts.onSim(e, type, m.ctx.tick); });
  const animEv = [];
  view.onAnimEvent((i, e, x, z) => animEv.push({ tick: m.ctx.tick, i, id: mirror.f.simId[i], name: e.name, clip: e.clip, t: e.t }));
  const fps = opts.fps ?? 60, fdt = 1 / fps, dt = CONFIG.dt;
  const from = opts.fromTick ?? 0;
  while (m.ctx.tick < from && m.step()) mirror.sync();
  const all = () => { if (opts.seeAll) { const f = mirror.f; const w = m.ctx.world; for (let k = 0; k < w.count; k++) { const i = w.live[k]; if (f.simId[i] === w.id(i) && !w.f.dead[i] && f.kind[i]) f.alive[i] = 1; } } };
  mirror.sync(); all();
  const frames = Math.round((opts.seconds ?? 10) * fps);
  let acc = 0, time = 0;
  const rigs = new Map();
  for (let n = 0; n < frames; n++) {
    acc += fdt; time += fdt;
    while (acc >= dt - 1e-7) { if (!m.step()) break; mirror.sync(); all(); if (opts.onTick) opts.onTick(m, mirror); acc -= dt; }
    if (acc < 0) acc = 0;
    const alpha = Math.min(1, acc / dt);
    R.resetRows(); R.rows.length = 0;
    view.draw(alpha, { dt: n === 0 ? 0 : fdt, tick: m.ctx.tick });
    const f = mirror.f; let row = 0; const units = [];
    for (let i = 0; i < mirror.count; i++) {
      if (!f.alive[i]) continue;
      const a = view.animOf(i);
      if (!a) continue;
      const def = TABLES[a.unit];
      let rr = rigs.get(a.unit); if (!rr) { rr = A.createRig(def); rigs.set(a.unit, rr); }
      const skin = R.rows[row++];
      units.push({ i, simId: f.simId[i], a, def, skin, rest: rr.rest, x: a.x, z: a.z, yaw: a.yaw, scale: a.scale, rig: rr, kind: f.kind[i] });
    }
    if (opts.onFrame) opts.onFrame({ n, time, tick: m.ctx.tick, alpha, units, m, mirror, view, fdt, animEv });
  }
  return { m, mirror, view, animEv };
}
export function jointWorld(u, j, out = new Float64Array(3)) {
  const Sk = u.skin, o = j * 12, R = u.rest;
  const rx = R[o + 3], ry = R[o + 7], rz = R[o + 11];
  const mx = Sk[o] * rx + Sk[o + 1] * ry + Sk[o + 2] * rz + Sk[o + 3];
  const my = Sk[o + 4] * rx + Sk[o + 5] * ry + Sk[o + 6] * rz + Sk[o + 7];
  const mz = Sk[o + 8] * rx + Sk[o + 9] * ry + Sk[o + 10] * rz + Sk[o + 11];
  const c = Math.cos(u.yaw), n = Math.sin(u.yaw), k = u.scale;
  out[0] = u.x + (c * mx + n * mz) * k; out[1] = my * k; out[2] = u.z + (-n * mx + c * mz) * k;
  return out;
}
