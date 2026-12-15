const { PI, sin, cos } = Math;
// Thick beveled frames around a transparent aperture. The hole writes alpha
// and depth, showing the actual next cover behind the scene.
export function makeGate(T, shape, star) {
  const gate = new T.Group(),
    outline = new T.Shape();
  function regular(n, r, offset, inner) {
    for (let i = 0; i < n; i++) {
      const theta = (i * 2 * PI) / n + offset,
        radius = i % 2 && inner ? inner : r;
      outline[i ? 'lineTo' : 'moveTo'](sin(theta) * radius, cos(theta) * radius);
    }
  }
  switch (shape) {
    case 'star':
      regular(10, 5.6, 0, 3.48);
      break;
    case 'diamond':
      regular(4, 5.4, 0);
      break;
    case 'square':
      regular(4, 5.6, PI / 4);
      break;
    case 'hex':
      regular(6, 5, PI / 6);
      break;
    case 'arch':
      outline.moveTo(-3.8, -4.9);
      outline.lineTo(-3.8, 0.66);
      outline.absarc(0, 0.66, 3.8, PI, 0, true);
      outline.lineTo(3.8, -4.9);
      break;
    default:
      regular(56, 4.54, 0);
  }
  outline.closePath();
  const pane = new T.ShaderMaterial({
    vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'void main(){gl_FragColor=vec4(0.);}',
    blending: T.NoBlending,
    side: T.DoubleSide,
  });
  const glass = new T.Mesh(new T.ShapeGeometry(outline), pane);
  gate.add(glass);
  const trim = new T.MeshStandardMaterial({ flatShading: true, roughness: 0.26, metalness: 0.08 });
  const light = new T.MeshBasicMaterial({ color: 0xfff7b2 });
  const points = outline.getPoints(16);
  function hoop(inner, outer, mat, depth) {
    const border = new T.Shape(points.map((p) => p.clone().multiplyScalar(outer)));
    border.holes.push(new T.Path(points.map((p) => p.clone().multiplyScalar(inner)).reverse()));
    const mesh = new T.Mesh(
      new T.ExtrudeGeometry(border, { depth, bevelSegments: 1, bevelThickness: 0.035, bevelSize: 0.04 }),
      mat,
    );
    gate.add(mesh);
  }
  hoop(1, 1.115, trim, 0.22);
  hoop(0.994, 1.01, light, 0.26);
  hoop(1.11, 1.115, light, 0.21);
  const n = shape === 'star' ? 5 : shape === 'hex' ? 6 : shape === 'ring' ? 12 : 8;
  const jewel = new T.OctahedronGeometry(0.28);
  for (let i = 0; i < n; i++) {
    const p = outline.getPointAt(i / n);
    const mesh = new T.Mesh(i % 3 === 0 && shape === 'ring' ? star : jewel, light);
    if (mesh.geometry === star) mesh.scale.setScalar(0.56);
    mesh.position.set(p.x * 1.057, p.y * 1.057, 0.36);
    gate.add(mesh);
  }
  gate.position.set(0, 6.2, -55);
  function pose(plan, t, u) {
    trim.color.setHex(plan.accent);
    trim.emissive.copy(trim.color).multiplyScalar(0.28);
    gate.scale.setScalar(Math.max(0.001, u));
    gate.visible = u > 0.015;
    const turn =
      plan.gate === 'arch' ? 0 : plan.gate === 'ring' ? t * 1.42 : (1 - u) * 1.44 + 0.11 * sin(t * 8);
    gate.rotation.z = turn * plan.sign;
  }
  return { gate, pose };
}

export function sprite(T, vehicle, star) {
  const model = new T.Group();
  const basic = (color) => new T.MeshBasicMaterial({ color, side: T.DoubleSide });
  const lit = (color) =>
    new T.MeshStandardMaterial({ color, roughness: 0.55, flatShading: true, side: T.DoubleSide });
  function mesh(parent, g, m) {
    const obj = new T.Mesh(g, m);
    parent.add(obj);
    return obj;
  }
  if (vehicle === 'orb') {
    const core = mesh(model, new T.IcosahedronGeometry(1.04, 1), lit(0x31349b));
    mesh(model, new T.TorusGeometry(1.04, 0.075, 6, 24), basic(0x52ffff));
    const ring = mesh(model, new T.TorusGeometry(1.46, 0.095, 6, 24), lit(0xffb634));
    const gem = mesh(model, star, basic(0xffe774));
    gem.scale.setScalar(0.63);
    gem.position.z = 1;
    for (let i = 0; i < 4; i++) {
      const side = i * PI * 0.5;
      mesh(ring, new T.OctahedronGeometry(0.21), basic(0xfcfda6)).position.set(
        1.46 * cos(side),
        1.46 * sin(side),
        0,
      );
    }
    return {
      model,
      spin(t) {
        ring.rotation.set(0.42 * sin(t * 19), t * 10, t * 3);
        gem.rotation.z = -t * 4;
        core.rotation.y = t * 6;
      },
    };
  }
  const ink = basic(0x421755),
    fire = basic(0xff7340),
    gold = basic(0xffdf63),
    wings = [];
  const body = mesh(model, new T.IcosahedronGeometry(1, 1), ink);
  body.scale.set(0.13, 0.16, 0.98);
  const dot = new T.OctahedronGeometry(1);
  for (const side of [-1, 1]) {
    const wing = new T.Group();
    wings.push(wing);
    model.add(wing);
    wing.scale.x = side;
    for (const polygon of [
      [
        [0.02, 0.02],
        [0.63, -1.1],
        [1.84, -1.37],
        [2.03, -0.78],
        [1.65, 0.09],
        [0.75, 0.34],
      ],
      [
        [0.03, 0.14],
        [1.3, -0.02],
        [1.53, 0.61],
        [1.16, 1.17],
        [0.64, 1.33],
        [0.23, 0.85],
      ],
    ]) {
      const shape = new T.Shape(polygon.map(([x, z]) => new T.Vector2(x, z)));
      const panel = new T.ShapeGeometry(shape);
      panel.rotateX(PI / 2);
      for (const [scale, material, y] of [
        [1, ink, 0],
        [0.84, fire, 0.034],
        [0.62, gold, 0.06],
      ]) {
        const blade = mesh(wing, panel, material);
        blade.scale.setScalar(scale);
        blade.position.set((1 - scale) * 0.56, y, 0);
      }
    }
    for (const [x, z] of [
      [1.63, -1.14],
      [1.8, -0.71],
      [1.56, -0.35],
      [1.2, 0.65],
      [0.94, 0.91],
    ]) {
      const spot = mesh(wing, dot, basic(0xfffcde));
      spot.position.set(x, 0.065, z);
      spot.scale.set(0.09, 0.049, 0.09);
    }
  }
  return {
    model,
    spin(t) {
      for (let i = 0; i < 2; i++) wings[i].rotation.z = (i ? 1 : -1) * (0.41 + 0.53 * sin(t * 48));
    },
  };
}
