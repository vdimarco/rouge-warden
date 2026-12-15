import { board, blocks } from './electronics.js';
import { table } from './cardroom.js';
import { cells, warp } from './microcosms.js';
import { landmarks } from './landmarks.js';
import { randomStream } from './routes.js';
import { scenery } from './scenery.js';
import { space, arcade, forest, temple } from './worlds.js';

// Sky, horizon, light, water, rock, ground, dark and light foliage.
const palettes = {
  board: '081335 096b7b ff9339 022925 263956 d19932 15e3f3 ffac45',
  blocks: '131039 6b418f ffbd50 24123d 6948ac 17c6eb fc4285 ff993c',
  table: '320e30 965538 ffce58 096252 772540 309467 af7152 ffb751',
  cells: '034055 022035 0296be 012135 213a7a 13ada0 37f7d2 e01540',
  warp: '020522 10103e 9292ff 100b26 0e1b52 2953df 1069fe c27aff',
  lake: '147ac4 b3edff ffedab 118ec6 516781 90c544 076545 42a948',
  reef: '0386b5 55e8dd c2ffff 055998 46398a 199d94 fa476e ffa447',
  city: '271d79 ff8369 ffeab0 443b73 263657 262253 10ebee fb5097',
  clouds: '1976de fff0bb fff6ce 6dc7ea 6d6381 90c744 087969 f796a5',
  ice: '2677cc def5ff fff3be 58bfdb 5276a3 dfedff 315885 83c8dc',
  night: '120939 873f80 ffaac8 322490 443361 8e4987 511f6c ee638b',
  canyon: '9a3e6e ffbe62 fff5b6 207eab b64927 ed983b 22565a 7a993d',
  ruins: '317a9b ffc984 fff4c8 088ca9 736270 a5b646 134c59 408680',
  forest: '0a7864 c6e78f fff995 1bada3 574760 67bd45 025945 68b629',
  orbit: '050324 210f4a ff97b6 2b196a 5c467a 7645af d65489 ff9852',
  tunnel: '150927 120e33 00ecfc 16366b 273858 b93792 19dde8 f041bc',
};
const moods = {
  board: ['210e42 5e39a0', '051d2b 19766e'],
  blocks: ['142446 306b76', '09192a a24b58'],
  table: ['152849 815f54', '220e1e 74473b'],
  cells: ['611938 b13952', '301247 8a1777'],
  lake: ['0359cd 87dfff', '5095e5 ffe890'],
  reef: ['064384 189bbc', '134fbe 69eed7'],
  city: ['0b0933 7e3fa3', '4434ac ff7dce'],
  clouds: ['5c69df ffa8a2', '079ddd c3f8ed'],
  ice: ['393a9c ffbbdc', '227b91 8ef2ff'],
  night: ['0b133b 406179', '2d175c ff8565'],
  canyon: ['2a79ba ffae6a', '9e3051 ff8742'],
  ruins: ['4241ab ffab83', '307aa3 79efe1'],
  forest: ['245475 9fdbcb', '512965 ffbc58'],
  orbit: ['070f42 053567', '130d2c 510f48'],
  tunnel: ['050f35 192f65', '250b44 3f104b'],
};
const num = (s) => parseInt(s, 16);
export function route(plan, arriving = false) {
  plan = arriving
    ? {
        ...plan,
        id: plan.to,
        theme: plan.destination,
        weather: plan.arrivalWeather,
        seed: (plan.seed ^ 0x38dec1f7) >>> 0,
        vehicle: plan.arrive,
      }
    : { ...plan, id: plan.from, accent: plan.departureAccent };
  const { theme, phase, move, sign, bend, weather } = plan;
  const colors = palettes[theme].split(' ').map(num);
  if (weather) colors.splice(0, 2, ...moods[theme][weather - 1].split(' ').map(num));
  const [sky, horizon, sun, water, stone, turf, pine, leaf] = colors;
  const freq = {
    swoop: 0.092,
    slalom: 0.153,
    chase: 0.106,
    dive: 0.082,
    coast: 0.072,
    climb: 0.128,
  }[move];
  const amplitude = bend * sign * (move === 'slalom' ? 0.75 : 1);
  return {
    ...plan,
    sky,
    horizon,
    sun,
    water,
    stone,
    turf,
    pine,
    leaf,
    path(s) {
      const x = amplitude * Math.sin(s * freq + phase);
      const t = Math.max(0, Math.min(1, (52 - s) / 22));
      return x * t * t * (3 - 2 * t);
    },
  };
}
// Batch all solid scenery into one colored mesh. Use duplicate vertices so
// each face keeps the flat lighting of a console-era polygon.
export function landscape(T, r) {
  const rand = randomStream(r.seed);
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
  const ice = r.theme === 'ice',
    desert = r.theme === 'canyon',
    night = r.theme === 'night';
  function tree(x, y, z, h) {
    const k = h * (0.77 + rand() * 0.35);
    cone(x, y + 0.17 * k, z, 0.065 * k, 0.04 * k, 0.36 * k, 0x523436, 5);
    for (let j = 0; j < 3; j++) {
      const tint = j === 2 ? (ice ? 0xffffff : r.leaf) : r.pine;
      cone(x, y + (0.37 + 0.2 * j) * k, z, (0.26 - 0.041 * j) * k, 0, 0.54 * k, tint, 5, rand());
    }
  }
  const tools = { T, rand, tri, strip, box, cone, add, buildings, tree };
  const build = {
    city: scenery,
    reef: scenery,
    clouds: scenery,
    orbit: space,
    tunnel: arcade,
    cells,
    warp,
    board,
    blocks,
    table,
  }[r.theme];
  if (build) build(r, tools);
  else {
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
    if (r.theme === 'forest') forest(r, tools);
    else if (r.theme === 'ruins') temple(r, tools);
    else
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
            cone(
              center + out(edge - 0.25),
              0.26,
              -s,
              rand() * 0.9 + 0.54,
              0.3,
              0.62 + rand(),
              r.stone,
              5,
            );
          const featured = s >= 6 && s < 75 && (s / 3 + ((r.seed + side) % 5)) % 6 === 0;
          if (featured) {
            const options = night
              ? ['spire', 'spire', 'beacon']
              : ice
                ? ['cabin', 'mill']
                : ['cabin', 'beacon', 'mill'];
            const coastal = r.id === 'lighthouse-keeper' || r.id === 'splat-isle';
            const kind = coastal
              ? 'beacon'
              : desert
                ? 'arch'
                : options[Math.floor(rand() * options.length)];
            const x = center + out(Math.max(8.75, edge + 2.2));
            cone(x, 0.7, -s, 4.1, 3.5, 1.4, r.turf, 8);
            buildings[kind](x, 1.4, -s);
            if (!ice && (kind === 'cabin' || kind === 'beacon')) {
              box(x - out(3.35), 0.47, -s, 1.9, 0.17, 1.4, 0xbd7441);
              for (const m of [-1, 1])
                box(x - out(4.2), 0.4, -s + m * 0.65, 0.19, 1.1, 0.18, 0x775041);
            }
          }
          for (let j = 0; j < 3; j++) {
            const x = center + out((featured ? 14 : edge + 1.75) + rand() * 6);
            if (ice && rand() < 0.6) {
              const h = 2 + rand() * 8;
              cone(x, 0.9 + h / 2, -s, 1.6, 0.08, h, rand() > 0.4 ? 0x86eaff : 0x8792fa, 5);
              cone(x, 0.9 + h * 0.92, -s, 0.35, 0, h * 0.19, 0xfffaff, 5);
            } else if (!desert) tree(x, 1.08, -s + rand() * 2, 1.85 + rand() * 5);
            else {
              const h = 2 + rand() * 9,
                w = 1 + rand() * 1.7;
              cone(x, 1 + h * 0.5, -s, w, w * 0.74, h, r.stone, 6);
              cone(x, 1 + h, -s, w * 0.87, w * 0.67, 0.47, 0xff9953, 6);
              cone(x, 1 + h * 0.67, -s, w * 0.86, w * 0.84, 0.26, 0xffb655, 6);
            }
          }
        }
      }
    // Distant range and clusters of sunlit polygonal clouds.
    for (let i = 0; i < 27; i++) {
      const x = i * 6 - 78,
        h = 7 + rand() * 21;
      cone(x, h * 0.5, -92 - rand() * 12, 14, 0, h, r.stone, 6);
    }
    for (let i = 0; i < (night ? 7 : 24); i++) {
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
  }
  for (const geom of geometries.values()) geom.dispose();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  return geometry;
}
