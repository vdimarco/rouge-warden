// Presentation has a real-time clock. Physics owns hit stop and the pose clock.
// Colour constants and the frame packet are shared across draws.
const clamp = x => Math.max(0, Math.min(1, x));
const fightTint = { r: 1.1, g: .62, b: .66 };
const hurtTint = { r: .66, g: .8, b: 1.15 };
export const VERSE = {
  lines: .12, hatch: .46, grain: .06, edge: .48, plate: 1.9, plateFast: 2.3,
  speed: [14, 34], goons: 8, stay: 20, zoom: .12, frame: .07, frameGap: .5
};

export function createMotion(tune = VERSE) {
  const frame = {
    head: { x: .5, y: .6 }, origin: { x: .5, y: .5 },
    impact: 0, rush: 0, sense: 0, plate: 0, mood: 0, moodTint: fightTint,
    moodFight: 0, moodHurt: 0, focus: 5, time: 0
  };
  let lastHit = -Infinity, flash = 0, kick = 0, speedInk = 0, sense = 0;
  function clearBurst() {
    flash = kick = speedInk = frame.impact = frame.rush = 0;
    frame.origin.x = frame.origin.y = .5;
  }
  return {
    frame,
    get flash() { return flash; },
    get sense() { return sense; },
    release() { kick = 1; },
    strike(time, mode) {
      if (mode !== "full") return false;
      kick = 1;
      if (time - lastHit < tune.frameGap) return false;
      lastHit = time;
      flash = tune.frame;
      return true;
    },
    // Input is a reusable sample from the chase camera and the combat simulation.
    update(dt, input) {
      const { mode, speed, time, threat, fighting, hurt, height, first, focus, lines } = input;
      if (mode !== "full") clearBurst();
      if (mode === "off") {
        sense = frame.sense = frame.mood = frame.moodFight = frame.moodHurt = frame.plate = 0;
        return null;
      }
      const velocity = clamp((speed - tune.speed[0]) / (tune.speed[1] - tune.speed[0]));
      const ease = 1 - Math.exp(-dt * 1.2);
      frame.moodFight += (Number(fighting) - frame.moodFight) * ease;
      frame.moodHurt += (clamp(hurt) - frame.moodHurt) * ease;
      frame.mood = .45 * Math.max(frame.moodFight, frame.moodHurt);
      frame.moodTint = frame.moodHurt >= frame.moodFight ? hurtTint : fightTint;
      sense += (Number(threat) - sense) * (1 - Math.exp(-dt * (threat ? 18 : 6)));
      frame.sense = first ? 0 : sense;
      flash = Math.max(0, flash - dt);
      frame.impact = clamp(2 * flash / tune.frame);
      kick = Math.max(0, kick - dt * 3);
      frame.plate = height / 1080 * (tune.plate + tune.plateFast * velocity) * (1 + kick);
      if (mode === "full" && lines) {
        const goal = clamp((speed - 11) / 20);
        speedInk += (goal - speedInk) * (1 - Math.exp(-dt * (goal > speedInk ? 14 : 6)));
        frame.rush = Math.max(kick, speedInk);
      } else frame.rush = speedInk = 0;
      frame.focus = first ? 6 : focus;
      frame.time = time;
      frame.lines = tune.lines;
      frame.hatch = tune.hatch;
      frame.grain = tune.grain;
      frame.edge = tune.edge;
      return frame;
    }
  };
}

// Fixed-distance knots. Index zero tracks the live ankle. The rest are evenly
// spaced along its path, including when a slow frame crosses several knots.
export function createStroke(points, spacing = .32) {
  let remainder = 0, previous = -Infinity;
  const head = points[0];
  return function sample(p, time, reset = false) {
    const dx = p.x - head.x, dy = p.y - head.y, dz = p.z - head.z;
    const length = Math.hypot(dx, dy, dz);
    const gap = time - previous;
    previous = time;
    if (reset || gap < 0 || gap > .12 || length > 5) {
      for (const q of points) q.copy(p);
      remainder = 0;
      return;
    }
    const distance = remainder + length;
    const knots = Math.floor(distance / spacing + 1e-9);
    for (let i = 1; i <= knots; i++) {
      const d = spacing * i - remainder;
      const knot = points[points.length - 1];
      for (let i = points.length - 1; i > 1; i--) points[i] = points[i - 1];
      const t = Math.min(1, d / length);
      points[1] = knot.set(head.x + dx*t, head.y + dy*t, head.z + dz*t);
    }
    remainder = Math.max(0, distance - knots * spacing);
    head.copy(p);
  };
}
