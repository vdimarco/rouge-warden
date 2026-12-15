// All three crossings emit unlit, faceted triangles into the shared landscape.
// Positions along the route are measured in forward travel, s = -z.
const sides = [-1, 1];
const { sin, cos, PI } = Math;
const tau = 2 * PI;

export function scenery(r, toolkit) {
  const { rand, add, T } = toolkit;
  const pick = (choices) => choices[Math.floor(rand() * choices.length)];
  const gem = (x, y, z, w, h, d, color) =>
    add('gem', () => new T.OctahedronGeometry(1), x, y, z, w, h, d, color, rand());
  const rock = (x, y, z, w, h, d, color) =>
    add('puff', () => new T.IcosahedronGeometry(1), x, y, z, w, h, d, color, rand());
  const tools = { ...toolkit, pick, gem, rock };
  if (r.theme === 'city') freeway(r, tools);
  else if (r.theme === 'reef') lagoon(r, tools);
  else if (r.theme === 'clouds') skylands(r, tools);
}

function freeway(r, { rand, pick, strip, tri, box, gem }) {
  const pink = 0xff369d,
    cyan = 0x31faff,
    gold = 0xffbb4e;
  const lights = [pink, cyan, gold, 0x9886ff, 0xff775c];
  const facades = [0x1d1746, 0x31356c, 0x322059, 0x413477, r.stone];
  const tint = pick([pink, cyan, gold]);
  // Follow the same centerline as the traveler, including the approach to the gate.
  for (let s = -14; s < 114; s += 2) {
    const a = r.path(s),
      b = r.path(s + 2);
    const band = (x0, x1, y, color, brightness = 1) =>
      strip(
        [a + x0, y, -s],
        [a + x1, y, -s],
        [b + x1, y, -s - 2],
        [b + x0, y, -s - 2],
        color,
        brightness,
      );
    band(-44, 44, -0.6, 0x161338);
    band(-6.65, 6.65, 0, 0x302957, 0.78 + 0.15 * cos(0.45 * s));
    for (const side of sides) {
      const accent = side < 0 ? pink : cyan;
      if (s % 4 === 0) band(2.04 * side, 2.16 * side, 0.013, 0xffedce);
      band(5.73 * side, 5.85 * side, 0.018, accent, 1.55);
      band(5.85 * side, 6.38 * side, 0.018, accent, 0.18);
      band(6.38 * side, 6.68 * side, 0.58, 0x65618b);
      const wall = (lo, hi, color) =>
        strip(
          [a + 6.38 * side, lo, -s],
          [b + 6.38 * side, lo, -s - 2],
          [b + 6.38 * side, hi, -s - 2],
          [a + 6.38 * side, hi, -s],
          color,
        );
      wall(-0.58, 0.36, 0x212043);
      wall(0.36, 0.45, accent);
      wall(0.45, 0.58, 0x9699bd);
      if (rand() > 0.36) {
        const x = side * (3.9 + rand() * 1.5);
        tri([a + x, 0.021, -s], [a + x + 0.085, 0.021, -s], [b + x, 0.021, -s - 2], accent, 0.46);
      }
    }
  }
  function tower(side, s, offset, h, w, d, near) {
    const x = r.path(s) + side * offset,
      z = -s,
      paint = pick(facades),
      neon = pick(lights);
    const face = z + d / 2 + 0.014,
      inner = x - side * (w / 2 + 0.014);
    box(x, h / 2 - 1, z, w, h + 2, d, paint);
    // Bands of windows wrap around the two visible elevations.
    const floors = near ? Math.min(13, Math.floor(h / 1.06)) : 4;
    for (let j = 0; j < floors; j++) {
      const y = h - ((j + 0.66) * h) / floors,
        c = j === 0 || rand() > 0.6 ? neon : 0x715aab;
      const f = j === 0 ? 1.52 : 0.44 + rand() * 0.77;
      const tall = near ? 0.25 : 0.46;
      const edge = x + side * w * (0.42 - rand() * 0.23);
      strip([inner, y, face], [edge, y, face], [edge, y + tall, face], [inner, y + tall, face], c, f);
      if (near)
        strip(
          [inner, y, face],
          [inner, y, z - 0.42 * d],
          [inner, y + tall, z - 0.42 * d],
          [inner, y + tall, face],
          c,
          f,
        );
    }
    if (!near) return;
    const edge = x + side * w * 0.39;
    strip(
      [edge, 1, face + 0.013],
      [edge + 0.21, 1, face + 0.013],
      [edge + 0.21, h, face + 0.013],
      [edge, h, face + 0.013],
      neon,
      1.4,
    );
    if (rand() < 0.62) {
      box(x, h + 0.83, z, w * 0.63, 1.66, d * 0.68, paint);
      box(x, h + 1.67, z, w * 0.65, 0.18, d * 0.69, neon);
      box(x, h + 2.7, z, 0.11, 2, 0.11, 0x4d4385);
      gem(x, h + 3.8, z, 0.22, 0.34, 0.22, 0xff424b);
    }
  }
  for (const side of sides) {
    for (let s = -10; s < 105; s += 6.6) {
      const low = rand() < 0.33;
      tower(
        side,
        s,
        11.7 + rand() * 2,
        low ? 3 + rand() * 4 : 8 + rand() * 13,
        4 + rand() * 3,
        5.9,
        true,
      );
      tower(side, s + 2, 22 + rand() * 7, 12 + rand() * 19, 7 + rand() * 5, 8, false);
    }
    for (let s = -4; s < 82; s += 8) {
      const x = r.path(s) + side * 6.93;
      box(x, 2.47, -s, 0.22, 5, 0.24, 0x2b2254);
      box(x, 3.23, -s + 0.14, 0.106, 3.47, 0.055, side < 0 ? pink : cyan);
      box(x, 5.06, -s, 0.44, 0.42, 0.54, 0xfff0bb);
      if ((s + 4) % 16 !== 0) continue;
      const signX = x + side * 0.7;
      box(signX, 2.15, -s + 0.32, 2.85, 2.26, 0.21, 0x181842);
      for (const dx of [-0.47, 0.47])
        for (const dy of sides) {
          const p = (a, b) => [signX + side * (a + dx), 2.15 + b * dy, -s + 0.44];
          strip(p(-0.61, 0), p(-0.13, 0), p(0.6, 0.84), p(0.13, 0.84), tint, 1.78);
        }
    }
  }
  for (let i = -9; i <= 9; i++)
    tower(Math.sign(i) || 1, 107, Math.abs(i) * 5, 4 + rand() * 13, 5.3, 6, false);
}

