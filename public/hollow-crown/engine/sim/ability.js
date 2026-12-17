// Abilities as data: a small effect interpreter, load-time validation, casting rules, delayed effects
// and zones. Numbers may be arrays per rank; the interpreter picks the value for the current rank.
// Validation errors name the ability (or status) id and the path, for example
// "ability oops: effects[0].effects[0].op: unknown op damag".
// Source: research/engine.md 9; Robert Nystrom, "Game Programming Patterns" (Type Object, Bytecode).
import { MASK, FLAG, DMG, kindOk } from './world.js';
import { STAT } from './stats.js';
import { STACK, DISPEL, applyStatus, dispel, refreshFlags, fireTrigger, TRIG, statusCount } from './status.js';
import { pushDamage, DTYPE } from './combat.js';
import { spawnProjectile, PKIND, REL } from './projectile.js';
import { EV, takeEvent } from './evpool.js';

export const OPS = Object.freeze(['damage', 'heal', 'status', 'dispel', 'projectile', 'area', 'line', 'cone', 'dash', 'blink',
  'knock', 'pull', 'leap', 'summon', 'spawnZone', 'shield', 'mana', 'setCooldown', 'chain', 'delay', 'repeat', 'if',
  'light', 'reveal', 'hook']);
export const TARGETS = Object.freeze(['point', 'unit', 'none', 'direction', 'area', 'passive', 'toggle']);
export const SLOT_COUNT = 10; // four hero skills and up to six distinct item actives
const SLOT_NAMES = { Q: 0, W: 1, E: 2, R: 3, T: 4, I1: 5, I2: 6, I3: 7 };
const MAX_DEPTH = 16;
const ticksOf = (s) => (s > 0 ? Math.ceil(s * 30 - 1e-9) : 0);

// ---------- validation ----------
const DT = ['steel', 'arcane', 'true'];
const SCHEMA = {
  damage: { req: { amount: 'numv', type: DT }, opt: { scale: 'num', bonusMissingHp: 'num', attack: 'bool', mask: 'mask' } },
  heal: { req: { amount: 'numv' }, opt: { scale: 'num' } },
  status: { req: { id: 'status' }, opt: { duration: 'num', value: 'numv', to: ['target', 'self'] } },
  dispel: { opt: { kind: ['basic', 'strong'], id: 'status', buffs: 'bool' } },
  projectile: { req: { kind: ['free', 'tracking', 'arc'], speed: 'num' }, opt: { radius: 'num', range: 'num', pierce: 'num', mask: 'mask', onHit: 'fx', onEnd: 'fx', from: ['caster', 'point'] } },
  area: { req: { radius: 'num' }, opt: { at: ['point', 'self', 'caster', 'target'], mask: 'mask', effects: 'fx' } },
  line: { req: { length: 'num', width: 'num' }, opt: { mask: 'mask', effects: 'fx' } },
  cone: { req: { length: 'num', angle: 'num' }, opt: { mask: 'mask', effects: 'fx' } },
  dash: { req: { distance: 'num' }, opt: { seconds: 'num' } },
  blink: { req: { range: 'num' } },
  knock: { req: { distance: 'num' }, opt: { seconds: 'num', from: ['caster', 'point'] } },
  pull: { req: { distance: 'num' }, opt: { seconds: 'num' } },
  leap: { opt: { seconds: 'num', onLand: 'fx' } },
  summon: { req: { kind: 'str' }, opt: { count: 'num', duration: 'num' } },
  spawnZone: { req: { radius: 'num', duration: 'num' }, opt: { every: 'num', effects: 'fx', mask: 'mask', blocksProjectiles: 'bool', at: ['point', 'self', 'caster', 'target'] } },
  shield: { req: { id: 'status', amount: 'numv' }, opt: { duration: 'num' } },
  mana: { req: { amount: 'numv' } },
  setCooldown: { req: { slot: 'num' }, opt: { seconds: 'num', pct: 'num' } },
  chain: { req: { count: 'num', radius: 'num' }, opt: { mask: 'mask', effects: 'fx' } },
  delay: { req: { seconds: 'num' }, opt: { effects: 'fx' } },
  repeat: { req: { count: 'num', every: 'num' }, opt: { effects: 'fx' } },
  if: { req: { test: ['targetIsHero', 'hpBelow', 'hasStatus', 'hasFlag', 'isNight', 'pulseIs', 'casterHpBelow'] }, opt: { id: 'status', value: 'num', flag: 'str', then: 'fx', else: 'fx' } },
  light: { req: { radius: 'num' }, opt: { color: 'str', duration: 'num' } },
  reveal: { req: { radius: 'num', duration: 'num' }, opt: { trueSight: 'bool' } },
  hook: { req: { name: 'str' } },
};
const NEEDS = { hasStatus: 'id', hpBelow: 'value', casterHpBelow: 'value', hasFlag: 'flag', pulseIs: 'value' };
const REL_WORDS = { enemy: REL.enemy, ally: REL.ally, any: REL.any };
const KIND_WORDS = { unit: MASK.UNIT, hero: MASK.HERO, creep: MASK.CREEP, neutral: MASK.NEUTRAL, structure: MASK.STRUCTURE, summon: MASK.SUMMON };

class DefError extends Error {}
const fail = (owner, path, msg) => { throw new DefError(`${owner}: ${path}: ${msg}`); };

function parseMask(str, owner, path) {
  let rel = 0, kinds = 0;
  for (const w of String(str).trim().split(/\s+/)) {
    if (REL_WORDS[w]) rel = REL_WORDS[w];
    else if (KIND_WORDS[w]) kinds |= KIND_WORDS[w];
    else fail(owner, path, 'unknown mask word ' + w);
  }
  return { rel: rel || REL.enemy, kinds: kinds || MASK.UNIT };
}

function checkNum(v, owner, path, levels, allowValue) {
  if (typeof v === 'number' && Number.isFinite(v)) return;
  if (allowValue && v === 'value') return;
  if (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'number' && Number.isFinite(x))) {
    if (levels && v.length !== levels) fail(owner, path, `has ${v.length} ranks, expected ${levels}`);
    return;
  }
  fail(owner, path, 'expected a number' + (allowValue ? ", a rank array or 'value'" : ' or a rank array'));
}

