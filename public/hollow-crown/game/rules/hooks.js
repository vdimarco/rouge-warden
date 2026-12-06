// Kit code: the parts of hero kits that data alone cannot say (ARCHITECTURE 8). Package G3.
// - Ability hook ops (registered once with engine/sim registerHook; each takes (ctx, scope, op)):
//   bankedHeatBurst, wickBolt, notCaster, selfTarget, healPctMax, elderGrow, elderShrink, cleave.
// - Per-match kit state in ctx.hc (typed arrays by entity index), made by installHooks(ctx).
// - Traits: Heavy Frame (tower damage -10%), Candlehat (night vision 9), Warm Breath (heals and shields
//   give +10% speed), Night-born (night buff), Deep Roots (regen after standing 1 s), Resonance (every 4th cast).
// - Night swaps: Moth Flit's night range and cooldown (setNight).
// - Vision per hero from the day factor (BIBLE 9.1), Candlehat, Lampsnuffer (2 tiles).
// game/rules wraps kitDamage and kitAttackDamage into its own hooks; a test may install these alone.
import {
  registerHook, runEffects, applyStatus, dispel, statusCount, queueDamage, setBase, getBase, recompute, rankAt, MASK, DMG,
} from '../../engine/sim/index.js';
import { HEROES, HERO_IDS } from '../content/heroes.js';
import { ABILITY_BY_ID } from '../content/abilities.js';
import { ECONOMY } from '../content/economy.js';

export const HOOK_NAMES = ['bankedHeatBurst', 'wickBolt', 'notCaster', 'selfTarget', 'healPctMax', 'elderGrow', 'elderShrink', 'cleave'];
// Kit codes in ctx.hc.kit: 0 for units that are not heroes, 1..6 in HERO_IDS order.
export const KIT = Object.freeze(Object.fromEntries(HERO_IDS.map((id, k) => [id, k + 1])));
const BRANNOC = KIT.brannoc, SELA = KIT.sela, ORIEL = KIT.oriel, MIRROW = KIT.mirrow, GORRUM = KIT.gorrum, WREN = KIT.wren;
const HEAT_MAX = 10;
const ELDER_SCALE = 1.5;
const CLEAVE = { share: 0.5, length: 1.8, cosHalf: Math.cos(Math.PI / 4) }; // a 90 deg cone in front
const WICK = { bolts: 10, half: 30 }; // 10 bolts across 60 deg

// Effects the hooks run (compiled on first use by runEffects).
const BURST_FX = [{ op: 'area', at: 'self', radius: 2, mask: 'enemy', effects: [
  { op: 'damage', type: 'arcane', amount: [60, 100, 140] }, { op: 'status', id: 'stun', duration: 0.8 },
] }];
const BOLT_FX = [{ op: 'projectile', kind: 'free', speed: 22, radius: 0.3, range: 8, pierce: 0, mask: 'enemy', onHit: [
  { op: 'damage', type: 'arcane', amount: [45, 65, 85] },
] }];

// ---------- scopes for hooks: one per depth, so nested hooks never share one ----------
const POOL = [];
function sub(s) {
  const d = s.depth + 1;
  let c = POOL[d];
  if (!c) c = POOL[d] = { caster: -1, target: -1, x: 0, z: 0, dx: 0, dz: 0, rank: 1, value: 0, team: 0, ability: -1, pulse: 0, depth: d };
  c.caster = s.caster; c.target = s.target; c.x = s.x; c.z = s.z; c.dx = s.dx; c.dz = s.dz;
  c.rank = s.rank; c.value = s.value; c.team = s.team; c.ability = s.ability; c.pulse = s.pulse; c.depth = d;
  return c;
}
const live = (ctx, id) => ctx.world.alive(id) && !ctx.world.f.dead[ctx.world.idx(id)];

// ---------- hook ops ----------
registerHook('bankedHeatBurst', (ctx, s) => {
  if (!ctx.hc || !live(ctx, s.caster)) return;
  const i = ctx.world.idx(s.caster);
  if (ctx.hc.heat[i] < HEAT_MAX) return;
  ctx.hc.heat[i] = 0;
  dispel(ctx, s.caster, 'strong', ctx.hc.only.heatReady);
  runEffects(ctx, BURST_FX, sub(s));
  emit(ctx, 'heatBurst', s.caster);
});

