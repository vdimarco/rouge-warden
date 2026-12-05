// contracts.js: shared enums, layouts and reference functions. Director-owned (lane TD).
// Everyone reads this file, nobody else edits it. Source: docs/research/SYNTHESIS.md
// section 2.3 with the "Gap fixes" section folded in. Human-readable copy: docs/CONTRACTS.md.
//
// Units: pixels, seconds, ticks (1/60 s). World y is DOWN. Normals are x right, y UP,
// z toward the viewer. Angles in radians, 0 = +x, positive = clockwise on screen.
// This file has no imports and no side effects.

// ---------------------------------------------------------------------------
// 2.3 enums (verbatim from the spec)
// ---------------------------------------------------------------------------

/** Depth layers, back to front. */
export const LAYER = Object.freeze({ WALL_BACK: 0, DECOR_BACK: 1, TERRAIN: 2, PROP: 3, ENEMY: 4, PLAYER: 5, PICKUP: 6, DECOR_FRONT: 7 });
export const LAYER_COUNT = 8;

/** g1.a flag bits. */
export const GFLAG = Object.freeze({ OCCLUDER: 1, RECV_SHADOW: 2, WET: 4, UNLIT: 8, OUTLINE: 16, RIM: 32 });

/** Collision byte per tile. Out of bounds reads as SOLID. */
export const TILE = Object.freeze({ EMPTY: 0, SOLID: 1, ONEWAY: 2, HAZARD: 3, LADDER: 4, WATER: 5, BREAKABLE: 6 });

export const TEAM = Object.freeze({ PLAYER: 0, ENEMY: 1, NEUTRAL: 2 });

export const TIMEGROUP = Object.freeze({ WORLD: 0, PLAYER: 1, ENEMY: 2, FX: 3, UI: 4 });
export const TIMEGROUP_COUNT = 5;

/** SDF primitive ids. The GLSL chunk 'sdf' (lane E) switches on these. */
export const SHAPE = Object.freeze({ CIRCLE: 0, CAPSULE: 1, UCAPSULE: 2, BOX: 3, RBOX: 4, OBOX: 5, TRI: 6, TRAPEZOID: 7, ELLIPSE: 8, ARC: 9, BEZIER: 10, VESICA: 11, MOON: 12, PIE: 13 });
export const SHAPE_COUNT = 14;

// ---------------------------------------------------------------------------
// Instance record: 40 bytes. One ArrayBuffer, three views (f32, u16, u8).
// ---------------------------------------------------------------------------

export const INST_BYTES = 40;

/**
 * Byte offsets inside one instance record. A caller that got `o = batcher.push(kind)`
 * writes `batcher.f32[(o + INST.PIVOT_X) >> 2]`, `batcher.u16[(o + INST.PARAM0) >> 1]`,
 * `batcher.u8[o + INST.RAMP]`.
 */
export const INST = Object.freeze({
  PIVOT_X: 0,   // f32 world px
  PIVOT_Y: 4,   // f32 world px
  AXIS_X: 8,    // f32 local X axis, cos * scaleX
  AXIS_Y: 12,   // f32 local X axis, sin * scaleX
  SCALE_Y: 16,  // f32
  DEPTH: 20,    // f32 z = depthZ(layer, sortKey)
  PARAM0: 24,   // u16 rig: first row of the group in the part texture
  PARAM1: 26,   // u16 rig: part count (1..8)
  PARAM2: 28,   // u16 bounds w, px
  PARAM3: 30,   // u16 bounds h, px
  RAMP: 32,     // u8 ramp override (0 = none)
  SHADE: 33,    // u8 shade offset, packed +128
  EMISSIVE: 34, // u8 emissive strength 0..255
  FLAGS: 35,    // u8 GFLAG bits
  KIND: 36,     // u8 drawer-specific sub-kind (see INST_KIND)
  LAYER: 37,    // u8 LAYER
  ENTITY: 38,   // u8 packed entity id, see packEntityId()
  RESERVED: 39, // u8
});