function compileField(op, key, spec, owner, path, env) {
  const v = op[key];
  const p = path + '.' + key;
  if (Array.isArray(spec)) { if (!spec.includes(v)) fail(owner, p, `expected one of ${spec.join(', ')}, got ${v}`); return; }
  switch (spec) {
    case 'num': checkNum(v, owner, p, env.levels, false); break;
    case 'numv': checkNum(v, owner, p, env.levels, true); break;
    case 'str': if (typeof v !== 'string' || !v) fail(owner, p, 'expected a string'); break;
    case 'bool': if (typeof v !== 'boolean') fail(owner, p, 'expected true or false'); break;
    case 'status': {
      if (!env.statusIds.has(v)) fail(owner, p, 'unknown status ' + v);
      op['_' + key] = env.statusIds.get(v);
      break;
    }
    case 'mask': { const m = parseMask(v, owner, p); op._rel = m.rel; op._kinds = m.kinds; break; }
    case 'fx': op[key] = compileEffects(v, owner, p, env); break;
  }
}

function compileOp(src, owner, path, env) {
  if (!src || typeof src !== 'object') fail(owner, path, 'expected an effect object');
  const sch = SCHEMA[src.op];
  if (!sch) fail(owner, path + '.op', 'unknown op ' + src.op);
  const op = { ...src };
  if (sch.req) for (const k in sch.req) {
    if (op[k] === undefined) fail(owner, path + '.' + k, 'missing');
    compileField(op, k, sch.req[k], owner, path, env);
  }
  if (sch.opt) for (const k in sch.opt) if (op[k] !== undefined) compileField(op, k, sch.opt[k], owner, path, env);
  if (op.op === 'if' && NEEDS[op.test] && op[NEEDS[op.test]] === undefined) fail(owner, path + '.' + NEEDS[op.test], 'missing for test ' + op.test);
  if (op.op === 'if' && op.test === 'hasFlag' && !(op.flag in FLAG)) fail(owner, path + '.flag', 'unknown flag ' + op.flag);
  if (op.op === 'shield') env.shields.add(op._id);
  if (op.op === 'summon' && env.kinds && !(op.kind in env.kinds)) fail(owner, path + '.kind', 'unknown kind ' + op.kind);
  if (op._rel === undefined) { op._rel = REL.enemy; op._kinds = MASK.UNIT; }
  op._code = OPS.indexOf(op.op);
  return op;
}

function compileEffects(list, owner, path, env) {
  if (!Array.isArray(list)) fail(owner, path, 'expected a list of effects');
  return list.map((e, k) => compileOp(e, owner, `${path}[${k}]`, env));
}

const STATUS_FX = ['onTick', 'onApply', 'onExpire', 'onBreak', 'onAttack', 'onAttacked', 'onCast', 'onKill', 'onDamaged'];
const END_ON = { attack: 1, attacked: 2, cast: 4, kill: 8, damaged: 16 };

function compileStatusHead(s, index) {
  const owner = 'status ' + (s && s.id);
  if (!s || typeof s.id !== 'string' || !s.id) fail(owner, 'id', 'missing');
  const stack = s.stack === undefined ? 'refresh' : s.stack;
  if (!(stack in STACK)) fail(owner, 'stack', 'expected refresh, add, independent or strongest');
  const dl = s.dispel === undefined ? 'basic' : s.dispel;
  if (!(dl in DISPEL)) fail(owner, 'dispel', 'expected basic, strong or none');
  if (s.duration !== undefined && !(typeof s.duration === 'number' && s.duration >= 0)) fail(owner, 'duration', 'expected seconds');
  let flagBits = 0;
  for (const [k, fl] of (s.flags || []).entries()) { if (!(fl in FLAG)) fail(owner, `flags[${k}]`, 'unknown flag ' + fl); flagBits |= FLAG[fl]; }
  const mods = (s.mods || []).map((m, k) => {
    const p = `mods[${k}]`;
    if (!(m.stat in STAT)) fail(owner, p + '.stat', 'unknown stat ' + m.stat);
    const kind = m.flat !== undefined ? 0 : m.pct !== undefined ? 1 : m.mult !== undefined ? 2 : -1;
    if (kind < 0) fail(owner, p, 'needs flat, pct or mult');
    const v = kind === 0 ? m.flat : kind === 1 ? m.pct : m.mult;
    const ref = v === 'value' ? 1 : v === '-value' ? -1 : 0;
    if (!ref) checkNum(v, owner, p, 0, false);
    return { s: STAT[m.stat], kind, v: ref ? 0 : v, ref };
  });
  let endOn = 0;
  for (const e of s.endOn || []) { if (!(e in END_ON)) fail(owner, 'endOn', 'unknown ' + e); endOn |= END_ON[e]; }
  if (s.tickEvery !== undefined) checkNum(s.tickEvery, owner, 'tickEvery', 0, false);
  return {
    id: s.id, index, src: s,
    ticks: s.duration > 0 ? ticksOf(s.duration) : -1,
    stack: STACK[stack], maxStacks: s.maxStacks || 1, dispel: DISPEL[dl], debuff: !!s.debuff,
    flagBits, mods, every: s.tickEvery ? ticksOf(s.tickEvery) : 0, endOn,
    upkeep: s.upkeep || 0, amplify: !!s.amplify, isShield: !!s.shield, knock: !!s.knock,
    onTick: null, onApply: null, onExpire: null, onBreak: null, onAttack: null, onAttacked: null, onCast: null, onKill: null, onDamaged: null,
    ui: s.ui, visual: s.visual,
  };
}