registerHook('wickBolt', (ctx, s) => {
  const p = s.pulse < 1 ? 1 : s.pulse > WICK.bolts ? WICK.bolts : s.pulse;
  const a = (-WICK.half + (2 * WICK.half) * (p - 1) / (WICK.bolts - 1)) * Math.PI / 180;
  const c = sub(s), ca = ctx.cos(a), sa = ctx.sin(a);
  c.dx = s.dx * ca - s.dz * sa; c.dz = s.dx * sa + s.dz * ca;
  c.target = -1;
  runEffects(ctx, BOLT_FX, c);
});

registerHook('notCaster', (ctx, s, op) => { if (s.target !== s.caster) runEffects(ctx, op.fx, sub(s)); });

registerHook('selfTarget', (ctx, s, op) => { const c = sub(s); c.target = s.caster; runEffects(ctx, op.fx, c); });

const HEAL = { source: -1, target: -1, amount: 0, type: 'heal', flags: 0, ability: -1 };
registerHook('healPctMax', (ctx, s, op) => {
  if (!live(ctx, s.target)) return;
  const pct = Array.isArray(op.pct) ? op.pct[Math.min(op.pct.length, Math.max(1, s.rank)) - 1] : op.pct;
  HEAL.source = s.caster; HEAL.target = s.target; HEAL.amount = ctx.world.f.hpMax[ctx.world.idx(s.target)] * pct / 100;
  queueDamage(ctx, HEAL);
});

registerHook('elderGrow', (ctx, s) => {
  if (!ctx.hc || !live(ctx, s.target)) return;
  const i = ctx.world.idx(s.target);
  ctx.hc.size[i] = ELDER_SCALE;
  ctx.world.f.radius[i] = ctx.hc.baseRadius[i] * ELDER_SCALE;
});
registerHook('elderShrink', (ctx, s) => {
  if (!ctx.hc || !ctx.world.alive(s.target)) return;
  const i = ctx.world.idx(s.target);
  ctx.hc.size[i] = 1;
  ctx.world.f.radius[i] = ctx.hc.baseRadius[i];
});

// Elder Rising: half the attack's damage to other enemies in a 1.8 tile cone in front.
const HIT = { source: -1, target: -1, amount: 0, type: 'steel', flags: 0, ability: -1 };
registerHook('cleave', (ctx, s) => {
  if (!ctx.hc || !live(ctx, s.caster)) return;
  const w = ctx.world, f = w.f, i = w.idx(s.caster), out = ctx.hc.out;
  const n = ctx.ensureHash().queryCircle(f.x[i], f.z[i], f.radius[i] + CLEAVE.length, MASK.UNIT, out);
  for (let k = 0; k < n; k++) {
    const j = out[k];
    if (j === i || f.dead[j] || f.team[j] === f.team[i] || (f.mask[j] & MASK.STRUCTURE) || w.id(j) === s.target) continue;
    const dx = f.x[j] - f.x[i], dz = f.z[j] - f.z[i], l = Math.sqrt(dx * dx + dz * dz);
    if (l > 1e-9 && (dx * s.dx + dz * s.dz) / l < CLEAVE.cosHalf) continue;
    HIT.source = s.caster; HIT.target = w.id(j); HIT.amount = f.damage[i] * CLEAVE.share;
    queueDamage(ctx, HIT);
  }
});

// ---------- per-match state ----------
// Rule and kit events carry plain small objects; they are rare (a few a second at most).
function emit(ctx, type, unit, extra) { ctx.events.emit(type, { type, unit, tick: ctx.tick, ...extra }); }