/**
 * Vertex attribute layout of the instance buffer (divisor 1). Attribute 0 is the
 * unit-quad corner. Lane A builds the VAO from this table; every instanced vertex
 * shader declares the inputs with these locations and types.
 *   layout(location=1) in vec2  aPivot;   layout(location=2) in vec2 aAxisX;
 *   layout(location=3) in vec2  aScaleDepth;   // x = scaleY, y = depth z
 *   layout(location=4) in uvec4 aParam;   layout(location=5) in uvec4 aMat;
 *   layout(location=6) in uvec4 aMeta;
 */
export const INST_ATTRIBS = Object.freeze([
  Object.freeze({ name: 'aPivot',      location: 1, size: 2, type: 'f32', integer: false, offset: 0 }),
  Object.freeze({ name: 'aAxisX',      location: 2, size: 2, type: 'f32', integer: false, offset: 8 }),
  Object.freeze({ name: 'aScaleDepth', location: 3, size: 2, type: 'f32', integer: false, offset: 16 }),
  Object.freeze({ name: 'aParam',      location: 4, size: 4, type: 'u16', integer: true,  offset: 24 }),
  Object.freeze({ name: 'aMat',        location: 5, size: 4, type: 'u8',  integer: true,  offset: 32 }),
  Object.freeze({ name: 'aMeta',       location: 6, size: 4, type: 'u8',  integer: true,  offset: 36 }),
]);
export const ATTR_CORNER = 0;

/**
 * Batcher region keys (G13). The instance buffer is split into fixed regions, sized by
 * config.BATCH_REGION, in this order. `batcher.push(BATCH.RIG)` appends inside the region.
 */
export const BATCH = Object.freeze({ TERRAIN_DECOR: 0, RIG: 1, FX: 2, HUD: 3 });
export const BATCH_COUNT = 4;
/** Region key -> property name in config.BATCH_REGION. */
export const BATCH_NAMES = Object.freeze(['terrainDecor', 'rig', 'fx', 'hud']);

/** Values for the INST.KIND byte. Each drawer only reads its own range. */
export const INST_KIND = Object.freeze({
  RIG_GROUP: 0,
  DECOR: 16, PORTAL: 17, WATER: 18,
  PARTICLE: 32, TRAIL: 33, DECAL: 34, RAIN_SPLASH: 35, FLAME: 36, BEAM: 37, GLITCH: 38, FLOAT_TEXT: 39, TELEGRAPH: 40,
  HUD_RECT: 64, HUD_GLYPH: 65, HUD_RING: 66, HUD_ICON: 67,
});

// ---------------------------------------------------------------------------
// Data texture layouts
// ---------------------------------------------------------------------------

/** Part texture: RGBA32F, 4 texels per part, read with texelFetch only (never filtered). */
export const PART = Object.freeze({
  TEXELS: 4,
  // texel 0: shape, bone index, layer bias, group k
  T0_SHAPE: 0, T0_BONE: 1, T0_LAYER_BIAS: 2, T0_K: 3,
  // texel 1: a.x, a.y, b.x, b.y  (part space, px)
  T1_AX: 4, T1_AY: 5, T1_BX: 6, T1_BY: 7,
  // texel 2: r0, r1, extra, bevel w
  T2_R0: 8, T2_R1: 9, T2_EXTRA: 10, T2_BEVEL: 11,
  // texel 3: ramp id, base shade (signed levels), dither (0..1), gflags
  T3_RAMP: 12, T3_SHADE: 13, T3_DITHER: 14, T3_FLAGS: 15,
  FLOATS: 16,
  MAX_PER_GROUP: 8,
});

/** Bone texture: RGBA32F, 1 texel per bone: world x, world y, cos, sin. */
export const BONE = Object.freeze({ TEXELS: 1, X: 0, Y: 1, COS: 2, SIN: 3, FLOATS: 4 });

