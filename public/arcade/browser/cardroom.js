// Emerald felt underfoot, with the aces turned toward the approaching camera.
export function table(r, { rand, tri, strip, box }) {
  const { sin, cos, PI } = Math;
  const gold = 0xffbb38,
    glint = 0xfff1ac,
    cream = 0xfff1d2;
  const chips = [0xf72d59, 0x0db7bd, 0x9631d4, 0x215cef];
  const ring = (i, count) => (2 * PI * i) / count;
  const start = Math.floor(rand() * 3);

  function sparkle([x, y, z], size) {
    for (const side of [-1, 1]) {
      tri([x - size * 0.18, y, z], [x, y + side * size, z], [x + size * 0.18, y, z], glint, 2.1);
      tri(
        [x, y - size * 0.13, z],
        [x + side * size * 0.7, y, z],
        [x, y + size * 0.13, z],
        cream,
        2,
      );
    }
  }

  // Edge stripes, the line of play and a geometric weave in the velvet.
  for (let s = -16; s < 108; s += 2) {
    for (const side of [-1, 1]) {
      const v = (x, d) => [r.path(s + d) + side * x, 0, -s - d];
      const band = (lo, hi, c, f) => strip(v(lo, 0), v(hi, 0), v(hi, 2), v(lo, 2), c, f);
      band(0, 3.65, 0x068969, 0.97 + 0.13 * cos(s * 0.3));
      band(3.65, 3.72, glint);
      band(3.72, 4, 0x0b493f);
      band(4, 4.16, gold);
      band(4.16, 49, 0x046151, 0.84 + rand() * 0.3);
      const pip = (x, d) => [r.path(s + 1) + side * x, 0.014, -s - d];
      strip(pip(2.9, 0.25), pip(3.18, 1), pip(2.9, 1.75), pip(2.62, 1), 0x41ba8c);
    }
  }

  function ace(x, s, side, suit) {
    const width = 3.3 + rand() * 1.3;
    const yaw = -side * (0.32 + rand() * 0.37);
    const tilt = side * (rand() - 0.5) * 0.34;
    function p(u, v, d = 0.02) {
      const dx = width * (u * cos(tilt) - v * sin(tilt));
      const dy = width * (v * cos(tilt) + u * sin(tilt));
      return [
        x + dx * cos(yaw) + d * sin(yaw),
        1.4 * width + dy,
        -s - dx * sin(yaw) + d * cos(yaw),
      ];
    }
    const edge = [
      [-0.88, 1.48],
      [0.88, 1.48],
      [1, 1.36],
      [1, -1.36],
      [0.88, -1.48],
      [-0.88, -1.48],
      [-1, -1.36],
      [-1, 1.36],
    ];
    const color = suit === 1 ? 0x201842 : 0xe51c46;
    for (const [i, a] of edge.entries()) {
      const b = edge[(i + 1) % edge.length];
      const inset = ([u, v], f) => p(u * f, v * f, 0);
      strip(p(...a, -0.26), p(...b, -0.26), p(...b, 0), p(...a, 0), 0xc97b28);
      strip(inset(a, 1), inset(b, 1), inset(b, 0.945), inset(a, 0.945), gold);
      tri(inset(a, 0.945), inset(b, 0.945), p(0, 0, 0), cream);
    }
    function pip(u, v, size) {
      const q = (a, b) => p(u + a * size, v + b * size);
      if (suit === 2) {
        strip(q(0, 1.18), q(0.82, 0), q(0, -1.18), q(-0.82, 0), color);
        return;
      }
      const half = [
        [0, -1],
        [0.88, -0.02],
        [1, 0.37],
        [0.9, 0.7],
        [0.59, 0.9],
        [0.26, 0.84],
        [0, 0.55],
      ];
      for (const sign of [-1, 1]) {
        const lobes = half.map(([a, b]) => q(a * sign, suit === 1 ? -b + 0.16 : b));
        for (let j = 1; j < lobes.length; j++) tri(q(0, 0), lobes[j - 1], lobes[j], color);
      }
      if (suit === 1) tri(q(-0.38, -1.07), q(0.38, -1.07), q(0, -0.11), color);
    }
    pip(0, 0, 0.66);
    for (const e of [-1, 1]) {
      pip(-0.69 * e, 0.82 * e, 0.155 * e);
      const a = (u, v) => p((u - 0.69) * e, (v + 1.03) * e);
      for (const f of [-1, 1])
        strip(a(0, 0.3), a(f * 0.055, 0.3), a(f * 0.16, 0), a(f * 0.075, 0), color);
      strip(a(-0.09, 0.12), a(0.09, 0.12), a(0.09, 0.065), a(-0.09, 0.065), color);
    }
    sparkle(p(-0.89 * side, 1.4, 0.13), 0.71);
  }

  function stack(x, s, color) {
    const radius = 2.27 + 0.78 * rand();
    const n = 4 + Math.floor(rand() * 8);
    const h = radius * 0.26;
    const offset = rand() * PI;
    function p(i, y, k = 1) {
      const a = ring(i, 12) + offset;
      return [x + radius * k * cos(a), y, -s + radius * k * sin(a)];
    }
    for (let i = 0; i < 12; i++) {
      const j = i + 1,
        light = 0.7 + 0.33 * cos(ring(i, 12) + offset - 2);
      for (let chip = 0; chip < n; chip++) {
        const y = chip * h,
          top = y + 0.88 * h;
        const hue = (i + Math.floor(chip / 3)) % 3 === 0 ? cream : color;
        strip(p(i, y), p(j, y), p(j, top), p(i, top), hue, light);
        strip(p(i, top), p(j, top), p(j, y + h), p(i, y + h), 0x331841, light);
      }
      const y = n * h;
      strip(p(i, y), p(j, y), p(j, y, 0.74), p(i, y, 0.74), i % 3 ? color : cream);
      strip(p(i, y, 0.74), p(j, y, 0.74), p(j, y, 0.65), p(i, y, 0.65), gold);
      tri(p(i, y, 0.65), p(j, y, 0.65), [x, y, -s], color);
      tri(p(i, 0.02, 1.24), p(j, 0.02, 1.24), [x, 0.02, -s], 0x073f37);
    }
  }

  function coin(x, s, side) {
    const y = 2.2 + rand() * 7.3,
      radius = 0.74 + rand() * 0.74;
    const yaw = -side * (0.12 + 0.86 * rand());
    const p = (u, v, d) => [
      x + u * cos(yaw) + d * sin(yaw),
      y + v,
      -s - u * sin(yaw) + d * cos(yaw),
    ];
    const disk = (i, k, d = 0) =>
      p(radius * k * cos(ring(i, 12)), radius * k * sin(ring(i, 12)), d);
    for (let i = 0; i < 12; i++) {
      const j = i + 1;
      strip(disk(i, 1), disk(j, 1), disk(j, 1, -0.24), disk(i, 1, -0.24), i % 2 ? 0xcb6a21 : gold);
      strip(disk(i, 1), disk(j, 1), disk(j, 0.8), disk(i, 0.8), i < 6 ? glint : gold);
      tri(disk(i, 0.8), disk(j, 0.8), p(0, 0, 0), 0xee8a19);
    }
    strip(
      disk(0, 0.41, 0.02),
      disk(3, 0.72, 0.02),
      disk(6, 0.41, 0.02),
      disk(9, 0.72, 0.02),
      glint,
    );
    sparkle(disk(4, 0.85, 0.11), 0.52);
  }

  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const s = -9 + 15 * i + 3.5 * side;
      const x = (d, offset) => r.path(d) + side * offset;
      ace(x(s, 10.7), s, side, (i + start + (side < 0 ? 1 : 0)) % 3);
      const color = chips[(i + start + (side < 0 ? 2 : 0)) % chips.length];
      stack(x(s + 7.5, 8.8), s + 7.5, color);
      coin(x(s + 4, 5.9), s + 4, side);
      // Velvet panels and gilded sconces above the cards.
      const h = 14 + rand() * 9;
      const wall = side * 23;
      box(wall, h / 2, -s, 3, h, 15, 0x461039);
      box(side * 21, h / 2, -s, 1.3, h, 2.3, 0x8f1744);
      box(side * 20, h / 2, -s, 0.75, h, 0.38, gold);
      box(side * 19.8, h * 0.73, -s, 2.9, 2.9, 2.9, gold, 0, 0, PI / 4);
      box(side * 19.4, h * 0.73, -s + 0.51, 2.1, 2.1, 2.1, r.sun, 0, 0, PI / 4);
      sparkle([side * 18.4, h * 0.73, -s + 1.94], 2);
    }
  }
}