export function installHooks(ctx) {
  if (ctx.hc) return ctx.hc;
  const cap = ctx.world.cap;
  const sid = (id) => ctx.statusDefs.byId.get(id);
  const hc = ctx.hc = {
    kit: new Uint8Array(cap), heat: new Uint8Array(cap), heatTick: new Int32Array(cap).fill(-1),
    casts: new Uint8Array(cap), still: new Int32Array(cap), size: new Float64Array(cap).fill(1), baseRadius: new Float64Array(cap),
    attackZero: new Uint8Array(cap), out: new Int32Array(cap),
    heroes: [], night: false, daylight: 1,
    sid: {
      heatReady: sid('heat-ready'), quickStep: sid('sela.quick-step'), mending: sid('mending'), nightOn: sid('night-born-on'),
      rootsOn: sid('deep-roots-on'), snuffed: sid('mirrow.snuffed'), warm: sid('warm-breath-speed'),
    },
    only: {}, // dispel opts objects, made once
    mothFlit: ctx.abilities.byId.has('mirrow.e') ? ctx.abilities.list[ctx.abilities.byId.get('mirrow.e')] : null,
  };
  for (const k in hc.sid) hc.only[k] = { id: hc.sid[k] };
  const h = ctx.hooks;
  h.onDamage = kitDamage;
  h.attackDamage = kitAttackDamage;
  h.onHeal = kitHeal;
  h.isNight = (c) => c.hc.night;
  // Resonance: every 4th ability cast (Q W E R, not items) refunds 30 mana.
  ctx.events.on('cast', (ev) => {
    const w = ctx.world;
    if (ev.slot > 3 || !w.alive(ev.unit)) return;
    const i = w.idx(ev.unit);
    if (hc.kit[i] !== WREN) return;
    if (++hc.casts[i] >= 4) {
      hc.casts[i] = 0;
      const f = w.f;
      f.mana[i] = Math.min(f.manaMax[i], f.mana[i] + 30);
      emit(ctx, 'resonance', ev.unit);
    }
  });
  return hc;
}

// Mark a spawned unit as a hero of a kit: trait status, base radius, vision. Call once after spawnUnit.
export function markHero(ctx, id, heroId) {
  const hc = installHooks(ctx);
  const i = ctx.world.idx(id);
  hc.kit[i] = KIT[heroId] || 0;
  hc.heat[i] = 0; hc.casts[i] = 0; hc.still[i] = 0; hc.size[i] = 1;
  hc.baseRadius[i] = ctx.world.f.radius[i];
  if (!hc.heroes.includes(id)) hc.heroes.push(id);
  const trait = HEROES[heroId] && HEROES[heroId].traitStatus;
  if (trait) applyStatus(ctx, id, trait, id, { ticks: -1 });
  updateVision(ctx, id);
}

// After a revive: size back to normal, heat kept at 0.
export function resetUnit(ctx, id) {
  const hc = ctx.hc, i = ctx.world.idx(id);
  if (!hc) return;
  hc.size[i] = 1; hc.heat[i] = 0; hc.still[i] = 0;
  if (hc.baseRadius[i] > 0) ctx.world.f.radius[i] = hc.baseRadius[i];
  updateVision(ctx, id);
}

// Night on or off: Night-born and Moth Flit's night numbers (BIBLE 4.4).
export function setNight(ctx, on) {
  const hc = installHooks(ctx);
  hc.night = !!on;
  const def = hc.mothFlit;
  if (def) {
    const src = ABILITY_BY_ID['mirrow.e'];
    def.range = on ? src.nightRange : src.range;
    def.cooldown = on ? src.nightCooldown : src.cooldown;
  }
  for (const id of hc.heroes) syncNightBorn(ctx, id);
}
// Day factor 1 (day) to 0 (night): hero vision blends between the two.
export function setDaylight(ctx, d) { installHooks(ctx).daylight = d < 0 ? 0 : d > 1 ? 1 : d; }

function syncNightBorn(ctx, id) {
  const hc = ctx.hc, w = ctx.world;
  if (!live(ctx, id) || hc.kit[w.idx(id)] !== MIRROW) return;
  const has = statusCount(ctx, id, hc.sid.nightOn) > 0;
  if (hc.night && !has) applyStatus(ctx, id, hc.sid.nightOn, id, { ticks: -1 });
  else if (!hc.night && has) dispel(ctx, id, 'strong', hc.only.nightOn);
}

// Hero vision (BIBLE 9.1): day 13, night 7 (Sela 9), blended by the day factor; Lampsnuffer gives 2.
export function updateVision(ctx, id) {
  const hc = ctx.hc, w = ctx.world, V = ECONOMY.vision;
  if (!hc || !w.alive(id)) return;
  const i = w.idx(id);
  if (!hc.kit[i]) return;
  let v;
  if (statusCount(ctx, id, hc.sid.snuffed) > 0) v = V.snuffed;
  else { const night = hc.kit[i] === SELA ? V.candleNight : V.night; v = night + (V.day - night) * hc.daylight; }
  if (getBase(ctx, id, 'vision') !== v) { setBase(ctx, id, 'vision', v); recompute(ctx, i); }
}

