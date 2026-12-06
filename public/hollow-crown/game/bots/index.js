// Hero bots (ARCHITECTURE 8, 8.1; BIBLE 4, 14, 16, 17; research/engine.md 11; research/gameplay.md 4.12).
// Package G4.
// createBots(ctx, content, { difficulty, skip, rules, team }) -> { think(tick) -> commands[], bots, team, stats() }
// - skip: hero ids the bots leave alone (the player). team: drive one team only (default both).
// - rules: the createRules object (also read from ctx.rules). Bots buy, learn and use Hold Fast through
//   it; without rules they only move and fight.
// - think returns engine/sim command objects; GI queues them with queueCommand. The array is reused.
// Two layers: a team coordinator every second (lanes, fronts, defend, push, gank, the boss) and a
// hero brain per bot every few ticks (brain.js). Difficulty knobs are in knobs.js.
import { MASK, rankAt } from '../../engine/sim/index.js';
import { createInfluence } from '../../engine/ai/index.js';
import { losXZ } from '../../engine/nav/index.js';
import { knobsFor } from './knobs.js';
import { createLaneMap } from './map.js';
import { createHeroBot } from './brain.js';
import { spendPoints, shopStep, missingParts } from './shop.js';

export { DIFFICULTIES, KNOBS } from './knobs.js';
export { SKILLS } from './shop.js';
export { KITS } from './kits.js';

const XP = (typeof process !== 'undefined' && process.env && process.env.G4X) ? JSON.parse(process.env.G4X) : {}; // TEMP experiments
const TEAM_EVERY = 30; // ticks: team layer at 1 Hz
const TPS = 30;
const FRONT_SKIP = XP.skip !== undefined ? XP.skip : 1; // the front skips this many lead creeps
const BOSS_TTK = 45; // seconds: go for the boss only when the estimated kill is faster (enrage at 60)
const BOSS_DPS = 120; // damage a second the boss does to a team in its crater (bite 60, spit about 60)
const BOSS_SPELLS = 0.9; // attack damage times this: measured kills ran 30% slower than raw attack damage

// Lane roles in pick order: hero ids by fit.
const FIT = {
  mid: ['wren', 'mirrow', 'sela', 'oriel', 'gorrum', 'brannoc'],
  jungle: ['mirrow', 'gorrum', 'brannoc', 'sela', 'wren', 'oriel'],
  carry: ['sela', 'wren', 'mirrow', 'gorrum', 'brannoc', 'oriel'],
  support: ['oriel', 'brannoc', 'wren', 'gorrum', 'sela', 'mirrow'],
  solo: ['gorrum', 'brannoc', 'mirrow', 'sela', 'wren', 'oriel'],
};