function compileAbility(a, index, env) {
  const owner = 'ability ' + (a && a.id);
  if (!a || typeof a.id !== 'string' || !a.id) fail(owner, 'id', 'missing');
  if (!TARGETS.includes(a.target)) fail(owner, 'target', `expected one of ${TARGETS.join(', ')}, got ${a.target}`);
  const levels = a.levels || 0;
  if (levels && !(Number.isInteger(levels) && levels > 0)) fail(owner, 'levels', 'expected a whole number');
  const e = { ...env, levels };
  for (const k of ['range', 'castPoint', 'backswing', 'cooldown']) if (a[k] !== undefined) checkNum(a[k], owner, k, levels, false);
  if (a.cost && a.cost.mana !== undefined) checkNum(a.cost.mana, owner, 'cost.mana', levels, false);
  const def = {
    id: a.id, index, src: a, slot: a.slot, target: a.target, levels: levels || 3,
    range: a.range || 0, cp: a.castPoint || 0, bs: a.backswing || 0, cooldown: a.cooldown || 0, mana: a.cost ? a.cost.mana || 0 : 0,
    effects: compileEffects(a.effects || [], owner, 'effects', e),
    channel: null, passive: -1, toggle: -1, rel: REL.enemy, kinds: MASK.UNIT, ai: a.ai, anim: a.anim, sfx: a.sfx,
  };
  if (a.targetMask) { const m = parseMask(a.targetMask, owner, 'targetMask'); def.rel = m.rel; def.kinds = m.kinds; }
  if (a.channel) {
    const c = a.channel;
    checkNum(c.seconds, owner, 'channel.seconds', levels, false);
    if (c.every !== undefined) checkNum(c.every, owner, 'channel.every', levels, false);
    def.channel = { seconds: c.seconds, every: c.every || 0,
      effects: compileEffects(c.effects || [], owner, 'channel.effects', e), end: compileEffects(c.end || [], owner, 'channel.end', e) };
  }
  for (const k of ['passive', 'toggle']) {
    if (a[k] !== undefined) { if (!env.statusIds.has(a[k])) fail(owner, k, 'unknown status ' + a[k]); def[k] = env.statusIds.get(a[k]); }
  }
  if (a.target === 'passive' && def.passive < 0) fail(owner, 'passive', 'missing for a passive ability');
  if (a.target === 'toggle' && def.toggle < 0) fail(owner, 'toggle', 'missing for a toggle ability');
  return def;
}

// defs: an array of abilities, or { abilities, statuses, kinds }. Returns { list, byId, statuses: { list, byId } }.
export function loadAbilities(defs) {
  const abilities = Array.isArray(defs) ? defs : defs.abilities || [];
  const statuses = Array.isArray(defs) ? [] : defs.statuses || [];
  const statusIds = new Map();
  const sList = statuses.map((s, k) => {
    const d = compileStatusHead(s, k);
    if (statusIds.has(d.id)) fail('status ' + d.id, 'id', 'duplicate id');
    statusIds.set(d.id, k);
    return d;
  });
  const env = { statusIds, shields: new Set(), levels: 0, kinds: Array.isArray(defs) ? null : defs.kinds || null };
  for (const d of sList) for (const k of STATUS_FX) if (d.src[k] !== undefined) d[k] = compileEffects(d.src[k], 'status ' + d.id, k, env);
  const byId = new Map();
  const list = abilities.map((a, k) => {
    const d = compileAbility(a, k, env);
    if (byId.has(d.id)) fail('ability ' + d.id, 'id', 'duplicate id');
    byId.set(d.id, k);
    return d;
  });
  for (const k of env.shields) sList[k].isShield = true;
  return { list, byId, statuses: { list: sList, byId: statusIds } };
}

// ---------- runtime ----------
const hooks = new Map();
export function registerHook(name, fn) { hooks.set(name, fn); }

export const rv = (v, rank) => (typeof v === 'number' ? v : v[(rank > v.length ? v.length : rank < 1 ? 1 : rank) - 1]);

function makeScope() {
  return { caster: -1, target: -1, x: 0, z: 0, dx: 0, dz: 0, rank: 1, value: 0, team: 0, ability: -1, pulse: 0, depth: 0 };
}
export function createEffectState(cap) {
  const scopes = [];
  const outs = [];
  for (let k = 0; k <= MAX_DEPTH + 1; k++) { scopes.push(makeScope()); outs.push(new Int32Array(cap)); }
  return { scopes, outs, delays: [], pool: [], land: new Array(cap).fill(null), zoneFx: new Array(cap).fill(null) };
}

function copyScope(d, s) {
  d.caster = s.caster; d.target = s.target; d.x = s.x; d.z = s.z; d.dx = s.dx; d.dz = s.dz;
  d.rank = s.rank; d.value = s.value; d.team = s.team; d.ability = s.ability; d.pulse = s.pulse;
  return d;
}
function child(ctx, s) {
  const d = s.depth + 1;
  if (d > MAX_DEPTH) throw new Error('effects nested deeper than ' + MAX_DEPTH);
  const c = copyScope(ctx.fx.scopes[d], s);
  c.depth = d;
  return c;
}

// A fresh scope for a caster (tests, game hooks). opts: { target, x, z, dx, dz, rank, value, ability }.
export function scopeFor(ctx, caster, opts = {}) {
  const w = ctx.world, f = w.f;
  const s = makeScope();
  const ci = w.alive(caster) ? w.idx(caster) : -1;
  s.caster = caster;
  s.target = opts.target !== undefined ? opts.target : -1;
  const ti = w.alive(s.target) ? w.idx(s.target) : -1;
  s.x = opts.x !== undefined ? opts.x : ti >= 0 ? f.x[ti] : ci >= 0 ? f.x[ci] : 0;
  s.z = opts.z !== undefined ? opts.z : ti >= 0 ? f.z[ti] : ci >= 0 ? f.z[ci] : 0;
  s.dx = opts.dx || 0; s.dz = opts.dz || 0;
  if (!s.dx && !s.dz && ci >= 0) {
    const dx = s.x - f.x[ci], dz = s.z - f.z[ci], l = Math.sqrt(dx * dx + dz * dz);
    if (l > 1e-9) { s.dx = dx / l; s.dz = dz / l; }
  }
  s.rank = opts.rank || 1; s.value = opts.value || 0; s.team = ci >= 0 ? f.team[ci] : opts.team || 0;
  s.ability = opts.ability === undefined ? -1 : opts.ability;
  return s;
}