/** Light data texture: 64x4 RGBA32F, column = light index, texelFetch only. */
export const LIGHT_TEX = Object.freeze({
  W: 64, H: 4,
  ROW_POS: 0,   // pos.x, pos.y, radius, height
  ROW_COLOR: 1, // r, g, b, intensity
  ROW_CONE: 2,  // srcRadius, coneDirX, coneDirY, coneCos
  ROW_MISC: 3,  // flags, startOffset, flicker, _
  FLOATS: 64 * 4 * 4,
});
/** Float offset of component `c` of `row` for light `i` in the packed Float32Array. */
export function lightTexOffset(i, row, c) { return (row * 64 + i) * 4 + c; }

/** Bits for the light `flags` value (row 3, x). Stored as a float holding a small integer. */
export const LIGHT_FLAG = Object.freeze({ SHADOW: 1, CONE: 2, FOG: 4, FLICKER: 8, TRANSIENT: 16, LINE: 32, NO_ENTITY: 64 });

/** Ramp texture: RGBA8, 8 wide (level 0 dark .. 7 light), 256 tall (row = ramp id). NEAREST. */
export const RAMP_TEX = Object.freeze({ W: 8, H: 256 });

/** Terrain map texture: RGBA8UI, one texel per tile. */
export const TERRAIN_TEX = Object.freeze({ R_COLLISION: 0, G_MATERIAL: 1, B_BACK: 2, A_RESERVED: 3 });

/**
 * G-buffer channel layout. Pack and unpack live in shaders/chunks/contract.glsl.js.
 *   g0 material: r ramp id, g base shade + 128, b dither * 255, a packed entity id (0 = terrain)
 *   g1 shape:    r n.x * 0.5 + 0.5, g n.y * 0.5 + 0.5, b height 0..1, a GFLAG bits
 *   g2 emissive: rgb colour, a strength / EMISSIVE_MAX
 */
export const GBUF = Object.freeze({ ATTACH_MATERIAL: 0, ATTACH_SHAPE: 1, ATTACH_EMISSIVE: 2, SHADE_BIAS: 128, EMISSIVE_MAX: 8 });

/** Uniform blocks. std140, vec4 members only. Index = vec4 slot inside the block. */
export const UBO = Object.freeze({
  FRAME: Object.freeze({
    name: 'Frame', binding: 0, vec4s: 8,
    VIEW: 0,    // camIntX, camIntY, camFracX, camFracY
    ORIGIN: 1,  // low-res origin world px x, y (= camInt - PAD), 1 / LOW_W, 1 / LOW_H
    SIZE: 2,    // INTERNAL_W, INTERNAL_H, LOW_W, LOW_H
    PAD: 3,     // PAD_X, PAD_Y, zoom, TILE
    TIME: 4,    // tick, seconds (tick / 60), render alpha, frame index
    BACK: 5,    // backW, backH, present scale, visible light count
    QUALITY: 6, // shadow steps, shadow taps, GI tier (0 flood, 1 cascades), bloom mips
    DEBUG: 7,   // debug view id (DEBUG_VIEW), 3 spare
  }),
  BIOME: Object.freeze({
    name: 'Biome', binding: 1, vec4s: 8,
    AMBIENT: 0,     // rgb ambient light, a ambient floor
    VOID: 1,        // rgb void colour, a outline mix toward void (0.5)
    FOG_COLOR: 2,   // rgb fog colour, a density
    FOG_PARAMS: 3,  // height falloff, noise scale, scroll x, scroll y
    HAZE_TOP: 4,    // rgb sky haze at the top, a bloom strength
    HAZE_BOTTOM: 5, // rgb sky haze at the bottom, a bloom threshold
    TINT: 6,        // rgb grade tint, a TINT_AMOUNT
    WEATHER: 7,     // rain amount 0..1, rain angle rad, wetness 0..1, wind x
  }),
});

