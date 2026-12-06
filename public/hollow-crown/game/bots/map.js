// Lane geometry for bots: distance along a lane, the point at a distance, and lane fronts. Package G4.
// Lane points run from team 0's base to team 1's base (level format). Progress for a team is the
// distance along the lane from its own base, so both teams read "forward" the same way.

export function createLaneMap(lanes) {
  const L = lanes.map((ln) => {
    const P = ln.points, cum = [0];
    for (let k = 1; k < P.length; k++) cum.push(cum[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
    return { id: ln.id, points: P, cum, length: cum[cum.length - 1] };
  });
  const out = [0, 0];
  // Distance along lane k from team 0's end for the point nearest (x, z); also its distance off the lane.
  function project(k, x, z) {
    const { points: P, cum } = L[k];
    let best = Infinity, s = 0;
    for (let j = 0; j + 1 < P.length; j++) {
      const ax = P[j][0], az = P[j][1], dx = P[j + 1][0] - ax, dz = P[j + 1][1] - az;
      const l2 = dx * dx + dz * dz;
      let t = l2 > 0 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax + dx * t - x, ez = az + dz * t - z, d = ex * ex + ez * ez;
      if (d < best) { best = d; s = cum[j] + t * (cum[j + 1] - cum[j]); }
    }
    out[0] = s; out[1] = Math.sqrt(best);
    return out;
  }
  // Point at distance s from team 0's end of lane k, into o ([x, z]).
  function pointAt(k, s, o = [0, 0]) {
    const { points: P, cum, length } = L[k];
    s = s < 0 ? 0 : s > length ? length : s;
    let j = 0;
    while (j + 2 < P.length && cum[j + 1] < s) j++;
    const seg = cum[j + 1] - cum[j], t = seg > 0 ? (s - cum[j]) / seg : 0;
    o[0] = P[j][0] + (P[j + 1][0] - P[j][0]) * t;
    o[1] = P[j][1] + (P[j + 1][1] - P[j][1]) * t;
    return o;
  }
  // Progress for team from its own base (0 at the base, length at the enemy base).
  const progress = (k, team, s) => (team === 0 ? s : L[k].length - s);
  const fromProgress = (k, team, p) => (team === 0 ? p : L[k].length - p);
  function nearestLane(x, z) {
    let best = 0, bd = Infinity;
    for (let k = 0; k < L.length; k++) { const d = project(k, x, z)[1]; if (d < bd) { bd = d; best = k; } }
    out[0] = best; out[1] = bd;
    return best;
  }
  return { lanes: L, count: L.length, project, pointAt, progress, fromProgress, nearestLane, last: out };
}
