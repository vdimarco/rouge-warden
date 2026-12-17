// Hero brain: utility layer for "what to do", small action code for "how" (research/engine.md 11.2,
// research/gameplay.md 4.12). Package G4.
// Options (engine/ai createBrain, +15% hysteresis): retreat, home, fight, objective. The objective is
// what the team layer gave the bot: farm a lane, push, defend, jungle, or the boss.
// Rules kept from the research: last hits predict the creep's health when the hit lands; skill shots
// lead the target with an error by difficulty; no tower dive unless the target dies in 2 tower hits;
// no chase into fog for more than 3 s; a new enemy hero is acted on only after the reaction delay.
// P4C (R4): the team's focus target comes first in a fight (knobs.focus); with knobs.initiate the others
// hold back for up to INIT_WAIT until an initiator has hit it; ranged bots kite melee heroes between
// attacks (knobs.kite); bots step out of an enemy hero's spell from its windup (threat.js, knobs.dodge);
// Watcher Seeds go on the team's authored spots (wards.js); last hits reach knobs.lhReach past the range.
import { MASK, FLAG, ORDER, canCast, canSee, statusCount, rankAt } from '../../engine/sim/index.js';
import { createBrain, scoreOptions, curve } from '../../engine/ai/index.js';
import { losXZ } from '../../engine/nav/index.js';
import { KITS } from './kits.js';
import { REACT } from './threat.js';
const XP = (typeof process !== 'undefined' && process.env && process.env.G4X) ? JSON.parse(process.env.G4X) : {}; // TEMP experiments

const N = 48; // units a bot looks at
const SEE = 14; // tiles
const FOG_CHASE = 90; // ticks: give up a target unseen this long
const CAST_ORDER = ORDER.cast, MOVE_ORDER = ORDER.move;
const RETREAT_HOLD = 45; // ticks
const RECALL_FROM = 22; // tiles from the fountain: farther than this a bot going home recalls (P3F)
const DODGE = [0, 0];
const INIT_WAIT = 45; // ticks: without an initiator's hit on the focus by then, everyone goes in
const KITE_STEP = 2.2; // tiles a kiting bot steps back
const WARD_WALK = 16; // tiles: a bot with a seed walks this far to a free ward spot when nothing else is on
// P5D signals (signals.js): the weight of a danger ping as a retreat reason, of a gather ping as the objective,
// how near a gather ping counts as there, and the step a bot takes away from a danger ping.
const SIGNAL_DANGER = 0.8, SIGNAL_GATHER = 0.8, GATHER_NEAR = 4, FLEE_STEP = 7;
const DANGER_CLEAR = 16; // signals.js DANGER_CLEAR

const lin = curve('linear');
// Length of (dx, dz). Math.hypot is slower and returns boxed numbers in hot loops (CR-code R1 10).
const len = (dx, dz) => Math.sqrt(dx * dx + dz * dz);
const PROFILE = {
  hysteresis: 0.15,
  options: [
    { name: 'retreat', considerations: [{ input: (c, s, b) => b.danger, curve: lin }] },
    { name: 'home', considerations: [{ input: (c, s, b) => b.needHome, curve: lin }] },
    { name: 'fight', considerations: [
      { input: (c, s, b) => b.fightValue, curve: curve('logistic', { k: 10, x0: 0.45 }) },
      { input: (c, s, b) => (b.target >= 0 ? 1 : 0), curve: curve('step', { at: 0.5 }) },
    ] },
    { name: 'objective', considerations: [{ input: (c, s, b) => b.objective, curve: lin }] },
  ],
};

