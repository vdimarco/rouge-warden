// The Rootfall simulation. One Game steps a whole match at 30 ticks a second.
// It has no DOM and no Math.random, so the same seed and the same orders always play the same match.
import { TICK, TEAMS, NEUTRAL, XP_TABLE, MAX_LEVEL, R_LEVELS, RULES, HERO_BY_ID, ITEM_BY_ID, BOOTS, CREEPS, NEUTRALS, CAMP_KINDS, TOWER, GUARD, HEART, WARD_LIFE, DIFFICULTY, armorMul, rankVal } from "./data.js";
import { buildMap, FOUNTAIN, HEARTWOOD, LANES, LANE_KEYS, CAMPS, towerSpots, RIVER, RIVER_HALF, distToSeg } from "./map.js";
import { rng } from "./rng.js";
import { think } from "./ai.js";

const STRUCT = new Set(["tower", "heart", "fountain"]);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const isStructure = (u) => STRUCT.has(u.kind);

export class Game {
  constructor({ seed = 1, picks, difficulty = "normal", player = -1, mapSeed = 7, keepEvents = true } = {}) {
    this.seed = seed; this.r = rng(seed); this.t = 0; this.tick = 0;
    this.diff = DIFFICULTY[difficulty] || DIFFICULTY.normal; this.difficulty = difficulty;
    this.keepEvents = keepEvents; this.events = [];
    this.map = buildMap(mapSeed); this.nav = this.map.nav;
    this.units = []; this.byId = new Map(); this.nextId = 1;
    this.projectiles = []; this.zones = []; this.feed = [];
    this.over = null; this.score = [0, 0]; this.nextWave = RULES.firstWave; this.waveNo = 0;
    this.camps = CAMPS.map((c, i) => ({ ...c, i, units: [], next: c.kind === "stag" ? 300 : 30 }));
    this.teamHeroes = [[], []];
    this.vision = [new Uint8Array(0), new Uint8Array(0)];
    // fountains, heartwoods, towers
    for (let t = 0; t < 2; t++) {
      const f = this.add({ kind: "fountain", team: t, x: FOUNTAIN[t][0], y: FOUNTAIN[t][1], r: 60, hp: 1e9, maxHp: 1e9, dmg: 160, range: 480, atkTime: 0.5, armor: 99, projectile: "bolt", projSpeed: 1600, vision: RULES.vision.fountain });
      f.invulnerable = true;
      this.add({ kind: "heart", team: t, x: HEARTWOOD[t][0], y: HEARTWOOD[t][1], r: HEART.r, hp: HEART.hp, maxHp: HEART.hp, armor: HEART.armor, regen: 0, vision: RULES.vision.heart });
    }
    for (const s of towerSpots()) {
      const st = s.tier === 3 ? GUARD : TOWER;
      this.add({ kind: "tower", team: s.team, lane: s.lane, tier: s.tier, x: s.at[0], y: s.at[1], r: st.r, hp: st.hp, maxHp: st.hp, dmg: st.dmg, range: st.range, atkTime: st.atkTime, armor: st.armor, projectile: st.projectile, projSpeed: st.projSpeed, gold: st.gold, xp: st.xp, vision: RULES.vision.tower });
    }
    // heroes
    const lanesFor = ["top", "mid", "bot", "top", "bot"];
    const counts = [0, 0];
    (picks || defaultPicks(seed)).forEach((p, i) => {
      const def = HERO_BY_ID[p.hero];
      const slot = counts[p.team]++;
      const [fx, fy] = FOUNTAIN[p.team];
      const h = this.add({
        kind: "hero", team: p.team, def, name: def.name, x: fx + (slot - 2) * 50 * (p.team ? -1 : 1), y: fy - (slot - 2) * 50 * (p.team ? -1 : 1), r: 26,
        hp: def.hp, maxHp: def.hp, mana: def.mana, maxMana: def.mana, dmg: def.dmg, range: def.range, atkTime: def.atkTime, armor: def.armor, speed: def.speed,
        projectile: def.projectile, projSpeed: def.projSpeed, vision: RULES.vision.hero,
      });
      Object.assign(h, {
        level: 1, xp: 0, gold: RULES.startGold, points: 1, ranks: [0, 0, 0, 0], cds: [0, 0, 0, 0], items: [null, null, null, null, null, null], itemCd: [0, 0, 0, 0, 0, 0],
        kills: 0, deaths: 0, assists: 0, lh: 0, dn: 0, streak: 0, respawn: 0, recall: null, recallCd: 0, hurtBy: new Map(), goldEarned: 0, dmgDealt: 0,
        lane: p.lane || lanesFor[slot % 5], bot: i !== player, player: i === player, slot, ai: { next: 0, mode: "lane" },
      });
      this.teamHeroes[p.team].push(h);
    });
    this.heroes = this.units.filter((u) => u.kind === "hero");
    for (const h of this.heroes) { this.recalc(h); h.hp = h.maxHp; h.mana = h.maxMana; }
    this.playerHero = this.heroes.find((h) => h.player) || null;
  }

  add(o) {
    const u = {
      id: this.nextId++, kind: o.kind, team: o.team, x: o.x, y: o.y, px: o.x, py: o.y, r: o.r || 24,
      hp: o.hp, maxHp: o.maxHp || o.hp, mana: o.mana || 0, maxMana: o.maxMana || 0, regen: o.regen || 0, manaRegen: 0,
      baseDmg: o.dmg || 0, dmg: o.dmg || 0, range: o.range || 0, baseAtkTime: o.atkTime || 1, atkTime: o.atkTime || 1, baseArmor: o.armor || 0, armor: o.armor || 0,
      mres: 0, baseSpeed: o.speed || 0, speed: o.speed || 0, projectile: o.projectile || null, projSpeed: o.projSpeed || 1000, vision: o.vision || 0,
      alive: true, facing: o.team === 1 ? Math.PI * 0.75 : -Math.PI * 0.25, buffs: [], order: null, path: null, pathFor: null, pathT: 0,
      atk: null, atkCd: 0, cast: null, dash: null, target: null, moving: false, hitT: -9, castT: -9, atkT: -9, seen: [o.team === 0 || o.team === NEUTRAL, o.team === 1 || o.team === NEUTRAL],
      shield: 0, spellAmp: 0, lifesteal: 0, reflect: 0,
    };
    for (const k of ["lane", "tier", "gold", "xp", "name", "def", "sub", "camp", "home"]) if (o[k] !== undefined) u[k] = o[k];
    this.units.push(u); this.byId.set(u.id, u);
    return u;
  }

  emit(e) { this.events.push(e); }

