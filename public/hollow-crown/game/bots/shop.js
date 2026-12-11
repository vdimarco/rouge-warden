// Bot shopping and skill points (BIBLE 14 builds, BIBLE 4 ranks). Package G4.
// A bot works down its BUILDS list in order. For each entry it buys the whole item when it can pay the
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
  const build = C.BUILDS[heroId] || [];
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
    return null;
  }
  const part = miss[0];
  if (part && info.gold >= C.ITEMS[part].cost) {
    if (!bag.includes(null) && !sellDraught(rules, id, bag)) return null;
    return buy(rules, id, part);
  }
  return null;
}

function buy(rules, id, item) { return rules.onBuy(id, item).ok ? item : null; }
function sellDraught(rules, id, bag) {
  const k = bag.indexOf('mending-draught');
  return k >= 0 && rules.onSell(id, k).ok;
}
