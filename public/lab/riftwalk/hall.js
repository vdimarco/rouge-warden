// Riftwalk: the plain rules of the hall, with no drawing. The page (main.js) and the node test
// (qa/lab/riftwalk.test.mjs) share them.
// The hall is one Gaussian splat world in metres, with the floor at y = 0. Arcade cabinets stand in clusters against
// its walls, and each cluster belongs to one collection of the arcade: that is a zone. worlds/hall/screens.json says
// where each cabinet's screen is ({ zone, centre, right, up, normal, width, height }), where a visitor stands to see
// a zone's cluster, and where the rift ring above the cluster is. Each screen is a portal to one game. A rift ring
// takes the visitor to its zone.
export const GROW = 1.08;      // a portal covers a little more than the measured screen, so no bare glass shows at its rim

// The collections of the arcade, in the order of the homepage rows. The node test checks this list against the GROUPS
// array in public/index.html, so a game added to a row there cannot be missed here.
export const GROUPS = [
  { id: 'cottage', label: 'Cottage', color: '#ffcf4a', games: ['plungerd', 'drain', 'brawl', 'wild', 'fish', 'vr', 'pingpong', 'lake-brawl'] },
  { id: 'action', label: 'Action', color: '#ff2a2a', games: ['olympus', 'crimson', 'tidebreak', 'moonwell', 'primordia', 'river-rush', 'ahead-of-the-light', 'light-years-home', 'first-breath', 'frostwing', 'ember-drift', 'ember-tide', 'neon-revenant', 'hairline'] },
  { id: 'ascii', label: 'ASCII Scenes', color: '#d2f584', games: ['ascii-front', 'battle-tanks'] },
  { id: 'strategy', label: 'Strategy', color: '#f0c56a', games: ['breakthrough', 'follow-suit', 'silent-depth', 'rootfall', 'greenlight-fm', 'hollow-crown'] },
  { id: 'gta', label: 'GTA', color: '#f2c14e', games: ['gta'] },
  { id: 'lab', label: 'Lab', color: '#f0b848', games: ['lab', 'worlds', 'neon', 'echo', 'tellme', 'plunge', 'creek', 'tilt', 'rules', 'afterlight', 'last-light', 'lighthouse-keeper', 'echoes-under-ice', 'last-train-home', 'firefly-courier', 'mirage-runner', 'orbital-gardener', 'eleven-wells', 'ledger', 'riftwalk', 'splat-isle', 'gloam-downs', 'neon-stack', 'stacko', 'misdeal', 'flipside-duel'] },
];
// The hall does not offer a portal to itself.
export const SELF = 'riftwalk';

// The zones of the hall: one for each collection, in the order of the homepage rows, with the neon colour of its
// cluster of machines.
export const ZONES = [
  { id: 'cottage', label: 'Cottage', color: '#ffae3d', groups: ['cottage'] },
  { id: 'action', label: 'Action', color: '#ff3dd0', groups: ['action'] },
  { id: 'ascii', label: 'ASCII Scenes', color: '#7dff5a', groups: ['ascii'] },
  { id: 'strategy', label: 'Strategy', color: '#35c8ff', groups: ['strategy'] },
  { id: 'gta', label: 'GTA', color: '#c06bff', groups: ['gta'] },
  { id: 'lab', label: 'Lab', color: '#4f8dff', groups: ['lab'] },
];

// Private worlds: a door on the alley that is not a collection of games. Its world's files are sealed with a password
// (qa/lab/riftwalk-seal.mjs), and its door asks for the password before it opens. They are not on the zone buttons
// and not in the list of links. The page adds them after the zones, so a private world's index is ZONES.length + k.
export const PRIVATE = [
  { id: 'home', label: 'Home', color: '#ffd9a0', groups: [], locked: true },
];

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// A heading is a compass turn in radians: 0 looks along -z and a quarter turn looks along +x.
export const direction = heading => ({ x: Math.sin(heading), z: -Math.cos(heading) });
export const headingTo = (from, to) => Math.atan2(to.x - from.x, -(to.z - from.z));

