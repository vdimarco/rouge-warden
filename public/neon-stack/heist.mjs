// Neon Stack heist rules, with no DOM and no GL, so a bot can play every job in node.
// Units are tiles and seconds. The runner walks 3 tiles a second.
//
// The map (# lot, M the corridor machine, . street and alleys):
//   ##..##   y 0
//   ##..##   y 1
//   ......   y 2
//   ##..##   y 3
//   ......   y 4
//   ##.M##   y 5
// The street is columns 2 and 3; the alleys are rows 2 and 4.

export const WALK = 3;
export const HACK_S = 1.2;
export const HACK_R = 0.45;
export const SHARD_R = 0.42;
export const EXIT_R = 0.6;
// A light has you after you stand in it this long; out of it, the meter drains in DRAIN_S.
export const DETECT_S = 0.4;
export const DRAIN_S = 0.8;
// A near miss: inside a light's reach plus this, but not in it.
export const CLOSE = 0.3;
export const HITSTOP = 0.18;
export const SPOTTED_S = 0.9;
// After a catch the runner is safe for this long, so one light cannot catch twice in a row.
export const SAFE_S = 1.2;
// Dash: a short burst in the walk direction, then a cooldown. A light fills half as fast during it.
export const DASH_S = 0.18;
export const DASH_SPEED = 2.8;
export const DASH_COOL = 0.9;

// Lights. "sweep" swings between a and b and slows at each end; "loop" runs a closed path at a steady speed.
// alarm lights switch on with the hack. phase shifts a light along its cycle (0 to 1).
// Par is the target time, set from the autopilot's all-shard run (see qa/neon/heist.test.mjs).
export const JOBS = [
  {
    id: "first-job", name: "First Job",
    brief: "One light swings across the street. Wait for it to pass.",
    spawn: { x: 2.5, y: 5.2 }, terminal: { x: 2.5, y: 0.5 }, exit: { x: 0.5, y: 4.5 },
    shards: [[0.5, 2.5], [5.5, 2.5], [3.5, 0.5]],
    alarmRate: 1,
    lights: [
      { type: "sweep", a: [1.9, 1.5], b: [4.1, 1.5], period: 5, r: 0.5 },
    ],
    par: 13,
  },
  {
    id: "crossfire", name: "Crossfire",
    brief: "Two lights cross the street out of step. The hack sets off a gate light by the exit.",
    spawn: { x: 2.5, y: 5.2 }, terminal: { x: 2.5, y: 0.5 }, exit: { x: 5.5, y: 2.5 },
    shards: [[0.5, 4.5], [0.5, 2.5], [3.5, 0.5]],
    alarmRate: 1.25,
    lights: [
      { type: "sweep", a: [1.8, 1.35], b: [4.2, 1.35], period: 3.4, r: 0.5 },
      { type: "sweep", a: [4.2, 3.4], b: [1.8, 3.4], period: 3.4, phase: 0.25, r: 0.5 },
      { type: "sweep", a: [4.5, 1.6], b: [4.5, 3.4], period: 3, r: 0.5, alarm: true },
    ],
    par: 14,
  },
  {
    id: "patrol", name: "Patrol",
    brief: "A light walks a loop round the street. Duck into the alleys.",
    spawn: { x: 2.5, y: 5.2 }, terminal: { x: 2.5, y: 0.5 }, exit: { x: 0.5, y: 2.5 },
    shards: [[5.5, 4.5], [5.5, 2.5], [0.5, 4.5]],
    alarmRate: 1.2,
    lights: [
      { type: "loop", pts: [[2.5, 1.3], [3.5, 1.3], [3.5, 4.4], [2.5, 4.4]], speed: 1.4, r: 0.5 },
      { type: "loop", pts: [[2.5, 1.3], [3.5, 1.3], [3.5, 4.4], [2.5, 4.4]], speed: 1.4, phase: 0.5, r: 0.5, alarm: true },
    ],
    par: 15,
  },
  {
    id: "long-street", name: "Long Street",
    brief: "A light runs the whole street. Hide in the alleys and pick your moment.",
    spawn: { x: 2.5, y: 5.2 }, terminal: { x: 3.5, y: 0.5 }, exit: { x: 0.5, y: 4.5 },
    shards: [[0.5, 2.5], [5.5, 4.5], [5.5, 2.5]],
    alarmRate: 1.15,
    lights: [
      { type: "sweep", a: [3.0, 1.5], b: [3.0, 4.2], period: 6, r: 0.6 },
      { type: "sweep", a: [1.5, 3.4], b: [1.5, 5.6], period: 2.8, r: 0.5, alarm: true },
    ],
    par: 27,
  },
  {
    id: "lockdown", name: "Lockdown",
    brief: "Everything at once. Use the dash.",
    spawn: { x: 2.5, y: 5.45 }, terminal: { x: 3.5, y: 0.5 }, exit: { x: 5.5, y: 4.5 },
    shards: [[0.5, 2.5], [0.5, 4.5], [2.5, 0.5]],
    alarmRate: 1.35,
    lights: [
      { type: "sweep", a: [1.8, 1.4], b: [4.2, 1.4], period: 2.4, r: 0.55 },
      { type: "loop", pts: [[0.6, 2.5], [5.4, 2.5], [5.4, 4.5], [0.6, 4.5]], speed: 2.4, r: 0.55 },
      { type: "sweep", a: [4.5, 3.6], b: [4.5, 5.6], period: 2.6, r: 0.5, alarm: true },
    ],
    par: 15,
  },
];