// ---------------------------------------------------------------------------
// Coordinate and depth rules (reference functions; the GLSL chunk mirrors them)
// ---------------------------------------------------------------------------

/**
 * Depth value for an instance: z = layer / 64 + sortKey, sortKey in [0, 1/64).
 * Larger z is nearer the viewer. Shaders write clip z = 1 - 16 * z, so with a depth
 * clear of 1.0 and LEQUAL the nearer layer wins and equal depth lets the later draw win.
 */
export function depthZ(layer, sortKey) { return layer * (1 / 64) + sortKey; }
export const DEPTH_SORT_RANGE = 1 / 64;
export const DEPTH_CLIP_SCALE = 16;

/** g0.a value for an entity id (G18): 1 + (id % 255). 0 is reserved for terrain; any negative id gives 0. */
export function packEntityId(entityId) { return entityId < 0 ? 0 : 1 + (entityId % 255); }

// ---------------------------------------------------------------------------
// Integer hash. core/rng.js `hash2i` and GLSL `pvHash2` must both return exactly this.
// ---------------------------------------------------------------------------

/** lowbias32 finalizer. Input and output are unsigned 32 bit. */
export function hashU32(x) {
  x >>>= 0;
  x ^= x >>> 16; x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15; x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}
/** Hash of two signed integers to u32. Same bits as GLSL pvHash2(ivec2(x, y)). */
export function hash2i(x, y) {
  return hashU32((x ^ hashU32((y + 0x9e3779b9) | 0)) >>> 0);
}
/** Hash of three signed integers to u32. Same bits as GLSL pvHash3(ivec3(x, y, z)). */
export function hash3i(x, y, z) {
  const hz = hashU32((z + 0x9e3779b9) | 0);
  const hy = hashU32((((y ^ hz) | 0) + 0x85ebca6b) | 0);
  return hashU32((x ^ hy) >>> 0);
}
/** u32 hash -> float in [0, 1) using the top 24 bits. Exact in f32, same as GLSL pvHash01. */
export function hashToFloat(h) { return (h >>> 8) * (1 / 16777216); }

/** 4x4 Bayer matrix, row-major, index = (y & 3) * 4 + (x & 3). Threshold = (v + 0.5) / 16. */
export const BAYER4 = Object.freeze([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]);
/** Bayer threshold in (0, 1) for a world pixel. Same as GLSL pvBayer4. */
export function bayer4(x, y) { return (BAYER4[((y & 3) << 2) | (x & 3)] + 0.5) * (1 / 16); }

/**
 * Normal quantization: 16 azimuth steps, 4 elevation rings (0, 22.5, 45, 67.5 degrees
 * above the screen plane) plus one facing cap (0, 0, 1). Same maths as GLSL pvQuantizeNormal.
 * @param {Float32Array|number[]} out receives x, y, z
 */
export function quantizeNormal(nx, ny, nz, out) {
  // Mirror of pvQuantizeNormal, guards included: a zero or NaN vector and a vector with no xy
  // part give the facing cap; |ny| < 1e-5 is read as +1e-5 (the signed-zero atan case).
  const len2 = nx * nx + ny * ny + nz * nz;
  if (!(len2 > 1e-12)) { out[0] = 0; out[1] = 0; out[2] = 1; return; }
  const len = Math.sqrt(len2);
  nx /= len; ny /= len; nz /= len;
  const r = Math.hypot(nx, ny);
  if (r < 1e-6) { out[0] = 0; out[1] = 0; out[2] = 1; return; }
  const el = Math.atan2(Math.max(nz, 0), r);
  const ei = Math.floor(el * (8 / Math.PI) + 0.5); // 0..4, step 22.5 degrees
  if (ei >= 4) { out[0] = 0; out[1] = 0; out[2] = 1; return; }
  const ay = Math.abs(ny) < 1e-5 ? 1e-5 : ny;
  const a = Math.floor(Math.atan2(ay, nx) * (8 / Math.PI) + 0.5) * (Math.PI / 8);
  const e = ei * (Math.PI / 8);
  out[0] = Math.cos(a) * Math.cos(e); out[1] = Math.sin(a) * Math.cos(e); out[2] = Math.sin(e);
}

