// Match rules (ARCHITECTURE 8, 8.1; BIBLE 5 to 7, 9, 14, 16). Package G3.
// createRules(ctx, content, { size, seed }) -> {
//   setup(), spawnHero(heroId, team) -> id, step(), onBuy(id, itemId), onSell(id, slot), holdFast(team), winner(), state(),
//   learn(id, slot), autoLearn(id), itemCommand(id, invSlot, aim), heroInfo(id), heroInfoInto(id, out), giveXp(id, amount),
//   giveGold(id, amount), surrender(team), setTime(seconds), cycleInfo(t, out?), lanes, laneField(team, lane),
//   recall(id), cancelRecall(id), recallLeft(id) }
// Recall (P3F, M-RECALL): ORDER.recall (sim hook 'order') or recall(id) starts a channel of ECONOMY.recall.seconds.
// Enemy damage, a step off the spot, a cast or death breaks it. Events: recallStart { unit, x, z, seconds },
// recallCancel { unit, reason }, recalled { unit, x, z } (x, z: the fountain the hero lands at).
// P4D (R4, M-COMEBACK, M-OBJECTIVES): passive gold stops while a hero is dead; a last hit and a hero kill
// add XP to the killer (ECONOMY.xp.lastHit, xp.kill); the Ember Tithe pays a team that trails in net worth
// extra gold for a kill on the leading team (ECONOMY.tithe; event 'tithe' { team, gold, gap, victim, to });
// from ECONOMY.surge.from (8:30) the team ahead gets stronger waves and the other Crownstone opens (event
// 'surge' { team }); Lantern wells and Beacon stones (content/objectives.js; events 'objectiveLit' and
// 'objectiveTaken' { kind, id, index, team, x, z }). heroInfo adds earned (all gold the rules paid, start
// gold included), goldBy { passive, lane, creeps, camps, kills, assists, structures, tithe, objectives } and
// netWorth (gold in hand + item costs). state() adds netWorth [team0, team1], objectives, surge, tithe.
// objectives (list) and objectiveInfo(k) read the objectives; teamWorth(team) the net worth.
// Match end (P3F, D3): winner() is 0 or 1, DRAW (2) on an exact tie at the hard stop, else -1. endReason is
// 'crownstone', 'surrender', 'time' or 'draw'.
// P5B (R5, M-ITEMS): items are bought at the fountain, while dead, or at a waystone: waystone(id) starts a
// ECONOMY.waystone.seconds channel by an allied outer tower (Watch); when it ends the shop is open there until the hero
// walks off, the tower falls or the hero dies (events waystoneStart { unit, x, z, seconds, tower }, waystoneCancel
// { unit, reason }, waystoneOpen { unit, tower }). Enemy damage, a step off the spot or a cast breaks the channel.
// buildOf(id) -> { line, core, list }: the hero's build line, chosen by the enemy team's damage type (items.js
// buildFor); heroInfo adds build (list), buildLine, buildCore (the core count), waystone ('ready' | 'channel' |
// 'open' | null) and waystoneLeft. Ashen (item-actives.js) cuts incoming heals by ASHEN_CUT. Tower shots on a hero
// scale with the hero's level (ECONOMY.structures.heroDmgPct), so a level-1 hero is not burst by one tower.
// GI calls setup() after createSimContext and step() after each stepSim. Time 0:00 is the tick setup() ran.
// Lane creeps take a 'lane' order on flow field team * 4 + lane (lane = index in level.lanes) when ctx.flow
// is set; without it they walk the lane points with attack-move orders.
// Rule events on ctx.events (plain objects, see RULE_EVENTS) feed the HUD, fx and audio.
// Events emitted in step() are delivered by the next stepSim flush (one tick later); kill events come from
// inside stepSim and arrive the same tick.
import {
  spawnUnit, issue, setRank, setAbility, applyStatus, dispel, statusCount, setBase, recompute, revive, queueDamage,
  runEffects, scopeFor, rankAt, canCast, cooldownLeft, loadAbilities, MASK, FLAG, DMG, ORDER, SLOT_COUNT,
} from '../../engine/sim/index.js';
import { missingItemContent, ASHEN_CUT } from '../content/item-actives.js';
import { buildFor as buildForDefault } from '../content/items.js';
import { useLaneRules } from '../../engine/ai/index.js';
import * as CONTENT from '../content/index.js';
import { OBJECTIVES as OBJ_DEFAULT, featuredWell } from '../content/objectives.js';
import {
  installHooks, markHero, resetUnit, setNight, setDaylight, stepTraits, kitDamage, kitAttackDamage, KIT,
} from './hooks.js';

export { HOOK_NAMES, installHooks, markHero, setNight, setDaylight, stepTraits, KIT } from './hooks.js';

export const RULE_EVENTS = Object.freeze(['wave', 'creepBounty', 'heroKilled', 'structureDestroyed', 'campSpawned', 'guardianSpawned', 'guardianKilled',
  'bossSpawned', 'bossKilled', 'telegraph', 'levelUp', 'respawned', 'holdFast', 'empowered', 'banner', 'itemBought', 'itemSold',
  'nightFall', 'dayBreak', 'finishing', 'winner', 'heatBurst', 'resonance', 'recallStart', 'recallCancel', 'recalled',
  'tithe', 'surge', 'objectiveLit', 'objectiveTaken', 'waystoneStart', 'waystoneCancel', 'waystoneOpen']);
// winner() on an exact tie at the hard stop (P3F): no side won.
export const DRAW = 2;

const ROLE = Object.freeze({ none: 0, creep: 1, camp: 2, river: 3, boss: 4, structure: 5, hero: 6, ward: 7 });
const TIER_OF = { watch: 1, keep: 2, gate: 3 };
const TPS = 30;
const ticks = (s) => Math.round(s * TPS);

