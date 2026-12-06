// Rootfall bots. A bot gives its hero the same orders a player can give: move, attack, cast, level, buy and recall.
// It sees only what its team sees.
import { ITEM_BY_ID, armorMul, rankVal, NEUTRAL, R_LEVELS, TICK } from "./data.js";
import { FOUNTAIN, LANES, laneProgress, HEARTWOOD, STAG_PIT } from "./map.js";

const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const STRUCT = new Set(["tower", "heart", "fountain"]);

function same(o, type, id) { return o && o.type === type && (id === undefined || o.id === id); }
function attack(g, h, t) { if (!same(h.order, "attack", t.id) && !h.cast) g.order(h, { type: "attack", id: t.id }); }
function move(g, h, x, y) {
  const o = h.order;
  if (o && o.type === "move" && Math.hypot(o.x - x, o.y - y) < 60) return;
  if (Math.hypot(h.x - x, h.y - y) < 40) return;
  g.order(h, { type: "move", x, y });
}

function levelUp(g, h) {
  let guard = 0;
  while (h.points > 0 && guard++ < 8) {
    let done = false;
    for (const k of h.def.skills) { const slot = "QWER".indexOf(k); if (g.levelSkill(h, slot)) { done = true; break; } }
    if (!done) break;
  }
}

function shop(g, h) {
  if (!g.atFountain(h)) return;
  // a flask in the first slot early on
  if (g.t < 600 && !h.items.includes("flask") && h.gold >= 50 + 450 && h.items.indexOf(null) >= 0) g.buy(h, "flask");
  for (const id of h.def.build) {
    if (h.items.includes(id) || (id === "boots" && h.items.includes("storm"))) continue;
    if (id === "storm" && h.items.includes("boots")) { if (h.gold >= ITEM_BY_ID.storm.cost) { g.sell(h, h.items.indexOf("boots")); g.buy(h, "storm"); } break; }
    if (h.items.indexOf(null) < 0) { const f = h.items.indexOf("flask"); if (f >= 0) g.sell(h, f); else break; }
    if (h.gold >= ITEM_BY_ID[id].cost) g.buy(h, id);
    break;
  }
  if (h.gold > 200 && g.t > 120 && !h.items.includes("ward") && h.slot === 4 && h.items.indexOf(null) >= 0) g.buy(h, "ward");
}

function enemiesSeen(g, h, rad) {
  const out = [];
  for (const u of g.units) if (u.alive && u.team !== h.team && u.seen[h.team] && u.kind !== "fountain" && D(u, h) < rad) out.push(u);
  return out;
}

function towerThreat(g, h, x = h.x, y = h.y) {
  // the enemy tower whose range covers a point, if any
  for (const u of g.units) {
    if (!u.alive || u.kind !== "tower" || u.team === h.team) continue;
    if (Math.hypot(u.x - x, u.y - y) < u.range + 70) return u;
  }
  return null;
}

function alliedCreepsNear(g, h, x, y, rad) { let n = 0; for (const u of g.units) if (u.alive && u.kind === "creep" && u.team === h.team && Math.hypot(u.x - x, u.y - y) < rad) n++; return n; }

// lead a moving target a little
function lead(u, secs) { return [u.x + ((u.x - u.px) / TICK) * secs, u.y + ((u.y - u.py) / TICK) * secs]; }

