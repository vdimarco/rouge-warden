// A two-draw-call bush plane. The airframe and propeller each have a single
// non-indexed color buffer, with individual facets sharing a common palette.
export function makePlane(T) {
  const model = new T.Group();
  const red = 0xf43224,
    vermilion = 0xff5331,
    dark = 0xae1725,
    oxblood = 0x750e22;
  const cream = 0xfff0c9,
    white = 0xfff9e8,
    gold = 0xffbd27,
    yellow = 0xffdf50;
  const ink = 0x192444,
    blue = 0x164570,
    glass = 0x2176a4,
    sky = 0x8ce6f8;
  const metal = 0xb4cbda,
    silver = 0xe3eff7,
    slate = 0x526481,
    black = 0x11152c;
  const colors = new Map(),
    points = [],
    rgb = [];
  function tri(c, a, b, d) {
    if (!colors.has(c)) colors.set(c, new T.Color(c).toArray());
    const k = colors.get(c);
    points.push(...a, ...b, ...d);
    rgb.push(...k, ...k, ...k);
  }
  function quad(c, a, b, d, e) {
    tri(c, a, b, d);
    tri(c, d, e, a);
  }
  function finish() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.computeVertexNormals();
    const mesh = new T.Mesh(
      g,
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true }),
    );
    model.add(mesh);
    points.length = rgb.length = 0;
    return mesh;
  }
  function bridge(a, b, c) {
    a.forEach((p, i) => {
      const j = (i + 1) % a.length;
      quad(Array.isArray(c) ? c[i] : c, p, b[i], b[j], a[j]);
    });
  }
  function cap(a, c) {
    for (let i = 1; i < a.length - 1; i++) tri(c, a[0], a[i], a[i + 1]);
  }
  function loft(rows, paint, end) {
    rows.slice(1).forEach((b, i) => bridge(rows[i], b, paint[i]));
    cap(rows[0], end);
    cap(rows[rows.length - 1], end);
  }
  function spar(a, b, r, c, n = 5) {
    const v = new T.Vector3(...a),
      d = new T.Vector3(...b).sub(v);
    const g = new T.CylinderGeometry(r, r, d.length(), n);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()),
    );
    g.translate(...v.addScaledVector(d, 0.5).toArray());
    const at = (i) =>
      new T.Vector3().fromBufferAttribute(g.attributes.position, g.index.getX(i)).toArray();
    for (let i = 0; i < g.index.count; i += 3) tri(c, at(i), at(i + 1), at(i + 2));
    g.dispose();
  }
  function badge(point, r) {
    // A golden compass on a blue enamel roundel.
    const at = (i, k) =>
      point(r * k * Math.sin((i * Math.PI) / 8), -r * k * Math.cos((i * Math.PI) / 8));
    for (let i = 0; i < 16; i++) {
      quad(gold, at(i, 1), at(i + 1, 1), at(i + 1, 0.86), at(i, 0.86));
      const length = (n) => (n % 4 === 0 ? 0.83 : n % 2 === 0 ? 0.5 : 0.24);
      const a = at(i, length(i)),
        b = at(i + 1, length(i + 1));
      quad(ink, a, at(i, 0.86), at(i + 1, 0.86), b);
      tri(i % 2 ? gold : white, point(0, 0), a, b);
    }
  }
  // Fuselage, from the radial engine to the tapered tail.
  function oval(z, y, r, h) {
    return Array.from({ length: 12 }, (_, i) => [
      r * Math.sin((i * Math.PI) / 6),
      y + h * Math.cos((i * Math.PI) / 6),
      z,
    ]);
  }
  const body = [
    [-0.96, 0.045, 0.29, 0.278],
    [-0.76, 0.055, 0.32, 0.31],
    [-0.38, 0.055, 0.33, 0.32],
    [0.18, 0.065, 0.32, 0.31],
    [0.53, 0.084, 0.257, 0.23],
    [1.15, 0.15, 0.12, 0.123],
    [1.45, 0.18, 0.064, 0.082],
  ];
  const livery = [red, red, vermilion, cream, dark, oxblood, oxblood, dark, cream, vermilion, red, red];
  loft(
    body.map((v) => oval(...v)),
    [red, livery, livery, livery, livery, livery],
    dark,
  );
  loft(
    [
      [-1.126, 0.236],
      [-1.096, 0.283],
      [-1.043, 0.3],
      [-0.983, 0.305],
      [-0.935, 0.301],
    ].map(([z, r]) => oval(z, 0.045, r, r)),
    [ink, cream, vermilion, dark],
    ink,
  );
  spar([0, 0.045, -1.13], [0, 0.045, -1.224], 0.084, slate, 10);

  // Faceted wraparound cockpit, raised above the wing roots.
  const cockpit = [
    [-0.69, 0.21, 0.251, 0.282],
    [-0.39, 0.25, 0.219, 0.583],
    [-0.315, 0.25, 0.223, 0.608],
    [0.075, 0.25, 0.219, 0.608],
    [0.143, 0.25, 0.215, 0.567],
    [0.395, 0.217, 0.184, 0.322],
  ];
  function pane([z, w, r, h]) {
    return [
      [-w, 0.236, z],
      [-r, h - 0.045, z],
      [-r * 0.78, h, z],
      [r * 0.78, h, z],
      [r, h - 0.045, z],
      [w, 0.236, z],
    ];
  }
  const shell = cockpit.map(pane);
  loft(
    shell,
    [
      [blue, glass, blue, glass, blue, red],
      cream,
      [ink, blue, cream, blue, ink, red],
      cream,
      [glass, blue, ink, blue, glass, red],
    ],
    dark,
  );
  for (const s of [-1, 1]) {
    spar([s * 0.252, 0.248, -0.66], [s * 0.255, 0.248, 0.303], 0.017, cream);
    spar([s * 0.255, 0.243, -0.14], [s * 0.225, 0.571, -0.14], 0.016, cream);
    spar([s * 0.218, 0.521, 0.143], [s * 0.187, 0.278, 0.395], 0.016, red);
    spar([s * 0.252, 0.24, -0.67], [s * 0.222, 0.537, -0.39], 0.015, red);
    quad(
      glass,
      [s * 0.247, 0.351, -0.113],
      [s * 0.229, 0.525, -0.113],
      [s * 0.224, 0.528, 0.05],
      [s * 0.236, 0.423, 0.05],
    );
  }
  spar([0, 0.565, 0.143], [0, 0.321, 0.4], 0.012, cream);
  quad(sky, [-0.153, 0.545, 0.17], [-0.024, 0.545, 0.17], [-0.024, 0.513, 0.203], [-0.12, 0.513, 0.203]);
  quad(glass, [0.018, 0.545, 0.17], [0.151, 0.545, 0.17], [0.15, 0.493, 0.223], [0.018, 0.46, 0.257]);
  spar([0, 0.61, -0.244], [0, 0.61, 0.06], 0.022, red, 6);

  // Airfoil cross sections give both wings a raised leading edge, dihedral,
  // inset aileron seams, and bands of painted color around the tips.
  for (const s of [-1, 1]) {
    const wing = (x, chord = 1, sweep = 0) => {
      const y = 0.156 + 0.036 * x;
      return [
        [-0.43, 0],
        [-0.355, 0.072],
        [-0.18, 0.087],
        [0.195, 0.057],
        [0.207, 0.051],
        [0.218, 0.053],
        [0.34, 0.018],
        [0.317, -0.015],
        [-0.26, -0.036],
        [-0.401, -0.029],
      ].map(([z, h]) => [s * x, y + h * chord, (z - 0.12) * chord + sweep]);
    };
    const top = [vermilion, vermilion, red, dark, oxblood, red, dark, dark, dark, red];
    loft(
      [
        wing(0.23),
        wing(1.38),
        wing(1.48),
        wing(1.55),
        wing(1.74),
        wing(1.88, 0.96, 0.015),
        wing(1.975, 0.81, 0.023),
        wing(2, 0.65, 0.03),
      ],
      [top, cream, red, cream, top, top, dark],
      dark,
    );
    badge((x, z) => [s * (1.081 + x), 0.246 + 0.036 * (1.081 + x) - 0.08 * (z + 0.18), z - 0.12], 0.175);
    spar([s * 1.993, 0.23, -0.27], [s * 1.993, 0.23, -0.18], 0.028, s < 0 ? 0xff4334 : 0x20f6b7);
    spar([s * 0.245, -0.13, -0.172], [s * 1.235, 0.172, -0.38], 0.024, slate);
    spar([s * 0.245, -0.13, -0.172], [s * 1.235, 0.172, 0.081], 0.019, metal);
    // The rear plane is swept back, with a narrower matching racing band.
    const tail = (x, k = 1) =>
      [
        [1, 0.22],
        [1.08, 0.257],
        [1.413, 0.23],
        [1.415, 0.199],
        [1.05, 0.194],
      ].map(([z, y]) => [s * x, y + 0.03 * x, 1.3 + (z - 1.3) * k + 0.111 * x]);
    loft(
      [tail(0), tail(0.483), tail(0.579), tail(0.674, 0.88), tail(0.728, 0.58)],
      [red, cream, red, vermilion],
      dark,
    );

    // Riveted two-tone floats. The nose and step of the keel rise above the waterline.
    const x = s * 0.542;
    function float([z, y, r, h]) {
      return [
        [-0.63, 1],
        [0.63, 1],
        [1, 0.42],
        [1, -0.11],
        [0.73, -0.61],
        [0, -1],
        [-0.73, -0.61],
        [-1, -0.11],
        [-1, 0.42],
      ].map(([a, b]) => [x + r * a, y + h * b, z]);
    }
    const alloy = [silver, metal, red, slate, slate, slate, slate, red, metal];
    loft(
      [
        [-1.227, -0.407, 0.034, 0.031],
        [-1.088, -0.46, 0.113, 0.093],
        [-0.928, -0.511, 0.145, 0.137],
        [-0.882, -0.518, 0.149, 0.14],
        [-0.382, -0.54, 0.149, 0.153],
        [0.293, -0.54, 0.149, 0.155],
        [0.339, -0.533, 0.145, 0.111],
        [0.742, -0.506, 0.11, 0.092],
        [0.94, -0.465, 0.077, 0.058],
      ].map(float),
      [red, vermilion, cream, alloy, alloy, slate, alloy, red],
      dark,
    );
    spar([x, -0.385, -0.69], [x, -0.385, 0.39], 0.013, slate);
    for (const z of [-0.55, 0.27]) {
      spar([x, -0.39, z], [s * 0.192, -0.1, z + 0.015], 0.036, ink);
      spar([x, -0.394, z], [s * 0.19, -0.084, z - 0.013], 0.02, silver);
    }
    spar([x, -0.393, 0.32], [s * 0.217, -0.132, -0.53], 0.018, slate);
    spar([x, -0.512, 0.91], [x, -0.633, 0.946], 0.024, ink);
  }
  for (const z of [-0.55, 0.28]) spar([-0.52, -0.445, z], [0.52, -0.445, z], 0.019, slate);

  // Rounded vertical fin with two badges and a bright cap.
  const rudder = (y, a, b, r) => [
    [-r, y, a],
    [r, y, a],
    [r, y, b],
    [-r, y, b],
  ];
  loft(
    [
      rudder(0.205, 0.84, 1.465, 0.052),
      rudder(0.528, 1.128, 1.476, 0.039),
      rudder(0.616, 1.184, 1.47, 0.034),
      rudder(0.69, 1.234, 1.43, 0.029),
      rudder(0.721, 1.27, 1.39, 0.021),
    ],
    [red, cream, red, gold],
    dark,
  );
  for (const s of [-1, 1]) badge((x, y) => [s * (0.048 - 0.04 * y), 0.397 - y, 1.255 + x], 0.105);
  spar([0, 0.718, 1.337], [0, 0.735, 1.337], 0.032, yellow, 7);
  finish();

  // One spinning mesh for the entire three-blade propeller, spinner included.
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3,
      c = Math.cos(a),
      s = Math.sin(a);
    const leaf = (r, w, offset) =>
      [
        [-w, -0.012],
        [w, -0.009],
        [w, 0.01],
        [-w, 0.01],
      ].map(([x, z]) => [(x + offset) * c - r * s, (x + offset) * s + r * c, z]);
    loft(
      [
        leaf(0.05, 0.024, 0),
        leaf(0.28, 0.057, 0.01),
        leaf(0.48, 0.04, 0.035),
        leaf(0.561, 0.031, 0.052),
        leaf(0.58, 0.021, 0.063),
      ],
      [ink, black, yellow, gold],
      gold,
    );
  }
  loft(
    [
      oval(-0.149, 0, 0.027, 0.027),
      oval(-0.104, 0, 0.073, 0.073),
      oval(-0.048, 0, 0.1, 0.1),
      oval(0.018, 0, 0.111, 0.111),
    ],
    [yellow, gold, red],
    yellow,
  );
  const propeller = finish();
  propeller.position.set(0, 0.045, -1.202);
  return {
    model,
    spin(t) {
      propeller.rotation.z = t * 24;
    },
  };
}
