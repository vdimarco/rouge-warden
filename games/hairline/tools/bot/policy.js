// Rule policy for the bot. Pure code: runs in node and in the browser. It reads window.__hl.state() shaped data:
//   { view, room, tick, hero:{x,y,vx,vy,hp,ground,rolling}, entities:[{type,id,x,y,hp?,hostile?}], doors?:[{id,x,y,locked?}], goal?:{x,y} }
// and returns held inputs for the next few ticks: { left,right,up,down,jump,attack,roll,interact }.
// Rules, in order: stay alive (roll away when hp is low), fight what is close, take the goal, explore, unstick.

const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);

export function createPolicy(opts = {}) {
  const { lowHp = 1, meleeRange = 26, aware = 64, stuckCalls = 8 } = opts;
  let lastX = null, lastY = null, still = 0, call = 0, sweep = 1, flipT = 0;

  function reset() { lastX = lastY = null; still = 0; call = 0; sweep = 1; flipT = 0; }

  function target(s) {
    const h = s.hero;
    if (s.goal) return { x: s.goal.x, y: s.goal.y, kind: 'goal' };
    const near = (list) => list.slice().sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
    const picks = (s.entities || []).filter((e) => e.type === 'pickup');
    if (picks.length) return { ...near(picks), kind: 'pickup' };
    const doors = (s.doors || []).filter((d) => !d.locked);
    if (doors.length) return { ...near(doors), kind: 'door' };
    return null;
  }

  // One decision. `state` is the plain object from __hl.state().
  function act(s) {
    call++;
    const h = s.hero || { x: 0, y: 0, hp: 1 };
    const inp = {};
    // Stuck detection: the hero did not move over several decisions.
    if (lastX !== null && Math.abs(h.x - lastX) < 0.5 && Math.abs(h.y - lastY) < 0.5) still++; else still = 0;
    lastX = h.x; lastY = h.y;
    if (still >= stuckCalls) { sweep = -sweep; still = 0; flipT = 4; }

    const enemies = (s.entities || []).filter((e) => (e.hostile || e.type === 'enemy') && (e.hp === undefined || e.hp > 0));
    const e = enemies.slice().sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
    const side = s.view === 'side';
    const move = (dx, dy) => {
      if (dx < -2) inp.left = true; else if (dx > 2) inp.right = true;
      if (!side) { if (dy < -2) inp.up = true; else if (dy > 2) inp.down = true; }
    };

    if (e) {
      const dx = e.x - h.x, dy = e.y - h.y, d = Math.hypot(dx, dy);
      // Low hp and an enemy close: roll away.
      if (h.hp <= lowHp && d < 44 && !h.rolling) { inp.roll = true; move(-dx, side ? 0 : -dy); return inp; }
      // Close: face it and strike.
      if (d <= meleeRange && (!side || Math.abs(dy) < 28)) { move(dx, dy); inp.attack = true; return inp; }
      // In view: close the gap, strike when near.
      if (d <= aware && (!side || Math.abs(dy) < 40)) { move(dx, dy); if (d < meleeRange + 14) inp.attack = true; if (side && h.ground && dy < -24) inp.jump = true; return inp; }
    }

    const t = target(s);
    if (flipT > 0) { flipT--; inp[sweep > 0 ? 'right' : 'left'] = true; if (side) inp.jump = true; else inp.roll = call % 3 === 0; return inp; }
    if (t) {
      const dx = t.x - h.x, dy = t.y - h.y;
      move(dx, dy);
      if (Math.hypot(dx, dy) < 10) inp.interact = true;
      if (side) {
        if (h.ground && (dy < -20 || still >= 2)) inp.jump = true;
        // Air hop on the way up when the target is above.
        if (!h.ground && dy < -20 && h.vy > 0) inp.jump = call % 2 === 0;
      }
      return inp;
    }
    // Explore: sweep in one direction, jump over things.
    inp[sweep > 0 ? 'right' : 'left'] = true;
    if (side && h.ground && call % 12 === 0) inp.jump = true;
    if (!side) { const k = Math.floor(call / 40) % 4; if (k === 1) inp.down = true; if (k === 3) inp.up = true; }
    return inp;
  }

  return { act, reset };
}
