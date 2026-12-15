// Follow the same route as the camera. Distance along the board is -z.
export function board(r, { rand, strip, box, cone }) {
  const gold = 0xffc644,
    copper = 0xea7732,
    cyan = r.weather === 2 ? 0x84ff98 : 0x56fff2,
    graphite = 0x1a2140;
  strip(
    [-54, 0, 16],
    [54, 0, 16],
    [54, 0, -112],
    [-54, 0, -112],
    r.weather === 2 ? 0x133751 : 0x07594f,
  );
  // Each bus splits into short doglegs ending in gold-plated through holes.
  for (const side of [-1, 1]) {
    const at = (s, x, y = 0.018) => [r.path(s) + side * x, y, -s];
    function trace(s, a, end, b, width, color, y = 0.018) {
      strip(at(s, a, y), at(s, a + width, y), at(end, b + width, y), at(end, b, y), color, 1.2);
    }
    for (let s = -16; s < 108; s += 2) {
      trace(s, 1.84, s + 2, 1.84, 0.5, 0x113344, 0.01);
      trace(s, 1.96, s + 2, 1.96, 0.12, cyan);
      if (s % 6 === 0) trace(s, 0.47, s + 1, 0.47, 0.15, r.accent);
    }
    for (let s = -12; s < 96; s += 9) {
      trace(s - 0.45, 5, s + 2.1, 5, 0.21, gold);
      for (let i = 0; i < 3; i++) {
        const start = s + i * 0.79,
          turn = start + 2.4 + i * 0.4,
          x = 4.36 - 0.61 * i,
          color = i === 1 ? cyan : copper;
        trace(start, x, turn, x, 0.15, color);
        trace(turn, x, turn + 2.1, x + 2.1, 0.15, color);
        const end = turn + 2.1;
        strip(at(end, x + 2.1), at(end, 9.3), at(end + 0.15, 9.3), at(end + 0.15, x + 2.1), color);
        const [px, , pz] = at(start, x + 0.075);
        cone(px, 0.03, pz, 0.24, 0.24, 0.06, gold, 6);
        cone(px, 0.07, pz, 0.12, 0.12, 0.028, graphite, 6);
      }
    }

    // Black IC packages on gull-wing leads. The notch faces the incoming rider.
    function chip(x, z) {
      box(x, 1.25, z, 4.1, 1.38, 5, graphite);
      box(x, 1.96, z, 3.6, 0.12, 4.45, 0x384663);
      cone(x - side * 1.28, 2.04, z + 1.63, 0.24, 0.24, 0.05, gold, 8);
      box(x, 1.74, z + 2.5, 0.79, 0.43, 0.04, 0x0a102a);
      for (let pin = -2; pin <= 2; pin++) {
        const pz = z + pin * 0.87;
        box(x - side * 2.7, 0.12, pz, 1.24, 0.24, 0.42, copper);
        box(x - side * 2.27, 0.63, pz, 0.31, 1.25, 0.38, gold, 0, 0, -side * 0.52);
        box(x - side * 3.15, 0.255, pz, 0.52, 0.07, 0.4, gold);
      }
    }
    function capacitor(x, z, h) {
      cone(x, 0.023, z, 2.74, 2.74, 0.048, 0x06323d, 10);
      cone(x, h / 2, z, 2.32, 2.32, h, 0x134275, 10);
      cone(x, h - 0.63, z, 2.39, 2.39, 0.47, cyan, 10);
      cone(x, h, z, 2.32, 2.1, 0.38, 0xdbe7ec, 10);
      box(x, h * 0.45, z + 2.34, 0.93, h * 0.88, 0.08, 0x7199ba);
      box(x, h * 0.68, z + 2.4, 0.62, 0.19, 0.07, graphite);
    }
    function diode(x, z) {
      const color = rand() < 0.5 ? 0xff3b43 : cyan;
      cone(x, 0.021, z, 1.42, 1.42, 0.042, 0x073448, 8);
      for (const d of [-0.48, 0.48]) box(x + d, 1.19, z, 0.22, 2.42, 0.22, gold);
      cone(x, 2.39, z, 1.35, 1.35, 0.38, color, 8);
      cone(x, 3.4, z, 1.08, 1.08, 1.8, color, 8);
      cone(x, 4.6, z, 1.08, 0.56, 0.75, color, 8);
      box(x - 0.38, 3.72, z + 0.99, 0.21, 0.85, 0.08, 0xfff6d0);
    }
    for (let s = -9; s < 97; s += 18) {
      const start = s + (side === r.sign ? 0 : 7);
      chip(r.path(start) + side * 9.58, -start);
      diode(r.path(start + 6) + side * 7.52, -start - 6);
      capacitor(r.path(start + 12) + side * 10, -start - 12, 6 + 9 * rand());
      // Upright memory boards make a jagged skyline behind the components.
      const h = 11 + rand() * 14,
        x = side * (20 + 7 * rand());
      box(x, h / 2, -s, 12, h, 1.4, 0x057560);
      box(x, h - 0.75, -s + 0.74, 11.8, 0.13, 0.11, gold);
      for (let j = -2; j <= 2; j++) {
        box(x + 2.22 * j, h - 3.84, -s + 1, 1.81, 4.1, 0.71, graphite);
        box(x + 2.22 * j, h - 7.96, -s + 0.77, 0.27, 4.1, 0.13, copper);
      }
    }
  }
}

