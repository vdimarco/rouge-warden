// Bot shopping and skill points (BIBLE 14 builds, BIBLE 4 ranks). Package G4.
// P5B (R5): a bot works down its build line (info.build from rules.heroInfo: the line chosen by the enemy team's
// damage type, then the extras; C.BUILDS[hero] when the rules give none). For each entry it buys the whole item when it can pay the
// rest (held parts count toward the price, rules.onBuy), else the next missing part, else it waits.
// It sells its Mending Draught for room when the bag is full.

// Basic skill priority per hero after one point in each (Q, W, E by index 0..2). R is taken first
// whenever it can rank up. First three levels: one point in each basic, in this order.
export const SKILLS = Object.freeze({
  brannoc: { first: [0, 1, 2], main: [0, 1, 2] },
  sela: { first: [0, 2, 1], main: [0, 2, 1] },
  oriel: { first: [0, 1, 2], main: [0, 1, 2] },
  mirrow: { first: [1, 2, 0], main: [1, 2, 0] },
  gorrum: { first: [0, 1, 2], main: [1, 0, 2] },
  wren: { first: [0, 1, 2], main: [0, 1, 2] },
});

// Spend skill points. info: rules.heroInfo(id). Returns the number of points spent.
export function spendPoints(rules, id, heroId, info, rankAt) {
  let n = 0, left = info.points;
  const plan = SKILLS[heroId] || SKILLS.brannoc;
  while (left > 0) {
    let ok = rules.learn(id, 3).ok;
    if (!ok) for (const s of plan.first) if (rankAt(id, s) === 0 && rules.learn(id, s).ok) { ok = true; break; }
    if (!ok) for (const s of plan.main) if (rules.learn(id, s).ok) { ok = true; break; }
    if (!ok) break;
    n++; left--;
  }
  return n;
}

// The parts of item id still missing from a bag (array of item ids or nulls), parts used once.
// out: an array to fill (reused by callers that run every tick). Used bag slots are a bitmask.
export function missingParts(ITEMS, id, bag, out = []) {
  const from = ITEMS[id].from;
  let used = 0;
  out.length = 0;
  for (let p = 0; p < from.length; p++) {
    const k = slotOf(bag, from[p], used);
    if (k >= 0) used |= 1 << k; else out.push(from[p]);
  }
  return out;
}
// Gold value of the parts of item id already in the bag.
export function partsValue(ITEMS, id, bag) {
  const from = ITEMS[id].from;
  let used = 0, v = 0;
  for (let p = 0; p < from.length; p++) {
    const k = slotOf(bag, from[p], used);
    if (k >= 0) { used |= 1 << k; v += ITEMS[from[p]].cost; }
  }
  return v;
}
function slotOf(bag, part, used) {
  for (let j = 0; j < bag.length; j++) if (bag[j] === part && !(used & (1 << j))) return j;
  return -1;
}
// Item ids of info.items into bag (reused).
export function bagOf(info, bag) {
  bag.length = info.items.length;
  for (let k = 0; k < info.items.length; k++) bag[k] = info.items[k] ? info.items[k].id : null;
  return bag;
}
const BAG = [], MISS = [];

// One shopping step for a bot. state: { step } (index into the build). Buys at most one thing a call.
// Returns the item bought or null. Only works where rules.onBuy allows (near the fountain or dead).
export function shopStep(rules, C, heroId, id, info, state) {
  const build = buildOf(C, heroId, info);
  if (!info || !info.nearShop) return null;
  const bag = bagOf(info, BAG);
  // Refill the draught once the build is done.
  if (state.step >= build.length) {
    if (!bag.includes('mending-draught') && info.gold >= 200 && bag.includes(null)) return buy(rules, id, 'mending-draught');
    return null;
  }
  const want = build[state.step], it = C.ITEMS[want];
  const miss = missingParts(C.ITEMS, want, bag, MISS);
  const rest = it.cost - partsValue(C.ITEMS, want, bag);
  if (info.gold >= rest) {
    if (!bag.includes(null) && it.from.length === 0 && !(it.stack > 1 && bag.includes(want))) sellDraught(rules, id, bag);
    const r = rules.onBuy(id, want);
    if (r.ok) { state.step++; return want; }
    if (r.reason === 'full' && sellDraught(rules, id, bag)) { const r2 = rules.onBuy(id, want); if (r2.ok) { state.step++; return want; } }
    // P5B fix (R5 critic): past the core, a full bag swaps its cheapest item for the next extra (an upgrade), so a
    // finished build still spends late gold (median unspent gold at the end at most 1500)
    if (r.reason === 'full' && state.step >= (info.buildCore || 5) && swapCheapest(rules, C, id, info, want)) {
      const r2 = rules.onBuy(id, want); if (r2.ok) { state.step++; return want; }
    }
    return null;
  }
  const part = miss[0];
  if (part && info.gold >= C.ITEMS[part].cost) {
    if (!bag.includes(null) && !sellDraught(rules, id, bag)) return null;
    return buy(rules, id, part);
  }
  return null;
}

