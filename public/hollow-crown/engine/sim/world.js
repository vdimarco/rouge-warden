// Entity store: struct of arrays in typed arrays, fixed capacity, generational ids.
// Id = index | gen << 12. A stale id fails alive() once its slot is reused.
// Spawns join the loops at commit() (tick end). Despawns leave the loops at once and free the slot at commit().
// Source: Richard Fabian, "Data-Oriented Design"; Robert Nystrom, "Game Programming Patterns" (Object Pool).

export const MASK = Object.freeze({
  MOVER: 1, UNIT: 2, HERO: 4, CREEP: 8, NEUTRAL: 16, STRUCTURE: 32, PROJECTILE: 64, ZONE: 128,
  VISION: 256, NAV: 512, ANIM: 1024, LIGHT: 2048, SHOP: 4096, FOUNTAIN: 8192, SUMMON: 16384,
});

// Status flags, OR'ed from active statuses into f.flags each change. Orders and abilities read only these.
export const FLAG = Object.freeze({
  STUN: 1, ROOT: 2, SILENCE: 4, DISARM: 8, HIDDEN: 16, INVULN: 32, UNTARGETABLE: 64,
  SLOW_IMMUNE: 128, KNOCK_IMMUNE: 256, CHANNELING: 512,
});

// Damage event flags.
export const DMG = Object.freeze({ ATTACK: 1, ABILITY: 2, REFLECT: 4, MELEE: 8, DOT: 16, NOSHIELD: 32 });

// True if an entity mask fits a kind filter. Structures count only when the filter names them.
export function kindOk(m, kinds) {
  return (m & kinds) !== 0 && ((m & MASK.STRUCTURE) === 0 || (kinds & MASK.STRUCTURE) !== 0);
}

export const ID_BITS = 12;
const ID_MASK = (1 << ID_BITS) - 1;
const GEN_MAX = 0x7ffff; // keeps ids positive 31-bit ints

// Field name -> typed array kind. Floats are Float64 so sim math matches plain JS numbers.
const FIELDS = {
  // place and motion
  x: 'f', z: 'f', y: 'f', px: 'f', pz: 'f', yaw: 'f', pyaw: 'f', vx: 'f', vz: 'f',
  radius: 'f', mass: 'f',
  // final stats (stats.js writes them)
  hp: 'f', hpMax: 'f', mana: 'f', manaMax: 'f', hpRegen: 'f', manaRegen: 'f', armor: 'f', mres: 'f',
  damage: 'f', atkInterval: 'f', range: 'f', speed: 'f', turnRate: 'f', vision: 'f',
  spellAmp: 'f', lifesteal: 'f', reflect: 'f', statusResist: 'f', dmgTaken: 'f', dmgDealt: 'f', miss: 'f',
  // identity
  team: 'u8', kind: 'u16', level: 'u8', mask: 'u32', gen: 'u32', dead: 'u8', flags: 'u32', dirty: 'u8',
  owner: 'i32', life: 'i32',
  // orders (orders.js)
  order: 'u8', ordState: 'u8', ordTarget: 'i32', ordX: 'f', ordZ: 'f', ordSlot: 'i8', ordTimer: 'i32', ordField: 'i16',
  target: 'i32', aggro: 'f', acqTimer: 'i32',
  // movement (move.js)
  moveMode: 'u8', gx: 'f', gz: 'f', arrived: 'u8', stuck: 'i32', progX: 'f', progZ: 'f', progT: 'i32',
  mvT: 'i32', mvVx: 'f', mvVz: 'f', mvKind: 'u8', mvLand: 'i32', mvTx: 'f', mvTz: 'f', pathN: 'u8', pathI: 'u8', pathH: 'i32',
  // attacks (combat.js)
  atkCd: 'i32', atkWind: 'i32', atkTarget: 'i32', missCount: 'u16', projSpeed: 'f',
  // cached by stats.recompute (see HIT there): attack interval and windup in ticks, armor damage
  // factor, and bits for the damage modifiers that are not neutral
  atkTicks: 'i32', windTicks: 'i32', armorMul: 'f', hitMods: 'u8',
  aggrTick: 'i32', aggrVictim: 'i32', lastAttacker: 'i32',
  // casts (orders.js, ability.js)
  castT: 'i32', castPhase: 'u8', castSlot: 'i8', castX: 'f', castZ: 'f', castTarget: 'i32', chanPulse: 'i16',
  // projectiles and zones
  pKind: 'u8', pSpeed: 'f', pLeft: 'f', pPierce: 'i16', pHitN: 'u8', pTx: 'f', pTz: 'f', pDamage: 'f', pDtype: 'u8',
  pAb: 'i16', pRank: 'u8', pMask: 'u32', pRel: 'u8', pArcT: 'i32',
  zEvery: 'i32', zTimer: 'i32', zBlocks: 'u8', trueSight: 'u8',
};
const CTOR = { f: Float64Array, u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array, i32: Int32Array };

