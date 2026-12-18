// The match view model for the G5 HUD (ARCHITECTURE 8.1 "Match view model", package GI), in the shape
// of game/ui/fake-match.js. createHudModel(match, mirror) -> { update(o) -> m, rows() }.
// update reads the rules read-outs at most every READ_EVERY ticks (rules.state() and heroInfo build
// new objects), and the cheap fields (time, bars, cooldowns, camera view) every call.
// o: { view: { x, z, w, h } (camera ground rect), touch, shopOpen, mood, moodLength, nextMoodIn, cycle }.
// P3C (M-REFUSED): refuse(slot, reason) puts a short line on the HUD (m.refused) that says why a cast
// was refused, and flashes the slot. It is rate-limited to one line every REFUSE_GAP s of match time
// and returns true when a line is shown (the caller plays the 'clink' sound then).
// P3C (M-GOLDSTAT): result rows show the gold earned in the match (match.goldEarned), not gold in hand.
// R4 P4E: opts.inspector (view/inspect.js) fills m.player.statuses; m.player.recall is the recall channel
// left (s); m.score is the sum of hero kills (the K column); m.teamKills the rules' team kills; heads carry
// netWorth and heroDamage (scoreboard); m.minimap.objectives the wells and beacon stones.
// R5 P5D: m.minimap.pings are the team's lantern flares from the signal bus ({ x, z, team, type, t: s shown,
// bot }), shown PING_SHOW s. "Learn it first" says how to learn (U on a keyboard, the + badge on a touch
// screen). m.player.build and buildCore are the rules' buy list (the shop's Core and Next rows, its glow).
import { rankAt, cooldownLeft, canCast, MASK } from '../../engine/sim/index.js';
import { HEROES } from '../content/heroes.js';
import { ITEM_IDS, ITEMS } from '../content/items.js';
import { ABILITY_BY_ID } from '../content/abilities.js';
import { itemAimInfo } from '../ui/item-help.js';
import { maxRank } from '../content/economy.js';
import { STRUCTURES } from '../content/structures.js';
import { signalsOf, PING_SHOW } from '../bots/signals.js';

const KEYS = ['Q', 'W', 'E', 'R'];
const READ_EVERY = 6;
const TPS = 30;
const FACTIONS = ['emberhold', 'veilwood'];
// R6 P6F: the tower warning for new heroes (levels under `level`): `ahead` tiles before the reach, shown
// `show` s, again at most every `gap` s.
export const TOWER_WARN = { level: 3, ahead: 4, show: 4, gap: 12, desk: 'Tower ahead! Wait for your creeps', touch: 'Tower ahead! Wait for creeps' };
export const FIGHT_SHOW = 2.5; // s the player counts as fighting after a hit dealt or taken
export const REFUSE_GAP = 0.6; // s between two refused lines
export const REFUSE_SHOW = 1.4; // s a refused line stays
export const FLASH_SHOW = 0.35; // s a refused slot flashes
// canCast reasons (engine/sim/ability.js) -> the HUD line. cooldown takes the seconds left.
export function refuseText(reason, seconds = 0, touch = false) {
  switch (reason) {
    case 'cooldown': return 'Recharging ' + Math.max(1, Math.ceil(seconds - 1e-6)) + 's';
    case 'rank': return touch ? 'Learn it first: tap the +' : 'Learn it first: press U';
    case 'mana': return 'Not enough mana';
    case 'disabled': return 'Stunned or silenced';
    case 'dead': return 'You are down';
    case 'passive': return 'Always on';
    case 'none': return 'No ability there';
    case 'empty': return 'No item in that slot';
    case 'itemPassive': return 'Passive item: always on';
    default: return typeof reason === 'string' && reason ? reason : 'Cannot cast now';
  }
}
// The one kill count (R6 P6F): each team's sum of hero kills, the K column. out: [team 0, team 1].
export function heroKills(state, out = [0, 0]) {
  out[0] = 0; out[1] = 0;
  for (const h of state.heroes) if (h && (h.team === 0 || h.team === 1)) out[h.team] += h.kills | 0;
  return out;
}
const first = (v) => (Array.isArray(v) ? v[0] : v || 0);
const atRank = (v, r) => (Array.isArray(v) ? v[Math.max(0, Math.min(v.length - 1, r - 1))] : v || 0);

