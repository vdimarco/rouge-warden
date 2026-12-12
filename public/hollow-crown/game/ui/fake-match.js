// A made-up match view model for the G5 preview page and its checks (package G5). It has every field
// drawHud, drawShop and drawScoreboard read, so the HUD can be seen and tested before GI wires the
// real match. GI builds the same shape from the sim and rules.
//   fakeMatch({ hero, team, touch, t }) -> m
import { HEROES, HERO_IDS } from '../content/heroes.js';
import { ITEM_IDS, ITEMS } from '../content/items.js';
import { LAYOUT, mirror } from '../content/structures.js';

const KEYS = ['Q', 'W', 'E', 'R'];

function heroCard(id, team, i, o = {}) {
  const h = HEROES[id];
  return {
    id: 100 + team * 10 + i, hero: id, name: h.name, team, level: o.level || 3 + i, hp: o.hp ?? 0.4 + 0.12 * i, hpMax: 1,
    mana: 0.3 + 0.15 * i, manaMax: 1, alive: o.alive ?? true, respawnIn: o.alive === false ? 12 : 0, seen: o.seen ?? true,
    kills: i, deaths: 1, assists: 2 + i, lastHits: 10 + 7 * i,
    items: ITEM_IDS.slice(i, i + 2 + (i % 3)),
  };
}

export function fakeMatch(opts = {}) {
  const hero = opts.hero || 'brannoc', team = opts.team ?? (HEROES[hero].faction === 'veilwood' ? 1 : 0);
  const h = HEROES[hero];
  const own = HERO_IDS.filter((id) => (HEROES[id].faction === 'veilwood' ? 1 : 0) === team && id !== hero);
  const other = HERO_IDS.filter((id) => (HEROES[id].faction === 'veilwood' ? 1 : 0) !== team);
  const allies = [...own, ...HERO_IDS.filter((id) => id !== hero && !own.includes(id))].slice(0, 4).map((id, i) => heroCard(id, team, i));
  const enemies = [...other, ...HERO_IDS].slice(0, 5).map((id, i) => heroCard(id, 1 - team, i, { seen: i !== 2, alive: i !== 4 }));
  const abilities = KEYS.map((k, i) => ({
    id: h.slots[k], key: k, rank: i === 3 ? 0 : 1 + (i % 2), maxRank: i === 3 ? 3 : 5,
    cd: i === 1 ? 4.2 : 0, cdMax: i === 1 ? 9 : 8, mana: 40 + 20 * i, ready: i !== 3, canLevel: i !== 1,
  }));
  const items = [
    { id: 'mending-draught', charges: 2, cd: 0, cdMax: 0 },
    { id: 'copper-knife', charges: 0, cd: 0, cdMax: 0 },
    { id: 'wick-charm', charges: 0, cd: 6, cdMax: 20 },
    null, { id: 'watcher-seed', charges: 1, cd: 0, cdMax: 0 }, null,
  ];
  const towers = [];
  for (const lane of LAYOUT.lanes) {
    const pts = lane.points;
    [pts[1], pts[Math.floor(pts.length / 2)]].forEach((p) => {
      if (!p) return;
      towers.push({ x: p[0], z: p[1], team: 0, kind: 'tower', alive: true });
      const q = mirror(p);
      towers.push({ x: q[0], z: q[1], team: 1, kind: 'tower', alive: true });
    });
  }
  const ember = LAYOUT.crownstone, veil = mirror(LAYOUT.crownstone);
  const t = opts.t ?? 312;
  const units = [
    { x: 40, z: 88, team, hero, self: true },
    ...allies.map((a, i) => ({ x: 30 + i * 12, z: 96 - i * 8, team, hero: a.hero })),
    ...enemies.filter((e) => e.seen && e.alive).map((e, i) => ({ x: 70 + i * 9, z: 50 - i * 6, team: 1 - team, hero: e.hero })),
  ];
  for (let i = 0; i < 24; i++) units.push({ x: 20 + i * 3.6, z: 108 - i * 3.6, team: i % 2 });
  return {
    time: t, cycle: t % 300, mood: 'dusk', nextMoodIn: 45, moodLength: 75, score: [7, 5], faction: team === 1 ? 'veilwood' : 'emberhold',
    touch: opts.touch,
    player: {
      id: 1, hero, team, level: 7, xp: 340, xpNext: 600, hp: 520, hpMax: 900, mana: 140, manaMax: 300, gold: 1260,
      alive: true, respawnIn: 0, abilities, items, trait: h.trait,
    },
    allies, enemies,
    minimap: {
      units,
      structures: [...towers, { x: ember[0], z: ember[1], team: 0, kind: 'crownstone', alive: true }, { x: veil[0], z: veil[1], team: 1, kind: 'crownstone', alive: true }],
      pings: [{ x: 64, z: 64, team, t: 0 }],
      boss: { x: LAYOUT.lair.at[0], z: LAYOUT.lair.at[1], alive: false, respawnIn: 84 },
      view: { x: 40, z: 88, w: 22, h: 14 },
    },
    shop: { open: false, near: true, items: ITEM_IDS.filter((id) => ITEMS[id]) },
    scoreboard: null,
  };
}