// Raw effect lists (from tests or game hooks) are validated and compiled once, then cached.
const compiled = new WeakMap();
function prepare(ctx, effects) {
  if (effects.length === 0 || effects[0]._code !== undefined) return effects;
  let c = compiled.get(effects);
  if (!c) {
    const env = { statusIds: ctx.statusDefs.byId, shields: new Set(), levels: 0, kinds: ctx.content && ctx.content.kinds };
    c = compileEffects(effects, 'effects', 'run', env);
    for (const k of env.shields) ctx.statusDefs.list[k].isShield = true;
    compiled.set(effects, c);
  }
  return c;
}

export function runEffects(ctx, effects, scope) {
  if (!effects) return;
  effects = prepare(ctx, effects);
  for (let k = 0; k < effects.length; k++) runOp(ctx, effects[k], scope);
}

// Effects for a status or trigger: caster is the status source, target the holder.
export function runFrom(ctx, effects, caster, target, rank, value, slot, team) {
  const w = ctx.world, f = w.f;
  const s = ctx.fx.scopes[0];
  s.depth = 0;
  s.caster = caster; s.target = target; s.rank = rank; s.value = value; s.pulse = 0; s.ability = -1;
  const ci = w.alive(caster) ? w.idx(caster) : -1, ti = w.alive(target) ? w.idx(target) : -1;
  s.team = ci >= 0 ? f.team[ci] : team !== undefined && team >= 0 ? team : slot >= 0 ? ctx.status.team[slot] : ti >= 0 ? f.team[ti] : 0;
  s.x = ti >= 0 ? f.x[ti] : ci >= 0 ? f.x[ci] : 0;
  s.z = ti >= 0 ? f.z[ti] : ci >= 0 ? f.z[ci] : 0;
  s.dx = 0; s.dz = 0;
  if (ci >= 0 && ti >= 0) { const dx = f.x[ti] - f.x[ci], dz = f.z[ti] - f.z[ci], l = Math.sqrt(dx * dx + dz * dz); if (l > 1e-9) { s.dx = dx / l; s.dz = dz / l; } }
  runEffects(ctx, effects, s);
}

// Effects at a point (projectile hits, zones, landings, delays).
export function runAt(ctx, effects, caster, target, rank, value, x, z, dx, dz, team, ability) {
  const s = ctx.fx.scopes[0];
  s.depth = 0;
  s.caster = caster; s.target = target; s.rank = rank; s.value = value; s.x = x; s.z = z;
  const l = Math.sqrt(dx * dx + dz * dz);
  s.dx = l > 1e-9 ? dx / l : 0; s.dz = l > 1e-9 ? dz / l : 0;
  s.team = team; s.ability = ability; s.pulse = 0;
  runEffects(ctx, effects, s);
}

function relOk(f, rel, team, j) {
  if (rel === REL.any) return true;
  return rel === REL.ally ? f.team[j] === team : f.team[j] !== team;
}
const valid = (ctx, id) => ctx.world.alive(id) && !ctx.world.f.dead[ctx.world.idx(id)];

// Centre for area-like ops: 'self'/'caster', 'target', else the scope point. Writes ctx.tmpXZ.
function centre(ctx, at, s) {
  const w = ctx.world, f = w.f, c = ctx.tmpXZ;
  c[0] = s.x; c[1] = s.z;
  if ((at === 'self' || at === 'caster') && valid(ctx, s.caster)) { const i = w.idx(s.caster); c[0] = f.x[i]; c[1] = f.z[i]; }
  else if (at === 'target' && valid(ctx, s.target)) { const i = w.idx(s.target); c[0] = f.x[i]; c[1] = f.z[i]; }
  return c;
}

function forTargets(ctx, op, s, n, out) {
  const f = ctx.world.f, w = ctx.world;
  for (let k = 0; k < n; k++) {
    const j = out[k];
    if (f.dead[j] || (f.flags[j] & FLAG.UNTARGETABLE) || !kindOk(f.mask[j], op._kinds) || !relOk(f, op._rel, s.team, j)) continue;
    if (op.effects) { const c = child(ctx, s); c.target = w.id(j); runEffects(ctx, op.effects, c); }
  }
}

function startMotion(ctx, i, kind, vx, vz, ticks) {
  const f = ctx.world.f;
  f.mvKind[i] = kind; f.mvT[i] = ticks; f.mvVx[i] = vx; f.mvVz[i] = vz;
  if (f.atkWind[i] >= 0) f.atkWind[i] = -1;
}

