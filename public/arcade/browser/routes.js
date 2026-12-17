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
// Each game owns its scenery, light and two portal colors. Only the ride
// between these places is random. In particular a new route through an
// existing collection cannot move the lake, the city, or the ancient shore.
const settings = {
  fish: 'lake 0 ffc027 34dcef',
  tidebreak: 'ruins 0 ffb436 6ee6ff',
  wild: 'clouds 2 f46954 79f1e8',
  vr: 'city 0 ff7030 ffbd27',
  crimson: 'canyon 2 ff3b44 ffa45a',
  'river-rush': 'forest 0 2ceecf ffcc3c',
  plungerd: 'lake 2 68eb61 ffb029',
  drain: 'tunnel 1 da7835 64dae5',
  brawl: 'lake 2 fc774d ffc423',
  pingpong: 'tunnel 2 ff7e42 67deff',
  'lake-brawl': 'ice 0 9aefff ff3d42',
  olympus: 'ruins 1 ffcb49 ff6713',
  moonwell: 'night 0 ffe489 7ecaff',
  primordia: 'cells 0 24efd2 ff436e',
  'ahead-of-the-light': 'warp 0 4acfff ff9841',
  'light-years-home': 'orbit 1 ffb972 9bdcff',
  'first-breath': 'cells 1 ffa894 ffce5a',
  frostwing: 'ice 2 41bbff ff8a2d',
  'ember-drift': 'orbit 2 ff713e ffbd26',
  'ember-tide': 'clouds 1 ff625a 61abff',
  'neon-revenant': 'city 1 45ebff ff3292',
  hairline: 'board 0 ff932a 6ad8ff',
  'ascii-front': 'tunnel 1 97fc71 ffad4a',
  'battle-tanks': 'board 2 5bfce6 acff84',
  breakthrough: 'clouds 0 64eb97 ffce43',
  'follow-suit': 'table 0 ffc738 ff4a4a',
  'silent-depth': 'reef 1 58dbed ffad37',
  'hollow-crown': 'ruins 2 ffaf32 79e7ff',
  rootfall: 'forest 2 ff882b bdff3d',
  'greenlight-fm': 'night 2 80edcd ffb563',
  gta: 'city 0 10e3ca ffb754',
  lab: 'board 1 ffb13e 49dcff',
  worlds: 'lake 1 5fffac ffbb4b',
  neon: 'city 2 c5ff28 ff3a94',
  echo: 'lake 0 ffdc48 9fffe6',
  tellme: 'table 1 f77840 66e6ad',
  plunge: 'clouds 0 ffa455 82e5ff',
  creek: 'forest 1 3df9e6 ffe597',
  tilt: 'orbit 0 ff77c8 41daff',
  rules: 'tunnel 0 ffd834 ff7829',
  afterlight: 'ice 1 ffd954 44edff',
  'last-light': 'night 2 ff8135 ffc53a',
  'lighthouse-keeper': 'lake 1 ffe852 ff5159',
  'echoes-under-ice': 'ice 2 6defff ffd65a',
  'last-train-home': 'city 1 ff4d95 4eeafa',
  'firefly-courier': 'forest 2 ffca52 cefe48',
  'mirage-runner': 'canyon 0 ffb148 ee6597',
  'orbital-gardener': 'orbit 1 7cebcb abff5d',
  'eleven-wells': 'blocks 1 ffb527 70e7ff',
  ledger: 'table 2 ffdb61 52dda4',
  riftwalk: 'city 2 f48f3d 59cbfc',
  'splat-isle': 'lake 2 ff8929 62daff',
  'gloam-downs': 'night 1 ff8934 ffcd4e',
  'neon-stack': 'city 1 ff2973 35e9ff',
  stacko: 'blocks 0 52ffce ff428b',
  misdeal: 'board 1 37faff ff5ddb',
  'flipside-duel': 'blocks 2 ffa932 3deaff',
};
export const locations = Object.fromEntries(
  Object.entries(settings).map(([id, value]) => {
    const [theme, weather, ...colors] = value.split(' ');
    return [id, { theme, weather: +weather, colors: colors.map((hex) => parseInt(hex, 16)) }];
  }),
);
const rides = {
  lake: 'boat plane kite balloon',
  ruins: 'plane boat kite balloon butterfly',
  clouds: 'kite balloon plane butterfly rocket',
  city: 'car plane rocket balloon',
  canyon: 'kite plane boat balloon rocket',
  forest: 'butterfly boat kite plane balloon',
  ice: 'plane car rocket orb kite',
  night: 'boat butterfly balloon orb plane',
  reef: 'sub orb',
  orbit: 'rocket orb butterfly',
  cells: 'orb butterfly sub',
  warp: 'rocket orb kite',
  table: 'butterfly orb kite',
  board: 'orb car rocket kite',
  tunnel: 'orb rocket kite butterfly',
  blocks: 'rocket orb kite butterfly',
};
// A few covers have a much more specific way of getting around.
const signatureRides = {
  fish: 'boat plane',
  tidebreak: 'boat plane kite',
  wild: 'kite balloon plane',
  vr: 'car kite plane',
  crimson: 'kite balloon plane',
  'river-rush': 'boat butterfly plane',
  'first-breath': 'orb butterfly',
  'ahead-of-the-light': 'rocket orb',
  'light-years-home': 'rocket orb',
  frostwing: 'plane rocket',
  'ember-tide': 'plane rocket kite',
  'silent-depth': 'sub orb',
  'greenlight-fm': 'car plane',
  gta: 'car plane',
  echo: 'boat plane',
  'last-train-home': 'car plane',
  'last-light': 'boat plane',
  'lighthouse-keeper': 'boat plane',
  creek: 'boat kite',
};
const gates = ['ring', 'diamond', 'hex', 'star', 'arch', 'square'];
const moves = ['swoop', 'climb', 'chase', 'slalom', 'dive', 'coast'];
const entrances = ['iris', 'sunrise', 'sweep', 'split', 'bloom', 'shutter'];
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
    function fresh(list, field, avoid = []) {
      const safe = list.filter(
        (x) => !nearby.some((p) => p[field] === x) && !avoid.some((p) => p[field] === x),
      );
      const available = safe.filter((x) => !recent.some((p) => p[field] === x));
      return safe.length ? pick(available.length ? available : safe) : null;
    }
    const start = locations[from] || locations.lab;
    const end = locations[to] || locations.lab;
    const { theme, weather } = start;
    const destination = end.theme;
    // A ride can keep its shape all the way, or trade it for a local one
    // when the terrain changes (a speedboat cannot drive on a freeway).
    function options(id, setting, field) {
      // If both neighboring routes already use the two favorite vehicles,
      // a third vehicle from the same landscape can still connect the games.
      const eligible = (list) =>
        list.split(' ').filter((x) => !nearby.some((p) => p !== plans[i] && p[field] === x));
      const favorites = signatureRides[id] && eligible(signatureRides[id]);
      return favorites?.length ? favorites : eligible(rides[setting]);
    }
    const departures = options(from, theme, 'vehicle');
    const arrivals = options(to, destination, 'arrive');
    const candidates = [];
    for (const [a, vehicle] of departures.entries()) {
      const used = plans.filter((p) => p.theme === theme && p.vehicle === vehicle);
      for (const [b, arrive] of arrivals.entries()) {
        const native = (a === 0 ? 1.5 : 0) + (b === 0 ? 1.5 : 0);
        const rank =
          rand() * 10 +
          native +
          (vehicle === arrive ? 6 : 0) -
          (plans[i]?.vehicle === vehicle ? 100 : 0) -
          used.length * 9 -
          (recent.some((p) => p.vehicle === vehicle) ? 5 : 0) -
          (recent.some((p) => p.arrive === arrive) ? 3 : 0);
        candidates.push({ vehicle, arrive, rank, used });
      }
    }
    const { vehicle, arrive, used } = candidates.sort((a, b) => b.rank - a.rank)[0];
    // Several games can share a city. Reserve distinct reveals even when
    // their possible rides and the two neighboring camera moves overlap.
    const unseen = moves.filter((m) => !used.some((p) => p.move === m));
    const move = fresh(unseen, 'move') || fresh(moves, 'move');
    const same = used.filter((p) => p.move === move);
    const gate = fresh(gates, 'gate', same),
      enter = fresh(entrances, 'enter', same);
    const accent = pick(end.colors);
    const plan = {
      from,
      to,
      seed: code,
      theme,
      destination,
      vehicle,
      arrive,
      departureAccent: pick(start.colors),
      gate,
      move,
      enter,
      accent,
      sign: rand() < 0.5 ? -1 : 1,
      phase: rand() * Math.PI * 2,
      speed: rand() * 0.44 - 0.22,
      bend: 2.35 + rand() * 1.55,
      weather,
      arrivalWeather: end.weather,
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
