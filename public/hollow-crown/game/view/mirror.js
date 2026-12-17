// Sim world -> view world (package GI). The scene view (scene.js) reads a struct of arrays with the
// stand-in world's field names. The mirror copies the engine/sim world into that shape once per tick,
// at the same index (sim id & 4095), so a unit keeps its animator from tick to tick.
// createMirror(ctx, { team, player }) -> { f, count, cap, tick, sync(), idOf(i), each(fn), log(since) }
// - kind: the view kind ('hero', 'creep', 'monster', 'boss', 'structure', 'summon'), anim: the pose-table
//   unit and model: the recipe id (both null when there is none), vision: tiles.
// - Units the player's team cannot see (fog of war) are not alive in the mirror, so the view skips
//   them and the picker never picks them (ARCHITECTURE 8 view/scene.js "hidden units in fog skipped").
// - Attacks: the sim's 'attack' event (windup start) bumps atkSeq and restarts atkT; atkPoint is the
//   time from the attack tick to the sim's land tick, (windTicks - 1) ticks (the sim lands on the
//   windup's last tick; R1 CR-motion 3), so the clip's hit lands on the sim's hit tick (scene.js warps it).
// - Casts (R1 CR-motion 1): 'castStart' bumps castSeq; castPoint is (ticks - 1) ticks, castSlot the
//   slot (0 to 3 = Q W E R), castAb the ability id. 'blink' bumps blinkSeq (Mirrow's landing clip).
// - Deaths: a killed unit with a pose table moves into a corpse slot at index cap + k (CORPSES of them),
//   alive for CORPSE_TICKS with dying = 1 and from = its old index, so scene.js moves its animator
//   there and plays 'death' while the sim reuses the old slot.
// - stun: FLAG.STUN is set; chan: the unit channels; wind: its attack windup runs; hurtSeq: a hero took
//   damage; win: the hero's team won (victory clip).
// - Hits (P3B hit feel): 'damaged' and 'killed' events of units the team can see go into a fixed ring,
//   copied by value (sim payloads are pooled). drainHits() hands the hits since the last drain to
//   scene.feedEvents as one reused batch { n, kind (1 hit, 2 kill), src, tgt (view indices, -1 none),
//   gen, amt, type (DTYPE), flags (DMG), ult (an ultimate's hit: slot R), big (amount >= BIG_HIT of
//   the target's max HP), hero (bits: 1 source is a hero, 2 target is a hero) }. A killed unit with a
//   corpse slot reports the corpse index as tgt and any local gold reward as amt.
// No allocation per tick after the first: every array is made at the world capacity.
import { canLastHit } from '../rules/auto-attack.js';
import { MASK, FLAG, canSee } from '../../engine/sim/index.js';
import { CONFIG } from '../../engine/core/index.js';
import { HEROES } from '../content/heroes.js';
import { UNITS } from '../content/units.js';
import { STRUCTURES } from '../content/structures.js';

// The fountain (mask FOUNTAIN | VISION, no STRUCTURE: creeps and towers must not target it) is in the view
// too, so its model is drawn and it can be hovered (playtest "make the fountain of health more obvious").
// The shop (mask SHOP only) had the same gap: its wagon was never drawn. It is in the view too (playtest follow-up).
const VIEW_MASK = MASK.UNIT | MASK.STRUCTURE | MASK.HERO | MASK.FOUNTAIN | MASK.SHOP;
export const CORPSES = 64;
export const CORPSE_TICKS = 60; // 2 s: the longest death clip, then the corpse goes
const FACTIONS = ['emberhold', 'veilwood'];
const HIT_RING = 512;
const BIG_HIT = 0.18; // share of the target's max HP that makes a hit "big" (hit-stop, large number)

// View facts per sim kind name, made once: { kind, anim, model, faction-specific models }.
function kindFacts(name) {
  if (HEROES[name]) return { kind: 'hero', anim: name, model: name, models: null };
  const u = UNITS[name];
  if (u) {
    const role = u.role || '';
    const kind = role === 'boss' || name === 'cindermaw' ? 'boss' : /camp|monster|neutral|guardian|river/.test(role) || name === 'mirefin' ? 'monster' : 'creep';
    const model = (u.model && (typeof u.model === 'string' ? u.model : u.model.id)) || name;
    return { kind, anim: model, model, models: null };
  }
  const s = STRUCTURES[name];
  if (s) return { kind: 'structure', anim: null, model: null, models: s.models || null };
  return { kind: 'summon', anim: null, model: null, models: null };
}