function runOp(ctx, op, s) {
  const w = ctx.world, f = w.f;
  switch (op._code) {
    case 0: { // damage
      if (!valid(ctx, s.target)) return;
      if (op.mask) {
        const t = w.idx(s.target);
        if (!kindOk(f.mask[t], op._kinds) || !relOk(f, op._rel, s.team, t)) return;
      }
      let amount = op.amount === 'value' ? s.value : rv(op.amount, s.rank);
      if (op.scale !== undefined) amount *= rv(op.scale, s.rank);
      if (op.bonusMissingHp) { const t = w.idx(s.target); amount += (f.hpMax[t] - f.hp[t]) * rv(op.bonusMissingHp, s.rank) / 100; }
      pushDamage(ctx, s.caster, s.target, amount, DTYPE[op.type], op.attack ? DMG.ATTACK : DMG.ABILITY, s.ability);
      return;
    }
    case 1: { // heal
      if (!valid(ctx, s.target)) return;
      let amount = op.amount === 'value' ? s.value : rv(op.amount, s.rank);
      if (op.scale !== undefined) amount *= rv(op.scale, s.rank);
      pushDamage(ctx, s.caster, s.target, amount, DTYPE.heal, 0, s.ability);
      return;
    }
    case 2: { // status
      const to = op.to === 'self' ? s.caster : s.target;
      if (!valid(ctx, to)) return;
      const o = ctx.tmpOpts;
      o.duration = op.duration !== undefined ? rv(op.duration, s.rank) : undefined;
      o.value = op.value === undefined || op.value === 'value' ? s.value : rv(op.value, s.rank);
      o.rank = s.rank; o.shield = undefined; o.ticks = undefined;
      applyStatus(ctx, to, op._id, s.caster, o);
      return;
    }
    case 3: { // dispel
      if (!valid(ctx, s.target)) return;
      if (op._id !== undefined) dispel(ctx, s.target, 'strong', { id: op._id });
      else dispel(ctx, s.target, op.kind || 'basic', op.buffs ? { buffs: true } : undefined);
      return;
    }
    case 4: { // projectile
      const ci = valid(ctx, s.caster) ? w.idx(s.caster) : -1;
      const x = op.from === 'point' || ci < 0 ? s.x : f.x[ci], z = op.from === 'point' || ci < 0 ? s.z : f.z[ci];
      const p = ctx.tmpProj;
      p.kind = PKIND[op.kind]; p.owner = s.caster; p.team = s.team; p.target = s.target; p.x = x; p.z = z;
      p.dx = s.dx; p.dz = s.dz; p.tx = s.x; p.tz = s.z; p.speed = rv(op.speed, s.rank);
      p.radius = op.radius !== undefined ? rv(op.radius, s.rank) : 0.3;
      p.range = op.range !== undefined ? rv(op.range, s.rank) : 30;
      p.pierce = op.pierce !== undefined ? rv(op.pierce, s.rank) : 0;
      p.rel = op._rel; p.kinds = op._kinds; p.onHit = op.onHit || null; p.onEnd = op.onEnd || null;
      p.ability = s.ability; p.rank = s.rank; p.value = s.value;
      if (p.kind === PKIND.tracking && !valid(ctx, s.target)) return;
      if (p.kind === PKIND.free && p.dx === 0 && p.dz === 0) p.dx = 1;
      spawnProjectile(ctx, p);
      return;
    }
    case 5: { // area
      const c = centre(ctx, op.at, s);
      const x = c[0], z = c[1];
      const out = ctx.fx.outs[s.depth + 1];
      const n = ctx.ensureHash().queryCircle(x, z, rv(op.radius, s.rank), op._kinds, out);
      forTargets(ctx, op, s, n, out);
      return;
    }
    case 6: { // line from the caster along the direction
      if (!valid(ctx, s.caster)) return;
      const i = w.idx(s.caster), L = rv(op.length, s.rank);
      const out = ctx.fx.outs[s.depth + 1];
      const n = ctx.ensureHash().queryRay(f.x[i], f.z[i], f.x[i] + s.dx * L, f.z[i] + s.dz * L, rv(op.width, s.rank), op._kinds, out);
      forTargets(ctx, op, s, n, out);
      return;
    }
    case 7: { // cone from the caster
      if (!valid(ctx, s.caster)) return;
      const i = w.idx(s.caster), L = rv(op.length, s.rank);
      const out = ctx.fx.outs[s.depth + 1];
      let n = ctx.ensureHash().queryCircle(f.x[i], f.z[i], L, op._kinds, out);
      const cosHalf = ctx.cos(rv(op.angle, s.rank) * Math.PI / 360);
      let m = 0;
      for (let k = 0; k < n; k++) {
        const j = out[k];
        const dx = f.x[j] - f.x[i], dz = f.z[j] - f.z[i], l = Math.sqrt(dx * dx + dz * dz);
        if (l < 1e-9 || (dx * s.dx + dz * s.dz) / l >= cosHalf) out[m++] = j;
      }
      forTargets(ctx, op, s, m, out);
      return;
    }
    case 8: { // dash
      if (!valid(ctx, s.caster)) return;
      const i = w.idx(s.caster), d = rv(op.distance, s.rank);
      const t = Math.max(1, ticksOf(op.seconds !== undefined ? rv(op.seconds, s.rank) : d / 20));
      startMotion(ctx, i, 1, s.dx * d / t, s.dz * d / t, t);
      const ev = takeEvent(ctx.evp, EV.dash);
      ev.unit = s.caster;
      ctx.events.emit('dash', ev);
      return;
    }
    case 9: { // blink
      if (!valid(ctx, s.caster)) return;
      const i = w.idx(s.caster), r = rv(op.range, s.rank);
      let dx = s.x - f.x[i], dz = s.z - f.z[i];
      const l = Math.sqrt(dx * dx + dz * dz);
      if (l > r) { dx = dx / l * r; dz = dz / l * r; }
      // step back along the line until the spot is free
      for (let k = 0; k <= 10; k++) {
        const t = 1 - k / 10, x = f.x[i] + dx * t, z = f.z[i] + dz * t;
        if (!ctx.blocked(x, z, f.radius[i])) { f.x[i] = f.px[i] = x; f.z[i] = f.pz[i] = z; break; }
      }
      f.moveMode[i] = 0;
      const ev = takeEvent(ctx.evp, EV.blink);
      ev.unit = s.caster; ev.x = f.x[i]; ev.z = f.z[i];
      ctx.events.emit('blink', ev);
      return;
    }
    case 10: case 11: { // knock (away), pull (toward the caster)
      if (!valid(ctx, s.target)) return;
      const j = w.idx(s.target);
      if (f.flags[j] & FLAG.KNOCK_IMMUNE) return;
      if (f.mask[j] & MASK.STRUCTURE) return;
      let ox = s.x, oz = s.z;
      if ((op._code === 11 || op.from !== 'point') && valid(ctx, s.caster)) { const i = w.idx(s.caster); ox = f.x[i]; oz = f.z[i]; }
      let dx = f.x[j] - ox, dz = f.z[j] - oz;
      let l = Math.sqrt(dx * dx + dz * dz);
      if (l < 1e-9) { dx = s.dx || 1; dz = s.dz; l = Math.sqrt(dx * dx + dz * dz); }
      dx /= l; dz /= l;
      let d = rv(op.distance, s.rank);
      if (op._code === 11) { dx = -dx; dz = -dz; const room = l - 0.5; if (d > room) d = room > 0 ? room : 0; }
      const t = Math.max(1, ticksOf(op.seconds !== undefined ? rv(op.seconds, s.rank) : 0.3));
      startMotion(ctx, j, op._code === 10 ? 2 : 3, dx * d / t, dz * d / t, t);
      return;
    }
    case 12: { // leap to the point; onLand runs there
      if (!valid(ctx, s.caster)) return;
      const i = w.idx(s.caster);
      const t = Math.max(1, ticksOf(op.seconds !== undefined ? rv(op.seconds, s.rank) : 0.5));
      startMotion(ctx, i, 4, (s.x - f.x[i]) / t, (s.z - f.z[i]) / t, t);
      f.mvTx[i] = s.x; f.mvTz[i] = s.z;
      ctx.fx.land[i] = op.onLand ? { fx: op.onLand, rank: s.rank, value: s.value, ability: s.ability } : null;
      const ev = takeEvent(ctx.evp, EV.leap);
      ev.unit = s.caster; ev.x = s.x; ev.z = s.z; ev.ticks = t;
      ctx.events.emit('leap', ev);
      return;
    }
    case 13: { // summon
      const count = op.count !== undefined ? rv(op.count, s.rank) : 1;
      const life = op.duration !== undefined ? ticksOf(rv(op.duration, s.rank)) : -1;
      for (let k = 0; k < count; k++) {
        const a = count > 1 ? (k / count) * 2 * Math.PI : 0, r = count > 1 ? 1 : 0;
        const id = ctx.spawnUnit(op.kind, s.team, s.x + r * ctx.cos(a), s.z + r * ctx.sin(a));
        if (id < 0) break;
        const j = w.idx(id);
        f.life[j] = life; f.owner[j] = s.caster; f.mask[j] |= MASK.SUMMON;
      }
      return;
    }
    case 14: { // spawnZone
      const c = centre(ctx, op.at, s);
      const id = w.spawn(0, { x: c[0], z: c[1], team: s.team, mask: MASK.ZONE, radius: rv(op.radius, s.rank) });
      if (id < 0) return;
      const j = w.idx(id);
      f.owner[j] = s.caster; f.life[j] = ticksOf(rv(op.duration, s.rank));
      f.zEvery[j] = op.every !== undefined ? ticksOf(rv(op.every, s.rank)) : 0; f.zTimer[j] = f.zEvery[j];
      f.zBlocks[j] = op.blocksProjectiles ? 1 : 0;
      f.pRel[j] = op._rel; f.pMask[j] = op._kinds; f.pRank[j] = s.rank; f.pDamage[j] = s.value; f.pAb[j] = s.ability;
      ctx.fx.zoneFx[j] = op.effects || null;
      const ev = takeEvent(ctx.evp, EV.zone);
      ev.id = id; ev.x = f.x[j]; ev.z = f.z[j]; ev.radius = f.radius[j]; ev.ticks = f.life[j]; ev.blocks = !!op.blocksProjectiles; ev.ability = s.ability;
      ctx.events.emit('zone', ev);
      return;
    }
    case 15: { // shield
      if (!valid(ctx, s.target)) return;
      const o = ctx.tmpOpts;
      o.duration = op.duration !== undefined ? rv(op.duration, s.rank) : undefined;
      o.shield = op.amount === 'value' ? s.value : rv(op.amount, s.rank);
      o.value = s.value; o.rank = s.rank; o.ticks = undefined;
      applyStatus(ctx, s.target, op._id, s.caster, o);
      return;
    }
    case 16: { // mana
      const to = valid(ctx, s.target) ? s.target : s.caster;
      if (!valid(ctx, to)) return;
      const j = w.idx(to);
      f.mana[j] += op.amount === 'value' ? s.value : rv(op.amount, s.rank);
      if (f.mana[j] > f.manaMax[j]) f.mana[j] = f.manaMax[j];
      if (f.mana[j] < 0) f.mana[j] = 0;
      return;
    }
    case 17: { // setCooldown
      const to = valid(ctx, s.target) ? s.target : s.caster;
      if (!valid(ctx, to)) return;
      const k = w.idx(to) * SLOT_COUNT + rv(op.slot, s.rank);
      if (op.seconds !== undefined) ctx.ab.cd[k] = ticksOf(rv(op.seconds, s.rank));
      if (op.pct !== undefined) ctx.ab.cd[k] = Math.ceil(ctx.ab.cd[k] * (1 - rv(op.pct, s.rank) / 100) - 1e-9);
      return;
    }
    case 18: { // chain: hit the target, then jump to the nearest unhit unit within radius
      if (!valid(ctx, s.target)) return;
      const count = rv(op.count, s.rank), r = rv(op.radius, s.rank);
      const out = ctx.fx.outs[s.depth + 1];
      const hit = ctx.chainHit;
      let nh = 0, cur = w.idx(s.target);
      const hash = ctx.ensureHash();
      for (let c = 0; c < count && cur >= 0; c++) {
        hit[nh++] = cur;
        const sc = child(ctx, s); sc.target = w.id(cur);
        runEffects(ctx, op.effects, sc);
        const n = hash.queryCircle(f.x[cur], f.z[cur], r, op._kinds, out);
        let best = -1, bd = Infinity;
        for (let k = 0; k < n; k++) {
          const j = out[k];
          if (f.dead[j] || (f.flags[j] & FLAG.UNTARGETABLE) || !kindOk(f.mask[j], op._kinds) || !relOk(f, op._rel, s.team, j)) continue;
          let seen = false;
          for (let h = 0; h < nh; h++) if (hit[h] === j) { seen = true; break; }
          if (seen) continue;
          const dx = f.x[j] - f.x[cur], dz = f.z[j] - f.z[cur];
          const d = Math.sqrt(dx * dx + dz * dz) - f.radius[j];
          if (d < bd) { bd = d; best = j; }
        }
        cur = best;
      }
      return;
    }
    case 19: // delay
      queueDelay(ctx, op.effects, s, ticksOf(rv(op.seconds, s.rank)));
      return;
    case 20: { // repeat: now, then every n ticks
      const count = rv(op.count, s.rank), every = ticksOf(rv(op.every, s.rank));
      for (let k = 1; k < count; k++) queueDelay(ctx, op.effects, s, every * k);
      runEffects(ctx, op.effects, child(ctx, s));
      return;
    }
    case 21: { // if
      if (testIf(ctx, op, s)) { if (op.then) runEffects(ctx, op.then, child(ctx, s)); }
      else if (op.else) runEffects(ctx, op.else, child(ctx, s));
      return;
    }
    case 22: { // light: a lit point for the renderer; also an entity other rules can find (LIGHT mask)
      const life = op.duration !== undefined ? ticksOf(rv(op.duration, s.rank)) : 30;
      const id = w.spawn(0, { x: s.x, z: s.z, team: s.team, mask: MASK.LIGHT, radius: rv(op.radius, s.rank) });
      if (id < 0) return;
      const j = w.idx(id);
      f.life[j] = life; f.owner[j] = s.caster;
      const ev = takeEvent(ctx.evp, EV.light);
      ev.id = id; ev.x = s.x; ev.z = s.z; ev.radius = rv(op.radius, s.rank); ev.color = op.color || '#ffffff'; ev.ticks = life; ev.owner = s.caster;
      ctx.events.emit('light', ev);
      return;
    }
    case 23: { // reveal: a vision source for the caster's team
      const id = w.spawn(0, { x: s.x, z: s.z, team: s.team, mask: MASK.VISION, radius: 0, vision: rv(op.radius, s.rank) });
      if (id < 0) return;
      const j = w.idx(id);
      f.life[j] = ticksOf(rv(op.duration, s.rank)); f.owner[j] = s.caster; f.trueSight[j] = op.trueSight ? 1 : 0;
      return;
    }
    case 24: { // hook
      const fn = hooks.get(op.name);
      if (!fn) throw new Error('no hook named ' + op.name);
      fn(ctx, s, op);
      return;
    }
  }
}

