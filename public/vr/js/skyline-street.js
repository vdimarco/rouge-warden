// The avenue is six streams of traffic on a continuous loop. Each lane has its
// own speed and fixed gaps so cars can pass in adjacent lanes without piling up.
import * as T from "three";

const carCount = 22,
  streamLength = 462,
  block = 96;
const asphalt = 0x211c36,
  glass = 0x393858,
  tire = 0x110f22,
  chrome = 0xaca5b5;
const paint = -1;
const palette = [0x303452, 0x737b99, 0x3b6083, 0xc54e4a, 0xefe3d7, 0x35304a, 0x747486, 0x366667];

// Build each complete silhouette once, with paint masks for per-instance liveries.
// The windshield slopes, roof and beltline pick up the last warm light of the day.
function model() {
  const points = [],
    colors = [],
    indices = [];
  const color = new T.Color();
  function face(tint, shade, a, b, c, d, highlight = 1) {
    const n = points.length / 3;
    if (tint === paint) color.setRGB(-1, -1, -1);
    else color.setHex(tint);
    const vertices = d ? [a, b, c, d] : [a, b, c];
    vertices.forEach((point, i) => {
      const gain = i < 2 ? shade : shade * highlight;
      points.push(...point);
      colors.push(color.r * gain, color.g * gain, color.b * gain);
    });
    indices.push(n, n + 1, n + 2);
    if (d) indices.push(n + 2, n + 3, n);
  }
  function box(x, y, z, width, height, depth, tint, glow = false) {
    const a = x - width / 2,
      b = x + width / 2,
      l = z - depth / 2,
      r = z + depth / 2;
    const top = y + height;
    face(tint, 1, [a, top, l], [a, top, r], [b, top, r], [b, top, l]);
    face(tint, glow ? 1 : 0.65, [a, y, r], [b, y, r], [b, top, r], [a, top, r]);
    face(tint, glow ? 1 : 0.76, [a, y, l], [b, y, l], [b, top, l], [a, top, l]);
    for (const j of [a, b]) face(tint, glow ? 1 : 0.84, [j, y, l], [j, y, r], [j, top, r], [j, top, l]);
    if (glow) face(tint, 1, [a, y, l], [a, y, r], [b, y, r], [b, y, l]);
  }
  function finish() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    return geometry;
  }
  return { face, box, finish };
}