export function createRules(ctx, content, opts = {}) {
  const C = content && content.HEROES && content.ECONOMY ? content : CONTENT;
  const E = C.ECONOMY;
  const OBJ = C.OBJECTIVES || OBJ_DEFAULT;
  const w = ctx.world, f = w.f, cap = w.cap;
  const FOUNTAIN_SAFE = FLAG.INVULN | FLAG.UNTARGETABLE; // the fountains: never a target, never hurt
  const rng = ctx.rngSim;

  // per entity (by index)
  const role = new Uint8Array(cap), lane = new Int8Array(cap).fill(-1), wp = new Uint8Array(cap);
  const group = new Int16Array(cap).fill(-1); // camp index, or structure index
  const homeX = new Float64Array(cap), homeZ = new Float64Array(cap), returning = new Uint8Array(cap);
  const goldOf = new Float64Array(cap), xpOf = new Float64Array(cap), empowered = new Uint8Array(cap), charged = new Uint8Array(cap);
  const heroOf = new Int16Array(cap).fill(-1);
  const protectedB = new Uint8Array(cap), backdoor = new Uint8Array(cap), noRegen = new Uint8Array(cap);
  const rampTarget = new Int32Array(cap).fill(-1), rampCount = new Uint8Array(cap), buildingMult = new Float64Array(cap).fill(1);
  const out = new Int32Array(cap);
  const patience = new Uint16Array(cap), lastX = new Float64Array(cap), lastZ = new Float64Array(cap); // leash (R1 CR-game 4)
  const recallAt = new Int32Array(cap).fill(-1), recallX = new Float64Array(cap), recallZ = new Float64Array(cap); // recall (P3F)
  const wayAt = new Int32Array(cap).fill(-1), wayOpen = new Int32Array(cap).fill(-1), wayTower = new Int32Array(cap).fill(-1); // waystone (P5B)

  let surgeTeam = -1, titheTotal = [0, 0], titheCount = [0, 0];
  let catchUpTeam = -1, catchUpPct = 0; // P6C: the trailing team's extra % on gold from play
  let topLevel = 1; // P6C: the highest hero level, for XP catch-up
  let rallyTeam = -1, rallyPct = 0; // P6C fix: the team behind in hero kills takes rallyPct % less from enemy heroes
  let sudden = false, startTick = 0, ready = false, winnerTeam = -1, endReason = null, lastNight = null, finishStep = -1;
  const heroes = [];   // hero records
  const structures = []; // { id, idx, type, team, lane, tier, x, z, alive }
  const camps = [];    // { type, x, z, members: [ids], clearedAt, spawned }
  const teams = [0, 1].map((t) => ({ team: t, kills: 0, holdReadyAt: 0, emberUntil: -1, fountain: [0, 0], fountainId: -1, shop: [0, 0] }));
  const banners = [];
  const guardian = { id: -1, x: 0, z: 0, r: 4, respawnAt: -1, deaths: 0 };
  const boss = { id: -1, x: 0, z: 0, r: 5, respawnAt: -1, deaths: 0, fight: 0, nextSpit: 0, nextQuake: -1, quaked: false, enraged: false };
  let lanes = [];
  const hit = new Int32Array(16 * 16).fill(-100000); // [victim hero][attacker hero] -> tick of the last hit
  const kindIndex = (name) => (ctx.kinds.has(name) ? ctx.kinds.get(name).index : -1);
  const CINDER = kindIndex('cindermaw');
  const sid = (id) => ctx.statusDefs.byId.get(id);

  const time = () => (ctx.tick - startTick) / TPS;
  const mtick = () => ctx.tick - startTick;
  const alive = (id) => id >= 0 && w.alive(id) && !f.dead[w.idx(id)];
  const dist2 = (i, x, z) => { const dx = f.x[i] - x, dz = f.z[i] - z; return dx * dx + dz * dz; };
  function emit(type, data) { ctx.events.emit(type, { type, tick: ctx.tick, time: time(), ...data }); }
  function banner(text, team, kind, objective) {
    const b = { text, team, kind, tick: ctx.tick };
    if (objective) b.objective = objective;
    banners.push(b);
    if (banners.length > 8) banners.shift();
    emit('banner', b);
  }

  // ---------- layout ----------
  function polyDist(points, x, z) {
    let best = Infinity;
    for (let k = 0; k + 1 < points.length; k++) {
      const [ax, az] = points[k], [bx, bz] = points[k + 1];
      const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
      let t = L > 0 ? ((x - ax) * dx + (z - az) * dz) / L : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax + dx * t - x, ez = az + dz * t - z;
      best = Math.min(best, ex * ex + ez * ez);
    }
    return Math.sqrt(best);
  }
  function nearestLane(x, z) {
    let best = 0, bd = Infinity;
    lanes.forEach((l, k) => { const d = polyDist(l.points, x, z); if (d < bd) { bd = d; best = k; } });
    return best;
  }
  const mirrorP = (p, team) => (team === 0 ? [p[0], p[1]] : C.mirror(p));
  const teamOf = (t) => (t === 0 || t === 1 ? t : 2);

  function readLayout() {
    const L = C.LAYOUT, level = ctx.level;
    lanes = (level && level.lanes && level.lanes.length ? level.lanes : L.lanes).map((l) => ({ id: l.id, points: l.points.map((p) => [p[0], p[1]]) }));
    const ents = (level && level.entities) || [];
    const zones = (level && level.zones) || [];
    const builds = [];
    for (const e of ents) if (C.STRUCTURE_IDS.includes(e.prefab) && (e.team === 0 || e.team === 1)) builds.push({ type: e.prefab, team: e.team, x: e.at[0], z: e.at[1] });
    for (const team of [0, 1]) {
      const have = (type) => builds.filter((b) => b.type === type && b.team === team);
      const add = (type, p) => builds.push({ type, team, x: p[0], z: p[1] });
      if (!have('crownstone').length) add('crownstone', mirrorP(L.crownstone, team));
      const sp = have('spire').length;
      for (let k = sp; k < 2; k++) add('spire', mirrorP(L.spires[k], team));
      const fz = zones.find((z) => z.kind === 'fountain' && (z.id === `fountain-${team}` || z.team === team));
      if (!have('fountain').length) add('fountain', fz && fz.at ? fz.at : mirrorP(L.fountain, team));
      if (!have('shop').length) add('shop', mirrorP(L.shop, team));
      // lane towers the level lacks, by lane index
      lanes.forEach((ln, k) => {
        const layoutLane = L.towers[ln.id] || L.towers[L.lanes[k] ? L.lanes[k].id : ''];
        if (!layoutLane) return;
        for (const type of ['watch', 'keep', 'gate']) {
          const there = builds.some((b) => b.type === type && b.team === team && nearestLane(b.x, b.z) === k);
          if (!there) add(type, mirrorP(layoutLane[type], team));
        }
      });
    }
    const campList = [];
    const campType = (p) => { const m = /^camp[_-]?(small|medium|large)$/.exec(p); return m ? m[1] : null; };
    for (const e of ents) { const t = campType(e.prefab); if (t) campList.push({ type: t, x: e.at[0], z: e.at[1] }); }
    if (!campList.length) {
      for (const t of ['small', 'medium', 'large']) for (const p of L.camps[t]) for (const team of [0, 1]) { const q = mirrorP(p, team); campList.push({ type: t, x: q[0], z: q[1] }); }
    }
    const find = (names, kinds) => ents.find((e) => names.includes(e.prefab)) || zones.find((z) => kinds.includes(z.kind) || kinds.includes(z.id));
    const lair = find(['boss_lair', 'boss-lair', 'cindermaw', 'lair'], ['lair', 'boss', 'cinder-hollow']);
    const ford = find(['mirefin', 'ford', 'river_guardian', 'river-guardian', 'wellstone-ford'], ['ford', 'wellstone-ford', 'guardian']);
    boss.x = lair ? lair.at[0] : L.lair.at[0]; boss.z = lair ? lair.at[1] : L.lair.at[1]; boss.r = (lair && lair.radius) || L.lair.radius;
    guardian.x = ford ? ford.at[0] : L.ford.at[0]; guardian.z = ford ? ford.at[1] : L.ford.at[1]; guardian.r = (ford && ford.radius) || L.ford.radius;
    return { builds, campList };
  }

  // ---------- setup ----------
  // P5B: the new item statuses and actives (content/item-actives.js) join the sim table when abilities.js does
  // not list them yet. Appended at the end, so every index the table had stays the same.
  function ensureItemContent() {
    const miss = missingItemContent(ctx.abilities);
    const src = ctx.content;
    if ((!miss.statuses.length && !miss.abilities.length) || !src || !Array.isArray(src.abilities) || !Array.isArray(src.statuses)) return;
    const t = loadAbilities({ abilities: [...src.abilities, ...miss.abilities], statuses: [...src.statuses, ...miss.statuses], kinds: src.kinds });
    ctx.abilities = t; ctx.statuses = t.statuses; ctx.statusDefs = t.statuses;
  }
  function setup() {
    if (ready) return;
    ready = true;
    startTick = ctx.tick;
    ensureItemContent();
    installHooks(ctx);
    useLaneRules(ctx);
    const h = ctx.hooks;
    h.onDamage = ruleDamage;
    h.attackDamage = ruleAttackDamage;
    h.onDeath = onDeath;
    // Reduce incoming healing before the HP cap, Warm Breath and match statistics.
    const ashen = sid('ashen');
    if (ashen !== undefined) h.adjustHeal = (c, src, tgt, amount) =>
      statusCount(c, tgt, ashen) ? amount * (1 - ASHEN_CUT) : amount;
    // Recall orders reach the rules through the sim's order hook (pickUp and buy go to an earlier hook).
    const prevOrder = h.order;
    h.order = (c, id, o) => {
      if (o && (o.type === 'recall' || o.type === ORDER.recall)) recall(id);
      else if (o && o.type === 'waystone') waystone(id);
      else if (prevOrder) prevOrder(c, id, o);
    };
    const { builds, campList } = readLayout();
    for (const b of builds) {
      const id = spawnUnit(ctx, b.type, b.team, b.x, b.z);
      if (id < 0) continue;
      const i = w.idx(id);
      const s = { id, idx: i, type: b.type, team: b.team, lane: TIER_OF[b.type] ? nearestLane(b.x, b.z) : -1, tier: C.STRUCTURES[b.type].tier, x: b.x, z: b.z, alive: true };
      group[i] = structures.length;
      structures.push(s);
      role[i] = ROLE.structure;
      if (C.STRUCTURES[b.type].attacks) issue(ctx, id, { type: 'hold' });
      // The fountain can not be attacked or hurt (it has 1 HP and no protection tier): no attack order, spell
      // or projectile takes it as a target. stepFountains sets the bits again, as a status refresh rewrites flags.
      if (b.type === 'fountain') { teams[b.team].fountain = [b.x, b.z]; teams[b.team].fountainId = id; f.flags[i] |= FOUNTAIN_SAFE; }
      if (b.type === 'shop') teams[b.team].shop = [b.x, b.z];
    }
    for (const c of campList) camps.push({ ...c, members: [], clearedAt: -1, spawned: false });
    setupObjectives();
    updateProtection();
    ctx.events.on('damaged', onDamaged);
    ctx.events.on('healed', onHealed);
    ctx.events.on('spawned', onSpawned);
    ctx.events.on('cast', onCast);
    ctx.events.on('killed', () => {}); // kills are handled in onDeath (synchronous)
    stepDay(true);
  }

  // ---------- heroes ----------
  function spawnHero(heroId, team) {
    if (!ready) setup();
    const T = teams[team];
    const n = heroes.filter((r) => r.team === team).length;
    const a = n * 1.2566, x = T.fountain[0] + Math.cos(a) * 1.5, z = T.fountain[1] + Math.sin(a) * 1.5;
    const id = spawnUnit(ctx, heroId, team, x, z);
    if (id < 0) return -1;
    const i = w.idx(id);
    const rec = {
      id, idx: i, heroId, team, slot: heroes.length, level: 1, xp: 0, gold: E.gold.start, spent: 0, passiveGoldScale: 1,
      items: new Array(E.shop.slots).fill(null), seeds: [], kills: 0, deaths: 0, assists: 0, streak: 0, lastHits: 0, denies: 0, recalls: 0, outAt: -1e9,
      dmgHeroes: 0, dmgBuildings: 0, healing: 0, respawnAt: -1, wickUntil: -1, wickAt: -1,
      earned: E.gold.start, goldBy: { passive: 0, lane: 0, creeps: 0, camps: 0, kills: 0, assists: 0, structures: 0, tithe: 0, objectives: 0, catchUp: 0 },
      // P6C: XP by source (passive, creeps, camps, kills, tithe, objectives, other), counted until level 12
      xpBy: { passive: 0, creeps: 0, camps: 0, kills: 0, tithe: 0, objectives: 0, other: 0 },
      build: null, // P5B: { line, core, list }, chosen once both teams are there (buildOf)
    };
    heroes.push(rec);
    heroOf[i] = rec.slot;
    role[i] = ROLE.hero;
    markHero(ctx, id, heroId);
    for (const it of C.START_ITEMS) addItem(rec, it, 1);
    refreshItems(rec);
    return id;
  }
  const recOf = (id) => (w.alive(id) && heroOf[w.idx(id)] >= 0 ? heroes[heroOf[w.idx(id)]] : null);

  function applyLevelStats(rec) {
    const hero = C.HEROES[rec.heroId], g = hero.growth, s = hero.kind.stats, L = rec.level - 1;
    for (const k of ['hpMax', 'manaMax', 'armor', 'damage']) setBase(ctx, rec.id, k, s[k] + g[k] * L);
    recompute(ctx, rec.idx);
  }
  // P6C (R5 playtest problem 2): XP from play (any src but 'passive') gets xp.catchUp % more a level below the
  // match's highest hero (topLevel, read once a step). Passive XP gets none, so an idle hero falls behind.
  function addXp(rec, amount, src) {
    if (!(amount > 0) || rec.level >= E.levelCap) return;
    let mul = 1;
    if (src !== 'passive' && src !== 'other' && E.xp && E.xp.catchUp && topLevel > rec.level) {
      mul *= 1 + Math.min(E.xp.catchUpMax || Infinity, (E.xp.catchUp / 100) * (topLevel - rec.level));
    }
    // P6C fix (R6 critic): pace. XP from play is scaled toward a pace curve, XP_TOTAL[12] x (t / pace.at) ^ pace.power:
    // a hero behind it gets more, one ahead of it less (1 + gain x the gap as a share of the pace XP, from min to max x),
    // so level 12 comes near pace.at in fast and slow matches alike. Passive XP is not scaled (the idle check holds).
    // From hero level pace.from (the ultimate): the first levels come as they come.
    const P = E.xp && E.xp.pace;
    if (P && src !== 'passive' && src !== 'other' && rec.level >= (P.from || 1)) {
      const t = time(), want = C.XP_TOTAL[E.levelCap - 1] * Math.pow(Math.min(1, Math.max(0, t) / P.at), P.power);
      if (want > 0) mul *= Math.min(P.max, Math.max(P.min, 1 + P.gain * (want - rec.xp) / Math.max(P.floor || 200, want)));
    }
    // the catch-up and the pace together give at most xp.boostMax x, and only to a hero that was out on the map
    // (over xp.outRange tiles from its fountain) in the last xp.outFor s: an idle hero by a sieged fountain got 25 x
    if (mul > 1 && E.xp.outFor && ctx.tick - rec.outAt > ticks(E.xp.outFor)) mul = 1;
    amount *= Math.min(mul, E.xp.boostMax || Infinity);
    rec.xp += amount;
    const by = rec.xpBy[src || 'other'];
    rec.xpBy[src && by !== undefined ? src : 'other'] += amount;
    let up = false;
    while (rec.level < E.levelCap && rec.xp >= C.XP_TOTAL[rec.level]) { rec.level++; up = true; }
    if (up) {
      f.level[rec.idx] = rec.level;
      applyLevelStats(rec);
      emit('levelUp', { unit: rec.id, level: rec.level });
    }
  }
  function learn(id, slot) {
    const rec = recOf(id);
    if (!rec) return { ok: false, reason: 'not a hero' };
    const s = typeof slot === 'number' ? slot : 'QWER'.indexOf(slot);
    if (s < 0 || s > 3) return { ok: false, reason: 'slot' };
    if (rec.spent >= rec.level) return { ok: false, reason: 'no points' };
    const r = rankAt(ctx, id, s);
    if (r >= C.maxRank(s, rec.level)) return { ok: false, reason: 'level' };
    setRank(ctx, id, s, r + 1);
    rec.spent++;
    return { ok: true, rank: r + 1 };
  }
  function autoLearn(id) {
    for (const s of [3, 0, 1, 2]) if (learn(id, s).ok) return true;
    return false;
  }

  // ---------- items ----------
  const itemCost = (it) => C.ITEMS[it].cost;
  function addItem(rec, itemId, charges) {
    const it = C.ITEMS[itemId];
    if (it.stack > 1) {
      const k = rec.items.findIndex((x) => x && x.id === itemId && x.charges < it.stack);
      if (k >= 0) { rec.items[k].charges += charges; return k; }
    }
    const k = rec.items.indexOf(null);
    if (k < 0) return -1;
    rec.items[k] = { id: itemId, charges, at: ctx.tick, paid: 0, slot: -1 };
    return k;
  }
  function applyHeldItems(rec) {
    for (const x of rec.items) if (x && C.ITEMS[x.id].status) applyStatus(ctx, rec.id, C.ITEMS[x.id].status, rec.id, { ticks: -1 });
  }
  function refreshItems(rec) {
    // statuses: drop every item status, then add one per item held
    for (const id of C.ITEM_IDS) { const st = C.ITEMS[id].status; if (st && statusCount(ctx, rec.id, st)) dispel(ctx, rec.id, 'strong', { id: st }); }
    applyHeldItems(rec);
    // Keep cooldowns by item kind when the bag changes. Six different
    // actives fit, and duplicate stacks share a single cooldown.
    const cds = new Map();
    const offset = rec.idx * SLOT_COUNT;
    for (let s = 4; s < SLOT_COUNT; s++) {
      const d = ctx.ab.def[offset + s];
      if (d >= 0) cds.set(ctx.abilities.list[d].id, ctx.ab.cd[offset + s]);
      setAbility(ctx, rec.id, s, null);
    }
    let s = 4;
    const placed = new Map();
    for (const x of rec.items) {
      if (!x) continue;
      const act = C.ITEMS[x.id].active;
      x.slot = -1;
      if (!act) continue;
      if (placed.has(act)) { x.slot = placed.get(act); continue; }
      if (s >= SLOT_COUNT) continue;
      setAbility(ctx, rec.id, s, act);
      setRank(ctx, rec.id, s, 1);
      if (cds.has(act)) ctx.ab.cd[offset + s] = cds.get(act);
      placed.set(act, s); x.slot = s; s++;
    }
    recompute(ctx, rec.idx);
  }
  function nearShop(rec) {
    const T = teams[rec.team], dx = f.x[rec.idx] - T.fountain[0], dz = f.z[rec.idx] - T.fountain[1];
    return f.dead[rec.idx] || wayOpen[rec.idx] >= 0 || dx * dx + dz * dz <= E.shop.range * E.shop.range;
  }
  // The build line (P5B): chosen from the enemy team once it has heroes; kept from then on.
  const buildFn = C.buildFor || buildForDefault;
  function buildOf(rec) {
    if (rec.build) return rec.build;
    const enemies = heroes.filter((r) => r.team !== rec.team).map((r) => r.heroId);
    const b = buildFn(rec.heroId, enemies, C.HEROES);
    // a content table with BUILDS and no BUILD_LINES (old tests) keeps its fixed build. P5B fix (R5 critic): only
    // then; before, heroes with no own BUILD_LINES entry (the 4 new heroes) got the 5-item mixed core and no extras.
    if (C.BUILDS && C.BUILDS[rec.heroId] && !C.BUILD_LINES) { b.list = C.BUILDS[rec.heroId].slice(); b.core = b.list.slice(); }
    if (enemies.length && time() >= 0) rec.build = b;
    return b;
  }
  function onBuy(id, itemId) {
    const rec = recOf(id), it = C.ITEMS[itemId];
    if (!rec) return { ok: false, reason: 'not a hero' };
    if (!it) return { ok: false, reason: 'unknown item' };
    if (!nearShop(rec)) return { ok: false, reason: 'far' };
    // components already held count toward a finished item
    const use = [];
    for (const part of it.from) {
      const k = rec.items.findIndex((x, j) => x && x.id === part && !use.includes(j));
      if (k >= 0) use.push(k);
    }
    const price = it.cost - use.reduce((a, k) => a + itemCost(rec.items[k].id), 0);
    if (rec.gold < price) return { ok: false, reason: 'gold', price };
    const stackRoom = it.stack > 1 && rec.items.some((x) => x && x.id === itemId && x.charges < it.stack);
    const free = rec.items.filter((x) => x === null).length + use.length;
    if (!stackRoom && free < 1) return { ok: false, reason: 'full' };
    for (const k of use) rec.items[k] = null;
    rec.gold -= price;
    const k = addItem(rec, itemId, 1);
    rec.items[k].paid += price;
    rec.items[k].at = ctx.tick;
    refreshItems(rec);
    emit('itemBought', { unit: id, item: itemId, price });
    return { ok: true, price, slot: k };
  }
  function onSell(id, slot) {
    const rec = recOf(id);
    if (!rec) return { ok: false, reason: 'not a hero' };
    const x = rec.items[slot];
    if (!x) return { ok: false, reason: 'empty' };
    if (!nearShop(rec)) return { ok: false, reason: 'far' };
    const it = C.ITEMS[x.id];
    const value = it.cost * (it.stack > 1 ? x.charges : 1);
    const share = ctx.tick - x.at <= ticks(E.shop.fullRefund) ? 1 : E.shop.sellShare;
    const gold = value * share;
    rec.gold += gold;
    rec.items[slot] = null;
    refreshItems(rec);
    emit('itemSold', { unit: id, item: x.id, gold });
    return { ok: true, gold };
  }
  // The command that uses the item in inventory slot invSlot (GI and bots queue it).
  function itemCommand(id, invSlot, aim = {}) {
    const rec = recOf(id), x = rec && rec.items[invSlot];
    if (!x || x.slot < 0) return null;
    return { unit: id, type: 'cast', slot: x.slot, x: aim.x, z: aim.z, target: aim.target };
  }
  function onCast(ev) {
    if (w.alive(ev.unit) && recallAt[w.idx(ev.unit)] >= 0) stopRecall(w.idx(ev.unit), 'cast');
    if (w.alive(ev.unit) && wayAt[w.idx(ev.unit)] >= 0) stopWaystone(w.idx(ev.unit), 'cast');
    if (ev.slot < 4) return;
    const rec = recOf(ev.unit);
    if (!rec) return;
    const k = rec.items.findIndex((x) => x && x.slot === ev.slot && C.ITEMS[x.id].kind === 'consumable');
    if (k < 0) return;
    if (--rec.items[k].charges <= 0) { rec.items[k] = null; refreshItems(rec); }
  }
  // Watcher Seed: at most 2 planted per hero; the oldest goes.
  function onSpawned(ev) {
    if (ev.kind !== 'watcher-sprout' || !w.alive(ev.id)) return;
    const i = w.idx(ev.id);
    role[i] = ROLE.ward;
    const rec = recOf(f.owner[i]);
    if (!rec) return;
    rec.seeds = rec.seeds.filter((s) => w.alive(s));
    rec.seeds.push(ev.id);
    while (rec.seeds.length > C.ITEMS['watcher-seed'].maxPlanted) w.despawn(rec.seeds.shift());
  }

  // ---------- damage rules ----------
  function ruleDamage(c, src, tgt, amount, type, flags, ab) {
    const t = w.idx(tgt), s = w.alive(src) ? w.idx(src) : -1;
    if (role[t] === ROLE.structure) {
      if (protectedB[t]) return 0;
      if (s >= 0 && (f.mask[s] & MASK.CREEP)) {
        if (flags & DMG.ATTACK) amount *= buildingMult[s];
        if (time() >= E.finish.from) amount *= 1 + E.finish.creepBuildingPct / 100;
      }
      if (backdoor[t]) amount *= 1 - E.structures.backdoorCut;
      if (E.finish.suddenFrom !== undefined && time() >= E.finish.suddenFrom) amount *= 1 + E.finish.suddenPct / 100; // sudden death (P3F)
      if (surgeTeam >= 0 && s >= 0 && f.team[s] === surgeTeam && f.team[t] !== surgeTeam && structures[group[t]].type === 'crownstone') amount *= 1 + E.surge.crownPct / 100; // P4D
    }
    if (s >= 0 && heroOf[s] >= 0 && f.team[s] === f.team[t]) {
      // deny: a hero may hit an allied creep below half HP, nothing else on his side
      if (!(f.mask[t] & MASK.CREEP) || f.hp[t] >= f.hpMax[t] * E.deny.hpBelow) return 0;
    }
    if (s >= 0 && heroOf[s] >= 0 && heroOf[t] >= 0 && f.team[s] !== f.team[t]) {
      hit[heroOf[t] * 16 + heroOf[s]] = ctx.tick;
      // P6C fix: Rally. The trailing team takes rallyPct % less from enemy heroes and deals rally.hit x that % more.
      if (rallyPct > 0 && f.team[t] === rallyTeam) amount *= 1 - rallyPct / 100;
      else if (rallyPct > 0 && f.team[s] === rallyTeam && E.rally.hit) amount *= 1 + E.rally.hit * rallyPct / 100;
    }
    if (recallAt[t] >= 0 && amount > 0 && s >= 0 && f.team[s] !== f.team[t]) stopRecall(t, 'damage');
    if (wayAt[t] >= 0 && amount > 0 && s >= 0 && f.team[s] !== f.team[t]) stopWaystone(t, 'damage');
    return kitDamage(c, src, tgt, amount, type, flags, ab);
  }
  // Tower shots on the same hero ramp +20% per hit in a row, up to +60% (BIBLE 7).
  function ruleAttackDamage(c, src, tgt, amount) {
    const s = w.idx(src);
    if (role[s] === ROLE.structure) {
      if (rampTarget[s] === tgt) { if (rampCount[s] < 3) rampCount[s]++; } else { rampTarget[s] = tgt; rampCount[s] = 0; }
      const th = heroOf[w.idx(tgt)];
      if (th >= 0) {
        amount *= 1 + E.structures.rampPer * rampCount[s];
        // P5B: a low-level hero takes less from towers (heroDmgPct at level 1, + heroDmgPerLevel a level, to 100%)
        const H = E.structures;
        if (H.heroDmgPct !== undefined) amount *= Math.min(100, H.heroDmgPct + H.heroDmgPerLevel * (heroes[th].level - 1)) / 100;
      }
      return amount;
    }
    const t = w.idx(tgt);
    if (role[s] === ROLE.hero && f.team[s] !== f.team[t]) {
      if (role[t] === ROLE.creep) amount *= E.siege.laneHit;
      if (role[t] === ROLE.structure) amount *= E.siege.hero;
    } else if (role[s] === ROLE.creep && role[t] === ROLE.structure) {
      // Escorted waves break a tower faster. Unattended waves regain full force in
      // sudden death so a split push can still decide a long match.
      const escorted = heroesNear(f.team[s], f.x[t], f.z[t], E.siege.radius, near).length > 0;
      amount *= escorted ? E.siege.escorted : time() >= E.siege.soloUntil ? 1 : E.siege.solo;
    }
    return kitAttackDamage(c, src, tgt, amount);
  }

  // ---------- deaths and bounties ----------
  function heroesNear(team, x, z, r, list) {
    list.length = 0;
    for (const rec of heroes) if (rec.team === team && !f.dead[rec.idx] && w.alive(rec.id) && dist2(rec.idx, x, z) <= r * r) list.push(rec);
    return list;
  }
  const near = [], near2 = [];
  // Gold the rules pay: in hand, in earned (the result screen's gold), and by source (P4D).
  // P6C (R5 playtest problem 2): the team behind in net worth (catchUpTeam) gets catchUpPct % more on gold
  // from play (creeps, lane share, camps, kills, assists), paid as 'catchUp'. It was passive gold for every
  // hero of that team, so an idle hero of a losing team kept pace.
  const PLAY_GOLD = new Set(['creeps', 'lane', 'camps', 'kills', 'assists']);
  function giveGold(rec, g, src) {
    if (!rec || !(g > 0)) return;
    rec.gold += g; rec.earned += g;
    if (src) rec.goldBy[src] += g;
    if (catchUpPct > 0 && rec.team === catchUpTeam && PLAY_GOLD.has(src)) {
      const c = g * catchUpPct / 100;
      rec.gold += c; rec.earned += c; rec.goldBy.catchUp += c;
    }
  }
  function payLastHit(killer, target, amount, source) {
    const before = Math.floor(killer.gold);
    giveGold(killer, amount, source);
    killer.lastHits++;
    // Match the whole coins in the HUD, including any catch-up bonus.
    const gold = Math.floor(killer.gold) - before;
    if (gold > 0) emit('creepBounty', { unit: killer.id, target, gold });
  }
  function onDeath(c, tgt, src) {
    const t = w.idx(tgt), s = w.alive(src) ? w.idx(src) : -1;
    const killer = s >= 0 && heroOf[s] >= 0 ? heroes[heroOf[s]] : null;
    const x = f.x[t], z = f.z[t], vteam = f.team[t], kteam = s >= 0 ? f.team[s] : -1;
    switch (role[t]) {
      case ROLE.hero: stopRecall(t, 'death'); return heroDeath(heroes[heroOf[t]], killer);
      case ROLE.creep: {
        const enemy = 1 - vteam;
        if (killer && killer.team === vteam) { // deny
          killer.denies++;
          for (const r of heroesNear(enemy, x, z, E.creepXpRange, near)) addXp(r, xpOf[t] * E.deny.xpShare / near.length, 'creeps');
          break;
        }
        if (killer) payLastHit(killer, tgt, goldOf[t], 'creeps');
        heroesNear(enemy, x, z, E.creepXpRange, near);
        for (const r of near) addXp(r, xpOf[t] / near.length, 'creeps');
        // P4D: a creep no hero last hit (creeps, towers) pays gold.laneShare of its bounty to the enemy
        // heroes in XP range, split; being in lane pays, being dead or away does not
        if (!killer && E.gold.laneShare && near.length) for (const r of near) giveGold(r, goldOf[t] * E.gold.laneShare / near.length, 'lane');
        if (killer && killer.team === enemy && E.xp && E.xp.lastHit) addXp(killer, xpOf[t] * E.xp.lastHit, 'creeps'); // P4D: XP weight on the last hit
        break;
      }
      case ROLE.camp: {
        const team = kteam === 0 || kteam === 1 ? kteam : -1;
        if (killer) payLastHit(killer, tgt, goldOf[t], 'camps');
        if (team >= 0) { heroesNear(team, x, z, E.creepXpRange, near); for (const r of near) addXp(r, xpOf[t] / near.length, 'camps'); }
        if (killer && E.xp && E.xp.lastHit) addXp(killer, xpOf[t] * E.xp.lastHit, 'camps');
        break;
      }
      case ROLE.river: {
        guardian.id = -1; guardian.deaths++;
        guardian.respawnAt = ctx.tick + ticks(E.mirefin.respawn);
        if (kteam === 0 || kteam === 1) {
          for (const r of heroes) if (r.team === kteam && !f.dead[r.idx]) applyStatus(ctx, r.id, E.mirefin.buff, r.id);
          banner('Swiftwater', kteam, 'guardian');
        }
        emit('guardianKilled', { unit: tgt, team: kteam, killer: src });
        break;
      }
      case ROLE.boss: {
        boss.id = -1; boss.deaths++;
        boss.respawnAt = ctx.tick + ticks(E.boss.respawn);
        if (kteam === 0 || kteam === 1) {
          teams[kteam].emberUntil = ctx.tick + ticks(120);
          for (const r of heroes) if (r.team === kteam && !f.dead[r.idx]) applyStatus(ctx, r.id, E.boss.buff, r.id);
          if (killer) { killer.wickUntil = ctx.tick + ticks(240); applyStatus(ctx, killer.id, E.boss.charm, killer.id); }
          banner('Cindermaw falls', kteam, 'boss');
        }
        emit('bossKilled', { unit: tgt, team: kteam, killer: src });
        break;
      }
      case ROLE.structure: structureDeath(structures[group[t]], killer, kteam); break;
    }
    return false;
  }
  function heroDeath(rec, killer) {
    const streak = rec.streak; // the victim's kill streak raises his bounty
    rec.deaths++; rec.streak = 0;
    const lvl = rec.level, enemy = 1 - rec.team, x = f.x[rec.idx], z = f.z[rec.idx];
    // assists: enemy heroes who hit the victim in the last 10 s and stand within 12 tiles
    const assists = near2; assists.length = 0;
    for (const r of heroes) {
      if (r.team !== enemy || r === killer || hit[rec.slot * 16 + r.slot] < ctx.tick - ticks(10)) continue;
      if (!f.dead[r.idx] && dist2(r.idx, x, z) <= E.heroKill.assistRange * E.heroKill.assistRange) assists.push(r);
    }
    const base = E.heroKill.base + E.heroKill.perLevel * lvl;
    // the Ember Tithe reads the net worth before this kill's gold
    const gap = comebackGap(rec.team);
    // Only a hero earns a kill. Towers, creeps and neutrals can still cause deaths.
    if (killer && killer.team === enemy) {
      killer.kills++; killer.streak++;
      giveGold(killer, C.heroKillGold(lvl, streak), 'kills');
      teams[enemy].kills++;
    }
    for (const r of assists) { r.assists++; giveGold(r, base * E.heroKill.assistShare / assists.length, 'assists'); }
    heroesNear(enemy, x, z, E.heroXp.range, near);
    for (const r of near) addXp(r, C.heroKillXp(lvl) / near.length, 'kills');
    if (killer && killer.team === enemy && E.xp && E.xp.kill) addXp(killer, C.heroKillXp(lvl) * E.xp.kill, 'kills'); // P4D: XP weight on the kill
    tithe(rec, killer, assists, gap, x, z);
    for (let k = 0; k < 16; k++) hit[rec.slot * 16 + k] = -100000;
    // Second Wick: revive in place after 2 s with 40% HP
    if (rec.wickUntil > ctx.tick) { rec.wickUntil = -1; rec.wickAt = ctx.tick + ticks(E.boss.wickRevive); rec.respawnAt = -1; }
    else rec.respawnAt = ctx.tick + ticks(C.respawnSeconds(lvl, time()) * respawnScale(rec.team, -gap));
    emit('heroKilled', { unit: rec.id, hero: rec.heroId, team: rec.team, killer: killer ? killer.id : -1, assists: assists.map((r) => r.id), respawnIn: respawnLeft(rec) });
    return true;
  }
  // ---------- net worth and the Ember Tithe (P4D, M-COMEBACK) ----------
  // Net worth: gold in hand plus the cost of every item held (stacks by charges).
  function heroWorth(rec) {
    let v = rec.gold;
    for (let k = 0; k < rec.items.length; k++) { const x = rec.items[k]; if (x) { const it = C.ITEMS[x.id]; v += it.cost * (it.stack > 1 ? x.charges : 1); } }
    return v;
  }
  // P4D: the trailing team's respawn share; behind: how far the hero's team trails in net worth.
  function respawnScale(team, behind) {
    const T = E.tithe;
    if (!T || !T.respawnCut || !(behind > T.gapFrom)) return 1;
    return 1 - T.respawnCut * Math.min(1, (behind - T.gapFrom) / (T.respawnGap - T.gapFrom));
  }
  function respawnLeft(r) { return Math.max(0, Math.max(r.respawnAt, r.wickAt) - ctx.tick) / TPS; }
  function teamWorth(team) { let v = 0; for (let q = 0; q < heroes.length; q++) if (heroes[q].team === team) v += heroWorth(heroes[q]); return v; }
  // A hero who has yet to leave base cannot inflate their allies' comeback bonuses.
  // Compare the remaining heroes with an equal share of the leader's worth. Never
  // flip the lead, change the scoreboard or remove credit for heroes who recall.
  function comebackGap(team) {
    const a = teamWorth(team), b = teamWorth(1 - team), gap = a - b;
    if (!E.xp?.outRange || time() < E.xp.outFor || gap === 0) return gap;
    const behind = gap > 0 ? 1 - team : team;
    let count = 0, missing = 0, worth = 0;
    for (const r of heroes) if (r.team === behind) {
      count++;
      if (r.outAt < 0) { missing++; worth += heroWorth(r); }
    }
    if (!missing || missing === count) return gap;
    const shortfall = Math.max(0, Math.max(a, b) * missing / count - worth);
    return Math.sign(gap) * Math.max(0, Math.abs(gap) - shortfall);
  }
  // A kill on a hero whose team leads in net worth by more than tithe.gapFrom pays the other team
  // (gap - gapFrom) x perGap gold, at most tithe.max, and xpShare x that in XP, shared by the killer and
  // the assists; a kill by a tower or a creep pays the team's living heroes within the assist range, else
  // all its living heroes. A hero of the trailing team respawns faster: up to tithe.respawnCut at a gap of
  // tithe.respawnGap (respawnSeconds below).
  const payees = [];
  function tithe(victim, killer, assists, gap, x, z) {
    const T = E.tithe;
    if (!T || !(gap > T.gapFrom)) return;
    const team = 1 - victim.team, gold = Math.min(T.max, (gap - T.gapFrom) * T.perGap);
    if (!(gold >= 1)) return;
    payees.length = 0;
    if (killer && killer.team === team) payees.push(killer);
    for (const r of assists) if (!payees.includes(r)) payees.push(r);
    if (!payees.length) for (const r of heroes) if (r.team === team && !f.dead[r.idx] && dist2(r.idx, x, z) <= E.heroKill.assistRange * E.heroKill.assistRange) payees.push(r);
    if (!payees.length) for (const r of heroes) if (r.team === team && !f.dead[r.idx]) payees.push(r);
    if (!payees.length) return;
    for (const r of payees) { giveGold(r, gold / payees.length, 'tithe'); if (T.xpShare) addXp(r, gold * T.xpShare / payees.length, 'tithe'); }
    titheTotal[team] += gold; titheCount[team]++;
    emit('tithe', { team, gold, gap, victim: victim.id, to: payees.map((r) => r.id) });
    if (gold >= (T.bannerFrom || 0)) banner(`Ember Tithe +${Math.round(gold)}`, team, 'tithe');
  }
  // ---------- the late surge (P4D, sudden death from ECONOMY.surge.from) ----------
  // Score the late surge in gold. Destroyed buildings already pay the whole
  // team. Hero kills also count toward the surge, even after a team spends gold.
  // This bonus never enters the shop and does not affect the hard stop.
  function standing(team) { let n = 0; for (const S of structures) if (S.team === team && S.tier > 0 && S.alive) n++; return n; }
  function leaderTeam() {
    const value = E.surge?.killValue ?? 0;
    const wa = teamWorth(0) + teams[0].kills * value, wb = teamWorth(1) + teams[1].kills * value;
    if (wa !== wb) return wa > wb ? 0 : 1;
    const a = standing(0), b = standing(1);
    if (a !== b) return a > b ? 0 : 1;
    if (teams[0].kills !== teams[1].kills) return teams[0].kills > teams[1].kills ? 0 : 1;
    return -1;
  }
  // Called before each wave from surge.from: the team ahead now gets the surge (it can change hands).
  function stepSurge(t) {
    const U = E.surge;
    if (!U || t < U.from) return;
    const lead = leaderTeam();
    if (lead === surgeTeam || lead < 0) return;
    surgeTeam = lead;
    updateProtection();
    banner('Crown surge', lead, 'surge');
    emit('surge', { team: lead });
  }

  function structureDeath(S, killer, kteam) {
    S.alive = false;
    const g = C.STRUCTURES[S.type].gold, enemy = 1 - S.team;
    if (g) {
      for (const r of heroes) if (r.team === enemy) giveGold(r, g.team, 'structures');
      if (killer && killer.team === enemy) giveGold(killer, g.last, 'structures');
    }
    if (S.type === 'gate' && S.lane >= 0) { banner('Creeps empowered', enemy, 'empowered'); emit('empowered', { team: enemy, lane: S.lane }); }
    if (S.type === 'crownstone' && winnerTeam < 0) finish(enemy, 'crownstone');
    updateProtection();
    emit('structureDestroyed', { unit: S.id, structure: S.type, team: S.team, lane: S.lane, killer: killer ? killer.id : -1, by: kteam });
  }
  function finish(team, reason) {
    if (winnerTeam >= 0) return;
    winnerTeam = team; endReason = reason;
    emit('winner', { team, reason });
  }

  // ---------- structures ----------
  // A building cannot be hurt until the one before it falls (BIBLE 7).
  function updateProtection() {
    const down = (team, pred) => structures.filter((s) => s.team === team && pred(s)).every((s) => !s.alive);
    for (const S of structures) {
      let prot = 0;
      if (S.tier >= 1 && S.tier <= 3) prot = down(S.team, (o) => o.lane === S.lane && o.tier >= 1 && o.tier < S.tier) ? 0 : 1;
      else if (S.type === 'spire') prot = structures.some((o) => o.team === S.team && o.type === 'gate' && !o.alive) ? 0 : 1;
      else if (S.type === 'crownstone') prot = spiresDown(S.team) >= spiresNeeded() || (surgeTeam === 1 - S.team && E.surge.openCrown) ? 0 : 1;
      protectedB[S.idx] = prot;
      if (S.type === 'crownstone') noRegen[S.idx] = down(S.team, (o) => o.type === 'spire') ? 1 : 0;
    }
  }
  // Spire stage end: from the finishing rule on, one Spire down opens the Crownstone (BIBLE 7).
  function finishing() { return finishStep >= 0; }
  function spiresDown(team) { let n = 0; for (const s of structures) if (s.team === team && s.type === 'spire' && !s.alive) n++; return n; }
  function spiresNeeded() { return finishing() ? E.finish.crownAfterSpires : 2; }
  function isEmpowered(team, ln) { return structures.some((s) => s.team === 1 - team && s.type === 'gate' && s.lane === ln && !s.alive); }
  function stepStructures(mt) {
    if (mt % 6 === 0) {
      const hash = ctx.ensureHash(), r = E.structures.backdoorRange;
      for (let q = 0; q < structures.length; q++) {
        const S = structures[q];
        if (!S.alive || !C.STRUCTURES[S.type].backdoor || (S.type === 'spire' && finishing())) { backdoor[S.idx] = 0; continue; }
        const n = hash.queryCircle(S.x, S.z, r, MASK.CREEP, out);
        let enemy = 0;
        for (let k = 0; k < n; k++) if (f.team[out[k]] === 1 - S.team && !f.dead[out[k]]) { enemy = 1; break; }
        backdoor[S.idx] = enemy ? 0 : 1;
      }
    }
    const regen = E.structures.backdoorRegen / TPS;
    for (let q = 0; q < structures.length; q++) {
      const i = structures[q].idx;
      if (structures[q].alive && backdoor[i] && !noRegen[i] && f.hp[i] < f.hpMax[i]) f.hp[i] = Math.min(f.hpMax[i], f.hp[i] + regen);
    }
  }
  function holdFast(team) {
    if (team !== 0 && team !== 1) return { ok: false, reason: 'team' };
    const T = teams[team];
    if (ctx.tick < T.holdReadyAt) return { ok: false, reason: 'cooldown', readyIn: (T.holdReadyAt - ctx.tick) / TPS };
    T.holdReadyAt = ctx.tick + ticks(E.holdFast.cooldown);
    for (const S of structures) if (S.team === team && S.alive && S.tier > 0) applyStatus(ctx, S.id, 'hold-fast', S.id, { duration: E.holdFast.seconds });
    emit('holdFast', { team });
    return { ok: true };
  }

  // ---------- waves ----------
  function spawnWave(plan) {
    stepSurge(time());
    const bonus = plan.growth * E.waves.growthPct / 100;
    const since = ctx.tick - ticks(E.waves.fieldGrace);
    for (const team of [0, 1]) {
      const kinds = C.CREEPS_BY_TEAM[team];
      // Heroes earn half of timed growth individually and half for fielding
      // a full team. Recalls and deaths keep credit through the grace period.
      let count = 0, fielded = 0;
      for (const h of heroes) if (h.team === team) {
        count++;
        if (h.outAt >= since) fielded++;
      }
      const full = fielded === count || plan.time < E.waves.fieldGrace || !E.xp?.outRange;
      const growth = 1 + bonus * (full ? 1 : 0.5 * fielded / count);
      lanes.forEach((ln, li) => {
        const P = ln.points, a = team === 0 ? P[0] : P[P.length - 1], b = team === 0 ? P[1] : P[P.length - 2];
        const gate = structures.find((s) => s.team === team && s.type === 'gate' && s.lane === li);
        const o = gate ? [gate.x, gate.z] : a;
        let dx = b[0] - o[0], dz = b[1] - o[1];
        const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const emp = isEmpowered(team, li);
        const list = [];
        for (let k = 0; k < plan.melee; k++) list.push('melee');
        for (let k = 0; k < plan.ranged; k++) list.push('ranged');
        for (let k = 0; k < plan.siege; k++) list.push('siege');
        const sp = E.waves.spacing;
        list.forEach((r, k) => {
          const row = Math.floor(k / 3), col = (k % 3) - 1;
          const x = o[0] + dx * (2.5 - row * sp) - dz * col * sp, z = o[1] + dz * (2.5 - row * sp) + dx * col * sp;
          spawnCreep(kinds[r], team, li, x, z, growth, plan.growth, emp);
        });
      });
    }
    emit('wave', { index: plan.index, melee: plan.melee, ranged: plan.ranged, siege: plan.siege, growth: plan.growth });
  }
  function spawnCreep(kindId, team, li, x, z, growth, growthSteps, emp) {
    const id = spawnUnit(ctx, kindId, team, x, z);
    if (id < 0) return -1;
    const i = w.idx(id), U = C.UNITS[kindId], s = U.kind.stats;
    const surge = team === surgeTeam ? E.surge : null; // P4D: the team ahead's waves from surge.from
    const hpM = growth * (emp ? 1 + E.empowered.hpPct / 100 : 1) * (surge ? 1 + surge.hpPct / 100 : 1);
    const dmM = growth * (emp ? 1 + E.empowered.dmgPct / 100 : 1) * (surge ? 1 + surge.dmgPct / 100 : 1);
    setBase(ctx, id, 'hpMax', s.hpMax * hpM);
    setBase(ctx, id, 'damage', s.damage * dmM);
    recompute(ctx, i);
    f.hp[i] = f.hpMax[i];
    role[i] = ROLE.creep; lane[i] = li; wp[i] = team === 0 ? 1 : lanes[li].points.length - 2;
    // P4D: a creep's bounty grows with its wave (waves.bountyPct a growth step, gold and XP)
    const bg = 1 + growthSteps * (E.waves.bountyPct || 0) / 100;
    goldOf[i] = U.bounty.gold * bg + (emp ? E.empowered.gold : 0); xpOf[i] = U.bounty.xp * bg;
    empowered[i] = emp ? 1 : 0; buildingMult[i] = (U.buildingMult || 1) * (surge ? 1 + surge.buildingPct / 100 : 1);
    if (ctx.flow) issue(ctx, id, { type: 'lane', field: team * 4 + li });
    else walkLane(i, id);
    return id;
  }
  // Without flow fields: attack-move from lane point to lane point.
  function walkLane(i, id) {
    const P = lanes[lane[i]].points, k = wp[i];
    issue(ctx, id, { type: 'attackMove', x: P[k][0], z: P[k][1] });
  }
  function stepCreeps(mt) {
    if (ctx.flow) return;
    const live = w.live, n = w.count;
    for (let k = 0; k < n; k++) {
      const i = live[k];
      if (role[i] !== ROLE.creep || f.dead[i] || (i + mt) % 10 !== 0) continue;
      const P = lanes[lane[i]].points, team = f.team[i];
      const last = team === 0 ? P.length - 1 : 0;
      const q = P[wp[i]];
      if (wp[i] !== last && dist2(i, q[0], q[1]) < 9) { wp[i] += team === 0 ? 1 : -1; walkLane(i, w.id(i)); }
      else if (f.order[i] === ORDER.none) walkLane(i, w.id(i));
    }
  }

  // ---------- camps, river guardian, boss ----------
  function spawnNeutral(kindId, x, z, r, g) {
    const id = spawnUnit(ctx, kindId, 2, x, z);
    if (id < 0) return -1;
    const i = w.idx(id), U = C.UNITS[kindId];
    role[i] = r; group[i] = g; homeX[i] = x; homeZ[i] = z; returning[i] = 0; charged[i] = 0; patience[i] = 0; lastX[i] = x; lastZ[i] = z;
    goldOf[i] = U.bounty.gold; xpOf[i] = U.bounty.xp;
    if (kindId === 'cairnback') setRank(ctx, id, 0, 1);
    if (kindId === 'lampmoth') applyStatus(ctx, id, 'lampmoth.dust', id, { ticks: -1 });
    return id;
  }
  function spawnCamp(c, k) {
    c.members = C.CAMPS[c.type].units.map(([u, ox, oz]) => spawnNeutral(u, c.x + ox, c.z + oz, ROLE.camp, k)).filter((id) => id >= 0);
    c.spawned = true; c.clearedAt = -1;
    emit('campSpawned', { camp: k, size: c.type, x: c.x, z: c.z });
  }
  function onDamaged(ev) {
    // results for the score screen
    const s = w.alive(ev.source) ? w.idx(ev.source) : -1;
    if (s >= 0 && heroOf[s] >= 0 && w.alive(ev.target)) {
      const t = w.idx(ev.target), rec = heroes[heroOf[s]];
      if (heroOf[t] >= 0 && f.team[t] !== rec.team) rec.dmgHeroes += ev.amount;
      else if (role[t] === ROLE.structure) rec.dmgBuildings += ev.amount;
    }
    // neutrals fight back: the whole camp turns on the attacker
    if (!w.alive(ev.target) || s < 0 || f.team[s] > 1) return;
    const t = w.idx(ev.target), r = role[t];
    if (r !== ROLE.camp && r !== ROLE.river) return;
    if (returning[t]) return;
    const members = r === ROLE.camp ? camps[group[t]].members : [ev.target];
    for (const m of members) {
      if (!alive(m)) continue;
      const j = w.idx(m);
      if (returning[j]) continue;
      if (f.order[j] === ORDER.none || f.ordTarget[j] < 0 || !alive(f.ordTarget[j])) issue(ctx, m, { type: 'attack', target: ev.source });
      if (f.kind[j] === kindIndex('thornback') && !charged[j]) {
        charged[j] = 1;
        const def = ctx.abilities.list[ctx.abilities.byId.get('thornback.charge')];
        runEffects(ctx, def.effects, scopeFor(ctx, m, { x: f.x[s], z: f.z[s] }));
        issue(ctx, m, { type: 'attack', target: ev.source });
      }
    }
  }
  function onHealed(ev) {
    const s = w.alive(ev.source) ? w.idx(ev.source) : -1;
    if (s >= 0 && heroOf[s] >= 0) heroes[heroOf[s]].healing += ev.amount;
  }
  // Leash (called every 6 ticks). A monster goes home when it is past the leash itself, when its target is
  // past the leash from home, or when it has made no progress (under 0.3 tiles in a call while out of attack
  // range) for E.camps.patience seconds. A monster that cannot walk home for as long is put home (R1 CR-game 4).
  function goHome(i, id) { returning[i] = 1; patience[i] = 0; issue(ctx, id, { type: 'move', x: homeX[i], z: homeZ[i] }); }
  function atHome(i, id) {
    returning[i] = 0; charged[i] = 0; patience[i] = 0; f.hp[i] = f.hpMax[i];
    issue(ctx, id, { type: 'stop' });
  }
  function leash(i, id, r) {
    const range = r === ROLE.boss ? E.boss.leash : r === ROLE.river ? E.mirefin.leash : E.camps.leash;
    const hx = homeX[i], hz = homeZ[i], d2 = dist2(i, hx, hz);
    const dx = f.x[i] - lastX[i], dz = f.z[i] - lastZ[i], moved = dx * dx + dz * dz > 0.09;
    lastX[i] = f.x[i]; lastZ[i] = f.z[i];
    const limit = ticks(E.camps.patience);
    if (!returning[i]) {
      const tgt = f.ordTarget[i];
      const attacking = f.order[i] === ORDER.attack;
      const lost = attacking && !alive(tgt);
      const idleAway = f.order[i] === ORDER.none && d2 > 1;
      let stuck = false;
      if (attacking && !lost) {
        const j = w.idx(tgt), tx = f.x[j] - hx, tz = f.z[j] - hz;
        const reach = f.range[i] + f.radius[i] + f.radius[j] + 0.5;
        const inReach = dist2(i, f.x[j], f.z[j]) <= reach * reach;
        stuck = tx * tx + tz * tz > range * range || (!inReach && !moved);
      } else if (f.order[i] === ORDER.move) stuck = !moved;
      if (f.order[i] !== ORDER.cast) patience[i] = stuck ? patience[i] + 6 : 0; // a slam keeps the count
      if (d2 > range * range || lost || idleAway || patience[i] >= limit) goHome(i, id);
    } else if (d2 < 1.2 || f.order[i] === ORDER.none) atHome(i, id);
    else {
      patience[i] = moved ? 0 : patience[i] + 6;
      if (patience[i] >= limit) { f.x[i] = f.px[i] = hx; f.z[i] = f.pz[i] = hz; atHome(i, id); }
    }
  }
  function stepCamps(mt, t) {
    if (t >= E.camps.first && mt % 6 === 0) {
      for (let k = 0; k < camps.length; k++) {
        const c = camps[k];
        if (!c.spawned) { spawnCamp(c, k); continue; }
        if (c.clearedAt < 0) {
          let any = false;
          for (let q = 0; q < c.members.length; q++) { const m = c.members[q]; if (alive(m)) { any = true; leash(w.idx(m), m, ROLE.camp); } }
          if (!any) c.clearedAt = ctx.tick;
        } else if (ctx.tick - c.clearedAt >= ticks(E.camps.respawn) && mt % 30 === 0 && !occupied(c.x, c.z)) spawnCamp(c, k);
      }
    }
    // Cairnback slams every 6 s in a fight; Lampmoths drift to strong light
    if (mt % 15 === 0) {
      for (let k = 0; k < camps.length; k++) for (let q = 0; q < camps[k].members.length; q++) {
        const c = camps[k], m = c.members[q];
        if (!alive(m)) continue;
        const i = w.idx(m);
        if (c.type === 'large' && f.kind[i] === kindIndex('cairnback') && f.order[i] === ORDER.attack && !returning[i]) {
          const tg = f.ordTarget[i];
          if (alive(tg) && canCast(ctx, m, 0) === true && dist2(i, f.x[w.idx(tg)], f.z[w.idx(tg)]) < 9) {
            issue(ctx, m, { type: 'cast', slot: 0 });
            issue(ctx, m, { type: 'attack', target: tg, queue: true });
            emit('telegraph', { unit: m, ability: 'cairnback.slam', x: f.x[i], z: f.z[i], radius: 2, seconds: 0.6 });
          }
        }
        if (c.type === 'medium' && f.order[i] === ORDER.none && !returning[i] && mt % 30 === 0) drift(i, m);
      }
    }
  }
  function occupied(x, z) {
    const n = ctx.ensureHash().queryCircle(x, z, E.camps.clearRadius, MASK.UNIT, out);
    for (let k = 0; k < n; k++) if (f.team[out[k]] < 2 && !(f.mask[out[k]] & MASK.STRUCTURE)) return true;
    return false;
  }
  function drift(i, id) {
    let bx = 0, bz = 0, bd = 36;
    const live = w.live, n = w.count;
    for (let k = 0; k < n; k++) {
      const j = live[k];
      const strong = (f.mask[j] & MASK.LIGHT) || (ctx.hc.kit[j] === KIT.brannoc && !f.dead[j]);
      if (!strong) continue;
      const d = dist2(i, f.x[j], f.z[j]);
      if (d < bd && dist2(j, homeX[i], homeZ[i]) < E.camps.leash * E.camps.leash) { bd = d; bx = f.x[j]; bz = f.z[j]; }
    }
    if (bd < 36 && bd > 2.25) issue(ctx, id, { type: 'move', x: bx + (f.x[i] - bx) * 0.3, z: bz + (f.z[i] - bz) * 0.3 });
  }
  function stepGuardian(mt, t) {
    if (guardian.id < 0) {
      const due = guardian.deaths === 0 ? t >= E.mirefin.first && guardian.respawnAt < 0 : ctx.tick >= guardian.respawnAt;
      if (due) {
        guardian.id = spawnNeutral('mirefin', guardian.x, guardian.z, ROLE.river, -1);
        guardian.respawnAt = -1;
        emit('guardianSpawned', { unit: guardian.id, x: guardian.x, z: guardian.z });
      }
      return;
    }
    if (mt % 6 === 0 && alive(guardian.id)) leash(w.idx(guardian.id), guardian.id, ROLE.river);
  }
  function stepBoss(mt, t) {
    const B = E.boss;
    if (boss.id < 0) {
      const due = boss.deaths === 0 ? t >= B.first && boss.respawnAt < 0 : ctx.tick >= boss.respawnAt;
      if (!due) return;
      boss.id = spawnNeutral('cindermaw', boss.x, boss.z, ROLE.boss, -1);
      const i = w.idx(boss.id);
      setBase(ctx, boss.id, 'hpMax', C.UNITS.cindermaw.kind.stats.hpMax * Math.pow(1 + B.growPct / 100, boss.deaths));
      recompute(ctx, i); f.hp[i] = f.hpMax[i];
      applyStatus(ctx, boss.id, 'cindermaw.maul', boss.id, { ticks: -1 });
      ctx.hc.attackZero[i] = 1;
      boss.respawnAt = -1; boss.fight = 0; boss.quaked = false; boss.nextQuake = -1; boss.enraged = false;
      banner('Cindermaw wakes', -1, 'boss');
      emit('bossSpawned', { unit: boss.id, x: boss.x, z: boss.z, hpMax: f.hpMax[i] });
      return;
    }
    if (mt % 3 !== 0 || !alive(boss.id)) return;
    const id = boss.id, i = w.idx(id), R = boss.r + 1;
    // heroes inside the crater
    const inside = near; inside.length = 0;
    for (let q = 0; q < heroes.length; q++) { const r = heroes[q]; if (!f.dead[r.idx] && dist2(r.idx, boss.x, boss.z) <= R * R) inside.push(r); }
    if (!inside.length) {
      f.hp[i] = Math.min(f.hpMax[i], f.hp[i] + f.hpMax[i] * B.healPct / 100 * 0.1);
      boss.fight = 0;
      if (boss.enraged) { dispel(ctx, id, 'strong', { id: 'enrage' }); boss.enraged = false; }
      if (f.order[i] !== ORDER.move && dist2(i, boss.x, boss.z) > 0.5) issue(ctx, id, { type: 'move', x: boss.x, z: boss.z });
      return;
    }
    boss.fight += 3;
    if (!boss.enraged && boss.fight >= ticks(B.enrageAfter)) { applyStatus(ctx, id, 'enrage', id, { ticks: -1 }); boss.enraged = true; banner('Cindermaw rages', -1, 'boss'); }
    // target: keep one inside the crater, else the nearest enemy unit inside
    const tg = f.order[i] === ORDER.attack ? f.ordTarget[i] : -1;
    const keep = alive(tg) && dist2(w.idx(tg), boss.x, boss.z) <= R * R;
    if (!keep && f.castPhase[i] === 0) {
      const n = ctx.ensureHash().queryCircle(boss.x, boss.z, R, MASK.UNIT, out);
      let best = -1, bd = Infinity;
      for (let k = 0; k < n; k++) { const j = out[k]; if (f.team[j] > 1 || f.dead[j] || (f.mask[j] & MASK.STRUCTURE)) continue; const d = dist2(j, f.x[i], f.z[i]); if (d < bd) { bd = d; best = j; } }
      if (best >= 0) issue(ctx, id, { type: 'attack', target: w.id(best) });
    }
    if (dist2(i, boss.x, boss.z) > B.leash * B.leash) issue(ctx, id, { type: 'move', x: boss.x, z: boss.z });
    // Magma Spit every 8 s under up to 3 heroes in the lair
    if (boss.fight >= ticks(B.spitEvery) && boss.fight % ticks(B.spitEvery) < 3) {
      const def = ctx.abilities.list[ctx.abilities.byId.get('cindermaw.spit')];
      for (let k = 0; k < B.spitCount; k++) {
        const r = inside[rng.int(0, inside.length - 1)];
        const x = f.x[r.idx], z = f.z[r.idx];
        if (!B.noTelegraph) runEffects(ctx, def.effects, scopeFor(ctx, id, { x, z }));
        emit('telegraph', { unit: id, ability: 'cindermaw.spit', x, z, radius: 1.8, seconds: 0.8, linger: 3 }); // linger: the burning zone after
      }
    }
    // Shell Quake once at 50% HP, then every 20 s
    const quakeNow = (!boss.quaked && f.hp[i] <= f.hpMax[i] * B.quakeAt) || (boss.quaked && ctx.tick >= boss.nextQuake);
    if (quakeNow) {
      boss.quaked = true; boss.nextQuake = ctx.tick + ticks(B.quakeEvery);
      const def = ctx.abilities.list[ctx.abilities.byId.get('cindermaw.quake')];
      if (!B.noTelegraph) runEffects(ctx, def.effects, scopeFor(ctx, id, {}));
      emit('telegraph', { unit: id, ability: 'cindermaw.quake', x: f.x[i], z: f.z[i], radius: 6, seconds: 1.0 });
    }
  }

  // ---------- fountains, respawns, buffs, day and night ----------
  const FOUNT = { source: -1, target: -1, amount: 0, type: 'true', flags: 0, ability: -1 };
  function stepFountains(mt) {
    if (mt % 3 !== 0) return;
    const F = E.fountain, hash = ctx.ensureHash();
    for (let q = 0; q < 2; q++) {
      const T = teams[q], x = T.fountain[0], z = T.fountain[1];
      if (T.fountainId >= 0 && w.alive(T.fountainId)) f.flags[w.idx(T.fountainId)] |= FOUNTAIN_SAFE;
      let n = hash.queryCircle(x, z, F.healRadius, MASK.UNIT, out);
      for (let k = 0; k < n; k++) {
        const j = out[k];
        if (f.team[j] !== T.team || f.dead[j] || (f.mask[j] & MASK.STRUCTURE)) continue;
        f.hp[j] = Math.min(f.hpMax[j], f.hp[j] + f.hpMax[j] * F.healPct / 100 * 0.1);
        f.mana[j] = Math.min(f.manaMax[j], f.mana[j] + f.manaMax[j] * F.healPct / 100 * 0.1);
      }
      n = hash.queryCircle(x, z, F.attackRadius, MASK.HERO, out);
      for (let k = 0; k < n; k++) {
        const j = out[k];
        if (f.team[j] === T.team || f.team[j] > 1 || f.dead[j]) continue;
        FOUNT.source = T.fountainId; FOUNT.target = w.id(j); FOUNT.amount = F.damage * 0.1;
        queueDamage(ctx, FOUNT);
      }
    }
  }
  function reviveHero(r, x, z) {
    revive(ctx, r.id, x, z);
    resetUnit(ctx, r.id);
    // Death clears every status. Rebuild permanent effects from the current loadout
    // (items and skills can change while dead) without touching active cooldowns.
    const trait = C.HEROES[r.heroId].traitStatus;
    if (trait) applyStatus(ctx, r.id, trait, r.id, { ticks: -1 });
    for (let slot = 0; slot < 4; slot++) {
      const rank = rankAt(ctx, r.id, slot);
      if (rank > 0) setRank(ctx, r.id, slot, rank);
    }
    applyHeldItems(r);
    if (teams[r.team].emberUntil > ctx.tick) applyStatus(ctx, r.id, E.boss.buff, r.id, { ticks: teams[r.team].emberUntil - ctx.tick });
    recompute(ctx, r.idx);
  }
  function stepRespawns() {
    for (let q = 0; q < heroes.length; q++) {
      const r = heroes[q];
      if (r.wickAt >= 0 && ctx.tick >= r.wickAt) {
        r.wickAt = -1;
        const x = f.x[r.idx], z = f.z[r.idx];
        reviveHero(r, x, z);
        f.hp[r.idx] = f.hpMax[r.idx] * E.boss.wickHp;
        emit('respawned', { unit: r.id, x, z, wick: true });
      }
      if (r.respawnAt >= 0 && ctx.tick >= r.respawnAt) {
        r.respawnAt = -1;
        const [x, z] = teams[r.team].fountain;
        reviveHero(r, x, z);
        f.hp[r.idx] = f.hpMax[r.idx]; f.mana[r.idx] = f.manaMax[r.idx];
        emit('respawned', { unit: r.id, x, z });
      }
    }
  }
  // ---------- recall (P3F, M-RECALL) ----------
  // A 4 s channel on the spot; the hero lands at the team's fountain. See the header for what breaks it.
  function recall(id) {
    const rec = recOf(id);
    if (!rec || winnerTeam >= 0) return { ok: false, reason: rec ? 'over' : 'not a hero' };
    const i = rec.idx;
    if (f.dead[i]) return { ok: false, reason: 'dead' };
    if (recallAt[i] >= 0) return { ok: true, left: (recallAt[i] - ctx.tick) / TPS };
    stopWaystone(i, 'recall');
    if (f.order[i] !== ORDER.recall) issue(ctx, id, { type: 'stop' });
    recallAt[i] = ctx.tick + ticks(E.recall.seconds);
    recallX[i] = f.x[i]; recallZ[i] = f.z[i];
    f.moveMode[i] = 0; f.vx[i] = 0; f.vz[i] = 0;
    emit('recallStart', { unit: id, x: f.x[i], z: f.z[i], seconds: E.recall.seconds });
    return { ok: true, left: E.recall.seconds };
  }
  function stopRecall(i, reason) {
    if (recallAt[i] < 0) return;
    recallAt[i] = -1;
    emit('recallCancel', { unit: w.id(i), reason });
  }
  function stepRecalls() {
    const slack = E.recall.slack * E.recall.slack;
    for (let q = 0; q < heroes.length; q++) {
      const r = heroes[q], i = r.idx;
      if (recallAt[i] < 0) continue;
      if (f.dead[i]) { stopRecall(i, 'death'); continue; }
      if (dist2(i, recallX[i], recallZ[i]) > slack) { stopRecall(i, 'moved'); continue; }
      if (ctx.tick < recallAt[i]) continue;
      recallAt[i] = -1;
      const [x, z] = teams[r.team].fountain;
      f.x[i] = f.px[i] = x; f.z[i] = f.pz[i] = z; f.vx[i] = 0; f.vz[i] = 0; f.dirty[i] = 1;
      f.order[i] = 0; f.moveMode[i] = 0; f.ordTarget[i] = -1; f.target[i] = -1; f.atkWind[i] = -1;
      if (ctx.queues && ctx.queues[i]) ctx.queues[i].length = 0;
      r.recalls++;
      emit('recalled', { unit: r.id, x, z });
    }
  }
  function cancelRecallOf(id) { if (w.alive(id)) stopRecall(w.idx(id), 'order'); }
  const recallLeft = (id) => (w.alive(id) && recallAt[w.idx(id)] >= 0 ? (recallAt[w.idx(id)] - ctx.tick) / TPS : 0);

  // ---------- waystones (P5B, D6) ----------
  // The allied outer tower a hero stands by (within E.waystone.range of its edge), or null.
  function waystoneNear(rec) {
    const W = E.waystone;
    if (!W) return null;
    let best = null, bd = Infinity;
    for (const S of structures) {
      if (!S.alive || S.team !== rec.team || !W.types.includes(S.type)) continue;
      const r = W.range + C.STRUCTURES[S.type].kind.radius, d = dist2(rec.idx, S.x, S.z);
      if (d <= r * r && d < bd) { bd = d; best = S; }
    }
    return best;
  }
  function waystone(id) {
    const rec = recOf(id);
    if (!rec || winnerTeam >= 0) return { ok: false, reason: rec ? 'over' : 'not a hero' };
    const i = rec.idx;
    if (f.dead[i]) return { ok: false, reason: 'dead' };
    if (wayOpen[i] >= 0) return { ok: true, open: true, left: 0 };
    if (wayAt[i] >= 0) return { ok: true, left: (wayAt[i] - ctx.tick) / TPS };
    const S = waystoneNear(rec);
    if (!S) return { ok: false, reason: 'far' };
    stopRecall(i, 'waystone');
    issue(ctx, id, { type: 'stop' });
    wayAt[i] = ctx.tick + ticks(E.waystone.seconds); wayTower[i] = structures.indexOf(S);
    wayX[i] = f.x[i]; wayZ[i] = f.z[i];
    emit('waystoneStart', { unit: id, x: f.x[i], z: f.z[i], seconds: E.waystone.seconds, tower: S.id });
    return { ok: true, left: E.waystone.seconds };
  }
  function stopWaystone(i, reason) {
    if (wayAt[i] < 0) return;
    wayAt[i] = -1;
    emit('waystoneCancel', { unit: w.id(i), reason });
  }
  const wayX = recallX, wayZ = recallZ; // a hero channels one thing at a time; both keep the spot here
  function stepWaystones() {
    if (!E.waystone) return;
    const slack = E.waystone.slack * E.waystone.slack;
    for (let q = 0; q < heroes.length; q++) {
      const r = heroes[q], i = r.idx;
      if (wayOpen[i] >= 0) {
        const S = structures[wayOpen[i]], rr = E.waystone.range + C.STRUCTURES[S.type].kind.radius + 1;
        if (f.dead[i] || !S.alive || dist2(i, S.x, S.z) > rr * rr) wayOpen[i] = -1;
        continue;
      }
      if (wayAt[i] < 0) continue;
      if (f.dead[i]) { stopWaystone(i, 'death'); continue; }
      if (dist2(i, wayX[i], wayZ[i]) > slack) { stopWaystone(i, 'moved'); continue; }
      const S = structures[wayTower[i]];
      if (!S || !S.alive) { stopWaystone(i, 'lost'); continue; }
      if (ctx.tick < wayAt[i]) continue;
      wayAt[i] = -1; wayOpen[i] = wayTower[i];
      emit('waystoneOpen', { unit: r.id, tower: S.id });
    }
  }
  function cancelWaystoneOf(id) { if (w.alive(id)) stopWaystone(w.idx(id), 'order'); }
  const waystoneLeft = (id) => (w.alive(id) && wayAt[w.idx(id)] >= 0 ? (wayAt[w.idx(id)] - ctx.tick) / TPS : 0);
  function waystoneState(rec) {
    const i = rec.idx;
    if (wayOpen[i] >= 0) return 'open';
    if (wayAt[i] >= 0) return 'channel';
    return !f.dead[i] && waystoneNear(rec) ? 'ready' : null;
  }

  // ---------- Lantern wells and Beacon stones (P4D, M-OBJECTIVES; content/objectives.js) ----------
  // One record per objective: lit (wells), owner and lockUntil (beacons), fill[team] (ticks held alone),
  // taken[team] (times taken), contested (ticks with heroes of both teams within `contest` while open),
  // light (the beacon's sight unit).
  const objectives = [];
  function setupObjectives() {
    const add = (kind, list) => (list || []).forEach((o, index) => objectives.push({
      kind, index, id: o.id, name: o.name || o.id, x: o.at[0], z: o.at[1], lit: false, nextAt: -1, owner: -1, lockUntil: -1,
      fill: [0, 0], taken: [0, 0], contested: 0, contestNow: false, contestCalled: false, light: -1,
    }));
    add('well', OBJ.wells);
    add('beacon', OBJ.beacons);
    for (const o of objectives) if (o.kind === 'well') o.nextAt = OBJ.well.first; // match seconds (setTime moves the clock)
  }
  const INSIDE = [0, 0], CLOSE = [0, 0];
  function stepObjectives(mt, t) {
    if (mt % 3 !== 0) return;
    const focus = featuredWell(t, OBJ, E.hardStop);
    for (let q = 0; q < objectives.length; q++) {
      const o = objectives[q], D = o.kind === 'well' ? OBJ.well : OBJ.beacon;
      const featured = o.kind === 'well' && o.index === focus;
      if (o.kind === 'well') {
        if (featured && (mt + ticks(D.warning - D.first)) % ticks(D.every) === 0) {
          banner(o.lit ? `Rally at ${o.name}` : `${o.name} in ${D.warning}s`, -1, 'well-ready', o.id);
        }
        if (!o.lit) {
          if (t < o.nextAt) continue;
          o.lit = true;
          emit('objectiveLit', { kind: o.kind, id: o.id, index: o.index, team: -1, x: o.x, z: o.z });
        }
        if (featured && (mt - ticks(D.first)) % ticks(D.every) === 0)
          banner(`Hold ${o.name}`, -1, 'well-focus', o.id);
      } else if (t < D.first) continue;
      INSIDE[0] = INSIDE[1] = 0; CLOSE[0] = CLOSE[1] = 0;
      for (let k = 0; k < heroes.length; k++) {
        const r = heroes[k];
        if (f.dead[r.idx] || !w.alive(r.id)) continue;
        const d2 = dist2(r.idx, o.x, o.z);
        if (d2 <= D.radius * D.radius) INSIDE[r.team]++;
        if (d2 <= D.contest * D.contest) CLOSE[r.team]++;
      }
      if (CLOSE[0] && CLOSE[1]) o.contested += 3;
      const open = o.kind === 'well' || ctx.tick >= o.lockUntil;
      // The running proximity counter includes approaches. Only heroes actually
      // standing in the ring can stall a capture and trigger the alert.
      o.contestNow = !!(open && INSIDE[0] && INSIDE[1]);
      if (o.kind === 'well' && o.contestNow && !o.contestCalled) {
        o.contestCalled = true;
        banner(`${o.name} contested`, -1, 'well-contest', o.id);
      }
      for (let team = 0; team < 2; team++) {
        if (INSIDE[team] && !INSIDE[1 - team] && open && o.owner !== team) o.fill[team] += 3;
        else if (!INSIDE[team]) o.fill[team] = Math.max(0, o.fill[team] - 3 * D.drain);
      }
      for (let team = 0; team < 2; team++) if (o.fill[team] >= ticks(D.channel)) { takeObjective(o, team, t); break; }
    }
  }
  function takeObjective(o, team, t) {
    const D = o.kind === 'well' ? OBJ.well : OBJ.beacon;
    o.fill[0] = o.fill[1] = 0;
    o.contestNow = false;
    o.contestCalled = false;
    o.taken[team]++;
    if (o.kind === 'well') {
      o.lit = false;
      o.nextAt = (Math.floor(t / D.every) + 1) * D.every;
      for (const r of heroes) if (r.team === team && !f.dead[r.idx] && dist2(r.idx, o.x, o.z) <= D.share * D.share) applyStatus(ctx, r.id, D.buff, r.id);
      banner(`${o.name} taken`, team, 'well', o.id);
    } else {
      o.owner = team;
      o.lockUntil = ctx.tick + ticks(D.lock);
      if (o.light >= 0 && w.alive(o.light)) w.despawn(o.light);
      o.light = spawnUnit(ctx, D.kind, team, o.x, o.z);
      banner(`${o.name} taken`, team, 'beacon');
    }
    // the heroes inside share the objective's gold and each gets its XP
    const there = near2; there.length = 0;
    for (const r of heroes) if (r.team === team && !f.dead[r.idx] && dist2(r.idx, o.x, o.z) <= D.radius * D.radius) there.push(r);
    if (D.gold) for (const r of there) giveGold(r, D.gold / there.length, 'objectives');
    if (D.xp) for (const r of there) addXp(r, D.xp, 'objectives'); // P4D fix: each hero inside gets the XP in full
    emit('objectiveTaken', { kind: o.kind, id: o.id, index: o.index, team, x: o.x, z: o.z });
  }
  const objectiveInfo = (k) => {
    const o = objectives[k];
    if (!o) return null;
    const D = o.kind === 'well' ? OBJ.well : OBJ.beacon;
    const t = time();
    const featured = o.kind === 'well' && o.index === featuredWell(t, OBJ, E.hardStop)
      && (o.lit || o.nextAt <= t + D.warning);
    return {
      kind: o.kind, id: o.id, name: o.name, x: o.x, z: o.z, lit: o.lit, owner: o.owner,
      featured, warning: featured && !o.lit && t < o.nextAt, contestNow: o.contestNow,
      open: o.kind === 'well' ? o.lit : time() >= D.first && ctx.tick >= o.lockUntil,
      nextIn: o.kind === 'well' && !o.lit ? Math.max(0, o.nextAt - time()) : 0,
      fill: [o.fill[0] / ticks(D.channel), o.fill[1] / ticks(D.channel)], taken: o.taken.slice(), contested: o.contested / TPS,
    };
  };

  // Regent's Ember: own creeps near a hero of the team get +30% damage and HP.
  function stepEmber(mt) {
    if (mt % 15 !== 0) return;
    const hash = ctx.ensureHash();
    for (let p = 0; p < 2; p++) {
      const T = teams[p];
      if (T.emberUntil <= ctx.tick) continue;
      for (let q = 0; q < heroes.length; q++) {
        const r = heroes[q];
        if (r.team !== T.team || f.dead[r.idx]) continue;
        const n = hash.queryCircle(f.x[r.idx], f.z[r.idx], E.boss.emberRange, MASK.CREEP, out);
        for (let k = 0; k < n; k++) if (f.team[out[k]] === T.team && !f.dead[out[k]]) applyStatus(ctx, w.id(out[k]), 'ember-creep', r.id);
      }
    }
  }
  // cycleInfo(t, out?): fills out when given (no allocation), else a new object.
  const CYC = { index: 0, pos: 0, night: false, daylight: 1 };
  function cycleInfo(t, o) {
    const Y = E.cycle, pos = t % Y.length;
    let day;
    if (pos < Y.blend) day = pos / Y.blend;
    else if (pos < Y.nightFrom) day = 1;
    else if (pos < Y.nightFrom + Y.blend) day = 1 - (pos - Y.nightFrom) / Y.blend;
    else day = 0;
    if (!o) o = {};
    o.index = Math.floor(t / Y.length); o.pos = pos; o.night = pos >= Y.nightFrom; o.daylight = day;
    return o;
  }
  function stepDay(force) {
    const c = cycleInfo(time(), CYC);
    setDaylight(ctx, c.daylight);
    if (force || c.night !== lastNight) {
      setNight(ctx, c.night);
      if (lastNight !== null) emit(c.night ? 'nightFall' : 'dayBreak', { cycle: c.index });
      lastNight = c.night;
    }
  }
  // From E.finish.from (6:00) the Crownstones lose 5 armor at once and each minute after (floor 0).
  function stepFinish(t) {
    if (t < E.finish.from) return;
    const k = Math.floor((t - E.finish.from) / 60) + 1;
    if (k === finishStep) return;
    const first = finishStep < 0;
    if (first) banner('The Crowns weaken', -1, 'finishing');
    finishStep = k;
    for (const S of structures) {
      if (S.type === 'crownstone') { setBase(ctx, S.id, 'armor', Math.max(0, C.STRUCTURES.crownstone.kind.stats.armor - E.finish.crownArmorPerMin * k)); recompute(ctx, S.idx); }
      else if (S.type === 'spire' && S.alive) { setBase(ctx, S.id, 'armor', Math.max(0, C.STRUCTURES.spire.kind.stats.armor - E.finish.spireArmorPerMin * k)); recompute(ctx, S.idx); backdoor[S.idx] = 0; }
    }
    if (first) updateProtection();
    if (E.finish.suddenFrom !== undefined && t >= E.finish.suddenFrom && !sudden) { sudden = true; banner('Sudden death', -1, 'finishing'); }
    emit('finishing', { step: k });
  }
  // Hard stop (ECONOMY.hardStop, 10:00 by D3): more buildings standing wins, then more building HP, then
  // more kills. An exact tie on all three is a draw (P3F): winner() is DRAW, endReason 'draw'.
  function hardStop() {
    const score = [0, 1].map((team) => {
      const list = structures.filter((s) => s.team === team && s.tier > 0);
      const up = list.filter((s) => s.alive);
      return [up.length, up.reduce((a, s) => a + f.hp[s.idx] / f.hpMax[s.idx], 0), teams[team].kills];
    });
    let win = DRAW;
    for (let k = 0; k < 3; k++) { if (score[0][k] !== score[1][k]) { win = score[0][k] > score[1][k] ? 0 : 1; break; } }
    finish(win, win === DRAW ? 'draw' : 'time');
  }

  // ---------- the tick ----------
  function step() {
    if (!ready) setup();
    const mt = mtick(), t = time();
    if (winnerTeam >= 0) return;
    stepDay(false);
    // passive gold; P4D: none while dead (ECONOMY.gold.whileDead)
    // P5B fix (R5, M-COMEBACK): the team behind in net worth gets catchUp.perK more passive gold a second for each
    // 1000 it trails past catchUp.from, at most catchUp.max (checked once a second; ECONOMY.gold.catchUp)
    // P6C: the catch-up is a % on gold from play (giveGold), no longer passive gold: perK % for each 1000 past from, at most max %
    const CU = E.gold.catchUp;
    if (CU && mt % TPS === 0) {
      const gap = comebackGap(0);
      catchUpTeam = Math.abs(gap) > CU.from ? (gap > 0 ? 1 : 0) : -1;
      catchUpPct = catchUpTeam < 0 ? 0 : Math.min(CU.max, CU.perK * (Math.abs(gap) - CU.from) / 1000);
    }
    if (t >= E.gold.from && E.gold.perSecond) for (let q = 0; q < heroes.length; q++) if (E.gold.whileDead || !f.dead[heroes[q].idx]) {
      giveGold(heroes[q], E.gold.perSecond * heroes[q].passiveGoldScale / TPS, 'passive');
    }
    topLevel = 1;
    for (let q = 0; q < heroes.length; q++) if (heroes[q].level > topLevel) topLevel = heroes[q].level;
    if (E.xp && E.xp.outRange && mt % TPS === 0) for (let q = 0; q < heroes.length; q++) {
      const r = heroes[q], F = teams[r.team].fountain, dx = f.x[r.idx] - F[0], dz = f.z[r.idx] - F[1];
      if (!f.dead[r.idx] && dx * dx + dz * dz > E.xp.outRange * E.xp.outRange) r.outAt = ctx.tick;
    }
    // P6C fix (R6 critic, comeback): Rally. The team behind in hero kills by more than rally.from takes perKill %
    // less damage from enemy heroes for each kill past it, at most max % (checked once a second).
    const RA = E.rally;
    if (RA && mt % TPS === 0) {
      const gap = teams[0].kills - teams[1].kills;
      rallyTeam = Math.abs(gap) > RA.from ? (gap > 0 ? 1 : 0) : -1;
      rallyPct = rallyTeam < 0 ? 0 : Math.min(RA.max, RA.perKill * (Math.abs(gap) - RA.from));
    }
    if (E.xp && t >= E.xp.from && E.xp.perSecond) {
      // P5B: passive XP also while dead (xp.whileDead). P6C: the catch-up moved to XP from play (addXp).
      for (let q = 0; q < heroes.length; q++) {
        const r = heroes[q];
        if (f.dead[r.idx] && !E.xp.whileDead) continue;
        addXp(r, E.xp.perSecond / TPS, 'passive');
      }
    }
    const W = E.waves;
    if (mt >= ticks(W.first) && (mt - ticks(W.first)) % ticks(W.every) === 0) spawnWave(C.wavePlan((mt - ticks(W.first)) / ticks(W.every)));
    stepCreeps(mt);
    stepCamps(mt, t);
    stepGuardian(mt, t);
    stepBoss(mt, t);
    stepStructures(mt);
    stepFountains(mt);
    stepRespawns();
    stepRecalls();
    stepWaystones();
    stepEmber(mt);
    stepObjectives(mt, t);
    stepFinish(t);
    stepTraits(ctx);
    if (t >= E.hardStop) hardStop();
  }

  // ---------- read-outs ----------
  function heroInfo(id) { return heroInfoInto(id, {}); }
  // heroInfoInto(id, out): fills a caller's object (and its items array and item objects) so a caller
  // that keeps one object per hero allocates nothing after the first call. Empty item slots are null.
  function heroInfoInto(id, o) {
    const r = recOf(id);
    if (!r) return null;
    const i = r.idx;
    o.id = r.id; o.hero = r.heroId; o.team = r.team; o.level = r.level; o.xp = r.xp; o.xpNext = r.level >= E.levelCap ? null : C.XP_TOTAL[r.level];
    o.points = r.level - r.spent; o.gold = r.gold; o.alive = !f.dead[i]; o.respawnIn = respawnLeft(r);
    const items = o.items || (o.items = []);
    items.length = r.items.length;
    for (let k = 0; k < r.items.length; k++) {
      const x = r.items[k];
      if (!x) { items[k] = null; continue; }
      const it = items[k] || (items[k] = { id: '', charges: 0, slot: -1, cd: 0 });
      it.id = x.id; it.charges = x.charges; it.slot = x.slot; it.cd = x.slot >= 0 ? cooldownLeft(ctx, id, x.slot) / TPS : 0;
    }
    o.kills = r.kills; o.deaths = r.deaths; o.assists = r.assists; o.lastHits = r.lastHits; o.denies = r.denies;
    o.dmgHeroes = r.dmgHeroes; o.dmgBuildings = r.dmgBuildings; o.healing = r.healing; o.heat = ctx.hc.heat[i]; o.nearShop = nearShop(r); o.wick = r.wickUntil > ctx.tick;
    o.recall = recallAt[i] >= 0 ? (recallAt[i] - ctx.tick) / TPS : 0; o.recalls = r.recalls;
    o.earned = r.earned; o.goldBy = r.goldBy; o.xpBy = r.xpBy; o.netWorth = heroWorth(r); // P4D; P6C xpBy
    const b = buildOf(r); o.build = b.list; o.buildLine = b.line; o.buildCore = b.core.length; // P5B
    o.waystone = waystoneState(r); o.waystoneLeft = wayAt[i] >= 0 ? (wayAt[i] - ctx.tick) / TPS : 0;
    return o;
  }
  // giveXp and giveGold: test and __hc hooks (CR-code 13). The XP goes through the normal level-up path.
  function giveXpTo(id, amount) {
    const r = recOf(id);
    if (!r) return { ok: false, reason: 'not a hero' };
    addXp(r, amount);
    return { ok: true, level: r.level, xp: r.xp };
  }
  function giveGoldTo(id, amount) {
    const r = recOf(id);
    if (!r) return { ok: false, reason: 'not a hero' };
    r.gold = Math.max(0, r.gold + amount);
    return { ok: true, gold: r.gold };
  }
  function state() {
    const t = time(), c = cycleInfo(t);
    const gold = new Map();
    for (const r of heroes) gold.set(r.id, r.gold);
    return {
      time: t, cycle: c, score: [teams[0].kills, teams[1].kills], gold, winner: winnerTeam, endReason,
      fountains: teams.map((T) => [T.fountain[0], T.fountain[1]]), shops: teams.map((T) => [T.shop[0], T.shop[1]]),
      boss: { alive: alive(boss.id), id: boss.id, x: boss.x, z: boss.z, respawnIn: boss.respawnAt >= 0 ? (boss.respawnAt - ctx.tick) / TPS : null, deaths: boss.deaths },
      guardian: { alive: alive(guardian.id), id: guardian.id, x: guardian.x, z: guardian.z },
      holdFast: teams.map((T) => Math.max(0, (T.holdReadyAt - ctx.tick) / TPS)),
      structures: structures.map((s) => ({ id: s.id, type: s.type, team: s.team, lane: s.lane, x: s.x, z: s.z, alive: s.alive, protected: !!protectedB[s.idx], backdoor: !!backdoor[s.idx] })),
      camps: camps.map((cp) => ({ size: cp.type, x: cp.x, z: cp.z, alive: cp.members.filter(alive).length })),
      banners: banners.slice(),
      heroes: heroes.map((r) => heroInfo(r.id)),
      netWorth: [teamWorth(0), teamWorth(1)], surge: surgeTeam,
      tithe: { gold: titheTotal.slice(), count: titheCount.slice() },
      objectives: objectives.map((o, k) => objectiveInfo(k)),
    };
  }
  function surrender(team) {
    if (time() < E.surrenderFrom) return { ok: false, reason: 'too early' };
    finish(1 - team, 'surrender');
    return { ok: true };
  }
  // Move the match clock (checks and __hc.setTime): time() reads seconds from here on.
  function setTime(seconds) { startTick = ctx.tick - ticks(seconds); stepDay(true); }

  return {
    setup, spawnHero, step, onBuy, onSell, holdFast, winner: () => winnerTeam, state,
    learn, autoLearn, itemCommand, heroInfo, heroInfoInto, giveXp: giveXpTo, giveGold: giveGoldTo, surrender, setTime, time, cycleInfo,
    recall, cancelRecall: cancelRecallOf, recallLeft, DRAW,
    waystone, cancelWaystone: cancelWaystoneOf, waystoneLeft, buildOf: (id) => { const r = recOf(id); return r ? buildOf(r) : null; },
    get lanes() { return lanes; }, laneField: (team, ln) => team * 4 + ln,
    isEmpowered: (id) => w.alive(id) && empowered[w.idx(id)] === 1,
    isProtected: (id) => w.alive(id) && protectedB[w.idx(id)] === 1,
    roleOf: (id) => (w.alive(id) ? role[w.idx(id)] : 0), ROLE,
    structures, camps, heroes, boss, guardian,
    objectives, objectiveInfo, teamWorth, leaderTeam, get surgeTeam() { return surgeTeam; },
  };
}