function lagoon(r, { rand, pick, strip, tri, box, cone, gem, rock }) {
  const corals = [0xff5267, 0xfa8553, 0xffbc39, 0xc769eb, 0xff6aaf];
  const grass = [0x10b887, 0x1fa796, 0x79e37c, 0x05959a];
  // A rippled sand channel under a distant, backlit water surface.
  for (let s = -15; s < 111; s += 4)
    for (let x = -34; x < 34; x += 4) {
      const wave = 0.88 + 0.14 * sin(x * 0.38 + s * 0.29) + 0.17 * rand();
      strip([x, 0, -s], [x + 4, 0, -s], [x + 4, 0, -s - 4], [x, 0, -s - 4], 0x9ceacc, wave);
      strip(
        [x, 19, -s],
        [x + 4, 19, -s],
        [x + 4, 19, -s - 4],
        [x, 19, -s - 4],
        r.water,
        0.76 + rand() * 0.62,
      );
      const a = x + rand() * 2,
        b = -s - rand() * 4;
      tri([a, 18.96, b], [a + 3, 18.96, b + 0.18], [a + 1, 18.96, b - 0.3], r.horizon, 0.83);
      if (Math.abs(x) < 16) {
        const v = (i, j) => [a + i, 0.025, b + j];
        strip(v(0, 0), v(0.82, -0.4), v(0.87, -0.34), v(0, 0.09), 0xd2fff1);
        tri(v(0.82, -0.4), v(0.87, -0.34), v(2, 0.12), 0xe0ffff);
      }
    }
  function kelp(x, y, z, h) {
    const color = pick(grass);
    let last;
    for (let i = 0; i < 7; i++) {
      const xx = x + 0.27 * sin(i * 1.6 + z),
        yy = y + (h * i) / 6,
        width = i === 6 ? 0 : 0.18 + 0.22 * sin((PI * i) / 6);
      const a = [xx - width, yy, z],
        b = [xx + width, yy, z + 0.13 * cos(i)];
      if (last) strip(last[0], last[1], b, a, color, 0.65 + 0.092 * i);
      last = [a, b];
    }
  }
  function coral(x, y, z, k) {
    const paint = pick(corals);
    // Branching sea fans with sunlit tips.
    for (let j = -2; j <= 2; j++) {
      const dx = j * k * 0.34,
        h = k * (1.12 + rand() * 0.66),
        w = 0.1 * k;
      strip(
        [x - w, y, z],
        [x + w, y, z],
        [x + dx + w, y + h * 0.54, z - 0.16],
        [x + dx - w, y + h * 0.54, z - 0.16],
        paint,
        0.66,
      );
      strip(
        [x + dx - w, y + h * 0.54, z - 0.16],
        [x + dx + w, y + h * 0.54, z - 0.16],
        [x + dx + w * 0.55, y + h, z],
        [x + dx - w * 0.55, y + h, z],
        paint,
      );
      gem(x + dx, y + h, z, 0.11 * k, 0.17 * k, 0.11 * k, paint);
    }
  }
  function school(x, y, z, side) {
    const tint = pick([0xff9e16, 0xffd816, 0xff5d59, 0x00eeef]);
    for (let n = 0; n < 8; n++) {
      const k = 0.46 + rand() * 0.56,
        xx = x + side * n * 0.47,
        yy = y + sin(2.38 * n) * 1.24,
        zz = z + rand() * 3;
      const p = (a, b, d = 0) => [xx + side * k * a, yy + k * b, zz + k * d];
      const nose = p(-0.83, 0),
        top = p(-0.11, 0.49),
        tail = p(0.74, 0),
        fin = p(-0.04, -0.4);
      for (const sign of sides) {
        const cheek = p(-0.14, 0, sign * 0.29);
        tri(nose, top, cheek, tint);
        tri(nose, cheek, fin, tint, 0.8);
        tri(top, cheek, p(0.22, 0.01, sign * 0.23), 0xfff7cc);
        tri(cheek, p(0.22, 0.01, sign * 0.23), fin, 0xffefbd);
        tri(top, tail, p(0.22, 0.01, sign * 0.23), tint, 0.95);
        tri(fin, tail, p(0.22, 0.01, sign * 0.23), tint, 0.65);
      }
      tri(tail, p(1.23, 0.39), p(1.22, -0.39), tint);
      tri(p(-0.19, 0.39), p(0.25, 0.58), p(0.34, 0.19), tint);
      tri(p(-0.59, 0.1, 0.16), p(-0.42, 0.2, 0.19), p(-0.4, 0.02, 0.23), 0x15204a);
    }
  }
  function treasure(x, y, z) {
    const brass = 0xffc84d;
    box(x, y + 0.54, z, 2.65, 1.1, 1.53, 0x933c32);
    box(x, y + 1.14, z, 2.69, 0.16, 1.58, brass);
    box(x, y + 1.69, z - 0.87, 2.62, 1.37, 0.42, 0x8f4636, 0, -0.36);
    for (const s of sides) {
      box(x + s * 0.99, y + 0.57, z, 0.19, 1.14, 1.58, brass);
      box(x + s * 0.99, y + 1.69, z - 0.87, 0.19, 1.41, 0.51, brass, 0, -0.36);
    }
    box(x, y + 0.93, z + 0.83, 0.38, 0.47, 0.17, brass);
    for (let i = 0; i < 12; i++)
      gem(
        x + rand() * 2.1 - 1.05,
        y + 1.15 + rand() * 0.32,
        z + rand() - 0.5,
        0.25,
        0.31,
        0.23,
        i % 5 ? 0xffdb4b : 0x20e9fe,
      );
  }
  for (const side of sides) {
    for (let i = 0; i < 23; i++) {
      const s = i * 4.1 - 7 + rand() * 1.7,
        x = r.path(s) + side * (10.55 + rand() * 2.35),
        z = -s;
      const h = 1.4 + rand() * 2.8;
      rock(x + side * 12, 3, z, 8, 4 + rand() * 10, 7, r.stone);
      rock(x, -0.36, z, 3.45, h, 3.3, pick([0x265881, r.stone, 0x18628c]));
      if (rand() < 0.7) coral(x - side * 2, 0.44, z, 1.15 + rand() * 1.8);
      else {
        for (let j = 0; j < 4; j++) kelp(x - side * (2.3 + rand()), 0, z + j * 0.33, 2 + rand() * 4);
      }
      kelp(x + side * 1.7, 0.2, z + 1, 3 + rand() * 5);
      kelp(x + side * 2.2, 0.1, z + 0.4, 2 + rand() * 4.8);
      if (i % 4 === (side > 0 ? 1 : 3)) school(x - side * 1.25, h + 2 + rand() * 3, z, side);
      if (i % 7 === (side > 0 ? 3 : 6)) treasure(x - side * 1.15, h * 0.54, z + 0.75);
      for (let j = 0; j < 5; j++) {
        const k = 0.05 + rand() * 0.12,
          bx = x - side * 2.3 + rand(),
          by = 2 + rand() * 9;
        strip(
          [bx - k, by, z + 1],
          [bx, by + k, z + 1],
          [bx + k, by, z + 1],
          [bx, by - k, z + 1],
          0xc4ffff,
        );
      }
    }
  }
}

