import * as T from "three";

// Shared by the city and Skyline. One quad per interval, sharing the
// endpoint tangent with its neighbour. Extrude in the camera plane so a
// turn in the line cannot open a crack or change its apparent thickness.
const SEGMENTS = 28;
export function strandMesh(capacity) {
  const geometry = new T.PlaneGeometry(2, 1).translate(0, .5, 0);
  const fade = new T.InstancedBufferAttribute(new Float32Array(capacity * SEGMENTS), 1);
  geometry.setAttribute("aFade", fade.setUsage(T.DynamicDrawUsage));
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, fog: false,
    side: T.DoubleSide, forceSinglePass: true,
    uniforms: {
      uHeight: { value: 800 }, uGold: { value: 0 },
    },
    vertexShader: `
      attribute float aFade;
      uniform float uHeight, uGold;
      varying float vEdge, vRadius, vFade, vAlong, vAge;
      void main() {
        float t = position.y;
        vec3 p = instanceMatrix[3].xyz + instanceMatrix[1].xyz * t;
        vec3 tangent = mix(instanceMatrix[0].xyz, instanceMatrix[2].xyz, t);
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        vec3 dir = mat3(modelViewMatrix) * tangent;
        vec2 screen = dir.xy * -eye.z + eye.xy * dir.z;
        vec2 normal = vec2(-screen.y, screen.x) / max(.00001, length(screen));
        vAlong = mix(instanceMatrix[0].w, instanceMatrix[1].w, t);
        vAge = instanceMatrix[2].w;
        vFade = aFade;
        vRadius = mix(1.26, .76, sqrt(vAlong)) * (.7 + .3*aFade) + .22*uGold;
        vEdge = position.x * (vRadius + 1.25);
        eye.xy += normal * vEdge * max(.001, -eye.z) * 2. / (uHeight * projectionMatrix[1][1]);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform float uGold;
      varying float vEdge, vRadius, vFade, vAlong, vAge;
      void main() {
        float aa = clamp(.58*fwidth(vEdge), .14, .95);
        float d = abs(vEdge);
        float cover = 1.-smoothstep(vRadius-aa, vRadius+aa, d);
        float rim = smoothstep(vRadius-.4-aa, vRadius-.4+aa, d);
        float spark = 1.-smoothstep(0., .10, abs(vAlong - vAge*5.));
        vec3 silver = mix(vec3(.70,.90,1.),vec3(1.,.99,.94),smoothstep(-.7,.25,vEdge));
        vec3 core = mix(silver,vec3(1.,.84,.32),uGold);
        vec3 color = mix(core,vec3(.12,.15,.24),rim*.86);
        gl_FragColor = vec4(mix(color,vec3(1.),spark*.44),cover*vFade);
      }`,
  });
  const mesh = new T.InstancedMesh(geometry, material, capacity * SEGMENTS);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.visible = mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

const points = Array.from({length: SEGMENTS + 1}, () => new T.Vector3());
const fractions = points.map((_, i) => Math.pow(i / SEGMENTS, 1.4));
const start = new T.Vector3(), axis = new T.Vector3(), bow = new T.Vector3();
const delta = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();

// The whole curve lives in the city. Never resample at the screen edge:
// looking across a vertical strand used to reverse its bend in one frame.
export function writeStrand(mesh, offset, hand, anchor, sag, alpha, age, velocity) {
  start.copy(hand);
  const peel = 1 - alpha;
  if (peel > 0) start.lerp(anchor, peel * peel * (3 - 2 * peel));
  axis.subVectors(anchor, start);
  const length = axis.length();
  if (length < .001 || alpha < .01) return offset;
  axis.divideScalar(length);
  // Gravity and a little drag, projected across the strand. A single
  // damped ripple travels out from the wrist as the line takes the load.
  bow.set(0, -Math.min(length * .08, sag + peel * .55), 0);
  if (velocity) bow.addScaledVector(velocity, -Math.min(.018, sag * .023));
  bow.addScaledVector(axis, -bow.dot(axis));
  const wave = .24 * Math.exp(-age * 14);
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = fractions[i], envelope = 4*t*(1-t);
    points[i].copy(start).lerp(anchor,t)
      .addScaledVector(bow, envelope * (1 + wave * Math.sin(8*t - age*31)));
  }
  // Pack the two tangents and span into the existing instance upload.
  // The second column and translation still describe the exact chord.
  const matrix = mesh.instanceMatrix.array, fade = mesh.geometry.attributes.aFade;
  a.subVectors(points[1], points[0]);
  for (let i = 0; i < SEGMENTS; i++, offset++) {
    delta.subVectors(points[i+1], points[i]);
    b.subVectors(points[Math.min(SEGMENTS, i+2)], points[i]);
    const k = 16*offset;
    a.toArray(matrix,k); matrix[k+3] = fractions[i];
    delta.toArray(matrix,k+4); matrix[k+7] = fractions[i+1];
    b.toArray(matrix,k+8); matrix[k+11] = age;
    points[i].toArray(matrix,k+12); matrix[k+15] = 1;
    fade.setX(offset,alpha);
    a.copy(b);
  }
  return offset;
}

// Skyline has a single automatic line. Keep its attachment and timing
// window, with the same wrist, tension and release treatment as the city.
export function createStrand(scene) {
  const mesh = strandMesh(1), handAtRelease = new T.Vector3(), end = new T.Vector3();
  scene.add(mesh);
  let age = 0, free = 1;
  return {
    fire(anchor) { end.copy(anchor); age = free = 0; },
    drop() { free = .001; },
    draw(dt, hand, camera, height, light = 0) {
      if (free > 0) free += dt;
      if (free >= .15) { mesh.visible = false; return; }
      if (!free) handAtRelease.copy(hand);
      age += dt;
      const uniforms = mesh.material.uniforms;
      uniforms.uHeight.value = height;
      uniforms.uGold.value = light;
      mesh.count = writeStrand(mesh, 0, handAtRelease, end, .9*Math.exp(-age*16), 1-free/.15, age);
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = mesh.geometry.attributes.aFade.needsUpdate = true;
    },
  };
}