function loopLen(pts) {
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    len += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return len;
}

export function lightAt(L, t) {
  if (L.type === "loop") {
    const P = L._len || (L._len = loopLen(L.pts));
    let s = ((t * L.speed + (L.phase || 0) * P) % P + P) % P;
    for (let i = 0; i < L.pts.length; i++) {
      const a = L.pts[i], b = L.pts[(i + 1) % L.pts.length];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (s <= seg) { const k = seg ? s / seg : 0; return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k }; }
      s -= seg;
    }
    return { x: L.pts[0][0], y: L.pts[0][1] };
  }
  const k = 0.5 - 0.5 * Math.cos((t / L.period + (L.phase || 0)) * Math.PI * 2);
  return { x: L.a[0] + (L.b[0] - L.a[0]) * k, y: L.a[1] + (L.b[1] - L.a[1]) * k };
}

// Points along a light's track, about every `step` tiles, for the dotted path drawn on the ground.
export function trackOf(L, step = 0.4) {
  const out = [];
  const pts = L.type === "loop" ? [...L.pts, L.pts[0]] : [L.a, L.b];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 0; j < n + (L.type === "loop" ? 0 : 1); j++) out.push({ x: a[0] + (b[0] - a[0]) * j / n, y: a[1] + (b[1] - a[1]) * j / n });
  }
  return out;
}

// The final time as shown, in tenths. Under par is strict: a shown 16.0 on a par of 16 misses.
export function shown(t) { return Math.round(t * 10) / 10; }
export function starsFor(final, shards, total, par) {
  return [true, shards >= total, shown(final) < par];
}