function skylands(r, { rand, pick, strip, tri, box, cone, gem, rock, tree, buildings }) {
  const silks = [0xff435c, 0x0abcaf, 0xff8c21, 0x8b61fa, 0xff4596];
  const dawn = pick([0xfff1e7, 0xfffbef, 0xffedf6]);
  function cloud(x, y, z, k) {
    // A thin blown tail and a cluster of sunlit puffs.
    tri([x - 5 * k, y, z], [x + 6 * k, y - 0.16 * k, z], [x + k, y + 0.51 * k, z], dawn);
    for (let i = -2; i <= 2; i++) {
      const h = k * (0.35 + rand() * 0.57 + 0.32 * (2 - Math.abs(i)));
      rock(x + i * k, y + 0.28 * h, z + rand() * k, 1.84 * k, h, 1.55 * k, dawn);
    }
  }
  function balloon(x, y, z, k) {
    const color = pick(silks);
    const profile = [
      [-1.34, 0.22],
      [-0.46, 0.88],
      [0.22, 1],
      [0.78, 0.83],
      [1.1, 0.4],
      [1.16, 0],
    ];
    for (let i = 0; i < 10; i++) {
      const angle = (i * tau) / 10;
      const pt = (j, a) => [
        x + k * profile[j][1] * cos(a),
        y + k * profile[j][0],
        z + k * profile[j][1] * sin(a),
      ];
      const fabric = i % 2 ? 0xfff3cf : color;
      for (let j = 1; j < profile.length; j++) {
        const a = angle,
          b = a + tau / 10,
          light = 0.58 + 0.14 * j - 0.23 * cos(a);
        if (j === 5) tri(pt(j - 1, a), pt(j - 1, b), pt(j, a), fabric, light);
        else strip(pt(j - 1, a), pt(j - 1, b), pt(j, b), pt(j, a), fabric, light);
      }
    }
    cone(x, y - 1.33 * k, z, 0.23 * k, 0.23 * k, 0.12 * k, 0xffb332, 8);
    for (const side of sides)
      box(x + side * 0.175 * k, y - 1.58 * k, z, 0.025 * k, 0.48 * k, 0.025 * k, 0x7f4832);
    box(x, y - 1.91 * k, z, 0.47 * k, 0.38 * k, 0.42 * k, 0xbd5522);
    box(x, y - 1.77 * k, z, 0.5 * k, 0.09 * k, 0.46 * k, 0xffc344);
  }
  function island(x, y, z, k, kind) {
    const depth = k * (1 + rand() * 0.7);
    cone(x, y - depth / 2 - 0.37, z, 0.15 * k, k, depth, r.stone, 8);
    cone(x, y - 0.23, z, k, k * 0.95, 0.46, r.turf, 8);
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5;
      gem(
        x + cos(a) * k * 0.65,
        y - k * 0.51,
        z + sin(a) * k * 0.65,
        k * 0.33,
        k * (0.51 + rand() * 0.55),
        k * 0.37,
        pick([r.stone, 0x997582, 0x886582]),
      );
    }
    if (kind === 'mill') buildings.mill(x, y, z);
    if (kind === 'cabin') buildings.cabin(x, y, z);
    for (const side of sides) tree(x + side * 0.67 * k, y, z - 1, 2.5 + rand() * 2.7);
    if (kind === 'falls') {
      const edge = z + k + 0.03;
      strip(
        [x - 0.82, y + 0.06, z],
        [x + 0.82, y + 0.06, z],
        [x + 0.82, y + 0.06, edge],
        [x - 0.82, y + 0.06, edge],
        0x38dbe9,
      );
      for (let i = -1; i <= 1; i++) {
        const dx = x + i * 0.55;
        strip(
          [dx - 0.28, y + 0.06, edge],
          [dx + 0.28, y + 0.06, edge],
          [dx + 0.37, -9, edge + 0.88],
          [dx - 0.37, -9, edge + 0.88],
          i ? 0x48dcf2 : 0xceffff,
        );
      }
      cloud(x, -9, edge + 1, 1.6);
    }
  }
  for (const side of sides) {
    for (let i = 0; i < 6; i++) {
      const s = 15.5 * i + (side < 0 ? -3 : 5),
        x = r.path(s) + side * (12.6 + rand() * 1.6);
      const kind = ['mill', 'falls', 'cabin'][(i + (side < 0 ? 1 : 0)) % 3];
      island(x, rand() * 5 - 1.55, -s, 3.75 + rand(), kind);
      cloud(side * (17 + rand() * 14), 19 + rand() * 6, -s - 7, 2 + rand() * 1.3);
      cloud(side * (3 + rand() * 10), -10 - rand() * 4, -s, 3 + rand() * 2);
      if (i % 2) island(side * (24 + rand() * 6), 10 + rand() * 5, -s - 5, 3 + rand() * 1.7, 'grove');
    }
  }
  for (let i = 0; i < 9; i++) {
    const s = 9.4 * i + 9 + rand() * 2;
    balloon(r.path(s) + sides[i % 2] * (8.7 + rand() * 2.7), 9 + rand() * 5, -s, 1.48 + rand() * 0.9);
  }
}