function useSpells(g, h, t, mode) {
  if (g.r() > g.diff.spell) return false;
  const d = t ? D(h, t) : Infinity;
  const hpP = h.hp / h.maxHp;
  for (let slot = 3; slot >= 0; slot--) {
    const ab = h.def.abilities[slot], rank = h.ranks[slot];
    if (rank <= 0 || h.cds[slot] > 0 || h.mana < rankVal(ab.mana, rank)) continue;
    const cast = (x, y, id) => g.order(h, { type: "cast", slot, x, y, id });
    if (mode === "retreat") {
      const [fx, fy] = FOUNTAIN[h.team];
      if (ab.kind === "blink" || ab.kind === "dash") { if (!ab.hitPath || !t) return cast(fx, fy); }
      if (ab.id === "duskveil") return cast(h.x, h.y);
      if (ab.id === "barkskin" && t && d < 600) return cast(h.x, h.y);
      if (ab.id === "lanternwalk") return cast(h.x, h.y);
      if (ab.kind === "line" && ab.root && t && d < ab.range * 0.8) { const [x, y] = lead(t, d / ab.speed); return cast(x, y); }
      if (ab.id === "mend") return cast(h.x, h.y, h.id);
      continue;
    }
    if (ab.kind === "ally") {
      const hurt = g.teamHeroes[h.team].filter((a) => a.alive && a.hp / a.maxHp < 0.65 && D(a, h) < ab.range).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (hurt) return cast(hurt.x, hurt.y);
      continue;
    }
    if (ab.kind === "nova" && ab.ally) {
      if (ab.hot) { const hurt = g.teamHeroes[h.team].filter((a) => a.alive && a.hp / a.maxHp < 0.55 && D(a, h) < ab.radius).length; if (hurt >= 2 || (hurt >= 1 && t && d < 800)) return cast(h.x, h.y); }
      else if (t && d < 900 && d > 300) return cast(h.x, h.y);
      continue;
    }
    if (!t) {
      // clear a wave with an area spell when there is mana to spare
      if (mode === "farm" && h.mana / h.maxMana > 0.6 && (ab.kind === "nova" || ab.kind === "field" || ab.kind === "circle" || ab.kind === "cone")) {
        const rad = ab.radius || ab.range * 0.7;
        const cx = ab.kind === "nova" || ab.kind === "cone" ? h.x : null;
        const creeps = g.units.filter((u) => u.alive && u.kind === "creep" && u.team !== h.team && u.seen[h.team] && D(u, h) < (cx !== null ? rad : (ab.range || 600)));
        if (creeps.length >= 3 && slot !== 3) {
          const mx = creeps.reduce((s, u) => s + u.x, 0) / creeps.length, my = creeps.reduce((s, u) => s + u.y, 0) / creeps.length;
          return cast(mx, my);
        }
      }
      continue;
    }
    if (t.kind !== "hero" && slot === 3) continue; // save the big spell for heroes
    switch (ab.kind) {
      case "line": if (d < ab.range * 0.85) { const [x, y] = lead(t, d / ab.speed + ab.cast); return cast(x, y); } break;
      case "unit": case "mark": if (d < ab.range + 80) return cast(t.x, t.y, t.id); break;
      case "leap": if (d < ab.range && d > 180) return cast(t.x, t.y, t.id); break;
      case "cone": if (d < ab.range * 0.8) return cast(t.x, t.y); break;
      case "nova": if (d < ab.radius * 0.8) return cast(h.x, h.y); break;
      case "circle": case "field": if (d < ab.range) { const [x, y] = lead(t, (ab.delay || 0.2) + ab.cast); return cast(x, y); } break;
      case "dash": if (ab.hitPath && d < ab.range && d > 150) return cast(t.x, t.y); break;
      case "buff":
        if (ab.shield && hpP < 0.75 && d < 500) return cast(h.x, h.y);
        if ((ab.atkSpeed || ab.lifesteal) && d < h.range + 150) return cast(h.x, h.y);
        if (ab.invis && d < 900 && d > 300) return cast(h.x, h.y);
        break;
    }
  }
  return false;
}