// ---------------------------------------------------------------------------
// Input actions (G17)
// ---------------------------------------------------------------------------

export const ACTION = Object.freeze({
  LEFT: 0, RIGHT: 1, UP: 2, DOWN: 3,
  JUMP: 4, ROLL: 5, MELEE: 6, RANGED: 7, PARRY: 8,
  SKILL1: 9, SKILL2: 10, MEDKIT: 11, INTERACT: 12, MAP: 13, PAUSE: 14,
  ULT: 15,            // lane LOOT: OVERDRIVE, the ultimate charged by kills
});
export const ACTION_COUNT = 16;

// ---------------------------------------------------------------------------
// Event names
// ---------------------------------------------------------------------------

/**
 * Bus event types: bus.emit(type, a, b, c, d). All payloads are numbers.
 * Payload meaning is listed per event in docs/CONTRACTS.md.
 */
export const EVENT = Object.freeze({
  HIT: 1,            // attackerId, targetId, HIT_KIND, damage
  HURT: 2,           // targetId, damage, dirX, sourceId
  KILL: 3,           // attackerId, targetId, isElite, entity kind
  PARRY: 4,          // defenderId, attackerId, x, y
  DODGE: 5,          // entityId, attackerId, x, y
  JUMP: 6,           // entityId, x, y, jump kind (0 ground, 1 coyote, 2 wall, 3 double)
  LAND: 7,           // entityId, x, y, fall speed
  FOOTSTEP: 8,       // entityId, x, y, MATERIAL under foot
  ROLL: 9,           // entityId, x, y, dirX
  PICKUP: 10,        // pickup kind, amount, x, y
  INTERACT: 11,      // interactable id, kind index, x, y
  PORTAL_ENTER: 12,  // fromRoom, fromPortal, toRoom, toPortal
  ROOM_ENTER: 13,    // room index, portal index, 0, 0
  ROOM_CLEAR: 14,    // room index, 0, 0, 0
  BIOME_ENTER: 15,   // biome index, depth, 0, 0
  PLAYER_DIE: 16,    // x, y, killerId, 0
  SPAWN: 17,         // entityId, ENTITY kind, x, y
  DESPAWN: 18,       // entityId, ENTITY kind, x, y
  PROJECTILE_HIT: 19,// projectileId, hit entity id or -1, x, y
  EXPLOSION: 20,     // x, y, radius px, team
  SHIELD_BREAK: 21,  // entityId, x, y, sourceId (wave 1A; -1 = none)
  ENERGY: 22,        // entityId, delta pips, new value, 0
  TILE_BREAK: 23,    // tx, ty, MATERIAL, 0
  BOSS_PHASE: 24,    // bossId, phase index, 0, 0
  STAGGER: 25,       // entityId, x, y, seconds * 60
  TELEGRAPH: 26,     // entityId, attack index, ticks, 0
  SFX: 27,           // sound id, x, y, gain * 1000
  SHAKE: 28,         // trauma * 1000, dirX * 1000, dirY * 1000, 0
  FLOAT_TEXT: 29,    // FLOAT_TEXT id, amount, x, y
  LIGHT_FLASH: 30,   // x, y, radius, ramp id of the colour
  QUALITY: 31,       // new quality index, reason (0 user, 1 auto step-down), 0, 0
  RUNE: 32,          // RUNE bit, 0, 0, 0
  BOSS_BREAK: 33,    // bossId, kind (0 the break bar filled: broken, 1 an armour plate cracked), x, y (wave 1B)
});
export const EVENT_COUNT = 34;

