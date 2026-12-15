// All six miniatures face down -Z. Each uses one colored airframe and
// one moving part, with no dependency on frame rate or direction of travel.
const { PI, cos, sin } = Math;
const tau = 2 * PI,
  sides = [-1, 1];
const ink = 0x161936,
  navy = 0x222d56,
  slate = 0x415682,
  steel = 0x90aacd,
  chrome = 0xdceeff;
const cream = 0xfff2c9,
  yellow = 0xffdf48,
  gold = 0xffa71f,
  orange = 0xff611b,
  scarlet = 0xf32a37,
  wine = 0x9f1745;
const teal = 0x00b9bd,
  glass = 0x1867a5,
  sky = 0x73eaff,
  ice = 0xd2ffff,
  blue = 0x2a5fee,
  purple = 0x7332cf;
const ring = (n, fn) => Array.from({ length: n }, (_, i) => fn((i * tau) / n, i));
const oval = (z, x, y, w, h = w, n = 12) => ring(n, (a) => [x + w * sin(a), y + h * cos(a), z]);
const hoop = (y, r, n = 12) => ring(n, (a) => [r * sin(a), y, r * cos(a)]);

export function makeTraveler(T, vehicle) {
  const model = new T.Group(),
    body = new T.Group(),
    colors = new Map();
  model.add(body);
  const points = [],
    rgb = [];
  function tri(c, a, b, d) {
    if (!colors.has(c)) colors.set(c, new T.Color(c).toArray());
    const tint = colors.get(c);
    points.push(...a, ...b, ...d);
    rgb.push(...tint, ...tint, ...tint);
  }
  function quad(c, a, b, d, e) {
    tri(c, a, b, d);
    tri(c, a, d, e);
  }
  function finish(luminous = false) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    const props = { vertexColors: true, side: T.DoubleSide };
    if (!luminous) g.computeVertexNormals();
    const mesh = new T.Mesh(
      g,
      luminous
        ? new T.MeshBasicMaterial(props)
        : new T.MeshLambertMaterial({ ...props, flatShading: true }),
    );
    body.add(mesh);
    points.length = rgb.length = 0;
    return mesh;
  }
  function bridge(a, b, c) {
    a.forEach((p, i) => {
      const j = (i + 1) % a.length;
      quad(Array.isArray(c) ? c[i] : c, p, b[i], b[j], a[j]);
    });
  }
  function loft(rows, bands, end) {
    for (let i = 1; i < rows.length; i++) bridge(rows[i - 1], rows[i], bands[i - 1]);
    for (const row of [rows[0], rows.at(-1)]) {
      for (let j = 2; j < row.length; j++) tri(end, row[0], row[j - 1], row[j]);
    }
  }
  function box(c, x, y, z, w, h, d) {
    const face = (pos) =>
      [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ].map(([a, b]) => [x + (a * w) / 2, y + (b * h) / 2, pos]);
    loft([face(z - d / 2), face(z + d / 2)], [c], c);
  }
  function rod(c, p, q, r, n = 6) {
    const axis = new T.Vector3(...q).sub(new T.Vector3(...p)).normalize();
    const side = new T.Vector3(0, 1, 0);
    if (Math.abs(axis.y) > 0.9) side.set(1, 0, 0);
    side.cross(axis).normalize();
    const up = new T.Vector3().crossVectors(axis, side);
    const ends = [p, q].map((v) =>
      ring(n, (a) =>
        new T.Vector3(...v)
          .addScaledVector(side, r * cos(a))
          .addScaledVector(up, r * sin(a))
          .toArray(),
      ),
    );
    loft(ends, [c], c);
  }
  function spark(x, y, z, r) {
    const path = ring(8, (a, i) => [
      x + r * sin(a) * (i % 2 ? 0.36 : 1),
      y + r * cos(a) * (i % 2 ? 0.36 : 1),
      z,
    ]);
    path.forEach((p, i) => tri(i % 2 ? cream : yellow, [x, y, z + 0.065], p, path[(i + 1) % 8]));
  }

  function sub() {
    const panels = [
      yellow,
      yellow,
      gold,
      gold,
      orange,
      orange,
      orange,
      orange,
      gold,
      gold,
      yellow,
      yellow,
    ];
    const hull = [
      [-1.6, 0.35],
      [-1.4, 0.75],
      [-0.9, 0.99],
      [-0.55, 1.02],
      [0.4, 1.02],
      [0.55, 0.98],
      [0.92, 0.84],
      [1.29, 0.43],
    ];
    loft(
      hull.map(([z, r]) => oval(z, 0, -0.26, r, r * 0.85)),
      [glass, teal, cream, panels, cream, panels, gold],
      navy,
    );
    for (const s of sides) {
      const foil = (x, y, z, d) =>
        [
          [y, z - d],
          [y + 0.12, z - d * 0.63],
          [y + 0.09, z + d],
          [y - 0.045, z + d],
          [y - 0.06, z - d * 0.6],
        ].map(([a, b]) => [s * x, a, b]);
      loft(
        [
          foil(0.57, -0.3, 0.47, 0.8),
          foil(1.22, -0.22, 0.72, 0.54),
          foil(1.37, -0.2, 0.79, 0.505),
          foil(1.6, -0.12, 0.96, 0.4),
          foil(1.68, -0.1, 1, 0.31),
        ],
        [scarlet, cream, scarlet, wine],
        gold,
      );
      rod(ink, [s * 0.58, -0.75, -0.85], [s * 0.58, -1.11, -0.85], 0.065);
      rod(ink, [s * 0.58, -0.73, 0.58], [s * 0.58, -1.11, 0.58], 0.065);
      rod(teal, [s * 0.58, -1.11, -1.15], [s * 0.58, -1.11, 1.02], 0.11, 8);
      rod(cream, [s * 0.58, -1.11, 1], [s * 0.58, -1.11, 1.13], 0.11, 8);
    }
    // Observation dome, a striped periscope and a radio whip.
    loft(
      [
        [0.42, 0.64],
        [0.6, 0.61],
        [0.68, 0.59],
        [1, 0.54],
        [1.1, 0.53],
        [1.19, 0.37],
      ].map(([y, r]) => hoop(y, r)),
      [
        gold,
        navy,
        [sky, glass, navy, glass, sky, glass, glass, glass, navy, glass, sky, glass],
        navy,
        yellow,
      ],
      gold,
    );
    for (const s of sides) rod(cream, [0.38 * s, 0.67, 0.44], [0.34 * s, 1, 0.39], 0.036);
    rod(gold, [0, 1.12, 0], [0, 1.64, 0], 0.109, 8);
    rod(scarlet, [0, 1.32, 0], [0, 1.46, 0], 0.115, 8);
    rod(yellow, [0.1, 1.65, 0], [-0.37, 1.65, -0.1], 0.14, 8);
    rod(navy, [-0.37, 1.65, -0.1], [-0.48, 1.65, -0.12], 0.175, 8);
    rod(slate, [0.65, 0.24, 0.08], [0.81, 1.24, 0.08], 0.025);
    rod(scarlet, [0.81, 1.22, 0.08], [0.82, 1.33, 0.08], 0.085);
    // Raised lip on the duct surrounds a dark recess and rotating paddles.
    loft(
      [
        [1.06, 0.55],
        [1.23, 0.68],
        [1.49, 0.68],
        [1.55, 0.64],
        [1.55, 0.545],
        [1.37, 0.545],
      ].map(([z, r]) => oval(z, 0, -0.26, r, r, 16)),
      [navy, teal, sky, cream, navy],
      ink,
    );
    finish();
    for (let i = 0; i < 3; i++) {
      const a = (i * tau) / 3;
      const blade = (r, w, x) =>
        [
          [-w, -0.02],
          [w, -0.045],
          [w, 0.02],
          [-w, 0.045],
        ].map(([u, z]) => [(x + u) * cos(a) - r * sin(a), (x + u) * sin(a) + r * cos(a), z]);
      loft(
        [
          blade(0.04, 0.045, 0),
          blade(0.3, 0.118, 0.01),
          blade(0.4, 0.1, 0.066),
          blade(0.467, 0.065, 0.091),
        ],
        [gold, yellow, cream],
        gold,
      );
    }
    loft(
      [oval(-0.04, 0, 0, 0.145), oval(0.07, 0, 0, 0.14), oval(0.14, 0, 0, 0.075)],
      [orange, scarlet],
      cream,
    );
    const prop = finish();
    prop.position.set(0, -0.26, 1.475);
    return (t) => {
      prop.rotation.z = t * tau * 4;
    };
  }

  function balloon() {
    // Sewn panels bow outward at their centers. A cream zigzag follows
    // the lower seam all the way around the canopy.
    const panels = [
      scarlet,
      orange,
      yellow,
      teal,
      blue,
      purple,
      scarlet,
      orange,
      yellow,
      teal,
      blue,
      purple,
    ];
    const gores = panels.flatMap((c) => [c, c]);
    const row = (y, r, dip = 0) =>
      ring(24, (a, i) => {
        const k = i % 2 ? 1 : 0.963;
        return [r * k * sin(a), y - (i % 2 ? dip : 0), r * k * cos(a)];
      });
    loft(
      [
        row(-0.67, 0.34),
        row(-0.59, 0.42),
        row(-0.47, 0.6),
        row(-0.18, 1.02),
        row(0.3, 1.52, 0.21),
        row(0.42, 1.56, 0.21),
        row(0.8, 1.61),
        row(1.13, 1.35),
        row(1.34, 1.07),
        row(1.4, 0.98),
        row(1.56, 0.55),
        row(1.59, 0.25),
      ],
      [navy, gold, gores, gores, cream, gores, gores, gores, cream, gores, cream],
      scarlet,
    );
    // Wicker and leather corner bindings.
    const basket = (y, w) => [
      [-w, y, w * 0.75],
      [w, y, w * 0.75],
      [w, y, -w * 0.75],
      [-w, y, -w * 0.75],
    ];
    loft(
      [basket(-1.62, 0.37), basket(-1.55, 0.39), basket(-1.24, 0.47), basket(-1.17, 0.49)],
      [0x81411f, 0xd57c30, 0xffc16d],
      0x452841,
    );
    for (let i = 0; i < 3; i++) {
      const y = -1.49 + i * 0.086,
        w = 0.41 + i * 0.022;
      rod(0xf4a54c, [-w, y, w * 0.75], [w, y, w * 0.75], 0.022);
    }
    for (const s of sides)
      for (const d of sides) {
        rod(ink, [s * 0.44, -1.21, d * 0.3], [s * 0.31, -0.61, d * 0.18], 0.026);
        rod(0x753c2c, [s * 0.35, -1.61, d * 0.28], [s * 0.475, -1.2, d * 0.35], 0.036);
      }
    for (const s of sides) {
      rod(0xbf6332, [s * 0.4, -1.22, 0.29], [s * 0.47, -1.45, 0.35], 0.095);
      rod(cream, [s * 0.435, -1.33, 0.32], [s * 0.448, -1.38, 0.34], 0.102);
    }
    rod(navy, [0, -1.21, 0], [0, -1.05, 0], 0.155, 8);
    finish();
    loft([hoop(0, 0.09, 8), hoop(0.13, 0.142, 8), hoop(0.44, 0.027, 8)], [orange, yellow], cream);
    const flame = finish(true);
    flame.position.y = -1.05;
    return (t) => {
      flame.scale.y = 0.9 + 0.23 * sin(t * 47) + 0.11 * sin(t * 65);
    };
  }

  function car() {
    // Flared fenders, broad rear diffuser, midnight blue glass.
    const panel = (z, w, y, h) =>
      [
        [-w * 0.82, y],
        [w * 0.82, y],
        [w, y - h * 0.28],
        [w * 0.98, y - h * 0.82],
        [w * 0.9, y - h],
        [-w * 0.9, y - h],
        [-w * 0.98, y - h * 0.82],
        [-w, y - h * 0.28],
      ].map(([x, v]) => [x, v, z]);
    const trim = [blue, blue, blue, purple, navy, purple, blue, blue];
    loft(
      [
        panel(-1.78, 1.13, 0.01, 0.49),
        panel(-1.32, 1.29, 0.21, 0.74),
        panel(-0.76, 1.3, 0.24, 0.75),
        panel(0.59, 1.28, 0.24, 0.75),
        panel(1.22, 1.4, 0.24, 0.76),
        panel(1.55, 1.38, 0.24, 0.73),
        panel(1.65, 1.31, 0.17, 0.66),
      ],
      [trim, trim, trim, trim, trim, blue],
      blue,
    );
    const pane = (z, y, w) => [
      [-w, y, z],
      [w, y, z],
      [1.11, 0.215, z],
      [-1.11, 0.215, z],
    ];
    loft(
      [
        pane(-1.16, 0.24, 1.05),
        pane(-0.52, 0.75, 0.79),
        pane(-0.41, 0.79, 0.77),
        pane(0.28, 0.79, 0.77),
        pane(0.44, 0.725, 0.8),
        pane(1.09, 0.248, 1),
      ],
      [glass, sky, [blue, navy, ink, navy], blue, [glass, navy, ink, navy]],
      navy,
    );
    box(blue, 0, 0.816, -0.13, 0.58, 0.115, 0.49);
    box(ink, 0, 0.826, 0.122, 0.45, 0.067, 0.024);
    quad(sky, [-0.47, 0.68, 0.51], [0.15, 0.68, 0.51], [-0.24, 0.45, 0.83], [-0.75, 0.45, 0.83]);
    for (const s of sides) {
      rod(blue, [s * 0.78, 0.77, 0.28], [s * 1.04, 0.237, 1.08], 0.063);
      rod(navy, [s * 1.04, 0.35, -0.85], [s * 1.4, 0.39, -0.74], 0.05);
      box(teal, s * 1.425, 0.42, -0.73, 0.32, 0.155, 0.215);
      box(chrome, s * 1.425, 0.42, -0.61, 0.25, 0.092, 0.03);
      rod(ink, [s * 1.06, -0.48, -1.1], [s * 1.36, -0.48, -1.1], 0.48, 12);
      rod(steel, [s * 1.36, -0.48, -1.1], [s * 1.38, -0.48, -1.1], 0.31, 10);
      rod(navy, [s * 1.38, -0.48, -1.1], [s * 1.4, -0.48, -1.1], 0.205, 10);
      box(ink, s * 0.73, 0.4, 1.42, 0.105, 0.45, 0.23);
      box(teal, s * 1.36, 0.63, 1.465, 0.075, 0.268, 0.52);
    }
    box(ink, 0, 0.625, 1.45, 2.71, 0.11, 0.39);
    box(sky, 0, 0.63, 1.655, 2.68, 0.067, 0.04);
    box(ink, 0, -0.092, 1.66, 2.44, 0.362, 0.076);
    box(navy, 0, -0.443, 1.639, 2.39, 0.165, 0.17);
    box(yellow, 0, -0.135, 1.711, 0.48, 0.19, 0.032);
    for (const x of [-0.102, 0.022]) {
      quad(
        ink,
        [x - 0.05, -0.07, 1.732],
        [x + 0.04, -0.07, 1.732],
        [x + 0.111, -0.135, 1.732],
        [x + 0.025, -0.135, 1.732],
      );
      quad(
        ink,
        [x - 0.05, -0.2, 1.732],
        [x + 0.04, -0.2, 1.732],
        [x + 0.111, -0.135, 1.732],
        [x + 0.025, -0.135, 1.732],
      );
    }
    for (const s of sides) {
      box(sky, s * 0.283, 0.244, 1.31, 0.122, 0.019, 0.43);
      box(teal, s * 0.283, 0.102, 1.658, 0.121, 0.14, 0.019);
      for (const x of [0.586, 0.964]) {
        rod(chrome, [s * x, -0.082, 1.699], [s * x, -0.082, 1.733], 0.169, 10);
        rod(0xff1539, [s * x, -0.082, 1.734], [s * x, -0.082, 1.756], 0.14, 10);
        rod(0xffaca0, [s * x, -0.082, 1.757], [s * x, -0.082, 1.768], 0.074, 10);
      }
      rod(steel, [s * 0.78, -0.439, 1.69], [s * 0.78, -0.439, 1.807], 0.113, 8);
      rod(ink, [s * 0.78, -0.439, 1.799], [s * 0.78, -0.439, 1.815], 0.078, 8);
      box(navy, s * 0.4, -0.536, 1.58, 0.066, 0.2, 0.28);
    }
    finish();
    // The two rear tires, chevron tread and hubs share one turning axle.
    for (const s of sides) {
      rod(ink, [s * 0.889, 0, 0], [s * 1.416, 0, 0], 0.48, 14);
      rod(steel, [s * 1.416, 0, 0], [s * 1.43, 0, 0], 0.31, 10);
      rod(navy, [s * 1.431, 0, 0], [s * 1.445, 0, 0], 0.205, 10);
      for (let i = 0; i < 14; i++) {
        const p = (x, j) => [
          s * x,
          0.485 * sin(((i + j) * tau) / 14),
          0.485 * cos(((i + j) * tau) / 14),
        ];
        quad(0x283152, p(0.925, 0), p(1.4, 0.39), p(1.4, 0.62), p(0.925, 0.23));
      }
    }
    const tires = finish();
    tires.position.set(0, -0.48, 1.094);
    return (t) => {
      tires.rotation.x = -tau * t * 6;
    };
  }

  function rocket() {
    // Swept, split-tip stabilizers around three ringed ion engines.
    loft(
      [
        [-1.86, 0.045],
        [-1.26, 0.37],
        [-0.7, 0.51],
        [0.26, 0.655],
        [0.94, 0.58],
        [1.08, 0.51],
      ].map(([z, r]) => oval(z, 0, 0, r, r * 0.88)),
      [scarlet, cream, chrome, cream, slate],
      navy,
    );
    loft(
      [
        oval(-1.17, 0, 0.19, 0.13, 0.12),
        oval(-0.47, 0, 0.43, 0.39, 0.405),
        oval(-0.14, 0, 0.43, 0.39, 0.41),
        oval(0.22, 0, 0.4, 0.29, 0.28),
        oval(0.46, 0, 0.34, 0.23, 0.245),
      ],
      [glass, sky, glass, navy],
      navy,
    );
    const engines = [[0, 0, 0.57, 1.09]];
    for (const s of sides) {
      const wing = (x, y, z, w) =>
        [
          [y, z - w],
          [y + 0.065, z - w * 0.5],
          [y + 0.026, z + w],
          [y - 0.09, z + w],
          [y - 0.079, z - w * 0.7],
        ].map(([h, d]) => [x * s, h, d]);
      loft(
        [
          wing(0.39, -0.08, -0.16, 0.99),
          wing(1.13, -0.03, 0.39, 0.68),
          wing(1.33, 0.026, 0.592, 0.575),
          wing(1.64, 0.16, 0.873, 0.435),
          wing(1.71, 0.19, 0.94, 0.35),
        ],
        [blue, cream, scarlet, wine],
        gold,
      );
      const fin = (y, x, z, w) =>
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([a, b]) => [s * (x + a * 0.052), y, z + b * w]);
      loft(
        [
          fin(0.006, 1.005, 0.396, 0.61),
          fin(0.7, 1.236, 0.84, 0.36),
          fin(0.85, 1.29, 0.936, 0.305),
          fin(1.096, 1.366, 1.079, 0.185),
        ],
        [scarlet, cream, scarlet],
        yellow,
      );
      rod(ice, [s * 1.685, 0.179, 1.16], [s * 1.685, 0.179, 1.32], 0.065);
      const x = s * 0.945;
      loft(
        [
          oval(-0.689, x, -0.048, 0.08),
          oval(-0.257, x, -0.048, 0.262),
          oval(0.93, x, -0.048, 0.31),
          oval(1.12, x, -0.048, 0.27),
        ],
        [scarlet, cream, orange],
        navy,
      );
      engines.push([x, -0.048, 0.305, 1.142]);
    }
    for (const [x, y, r, z] of engines) {
      loft(
        [
          [-0.138, 0.89],
          [0, 1],
          [0.117, 1],
          [0.138, 0.84],
          [0.118, 0.713],
        ].map(([d, k]) => oval(z + d, x, y, r * k)),
        [navy, slate, chrome, navy],
        ink,
      );
    }
    finish();
    for (const [x, y, r, z] of engines) {
      const throat = (d, k) => oval(z - 1 + d, x, y, r * k);
      loft(
        [
          throat(0.115, 0.72),
          throat(0.179, 0.69),
          throat(0.26, 0.515),
          throat(0.32, 0.464),
          throat(r + 0.25, 0.04),
        ],
        [blue, teal, sky, ice],
        ice,
      );
    }
    const jets = finish(true);
    jets.position.z = 1;
    return (t) => {
      jets.scale.z = 0.89 + 0.081 * sin(t * 76) + 0.032 * sin(t * 54);
    };
  }

  function boat() {
    const hull = (z, w, y) =>
      [
        [-1, 0],
        [1, 0],
        [1, -0.1],
        [0.97, -0.19],
        [0.91, -0.455],
        [0.765, -0.66],
        [0, -0.875],
        [-0.765, -0.66],
        [-0.91, -0.455],
        [-0.97, -0.19],
        [-1, -0.1],
      ].map(([u, v]) => [u * w, y + v, z]);
    const enamel = [cream, chrome, navy, scarlet, wine, navy, navy, wine, scarlet, navy, chrome];
    loft(
      [
        hull(-1.83, 0.071, 0.53),
        hull(-1.355, 0.846, 0.411),
        hull(-0.45, 1.337, 0.28),
        hull(0.52, 1.39, 0.246),
        hull(1.231, 1.245, 0.21),
      ],
      [enamel, enamel, enamel, enamel],
      scarlet,
    );
    box(0x8b4635, 0, 0.254, 0.254, 2.148, 0.083, 1.786);
    for (let i = -4; i <= 4; i++) box(0xe39857, i * 0.23, 0.296, 0.261, 0.205, 0.018, 1.739);
    const pane = (z, w, y) => [
      [-w, 0.275, z],
      [w, 0.275, z],
      [w * 0.828, y, z + 0.176],
      [-w * 0.828, y, z + 0.176],
    ];
    loft(
      [pane(-0.905, 1.062, 0.7), pane(-0.512, 1.169, 0.931), pane(-0.452, 1.147, 0.93)],
      [glass, cream],
      glass,
    );
    quad(
      sky,
      [-0.419, 0.906, -0.279],
      [0.22, 0.906, -0.279],
      [-0.346, 0.397, -0.406],
      [-0.971, 0.397, -0.406],
    );
    for (const s of sides) {
      rod(chrome, [s * 0.952, 0.922, -0.267], [s * 1.18, 0.28, 0.46], 0.044);
      tri(teal, [s * 0.952, 0.922, -0.277], [s * 1.149, 0.281, -0.456], [s * 1.18, 0.281, 0.464]);
      box(cream, s * 0.535, 0.497, 0.375, 0.576, 0.419, 0.183);
      box(scarlet, s * 0.535, 0.676, 0.375, 0.583, 0.141, 0.211);
      box(cream, s * 0.535, 0.805, 0.374, 0.358, 0.195, 0.163);
      rod(chrome, [s * 1.09, 0.251, 0.676], [s * 1.09, 0.492, 0.676], 0.03);
      rod(chrome, [s * 1.09, 0.492, 0.676], [s * 1.09, 0.492, 1.09], 0.03);
      rod(chrome, [s * 1.09, 0.492, 1.09], [s * 1.09, 0.227, 1.09], 0.03);
      box(chrome, s * 0.834, -0.346, 1.287, 0.661, 0.094, 0.317);
      box(navy, s * 0.832, -0.297, 1.308, 0.474, 0.015, 0.123);
    }
    // A striped life ring on the transom.
    const ringAt = (r) => oval(1.259, -0.761, -0.003, r, r, 16);
    bridge(
      ringAt(0.255),
      ringAt(0.136),
      Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? cream : orange)),
    );
    for (const x of [0.66, 0.97]) {
      rod(chrome, [x, -0.366, 1.282], [x, 0.201, 1.282], 0.028);
      rod(chrome, [x, 0.201, 1.282], [x, 0.274, 1.11], 0.028);
    }
    for (const y of [-0.158, 0.064]) rod(chrome, [0.66, y, 1.282], [0.97, y, 1.282], 0.023);
    // Outboard motor case and skeg.
    box(navy, 0, -0.34, 1.43, 0.286, 1.077, 0.441);
    box(steel, 0, -0.735, 1.471, 0.611, 0.06, 0.45);
    const caseRow = (y, r) => ring(8, (a) => [sin(a) * r, y, 1.465 + cos(a) * r]);
    loft(
      [caseRow(-0.12, 0.24), caseRow(0.145, 0.358), caseRow(0.35, 0.358), caseRow(0.431, 0.263)],
      [ink, navy, slate],
      navy,
    );
    box(orange, 0, 0.223, 1.817, 0.32, 0.07, 0.033);
    rod(ink, [0.862, 0.18, 1.063], [0.862, 1.416, 1.063], 0.027);
    rod(gold, [0.862, 1.392, 1.063], [0.862, 1.478, 1.063], 0.056);
    finish();
    tri(yellow, [0, 0, 0], [0.32, -0.114, 0.11], [0, -0.382, 0]);
    tri(scarlet, [0.32, -0.114, 0.11], [0.911, -0.281, 0.172], [0, -0.382, 0]);
    const flag = finish(true);
    flag.position.set(0.862, 1.384, 1.063);
    return (t) => {
      flag.rotation.y = -0.211 + 0.3 * sin(t * tau * 4);
      flag.rotation.z = 0.104 * sin(t * tau * 6);
    };
  }

  function kite() {
    const center = [0, 0.658, 0.29],
      peak = [0, 1.583, -0.362],
      point = [0, -0.681, 0.177];
    const bands = [scarlet, orange, yellow, teal, blue, purple];
    for (const s of sides) {
      const wing = [s * 1.565, 0.727, -0.301];
      const interpolate = (a, b, t) => a.map((p, j) => p + (b[j] - p) * t);
      // Bow the spreader spar and pull each band taut to the keel.
      const seam = (t) => interpolate(wing, point, t);
      const cut = (t) =>
        t < 0.4 ? interpolate(peak, center, t / 0.4) : interpolate(center, point, (t - 0.4) / 0.6);
      const outer = (t) => (t < 0.4 ? interpolate(peak, wing, t / 0.4) : seam((t - 0.4) / 0.6));
      for (let i = 0; i < 6; i++) {
        const v = [0, 0.18, 0.335, 0.4, 0.58, 0.8, 1];
        const a = v[i],
          b = v[i + 1];
        if (i === 0) tri(bands[i], peak, outer(b), cut(b));
        else if (i === 5) tri(bands[i], cut(a), outer(a), point);
        else quad(bands[i], cut(a), outer(a), outer(b), cut(b));
      }
      rod(cream, peak, wing, 0.028);
      rod(cream, wing, point, 0.03);
      rod(cream, center, wing, 0.028);
      rod(ink, [s * 1.45, 0.717, -0.251], wing, 0.049);
    }
    rod(cream, peak, center, 0.024);
    rod(cream, center, point, 0.024);
    const emblem = oval(0.327, 0, 0.656, 0.281, 0.32, 8);
    emblem.forEach((p, i) => tri(navy, p, emblem[(i + 1) % 8], [0, 0.656, 0.336]));
    spark(0, 0.656, 0.341, 0.235);
    finish();
    // A single deforming ribbon. Every bow is weighted by distance from
    // the knot so the head stays fixed when the player reverses a scroll.
    const edge = (i, s) => [s * 0.047, -i * 0.075, i * 0.084];
    for (let i = 0; i < 12; i++)
      quad(i % 2 ? yellow : cream, edge(i, -1), edge(i, 1), edge(i + 1, 1), edge(i + 1, -1));
    for (const [i, c] of [
      [2, scarlet],
      [6, sky],
      [10, orange],
    ]) {
      const y = -i * 0.075,
        z = i * 0.084 + 0.022;
      for (const s of sides)
        tri(c, [0, y, z], [s * 0.205, y + 0.113, z - 0.018], [s * 0.205, y - 0.102, z + 0.021]);
    }
    const ribbon = finish(true);
    ribbon.position.set(...point);
    ribbon.frustumCulled = false;
    const attr = ribbon.geometry.attributes.position,
      rest = attr.array.slice();
    return (t) => {
      for (let i = 0; i < attr.count; i++) {
        const k = -rest[3 * i + 1] / 0.9;
        attr.setX(i, rest[i * 3] + k * (0.355 * sin(t * tau * 3 - k * 4) + 0.2 * sin(t * tau * 2)));
      }
      attr.needsUpdate = true;
    };
  }

  const spin = { sub, balloon, car, rocket, boat, kite }[vehicle]();
  spin(0);
  const bounds = new T.Box3().setFromObject(body, true);
  body.position.sub(bounds.getCenter(new T.Vector3()));
  return { model, spin };
}