function testIf(ctx, op, s) {
  const w = ctx.world, f = w.f;
  const t = valid(ctx, s.target) ? w.idx(s.target) : -1;
  switch (op.test) {
    case 'targetIsHero': return t >= 0 && (f.mask[t] & MASK.HERO) !== 0;
    case 'hpBelow': return t >= 0 && f.hp[t] < f.hpMax[t] * rv(op.value, s.rank);
    case 'casterHpBelow': { const c = valid(ctx, s.caster) ? w.idx(s.caster) : -1; return c >= 0 && f.hp[c] < f.hpMax[c] * rv(op.value, s.rank); }
    case 'hasStatus': return t >= 0 && statusCount(ctx, s.target, op._id) > 0;
    case 'hasFlag': return t >= 0 && (f.flags[t] & FLAG[op.flag]) !== 0;
    case 'isNight': return !!(ctx.hooks.isNight && ctx.hooks.isNight(ctx));
    case 'pulseIs': return s.pulse === rv(op.value, s.rank);
  }
  return false;
}

// ---------- delayed effects ----------
function queueDelay(ctx, effects, s, ticks) {
  if (!effects) return;
  const D = ctx.fx;
  const e = D.pool.length ? D.pool.pop() : { at: 0, fx: null, s: makeScope() };
  e.at = ctx.tick + (ticks < 1 ? 1 : ticks);
  e.fx = effects;
  copyScope(e.s, s);
  D.delays.push(e);
}