export function createHudModel(match, mirror, opts = {}) {
  const inspector = opts.inspector || null;
  const { ctx, rules } = match;
  const w = ctx.world, f = w.f;
  const pid = match.player.id, team = match.player.team, hero = match.player.heroId;
  const H = HEROES[hero];
  let lastRead = -1e9, state = null, infos = new Map();
  const abilities = KEYS.map((k) => ({ id: H.slots[k], key: k, flash: false, rank: 0, maxRank: 0, cd: 0, cdMax: 0, mana: 0, ready: false, canLevel: false }));
  const player = { statuses: [], recall: 0, recallMax: 0, netWorth: 0, heroDamage: 0, id: pid, hero, team, level: 1, xp: 0, xpNext: 0, hp: 0, hpMax: 1, mana: 0, manaMax: 1, gold: 0, alive: true, respawnIn: 0, abilities, items: [], trait: H.trait, kills: 0, deaths: 0, assists: 0, lastHits: 0 };
  const m = {
    time: 0, cycle: 0, mood: 'dawn', nextMoodIn: 0, moodLength: 30, score: [0, 0], teamKills: [0, 0], faction: FACTIONS[team], touch: false,
    player, allies: [], enemies: [],
    minimap: { units: [], structures: [], pings: [], boss: { x: 0, z: 0, alive: false, respawnIn: 0 }, view: { x: 0, z: 0, w: 1, h: 1 } },
    shop: { open: false, near: false, items: ITEM_IDS.filter((id) => ITEMS[id]) },
    scoreboard: null,
    // The refused-cast line: { text, slot, reason, left (s still shown), flash (s of slot flash) } or null.
    refused: null,
  };
  const refused = { text: '', slot: null, item: 0, reason: '', left: 0, flash: 0, at: -1e9 };
  const itemRecs = [];
  let refusals = 0, lastUpdate = -1, touchNow = false;
  const signals = signalsOf(ctx), pingRecs = [];
  const others = match.heroes.filter((h) => h.id !== pid);

  function card(rec, info) {
    const i = w.idx(rec.id), seen = rec.team === team || (mirror.f.seen[i] === 1);
    return {
      id: rec.id, hero: rec.heroId, name: HEROES[rec.heroId].name, team: rec.team, level: info ? info.level : 1,
      hp: f.hp[i], hpMax: f.hpMax[i] || 1, mana: f.mana[i], manaMax: f.manaMax[i] || 1, alive: info ? info.alive : !f.dead[i],
      respawnIn: info ? info.respawnIn : 0, seen, kills: info ? info.kills : 0, deaths: info ? info.deaths : 0, assists: info ? info.assists : 0,
      lastHits: info ? info.lastHits : 0, items: info ? info.items.filter(Boolean).map((x) => x.id) : [],
      netWorth: info ? Math.round(info.netWorth || 0) : 0, heroDamage: info ? Math.round(info.dmgHeroes || 0) : 0,
    };
  }

  function read() {
    state = rules.state();
    infos = new Map();
    for (const h of state.heroes) if (h) infos.set(h.id, h);
    // The top-bar score is the sum of each team's hero kills (R4 P4E carry-over): the K column of the
    // scoreboard and the result adds up to it. Kills by towers and creeps count only in the deaths.
    heroKills(state, m.score);
    m.teamKills = state.score;
    m.allies = others.filter((h) => h.team === team).map((h) => card(h, infos.get(h.id)));
    m.enemies = others.filter((h) => h.team !== team).map((h) => card(h, infos.get(h.id)));
    const mm = m.minimap;
    mm.structures = state.structures.map((s) => ({ x: s.x, z: s.z, team: s.team, kind: s.type === 'crownstone' ? 'crownstone' : s.type === 'fountain' ? 'fountain' : s.type === 'shop' ? 'shop' : 'tower', alive: s.alive }));
    mm.boss = { x: state.boss.x, z: state.boss.z, alive: state.boss.alive, respawnIn: state.boss.respawnIn || 0 };
    // Lantern wells (lit or dark) and Beacon stones (owner) from P4D's rules state.
    mm.objectives = (state.objectives || []).map((o) => ({
      kind: o.kind, x: o.x, z: o.z, lit: !!o.lit, owner: o.owner ?? -1,
      featured: !!o.featured, warning: !!o.warning, contestNow: !!o.contestNow,
    }));
    // Units the player's team sees: heroes with their heads, lane units as dots.
    mm.units = [];
    const mf = mirror.f;
    for (let i = 0; i < mirror.count; i++) {
      if (!mf.alive[i] || mf.kind[i] === 'structure' || mf.kind[i] === 'summon') continue;
      const isHero = mf.kind[i] === 'hero';
      mm.units.push(isHero ? { x: mf.x[i], z: mf.z[i], team: mf.team[i], hero: mf.anim[i], self: mf.simId[i] === pid } : { x: mf.x[i], z: mf.z[i], team: mf.team[i] > 1 ? 2 : mf.team[i] });
    }
  }

  const now = () => ctx.tick / TPS;
  // A refused cast (canCast reason, or the sim's castFailed reason). -> true when the line is shown.
  // ITEMS (R7): an item use refused the same way: refuse(null, reason, { item: 1..6, seconds }) flashes that
  // item slot; a sim slot of 4 or more (the sim's own castFailed for an item) finds its inventory slot.
  function refuse(slot, reason, o) {
    const t = now();
    if (t - refused.at < REFUSE_GAP - 1e-6) return false;
    const s = typeof slot === 'number' ? slot : KEYS.indexOf(slot);
    let item = o && o.item ? o.item | 0 : 0;
    if (!item && s >= 4) { const info = infos.get(pid); const k = info ? info.items.findIndex((x) => x && x.slot === s) : -1; item = k + 1; }
    const sec = o && o.seconds != null ? o.seconds : s >= 0 && reason === 'cooldown' ? cooldownLeft(ctx, pid, s) / TPS : 0;
    refused.text = refuseText(reason, sec, touchNow); refused.slot = s >= 0 && s < 4 ? KEYS[s] : null; refused.item = item; refused.reason = reason;
    refused.left = REFUSE_SHOW; refused.flash = FLASH_SHOW; refused.at = t;
    m.refused = refused;
    for (let k = 0; k < 4; k++) abilities[k].flash = !item && k === s;
    for (let k = 0; k < player.items.length; k++) if (player.items[k]) player.items[k].flash = k + 1 === item;
    refusals++;
    return true;
  }
  function ageRefused() {
    if (!m.refused) return;
    const t = now();
    refused.left = REFUSE_SHOW - (t - refused.at);
    refused.flash = FLASH_SHOW - (t - refused.at);
    if (refused.flash <= 0) { for (let k = 0; k < 4; k++) abilities[k].flash = false; for (const it of player.items) if (it) it.flash = false; }
    if (refused.left <= 0) m.refused = null;
  }

  function update(o = {}) {
    if (ctx.tick !== lastUpdate) { lastUpdate = ctx.tick; ageRefused(); }
    if (ctx.tick - lastRead >= READ_EVERY || !state) { read(); lastRead = ctx.tick; }
    const t = rules.time();
    m.time = t; m.cycle = o.cycle ?? t % 300; m.mood = o.mood || m.mood;
    m.nextMoodIn = o.nextMoodIn ?? 0; m.moodLength = o.moodLength ?? 30; m.touch = !!o.touch; touchNow = m.touch;
    // the team's flares on the minimap (records reused)
    const pl = m.minimap.pings;
    pl.length = 0;
    for (let k = 0; k < signals.list.length; k++) {
      const p = signals.list[k], age = (ctx.tick - p.tick) / TPS;
      if (p.team !== team || age >= PING_SHOW || age < 0) continue;
      const r = pingRecs[pl.length] || (pingRecs[pl.length] = { x: 0, z: 0, team: 0, type: '', t: 0, bot: false });
      r.x = p.x; r.z = p.z; r.team = p.team; r.type = p.type; r.t = age; r.bot = p.bot;
      pl.push(r);
    }
    const info = infos.get(pid);
    const i = w.idx(pid);
    player.hp = f.hp[i]; player.hpMax = f.hpMax[i] || 1; player.mana = f.mana[i]; player.manaMax = f.manaMax[i] || 1;
    if (info) {
      player.level = info.level; player.xp = info.xp; player.xpNext = info.xpNext || info.xp; player.gold = Math.floor(info.gold);
      player.alive = info.alive; player.respawnIn = info.respawnIn;
      player.kills = info.kills; player.deaths = info.deaths; player.assists = info.assists; player.lastHits = info.lastHits;
      player.netWorth = Math.round(info.netWorth || 0); player.heroDamage = Math.round(info.dmgHeroes || 0);
      player.build = info.build || null; player.buildCore = info.buildCore || 0;
      // ITEMS (R7): the item records are reused; cdMax is the active's cooldown (ITEMS[id].active is the
      // ability id, so its .cooldown was undefined and no item ever drew its sweep); active, target and
      // flash tell the HUD a usable item from a passive one and which slot a refused use flashes.
      const items = player.items;
      items.length = info.items.length;
      for (let k = 0; k < info.items.length; k++) {
        const x = info.items[k];
        if (!x) { items[k] = null; continue; }
        const it = itemRecs[k] || (itemRecs[k] = { id: '', charges: 0, cd: 0, cdMax: 0, active: false, target: null, flash: false });
        const a = itemAimInfo(x.id);
        it.id = x.id; it.charges = x.charges; it.cd = x.cd; it.cdMax = a ? a.cooldown : 0; it.active = !!a; it.target = a ? a.target : null;
        it.flash = refused.item === k + 1 && refused.flash > 0;
        items[k] = it;
      }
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
    towerWatch(info, i);
    player.fighting = (ctx.tick - fightTick) / TPS < FIGHT_SHOW;
    // R4 P4E: the player's status strip and the recall channel (seconds left of ECONOMY.recall.seconds).
    if (inspector) inspector.statuses(pid, player.statuses);
    player.recall = rules.recallLeft ? rules.recallLeft(pid) : 0;
    if (player.recall > 0) player.recallMax = Math.max(player.recallMax, player.recall); else player.recallMax = 0;
    const near = info ? !!info.nearShop || !info.alive : false;
    m.shop.near = near; m.shop.open = !!o.shopOpen;
    // R5 P5B: the waystone state for the shop's WAYSTONE button ('ready' | 'channel' | 'open' | null)
    m.shop.waystone = info ? info.waystone || null : null; m.shop.waystoneLeft = info ? info.waystoneLeft || 0 : 0;
    return m;
  }

  // R6 P6F (R5 playtest problem 9): a new hero (below level TOWER_WARN.level) that walks toward an enemy
  // tower gets a warning in the toast row before it enters the tower's reach (the sim's hold range:
  // range + radius + 1). The first time always; later only without allied creeps in front, at most every
  // TOWER_WARN.gap s. Not in the guided practice (it has its own tower step). m.towerWarn = { text, left,
  // x, z, r } or null; m.towerWarns counts the warnings shown.
  const shooters = (rules.structures || []).filter((s) => s.team !== team && s.team >= 0 && s.team <= 1 && f.range[s.idx] > 0);
  const practice = match.difficulty === 'practice';
  let lastD = Infinity, warnAt = -1e9, warnT = -1;
  const towerWarn = { text: '', left: 0, x: 0, z: 0, r: 0 };
  m.towerWarn = null; m.towerWarns = 0;
  // R6 P6F: m.player.fighting is true for FIGHT_SHOW s after the player's hero deals or takes damage
  // (the phone unit card collapses to one row then).
  let fightTick = -1e9;
  if (ctx.events && ctx.events.on) ctx.events.on('damaged', (e) => { if (e.source === pid || e.target === pid) fightTick = ctx.tick; });
  function covered(s, hd) {
    let n = 0;
    const lim = Math.min(f.range[s.idx] + f.radius[s.idx] + 1, hd);
    w.each(MASK.CREEP, (k) => { if (!n && f.team[k] === team && Math.hypot(f.x[k] - s.x, f.z[k] - s.z) < lim) n++; });
    return n > 0;
  }
  function towerWatch(info, i) {
    const t = now();
    if (warnT !== ctx.tick) {
      const dt = warnT < 0 ? 0 : (ctx.tick - warnT) / TPS;
      warnT = ctx.tick;
      if (m.towerWarn) { towerWarn.left -= dt; if (towerWarn.left <= 0) m.towerWarn = null; }
    } else return;
    if (practice || !info || !info.alive || info.level >= TOWER_WARN.level || f.dead[i]) { lastD = Infinity; return; }
    const x = f.x[i], z = f.z[i];
    let best = null, bd = Infinity, br = 0;
    for (const s of shooters) {
      if (!s.alive || !w.alive(s.id)) continue;
      const r = f.range[s.idx] + f.radius[s.idx] + 1, d = Math.hypot(x - s.x, z - s.z) - r;
      if (d < bd) { bd = d; best = s; br = r; }
    }
    const closer = bd < lastD - 0.02;
    lastD = bd;
    if (!best || bd > TOWER_WARN.ahead || m.towerWarn) return;
    if (!closer && bd > 0) return;
    if (m.towerWarns > 0 && (t - warnAt < TOWER_WARN.gap || covered(best, bd + br))) return;
    warnAt = t; m.towerWarns++;
    towerWarn.text = touchNow ? TOWER_WARN.touch : TOWER_WARN.desk; towerWarn.left = TOWER_WARN.show;
    towerWarn.x = best.x; towerWarn.z = best.z; towerWarn.r = br;
    m.towerWarn = towerWarn;
  }

  // Result rows (G5 result screen): every hero with K/D/A, last hits, gold, damage, healing.
  function rows() {
    read();
    return state.heroes.filter(Boolean).map((h) => ({
      hero: h.hero, team: h.team, kills: h.kills, deaths: h.deaths, assists: h.assists, lastHits: h.lastHits,
      id: h.id, gold: Math.floor(typeof match.goldEarned === 'function' ? match.goldEarned(h.id) : h.gold), netWorth: Math.round(h.netWorth || 0), goldHeld: Math.floor(h.gold), heroDamage: Math.round(h.dmgHeroes), buildingDamage: Math.round(h.dmgBuildings), healing: Math.round(h.healing), self: h.id === pid,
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
  // R6 P6F (problem 6, one kill count): the end of the match in the numbers the player saw. kills is the
  // sum of each team's K column (the top bar, the scoreboard and the result headers use the same sum);
  // standing and hp count the same buildings as the rules' time tie-break (hardStop: tier > 0, the
  // Crownstone included, not the fountain or the shop), in the same order, so the numbers match it.
  // Compare the rules’ team score with the scoreboard’s sum of hero kills.
  // result.js says why the winner won.
  function endState() {
    read();
    const standing = [0, 0], hp = [0, 0];
    for (const s of state.structures) {
      const def = STRUCTURES[s.type];
      if (!def || !(def.tier > 0) || (s.team !== 0 && s.team !== 1) || !s.alive) continue;
      standing[s.team]++;
      const i = w.idx(s.id);
      if (i >= 0 && f.hpMax[i] > 0) hp[s.team] += f.hp[i] / f.hpMax[i];
    }
    return { reason: state.endReason || null, winner: state.winner, kills: heroKills(state), ruleKills: state.score ? state.score.slice() : null, standing, hp, time: state.time };
  }
  // refresh(): read the rules again on the next update (a skill point was just spent: the level-up buttons go at once)
  return { m, update, refresh: () => { state = null; }, rows: () => { const r = rows(); r.end = endState(); return r; }, endState, mvp, mvpId, refuse, get refusals() { return refusals; }, get state() { return state; }, MASK };
}