// One bot hero. env: { ctx, rules, C, knobs, lanes, team: team state, rng, hooks }.
export function createHeroBot(env, rec, slotIndex) {
  const { ctx, knobs } = env;
  const w = ctx.world, f = w.f;
  const id = rec.id, heroId = rec.heroId, team = rec.team;
  const kit = KITS[heroId] || (() => null);
  const INITIATOR = env.initiators.includes(heroId);
  const brain = createBrain(PROFILE);
  const near = new Int32Array(N * 4);
  // Units in sight by group (enemy heroes, allied heroes, enemy and allied creeps, enemy towers,
  // neutrals): fixed typed lists with a count, so a think allocates nothing (CR-code R1 10).
  const list = () => ({ a: new Int32Array(N * 4), n: 0 });
  const eh = list(), ah = list(), ec = list(), ac = list(), es = list(), nm = list();
  // Enemy heroes in sight and the first tick of this sighting (reaction delay): parallel lists, reused.
  const seenJ = new Int32Array(N * 4), seenT = new Int32Array(N * 4), prevJ = new Int32Array(N * 4), prevT = new Int32Array(N * 4);
  let seenN = 0;
  const bb = { danger: 0, needHome: 0, fightValue: 0, target: -1, objective: 0.4 };
  const bot = {
    id, heroId, team, rec, slot: slotIndex, role: 'lane', lane: 0, task: null, gank: -1,
    nextThink: slotIndex % knobs.think, unstick: 0, stall: 0, clearId: -1, clearUntil: 0, pushFree: false, watchT: 0, watchX: 0, watchZ: 0, watchX2: 0, watchZ2: 0, wants2: false, escapes: 0, action: 'objective', mode: 'farm', target: -1, targetSince: 0, targetSeen: 0,
    lhId: -1, lhOk: false, retreatTick: -999, threatSeen: 0, dodgeKey: -1, dodgeOk: false, focusId: -1, focusOk: false, kiteAt: -1, kiteOk: false, kites: 0, campK: -1, campUntil: 0, camps: 0, seed: -1, recalls: 0, shop: { step: 0 }, last: { type: '', target: -1, x: 0, z: 0, tick: -999 }, hpPrev: 1, hurtTick: -999, signal: null, flee: null,
    stats: { thinks: 0, casts: 0 }, think,
  };

  // ---------- the view the kit rules read ----------
  const v = {
    f, i: 0, x: 0, z: 0, t: -1, mode: 'farm', hp: 1, manaPct: 1, allies: 0, near: -1, harass: -1, hurtRecently: false,
    homeX: 0, homeZ: 0, night: false, HERO: MASK.HERO,
    dist: (j) => len(f.x[j] - v.x, f.z[j] - v.z),
    ready: (s) => canCast(ctx, id, s) === true,
    castAt: (s, x, z) => ({ unit: id, type: 'cast', slot: s, x, z }),
    castOn: (s, j) => ({ unit: id, type: 'cast', slot: s, target: w.id(j) }),
    castNone: (s) => ({ unit: id, type: 'cast', slot: s, x: v.x, z: v.z }),
    attack: (j) => ({ unit: id, type: 'attack', target: w.id(j) }),
    toggled: (st) => statusCount(ctx, id, st) > 0,
    marked: (j, st) => statusCount(ctx, w.id(j), st) > 0,
    heroesNear: (x, z, r) => countIn(eh, x, z, r),
    creepsNear: (x, z, r) => countIn(ec, x, z, r) + countIn(nm, x, z, r),
    alliesNear: (x, z, r) => countIn(ah, x, z, r) + (len(v.x - x, v.z - z) <= r ? 1 : 0),
    enemyHeroClose: (r) => countIn(eh, v.x, v.z, r),
    blinkRange: () => [6, 7, 8][Math.max(0, rankAt(ctx, id, 2) - 1)] + (v.night ? 2 : 0),
    lead, cluster, hurtAlly, toward,
  };
  const P = [0, 0];
  // Slots whose ability leaps. The sim lands a leap on its point, and when that point is in a wall it
  // keeps the last spot in the air, which can be inside the wall too. So leaps aim at open ground only.
  const LEAPS = [0, 1, 2, 3].map((s) => {
    const A = ctx.abilities, k = A && A.byId ? A.byId.get(`${heroId}.${'qwer'[s]}`) : undefined;
    const def = k === undefined ? null : A.list[k];
    return !!(def && def.effects && def.effects.some((e) => e.op === 'leap'));
  });
  // Clearance of the nav cell under (x, z) minus what this hero's body needs (negative: no room).
  function room(x, z) {
    const g = ctx.nav;
    if (!g || !g.clearance) return 9;
    const cx = Math.floor(x / g.navCell), cz = Math.floor(z / g.navCell);
    if (cx < 0 || cz < 0 || cx >= g.w || cz >= g.h) return -1;
    return g.clearance[cz * g.w + cx] - g.need(f.radius[w.idx(id)]);
  }
  // The nearest open spot to (x, z) within 2.5 tiles with a cell to spare, or null.
  function openNear(x, z) {
    if (room(x, z) >= 1) { P[0] = x; P[1] = z; return P; }
    for (let r = 0.5; r <= 2.5; r += 0.5) {
      let best = -1, bd = Infinity;
      for (let a = 0; a < 16; a++) {
        const px = x + Math.cos(a * Math.PI / 8) * r, pz = z + Math.sin(a * Math.PI / 8) * r;
        if (room(px, pz) < 1) continue;
        const d = len(px - v.x, pz - v.z);
        if (d < bd) { bd = d; best = a; }
      }
      if (best >= 0) { P[0] = x + Math.cos(best * Math.PI / 8) * r; P[1] = z + Math.sin(best * Math.PI / 8) * r; return P; }
    }
    return null;
  }
  // A spot to step to when the hero stands still while ordered to move: open ground in a straight
  // line from here, as far toward the move goal as it goes. A path can cut a corner the body does not
  // fit through, and the sim's wall slide tries only the two axes, so the hero waits there for good.
  function escapeSpot(i) {
    const g = ctx.nav;
    if (!g || !g.clearance) return null;
    const x = f.x[i], z = f.z[i], r = f.radius[i], here = room(x, z), inWall = here < 0;
    const gx = f.gx[i] - x, gz = f.gz[i] - z, gl = len(gx, gz) || 1;
    let best = -1, bs = -Infinity, br = 0;
    // pass 0: open ground in a clear line. Pass 1: a pocket the path search cannot leave (its corner
    // rule is stricter than the sim's steps): the nearest roomier cell close by, line or not.
    for (let pass = 0; pass < 2 && best < 0; pass++) {
      for (let d = 0.5; d <= (pass ? 1.5 : 3); d += 0.5) {
        for (let a = 0; a < 16; a++) {
          const c = Math.cos(a * Math.PI / 8), s = Math.sin(a * Math.PI / 8);
          const px = x + c * d, pz = z + s * d, rm = room(px, pz);
          if (rm < (pass ? Math.max(0, here) + 1 : 1)) continue;
          // from inside a wall cell no line is clear: take the nearest open cell
          if (!pass && !inWall && !losXZ(g, x, z, px, pz, r)) continue;
          const score = (c * gx + s * gz) / gl * 0.6 + Math.min(rm, 4) * 0.25 - d * (inWall || pass ? 1 : 0.15);
          if (score > bs) { bs = score; best = a; br = d; }
        }
      }
    }
    if (best < 0) return null;
    P[0] = x + Math.cos(best * Math.PI / 8) * br; P[1] = z + Math.sin(best * Math.PI / 8) * br;
    return P;
  }
  // The nearest living camp monster, enemy creep or enemy hero touching hero i (within the two radii + 0.8),
  // or -1. Normal 7: Gorrum stood 6 s chasing a creep behind two enemy heroes.
  const BLK = [];
  function blocker(i) {
    const n = ctx.ensureHash().queryCircle(f.x[i], f.z[i], 4, MASK.UNIT, BLK);
    let best = -1, bd = Infinity;
    for (let k = 0; k < n; k++) {
      const j = BLK[k];
      if (j === i || f.dead[j] || f.team[j] === team || !(f.mask[j] & (MASK.NEUTRAL | MASK.CREEP | MASK.HERO))) continue;
      const d = len(f.x[j] - f.x[i], f.z[j] - f.z[i]) - f.radius[i] - f.radius[j];
      if (d < 0.8 && d < bd) { bd = d; best = j; }
    }
    return best;
  }
  function countIn(list, x, z, r) {
    let n = 0;
    for (let k = 0; k < list.n; k++) { const j = list.a[k], dx = f.x[j] - x, dz = f.z[j] - z; if (dx * dx + dz * dz <= r * r) n++; }
    return n;
  }
  // Aim point for unit j: where it will be after the cast delay plus the flight (speed 0: no flight).
  function lead(j, speed, delay) {
    const d = v.dist(j), t = delay + (speed > 0 ? d / speed : 0);
    const k = knobs.aimLead;
    P[0] = f.x[j] + f.vx[j] * t * k; P[1] = f.z[j] + f.vz[j] * t * k;
    const s = knobs.aimSpread;
    if (s > 0) { P[0] += (env.rng.float() * 2 - 1) * s; P[1] += (env.rng.float() * 2 - 1) * s; }
    return P;
  }
  // Centre of the best group of at least min enemy creeps or monsters within reach, radius r.
  function cluster(min, reach, r) {
    let best = -1, bn = 0;
    const list = ec.n ? ec : nm;
    for (let k = 0; k < list.n; k++) {
      const j = list.a[k];
      if (v.dist(j) > reach) continue;
      const n = countIn(list, f.x[j], f.z[j], r);
      if (n > bn) { bn = n; best = j; }
    }
    if (best < 0 || bn < min) return null;
    P[0] = f.x[best]; P[1] = f.z[best];
    return P;
  }
  // The most hurt allied hero (self included) within r under hpMax share, with an enemy hero near.
  function hurtAlly(r, under) {
    let best = -1, bh = under;
    for (let k = -1; k < ah.n; k++) {
      const j = k < 0 ? v.i : ah.a[k];
      const h = f.hp[j] / f.hpMax[j];
      if (h < bh && len(f.x[j] - v.x, f.z[j] - v.z) <= r && (countIn(eh, f.x[j], f.z[j], 8) > 0 || j === v.i && v.hurtRecently)) { bh = h; best = j; }
    }
    return best;
  }
  function toward(x, z, d) {
    const dx = x - v.x, dz = z - v.z, l = len(dx, dz) || 1;
    P[0] = v.x + dx / l * Math.min(d, l); P[1] = v.z + dz / l * Math.min(d, l);
    return P;
  }

  // ---------- perception ----------
  function look(i) {
    eh.n = ah.n = ec.n = ac.n = es.n = nm.n = 0;
    const n = ctx.ensureHash().queryCircle(f.x[i], f.z[i], SEE, MASK.UNIT, near);
    for (let k = 0; k < n; k++) {
      const j = near[k];
      if (j === i || f.dead[j]) continue;
      const m = f.mask[j], tj = f.team[j];
      if (tj === team) {
        if (m & MASK.HERO) ah.a[ah.n++] = j;
        else if (m & MASK.CREEP) ac.a[ac.n++] = j;
        continue;
      }
      if (!canSee(ctx, team, w.id(j)) || (f.flags[j] & FLAG.UNTARGETABLE)) continue;
      if (tj > 1) { if (!(m & MASK.STRUCTURE)) nm.a[nm.n++] = j; continue; }
      if (m & MASK.HERO) eh.a[eh.n++] = j;
      else if (m & MASK.STRUCTURE) { if (f.damage[j] > 0) es.a[es.n++] = j; }
      else if (m & MASK.CREEP) ec.a[ec.n++] = j;
    }
    // reaction delay: a hero counts once it has been seen for knobs.react ticks
    const pn = seenN;
    for (let k = 0; k < pn; k++) { prevJ[k] = seenJ[k]; prevT[k] = seenT[k]; }
    seenN = 0;
    for (let k = 0; k < eh.n; k++) {
      const j = eh.a[k];
      let t0 = ctx.tick;
      for (let q = 0; q < pn; q++) if (prevJ[q] === j) { t0 = prevT[q]; break; }
      seenJ[seenN] = j; seenT[seenN] = t0; seenN++;
    }
  }
  function reacted(j) {
    for (let q = 0; q < seenN; q++) if (seenJ[q] === j) return ctx.tick - seenT[q] >= knobs.react;
    return false;
  }
  const power = (j) => f.hp[j] * (f.damage[j] / (f.atkInterval[j] || 1) + 10 + 6 * f.level[j]);

  // Enemy tower in reach of point (x, z) and not busy with our creeps; returns its index or -1.
  function towerThreat(x, z, pad) {
    for (let q = 0; q < es.n; q++) {
      const j = es.a[q];
      const r = f.range[j] + f.radius[j] + pad, dx = f.x[j] - x, dz = f.z[j] - z;
      if (dx * dx + dz * dz > r * r) continue;
      if (towerOnCreep(j)) continue; // busy with our creeps
      return j;
    }
    return -1;
  }
  function towerOnCreep(j) {
    const tg = f.target[j] >= 0 ? f.target[j] : f.atkTarget[j];
    if (!w.alive(tg)) return false;
    const k = w.idx(tg);
    return !f.dead[k] && (f.mask[k] & MASK.CREEP) && f.team[k] === team;
  }
  const towerHit = (j, tgt) => f.damage[j] * f.armorMul[tgt] * 1.2;

  function think(tick, out) {
    // a new telegraph circle: look now, off the think schedule (each bot reacts once per circle)
    const fresh = env.threats && env.threats.latest() !== bot.threatSeen;
    if (fresh) bot.threatSeen = env.threats.latest();
    if (tick < bot.nextThink && !(fresh && dodge(tick, out))) return;
    if (tick < bot.nextThink) return;
    bot.nextThink = tick + knobs.think;
    bot.stats.thinks++;
    bot.sieging = false;
    const i = w.idx(id);
    const info = env.info(id);
    // dead: shop and learn only
    if (f.dead[i]) { env.spend(bot, info); bot.action = 'dead'; return; }
    env.spend(bot, info);
    // let a cast point, a channel or a short walk into cast range finish
    if (f.castPhase[i] === 1 || f.castPhase[i] === 3 || (f.order[i] === CAST_ORDER && tick - bot.last.tick < 45)) return;
    // the sim chases in a straight line, so a chase into a wall stalls: walk there on a path instead
    if (tick < bot.unstick && f.order[i] === MOVE_ORDER) return;
    // standing still for a second while ordered to move: step to open ground first
    // P3F fix: sampled once a second, as bot.mjs measures it. Resetting on any think without a move
    // order missed a hero that flipped attack, move and attack-move every think (normal 7, 6 s).
    if (tick - bot.watchT >= 30) {
      const wants = f.moveMode[i] !== 0 && f.mvKind[i] === 0 && f.castPhase[i] === 0;
      const moved = len(f.x[i] - bot.watchX, f.z[i] - bot.watchZ);
      // P4C fix: also over 2 s. A bot whose orders flip each second walks out and back, and a 1 s
      // sample taken mid-swing sees a step every time (5v5 easy 201, Gorrum 11 s in place).
      const moved2 = bot.wants2 ? len(f.x[i] - bot.watchX2, f.z[i] - bot.watchZ2) : 9;
      bot.stall = wants && (moved < 0.3 || moved2 < 0.3) ? bot.stall + 1 : 0;
      bot.wants2 = wants; bot.watchX2 = bot.watchX; bot.watchZ2 = bot.watchZ;
      bot.watchT = tick; bot.watchX = f.x[i]; bot.watchZ = f.z[i];
    }
    // P3F fix: a hero held in place by a camp monster, an enemy creep or hero pressed against it (sim body
    // blocking; bot.mjs hard 15 had Sela pinned 31 s at a Thornback camp) hits that unit until it is
    // gone, for up to 2.5 s, before it walks on. Terrain escapes below cannot see units.
    if (bot.clearId >= 0) {
      const cj = w.alive(bot.clearId) ? w.idx(bot.clearId) : -1;
      if (tick < bot.clearUntil && cj >= 0 && !f.dead[cj] && f.hp[i] > f.hpMax[i] * 0.25) {
        if (f.order[i] !== 3 || f.ordTarget[i] !== bot.clearId) out.push({ unit: id, type: 'attack', target: bot.clearId });
        return;
      }
      bot.clearId = -1;
    }
    if (bot.stall >= 1) {
      v.x = f.x[i]; v.z = f.z[i];
      const bj = blocker(i);
      if (bj >= 0) {
        bot.stall = 0; bot.watchT = tick; bot.watchX = f.x[i]; bot.watchZ = f.z[i];
        bot.clearId = w.id(bj); bot.clearUntil = tick + 75;
        const L = bot.last; L.type = 'attack'; L.target = bot.clearId; L.x = 0; L.z = 0; L.tick = tick;
        out.push({ unit: id, type: 'attack', target: bot.clearId });
        return;
      }
      const s = escapeSpot(i);
      bot.stall = 0; bot.watchT = tick; bot.watchX = f.x[i]; bot.watchZ = f.z[i];
      if (s) {
        bot.unstick = tick + 24; bot.escapes++;
        const L = bot.last; L.type = 'move'; L.target = -1; L.x = s[0]; L.z = s[1]; L.tick = tick;
        out.push({ unit: id, type: 'move', x: s[0], z: s[1] });
        return;
      }
      // P4C fix: open ground all round, yet no step in a second. Move and attack-move to one point
      // can pull opposite ways (the path goes round a wall, the chase goes straight at a creep), and a
      // bot that flips between them stands still (5v5 easy 201, Gorrum 11 s). Walk the path for 2 s.
      const L = bot.last;
      if ((L.type === 'move' || L.type === 'attackMove') && (L.x || L.z)) {
        bot.unstick = tick + 60; bot.escapes++;
        L.type = 'move'; L.target = -1; L.tick = tick;
        out.push({ unit: id, type: 'move', x: L.x, z: L.z });
        return;
      }
    }
    if (dodge(tick, out)) return;
    if (f.stuck[i] >= 30 && f.moveMode[i] === 2) {
      bot.unstick = tick + 60;
      const gx = f.gx[i], gz = f.gz[i];
      const L = bot.last; L.type = 'move'; L.target = -1; L.x = gx; L.z = gz; L.tick = tick;
      out.push({ unit: id, type: 'move', x: gx, z: gz });
      return;
    }
    const x = f.x[i], z = f.z[i];
    look(i);
    bot.seed = -1;
    if (info && info.items) for (let k = 0; k < info.items.length; k++) { const it = info.items[k]; if (it && it.id === 'watcher-seed') bot.seed = k; }
    // recalling (P3F): hold still unless an enemy hero comes close (then any order breaks the channel)
    // (a gather ping of the team breaks a shop recall: the bot answers the call; a hurt bot keeps recalling)
    const callNow = bot.signal && bot.signal.until > tick && bot.signal.type === 'gather' && f.hp[i] > f.hpMax[i] * 0.45;
    if (info && info.recall > 0 && countIn(eh, x, z, 7) === 0 && !callNow) return;
    const hp = f.hp[i] / f.hpMax[i], mana = f.manaMax[i] > 0 ? f.mana[i] / f.manaMax[i] : 1;
    if (hp < bot.hpPrev - 0.02) bot.hurtTick = tick;
    bot.hpPrev = hp;
    const home = env.home(team);
    v.i = i; v.x = x; v.z = z; v.hp = hp; v.manaPct = mana; v.homeX = home[0]; v.homeZ = home[1]; v.night = env.night(); v.allies = ah.n;
    v.hurtRecently = tick - bot.hurtTick < 45; v.t = -1; v.near = -1; v.harass = -1;

    // ---- considerations
    let myPow = power(i), enPow = 0, closest = Infinity;
    for (let k = 0; k < ah.n; k++) { const j = ah.a[k]; if (len(f.x[j] - x, f.z[j] - z) < 10) myPow += power(j); }
    for (let k = 0; k < eh.n; k++) { const j = eh.a[k], d = v.dist(j); if (d < 10) enPow += power(j); if (d < closest) closest = d; }
    const tw = towerThreat(x, z, 1);
    const towerOnMe = tw >= 0 && (f.target[tw] === id || f.atkTarget[tw] === id);
    const ratio = enPow > 0 ? myPow / enPow : 9;
    // danger: low health with enemies near, outnumbered, or a tower shooting me
    let danger = 0;
    const lowHp = knobs.retreatHp;
    if ((closest < 10 || towerOnMe) && hp < lowHp) danger = 0.75 + (lowHp - hp);
    const fleeR = knobs.fleeRatio ?? 0.7;
    if (closest < 9 && ratio < fleeR) danger = Math.max(danger, 0.55 + (fleeR - ratio) * 0.5);
    if (towerOnMe) danger = Math.max(danger, 0.9);
    if (bot.action === 'retreat' && closest < 11 && hp < lowHp + 0.15) danger = Math.max(danger, 0.6);
    // a retreat holds for RETREAT_HOLD ticks: flipping retreat and push every think left a hero turning on the
    // spot for 6 s (P3F, bot.mjs seed 7; the P3D note on brain.js)
    // P3F fix: the hold also covers a retreat from a tower (hard 33: Mirrow flipped 17 s under a tower)
    if (bot.action === 'retreat' && tick - bot.retreatTick < RETREAT_HOLD && (closest < 14 || tw >= 0)) danger = Math.max(danger, 0.6);
    // R6 P6B (stuck gate, normal 202): a retreating bot still taking hits under 60% health from no hero it
    // sees keeps retreating. Before, the unseen shooter let the retreat lapse each think, and Dace flipped
    // between the river guardian and home every 0.6 s for 4 s. Only with no enemy hero in 14 tiles: held
    // in every fight, it cost Hard 6 of 30 series wins.
    if (bot.action === 'retreat' && v.hurtRecently && hp < 0.6 && closest >= 14) danger = Math.max(danger, 0.6);
    // P5D signals: a live danger ping of the team near me -> back off from it until DANGER_CLEAR away;
    // a live gather ping -> the objective is to walk there (signals.js, set by bots/index.js)
    const sg = bot.signal && bot.signal.until > tick ? bot.signal : null;
    bot.flee = null;
    if (sg && sg.type === 'danger' && len(sg.x - x, sg.z - z) < DANGER_CLEAR) { danger = Math.max(danger, SIGNAL_DANGER); bot.flee = sg; }
    // home: hurt or dry with no fight near, or rich enough to shop
    let needHome = 0;
    const dHome = len(home[0] - x, home[1] - z);
    // at the boss the team stays in until a quarter health
    const atBoss = bot.task && bot.task.kind === 'boss' && bot.task.go;
    // A safe siege is a short window. Follow an escorted wave even when a
    // different lane is assigned, before leaving to shop or fetch a river buff.
    if (knobs.siege && !sg && !atBoss && !danger && hp > 0.45 && closest > 8 && env.rules) {
      const target = siegeTarget(i);
      if (target >= 0) {
        bot.action = 'objective';
        bot.sieging = true;
        if (f.atkWind[i] < 0) push(out, { unit: id, type: 'attack', target }, i);
        return;
      }
    }
    // with the boss nearly down, stay a little longer: leaving then throws the whole try away
    const B = atBoss ? env.boss() : null;
    const bossLow = B && B.alive && f.hp[w.idx(B.id)] < f.hpMax[w.idx(B.id)] * 0.35;
    if (hp < (atBoss ? (bossLow ? 0.1 : 0.25) : (knobs.homeHp ?? 0.3)) && closest > 8) { needHome = 0.85; bot.homeWhy = 'hp'; }
    else if (!atBoss && hp < 0.45 && mana < 0.2 && closest > 8) { needHome = 0.7; bot.homeWhy = 'mana'; }
    const gatherNow = !!(sg && sg.type === 'gather');
    if (bot.action === 'home' && dHome < 12 && (hp < 0.92 || mana < 0.75) && !(gatherNow && hp > 0.6 && mana > 0.3)) { needHome = 0.95; bot.homeWhy = hp < 0.92 ? 'heal' : 'refill'; }
    // shop trips: with recall (P3F) a rich hero goes home from anywhere quiet
    const canRecall = !!(env.rules && env.rules.recall);
    if (needHome === 0 && !atBoss && !gatherNow && closest > 12 && env.wantShop(bot, info) && (hp < 0.45 || dHome < 25 || (canRecall && closest > 14))) { needHome = 0.5; bot.homeWhy = 'shop'; }
    // fight: the best target in reach that we may hit
    const tgt = pickTarget(i, ratio);
    bb.target = tgt;
    let fv = 0;
    if (tgt >= 0) {
      fv = Math.min(1, ratio / knobs.fightRatio) * 0.6;
      const th = f.hp[tgt] / f.hpMax[tgt];
      if (th < 0.35) fv += 0.3;
      // R5 P5D (kill rate): a bot in a fight stays in it, and a health lead pulls it in
      // (a live gather ping of the team calls it off: the team's call comes before a chase)
      const called = bot.signal && bot.signal.until > tick && bot.signal.type === 'gather';
      if (bot.action === 'fight' && !called) fv += knobs.commit ?? 0;
      if (hp > th && !called) fv += (hp - th) * (knobs.edge ?? 0);
      if (bot.gank >= 0 && w.id(tgt) === bot.gank) fv += 0.3;
      if (hp < 0.3) fv *= 0.5;
      // P4C: in lane, alone, against a healthy hero with no clear edge, a skilled bot farms (and pokes
      // from farm) instead of trading blows; knobs.laneTrade scales the urge (Easy brawls and loses farm)
      const tk = bot.task ? bot.task.kind : 'farm';
      if ((tk === 'farm' || tk === 'push') && ah.n === 0 && th >= 0.45 && ratio < 1.6 && !(bot.gank >= 0 && w.id(tgt) === bot.gank)) fv *= knobs.laneTrade ?? 1;
      // initiation order (P4C): on a fresh focus with an initiator near, the others wait for its first hit
      const F = env.focusRec ? env.focusRec(team) : null;
      if (knobs.initiate && F && F.initiator && !F.engaged && w.id(tgt) === F.id && ctx.tick - F.since < INIT_WAIT) {
        if (INITIATOR) fv += 0.2; else fv *= 0.5;
      }
    }
    // a gather ping pulls harder than lane farm, less than a good fight or going home hurt
    const gathering = sg && sg.type === 'gather' && len(sg.x - x, sg.z - z) > GATHER_NEAR;
    // R6 P6B: a danger ping near a bot on its way home: it steps away from the ping first (the step is bent
    // toward home). Before, the walk home won and could pass by the ping (signals.test, 16 heroes: 66%).
    if (bot.flee && needHome >= danger) danger = Math.min(1, needHome + 0.01);
    bb.danger = Math.min(1, danger); bb.needHome = needHome; bb.fightValue = fv; bb.objective = gathering ? SIGNAL_GATHER : 0.42;
    const opt = scoreOptions(brain, ctx, bot, bb);
    // A player's warning overrides the bias to continue a winning duel or
    // return home through the ping. Bot-generated warnings remain advisory.
    const choice = bot.flee && !bot.flee.bot ? 'retreat' : opt.name;
    if (choice === 'retreat' && bot.action !== 'retreat') bot.retreatTick = tick;
    bot.action = choice;

    // ---- act
    // R5 P5D: a spell in its cast point is let go off unless the bot must run now (a new order would cancel it)
    if (f.castPhase[i] === 1 && bb.danger < 0.9) return;
    let cmd = null;
    v.night = env.night();
    switch (bot.action) {
      case 'retreat': cmd = retreat(i); break;
      case 'home': cmd = goHome(i, dHome); break;
      case 'fight': cmd = fight(i, tgt); break;
      default: cmd = objective(i); break;
    }
    // a leap lands on open ground or not at all
    if (cmd && cmd.type === 'cast' && cmd.x !== undefined && LEAPS[cmd.slot]) {
      const p = openNear(cmd.x, cmd.z);
      cmd = p ? { unit: id, type: 'cast', slot: cmd.slot, x: p[0], z: p[1] } : null;
    }
    const itemCmd = useItems(i, info);
    if (itemCmd) out.push(itemCmd);
    if (cmd) push(out, cmd, i);
  }

  // A telegraph circle under me (threat.js): step out, once rolled against the tier's reaction chance.
  // Returns true when it gave a move.
  function dodge(tick, out) {
    if (!env.threats) return false;
    const i = w.idx(id);
    if (f.dead[i] || f.mvKind[i] !== 0 || f.castPhase[i] === 1 || f.castPhase[i] === 3) return false;
    const pad = f.radius[i] + 0.1;
    const th = env.threats.at(f.x[i], f.z[i], pad, team);
    if (!th) return false;
    if (bot.dodgeKey !== th.key) { bot.dodgeKey = th.key; bot.dodgeOk = env.rng.float() < (th.hero ? knobs.dodge ?? 0.5 : REACT[knobs.name] ?? 0.8); }
    if (!bot.dodgeOk) return false;
    if (th.hero && bot.dodgeKey !== bot.dodgeCounted) { bot.dodgeCounted = bot.dodgeKey; bot.heroDodges = (bot.heroDodges || 0) + 1; }
    v.x = f.x[i]; v.z = f.z[i];
    const e = env.threats.exit(th, f.x[i], f.z[i], pad + 0.4, DODGE);
    const p = room(e[0], e[1]) >= 0 ? e : openNear(e[0], e[1]) || e;
    bot.unstick = th.end;
    const L = bot.last; L.type = 'move'; L.target = -1; L.x = p[0]; L.z = p[1]; L.tick = tick;
    out.push({ unit: id, type: 'move', x: p[0], z: p[1] });
    return true;
  }

  // The enemy hero to fight: seen, reacted to, in reach, not under a tower unless it dies fast.
  function pickTarget(i, ratio) {
    let best = -1, bs = -Infinity;
    const hp0 = f.hp[i] / f.hpMax[i];
    const reach = Math.max(6, f.range[i] + 4);
    // the team's focus target first (P4C): a call the team shares, so no own reaction delay
    const fj = env.focus ? env.focus(team) : -1;
    if (fj >= 0) {
      const fid = w.id(fj);
      if (bot.focusId !== fid) { bot.focusId = fid; bot.focusOk = env.rng.float() < (knobs.focus ?? 0); }
      if (bot.focusOk && canSee(ctx, team, fid) && v.dist(fj) <= reach + 3) {
        const tw = towerThreat(f.x[fj], f.z[fj], 0.5);
        const dive = tw < 0 || (f.hp[fj] <= f.damage[i] * f.armorMul[fj] * 2 + 120 && f.hp[i] >= towerHit(tw, i) * 3);
        if (dive) {
          if (fid !== bot.target) bot.targetSince = ctx.tick;
          bot.target = fid; bot.targetSeen = ctx.tick;
          return fj;
        }
      }
    }
    for (let q = 0; q < eh.n; q++) {
      const j = eh.a[q];
      if (!reacted(j)) continue;
      const d = v.dist(j);
      const gank = bot.gank >= 0 && w.id(j) === bot.gank;
      // R5 P5D: a hurt hero (under 45%) is chased knobs.chase tiles past the reach, so a fight ends in a kill
      const low = f.hp[j] < f.hpMax[j] * 0.45 && hp0 > 0.35;
      if (d > reach + (low ? (knobs.chase ?? 0) : 0) && !gank) continue;
      const tw = towerThreat(f.x[j], f.z[j], 0.5);
      if (tw >= 0) {
        // dive only if it dies within two tower hits' time of our damage
        const myDmg = f.damage[i] * f.armorMul[j] * 2 + 120;
        if (f.hp[j] > myDmg || f.hp[i] < towerHit(tw, i) * 3) continue;
      }
      const s = -f.hp[j] / f.hpMax[j] - d * 0.03 + (gank ? 1 : 0) + (w.id(j) === bot.target ? 0.2 : 0);
      if (s > bs) { bs = s; best = j; }
    }
    if (best < 0 && bot.target >= 0 && w.alive(bot.target)) {
      // keep chasing a target that went into fog for up to 3 s
      const j = w.idx(bot.target);
      if (!f.dead[j] && ctx.tick - bot.targetSeen < FOG_CHASE && ratio > 1) return -1;
    }
    if (best >= 0) { const nid = w.id(best); if (nid !== bot.target) bot.targetSince = ctx.tick; bot.target = nid; bot.targetSeen = ctx.tick; }
    return best;
  }

  function retreat(i) {
    v.mode = 'retreat'; v.t = nearestOf(eh);
    const c = maybeCast();
    if (c) return c;
    // P5D: away from a danger ping (a step of FLEE_STEP tiles, bent a little toward home)
    if (bot.flee) {
      const h = env.home(team), dx = f.x[i] - bot.flee.x, dz = f.z[i] - bot.flee.z, l = len(dx, dz) || 1;
      const hx = h[0] - f.x[i], hz = h[1] - f.z[i], hl = len(hx, hz) || 1;
      const px = f.x[i] + (dx / l * 0.75 + hx / hl * 0.25) * FLEE_STEP, pz = f.z[i] + (dz / l * 0.75 + hz / hl * 0.25) * FLEE_STEP;
      const o = openNear(px, pz);
      if (o) return { unit: id, type: 'move', x: o[0], z: o[1] };
    }
    const home = env.home(team);
    // step toward the safest spot on the way home
    const s = env.safest(f.x[i] + (home[0] - f.x[i]) * 0.25, f.z[i] + (home[1] - f.z[i]) * 0.25, 8, team);
    const far = len(home[0] - f.x[i], home[1] - f.z[i]) > 20;
    // P4C fix: the safest cell can be inside a wall, and a move there stands still (normal 202: Brannoc
    // 6 s against a wall with a goal at 38,26). Take open ground near it, else walk home.
    const o = far ? openNear(s[0], s[1]) : null;
    return { unit: id, type: 'move', x: o ? o[0] : home[0], z: o ? o[1] : home[1] };
  }
  function goHome(i, d) {
    v.mode = 'retreat'; v.t = nearestOf(eh);
    const home = env.home(team);
    if (d < 3) return f.order[i] ? { unit: id, type: 'stop' } : null;
    // far from home with no enemy hero near and no hit taken just now: recall (P3F) instead of the walk
    if (d > RECALL_FROM && env.rules && env.rules.recall && countIn(eh, f.x[i], f.z[i], 12) === 0 && ctx.tick - bot.hurtTick > 60 &&
      countIn(ec, f.x[i], f.z[i], 7) === 0 && countIn(nm, f.x[i], f.z[i], 6) === 0 &&
      towerThreat(f.x[i], f.z[i], 2) < 0 && f.castPhase[i] === 0) {
      bot.recalls++;
      return { unit: id, type: 'recall' };
    }
    return { unit: id, type: 'move', x: home[0], z: home[1] };
  }
  function fight(i, t) {
    v.mode = 'fight'; v.t = t;
    const c = maybeCast();
    if (c) return c;
    // R5 P5D: a skilled bot takes a last hit that is ready in the middle of a lane fight (knobs.fightLH),
    // unless its hero target is nearly dead, so the fights do not cost the farm
    if ((knobs.fightLH || 0) > 0 && f.hp[t] > f.hpMax[t] * 0.35 && env.rng.float() < knobs.fightLH) {
      const lh = lastHit(i);
      if (lh >= 0) return { unit: id, type: 'attack', target: w.id(lh) };
    }
    const k = kite(i, t);
    if (k) return k;
    return { unit: id, type: 'attack', target: w.id(t) };
  }
  // Kiting (P4C, M-MICRO): a ranged hero whose attack has just gone off steps back from a melee hero that
  // is close, then turns to attack again when the next attack is nearly ready. Rolled once per attack.
  function kite(i, t) {
    if (!(knobs.kite > 0) || f.range[i] <= 2 || f.range[t] > 2) return null;
    const d = v.dist(t);
    if (d > f.range[t] + f.radius[t] + f.radius[i] + 1.8 || d > f.range[i]) return null;
    if (f.atkWind[i] >= 0 || f.atkCd[i] < knobs.think + 4) return null; // the next attack is close: stay on it
    // only a melee hero that is after me: stepping away from one that hits someone else loses damage
    if (f.target[t] !== id && f.atkTarget[t] !== id && f.ordTarget[t] !== id) return null;
    if (bot.kiteAt !== f.atkCd[i] + ctx.tick) { bot.kiteAt = f.atkCd[i] + ctx.tick; bot.kiteOk = env.rng.float() < knobs.kite; }
    if (!bot.kiteOk) return null;
    const dx = f.x[i] - f.x[t], dz = f.z[i] - f.z[t], l = len(dx, dz) || 1;
    let px = f.x[i] + dx / l * KITE_STEP, pz = f.z[i] + dz / l * KITE_STEP;
    if (room(px, pz) < 0) {
      // a wall behind: step sideways instead, toward home
      const h = env.home(team), sx = -dz / l, sz = dx / l, side = sx * (h[0] - f.x[i]) + sz * (h[1] - f.z[i]) >= 0 ? 1 : -1;
      px = f.x[i] + sx * side * KITE_STEP; pz = f.z[i] + sz * side * KITE_STEP;
      if (room(px, pz) < 0) return null;
    }
    bot.kites++;
    return { unit: id, type: 'move', x: px, z: pz };
  }
  function maybeCast() {
    if (env.rng.float() > knobs.castChance + (v.mode === 'retreat' ? 0.3 : 0.15)) return null;
    const c = kit(v);
    if (c) bot.stats.casts++;
    return c;
  }
  function nearestOf(list) {
    let best = -1, bd = Infinity;
    for (let k = 0; k < list.n; k++) { const j = list.a[k], d = v.dist(j); if (d < bd) { bd = d; best = j; } }
    return best;
  }

  // ---------- the objective from the team layer ----------
  function objective(i) {
    const task = bot.task || { kind: 'farm', lane: bot.lane };
    // P5D: a live gather ping of the team: walk there, then fight round it
    const sg = bot.signal && bot.signal.until > ctx.tick && bot.signal.type === 'gather' ? bot.signal : null;
    if (sg) {
      const d = len(sg.x - f.x[i], sg.z - f.z[i]);
      if (d > GATHER_NEAR) { const p = openNear(sg.x, sg.z) || [sg.x, sg.z]; return { unit: id, type: 'move', x: p[0], z: p[1] }; }
      v.near = nearestOf(eh) >= 0 ? nearestOf(eh) : nearestOf(ec);
      const c = maybeCast();
      if (c) return c;
      return { unit: id, type: 'attackMove', x: sg.x, z: sg.z };
    }
    // a seed in the bag and a free ward spot near, with no enemy hero about: walk there to plant it
    if (bot.seed >= 0 && env.wardSpot && (task.kind === 'farm' || task.kind === 'push' || task.kind === 'jungle') && eh.n === 0) {
      const s = env.wardSpot(team, f.x[i], f.z[i], WARD_WALK);
      if (s && len(s[0] - f.x[i], s[1] - f.z[i]) > 4.5) { const p = openNear(s[0], s[1]) || s; return { unit: id, type: 'move', x: p[0], z: p[1] }; }
    }
    switch (task.kind) {
      case 'jungle': return jungle(i, task);
      case 'boss': return bossTask(i, task);
      case 'guardian': return guardianTask(i);
      case 'defend': return defend(i, task);
      case 'push': return farm(i, task.lane, true);
      default: return farm(i, task.lane === undefined ? bot.lane : task.lane, false);
    }
  }

  // Lane play: last hit, deny, harass, else stand behind the creep front. push: also hit creeps and
  // structures, with creeps tanking the towers.
  function siegeTarget(i) {
    let nearest = -1, distance = Infinity;
    for (const s of env.rules.structures) {
      if (!s.alive || s.team === team || s.type === 'fountain' || s.type === 'shop' || env.rules.isProtected(s.id)) continue;
      const j = w.idx(s.id), d = v.dist(j);
      if (d >= distance || d > f.range[i] + f.radius[j] + 6 || !canSee(ctx, team, s.id)) continue;
      if (s.type !== 'crownstone' && !countIn(ac, s.x, s.z, 9)) continue;
      if (towerThreat(s.x, s.z, 1) >= 0) continue;
      nearest = s.id; distance = d;
    }
    return nearest;
  }
  function farm(i, lane, push) {
    v.mode = 'farm';
    // P4C: an attack winding up on a creep is let land; a new order would cancel it (sim cancelAttack),
    // and lane bots threw away most of their last hits that way
    if (f.atkWind[i] >= 0 && w.alive(f.atkTarget[i])) {
      const j = w.idx(f.atkTarget[i]);
      if (!f.dead[j] && (f.mask[j] & (MASK.CREEP | MASK.STRUCTURE))) return null;
    }
    // P4C: between waves a skilled bot clears a camp near its lane (knobs.campFarm: the camp's reach in
    // tiles; 0 off). Camp kills are last hits and pay gold and XP, so farm gaps between tiers grow.
    // Not on a group push to another lane: the team needs it there.
    if (knobs.campFarm && !(push && ac.n) && !(push && bot.task && bot.task.lane !== bot.lane && bot.role === 'lane')) {
      if (bot.campK >= 0 && (ctx.tick > bot.campUntil || !env.campLive(bot.campK) || countIn(ec, f.x[i], f.z[i], 7) > 0)) bot.campK = -1;
      if (bot.campK < 0 && ec.n === 0 && eh.n === 0 && f.hp[i] > f.hpMax[i] * 0.5) {
        const k = env.nearCamp(bot, f.x[i], f.z[i], knobs.campFarm);
        if (k >= 0) { bot.campK = k; bot.campUntil = ctx.tick + 600; bot.camps++; }
      }
      if (bot.campK >= 0) { CAMP.camp = bot.campK; return jungle(i, CAMP); }
    }
    v.harass = harassTarget(i);
    v.near = nearestOf(ec);
    const c = maybeCast();
    if (c) return c;
    // a building our creeps tank and that does not shoot us: siege it before the creeps (knobs.siege)
    if (push && (knobs.siege || 0) > 0) {
      const sp = env.stand(team, lane, f.range[i], push);
      if (sp.attack >= 0 && w.alive(sp.attack) && env.rng.float() < knobs.siege) {
        const j = w.idx(sp.attack);
        if (v.dist(j) < f.range[i] + f.radius[j] + 6 && !(env.rules && env.rules.isProtected(sp.attack)) && towerThreat(f.x[j], f.z[j], 1) < 0) return { unit: id, type: 'attack', target: sp.attack };
      }
    }
    const lh = lastHit(i);
    if (lh >= 0) return { unit: id, type: 'attack', target: w.id(lh) };
    // a missed chance: the bot hesitates and holds its swing, so the creep goes to someone else
    if (lh === -2) { const sp = env.stand(team, lane, f.range[i], push); return { unit: id, type: 'move', x: sp.x, z: sp.z }; }
    if (v.harass >= 0 && f.hp[i] / f.hpMax[i] > 0.6 && env.rng.float() < 0.35) return { unit: id, type: 'attack', target: w.id(v.harass) };
    const spot = env.stand(team, lane, f.range[i], push);
    // knobs.towerHits: the chance a bot turns on a building it may hit (Easy leaves the pushing to its creeps)
    if (push && spot.attack >= 0 && w.alive(spot.attack) && env.rng.float() < (knobs.towerHits ?? 1)) {
      const j = w.idx(spot.attack);
      // attack orders chase in a straight line, so walk (on a path) until the building is close
      const near = v.dist(j) < f.range[i] + f.radius[j] + 6;
      if (near && !(env.rules && env.rules.isProtected(spot.attack)) && towerThreat(f.x[j], f.z[j], 1) < 0) return { unit: id, type: 'attack', target: spot.attack };
      // R5 P5D fix: knobs.dive: with an ally by it, no enemy hero near and the bot over 55% health, it hits
      // the building under fire. Pushes used to stall at every tower whose fire our wave could not draw,
      // so the creep waves alone decided the match (3 Normal bots lost to a team of idle heroes 2 in 6).
      if (near && (knobs.dive || 0) > 0 && !(env.rules && env.rules.isProtected(spot.attack)) && f.hp[i] > f.hpMax[i] * 0.55 &&
        countIn(eh, f.x[j], f.z[j], 16) === 0 && countIn(ah, f.x[j], f.z[j], 14) >= 1 && env.rng.float() < knobs.dive) {
        return { unit: id, type: 'attack', target: spot.attack };
      }
    }
    // pad 2.5, not 0.5: an attack-move chases the nearest creep, which can step the hero into tower
    // range; then the next think walks it out, and the hero turned on the spot (hard seed 27, 17 s)
    // P3F fix: a 1-tile band on the pad's edge. A hero held out walks in again only past 3.5 tiles; at
    // one edge the two orders flipped every think and the hero stood 16 s (hard 6, Mirrow).
    bot.pushFree = push && ec.n > 0 && towerThreat(f.x[i], f.z[i], bot.pushFree ? 2.5 : 3.5) < 0;
    if (bot.pushFree) {
      // A skilled pusher hits the weakest creep in reach (more last hits); else the sim picks the nearest.
      if (!XP.oldLH && env.rng.float() < knobs.lastHit) {
        const j = weakestCreep(i);
        if (j >= 0) return { unit: id, type: 'attack', target: w.id(j) };
      }
      // R5 P5D fix: knobs.pushHit: the chance a bot swings at the wave on a think. Easy holds back more
      // often, so it takes fewer stray last hits and clears its waves slower than Normal.
      if ((knobs.pushHit ?? 1) < 1 && env.rng.float() >= knobs.pushHit) return { unit: id, type: 'move', x: spot.x, z: spot.z };
      return { unit: id, type: 'attackMove', x: spot.x, z: spot.z };
    }
    // P4C fix: clear the wave by the tower too. A pushing bot hits the weakest enemy creep in reach that
    // stands outside enemy tower fire (knobs.clear a think), so its waves reach the buildings and it
    // takes last hits. Before, a push near a tower only waited for last hits, and heroes took about 15%
    // of creep kills.
    if (push && ec.n > 0 && env.rng.float() < (knobs.clear || 0)) {
      const j = weakestCreep(i, true);
      if (j >= 0) return { unit: id, type: 'attack', target: w.id(j) };
    }
    // wait for a last hit near the front
    return { unit: id, type: 'move', x: spot.x, z: spot.z };
  }
  const CAMP = { kind: 'jungle', camp: -1 };
  function weakestCreep(i, safe) {
    let best = -1, bh = Infinity;
    const reach = f.range[i] + f.radius[i] + 2;
    for (let k = 0; k < ec.n; k++) {
      const j = ec.a[k];
      if (v.dist(j) - f.radius[j] > reach) continue;
      if (safe && towerThreat(f.x[j], f.z[j], 2 + Math.max(0, 3 - f.range[i])) >= 0) continue;
      if (f.hp[j] < bh) { bh = f.hp[j]; best = j; }
    }
    return best;
  }
  // Predict the creep's health when my hit lands; attack if it then dies to my hit. Each chance is
  // rolled once against knobs.lastHit: a failed roll means the bot misses that creep (R1 CR-game 8; a
  // miss used to be an early swing that the attack order turned into a last hit anyway).
  function lastHit(i) {
    let best = -1, bh = Infinity;
    for (let k = 0; k < ec.n + ac.n; k++) {
      const deny = k >= ec.n, j = deny ? ac.a[k - ec.n] : ec.a[k];
      // P4C: a last hit first; a deny only when no last hit is there (it pays the bot nothing)
      const pred = lhPred(i, j, deny) + (deny ? 1e4 : 0);
      if (pred < bh) { bh = pred; best = j; }
    }
    if (best < 0) return -1;
    const bid = w.id(best);
    if (XP.oldLH) return best;
    if (bot.lhId !== bid) { bot.lhId = bid; bot.lhOk = env.rng.float() < (XP.lh && XP.lh[knobs.name] !== undefined ? XP.lh[knobs.name] : knobs.lastHit); }
    return bot.lhOk ? best : XP.noHes ? -1 : -2;
  }
  // Creep j's predicted health when my hit lands, if my hit then kills it; else Infinity.
  function lhPred(i, j, deny) {
    if (deny && f.hp[j] >= f.hpMax[j] * 0.5) return Infinity;
    // P4C fix: a deny only takes XP from an enemy hero near the creep. With none near it only thins our
    // own wave (3 bot heroes against an empty team lost 4 buildings that way, seed 3). knobs.denyNear:
    // tiles an enemy hero must be within (0: deny anywhere, as Easy does).
    if (deny && knobs.denyNear && countIn(eh, f.x[j], f.z[j], knobs.denyNear) === 0) return Infinity;
    const dj = v.dist(j), d = dj - f.range[i] - f.radius[i] - f.radius[j];
    if (d > (knobs.lhReach ?? 3)) return Infinity;
    // P4C: an attack still cooling down lands that much later
    const T = (d > 0 ? d / f.speed[i] : 0) + (f.windTicks[i] + (f.atkWind[i] < 0 ? Math.max(0, f.atkCd[i]) : 0)) / 30 + (f.range[i] > 2 ? dj / (f.projSpeed[i] || 18) : 0) + knobs.think / 60;
    const pred = f.hp[j] - incoming(j) * T;
    const skill = XP.oldLH ? (env.rng.float() < knobs.lastHit ? 1 : 1.9) : 1;
    return pred > 0 && pred <= f.damage[i] * f.armorMul[j] * skill * (deny ? 1 : env.C.ECONOMY.siege.laneHit) ? pred : Infinity;
  }
  // DPS other units put on unit j now (attackers that target it).
  function incoming(j) {
    const jid = w.id(j);
    let dps = 0;
    const list = f.team[j] === team ? ec : ac;
    for (let q = 0; q < list.n; q++) { const k = list.a[q]; if (f.target[k] === jid || f.atkTarget[k] === jid) dps += f.damage[k] / (f.atkInterval[k] || 1) * f.armorMul[j]; }
    if (f.team[j] === team) {
      for (let q = 0; q < es.n; q++) { const k = es.a[q]; if (f.target[k] === jid || f.atkTarget[k] === jid) dps += f.damage[k] * f.armorMul[j]; }
    } else {
      const tw = env.ownTowers(team);
      for (let q = 0; q < tw.length; q++) { const k = tw[q]; if (f.target[k] === jid || f.atkTarget[k] === jid) dps += f.damage[k] * f.armorMul[j]; }
    }
    return dps;
  }
  // An enemy hero to poke: in my reach, no enemy creep near me that would turn on me, no tower.
  function harassTarget(i) {
    for (let q = 0; q < eh.n; q++) {
      const j = eh.a[q];
      if (!reacted(j)) continue;
      if (v.dist(j) > f.range[i] + 3) continue;
      if (towerThreat(f.x[j], f.z[j], 1) >= 0) continue;
      if (countIn(ec, f.x[i], f.z[i], 5) > 2) continue;
      return j;
    }
    return -1;
  }

  function jungle(i, task) {
    v.mode = 'jungle';
    const camp = env.campOf(task.camp);
    if (!camp) return farm(i, bot.lane, false);
    // the weakest monster of the camp in sight
    let best = -1, bh = Infinity;
    for (let q = 0; q < nm.n; q++) {
      const j = nm.a[q];
      if (len(f.x[j] - camp.x, f.z[j] - camp.z) > 9) continue;
      if (f.hp[j] < bh) { bh = f.hp[j]; best = j; }
    }
    v.near = best;
    if (best >= 0) {
      const c = maybeCast();
      if (c) return c;
      return { unit: id, type: 'attack', target: w.id(best) };
    }
    return { unit: id, type: 'move', x: camp.x, z: camp.z };
  }

  function bossTask(i, task) {
    v.mode = 'jungle';
    const B = env.boss();
    if (!B || !B.alive) return farm(i, bot.lane, false);
    const bi = w.alive(B.id) ? w.idx(B.id) : -1;
    const d = len(B.x - f.x[i], B.z - f.z[i]);
    if (!task.go || bi < 0) return { unit: id, type: 'move', x: task.stage[0], z: task.stage[1] };
    v.near = bi;
    v.t = bi;
    if (d < 10) { const c = maybeCast(); if (c) return c; }
    // The boss heals 2% a second while no hero stands in its crater (rules: lair radius + 1), and a
    // ranged hero would stop at its range, outside. So everyone steps inside first.
    const inR = Math.max(2.5, (B.r || 5) - 0.5);
    if (d > inR) { const p = toward(B.x, B.z, d - inR + 0.5); return { unit: id, type: 'move', x: p[0], z: p[1] }; }
    return { unit: id, type: 'attack', target: B.id };
  }

  // Mirefin at the Ford (team goal 'guardian'): walk there, then hit it with abilities and attacks.
  function guardianTask(i) {
    v.mode = 'jungle';
    const G = env.rules && env.rules.guardian;
    if (!G || !w.alive(G.id) || f.dead[w.idx(G.id)]) return farm(i, bot.lane, false);
    const gi = w.idx(G.id);
    if (v.dist(gi) > 12) return { unit: id, type: 'move', x: G.x, z: G.z };
    v.near = gi; v.t = gi;
    const c = maybeCast();
    if (c) return c;
    return { unit: id, type: 'attack', target: G.id };
  }

  function defend(i, task) {
    v.mode = 'farm';
    const d = len(task.x - f.x[i], task.z - f.z[i]);
    if (d > 9) return { unit: id, type: 'move', x: task.x, z: task.z };
    v.near = nearestOf(ec);
    const c = maybeCast();
    if (c) return c;
    return { unit: id, type: 'attackMove', x: task.x, z: task.z };
  }

  // ---------- items ----------
  function useItems(i, info) {
    if (!info || !env.rules) return null;
    const hp = f.hp[i] / f.hpMax[i];
    for (let k = 0; k < info.items.length; k++) {
      const it = info.items[k];
      if (!it || it.slot < 0 || canCast(ctx, id, it.slot) !== true) continue;
      if (it.id === 'mending-draught' && hp < 0.55 && v.enemyHeroClose(7) === 0 && !v.toggled('mending') && !v.hurtRecently) return env.rules.itemCommand(id, k, {});
      if (it.id === 'heartwood-totem' && (hp < 0.45 && v.enemyHeroClose(9) > 0 || hurtAlly(7, 0.6) >= 0 && ah.n > 0)) return env.rules.itemCommand(id, k, {});
      if (it.id === 'moonlit-lens' && bot.action === 'fight' && v.t >= 0) return env.rules.itemCommand(id, k, { x: f.x[v.t], z: f.z[v.t] });
      // P4C: a seed goes on a free authored spot in reach (bots/wards.js), never at random
      if (it.id === 'watcher-seed' && bot.action !== 'fight' && env.wardSpot) {
        const s = env.wardSpot(team, f.x[i], f.z[i], 4.8);
        if (s) { env.planted(team, s[0], s[1]); return env.rules.itemCommand(id, k, { x: s[0], z: s[1] }); }
      }
    }
    return null;
  }

  // Queue a command unless the unit already does it.
  function push(out, c, i) {
    const L = bot.last;
    const same = L.type === c.type && L.target === (c.target === undefined ? -1 : c.target) && Math.abs(L.x - (c.x || 0)) < 1.5 && Math.abs(L.z - (c.z || 0)) < 1.5;
    if (c.type !== 'cast' && same && f.order[i] !== 0 && ctx.tick - L.tick < 60) return;
    if (c.type === 'attack' && f.order[i] === 3 && f.ordTarget[i] === c.target) return;
    L.type = c.type; L.target = c.target === undefined ? -1 : c.target; L.x = c.x || 0; L.z = c.z || 0; L.tick = ctx.tick;
    out.push(c);
    // after a cast in a fight, go back to hitting the target
    if (c.type === 'cast' && bot.action === 'fight' && v.t >= 0) out.push({ unit: id, type: 'attack', target: w.id(v.t), queue: true });
  }

  // Run one think with no effect on orders, so the first real tick does not pay for compiling the
  // brain (CR-perf R1 6). Skill points and shopping may happen here; they would on the first think too.
  const WARM = [];
  function warm() {
    const L = bot.last, save = [bot.nextThink, bot.action, bot.target, bot.targetSince, bot.targetSeen, bot.hpPrev, bot.hurtTick, bot.stats.thinks, bot.stats.casts, L.type, L.target, L.x, L.z, L.tick];
    think(bot.nextThink, WARM);
    WARM.length = 0;
    [bot.nextThink, bot.action, bot.target, bot.targetSince, bot.targetSeen, bot.hpPrev, bot.hurtTick, bot.stats.thinks, bot.stats.casts, L.type, L.target, L.x, L.z, L.tick] = save;
    bot.stall = 0; bot.unstick = 0; bot.lhId = -1;
  }
  bot.warm = warm;
  bot.view = v;
  return bot;
}