// The games of one collection, as the arcade's list has them ({ id, name, sub, url, art, color }, from switch.js).
// A game id with no entry in that list is left out, and so is the hall itself.
export function gamesOf(groupId, games) {
  const group = GROUPS.find(g => g.id === groupId); if (!group) return [];
  const byId = new Map(games.map(g => [g.id, g]));
  return group.games.filter(id => id !== SELF && byId.has(id)).map(id => { const g = byId.get(id); return { id, title: g.name, sub: g.sub || '', url: g.url, art: g.art, color: g.color || group.color }; });
}
// The games of one zone: the games of its collections, one collection after the other.
export function zoneGames(zoneId, games) {
  const zone = ZONES.find(z => z.id === zoneId); if (!zone) return [];
  return zone.groups.flatMap(id => gamesOf(id, games));
}

// The machines of one zone, as indexes into the screens, in reading order for a visitor at the zone's station: clockwise
// round the visitor, which is from left to right along a row. The order starts after the widest gap between the
// zone's machines, so it starts at one end of the cluster and never in its middle. `facing` breaks a tie.
export function seats(zoneId, screens, station, facing = 0) {
  const from = { x: station[0], z: station[1] }, turn = a => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const mine = screens.map((s, i) => ({ i, zone: s.zone, at: turn(headingTo(from, { x: s.centre[0], z: s.centre[2] }) - facing) })).filter(e => e.zone === zoneId).sort((a, b) => a.at - b.at);
  if (mine.length < 2) return mine.map(e => e.i);
  let first = 0, widest = -1; mine.forEach((e, k) => { const before = mine[(k + mine.length - 1) % mine.length], gap = turn(e.at - before.at) || 2 * Math.PI; if (gap > widest + 1e-9) { widest = gap; first = k; } });
  return mine.slice(first).concat(mine.slice(0, first)).map(e => e.i);
}
// How many pages a zone needs on its machines, and which game each machine shows on one page: seat k of the zone
// takes game k of the page. The answer maps a screen index to a game; a machine with no game is left out.
export const pages = (count, machines) => machines < 1 ? 1 : Math.max(1, Math.ceil(count / machines));
export function assign(seatList, games, page = 0) {
  const out = new Map(), start = page * seatList.length;
  seatList.forEach((seat, k) => { const game = games[start + k]; if (game) out.set(seat, game); });
  return out;
}

