// Tells: the danger shapes of this tick. One shared record shape for every attack, so a view can draw all of
// them with one piece of code (REVIEWS round 5, Play 1 and 4).
//
// game.tells is a list of pooled records. It is made again on every step. Do not keep a record.
//
//   id       the entity the record belongs to (an enemy, the boss or a zone). One record per entity and move.
//   src      the type of that entity: killer_particle, hot_carrier, via_void, seu_mark, latchup, ring, wave, sweep, column
//   owner    the id of the enemy that attacks (for a zone: the enemy that made it). src of a zone is not its owner.
//   move     dash, dart, pit, strike, rings, sweep, volley, latch, ring, wave, column
//   shape    'disc'  x, y centre, r radius
//            'ring'  x, y centre, r outer radius, r0 inner radius, w band width (r - r0)
//            'line'  x, y to x2, y2, w half width; a is its angle; turn is +1 or -1 when the line will turn (the sweep)
//            'box'   x, y top left, w, h
//   left     ticks until the hit is live. 0 when it is live now.
//   total    the length of the wind-up in ticks
//   age      ticks since the wind-up started (0 on its first tick: flash the enemy)
//   k        progress 0 to 1 (age / total). A view may grow the shape with it. The numbers above are the full size.
//   last     true on the last TELL_LAST ticks before the hit: draw the shape white
//   live     true while the shape hurts (a ring that runs, an open pit, the column, the strike)
//   locked   a line only: true once the aim does not follow the hero any more
//
// A type gives its record in a tell(G, e, tells) hook (enemies.js, boss.js).

export const TELL_SHAPES = Object.freeze(['disc', 'ring', 'line', 'box']);
export const TELL_LAST = 4;

export function createTells(G, TYPES) {
  const list = [];
  const pool = [];
  let n = 0;

  const tells = {
    list,
    // A blank record for entity e. Fill it with disc, ring, line or box, then with windup or live.
    add(e, move) {
      let r = pool[n];
      if (!r) {
        r = { id: 0, src: '', owner: 0, move: '', shape: 'disc', x: 0, y: 0, r: 0, r0: 0, w: 0, h: 0, x2: 0, y2: 0, a: 0, turn: 0,
          left: 0, total: 0, age: 0, k: 0, last: false, live: false, locked: false };
        pool.push(r);
      }
      n++;
      r.id = e.id; r.src = e.type; r.owner = e.owner ? e.owner.id : e.id; r.move = move;
      r.shape = 'disc'; r.x = e.x; r.y = e.y; r.r = 0; r.r0 = 0; r.w = 0; r.h = 0; r.x2 = e.x; r.y2 = e.y; r.a = 0; r.turn = 0;
      r.left = 0; r.total = 0; r.age = 0; r.k = 1; r.last = false; r.live = false; r.locked = false;
      list.push(r);
      return r;
    },
    disc(r, x, y, rad) { r.shape = 'disc'; r.x = x; r.y = y; r.r = rad; return r; },
    ring(r, x, y, rad, r0) { r.shape = 'ring'; r.x = x; r.y = y; r.r = rad; r.r0 = r0; r.w = rad - r0; return r; },
    line(r, x, y, x2, y2, half) { r.shape = 'line'; r.x = x; r.y = y; r.x2 = x2; r.y2 = y2; r.w = half; r.a = Math.atan2(y2 - y, x2 - x); return r; },
    box(r, x, y, w, h) { r.shape = 'box'; r.x = x; r.y = y; r.w = w; r.h = h; return r; },
    // A line from x, y along the unit vector ux, uy that stops at the first solid tile, max px long.
    ray(r, x, y, ux, uy, max, half) {
      const T = G.world.tileSize;
      let d = 0;
      for (; d < max; d += 4) if (G.world.solidAt(Math.floor((x + ux * (d + 4)) / T), Math.floor((y + uy * (d + 4)) / T))) break;
      if (d > max) d = max;
      return tells.line(r, x, y, x + ux * d, y + uy * d, half);
    },
    // t: ticks done in the wind-up (entity.t after its update). total: its length.
    windup(r, t, total) {
      r.total = total; r.age = t; r.left = Math.max(1, total - t); r.k = Math.min(1, t / total);
      r.last = r.left <= TELL_LAST; r.live = false;
      return r;
    },
    live(r) { r.live = true; r.left = 0; r.k = 1; r.last = false; return r; },
    find(id) {
      for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return null;
    },
    build() {
      n = 0; list.length = 0;
      const es = G.entities;
      for (let i = 1; i < es.length; i++) {
        const e = es[i];
        if (!e.alive || e.state === 'death') continue;
        const T = TYPES[e.type];
        if (T && T.tell) T.tell(G, e, tells);
      }
    },
  };
  return tells;
}