export function createBots(ctx, content, opts = {}) {
  const C = content;
  const rules = opts.rules || ctx.rules || null;
  const knobs = knobsFor(opts.difficulty);
  const skip = new Set(opts.skip || []);
  const onlyTeam = opts.team === 0 || opts.team === 1 ? opts.team : -1;
  const w = ctx.world, f = w.f;
  const rng = ctx.rng.stream('ai' + (onlyTeam < 0 ? '' : onlyTeam));
  const lanePts = rules && rules.lanes && rules.lanes.length ? rules.lanes : (ctx.level && ctx.level.lanes) || [];
  const lanes = lanePts.length ? createLaneMap(lanePts) : null;
  const influence = createInfluence(32, 32, ctx.map.w, ctx.map.h);
  const out = [];
  const bots = [];
  const known = new Set();
  const infoCache = new Map();
  let infoTick = -1, lastTeam = -1;
  const TS = [0, 1].map((t) => ({ team: t, goal: 'farm', pushLane: -1, bossAbort: -1, bossFrom: 0, bossHit: -1, bossDmg: 0, bossGo: false, defendId: -1, defendUntil: 0, stage: null, front: [], next: [], ownTowers: [], holdAt: -1 }));
  const stats = { thinkTicks: 0, commands: 0, bossQuit: 0, bossTries: [], goals: { farm: 0, push: 0, defend: 0, boss: 0, gank: 0 } };

  // ---------- env for the hero brains ----------
  const env = {
    ctx, rules, C, knobs, rng, influence,
    info(id) {
      if (!rules) return null;
      if (infoTick !== ctx.tick) { infoCache.clear(); infoTick = ctx.tick; }
      let i = infoCache.get(id);
      if (!i) { i = rules.heroInfo(id); infoCache.set(id, i); }
      return i;
    },
    // Learn skills and shop (shopping works at the fountain or while dead).
    spend(bot, info) {
      if (!rules || !info) return;
      if (info.points > 0 && spendPoints(rules, bot.id, bot.heroId, info, (id, s) => rankAt(ctx, id, s)) > 0) infoCache.delete(bot.id);
      if (info.nearShop && shopStep(rules, C, bot.heroId, bot.id, info, bot.shop)) infoCache.delete(bot.id);
    },
    wantShop(bot, info) {
      if (!info) return false;
      const build = C.BUILDS[bot.heroId] || [];
      if (bot.shop.step >= build.length) return false;
      const want = build[bot.shop.step];
      const bag = info.items.map((x) => (x ? x.id : null));
      let rest = C.ITEMS[want].cost;
      for (const p of C.ITEMS[want].from) if (!missingParts(C.ITEMS, want, bag).includes(p)) rest -= C.ITEMS[p].cost;
      return info.gold >= rest + 150;
    },
    home: (team) => homeOf(team),
    night: () => (rules && rules.cycleInfo ? rules.cycleInfo(rules.time()).night : false),
    stand, campOf, boss: () => (rules ? rules.boss && { alive: w.alive(rules.boss.id) && !f.dead[w.idx(rules.boss.id)], id: rules.boss.id, x: rules.boss.x, z: rules.boss.z, r: rules.boss.r } : null),
    ownTowers: (team) => TS[team].ownTowers,
  };
  const homes = [[8, 120], [120, 8]];
  function homeOf(team) {
    if (rules && rules.structures) {
      const s = rules.structures.find((o) => o.type === 'fountain' && o.team === team);
      if (s) { homes[team][0] = s.x; homes[team][1] = s.z; }
    }
    return homes[team];
  }
  if (rules) { homeOf(0); homeOf(1); }

  // Our heroes' damage to the boss, for the boss clock and the kill projection.
  if (ctx.events && ctx.events.on) {
    ctx.events.on('damaged', (e) => {
      if (!rules || !rules.boss || e.target !== rules.boss.id) return;
      const b = botById.get(e.source);
      if (!b) return;
      const T = TS[b.team];
      if (T.goal !== 'boss') return;
      if (T.bossHit < 0) T.bossHit = ctx.tick;
      T.bossDmg += e.amount;
    });
  }
  const botById = new Map();

  // ---------- heroes ----------
  function refreshHeroes() {
    const list = rules && rules.heroes ? rules.heroes : scanHeroes();
    let added = false;
    for (const rec of list) {
      if (known.has(rec.id)) continue;
      known.add(rec.id);
      if (skip.has(rec.id) || (onlyTeam >= 0 && rec.team !== onlyTeam)) continue;
      const b = createHeroBot(env, rec, bots.length);
      bots.push(b); botById.set(rec.id, b);
      added = true;
    }
    if (added) assignLanes();
  }
  function scanHeroes() {
    const list = [];
    w.each(MASK.HERO, (i) => { const k = ctx.kindList[f.kind[i]]; if (k) list.push({ id: w.id(i), heroId: k.name, team: f.team[i] }); });
    return list;
  }
  // Mid, jungle (5 a side), a duo lane (carry and support) and a solo lane.
  function assignLanes() {
    if (!lanes) return;
    for (const team of [0, 1]) {
      const mine = bots.filter((b) => b.team === team);
      const teamSize = rules && rules.heroes ? rules.heroes.filter((r) => r.team === team).length : mine.length;
      const duo = lanes.count >= 3 ? (team === 0 ? 2 : 0) : 0, solo = lanes.count >= 3 ? (team === 0 ? 0 : 2) : 0, mid = lanes.count >= 2 ? 1 : 0;
      const slots = teamSize >= 5 ? [['mid', mid], ['jungle', -1], ['carry', duo], ['support', duo], ['solo', solo]]
        : teamSize === 4 ? [['mid', mid], ['carry', duo], ['support', duo], ['solo', solo]]
          : [['mid', mid], ['solo', solo], ['carry', duo]];
      const free = mine.slice();
      for (const [role, lane] of slots) {
        if (!free.length) break;
        free.sort((a, b) => FIT[role].indexOf(a.heroId) - FIT[role].indexOf(b.heroId));
        const b = free.shift();
        b.role = role === 'jungle' ? 'jungle' : 'lane';
        b.lane = lane < 0 ? (team === 0 ? 2 : 0) : lane;
      }
      for (const b of free) { b.role = 'lane'; b.lane = mid; }
    }
  }

  // ---------- lane state (team layer) ----------
  // front[lane]: furthest own creep progress (or -1); next[lane]: the next enemy structure on the lane.
  // The front is the second furthest creep: one straggler stuck deep in a lane (the sim leaves some
  // against walls for a minute) would otherwise pull the whole team's stand spot toward it.
  const prog = [[], [], [], [], [], [], [], []]; // team * 4 + lane: creep progress values
  function laneState() {
    for (const T of TS) { T.front = new Array(lanes.count).fill(-1); T.ownTowers = []; }
    for (const a of prog) a.length = 0;
    w.each(MASK.CREEP, (i) => {
      if (f.dead[i]) return;
      const t = f.team[i];
      if (t > 1) return;
      const k = lanes.nearestLane(f.x[i], f.z[i]);
      if (lanes.last[1] > 10 || k > 3) return;
      prog[t * 4 + k].push(lanes.progress(k, t, lanes.project(k, f.x[i], f.z[i])[0]));
    });
    for (const T of TS) {
      for (let k = 0; k < lanes.count && k < 4; k++) {
        const a = prog[T.team * 4 + k];
        if (a.length <= FRONT_SKIP) continue; // a lone creep is no front
        a.sort((x, y) => y - x);
        T.front[k] = a[Math.min(a.length - 1, FRONT_SKIP)];
      }
    }
    for (const T of TS) T.next = new Array(lanes.count).fill(null);
    if (!rules || !rules.structures) return;
    for (const s of rules.structures) {
      if (!s.alive || s.type === 'fountain' || s.type === 'shop') continue;
      const i = w.idx(s.id);
      if (f.damage[i] > 0) TS[s.team].ownTowers.push(i);
      const enemy = TS[1 - s.team];
      // lane structures by lane; base structures (spires, crownstone) close every lane once its gate is down
      for (let k = 0; k < lanes.count; k++) {
        if (s.lane >= 0 && s.lane !== k) continue;
        const pj = lanes.project(k, s.x, s.z), off = pj[1];
        const pr = lanes.progress(k, enemy.team, pj[0]);
        const prot = rules.isProtected(s.id);
        const cur = enemy.next[k];
        // the first structure on the way that can be hurt, else the first standing one
        const better = !cur || (prot === cur.prot ? pr < cur.p - 0.5 || (pr < cur.p + 0.5 && off < cur.off) : !prot);
        if (better) enemy.next[k] = { id: s.id, idx: i, p: pr, off, prot, x: s.x, z: s.z, tower: f.damage[i] > 0, type: s.type };
      }
    }
  }

  // Where a bot of team stands on a lane: behind the creep front, outside enemy tower reach unless our
  // creeps tank it. push: report the structure to hit when our creeps are on it.
  const SPOT = { x: 0, z: 0, attack: -1 };
  function stand(team, k, range, push) {
    SPOT.attack = -1;
    if (!lanes) { const h = homeOf(team); SPOT.x = h[0]; SPOT.z = h[1]; return SPOT; }
    const T = TS[team], E = TS[1 - team], L = lanes.lanes[k].length;
    const own = T.front[k], enemyF = E.front[k] >= 0 ? L - E.front[k] : -1;
    let clash;
    if (own >= 0 && enemyF >= 0) clash = Math.min(own, enemyF);
    else if (own >= 0) clash = own;
    else if (enemyF >= 0) clash = enemyF - 4;
    else clash = Math.min(L * 0.4, outerTower(team, k) + 6);
    // farming: just behind the clash for last hits; pushing: with our front wave, clearing what meets it
    let p = push ? (XP.ownFront ? Math.max(clash, own) : clash) + 2 : clash - (range > 2 ? range * 0.75 : 1);
    const nx = T.next[k];
    // Backdoor rule (BIBLE 7): without our creeps near it a building takes 30% damage and heals 30 HP
    // a second, so heroes alone cannot take it. Siege only with our wave at it, as Dota bots push with
    // the creep wave (research/G4-unblock.md 2). The Crownstone stops healing once the spires fall.
    const guarded = nx && C.STRUCTURES[nx.type] && C.STRUCTURES[nx.type].backdoor;
    const wave = nx ? waveAt(nx, team) : 0;
    if (nx && nx.tower) {
      const safe = nx.p - (f.range[nx.idx] + 2.5);
      const creepsOn = guarded ? wave >= 2 : own >= nx.p - 8;
      if (p > safe && !creepsOn) p = safe;
      if (push && creepsOn && !nx.prot) SPOT.attack = nx.id;
    } else if (nx && push && !nx.prot && (guarded ? wave >= 1 || nx.type === 'crownstone' : own >= nx.p - 9)) SPOT.attack = nx.id;
    else if (nx && push && !nx.tower && p > nx.p - 10) p = nx.p - 10;
    const pt = lanes.pointAt(k, lanes.fromProgress(k, team, Math.max(4, p)));
    SPOT.x = pt[0]; SPOT.z = pt[1];
    clearOfBuildings(SPOT);
    return SPOT;
  }
  // Lane points run through the buildings. A hero sent to a spot inside a building's body walks into
  // it and is pushed back every tick, so move the spot just outside the body.
  function clearOfBuildings(P) {
    if (!rules || !rules.structures) return;
    for (const s of rules.structures) {
      if (!s.alive) continue;
      const R = f.radius[w.idx(s.id)] + 1.2, dx = P.x - s.x, dz = P.z - s.z, d = Math.hypot(dx, dz);
      if (d >= R) continue;
      const k = d > 1e-3 ? R / d : 0;
      P.x = k ? s.x + dx * k : s.x + R; P.z = k ? s.z + dz * k : s.z;
    }
  }
  // Our live creeps within the backdoor range of building s (cached per team layer pass).
  const waveQ = new Int32Array(64);
  function waveAt(s, team) {
    const key = s.id * 2 + team;
    if (waveCache.has(key)) return waveCache.get(key);
    const r = (C.ECONOMY && C.ECONOMY.structures ? C.ECONOMY.structures.backdoorRange : 10) - 0.5;
    const n = ctx.ensureHash().queryCircle(s.x, s.z, r, MASK.CREEP, waveQ);
    let c = 0;
    for (let q = 0; q < n; q++) if (f.team[waveQ[q]] === team && !f.dead[waveQ[q]]) c++;
    waveCache.set(key, c);
    return c;
  }
  const waveCache = new Map();
  function outerTower(team, k) {
    let best = 8;
    if (!rules || !rules.structures) return best;
    for (const s of rules.structures) {
      if (!s.alive || s.team !== team || s.lane !== k) continue;
      const pr = lanes.progress(k, team, lanes.project(k, s.x, s.z)[0]);
      if (pr > best) best = pr;
    }
    return best;
  }

  // Staging spot for the boss: open ground 7 tiles out from the lair, in sight of it, nearest our base.
  function bossStage(B, h) {
    const g = ctx.nav;
    let best = null, bd = Infinity;
    for (let a = 0; a < 32; a++) {
      const x = B.x + Math.cos(a * Math.PI / 16) * 7, z = B.z + Math.sin(a * Math.PI / 16) * 7;
      if (g && (!g.walkable(Math.floor(x / g.navCell), Math.floor(z / g.navCell), 1) || !losXZ(g, B.x, B.z, x, z, 0.5))) continue;
      const d = Math.hypot(h[0] - x, h[1] - z);
      if (d < bd) { bd = d; best = [x, z]; }
    }
    return best || [B.x, B.z];
  }

  // Seconds the heroes in list need to kill the boss: attack damage after its armor, plus a share
  // for abilities, against its health now. Heroes measured 95 to 110 damage a second at levels 6 and 7
  // in bot runs (4 to 5 heroes on the boss); BOSS_SPELLS is set so the estimate matches that.
  function bossTimeToKill(list, bi) {
    let dps = 0;
    for (const b of list) { const i = w.idx(b.id); dps += f.damage[i] / (f.atkInterval[i] || 1) * f.armorMul[bi] * BOSS_SPELLS; }
    return dps > 0 ? f.hp[bi] / dps : Infinity;
  }

  // ---------- camps and the boss ----------
  function campOf(k) { return rules && rules.camps && rules.camps[k] ? rules.camps[k] : null; }
  function campAlive(c) { return c.members.some((id) => w.alive(id) && !f.dead[w.idx(id)]); }
  function pickCamp(bot, team) {
    if (!rules || !rules.camps) return -1;
    const i = w.idx(bot.id), lvl = f.level[i];
    const home = homeOf(team), away = homeOf(1 - team);
    let best = -1, bd = Infinity;
    rules.camps.forEach((c, k) => {
      if (!c.spawned || !campAlive(c)) return;
      const mine = Math.hypot(c.x - home[0], c.z - home[1]) < Math.hypot(c.x - away[0], c.z - away[1]);
      if (!mine && lvl < 7) return;
      if (c.type === 'medium' && lvl < 2) return;
      if (c.type === 'large' && lvl < 4) return;
      const d = Math.hypot(c.x - f.x[i], c.z - f.z[i]);
      if (d < bd) { bd = d; best = k; }
    });
    return best;
  }

  // ---------- team layer ----------
  function teamThink(team) {
    const T = TS[team];
    const mine = bots.filter((b) => b.team === team);
    if (!mine.length) return;
    const t = rules ? rules.time() : ctx.tick / TPS;
    const alive = mine.filter((b) => !f.dead[w.idx(b.id)]);
    const enemyRecs = rules && rules.heroes ? rules.heroes.filter((r) => r.team !== team) : [];
    const enemyDead = enemyRecs.filter((r) => f.dead[w.idx(r.id)]).length;
    const avgLvl = mine.reduce((a, b) => a + f.level[w.idx(b.id)], 0) / mine.length;
    for (const b of mine) { b.task = null; b.gank = -1; }

    // defend: an own structure with enemies at it
    let defend = null, threatBest = 0;
    if (rules && rules.structures) {
      const hash = ctx.ensureHash(), q = new Int32Array(128);
      for (const s of rules.structures) {
        if (!s.alive || s.team !== team || s.type === 'fountain' || s.type === 'shop') continue;
        const n = hash.queryCircle(s.x, s.z, 10, MASK.UNIT, q);
        let heroes = 0, creeps = 0;
        for (let k = 0; k < n; k++) {
          const j = q[k];
          if (f.team[j] !== 1 - team || f.dead[j]) continue;
          if (f.mask[j] & MASK.HERO) heroes++; else if (f.mask[j] & MASK.CREEP) creeps++;
        }
        const i = w.idx(s.id);
        const base = s.lane < 0 ? 2 : 1;
        const threat = (heroes * 2 + creeps * 0.5) * base * (rules.isProtected(s.id) ? 0.3 : 1);
        // keep a defence going for a while once called, so the team does not flip every second
        const held = T.defendId === s.id && ctx.tick < T.defendUntil && threat >= 1.5;
        if (heroes > 0 && (threat >= 3 || held) && threat + (held ? 2 : 0) > threatBest) { threatBest = threat + (held ? 2 : 0); defend = { s, heroes, x: s.x, z: s.z, i }; }
        // Hold Fast: a hurt building under heroes
        if (knobs.holdFast && heroes >= 2 && f.hp[i] < f.hpMax[i] * 0.35 && !rules.isProtected(s.id) && rules.holdFast) {
          if (rules.holdFast(team).ok) T.holdAt = ctx.tick;
        }
      }
    }

    if (defend && defend.s.id !== T.defendId) { T.defendId = defend.s.id; T.defendUntil = ctx.tick + 8 * TPS; }
    if (!defend) T.defendId = -1;

    // the boss: a grouped team that can kill it before it enrages (BIBLE 6: enrage after 60 s).
    // Desire from a time-to-kill estimate, as Dota bots weigh Roshan by team power (Valve Developer
    // Community, "Dota Bot Scripting"; research/G4-unblock.md 3).
    // a building we are about to take: finish it before anything else (it heals 30 HP a second)
    let finishLane = -1;
    if (lanes) {
      for (let k = 0; k < lanes.count; k++) {
        const nx = T.next[k];
        if (!nx || nx.prot) continue;
        const i = nx.idx;
        if (f.hp[i] > f.hpMax[i] * 0.55) continue;
        let near = 0;
        for (const b of alive) if (Math.hypot(f.x[w.idx(b.id)] - nx.x, f.z[w.idx(b.id)] - nx.z) < 15) near++;
        if (near >= 2) { finishLane = k; break; }
      }
    }
    let boss = null;
    const B = env.boss();
    if (knobs.boss && B && B.alive && t >= 420 && !defend && finishLane < 0 && ctx.tick > T.bossAbort) {
      const bi = w.idx(B.id);
      const hpAvg = alive.reduce((a, b) => a + f.hp[w.idx(b.id)] / f.hpMax[w.idx(b.id)], 0) / Math.max(1, alive.length);
      const ttk = bossTimeToKill(alive, bi);
      // Safe to start: the other team cannot contest it. Two of them dead, one dead with four of us
      // up, or three of them seen far from the lair. Both teams run this code, and without it they
      // met at the lair at the same moment and fought there instead.
      let seenFar = 0, seenNear = 0;
      for (const r of enemyRecs) {
        const j = w.idx(r.id);
        if (f.dead[j] || !canSeeTeam(team, r.id)) continue;
        const d = Math.hypot(f.x[j] - B.x, f.z[j] - B.z);
        if (d > 35) seenFar++; else if (d < 16) seenNear++;
      }
      const safe = seenNear === 0 && (enemyDead >= 2 || (enemyDead >= 1 && alive.length >= 4) || seenFar + enemyDead >= 3);
      const hpMin = alive.reduce((a, b) => Math.min(a, f.hp[w.idx(b.id)] / f.hpMax[w.idx(b.id)]), 1);
      // and live through it: the health we have above 40% must outlast the boss's damage until the kill
      const spare = alive.reduce((a, b) => a + f.hp[w.idx(b.id)] - f.hpMax[w.idx(b.id)] * 0.4, 0);
      const ready = alive.length >= Math.min(4, mine.length) && hpAvg > 0.7 && hpMin > 0.5 && ttk < BOSS_TTK && (!XP.surv || spare > ttk * BOSS_DPS) && (safe || XP.unsafe);
      if (ready || T.goal === 'boss') {
        const stage = T.stage || (T.stage = bossStage(B, homeOf(team)));
        const gathered = alive.filter((b) => Math.hypot(f.x[w.idx(b.id)] - stage[0], f.z[w.idx(b.id)] - stage[1]) < 9 || Math.hypot(f.x[w.idx(b.id)] - B.x, f.z[w.idx(b.id)] - B.z) < 8).length;
        if (T.goal !== 'boss') { T.bossFrom = ctx.tick; T.bossGo = false; T.bossHit = -1; T.bossDmg = 0; }
        // the fight clock starts at our first hit (onDamaged): walking and gathering do not count
        const fightS = T.bossHit < 0 ? 0 : (ctx.tick - T.bossHit) / TPS;
        // after 10 s of hitting, project the kill from the damage we actually did
        let hopeless = false;
        if (fightS >= 10) {
          const rate = T.bossDmg / fightS;
          hopeless = rate <= 0 || fightS + f.hp[bi] / rate > 58;
        }
        const slow = T.bossHit < 0 && ctx.tick - T.bossFrom > 40 * TPS; // never got going
        const contested = T.bossHit < 0 && seenNear >= 2; // they came: fight them, not the boss
        if (T.goal === 'boss' && (alive.length < 3 || (hpAvg < 0.35 && f.hp[bi] > f.hpMax[bi] * 0.35) || hopeless || slow || contested || fightS > 70)) {
          T.bossAbort = ctx.tick + (hopeless || fightS > 70 ? 150 : contested ? 20 : 45) * TPS; T.goal = 'farm';
          stats.bossQuit++;
          const why = alive.length < 3 ? 'few' : hpAvg < 0.35 ? 'hurt' : hopeless ? 'slow kill' : contested ? 'contested' : slow ? 'no start' : 'long';
          if (stats.bossTries.length < 40) stats.bossTries.push({ team, from: T.bossFrom / TPS, hit: T.bossHit < 0 ? -1 : T.bossHit / TPS, hpLeft: f.hp[bi] / f.hpMax[bi], why });
        } else boss = { kind: 'boss', stage, go: gathered >= Math.min(4, alive.length) || (T.goal === 'boss' && T.bossGo) };
        if (boss) T.bossGo = boss.go;
      }
    }

    // push: late game, or two enemy heroes down, or the Ember
    let push = -1;
    if (lanes && !boss) {
      const late = knobs.group && !XP.noLate && t >= (XP.pushT || 360);
      // an edge: two more of us standing, or two of them dead
      const edge = (enemyDead >= 2 && alive.length >= 3) || alive.length - (enemyRecs.length - enemyDead) >= (XP.edge1 ? 1 : 2);
      if (late || edge || (knobs.group && t >= 300 && avgLvl >= 8)) {
        let best = -1, bp = -Infinity;
        for (let k = 0; k < lanes.count; k++) {
          const nx = T.next[k];
          if (!nx) continue;
          // at the spires before 12:00 only with an edge: five at home with the fountain win
          if (!edge && t < 720 && nx.type === 'spire') continue;
          // base buildings sit off some lanes: push the lane whose waves walk past it
          const score = T.front[k] + nx.p * (XP.deep !== undefined ? XP.deep : -0.5) + (nx.tower ? 0 : 20) + (k === T.pushLane ? 30 : 0) - Math.max(0, nx.off - 4) * 4;
          if (score > bp) { bp = score; best = k; }
        }
        push = best;
      }
    }
    if (finishLane >= 0 && !boss) push = finishLane;
    T.pushLane = push;
    T.goal = defend ? 'defend' : boss ? 'boss' : push >= 0 ? 'push' : 'farm';
    stats.goals[T.goal]++;

    // assign tasks
    const dist = (b, x, z) => Math.hypot(f.x[w.idx(b.id)] - x, f.z[w.idx(b.id)] - z);
    if (defend) {
      const n = knobs.group ? Math.min(alive.length, defend.heroes + (XP.defN ? 0 : 1) + (defend.s.lane < 0 && !XP.defN ? 2 : 0)) : 1;
      const byDist = alive.slice().sort((a, b) => dist(a, defend.x, defend.z) - dist(b, defend.x, defend.z));
      const lane = defend.s.lane;
      for (let k = 0; k < byDist.length; k++) {
        const b = byDist[k];
        if (k < n || (lane >= 0 && b.lane === lane && b.role === 'lane')) b.task = { kind: 'defend', x: defend.x, z: defend.z };
      }
    }
    for (const b of alive) {
      if (b.task) continue;
      if (boss) { b.task = boss; continue; }
      if (push >= 0 && (b.role === 'lane' || t >= 420)) { b.task = { kind: 'push', lane: push }; continue; }
      if (b.role === 'jungle' && t < 600) {
        const k = pickCamp(b, team);
        if (k >= 0) { b.task = { kind: 'jungle', camp: k }; continue; }
      }
      // side lanes push their own wave in the mid game
      const pushOwn = t >= 120 && b.role === 'lane';
      b.task = { kind: pushOwn ? 'push' : 'farm', lane: b.role === 'jungle' ? (team === 0 ? 2 : 0) : b.lane };
    }

    // gank: an exposed enemy hero the team sees in another lane
    if (knobs.gank && !boss && !defend) {
      for (const r of enemyRecs) {
        const j = w.idx(r.id);
        if (f.dead[j] || !canSeeTeam(team, r.id) || f.hp[j] > f.hpMax[j] * 0.55) continue;
        const k = lanes ? lanes.nearestLane(f.x[j], f.z[j]) : -1;
        if (k < 0 || lanes.progress(k, team, lanes.project(k, f.x[j], f.z[j])[0]) > lanes.lanes[k].length * 0.55) continue;
        const hunters = alive.filter((b) => (b.role === 'jungle' || b.lane === 1 || b.lane === k) && dist(b, f.x[j], f.z[j]) < 30);
        for (const b of hunters.slice(0, 2)) { b.task = { kind: 'defend', x: f.x[j], z: f.z[j] }; b.gank = r.id; }
        if (hunters.length) { stats.goals.gank++; break; }
      }
    }
  }
  function canSeeTeam(team, id) {
    const V = ctx.vision, i = w.idx(id);
    const cx = Math.max(0, Math.min(V.w - 1, Math.floor(f.x[i]))), cz = Math.max(0, Math.min(V.h - 1, Math.floor(f.z[i])));
    return V.seen[team][cz * V.w + cx] === 1;
  }

  // ---------- the tick ----------
  function think(tick) {
    out.length = 0;
    waveCache.clear();
    refreshHeroes();
    if (!bots.length) return out;
    stats.thinkTicks++;
    influence.update(ctx);
    // passive gold bonus by difficulty (from 0:15, like the base income)
    if (rules && knobs.goldPct && rules.time() >= C.ECONOMY.gold.from) {
      const add = C.ECONOMY.gold.perSecond * knobs.goldPct / 100 / TPS;
      for (const b of bots) if (b.rec.gold !== undefined) b.rec.gold = Math.max(0, b.rec.gold + add);
    }
    if (lanes && (lastTeam < 0 || tick - lastTeam >= TEAM_EVERY)) {
      lastTeam = tick;
      laneState();
      for (const team of [0, 1]) teamThink(team);
    }
    for (const b of bots) b.think(tick, out);
    stats.commands += out.length;
    return out;
  }

  return { think, bots, knobs, stats: () => stats, teams: TS, lanes };
}