// A rift ring as a place: a flat disc on the wall, with the same fields as a screen so pick, facing and neighbour
// treat it as one more place. Its width and height are the ring's diameter. A storefront door is a ring with a width
// and a height in place of a radius: an upright oval on the shop's front, picked by its box.
export function ringPlace(ring) {
  const n = ring.normal, up = [0, 1, 0], right = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]];
  return ring.width ? { ring: true, box: true, centre: ring.centre, right, up, normal: n, width: ring.width, height: ring.height } : { ring: true, centre: ring.centre, right, up, normal: n, width: ring.radius * 2, height: ring.radius * 2 };
}
// A room is a small world of its own for one zone, with machines around the point the visitor stands on. Its machines
// take games in order, clockwise: the first game is on the front machine, the next one is to its right, and so on round.
export function roomSeats(screens) {
  if (!screens.length) return [];   // a world with no machines (a private world)
  // Measured screens and frame grids carry their own order.
  if (screens.every(s => Number.isInteger(s.seat))) return screens.map((s, i) => ({ i, seat: s.seat })).sort((a, b) => a.seat - b.seat).map(e => e.i);
  const turn = a => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const front = screens.reduce((best, p) => Math.abs(wrap(p.heading)) < Math.abs(wrap(best.heading)) ? p : best, screens[0]).heading;
  return screens.map((p, i) => ({ i, at: turn(p.heading - front) })).sort((a, b) => a.at - b.at).map(e => e.i);
}
// A scenery room has no machines of its own, so its games hang in the air as portal frames: one frame for each game,
// close round the visitor on a curved wall in a grid, each column turned to face them. The whole grid fits in one
// view: four columns on a wide screen, two on a tall one, and the frames shrink until it fits between the bars at the
// top and the bottom of the page. A room with a few games has larger frames. No room shows more than FRAMES.most at once.
// The grid reads like a page: left to right, then the next row down. seat holds that order.
// A tall screen (a phone held upright) shows two columns of three: fewer, larger frames to a page.
export const FRAMES = { most: 8, tall: 6, radius: 2.2, width: 0.62, height: 0.82, gap: 0.12 };
// The part of the view the grid may use, in tangents of half the vertical field of view: the bars at the top and the
// bottom of the page cover the rest (the named card and the keys are about a quarter of the height at the bottom).
// On a tall screen the bars take a smaller share of the height.
export const BAND = { top: 0.7, bottom: -0.5, side: 0.86 }, TALL_BAND = { top: 0.68, bottom: -0.54, side: 0.86 };
export const framesPerPage = view => (view && view.aspect < 1 ? FRAMES.tall : FRAMES.most);
export function frameGrid(count, eye = 1.4, view = { aspect: 16 / 9, fov: 62 }) {
  const tall = view.aspect < 1, band = tall ? TALL_BAND : BAND, gap = tall ? 0.07 : FRAMES.gap;
  const n = Math.max(0, Math.min(framesPerPage(view), count)), out = []; if (!n) return out;
  const cols = Math.min(n, tall ? 2 : 4), rows = Math.ceil(n / cols), R = FRAMES.radius;
  const T = Math.tan(view.fov * Math.PI / 360), half = Math.atan(band.side * T * view.aspect);
  // The label over a frame is 1.5 frame widths wide and a sixth of that high.
  const label = s => FRAMES.width * s * 1.5 / 6 + 0.03;
  const fits = s => {
    const w = FRAMES.width * s * GROW, h = FRAMES.height * s * GROW, step = (w + gap) / R, span = (cols - 1) * step / 2 + Math.atan(w / 2 / R);
    const tallness = rows * (h + label(s)) + (rows - 1) * gap, depth = R * Math.cos(span);
    return span <= half && tallness <= (band.top - band.bottom) * T * depth;
  };
  let s = n <= 1 ? 1.6 : n <= 3 ? 1.4 : 1.3; while (s > 0.2 && !fits(s)) s -= 0.02;
  const width = FRAMES.width * s, height = FRAMES.height * s, w = width * GROW, h = height * GROW, step = (w + gap) / R;
  const pitch = h + label(s) + gap, middle = eye + (band.top + band.bottom) / 2 * T * R - label(s) / 2;
  for (let k = 0; k < n; k++) {
    const row = Math.floor(k / cols), inRow = Math.min(cols, n - row * cols), col = k - row * cols;
    const heading = wrap((col - (inRow - 1) / 2) * step), d = direction(heading), y = middle + ((rows - 1) / 2 - row) * pitch;
    out.push({ frame: true, seat: k, heading, distance: R, centre: [d.x * R, y, d.z * R], right: [-d.z, 0, d.x], up: [0, 1, 0], normal: [-d.x, 0, -d.z], width, height });
  }
  return out;
}
// The old name: a single row was the first layout.
export const frameRing = frameGrid;

