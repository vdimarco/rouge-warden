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
  // Recovering past half a turn wraps yaw across ±π. Keep the same
  // leading knee and shoulder until the entire pose has unwound.
  player.coilSide = direction;
  player.coil = coil;
  player.bank = direction * coil * (move === "twist" ? .86 : -.43);
}

export function createFlightMoves() {
  let move = "stretch", direction = 1, age = 1, duration = 1, recovering = false;
  let catchYaw = 0, catchBank = 0, catchCoil = 0;
  return {
    launch(kind, sign, delay = 0, span = 0) {
      move = kind;
      direction = sign;
      age = -delay;
      recovering = false;
      duration = span || (kind === "twist" ? .78 : .87);
    },
    update(dt, player, active) {
      if (!recovering && age < duration && (!active || player.ropes.some(r => r.state !== "idle"))) {
        // Interrupt once, in the current pose. Fade the whole trick on
        // one curve so a catch doesn't snap both knees to the new line.
        recovering = true;
        const a = player.turn || 0;
        catchYaw = Math.atan2(Math.sin(a), Math.cos(a));
        catchCoil = player.coil || 0;
        catchBank = player.bank || 0;
        age = 0;
        duration = Math.max(.24, 1.5 * Math.abs(catchYaw) / 14);
      }
      if (player.wall || player.onGround) age = duration;
      age += dt;
      const t = Math.max(0, Math.min(1, age / duration));
      if (recovering) {
        const weight = 1 - t * t * (3 - 2 * t);
        player.turn = catchYaw * weight;
        player.coil = catchCoil * weight;
        player.bank = catchBank * weight;
        return;
      }
      airbornePose(player, move, direction, t * t * (3 - 2 * t));
    },
  };
}