export function createWorld(cap = 2048) {
  if (cap > ID_MASK + 1) throw new Error('world capacity over ' + (ID_MASK + 1));
  const f = {};
  for (const k in FIELDS) f[k] = new CTOR[FIELDS[k]](cap);
  // Slots used for the first time get gen 1, so no live id is 0.
  const freeStack = new Int32Array(cap);
  let freeN = cap;
  for (let i = 0; i < cap; i++) freeStack[i] = cap - 1 - i; // pop gives the lowest index first
  const used = new Uint8Array(cap); // 0 free, 1 pending spawn, 2 live
  const spawnQ = new Int32Array(cap); let spawnN = 0;
  const killQ = new Int32Array(cap); let killN = 0;
  const live = new Int32Array(cap); let liveN = 0;
  // Side tables for rare, large data, keyed by index. Objects are made once per slot and reused.
  const side = new Array(cap).fill(null);

  const world = {
    cap, f, side, MASK, version: 0,
    get count() { return liveN; },
    live,
    spawn(kind, props) {
      if (freeN === 0) return -1;
      const i = freeStack[--freeN];
      let g = f.gen[i] + 1; if (g > GEN_MAX) g = 1;
      f.gen[i] = g;
      resetSlot(i);
      f.kind[i] = kind | 0;
      // Without props, x, z and yaw are 0 from resetSlot, and so are px, pz and pyaw (no float reads).
      if (props) {
        for (const k in props) if (f[k] !== undefined) f[k][i] = props[k];
        f.px[i] = f.x[i]; f.pz[i] = f.z[i]; f.pyaw[i] = f.yaw[i];
      }
      used[i] = 1;
      spawnQ[spawnN++] = i;
      return i | (g << ID_BITS);
    },
    despawn(id) {
      const i = id & ID_MASK;
      if (!world.alive(id)) return;
      used[i] = 3;
      f.dead[i] = 1;
      killQ[killN++] = i;
    },
    alive(id) {
      if (id < 0) return false;
      const i = id & ID_MASK;
      if (i >= cap) return false;
      return (used[i] === 1 || used[i] === 2) && f.gen[i] === (id >>> ID_BITS);
    },
    // True while the slot holds this id, even if the unit is dead (heroes waiting to respawn).
    idx(id) { return id & ID_MASK; },
    id(i) { return i | (f.gen[i] << ID_BITS); },
    has(id, m) { return world.alive(id) && (f.mask[id & ID_MASK] & m) !== 0; },
    // Live, committed, not dead entities whose mask has any bit of m, in index order.
    each(m, fn) {
      for (let k = 0; k < liveN; k++) {
        const i = live[k];
        if ((f.mask[i] & m) !== 0 && f.dead[i] === 0 && used[i] === 2) fn(i);
      }
    },
    isLive(i) { return used[i] === 2; },
    commit() {
      let changed = spawnN > 0 || killN > 0;
      for (let k = 0; k < killN; k++) {
        const i = killQ[k];
        if (used[i] !== 3) continue;
        used[i] = 0;
        side[i] = null;
        f.mask[i] = 0;
        freeStack[freeN++] = i;
      }
      killN = 0;
      for (let k = 0; k < spawnN; k++) { const i = spawnQ[k]; if (used[i] === 1) used[i] = 2; }
      spawnN = 0;
      if (changed) {
        world.version++;
        liveN = 0;
        for (let i = 0; i < cap; i++) if (used[i] === 2) live[liveN++] = i;
      }
    },
  };

  function resetSlot(i) {
    for (const k in FIELDS) if (k !== 'gen') f[k][i] = 0;
    f.owner[i] = -1; f.target[i] = -1; f.ordTarget[i] = -1; f.atkTarget[i] = -1; f.castTarget[i] = -1;
    f.life[i] = -1; f.atkWind[i] = -1; f.ordSlot[i] = -1; f.castSlot[i] = -1; f.pathH[i] = -1;
    f.lastAttacker[i] = -1; f.aggrVictim[i] = -1; f.aggrTick[i] = -1000000; f.mvLand[i] = -1; f.pAb[i] = -1;
    f.dmgTaken[i] = 1; f.dmgDealt[i] = 1; f.ordField[i] = -1; f.armorMul[i] = 1;
  }

  return world;
}