export function createMirror(ctx, opts = {}) {
  const w = ctx.world, sf = w.f, simCap = w.cap, cap = simCap + CORPSES;
  const f = {
    x: new Float32Array(cap), z: new Float32Array(cap), px: new Float32Array(cap), pz: new Float32Array(cap),
    yaw: new Float32Array(cap), pyaw: new Float32Array(cap), hp: new Float32Array(cap), hpMax: new Float32Array(cap),
    team: new Uint8Array(cap), alive: new Uint8Array(cap), kind: new Array(cap).fill(null), anim: new Array(cap).fill(null),
    model: new Array(cap).fill(null), rig: new Uint8Array(cap), light: new Uint8Array(cap), gen: new Uint32Array(cap),
    atkEvery: new Float32Array(cap), atkPoint: new Float32Array(cap), atkT: new Float32Array(cap), atkSeq: new Uint32Array(cap),
    tgt: new Int32Array(cap).fill(-1), vision: new Float32Array(cap), seen: new Uint8Array(cap), simId: new Int32Array(cap).fill(-1),
    lastHit: new Uint8Array(cap),
    mana: new Float32Array(cap), manaMax: new Float32Array(cap),
    castSeq: new Uint32Array(cap), castT: new Float32Array(cap), castPoint: new Float32Array(cap), castSlot: new Int8Array(cap), castAb: new Array(cap).fill(null),
    blinkSeq: new Uint32Array(cap), hurtSeq: new Uint32Array(cap), stun: new Uint8Array(cap), chan: new Uint8Array(cap), wind: new Uint8Array(cap),
    dying: new Uint8Array(cap), dieT: new Uint16Array(cap), from: new Int32Array(cap).fill(-1), win: new Uint8Array(cap),
  };
  const facts = ctx.kindList.map((k) => kindFacts(k.name));
  let count = 0, team = opts.team | 0, winner = -1;
  const LOG = 1024;
  const log = new Array(LOG).fill(null).map(() => ({ tick: -1, type: '', id: -1 }));
  let logHead = 0, logN = 0;
  const note = (type, i) => { const e = log[logHead]; e.tick = ctx.tick; e.type = type; e.id = i; logHead = (logHead + 1) % LOG; if (logN < LOG) logN++; };

  ctx.events.on('attack', (e) => {
    if (!w.alive(e.unit)) return;
    const i = w.idx(e.unit);
    f.atkSeq[i]++; f.atkT[i] = 0;
    f.atkPoint[i] = Math.max(1, sf.windTicks[i] - 1) * CONFIG.dt;
    f.atkEvery[i] = Math.max(sf.atkTicks[i] * CONFIG.dt, f.atkPoint[i] + CONFIG.dt);
    f.tgt[i] = w.alive(e.target) ? w.idx(e.target) : -1;
    note('attack', i);
  });
  ctx.events.on('castStart', (e) => {
    const i = w.idx(e.unit);
    if (f.simId[i] !== e.unit && !w.alive(e.unit)) return;
    f.castSeq[i]++; f.castT[i] = 0;
    f.castPoint[i] = Math.max(0, (e.ticks | 0) - 1) * CONFIG.dt;
    f.castSlot[i] = typeof e.slot === 'number' ? e.slot : 'QWER'.indexOf(e.slot);
    f.castAb[i] = e.ability || null;
    if (f.alive[i] && f.seen[i]) note('castStart', i); // only casts the team can see are logged
  });
  // Hit ring (P3B): copied by value, drained by the scene once a frame.
  const H = {
    n: 0, kind: new Uint8Array(HIT_RING), src: new Int32Array(HIT_RING), tgt: new Int32Array(HIT_RING), gen: new Uint32Array(HIT_RING),
    amt: new Float32Array(HIT_RING), type: new Uint8Array(HIT_RING), flags: new Uint16Array(HIT_RING), ult: new Uint8Array(HIT_RING),
    big: new Uint8Array(HIT_RING), hero: new Uint8Array(HIT_RING),
  };
  let hitN = 0;
  const abList = ctx.abilities && ctx.abilities.list;
  const hitPush = (kind, src, t, amt, type, flags, ab) => {
    if (hitN >= HIT_RING) return; // a frame with more hits than the ring: the rest are dropped
    const k = hitN++;
    const si = src >= 0 && w.alive(src) ? w.idx(src) : -1;
    H.kind[k] = kind; H.src[k] = si; H.tgt[k] = t; H.gen[k] = f.gen[t]; H.amt[k] = amt; H.type[k] = type; H.flags[k] = flags;
    const def = ab >= 0 && abList ? abList[ab] : null;
    H.ult[k] = def && def.slot === 'R' ? 1 : 0;
    const hm = (t < simCap ? sf.hpMax[t] : f.hpMax[t]) || 1;
    H.big[k] = kind === 1 && amt >= BIG_HIT * hm ? 1 : 0;
    H.hero[k] = (si >= 0 && (sf.mask[si] & MASK.HERO) ? 1 : 0) | (t < simCap ? (sf.mask[t] & MASK.HERO ? 2 : 0) : (f.kind[t] === 'hero' ? 2 : 0));
  };
  ctx.events.on('damaged', (e) => {
    if (!(e.amount > 0) || !w.alive(e.target)) return;
    const i = w.idx(e.target);
    if (!f.seen[i] && sf.team[i] !== team) return; // hidden in fog: no flash, no number
    hitPush(1, e.source, i, e.amount, e.type, e.flags, e.ability);
  });
  ctx.events.on('blink', (e) => { if (w.alive(e.unit)) f.blinkSeq[w.idx(e.unit)]++; });
  ctx.events.on('damaged', (e) => {
    if (e.amount > 0 && w.alive(e.target) && (sf.mask[w.idx(e.target)] & MASK.HERO)) f.hurtSeq[w.idx(e.target)]++;
  });
  // A killed unit with a pose table keeps its picture for the death clip in a corpse slot.
  let corpseNext = 0;
  // (Sim events arrive after the tick, when the unit may be despawned: the mirror's last copy is used.)
  ctx.events.on('killed', (e) => {
    const i = w.idx(e.target);
    if (f.simId[i] !== e.target || !f.anim[i] || !f.seen[i]) return;
    const j = simCap + corpseNext;
    corpseNext = (corpseNext + 1) % CORPSES;
    f.x[j] = f.px[j] = f.x[i]; f.z[j] = f.pz[j] = f.z[i]; f.yaw[j] = f.pyaw[j] = f.yaw[i];
    f.hp[j] = 0; f.hpMax[j] = f.hpMax[i] || 1; f.team[j] = f.team[i]; f.kind[j] = f.kind[i]; f.anim[j] = f.anim[i];
    f.model[j] = f.model[i]; f.rig[j] = f.rig[i]; f.light[j] = 0; f.gen[j] = f.gen[i]; f.simId[j] = e.target;
    f.atkSeq[j] = 0; f.castSeq[j] = 0; f.tgt[j] = -1; f.vision[j] = 0; f.seen[j] = 1; f.stun[j] = 0; f.chan[j] = 0;
    f.dying[j] = 1; f.dieT[j] = 0; f.from[j] = i; f.alive[j] = 1;
    if (j + 1 > count) count = j + 1;
    note('death', j);
    hitPush(2, e.source, j, 0, 0, 0, -1);
  });
  ctx.events.on('creepBounty', (e) => {
    if (e.unit !== opts.player) return;
    // Death comes first in the same flush. Only attach gold to a visible corpse.
    for (let k = hitN - 1; k >= 0; k--) if (H.kind[k] === 2 && f.simId[H.tgt[k]] === e.target) {
      H.amt[k] = e.gold;
      break;
    }
  });

  const m = {
    f, cap,
    get count() { return count; },
    get tick() { return ctx.tick; },
    get team() { return team; },
    setTeam(t) { team = t | 0; },
    // The winning team's heroes play their victory clip (-1: nobody).
    setWinner(t) { winner = t; },
    // Copy the sim world. Call after each sim tick (and once after setup).
    sync() {
      const live = w.live, n = w.count;
      const self = opts.player !== undefined && w.alive(opts.player) ? w.idx(opts.player) : -1;
      let hi = 0;
      f.alive.fill(0, 0, Math.min(count, simCap));
      for (let k = 0; k < n; k++) {
        const i = live[k];
        const mask = sf.mask[i];
        if (!(mask & VIEW_MASK) || (mask & (MASK.PROJECTILE | MASK.ZONE))) continue;
        const id = w.id(i);
        const fa = facts[sf.kind[i]];
        if (f.simId[i] !== id) {
          // a new unit in this slot: start it where it stands, facing its own yaw
          f.simId[i] = id; f.gen[i]++;
          f.px[i] = sf.x[i]; f.pz[i] = sf.z[i]; f.pyaw[i] = sf.yaw[i];
          f.atkSeq[i] = 0; f.atkT[i] = 0; f.tgt[i] = -1; f.atkEvery[i] = 0; f.atkPoint[i] = 0;
          f.castSeq[i] = 0; f.castT[i] = 0; f.blinkSeq[i] = 0; f.hurtSeq[i] = 0;
          f.kind[i] = fa.kind; f.anim[i] = fa.anim;
          f.model[i] = fa.models ? fa.models[FACTIONS[sf.team[i]] || 'emberhold'] || null : fa.model;
          f.rig[i] = fa.anim ? 1 : 0; f.light[i] = 1;
        } else {
          f.px[i] = sf.px[i]; f.pz[i] = sf.pz[i]; f.pyaw[i] = sf.pyaw[i];
        }
        f.x[i] = sf.x[i]; f.z[i] = sf.z[i]; f.yaw[i] = sf.yaw[i];
        f.hp[i] = sf.hp[i]; f.hpMax[i] = sf.hpMax[i] || 1; f.mana[i] = sf.mana[i]; f.manaMax[i] = sf.manaMax[i];
        f.team[i] = sf.team[i]; f.vision[i] = sf.vision[i];
        if (f.atkSeq[i]) f.atkT[i] += CONFIG.dt;
        if (f.castSeq[i]) f.castT[i] += CONFIG.dt;
        const fl = sf.flags[i];
        f.stun[i] = fl & FLAG.STUN ? 1 : 0; f.chan[i] = fl & FLAG.CHANNELING ? 1 : 0; f.wind[i] = sf.atkWind[i] >= 0 ? 1 : 0;
        f.win[i] = winner >= 0 && sf.team[i] === winner && (mask & MASK.HERO) ? 1 : 0;
        const see = !sf.dead[i] && (sf.team[i] === team || (mask & (MASK.STRUCTURE | MASK.FOUNTAIN | MASK.SHOP)) !== 0 || canSee(ctx, team, id));
        f.seen[i] = see ? 1 : 0;
        f.lastHit[i] = see && self >= 0 && sf.team[self] === team && canLastHit(w, self, i) ? 1 : 0;
        f.alive[i] = see ? 1 : 0;
        if (i + 1 > hi) hi = i + 1;
      }
      // corpses: held still for CORPSE_TICKS, then gone
      for (let j = simCap; j < cap; j++) {
        if (!f.dying[j]) continue;
        f.px[j] = f.x[j]; f.pz[j] = f.z[j]; f.pyaw[j] = f.yaw[j];
        if (++f.dieT[j] >= CORPSE_TICKS) { f.dying[j] = 0; f.alive[j] = 0; f.from[j] = -1; continue; }
        f.alive[j] = 1;
        if (j + 1 > hi) hi = j + 1;
      }
      count = Math.max(hi, 0);
    },
    // Hits since the last drain (see the top of this file). The batch is reused: read it before the
    // next drain. hitBatch: the same object, for a caller that drains later.
    drainHits() { H.n = hitN; hitN = 0; return H; },
    get hitBatch() { return H; },
    idOf: (i) => (i >= 0 && i < simCap && f.alive[i] ? f.simId[i] : -1),
    indexOf: (id) => (w.alive(id) ? w.idx(id) : -1),
    each(fn) { for (let i = 0; i < count; i++) if (f.alive[i]) fn(i); },
    log(since = 0) {
      const out = [];
      for (let k = 0; k < logN; k++) { const e = log[(logHead - logN + k + LOG) % LOG]; if (e.tick >= since) out.push({ tick: e.tick, type: e.type, id: e.id }); }
      return out;
    },
    clear() { f.alive.fill(0); f.dying.fill(0); f.from.fill(-1); count = 0; hitN = 0; },
  };
  m.sync();
  return m;
}
