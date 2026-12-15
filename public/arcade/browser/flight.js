// One perspective scene shared by the whole journey. No rendering loop runs
// while the player is reading a cover. The scroll position is the clock.
import * as T from '/fish/lib/three.module.min.js';
import { handoff, charmGeometry } from './charms.js';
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
// An expanding field of pixels starts at the catch and runs to the edges.
// The masks are complementary, so each pixel shows exactly one landscape.
// Keep the camera, trail, pickups and portal in the same depth buffer.
const crossing = `
uniform vec2 size;
uniform float ripple, arriving, cut;
uniform vec3 edge;
float aperture() {
  if (ripple <= 0. || ripple >= 1.) return 0.;
  float cell = max(3., floor(min(size.x,size.y)/94.));
  vec2 uv = floor(gl_FragCoord.xy/cell) * cell / size;
  vec2 d = abs(uv - vec2(.5,.44));
  float radial = length(d);
  float metric = cut < .5 ? radial : cut < 1.5 ? (d.x+d.y)*.76 : max(d.x,d.y)*1.25;
  float wave = ripple*.86 - metric;
  if ((wave >= 0.) != (arriving > .5)) discard;
  return 1. - smoothstep(.004,.032,abs(wave));
}
`;
function environment(stage, arriving, size) {
  const uniforms = {
    size: { value: size },
    arriving: { value: arriving ? 1 : 0 },
    ripple: { value: 0 },
    cut: { value: 0 },
    edge: { value: new T.Color() },
    city: { value: 0 },
    deep: { value: 0 },
    density: { value: 0 },
    shade: { value: new T.Color() },
    zenith: { value: new T.Color() },
    horizon: { value: new T.Color() },
    sun: { value: new T.Color() },
  };
  const sky = new T.Mesh(
    new T.SphereGeometry(190, 24, 18),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec3 ray;
  void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        crossing +
        `varying vec3 ray;
  uniform vec3 zenith,horizon,sun,shade;uniform float deep,city;
  void main(){
    float line=aperture();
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
    gl_FragColor=vec4(mix(color,edge,line),1.);
    #include <colorspace_fragment>
  }`,
    }),
  );
  sky.renderOrder = -1;
  const land = new T.Mesh(
    new T.BufferGeometry(),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      uniforms,
      vertexShader: `
      varying vec3 tint;
      varying float depth;
      void main(){
        vec4 pos=modelViewMatrix*vec4(position,1.);
        depth=-pos.z;
        tint=color;
        gl_Position=projectionMatrix*pos;
      }`,
      fragmentShader:
        crossing +
        `
      varying vec3 tint;
      varying float depth;
      uniform vec3 horizon;
      uniform float density;
      void main(){
        float line=aperture();
        float d=depth*density;
        vec3 shade=mix(horizon,tint,exp(-d*d));
        gl_FragColor=vec4(mix(shade,edge,line),1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  stage.add(sky, land);
  function prepare(plan) {
    const world = route(plan, arriving);
    const { theme } = world;
    land.geometry.dispose();
    land.geometry = landscape(T, world);
    uniforms.deep.value = theme === 'reef' ? 1 : 0;
    uniforms.city.value = theme === 'city' ? 1 : 0;
    uniforms.shade.value.setHex(world.water);
    uniforms.zenith.value.setHex(world.sky);
    uniforms.horizon.value.setHex(world.horizon);
    uniforms.sun.value.setHex(world.sun);
    uniforms.edge.value.setHex(world.accent).lerp(new T.Color(0xfff9cf), 0.52);
    uniforms.cut.value = plan.seed % 3;
    uniforms.density.value =
      {
        orbit: 0.0038,
        warp: 0.002,
        cells: 0.016,
        tunnel: 0.006,
        reef: 0.028,
        forest: 0.019,
        city: 0.015,
      }[theme] || 0.0138;
    return world;
  }
  function draw(camera, ripple) {
    uniforms.ripple.value = ripple;
    land.visible = sky.visible = arriving ? ripple > 0 : ripple < 1;
    sky.position.copy(camera.position);
  }
  return { prepare, draw };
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
  const size = new T.Vector2();
  const start = environment(stage, false, size);
  const end = environment(stage, true, size);
  const light = new T.DirectionalLight(0xffedcc, 2.22);
  light.position.set(-6, 10, 4);
  const trail = wake(stage);
  stage.add(light, new T.HemisphereLight(0xfff5ec, 0xc5ddff, 1.84));
  const star = starGeometry(),
    spark = new T.Object3D();
  const travelers = new Map(),
    gates = new Map();
  const particle = new T.InstancedMesh(new T.OctahedronGeometry(1), basic(0xffffff), 128);
  const burst = new T.InstancedMesh(new T.OctahedronGeometry(1), basic(0xfff3a8), 36);
  for (const mesh of [particle, burst]) {
    mesh.frustumCulled = false;
    stage.add(mesh);
  }
  const charms = new Map();
  const charm = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
    }),
  );
  const glints = new T.InstancedMesh(star, basic(0xffea73), 4);
  glints.frustumCulled = false;
  camera.add(charm, glints);
  stage.add(camera);
  let worlds, key, aspect, oldSize, portal, dust, traveler;
  function rider(vehicle) {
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
    return travelers.get(vehicle);
  }
  function prepare(plan) {
    worlds = [start.prepare(plan), end.prepare(plan)];
    for (const id of [plan.from, plan.to]) {
      if (!charms.has(id)) charms.set(id, charmGeometry(T, id));
    }
    for (const world of worlds) world.rider = rider(world.vehicle);
    if (portal) stage.remove(portal.gate);
    if (!gates.has(plan.gate)) gates.set(plan.gate, makeGate(T, plan.gate, star));
    portal = gates.get(plan.gate);
    stage.add(portal.gate);
    const rand = randomStream(plan.seed ^ 0x1275);
    dust = Array.from({ length: 128 }, () => ({
      x: (rand() - 0.5) * 36,
      y: rand() * 19,
      z: rand() * 86 - 7,
      u: rand(),
      k: rand(),
    }));
    key = plan;
  }
  const lightColor = new T.Color();
  function draw(plan, t, w, h) {
    if (!w || !h || gl.isContextLost()) return;
    if (plan !== key) prepare(plan);
    if (oldSize !== w + ':' + h) {
      oldSize = w + ':' + h;
      aspect = w / h;
      const dpr = min(window.devicePixelRatio || 1, 1.65, Math.sqrt(1050000 / (w * h)));
      renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false);
      renderer.getDrawingBufferSize(size);
      camera.aspect = aspect;
      camera.fov = aspect < 1 ? 77 : 61;
      camera.updateProjectionMatrix();
    }
    const state = handoff(plan, t);
    const world = worlds[state.first ? 0 : 1];
    if (traveler !== world.rider) {
      if (traveler) stage.remove(traveler.model);
      traveler = world.rider;
      stage.add(traveler.model);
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
    const base = min(1.13, (aspect < 1 ? 1.57 : 1.06) * aspect) * zoom * (1 - 0.88 * depart);
    function riderScale(vehicle) {
      const factor = vehicle === 'balloon' ? 0.77 : vehicle === 'orb' ? 0.84 : 1;
      return base * (1 + (factor - 1) * min(1, aspect));
    }
    const scale = riderScale(vehicle) * state.change;
    function altitude(d, { vehicle, rider }) {
      let level = 3.65 + 0.49 * cos(d * 0.219 + phase);
      if (move === 'climb') level += 2.65 * ease(10, 38, d) - 1;
      if (move === 'swoop') level += 1.76 * cos(d * 0.141);
      if (move === 'dive') level += 3.5 - 4.6 * ease(6, 31, d);
      if (vehicle === 'balloon') level += 1.2;
      if (vehicle === 'butterfly') level += 0.72 * sin(d * 0.5);
      if (vehicle === 'orb') level += 0.94 * Math.abs(sin(0.27 * d + phase));
      if (vehicle === 'boat') level = 0.33 * riderScale(vehicle) + 0.035 * sin(d * 1.3);
      if (vehicle === 'car') level = 0.015 + rider.base * riderScale(vehicle);
      return level + (6.2 - level) * ease(36, 54, d);
    }
    const a = altitude(depth, worlds[0]),
      b = altitude(depth, worlds[1]);
    const y = a + (b - a) * ease(0.31, 0.5, t);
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
    const pitch = -Math.atan2(height, Math.hypot(6.5, dx)) + 0.152 * (1 - approach);
    camera.rotation.set(
      pitch,
      -Math.atan2(dx, 6.5),
      roll * (move === 'slalom' ? 0.16 : move === 'chase' ? 0.09 : 0.033),
      'YXZ',
    );
    start.draw(camera, state.ripple);
    end.draw(camera, state.ripple);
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
    model.rotation.set(
      bob + (wing ? 0.43 : 0) + 0.11 * depart,
      yaw + enter * 0.44 * sign,
      tilt,
      'YXZ',
    );
    model.scale.setScalar(scale * (1 - ease(51, 55, depth)));
    model.visible = depth < 55;
    spin(vehicle === 'plane' ? t * 5 : t);
    trail(model, tilt, vehicle);
    portal.pose(plan, t, ease(0.553, 0.686, t));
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
    const fast = theme === 'warp' || theme === 'tunnel' || theme === 'orbit' || theme === 'city';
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
    // Give each catch a short arc through the upper part of the camera's
    // frustum. Keep the silhouette clear of the rider on a narrow screen.
    const z = 4.1 + (1 - state.size) * 2.1;
    const heightAtCharm = 2 * z * Math.tan((camera.fov * PI) / 360);
    const widthAtCharm = heightAtCharm * min(1, aspect);
    charm.visible = glints.visible = state.size > 0.02;
    if (charm.visible) {
      charm.geometry = charms.get(state.id);
      charm.scale.setScalar(state.size * min(0.164 * heightAtCharm, 0.236 * widthAtCharm));
      charm.position.set(state.x * widthAtCharm * 0.57, (0.5 - state.y) * heightAtCharm, -z);
      charm.rotation.set(0.06 * cos(24 * t), state.yaw, -state.tilt, 'YXZ');
      for (let j = 0; j < 4; j++) {
        const a = j * PI * 0.5 + t * 9 * sign;
        const r = charm.scale.x * (0.68 + 0.07 * sin(t * 16 + j));
        spark.position.copy(charm.position);
        spark.position.x += r * cos(a);
        spark.position.y += r * sin(a);
        spark.position.z += 0.06;
        const k = charm.scale.x * (0.045 + 0.029 * cos(j * 2.1 + t * 48));
        spark.scale.set(k, k, 0.012);
        spark.rotation.set(0, 0, t * 10 + j);
        spark.updateMatrix();
        glints.setMatrixAt(j, spark.matrix);
      }
      glints.instanceMatrix.needsUpdate = true;
    }
    const f = state.flare;
    burst.visible = f > 0 && f < 1;
    if (burst.visible) {
      for (let j = 0; j < 36; j++) {
        const angle = j * 2.4 + phase;
        const r = 0.26 + (1 - (1 - f) ** 2) * (1.2 + (j % 7) * 0.46);
        spark.position.set(
          path(depth) + r * cos(angle),
          y + 0.28 + r * sin(angle),
          -depth + 1.3 * f,
        );
        spark.scale.set(0.11, 0.31, 0.11).multiplyScalar(state.sparkle);
        spark.rotation.set(0, 0, angle - PI / 2);
        spark.updateMatrix();
        burst.setMatrixAt(j, spark.matrix);
        burst.setColorAt(
          j,
          lightColor.setHex(
            j % 3 === 0 ? 0xfffbe7 : j % 3 === 1 ? plan.accent : plan.departureAccent,
          ),
        );
      }
      burst.instanceMatrix.needsUpdate = true;
      burst.instanceColor.needsUpdate = true;
    }
    renderer.render(stage, camera);
  }
  return draw;
}