/** Clip event track types: the `type` in clip.events[] and animator.onEvent(type, ev). */
export const CLIP_EVENT = Object.freeze({
  HIT_OPEN: 1,      // ev.box = attack box index; opens a hit window
  HIT_CLOSE: 2,
  CANCEL_OPEN: 3,   // ev.mask = which actions may cancel (bitset of CANCEL)
  CANCEL_CLOSE: 4,
  IFRAME_ON: 5,
  IFRAME_OFF: 6,
  SFX: 7,           // ev.sound = sound name
  VFX: 8,           // ev.vfx = effect name, ev.bone
  SHAKE: 9,         // ev.trauma
  FOOTSTEP: 10,     // ev.foot = 0 left, 1 right
  PROJECTILE: 11,   // ev.kind, ev.bone, ev.speed
  IMPULSE: 12,      // ev.vx, ev.vy (root velocity added once)
  TELEGRAPH_ON: 13, // ev.bone, ev.shape
  TELEGRAPH_OFF: 14,
  SUPER_ARMOR_ON: 15,
  SUPER_ARMOR_OFF: 16,
  DONE: 17,         // emitted on the last tick of a non-looping clip
});

/** Bits for a cancel window mask. */
export const CANCEL = Object.freeze({ ROLL: 1, JUMP: 2, ATTACK: 4, PARRY: 8, MOVE: 16, SKILL: 32 });

/** Hit kinds for feel.hit(kind, ...) (the API takes the name) and EVENT.HIT (takes the number). */
export const HIT_KIND = Object.freeze({ LIGHT: 0, HEAVY: 1, CRIT: 2, KILL: 3, ELITE_KILL: 4, HURT: 5, PARRY: 6, PROJECTILE: 7 });
export const HIT_KIND_NAMES = Object.freeze(['light', 'heavy', 'crit', 'kill', 'eliteKill', 'hurt', 'parry', 'projectile']);

/** combat.damage(..., flags) bits. */
export const DMG_FLAG = Object.freeze({ CRIT: 1, HEAVY: 2, UNBLOCKABLE: 4, PROJECTILE: 8, EXPLOSION: 16, BURN: 32, NO_KNOCKBACK: 64, GUARD_BREAK: 128 });

/** Floating combat words (G5). DAMAGE and CRIT carry a number. */
export const FLOAT_TEXT = Object.freeze({ DAMAGE: 0, CRIT: 1, PARRY: 2, DODGE: 3, BLOCK: 4, BARK: 5, IMMUNE: 6 });   // IMMUNE: FIX11, a hit in a boss's truce

// ---------------------------------------------------------------------------
// Entities, actors, runes, items
// ---------------------------------------------------------------------------

/** world.create(kind, ...) kinds. */
export const ENTITY = Object.freeze({ PLAYER: 0, ENEMY: 1, BOSS: 2, PROP: 3, PICKUP: 4, INTERACTABLE: 5, PROJECTILE: 6, TURRET: 7 });

/** actors.spawn(..., flags) bits. */
export const ACTOR_FLAG = Object.freeze({ GRAVITY: 1, COLLIDE_TILES: 2, COLLIDE_SOLIDS: 4, ONEWAY: 8, RIDER: 16, PUSHABLE: 32, IGNORE_ONEWAY: 64, FLYING: 128 });

/** Rune bitset (player.abilities, meta.runes, generateLevel(..., runes)). First build: A and B. */
export const RUNE = Object.freeze({ MAG_GRIPS: 1, PHASE_DASH: 2, GRAPPLE_LINE: 4, CORE_OVERLOAD: 8 });

/** Stat chip colours for applyScroll(player, colour) and run.scrolls[]. */
export const SCROLL = Object.freeze({ RED: 0, PURPLE: 1, GREEN: 2 });

export const PICKUP = Object.freeze({ BITS: 0, CELL: 1, MEDKIT: 2, FOOD: 3, CHIP: 4, WEAPON: 5, SKILL: 6, RUNE: 7, ENERGY: 8 });

export const INTERACT_KINDS = Object.freeze(['door', 'chest', 'cursedChest', 'shop', 'collector', 'teleporter', 'runeAltar', 'elevator', 'terminal', 'portal']);

