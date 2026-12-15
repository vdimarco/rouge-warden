// The geometry helpers write to one vertex buffer shared by the crossing.
const { PI, sin, cos } = Math;
const TAU = PI * 2;
const pick = (arr, rnd) => arr[Math.floor(rnd() * arr.length)];
const rock = (args, x, y, z, w, h, d, tint) =>
  args.add(
    'rock',
    () => new args.T.IcosahedronGeometry(),
    x,
    y,
    z,
    w,
    h,
    d,
    tint,
    args.rand(),
    args.rand(),
  );
export function space(r, a) {
  const { rand, strip, tri, T, add } = a;
  const stars = [0xfffdcc, 0xffffff, 0xb2eaff, 0xff9cba, 0xe9b4ff];
  // Faceted star field and several layers of nearer rocks.
  for (let i = 0; i < 950; i++) {
    const s = rand() * 146,
      x = (rand() - 0.5) * 208,
      y = (rand() - 0.5) * 154;
    if (Math.abs(x) < 6 && Math.abs(y - 6) < 6) continue;
    const k = 0.028 + rand() ** 4 * 0.27,
      c = pick(stars, rand);
    const point = (u, v) => [x + u * k, y + v * k, -s];
    strip(point(-1, 0), point(0, 1), point(1, 0), point(0, -1), c, 1.5);
    if (k > 0.24) {
      tri(point(-0.4, 0), point(0.4, 0), point(0, 3), c);
      tri(point(-0.4, 0), point(0.4, 0), point(0, -3), c);
    }
  }
  for (let i = 0; i < 104; i++) {
    const s = rand() * 100,
      h = rand() * TAU,
      d = 7 + rand() * 26,
      k = 0.22 + rand() ** 3 * 3.4;
    const x = r.path(s) + cos(h) * d,
      y = 5 + sin(h) * d;
    rock(a, x, y, -s, k * 1.28, k, k, pick([0xa15784, 0x4e4877, 0x8576af, 0x4c3b88], rand));
  }
  // Tilted rings wrap behind the planet; their gaps are real.
  for (let p = 0; p < 3; p++) {
    const side = r.sign * (p % 2 === 0 ? 1 : -1),
      s = [83, 61, 104][p];
    const x = side * [19, 22, 2][p],
      y = [15, 1, 34][p] + rand() * 4;
    const size = [11, 5, 3][p] + rand() * 2,
      tilt = side * (0.18 + 0.32 * rand());
    const tint = pick([0xff8242, 0x6bb7ff, 0xd193ff, 0xff6f99, 0x7b58fe], rand);
    add('planet', () => new T.IcosahedronGeometry(1, 2), x, y, -s, size, size, size, tint, 0.3);
    if (p === 2) continue;
    const point = (u, k) => [
      x + cos(u) * size * k,
      y + size * k * (0.16 * sin(u) + tilt * cos(u)),
      -s + sin(u) * k * size,
    ];
    for (let j = 0; j < 6; j++) {
      const k = 1.32 + 0.12 * j,
        c = j % 3 === 0 ? r.sun : j % 2 ? 0xffdeaa : r.accent;
      for (let i = 0; i < 64; i++) {
        const b = (i * TAU) / 64,
          e = ((i + 1) * TAU) / 64;
        strip(
          point(b, k),
          point(e, k),
          point(e, k + 0.03 + 0.012 * j),
          point(b, k + 0.03 + 0.012 * j),
          c,
          1.32,
        );
      }
    }
  }
}
export function arcade(r, { rand, strip, add, T }) {
  const sides = pick([5, 6, 8, 10], rand),
    spin = 0.008 + rand() * 0.022;
  const neon = [r.accent, 0x17fdec, 0xfc368c, 0x9e5dff, 0xffbc26];
  const point = (s, i, d = 10) => {
    const angle = (i * TAU) / sides + s * spin * r.sign;
    return [r.path(s) + cos(angle) * d, 5.1 + sin(angle) * d, -s];
  };
  for (let s = -15; s <= 108; s += 3) {
    for (let i = 0; i < sides; i++) {
      const a = point(s, i),
        b = point(s, i + 1),
        c = point(s + 3, i + 1),
        d = point(s + 3, i);
      strip(a, b, c, d, i % 2 ? 0x130f44 : 0x231654, 0.66 + rand() * 0.7);
      const color = neon[(i + 6 + Math.floor(s / 12)) % neon.length];
      const band = s % 9 === 0 ? 0.32 : 0.053;
      strip(
        point(s, i, 9.89),
        point(s, i + 1, 9.89),
        point(s + band, i + 1, 9.89),
        point(s + band, i, 9.89),
        color,
        1.6,
      );
      strip(
        point(s, i, 9.89),
        point(s, i + 0.025, 9.89),
        point(s + 3, i + 0.025, 9.89),
        point(s + 3, i, 9.89),
        i % 2 ? r.accent : 0xc6eaff,
        1.5,
      );
      if (rand() < 0.34) {
        const [x, y, z] = point(s, i, 7.8);
        const h = 0.34 + rand() * 0.82;
        add('cube', () => new T.BoxGeometry(), x, y, z, h, h, h, color, s * 0.11, rand() * 2, rand());
      }
    }
  }
}
export function forest(r, a) {
  const { rand, strip, cone, box } = a;
  for (const side of [-1, 1]) {
    let last;
    for (let s = -12; s < 94; s += 3) {
      const x = r.path(s),
        edge = 5.6 + rand() * 1.7;
      const pt = (d, y) => [x + side * d, y, -s];
      const points = [pt(edge - 0.6, 0.032), pt(edge, 0.8), pt(edge + 6, 1.5), pt(38, 4)];
      if (last)
        for (let j = 0; j < 3; j++)
          strip(last[j], points[j], points[j + 1], last[j + 1], [0x977351, 0x7ebe42, r.pine][j]);
      last = points;
      const tx = x + side * (edge + 5 + rand() * 3),
        height = 8 + rand() * 14;
      cone(tx, height * 0.5, -s, 1.6, 0.66, height, 0x543044, 8);
      for (let j = 0; j < 6; j++) {
        const k = 3 + rand() * 4;
        rock(
          a,
          x + side * Math.max(6.1 + k, Math.abs(tx - x) + rand() * 8 - 4),
          height * 0.7 + rand() * 7,
          -s + rand() * 5,
          k,
          k * 0.79,
          k,
          pick([r.pine, r.leaf, 0x4ea52e, 0x078061], rand),
        );
      }
      if (s % 6 === 0) {
        const mx = x + side * (edge + 1.4),
          h = 1.25 + rand() * 2.9,
          tint = pick([0xff3965, 0xff993e, 0xed477c, 0xad61ff], rand);
        cone(mx, h * 0.5 + 0.72, -s, h * 0.23, h * 0.13, h, 0xffe7a0, 7);
        cone(mx, h + 0.68, -s, h * 0.62, h * 0.22, h * 0.5, tint, 10);
        cone(mx, h + 0.93, -s, h * 0.22, 0, 0.19, tint, 10);
        for (let j = 0; j < 10; j++) {
          const u = (j * TAU) / 10;
          rock(
            a,
            mx + cos(u) * h * 0.448,
            h + 0.69,
            -s + sin(u) * h * 0.448,
            0.13,
            0.16,
            0.13,
            0xffedb4,
          );
        }
      }
      for (let j = 0; j < 8; j++) {
        const bx = x + side * (edge + rand() * 4);
        const h = 0.8 + rand() * 0.9;
        cone(bx, 1.12, -s + j * 0.4, 0.19, 0.01, h, 0x9ace35, 4);
        if (j % 2 === 0)
          rock(a, bx, h * 0.5 + 1.12, -s + j * 0.4, 0.24, 0.22, 0.24, j === 4 ? 0xffbd16 : 0xff8aa6);
      }
      if (s % 9 === 0) {
        box(tx - side * 2.15, 7, -s, 5, 0.39, 0.46, 0x59364a);
        const lx = tx - side * 4;
        box(lx, 6.4, -s, 0.055, 1.28, 0.055, 0x3a2534);
        cone(lx, 5.5, -s, 0.46, 0.46, 1, 0xffac19, 8);
        cone(lx, 6.06, -s, 0.65, 0.19, 0.35, 0xc02e52, 8);
        cone(lx, 4.9, -s, 0.19, 0.5, 0.29, 0xa92944, 8);
      }
    }
  }
}
export function temple(r, a) {
  const { rand, cone, box, buildings } = a;
  for (const side of [-1, 1]) {
    for (let s = -14; s < 100; s += 6) {
      const x = r.path(s) + side * (8.5 + rand() * 2);
      const h = 2.8 + rand() * 7;
      box(x, 0.34, -s, 6, 1.1, 6.1, 0x887576);
      box(x, 1, -s, 5.9, 0.28, 6, 0x8cbd39);
      if (s % 18 === 4) buildings.spire(x, 1.14, -s);
      else {
        const stone = pick([0xf4dda6, 0xd9b981, 0xffdc8d], rand);
        cone(x, 1.42, -s, 1.56, 1.32, 0.76, stone, 8);
        cone(x, h * 0.5 + 1.72, -s, 1.03, 0.78, h, stone, 10);
        for (let i = 0; i < 5; i++)
          cone(x, 1.74 + (i * h) / 5, -s, 1.14 - 0.05 * i, 1.1 - 0.05 * i, 0.14, 0xc9a275, 10);
        box(x, h + 1.86, -s, 2.9, 0.53, 2.9, stone);
        cone(x, h + 2.53, -s, 1.61, 0, 1.15, 0x15867b, 4, Math.PI * 0.25);
        for (let m = 0; m < 5; m++)
          box(x + rand() * 2 - 1, h + 1.1, -s + 1.46, 0.18, 1.3 + rand() * 2, 0.12, 0x62963f);
      }
      for (let j = 0; j < 6; j++)
        rock(
          a,
          x + side * (6 + rand() * 12),
          rand() * 7,
          -s + rand() * 4,
          6,
          4 + rand() * 6,
          7,
          r.stone,
        );
      for (let j = 0; j < 3; j++)
        rock(a, x - side * 3.4, 0.15, -s + rand() * 5, 0.91, 0.44, 0.82, 0x968889);
      for (let j = 0; j < 3; j++) {
        const lx = side * (3.65 + rand() * 4) + r.path(s);
        cone(lx, 0.08, -s + j, 0.53, 0.53, 0.055, 0x5eb447, 8);
        rock(a, lx, 0.26, -s + j, 0.25, 0.36, 0.24, 0xff7eba);
      }
    }
  }
}
