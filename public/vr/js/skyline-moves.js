// The automatic ride and the mission tether have different solvers, but
// share a timing scale. Gold covers 72% to 94% of the painted arc.
export function arcProgress(angle, start, end) {
  if (angle < start) return .72 * Math.max(0, (angle + 1.14) / (start + 1.14));
  return Math.min(1, .72 + .22 * (angle - start) / (end - start));
}

export function drawNeedle(needle, progress) {
  needle.setAttribute("cx", 4 + 122 * progress);
  needle.setAttribute("cy", 5 + 60 * progress * (1 - progress));
}

// Keep aerial rotation separate from the physics landing roll timer.
export function airbornePose(player, move, direction, phase) {
  const coil = move === "flip" || phase >= 1 ? 0 : Math.sin(Math.PI * phase);
  player.turn = phase >= 1 ? 0 : direction * (move === "twist" ? 2 * Math.PI * phase : .96 * coil);
  player.coil = coil;
  player.bank = direction * coil * (move === "twist" ? .86 : -.43);
}

export function createFlightMoves() {
  let move = "stretch", direction = 1, age = 1, duration = 1, recovering = false;
  return {
    launch(kind, sign) {
      move = kind;
      direction = sign;
      age = 0;
      recovering = false;
      duration = kind === "twist" ? .78 : .87;
    },
    update(dt, player, active) {
      if (age < duration && player.ropes.some(r => r.state !== "idle")) recovering = true;
      if (!active || player.wall || player.onGround) age = duration;
      if (recovering && age < duration) {
        // A new catch can interrupt a corkscrew. Finish the shortest
        // rotation into the reach instead of snapping back to zero.
        const decay = Math.exp(-22 * dt);
        const a = player.turn || 0;
        player.turn = Math.atan2(Math.sin(a), Math.cos(a)) * decay;
        player.coil = (player.coil || 0) * decay;
        player.bank = (player.bank || 0) * decay;
        if (Math.abs(player.turn) + player.coil < .002) age = duration;
        return;
      }
      age += dt;
      const t = Math.min(1, age / duration);
      airbornePose(player, move, direction, t * t * (3 - 2 * t));
    },
  };
}