// A world with no machines of its own can have cabinets built into it (the Cottage meadow, the Action temple, the
// Great Wall, the diner): arcade cabinets in a curve before the visitor, each turned to face them, with a game on its
// screen. CABINET holds the cabinet's size in metres and where its screen sits on it (the screen leans back by `lean`
// radians). The curve's radius is the smallest from `radius` up to `most` (or `wide` on a screen wider than tall) at
// which the whole row, to its front corners, fits the view across; every cabinet is then in view at once. A row that
// cannot fit at all (a phone held upright) stands close, at `near`, so each cabinet is as big as it can be, and the
// arrows turn along it. A world can change these, and the number of cabinets a page and where the row is centred, in
// its screens.json (hall.cabinets: { perPage, radius, most, wide, near, centre: [x, z], turn }). turn (radians) swings
// the whole row round its centre, so a row can stand against a side wall; the visitor arrives facing it.
export const CABINET = { width: 0.56, depth: 0.55, height: 1.78, gap: 0.16, perPage: 8, screen: { y: 1.36, z: 0.12, width: 0.44, height: 0.34, lean: 0.2 }, radius: 3.2, most: 4.2, wide: 4.8, near: 2.5 };
export const cabinetOptions = (o = {}) => ({ ...CABINET, ...(o && typeof o === 'object' ? o : {}) });
export function cabinetArc(count, view = { aspect: 16 / 9, fov: 62 }, options = {}) {
  const o = cabinetOptions(options), n = Math.max(0, count), out = []; if (!n) return out;
  const T = Math.tan(view.fov * Math.PI / 360), half = Math.atan(BAND.side * T * view.aspect), w = o.width, most = view.aspect < 1 ? o.most : o.wide;
  const span = R => (n - 1) * (w + o.gap) / R / 2 + Math.atan(w / 2 / (R - o.depth / 2));
  let R = o.radius; if (span(most) > half) R = o.near; else while (span(R) > half) R += 0.05;
  const step = (w + o.gap) / R, s = o.screen, cl = Math.cos(s.lean), sl = Math.sin(s.lean), c = o.centre || [0, 0];
  for (let k = 0; k < n; k++) {
    const heading = wrap((o.turn || 0) + (k - (n - 1) / 2) * step), d = direction(heading), toward = [-d.x, 0, -d.z], right = [-d.z, 0, d.x];
    const base = [c[0] + d.x * R, 0, c[1] + d.z * R], front = s.z;   // the screen sits `front` metres toward the visitor from the cabinet's middle
    const centre = [base[0] + toward[0] * front, s.y, base[2] + toward[2] * front];
    // Leaning back: the screen's normal tilts up, and its up tilts away from the visitor.
    const normal = [toward[0] * cl, sl, toward[2] * cl], up = [-toward[0] * sl, cl, -toward[2] * sl];
    out.push({ cabinet: { at: base, heading }, seat: k, heading, distance: R - front, centre, right, up, normal, width: s.width, height: s.height });
  }
  return out;
}
// The way out of a room: a rift ring at eye level, in a gap between the machines. The visitor arrives with the first
// game in front, so the way back is behind them: the ring takes the gap with room for it that is nearest to straight
// behind, and stands a little behind the machines beside it.
export function exitRing(screens, radius = 0.55) {
  const turn = a => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), ring = [...screens].sort((a, b) => wrap(a.heading) - wrap(b.heading));
  const front = screens.length ? screens.reduce((best, p) => Math.abs(wrap(p.heading)) < Math.abs(wrap(best.heading)) ? p : best, screens[0]).heading : 0, behind = wrap(front + Math.PI);
  let heading = behind, distance = 3, least = Infinity;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], gap = ring.length > 1 ? turn(wrap(b.heading) - wrap(a.heading)) || 2 * Math.PI : 2 * Math.PI; if (gap < 0.55) return;
    // The point of this gap nearest to straight behind, kept clear of the two machines.
    const into = turn(behind - wrap(a.heading)), at = wrap(wrap(a.heading) + Math.max(0.27, Math.min(gap - 0.27, into > gap ? (into - gap < 2 * Math.PI - into ? gap : 0) : into))), off = Math.abs(wrap(at - behind));
    if (off < least) { least = off; heading = at; distance = gap > 1.6 ? Math.min(3.2, Math.max(a.distance, b.distance)) : Math.min(4.5, Math.max(a.distance, b.distance) + 0.7); }
  });
  const d = direction(heading);
  return { ring: true, heading, distance, centre: [d.x * distance, 1.45, d.z * distance], right: [-d.z, 0, d.x], up: [0, 1, 0], normal: [-d.x, 0, -d.z], width: radius * 2, height: radius * 2 };
}
// A world with floors (a house) is walked on boxes in place of a disc. Each box is { x: [a, b], z: [a, b], y } with
// one floor height, or with y: [at z a, at z b] for a slope along z (stairs). The floor height of a box at a point:
export function floorAt(box, at) {
  if (!Array.isArray(box.y)) return box.y;
  const t = Math.max(0, Math.min(1, (at.z - box.z[0]) / (box.z[1] - box.z[0]))); return box.y[0] + (box.y[1] - box.y[0]) * t;
}
// One walk step on the floors: the step ends in the nearest box whose floor at that point is within STEP_UP of the
// floor the visitor stands on, so a visitor goes down the stairs but never drops through a floor to the room below.
// Only the boxes the visitor stands in, and the boxes that overlap them, count: two rooms connect only through a box
// that overlaps both (a doorway), so even a long step cannot pass through a wall. The answer has the floor height as y.
export const STEP_UP = 0.45;
const inBox = (p, b, e = 1e-6) => p.x >= b.x[0] - e && p.x <= b.x[1] + e && p.z >= b.z[0] - e && p.z <= b.z[1] + e;
const overlap = (a, b) => a.x[0] < b.x[1] && b.x[0] < a.x[1] && a.z[0] < b.z[1] && b.z[0] < a.z[1];
export function walkFloors(from, to, floors) {
  const here = floors.filter(b => inBox(from, b) && Math.abs(floorAt(b, from) - from.y) <= STEP_UP);
  const near = here.length ? floors.filter(b => here.includes(b) || here.some(h => overlap(h, b))) : floors;
  let best = null, least = Infinity;
  for (const b of near) {
    const p = clampBox(to, b), y = floorAt(b, p); if (Math.abs(y - from.y) > STEP_UP) continue;
    const d = Math.hypot(p.x - to.x, p.z - to.z); if (d < least - 1e-9) { least = d; best = { x: p.x, z: p.z, y }; }
  }
  return best || { x: from.x, z: from.z, y: from.y };
}
// One walk step inside a room: the visitor stays within `reach` metres of the room's middle.
export function walkRoom(to, reach = 1) { const r = Math.hypot(to.x, to.z); return r <= reach ? to : { x: to.x / r * reach, z: to.z / r * reach }; }

