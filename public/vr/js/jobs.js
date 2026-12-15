// In Full Swing: missions and odd jobs. Mission 1, "Sludge Run" (the story's fast start): a gang runner with a clog bomb runs the
// streets to the Market drain; catch him before the timer runs out, beat his crew, and the bomb is defused. Missions 2, 3, 4 and 5
// (STORY_ROUTE) are a purse snatcher, a falling rescue, a roof fight and a pizza delivery. Odd jobs wait at markers after that route and pay
// Loonies: catch a falling person, carry a stranded window washer down, a pizza rush, a balloon chase, a rooftop brawl, a taxi
// fare (drive a car into the marker) and a purse snatcher to run down.
// Crimes also start near the hero now and then with a shout (a mugging, a getaway car, a leaking sludge tanker, a purse
// snatcher); swing close to take one, or it is over after a minute. One job runs at a time; walk or swing into a marker to take it. Nobody gets hurt when a job fails: it
// is a cartoon city. Pure: no three, no DOM; streetview.js draws the people, jobsview the markers and the balloon.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const JOB = {
  offers: 4, near: [90, 420], refresh: 650, markerR: 4.5, markerUp: 3, leave: 700, // a job is dropped when you go this far away
  catch: { fall: 7, fallMax: 22, reach: 2.8, delay: 3.5, reward: 30, clear: 3, out: 1.6 }, // clear: the drop under the edge ends this low (no ledge)
  // beat: the eighth-flush carry. pace and climb are a swing and a wall run, not a walk. A farther tower keeps the minute.
  washer: { grip: 60, beat: 36, pace: 16, climb: 8, spare: 10, reach: 2.6, reward: 40 },
  pizza: { speed: 12, spare: 18, reach: 4.5, reward: 25, bonus: 15 },
  balloon: { rise: 2.4, drift: 1.1, top: 170, high: 140, reach: 2.6, back: 4.5, slip: 1.2, clear: 5, reward: 20 }, // clear: it can be caught once this high. high: a free balloon this far up heats the card
  brawl: { time: 120, wave1: 4, wave2: 3, reward: 35 },
  // the Gauntlet: round after round on one roof until the hero is knocked out. Round n brings base + n goons (at most most), and
  // from round bruteFrom a brute, one more every bruteEvery rounds (at most brutes). Each round the gang walks pace faster (at
  // most paceMost) and winds up windupK shorter (never under windupMin s). Between rounds: rest s, and heal hearts back. It pays
  // reward Loonies times the round for each round cleared. The roof is city.arena (city.js ARENA).
  gauntlet: { base: 2, most: 8, bruteFrom: 3, bruteEvery: 3, brutes: 2, pace: 0.05, paceMost: 1.35, windupK: 0.04, windupMin: 0.32,
    windup: 0.55, rest: 4, first: 2.5, heal: 2, reward: 5 },
  // press: past this gap the runner leaves the jog. ramp: seconds to reach fast. ease: seconds to fall back to the jog.
  sludge: { speed: 5.4, fast: 7.4, press: 46, ramp: 2, ease: 0.7, crew: 3, runnerHp: 2, reward: 50 },
  // taxi: the fare's drop is this far off; the clock gives this road speed plus spare; get out for longer than walk and they leave
  taxi: { near: 260, far: 560, speed: 13, spare: 20, reach: 9, walk: 4, reward: 35, tip: 20, hail: 6 },
  thief: { speed: 6.3, fast: 9.2, press: 28, ramp: 1.2, ease: 0.6, hops: [4, 6], reward: 30 },
  // crimes near the hero: one every every[0]..every[1] s while no job runs, near[0]..near[1] m away, taken from take m, gone
  // after last s. The first comes after first s of free play.
  crime: { every: [45, 80], first: 40, near: [50, 150], take: 28, last: 60 },
  mugging: { crew: 3, time: 90, reward: 30 },
  // beat: the ninth flush. An odd-job getaway keeps speed.
  getaway: { speed: 17, beat: 24, hops: [5, 8], crew: 2, reward: 40, swerve: 0.5, spare: 8 },
  tanker: { crew: 3, time: 100, seals: 3, reward: 45 },
  // stay: metres on the ground that fill the hold. Leaving the lid, or the ground, slips it at twice that rate.
  lid: { stay: 4, hold: 6, time: 24, reward: 25 },
  // radius: a pass counts inside this column. speed: across the ground, in the air. arm: leave, then wait, before the next pass.
  gust: { radius: 6, need: 3, speed: 11, arm: 0.4, time: 28, reward: 25, lift: 7 },
  // reach: on the ground, this close, the wheel stops. speed: it rolls along the street.
  wheel: { reach: 4.5, speed: 8, time: 18, reward: 30, bump: 5 },
  // rise: the kite climbs. hold: seconds in the air above it. radius: across the ground. slip: the hold falls back this fast.
  kite: { rise: 4, hold: 4, radius: 8, time: 22, reward: 25, tug: 6, lift: 9, top: 90, slip: 2 },
  // span: the line's length. height: above the street. reach: how close a swing has to come. speed: across the ground.
  line: { span: 18, height: 8, reach: 3.5, speed: 9, time: 16, reward: 25, ride: 14, hop: 8 },
};
// the crime shouts (the hero's own words, as in the comics) and the quips after a crime is stopped
export const CRIME_LINES = {
  mugging: ["Someone's getting mugged over there!", "A mugging! Not on my watch!"],
  getaway: ["A getaway car! Don't let it get away!", "They robbed the bank! Stop that car!"],
  tanker: ["A sludge tanker is leaking! It'll flood the block!", "That tanker is about to blow!"],
  thief: ["Stop, thief!", "A purse snatcher! Get him!"],
};
export const QUIPS = ["Caught you!", "That's a clean sweep.", "Flushed out!", "All in a day's plunge.", "Back to the sewer with you."];
// Gauntlet round n (1, 2, ...): { goons, brutes, pace, windup }
export function gauntletRound(n) {
  const G = JOB.gauntlet;
  n = Math.max(1, Math.floor(n));
  const brutes = n < G.bruteFrom ? 0 : Math.min(G.brutes, 1 + Math.floor((n - G.bruteFrom) / G.bruteEvery));
  return { goons: Math.min(G.most, G.base + n), brutes, pace: Math.min(G.paceMost, 1 + G.pace * (n - 1)), windup: Math.max(G.windupMin, G.windup * (1 - G.windupK * (n - 1))) };
}
// Loonies for a Gauntlet that cleared rounds rounds
export const gauntletPay = (rounds) => (JOB.gauntlet.reward * rounds * (rounds + 1)) / 2;
// A miss names itself and one thing to do on the retry. No payoff word: a win owns that.
export const MISS = {
  away: { title: "GOT AWAY", detail: "Stay close. A swing beats a jog.", short: "SWING IN" },
  drain: { title: "IT BLEW", detail: "Catch the runner before the drain.", short: "SWING IN" },
  time: { title: "TOO SLOW", detail: "Close the gap before the clock wins.", short: "CLOSER" },
  dumpster: { title: "MISSED", detail: "Catch them in the air, above the street.", short: "CATCH" },
  drainpipe: { title: "SLID", detail: "Reach the washer before his grip goes.", short: "REACH" },
  cold: { title: "COLD", detail: "The roof was too far for that clock.", short: "FASTER" },
  gone: { title: "GONE", detail: "Grab the balloon before it clears the roofs.", short: "GRAB" },
  knockout: { title: "DOWN", detail: "Dodge the wind-up, then hit back.", short: "DODGE" },
  left: { title: "LEFT IT", detail: "Stay with the job.", short: "STAY" },
  walked: { title: "WALKED OFF", detail: "Stay in the car.", short: "DRIVE" },
  late: { title: "TOO SLOW", detail: "The fare needed a faster street.", short: "FASTER" },
  flood: { title: "IT BURST", detail: "Seal the leak, then clear the crew.", short: "SEAL" },
  popped: { title: "POPPED", detail: "Stay on the lid until it seats.", short: "HOLD" },
  blown: { title: "BLOWN OFF", detail: "Swing through the gust three times.", short: "SWING" },
  rolled: { title: "ROLLED OFF", detail: "Get on the ground in front of the wheel.", short: "LAND" },
  risen: { title: "IT ROSE", detail: "Stay above the kite until you have it.", short: "ABOVE" },
  snapped: { title: "MISSED IT", detail: "Swing onto the line.", short: "SWING" },
};
export const JOB_NAMES = { gauntlet: "The Gauntlet", sludge: "Sludge Run", catch: "Catch!", washer: "Window Washer", pizza: "Pizza Rush", balloon: "Balloon Chase", brawl: "Rooftop Brawl", taxi: "Taxi!", thief: "Stop, Thief!", mugging: "Mugging", getaway: "Getaway Car", tanker: "Sludge Tanker", lid: "Seat the Lid", gust: "Through the Gust", wheel: "Loose Wheel", kite: "Hold the Kite", line: "Ride the Line" };
// After the Sludge Run the story is four different jobs, in this order. The twelve clogs stay in the city and still wake the King.
export const STORY_ROUTE = [
  { type: "thief", mission: "MISSION 2", pending: "Stop the purse snatcher", scene: "mission2" },
  { type: "catch", mission: "MISSION 3", pending: "Catch the person falling", scene: "mission3" },
  { type: "brawl", mission: "MISSION 4", pending: "Clear the Sludge Gang off the roof", scene: "mission4" },
  { type: "pizza", mission: "MISSION 5", pending: "Get the pizza to the roof", scene: "mission5" },
];
// How far from the hero a story job is placed, in metres. Close enough to reach, far enough to be a swing.
export const STORY_NEAR = { thief: [18, 55], catch: [36, 130], brawl: [40, 170], pizza: [24, 90] };
// what the marker says, and the toast when you take the job
export const JOB_LINES = {
  catch: "Someone is falling off a roof! Catch them.",
  washer: "A window washer's platform broke. Get him down.",
  pizza: "Pizza Rush: deliver it hot.",
  balloon: "A kid lost a balloon. Get it back!",
  brawl: "The Sludge Gang took this roof. Clear it.",
  gauntlet: "The Gauntlet: wave after wave. How long can you last?",
  taxi: "A fare! Get them across town, fast.",
  thief: "Stop, thief! A goon grabbed a purse. Run him down!",
  sludge: "Catch the runner before he reaches the drain.",
  mugging: "Three goons are mugging someone. Stop them!",
  getaway: "Rope the getaway car to stop it, then deal with the crew.",
  tanker: "Hit the leak three times with your wrist lines and beat the crew.",
  lid: "The lid is rattling. Stand on it until it seats.",
  gust: "A gust is kicking up. Swing through it three times.",
  wheel: "A wheel got loose. Get on the ground in front of it.",
  kite: "A kite is getting away. Stay above it.",
  line: "A line is strung across the street. Swing onto it.",
};
// jobs that take you far from their marker: no "left it behind" for these
const ROAMS = { sludge: true, taxi: true, thief: true, getaway: true };
const CRIMES = ["mugging", "getaway", "tanker", "thief"];
const TANKER_PAINT = [0.48, 0.56, 0.16], GETAWAY_PAINT = [0.12, 0.12, 0.13];
const KID = { shirt: [0.95, 0.5, 0.2], pants: [0.2, 0.3, 0.6], skin: [0.85, 0.62, 0.45] };
const WASHER = { shirt: [0.2, 0.55, 0.85], pants: [0.25, 0.25, 0.3], skin: [0.66, 0.45, 0.3] };
const FARE = { shirt: [0.55, 0.2, 0.6], pants: [0.15, 0.15, 0.2], skin: [0.72, 0.52, 0.38] };
const VICTIM = { shirt: [0.9, 0.35, 0.45], pants: [0.3, 0.3, 0.4], skin: [0.92, 0.74, 0.6] };
const FALLER = { shirt: [0.95, 0.9, 0.3], pants: [0.3, 0.2, 0.15], skin: [0.96, 0.78, 0.62] };