export function blocks(r, { rand, strip }) {
  const tiles = [0xf83488, 0xff8a29, 0x246fff, 0x15ded9, 0xaa4fff, 0xf4cd22];
  const pitch = 2.62;
  // A dark, luminous grid under the whole playfield.
  strip([-48, 0, 16], [48, 0, 16], [48, 0, -110], [-48, 0, -110], 0x170d42);
  for (let i = -6; i < 42; i++) {
    const z = -pitch * i;
    const line = i % 4 === 0 ? r.accent : 0x7240dd;
    strip([-44, 0.01, z], [44, 0.01, z], [44, 0.01, z + 0.05], [-44, 0.01, z + 0.05], line);
  }
  for (let i = -14; i <= 14; i++) {
    const x = pitch * i;
    strip([x, 0.02, 16], [x, 0.02, -110], [x + 0.05, 0.02, -110], [x + 0.05, 0.02, 16], 0x397aff);
  }

  // Raised diamond-cut edges on the two faces seen from inside the canyon.
  function cube(x, y, z, size, side, color, floating) {
    const p = (a, b, c) => [x + side * a * size, y + b * size, z + c * size];
    const face = (map, light) => {
      const corners = (d) => [map(-d, d), map(d, d), map(d, -d), map(-d, -d)];
      const outer = corners(0.5),
        inner = corners(0.36);
      strip(...inner, color, light);
      const shades = [2.1, 0.65, 0.34, 1.45];
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4;
        strip(outer[j], outer[k], inner[k], inner[j], color, light * shades[j]);
      }
    };
    face((a, b) => p(a, b, 0.5), 1);
    face((a, b) => p(-0.5, b, a), 0.68);
    const cap = (b, brightness) =>
      strip(p(-0.5, b, 0.5), p(0.5, b, 0.5), p(0.5, b, -0.5), p(-0.5, b, -0.5), color, brightness);
    cap(0.5, 1.52);
    if (floating) cap(-0.5, 0.45);
  }

  // Loose pieces hang above stepped rows of matching blocks.
  const patterns = [
    ['101', '111'],
    ['011', '110', '100'],
    ['010', '111', '010'],
    ['10', '11', '11'],
  ];
  for (const side of [-1, 1]) {
    for (let i = -4; i < 38; i++) {
      const s = i * pitch,
        x = side * Math.max(3, Math.ceil((6.4 + side * r.path(s)) / pitch)) * pitch,
        height = 1 + Math.floor(4 * rand());
      const tint = 36 + Math.floor(i / 2) + side + (r.weather || 0);
      for (let j = 0; j < height; j++) {
        const color = tiles[(tint + Math.floor(j / 2) * 2) % tiles.length];
        cube(x, (j + 0.5) * pitch, -s, pitch * 0.955, side, color, false);
      }
      if ((i - side) % 4 === 0) {
        const y = height * pitch + 3.5 + rand() * 3;
        const color = tiles[(tint + 1) % tiles.length];
        const shape = patterns[Math.floor(rand() * patterns.length)];
        for (const [b, row] of shape.entries()) {
          for (let a = 0; a < row.length; a++) {
            if (row[a] === '0') continue;
            const cx = x + side * a * 1.86;
            const cy = y + (shape.length - b - 1) * 1.86;
            cube(cx, cy, -s, 1.78, side, color, true);
            if (shape[b - 1]?.[a] === '1') continue;
            // A falling streak behind each exposed top edge.
            const streak = cy + 2.3 + rand() * 3;
            strip(
              [cx, cy + 1, -s],
              [cx + 0.09, cy + 1, -s],
              [cx + 0.04, streak, -s],
              [cx, streak, -s],
              color,
              1.65,
            );
          }
        }
      }
    }
  }
}
