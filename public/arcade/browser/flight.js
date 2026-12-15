// One perspective scene shared by the whole journey. No rendering loop runs
// while the player is reading a cover. The scroll position is the clock.
import * as T from '/fish/lib/three.module.min.js';
import { makePlane } from './seaplane.js';
import { route, landscape } from './islands.js';
const { PI, sin, cos, min, max } = Math;
function ease(a, b, x) {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
const basic = (c) => new T.MeshBasicMaterial({ color: c, fog: false });
function starGeometry() {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * PI) / 5,
      r = i % 2 ? 0.49 : 1;
    shape[i ? 'lineTo' : 'moveTo'](sin(a) * r, cos(a) * r);
  }
  shape.closePath();
  return new T.ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelSegments: 1,
    bevelThickness: 0.11,
    bevelSize: 0.087,
  });
}
function skyDome() {
  return new T.Mesh(
    new T.SphereGeometry(190, 24, 18),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        zenith: { value: new T.Color() },
        horizon: { value: new T.Color() },
        sun: { value: new T.Color() },
      },
      vertexShader: `varying vec3 ray;
  void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 ray;
  uniform vec3 zenith,horizon,sun;
  void main(){
    vec3 d=normalize(ray);
    float light=length(d-normalize(vec3(-.32,.28,-1.)));
    vec3 color=mix(horizon,zenith,smoothstep(.0,.59,d.y));
    color=mix(color,sun,.52*exp(-light*5.4));
    color=mix(color,sun,1.-smoothstep(.060,.062,light));
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
  }`,
    }),
  );
}
function gate(scene, star) {
  const ring = new T.Group();
  ring.position.set(0, 6.2, -55);
  scene.add(ring);
  const metal = new T.MeshStandardMaterial({
    color: 0xffaf17,
    roughness: 0.37,
    metalness: 0.08,
    emissive: 0x77320a,
    flatShading: true,
  });
  const band = (radius, tube, material) =>
    ring.add(new T.Mesh(new T.TorusGeometry(radius, tube, 8, 48), material));
  band(4.75, 0.25, metal);
  band(4.48, 0.068, basic(0xfffaa9));
  band(5.08, 0.074, basic(0xffb12c));
  const gem = new T.OctahedronGeometry(1);
  const cyan = basic(0xb4ffff);
  for (let i = 0; i < 16; i++) {
    const a = (PI * i) / 8,
      jewel = new T.Mesh(i % 4 === 0 ? star : gem, i % 4 === 0 ? metal : cyan);
    jewel.position.set(4.78 * sin(a), 4.78 * cos(a), 0.23);
    jewel.scale.setScalar(i % 4 === 0 ? 0.65 : 0.26);
    jewel.rotation.z = -a;
    ring.add(jewel);
  }
  // The hole writes zero alpha with depth, so the actual next cover is
  // visible through the ring. The plane can pass behind that surface.
  const windowPane = new T.Mesh(
    new T.CircleGeometry(4.54, 64),
    new T.ShaderMaterial({
      vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'void main(){gl_FragColor=vec4(0.);}',
      blending: T.NoBlending,
    }),
  );
  ring.add(windowPane);
  return ring;
}
function wake(scene) {
  const ribbons = [];
  for (const side of [-1, 1]) {
    const count = 14,
      coords = new T.BufferAttribute(new Float32Array(6 * count), 3),
      indices = [];
    const geom = new T.BufferGeometry();
    for (let i = 0; i < count - 1; i++) {
      const a = 2 * i;
      indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    geom.setAttribute('position', coords);
    geom.setIndex(indices);
    const mesh = new T.Mesh(
      geom,
      new T.MeshBasicMaterial({
        color: 0xfff9d8,
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    mesh.frustumCulled = false;
    scene.add(mesh);
    const p = new T.Vector3();
    ribbons.push((plane, bank) => {
      p.set(side * 1.93, 0.19, 0.24).applyMatrix4(plane.matrixWorld);
      mesh.visible = plane.visible;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1),
          x = p.x + t * (side * 0.8 + bank * 2.4),
          y = p.y - t * (0.86 + t * 0.73);
        const a = 0.05 * (1 - t) * plane.scale.x;
        coords.setXYZ(2 * i, x - a, y, p.z + t * 5.4);
        coords.setXYZ(2 * i + 1, x + a, y, p.z + t * 5.4);
      }
      coords.needsUpdate = true;
    });
  }
  return (plane, bank) => {
    plane.updateMatrixWorld();
    for (const ribbon of ribbons) ribbon(plane, bank);
  };
}

export function createFlight(canvas, gl) {
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.setClearColor(0, 0);
  const stage = new T.Scene(),
    camera = new T.PerspectiveCamera(60, 1, 0.09, 220);
  const sky = skyDome();
  sky.renderOrder = -1;
  const land = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  const light = new T.DirectionalLight(0xffedcc, 2.22);
  light.position.set(-6, 10, 4);
  const { model, spin } = makePlane(T);
  const trail = wake(stage);
  stage.add(sky, land, light, new T.HemisphereLight(0xfff5ec, 0xc5ddff, 1.84), model);
  const star = starGeometry();
  const ring = gate(stage, star);
  const gold = new T.MeshStandardMaterial({
    color: 0xffdc35,
    emissive: 0xe28200,
    roughness: 0.45,
    flatShading: true,
  });
  const tokens = [19, 33, 46].map((at) => {
    const gem = new T.Mesh(star, gold);
    stage.add(gem);
    return { at, gem };
  });
  const burst = new T.InstancedMesh(new T.OctahedronGeometry(1), basic(0xfff3a8), tokens.length * 15);
  burst.frustumCulled = false;
  stage.add(burst);
  const spark = new T.Object3D();
  let world, key, aspect, oldSize;
  function draw(id, t, w, h) {
    if (!w || !h || gl.isContextLost()) return;
    if (id !== key) {
      key = id;
      world = route(id);
      land.geometry.dispose();
      land.geometry = landscape(T, world);
      stage.fog = new T.FogExp2(world.horizon, 0.0138);
      const u = sky.material.uniforms;
      u.zenith.value.setHex(world.sky);
      u.horizon.value.setHex(world.horizon);
      u.sun.value.setHex(world.sun);
    }
    if (oldSize !== w + ':' + h) {
      oldSize = w + ':' + h;
      aspect = w / h;
      const dpr = min(window.devicePixelRatio || 1, 1.65, Math.sqrt(1050000 / (w * h)));
      renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false);
      camera.aspect = aspect;
      camera.fov = aspect < 1 ? 77 : 61;
      camera.updateProjectionMatrix();
    }
    const path = world.path;
    const s = (t - 0.17) * 78;
    const approach = ease(30, 52, s);
    const bank = sin(s * 0.149 + 0.3) * (1 - approach) * (world.seed % 2 ? 1 : -1);
    const altitude = (a) => 3.5 + 0.7 * cos(a * 0.24) + 2.8 * ease(36, 54, a);
    const depth = s + 6.5;
    const follow = altitude(depth) + 2.08 + 0.12 * sin(s * 0.19);
    camera.position.set(path(s), follow * (1 - approach) + 6.2 * approach, -s);
    const yaw = -Math.atan2(path(s + 10) - path(s), 10) * min(1, 0.72 + 0.28 * aspect);
    camera.rotation.set(-0.155 * (1 - approach), yaw, 0.062 * bank, 'YXZ');
    sky.position.copy(camera.position);
    const enter = 1 - ease(-9, 9, s),
      depart = ease(38, 49, s);
    const planeX = path(depth) + enter * min(3.5, aspect * 3.5);
    model.position.set(planeX, altitude(depth) + enter * 1.65, -depth);
    const tilt = bank * 0.43 + enter * 0.54;
    model.rotation.set(
      0.14 * sin(0.24 * depth) + depart * 0.1,
      -Math.atan2(path(depth + 2) - path(depth - 2), 4) + enter * 0.67,
      tilt,
      'YXZ',
    );
    model.scale.setScalar(
      min(1.19, (aspect < 1 ? 1.46 : 1.04) * aspect) *
        (0.85 + 0.15 * ease(-6, 7, s)) *
        (1 - 0.88 * depart),
    );
    model.visible = depth < 55;
    spin(t * 5);
    trail(model, tilt);
    ring.rotation.z = 0.48 * sin(t * 3.2);
    let count = 0;
    for (const { at, gem } of tokens) {
      const dx = depth - at;
      gem.position.set(path(at), altitude(at), -at);
      gem.visible = dx < 0;
      gem.scale.setScalar(0.72 * (1 - ease(-2, 0, dx)));
      gem.rotation.set(0.08, sin(1.8 * PI * t + at) * 0.86, t * 0.9);
      if (dx < -0.8 || dx > 6) continue;
      const u = (dx + 0.8) / 6.8;
      for (let i = 0; i < 15; i++) {
        const angle = i * 2.4;
        spark.position.copy(gem.position);
        spark.position.x += (1.35 + u * (3.2 + (i % 3))) * cos(angle);
        spark.position.y += (1.12 + u * (2.7 + (i % 3))) * sin(angle);
        spark.position.z -= dx * 0.7;
        spark.scale.set(0.058, 0.15, 0.055).multiplyScalar((1 - u) * 1.24);
        spark.rotation.z = angle + t * 6;
        spark.updateMatrix();
        burst.setMatrixAt(count++, spark.matrix);
      }
    }
    burst.count = count;
    burst.instanceMatrix.needsUpdate = true;
    renderer.render(stage, camera);
  }
  return draw;
}
