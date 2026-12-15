// Palette follows the game the visitor is leaving. The seed varies the banks
// and the bends even for two routes that share a landscape.
import { landmarks } from './landmarks.js';
const biomes = [
  // sky, horizon, sun, water, rocks, grass, evergreen, second needles, landmarks
  ['147ac4', 'b3edff', 'ffedab', '118ec6', '516781', '90c544', '076545', '42a948', 'cabin beacon'],
  ['3b60ad', 'ffcf94', 'fff4c8', '165594', '57577b', '94a84e', '134c59', '408680', 'spire beacon'],
  ['079ddd', 'c3f8ed', 'ffefb8', '16babb', '998068', 'b6d944', '157958', '61b353', 'mill cabin'],
  ['8c3c83', 'ffad56', 'fff5b6', '32508d', 'bc4627', 'ed983b', '22565a', '7a993d', 'arch arch'],
  ['100d42', '854797', 'ffacac', '282591', '403a77', '8852a7', '2b4564', '39a7a8', 'spire spire'],
  ['245bb1', 'c2f6ff', 'fff3be', '1386be', '5276a3', 'dfedff', '315885', '83c8dc', 'cabin mill'],
  ['222359', 'f78988', 'ffd695', '24578c', '443361', 'b44945', '922e57', 'f9a05a', 'beacon mill'],
];
const regions = [
  'fish echo plunge creek splat-isle worlds',
  'tidebreak silent-depth last-light lighthouse-keeper moonwell',
  'wild brawl vr rootfall gta orbital-gardener breakthrough',
  'crimson plungerd olympus drain ember-tide',
  'neon-revenant ahead-of-the-light light-years-home neon hairline riftwalk misdeal neon-stack tilt',
  'frostwing echoes-under-ice lake-brawl afterlight',
  'river-rush ember-drift firefly-courier last-train-home first-breath',
];
export function route(id) {
  let seed = 97;
  for (const ch of id) seed = (31 * seed + ch.charCodeAt(0)) >>> 0;
  let kind = regions.findIndex((group) => group.split(' ').includes(id));
  if (kind < 0) kind = seed % biomes.length;
  const [sky, horizon, sun, water, stone, turf, pine, leaf, builds] = biomes[kind].map((v, i) =>
    i < 8 ? parseInt(v, 16) : v,
  );
  const bend = (seed % 2 ? 1 : -1) * (2.8 + (seed % 17) / 10);
  return {
    seed,
    kind,
    sky,
    horizon,
    sun,
    water,
    stone,
    turf,
    pine,
    leaf,
    builds: builds.split(' '),
    path(s) {
      return bend * Math.sin((s - 6) * 0.112) * Math.min(1, Math.max(0, (52 - s) / 20));
    },
  };
}

