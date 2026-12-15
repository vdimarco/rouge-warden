// One perspective scene shared by the whole journey. No rendering loop runs
// while the player is reading a cover. The scroll position is the clock.
import * as T from '/fish/lib/three.module.min.js';
import { makeTraveler } from './travelers.js';
import { makeGate, sprite } from './portals.js';
import { randomStream } from './routes.js';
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
        city: { value: 0 },
        deep: { value: 0 },
        shade: { value: new T.Color() },
        zenith: { value: new T.Color() },
        horizon: { value: new T.Color() },
        sun: { value: new T.Color() },
      },
      vertexShader: `varying vec3 ray;
  void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 ray;
  uniform vec3 zenith,horizon,sun,shade;uniform float deep,city;
  void main(){
    vec3 d=normalize(ray);
    float light=length(d-normalize(vec3(mix(-.32,-.03,city),.27,-1.)));
    vec3 color=mix(horizon,zenith,smoothstep(.0,.59,d.y));
    if(deep>.5){
      float angle=d.x/(.98+d.y*.5);
      float ray=.65+.22*sin(angle*31.)+.13*cos(angle*59.);
      color=mix(shade,horizon,ray*smoothstep(-.56,.72,d.y));
    }else{
    color=mix(color,sun,.52*exp(-light*5.4));
    color=mix(color,sun,1.-smoothstep(.06+.038*city,.062+.038*city,light));
    }
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
  }`,
    }),
  );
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
    ribbons.push((plane, bank, vehicle) => {
      mesh.visible = plane.visible && ['plane', 'rocket', 'boat', 'car'].includes(vehicle);
      if (!mesh.visible) return;
      const boat = vehicle === 'boat',
        car = vehicle === 'car',
        rocket = vehicle === 'rocket';
      p.set(
        side * (rocket ? 0.94 : boat ? 0.82 : car ? 1.12 : 1.93),
        car ? -0.15 : boat ? -0.26 : rocket ? 0 : 0.19,
        rocket || boat || car ? 1.24 : 0.24,
      ).applyMatrix4(plane.matrixWorld);
      mesh.material.color.setHex(rocket ? 0x92faff : car ? 0xff4567 : 0xfff9d8);
      mesh.material.opacity = car ? 0.72 : 0.55;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1),
          x = p.x + t * (side * (boat ? 1.76 : 0.8) + bank * 2.4),
          y = p.y - (car || boat ? 0 : t * (0.86 + t * 0.73));
        const a = (boat ? 0.26 : rocket ? 0.12 : car ? 0.08 : 0.05) * (1 - t) * plane.scale.x;
        coords.setXYZ(2 * i, x - a, y, p.z + t * 5.4);
        coords.setXYZ(2 * i + 1, x + a, y, p.z + t * 5.4);
      }
      coords.needsUpdate = true;
    });
  }
  return (plane, bank, vehicle) => {
    plane.updateMatrixWorld();
    for (const ribbon of ribbons) ribbon(plane, bank, vehicle);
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
  const trail = wake(stage);
  stage.add(sky, land, light, new T.HemisphereLight(0xfff5ec, 0xc5ddff, 1.84));
  const star = starGeometry(),
    spark = new T.Object3D();
  const travelers = new Map(),
    gates = new Map();
  const particle = new T.InstancedMesh(new T.OctahedronGeometry(1), basic(0xffffff), 128);
  const burst = new T.InstancedMesh(new T.OctahedronGeometry(1), basic(0xfff3a8), 60);
  for (const mesh of [particle, burst]) {
    mesh.frustumCulled = false;
    stage.add(mesh);
  }
  const prizeShapes = [
    star,
    new T.OctahedronGeometry(),
    new T.IcosahedronGeometry(1, 1),
    new T.TorusGeometry(0.9, 0.2, 5, 14),
  ];
  const prizePaint = new T.MeshStandardMaterial({ roughness: 0.35, flatShading: true });
  const tokens = Array.from({ length: 4 }, () => {
    const gem = new T.Mesh(star, prizePaint);
    stage.add(gem);
    return { at: 0, gem };
  });
  let world, key, aspect, oldSize, traveler, portal, dust;
  function prepare(plan) {
    world = route(plan);
    const { vehicle, gate, theme } = world;
    const rand = randomStream(world.seed ^ 0x1275);
    if (traveler) stage.remove(traveler.model);
    if (portal) stage.remove(portal.gate);
    if (!travelers.has(vehicle)) {
      const obj =
        vehicle === 'plane'
          ? makePlane(T)
          : ['orb', 'butterfly'].includes(vehicle)
            ? sprite(T, vehicle, star)
            : makeTraveler(T, vehicle);
      obj.base = -new T.Box3().setFromObject(obj.model, true).min.y;
      travelers.set(vehicle, obj);
    }
    if (!gates.has(gate)) gates.set(gate, makeGate(T, gate, star));
    traveler = travelers.get(vehicle);
    portal = gates.get(gate);
    stage.add(traveler.model, portal.gate);
    land.geometry.dispose();
    land.geometry = landscape(T, world);
    stage.fog = new T.FogExp2(
      world.horizon,
      { orbit: 0.0038, tunnel: 0.006, reef: 0.028, forest: 0.019, city: 0.015 }[theme] || 0.0138,
    );
    const u = sky.material.uniforms;
    u.deep.value = theme === 'reef' ? 1 : 0;
    u.city.value = theme === 'city' ? 1 : 0;
    u.shade.value.setHex(world.water);
    u.zenith.value.setHex(world.sky);
    u.horizon.value.setHex(world.horizon);
    u.sun.value.setHex(world.sun);
    const loot =
      theme === 'reef' ? 2 : theme === 'lake' && vehicle === 'plane' ? 0 : Math.floor(rand() * 4);
    const n = 2 + Math.floor(rand() * 3);
    const hue = loot === 2 ? 0xffffff : loot === 0 ? 0xffda35 : plan.accent;
    prizePaint.color.setHex(hue);
    prizePaint.emissive.copy(prizePaint.color).multiplyScalar(0.45);
    for (const [j, item] of tokens.entries()) {
      item.gem.geometry = prizeShapes[loot];
      item.at = j < n ? 17 + (j * 28) / (n - 1) + rand() * 3 : 0;
    }
    dust = Array.from({ length: 128 }, () => ({
      x: (rand() - 0.5) * 36,
      y: rand() * 19,
      z: rand() * 86 - 7,
      u: rand(),
      k: rand(),
    }));
    particle.material.color.setHex(
      {
        night: 0xffca5a,
        reef: 0x9cffff,
        forest: 0xffcc36,
        city: 0x8ceaef,
        canyon: 0xffd595,
        ruins: 0xffaaaa,
      }[theme] || 0xfffeec,
    );
    key = plan;
  }
  function draw(plan, t, w, h) {
    if (!w || !h || gl.isContextLost()) return;
    if (plan !== key) prepare(plan);
    if (oldSize !== w + ':' + h) {
      oldSize = w + ':' + h;
      aspect = w / h;
      const dpr = min(window.devicePixelRatio || 1, 1.65, Math.sqrt(1050000 / (w * h)));
      renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false);
      camera.aspect = aspect;
      camera.fov = aspect < 1 ? 77 : 61;
      camera.updateProjectionMatrix();
    }
    const { model, spin } = traveler;
    const { path, vehicle, theme, move, phase, sign, speed } = world;
    const car = vehicle === 'car',
      boat = vehicle === 'boat',
      ground = car || boat;
    const stationary = vehicle === 'balloon',
      wing = vehicle === 'butterfly';
    const time = (t - 0.17) / 0.7;
    const s = 54.6 * (time + speed * time * (1 - time));
    const approach = ease(30, 52, s),
      depart = ease(38, 49, s);
    const enter = 1 - ease(-8, 9, s),
      u = ease(0, 40, s);
    const roll = sin(s * 0.151 + phase) * sign * (1 - approach);
    const curve = sin(u * PI);
    const narrow = min(1, aspect * 1.65);
    const depth = s + 6.5;
    const zoom = move === 'chase' ? 1 + 0.21 * curve : move === 'coast' ? 1 - 0.11 * curve : 1;
    const factor = stationary ? 0.77 : vehicle === 'orb' ? 0.84 : 1;
    const scale =
      min(1.13, (aspect < 1 ? 1.57 : 1.06) * aspect) *
      (1 + (factor - 1) * min(1, aspect)) *
      zoom *
      (1 - 0.88 * depart);
    function altitude(d) {
      let level = 3.65 + 0.49 * cos(d * 0.219 + phase);
      if (move === 'climb') level += 2.65 * ease(10, 38, d) - 1;
      if (move === 'swoop') level += 1.76 * cos(d * 0.141);
      if (move === 'dive') level += 3.5 - 4.6 * ease(6, 31, d);
      if (stationary) level += 1.2;
      if (wing) level += 0.72 * sin(d * 0.5);
      if (vehicle === 'orb') level += 0.94 * Math.abs(sin(0.27 * d + phase));
      if (boat) level = 0.33 * scale + 0.035 * sin(d * 1.3);
      if (car) level = 0.015 + traveler.base * scale;
      return level + (6.2 - level) * ease(36, 54, d);
    }
    const y = altitude(depth);
    const wide = move === 'coast' || move === 'dive';
    const shoulder =
      (wide ? 3.22 : move === 'slalom' ? 1.48 : 1.12) *
      narrow *
      (move === 'coast' ? sign * curve : roll * curve);
    const lift =
      move === 'climb'
        ? 3.65 * curve
        : move === 'swoop'
          ? 1.38 * sin(u * 2 * PI)
          : move === 'dive'
            ? 2.7 * (1 - u)
            : move === 'chase'
              ? -0.7 * curve
              : 0;
    const height = (2.16 + lift) * (1 - approach);
    const cameraX = path(s) + shoulder;
    const aim = path(depth) + 0.28 * (path(depth + 3) - path(depth)) * (1 - approach);
    const dx = aim - cameraX;
    camera.position.set(cameraX, y + height, -s);
    const pitch =
      -Math.atan2(height, Math.hypot(6.5, dx)) +
      (theme === 'city' || theme === 'clouds' ? 0.125 : 0.155) * (1 - approach);
    camera.rotation.set(
      pitch,
      -Math.atan2(dx, 6.5),
      roll * (move === 'slalom' ? 0.16 : move === 'chase' ? 0.09 : 0.033),
      'YXZ',
    );
    sky.position.copy(camera.position);
    const lateral = enter * sign * min(2.28, aspect * 2.8);
    model.position.set(
      path(depth) + lateral,
      y + (ground ? 0 : enter * (move === 'climb' ? -1.05 : 1.18)),
      -depth,
    );
    const tilt =
      roll * (car ? 0.018 : boat ? 0.09 : stationary ? 0.11 : 0.39) +
      enter * (ground ? 0.04 : 0.34) * sign;
    const yaw = -Math.atan2(path(depth + 2) - path(depth - 2), 4);
    const bob = boat ? 0.033 * sin(depth * 0.99) : car ? 0 : 0.08 * sin(depth * 0.29 + phase);
    model.rotation.set(bob + (wing ? 0.43 : 0) + 0.11 * depart, yaw + enter * 0.44 * sign, tilt, 'YXZ');
    model.scale.setScalar(scale);
    model.visible = depth < 55;
    spin(vehicle === 'plane' ? t * 5 : t);
    trail(model, tilt, vehicle);
    portal.pose(plan, t, ease(0.25 + 0.045 * world.weather, 0.56, t));
    const fast = theme === 'tunnel' || theme === 'orbit' || theme === 'city';
    const snow = theme === 'ice',
      bubble = theme === 'reef';
    let i = 0;
    for (const p of dust) {
      let py = p.y - 2;
      if (bubble) py = ((p.y + t * (4 + 12 * p.u)) % 19) - 2;
      if (snow) py = ((p.y + (1 - t) * 11) % 19) - 2;
      if (theme === 'city') py = ((p.y + (1 - t) * 39) % 19) - 2;
      const px = p.x + 0.61 * sin(phase + p.u * PI + t * 8);
      const size = (0.016 + p.k * 0.053) * (1 - approach) * (0.84 + 0.16 * sin(t * 13 + 45 * p.u));
      spark.position.set(px, py, -p.z);
      spark.scale.set(size, theme === 'city' ? size * 6 : size, fast ? size * 7 : size);
      spark.rotation.set(t * 7, t * 2, 0);
      spark.updateMatrix();
      particle.setMatrixAt(i++, spark.matrix);
    }
    particle.instanceMatrix.needsUpdate = true;
    let count = 0;
    for (const { at, gem } of tokens) {
      const dx = depth - at;
      gem.position.set(path(at), altitude(at), -at);
      gem.visible = dx < 0;
      if (at === 0) {
        gem.visible = false;
        continue;
      }
      gem.scale.setScalar((gem.geometry === star ? 0.65 : 0.48) * (1 - ease(-2, 0, dx)));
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