  // ---------------------------------------------------------------- orders
  // A player's or a bot's command for a hero. Orders are plain objects, so a list of them replays a match.
  order(h, o) {
    if (!h || h.kind !== "hero" || this.over) return false;
    switch (o.type) {
      case "level": return this.levelSkill(h, o.slot);
      case "buy": return this.buy(h, o.item);
      case "sell": return this.sell(h, o.slot);
      case "use": return this.useItem(h, o.slot, o.x, o.y);
    }
    if (!h.alive) return false;
    if (o.type === "recall") {
      if (h.recallCd > 0 || this.stunned(h)) return false;
      h.order = null; h.atk = null; h.path = null; h.cast = null; h.recall = { t: RULES.recallTime }; this.emit({ t: "recall", id: h.id, x: h.x, y: h.y });
      return true;
    }
    if (o.type === "cast") return this.tryCast(h, o);
    if (h.recall) { h.recall = null; this.emit({ t: "recallStop", id: h.id }); }
    if (h.cast && h.cast.t > 0) h.cast = null;
    if (o.type === "stop") { h.order = null; h.atk = null; h.path = null; return true; }
    if (o.type === "hold") { h.order = { type: "hold" }; h.atk = null; h.path = null; return true; }
    if (o.type === "attack") {
      const t = this.byId.get(o.id);
      if (!t || !t.alive || !this.canAttack(h, t)) return false;
      h.order = { type: "attack", id: t.id }; h.atk = null; h.path = null; return true;
    }
    if (o.type === "move" || o.type === "amove") {
      h.order = { type: o.type, x: clamp(o.x, 40, 3960), y: clamp(o.y, 40, 3960) }; h.atk = null; h.path = null; return true;
    }
    if (o.type === "dir") { // touch and gamepad: walk in a direction
      h.order = { type: "move", x: clamp(h.x + o.dx * 140, 40, 3960), y: clamp(h.y + o.dy * 140, 40, 3960), dir: true }; h.atk = null; h.path = null; return true;
    }
    return false;
  }

  canAttack(a, t) {
    if (!t.alive || t.kind === "fountain") return false;
    if (t.team === a.team) return t.kind === "creep" && t.hp < t.maxHp * 0.5; // a deny
    return t.seen[a.team];
  }

  levelSkill(h, slot) {
    if (h.points <= 0 || slot < 0 || slot > 3) return false;
    const cap = slot === 3 ? R_LEVELS.filter((l) => h.level >= l).length : Math.min(4, Math.ceil(h.level / 2));
    if (h.ranks[slot] >= cap) return false;
    h.ranks[slot]++; h.points--; this.emit({ t: "skill", id: h.id, slot });
    return true;
  }

  atFountain(h) { const f = FOUNTAIN[h.team]; return Math.hypot(h.x - f[0], h.y - f[1]) < RULES.fountainRadius; }

  buy(h, id) {
    const it = ITEM_BY_ID[id];
    if (!it) return false;
    if (!this.atFountain(h) && h.alive) return "far";
    if (!this.atFountain(h) && !h.alive) { /* dead heroes shop from the fountain */ }
    if (h.gold < it.cost) return "gold";
    const free = h.items.indexOf(null);
    if (free < 0) return "full";
    h.gold -= it.cost; h.items[free] = id; this.recalc(h);
    this.emit({ t: "buy", id: h.id, item: id });
    return true;
  }
  sell(h, slot) {
    const id = h.items[slot]; if (!id) return false;
    if (!this.atFountain(h) && h.alive) return "far";
    h.gold += Math.floor(ITEM_BY_ID[id].cost / 2); h.items[slot] = null; this.recalc(h);
    this.emit({ t: "sell", id: h.id, item: id });
    return true;
  }
  useItem(h, slot, x, y) {
    const id = h.items[slot]; if (!id || !h.alive) return false;
    const it = ITEM_BY_ID[id]; if (!it.use || this.stunned(h)) return false;
    if (it.use === "flask") { this.buff(h, { type: "regenItem", t: it.dur, per: it.heal / it.dur }); }
    else if (it.use === "bluemoss") { this.buff(h, { type: "manaItem", t: it.dur, per: it.mana / it.dur }); }
    else if (it.use === "ward") {
      let tx = x ?? h.x, ty = y ?? h.y; const d = Math.hypot(tx - h.x, ty - h.y);
      if (d > 500) { tx = h.x + (tx - h.x) / d * 500; ty = h.y + (ty - h.y) / d * 500; }
      [tx, ty] = this.nav.nearestFree(tx, ty);
      const w = this.add({ kind: "ward", team: h.team, x: tx, y: ty, r: 14, hp: 60, maxHp: 60, vision: RULES.vision.ward });
      w.life = WARD_LIFE;
    }
    h.items[slot] = null; this.recalc(h);
    this.emit({ t: "use", id: h.id, item: id, x: h.x, y: h.y });
    return true;
  }

  // ---------------------------------------------------------------- stats
  recalc(h) {
    const d = h.def, L = h.level - 1;
    let hp = d.hp + d.hpL * L, mana = d.mana + d.manaL * L, dmg = d.dmg + d.dmgL * L, armor = d.armor + d.armorL * L;
    let regen = d.regen + 0.12 * L, manaRegen = d.manaRegen + 0.08 * L, atkSpeed = 0, boots = 0, spell = 0, ls = 0, reflect = 0, mres = 0, range = d.range, haste = 0, slow = 0;
    for (const id of h.items) {
      if (!id) continue; const it = ITEM_BY_ID[id];
      hp += it.hp || 0; mana += it.mana || 0; dmg += it.dmg || 0; armor += it.armor || 0; regen += it.regen || 0; manaRegen += it.manaRegen || 0;
      atkSpeed += it.atkSpeed || 0; spell += it.spell || 0; ls += it.lifesteal || 0; reflect += it.reflect || 0; mres = 1 - (1 - mres) * (1 - (it.mres || 0));
      if (BOOTS.has(id)) boots = Math.max(boots, it.speed); else if (it.speed) boots += it.speed;
    }
    for (const b of h.buffs) {
      if (b.type === "armor") armor += b.amt;
      else if (b.type === "atkSpeed") atkSpeed += b.amt;
      else if (b.type === "range") range += b.amt;
      else if (b.type === "haste") haste = Math.max(haste, b.amt);
      else if (b.type === "slow") slow = Math.max(slow, b.amt);
      else if (b.type === "lifesteal") ls += b.amt;
      else if (b.type === "dmgBuff") dmg += b.amt;
      else if (b.type === "blessing") { dmg *= 1.15; regen += 6; manaRegen += 3; }
    }
    if (h.inRiver) slow = Math.max(slow, 0.1);
    const ratio = h.maxHp ? h.hp / h.maxHp : 1, mratio = h.maxMana ? h.mana / h.maxMana : 1;
    if (hp !== h.maxHp) { h.maxHp = hp; h.hp = Math.min(hp, Math.max(1, ratio * hp)); }
    if (mana !== h.maxMana) { h.maxMana = mana; h.mana = mratio * mana; }
    h.dmg = dmg; h.armor = armor; h.regen = regen; h.manaRegen = manaRegen; h.range = range;
    h.atkTime = d.atkTime / (1 + atkSpeed); h.spellAmp = spell; h.lifesteal = ls; h.reflect = reflect;
    h.mres = 1 - (1 - RULES.heroMagicResist) * (1 - mres);
    h.speed = (d.speed + boots) * (1 + haste) * (1 - slow);
  }
  recalcSimple(u) {
    let slow = 0, armor = u.baseArmor, dmg = u.baseDmg;
    for (const b of u.buffs) { if (b.type === "slow") slow = Math.max(slow, b.amt); else if (b.type === "armor") armor += b.amt; }
    u.speed = u.baseSpeed * (1 - slow); u.armor = armor; u.dmg = dmg;
  }

