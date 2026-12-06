// Rootfall rules: towers in order, shopping at the fountain, casting, levels.
// node qa/rootfall/rules.test.mjs
import { Game, makePicks } from "../../public/rootfall/js/sim.js";
import { armorMul, ITEM_BY_ID } from "../../public/rootfall/js/data.js";
let fail = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) fail++; };
const fresh = (hero = "wren") => { const g = new Game({ seed: 3, picks: makePicks(hero, 0, 3), player: 0, keepEvents: false }); for (const h of g.heroes) h.bot = false; return g; };

check(Math.abs(armorMul(0) - 1) < 1e-9 && armorMul(10) < armorMul(5) && armorMul(-5) > 1, "armor reduces damage with falling returns, and negative armor adds damage");

{ // towers fall in order
  const g = fresh(), h = g.playerHero;
  const tower = (lane, tier, team = 1) => g.units.find((u) => u.kind === "tower" && u.team === team && u.lane === lane && u.tier === tier);
  const inner = tower("mid", 2), outer = tower("mid", 1), hp = inner.hp;
  g.damage(h, inner, 500, "phys");
  check(inner.hp === hp, "an inner tower takes no damage while its outer tower stands");
  g.kill(outer, h);
  g.damage(h, inner, 500, "phys");
  check(inner.hp < hp, "the inner tower takes damage once the outer tower falls");
  const heart = g.units.find((u) => u.kind === "heart" && u.team === 1), hh = heart.hp;
  g.damage(h, heart, 500, "phys");
  check(heart.hp === hh, "the Heartwood is protected while its guards stand");
  check(g.damage(h, tower("top", 1), 300, "magic") === 0, "spells do not hurt buildings");
}
{ // shop
  const g = fresh(), h = g.playerHero;
  const gold = h.gold;
  check(g.buy(h, "boots") === true && h.items.includes("boots") && h.gold === gold - ITEM_BY_ID.boots.cost, "a hero at the fountain buys an item");
  h.x = 2000; h.y = 2000;
  const g2 = h.gold;
  check(g.buy(h, "flask") === "far" && h.gold === g2, "away from the fountain the shop refuses and the gold stays the same");
  h.x = 260; h.y = 3740; h.gold = 99999;
  for (let i = 0; i < 6; i++) g.buy(h, "flask");
  check(g.buy(h, "flask") === "full" && h.items.filter(Boolean).length === 6, "a hero holds at most six items");
  check(g.sell(h, 1) === true && h.items.filter(Boolean).length === 5, "selling frees a slot");
}
{ // levels and casting
  const g = fresh("wren"), h = g.playerHero;
  check(!g.levelSkill(h, 3), "R cannot be learned at level 1");
  check(g.levelSkill(h, 0) && h.ranks[0] === 1 && h.points === 0, "level 1 gives one skill point");
  g.giveXp(h, 1680);
  check(h.level === 5 && h.points === 4, `xp raises the level and gives points (level ${h.level}, ${h.points} points)`);
  g.giveXp(h, 700);
  check(h.level === 6 && g.levelSkill(h, 3), "R opens at level 6");
  const mana = h.mana;
  check(g.order(h, { type: "cast", slot: 0, x: h.x + 500, y: h.y - 500 }), "a learned skill can be cast");
  for (let i = 0; i < 20; i++) g.step();
  check(h.mana < mana && h.cds[0] > 0 && g.projectiles.some((p) => p.ab && p.ab.id === "pinshot"), "casting spends mana, starts the cooldown and fires the shot");
  check(!g.order(h, { type: "cast", slot: 0, x: h.x, y: h.y }), "a skill on cooldown does not cast");
}
{ // stag
  const g = fresh(); g.t = 400;
  for (let i = 0; i < 2; i++) g.step();
  const stag = g.units.find((u) => u.sub === "stag");
  check(!!stag, "the Old Stag stands in its pit");
  const h = g.playerHero, gold = h.gold;
  g.kill(stag, h);
  check(h.gold >= gold + 150 && g.has(h, "blessing"), "killing the Old Stag gives gold and the Stag's Blessing");
  check(g.feed.some((f) => f.kind === "stag" && f.team === 0), "the feed names the side that took the Stag");
}
{ // last hit gold
  const g = fresh(), h = g.playerHero;
  for (let i = 0; i < 30 * 16; i++) g.step();
  const c = g.units.find((u) => u.kind === "creep" && u.team === 1 && u.alive), gold = h.gold, lh = h.lh;
  g.kill(c, h);
  check(h.lh === lh + 1 && h.gold >= gold + c.gold, "the killing blow on an enemy creep gives its gold");
}
process.exit(fail ? 1 : 0);