/** Enemy AI states of the shared FSM (lane J), also used by debug overlays. */
export const AI_STATE = Object.freeze({ PATROL: 0, NOTICE: 1, CHASE: 2, TELEGRAPH: 3, ATTACK: 4, RECOVER: 5, STAGGER: 6, DEAD: 7 });

/** Animation state ids shared by rigs, clips and controllers of the biped skeleton. */
export const ANIM = Object.freeze({
  IDLE: 0, RUN: 1, JUMP: 2, FALL: 3, LAND: 4, ROLL: 5,
  ATTACK1: 6, ATTACK2: 7, ATTACK3: 8, HURT: 9, DEATH: 10,
  LEDGE_CLIMB: 11, LADDER: 12, WALL_SLIDE: 13, PARRY: 14, BLOCK: 15,
  SHOOT: 16, DASH_STRIKE: 17, DIVE: 18, SKILL: 19, INTERACT: 20,
  WALK: 21, NOTICE: 22, TELEGRAPH: 23, RECOVER: 24, STAGGER: 25,
});

/** Easing ids for clip keys. */
export const EASE = Object.freeze({ STEP: 0, LINEAR: 1, IN: 2, OUT: 3, IN_OUT: 4, BACK_OUT: 5 });

// ---------------------------------------------------------------------------
// World: materials, rooms, portals, template legend (G3, G4)
// ---------------------------------------------------------------------------

/** Material ids for the terrain shader chunk 'materials' (lane F). */
export const MATERIAL = Object.freeze({ PLATE_METAL: 0, CONCRETE: 1, BRICK: 2, GRATING: 3, PIPEWORK: 4, GLASS_PANEL: 5, CABLE_MASS: 6, DIRT: 7, WOOD: 8, NEON_TRIM: 9 });
export const MATERIAL_COUNT = 10;

/** Values of the `back` byte per tile (drawn on LAYER.WALL_BACK, no collision). */
export const BACK = Object.freeze({ NONE: 0, WALL: 1, GIRDER: 2 });

/** Portal roles and the role colour as a ramp name in the biome palette (bible: portal colours). */
export const PORTAL_ROLE = Object.freeze({ IN: 0, FORWARD: 1, SIDE: 2, CHALLENGE: 3, EXIT: 4 });
export const PORTAL_ROLE_NAMES = Object.freeze(['in', 'forward', 'side', 'challenge', 'exit']);
export const PORTAL_ROLE_RAMP = Object.freeze(['neon_cyan', 'neon_cyan', 'neon_green', 'neon_magenta', 'flame']);

/** Room node types in a biome graph. */
export const ROOM_TYPE = Object.freeze({ ENTRANCE: 0, COMBAT: 1, TREASURE: 2, VENDOR: 3, CHALLENGE: 4, EXIT: 5, PASSAGE: 6, BOSS: 7, RUNE: 8 });
export const ROOM_TYPE_NAMES = Object.freeze(['entrance', 'combat', 'treasure', 'vendor', 'challenge', 'exit', 'passage', 'boss', 'rune']);

/**
 * Template ASCII legend (G4). One row of the grid is one string; all rows have equal length.
 * `tile` is the collision byte, `back` the background byte, `marker` names the metadata
 * list that holds the details for that cell.
 */