function vehicle(kind) {
  const { box, face, finish } = model();
  const bus = kind === "bus",
    cab = kind === "taxi";
  const w = bus ? 1.14 : 0.92,
    l = bus ? 4.95 : 2.22,
    sill = bus ? 1.25 : 0.91;
  const top = bus ? 2.98 : 1.49,
    roof = bus ? 1.1 : 0.72;
  const front = bus ? -4.88 : -1.41,
    rear = bus ? 4.88 : 1.68;
  const rake = bus ? 0.13 : 0.71;
  box(0, 0.18, 0, 2 * w - 0.11, 0.27, 2 * l - 0.12, asphalt);
  box(0, 0.37, 0, 2 * w, sill - 0.37, 2 * l, paint);
  box(0, top, (front + rear) / 2, 2 * roof, 0.075, rear - front - 2 * rake, paint);
  face(
    0x795d78,
    0.52,
    [-w, sill, front],
    [w, sill, front],
    [roof, top, front + rake],
    [-roof, top, front + rake],
    3.5,
  );
  face(
    0x625680,
    0.52,
    [-w, sill, rear],
    [w, sill, rear],
    [roof, top, rear - rake],
    [-roof, top, rear - rake],
    3.15,
  );
  for (const s of [-1, 1]) {
    const side = s * w,
      edge = s * roof,
      stripe = bus ? 0.23 : 0.085;
    face(
      glass,
      0.61,
      [side, sill, front],
      [side, sill, rear],
      [edge, top, rear - rake],
      [edge, top, front + rake],
      2.4,
    );
    for (let j = 0, spans = bus ? 7 : 2; j <= spans; j++) {
      const start = front + ((rear - front - stripe) * j) / spans;
      const end = front + rake + ((rear - front - 2 * rake - stripe) * j) / spans;
      face(
        paint,
        0.91,
        [side * 1.007, sill, start],
        [side * 1.007, sill, start + stripe],
        [edge * 1.007, top, end + stripe],
        [edge * 1.007, top, end],
      );
    }
    for (const z of [-l * 0.64, l * 0.64]) {
      const x = side * 1.025,
        r = bus ? 0.44 : 0.335;
      for (let j = 0; j < 8; j++) {
        const a = (Math.PI * j) / 4,
          b = a + Math.PI / 4;
        const ay = r * (1 + Math.sin(a)),
          by = r * (1 + Math.sin(b)),
          az = z + r * Math.cos(a),
          bz = z + r * Math.cos(b);
        if (ay < 0.4 || by < 0.4) face(tire, 1, [x, ay, az], [x, by, bz], [x * 0.77, by, bz], [x * 0.77, ay, az]);
        face(tire, 1, [x, ay, az], [x, by, bz], [x, r, z]);
      }
      const cap = x * 1.012,
        m = 0.47 * r;
      face(chrome, 0.72, [cap, r + m, z], [cap, r, z - m], [cap, r - m, z], [cap, r, z + m]);
    }
    if (!bus) {
      box(side * 1.07, sill, -0.99, 0.21, 0.108, 0.17, paint);
      if (cab) {
        const edge = side * 1.007;
        face(asphalt, 1, [edge, 0.75, -1.23], [edge, 0.75, 1.35], [edge, 0.84, 1.35], [edge, 0.84, -1.23]);
      }
    }
    box(0.7 * side, sill - 0.26, -l, 0.48, 0.18, 0.08, 0xfff8d5, true);
    box(0.7 * side, sill - 0.24, l, 0.46, 0.18, 0.08, 0xff333e, true);
  }
  box(0, 0.49, l + 0.02, 0.4, 0.135, 0.06, 0xffd690, true);
  box(0, 0.45, -l - 0.01, 0.83, 0.21, 0.04, asphalt);
  if (!cab && !bus)
    face(
      glass,
      0.92,
      [-0.52, top + 0.083, -0.53],
      [0.52, top + 0.083, -0.53],
      [0.52, top + 0.083, 0.18],
      [-0.52, top + 0.083, 0.18],
      1.41,
    );
  if (cab) box(0, top + 0.07, 0.04, 0.78, 0.23, 0.29, 0xffe9a1, true);
  if (bus) {
    box(0, top + 0.07, 1.9, 1.72, 0.26, 3.1, chrome);
    box(0, top + 0.09, -2.7, 0.98, 0.14, 0.84, asphalt);
    box(0, top - 0.41, -l + 0.01, 1.56, 0.22, 0.18, 0xffaf44, true);
    box(0, 0.91, 0, 2 * w + 0.05, 0.18, 2 * l + 0.05, 0x40bfce);
  }
  return { geometry: finish(), length: l, width: w };
}

function lamp() {
  const { box, finish } = model();
  box(0, 0, 0, 0.3, 0.68, 0.3, asphalt);
  box(0, 0.5, 0, 0.118, 6.14, 0.118, 0x534358);
  box(-0.76, 6.54, 0, 1.6, 0.11, 0.16, 0x564859);
  box(-1.65, 6.54, 0, 0.92, 0.18, 0.48, asphalt);
  box(-1.65, 6.38, 0, 0.78, 0.16, 0.42, 0xffdb91, true);
  return finish();
}

const vertex = /* glsl */ `
  varying vec3 tint;
  void main(){
    vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
    vec3 rgb=color.r<0.?-color*instanceColor:color;
    float d=distance(p.xyz,cameraPosition);
    tint=mix(rgb+vec3(.045,.03,.08),vec3(.5,.31,.46),.72*smoothstep(45.,410.,d));
    gl_Position=projectionMatrix*viewMatrix*p;
  }`;

// A single road-facing quad per vehicle holds the contact shadow, twin beams
// and short red reflections. The same batch draws the streetlights' pools.
const pools = /* glsl */ `
  varying vec2 local;
  varying vec3 size;
  void main(){
    float x=abs(local.x), z=local.y;
    if(size.z>0.){
      float a=max(0.,1.-length(local));
      gl_FragColor=vec4(1.,.61,.22,.58*a*a);
    }else{
      float l=size.y;
      float ahead=max(0.,-z-l);
      float beam=abs(x-size.x*.7)/(.37+.17*ahead);
      float shape=1.-smoothstep(.0,1.,beam);
      float light=shape*max(0.,1.-ahead*.145);
      float occlusion=1.-smoothstep(0.,.78,max(x-size.x,abs(z)-l));
      float rear=max(0.,z-l);
      float red=max(0.,1.-rear*.38)*(1.-smoothstep(.0,.56,abs(x-size.x*.7)));
      vec3 hue=z < 0.? vec3(1.,.87,.61):vec3(1.,.05,.09);
      float energy= smoothstep(l-.03,l+.13,abs(z))*(z<0.?.62*light*light:.5*red*red);
      float shade=.86*occlusion*(1.-energy);
      float alpha=energy+shade;
      gl_FragColor=vec4((energy*hue+shade*vec3(.055,.032,.119))/max(.001,alpha),alpha);
    }
  }`;