// Once per tick (game/rules calls it): Deep Roots, Night-born, vision every 3 ticks.
const ROOTS_TICKS = 30;
export function stepTraits(ctx) {
  const hc = ctx.hc;
  if (!hc) return;
  const w = ctx.world, f = w.f, list = hc.heroes;
  for (let k = 0; k < list.length; k++) {
    const id = list[k];
    if (!w.alive(id)) continue;
    const i = w.idx(id);
    if (f.dead[i]) continue;
    if (hc.kit[i] === GORRUM) {
      const still = f.vx[i] === 0 && f.vz[i] === 0 && f.mvT[i] === 0;
      if (still) { if (++hc.still[i] === ROOTS_TICKS) applyStatus(ctx, id, hc.sid.rootsOn, id, { ticks: -1 }); }
      else { if (hc.still[i] >= ROOTS_TICKS) dispel(ctx, id, 'strong', hc.only.rootsOn); hc.still[i] = 0; }
    }
    if (ctx.tick % 3 === 0) { updateVision(ctx, id); if (hc.kit[i] === MIRROW) syncNightBorn(ctx, id); }
  }
}

// ---------- damage hooks (wrapped by game/rules) ----------
// Banked Heat gain, Heavy Frame, Mending Draught breaking on hero or tower damage. Returns the amount.
export function kitDamage(ctx, src, tgt, amount, type, flags) {
  const hc = ctx.hc, w = ctx.world, f = w.f;
  if (!hc || !(amount > 0) || !w.alive(src)) return amount;
  const t = w.idx(tgt), s = w.idx(src);
  if (!hc.kit[t] || f.team[s] === f.team[t]) return amount;
  const bySide = (f.mask[s] & (MASK.HERO | MASK.STRUCTURE)) !== 0;
  if (!bySide) return amount;
  const kit = hc.kit[t];
  if (kit === BRANNOC) {
    if (f.mask[s] & MASK.STRUCTURE) amount *= 0.9; // Heavy Frame
    // Banked Heat: one Heat per hit; damage over time ticks (no attack, no first hit this tick) count once a tick.
    if (rankAt(ctx, tgt, 2) > 0 && hc.heat[t] < HEAT_MAX && ((flags & DMG.ATTACK) || hc.heatTick[t] !== ctx.tick)) {
      hc.heatTick[t] = ctx.tick;
      if (++hc.heat[t] === HEAT_MAX) applyStatus(ctx, tgt, hc.sid.heatReady, tgt, { ticks: -1 });
    }
  }
  if (ctx.status.count[t] && statusCount(ctx, tgt, hc.sid.mending) > 0) dispel(ctx, tgt, 'strong', hc.only.mending);
  return amount;
}

// Quick Step's bonus on Sela's next attack; units whose attack is all in an onAttack effect deal 0 here.
export function kitAttackDamage(ctx, src, tgt, amount) {
  const hc = ctx.hc, w = ctx.world;
  if (!hc) return amount;
  const s = w.idx(src);
  if (hc.attackZero[s]) return 0;
  if (hc.kit[s] === SELA && ctx.status.count[s]) {
    const st = ctx.status, base = s * 16, q = hc.sid.quickStep;
    for (let k = base; k < base + 16; k++) {
      if (st.def[k] === q) { amount += st.value[k]; dispel(ctx, src, 'strong', hc.only.quickStep); break; }
    }
  }
  return amount;
}

// Warm Breath: whoever Oriel heals gets +10% speed for 1.5 s.
const WARM = { duration: 1.5 };
export function kitHeal(ctx, src, tgt, amount) {
  const hc = ctx.hc, w = ctx.world;
  if (!hc || !(amount > 0) || !w.alive(src) || hc.kit[w.idx(src)] !== ORIEL || !live(ctx, tgt)) return;
  applyStatus(ctx, tgt, hc.sid.warm, src, WARM);
}