  buff(u, b) {
    // the same kind from the same source refreshes instead of stacking
    const same = u.buffs.find((x) => x.type === b.type && x.src === b.src && x.type !== "mark");
    if (same) { Object.assign(same, b, { t: Math.max(same.t, b.t) }); }
    else u.buffs.push({ ...b });
    if (b.type === "stun" || b.type === "root") { u.dash = null; if (b.type === "stun") { u.cast = null; u.atk = null; if (u.recall) { u.recall = null; this.emit({ t: "recallStop", id: u.id }); } } }
    if (b.type === "shield") u.shield = Math.max(u.shield, b.amt);
    if (u.kind === "hero") this.recalc(u); else this.recalcSimple(u);
  }
  has(u, type) { for (const b of u.buffs) if (b.type === type) return b; return null; }
  stunned(u) { return !!this.has(u, "stun"); }
  rooted(u) { return !!(this.has(u, "root") || this.has(u, "stun")); }

  // ---------------------------------------------------------------- damage
  protectedNow(t) {
    if (t.kind === "fountain") return true;
    if (t.kind === "tower") {
      if (t.tier === 1) return false;
      if (t.tier === 2) return this.units.some((u) => u.alive && u.kind === "tower" && u.team === t.team && u.lane === t.lane && u.tier === 1);
      if (t.tier === 3) return !this.units.some((u) => u.kind === "tower" && u.team === t.team && u.tier === 2 && !u.alive);
    }
    if (t.kind === "heart") return this.units.some((u) => u.alive && u.kind === "tower" && u.team === t.team && u.tier === 3);
    return false;
  }

  owner(src) { if (!src) return null; return src.kind === "hero" ? src : null; }

  damage(src, t, amount, type = "magic", o = {}) {
    if (!t.alive || amount <= 0) return 0;
    if (isStructure(t)) {
      if (type !== "phys") return 0;
      if (this.protectedNow(t)) { this.emit({ t: "shield", id: t.id, x: t.x, y: t.y }); return 0; }
      if (src && src.kind === "creep") amount *= 0.6; // creeps chip slowly; heroes push
    }
    let a = amount;
    if (type === "phys") a *= armorMul(t.armor);
    else if (type === "magic") { a *= 1 + (src && src.spellAmp ? src.spellAmp : 0); a *= 1 - (t.mres || 0); }
    if (t.shield > 0) { const s = Math.min(t.shield, a); t.shield -= s; a -= s; const sb = this.has(t, "shield"); if (sb) sb.amt = t.shield; }
    t.hp -= a; t.hitT = this.t;
    if (src && src.kind === "hero") { src.dmgDealt += a; }
    if (t.kind === "hero" && src) { const ow = this.owner(src); if (ow && ow.team !== t.team) t.hurtBy.set(ow.id, this.t); }
    if (o.attack && src && src.lifesteal > 0 && !isStructure(t)) src.hp = Math.min(src.maxHp, src.hp + a * src.lifesteal);
    if (o.attack && t.reflect > 0 && src && src.alive && !o.reflected && dist(src, t) < 260) this.damage(t, src, amount * t.reflect, "pure", { reflected: true });
    if (t.kind === "neutral" && src && t.team !== src.team) { if (!t.aggro || !this.byId.get(t.aggro)?.alive) t.aggro = src.id; }
    this.emit({ t: "hit", id: t.id, src: src ? src.id : 0, x: t.x, y: t.y, amt: Math.round(a), type, attack: !!o.attack, team: t.team });
    if (t.hp <= 0) this.kill(t, src);
    return a;
  }

  heal(t, amt) { if (!t.alive) return; t.hp = Math.min(t.maxHp, t.hp + amt); }

  giveGold(h, g, reason, at) { if (!h) return; g = Math.round(g * (h.bot ? this.diff.goldMul : 1)); h.gold += g; h.goldEarned += g; this.emit({ t: "gold", id: h.id, amt: g, reason, x: at ? at.x : h.x, y: at ? at.y : h.y }); }
  giveXp(h, xp) {
    if (!h || h.level >= MAX_LEVEL) return;
    h.xp += xp;
    while (h.level < MAX_LEVEL && h.xp >= XP_TABLE[h.level]) { h.level++; h.points++; this.recalc(h); this.emit({ t: "level", id: h.id, level: h.level, x: h.x, y: h.y }); }
  }
  heroesNear(team, x, y, rad) { return this.teamHeroes[team].filter((h) => h.alive && Math.hypot(h.x - x, h.y - y) <= rad); }

  kill(t, src) {
    t.alive = false; t.hp = 0; t.deathT = this.t;
    t.atk = null; t.cast = null; t.dash = null; t.order = null; t.path = null; t.recall = null;
    const killer = this.owner(src);
    const foes = t.team === NEUTRAL ? (src ? src.team : -1) : 1 - t.team;
    this.emit({ t: "death", id: t.id, kind: t.kind, x: t.x, y: t.y, team: t.team, src: src ? src.id : 0 });
    if (t.kind === "creep" || t.kind === "neutral") {
      if (killer && killer.team !== t.team) { killer.lh++; this.giveGold(killer, t.gold, "lh", t); }
      if (killer && killer.team === t.team) { killer.dn++; this.emit({ t: "deny", id: killer.id, x: t.x, y: t.y }); }
      if (foes === 0 || foes === 1) {
        const near = this.heroesNear(foes, t.x, t.y, RULES.xpRadius);
        const xp = killer && killer.team === t.team ? t.xp * 0.5 : t.xp;
        for (const h of near) this.giveXp(h, xp / near.length);
      }
      if (t.sub === "stag" && src) this.stagDown(src.team);
    } else if (t.kind === "hero") {
      t.deaths++; t.streak = 0; t.respawn = RULES.respawnBase + RULES.respawnPerLevel * t.level;
      t.buffs = []; t.shield = 0;
      const assist = [...t.hurtBy.entries()].filter(([id, at]) => this.t - at < 12 && (!killer || id !== killer.id)).map(([id]) => this.byId.get(id)).filter((h) => h && h.team !== t.team);
      const bounty = RULES.heroBounty + RULES.heroBountyPerLevel * t.level + Math.min(200, Math.max(0, (t.killStreakAtDeath || 0)));
      if (killer && killer.team !== t.team) {
        killer.kills++; killer.streak++; t.killStreakAtDeath = 0; killer.killStreakAtDeath = Math.max(0, killer.streak - 2) * 40;
        this.giveGold(killer, bounty, "kill", t);
      }
      for (const a of assist) { a.assists++; this.giveGold(a, Math.round((bounty * 0.5) / Math.max(1, assist.length)), "assist", t); }
      const near = this.heroesNear(1 - t.team, t.x, t.y, RULES.xpRadius);
      const xp = RULES.heroXp + RULES.heroXpPerLevel * t.level;
      for (const h of near) this.giveXp(h, xp / Math.max(1, near.length));
      if (killer && killer.team !== t.team) this.score[killer.team]++; else this.score[1 - t.team]++;
      t.hurtBy.clear();
      const entry = { at: this.t, kind: "kill", killer: killer ? killer.id : 0, victim: t.id, team: 1 - t.team, by: src ? src.kind : "" };
      this.feed.push(entry); this.emit({ t: "kill", ...entry });
    } else if (t.kind === "tower") {
      for (const h of this.teamHeroes[1 - t.team]) this.giveGold(h, t.gold, "tower", t);
      for (const h of this.heroesNear(1 - t.team, t.x, t.y, RULES.xpRadius)) this.giveXp(h, t.xp);
      const entry = { at: this.t, kind: "tower", team: 1 - t.team, lane: t.lane, tier: t.tier, victim: t.id };
      this.feed.push(entry); this.emit({ t: "towerDown", ...entry, x: t.x, y: t.y });
    } else if (t.kind === "heart") {
      this.over = { winner: 1 - t.team, t: this.t, tick: this.tick };
      this.emit({ t: "over", winner: 1 - t.team, x: t.x, y: t.y });
    } else if (t.kind === "ward") {
      if (killer && killer.team !== t.team) this.giveGold(killer, 50, "ward", t);
    }
  }