// where the bot should stand in its lane: a little behind its creeps' front, or at its outer tower between waves
function lanePost(g, h, lane) {
  const pts = LANES[lane], dir = h.team === 0 ? 1 : -1;
  let front = null, best = -Infinity;
  for (const u of g.units) {
    if (!u.alive || u.kind !== "creep" || u.team !== h.team || u.lane !== lane) continue;
    const p = laneProgress(lane, u.x, u.y) * dir;
    if (p > best) { best = p; front = u; }
  }
  if (front) {
    const p = laneProgress(lane, front.x, front.y) - dir * (h.def.melee ? 0.015 : 0.05);
    return { at: pointOn(pts, p), front };
  }
  // no creeps: wait by the furthest own tower in this lane
  let tw = null, tp = -Infinity;
  for (const u of g.units) if (u.alive && u.kind === "tower" && u.team === h.team && u.lane === lane) { const p = laneProgress(lane, u.x, u.y) * dir; if (p > tp) { tp = p; tw = u; } }
  if (tw) return { at: pointOn(pts, laneProgress(lane, tw.x, tw.y) + dir * 0.03), front: null };
  return { at: HEARTWOOD[h.team], front: null };
}
function pointOn(p, t) {
  t = Math.max(0, Math.min(1, t));
  let total = 0; for (let i = 1; i < p.length; i++) total += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  let want = total * t;
  for (let i = 1; i < p.length; i++) { const s = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (want <= s) { const k = s ? want / s : 0; return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k]; } want -= s; }
  return p[p.length - 1];
}

// the lane the team should push late in the match: the one with the fewest enemy towers standing
function pushLane(g, team) {
  let best = "mid", bn = Infinity;
  for (const lane of ["top", "mid", "bot"]) {
    const n = g.units.filter((u) => u.alive && u.kind === "tower" && u.team !== team && u.lane === lane).length;
    if (n < bn || (n === bn && lane === "mid")) { bn = n; best = lane; }
  }
  return best;
}

