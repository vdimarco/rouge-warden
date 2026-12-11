// The match view model for the G5 HUD (ARCHITECTURE 8.1 "Match view model", package GI), in the shape
// of game/ui/fake-match.js. createHudModel(match, mirror) -> { update(o) -> m, rows() }.
// update reads the rules read-outs at most every READ_EVERY ticks (rules.state() and heroInfo build
// new objects), and the cheap fields (time, bars, cooldowns, camera view) every call.
// o: { view: { x, z, w, h } (camera ground rect), touch, shopOpen, mood, moodLength, nextMoodIn, cycle }.
import { rankAt, cooldownLeft, canCast, MASK } from '../../engine/sim/index.js';
import { HEROES } from '../content/heroes.js';
import { ITEM_IDS, ITEMS } from '../content/items.js';
import { ABILITY_BY_ID } from '../content/abilities.js';
import { maxRank } from '../content/economy.js';

const KEYS = ['Q', 'W', 'E', 'R'];
const READ_EVERY = 6;
const TPS = 30;
const FACTIONS = ['emberhold', 'veilwood'];
const first = (v) => (Array.isArray(v) ? v[0] : v || 0);
const atRank = (v, r) => (Array.isArray(v) ? v[Math.max(0, Math.min(v.length - 1, r - 1))] : v || 0);