  stagDown(team) {
    if (team !== 0 && team !== 1) return;
    for (const h of this.teamHeroes[team]) if (h.alive) { this.giveGold(h, RULES.stagGold, "stag"); this.buff(h, { type: "blessing", t: RULES.stagBuff, src: "stag" }); }
    const entry = { at: this.t, kind: "stag", team };
    this.feed.push(entry); this.emit({ t: "stag", team });
  }

  // ---------------------------------------------------------------- casting
  tryCast(h, o) {
    const slot = o.slot, ab = h.def.abilities[slot], rank = h.ranks[slot];
    if (!ab || rank <= 0 || h.cds[slot] > 0 || this.stunned(h) || (h.cast && h.cast.t > 0)) return false;
    const mana = rankVal(ab.mana, rank);
    if (h.mana < mana) { this.emit({ t: "nomana", id: h.id }); return false; }
    if (h.recall) { h.recall = null; this.emit({ t: "recallStop", id: h.id }); }
    let x = o.x ?? h.x + Math.cos(h.facing) * 300, y = o.y ?? h.y + Math.sin(h.facing) * 300;
    let target = null;
    if (ab.kind === "unit" || ab.kind === "mark" || ab.kind === "leap") {
      target = o.id ? this.byId.get(o.id) : null;
      if (!target || !target.alive || target.team === h.team || !target.seen[h.team] || isStructure(target)) target = this.nearestEnemy(h, x, y, ab.kind === "leap" ? 380 : 420, (u) => !isStructure(u) && u.kind !== "ward");
      if (!target) return false;
    }
    if (ab.kind === "ally") {
      target = this.teamHeroes[h.team].filter((a) => a.alive && Math.hypot(a.x - x, a.y - y) < 400).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0] || h;
    }
    h.order = null; h.atk = null; h.path = null;
    h.cast = { slot, x, y, id: target ? target.id : 0, t: -1, rank };
    return true;
  }

  nearestEnemy(h, x, y, rad, filter) {
    let best = null, bd = rad;
    for (const u of this.units) {
      if (!u.alive || u.team === h.team || !u.seen[h.team] || u.kind === "fountain") continue;
      if (filter && !filter(u)) continue;
      const d = Math.hypot(u.x - x, u.y - y) - u.r;
      if (d < bd || (best && u.kind === "hero" && best.kind !== "hero" && d < bd + 150)) { bd = d; best = u; }
    }
    return best;
  }

  castRange(h, ab) { return ab.kind === "line" || ab.kind === "cone" || ab.kind === "nova" || ab.kind === "buff" || ab.kind === "blink" || ab.kind === "dash" ? Infinity : (ab.range || 0); }

  stepCast(h, dt) {
    const c = h.cast, ab = h.def.abilities[c.slot];
    const target = c.id ? this.byId.get(c.id) : null;
    if (c.id && (!target || !target.alive)) { h.cast = null; return; }
    if (target) { c.x = target.x; c.y = target.y; }
    if (c.t < 0) {
      // walk into range first
      const range = this.castRange(h, ab), d = Math.hypot(c.x - h.x, c.y - h.y) - (target ? target.r : 0);
      if (d > range) { if (!this.rooted(h)) this.moveToward(h, c.x, c.y, dt); return; }
      c.t = ab.cast; h.castT = this.t; h.castSlot = c.slot; h.facing = Math.atan2(c.y - h.y, c.x - h.x);
      this.emit({ t: "windup", id: h.id, slot: c.slot, fx: ab.fx, x: c.x, y: c.y, dur: ab.cast });
    }
    c.t -= dt;
    if (c.t > 0) return;
    // release
    const rank = h.ranks[c.slot]; h.mana -= rankVal(ab.mana, rank); h.cds[c.slot] = rankVal(ab.cd, rank);
    h.cast = null;
    this.release(h, ab, rank, c.x, c.y, target);
  }

  release(h, ab, rank, x, y, target) {
    let ang = Math.atan2(y - h.y, x - h.x); if (!Number.isFinite(ang)) ang = h.facing;
    h.facing = ang;
    this.emit({ t: "cast", id: h.id, ab: ab.id, fx: ab.fx, kind: ab.kind, x: h.x, y: h.y, tx: x, ty: y, ang, team: h.team });
    const hitOpts = { ab, rank };
    switch (ab.kind) {
      case "line":
        this.projectiles.push({ kind: "line", fx: ab.fx, src: h.id, team: h.team, x: h.x, y: h.y, dx: Math.cos(ang), dy: Math.sin(ang), speed: ab.speed, left: ab.range, width: ab.width, pierce: !!ab.pierce, hit: new Set(), ab, rank });
        break;
      case "cone":
        for (const u of this.enemiesIn(h, h.x, h.y, ab.range)) {
          let da = Math.atan2(u.y - h.y, u.x - h.x) - ang; da = Math.atan2(Math.sin(da), Math.cos(da));
          if (Math.abs(da) <= ab.angle / 2 + 0.15) this.applyHit(h, u, hitOpts);
        }
        break;
      case "nova":
        if (ab.ally) {
          for (const a of this.teamHeroes[h.team]) {
            if (!a.alive || Math.hypot(a.x - h.x, a.y - h.y) > ab.radius) continue;
            if (ab.haste) this.buff(a, { type: "haste", amt: rankVal(ab.haste, rank), t: ab.dur, src: ab.id });
            if (ab.hot) this.buff(a, { type: "hot", per: rankVal(ab.hot, rank) / ab.dur, t: ab.dur, src: ab.id });
          }
        } else for (const u of this.enemiesIn(h, h.x, h.y, ab.radius)) this.applyHit(h, u, hitOpts);
        break;
      case "circle": {
        const d = Math.hypot(x - h.x, y - h.y); if (d > ab.range) { x = h.x + (x - h.x) / d * ab.range; y = h.y + (y - h.y) / d * ab.range; }
        this.zones.push({ kind: "burst", fx: ab.fx, src: h.id, team: h.team, x, y, radius: ab.radius, t: ab.delay, total: ab.delay, ab, rank });
        break;
      }
      case "field": {
        const d = Math.hypot(x - h.x, y - h.y); if (d > ab.range) { x = h.x + (x - h.x) / d * ab.range; y = h.y + (y - h.y) / d * ab.range; }
        this.zones.push({ kind: "field", fx: ab.fx, src: h.id, team: h.team, x, y, radius: ab.radius, t: ab.dur, total: ab.dur, ab, rank });
        break;
      }
      case "buff":
        if (ab.shield) this.buff(h, { type: "shield", amt: rankVal(ab.shield, rank), t: ab.dur, src: ab.id });
        if (ab.armorBuff) this.buff(h, { type: "armor", amt: rankVal(ab.armorBuff, rank), t: ab.dur, src: ab.id });
        if (ab.atkSpeed) this.buff(h, { type: "atkSpeed", amt: rankVal(ab.atkSpeed, rank), t: ab.dur, src: ab.id });
        if (ab.rangeBuff) this.buff(h, { type: "range", amt: ab.rangeBuff, t: ab.dur, src: ab.id });
        if (ab.lifesteal) this.buff(h, { type: "lifesteal", amt: rankVal(ab.lifesteal, rank), t: ab.dur, src: ab.id });
        if (ab.dmgBuff) this.buff(h, { type: "dmgBuff", amt: rankVal(ab.dmgBuff, rank), t: ab.dur, src: ab.id });
        if (ab.invis) {
          const t = rankVal(ab.invis, rank);
          this.buff(h, { type: "invis", t, src: ab.id });
          this.buff(h, { type: "haste", amt: rankVal(ab.haste, rank), t, src: ab.id });
          this.buff(h, { type: "ambush", amt: rankVal(ab.ambush, rank), t: t + 0.5, src: ab.id });
        }
        break;
      case "dash": case "blink": {
        let d = Math.hypot(x - h.x, y - h.y); const want = Math.min(ab.range, Math.max(d, ab.kind === "dash" ? ab.range * 0.6 : 0));
        if (d < 1) { x = h.x + Math.cos(ang); y = h.y + Math.sin(ang); d = 1; }
        let tx = h.x + (x - h.x) / d * want, ty = h.y + (y - h.y) / d * want;
        tx = clamp(tx, 60, 3940); ty = clamp(ty, 60, 3940);
        if (ab.kind === "blink") {
          [tx, ty] = this.nav.nearestFree(tx, ty);
          this.emit({ t: "blink", id: h.id, x: h.x, y: h.y, tx, ty });
          h.x = h.px = tx; h.y = h.py = ty;
        } else {
          h.dash = { tx, ty, speed: 1500, hit: new Set(), ab, rank };
        }
        break;
      }
      case "unit":
        this.projectiles.push({ kind: "home", fx: ab.fx, src: h.id, team: h.team, x: h.x, y: h.y, target: target.id, speed: ab.speed, ab, rank });
        break;
      case "ally":
        if (ab.heal) { this.heal(target, rankVal(ab.heal, rank)); this.emit({ t: "heal", id: target.id, x: target.x, y: target.y, amt: rankVal(ab.heal, rank) }); }
        break;
      case "leap": {
        const back = Math.atan2(target.y - h.y, target.x - h.x);
        let [tx, ty] = this.nav.nearestFree(target.x + Math.cos(back) * (target.r + 30), target.y + Math.sin(back) * (target.r + 30));
        this.emit({ t: "blink", id: h.id, x: h.x, y: h.y, tx, ty });
        h.x = h.px = tx; h.y = h.py = ty; h.facing = back + Math.PI;
        this.buff(target, { type: "slow", amt: rankVal(ab.slow, rank), t: ab.slowT, src: ab.id });
        if (target.team !== h.team) h.order = { type: "attack", id: target.id };
        break;
      }
      case "mark":
        this.buff(target, { type: "mark", t: ab.delay, dmg: rankVal(ab.dmg, rank), missing: ab.missing, src: h.id });
        break;
    }
  }

  enemiesIn(h, x, y, rad) {
    const out = [];
    for (const u of this.units) {
      if (!u.alive || u.team === h.team || isStructure(u) || u.kind === "ward") continue;
      if (Math.hypot(u.x - x, u.y - y) <= rad + u.r) out.push(u);
    }
    return out;
  }

  applyHit(src, u, { ab, rank }) {
    if (!u.alive) return;
    if (ab.dmg) this.damage(src, u, rankVal(ab.dmg, rank), "magic");
    if (!u.alive) return;
    if (ab.slow) this.buff(u, { type: "slow", amt: rankVal(ab.slow, rank), t: ab.slowT || 2, src: ab.id });
    if (ab.root) this.buff(u, { type: "root", t: rankVal(ab.root, rank), src: ab.id });
    if (ab.stun) this.buff(u, { type: "stun", t: rankVal(ab.stun, rank), src: ab.id });
    if (ab.push) {
      const a = Math.atan2(u.y - src.y, u.x - src.x);
      let tx = u.x + Math.cos(a) * ab.push, ty = u.y + Math.sin(a) * ab.push;
      if (!this.nav.free(tx, ty)) [tx, ty] = this.nav.nearestFree(tx, ty);
      u.dash = { tx, ty, speed: 1200, push: true };
    }
    this.emit({ t: "spellHit", id: u.id, fx: ab.fx, x: u.x, y: u.y });
  }

  // ---------------------------------------------------------------- movement
  moveToward(u, x, y, dt) {
    if (this.rooted(u)) return;
    // path when the straight way is blocked
    const now = this.t;
    if (!u.path || !u.pathFor || Math.hypot(u.pathFor[0] - x, u.pathFor[1] - y) > 120 || now - u.pathT > 1.5) {
      u.path = this.nav.clear(u.x, u.y, x, y) ? [[x, y]] : this.nav.path(u.x, u.y, x, y);
      u.pathFor = [x, y]; u.pathT = now;
    }
    let step = u.speed * dt;
    while (step > 0 && u.path.length) {
      const [wx, wy] = u.path.length === 1 ? [x, y] : u.path[0];
      const d = Math.hypot(wx - u.x, wy - u.y);
      if (d < 1) { u.path.shift(); continue; }
      const k = Math.min(1, step / d);
      this.slide(u, u.x + (wx - u.x) * k, u.y + (wy - u.y) * k);
      u.facing = Math.atan2(wy - u.y, wx - u.x) || u.facing;
      step -= d;
      if (k >= 1) { if (u.path.length > 1) u.path.shift(); else break; }
    }
    u.moving = true;
  }
  slide(u, nx, ny) {
    if (this.nav.free(nx, ny)) { u.x = nx; u.y = ny; return; }
    if (this.nav.free(nx, u.y)) { u.x = nx; return; }
    if (this.nav.free(u.x, ny)) { u.y = ny; return; }
  }

  inRange(a, t, extra = 0) { return Math.hypot(t.x - a.x, t.y - a.y) <= a.range + t.r + a.r * 0.5 + extra; }

  // one attack cycle: wind-up, release, recovery
  stepAttack(u, t, dt) {
    if (!t || !t.alive) { u.atk = null; return false; }
    if (!this.inRange(u, t, u.atk && u.atk.wind > 0 ? 60 : 0)) {
      u.atk = null;
      if (u.kind === "tower" || u.kind === "fountain") return false;
      if (u.order && u.order.type === "hold") return false;
      this.moveToward(u, t.x, t.y, dt); return true;
    }
    u.facing = Math.atan2(t.y - u.y, t.x - u.x);
    if (!u.atk) {
      if (u.atkCd > 0) return true;
      const point = Math.max(0.12, u.atkTime * (u.kind === "hero" ? 0.3 : 0.35));
      u.atk = { id: t.id, wind: point, total: point }; u.atkT = this.t;
      return true;
    }
    u.atk.wind -= dt;
    if (u.atk.wind > 0) return true;
    // release
    u.atkCd = u.atkTime; u.atk = null;
    const inv = this.has(u, "invis"); if (inv) { u.buffs = u.buffs.filter((b) => b.type !== "invis" && !(b.type === "haste" && b.src === "duskveil")); if (u.kind === "hero") this.recalc(u); }
    let bonus = 0; const amb = this.has(u, "ambush"); if (amb) { bonus = amb.amt; u.buffs = u.buffs.filter((b) => b !== amb); }
    const dmg = u.dmg + bonus;
    if (u.projectile) this.projectiles.push({ kind: "attack", fx: u.projectile, src: u.id, team: u.team, x: u.x, y: u.y - (u.kind === "tower" ? 60 : 0), target: t.id, speed: u.projSpeed, dmg });
    else this.damage(u, t, dmg, "phys", { attack: true });
    this.emit({ t: "attack", id: u.id, tgt: t.id, x: u.x, y: u.y, melee: !u.projectile, kind: u.kind });
    // drawing tower and creep attention: hitting a hero near enemy creeps or towers makes them turn on you
    if (u.kind === "hero" && t.kind === "hero") this.drawAggro(u, t);
    return true;
  }
  drawAggro(attacker, victim) {
    for (const v of this.units) {
      if (!v.alive || v.team !== victim.team) continue;
      if (v.kind === "creep" && Math.hypot(v.x - victim.x, v.y - victim.y) < 500) { v.target = attacker.id; v.lockT = this.t + 2; }
      if (v.kind === "tower" && Math.hypot(v.x - attacker.x, v.y - attacker.y) < v.range + 30) { v.target = attacker.id; v.lockT = this.t + 3; }
    }
  }

  // ---------------------------------------------------------------- the tick
  step() {
    if (this.over) return;
    if (!this.keepEvents) this.events.length = 0;
    const dt = TICK; this.t += dt; this.tick++;
    for (const u of this.units) { u.px = u.x; u.py = u.y; u.moving = false; }
    this.spawnWaves(); this.spawnCamps();
    this.updateVision();
    for (const h of this.heroes) if (h.bot && h.alive && this.t >= h.ai.next) { h.ai.next = this.t + this.diff.think * (0.85 + this.r() * 0.3); think(this, h); }
    if (this.onOrders) this.onOrders(this);
    for (const u of this.units) {
      if (!u.alive) { if (u.kind === "hero") this.stepDead(u, dt); continue; }
      this.stepBuffs(u, dt);
      if (!u.alive) continue;
      u.atkCd -= dt;
      if (u.dash) { this.stepDash(u, dt); continue; }
      if (this.stunned(u)) continue;
      switch (u.kind) {
        case "hero": this.stepHero(u, dt); break;
        case "creep": this.stepCreep(u, dt); break;
        case "neutral": this.stepNeutral(u, dt); break;
        case "tower": case "fountain": this.stepTower(u, dt); break;
        case "ward": u.life -= dt; if (u.life <= 0) { u.alive = false; } break;
      }
    }
    this.stepProjectiles(dt); this.stepZones(dt); this.separate();
    // remove the dead that are not heroes or structures (structures stay as ruins)
    if (this.tick % 15 === 0) {
      const keep = [];
      for (const u of this.units) { if (u.alive || u.kind === "hero" || isStructure(u) || this.t - (u.deathT || 0) < 2) keep.push(u); else this.byId.delete(u.id); }
      this.units = keep;
    }
  }

  stepDead(h, dt) {
    h.respawn -= dt;
    for (let i = 0; i < 4; i++) h.cds[i] = Math.max(0, h.cds[i] - dt);
    h.recallCd = Math.max(0, h.recallCd - dt);
    if (h.respawn <= 0) {
      const [fx, fy] = FOUNTAIN[h.team];
      h.alive = true; h.x = h.px = fx; h.y = h.py = fy; this.recalc(h); h.hp = h.maxHp; h.mana = h.maxMana; h.order = null; h.ai.mode = "lane";
      this.emit({ t: "respawn", id: h.id, x: fx, y: fy });
    }
  }

  stepBuffs(u, dt) {
    let changed = false;
    for (const b of u.buffs) {
      b.t -= dt;
      if (b.type === "hot") this.heal(u, b.per * dt);
      else if (b.type === "regenItem") this.heal(u, b.per * dt);
      else if (b.type === "manaItem") u.mana = Math.min(u.maxMana, u.mana + b.per * dt);
      if (b.t <= 0) {
        changed = true;
        if (b.type === "mark") { const src = this.byId.get(b.src); const amt = b.dmg + (u.maxHp - u.hp) * b.missing; this.emit({ t: "markBurst", id: u.id, x: u.x, y: u.y }); this.damage(src || null, u, amt, "magic"); }
        if (b.type === "shield") u.shield = 0;
      }
    }
    if (changed) { u.buffs = u.buffs.filter((b) => b.t > 0); if (u.kind === "hero") this.recalc(u); else this.recalcSimple(u); }
    if (!u.alive) return;
    if (u.kind === "hero") {
      const inRiver = distToSeg(u.x, u.y, RIVER[0][0], RIVER[0][1], RIVER[1][0], RIVER[1][1]) < RIVER_HALF;
      if (inRiver !== !!u.inRiver) { u.inRiver = inRiver; this.recalc(u); }
      this.heal(u, u.regen * dt); u.mana = Math.min(u.maxMana, u.mana + u.manaRegen * dt);
      for (let i = 0; i < 4; i++) u.cds[i] = Math.max(0, u.cds[i] - dt);
      u.recallCd = Math.max(0, u.recallCd - dt);
      u.gold += RULES.passiveGold * dt * (u.bot ? this.diff.goldMul : 1); u.goldEarned += RULES.passiveGold * dt;
      if (this.atFountain(u)) { this.heal(u, u.maxHp * RULES.fountainHeal * dt); u.mana = Math.min(u.maxMana, u.mana + u.maxMana * RULES.fountainManaHeal * dt); }
    }
  }

  stepDash(u, dt) {
    const d = u.dash, dx = d.tx - u.x, dy = d.ty - u.y, len = Math.hypot(dx, dy), step = d.speed * dt;
    if (len <= step) { this.slide(u, d.tx, d.ty); u.dash = null; }
    else { this.slide(u, u.x + dx / len * step, u.y + dy / len * step); if (!d.push) u.facing = Math.atan2(dy, dx); }
    if (!d.push && Math.hypot(u.x - u.px, u.y - u.py) < step * 0.2) u.dash = null; // blocked by trees
    if (d.ab && d.ab.hitPath) for (const e of this.enemiesIn(u, u.x, u.y, 90)) { if (d.hit.has(e.id)) continue; d.hit.add(e.id); this.applyHit(u, e, d); }
    u.moving = true;
  }

  stepHero(h, dt) {
    if (h.recall) {
      h.recall.t -= dt;
      if (h.recall.t <= 0) {
        const [fx, fy] = FOUNTAIN[h.team]; this.emit({ t: "recallDone", id: h.id, x: h.x, y: h.y, tx: fx, ty: fy });
        h.x = h.px = fx; h.y = h.py = fy; h.recall = null; h.recallCd = RULES.recallCooldown;
      }
      return;
    }
    if (h.cast) { this.stepCast(h, dt); return; }
    const o = h.order;
    if (!o) { this.autoAttack(h, dt, 0); return; }
    if (o.type === "hold") { this.autoAttack(h, dt, 0, true); return; }
    if (o.type === "attack") {
      const t = this.byId.get(o.id);
      if (!t || !t.alive || !this.canAttack(h, t)) { h.order = null; h.atk = null; return; }
      this.stepAttack(h, t, dt); return;
    }
    if (o.type === "amove") {
      if (this.autoAttack(h, dt, 150)) return;
    }
    if (o.type === "move" || o.type === "amove") {
      if (h.atk) h.atk = null;
      const d = Math.hypot(o.x - h.x, o.y - h.y);
      if (d < 8) { h.order = null; return; }
      this.moveToward(h, o.x, o.y, dt);
      if (o.dir && d < 40) h.order = null;
    }
  }
  // idle heroes hit what comes into range
  autoAttack(h, dt, extra, hold) {
    let t = h.atk ? this.byId.get(h.atk.id) : null;
    if (!t || !t.alive) {
      t = null; let bd = h.range + extra + 80;
      for (const u of this.units) {
        if (!u.alive || u.team === h.team || !u.seen[h.team] || u.kind === "fountain" || u.kind === "ward") continue;
        if (isStructure(u) && this.protectedNow(u)) continue;
        const d = Math.hypot(u.x - h.x, u.y - h.y) - u.r;
        if (d < bd) { bd = d; t = u; }
      }
    }
    if (!t) return false;
    if (hold && !this.inRange(h, t)) return false;
    return this.stepAttack(h, t, dt);
  }

  stepCreep(c, dt) {
    let t = c.target ? this.byId.get(c.target) : null;
    if (t && (!t.alive || !t.seen[c.team] || (Math.hypot(t.x - c.x, t.y - c.y) > 700 && this.t > (c.lockT || 0)))) t = null;
    if ((!t || (this.tick + c.id) % 9 === 0) && this.t > (c.lockT || 0)) {
      // creeps prefer creeps, then heroes, then buildings
      let best = null, bs = Infinity;
      for (const u of this.units) {
        if (!u.alive || u.team === c.team || u.team === NEUTRAL || u.kind === "fountain" || u.kind === "ward" || !u.seen[c.team]) continue;
        const d = Math.hypot(u.x - c.x, u.y - c.y);
        if (d > 520) continue;
        const score = d + (u.kind === "hero" ? 250 : 0) + (isStructure(u) ? 120 : 0);
        if (score < bs) { bs = score; best = u; }
      }
      t = best; c.target = t ? t.id : null;
    }
    if (t) { this.stepAttack(c, t, dt); return; }
    // walk the lane
    const way = c.way; let wp = way[c.wp];
    if (Math.hypot(wp[0] - c.x, wp[1] - c.y) < 90 && c.wp < way.length - 1) { c.wp++; wp = way[c.wp]; }
    this.moveToward(c, wp[0], wp[1], dt);
  }

  stepNeutral(n, dt) {
    const [hx, hy] = n.home;
    let t = n.aggro ? this.byId.get(n.aggro) : null;
    const far = Math.hypot(n.x - hx, n.y - hy);
    if (t && (!t.alive || far > 700 || Math.hypot(t.x - hx, t.y - hy) > 800)) { t = null; n.aggro = null; n.leash = true; }
    if (t) {
      // the whole camp joins the fight
      for (const m of n.campRef.units) if (m.alive && !m.aggro) m.aggro = t.id;
      this.stepAttack(n, t, dt); return;
    }
    if (far > 20) { this.moveToward(n, hx, hy, dt); if (n.leash) this.heal(n, n.maxHp * 0.25 * dt); }
    else { n.leash = false; this.heal(n, n.maxHp * 0.02 * dt); }
  }

  stepTower(tw, dt) {
    let t = tw.target ? this.byId.get(tw.target) : null;
    if (t && (!t.alive || !this.inRange(tw, t) || !t.seen[tw.team])) t = null;
    if (!t) {
      let best = null, bs = Infinity;
      for (const u of this.units) {
        if (!u.alive || u.team === tw.team || u.team === NEUTRAL || isStructure(u) || !u.seen[tw.team]) continue;
        if (!this.inRange(tw, u)) continue;
        const s = Math.hypot(u.x - tw.x, u.y - tw.y) + (u.kind === "hero" ? 600 : 0);
        if (s < bs) { bs = s; best = u; }
      }
      t = best; tw.target = t ? t.id : null;
    }
    if (t) this.stepAttack(tw, t, dt);
    if (tw.kind === "fountain") for (const h of this.teamHeroes[tw.team]) if (h.alive && Math.hypot(h.x - tw.x, h.y - tw.y) < 200) h.shield = Math.max(h.shield, 0);
  }

  stepProjectiles(dt) {
    const keep = [];
    for (const p of this.projectiles) {
      if (p.kind === "line") {
        const step = p.speed * dt; p.x += p.dx * step; p.y += p.dy * step; p.left -= step;
        const src = this.byId.get(p.src) || { team: p.team, x: p.x, y: p.y, spellAmp: 0, kind: "gone" };
        let done = p.left <= 0;
        for (const u of this.units) {
          if (done) break;
          if (!u.alive || u.team === p.team || isStructure(u) || u.kind === "ward" || p.hit.has(u.id)) continue;
          if (Math.hypot(u.x - p.x, u.y - p.y) <= p.width / 2 + u.r) {
            p.hit.add(u.id); this.applyHit(src, u, p);
            if (!p.pierce) done = true;
          }
        }
        if (!done) keep.push(p); else this.emit({ t: "projEnd", fx: p.fx, x: p.x, y: p.y });
      } else {
        const t = this.byId.get(p.target);
        if (!t || !t.alive) continue;
        const dx = t.x - p.x, dy = (t.y - 20) - p.y, d = Math.hypot(dx, dy), step = p.speed * dt;
        if (d <= step + t.r * 0.5) {
          const src = this.byId.get(p.src);
          if (p.kind === "attack") { if (src && src.alive) this.damage(src, t, p.dmg, "phys", { attack: true }); else this.damage({ team: p.team, kind: "gone", spellAmp: 0 }, t, p.dmg, "phys"); }
          else this.applyHit(src || { team: p.team, x: p.x, y: p.y, spellAmp: 0, kind: "gone" }, t, p);
          this.emit({ t: "projHit", fx: p.fx, x: t.x, y: t.y, id: t.id });
        } else { p.x += dx / d * step; p.y += dy / d * step; keep.push(p); }
      }
    }
    this.projectiles = keep;
  }

  stepZones(dt) {
    const keep = [];
    for (const z of this.zones) {
      z.t -= dt;
      const src = this.byId.get(z.src) || { team: z.team, spellAmp: 0, kind: "gone", x: z.x, y: z.y };
      if (z.kind === "field") {
        for (const u of this.units) {
          if (!u.alive || u.team === z.team || isStructure(u) || u.kind === "ward") continue;
          if (Math.hypot(u.x - z.x, u.y - z.y) > z.radius + u.r) continue;
          this.damage(src, u, rankVal(z.ab.dps, z.rank) * dt, "magic");
          if (u.alive) this.buff(u, { type: "slow", amt: rankVal(z.ab.slow, z.rank), t: 0.4, src: z.ab.id });
        }
      } else if (z.t <= 0) {
        this.emit({ t: "burst", fx: z.fx, x: z.x, y: z.y, radius: z.radius });
        for (const u of this.units) {
          if (!u.alive || u.team === z.team || isStructure(u) || u.kind === "ward") continue;
          if (Math.hypot(u.x - z.x, u.y - z.y) <= z.radius + u.r) this.applyHit(src, u, z);
        }
      }
      if (z.t > 0) keep.push(z);
    }
    this.zones = keep;
  }

  // keep units from standing in one another, and out of buildings
  separate() {
    const us = this.units, n = us.length;
    for (let i = 0; i < n; i++) {
      const a = us[i]; if (!a.alive || a.kind === "ward" || isStructure(a)) continue;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const b = us[j]; if (!b.alive || b.kind === "ward") continue;
        const dx = a.x - b.x, dy = a.y - b.y, min = (isStructure(b) ? b.r + a.r : (a.r + b.r) * 0.75);
        if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
        const d = Math.hypot(dx, dy);
        if (d >= min || d === 0) continue;
        const push = isStructure(b) ? (min - d) : (min - d) * 0.25;
        const nx = a.x + (dx / d) * push, ny = a.y + (dy / d) * push;
        if (this.nav.free(nx, ny)) { a.x = nx; a.y = ny; }
      }
    }
  }

  updateVision() {
    // a unit is seen by a team when it stands inside the sight of any of that team's units
    const src = [[], []];
    for (const u of this.units) if (u.alive && u.team < 2 && u.vision) src[u.team].push(u);
    for (const u of this.units) {
      if (!u.alive) continue;
      for (let team = 0; team < 2; team++) {
        if (u.team === team) { u.seen[team] = true; continue; }
        if (isStructure(u)) { u.seen[team] = true; continue; } // buildings are always on the map
        let seen = false;
        if (!this.has(u, "invis")) for (const s of src[team]) { const v = s.vision; if (Math.abs(s.x - u.x) < v && Math.abs(s.y - u.y) < v && Math.hypot(s.x - u.x, s.y - u.y) < v) { seen = true; break; } }
        u.seen[team] = seen;
      }
    }
  }

  spawnWaves() {
    if (this.t < this.nextWave) return;
    this.nextWave += RULES.waveEvery; this.waveNo++;
    const grow = 1 + Math.floor(this.t / 300) * 0.07;
    const extra = this.t > 900 ? 1 : 0;
    for (let team = 0; team < 2; team++) {
      for (const lane of LANE_KEYS) {
        const way = team === 0 ? LANES[lane].slice(1) : LANES[lane].slice(0, -1).reverse();
        const start = team === 0 ? LANES[lane][0] : LANES[lane][LANES[lane].length - 1];
        const kinds = ["melee", "melee", "melee", ...(extra ? ["melee"] : []), "ranged"];
        kinds.forEach((k, i) => {
          const s = CREEPS[k];
          const back = Math.atan2(way[0][1] - start[1], way[0][0] - start[0]);
          const c = this.add({ kind: "creep", sub: k, team, x: start[0] - Math.cos(back) * i * 40 + (i % 2 ? 14 : -14) * Math.sin(back), y: start[1] - Math.sin(back) * i * 40, r: s.r,
            hp: Math.round(s.hp * grow), dmg: Math.round(s.dmg * grow), range: s.range, atkTime: s.atkTime, armor: s.armor, speed: s.speed, projectile: s.projectile, projSpeed: s.projSpeed, gold: s.gold, xp: s.xp, vision: RULES.vision.creep, lane });
          c.way = way; c.wp = 0;
        });
      }
    }
    this.emit({ t: "wave", n: this.waveNo });
  }

  spawnCamps() {
    for (const camp of this.camps) {
      if (camp.units.some((u) => u.alive)) continue;
      if (camp.cleared === undefined && camp.units.length) { camp.cleared = this.t; camp.next = this.t + (camp.kind === "stag" ? RULES.stagRespawn : RULES.campRespawn); }
      if (this.t < camp.next) continue;
      camp.cleared = undefined;
      const kinds = CAMP_KINDS[camp.kind];
      const grow = 1 + Math.floor(this.t / 300) * 0.08;
      camp.units = kinds.map((k, i) => {
        const s = NEUTRALS[k], a = (i / kinds.length) * Math.PI * 2;
        const x = camp.at[0] + (kinds.length > 1 ? Math.cos(a) * 60 : 0), y = camp.at[1] + (kinds.length > 1 ? Math.sin(a) * 60 : 0);
        const n = this.add({ kind: "neutral", sub: k, team: NEUTRAL, x, y, r: s.r, hp: Math.round(s.hp * grow), dmg: Math.round(s.dmg * grow), range: s.range, atkTime: s.atkTime, armor: s.armor, speed: s.speed, projectile: s.projectile, projSpeed: s.projSpeed, gold: s.gold, xp: s.xp, name: s.name });
        n.home = [x, y]; n.campRef = camp;
        return n;
      });
    }
  }

  // a compact fingerprint of the state, for determinism checks
  hash() {
    let s = 0;
    for (const u of this.units) s = (s * 31 + Math.round(u.x * 10) * 7 + Math.round(u.y * 10) * 13 + Math.round(u.hp)) >>> 0;
    return s;
  }
}

export function defaultPicks(seed = 1) {
  const r = rng(seed * 7 + 3);
  const ids = ["bramble", "wren", "cinder", "moss", "grist", "vesper"];
  const picks = [];
  for (let team = 0; team < 2; team++) {
    const pool = ids.slice();
    for (let i = 0; i < 5; i++) { const k = Math.floor(r() * pool.length); picks.push({ hero: pool.splice(k, 1)[0], team }); }
  }
  return picks;
}

// The bot picks for a match: the player's choice, then four allies and five foes, with no hero twice on one side.
export function makePicks(playerHero, playerTeam, seed = 1) {
  const r = rng(seed * 13 + 5);
  const ids = ["bramble", "wren", "cinder", "moss", "grist", "vesper"];
  const picks = [{ hero: playerHero, team: playerTeam }];
  const mine = ids.filter((i) => i !== playerHero);
  for (let i = 0; i < 4; i++) picks.push({ hero: mine.splice(Math.floor(r() * mine.length), 1)[0], team: playerTeam });
  const theirs = ids.slice();
  for (let i = 0; i < 5; i++) picks.push({ hero: theirs.splice(Math.floor(r() * theirs.length), 1)[0], team: 1 - playerTeam });
  return picks;
}
export { TEAMS };