export function createStreet(scene) {
  const solid = new T.ShaderMaterial({
    vertexShader: vertex,
    vertexColors: true,
    side: T.DoubleSide,
    fragmentShader: `varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}`,
  });
  function batch(geometry, count, material = solid) {
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  }
  const stream = [];
  let seed = 348;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const types = ["sedan", "taxi", "bus"].map(vehicle);
  for (const side of [-1, 1]) {
    for (let lane = 0; lane < 3; lane++) {
      const speed = -side * (15.2 - lane * 2.8 + random() * 1.6);
      const shift = random() * streamLength;
      for (let j = 0; j < carCount; j++) {
        const phase = shift + ((j + random() * 0.44) * streamLength) / carCount;
        const kind = lane === 2 && j % 10 === 4 ? 2 : random() < 0.28 ? 1 : 0;
        const color =
          kind === 2 ? 0xe0dbec : kind === 1 ? 0xffac22 : palette[Math.floor(random() * palette.length)];
        stream.push({ phase, speed, side, x: side * (1.7 + 3.4 * lane), type: types[kind], color });
      }
    }
  }
  const lights = batch(lamp(), 48);
  const glow = batch(
    new T.PlaneGeometry(),
    stream.length + lights.count,
    new T.ShaderMaterial({
      transparent: true,
      forceSinglePass: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      vertexShader: `
     varying vec2 local;
     varying vec3 size;
     void main(){
       size=instanceColor;
       local=position.xy;
       if(size.z>0.)local*=2.;
       else local=vec2(local.x*5.,local.y*(size.y*2.+10.)-2.);
       gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(local.x,0.,local.y,1.);
     }`,
      fragmentShader: pools,
      side: T.DoubleSide,
    }),
  );
  const mat = new T.Matrix4(),
    tint = new T.Color();
  for (const type of types) {
    const cars = stream.filter((c) => c.type === type);
    type.mesh = batch(type.geometry, cars.length);
    cars.forEach((car, i) => {
      car.index = i;
      type.mesh.setColorAt(i, tint.setHex(car.color));
    });
  }
  stream.forEach(({ type }, i) => glow.setColorAt(i, tint.setRGB(type.width, type.length, 0)));
  for (let i = 0; i < lights.count; i++) {
    lights.setColorAt(i, tint.setHex(0xffffff));
    glow.setColorAt(i + stream.length, tint.setRGB(0, 0, 1));
  }
  return function update(playerZ, time) {
    const origin = playerZ + 55;
    for (let i = 0; i < stream.length; i++) {
      const { x, side, phase, speed, type, index } = stream[i];
      const z = origin - T.MathUtils.euclideanModulo(origin - phase - time * speed, streamLength);
      type.mesh.setMatrixAt(index, mat.makeScale(side, 1, side).setPosition(x, 0, z));
      glow.setMatrixAt(i, mat.setPosition(x, 0.028, z));
    }
    let count = 0;
    const first = Math.floor(-origin / block);
    for (let b = first; b < first + 6; b++) {
      const bridge = T.MathUtils.euclideanModulo(b, 14);
      const curb = bridge === 4 || bridge === 5 ? 10.9 : 11.5;
      for (let j = 0; j < 4; j++) {
        const z = -b * block - 19.5 - j * 22;
        for (let side = -1; side <= 1; side += 2) {
          lights.setMatrixAt(count, mat.makeScale(side, 1, side).setPosition(side * curb, 0, z));
          glow.setMatrixAt(
            stream.length + count,
            mat.makeScale(4.8, 1, 7.1).setPosition(side * (curb - 1.65), 0.02, z),
          );
          count++;
        }
      }
    }
    for (const type of types) type.mesh.instanceMatrix.needsUpdate = true;
    lights.instanceMatrix.needsUpdate = true;
    glow.instanceMatrix.needsUpdate = true;
  };
}