export function createJobs({ city, combat, cars = null, seed = 4711 }) {
  const crewScratch = [];
  const r = rng(seed);
  const J = {
    active: null, offers: [], events: [], crimesOn: false, people: [], balloons: [], done: {}, failed: {}, story: { sludge: false, route: 0 }, offersOn: true,
    stats: { started: 0, done: 0, failed: 0 },
  };
  let nextId = 1, offerAt = null, hailT = 0, crimeT = JOB.crime.first;
  const emit = (e) => { J.events.push(e); if (J.events.length > 64) J.events.shift(); };
  const tops = city.buildings.map((b) => ({ b, t: b.tiers[b.tiers.length - 1] }));
  const ground = (x, z) => (city.isWater(x, z) ? 0 : Math.max(0, city.groundY(x, z)));
  const roofCentre = (b) => { const t = b.tiers[b.tiers.length - 1]; return { x: (t.minX + t.maxX) / 2, y: b.roofY, z: (t.minZ + t.maxZ) / 2 }; };
  // a street point near (x, z): the nearest road centre line (the street model of street.js)
  function streetNear(x, z) {
    const S = city.streets;
    let best = null, bd = Infinity;
    for (const at of S.xs) { const d = Math.abs(x - at); if (d < bd && z < 260) { bd = d; best = { x: at + 6, y: 0, z }; } }
    for (const at of S.zs) { const d = Math.abs(z - at); if (d < bd) { bd = d; best = { x, y: 0, z: at + 6 }; } }
    if (best && (city.collideSphere(best.x, 1, best.z, 0.8) || city.isWater(best.x, best.z))) return null;
    return best;
  }
  // A thief's run from (x, z): hops along the street grid from crossing to crossing, never back the way he came, each point
  // clear of buildings and water. Points sit on the road centre lines (a little off, on his lane).
  function streetRun(x, z, hops) {
    const S = city.streets, xs = S.xs, zs = S.zs;
    let i = 0, j = 0;
    for (let k = 1; k < xs.length; k++) if (Math.abs(xs[k] - x) < Math.abs(xs[i] - x)) i = k;
    for (let k = 1; k < zs.length; k++) if (Math.abs(zs[k] - z) < Math.abs(zs[j] - z)) j = k;
    const at = (a, b) => ({ x: xs[a] + 3, y: 0, z: zs[b] + 3 });
    const free = (q) => !city.collideSphere(q.x, 1, q.z, 0.8) && !city.isWater(q.x, q.z) && ground(q.x, q.z) < 0.5;
    const path = [at(i, j)];
    if (!free(path[0])) return null;
    let from = null;
    for (let n = 0; n < hops; n++) {
      const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([di, dj]) => {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= xs.length || b >= zs.length || (from && from[0] === a && from[1] === b)) return false;
        const q = at(a, b), p0 = at(i, j);
        for (let f = 0.25; f < 1; f += 0.25) if (!free({ x: p0.x + (q.x - p0.x) * f, z: p0.z + (q.z - p0.z) * f })) return false;
        return free(q);
      });
      if (!steps.length) break;
      const [di, dj] = steps[Math.floor(r() * steps.length)];
      from = [i, j]; i += di; j += dj;
      path.push(at(i, j));
    }
    return path.length >= 3 ? path : null;
  }
  function pickRoof(fx, fz, lo, hi, minY, maxY, ok) {
    for (let k = 0; k < 60; k++) {
      const { b, t } = tops[Math.floor(r() * tops.length)];
      if (b.roofY < minY || b.roofY > maxY || t.maxX - t.minX < 10 || t.maxZ - t.minZ < 10) continue;
      const c = roofCentre(b), d = Math.hypot(c.x - fx, c.z - fz);
      if (d < lo || d > hi) continue;
      if (city.collideSphere(c.x, c.y + 1, c.z, 0.8)) continue;
      const q = { b, ...c };
      if (ok && !(q.extra = ok(b))) continue;
      return q;
    }
    return null;
  }
  // The edge of a roof that someone can fall from with a clear drop to the street: nothing under the fall line (no lower tier, no
  // ledge, no other building) above JOB.catch.clear m. Tries the middle and the quarters of each side; null when there is none.
  function clearEdge(b) {
    const t = b.tiers[b.tiers.length - 1], C = JOB.catch, sides = [];
    for (const f of [0.5, 0.25, 0.75]) {
      const mx = t.minX + (t.maxX - t.minX) * f, mz = t.minZ + (t.maxZ - t.minZ) * f;
      sides.push([t.maxX, mz, 1, 0], [t.minX, mz, -1, 0], [mx, t.maxZ, 0, 1], [mx, t.minZ, 0, -1]);
    }
    for (const [ex, ez, nx, nz] of sides) {
      const ox = ex + nx * C.out, oz = ez + nz * C.out;
      if (city.isWater(ox, oz)) continue;
      let blocked = false;
      for (const w of [0, 0.6, -0.6]) { // the body is a metre wide: the line and either side of it
        const px = ox + nz * w, pz = oz + nx * w, tb = city.topBelow(px, b.roofY - 0.5, pz, 0.5);
        if (tb && tb.y > C.clear) { blocked = true; break; }
      }
      if (!blocked) return { ex, ez, nx, nz, ox, oz };
    }
    return null;
  }

  /* ---------------- offers: markers round the player ---------------- */
  function makeOffer(type, fx, fz, near = JOB.near) {
    const [lo, hi] = near;
    let at = null, extra = {};
    if (type === "catch") { const q = pickRoof(fx, fz, lo, hi, 45, 150, clearEdge); if (q) { at = { x: q.x, y: q.y, z: q.z }; extra.bid = q.b.id; extra.edge = q.extra; } }
    else if (type === "gauntlet") { const q = arena(); if (q) { at = { x: q.x, y: q.y, z: q.z }; extra.bid = q.b.id; extra.rect = q.rect; } }
    else if (type === "brawl") { const q = pickRoof(fx, fz, lo, hi, 14, 70); if (q) { at = { x: q.x, y: q.y, z: q.z }; extra.bid = q.b.id; } }
    else if (type === "washer") {
      // the washer hangs on the face that looks on to a street, at 40 to 70 % of the height
      const hangOn = (b) => {
        const t = b.tiers[0], faces = [[t.maxX, (t.minZ + t.maxZ) / 2, 1, 0], [t.minX, (t.minZ + t.maxZ) / 2, -1, 0], [(t.minX + t.maxX) / 2, t.maxZ, 0, 1], [(t.minX + t.maxX) / 2, t.minZ, 0, -1]];
        for (const [x, z, nx, nz] of faces) {
          const sx = x + nx * 8, sz = z + nz * 8;
          if (city.collideSphere(sx, 1, sz, 1) || city.isWater(sx, sz)) continue;
          const hy = Math.min(t.y1, b.roofY) * (0.4 + 0.3 * r());
          return { at: { x: sx, y: ground(sx, sz), z: sz }, hang: { x: x + nx * 0.45, y: hy, z: z + nz * 0.45, nx, nz } };
        }
        return null;
      };
      const tall = (b) => {
        const t = b.tiers[b.tiers.length - 1];
        return b.roofY >= 55 && b.roofY <= 200 && t.maxX - t.minX >= 10 && t.maxZ - t.minZ >= 10;
      };
      // a close band (the eighth flush) walks the towers in range. A wide band keeps the old random pick.
      if (hi <= 180) {
        const hits = [];
        for (const { b } of tops) {
          if (!tall(b)) continue;
          const c = roofCentre(b), d = Math.hypot(c.x - fx, c.z - fz);
          if (d < lo || d > hi) continue;
          const w = hangOn(b);
          if (w) hits.push(w);
        }
        if (hits.length) { const w = hits[Math.floor(r() * hits.length)]; at = w.at; extra.hang = w.hang; }
      } else {
        const q = pickRoof(fx, fz, lo, hi, 55, 200);
        if (q) { const w = hangOn(q.b); if (w) { at = w.at; extra.hang = w.hang; } }
      }
    } else if (type === "getaway") {
      // the car starts on a crossing and runs the grid
      for (let k = 0; k < 40 && !at; k++) {
        const a = r() * Math.PI * 2, d = lo + r() * (hi - lo), path = streetRun(fx + Math.cos(a) * d, fz + Math.sin(a) * d, JOB.getaway.hops[0] + Math.floor(r() * (JOB.getaway.hops[1] - JOB.getaway.hops[0] + 1)));
        if (path) { at = path[0]; extra.path = path; }
      }
    } else {
      // the pizza shop, the kid with the balloon, a mugging, a tanker, a loose wheel, a kite and a line are on a street
      for (let k = 0; k < 40 && !at; k++) {
        const a = r() * Math.PI * 2, d = lo + r() * (hi - lo);
        const q = streetNear(fx + Math.cos(a) * d, fz + Math.sin(a) * d);
        if (q && Math.hypot(q.x - fx, q.z - fz) >= lo && Math.hypot(q.x - fx, q.z - fz) <= hi + 20) at = q;
      }
    }
    if (!at) return null;
    return { id: nextId++, type, name: JOB_NAMES[type], x: at.x, y: at.y, z: at.z, ...extra };
  }
  function refreshOffers(fx, fz) {
    offerAt = { x: fx, z: fz };
    J.offers = [];
    const types = ["catch", "washer", "pizza", "balloon", "brawl", "taxi", "thief", "wheel", "kite", "line"].sort(() => r() - 0.5).slice(0, JOB.offers);
    for (const t of types) { const o = makeOffer(t, fx, fz); if (o) J.offers.push(o); }
    // the Gauntlet's marker is always there, on the same roof
    const g = makeOffer("gauntlet", fx, fz);
    if (g) J.offers.push(g);
  }
  // The Gauntlet's roof: chosen with the city (city.js pickArena), so the roof props keep off it. { b, x, y, z, rect } or null.
  let arenaRoof;
  function arena() {
    if (arenaRoof !== undefined) return arenaRoof;
    const a = city.arena, b = a && city.buildings.find((q) => q.id === a.bid);
    return (arenaRoof = b ? { b, x: a.x, y: a.y, z: a.z, rect: { ...a.rect } } : null);
  }
  J.arena = () => { const q = arena(); return q && { x: q.x, y: q.y, z: q.z, rect: { ...q.rect }, bid: q.b.id }; };

  // A crime near the hero (type: one of CRIMES, or null for any): an offer that shouts, has a marker and ends after JOB.crime.last
  // s. t: the game clock. Returns the offer or null.
  J.crime = function crime(type, h, t = 0) {
    const C = JOB.crime;
    crimeT = C.every[0] + r() * (C.every[1] - C.every[0]);
    const kinds = type ? [type] : CRIMES.slice().sort(() => r() - 0.5);
    for (const k of kinds) {
      if ((k === "getaway" || k === "tanker") && !cars) continue;
      const o = makeOffer(k, h.x, h.z, C.near);
      if (!o) continue;
      o.crime = true; o.until = t + C.last;
      J.offers = J.offers.filter((q) => !q.crime);
      J.offers.push(o);
      const lines = CRIME_LINES[k];
      emit({ type: "crime", job: k, line: lines[Math.floor(r() * lines.length)], x: o.x, y: o.y, z: o.z });
      return o;
    }
    return null;
  };

  /* ---------------- starting and ending ---------------- */
  // A clock that opened at 12 s or more heats in the last 8 s, or the last quarter, whichever is sooner.
  // A 3.5 s edge and a 1.2 s slip stay ink until the fall or the height. The crew's clock is a new opening.
  function clockHot(A) {
    if (!A || !(A.budget >= 12) || !(A.timer > 0)) return false;
    return A.timer <= Math.min(8, A.budget * 0.25);
  }
  function card(title, detail, goal, extra = {}) {
    const mission = J.active && J.active.mission;
    if (J.active && J.active.ready) {
      detail = "Move or swing to start.";
      extra.short = JOB_NAMES[J.active.type] + " · Move to start";
    }
    const hot = !!(extra.hot || clockHot(J.active) || /pulling away/i.test(detail || ""));
    return { title: mission ? mission + " · " + title : title, detail, short: extra.short || title, n: extra.n || 0, of: extra.of || 0, tag: J.active ? J.active.type : "", hot, goal: goal ? { x: goal.x, y: goal.y, z: goal.z } : null };
  }
  // The next story mission after the bomb, or null when that route is done or has not started.
  J.storyNext = function storyNext() {
    if (!J.story.sludge) return null;
    return STORY_ROUTE[J.story.route] || null;
  };
  // The current story mission was won. Returns the following step, or null when the route is finished. A different job does not move it.
  J.storyAdvance = function storyAdvance(type) {
    const step = J.storyNext();
    if (!step || step.type !== type) return { ok: false, next: null };
    J.story.route++;
    return { ok: true, next: STORY_ROUTE[J.story.route] || null };
  };
  // An offer of this job near the hero, or null. near is [min, max] metres. A catch needs a clear roof edge.
  J.prepare = function prepare(type, h, near) {
    const o = makeOffer(type, h.x, h.z, near || JOB.near);
    if (!o) return null;
    if (type === "catch" && !(o.bid && o.edge)) return null;
    if (type === "brawl" && !o.bid) return null;
    return o;
  };
  // Reload a chapter beside its actual objective. Choose a clear approach on the
  // thief's street or a nearby roof lip, with the next target in sight.
  J.chapterEntry = function chapterEntry(A) {
    const g = A.data.runner || A.data.p || A.data.drop || A.o;
    const street = !!A.data.runner, desired = street ? 24 : A.type === "pizza" ? 75 : 42;
    let best = null, score = Infinity;
    function consider(x, y, z) {
      const dx = g.x - x, dy = g.y - y, dz = g.z - z, d = Math.hypot(dx, dz);
      if (d < 15 || d > 150 || city.isWater(x, z) || city.collideSphere(x, y + 1, z, 0.85)) return;
      const ray = Math.hypot(dx, dy, dz);
      const blocked = city.raycast(x, y + 1.4, z, dx, dy, dz, ray - 0.6, {});
      const cost = Math.abs(d - desired) + Math.abs(dy) * 1.4 + (blocked ? 160 : 0);
      if (cost >= score) return;
      score = cost;
      best = { x, y, z, yaw: Math.atan2(-dx, -dz), pitch: clamp(Math.atan2(dy, d) - 0.1, -0.55, 0.24) };
    }
    if (street) {
      for (const [dx, dz] of [[-24, 0], [24, 0], [0, -24], [0, 24]]) {
        const x = g.x + dx, z = g.z + dz;
        if (ground(x, z) < 0.1) consider(x, 0, z);
      }
    }
    if (!best) for (const { b, t } of tops) {
      if (b.id === A.o.bid || t.maxX - t.minX < 6 || t.maxZ - t.minZ < 6) continue;
      if (g.x >= t.minX && g.x <= t.maxX && g.z >= t.minZ && g.z <= t.maxZ) continue;
      consider(clamp(g.x, t.minX + 1.8, t.maxX - 1.8), b.roofY, clamp(g.z, t.minZ + 1.8, t.maxZ - 1.8));
    }
    if (best && A.type === "catch") A.timer = A.budget = Math.hypot(g.x - best.x, g.z - best.z) / 14 + 6;
    if (best && A.type === "pizza") A.timer = A.budget = A.data.limit = Math.hypot(g.x - best.x, g.z - best.z) / JOB.pizza.speed + JOB.pizza.spare;
    return best;
  };
  // start a job of type at the offer o (or at the hero, for the story and the tests). opt.mission prefixes the card. opt.arrive gives a story Catch time to swing there.
  J.start = function start(type, o, h, opt) {
    if (J.active) end(false, "dropped", true);
    hailT = 0;
    // with no offer (the story, the tests): one made round the hero, or the hero's own spot
    o = o || (type !== "sludge" && makeOffer(type, h.x, h.z)) || { id: nextId++, type, name: JOB_NAMES[type], x: h.x, y: h.y, z: h.z };
    const A = { type, o, t: 0, phase: "go", timer: 0, data: {}, card: null, mission: (opt && opt.mission) || "" };
    J.active = A;
    J.offers = J.offers.filter((q) => q !== o);
    J.stats.started++;
    setup[type](A, h);
    if (type === "catch" && opt && opt.arrive && A.data && A.data.p && h) {
      const d = Math.hypot(A.data.p.x - h.x, A.data.p.z - h.z);
      A.timer = Math.max(A.timer, d / 14 + 6);
    }
    A.budget = A.timer;
    emit({ type: "start", job: type, line: JOB_LINES[type], mission: A.mission });
    return A;
  };
  function end(ok, why, quiet, more = {}) {
    const A = J.active;
    if (!A) return;
    combat.clearGroup("job");
    if (A.data && A.data.car && cars) cars.release(A.data.car);
    for (const p of J.people) p.on = false;
    J.people = []; J.balloons = [];
    J.active = null;
    J.card = null;
    if (ok) { J.done[A.type] = (J.done[A.type] || 0) + 1; J.stats.done++; if (A.type === "sludge") J.story.sludge = true; }
    else if (!quiet) { J.failed[A.type] = (J.failed[A.type] || 0) + 1; J.stats.failed++; }
    if (!quiet) emit({ type: ok ? "done" : "failed", job: A.type, why, reward: ok ? A.reward : 0, x: A.o.x, y: A.o.y, z: A.o.z, crime: !!A.o.crime, ...more });
    if (ok && A.o.crime) emit({ type: "say", line: QUIPS[Math.floor(r() * QUIPS.length)] });
    offerAt = null; // fresh offers round wherever you are
  }
  J.cancel = () => end(false, "cancelled", true);
  // The opening waits for a deliberate move or swing, even after a reload.
  J.holdChase = function holdChase(on) {
    const A = J.active;
    if (!A || A.type !== "sludge" || !A.data || A.data.crew) return;
    A.data.hold = !!on;
    const g = A.data.runner;
    if (g && g.on) g.speed = on ? 0 : JOB.sludge.speed;
  };
  const person = (look, x, y, z, pose, extra = {}) => {
    const p = { on: true, x, y, z, yaw: r() * 6.28, phase: 0, stride: 0, pose, poseT: 0, height: extra.height || 1, shirt: look.shirt, pants: look.pants, skin: look.skin, bp: 0, br: 0, lift: 0, ...extra };
    J.people.push(p);
    return p;
  };

  const setup = {
    sludge(A, h) {
      // the runner's path: from the street under the start roof along the z = 110 street, up the -234 street, along the z = 14
      // avenue to the Market drain under the -306 avenue
      const S = city.start;
      const path = [{ x: S.x, z: 110 }, { x: -234, z: 110 }, { x: -234, z: 14 }, { x: -300, z: 14 }, { x: -306, z: -40 }].map((p) => ({ x: p.x, y: 0, z: p.z }));
      const g = combat.spawn(path[0].x, 0, path[0].z, "job", { runner: true, hp: JOB.sludge.runnerHp, path: path.slice(1), speed: JOB.sludge.speed });
      A.data = { runner: g, drain: path[path.length - 1], crew: false };
      A.timer = routeLeft(g) / JOB.sludge.speed;
      A.reward = JOB.sludge.reward;
    },
    catch(A) {
      // someone slips off an edge of this roof with a clear drop to the street (clearEdge), so nothing stops the fall before you
      const b = city.buildings.find((q) => q.id === A.o.bid);
      const E = A.o.edge || clearEdge(b) || (() => { const t = b.tiers[b.tiers.length - 1]; return { ex: t.maxX, ez: (t.minZ + t.maxZ) / 2, nx: 1, nz: 0, ox: t.maxX + JOB.catch.out, oz: (t.minZ + t.maxZ) / 2 }; })();
      A.data = { p: person(FALLER, E.ex - E.nx * 0.6, b.roofY, E.ez - E.nz * 0.6, 14, { yaw: Math.atan2(-E.nx, -E.nz) }), out: { x: E.ox, z: E.oz }, vy: 0, falling: false, caught: false, warned: false };
      A.timer = JOB.catch.delay;
      A.reward = JOB.catch.reward;
    },
    washer(A, h) {
      const H = A.o.hang, W = JOB.washer;
      A.data = { p: person(WASHER, H.x, H.y - 1.6, H.z, 14, { yaw: Math.atan2(H.nx, H.nz) }), caught: false };
      // an odd job keeps the minute. The eighth flush is a swing: 36 s when he is close, longer only when the tower is far.
      let clock = W.grip;
      if (A.mission && h) {
        const d = Math.hypot(H.x - h.x, H.z - h.z), climb = Math.max(0, H.y - h.y);
        clock = Math.min(W.grip, Math.max(W.beat, d / W.pace + climb / W.climb + W.spare));
      }
      A.timer = clock;
      A.reward = W.reward;
    },
    pizza(A, h) {
      // a story delivery is a swing or two. An odd-job pizza still runs across town.
      const band = A.mission ? [70, 160] : [250, 460], wide = A.mission ? [40, 280] : [150, 600];
      const q = pickRoof(A.o.x, A.o.z, band[0], band[1], 18, 90) || pickRoof(A.o.x, A.o.z, wide[0], wide[1], 10, 120);
      A.data = { drop: q ? { x: q.x, y: q.y, z: q.z } : { x: city.start.x, y: city.start.y, z: city.start.z } };
      const d = Math.hypot(A.data.drop.x - A.o.x, A.data.drop.z - A.o.z);
      A.timer = A.data.limit = d / JOB.pizza.speed + JOB.pizza.spare;
      A.reward = JOB.pizza.reward;
    },
    balloon(A) {
      const kid = person(KID, A.o.x, A.o.y, A.o.z, 14, { height: 0.62 });
      const a = r() * Math.PI * 2;
      A.data = { kid, b: { x: A.o.x + 0.3, y: A.o.y + 1.4, z: A.o.z, vx: Math.cos(a) * JOB.balloon.drift, vz: Math.sin(a) * JOB.balloon.drift, held: false, free: false, color: [0.95, 0.15, 0.25] } };
      A.timer = JOB.balloon.slip;
      J.balloons = [A.data.b];
      A.reward = JOB.balloon.reward;
    },
    taxi(A, h) {
      // the fare gets in (out of sight in the car) and names a street across town
      let drop = null;
      for (let k = 0; k < 60 && !drop; k++) {
        const a = r() * Math.PI * 2, d = JOB.taxi.near + r() * (JOB.taxi.far - JOB.taxi.near);
        drop = streetNear(A.o.x + Math.cos(a) * d, A.o.z + Math.sin(a) * d);
      }
      drop = drop || { x: city.start.x, y: 0, z: 110 + 6 };
      const d = Math.hypot(drop.x - A.o.x, drop.z - A.o.z);
      A.data = { drop, out: 0 };
      A.timer = A.data.limit = d / JOB.taxi.speed + JOB.taxi.spare;
      A.reward = JOB.taxi.reward;
    },
    thief(A) {
      const C = JOB.thief, path = streetRun(A.o.x, A.o.z, C.hops[0] + Math.floor(r() * (C.hops[1] - C.hops[0] + 1)));
      const run = path || [{ x: A.o.x, y: 0, z: A.o.z }, { x: A.o.x + 80, y: 0, z: A.o.z }];
      const g = combat.spawn(A.o.x, 0, A.o.z, "job", { runner: true, hp: 1, path: run, speed: C.speed });
      const victim = person(VICTIM, A.o.x - 2, A.o.y, A.o.z, 14);
      A.data = { runner: g, victim, path: run };
      A.timer = routeLeft(g) / C.speed;
      A.reward = C.reward;
    },
    mugging(A) {
      const victim = person(VICTIM, A.o.x, A.o.y, A.o.z, 14);
      A.data = { victim };
      spawnRing(A.o, JOB.mugging.crew);
      A.timer = JOB.mugging.time;
      A.reward = JOB.mugging.reward;
    },
    getaway(A) {
      const C = JOB.getaway, pace = A.mission ? C.beat : C.speed, path = A.o.path || streetRun(A.o.x, A.o.z, C.hops[1]) || [{ x: A.o.x, y: 0, z: A.o.z }, { x: A.o.x + 120, y: 0, z: A.o.z }];
      const yaw = path.length > 1 ? Math.atan2(-(path[1].x - path[0].x), -(path[1].z - path[0].z)) : 0;
      const car = cars ? cars.jobCar(path[0].x, path[0].z, yaw, GETAWAY_PAINT, { path: path.slice(1), speed: pace }) : null;
      let len = 0;
      for (let i = 1; i < path.length; i++) len += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
      A.data = { car, path, pos: { x: path[0].x, y: 1.3, z: path[0].z }, stopped: false, crew: false };
      A.timer = len / pace + C.spare;
      A.reward = C.reward;
      if (!car) { A.data.stopped = true; A.data.crew = true; spawnRing(A.o, C.crew); } // no car to drive: only the crew
    },
    tanker(A) {
      const yaw = r() * Math.PI * 2;
      const car = cars ? cars.jobCar(A.o.x, A.o.z, yaw, TANKER_PAINT, { tanker: true }) : null;
      A.data = { car, leak: { x: A.o.x, y: 1.4, z: A.o.z }, seals: 0, glugT: 0 };
      spawnRing(A.o, JOB.tanker.crew);
      A.timer = JOB.tanker.time;
      A.reward = JOB.tanker.reward;
    },
    gauntlet(A, h) {
      const q = A.o.rect ? A.o : (() => { const a = arena(); return a ? { ...A.o, x: a.x, y: a.y, z: a.z, rect: a.rect } : A.o; })();
      A.o = q;
      A.data = { round: 0, rest: JOB.gauntlet.first, cleared: 0, best: 0 };
      A.reward = 0;
    },
    brawl(A) {
      A.data = { wave: 1 };
      spawnRing(A.o, JOB.brawl.wave1);
      A.timer = JOB.brawl.time;
      A.reward = JOB.brawl.reward;
    },
    lid(A) {
      A.data = { held: 0 };
      A.timer = JOB.lid.time;
      A.reward = JOB.lid.reward;
    },
    gust(A) {
      A.data = { n: 0, in: false, arm: 0 };
      A.timer = JOB.gust.time;
      A.reward = JOB.gust.reward;
    },
    wheel(A) {
      const o = A.o, S = city.streets;
      let axis = "z", best = Infinity;
      for (const at of S.xs) { const d = Math.abs(o.x - (at + 6)); if (d < best) { best = d; axis = "z"; } }
      for (const at of S.zs) { const d = Math.abs(o.z - (at + 6)); if (d < best) { best = d; axis = "x"; } }
      const dir = r() < 0.5 ? 1 : -1, sp = JOB.wheel.speed;
      A.data = { x: o.x, y: o.y || 0, z: o.z, vx: axis === "x" ? dir * sp : 0, vz: axis === "z" ? dir * sp : 0, flips: 0, stop: false };
      A.timer = JOB.wheel.time;
      A.reward = JOB.wheel.reward;
    },
    kite(A) {
      A.data = { y: Math.max(14, (A.o.y || 0) + 12), held: 0, tug: false, done: false };
      A.timer = JOB.kite.time;
      A.reward = JOB.kite.reward;
    },
    line(A) {
      const o = A.o, S = city.streets, C = JOB.line;
      let axis = "z", best = Infinity;
      for (const at of S.xs) { const d = Math.abs(o.x - (at + 6)); if (d < best) { best = d; axis = "z"; } }
      for (const at of S.zs) { const d = Math.abs(o.z - (at + 6)); if (d < best) { best = d; axis = "x"; } }
      const dir = r() < 0.5 ? 1 : -1;
      const x1 = o.x + (axis === "x" ? dir * C.span : 0);
      const z1 = o.z + (axis === "z" ? dir * C.span : 0);
      A.data = { x0: o.x, z0: o.z, x1, z1, y: C.height, t: 0, on: false, done: false };
      A.timer = C.time;
      A.reward = C.reward;
    },
  };
  function spawnRing(o, n) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r(), d = 3 + r() * 3;
      const g = combat.spawn(o.x + Math.cos(a) * d, o.y, o.z + Math.sin(a) * d, "job");
      g.aggro = true;
    }
  }

  // a Gauntlet round on the arena roof: brutes first, then the gang, round its middle and never over its edge
  function spawnRound(A, n) {
    const R = gauntletRound(n), o = A.o, q = o.rect;
    const put = (k, all, brute) => {
      const a = (k / all) * Math.PI * 2 + r() * 0.8, d = 4 + r() * 5;
      let x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d;
      if (q) { x = clamp(x, q.minX, q.maxX); z = clamp(z, q.minZ, q.maxZ); }
      const g = combat.spawn(x, o.y, z, "job", { brute, pace: R.pace, windup: brute ? undefined : R.windup });
      g.aggro = true;
    };
    const all = R.goons + R.brutes;
    for (let k = 0; k < all; k++) put(k, all, k < R.brutes);
    return R;
  }

  /* ---------------- the frame ---------------- */
  // h: the hero { x, y, z, vx, vy, vz, onGround, busy (driving or in a scene) }. Returns nothing; read J.events and J.card.
  J.update = function update(dt, t, h) {
    dt = clamp(dt || 0, 0, 0.1);
    if (!h) return;
    if (J.offersOn && !J.active && (!offerAt || Math.hypot(h.x - offerAt.x, h.z - offerAt.z) > JOB.refresh)) refreshOffers(h.x, h.z);
    // crimes: one now and then near the hero, with a shout; it is over after a minute if nobody comes
    if (J.offersOn && !J.active && !h.busy) {
      if (J.offers.some((o) => o.crime && t > o.until)) J.offers = J.offers.filter((o) => !(o.crime && t > o.until && (emit({ type: "crimeover", job: o.type, x: o.x, z: o.z }), true)));
      if (J.crimesOn && !J.offers.some((o) => o.crime) && (crimeT -= dt) <= 0) J.crime(null, h, t);
    }
    // a marker you walk or swing into starts its job
    // A taxi fare only gets into a car: the hero driving (busy, but in play) takes it, on foot it is a shout and no job.
    if (!J.active && J.offersOn) {
      hailT = Math.max(0, hailT - dt);
      for (const o of J.offers) {
        // a crime is taken from further off (and from any height): swing in close
        if (o.crime ? Math.hypot(h.x - o.x, h.z - o.z) >= JOB.crime.take : Math.hypot(h.x - o.x, h.z - o.z) >= JOB.markerR || Math.abs(h.y - o.y) >= JOB.markerUp) continue;
        if (o.type === "taxi" && !h.driving) {
          if (!h.busy && hailT <= 0) { hailT = JOB.taxi.hail; emit({ type: "say", line: "Taxi! Hey, you're not a taxi. Come back with a car!" }); }
          continue;
        }
        if (o.type !== "taxi" && h.busy) continue;
        J.start(o.type, o, h);
        break;
      }
    }
    const A = J.active;
    for (const p of J.people) p.poseT += dt;
    if (!A) { J.card = null; return; }
    A.t += dt;
    if (!ROAMS[A.type] && Math.hypot(h.x - A.o.x, h.z - A.o.z) > JOB.leave && !A.data.caught) { end(A.type === "gauntlet" && A.data.cleared > 0, "left", false, A.type === "gauntlet" ? { rounds: A.data.cleared, best: A.data.best } : {}); return; }
    run[A.type](A, dt, h);
  };
  const fmt = (s) => Math.max(0, Math.ceil(s)) + " s";
  const near3 = (a, b, d) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 < d * d;
  // The runner can accelerate. Use remaining path length, including the
  // approach to the first waypoint. Arrival is the only escape condition.
  function routeLeft(g) {
    let x = g.x, z = g.z, left = 0;
    for (let i = g.pathI; i < g.path.length; i++) {
      const p = g.path[i];
      left += Math.hypot(p.x - x, p.z - z);
      x = p.x; z = p.z;
    }
    return left;
  }
  function chaseCard(A, g, dt, h, cfg) {
    const sludge = A.type === "sludge", left = routeLeft(g);
    const pulling = !A.data.hold && pressRun(g, h, cfg, dt).pulling;
    if (!A.data.hold) A.timer = left / g.speed; // ETA for urgency only
    const progress = Math.ceil(left) + (sludge ? " m to drain" : " m to escape");
    const line = A.data.hold ? "Swing first. He waits until you do." : pulling ? "He's pulling away. Swing closer!" : sludge ? "Catch the runner before the drain." : "Run him down before he escapes.";
    return card((sludge ? "SLUDGE RUN · " : "STOP, THIEF! · ") + progress, line, g, { short: (sludge ? "Runner · " : "Thief · ") + progress });
  }
  // A chase you lose speeds up. Inside the press distance it eases back to the jog. A held lesson never calls this.
  function pressRun(g, h, C, dt) {
    const gap = Math.hypot(g.x - h.x, g.z - h.z);
    let heat = g.heat || 0;
    heat = gap > C.press ? Math.min(1, heat + dt / C.ramp) : Math.max(0, heat - dt / C.ease);
    g.heat = heat;
    g.speed = C.speed + (C.fast - C.speed) * heat;
    return { heat, pulling: heat >= 0.55, gap };
  }
  // carrying someone: they ride over the hero's left shoulder, and a landing on anything sets them down
  function carry(p, h) {
    const yaw = h.yaw || 0, rx = Math.cos(yaw), rz = -Math.sin(yaw);
    p.x = h.x - rx * 0.28; p.y = h.y + 1.25; p.z = h.z - rz * 0.28; p.yaw = yaw + Math.PI / 2;
    p.pose = 13; p.bp = 1.5; p.lift = 0; p.stride = 0;
  }
  function setDown(p, h) {
    const yaw = h.yaw || 0, rx = Math.cos(yaw), rz = -Math.sin(yaw);
    p.x = h.x - rx * 1.2; p.z = h.z - rz * 1.2; p.y = h.y; p.bp = 0; p.pose = 4; p.poseT = 0;
  }
  const run = {
    sludge(A, dt, h) {
      const D = A.data, g = D.runner;
      if (!D.crew && (!g.on || !combat.alive(g))) {
        // the runner is down: his crew jumps in, and a held clock starts with them
        D.hold = false;
        D.crew = true;
        for (let i = 0; i < JOB.sludge.crew; i++) { const a = (i / JOB.sludge.crew) * 6.28; const q = combat.spawn(g.x + Math.cos(a) * 5, g.y, g.z + Math.sin(a) * 5, "job"); q.aggro = true; }
        A.timer = A.budget = 40;
        emit({ type: "say", line: "Get him, boys!" });
      }
      if (!D.crew) {
        if (g.pathI >= g.path.length) { end(false, "drain"); return; }
        J.card = A.card = chaseCard(A, g, dt, h, JOB.sludge);
        return;
      }
      A.timer -= dt;
      const crew = combat.group("job", crewScratch);
      const left = crew.reduce((n, q) => n + (combat.alive(q) ? 1 : 0), 0);
      if (!left) { end(true, "defused"); return; }
      if (A.timer <= 0) { end(false, "time"); return; }
      const goal = crew.find((q) => combat.alive(q));
      J.card = A.card = card("SLUDGE RUN " + fmt(A.timer), "Beat his crew: " + left + " left", goal, { short: "Crew · " + left + " left · " + fmt(A.timer) });
    },
    catch(A, dt, h) {
      const D = A.data, p = D.p, C = JOB.catch;
      if (!D.falling && !D.caught) {
        A.timer -= dt;
        p.pose = 14;
        if (!D.warned && A.timer <= 1.5) { D.warned = true; emit({ type: "say", line: "Whoa, whoa! I'm slipping!" }); }
        if (A.timer <= 0) { D.falling = true; p.x = D.out.x; p.z = D.out.z; p.pose = 12; emit({ type: "say", line: "Aaah! Help!" }); }
      } else if (D.falling && !D.caught) {
        D.vy = Math.max(-C.fallMax, D.vy - C.fall * dt);
        p.y += D.vy * dt;
        const g = ground(p.x, p.z), tb = city.topBelow(p.x, p.y + 0.5, p.z, 0.3), floor = Math.max(g, tb ? tb.y : -Infinity);
        if (near3(p, { x: h.x, y: h.y + 1, z: h.z }, C.reach)) { D.caught = true; emit({ type: "caught", job: "catch" }); }
        else if (p.y <= floor + 0.3) { p.y = floor; p.pose = 11; p.bp = -1.4; end(false, "dumpster"); return; }
      }
      if (D.caught) {
        carry(p, h);
        if (h.onGround) { setDown(p, h); end(true, "safe"); return; }
      }
      A.card = card("CATCH!", D.caught ? "Land anywhere to set them down" : D.falling ? "Catch them before they hit the street!" : "They are on the edge. Get below them: " + Math.ceil(Math.max(0, A.timer)) + " s", D.caught ? null : p, { hot: D.falling && !D.caught, short: D.caught ? "Land to rescue" : D.falling ? "Catch them now!" : "Catch · Fall in " + fmt(A.timer) });
      J.card = A.card;
    },
    washer(A, dt, h) {
      const D = A.data, p = D.p;
      if (!D.caught) {
        A.timer -= dt;
        if (near3(p, { x: h.x, y: h.y + 1, z: h.z }, JOB.washer.reach)) { D.caught = true; emit({ type: "caught", job: "washer" }); }
        else if (A.timer <= 0) { p.pose = 11; end(false, "drainpipe"); return; }
      } else {
        carry(p, h);
        if (h.onGround && h.y < 1.5) { setDown(p, h); end(true, "safe"); return; }
      }
      A.card = card("WINDOW WASHER" + (D.caught ? "" : " " + fmt(A.timer)), D.caught ? "Take him down to the street" : "Reach him before his grip goes", D.caught ? { x: h.x, y: 0, z: h.z } : p, { short: D.caught ? "Down" : fmt(A.timer) });
      J.card = A.card;
    },
    pizza(A, dt, h) {
      A.timer -= dt;
      const D = A.data;
      if (near3(h, D.drop, JOB.pizza.reach)) { A.reward += Math.round(JOB.pizza.bonus * clamp(A.timer / D.limit, 0, 1) * 2); end(true, "delivered"); return; }
      if (A.timer <= 0) { end(false, "cold"); return; }
      A.card = card("PIZZA RUSH " + fmt(A.timer), "Deliver to the marked roof", D.drop, { short: "Deliver pizza · " + fmt(A.timer) });
      J.card = A.card;
    },
    balloon(A, dt, h) {
      const D = A.data, b = D.b, C = JOB.balloon;
      if (!b.free) {
        // the kid still holds it for a moment, then it slips away
        if ((A.timer -= dt) <= 0) { b.free = true; D.kid.pose = 14; emit({ type: "say", line: "Waaah! My balloon!" }); }
      } else if (!b.held) {
        b.y += C.rise * dt; b.x += b.vx * dt; b.z += b.vz * dt;
        if (b.y > A.o.y + C.clear && near3(b, { x: h.x, y: h.y + 1.6, z: h.z }, C.reach)) { b.held = true; emit({ type: "caught", job: "balloon" }); }
        else if (b.y > C.top) { end(false, "gone"); return; }
      } else {
        b.x = h.x; b.y = h.y + 2.6; b.z = h.z;
        if (Math.hypot(h.x - D.kid.x, h.z - D.kid.z) < C.back && Math.abs(h.y - D.kid.y) < 2) { D.kid.pose = 4; D.kid.poseT = 0; end(true, "returned"); return; }
      }
      A.card = card("BALLOON CHASE", b.held ? "Give it back to the kid" : "Grab it before it floats away, " + Math.round(b.y) + " m up", b.held ? D.kid : b, { hot: b.free && !b.held && b.y >= C.high });
      J.card = A.card;
    },
    taxi(A, dt, h) {
      const D = A.data, C = JOB.taxi;
      A.timer -= dt;
      // out of the car too long, and the fare walks off
      D.out = h.driving ? 0 : D.out + dt;
      if (D.out > C.walk) { end(false, "walked"); return; }
      if (h.driving && Math.hypot(h.x - D.drop.x, h.z - D.drop.z) < C.reach) {
        A.reward += Math.round(C.tip * clamp(A.timer / D.limit, 0, 1) * 2);
        emit({ type: "say", line: A.reward > C.reward ? "Wow, what a ride! Keep the change." : "Thanks. Here's your fare." });
        end(true, "dropped");
        return;
      }
      if (A.timer <= 0) { end(false, "late"); return; }
      A.card = card("TAXI! " + fmt(A.timer), h.driving ? "Drive the fare to the pin, " + Math.round(Math.hypot(D.drop.x - h.x, D.drop.z - h.z)) + " m" : "Get back in the car!", D.drop, { short: fmt(A.timer) });
      J.card = A.card;
    },
    thief(A, dt, h) {
      const D = A.data, g = D.runner;
      if (!g.on || !combat.alive(g)) {
        D.victim.pose = 4; D.victim.poseT = 0;
        emit({ type: "say", line: "My purse! Thank you!" });
        end(true, "caught");
        return;
      }
      if (g.pathI >= g.path.length) { end(false, "away"); return; }
      J.card = A.card = chaseCard(A, g, dt, h, JOB.thief);
    },
    mugging(A, dt, h) {
      A.timer -= dt;
      const crew = combat.group("job", crewScratch), left = crew.reduce((n, q) => n + (combat.alive(q) ? 1 : 0), 0);
      if (left === 0) { A.data.victim.pose = 4; A.data.victim.poseT = 0; emit({ type: "say", line: "Thank you! My hero!" }); end(true, "cleared"); return; }
      if (A.timer <= 0) { end(false, "time"); return; }
      A.card = card("MUGGING " + fmt(A.timer), left + " goons left", crew.find((q) => combat.alive(q)) || A.o, { short: fmt(A.timer), n: left });
      J.card = A.card;
    },
    getaway(A, dt, h) {
      A.timer -= dt;
      const D = A.data, c = D.car;
      if (c) { D.pos.x = c.x; D.pos.y = 1.3; D.pos.z = c.z; }
      if (!D.stopped) {
        if (!c || !c.on || (c.auto && c.auto.done) || A.timer <= 0) { end(false, "away"); return; }
        A.card = card("GETAWAY CAR " + fmt(A.timer), "Rope the car to stop it, " + Math.round(Math.hypot(c.x - h.x, c.z - h.z)) + " m", D.pos, { short: fmt(A.timer) });
      } else {
        // the car has stopped: the crew jumps out, and the job is done when they are down
        if (!D.crew && (!c || Math.abs(c.speed) < 0.5)) {
          D.crew = true;
          for (let i = 0; i < JOB.getaway.crew; i++) { const g = combat.spawn(D.pos.x + (i ? 2 : -2), 0, D.pos.z + 1.5, "job"); g.aggro = true; }
          emit({ type: "say", line: "Get the plumber!" });
        }
        const crew = combat.group("job", crewScratch), left = crew.reduce((n, q) => n + (combat.alive(q) ? 1 : 0), 0);
        if (D.crew && left === 0) { end(true, "stopped"); return; }
        A.card = card("GETAWAY CAR", D.crew ? left + " robbers left" : "Stopping...", crew.find((q) => combat.alive(q)) || D.pos, { n: left });
      }
      J.card = A.card;
    },
    tanker(A, dt, h) {
      A.timer -= dt;
      const D = A.data, crew = combat.group("job", crewScratch), left = crew.reduce((n, q) => n + (combat.alive(q) ? 1 : 0), 0), sealed = D.seals >= JOB.tanker.seals;
      if (!sealed && (D.glugT -= dt) <= 0) { D.glugT = 1.6; emit({ type: "leak", x: D.leak.x, y: D.leak.y, z: D.leak.z }); }
      if (sealed && left === 0) { emit({ type: "say", line: "Tanker's stable. That patch should hold." }); end(true, "sealed"); return; }
      if (A.timer <= 0) { end(false, "flood"); return; }
      const what = (sealed ? "Leak sealed" : "Seal the leak: " + D.seals + "/" + JOB.tanker.seals) + (left ? ", " + left + " goons left" : "");
      A.card = card("SLUDGE TANKER " + fmt(A.timer), what, sealed ? crew.find((q) => combat.alive(q)) || D.leak : D.leak, { short: fmt(A.timer), n: left });
      J.card = A.card;
    },
    gauntlet(A, dt, h) {
      const D = A.data, G = JOB.gauntlet;
      D.best = Math.max(D.best, combat.hits || 0);
      // A group pull hides its targets from attacks until they land. A full
      // health goon survives that landing, so the wave is still contested.
      const crew = combat.group("job", crewScratch);
      const left = crew.reduce((n, q) => n + (q.state === "pulled" || combat.alive(q) ? 1 : 0), 0);
      if (D.rest > 0) {
        D.rest -= dt;
        if (D.rest <= 0) {
          D.round++;
          const R = spawnRound(A, D.round);
          emit({ type: "round", n: D.round, goons: R.goons, brutes: R.brutes, x: A.o.x, y: A.o.y, z: A.o.z });
          if (R.brutes && D.round === G.bruteFrom) emit({ type: "say", line: "Whoa, that one's big. Punches won't stop him. When he charges, dodge!" });
        }
      } else if (left === 0) {
        D.cleared = D.round; D.rest = G.rest;
        A.reward = gauntletPay(D.cleared);
        combat.mend(G.heal);
        emit({ type: "roundClear", n: D.round, reward: A.reward, x: A.o.x, y: A.o.y, z: A.o.z });
      }
      const title = "THE GAUNTLET · ROUND " + Math.max(1, D.round + (D.rest > 0 ? 1 : 0));
      const detail = D.rest > 0 ? (D.round ? "Round " + D.round + " cleared! Next in " : "Get ready: ") + fmt(D.rest) : left + " left";
      // the gang is in plain sight on the roof: no marker beam over them (it would hide the goon in it); the roof is the goal only
      // for a hero who has left it
      const away = Math.hypot(h.x - A.o.x, h.z - A.o.z) > 24 || Math.abs(h.y - A.o.y) > 6;
      A.card = card(title, detail, away ? A.o : null, { short: "R" + Math.max(1, D.round), n: left });
      J.card = A.card;
    },
    brawl(A, dt, h) {
      A.timer -= dt;
      const crew = combat.group("job", crewScratch), left = crew.reduce((n, q) => n + (combat.alive(q) ? 1 : 0), 0);
      if (left === 0 && A.data.wave === 1) { A.data.wave = 2; spawnRing(A.o, JOB.brawl.wave2); emit({ type: "say", line: "More of them!" }); }
      else if (left === 0 && A.data.wave === 2) { end(true, "cleared"); return; }
      if (A.timer <= 0) { end(false, "time"); return; }
      A.card = card("ROOFTOP BRAWL " + fmt(A.timer), "Wave " + A.data.wave + " of 2: " + left + " left", crew.find((q) => combat.alive(q)) || A.o, { short: "Wave " + A.data.wave + "/2 · " + left + " left · " + fmt(A.timer), n: left });
      J.card = A.card;
    },
    lid(A, dt, h) {
      const C = JOB.lid;
      if (A.data.held >= C.hold) { end(true, "seated"); return; }
      A.timer -= dt;
      const on = Math.hypot(h.x - A.o.x, h.z - A.o.z) <= C.stay && !!h.onGround;
      if (on) A.data.held += dt;
      else if (A.data.held > 0) A.data.held = Math.max(0, A.data.held - dt * 2);
      if (A.data.held >= C.hold) { end(true, "seated"); return; }
      if (A.timer <= 0) { end(false, "popped"); return; }
      const left = Math.max(0, C.hold - A.data.held);
      const detail = on ? "Stay on the lid, " + left.toFixed(1) + " s" : A.data.held > 0 ? "It slipped. Get back on the lid." : "Stand on the lid.";
      A.card = card("SEAT THE LID " + fmt(A.timer), detail, A.o, { short: on ? "HOLD" : A.data.held > 0 ? "BACK" : "LID" });
      J.card = A.card;
    },
    gust(A, dt, h) {
      const C = JOB.gust;
      if (A.data.n >= C.need) { end(true, "through"); return; }
      A.timer -= dt;
      A.data.arm = Math.max(0, A.data.arm - dt);
      const dist = Math.hypot(h.x - A.o.x, h.z - A.o.z);
      const spd = Math.hypot(h.vx || 0, h.vz || 0);
      const inside = dist <= C.radius;
      if (!inside) A.data.in = false;
      else if (!A.data.in && A.data.arm <= 0 && !h.onGround && spd >= C.speed) {
        A.data.in = true;
        A.data.arm = C.arm;
        A.data.n += 1;
        emit({ type: "gust", x: h.x, y: h.y, z: h.z, n: A.data.n, of: C.need });
        if (A.data.n >= C.need) { end(true, "through"); return; }
      }
      if (A.timer <= 0) { end(false, "blown"); return; }
      const detail = A.data.n > 0 ? "Through it, " + A.data.n + "/" + C.need : "Swing through the gust.";
      A.card = card("SWING THROUGH " + fmt(A.timer), detail, A.o, { short: A.data.n > 0 ? A.data.n + "/" + C.need : "SWING" });
      J.card = A.card;
    },
    wheel(A, dt, h) {
      const C = JOB.wheel, D = A.data;
      if (D.stop) { end(true, "stopped"); return; }
      A.timer -= dt;
      const nx = D.x + D.vx * dt, nz = D.z + D.vz * dt;
      if (city.collideSphere(nx, 1, nz, 0.8) || city.isWater(nx, nz)) {
        D.vx = -D.vx; D.vz = -D.vz; D.flips += 1;
        if (D.flips > 4) { end(false, "rolled"); return; }
      } else { D.x = nx; D.z = nz; }
      const dist = Math.hypot(h.x - D.x, h.z - D.z);
      if (h.onGround && dist <= C.reach) {
        emit({ type: "wheel", x: D.x, y: 1.2, z: D.z, vx: D.vx, vz: D.vz });
        end(true, "stopped");
        return;
      }
      if (A.timer <= 0) { end(false, "rolled"); return; }
      const detail = !h.onGround && dist <= C.reach ? "Land in front of it." : "Get in front of it, " + Math.round(dist) + " m";
      A.card = card("STOP THE WHEEL " + fmt(A.timer), detail, { x: D.x, y: 1.2, z: D.z }, { short: "WHEEL" });
      J.card = A.card;
    },
    kite(A, dt, h) {
      const C = JOB.kite, D = A.data;
      if (D.done || D.held >= C.hold) { end(true, "held"); return; }
      A.timer -= dt;
      D.y = Math.min(C.top, D.y + C.rise * dt);
      const dist = Math.hypot(h.x - A.o.x, h.z - A.o.z);
      const above = !h.onGround && h.y >= D.y - 1 && dist <= C.radius;
      if (above) {
        D.held += dt;
        if (!D.tug) {
          D.tug = true;
          emit({ type: "kite", x: h.x, y: h.y, z: h.z, tug: true });
        }
      } else if (D.held > 0) {
        D.held = Math.max(0, D.held - dt * C.slip);
        if (D.held === 0) D.tug = false;
      }
      if (D.held >= C.hold) {
        emit({ type: "kite", x: A.o.x, y: D.y, z: A.o.z });
        end(true, "held");
        return;
      }
      if (A.timer <= 0) { end(false, "risen"); return; }
      const detail = above ? "Above it, " + D.held.toFixed(1) + " s" : D.held > 0 ? "It slipped. Get back above it." : "Stay above the kite.";
      A.card = card("HOLD THE KITE " + fmt(A.timer), detail, { x: A.o.x, y: D.y, z: A.o.z }, { short: above ? "ABOVE" : D.held > 0 ? "BACK" : "KITE" });
      J.card = A.card;
    },
    line(A, dt, h) {
      const C = JOB.line, D = A.data;
      if (D.done) { end(true, "across"); return; }
      const dx = D.x1 - D.x0, dz = D.z1 - D.z0;
      const len = Math.hypot(dx, dz) || 1;
      const vx = (dx / len) * C.ride, vz = (dz / len) * C.ride;
      if (D.on) {
        D.t += C.ride * dt;
        if (D.t >= C.span) {
          emit({ type: "line", x: D.x1, y: D.y, z: D.z1, hop: true, vx, vz });
          end(true, "across");
          return;
        }
        const u = D.t / C.span;
        emit({ type: "line", x: D.x0 + dx * u, y: D.y, z: D.z0 + dz * u, ride: true, vx, vz });
        A.card = card("RIDE THE LINE", "Along it.", { x: D.x0 + dx * u, y: D.y, z: D.z0 + dz * u }, { short: "RIDE" });
        J.card = A.card;
        return;
      }
      A.timer -= dt;
      const abx = dx, abz = dz, len2 = abx * abx + abz * abz || 1;
      let u = ((h.x - D.x0) * abx + (h.z - D.z0) * abz) / len2;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const dist = Math.hypot(h.x - (D.x0 + abx * u), h.z - (D.z0 + abz * u));
      const spd = Math.hypot(h.vx || 0, h.vz || 0);
      if (!h.onGround && Math.abs(h.y - D.y) <= 3 && dist <= C.reach && spd >= C.speed) {
        D.on = true;
        emit({ type: "line", x: h.x, y: D.y, z: h.z, catch: true });
        A.card = card("RIDE THE LINE", "Along it.", { x: D.x0, y: D.y, z: D.z0 }, { short: "RIDE" });
        J.card = A.card;
        return;
      }
      if (A.timer <= 0) { end(false, "snapped"); return; }
      A.card = card("RIDE THE LINE " + fmt(A.timer), "Swing onto the line.", { x: D.x0, y: D.y, z: D.z0 }, { short: "LINE" });
      J.card = A.card;
    },
  };
  // the hero was knocked out: a fight job is lost
  // The Gauntlet ends at a knock-out: it pays for every round cleared (no round cleared is a loss)
  J.knockedOut = () => {
    const A = J.active;
    if (A && A.type === "gauntlet") { A.reward = gauntletPay(A.data.cleared); end(A.data.cleared > 0, "knockout", false, { rounds: A.data.cleared, best: A.data.best }); return; }
    if (J.active && ["brawl", "sludge", "thief", "mugging", "getaway", "tanker"].includes(J.active.type)) end(false, "knockout");
  };
  // a rope that catches a falling person or the balloon catches them
  J.ropeTargets = function ropeTargets(h, out = []) {
    out.length = 0;
    const A = J.active;
    if (!A) return out;
    if (A.type === "catch" && A.data.falling && !A.data.caught) out.push({ id: "person", tag: "person", pos: A.data.p, radius: 1.4 });
    if (A.type === "balloon" && A.data.b.free && !A.data.b.held) out.push({ id: "balloon", tag: "balloon", pos: A.data.b, radius: 1.4 });
    if (A.type === "getaway" && !A.data.stopped && A.data.car) out.push({ id: "getaway", tag: "getaway", pos: A.data.pos, radius: 2.2 });
    if (A.type === "tanker" && A.data.seals < JOB.tanker.seals) out.push({ id: "leak", tag: "leak", pos: A.data.leak, radius: 1.6 });
    return out;
  };
  J.ropeCaught = function ropeCaught(id) {
    const A = J.active;
    if (!A) return false;
    if (id === "person" && A.type === "catch" && A.data.falling) { A.data.caught = true; emit({ type: "caught", job: "catch", rope: true }); return true; }
    if (id === "balloon" && A.type === "balloon" && A.data.b.free) { A.data.b.held = true; emit({ type: "caught", job: "balloon", rope: true }); return true; }
    if (id === "getaway" && A.type === "getaway" && !A.data.stopped) {
      // the plunger on the windscreen: the driver cannot see, swerves and stops
      A.data.stopped = true;
      if (cars && A.data.car) cars.stopCar(A.data.car, r() < 0.5 ? -JOB.getaway.swerve : JOB.getaway.swerve);
      emit({ type: "caught", job: "getaway", rope: true });
      return true;
    }
    if (id === "leak" && A.type === "tanker" && A.data.seals < JOB.tanker.seals) {
      A.data.seals++;
      emit({ type: "seal", n: A.data.seals, of: JOB.tanker.seals, x: A.data.leak.x, y: A.data.leak.y, z: A.data.leak.z });
      return true;
    }
    return false;
  };
  J.carrying = () => !!(J.active && J.active.data.caught && (J.active.type === "catch" || J.active.type === "washer"));
  J.info = () => ({
    active: J.active ? { type: J.active.type, phase: J.active.phase, timer: J.active.timer, t: J.active.t, crime: !!J.active.o.crime,
      data: { caught: !!J.active.data.caught, falling: !!J.active.data.falling, crew: !!J.active.data.crew, stopped: !!J.active.data.stopped, seals: J.active.data.seals || 0, passes: J.active.data.n || 0,
        run: J.active.data.runner && J.active.data.runner.on ? J.active.data.runner.speed : 0,
        heat: J.active.data.runner ? (J.active.data.runner.heat || 0) : 0,
        round: J.active.data.round || 0, cleared: J.active.data.cleared || 0, rest: J.active.data.rest || 0 } } : null,
    offers: J.offers.map((o) => ({ id: o.id, type: o.type, x: o.x, y: o.y, z: o.z, crime: !!o.crime })), crimeT, done: { ...J.done }, failed: { ...J.failed }, story: { ...J.story }, stats: { ...J.stats }, card: J.card,
  });
  return J;
}
