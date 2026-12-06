// CR-motion R0b: run the game's own scene view (game/view/scene.js) in node with a recording renderer.
// The scene view, stand-in world, scenes and animators are the game's code, unchanged. The fake renderer
// only records the bone rows (skin matrices) that the view writes, so joint positions in the world can
// be measured per frame exactly as the game draws them.
import fs from 'node:fs';
export const ROOT = '/home/user/rouge-warden';
const PUB = ROOT + '/public/hollow-crown';
globalThis.performance ??= { now: () => Date.now() };
export const A = await import(PUB + '/engine/anim/index.js');
const V = await import(PUB + '/game/view/scene.js');
const SC = await import(PUB + '/game/view/scenes.js');
export const { CONFIG } = await import(PUB + '/engine/core/index.js');

const dir = PUB + '/game/content/anim/';
const idx = JSON.parse(fs.readFileSync(dir + 'index.json', 'utf8'));
export const TABLES = A.mergeTables(idx.files.map((f) => A.loadPoseTables(JSON.parse(fs.readFileSync(dir + f, 'utf8'))))).units;

export function fakeRenderer() {
  const rows = [];
  let used = 0, nid = 1;
  return {
    rows,
    resetRows() { used = 0; },
    uploadMesh() { return nid++; },
    boneRow() { return used < 256 ? used++ : -1; },
    writeBones(row, m) { rows[row] = Float32Array.from(m); },
    submit() {}, addLights() {}, drawEffects() {},
  };
}

// opts: scene name, fps, seconds, onFrame(ctx)
export function runScene(name, opts = {}) {
  const R = fakeRenderer();
  const view = V.createSceneView(R, {});
  view.setAnimTables(TABLES);
  const world = V.createStandinWorld(1024);
  view.setWorld(world);
  const s = SC.SCENES[name]();
  world.clear();
  view.load(s.scene);
  for (const [kind, team, x, z, u] of s.units) world.spawn(kind, team, x, z, u || {});
  if (opts.edit) opts.edit(world);
  const fps = opts.fps ?? 60, fdt = 1 / fps, dt = CONFIG.dt;
  const frames = Math.round((opts.seconds ?? 6) * fps);
  let acc = 0, time = 0;
  const rigs = new Map(); // unit id -> own rig for rest positions
  for (let n = 0; n < frames; n++) {
    acc += fdt; time += fdt;
    while (acc >= dt - 1e-7) { world.step(dt); acc -= dt; }
    if (acc < 0) acc = 0;
    const alpha = acc / dt;
    R.resetRows(); R.rows.length = 0;
    view.draw(alpha, { dt: n === 0 ? 0 : fdt, tick: world.tick });
    // rows are given in unit order to animated units
    const f = world.f; let row = 0;
    const units = [];
    for (let i = 0; i < world.count; i++) {
      if (!f.alive[i]) continue;
      const a = view.animOf(i);
      if (!a) continue;
      const def = TABLES[a.unit];
      let rr = rigs.get(a.unit); if (!rr) { rr = A.createRig(def); rigs.set(a.unit, rr); }
      const skin = R.rows[row++];
      const x = f.px[i] + (f.x[i] - f.px[i]) * alpha, z = f.pz[i] + (f.z[i] - f.pz[i]) * alpha, yaw = f.yaw[i];
      units.push({ i, a, def, skin, rest: rr.rest, x, z, yaw, scale: a.scale, rig: rr });
    }
    if (opts.onFrame) opts.onFrame({ n, time, tick: world.tick, alpha, units, world, view, fdt });
  }
  return { world, view };
}

// world position (tiles) of joint j of a recorded unit; out[3]
export function jointWorld(u, j, out = new Float64Array(3)) {
  const S = u.skin, o = j * 12, R = u.rest;
  const rx = R[o + 3], ry = R[o + 7], rz = R[o + 11];
  const mx = S[o] * rx + S[o + 1] * ry + S[o + 2] * rz + S[o + 3];
  const my = S[o + 4] * rx + S[o + 5] * ry + S[o + 6] * rz + S[o + 7];
  const mz = S[o + 8] * rx + S[o + 9] * ry + S[o + 10] * rz + S[o + 11];
  const c = Math.cos(u.yaw), n = Math.sin(u.yaw), k = u.scale;
  out[0] = u.x + (c * mx + n * mz) * k; out[1] = my * k; out[2] = u.z + (-n * mx + c * mz) * k;
  return out;
}
// model-space position of a point p (model units) carried by joint j: skin * p
export function carried(u, j, px, py, pz, out = new Float64Array(3)) {
  const S = u.skin, o = j * 12;
  out[0] = S[o] * px + S[o + 1] * py + S[o + 2] * pz + S[o + 3];
  out[1] = S[o + 4] * px + S[o + 5] * py + S[o + 6] * pz + S[o + 7];
  out[2] = S[o + 8] * px + S[o + 9] * py + S[o + 10] * pz + S[o + 11];
  return out;
}
export const PX = 14; // low-res px per tile at default zoom (CONFIG.pxPerTile)