// The zone a visitor is in: the one whose station is nearest.
export function zoneAt(place, zones) {
  let best = 0, least = Infinity;
  zones.forEach((z, i) => { const d = Math.hypot(place.x - z.station[0], place.z - z.station[1]); if (d < least) { least = d; best = i; } });
  return best;
}

// Which lit place does a look ray pick? origin and dir are in the hall's space; dir is a unit vector. The ray must
// cut the place's plane from its front, inside the place. pad widens it for a finger. The nearest hit wins.
export function pick(origin, dir, places, lit, pad = 1) {
  let best = -1, bestT = Infinity;
  places.forEach((p, i) => {
    if (!lit[i]) return;
    const n = p.normal, denom = dir.x * n[0] + dir.y * n[1] + dir.z * n[2]; if (denom > -1e-5) return;
    const t = ((p.centre[0] - origin.x) * n[0] + (p.centre[1] - origin.y) * n[1] + (p.centre[2] - origin.z) * n[2]) / denom; if (t <= 0 || t >= bestT) return;
    const hx = origin.x + dir.x * t - p.centre[0], hy = origin.y + dir.y * t - p.centre[1], hz = origin.z + dir.z * t - p.centre[2];
    const along = hx * p.right[0] + hy * p.right[1] + hz * p.right[2], upward = hx * p.up[0] + hy * p.up[1] + hz * p.up[2];
    if (Math.abs(along) <= p.width / 2 * GROW * pad && Math.abs(upward) <= p.height / 2 * GROW * pad) { best = i; bestT = t; }
  });
  return best;
}
// The lit place nearest to the middle of the view, if it is within `within` radians of it and no farther than `reach`
// metres. Each place carries its heading and distance as the visitor sees it. The page names that place on screen.
export function facing(heading, places, lit, within = 0.3, reach = Infinity) {
  let best = -1, least = within;
  places.forEach((p, i) => { if (!lit[i] || p.distance > reach) return; const off = Math.abs(wrap(p.heading - heading)); if (off < least) { least = off; best = i; } });
  return best;
}
// The next lit place to the right (step 1) or to the left (step -1) of a heading, no farther than `reach` metres:
// the arrows turn the view to it, and go on round the visitor.
export function neighbour(heading, places, lit, step, reach = Infinity) {
  let best = -1, least = Infinity;
  places.forEach((p, i) => { if (!lit[i] || p.distance > reach) return; const off = wrap(p.heading - heading) * step, turn = off > 0.02 ? off : off + 2 * Math.PI; if (turn < 2 * Math.PI - 0.02 && turn < least) { least = turn; best = i; } });
  return best;
}

// One walk step inside the hall's open floor: a box. A step that would leave the box slides along its side.
const clampBox = (to, b) => ({ x: Math.max(b.x[0], Math.min(b.x[1], to.x)), z: Math.max(b.z[0], Math.min(b.z[1], to.z)) });
// The open floor is one box, or several boxes that overlap (two streets that cross): the step ends in the nearest one.
export function walk(to, bounds) {
  if (!bounds.boxes) return clampBox(to, bounds);
  return bounds.boxes.map(b => clampBox(to, b)).reduce((best, p) => Math.hypot(p.x - to.x, p.z - to.z) < Math.hypot(best.x - to.x, best.z - to.z) ? p : best);
}