export function think(g, h) {
  levelUp(g, h);
  shop(g, h);
  if (h.cast || h.dash) return;
  const ai = h.ai, hpP = h.hp / h.maxHp, manaP = h.maxMana ? h.mana / h.maxMana : 1;
  const near = enemiesSeen(g, h, 1100);
  const foes = near.filter((u) => u.kind === "hero");
  const allies = g.teamHeroes[h.team].filter((a) => a.alive && a !== h && D(a, h) < 1000);
  const closest = foes.slice().sort((a, b) => D(a, h) - D(b, h))[0];
  const [fx, fy] = FOUNTAIN[h.team];

  // retreat and heal
  if (ai.mode === "retreat") {
    if (g.atFountain(h)) { if (hpP > 0.92 && manaP > 0.5) ai.mode = "lane"; else { if (h.recall) return; move(g, h, fx, fy); return; } }
    else {
      if (h.recall) return;
      const flask = h.items.indexOf("flask"); if (flask >= 0 && !g.has(h, "regenItem")) g.useItem(h, flask);
      if (closest) useSpells(g, h, closest, "retreat");
      if (!closest && h.recallCd <= 0 && !foes.length && D(h, { x: fx, y: fy }) > 1500) { g.order(h, { type: "recall" }); return; }
      move(g, h, fx, fy); return;
    }
  }
  const outnumbered = foes.length > allies.length + 1;
  if (hpP < 0.3 || (hpP < 0.45 && outnumbered) || (manaP < 0.15 && hpP < 0.6 && !foes.length && g.t > 300)) { ai.mode = "retreat"; move(g, h, fx, fy); return; }
  if (h.recall) return;

  // fight a hero when it is worth it
  if (foes.length) {
    const t = foes.slice().sort((a, b) => (a.hp / a.maxHp) * 1.2 + D(a, h) / 2000 - ((b.hp / b.maxHp) * 1.2 + D(b, h) / 2000))[0];
    const tHp = t.hp / t.maxHp;
    const tower = towerThreat(g, h, t.x, t.y);
    const brave = g.diff.aggro;
    const good = (allies.length + 1) * brave >= foes.length && hpP * brave >= tHp - 0.15;
    const kill = tHp < 0.3 && hpP > 0.4;
    if ((good || kill) && (!tower || (tHp < 0.2 && hpP > 0.6) || alliedCreepsNear(g, h, tower.x, tower.y, tower.range) >= 2)) {
      if (useSpells(g, h, t, "fight")) return;
      if (D(t, h) < 900) { attack(g, h, t); ai.mode = "fight"; return; }
    }
    // a foe is near and the fight is bad: step back toward the own tower
    if (!good && D(closest, h) < 650 && hpP < 0.7) { const [x, y] = pointOn(LANES[h.lane], laneProgress(h.lane, h.x, h.y) - (h.team === 0 ? 0.08 : -0.08)); move(g, h, x, y); return; }
  }
  if (ai.mode === "fight") ai.mode = "lane";

  // late match: group and push
  const late = g.t > 840;
  if (late) {
    const stag = g.units.find((u) => u.alive && u.sub === "stag");
    const aliveA = g.teamHeroes[h.team].filter((a) => a.alive).length, aliveE = g.teamHeroes[1 - h.team].filter((a) => a.alive).length;
    if (stag && aliveA >= 4 && aliveE <= 2 && hpP > 0.6) { if (D(h, stag) < 700) attack(g, h, stag); else move(g, h, STAG_PIT[0], STAG_PIT[1]); return; }
    h.lane = pushLane(g, h.team);
  }

  // jungle when the lane is quiet early on
  const post = lanePost(g, h, h.lane);
  if (!post.front && !late && hpP > 0.6 && g.t > 90) {
    let camp = null, cd = 1400;
    for (const c of g.camps) {
      if (c.kind === "stag" || c.side !== h.team) continue;
      const alive = c.units.filter((u) => u.alive); if (!alive.length) continue;
      const d = Math.hypot(c.at[0] - h.x, c.at[1] - h.y); if (d < cd) { cd = d; camp = alive; }
    }
    if (camp) {
      const t = camp.sort((a, b) => a.hp - b.hp)[0];
      if (useSpells(g, h, null, "farm")) return;
      attack(g, h, t); return;
    }
  }

  // last hits and pushing
  const creeps = near.filter((u) => u.kind === "creep" && D(u, h) < h.range + 400);
  if (creeps.length) {
    const hit = h.dmg * g.diff.lastHit + 4;
    const lh = creeps.filter((c) => c.hp <= hit * armorMul(c.armor) * 1.05).sort((a, b) => D(a, h) - D(b, h))[0];
    if (lh && !towerThreat(g, h, lh.x, lh.y)) { attack(g, h, lh); return; }
    if (useSpells(g, h, null, "farm")) return;
    // wear the wave down when the creeps are trading, or when pushing late
    const allied = alliedCreepsNear(g, h, h.x, h.y, 800);
    if (late || allied === 0 || g.r() < 0.5) {
      const t = creeps.filter((c) => !towerThreat(g, h, c.x, c.y) || allied >= 2).sort((a, b) => a.hp - b.hp)[0];
      if (t) { attack(g, h, t); return; }
    }
  }
  // buildings, when the creeps tank them
  const tower = g.units.filter((u) => u.alive && (u.kind === "tower" || u.kind === "heart") && u.team !== h.team && D(u, h) < 900 && !g.protectedNow(u)).sort((a, b) => D(a, h) - D(b, h))[0];
  if (tower && (alliedCreepsNear(g, h, tower.x, tower.y, tower.r + 500) >= 1 || (late && allies.length >= 2 && !foes.length))) { attack(g, h, tower); return; }
  // late, with no creeps near: walk to the next enemy building
  if (late && !post.front) {
    const next = g.units.filter((u) => u.alive && (u.kind === "tower" || u.kind === "heart") && u.team !== h.team && !g.protectedNow(u)).sort((a, b) => D(a, h) - D(b, h))[0];
    if (next && allies.length >= 2) { if (D(h, next) < 700) attack(g, h, next); else move(g, h, next.x, next.y); return; }
  }
  // stand by the wave, out of enemy tower range
  let [x, y] = post.at;
  const tw = towerThreat(g, h, x, y);
  if (tw && alliedCreepsNear(g, h, tw.x, tw.y, tw.range + 50) < 2) { [x, y] = pointOn(LANES[h.lane], laneProgress(h.lane, x, y) - (h.team === 0 ? 0.06 : -0.06)); }
  move(g, h, x, y);
}

export { R_LEVELS, NEUTRAL, STRUCT };
