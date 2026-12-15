// Local ground is y = 0. Doors, lanterns and sails face +Z.
export function landmarks(box, cone) {
  const gold = 0xffb235,
    glow = 0xffe283,
    iron = 0x303145;
  const sides = [-1, 1];
  const quarter = Math.PI / 4;

  function cabin(x, y, z) {
    const oak = 0x71372b,
      cedar = 0xbf6935;
    box(x, y + 0.16, z, 4.4, 0.32, 3.48, 0x695358);
    box(x, y + 1.19, z, 4.08, 1.86, 3.18, cedar);
    // The bottom half of this diamond is hidden inside the lodge.
    box(x, y + 2.06, z, 2.86, 2.86, 3.14, 0xa64b2e, 0, 0, quarter);
    box(x, y + 2.08, z + 1.6, 4.12, 0.16, 0.14, oak);
    box(x, y + 2.86, z + 1.58, 0.52, 0.52, 0.1, glow, 0, 0, quarter);
    for (const s of sides) {
      const roofX = x + s * 1.19;
      box(roofX, y + 2.94, z, 3.46, 0.25, 3.93, 0xcb3429, 0, 0, -s * quarter);
      box(roofX, y + 2.94, z + 1.98, 3.48, 0.2, 0.12, 0xffbc69, 0, 0, -s * quarter);
      box(x + s * 1.96, y + 1.19, z + 1.6, 0.2, 1.86, 0.18, oak);
      box(roofX, y + 1.28, z + 1.6, 0.8, 0.83, 0.12, glow);
      box(roofX, y + 1.28, z + 1.68, 0.08, 0.84, 0.06, oak);
      box(x + s * 2.04, y + 1.28, z, 0.1, 0.83, 1.1, glow);
    }
    box(x, y + 1.04, z + 1.6, 0.79, 1.53, 0.16, oak);
    box(x + 0.24, y + 0.96, z + 1.74, 0.12, 0.12, 0.13, gold);
    box(x, y + 0.14, z + 1.99, 1.35, 0.28, 0.61, 0x955333);
    box(x + 1.32, y + 3.24, z - 0.65, 0.49, 1.69, 0.59, 0x825152);
    box(x + 1.32, y + 4.09, z - 0.65, 0.64, 0.19, 0.73, 0x513f46);
  }

  function beacon(x, y, z) {
    const red = 0xe44236,
      white = 0xfff3d1;
    cone(x, y + 0.22, z, 1.73, 1.52, 0.44, 0x555465, 10);
    for (let i = 0; i < 5; i++) {
      const r = 1.45 - i * 0.13;
      cone(x, y + 1.04 + i * 1.2, z, r, r - 0.13, 1.2, i % 2 ? red : white, 10);
    }
    box(x, y + 1.13, z + 1.35, 0.69, 1.42, 0.28, iron);
    for (const i of [2, 4]) {
      box(x, y + 1.04 + i * 1.2, z + 1.36 - 0.13 * i, 0.38, 0.65, 0.17, iron);
    }
    cone(x, y + 6.52, z, 0.94, 1.42, 0.32, iron, 10);
    cone(x, y + 6.76, z, 1.42, 1.42, 0.17, red, 10);
    cone(x, y + 7.43, z, 0.82, 0.82, 1.21, 0xffe66a, 8);
    for (const dx of sides)
      for (const dz of sides) {
        box(x + dx * 0.62, y + 7.43, z + dz * 0.62, 0.12, 1.29, 0.12, iron);
      }
    cone(x, y + 8.05, z, 1.09, 1.09, 0.17, iron, 8);
    cone(x, y + 8.44, z, 1.17, 0.14, 0.67, red, 8);
    cone(x, y + 8.89, z, 0.15, 0.07, 0.31, gold, 6);
  }

  function mill(x, y, z) {
    const timber = 0x613735;
    cone(x, y + 0.25, z, 1.98, 1.84, 0.5, 0x85605a, 8);
    cone(x, y + 2.55, z, 1.81, 1.04, 4.16, 0xffdea0, 8);
    cone(x, y + 4.46, z, 1.32, 1.26, 0.35, timber, 8);
    cone(x, y + 5.21, z, 1.53, 0.24, 1.21, 0xb23b29, 8);
    box(x, y + 1.2, z + 1.63, 0.86, 1.47, 0.43, timber);
    for (const s of sides) box(x + s * 0.72, y + 2.68, z + 1.07, 0.45, 0.65, 0.31, iron);

    // The canvas trails each spar, so the four sails have a handed silhouette.
    const hubY = y + 4.22;
    box(x, hubY, z + 1.39, 0.38, 0.38, 0.84, timber);
    for (let i = 0; i < 4; i++) {
      const a = 0.62 + (i * Math.PI) / 2;
      const u = Math.cos(a),
        v = Math.sin(a);
      box(x + 1.78 * u, hubY + 1.78 * v, z + 1.81, 3.6, 0.16, 0.16, timber, 0, 0, a);
      box(
        x + 2.26 * u - 0.35 * v,
        hubY + 2.26 * v + 0.35 * u,
        z + 1.78,
        2.48,
        0.68,
        0.1,
        0xfff4cd,
        0,
        0,
        a,
      );
      box(
        x + 3.32 * u - 0.35 * v,
        hubY + 3.32 * v + 0.35 * u,
        z + 1.85,
        0.21,
        0.68,
        0.07,
        0xcb452b,
        0,
        0,
        a,
      );
    }
    box(x, hubY, z + 1.95, 0.57, 0.57, 0.37, gold, 0, 0, quarter);
  }

  function spire(x, y, z) {
    const slate = 0x595777,
      stone = 0xc2b9ce,
      blue = 0x374eac;
    cone(x, y + 0.31, z, 1.68, 1.37, 0.62, slate, 8);
    cone(x, y + 2.68, z, 1.31, 1.16, 4.18, stone, 8);
    cone(x, y + 4.68, z, 1.21, 1.47, 0.45, slate, 8);
    cone(x, y + 5.05, z, 1.46, 1.46, 0.33, 0xeadbcc, 8);
    cone(x, y + 6.45, z, 1.77, 0.08, 2.56, blue, 8);
    cone(x, y + 7.83, z, 0.23, 0, 0.68, gold, 6);
    box(x, y + 1.26, z + 1.23, 0.74, 1.38, 0.27, iron);
    box(x, y + 1.93, z + 1.23, 0.52, 0.52, 0.25, iron, 0, 0, quarter);
    box(x, y + 3.59, z + 1.16, 0.35, 1.02, 0.18, glow);
    for (const s of sides) {
      const tx = x + s * 1.31,
        tz = z + 0.58;
      const h = s < 0 ? 3.56 : 2.49;
      cone(tx, y + h / 2, tz, 0.78, 0.62, h, stone, 7);
      cone(tx, y + h, tz, 0.66, 0.8, 0.34, slate, 7);
      box(tx, y + h - 0.76, tz + 0.59, 0.22, 0.63, 0.16, glow);
      cone(tx, y + h + 0.94, tz, 0.97, 0.04, 1.65, 0x4462bf, 7);
      cone(tx, y + h + 1.85, tz, 0.14, 0, 0.4, gold, 5);
    }
  }

  function arch(x, y, z) {
    const rust = 0xb64f31,
      clay = 0xd6683a,
      sand = 0xf59851;
    for (const s of sides) {
      const px = x + s * 2.48,
        pz = z + s * 0.19;
      cone(px, y + 0.55, pz, 1.39, 0.96, 1.1, rust, 6, 0.29 * s);
      cone(px, y + 1.83, pz, 1.04, 0.76, 1.79, clay, 6, 0.29 * s);
      cone(px, y + 2.83, pz, 0.78, 0.94, 0.42, sand, 6, 0.29 * s);
      cone(px, y + 3.48, pz, 0.91, 1.13, 1.02, rust, 6, 0.29 * s);
      box(x + s * 2.06, y + 4.18, pz, 2.26, 1.09, 1.7, clay, 0.15 * s, 0, -0.42 * s);
      box(x + s * 2.12, y + 4.82, pz, 2.42, 0.67, 1.92, sand, 0.16 * s, 0, -0.29 * s);
      cone(px - s * 0.27, y + 0.3, pz + 1.09, 0.77, 0.34, 0.6, clay, 5);
    }
    box(x + 0.12, y + 5.04, z, 3.61, 1.02, 1.67, clay, -0.13, 0, 0.09);
    box(x - 0.17, y + 5.66, z, 3.22, 0.42, 1.82, sand, -0.09, 0, 0.08);
    cone(x + 0.65, y + 5.95, z, 0.86, 0.44, 0.4, 0xffaf65, 5);
  }

  return { cabin, beacon, mill, spire, arch };
}