export function stepDelays(ctx) {
  const D = ctx.fx, list = D.delays;
  const n = list.length;
  let keep = 0;
  for (let k = 0; k < n; k++) {
    const e = list[k];
    if (e.at <= ctx.tick) {
      const s = ctx.fx.scopes[0];
      copyScope(s, e.s); s.depth = 0;
      runEffects(ctx, e.fx, s);
      e.fx = null;
      D.pool.push(e);
    } else list[keep++] = e;
  }
  // entries added while running sit after n; move them down
  for (let k = n; k < list.length; k++) list[keep++] = list[k];
  list.length = keep;
}

// ---------- zones ----------
export function stepZones(ctx) {
  const w = ctx.world, f = w.f, live = w.live, n = w.count;
  const bz = ctx.blockZones;
  bz.n = 0;
  for (let k = 0; k < n; k++) {
    const i = live[k];
    if (!(f.mask[i] & MASK.ZONE) || f.dead[i] || !w.isLive(i)) continue;
    if (f.zBlocks[i]) bz.idx[bz.n++] = i;
    const fx = ctx.fx.zoneFx[i];
    if (f.zEvery[i] > 0 && fx && --f.zTimer[i] <= 0) {
      f.zTimer[i] = f.zEvery[i];
      const out = ctx.fx.outs[0];
      const hash = ctx.ensureHash(), hq = hash.q;
      hq[0] = f.x[i]; hq[1] = f.z[i]; hq[2] = f.radius[i];
      const m = hash.queryCircleQ(f.pMask[i], out);
      for (let q = 0; q < m; q++) {
        const j = out[q];
        if (f.dead[j] || (f.flags[j] & FLAG.UNTARGETABLE) || !kindOk(f.mask[j], f.pMask[i]) || !relOk(f, f.pRel[i], f.team[i], j)) continue;
        runAt(ctx, fx, f.owner[i], w.id(j), f.pRank[i], f.pDamage[i], f.x[i], f.z[i], 0, 0, f.team[i], f.pAb[i]);
      }
    }
  }
}

// ---------- per-unit ability slots ----------
export function createAbilityStore(cap) {
  return { def: new Int16Array(cap * SLOT_COUNT).fill(-1), rank: new Uint8Array(cap * SLOT_COUNT), cd: new Int32Array(cap * SLOT_COUNT) };
}

export const slotIndex = (slot) => (typeof slot === 'number' ? slot : SLOT_NAMES[slot]);

export function setAbility(ctx, id, slot, abilityId) {
  const k = ctx.world.idx(id) * SLOT_COUNT + slotIndex(slot);
  ctx.ab.def[k] = abilityId === null || abilityId === undefined ? -1 : typeof abilityId === 'number' ? abilityId : ctx.abilities.byId.get(abilityId);
  if (ctx.ab.def[k] === undefined) throw new Error('unknown ability ' + abilityId);
  ctx.ab.rank[k] = 0; ctx.ab.cd[k] = 0;
}

export function setRank(ctx, id, slot, rank) {
  const s = slotIndex(slot), k = ctx.world.idx(id) * SLOT_COUNT + s;
  const d = ctx.ab.def[k];
  if (d < 0) return;
  ctx.ab.rank[k] = rank;
  const def = ctx.abilities.list[d];
  if (def.passive >= 0 && rank > 0) {
    const o = ctx.tmpOpts; o.ticks = -1; o.duration = undefined; o.value = 0; o.rank = rank; o.shield = undefined;
    applyStatus(ctx, id, def.passive, id, o);
  }
}