const PROGRESS_KEY = "neon-stack-jobs";
// Progress: { [job id]: { stars: [bool, bool, bool], t: best seconds } }. A star once earned stays.
export function readProgress(store) {
  try {
    const v = JSON.parse(store.getItem(PROGRESS_KEY) || "{}");
    return v && typeof v === "object" ? v : {};
  } catch { return {}; }
}
export function saveProgress(store, p) {
  try { store.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch { /* private window: keep it for this visit */ }
}
export function unlocked(progress, i) {
  return i === 0 || !!(progress[JOBS[i - 1].id] && progress[JOBS[i - 1].id].stars && progress[JOBS[i - 1].id].stars[0]);
}
export function totalStars(progress) {
  let n = 0;
  for (const j of JOBS) { const s = progress[j.id] && progress[j.id].stars; if (s) n += s.filter(Boolean).length; }
  return n;
}

// One heist. walkBlocked(tx, ty) says whether a tile is closed to paths; pathfind is world.mjs's.
export function createHeist({ walkBlocked, pathfind }) {
  const h = {
    jobIndex: 0, job: JOBS[0],
    phase: "terminal", t: 0, lt: 0, started: false,
    hackT: 0, sus: 0, caught: 0, stop: 0, safe: 0, spotted: 0,
    got: [], near: false, closes: 0, final: 0, stars: [false, false, false],
    flash: 0, shake: 0, pin: null, dashes: 0,
    shards: [], tracks: [],
  };
  h.load = (i) => {
    h.jobIndex = Math.max(0, Math.min(JOBS.length - 1, i | 0));
    h.job = JOBS[h.jobIndex];
    h.shards = h.job.shards.map(([x, y]) => ({ x, y }));
    h.tracks = h.job.lights.map((L) => trackOf(L));
    // A new job always runs live: a check's pinned light time does not carry over.
    h.pin = null;
    h.reset();
  };
  h.reset = () => {
    Object.assign(h, {
      phase: "terminal", t: 0, lt: 0, started: false, hackT: 0, sus: 0, caught: 0, stop: 0, safe: 0,
      spotted: 0, got: [], near: false, closes: 0, final: 0, stars: [false, false, false], flash: 0, shake: 0, dashes: 0,
    });
  };
  h.rate = () => (h.phase === "exit" ? h.job.alarmRate : 1);
  // Every light that is on now, at light time shifted by dt seconds of real time.
  h.lights = (dt = 0) => {
    const t = h.lt + dt * h.rate();
    const out = [];
    h.job.lights.forEach((L, i) => {
      if (L.alarm && h.phase === "terminal") return;
      const p = lightAt(L, t);
      out.push({ x: p.x, y: p.y, r: L.r, alarm: !!L.alarm, i });
    });
    return out;
  };
  h.goal = () => (h.phase === "terminal" ? h.job.terminal : h.phase === "exit" ? h.job.exit : null);
  h.checkpoint = () => (h.phase === "exit" ? h.job.terminal : h.job.spawn);
  h.frozen = () => h.caught > 0 || h.stop > 0 || h.phase === "done";
  // One tick. player is { x, y } and is moved here only on a catch. Returns the events that happened.
  h.step = (dt, player, moving, dashing) => {
    const ev = [];
    h.flash = Math.max(0, h.flash - dt);
    h.shake = Math.max(0, h.shake - dt);
    if (h.stop > 0) { h.stop = Math.max(0, h.stop - dt); return ev; }
    h.lt = h.pin != null ? h.pin : h.lt + dt * h.rate();
    if (h.phase === "done") return ev;
    if (h.caught > 0) {
      h.caught -= dt;
      if (h.caught <= 0) {
        h.caught = 0;
        const c = h.checkpoint();
        player.x = c.x;
        player.y = c.y;
        h.hackT = 0;
        h.sus = 0;
        h.safe = SAFE_S;
        ev.push({ type: "respawn" });
      }
      return ev;
    }
    h.safe = Math.max(0, h.safe - dt);
    if (moving) h.started = true;
    if (h.started) h.t += dt;
    // The exit wins over a light that touches it in the same frame.
    if (h.phase === "exit") {
      const g = h.job.exit;
      if (Math.hypot(player.x - g.x, player.y - g.y) < EXIT_R) {
        h.phase = "done";
        h.final = shown(h.t);
        h.stars = starsFor(h.final, h.got.length, h.shards.length, h.job.par);
        ev.push({ type: "finish", stars: h.stars.slice() });
        return ev;
      }
    }
    let inLight = false, nearest = 9;
    for (const L of h.lights()) {
      const d = Math.hypot(player.x - L.x, player.y - L.y);
      if (d < L.r) inLight = true;
      nearest = Math.min(nearest, d - L.r);
    }
    if (inLight && h.safe <= 0) h.sus = Math.min(1, h.sus + dt / DETECT_S * (dashing ? 0.5 : 1));
    else h.sus = Math.max(0, h.sus - dt / DRAIN_S);
    if (h.sus >= 1) {
      h.stop = HITSTOP;
      h.caught = SPOTTED_S;
      h.spotted++;
      h.flash = 0.35;
      h.shake = 0.3;
      h.near = false;
      ev.push({ type: "spotted" });
      return ev;
    }
    const near = !inLight && nearest < CLOSE;
    if (near && !h.near) { h.closes++; ev.push({ type: "close" }); }
    h.near = near;
    h.shards.forEach((s, i) => {
      if (h.got.includes(i)) return;
      if (Math.hypot(player.x - s.x, player.y - s.y) < SHARD_R) { h.got.push(i); ev.push({ type: "shard", n: h.got.length }); }
    });
    if (h.phase === "terminal") {
      const g = h.job.terminal;
      if (Math.hypot(player.x - g.x, player.y - g.y) < HACK_R && !moving) {
        const before = Math.floor(h.hackT / HACK_S * 8);
        h.hackT += dt;
        const after = Math.floor(h.hackT / HACK_S * 8);
        if (after > before && after < 8) ev.push({ type: "hackTick", n: after });
        if (h.hackT >= HACK_S) {
          h.phase = "exit";
          h.hackT = HACK_S;
          h.stop = 0.12;
          h.flash = 0.2;
          ev.push({ type: "hacked" });
        } else ev.push({ type: "hacking" });
      } else {
        h.hackT = Math.max(0, h.hackT - dt * 2);
      }
    }
    return ev;
  };

  // The autopilot: shards nearest first, then the terminal, then the exit. It steps one tile at a time
  // and waits wherever a light would cross the next step; if waiting is not safe it backs off a tile.
  h.autoGoals = (player) => {
    const out = h.shards.map((s, i) => ({ ...s, i })).filter((s) => !h.got.includes(s.i));
    if (h.phase === "terminal") {
      out.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
      return [...out, h.job.terminal];
    }
    if (h.phase === "exit") return [h.job.exit];
    return [];
  };
  // Is walking this polyline (from now, at speed) clear of every light, then waiting `hold` seconds at its end?
  h.safePath = (pts, pad, hold = 0, speed = WALK) => {
    let tau = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const d = Math.hypot(bx - ax, by - ay);
      const T = d / speed;
      for (let s = 0; s <= T; s += 0.04) {
        const k = T > 0 ? s / T : 1;
        const px = ax + (bx - ax) * k, py = ay + (by - ay) * k;
        for (const L of h.lights(tau + s)) if (Math.hypot(px - L.x, py - L.y) < L.r + pad) return false;
      }
      tau += T;
    }
    const [ex, ey] = pts[pts.length - 1];
    for (let s = 0; s <= hold; s += 0.05) {
      for (const L of h.lights(tau + s)) if (Math.hypot(ex - L.x, ey - L.y) < L.r + pad) return false;
    }
    return true;
  };
  h.safeAlong = (ax, ay, bx, by, pad, speed = WALK) => h.safePath([[ax, ay], [bx, by]], pad, 0.45, speed);
  // Returns the waypoints to walk now (one or more tile centres), or null to wait. It commits to a run only
  // as far as the farthest tile where it can wait out the lights, the way a careful player hops from cover to cover.
  // backTo is the last tile centre the runner came from.
  h.autoNext = (player, backTo) => {
    const goal = h.autoGoals(player)[0];
    if (!goal) return null;
    if (goal === h.job.terminal && h.phase === "terminal" && Math.hypot(player.x - goal.x, player.y - goal.y) < HACK_R) return null;
    const path = pathfind(walkBlocked, player.x, player.y, goal.x, goal.y);
    if (path.length) path[path.length - 1] = [goal.x, goal.y];
    while (path.length > 1 && Math.hypot(path[0][0] - player.x, path[0][1] - player.y) < 0.05) path.shift();
    const pts = [[player.x, player.y], ...path];
    const isGoal = (k) => k === pts.length - 1;
    for (let k = pts.length - 1; k >= 1; k--) {
      // The goal itself needs a short hold only (the hack takes 1.2 s; the exit and a shard end the hop).
      const hold = isGoal(k) ? (goal === h.job.terminal ? HACK_S + 0.2 : 0.1) : 1.4;
      if (h.safePath(pts.slice(0, k + 1), 0.12, hold)) return pts.slice(1, k + 1);
    }
    if (h.safePath([[player.x, player.y]], 0.06, 0.6)) return null;
    // Not safe here: step to a neighbouring tile where it can wait, the one it came from first.
    const cx = Math.floor(player.x), cy = Math.floor(player.y);
    const near = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]
      .filter(([x, y]) => !walkBlocked(x, y)).map(([x, y]) => [x + 0.5, y + 0.5]);
    if (backTo) near.unshift(backTo);
    for (const hold of [1.4, 0.6]) {
      for (const n of near) if (h.safePath([[player.x, player.y], n], 0.06, hold)) return [n];
    }
    return null;
  };
  h.load(0);
  return h;
}
