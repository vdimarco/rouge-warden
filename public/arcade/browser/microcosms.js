// Two worlds without ground. Keep a clear passage for the rider and camera.
const { sin, cos, PI } = Math;
export function cells(r, { rand, add, T, strip }) {
  const amber = r.id === 'first-breath';
  const tones = amber ? [0xff745d, 0xffc272, 0xff92a7] : [0x30ffe9, 0xff275e, 0x02dea7];
  const sphere = () => new T.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 142; i++) {
    const s = rand() * 105 - 9;
    const sign = i % 2 ? 1 : -1;
    const k = 0.25 + rand() ** 2 * 2.9;
    const y = rand() * 29 - 9;
    const x = r.path(s) + sign * (k + (y > 12 || y < -3 ? rand() * 8 : 5.9) + rand() * 13);
    const tint = tones[i % 3];
    const a = rand() * PI,
      b = rand() * PI,
      aspect = 0.58 + rand() * 0.6;
    const point = (angle, rad) => {
      const wave = 1 + 0.11 * sin(angle * 3 + a) + 0.044 * cos(angle * 7 + b);
      const px = k * rad * wave * cos(angle),
        py = k * rad * wave * sin(angle) * aspect;
      return [
        x + px * cos(a) - py * sin(a),
        y + py * cos(a) + px * sin(a),
        -s + 0.18 * k * sin(3 * angle + b),
      ];
    };
    // Rippling cell membranes with bright edges and darker cytoplasm.
    for (let j = 0; j < 16; j++) {
      const u = (j * PI) / 8,
        v = ((j + 1) * PI) / 8;
      strip(point(u, 1), point(v, 1), point(v, 0.91), point(u, 0.91), tint, 1.3 + 0.6 * cos(u));
      strip(point(u, 0.91), point(v, 0.91), point(v, 0), point(u, 0), tint, 0.13 + 0.16 * rand());
    }
    add('nucleus', sphere, x, y, -s + 0.19 * k, k * 0.41, k * 0.38, k * 0.31, tint, a);
    add(
      'glint',
      () => new T.IcosahedronGeometry(),
      x - 0.12 * k,
      y + 0.15 * k,
      -s + 0.42 * k,
      k * 0.15,
      k * 0.1,
      k * 0.14,
      0xfff5de,
      a,
    );
  }
}

export function warp(r, { rand, strip }) {
  const tail = [0x5250dd, 0x109aff, 0xff693e, 0xffbf35, 0x02e5ff];
  for (let i = 0; i < 1360; i++) {
    const angle = rand() * 2 * PI,
      d = 6.9 + rand() * 50;
    const x = cos(angle) * d,
      y = 5 + sin(angle) * d;
    const z = 12 - rand() * 154,
      k = 0.009 + 0.086 * rand() ** 4;
    const len = 0.54 + rand() ** 2 * 18;
    const shade = tail[i % tail.length];
    const p = (t, side) => [x - sin(angle) * side * k, y + cos(angle) * side * k, z - t * len];
    strip(p(0, -1), p(0, 1), p(0.11, 1), p(0.11, -1), 0xebfaff, 1.7);
    strip(p(0.11, -1), p(0.11, 1), p(1, 0.1), p(1, -0.1), shade, 1.12);
  }
  // A paired spiral of stars, curving towards the vanishing point.
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 480; i++) {
      const u = i / 480,
        a = u * 10 + PI * j,
        d = 7 + u * u * 58;
      const x = d * cos(a) + rand() * 7,
        y = 5 + d * sin(a) * 0.56 + rand() * 6;
      const z = -91 - rand() * 22,
        k = 0.08 + rand() ** 3 * 0.85;
      strip(
        [x - k, y, z],
        [x, y + k, z],
        [x + k, y, z],
        [x, y - k, z],
        rand() < 0.36 ? 0xfff4de : tail[(i + j * 2) % 5],
        1.7,
      );
    }
}