export function createHudModel(match, mirror) {
  const { ctx, rules } = match;
  const w = ctx.world, f = w.f;
  const pid = match.player.id, team = match.player.team, hero = match.player.heroId;
  const H = HEROES[hero];
  let lastRead = -1e9, state = null, infos = new Map();
  const abilities = KEYS.map((k) => ({ id: H.slots[k], key: k, rank: 0, maxRank: 0, cd: 0, cdMax: 0, mana: 0, ready: false, canLevel: false }));
  const player = { id: pid, hero, team, level: 1, xp: 0, xpNext: 0, hp: 0, hpMax: 1, mana: 0, manaMax: 1, gold: 0, alive: true, respawnIn: 0, abilities, items: [], trait: H.trait, kills: 0, deaths: 0, assists: 0, lastHits: 0 };
  const m = {
    time: 0, cycle: 0, mood: 'dawn', nextMoodIn: 0, moodLength: 30, score: [0, 0], faction: FACTIONS[team], touch: false,
    player, allies: [], enemies: [],
    minimap: { units: [], structures: [], pings: [], boss: { x: 0, z: 0, alive: false, respawnIn: 0 }, view: { x: 0, z: 0, w: 1, h: 1 } },
    shop: { open: false, near: false, items: ITEM_IDS.filter((id) => ITEMS[id]) },
    scoreboard: null,
  };
  const others = match.heroes.filter((h) => h.id !== pid);

  function card(rec, info) {
    const i = w.idx(rec.id), seen = rec.team === team || (mirror.f.seen[i] === 1);
    return {
      id: rec.id, hero: rec.heroId, name: HEROES[rec.heroId].name, team: rec.team, level: info ? info.level : 1,
      hp: f.hp[i], hpMax: f.hpMax[i] || 1, mana: f.mana[i], manaMax: f.manaMax[i] || 1, alive: info ? info.alive : !f.dead[i],
      respawnIn: info ? info.respawnIn : 0, seen, kills: info ? info.kills : 0, deaths: info ? info.deaths : 0, assists: info ? info.assists : 0,
      lastHits: info ? info.lastHits : 0, items: info ? info.items.filter(Boolean).map((x) => x.id) : [],
    };
  }

  function read() {
    state = rules.state();
    infos = new Map();
    for (const h of state.heroes) if (h) infos.set(h.id, h);
    m.score = state.score;
    m.allies = others.filter((h) => h.team === team).map((h) => card(h, infos.get(h.id)));
    m.enemies = others.filter((h) => h.team !== team).map((h) => card(h, infos.get(h.id)));
    const mm = m.minimap;
    mm.structures = state.structures.map((s) => ({ x: s.x, z: s.z, team: s.team, kind: s.type === 'crownstone' ? 'crownstone' : 'tower', alive: s.alive }));
    mm.boss = { x: state.boss.x, z: state.boss.z, alive: state.boss.alive, respawnIn: state.boss.respawnIn || 0 };
    // Units the player's team sees: heroes with their heads, lane units as dots.
    mm.units = [];
    const mf = mirror.f;
    for (let i = 0; i < mirror.count; i++) {
      if (!mf.alive[i] || mf.kind[i] === 'structure' || mf.kind[i] === 'summon') continue;
      const isHero = mf.kind[i] === 'hero';
      mm.units.push(isHero ? { x: mf.x[i], z: mf.z[i], team: mf.team[i], hero: mf.anim[i], self: mf.simId[i] === pid } : { x: mf.x[i], z: mf.z[i], team: mf.team[i] > 1 ? 2 : mf.team[i] });
    }
  }

  function update(o = {}) {
    if (ctx.tick - lastRead >= READ_EVERY || !state) { read(); lastRead = ctx.tick; }
    const t = rules.time();
    m.time = t; m.cycle = o.cycle ?? t % 300; m.mood = o.mood || m.mood;
    m.nextMoodIn = o.nextMoodIn ?? 0; m.moodLength = o.moodLength ?? 30; m.touch = !!o.touch;
    const info = infos.get(pid);
    const i = w.idx(pid);
    player.hp = f.hp[i]; player.hpMax = f.hpMax[i] || 1; player.mana = f.mana[i]; player.manaMax = f.manaMax[i] || 1;
    if (info) {
      player.level = info.level; player.xp = info.xp; player.xpNext = info.xpNext || info.xp; player.gold = Math.floor(info.gold);
      player.alive = info.alive; player.respawnIn = info.respawnIn;
      player.kills = info.kills; player.deaths = info.deaths; player.assists = info.assists; player.lastHits = info.lastHits;
      player.items = info.items.map((x) => (x ? { id: x.id, charges: x.charges, cd: x.cd, cdMax: ITEMS[x.id] && ITEMS[x.id].active ? first(ITEMS[x.id].active.cooldown) : 0 } : null));
    }
    const points = info ? info.points : 0;
    for (let s = 0; s < 4; s++) {
      const a = abilities[s], def = ABILITY_BY_ID[a.id] || {};
      const r = rankAt(ctx, pid, s);
      a.rank = r; a.maxRank = s === 3 ? 3 : 4;
      a.cd = cooldownLeft(ctx, pid, s) / TPS; a.cdMax = atRank(def.cooldown, r || 1);
      a.mana = def.cost ? atRank(def.cost.mana, r || 1) : atRank(def.mana, r || 1);
      a.ready = canCast(ctx, pid, s) === true;
      a.canLevel = points > 0 && r < maxRank(s, player.level);
    }
    const v = m.minimap.view;
    if (o.view) { v.x = o.view.x; v.z = o.view.z; v.w = o.view.w; v.h = o.view.h; }
    const near = info ? !!info.nearShop || !info.alive : false;
    m.shop.near = near; m.shop.open = !!o.shopOpen;
    return m;
  }

  // Result rows (G5 result screen): every hero with K/D/A, last hits, gold, damage, healing.
  function rows() {
    read();
    return state.heroes.filter(Boolean).map((h) => ({
      hero: h.hero, team: h.team, kills: h.kills, deaths: h.deaths, assists: h.assists, lastHits: h.lastHits,
      id: h.id, gold: Math.floor(m.goldEarned ? m.goldEarned(h.id) : h.gold), goldHeld: Math.floor(h.gold), heroDamage: Math.round(h.dmgHeroes), buildingDamage: Math.round(h.dmgBuildings), healing: Math.round(h.healing), self: h.id === pid,
    }));
  }
  // MVP: the most kills + assists, then hero damage, of the winning side. mvpId gives the unit id, so
  // two copies of one hero (mirror picks) are told apart (R1 CR-game 7); mvp gives its hero id.
  function mvpId(winner) {
    const r = rows().filter((x) => x.team === winner);
    r.sort((a, b) => b.kills + b.assists - (a.kills + a.assists) || b.heroDamage - a.heroDamage);
    return r.length ? r[0].id : pid;
  }
  function mvp(winner) { const id = mvpId(winner); const h = state.heroes.find((x) => x && x.id === id); return h ? h.hero : hero; }
  return { m, update, rows, mvp, mvpId, get state() { return state; }, MASK };
}
