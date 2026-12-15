// A visit has a single random seed. Each crossing, including revisits, gets
// its own stream. Repainting a frame never consumes random numbers.
export function randomStream(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let n = Math.imul(state ^ (state >>> 15), 1 | state);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s, seed) {
  for (const ch of s) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  return seed >>> 0;
}
// Settings are weighted by both covers. Each row specifies the travelers
// that belong in this setting and the games most likely to lead there.
const places = {
  lake: ['plane boat kite balloon', 'fish wild brawl plunge creek echo splat-isle worlds'],
  reef: [
    'sub orb',
    'fish tidebreak silent-depth plunge creek echoes-under-ice moonwell drain primordia',
  ],
  clouds: [
    'balloon kite plane butterfly rocket',
    'wild vr brawl olympus pingpong first-breath breakthrough hairline orbital-gardener',
  ],
  city: [
    'car plane rocket balloon',
    'vr neon neon-revenant last-train-home gta riftwalk plungerd neon-stack',
  ],
  canyon: [
    'boat balloon plane kite rocket',
    'crimson drain plungerd olympus ember-tide mirage-runner river-rush',
  ],
  forest: [
    'butterfly kite boat balloon plane',
    'river-rush creek rootfall breakthrough firefly-courier gloam-downs echo worlds',
  ],
  ice: [
    'plane rocket orb kite balloon car',
    'lake-brawl frostwing plunge echoes-under-ice afterlight first-breath light-years-home',
  ],
  orbit: [
    'rocket orb butterfly kite',
    'tilt first-breath ahead-of-the-light light-years-home ember-drift frostwing orbital-gardener moonwell',
  ],
  tunnel: [
    'orb rocket kite butterfly',
    'pingpong tellme tilt misdeal hairline flipside-duel ascii-front battle-tanks follow-suit rules stacko eleven-wells lab',
  ],
  ruins: [
    'boat plane kite balloon butterfly',
    'olympus tidebreak river-rush follow-suit ledger last-light splat-isle rootfall lab',
  ],
  night: [
    'orb butterfly boat balloon kite plane',
    'last-light lighthouse-keeper moonwell neon-stack ember-drift ember-tide afterlight neon-revenant silent-depth',
  ],
};
const worlds = Object.entries(places).map(([theme, [ships, related]]) => ({
  theme,
  ships: ships.split(' '),
  related: related.split(' '),
}));
const gates = ['ring', 'diamond', 'hex', 'star', 'arch', 'square'];
const moves = ['swoop', 'climb', 'chase', 'slalom', 'dive', 'coast'];
const entrances = ['iris', 'sunrise', 'sweep', 'split', 'bloom', 'shutter'];
const colors = [0xffbc26, 0x22ece1, 0xff5876, 0xc693ff, 0x98ed58, 0xff872e, 0x61baff];
export function itinerary(ids, seed) {
  const plans = [],
    visits = ids.map(() => 0);
  const length = ids.length - 1;
  function generate(i) {
    const from = ids[i],
      to = ids[i + 1];
    const key = from + '/' + to + '/' + visits[i]++;
    const code = hash(key, seed),
      rand = randomStream(code);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const nearby = plans.filter((_, j) => Math.abs(i - j) <= 1);
    const recent = plans.filter((_, j) => Math.abs(i - j) <= 3);
    function fresh(list, field) {
      const available = list.filter((x) => !recent.some((p) => p[field] === x));
      return pick(
        available.length ? available : list.filter((x) => !nearby.some((p) => p[field] === x)),
      );
    }
    const candidates = [];
    for (const { theme, ships, related } of worlds) {
      if (nearby.some((p) => p.theme === theme)) continue;
      const affinity = (related.includes(from) ? 7 : 0) + (related.includes(to) ? 3 : 0);
      const seen = plans.filter((p) => p.theme === theme);
      for (const vehicle of ships) {
        if (nearby.some((p) => p.vehicle === vehicle)) continue;
        const close = recent.some((p) => p.vehicle === vehicle);
        // Make a themed departure from the lake; keep the first few
        // crossings particularly distinct even for a short visit.
        const water = from === 'fish' && ['lake', 'reef'].includes(theme);
        const native =
          {
            sub: 'reef',
            balloon: 'clouds',
            car: 'city',
            orb: 'tunnel',
            butterfly: 'forest',
            rocket: 'orbit',
            boat: 'lake',
          }[vehicle] === theme;
        const used = seen.filter((p) => p.vehicle === vehicle);
        if (used.length >= 3) continue;
        const rank =
          (water
            ? 25 + (['boat', 'plane', 'sub'].includes(vehicle) ? 8 : 0)
            : affinity + (native ? 3 : 0)) +
          rand() * 5 -
          used.length * 110 -
          (close ? 4 : 0) -
          (recent.some((p) => p.theme === theme) ? 6 : 0) -
          seen.length * 1.5;
        candidates.push({ theme, vehicle, rank });
      }
    }
    const { theme, vehicle } = candidates.sort((a, b) => b.rank - a.rank)[0];
    const allowed = moves.filter(
      (m) => !plans.some((p) => p.theme === theme && p.vehicle === vehicle && p.move === m),
    );
    const gate = fresh(gates, 'gate'),
      move = fresh(allowed, 'move'),
      enter = fresh(entrances, 'enter');
    const accent = fresh(colors, 'accent');
    const plan = {
      from,
      to,
      seed: code,
      theme,
      vehicle,
      gate,
      move,
      enter,
      accent,
      sign: rand() < 0.5 ? -1 : 1,
      phase: rand() * Math.PI * 2,
      speed: rand() * 0.44 - 0.22,
      bend: 2.35 + rand() * 1.55,
      weather: Math.floor(rand() * 3),
    };
    plans[i] = plan;
    return plan;
  }
  for (let i = 0; i < length; i++) generate(i);
  let last = null;
  // Reversing midway or coming straight back follows the exact same path.
  // After landing back at the departure, a new outbound trip can be different.
  const returned = new Set();
  function travel(offset) {
    const index = Math.floor(offset);
    if (Number.isInteger(offset)) {
      if (last === offset) returned.add(offset);
      last = null;
      return null;
    }
    if (last !== index && returned.delete(index)) generate(index);
    last = index;
    return plans[index];
  }
  return { plans, travel };
}
