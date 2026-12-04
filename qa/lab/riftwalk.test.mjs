// Riftwalk rules (public/lab/riftwalk/hall.js) and the alley's data (worlds/hall/screens.json): the collections match
// the homepage, each collection is one zone with a storefront door on the alley, a ray picks a door, the arrows turn
// from door to door, the nearest station names the zone, every game is on a machine or a floating frame in its zone's world, and the
// visitor stays on the two streets. The machine rules (seats, roomSeats) are checked with made-up machines.
// Run: node qa/lab/riftwalk.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GROW, GROUPS, ZONES, SELF, direction, headingTo, gamesOf, zoneGames, seats, pages, assign, ringPlace, roomSeats, exitRing, frameGrid, cabinetArc, cabinetOptions, CABINET, framesPerPage, BAND, TALL_BAND, FRAMES, walkRoom, zoneAt, pick, facing, neighbour, walk, PRIVATE, walkFloors, floorAt, STEP_UP } from '../../public/lab/riftwalk/hall.js';
import { webcrypto } from 'node:crypto';
import { LOOKS as RETRO, NAMES, SHORT, lowSize, PS1_DITHER, ps1Channel } from '../../public/lab/riftwalk/looks.js';
const root = new URL('../../', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8');
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
let n = 0; const pass = (name, data) => { n++; console.log('PASS ' + name + (data ? ' ' + JSON.stringify(data) : '')); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a);

{ // The collections are the homepage's rows, game for game and in order.
  const home = read('public/index.html'), block = home.slice(home.indexOf('const GROUPS = ['), home.indexOf('];', home.indexOf('const GROUPS = [')));
  const rows = [...block.matchAll(/\{ id: "([^"]+)", label: "([^"]+)", games: \[([^\]]*)\]/g)].map(m => ({ id: m[1], label: m[2], games: [...m[3].matchAll(/"([^"]+)"/g)].map(x => x[1]) }));
  assert.equal(rows.length, 6, 'the homepage has six rows');
  assert.deepEqual(GROUPS.map(g => ({ id: g.id, label: g.label, games: g.games })), rows, 'hall.js GROUPS is the homepage GROUPS');
  for (const g of GROUPS) assert.match(g.color, /^#[0-9a-f]{6}$/);
}
pass('the six collections match the homepage rows, game for game');

const data = JSON.parse(read('public/lab/riftwalk/worlds/hall/screens.json')), SCREENS = data.screens, HALL = data.hall, STATIONS = ZONES.map(z => data.zones[z.id]);
const sw = read('public/arcade/switch.js'), GAMES = [...sw.matchAll(/\{ id: "([^"]+)", name: "([^"]+)", sub: "([^"]*)", url: "([^"]+)", art: "([^"]+)", color: "([^"]+)"/g)].map(m => ({ id: m[1], name: m[2], sub: m[3], url: m[4], art: m[5], color: m[6] }));
assert(GAMES.length >= 40, 'switch.js lists the games: ' + GAMES.length);

{ // One zone for each collection, in the homepage order. The alley has no machines: each zone is a storefront with a
  // station on the street and a door on the shop front, upright, door-sized, on the ground, facing its station.
  assert.deepEqual(ZONES.map(z => [z.id, z.label, z.groups]), GROUPS.map(g => [g.id, g.label, [g.id]]));
  assert(readFileSync(new URL('public/lab/riftwalk/worlds/hall/' + HALL.file, root)).length > 5e6, 'the world file');
  // A touch device gets a smaller file of the same alley.
  { const big = readFileSync(new URL('public/lab/riftwalk/worlds/hall/' + HALL.file, root)).length, small = readFileSync(new URL('public/lab/riftwalk/worlds/hall/' + HALL.fileTouch, root)).length; assert(small > 5e6 && small < big * 0.6, 'the touch file is about half the size'); }
  assert(HALL.eye > 1.2 && HALL.eye < 1.8); assert.equal(HALL.flip, false); assert(near(HALL.offset[1], HALL.eye), 'the floor of the alley is at 0'); assert.deepEqual(SCREENS, [], 'the alley has no machines');
  const boxes = HALL.bounds.boxes; assert(boxes.length >= 2); const inside = (x, z) => boxes.some(b => x >= b.x[0] && x <= b.x[1] && z >= b.z[0] && z <= b.z[1]);
  assert(inside(HALL.start.x, HALL.start.z), 'the visitor starts on the street');
  const doors = ZONES.map((z, i) => {
    assert.match(z.color, /^#[0-9a-f]{6}$/); const s = STATIONS[i]; assert(s, z.id + ' has a station'); assert(inside(...s.station), z.id + ': the station is on the street'); assert.equal(s.room, true, z.id + ' has a world behind its door');
    const door = ringPlace(s.ring); assert.equal(door.box, true); assert(near(len(door.normal), 1, 1e-6) && near(len(door.right), 1, 1e-6) && Math.abs(dot(door.right, door.normal)) < 1e-9);
    assert(door.width >= 1.2 && door.width <= 2 && door.height >= 1.8 && door.height <= 2.4, z.id + ': door size'); assert(door.centre[1] - door.height / 2 >= 0 && door.centre[1] - door.height / 2 < 0.2, z.id + ': the door stands on the ground');
    assert(!inside(door.centre[0], door.centre[2]), z.id + ': the door is on a wall, off the street');
    const to = [s.station[0] - door.centre[0], 0, s.station[1] - door.centre[2]], far = len(to); assert(dot(to, door.normal) / far > 0.95, z.id + ': the door faces its station'); assert(far > 2.4 && far < 5, z.id + ': the station is ' + far.toFixed(1) + ' m from the door');
    assert(Math.abs(Math.atan2(Math.sin(headingTo({ x: s.station[0], z: s.station[1] }, { x: door.centre[0], z: door.centre[2] }) - s.facing), Math.cos(headingTo({ x: s.station[0], z: s.station[1] }, { x: door.centre[0], z: door.centre[2] }) - s.facing))) < 0.1, z.id + ': the station looks at the door');
    assert.equal(zoneAt({ x: s.station[0], z: s.station[1] }, STATIONS), i, 'the nearest station names the zone'); return door;
  });
  doors.forEach((a, i) => doors.forEach((b, k) => { if (k > i) assert(Math.hypot(a.centre[0] - b.centre[0], a.centre[2] - b.centre[2]) > 2, `doors ${i} and ${k} are apart`); }));
  // A round ring is still a place: the way out of a world is one.
  const round = ringPlace({ centre: [0, 2, -3], normal: [0, 0, 1], radius: 0.5 }); assert(!round.box && round.width === 1 && round.height === 1);
  pass('each collection is a zone with a storefront door on the alley', { shops: Object.fromEntries(ZONES.map((z, i) => [z.id, STATIONS[i].shop])) });
}

{ // Every game belongs to one zone, once, in the homepage order. With no machines a zone has one page in the alley.
  const all = new Set();
  ZONES.forEach(zone => {
    const games = zoneGames(zone.id, GAMES); assert.deepEqual(games.map(p => p.id), GROUPS.find(g => g.id === zone.id).games.filter(id => id !== SELF), zone.id + ': its games in order');
    assert.deepEqual(seats(zone.id, SCREENS, [0, 0], 0), []); assert.equal(pages(games.length, 0), 1); assert.equal(assign([], games, 0).size, 0);
    for (const p of games) { assert(p.url.startsWith('/') && p.url.endsWith('/')); assert(p.title && p.art && /^#/.test(p.color)); assert(!all.has(p.id)); all.add(p.id); }
  });
  const want = GROUPS.flatMap(g => g.games).filter(id => id !== SELF); assert.deepEqual([...all].sort(), [...want].sort()); assert(!all.has(SELF)); assert.deepEqual(gamesOf('nowhere', GAMES), []); assert.deepEqual(zoneGames('nowhere', GAMES), []);
  // The machine rules still hold for a world that has machines: a row of four reads from left to right, and pages cover every game.
  const row = [-0.9, -0.3, 0.3, 0.9].map(x => ({ zone: 'action', centre: [x, 1.5, -3], right: [1, 0, 0], up: [0, 1, 0], normal: [0, 0, 1], width: 0.5, height: 0.7 }));
  const order = seats('action', row, [0, 0], 0); assert.deepEqual(order, [0, 1, 2, 3]); assert.equal(pages(9, 4), 3); assert.equal(pages(4, 4), 1);
  const nine = Array.from({ length: 9 }, (v, k) => ({ id: 'g' + k })), shown = []; for (let page = 0; page < 3; page++) for (const [, g] of assign(order, nine, page)) shown.push(g.id); assert.deepEqual(shown, nine.map(g => g.id));
  const round = [0, 1, 2, -1].map(h => ({ heading: h, distance: 3 })); assert.deepEqual(roomSeats(round), [0, 1, 2, 3]);
  pass(`every game belongs to one zone (${want.length} games)`, Object.fromEntries(ZONES.map(z => [z.id, zoneGames(z.id, GAMES).length])));
}

{ // Picking, facing and turning, from each station: the doors are the only places of the alley.
  const places = ZONES.map((z, i) => ringPlace(STATIONS[i].ring)), all = places.map(() => true);
  ZONES.forEach((zone, zi) => {
    const s = STATIONS[zi], eye = { x: s.station[0], y: HALL.eye, z: s.station[1] };
    const seenFrom = places.map(p => { const dx = p.centre[0] - eye.x, dz = p.centre[2] - eye.z; return { ...p, heading: Math.atan2(dx, -dz), distance: Math.hypot(dx, dz) }; });
    const toward = (p, dx = 0, dy = 0) => { const c = [p.centre[0] + p.right[0] * dx + p.up[0] * dy, p.centre[1] + p.right[1] * dx + p.up[1] * dy, p.centre[2] + p.right[2] * dx + p.up[2] * dy], v = [c[0] - eye.x, c[1] - eye.y, c[2] - eye.z], l = Math.hypot(...v); return { x: v[0] / l, y: v[1] / l, z: v[2] / l }; };
    const p = places[zi]; assert.equal(pick(eye, toward(p), places, all), zi, zone.id + ': a ray at the door picks it'); assert.equal(pick(eye, toward(p, 0, p.height * 0.9), places, all), -1, 'a ray over a door picks none');
    assert.equal(pick(eye, toward(p), places, all.map((v, k) => k !== zi)), -1, 'a dark door is not picked');
    assert.equal(facing(s.facing, seenFrom, all, 0.3, 9), zi, zone.id + ': its door is in front of the station');
    // A lap of the arrows stops at every door within reach and comes back.
    const reach = 9, within = seenFrom.filter(q => q.distance <= reach).length; let h = s.facing; const lap = []; for (let k = 0; k < within; k++) { const i = neighbour(h, seenFrom, all, 1, reach); assert(i >= 0); lap.push(i); h = seenFrom[i].heading; }
    assert(within >= 2 && new Set(lap).size >= within - 1, `${zone.id}: a lap visits ${new Set(lap).size} of ${within} doors in reach`);
    assert.equal(facing(s.facing, seenFrom, all, 0.5, 0.1), -1, 'nothing is in reach of a tiny reach');
  });
  assert.equal(neighbour(0, [], [], 1), -1); assert(near(direction(0).z, -1) && near(direction(Math.PI / 2).x, 1)); assert(near(headingTo({ x: 0, z: 0 }, { x: 1, z: 0 }), Math.PI / 2));
  pass('a ray picks a door, and the arrows go round the doors in reach');
}

{ // The worlds behind the doors: each zone has a world with its files and a door picture. A world with real machines
  // (ASCII Scenes, the Lab) has measured screens that face the visitor; the rest hang one floating frame for each game
  // in a grid that fits one view, close round the visitor. Every game is in its world, and the way back is clear.
  const rooms = {}, aim = (from, to) => { const v = [to[0] - from.x, to[1] - from.y, to[2] - from.z], l = Math.hypot(...v); return { x: v[0] / l, y: v[1] / l, z: v[2] / l }; };
  const VIEWS = { wide: { aspect: 16 / 9, fov: 62 }, square: { aspect: 4 / 3, fov: 62 }, phone: { aspect: 390 / 844, fov: 78 }, small: { aspect: 320 / 640, fov: 78 } };
  ZONES.forEach(zone => {
    const dir = `public/lab/riftwalk/worlds/rooms/${zone.id}/`, room = JSON.parse(read(dir + 'screens.json')), h = room.hall, eye = h.eye ?? h.ground;
    for (const f of ['150k.spz', '500k.spz']) assert(readFileSync(new URL(dir + f, root)).length > 1e6, dir + f); assert(readFileSync(new URL(dir + 'door.webp', root)).length > 2000, zone.id + ': the picture its door shows');
    assert(h.scale > 0.2 && eye > 1.2 && eye < 1.8 && h.ground >= 0 && h.ground < 2.2, zone.id + ' world numbers');
    if (h.flip === false) assert(Number.isFinite(h.turn) && h.ground === 0, zone.id + ': an app export stands on y = 0');
    const games = zoneGames(zone.id, GAMES);
    if (h.cabinets) {
      // Built cabinets: one for each game, each facing the visitor, apart from its neighbours, the whole row in view on
      // a wide screen, every game on one, and the way out behind the visitor.
      assert.deepEqual(room.screens, []);
      for (const [name, view] of Object.entries(VIEWS)) {
        const o = cabinetOptions(h.cabinets), c0 = o.centre || [0, 0], S = cabinetArc(Math.min(o.perPage, games.length), view, o), T = Math.tan(view.fov * Math.PI / 360), half = Math.atan(BAND.side * T * view.aspect);
        assert.equal(S.length, Math.min(o.perPage, games.length), zone.id + ' ' + name + ': a cabinet for each game, a page at a time');
        { const count = pages(games.length, S.length), shown = []; for (let page = 0; page < count; page++) for (const [, g] of assign(roomSeats(S), games, page)) shown.push(g.id); assert.deepEqual(shown, games.map(g => g.id), zone.id + ': every game is on a cabinet, page by page'); } assert.deepEqual(roomSeats(S), S.map((c, k) => k));
        S.forEach((c, k) => {
          assert(c.normal[0] * (c.centre[0] - c0[0]) + c.normal[2] * (c.centre[2] - c0[1]) < 0, zone.id + ': a cabinet faces the visitor');
          if (k) { const a = S[k - 1].cabinet.at, b = c.cabinet.at; assert(Math.hypot(a[0] - b[0], a[2] - b[2]) > CABINET.width + CABINET.gap * 0.5, zone.id + ': cabinets stand apart'); }
        });
        const R = Math.hypot(S[0].cabinet.at[0] - c0[0], S[0].cabinet.at[2] - c0[1]), edge = Math.max(...S.map(c => Math.abs(Math.atan2(Math.sin(c.heading - (o.turn || 0)), Math.cos(c.heading - (o.turn || 0)))))) +Math.atan(CABINET.width / 2 / R);
        if (view.aspect > 1) assert(edge <= half + 1e-6, zone.id + ' ' + name + ': the whole row is in view, at 16:9 and at 4:3');
        assert(edge <= half + 1e-6 || near(R, o.near, 1e-6), zone.id + ' ' + name + ': the row fits the view, or stands close and the arrows turn along it');
        const exit = exitRing(S), back = exit.heading - (o.turn || 0); assert(Math.abs(Math.atan2(Math.sin(back), Math.cos(back))) > 1.7, zone.id + ': the way back is behind the visitor');
        if (name === 'wide') rooms[zone.id] = `${S.length} cabinets at ${R.toFixed(1)} m`;
      }
      return;
    }
    if (!h.frames) {
      // Measured machines: each screen faces the visitor's start, the seats are a full order, at most one console.
      const S = room.screens, start = room.start ?? { x: 0, z: 0 }; assert(S.length >= 2, zone.id + ': machines');
      assert.deepEqual(roomSeats(S).map(i => S[i].seat), S.map((s, k) => k), zone.id + ': the seats are 0, 1, 2…');
      S.forEach(s => { const u = s.up || [0, 1, 0], dotp = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; assert([s.normal, s.right, u].every(v => near(len(v), 1, 0.01)) && [dotp(s.normal, s.right), dotp(s.normal, u), dotp(s.right, u)].every(v => Math.abs(v) < 0.01), zone.id + ' ' + s.id + ': a square frame (right, up and normal at right angles)'); assert(Math.abs(s.normal[1]) < 0.5, zone.id + ' ' + s.id + ': tilted back by less than 30°'); assert(s.width > 0.1 && s.width < 0.8 && s.height > 0.1 && s.height < 0.6, zone.id + ' ' + s.id + ': a screen size'); assert(-((s.centre[0] - start.x) * s.normal[0] + (s.centre[2] - start.z) * s.normal[2]) > 0, zone.id + ' ' + s.id + ': faces the visitor'); });
      assert(S.filter(s => s.console).length <= 1, zone.id + ': one console at most');
      // Every game is on a machine: with a console the screens step through all of them; with fewer games than machines they repeat.
      const n = games.length, shown = new Set(); for (let off = 0; off < n; off++) roomSeats(S).forEach((seat, k) => { if (k === 0 || !S.some(s => s.console)) shown.add(games[(off + k) % n].id); });
      assert.deepEqual([...shown].sort(), games.map(g => g.id).sort(), zone.id + ': every game is on a machine');
      if (room.exit) { const e = ringPlace(room.exit); for (const s of S) assert(Math.hypot(s.centre[0] - e.centre[0], s.centre[2] - e.centre[2]) > 1, zone.id + ': the way out is clear of the machines'); }
      rooms[zone.id] = `${S.length} machines${S.some(s => s.console) ? ', a console' : ''}, ${n} games`; return;
    }
    assert.deepEqual(room.screens, []);
    for (const [name, view] of Object.entries(VIEWS)) {
      const F = frameGrid(games.length, eye, view), most = framesPerPage(view), T = Math.tan(view.fov * Math.PI / 360), band = view.aspect < 1 ? TALL_BAND : BAND;
      assert.equal(F.length, Math.min(most, games.length), zone.id + ' ' + name + ': a frame for each game');
      F.forEach((f, k) => {
        assert(near(len(f.normal), 1, 1e-9) && near(f.normal[0] * f.centre[0] + f.normal[2] * f.centre[2], -f.distance, 1e-9), 'a frame faces the visitor');
        assert(f.distance >= 1.5 && f.distance <= 2.6, zone.id + ': close round the visitor');
        // The whole frame, and its name above it, is inside the part of the view between the bars, looking straight ahead.
        const wHalf = f.width * GROW / 2, top = f.centre[1] + f.height * GROW / 2 + f.width * 1.5 / 6, bottom = f.centre[1] - f.height * GROW / 2;
        for (const side of [-1, 1]) { const x = f.centre[0] + f.right[0] * wHalf * side, z = f.centre[2] + f.right[2] * wHalf * side; assert(Math.abs(x / -z) <= band.side * T * view.aspect + 1e-9, zone.id + ' ' + name + ': in view across'); for (const y of [top, bottom]) { const t = (y - eye) / -z; assert(t <= band.top * T + 1e-9 && t >= band.bottom * T - 1e-9, zone.id + ' ' + name + ' frame ' + k + ': in view up and down'); } }
        for (const g of F.slice(0, k)) assert(Math.abs(g.centre[1] - f.centre[1]) > f.height || Math.abs(Math.atan2(Math.sin(f.heading - g.heading), Math.cos(f.heading - g.heading))) * f.distance > f.width * GROW, zone.id + ': frames do not overlap');
      });
      assert.deepEqual(roomSeats(F), F.map((f, k) => k), 'the frames take the games in reading order');
      const count = pages(games.length, F.length), shown = []; for (let page = 0; page < count; page++) for (const [, g] of assign(roomSeats(F), games, page)) shown.push(g.id); assert.deepEqual(shown, games.map(g => g.id), zone.id + ': every game is in its world, in order');
      const exit = exitRing(F), places = F.concat([exit]), all = places.map(() => true); for (const f of F) assert(Math.abs(Math.atan2(Math.sin(f.heading - exit.heading), Math.cos(f.heading - exit.heading))) > 0.4, zone.id + ': the way out is clear of the frames');
      assert(Math.abs(Math.atan2(Math.sin(exit.heading), Math.cos(exit.heading))) > 1.7, zone.id + ': the way back is behind the visitor');
      assert.equal(pick({ x: 0, y: eye, z: 0 }, aim({ x: 0, y: eye, z: 0 }, exit.centre), places, all), F.length, 'a ray at the way out picks it');
      F.forEach((f, k) => assert.equal(pick({ x: 0, y: eye, z: 0 }, aim({ x: 0, y: eye, z: 0 }, f.centre), places, all), k, zone.id + ': a ray at a frame picks it'));
      if (name === 'wide') rooms[zone.id] = `${F.length} of ${games.length}`;
    }
  });
  assert.equal(frameGrid(99).length, FRAMES.most); assert.equal(frameGrid(0).length, 0); assert.equal(frameGrid(99, 1.45, VIEWS.phone).length, FRAMES.tall);
  assert.deepEqual(walkRoom({ x: 0.3, z: 0.4 }), { x: 0.3, z: 0.4 }); const out = walkRoom({ x: 3, z: 4 }); assert(near(Math.hypot(out.x, out.z), 1, 1e-9));
  pass('each zone has a world of its own with a machine or a frame for each game and a way back', rooms);
}

{ // The walking floor: one box, or two streets that cross. A step off the streets ends on the nearest street.
  const b = { x: [-2, 2], z: [-9, -1] }; assert.deepEqual(walk({ x: 0, z: -8 }, b), { x: 0, z: -8 }); assert.deepEqual(walk({ x: 99, z: -8 }, b), { x: 2, z: -8 }); assert.deepEqual(walk({ x: -99, z: -99 }, b), { x: -2, z: -9 });
  const cross = HALL.bounds, [street, alley] = cross.boxes; assert.deepEqual(walk({ x: 0, z: -1 }, cross), { x: 0, z: -1 }); assert.deepEqual(walk({ x: 5, z: -1 }, cross), { x: 5, z: -1 }); assert.deepEqual(walk({ x: 0, z: -9 }, cross), { x: 0, z: -9 });
  // A corner building: the step goes back to the nearer street.
  const corner = walk({ x: 4, z: street.z[0] - 0.4 }, cross); assert.deepEqual(corner, { x: 4, z: street.z[0] }); const deep = walk({ x: alley.x[1] + 0.3, z: -9 }, cross); assert.deepEqual(deep, { x: alley.x[1], z: -9 });
  pass('the visitor stays on the streets');
}

{ // A private world: a door of its own on the alley, a sealed world behind it, and floors to walk on (a house).
  const [home] = PRIVATE, at = data.zones[home.id], place = ringPlace(at.ring), dir = 'public/lab/riftwalk/worlds/private/' + home.id + '/';
  assert(home.locked && home.groups.length === 0 && !ZONES.some(z => z.id === home.id), 'a private world is not a collection');
  assert(at.room && at.private, 'the alley has its door'); assert.deepEqual(walk({ x: at.station[0], z: at.station[1] }, HALL.bounds), { x: at.station[0], z: at.station[1] }, 'its station is on the street');
  assert(near(at.ring.centre[1] - at.ring.height / 2, 0.085, 0.2), 'its door stands on the ground');
  const v = [at.ring.centre[0] - at.station[0], 0, at.ring.centre[2] - at.station[1]]; assert(dot(v, at.ring.normal) < 0, 'its door faces its station');
  for (const z of ZONES) { const r = data.zones[z.id].ring; assert(Math.hypot(r.centre[0] - at.ring.centre[0], r.centre[2] - at.ring.centre[2]) > 3, 'clear of the ' + z.id + ' door'); }
  const world = JSON.parse(read(dir + 'screens.json')), lock = world.lock;
  assert.equal(lock.kdf, 'PBKDF2-SHA256'); assert(lock.iterations >= 300000, 'a slow key'); assert.equal(Buffer.from(lock.salt, 'base64').length, 16);
  for (const f of ['150k.bin', '500k.bin', 'full.bin']) { const b = readFileSync(new URL(dir + f, root)); assert(b.length > 1e6, f); assert.notEqual(b.subarray(12, 16).toString('latin1'), 'NGSP', f + ' is sealed, not a plain splat file'); }
  for (const f of ['150k.spz', '500k.spz', 'full.spz']) assert.throws(() => readFileSync(new URL(dir + f, root)), f + ': no unsealed copy');
  // The check text opens only with the right key: a wrong password fails. RIFTWALK_PASSWORD, when set, must open it.
  const open = async pw => { const s = webcrypto.subtle, base = await s.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']), key = await s.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: Buffer.from(lock.salt, 'base64'), iterations: lock.iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']), c = Buffer.from(lock.check, 'base64'); return new TextDecoder().decode(await s.decrypt({ name: 'AES-GCM', iv: c.subarray(0, 12) }, key, c.subarray(12))); };
  await assert.rejects(open('not the password'), 'a wrong password does not open it');
  if (process.env.RIFTWALK_PASSWORD) assert.equal(await open(process.env.RIFTWALK_PASSWORD), 'riftwalk private world');
  // The floors: start and the way out are on the ground floor; the stairs go down to the basement; no step drops a floor.
  const F = world.floors, on = p => F.some(b => p.x >= b.x[0] && p.x <= b.x[1] && p.z >= b.z[0] && p.z <= b.z[1] && Math.abs(floorAt(b, p) - p.y) < 1e-9);
  assert(on({ x: world.start.x, z: world.start.z, y: 0 }), 'the visitor starts on a floor');
  let p = { x: world.start.x, z: world.start.z, y: 0 }; const go = (x, z, steps = 400) => { for (let i = 0; i < steps; i++) { const d = Math.hypot(x - p.x, z - p.z); if (d < 0.01) break; const k = Math.min(1, 0.05 / d), q = walkFloors(p, { x: p.x + (x - p.x) * k, z: p.z + (z - p.z) * k }, F); assert(Math.abs(q.y - p.y) <= STEP_UP, 'no step drops a floor'); p = q; } return p; };
  go(1.0, 9.5); assert(p.z > 9 && p.y === 0, 'through both doorways to the kitchen'); go(1.0, 1.4);
  go(6.25, 3.6); go(6.25, 8.5); assert(near(p.y, -3.05, 1e-9) && p.z > 8, 'down the stairs to the basement'); go(7.5, 7.5); assert(near(p.y, -3.05, 1e-9));
  go(6.25, 8.5); go(6.25, 3.6); assert(p.y === 0, 'and back up from the foot of the stairs'); const wall = walkFloors({ x: 3, z: 3.4, y: 0 }, { x: 3, z: 4.6 }, F); assert(wall.z < 3.5, 'a wall with no doorway stops the visitor');
  const under = walkFloors({ x: 7.5, z: 8, y: -3.05 }, { x: 6.25, z: 5 }, F); assert(near(under.y, -3.05, 1e-9), 'the basement floor does not climb the stairs from below');
  const exit = ringPlace(world.exit); assert(near(world.exit.centre[2], 0.18, 1e-9) && exit.normal[2] === 1, 'the way out is on the salon\'s street wall, facing in');
  assert.deepEqual(roomSeats([]), [], 'a world with no machines has no seats');
  pass('a private world: a locked door on the alley, a sealed house behind it, and floors with stairs', { station: at.station, floors: F.length });
}

{ // The retro looks (looks.js; retro.js draws them): Normal, PS1 and N64. The small picture is 240 pixels on its short
  // side and the view's shape. The PS1 dither table is the GPU's (psx-spx, "GPU Dithering"), and the PS1 colour is 15-bit.
  assert.deepEqual(RETRO, ['normal', 'ps1', 'n64']); assert.deepEqual(Object.keys(NAMES), RETRO); assert.equal(SHORT, 240);
  assert.deepEqual(lowSize(1280, 960), { width: 320, height: 240 }, 'a 4:3 view is 320 by 240, as on the consoles');
  assert.deepEqual(lowSize(960, 540), { width: 427, height: 240 }); assert.deepEqual(lowSize(390, 844), { width: 240, height: 519 }, 'a portrait phone keeps 240 across');
  assert.deepEqual(PS1_DITHER, [-4, 0, -3, 1, 2, -2, 3, -1, -3, 1, -4, 0, 3, -1, 2, -2]);
  assert.equal(PS1_DITHER.reduce((a, b) => a + b, 0) / 16, -0.5, 'the dither is centred on half a step down');
  for (const v of [0, 0.1, 0.33, 0.5, 0.77, 1]) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const c = ps1Channel(v, x, y); assert(c >= 0 && c <= 1 && near(c * 31, Math.round(c * 31), 1e-9), 'a PS1 channel is one of 32 levels'); assert(Math.abs(c - v) <= 12 / 255, 'and near the colour it came from'); }
  assert.equal(ps1Channel(0, 0, 0), 0); assert.equal(ps1Channel(1, 3, 3), 1);
  const grey = [0, 1, 2, 3].flatMap(y => [0, 1, 2, 3].map(x => ps1Channel(0.5, x, y))); assert(new Set(grey).size > 1, 'the dither breaks a flat colour into a pattern');
  pass('the retro looks: a small 240-line picture, the PS1 dither table and 15-bit colour', { '960x540': lowSize(960, 540) });
}

console.log(`${n} checks passed`);