export const cooldownLeft = (ctx, id, slot) => ctx.ab.cd[ctx.world.idx(id) * SLOT_COUNT + slotIndex(slot)];
export const abilityAt = (ctx, id, slot) => { const d = ctx.ab.def[ctx.world.idx(id) * SLOT_COUNT + slotIndex(slot)]; return d < 0 ? null : ctx.abilities.list[d]; };
export const rankAt = (ctx, id, slot) => ctx.ab.rank[ctx.world.idx(id) * SLOT_COUNT + slotIndex(slot)];

// true, or why not: 'none', 'rank', 'passive', 'cooldown', 'mana', 'disabled', 'dead'
export function canCast(ctx, id, slot) {
  const w = ctx.world, f = w.f;
  if (!w.alive(id)) return 'dead';
  const i = w.idx(id);
  if (f.dead[i]) return 'dead';
  const k = i * SLOT_COUNT + slotIndex(slot);
  const d = ctx.ab.def[k];
  if (d < 0) return 'none';
  const r = ctx.ab.rank[k];
  if (r === 0) return 'rank';
  const def = ctx.abilities.list[d];
  if (def.target === 'passive') return 'passive';
  if (f.flags[i] & (FLAG.STUN | FLAG.SILENCE)) return 'disabled';
  if (ctx.ab.cd[k] > 0) return 'cooldown';
  if (f.mana[i] < rv(def.mana, r)) return 'mana';
  return true;
}

// Cast now (the cast point is over). Pays mana, starts the cooldown, runs effects, starts a channel.
export function cast(ctx, id, slot, x, z, target = -1) {
  if (canCast(ctx, id, slot) !== true) return false;
  const w = ctx.world, f = w.f, i = w.idx(id);
  const si = slotIndex(slot), k = i * SLOT_COUNT + si;
  const def = ctx.abilities.list[ctx.ab.def[k]], r = ctx.ab.rank[k];
  f.mana[i] -= rv(def.mana, r);
  ctx.ab.cd[k] = ticksOf(rv(def.cooldown, r));
  ctx.counters.casts++;
  const ev = takeEvent(ctx.evp, EV.cast);
  ev.unit = id; ev.ability = def.id; ev.slot = si; ev.x = x; ev.z = z; ev.target = target; ev.rank = r;
  ctx.events.emit('cast', ev);
  if (ctx.status.count[i]) fireTrigger(ctx, i, TRIG.onCast, target);
  if (def.toggle >= 0) {
    if (statusCount(ctx, id, def.toggle)) dispel(ctx, id, 'strong', { id: def.toggle });
    else { const o = ctx.tmpOpts; o.ticks = -1; o.duration = undefined; o.value = 0; o.rank = r; o.shield = undefined; applyStatus(ctx, id, def.toggle, id, o); }
    return true;
  }
  const s = scopeAt(ctx, i, x, z, target, r, def.index);
  runEffects(ctx, def.effects, s);
  if (def.channel) {
    ctx.channeling[i] = 1;
    refreshFlags(ctx, i);
    f.castPhase[i] = 3;
    f.castT[i] = ticksOf(rv(def.channel.seconds, r));
    f.ordTimer[i] = 0;
    f.chanPulse[i] = 0;
  }
  return true;
}

function scopeAt(ctx, i, x, z, target, rank, ability) {
  const w = ctx.world, f = w.f;
  const s = ctx.fx.scopes[0];
  s.depth = 0; s.caster = w.id(i); s.target = target; s.rank = rank; s.value = 0; s.team = f.team[i]; s.ability = ability; s.pulse = 0;
  if (valid(ctx, target) && (x === undefined || x === null)) { const t = w.idx(target); x = f.x[t]; z = f.z[t]; }
  if (x === undefined || x === null) { x = f.x[i]; z = f.z[i]; }
  s.x = x; s.z = z;
  const dx = x - f.x[i], dz = z - f.z[i], l = Math.sqrt(dx * dx + dz * dz);
  if (l > 1e-9) { s.dx = dx / l; s.dz = dz / l; } else { s.dx = ctx.sin(f.yaw[i]); s.dz = ctx.cos(f.yaw[i]); }
  return s;
}

// One channel tick: pulses every `every` seconds, then the end effects. Returns true when done.
export function stepChannel(ctx, i) {
  const f = ctx.world.f;
  const k = i * SLOT_COUNT + f.castSlot[i];
  const def = ctx.abilities.list[ctx.ab.def[k]], r = ctx.ab.rank[k], ch = def.channel;
  f.ordTimer[i]++;
  const every = ticksOf(rv(ch.every, r));
  if (every > 0 && f.ordTimer[i] % every === 0) {
    f.chanPulse[i]++;
    const s = scopeAt(ctx, i, f.castX[i], f.castZ[i], f.castTarget[i], r, def.index);
    s.pulse = f.chanPulse[i];
    runEffects(ctx, ch.effects, s);
  }
  if (--f.castT[i] <= 0) {
    if (ch.end.length) { const s = scopeAt(ctx, i, f.castX[i], f.castZ[i], f.castTarget[i], r, def.index); s.pulse = f.chanPulse[i]; runEffects(ctx, ch.end, s); }
    endChannel(ctx, i);
    return true;
  }
  return false;
}

export function endChannel(ctx, i) {
  if (!ctx.channeling[i]) return;
  ctx.channeling[i] = 0;
  refreshFlags(ctx, i);
  ctx.world.f.castPhase[i] = 0;
  const ev = takeEvent(ctx.evp, EV.channelEnd);
  ev.unit = ctx.world.id(i);
  ctx.events.emit('channelEnd', ev);
}

// Landing of a leap (called by movement).
export function land(ctx, i) {
  const L = ctx.fx.land[i];
  ctx.fx.land[i] = null;
  if (L) { const f = ctx.world.f; runAt(ctx, L.fx, ctx.world.id(i), -1, L.rank, L.value, f.x[i], f.z[i], 0, 0, f.team[i], L.ability); }
  const ev = takeEvent(ctx.evp, EV.land);
  ev.unit = ctx.world.id(i);
  ctx.events.emit('land', ev);
}