export const TEMPLATE_LEGEND = Object.freeze({
  '.': Object.freeze({ tile: 0, back: 0, marker: null }),       // empty
  '#': Object.freeze({ tile: 1, back: 0, marker: null }),       // solid
  '=': Object.freeze({ tile: 2, back: 0, marker: null }),       // one-way slab
  'H': Object.freeze({ tile: 4, back: 0, marker: null }),       // ladder
  '^': Object.freeze({ tile: 3, back: 0, marker: null }),       // hazard
  '~': Object.freeze({ tile: 5, back: 0, marker: null }),       // water
  '%': Object.freeze({ tile: 6, back: 0, marker: null }),       // breakable
  'P': Object.freeze({ tile: 0, back: 0, marker: 'portals' }),  // portal anchor, bottom centre
  's': Object.freeze({ tile: 0, back: 0, marker: 'spawns' }),   // enemy spawn point
  'c': Object.freeze({ tile: 0, back: 0, marker: 'loot' }),     // chest or loot point
  'L': Object.freeze({ tile: 0, back: 0, marker: 'lights' }),   // light anchor
  'T': Object.freeze({ tile: 0, back: 0, marker: 'interact' }), // terminal or interactable
  'B': Object.freeze({ tile: 0, back: 1, marker: null }),       // background wall
  'g': Object.freeze({ tile: 0, back: 2, marker: null }),       // girder lattice
});

/** Optional `mat` grid letters -> MATERIAL. A '.' or space means "biome default". */
export const MAT_LEGEND = Object.freeze({ m: 0, c: 1, b: 2, g: 3, p: 4, n: 9 });

/** First-build biome ids (G2) and the fixed world graph. `rune` is the RUNE bit an exit needs. */
export const BIOME_IDS = Object.freeze(['undercroft', 'scaffold', 'bazaar', 'foundry', 'foreman']);
export const WORLD_GRAPH_DEF = Object.freeze({
  undercroft: Object.freeze({ depth: 0, exits: Object.freeze([Object.freeze({ to: 'scaffold' }), Object.freeze({ to: 'bazaar', rune: 1 })]) }),
  scaffold:   Object.freeze({ depth: 1, exits: Object.freeze([Object.freeze({ to: 'foundry' }), Object.freeze({ to: 'foundry', rune: 2, secret: true })]) }),
  bazaar:     Object.freeze({ depth: 1, exits: Object.freeze([Object.freeze({ to: 'foundry' })]) }),
  foundry:    Object.freeze({ depth: 2, exits: Object.freeze([Object.freeze({ to: 'foreman' })]) }),
  foreman:    Object.freeze({ depth: 3, exits: Object.freeze([]) }),
});

// ---------------------------------------------------------------------------
// Tools, debug, misc names
// ---------------------------------------------------------------------------

/** Names accepted by setDebugView(). UBO.FRAME.DEBUG.x holds index + 1; 0 means off. */
export const DEBUG_VIEWS = Object.freeze(['lit', 'ramp', 'shade', 'normal', 'height', 'flags', 'emissive', 'sdf', 'atlas', 'direct', 'gi', 'ids', 'collision']);

/** Scene names for window.__pv.load(scene, params). */
export const SCENES = Object.freeze(['asset', 'room', 'level', 'lighttest']);

/** PRNG stream names for rng.stream(name). */
export const RNG_STREAMS = Object.freeze(['level', 'loot', 'ai', 'fx', 'music']);

/** Frame graph drawer pass names for frameGraph.addDrawer(pass, ...). */
export const DRAW_PASSES = Object.freeze(['parallax', 'gbuffer', 'fx', 'hud']);

/** Low-res target names for frameGraph.targets and frameGraph.readTarget(name, ...). */
export const TARGETS = Object.freeze(['g0', 'g1', 'g2', 'depth', 'sdf', 'atlas', 'light', 'fogLight', 'gi', 'scene', 'bloom', 'par']);

/** Quality preset names, lowest first. Index is the "quality index" in EVENT.QUALITY. */
export const QUALITY_NAMES = Object.freeze(['low', 'medium', 'high']);

/** Music states and audio buses. */
export const MUSIC_STATES = Object.freeze(['explore', 'combat', 'lowhp', 'boss', 'silent']);
export const AUDIO_BUSES = Object.freeze(['sfx', 'music', 'amb', 'ui']);

/** Save keys: localStorage 'pv.' + key. */
export const SAVE_KEYS = Object.freeze(['settings', 'meta', 'run']);
