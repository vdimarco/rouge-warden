// Draw list: what the world wants drawn this frame, batched by mesh (one instanced draw per mesh).
// Pure CPU, no GL. Instance layout (INSTANCE_FLOATS = 24):
//   0-15 model matrix (column-major), 16 id (0-255, wraps), 17 flags, 18 flash 0..1, 19 bone row (-1 none),
//   20-22 tint rgb (multiply), 23 emissive add.
// Flags: 1 unit outline (full dark outline), 2 no outline. Team tints are the caller's tint.
// opts (ARCHITECTURE 2.3): { id, tint, flash, emissive, outline: 'world' (default) | 'unit' | 'none',
//   team: 'ally' | 'enemy' | 'self' (R4 P4A, viewer-relative), hero: true (R4 P4A) }.
// R4 P4A: team and hero go into flag bits 4 to 32 (the G-buffer reads bits 1 and 2 only). The renderer
// reads them for the team outline and the hidden-hero outline (unitmarks.js); with no team given it takes
// the team from the unit's health bar. Bit 64 (FLAG_SCALED) is the renderer's own: the instance already
// has the character scale (config.charScale), so a list drawn twice is scaled once.
// `alphaCut` from the contract is not used yet: no draw needs a cutout until foliage cards exist.
export const INSTANCE_FLOATS = 24;
export const FLAG_UNIT = 1, FLAG_NO_OUTLINE = 2;
export const FLAG_ALLY = 4, FLAG_ENEMY = 8, FLAG_SELF = 16, FLAG_HERO = 32, FLAG_SCALED = 64;
const TEAM_FLAG = { ally: FLAG_ALLY, enemy: FLAG_ENEMY, self: FLAG_SELF };
export const TERRAIN_ID = 1;

const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

// Write one instance into arr at index i. xform: 16 numbers (column-major) or null for identity.
export function writeInstance(arr, i, xform, opts = {}, boneRow = -1) {
  const o = i * INSTANCE_FLOATS;
  const m = xform || IDENT;
  for (let k = 0; k < 16; k++) arr[o + k] = m[k];
  arr[o + 16] = (opts.id ?? 0) & 255;
  let flags = 0;
  if (opts.outline === 'unit') flags |= FLAG_UNIT;
  else if (opts.outline === 'none') flags |= FLAG_NO_OUTLINE;
  if (opts.team) flags |= TEAM_FLAG[opts.team] || 0;
  if (opts.hero) flags |= FLAG_HERO;
  arr[o + 17] = flags;
  arr[o + 18] = opts.flash || 0;
  arr[o + 19] = boneRow;
  const t = opts.tint;
  arr[o + 20] = t ? t[0] : 1; arr[o + 21] = t ? t[1] : 1; arr[o + 22] = t ? t[2] : 1;
  arr[o + 23] = opts.emissive || 0;
}

function group() { return { data: new Float32Array(INSTANCE_FLOATS * 16), count: 0 }; }
function ensure(g, n) {
  if ((g.count + n) * INSTANCE_FLOATS <= g.data.length) return;
  let len = g.data.length;
  while (len < (g.count + n) * INSTANCE_FLOATS) len *= 2;
  const d = new Float32Array(len);
  d.set(g.data.subarray(0, g.count * INSTANCE_FLOATS));
  g.data = d;
}

export function createDrawList() {
  const groups = new Map();   // meshId -> group (solid draws)
  const waterGroups = new Map(); // meshId -> group (water planes)
  const grassChunks = [];     // chunk ids
  const order = [];           // meshIds in first-use order this frame
  const get = (map, id, list) => {
    let g = map.get(id);
    if (!g) { g = group(); map.set(id, g); }
    if (g.count === 0 && list) list.push(id);
    return g;
  };
  const dl = {
    groups, waterGroups, grassChunks, order,
    // opts.lowShadow false: the mesh casts no shadow on Low (map terrain: its depth fill of the whole
    // shadow map was most of the shadow pass in SwiftShader). opts.shadow false: no sun shadow at any
    // quality (R2 GFX-light: a lamp post's moon shadow ran as a straight 1 px seam through its own pool).
    mesh(meshId, xform, opts) {
      const g = get(groups, meshId, order); ensure(g, 1);
      g.noLowShadow = !!opts && opts.lowShadow === false;
      g.noShadow = !!opts && opts.shadow === false;
      writeInstance(g.data, g.count++, xform, opts, -1);
    },
    // instanceData: Float32Array in the INSTANCE_FLOATS layout.
    instanced(meshId, instanceData, count) {
      const g = get(groups, meshId, order); ensure(g, count);
      g.data.set(instanceData.subarray(0, count * INSTANCE_FLOATS), g.count * INSTANCE_FLOATS);
      g.count += count;
    },
    skinned(meshId, boneRow, xform, opts) {
      const g = get(groups, meshId, order); ensure(g, 1);
      g.skinned = true; g.noLowShadow = true; // (shadow maps on Low skip animated units)
      writeInstance(g.data, g.count++, xform, opts, boneRow);
    },
    // Terrain chunks are meshes uploaded with uploadMesh; they share TERRAIN_ID so chunk seams have no lines.
    terrain(chunkId) {
      const g = get(groups, chunkId, order); ensure(g, 1);
      writeInstance(g.data, g.count++, null, { id: TERRAIN_ID }, -1);
    },
    grass(chunkId) { grassChunks.push(chunkId); },
    // Water planes (extra to ARCHITECTURE 2.3): drawn in the water pass, not the G-buffer.
    water(meshId, xform, opts) {
      const g = get(waterGroups, meshId, null); ensure(g, 1);
      writeInstance(g.data, g.count++, xform, opts, -1);
    },
    instances() { let n = 0; for (const id of order) n += groups.get(id).count; return n; },
    clear() {
      for (const g of groups.values()) g.count = 0;
      for (const g of waterGroups.values()) g.count = 0;
      grassChunks.length = 0;
      order.length = 0;
    },
  };
  return dl;
}