// Batch all solid scenery into one colored mesh. Use duplicate vertices so
// each face keeps the flat lighting of a console-era polygon.
export function landscape(T, r) {
  let state = r.seed;
  const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const pos = [],
    rgb = [],
    palette = new Map();
  function paint(color, brightness = 1) {
    if (!palette.has(color)) palette.set(color, new T.Color(color));
    const c = palette.get(color);
    for (let i = 0; i < 3; i++)
      rgb.push(c.r * brightness, c.g * brightness, c.b * (brightness * 0.85 + 0.15));
  }
  function tri(a, b, c, color, f = 1) {
    pos.push(...a, ...b, ...c);
    paint(color, f);
  }
  function strip(a, b, c, d, color, f = 1) {
    tri(a, b, c, color, f);
    tri(a, c, d, color, f * (0.83 + rand() * 0.22));
  }
  const pt = new T.Vector3(),
    normal = new T.Vector3(),
    rot = new T.Euler(),
    sun = new T.Vector3(-0.6, 0.75, 0.34).normalize();
  const geometries = new Map();
  function add(key, make, x, y, z, sx, sy, sz, color, yaw = 0, pitch = 0, roll = 0) {
    if (!geometries.has(key)) {
      const g = make();
      geometries.set(key, g.index ? g.toNonIndexed() : g);
    }
    const { position, normal: normals } = geometries.get(key).attributes;
    rot.set(pitch, yaw, roll, 'YXZ');
    for (let i = 0; i < position.count; i++) {
      pt.fromBufferAttribute(position, i);
      pt.set(pt.x * sx, pt.y * sy, pt.z * sz).applyEuler(rot);
      pos.push(pt.x + x, pt.y + y, pt.z + z);
      if (i % 3 === 0) {
        normal.fromBufferAttribute(normals, i).applyEuler(rot);
        paint(color, 0.61 + 0.63 * Math.max(0, normal.dot(sun)) + 0.14 * normal.y);
      }
    }
  }
  function box(x, y, z, w, h, d, c, yaw, pitch, roll) {
    add('box', () => new T.BoxGeometry(), x, y, z, w, h, d, c, yaw, pitch, roll);
  }
  function cone(x, y, z, base, tip, h, c, sides = 7, yaw) {
    const ratio = tip / base;
    add(
      sides + '/' + ratio,
      () => new T.CylinderGeometry(ratio, 1, 1, sides),
      x,
      y,
      z,
      base,
      h,
      base,
      c,
      yaw,
    );
  }
  const buildings = landmarks(box, cone);
  const ice = r.kind === 5,
    desert = r.kind === 3,
    night = r.kind === 4;
  function tree(x, y, z, h) {
    const k = h * (0.77 + rand() * 0.35);
    cone(x, y + 0.17 * k, z, 0.065 * k, 0.04 * k, 0.36 * k, 0x523436, 5);
    for (let j = 0; j < 3; j++) {
      const tint = j === 2 ? (ice ? 0xffffff : r.leaf) : r.pine;
      cone(x, y + (0.37 + 0.2 * j) * k, z, (0.26 - 0.041 * j) * k, 0, 0.54 * k, tint, 5, rand());
    }
  }
  // Water cut into irregular triangles with sharp streaks of reflected sky.
  for (let s = -6; s < 105; s += 2.4)
    for (let x = -33; x < 33; x += 3) {
      const tint = rand() * 0.28 + 0.83 + Math.cos((x + s) * 0.44) * 0.12;
      strip([x, 0, -s], [x + 3, 0, -s], [x + 3, 0, -s - 2.4], [x, 0, -s - 2.4], r.water, tint);
    }
  for (let j = 0; j < 620; j++) {
    const s = rand() * 84,
      x = r.path(s) + (rand() - 0.5) * 24,
      dx = 0.15 + rand() ** 3 * 1.7;
    tri(
      [x, 0.028, -s],
      [x + dx, 0.028, -s],
      [x + dx * 0.65, 0.028, -s - rand() * 0.18],
      rand() > 0.4 ? r.horizon : r.sun,
      0.35 + rand() * 0.85,
    );
  }
  for (const side of [-1, 1]) {
    const out = (x) => side * x;
    let last;
    for (let s = -9; s <= 108; s += 3) {
      const center = r.path(s),
        edge = 6.4 + Math.sin(s * 0.24 + side) * 1.5 + rand() * 1.2;
      const v = (x, y) => [center + out(x), y, -s];
      const points = [
        v(edge - 0.55, 0.036),
        v(edge, 0.05),
        v(edge + 0.9, 0.92 + rand() * 0.3),
        v(16, 1.3 + rand() * 0.2),
        v(29, 6 + rand() * 8),
      ];
      if (last) {
        [r.horizon, r.stone, r.turf, r.stone].forEach((c, i) =>
          strip(last[i], points[i], points[i + 1], last[i + 1], c, 0.72 + rand() * 0.46),
        );
      }
      last = points;
      if (s % 6 === 0) {
        const h = 5 + rand() * 11,
          w = 6 + rand() * 7,
          x = center + out(23 + rand() * 9);
        const rotation = rand();
        cone(x, h * 0.5, -s, w, 0, h, r.stone, 6, rotation);
        if (!desert)
          cone(x, h * 0.885, -s, w * 0.27, 0, h * 0.27, ice ? 0xffffff : 0xfff4e0, 6, rotation);
      }
      if (rand() < 0.7)
        cone(center + out(edge - 0.25), 0.26, -s, rand() * 0.9 + 0.54, 0.3, 0.62 + rand(), r.stone, 5);
      const featured = s === 12 || s === 30 || s === 48 || s === 69;
      if (featured) {
        const index = s === 12 || s === 48 ? 0 : 1;
        let kind = r.builds[side < 0 ? index : 1 - index];
        if (r.kind === 0 && s === 30 && side < 0) kind = 'mill';
        if (s === 69 && !night && !desert) kind = 'cabin';
        const x = center + out(edge + 2.2);
        cone(x, 0.7, -s, 4.1, 3.5, 1.4, r.turf, 8);
        buildings[kind](x, 1.4, -s);
        if (kind === 'cabin' || kind === 'beacon') {
          box(x - out(4), 0.47, -s, 4.5, 0.17, 1.4, 0xbd7441);
          for (const m of [-1, 1]) box(x - out(6.05), 0.4, -s + m * 0.65, 0.19, 1.1, 0.18, 0x775041);
        }
      }
      for (let j = 0; j < 3; j++) {
        const x = center + out((featured ? 14 : edge + 1.75) + rand() * 6);
        if (!desert) tree(x, 1.08, -s + rand() * 2, 1.85 + rand() * 5);
        else cone(x, 2, -s, 1 + rand() * 3, 0.6, rand() * 9 + 2, r.stone, 6);
      }
    }
  }
  // Distant range and clusters of sunlit polygonal clouds.
  for (let i = 0; i < 27; i++) {
    const x = i * 6 - 78,
      h = 7 + rand() * 21;
    cone(x, h * 0.5, -92 - rand() * 12, 14, 0, h, r.stone, 6);
  }
  for (let i = 0; i < 39; i++) {
    const x = (rand() - 0.5) * 126,
      z = -110 * rand(),
      y = 14 + rand() * 19;
    for (let j = -1; j <= 1; j++) {
      const radius = (j === 0 ? 5 : 3) * (1 + rand());
      add(
        'puff',
        () => new T.IcosahedronGeometry(1),
        x + j * 5,
        y + (j === 0 ? 2 : 0),
        z + j * 2,
        radius,
        radius * 0.52,
        radius,
        night ? 0x816aaf : 0xfffbf3,
        rand(),
      );
    }
  }
  for (const geom of geometries.values()) geom.dispose();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  return geometry;
}