// The bot's buy list: the rules' line (info.build), else C.BUILDS[hero].
export function buildOf(C, heroId, info) {
  return (info && Array.isArray(info.build) && info.build.length ? info.build : C.BUILDS[heroId]) || [];
}
// Gold the bot still needs for its next build item (held parts count), or -1 when the list is done. For the
// brain's shop trips (bots/index.js wantShop).
export function wantGold(C, heroId, info, state) {
  const build = buildOf(C, heroId, info);
  if (!info || state.step >= build.length) return -1;
  const want = build[state.step];
  return C.ITEMS[want].cost - partsValue(C.ITEMS, want, bagOf(info, BAG));
}

// P5B: when to use the new item actives. v: { hp (0..1), enemyNear (enemy heroes within 7), fight (bool),
// target (enemy id or -1), tx, tz (its spot), allyHurt (an ally hero id within 8 under 45% HP or with a stun or root,
// or -1), home: [x, z], x, z }. -> the command for rules.itemCommand, or null. For brain.js useItems.
export function itemUse(rules, id, info, v) {
  if (!info || !rules) return null;
  for (let k = 0; k < info.items.length; k++) {
    const it = info.items[k];
    if (!it || it.slot < 0 || it.cd > 0) continue;
    if (it.id === 'tidecall-locket') {
      if (v.allyHurt >= 0) return rules.itemCommand(id, k, { target: v.allyHurt });
      if (v.hp < 0.4 && v.enemyNear > 0) return rules.itemCommand(id, k, { target: id });
    }
    if (it.id === 'kilnplate' && v.fight && v.enemyNear > 0) return rules.itemCommand(id, k, {});
    if (it.id === 'skipstone-boots') {
      // chase a low target, or skip toward home when low and chased
      if (v.fight && v.target >= 0 && v.hp > 0.5) return rules.itemCommand(id, k, { x: v.tx, z: v.tz });
      if (v.hp < 0.3 && v.enemyNear > 0 && v.home) {
        const dx = v.home[0] - v.x, dz = v.home[1] - v.z, d = Math.hypot(dx, dz) || 1;
        return rules.itemCommand(id, k, { x: v.x + dx / d * 6, z: v.z + dz / d * 6 });
      }
    }
    if (it.id === 'glimmer-dust' && v.hiddenNear && v.fight) return rules.itemCommand(id, k, { x: v.tx, z: v.tz });
  }
  return null;
}

// Sell the cheapest held item that costs less than item want, when the gold in hand plus its refund pays for want.
// Used late, once the bag is full of the build (bots past their core, the scripted player in economy.mjs).
export function swapCheapest(rules, C, id, info, want) {
  const cost = C.ITEMS[want].cost;
  let k = -1, low = Infinity;
  for (let j = 0; j < info.items.length; j++) {
    const x = info.items[j];
    if (!x || x.id === want) continue;
    const c = C.ITEMS[x.id].cost * (C.ITEMS[x.id].stack > 1 ? x.charges || 1 : 1);
    if (c < low) { low = c; k = j; }
  }
  if (k < 0 || low >= cost || info.gold + low * C.ECONOMY.shop.sellShare < cost) return false;
  return rules.onSell(id, k).ok;
}

function buy(rules, id, item) { return rules.onBuy(id, item).ok ? item : null; }
function sellDraught(rules, id, bag) {
  const k = bag.indexOf('mending-draught');
  return k >= 0 && rules.onSell(id, k).ok;
}
