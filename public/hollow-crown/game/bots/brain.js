// Hero brain: utility layer for "what to do", small action code for "how" (research/engine.md 11.2,
// research/gameplay.md 4.12). Package G4.
// Options (engine/ai createBrain, +15% hysteresis): retreat, home, fight, objective. The objective is
// what the team layer gave the bot: farm a lane, push, defend, jungle, or the boss.
// Rules kept from the research: last hits predict the creep's health when the hit lands; skill shots
// lead the target with an error by difficulty; no tower dive unless the target dies in 2 tower hits;
// no chase into fog for more than 3 s; a new enemy hero is acted on only after the reaction delay.
import { MASK, FLAG, ORDER, canCast, canSee, statusCount, rankAt } from '../../engine/sim/index.js';
import { createBrain, scoreOptions, curve } from '../../engine/ai/index.js';
import { losXZ } from '../../engine/nav/index.js';
import { KITS } from './kits.js';

const N = 48; // units a bot looks at
const SEE = 14; // tiles
const FOG_CHASE = 90; // ticks: give up a target unseen this long
const CAST_ORDER = ORDER.cast, MOVE_ORDER = ORDER.move;

const lin = curve('linear');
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
  const brain = createBrain(PROFILE);
  const near = new Int32Array(N * 4);
  const eh = [], ah = [], ec = [], ac = [], es = [], nm = [];
  const lastSeen = new Map(); // enemy hero index -> first tick seen in this sighting
  const bb = { danger: 0, needHome: 0, fightValue: 0, target: -1, objective: 0.4 };
  const bot = {
    id, heroId, team, rec, slot: slotIndex, role: 'lane', lane: 0, task: null, gank: -1,
    nextThink: slotIndex % knobs.think, unstick: 0, stall: 0, watchT: 0, watchX: 0, watchZ: 0, escapes: 0, action: 'objective', mode: 'farm', target: -1, targetSince: 0, targetSeen: 0,
    shop: { step: 0 }, last: { type: '', target: -1, x: 0, z: 0, tick: -999 }, hpPrev: 1, hurtTick: -999,
    stats: { thinks: 0, casts: 0 }, think,
  };

  // ---------- the view the kit rules read ----------
  const v = {
    f, i: 0, x: 0, z: 0, t: -1, mode: 'farm', hp: 1, manaPct: 1, allies: 0, near: -1, harass: -1, hurtRecently: false,
    homeX: 0, homeZ: 0, night: false, HERO: MASK.HERO,
    dist: (j) => Math.hypot(f.x[j] - v.x, f.z[j] - v.z),
    ready: (s) => canCast(ctx, id, s) === true,
    castAt: (s, x, z) => ({ unit: id, type: 'cast', slot: s, x, z }),
    castOn: (s, j) => ({ unit: id, type: 'cast', slot: s, target: w.id(j) }),
    castNone: (s) => ({ unit: id, type: 'cast', slot: s, x: v.x, z: v.z }),
    attack: (j) => ({ unit: id, type: 'attack', target: w.id(j) }),
    toggled: (st) => statusCount(ctx, id, st) > 0,
    marked: (j, st) => statusCount(ctx, w.id(j), st) > 0,
    heroesNear: (x, z, r) => countIn(eh, x, z, r),
    creepsNear: (x, z, r) => countIn(ec, x, z, r) + countIn(nm, x, z, r),
    alliesNear: (x, z, r) => countIn(ah, x, z, r) + (Math.hypot(v.x - x, v.z - z) <= r ? 1 : 0),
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
        const d = Math.hypot(px - v.x, pz - v.z);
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
    const gx = f.gx[i] - x, gz = f.gz[i] - z, gl = Math.hypot(gx, gz) || 1;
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
  function countIn(list, x, z, r) {
    let n = 0;
    for (let k = 0; k < list.length; k++) { const j = list[k], dx = f.x[j] - x, dz = f.z[j] - z; if (dx * dx + dz * dz <= r * r) n++; }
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
    const list = ec.length ? ec : nm;
    for (let k = 0; k < list.length; k++) {
      const j = list[k];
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
    const cand = (j) => {
      const h = f.hp[j] / f.hpMax[j];
      if (h < bh && Math.hypot(f.x[j] - v.x, f.z[j] - v.z) <= r && (countIn(eh, f.x[j], f.z[j], 8) > 0 || j === v.i && v.hurtRecently)) { bh = h; best = j; }
    };
    cand(v.i);
    for (const j of ah) cand(j);
    return best;
  }
  function toward(x, z, d) {
    const dx = x - v.x, dz = z - v.z, l = Math.hypot(dx, dz) || 1;
    P[0] = v.x + dx / l * Math.min(d, l); P[1] = v.z + dz / l * Math.min(d, l);
    return P;
  }

  // ---------- perception ----------
  function look(i) {
    eh.length = ah.length = ec.length = ac.length = es.length = nm.length = 0;
    const n = ctx.ensureHash().queryCircle(f.x[i], f.z[i], SEE, MASK.UNIT, near);
    for (let k = 0; k < n; k++) {
      const j = near[k];
      if (j === i || f.dead[j]) continue;
      const m = f.mask[j], tj = f.team[j];
      if (tj === team) {
        if (m & MASK.HERO) ah.push(j);
        else if (m & MASK.CREEP) ac.push(j);
        continue;
      }
      if (!canSee(ctx, team, w.id(j)) || (f.flags[j] & FLAG.UNTARGETABLE)) continue;
      if (tj > 1) { if (!(m & MASK.STRUCTURE)) nm.push(j); continue; }
      if (m & MASK.HERO) eh.push(j);
      else if (m & MASK.STRUCTURE) { if (f.damage[j] > 0) es.push(j); }
      else if (m & MASK.CREEP) ec.push(j);
    }
    // reaction delay: a hero counts once it has been seen for knobs.react ticks
    for (const [j, t0] of lastSeen) if (!eh.includes(j)) lastSeen.delete(j);
    for (const j of eh) if (!lastSeen.has(j)) lastSeen.set(j, ctx.tick);
  }
  const reacted = (j) => lastSeen.has(j) && ctx.tick - lastSeen.get(j) >= knobs.react;
  const power = (j) => f.hp[j] * (f.damage[j] / (f.atkInterval[j] || 1) + 10 + 6 * f.level[j]);

  // Enemy tower in reach of point (x, z) and not busy with our creeps; returns its index or -1.
  function towerThreat(x, z, pad) {
    for (const j of es) {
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
    if (tick < bot.nextThink) return;
    bot.nextThink = tick + knobs.think;
    bot.stats.thinks++;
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
    if (f.moveMode[i] !== 0 && f.mvKind[i] === 0 && f.castPhase[i] === 0) {
      if (tick - bot.watchT >= 30) {
        const moved = Math.hypot(f.x[i] - bot.watchX, f.z[i] - bot.watchZ);
        bot.stall = moved < 0.3 ? bot.stall + 1 : 0;
        bot.watchT = tick; bot.watchX = f.x[i]; bot.watchZ = f.z[i];
      }
    } else { bot.stall = 0; bot.watchT = tick; bot.watchX = f.x[i]; bot.watchZ = f.z[i]; }
    if (bot.stall >= 1) {
      v.x = f.x[i]; v.z = f.z[i];
      const s = escapeSpot(i);
      bot.stall = 0; bot.watchT = tick; bot.watchX = f.x[i]; bot.watchZ = f.z[i];
      if (s) {
        bot.unstick = tick + 24; bot.escapes++;
        const L = bot.last; L.type = 'move'; L.target = -1; L.x = s[0]; L.z = s[1]; L.tick = tick;
        out.push({ unit: id, type: 'move', x: s[0], z: s[1] });
        return;
      }
    }
    if (f.stuck[i] >= 30 && f.moveMode[i] === 2) {
      bot.unstick = tick + 60;
      const gx = f.gx[i], gz = f.gz[i];
      const L = bot.last; L.type = 'move'; L.target = -1; L.x = gx; L.z = gz; L.tick = tick;
      out.push({ unit: id, type: 'move', x: gx, z: gz });
      return;
    }
    const x = f.x[i], z = f.z[i];
    look(i);
    const hp = f.hp[i] / f.hpMax[i], mana = f.manaMax[i] > 0 ? f.mana[i] / f.manaMax[i] : 1;
    if (hp < bot.hpPrev - 0.02) bot.hurtTick = tick;
    bot.hpPrev = hp;
    const home = env.home(team);
    Object.assign(v, { i, x, z, hp, manaPct: mana, homeX: home[0], homeZ: home[1], night: env.night(), allies: ah.length,
      hurtRecently: tick - bot.hurtTick < 45, t: -1, near: -1, harass: -1 });

    // ---- considerations
    let myPow = power(i), enPow = 0, closest = Infinity;
    for (const j of ah) if (Math.hypot(f.x[j] - x, f.z[j] - z) < 10) myPow += power(j);
    for (const j of eh) { const d = v.dist(j); if (d < 10) enPow += power(j); if (d < closest) closest = d; }
    const tw = towerThreat(x, z, 1);
    const towerOnMe = tw >= 0 && (f.target[tw] === id || f.atkTarget[tw] === id);
    const ratio = enPow > 0 ? myPow / enPow : 9;
    // danger: low health with enemies near, outnumbered, or a tower shooting me
    let danger = 0;
    const lowHp = knobs.retreatHp;
    if ((closest < 10 || towerOnMe) && hp < lowHp) danger = 0.75 + (lowHp - hp);
    if (closest < 9 && ratio < 0.7) danger = Math.max(danger, 0.55 + (0.7 - ratio) * 0.5);
    if (towerOnMe) danger = Math.max(danger, 0.9);
    if (bot.action === 'retreat' && closest < 11 && hp < lowHp + 0.15) danger = Math.max(danger, 0.6);
    // home: hurt or dry with no fight near, or rich enough to shop
    let needHome = 0;
    const dHome = Math.hypot(home[0] - x, home[1] - z);
    // at the boss the team stays in until a quarter health
    const atBoss = bot.task && bot.task.kind === 'boss' && bot.task.go;
    // with the boss nearly down, stay a little longer: leaving then throws the whole try away
    const B = atBoss ? env.boss() : null;
    const bossLow = B && B.alive && f.hp[w.idx(B.id)] < f.hpMax[w.idx(B.id)] * 0.35;
    if (hp < (atBoss ? (bossLow ? 0.1 : 0.25) : 0.3) && closest > 8) needHome = 0.85;
    else if (!atBoss && hp < 0.45 && mana < 0.2 && closest > 8) needHome = 0.7;
    if (bot.action === 'home' && dHome < 12 && (hp < 0.92 || mana < 0.75)) needHome = 0.95;
    if (needHome === 0 && !atBoss && closest > 12 && env.wantShop(bot, info) && (hp < 0.45 || dHome < 25)) needHome = 0.5;
    // fight: the best target in reach that we may hit
    const tgt = pickTarget(i, ratio);
    bb.target = tgt;
    let fv = 0;
    if (tgt >= 0) {
      fv = Math.min(1, ratio / knobs.fightRatio) * 0.6;
      const th = f.hp[tgt] / f.hpMax[tgt];
      if (th < 0.35) fv += 0.3;
      if (bot.gank >= 0 && w.id(tgt) === bot.gank) fv += 0.3;
      if (hp < 0.3) fv *= 0.5;
    }
    bb.danger = Math.min(1, danger); bb.needHome = needHome; bb.fightValue = fv; bb.objective = 0.42;
    const opt = scoreOptions(brain, ctx, bot, bb);
    bot.action = opt.name;

    // ---- act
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

  // The enemy hero to fight: seen, reacted to, in reach, not under a tower unless it dies fast.
  function pickTarget(i, ratio) {
    let best = -1, bs = -Infinity;
    const reach = Math.max(6, f.range[i] + 4);
    for (const j of eh) {
      if (!reacted(j)) continue;
      const d = v.dist(j);
      const gank = bot.gank >= 0 && w.id(j) === bot.gank;
      if (d > reach && !gank) continue;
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
    const home = env.home(team);
    // step toward the safest spot on the way home
    const s = env.influence.safest(f.x[i] + (home[0] - f.x[i]) * 0.25, f.z[i] + (home[1] - f.z[i]) * 0.25, 8, team);
    const far = Math.hypot(home[0] - f.x[i], home[1] - f.z[i]) > 20;
    return { unit: id, type: 'move', x: far ? s[0] : home[0], z: far ? s[1] : home[1] };
  }
  function goHome(i, d) {
    v.mode = 'retreat'; v.t = nearestOf(eh);
    const home = env.home(team);
    if (d < 3) return f.order[i] ? { unit: id, type: 'stop' } : null;
    return { unit: id, type: 'move', x: home[0], z: home[1] };
  }
  function fight(i, t) {
    v.mode = 'fight'; v.t = t;
    const c = maybeCast();
    if (c) return c;
    return { unit: id, type: 'attack', target: w.id(t) };
  }
  function maybeCast() {
    if (env.rng.float() > knobs.castChance + (v.mode === 'retreat' ? 0.3 : 0.15)) return null;
    const c = kit(v);
    if (c) bot.stats.casts++;
    return c;
  }
  function nearestOf(list) {
    let best = -1, bd = Infinity;
    for (const j of list) { const d = v.dist(j); if (d < bd) { bd = d; best = j; } }
    return best;
  }

  // ---------- the objective from the team layer ----------
  function objective(i) {
    const task = bot.task || { kind: 'farm', lane: bot.lane };
    switch (task.kind) {
      case 'jungle': return jungle(i, task);
      case 'boss': return bossTask(i, task);
      case 'defend': return defend(i, task);
      case 'push': return farm(i, task.lane, true);
      default: return farm(i, task.lane === undefined ? bot.lane : task.lane, false);
    }
  }

  // Lane play: last hit, deny, harass, else stand behind the creep front. push: also hit creeps and
  // structures, with creeps tanking the towers.
  function farm(i, lane, push) {
    v.mode = 'farm';
    v.harass = harassTarget(i);
    v.near = nearestOf(ec);
    const c = maybeCast();
    if (c) return c;
    const lh = lastHit(i);
    if (lh >= 0) return { unit: id, type: 'attack', target: w.id(lh) };
    if (v.harass >= 0 && f.hp[i] / f.hpMax[i] > 0.6 && env.rng.float() < 0.35) return { unit: id, type: 'attack', target: w.id(v.harass) };
    const spot = env.stand(team, lane, f.range[i], push);
    if (push && spot.attack >= 0 && w.alive(spot.attack)) {
      const j = w.idx(spot.attack);
      // attack orders chase in a straight line, so walk (on a path) until the building is close
      const near = v.dist(j) < f.range[i] + f.radius[j] + 6;
      if (near && !(env.rules && env.rules.isProtected(spot.attack)) && towerThreat(f.x[j], f.z[j], 1) < 0) return { unit: id, type: 'attack', target: spot.attack };
    }
    if (push && ec.length && towerThreat(f.x[i], f.z[i], 0.5) < 0) return { unit: id, type: 'attackMove', x: spot.x, z: spot.z };
    // wait for a last hit near the front
    return { unit: id, type: 'move', x: spot.x, z: spot.z };
  }
  // Predict the creep's health when my hit lands; attack if it then dies to my hit.
  function lastHit(i) {
    let best = -1, bh = Infinity;
    const myDmg = f.damage[i], reachBase = f.range[i] + f.radius[i];
    const lag = knobs.think / 30 * 0.5;
    const consider = (j, deny) => {
      if (deny && f.hp[j] >= f.hpMax[j] * 0.5) return;
      const d = v.dist(j) - reachBase - f.radius[j];
      if (d > 3) return;
      const T = (d > 0 ? d / f.speed[i] : 0) + f.windTicks[i] / 30 + (f.range[i] > 2 ? Math.max(0, v.dist(j)) / (f.projSpeed[i] || 18) : 0) + lag;
      const pred = f.hp[j] - incoming(j) * T;
      const hit = myDmg * f.armorMul[j];
      const skill = env.rng.float() < knobs.lastHit ? 1 : 1.9;
      if (pred > 0 && pred <= hit * skill && pred < bh) { bh = pred; best = j; }
    };
    for (const j of ec) consider(j, false);
    for (const j of ac) consider(j, true);
    return best;
  }
  // DPS other units put on unit j now (attackers that target it).
  function incoming(j) {
    const jid = w.id(j);
    let dps = 0;
    const list = f.team[j] === team ? ec : ac;
    for (const k of list) if (f.target[k] === jid || f.atkTarget[k] === jid) dps += f.damage[k] / (f.atkInterval[k] || 1) * f.armorMul[j];
    for (const k of (f.team[j] === team ? es : env.ownTowers(team))) if (f.target[k] === jid || f.atkTarget[k] === jid) dps += f.damage[k] * f.armorMul[j];
    return dps;
  }
  // An enemy hero to poke: in my reach, no enemy creep near me that would turn on me, no tower.
  function harassTarget(i) {
    for (const j of eh) {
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
    for (const j of nm) {
      if (Math.hypot(f.x[j] - camp.x, f.z[j] - camp.z) > 9) continue;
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
    const d = Math.hypot(B.x - f.x[i], B.z - f.z[i]);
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

  function defend(i, task) {
    v.mode = 'farm';
    const d = Math.hypot(task.x - f.x[i], task.z - f.z[i]);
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
      if (it.id === 'heartwood-totem' && (hp < 0.45 && v.enemyHeroClose(9) > 0 || hurtAlly(7, 0.6) >= 0 && ah.length > 0)) return env.rules.itemCommand(id, k, {});
      if (it.id === 'moonlit-lens' && bot.action === 'fight' && v.t >= 0) return env.rules.itemCommand(id, k, { x: f.x[v.t], z: f.z[v.t] });
      if (it.id === 'watcher-seed' && v.mode === 'farm' && env.rng.float() < 0.02) {
        const s = toward(64, 64, 5);
        return env.rules.itemCommand(id, k, { x: s[0], z: s[1] });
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

  bot.view = v;
  return bot;
}
