// In Full Swing: the hero you see in third person on a flat screen. It loads the crew's Red Jersey (crew5.glb, a 24-bone rig
// with a rest pose only) and poses the bones in code: idle, run, jump, fall, swing, yank, land and climb. If the model cannot
// load, a code-built comic figure with the same bones takes its place. Look: toonify (cel bands) plus an inked hull (comic.js).
import * as THREE from "three";
import { SUN_DIR, WORLD } from "./config.js";
import { toonify, INK, inkK, syncInk, smoothNormals, outlineOf } from "./comic.js";

const MODEL_URL = "/wild/models/crew5.glb";
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (dt, rate) => 1 - Math.exp(-dt * rate);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2;
const DIVE_G = 9.8; // the fall's gravity for the time to the floor, when the physics has none
const ROLL_PIVOT = 0.55; // the tucked body turns about a point this high over the ground
const XAX = new THREE.Vector3(1, 0, 0);
const SMEAR = { from: 16, span: 24, max: 0.3 }; // m/s where the smear starts, m/s more to its full stretch, the full stretch

// The bones the poses drive. Both rigs (the model and the code-built figure) have them under these names.
const BONES = ["Hips", "Spine02", "Spine01", "Spine", "neck", "Head",
  "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand", "RightShoulder", "RightArm", "RightForeArm", "RightHand",
  "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"];

/* ---------------- the code-built figure ---------------- */
// One skinned mesh (every part is rigid on one bone) on a skeleton with the model's bone names and T-pose proportions, so
// the same pose code drives both. Colours follow the key art: red jersey with white cuffs, dark gloves, jeans, red shoes.
const REST = {
  Hips: [0, 0.974, -0.02], Spine02: [0, 1.11, -0.022], Spine01: [0, 1.247, -0.024], Spine: [0, 1.383, -0.026], neck: [0, 1.487, -0.027], Head: [0, 1.559, -0.028],
  LeftShoulder: [0.036, 1.455, -0.03], LeftArm: [0.181, 1.455, -0.033], LeftForeArm: [0.431, 1.43, -0.046], LeftHand: [0.675, 1.458, -0.048],
  RightShoulder: [-0.036, 1.455, -0.03], RightArm: [-0.181, 1.455, -0.033], RightForeArm: [-0.431, 1.43, -0.046], RightHand: [-0.675, 1.458, -0.048],
  LeftUpLeg: [0.1, 0.89, -0.02], LeftLeg: [0.11, 0.552, -0.014], LeftFoot: [0.12, 0.171, -0.05], LeftToeBase: [0.12, 0.05, 0.07],
  RightUpLeg: [-0.1, 0.89, -0.02], RightLeg: [-0.11, 0.552, -0.014], RightFoot: [-0.12, 0.171, -0.05], RightToeBase: [-0.12, 0.05, 0.07],
};
const PARENT = { Hips: null, Spine02: "Hips", Spine01: "Spine02", Spine: "Spine01", neck: "Spine", Head: "neck",
  LeftShoulder: "Spine", LeftArm: "LeftShoulder", LeftForeArm: "LeftArm", LeftHand: "LeftForeArm",
  RightShoulder: "Spine", RightArm: "RightShoulder", RightForeArm: "RightArm", RightHand: "RightForeArm",
  LeftUpLeg: "Hips", LeftLeg: "LeftUpLeg", LeftFoot: "LeftLeg", LeftToeBase: "LeftFoot",
  RightUpLeg: "Hips", RightLeg: "RightUpLeg", RightFoot: "RightLeg", RightToeBase: "RightFoot" };
const C = { jersey: 0xc9302c, white: 0xf4f1ea, jeans: 0x274a66, skin: 0xd9a27a, hair: 0x2a1a14, glove: 0x1c1a24, sleeve: 0x22222e, shoe: 0xc9302c, sole: 0xf4f1ea };
const hexRGB = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

/* ---------------- motion capture: the idle, walk, jog and run loops (anim/locomotion.json; see anim/CREDITS.md) ---------------- */
// Baked by qa/vr/bake-mocap.mjs onto crew5's rig. Each track is a turn per bone in the same frame as the poses here (q relative
// to the parent's turn), so a sample goes straight to setBone. The three moving loops start at the left foot's strike, so they
// blend by one shared phase. Without the file the code-built gait below stays in charge.
const CLIP_URL = new URL("../anim/locomotion.json", import.meta.url).href;
const CLIP_NAMES = ["idle", "walk", "jog", "run"];
const PARENT_I = BONES.map((n) => (PARENT[n] ? BONES.indexOf(PARENT[n]) : -1));
let clipsP = null;
function loadClips() {
  if (!clipsP) {
    clipsP = (typeof fetch === "function" ? fetch(CLIP_URL) : Promise.reject(new Error("no fetch")))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j || !Array.isArray(j.clips)) return null;
        const by = {};
        for (const c of j.clips) {
          if (!c || !c.tracks || !(c.frames > 1)) continue;
          const tracks = BONES.map((n) => (c.tracks[n] && c.tracks[n].length >= c.frames * 4 ? Float32Array.from(c.tracks[n]) : null));
          by[c.name] = { frames: c.frames, duration: c.duration, speed: c.speed, cycle: c.speed * c.duration, tracks, hips: Float32Array.from(c.hips || []) };
        }
        return CLIP_NAMES.every((n) => by[n]) ? { list: CLIP_NAMES.map((n) => by[n]), restDirs: j.restDirs || {} } : null;
      })
      .catch(() => null);
  }
  return clipsP;
}

function buildFigure() {
  const names = BONES, idx = Object.fromEntries(names.map((n, i) => [n, i]));
  const bones = names.map((n) => { const b = new THREE.Bone(); b.name = n; return b; });
  names.forEach((n, i) => {
    const p = PARENT[n], r = REST[n];
    if (!p) { bones[i].position.set(r[0], r[1], r[2]); return; }
    const q = REST[p];
    bones[i].position.set(r[0] - q[0], r[1] - q[1], r[2] - q[2]);
    bones[idx[p]].add(bones[i]);
  });
  const P = [], N = [], K = [], SI = [], SW = [];
  const M = new THREE.Matrix4(), M3 = new THREE.Matrix3(), v = new THREE.Vector3(), nn = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  // adds a primitive at world rest position (x, y, z), rotated and scaled, rigid on one bone
  const part = (geo, bone, hex, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    M.compose(v.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), nn.set(sx, sy, sz));
    M3.getNormalMatrix(M);
    const pa = g.attributes.position, na = g.attributes.normal, c = hexRGB(hex);
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i).applyMatrix4(M);
      nn.fromBufferAttribute(na, i).applyMatrix3(M3).normalize();
      P.push(v.x, v.y, v.z); N.push(nn.x, nn.y, nn.z); K.push(c[0], c[1], c[2]); SI.push(idx[bone], 0, 0, 0); SW.push(1, 0, 0, 0);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
  const R90 = Math.PI / 2;
  // head, hair, neck
  part(new THREE.SphereGeometry(0.105, 14, 10), "Head", C.skin, 0, 1.675, -0.005, 0, 0, 0, 0.92, 1.12, 1.0);
  part(new THREE.SphereGeometry(0.112, 14, 10), "Head", C.hair, 0, 1.712, -0.03, 0, 0, 0, 0.98, 0.78, 1.05);
  part(new THREE.SphereGeometry(0.03, 8, 6), "Head", C.hair, 0.0, 1.76, 0.07, 0, 0, 0, 1.6, 0.6, 0.8);
  part(new THREE.CylinderGeometry(0.038, 0.045, 0.1, 8), "neck", C.skin, 0, 1.52, -0.027);
  // torso: chest, waist, pelvis
  part(cap(0.135, 0.13), "Spine01", C.jersey, 0, 1.33, -0.026, 0, 0, 0, 1.3, 1, 0.78);
  part(cap(0.125, 0.08), "Spine02", C.jersey, 0, 1.17, -0.022, 0, 0, 0, 1.2, 1, 0.78);
  part(cap(0.13, 0.05), "Hips", C.jeans, 0, 0.99, -0.02, 0, 0, 0, 1.25, 1, 0.85);
  part(new THREE.CylinderGeometry(0.155, 0.14, 0.05, 10), "Spine02", C.white, 0, 1.06, -0.022, 0, 0, 0, 1.1, 1, 0.75);
  // arms and legs, both sides (sx = +1 left, −1 right)
  for (const [side, sx] of [["Left", 1], ["Right", -1]]) {
    const sh = REST[side + "Arm"], el = REST[side + "ForeArm"], wr = REST[side + "Hand"];
    const mid = (a, b, t = 0.5) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    let m = mid(sh, el, 0.42);
    part(cap(0.056, 0.14), side + "Arm", C.jersey, m[0], m[1], m[2], 0, 0, R90);
    m = mid(sh, el, 0.86);
    part(new THREE.CylinderGeometry(0.058, 0.055, 0.035, 10), side + "Arm", C.white, m[0], m[1], m[2], 0, 0, R90);
    m = mid(el, wr, 0.5);
    part(cap(0.045, 0.16), side + "ForeArm", C.sleeve, m[0], m[1], m[2], 0, 0, R90);
    part(new THREE.SphereGeometry(0.058, 10, 8), side + "Hand", C.glove, wr[0] + sx * 0.04, wr[1] - 0.005, wr[2], 0, 0, 0, 1.15, 0.9, 1);
    const hp = REST[side + "UpLeg"], kn = REST[side + "Leg"], an = REST[side + "Foot"];
    m = mid(hp, kn, 0.5);
    part(cap(0.078, 0.2), side + "UpLeg", C.jeans, m[0], m[1], m[2]);
    m = mid(kn, an, 0.5);
    part(cap(0.058, 0.24), side + "Leg", C.jeans, m[0], m[1], m[2]);
    part(new THREE.BoxGeometry(0.105, 0.1, 0.27), side + "Foot", C.shoe, an[0], 0.075, 0.025);
    part(new THREE.BoxGeometry(0.11, 0.03, 0.29), side + "Foot", C.sole, an[0], 0.02, 0.025);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(K, 3));
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(SI, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(SW, 4));
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
  const group = new THREE.Group();
  group.add(bones[0]);
  group.add(mesh);
  group.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  return { group, mesh };
}

/* ---------------- materials ---------------- */
// A dot fade: the hero stays opaque (alpha 1, no sorting) and dissolves into Ben-Day dots as the camera comes close. The dots are
// in screen space, which is fine here: flat play has one view and the fade is short.
const DITHER = /* glsl */ `
uniform float uHeroOpa;
bool heroGone() {
  if (uHeroOpa >= 0.999) return false;
  vec2 q = vec2(gl_FragCoord.x + gl_FragCoord.y, gl_FragCoord.x - gl_FragCoord.y) * (0.70710678 / 5.0);
  return length(fract(q) - 0.5) > sqrt(uHeroOpa * 0.31831);
}
`;
// A view-dependent rim after the cel bands, so the hero is not a flat cutout on the sunset.
// Mitchell, Francke, Eng, "Illustrative Rendering in Team Fortress 2", 2007. The rim stays inside the bands.
const HERO_RIM = /* glsl */ `
vec3 heroRim(vec3 col, vec3 wn) {
  vec3 N = normalize(wn);
  float nd = clamp(dot(N, normalize(cameraPosition - vComicW)), 0.0, 1.0);
  float rim = 1.0 - smoothstep(.10, .47, nd);
  float key = clamp(dot(N, normalize(uHeroSun)), 0.0, 1.0);
  // Leave the rig-independent lighting here. The mapped suit is painted
  // before shading, in bind space so its crest bends with the cloth.
  return col + vec3(1.0, 0.55, 0.28) * rim * mix(0.07, 1.0, key) * 0.94
    + vec3(0.08, 0.67, 1.) * rim * (1.0 - key) * 0.74;
}
`;
// The source mesh is in normalized bind coordinates. Tailor the silhouette
// once, before welding the outline. Keep joints, soles and hand contacts fixed.
function tailor(geo, skyline) {
  const p = geo.attributes.position;
  const out = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.abs(x);
    const torso = smooth(.03,.17,y)*(1-smooth(.54,.7,y))*(1-smooth(.18,.3,a));
    const sleeve = smooth(.32,.46,y)*smooth(.22,.38,a)*(1-smooth(.58,.73,a));
    const leg = smooth(-.83,-.4,y)*(1-smooth(-.24,.04,y));
    const shoe = 1-smooth(-.92,-.79,y);
    const centre = Math.sign(x)*(.12-.135*y);
    if (skyline) {
      // Deep, loose sleeves taper at the cuffs. Narrow the shorts and
      // trainers around their own centre lines to keep the joints fixed.
      const cuff = smooth(.405,.51,a) * (1-smooth(.59,.74,a)) * smooth(.31,.45,y);
      const shorts = smooth(-.4,-.27,y) * (1-smooth(-.13,.03,y));
      const puff = .1*sleeve + .39*cuff;
      // Fold the back of the jacket up at the nape. The stock model's
      // backward cap brim would stick through the hair, so tuck it inside.
      const hood = smooth(.42,.6,y) * (1-smooth(.69,.74,y)) * (1-smooth(.12,.19,a)) * smooth(-.04,-.13,z);
      const brim = smooth(.745,.774,y) * Math.max(0,-z-.072);
      out.setXYZ(i, x*(1+.13*torso+.12*hood) - (x-centre)*(.26*shorts+.1*leg+.08*shoe),
        y+(y-.578)*puff+.072*hood, z+(z+.04)*(.2*torso+puff-.11*shorts-.16*shoe)-.048*hood+.94*brim);
      continue;
    }
    out.setXYZ(i, x*(1+.14*torso)+(x-centre)*(.21*leg+.13*shoe),
      y+(y-.6)*sleeve*.36, z+(z+.03)*(.21*torso+.31*sleeve+.22*leg+.12*shoe));
  }
  geo.setAttribute("position",out);
  geo.computeBoundingBox(); geo.computeBoundingSphere();
}

const SUIT = /* glsl */ `
varying vec3 vCut;
vec3 jacket(vec3 c) {
  vec3 p = vCut;
  float x = abs(p.x), y = p.y;
  vec3 midnight = vec3(.045,.036,.13);
  vec3 vermilion = vec3(.99,.045,.145);
  vec3 trim = vec3(1.,.84,.41);
  float back = 1.-smoothstep(-.10,-.04,p.z);
  if (y > .055 && y < .685 && x < .26) {
    // Cropped red windbreaker, chevron shoulder panel and ribbed hem.
    c = mix(vermilion*.78,vermilion,smoothstep(.16,.5,y));
    float seam = y-.48-.54*x;
    c = mix(c,midnight,smoothstep(-.01,.0,seam));
    if (abs(seam+.025)<.009) c=vec3(1.,.34,.11);
    if (y<.126 || x>.205) c=midnight;
    if (y>.089 && y<.104) c=trim;
    if (p.z>.04 && x<.009) c=midnight;
    // Paired swept wings and a tapered central feather. Ink keyline
    // separates the light print from the red across the spine.
    float a = y-.31-1.12*x;
    float wing = max(abs(a)-.046, x-.17);
    wing = min(wing,max(abs(a+.102)-.024,x-.106));
    wing = min(wing,max(x-.16*(y-.185),abs(y-.32)-.128));
    float aa = clamp(fwidth(wing),.002,.024);
    c=mix(c,midnight,back*(1.-smoothstep(.011,.011+aa,wing)));
    c=mix(c,vec3(1.,.94,.72),back*(1.-smoothstep(-aa,aa,wing)));
  } else if (x>=.26 && y>.31) {
    c = mix(midnight,vermilion,1.-smoothstep(.39,.42,x));
    if (abs(x-.425)<.016 || abs(x-.69)<.018) c=trim;
    if (x>.74 && p.z<-.043) c=vermilion;
  } else if (y<=.055 && y>-.8) {
    c = mix(midnight,vec3(.115,.14,.31),smoothstep(-.16,.06,p.z));
    float edge=x+.13*y;
    if(edge>.192) c=vec3(.03,.63,.76);
    if(edge>.218) c=midnight;
    if(y<-.67) c=mix(midnight,vermilion,step(-.74,y)*.69);
  } else if(y<=-.8) {
    c=mix(c,vermilion,.53);
    if(y<-.948 || abs(y+.89+.23*p.z)<.018) c=vec3(1.,.94,.8);
  }
  return c;
}
`;
// A second cut of the same jacket for the sunset chase. The pale wings
// follow the ribs in bind space so the print stays put through a tuck.
const FLIGHT_JACKET = /* glsl */ `
varying vec3 vCut;
vec3 jacket(vec3 c) {
  vec3 p = vCut;
  float x = abs(p.x), y = p.y;
  vec3 ink = vec3(.055,.046,.12);
  vec3 indigo = vec3(.15,.16,.295);
  vec3 scarlet = vec3(.95,.052,.185);
  vec3 chalk = vec3(.86,.97,1.);
  if (y>.76 && p.z<-.047) {
    c = ink;
  } else if (y > .028 && (y < .685 || (y < .785 && p.z<-.054)) && x < .26) {
    float panel = y + .54*x;
    c = mix(ink, indigo, smoothstep(.36,.78,panel));
    float fold = y - .21 - .43*x;
    c += vec3(.032,.03,.059)*(1.-smoothstep(.01,.04,abs(fold+.071*sin(13.*p.x))));
    // The crimson yoke is printed on the jacket and bends with the
    // shoulder blades. Leave an ink break above the wings.
    if (panel > .57) c = mix(scarlet*.66, scarlet, smoothstep(.57,.66,panel));
    if (abs(panel-.566)<.007) c = vec3(.93,.43,.27);
    // Offset folds give the hood a shallow V down the back.
    float hood = y - .49 - .53*x - .1*p.x;
    if (p.z<-.084 && x<.172 && hood>-.016) {
      c = mix(ink, scarlet*.55, smoothstep(-.016,.011,hood));
      if (hood > .033-.23*p.x) c = scarlet * .85;
      if (hood > .063+.19*p.x) c = scarlet * .55;
      if (hood > .12) c = mix(scarlet, vec3(1.,.44,.22), smoothstep(.14,.21,hood));
    }
    if (y<.09) c = mix(ink, scarlet, .46 * (1.-smoothstep(.0,.018,abs(y-.064))));
    if (p.z>0. && x<.012) c = indigo*1.8;
    // Split feather emblem, with swept tips cut into the outer bars.
    float wing = y-.285-.76*x;
    float d = max(abs(wing)-.04+.165*x,x-.18);
    d = min(d,max(abs(wing+.069)-.025+.085*x,x-.134));
    d = min(d,max(abs(y-.302)-.126, x-.155*(y-.15)));
    float aa = clamp(fwidth(d),.003,.03);
    float back = 1.-smoothstep(-.122,-.042,p.z);
    c=mix(c, mix(vec3(.16,.81,.96),chalk,smoothstep(.17,.32,y)),back*(1.-smoothstep(-aa,aa,d)));
  } else if(x>=.26 && y>.31) {
    c = mix(indigo,ink,smoothstep(.32,.68,x));
    float seam = y-.577-.035*sin(33.*x);
    float tape = x + .47*p.z;
    if (tape < .43) c = mix(scarlet*.6, scarlet, smoothstep(-.13,.04,seam));
    if (abs(tape-.454)<.014) c=vec3(.94,.32,.19);
    if(x<.53 && x>.39) c*=.86+.18*sin(91.*x + 14.*p.z);
    if(x>.66 && x<.719) c=scarlet*.76;
    if(abs(x-.647)<.011) c=chalk*.72;
    if(x>.744) c=mix(ink,scarlet,.68*smoothstep(.81,.89,x));
  } else if(y<=.028 && y>-.8) {
    c = mix(ink,vec3(.19,.21,.38),smoothstep(-.16,.026,p.z));
    float edge=x+.13*y;
    if(edge>.179 && edge<.199) c=indigo*1.36;
    if(y<-.69) c=ink;
  } else if(y<=-.8) {
    c=mix(ink,scarlet,smoothstep(-.95,-.86,y));
    if(abs(y+.888+.21*p.z)<.017 || y<-.942) c=chalk*.9;
    if(y<-.959) c=mix(ink,scarlet,.27+.13*sin(p.z*86.));
  }
  return c;
}
`;

// Broad violet skylight and a narrow orange edge on the sunward side.
// The brightest part wraps the sleeve and jaw, leaving the middle dark.
const FLIGHT_LIGHT = /* glsl */ `
uniform float uSunlit;
vec3 heroRim(vec3 col, vec3 n) {
  float facing = max(0.,dot(n,normalize(cameraPosition-vComicW)));
  float edge = 1.-smoothstep(.03,.64,facing);
  float key = smoothstep(-.23,.78,dot(n,uHeroSun))*uSunlit;
  vec3 rim = mix(vec3(.12,.32,.74),vec3(1.,.49,.23),key);
  // Keep a readable fill on the back even when the sun is in front.
  vec3 fill = col*mix(vec3(.76,.79,.97),vec3(1.08,.98,.94),key)+vec3(.026,.013,.042)*facing;
  return fill + rim*(.51*edge+.27*edge*edge) + vec3(.11,.049,.018)*key;
}
`;
function bodyMaterial(map, OPA, LIGHT, skyline, sunlit, hair = false) {
  const m = new THREE.MeshBasicMaterial(map ? { map } : { vertexColors: true });
  toonify(m, { dots: skyline ? 0 : 0.035 });
  const base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (shader, r) => {
    base(shader, r);
    shader.uniforms.uHeroOpa = OPA;
    shader.uniforms.uHeroSun = LIGHT;
    if (skyline) shader.uniforms.uSunlit = sunlit;
    // toonify shades with the rest-pose normal; a posed body needs the skinned one
    if (!hair) shader.vertexShader = shader.vertexShader.replace("vec3 wn = normal;", "vec3 wn = objectNormal;");
    if (map) {
      shader.vertexShader = "varying vec3 vCut;\n" + shader.vertexShader.replace("void main() {", "void main() { vCut = position;");
      shader.fragmentShader = (skyline ? FLIGHT_JACKET : SUIT) + shader.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n diffuseColor.rgb = jacket(diffuseColor.rgb);");
    }
    // The painted face, zipper and shoe panels are in the colour map. A full cel band, and the mip
    // that a chase view picks, flatten them into one block. Half the colour stays the paint, and the
    // sample is a sharper mip. Mitchell, Francke and Eng, "Illustrative Rendering in Team Fortress 2" (2007):
    // the warp stays a warp of the albedo, so the material still reads.
    // Keep the midtone in skylight. Only direct sun can produce the
    // top (warm) cel band or the orange edge in heroRim.
    const band = skyline ? "mix(min(b,1.),b,uSunlit)" : "b";
    shader.fragmentShader = shader.fragmentShader.replace(/comicLight\(wn, vec3\([^)]*\)\)/, "comicLight(wn, uHeroSun)")
      .replace("texture2D( map, vMapUv )", "texture2D( map, vMapUv, -1.6 )")
      .replace("vec3 col = comicCel(diffuseColor.rgb, b);", `vec3 col = mix(diffuseColor.rgb, comicCel(diffuseColor.rgb, ${band}), 0.5);`)
      .replace("void main() {", "uniform vec3 uHeroSun;\n" + DITHER + (skyline ? FLIGHT_LIGHT : HERO_RIM) + "void main() {")
      .replace("outgoingLight = col + ", hair
        ? "outgoingLight = mix(col*.66,heroRim(col,wn),.14) + "
        : "outgoingLight = heroRim(col, wn) + ")
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n  if (heroGone()) discard;");
  };
  m.customProgramCacheKey = () => key() + (hair ? "-hero-hair" : skyline ? "-hero-skyline" : map ? "-hero-map" : "-hero-vc");
  return m;
}
// The ink line: the skinned mesh again with its back faces, pushed out along the welded normals after skinning, by a width
// that keeps about 2 px on screen (comic.js gives the pixel scale). It is the same idea as comic.js outlineOf, for a skinned mesh.
function hullMaterial(OPA, skyline) {
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, fog: false });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uHeroOpa = OPA;
    shader.uniforms.uInkK = inkK;
    shader.vertexShader = "attribute vec3 aOutline;\nuniform float uInkK;\n" + shader.vertexShader
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(aOutline);")
      .replace("#include <skinning_vertex>", `#include <skinning_vertex>
        {
          vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
          float off = max(${skyline ? "0.005, 1.3" : "0.011, 2.2"} * uInkK * length(cameraPosition - wp));
          transformed += normalize(objectNormal) * (off / max(length(modelMatrix[0].xyz), 1e-4));
        }`);
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", DITHER + "void main() {")
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n  if (heroGone()) discard;");
  };
  m.customProgramCacheKey = () => skyline ? "hero-skyline-hull" : "hero-hull";
  return m;
}
// Hair in the head bone's frame. The dark outer locks carry their own
// silhouette in flight, leaving one of the four draws for shoe contacts.
function readForms(skyline, OPA, LIGHT, sunlit) {
  const parts = [];
  const put = (geo, hex, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (rx) g.rotateX(rx);
    g.scale(sx, sy, sz);
    g.computeVertexNormals();
    g.translate(x, y, z);
    const c = hexRGB(hex), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    parts.push(g);
    if (g !== geo) geo.dispose();
  };
  if (skyline) {
    // Rise above the forehead, then sweep back in separate soft locks.
    put(new THREE.SphereGeometry(.131,12,9),0x19132c,0,.184,-.014,1.04,.89,1.1);
    for (let j=-3; j<=3; j++) {
      const fall = Math.abs(j)*.015;
      const lock = new THREE.SphereGeometry(.052,7,6).scale(.9,1.78,.94).rotateZ(-.25-j*.07);
      put(lock, j%2 ? 0x281d42 : 0x16102a, j*.029,.233-fall,-.053+.024*(j%2),1,1,1,-1.19);
    }
    // Shorter curls at the nape; lighter planes pick up the setting sun.
    for (let j=-2;j<=2;j++) {
      put(new THREE.SphereGeometry(.048,6,5),j%2 ? 0x271843 : 0x160e2e,
          j*.038,.15+.013*Math.sin(j*4),-.12+.012*Math.abs(j),1,1.22,1.17,-.62);
    }
  } else {
    // Swept locks and headphones. One merged ink silhouette.
    put(new THREE.SphereGeometry(.13,9,6),0x17102c,0,.173,-.035,1.12,.75,1.14);
    for (let j=-3;j<=3;j++) {
      const fall = Math.abs(j)*.013;
      const lock = new THREE.ConeGeometry(.06,.215,5).rotateZ(-.38+j*.16);
      put(lock,j%2 ? 0x251444 : 0x100b20,j*.033,.223-fall,-.07+.018*(j%2),1,1,1,-.92+fall);
    }
    for (const side of [-1,1]) {
      put(new THREE.CylinderGeometry(.068,.064,.044,8).rotateZ(Math.PI/2),0x170e29,.13*side,.102,-.007);
      put(new THREE.CylinderGeometry(.052,.052,.012,8).rotateZ(Math.PI/2),0xffb727,.155*side,.102,-.007);
    }
  }
  let count = 0;
  for (const g of parts) count += g.attributes.position.count;
  const P = new Float32Array(count * 3), Nrm = new Float32Array(count * 3), Col = new Float32Array(count * 3);
  let o = 0;
  for (const g of parts) {
    const n = g.attributes.position.count;
    P.set(g.attributes.position.array, o);
    Nrm.set(g.attributes.normal.array, o);
    Col.set(g.attributes.color.array, o);
    o += n * 3;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(P, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(Nrm, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(Col, 3));
  const mat = skyline ? bodyMaterial(null, OPA, LIGHT, true, sunlit, true) : new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  if (!skyline) toonify(mat, { dots: .035 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "hero:read";
  mesh.frustumCulled = false;
  mesh.visible = false;
  if (!skyline) mesh.add(outlineOf(mesh, { width: .012, px: 2 }));
  return mesh;
}

/* ---------------- the rig: rest data for both models ---------------- */
// Poses are rotations in the model frame (x left of the hero, y up, z ahead). A bone's rotation q is relative to its parent's
// own turn: its world turn is D = D_parent * q, on top of the rest pose. That lets a pose name a limb direction directly.
const T1 = new THREE.Vector3(), T2 = new THREE.Vector3(), TQ = new THREE.Quaternion(), TS = new THREE.Vector3();
function makeRig(model) {
  model.updateMatrixWorld(true);
  const byName = {};
  model.traverse((o) => { if (o.isBone) byName[o.name] = o; });
  if (BONES.some((n) => !byName[n])) return null;
  const I = {};
  for (const n of BONES) {
    const b = byName[n], pos = new THREE.Vector3(), q = new THREE.Quaternion(), pq = new THREE.Quaternion();
    b.matrixWorld.decompose(pos, q, TS);
    b.parent.matrixWorld.decompose(T1, pq, TS);
    I[n] = { b, pos, rest: b.quaternion.clone(), Pw: pq.clone(), Pi: pq.clone().invert(), q: new THREE.Quaternion(), D: new THREE.Quaternion(), dir: new THREE.Vector3() };
  }
  const dirs = (a, b) => I[a].dir.subVectors(I[b].pos, I[a].pos).normalize();
  for (const s of ["Left", "Right"]) {
    dirs(s + "Arm", s + "ForeArm"); dirs(s + "ForeArm", s + "Hand");
    dirs(s + "UpLeg", s + "Leg"); dirs(s + "Leg", s + "Foot");
  }
  const hips = I.Hips.b, armInv = new THREE.Matrix3().setFromMatrix4(hips.parent.matrixWorld).invert();
  return {
    I, hips, hipsRest: hips.position.clone(), armInv,
    // each side's own bone lengths for the IK (a model's two sides can differ by millimetres)
    len: ["Left", "Right"].map((s) => ({ thigh: I[s + "Leg"].pos.distanceTo(I[s + "UpLeg"].pos), shin: I[s + "Foot"].pos.distanceTo(I[s + "Leg"].pos),
      upper: I[s + "ForeArm"].pos.distanceTo(I[s + "Arm"].pos), fore: I[s + "Hand"].pos.distanceTo(I[s + "ForeArm"].pos) })),
    ankleY: I.LeftFoot.pos.y, hipX: I.LeftUpLeg.pos.x, hipY: I.LeftUpLeg.pos.y, hipZ: I.LeftUpLeg.pos.z,
  };
}
// the bone's local rotation for a relative world-frame rotation q (see above)
const TW = new THREE.Quaternion();
function setBone(d, q) { d.b.quaternion.copy(d.Pi).multiply(q).multiply(d.Pw).multiply(d.rest); }
// turns a bone so its rest direction points along dir (model frame), given its parent's accumulated turn
function aimBone(d, parentD, dir) {
  TW.setFromUnitVectors(d.dir, dir);
  d.q.copy(parentD).invert().multiply(TW);
  d.D.copy(parentD).multiply(d.q);
  setBone(d, d.q);
}
// a bone with its own relative rotation q
function turnBone(d, parentD, q) {
  d.q.copy(q);
  d.D.copy(parentD).multiply(q);
  setBone(d, q);
}

/* ---------------- the hero ---------------- */
// Two soles and a broader cast shadow in a single transparent draw. The
// ground collision shape clips the ink at ledges, including the lookout.
// https://threejs.org/manual/pages/shadows.html
function createContact(scene, sun, light) {
  const left = new THREE.Vector3(), right = new THREE.Vector3();
  const edge = new THREE.Vector4(), forward = new THREE.Vector2();
  const mat = new THREE.ShaderMaterial({
    uniforms: { leftSole: { value: left }, rightSole: { value: right }, edge: { value: edge },
      forward: { value: forward }, sun, light, fade: { value: 1 } },
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: `
      varying vec2 p;
      void main() {
        p = vec2(position.x, -position.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform vec3 leftSole, rightSole, sun;
      uniform vec4 edge;
      uniform vec2 forward;
      uniform float light, fade;
      varying vec2 p;
      float sole(vec3 at) {
        vec2 q = p - at.xy;
        vec2 r = vec2(dot(q,forward) - .065, dot(q, vec2(forward.y,-forward.x))) / vec2(.31,.172);
        return (1.-smoothstep(.04,1.,dot(r,r))) * at.z;
      }
      void main() {
        if (edge.w < edge.y) {
          if (distance(p,edge.xy) > edge.z) discard;
        } else if (any(lessThan(p,edge.xy)) || any(greaterThan(p,edge.zw))) discard;
        vec2 dir = sun.xz / max(.001, length(sun.xz));
        float along = clamp(-dot(p,dir), 0., .83);
        vec2 q = p + dir * along;
        float body = (1.-smoothstep(.0,.19,dot(q,q))) * (.24+.39*light) * (1.-.8*along);
        float shade = max(sole(leftSole),sole(rightSole));
        gl_FragColor = vec4(.053,.033,.12, fade * mix(body,.82,shade));
      }`
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6,2.6), mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.name = "hero:contact";
  shadow.visible = false;
  scene.add(shadow);
  return {
    mesh: shadow,
    update(P, feet, yaw, opacity) {
      const { pos, city } = P;
      shadow.visible = false;
      if (!city || P.wall || opacity < .05) return;
      const top = !P.onGround && city.topBelow(pos.x, pos.y + .05, pos.z, .05);
      const support = P.onGround ? P.ground : top?.collider;
      const y = P.onGround ? pos.y : top ? top.y : city.groundY(pos.x, pos.z);
      if (pos.y - y > 1.1 || (!support && city.isWater(pos.x, pos.z))) return;
      if (support?.type === "box") edge.set(support.minX-pos.x, support.minZ-pos.z, support.maxX-pos.x, support.maxZ-pos.z);
      else if (support) edge.set(support.x-pos.x, support.z-pos.z, support.r, -10000);
      else edge.set(-2,-2,2,2);
      shadow.position.set(pos.x, y + .006, pos.z);
      forward.set(-Math.sin(yaw), -Math.cos(yaw));
      left.set(feet[0].x-pos.x, feet[0].z-pos.z, 1-smooth(.15,.47,feet[0].y-y));
      right.set(feet[1].x-pos.x, feet[1].z-pos.z, 1-smooth(.15,.47,feet[1].y-y));
      mat.uniforms.fade.value = opacity * (1-smooth(.05,1.1,pos.y-y));
      shadow.visible = true;
    },
  };
}

export function createHero(scene, renderer, skyline = false) {
  const OPA = { value: 1 }, LIGHT = { value: new THREE.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z) };
  const sunlit = { value: 1 }, sunHit = {}, lastProbe = new THREE.Vector3();
  const contact = skyline ? createContact(scene, LIGHT, sunlit) : null;
  let night = 0, clearSun = true, probeAge = Infinity;
  const root = new THREE.Group();
  root.name = "hero";
  root.visible = false;
  const tilt = new THREE.Group(); // hangs and leans the whole body about the chest, where the rope pulls
  tilt.name = "hero-tilt";
  const holder = new THREE.Group(); // the model faces +z; the hero faces −z at yaw 0
  holder.name = "hero-model";
  holder.rotation.y = Math.PI;
  // the smear: a stretch along the flight at speed, about the chest (main turns it on with the comic look; see H.update)
  const smear = new THREE.Group();
  smear.name = "hero-smear";
  smear.matrixAutoUpdate = false;
  root.add(tilt);
  tilt.add(smear);
  smear.add(holder);
  scene.add(root);

  let rig = null, visible = false, opacity = 1, chestH = 1.25; // hidden until main shows it (flat play)
  const handPos = [new THREE.Vector3(), new THREE.Vector3()], headPos = new THREE.Vector3(), footPos = [new THREE.Vector3(), new THREE.Vector3()];
  const H = { root, feet: footPos, head: headPos, model: "loading", pose: "idle", tris: 0 };

  /* ---- state ---- */
  const S = {
    yaw: 0, inited: false, time: 0, phase: 0,
    run: 0, air: 0, rise: 0, swing: 0, sweep: 0, lift: 0, load: 0, catchAge: 0, grip: 0, lead: 1, drift: 0, land: 0, crouch: 0, dive: 0, diveAgo: 9,
    takeoff: 1, glide: 0, stream: 0, heels: 0,
    roll: -1, rollDur: 0.62, atk: null, atkT: 0, hitT: 9, hitX: 0, hitZ: 0, carry: 0, carryOn: false, hidden: false,
    reach: [0, 0], yank: [0, 0], prevYank: [0, 0], prevGround: true, prevVy: 0, cling: 0, prevWall: false,
    tiltQ: new THREE.Quaternion(), headYaw: 0, headPitch: 0,
    smearOn: false, smear: 0, // the smear is allowed; how far the body stretches now (0 none, 0.3 = 30 % longer)
    sq: 0, sqV: 0, // squash (−) and stretch (+) of the body, and its rate: a spring after a landing or a launch
  };
  const mesh = { body: null, hull: null };
  let readMesh = null;
  // the motion capture: the loops, each limb's fix for a rig whose rest limbs point elsewhere (the built-in figure), the blend
  // weights (idle, walk, jog, run), the shared phase of the moving loops, and scratch for the sampled turns
  const MC = { data: null, corr: BONES.map(() => new THREE.Quaternion()), w: [1, 0, 0, 0], want: [1, 0, 0, 0], phase: 0, idleT: 0, on: 0,
    q: BONES.map(() => new THREE.Quaternion()), D: BONES.map(() => new THREE.Quaternion()), Dc: BONES.map(() => new THREE.Quaternion()),
    acc: new Float32Array(BONES.length * 4), hips: new THREE.Vector3() };
  function fitClips() {
    if (!MC.data || !rig) return;
    BONES.forEach((n, i) => {
      const rd = MC.data.restDirs[n], d = rig.I[n].dir;
      MC.corr[i].identity();
      if (rd && d.lengthSq() > 0.5) MC.corr[i].setFromUnitVectors(d, T1.set(rd[0], rd[1], rd[2]).normalize()); // D' = D * corr
    });
  }
  loadClips().then((d) => { MC.data = d; fitClips(); });

  /* ---- loading ---- */
  function useRig(model, skinned, bodyMat, label) {
    const r = makeRig(model);
    if (!r) throw new Error("the model has no rig");
    holder.add(model);
    rig = r;
    // the hull shares the skeleton and the geometry; aOutline is the welded normal
    smoothNormals(skinned.geometry);
    const hull = new THREE.SkinnedMesh(skinned.geometry, hullMaterial(OPA, skyline));
    hull.position.copy(skinned.position); hull.quaternion.copy(skinned.quaternion); hull.scale.copy(skinned.scale);
    skinned.parent.add(hull);
    hull.bind(skinned.skeleton, skinned.bindMatrix);
    hull.frustumCulled = false; skinned.frustumCulled = false;
    hull.name = "hero:outline"; skinned.name = "hero";
    hull.onBeforeRender = (rd, sc, cam) => syncInk(rd, cam);
    skinned.material = bodyMat;
    mesh.body = skinned; mesh.hull = hull;
    const idx = skinned.geometry.index;
    H.tris = (idx ? idx.count : skinned.geometry.attributes.position.count) / 3;
    H.model = label;
    fitClips();
    applyVisible();
  }
  /* ---- multiples: see-through copies of the body left behind on a fast move (two at most: two draws while they show) ---- */
  let SU = null;
  const GHOST = { life: 0.16, alpha: 0.45, colors: [0xd8457a, 0x2fc8ff] };
  const ghosts = [];
  let ghostNext = 0;
  function makeGhost(k) {
    const g = SU.clone(holder);
    const kill = [];
    let sk = null;
    g.traverse((o) => {
      if (o.name === "hero:outline" || (o.name && o.name.indexOf("hero:read") === 0)) kill.push(o);
      else if (o.isSkinnedMesh && !sk) sk = o;
    });
    for (const o of kill) o.parent.remove(o);
    if (!sk) return null;
    sk.material = new THREE.MeshBasicMaterial({ color: GHOST.colors[k % 2], transparent: true, opacity: 0, depthWrite: false });
    sk.frustumCulled = false; sk.name = "hero:ghost";
    g.matrixAutoUpdate = false;
    g.visible = false;
    return { g, sk, bones: sk.skeleton.bones, t: 9 };
  }
  function useFigure() {
    const { group, mesh: sk } = buildFigure();
    useRig(group, sk, bodyMaterial(null, OPA, LIGHT, skyline, sunlit), "built");
  }
  async function loadModel() {
    try {
      const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
      const gltf = await new GLTFLoader().loadAsync(MODEL_URL);
      const model = gltf.scene;
      let skinned = null;
      model.traverse((o) => { if (o.isSkinnedMesh && !skinned) skinned = o; });
      if (!skinned || !skinned.material.map) throw new Error("crew5.glb has no skinned colour-mapped mesh");
      const old = skinned.material, map = old.map;
      map.colorSpace = THREE.NoColorSpace; // a display colour: no sRGB decoding (the repo's colour rule)
      map.anisotropy = 8;
      map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter;
      try { renderer.initTexture(map); } catch (e) { /* uploads on first use */ }
      // the other maps (normal, roughness, emissive) are never drawn: let them go. The glb uses one texture for the colour and the
      // emissive map, so skip by object: dispose() on the colour map would free the copy that initTexture just uploaded
      for (const k of Object.keys(old)) { const t = old[k]; if (t && t.isTexture && t !== map) { t.dispose(); if (t.image && t.image.close && t.image !== map.image) t.image.close(); } }
      const fit = new THREE.Box3().setFromObject(model, true).getSize(new THREE.Vector3());
      if (!(fit.y > 1.5 && fit.y < 2.2)) throw new Error("crew5.glb has an odd height " + fit.y);
      tailor(skinned.geometry, skyline);
      useRig(model, skinned, bodyMaterial(map, OPA, LIGHT, skyline, sunlit), "glb");
      readMesh = readForms(skyline, OPA, LIGHT, sunlit);
      scene.add(readMesh);
      applyVisible();
    } catch (e) {
      console.info("crew5.glb did not load, using the built-in hero:", e && e.message);
      try { useFigure(); } catch (e2) { console.error("the built-in hero failed:", e2); H.model = "none"; }
    }
  }
  const ghostReady = loadModel().then(() => import("three/addons/utils/SkeletonUtils.js"))
    .then(m => { SU = m; }).catch(() => {});
  // Flat play only. Compile the transparent skin during idle time, off
  // scene, so it never participates in the headset's multiview prepass.
  // compileAsync calls extensions.get("KHR_parallel_shader_compile"). three.js r185
  // warns once when that extension is missing, which SwiftShader and headless
  // Chromium do not provide. The shader compile itself is synchronous either way,
  // so ask with extensions.has and compile directly when the extension is absent.
  // https://threejs.org/docs/pages/WebGLRenderer.html#compileAsync
  H.prepareGhost = camera => {
    const prepare = async () => {
      if (!SU || !rig || !visible || ghosts.length || renderer.xr.isPresenting) return;
      try {
        const q = makeGhost(0);
        if (!q) return;
        ghosts[0] = q;
        if (renderer.extensions.has("KHR_parallel_shader_compile")) await renderer.compileAsync(q.sk, camera, scene);
        else renderer.compile(q.sk, camera, scene);
      } catch { /* The first strike still works through the normal draw path. */ }
    };
    ghostReady.then(() => {
      if (window.requestIdleCallback) window.requestIdleCallback(prepare);
      else setTimeout(prepare, 200);
    });
  };

  function applyVisible() {
    const on = !!rig && visible && opacity > 0.02 && !S.hidden;
    root.visible = on;
    if (!on && contact) contact.mesh.visible = false;
    // the close fade dissolves the body into dots; these solid forms leave with it
    if (readMesh) readMesh.visible = on && opacity > 0.9;
  }
  // Follow-through: the hair arrives after the head. Lasseter, "Principles of Traditional Animation Applied to
  // 3D Computer Animation" (SIGGRAPH 1987). The position stays on the skull; the turn and a short sideways drag lag.
  const READ_Q = new THREE.Quaternion(), READ_P = new THREE.Vector3(), READ_A = new THREE.Vector3();
  // The GLB Head bone aims at headfront, diagonally down the face.
  // Remove that bind rotation before placing the hood and hair in skull space.
  const headCorrection = new THREE.Quaternion();
  let readReady = false;
  function placeRead(dt) {
    if (!readMesh || !rig) return;
    const b = rig.I.Head.b;
    b.updateWorldMatrix(true, false);
    b.getWorldPosition(READ_P);
    b.getWorldQuaternion(TQ);
    if (skyline) {
      if (!readReady) headCorrection.copy(rig.I.Head.Pw).multiply(rig.I.Head.rest).invert();
      TQ.multiply(headCorrection);
    }
    // Allow head travel at the phone speed cap before treating it as a teleport.
    const span = Math.max(dt || 1 / 60, 1 / 60);
    const snapM = (skyline ? 100 : 48) * span + 1.5;
    const jump = !readReady || READ_P.distanceToSquared(readMesh.position) > snapM * snapM;
    if (jump) READ_Q.copy(TQ);
    else READ_Q.slerp(TQ, 1 - Math.exp(-(dt || 1 / 60) * 26));
    readReady = true;
    READ_A.set(0, 0, 1).applyQuaternion(TQ);
    const headYaw = Math.atan2(READ_A.x, READ_A.z);
    READ_A.set(0, 0, 1).applyQuaternion(READ_Q);
    let err = headYaw - Math.atan2(READ_A.x, READ_A.z);
    err = Math.atan2(Math.sin(err), Math.cos(err));
    const drag = Math.max(-0.013, Math.min(0.013, -err * 0.06));
    READ_A.set(1, 0, 0).applyQuaternion(TQ);
    readMesh.position.copy(READ_P).addScaledVector(READ_A, drag);
    readMesh.quaternion.copy(READ_Q);
    if (skyline) {
      // Let the hair roll after the shoulders.
      readMesh.rotateZ(.052*S.load*S.swing);
      readMesh.rotateX(-.04*S.dive);
    }
  }

  /* ---- scratch ---- */
  const E = new THREE.Euler(), EF = new THREE.Euler(0, 0, 0, "YXZ"), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QC = new THREE.Quaternion();
  const V = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), n: new THREE.Vector3(), k: new THREE.Vector3(), u: new THREE.Vector3(), w: new THREE.Vector3() };
  const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, -1);
  const SM = { v: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), r: new THREE.Matrix4(), s: new THREE.Matrix4(), t: new THREE.Matrix4() };
  const HQ = new THREE.Quaternion();
  // limb targets in the model frame
  // A handoff can replace a high anchor with one behind the body in a single tick.
  // Limit only rope-arm angular travel. Leave wall IK, combat and the rope physics exact.
  const lastArm = [0, 1].map(() => ({ up: new THREE.Vector3(), fore: new THREE.Vector3() }));
  const reachTurn = new THREE.Quaternion(), partial = new THREE.Quaternion();
  function reachArc(dir, previous, limit) {
    if (previous.lengthSq() > .9 && previous.dot(dir) < Math.cos(limit)) {
      reachTurn.setFromUnitVectors(previous, dir);
      partial.identity().rotateTowards(reachTurn, limit);
      dir.copy(previous).applyQuaternion(partial);
    }
    previous.copy(dir);
  }
  const arm = [0, 1].map(() => ({ up: new THREE.Vector3(), fore: new THREE.Vector3() }));
  const foot = [0, 1].map(() => ({ p: new THREE.Vector3(), pitch: 0, yaw: 0 }));
  const thighD = new THREE.Vector3(), shinD = new THREE.Vector3(), hipP = new THREE.Vector3();
  const anchorMix = new THREE.Vector3();


  // two bones (lengths a, b) from the root R: the middle joint bends toward the pole so the end reaches F; writes the bone
  // directions into dA and dB. R, F and pole must not be V's vectors.
  function twoBone(R, F, pole, a, b, dA, dB) {
    V.a.subVectors(F, R);
    let d = V.a.length();
    d = clamp(d, Math.abs(a - b) + 0.03, a + b - 0.004);
    V.u.copy(V.a).normalize();
    V.n.copy(pole).addScaledVector(V.u, -pole.dot(V.u));
    if (V.n.lengthSq() < 1e-6) V.n.set(0, 0, 1);
    V.n.normalize();
    const cg = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sg = Math.sqrt(1 - cg * cg);
    V.k.copy(V.u).multiplyScalar(cg).addScaledVector(V.n, sg).multiplyScalar(a).add(R); // the middle joint
    dA.subVectors(V.k, R).normalize();
    V.c.copy(V.u).multiplyScalar(d).add(R); // the end, after the reach limit
    dB.subVectors(V.c, V.k).normalize();
  }
  // two-bone leg: the knee bends toward the pole so the ankle reaches F from the hip Hp; writes thighD and shinD
  const legIK = (Hp, F, pole, sd) => twoBone(Hp, F, pole, rig.len[sd].thigh, rig.len[sd].shin, thighD, shinD);
  // two-bone arm: the elbow bends toward the pole so the palm (a palm's width past the wrist) reaches F from the shoulder Sh
  const armIK = (Sh, F, pole, sd) => twoBone(Sh, F, pole, rig.len[sd].upper, rig.len[sd].fore + PALM, ikArm[sd].up, ikArm[sd].fore);
  const setArm = (i, ux, uy, uz, fx, fy, fz) => { arm[i].up.set(ux, uy, uz).normalize(); arm[i].fore.set(fx, fy, fz).normalize(); };
  const POLE = [new THREE.Vector3(0.1, 0, 1), new THREE.Vector3(-0.1, 0, 1)];
  const pole = [new THREE.Vector3(), new THREE.Vector3()]; // this frame's knee poles (POLE, or out wide on a wall)
  const ikArm = [0, 1].map(() => ({ up: new THREE.Vector3(), fore: new THREE.Vector3() }));
  const hipW = [new THREE.Vector3(), new THREE.Vector3()]; // the hip joints where the posed hips put them (model frame)

  /* ---- wall climbing: hands and feet on holds ---- */
  // A hold is a world point on the wall. A planted limb stays on its hold while the body moves on, and steps to a new one half
  // a step ahead of its home once it is half a step behind it. The limbs step in diagonal pairs (the right hand with the left foot, then the left
  // hand with the right foot), so never more than two move at once. Wall coordinates: u along the wall to the hero's right,
  // v up from the feet. Limbs: 0 left hand, 1 right hand, 2 left foot, 3 right foot.
  const HOME = [[-0.26, 1.45], [0.26, 1.45], [-0.3, 0.36], [0.3, 0.36]];
  const PAIR = [[1, 2], [0, 3]], PAIR_OF = [1, 0, 0, 1];
  const STEP = 0.6; // the body passes a planted limb by this much (m), then it steps: a stride is this plus the swing's share
  const PALM = 0.075; // the palm, past the wrist bone along the forearm
  const PALM_OUT = 0.045, FOOT_OUT = 0.13, FOOT_UP = 0.08; // the palm and the ankle off a hold on the wall
  const MANTLE_T = 0.55; // seconds up and over the top
  const CL = {
    on: false, used: false, phase: 0, still: true, restT: 0, seed: 20261004, vu: 0, vv: 0, nx: 0, nz: 1, dw: 0.38, grabT: 9,
    brace: 0, pressure: 0, running: false, stride: 0, track: 0, bend: 0,
    next: 0, due: 0, kick: false, last: new THREE.Vector3(), off: new THREE.Vector3(), mantle: 0, mOff: new THREE.Vector3(),
    edge: [new THREE.Vector3(), new THREE.Vector3()], palm: [new THREE.Vector3(), new THREE.Vector3()], look: 0, lookYaw: 0, lookPitch: 0,
    limb: [0, 1, 2, 3].map(() => ({ hold: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), pos: new THREE.Vector3(), t: 1, dur: 0.3, moving: false, grab: false })),
  };
  const HIT = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, collider: null };
  const TV = new THREE.Vector3(), TV2 = new THREE.Vector3(), HP = new THREE.Vector3(), ARM_POLE = new THREE.Vector3();
  const brushNormal = new THREE.Vector3(), plane = new THREE.Vector3();
  const rnd = () => (CL.seed = (CL.seed * 16807) % 2147483647) / 2147483647 - 0.5; // seeded, -0.5..0.5
  // a point on the wall, u along it and v up from the body's feet
  const wallPoint = (out, pos, u, v) => out.set(pos.x - CL.nx * CL.dw + CL.nz * u, pos.y + v, pos.z - CL.nz * CL.dw - CL.nx * u);
  // on to the wall's plane (a round wall turns under the holds)
  const onWall = (p, pos) => { const d = (p.x - pos.x) * CL.nx + (p.z - pos.z) * CL.nz + CL.dw; p.x -= CL.nx * d; p.z -= CL.nz * d; return p; };
  // world point → model frame (after the root's matrices are up to date)
  const toModel = (p) => p.sub(HP).applyQuaternion(QB);
  const moving = (p) => CL.limb[PAIR[p][0]].moving || CL.limb[PAIR[p][1]].moving;
  // how much limb i bears: 1 planted, down to 0 in the middle of its swing
  const held = (i) => { const l = CL.limb[i]; return l.moving ? 1 - Math.sin(Math.PI * Math.min(1, l.t)) : 1; };

  // the next hold of limb i: near its home, offset (ou, ov) along the wall, a little random. A hand that finds no wall there
  // (past the top) comes down to the lip; a foot never goes under the roof or the street below.
  function pickHold(i, pos, P, ou, ov) {
    const l = CL.limb[i], j = i < 2 ? 0.14 : 0.1;
    wallPoint(l.to, pos, HOME[i][0] + ou + rnd() * j, HOME[i][1] + ov + rnd() * j);
    const city = P.city;
    if (!city || !city.raycast) return;
    if (i < 2) {
      let y = l.to.y, ok = false;
      for (let k = 0; k < 8 && !ok; k++) {
        ok = !!city.raycast(l.to.x + CL.nx * 0.3, y, l.to.z + CL.nz * 0.3, -CL.nx, 0, -CL.nz, 0.6, HIT);
        if (!ok) y -= 0.12;
      }
      if (ok && y < l.to.y) l.to.y = y + 0.03;
    } else {
      const tb = city.topBelow(pos.x, pos.y + 0.05, pos.z, 0.25);
      let top = tb ? tb.y : -Infinity;
      if (!city.isWater(pos.x, pos.z)) top = Math.max(top, city.groundY(pos.x, pos.z));
      if (l.to.y < top + 0.03) l.to.y = top + 0.03;
    }
  }
  // limb i swings to its next hold over dur seconds, after a wait of delay seconds
  function startStep(i, dur, delay, pos, P, ou, ov) {
    const l = CL.limb[i];
    l.from.copy(l.pos);
    pickHold(i, pos, P, ou, ov);
    l.t = -delay / dur; l.dur = dur; l.moving = true; l.grab = false;
  }
  // how far limb i's hold has fallen behind its home along the climb direction (du, dv)
  function behind(i, pos, du, dv) {
    const l = CL.limb[i];
    wallPoint(TV, pos, HOME[i][0], HOME[i][1]);
    const eu = (l.hold.x - TV.x) * CL.nz - (l.hold.z - TV.z) * CL.nx, ev = l.hold.y - TV.y;
    return -(eu * du + ev * dv);
  }
  // every limb reaches from where it is now to a hold near its home (grabbing a wall, or a jump around a ledge's lip)
  function grabAll(pos, P, keep) {
    for (let i = 0; i < 4; i++) {
      const l = CL.limb[i];
      if (keep) l.from.copy(l.pos);
      else {
        // from the palm or the ankle the last frame drew
        l.from.copy(i < 2 ? CL.palm[i] : footPos[i - 2]).addScaledVector(TV.set(CL.nx, 0, CL.nz), i < 2 ? -PALM_OUT : -FOOT_OUT);
        if (i >= 2) l.from.y -= FOOT_UP;
      }
      pickHold(i, pos, P, 0, 0);
      if (l.from.distanceTo(l.to) > 1.5) l.from.copy(l.to);
      l.t = 0;
      l.dur = .22 - CL.pressure * (i < 2 ? .15 : .065);
      l.moving = true; l.grab = true;
    }
    CL.grabT = 0; CL.still = true; CL.restT = 0; CL.due = 0; CL.phase = 0;
  }

  // A fast run covers metres in the time of a climbing step. Give each
  // diagonal pair a short planted interval, followed by an airborne recovery.
  // The contact offset cancels the body's travel while the palm or shoe bears.
  function runOnWall(dt, pos, vu, vv, speed, strideScale) {
    const hz = clamp(1.75 + speed * .075, 2.25, 3.5);
    CL.stride = (CL.stride + dt * hz) % 1;
    const side = Math.abs(CL.track);
    const m = speed / hz, contact = Math.min(.24, (.44 + .2 * side) / m);
    const du = vu / speed, dv = vv / speed;
    for (let i = 0; i < 4; i++) {
      const l = CL.limb[i], hand = i < 2;
      const phase = (CL.stride + PAIR_OF[i] * .5 + contact * .5) % 1;
      const flight = Math.max(0, (phase - contact) / (1 - contact));
      const lift = Math.sin(Math.PI * flight);
      const reach = phase <= contact ? m * (.5 * contact - phase)
        : -.5 * m * contact * Math.cos(Math.PI * flight) - .13 * Math.sin(TAU * flight);
      const out = lift * lift * (hand ? .19 : .29);
      wallPoint(TV, pos, HOME[i][0] + reach * du, HOME[i][1] + reach * dv);
      TV.x += CL.nx * out; TV.z += CL.nz * out;
      if (side > .001) {
        // On a sideways run the inside palm brushes the glass while the
        // free arm pumps. The soles alternate between a short, world-fixed
        // plant and a high recovery. Tuck both knees on the unsupported arc.
        const outer = i % 2 ? CL.track < 0 : CL.track > 0;
        const drive = reach - .12 * Math.sin(TAU * flight);
        const stride = hand ? .12 + drive : drive - .09;
        const y = hand ? (outer ? 1.21 + drive * .59 : 1.37 + drive * .37)
          : (outer ? .32 : .43) + lift * lift * .19 + .18 * drive + CL.bend * .18;
        const gap = hand ? (outer ? .82 + .13 * lift : .17 * lift * lift) : lift * lift * (outer ? .48 : .34);
        wallPoint(TV2, pos, stride * du, y);
        TV2.x += CL.nx * gap; TV2.z += CL.nz * gap;
        TV.lerp(TV2, side);
      }
      // As the run brakes, draw the free hand and feet back to their
      // climbing stance before the grips become stationary in the world.
      if (strideScale < 1) TV.lerp(wallPoint(TV2, pos, HOME[i][0], HOME[i][1]), 1 - strideScale);
      const weight = smooth(hand ? .045 : .095, hand ? .14 : .205, CL.grabT);
      l.pos.lerp(TV, weight);
      l.hold.copy(l.pos);
      if (weight >= 1) { l.grab = false; l.moving = flight > 0; l.t = flight; }
    }
  }

  // One frame on the wall: the holds, the gait and the swinging limbs (world positions in CL.limb[i].pos).
  function climbStep(dt, P, pos, vel, wall, strideScale) {
    const L = CL.limb;
    CL.nx = wall.nx; CL.nz = wall.nz;
    CL.dw = P.cfg && P.cfg.climb ? P.cfg.chestRadius + P.cfg.climb.gap : 0.38;
    const nx = CL.nx, nz = CL.nz;
    // the body's move along the wall: u (to the right) and v (up)
    const vu = vel.x * nz - vel.z * nx, vv = vel.y, sp = Math.hypot(vu, vv);
    CL.vu += (vu - CL.vu) * ease(dt, 10); CL.vv += (vv - CL.vv) * ease(dt, 10);
    TV2.subVectors(pos, CL.last); // the body's move since the last frame
    const running = !!P.wallRun && sp > .25;
    if (!CL.on) {
      CL.mantle = 0; CL.stride = 0;
      CL.pressure = smooth(2, 21, wall.into || 0);
      grabAll(pos, P, false);
    }
    else if (CL.running && !running) {
      CL.still = true; CL.restT = 0; CL.due = 0;
      for (const l of L) { l.hold.copy(l.pos); l.grab = l.moving = false; }
    }
    else {
      // a grab's reach rides with the body; a jump around a ledge's lip leaves every hold behind: grab again
      let far = false;
      for (let i = 0; i < 4; i++) {
        const l = L[i];
        if (l.grab && l.moving) { l.from.add(TV2); l.to.add(TV2); }
        if (!running && !far && !l.moving && wallPoint(TV, pos, HOME[i][0], HOME[i][1]).distanceTo(l.hold) > 1.3) far = true;
      }
      if (far) { for (const l of L) { l.pos.add(TV2); l.moving = false; } grabAll(pos, P, true); }
    }
    CL.on = CL.used = true;
    CL.running = running;
    CL.grabT += dt;
    if (running && CL.grabT > .205) {
      runOnWall(dt, pos, vu, vv, sp, strideScale);
      CL.last.copy(pos);
      return;
    }
    for (const l of L) { onWall(l.hold, pos); if (l.moving) { onWall(l.from, pos); onWall(l.to, pos); } }
    // the swinging limbs: off the wall in an arc (a hand out and over, a foot lifted), eased on to the new hold
    for (let i = 0; i < 4; i++) {
      const l = L[i];
      if (!l.moving) { l.pos.copy(l.hold); continue; }
      l.t += dt / l.dur;
      if (l.t <= 0) { l.pos.copy(l.from); continue; } // waiting for its partner to go first
      const k = Math.min(1, l.t), e = k * k * (3 - 2 * k), arc = Math.sin(Math.PI * k);
      l.pos.lerpVectors(l.from, l.to, e);
      const out = (i < 2 ? 0.12 : 0.1) * arc * (l.grab ? 0.3 : 1), side = (i % 2 ? 1 : -1) * (i < 2 ? 0.05 : 0.03) * arc;
      l.pos.x += nx * out + nz * side; l.pos.y += (i < 2 ? 0.04 : 0.05) * arc; l.pos.z += nz * out - nx * side;
      if (l.t >= 1) { l.moving = l.grab = false; l.hold.copy(l.to); l.pos.copy(l.hold); }
    }
    // The catch carries the hands and feet with the braking body. Counting
    // that distance as a climb queues a slow step before the feet land.
    if (running || L.some(l => l.grab) || (wall.settle > 0 && Math.abs(CL.track) > .001)) {
      if (running) runOnWall(dt, pos, vu, vv, sp, strideScale);
      CL.last.copy(pos);
      return;
    }
    // the swing time and the stride follow the climb speed, so a planted limb never slides: the body passes it by STEP while it
    // holds, and a swing fits in the other pair's hold with a frame to spare
    const dur = clamp((0.85 * STEP) / Math.max(sp, 1e-3) - dt, 0.06, 0.3), stride = STEP + sp * dur;
    const du = sp > 1e-3 ? vu / sp : 0, dv = sp > 1e-3 ? vv / sp : 0, ahead = STEP / 2 + sp * dur;
    if (sp > 0.25) {
      CL.restT = 0;
      if (CL.still) {
        // set off: the pair furthest behind steps now, the other half a stride later
        CL.still = false;
        CL.next = Math.max(behind(1, pos, du, dv), behind(2, pos, du, dv)) >= Math.max(behind(0, pos, du, dv), behind(3, pos, du, dv)) ? 0 : 1;
        CL.due = 1; CL.phase = 0.5 - STEP / 2 / stride; CL.kick = true;
      } else {
        // the gait clock runs on distance: a step is due every half stride, the pairs take turns
        CL.phase += (sp * dt) / stride;
        if (CL.phase >= 0.5) { CL.phase -= 0.5; CL.due = Math.min(2, CL.due + 1); }
      }
      // a limb left far behind (a turn, a stop and go) steps with its pair at the next chance
      for (let i = 0; i < 4; i++) {
        if (CL.due || L[i].moving || wallPoint(TV, pos, HOME[i][0], HOME[i][1]).distanceTo(L[i].hold) < 0.95) continue;
        CL.due = 1; CL.next = PAIR_OF[i];
      }
    } else if ((CL.restT += dt) > 0.2) { CL.still = true; CL.due = 0; }
    // a pair steps only while the other pair holds on. In a pair the hand goes first (reach, then step), but going down the
    // foot does, and reaches lower. Going along the wall the leading hand reaches out wide and the trailing hand crosses over
    // to the far side of the body.
    if (CL.due > 0 && !moving(0) && !moving(1)) {
      // setting off, the first pair is quick: the other pair, still where it was, must not fall more than half a step behind
      const w = CL.kick ? Math.min(dur, (0.85 * STEP) / (2 * Math.max(sp, 1e-3))) : dur;
      const side = Math.abs(du), downV = Math.max(0, -dv), footFirst = dv < -0.5;
      for (const i of PAIR[CL.next]) {
        const first = (i >= 2) === footFirst, end = first ? 0.8 : 1, a = STEP / 2 + sp * w * end;
        const trail = HOME[i][0] * du < 0 ? 1 : 0, cross = i < 2 ? side * (trail ? .7 : -.25) : 0;
        // Leave reach for the trailing palm as the chest moves down or
        // across. Too high a crossover locks the elbow before lift-off.
        const lower = (i < 2 ? .065 : .12) * downV;
        startStep(i, w * 0.8, first ? 0 : w * 0.2, pos, P, du * a - HOME[i][0] * cross, dv * a - lower + (i < 2 ? .07 * side * trail : 0));
      }
      CL.next ^= 1; CL.due--; CL.kick = false;
    }
    // at rest, a limb far from home steps back in under the body, one pair at a time, slowly
    if (CL.still && CL.restT > 0.35 && !moving(0) && !moving(1)) {
      for (let p = 0; p < 2; p++) {
        let e = 0;
        for (const i of PAIR[p]) e = Math.max(e, wallPoint(TV, pos, HOME[i][0], HOME[i][1]).distanceTo(L[i].hold));
        if (e > 0.17) { for (const i of PAIR[p]) startStep(i, 0.36, 0, pos, P, 0, 0); CL.next = p ^ 1; break; }
      }
    }
    CL.last.copy(pos);
  }
  // Off the wall. Just over the top (a mantle) the body goes up and over the edge with the hands pressing on it; any other way
  // off, the limbs let go and ride with the body while the pose blends back.
  function climbOff(P, pos, ground) {
    if (!CL.used) return;
    if (CL.on) {
      CL.on = CL.running = false;
      for (const l of CL.limb) if (l.moving) { l.moving = l.grab = false; l.hold.copy(l.pos); }
      if (ground && pos.y - CL.last.y > 0.25 && CL.last.distanceToSquared(pos) < 16) {
        CL.mantle = 1;
        CL.mOff.subVectors(CL.last, pos);
        for (let sd = 0; sd < 2; sd++) {
          // the hands' spots on the roof, just in from the edge (the old wall's plane at the roof's height)
          wallPoint(CL.edge[sd], CL.last, sd ? 0.22 : -0.22, 0);
          CL.edge[sd].x -= CL.nx * 0.07; CL.edge[sd].z -= CL.nz * 0.07; CL.edge[sd].y = pos.y + WORLD.roofTrim;
        }
      }
    } else if (CL.mantle > 0 && CL.last.distanceToSquared(pos) >= 16) {
      CL.mantle = 0; // a respawn or teleport must leave the old edge behind
    } else if (CL.mantle > 0 && ground) {
      // Keep the pull-up anchored to the edge while a held stick starts
      // walking across the roof. Blend that travel in as the legs clear.
      CL.mOff.x += CL.last.x - pos.x;
      CL.mOff.z += CL.last.z - pos.z;
    }
    if (CL.mantle <= 0) {
      TV.subVectors(pos, CL.last);
      for (const l of CL.limb) { l.hold.add(TV); l.pos.add(TV); }
    }
    CL.last.copy(pos);
  }

  /* ---- the motion capture on the ground ---- */
  const WQ = new THREE.Quaternion(), WP = new THREE.Vector3();
  // nlerp from track a's frame i0 to i1 at t, added into MC.acc at weight w (each track stays in one hemisphere)
  function sampleInto(c, f, w) {
    const n = c.frames, fl = Math.floor(f), t = f - fl, i0 = ((fl % n) + n) % n, i1 = (i0 + 1) % n;
    for (let i = 0; i < BONES.length; i++) {
      const tr = c.tracks[i], o = i * 4;
      if (!tr) { MC.acc[o + 3] += w; continue; }
      const a = i0 * 4, b = i1 * 4;
      let x = tr[a] + (tr[b] - tr[a]) * t, y = tr[a + 1] + (tr[b + 1] - tr[a + 1]) * t, z = tr[a + 2] + (tr[b + 2] - tr[a + 2]) * t, ww = tr[a + 3] + (tr[b + 3] - tr[a + 3]) * t;
      // keep every clip on the same side as what is already summed for this bone
      if (MC.acc[o] * x + MC.acc[o + 1] * y + MC.acc[o + 2] * z + MC.acc[o + 3] * ww < 0) { x = -x; y = -y; z = -z; ww = -ww; }
      MC.acc[o] += x * w; MC.acc[o + 1] += y * w; MC.acc[o + 2] += z * w; MC.acc[o + 3] += ww * w;
    }
    const h = c.hips;
    if (h.length >= n * 3) {
      const a = i0 * 3, b = i1 * 3;
      MC.hips.x += (h[a] + (h[b] - h[a]) * t) * w; MC.hips.y += (h[a + 1] + (h[b + 1] - h[a + 1]) * t) * w; MC.hips.z += (h[a + 2] + (h[b + 2] - h[a + 2]) * t) * w;
    }
  }
  function groundClips(dt, hs, on, cr, hx, hy, hz) {
    MC.on += ((on && MC.data ? 1 : 0) - MC.on) * ease(dt, on ? 10 : 14);
    if (!MC.data || MC.on < 0.002) { if (!MC.data) MC.on = 0; return; }
    const L = MC.data.list;
    // which loops play, by ground speed: idle, then walk, jog and run; eased so starts and stops blend
    const a = smooth(0.15, 0.6, hs), b = smooth(1.4, 2.4, hs), c = smooth(2.9, 3.3, hs);
    MC.want[0] = 1 - a; MC.want[1] = a * (1 - b); MC.want[2] = a * b * (1 - c); MC.want[3] = a * b * c;
    // Hold the last grounded stride while it blends away. Launch speed
    // belongs to flight and mustn't advance a sprint under a planted foot.
    const stride = on ? ease(dt, 8) : 0;
    let sum = 0;
    for (let k = 0; k < 4; k++) { MC.w[k] += (MC.want[k] - MC.w[k]) * stride; sum += MC.w[k]; }
    for (let k = 0; k < 4; k++) MC.w[k] /= sum || 1;
    // the moving loops share one phase, advanced by the distance run over the blended stride, so a planted foot keeps still
    let move = 0, cyc = 0;
    for (let k = 1; k < 4; k++) { move += MC.w[k]; cyc += MC.w[k] * L[k].cycle; }
    cyc = move > 0.01 ? cyc / move : L[1].cycle;
    // Rope momentum can briefly carry a runner at several times the sprint
    // clip's speed. Keep those first strides legible through the landing.
    if (on) MC.phase = (MC.phase + dt * Math.min(hs / cyc, 2.15)) % 1;
    MC.idleT = (MC.idleT + dt) % L[0].duration;
    MC.acc.fill(0); MC.hips.set(0, 0, 0);
    for (let k = 0; k < 4; k++) if (MC.w[k] > 0.001) sampleInto(L[k], (k === 0 ? MC.idleT / L[0].duration : MC.phase) * L[k].frames, MC.w[k]);
    // the sampled turns, through each limb's rest fix, back to turns relative to the fixed parent
    const I = rig.I, g = MC.on;
    // Keep the mocap footfalls. At rest, settle back into the staggered
    // takeoff stance rather than planting both feet square to the ledge.
    const ready = skyline ? MC.w[0] : 0;
    const legW = g * (1 - cr) * (1 - .88 * ready), bodyW = g * (1 - .6 * cr) * (1 - .68 * ready);
    for (let i = 0; i < BONES.length; i++) {
      const o = i * 4, p = PARENT_I[i];
      WQ.set(MC.acc[o], MC.acc[o + 1], MC.acc[o + 2], MC.acc[o + 3]);
      if (WQ.lengthSq() < 1e-8) WQ.identity(); else WQ.normalize();
      MC.Dc[i].copy(p < 0 ? TQ.identity() : MC.Dc[p]).multiply(WQ); // the clip's own chain
      MC.D[i].copy(MC.Dc[i]).multiply(MC.corr[i]); // fixed for this rig's rest limbs
      MC.q[i].copy(p < 0 ? TQ.identity() : MC.D[p]).invert().multiply(MC.D[i]);
    }
    // The clips start on the left foot strike. Open the elbows away from
    // the jacket and drive the opposite shoulder on each fast stride.
    const effort = skyline ? MC.w[2] * .52 + MC.w[3] : 0;
    const pump = effort * Math.cos(MC.phase * TAU + .31);
    // blend into the code-built pose bone by bone, parents first, and write the bones
    for (let i = 0; i < BONES.length; i++) {
      const n = BONES[i], d = I[n], p = PARENT_I[i], side = n.startsWith("Left") ? 0 : n.startsWith("Right") ? 1 : -1;
      let w;
      if (n === "Head") w = g * 0.4; // the head mostly keeps looking where the camera looks
      else if (n === "neck") w = g;
      else if (/UpLeg|Leg|Foot|ToeBase/.test(n)) w = legW;
      else if (side >= 0) w = bodyW * (1 - ready) * (1 - S.reach[side]) * (side === 0 ? 1 - S.carry : 1); // a rope arm keeps reaching for its anchor (its yank is part of the reach); the carrying arm holds on
      else w = bodyW;
      // a bone the code-built pose leaves alone (the neck, the shoulders, the hands, the toes) has no turn of its own there
      const own = d.q;
      if (n === "neck" || /Shoulder|Hand$|ToeBase/.test(n)) own.identity();
      if (effort > .001) {
        if (n === "LeftArm" || n === "RightArm") {
          const sx = side === 0 ? 1 : -1;
          MC.q[i].premultiply(WQ.setFromEuler(E.set(.48 * sx * pump, 0, .19 * sx * effort)));
        } else if (n === "Spine02") {
          MC.q[i].premultiply(WQ.setFromEuler(E.set(.13 * effort, .12 * pump, .06 * pump)));
        }
      }
      own.slerp(MC.q[i], w);
      d.D.copy(p < 0 ? TQ.identity() : I[BONES[p]].D).multiply(own);
      setBone(d, own);
    }
    WP.set(hx, hy, hz).lerp(MC.hips, legW);
    rig.hips.position.copy(rig.hipsRest).add(WP.applyMatrix3(rig.armInv));
  }

  /* ---- the frame ---- */
  H.update = function update(dt, P, ropes, input) {
    dt = clamp(dt || 0, 0, 0.1);
    chestH = P.chest || 1.25;
    const pos = P.pos, vel = P.vel;
    // Update the skeleton, hand anchors and feet on the same tick as the body.
    for (const q of ghosts) if (q && q.g.visible) {
      q.t += dt;
      q.sk.material.opacity = GHOST.alpha * (1 - clamp(q.t / GHOST.life, 0, 1));
      if (q.t >= GHOST.life) q.g.visible = false;
    }
    handPos[0].set(pos.x - 0.3, pos.y + chestH, pos.z); handPos[1].set(pos.x + 0.3, pos.y + chestH, pos.z); // until the model shows
    headPos.set(pos.x, pos.y + 1.65, pos.z);
    H.mantling = false;
    if (!rig || !visible) return;
    S.time += dt;
    const t = S.time;
    const hs = Math.hypot(vel.x, vel.z), speed = Math.hypot(hs, vel.y), ground = !!P.onGround;
    const wall = P.wall, cling = !!wall;
    const lateral = cling && P.wallRun?.lateral;
    const speedBlend = lateral ? smooth(P.cfg.climb.speed, 12, Math.abs(P.wallRun.side)) : 0;
    CL.track += ((lateral ? Math.sign(P.wallRun.side) * speedBlend : 0) - CL.track) * ease(dt, 18);
    CL.bend = lateral && P.wallRun.corner ? Math.sin(Math.PI * P.wallRun.corner.t) : 0;
    const sideRun = Math.abs(CL.track);
    // Read the incoming path before the solver redirects it. Bring up
    // the free hands and open the dive just ahead of a head-on landing.
    let ready = 0;
    if (lateral) brushNormal.set(wall.nx, 0, wall.nz);
    else if (cling || ground) brushNormal.set(0, 0, 0);
    else if (P.wallHit?.into > 2) brushNormal.set(P.wallHit.nx, 0, P.wallHit.nz);
    if (P.cfg?.climb && !ground && !cling && hs > 5 && P.city?.raycast) {
      const h = P.city.raycast(pos.x, pos.y + chestH, pos.z, vel.x, vel.y, vel.z, .16 * speed + .6, HIT);
      if (h && Math.abs(h.ny) < P.cfg.climb.wallY) {
        const into = -(h.nx * vel.x + h.nz * vel.z);
        ready = smooth(.35, .72, into / hs) * smooth(.16, .015, (h.t - P.cfg.chestRadius) / speed);
        if (into > 2 && h.t * into / speed < 1.15) brushNormal.set(h.nx, 0, h.nz);
      }
    }
    CL.brace += (ready - CL.brace) * ease(dt, ready > CL.brace ? 30 : 16);
    if (cling && !S.prevWall) {
      // Carry the drawn orientation out of a trick. Continuing a flip
      // would rotate the whole body through the wall around pinned arms.
      S.tiltQ.copy(tilt.quaternion); S.yaw = root.rotation.y;
      S.roll = -1; S.flip = false;
    }

    /* -- events read from the state: a hard landing, a yank -- */
    if (ground && !S.prevGround && !S.prevWall && S.prevVy < -3 && S.roll < 0) S.land = clamp(-S.prevVy / 13, 0.3, 1);
    if (S.land > 0 && S.prevGround === false && ground) S.sqV = Math.min(S.sqV, -6 * S.land); // the landing squashes
    if (!ground && (S.prevGround || S.prevWall) && !cling && vel.y > 3) S.sqV = Math.max(S.sqV, 5); // a launch stretches
    S.land = Math.max(0, S.land - dt * 3.2);
    S.crouch += (S.land - S.crouch) * ease(dt, S.land > S.crouch ? 30 : 12);
    for (let i = 0; i < 2; i++) {
      const yc = P.yankCool ? P.yankCool[i] : 0;
      if (yc > S.prevYank[i] + 0.05) S.yank[i] = 1;
      S.prevYank[i] = yc;
      S.yank[i] = Math.max(0, S.yank[i] - dt * 3.6);
    }
    S.takeoff = ground || cling ? 0 : Math.min(1, S.takeoff + dt);
    S.prevGround = ground; S.prevVy = vel.y; S.prevWall = cling;
    S.cling += ((cling ? 1 : 0) - S.cling) * ease(dt, 14);

    /* -- the wall climb: holds and the gait (world), or the mantle over the top -- */
    if (cling) climbStep(dt, P, pos, vel, wall, lateral ? speedBlend : 1);
    else climbOff(P, pos, ground);
    CL.off.set(0, 0, 0);
    if (CL.mantle > 0) {
      // the body is already on the roof: draw it from the wall, pulling up on the edge first, then in over it
      CL.mantle = Math.max(0, CL.mantle - dt / MANTLE_T);
      const k = 1 - CL.mantle, fh = 1 - smooth(0.32, 1, k);
      CL.off.set(CL.mOff.x * fh, CL.mOff.y * (1 - smooth(0, 0.58, k)), CL.mOff.z * fh);
    }
    // wC blends the climbing body in and out; the hands and feet are fully on their holds (wL) once the grab's reach is done,
    // which starts from where they were drawn. The hands press on the edge over the top while the arms can reach it.
    const wC = CL.used ? S.cling : 0, wL = CL.on ? Math.max(wC, smooth(0, 0.22, CL.grabT)) : wC;
    const press = cling ? CL.pressure * smooth(0, .085, CL.grabT) * (1 - smooth(.085, .31, CL.grabT)) : 0;
    const palms = cling ? Math.max(wL, smooth(2, 9, wall.into || 0) * (.92 + .08 * smooth(0, .075, CL.grabT))) : wL;
    const wM = CL.mantle > 0 ? 1 - smooth(0.3, 0.55, 1 - CL.mantle) : 0;

    /* -- the ropes: which arm reaches, and where the anchors are -- */
    let nAtt = 0, nReach = 0;
    anchorMix.set(0, 0, 0);
    for (let i = 0; i < 2; i++) {
      const r = P.ropes[i];
      const on = r.state !== "idle";
      S.reach[i] += ((on ? 1 : 0) - S.reach[i]) * ease(dt, on ? 22 : 9);
      if (on) { nReach++; anchorMix.x += r.anchor.x; anchorMix.y += r.anchor.y; anchorMix.z += r.anchor.z; }
      if (r.state === "attached") nAtt++;
    }
    if (nReach) anchorMix.multiplyScalar(1 / nReach);

    /* -- the camera's yaw, for the move wish and the head -- */
    let camYaw = S.yaw, camPitch = 0;
    if (input && input.head) {
      V.w.copy(FWD).applyQuaternion(input.head.quat);
      camYaw = Math.atan2(-V.w.x, -V.w.z); camPitch = Math.asin(clamp(V.w.y, -1, 1));
    }
    if (skyline) {
      // Reuse the collision grid for one directional visibility sample at
      // chest height. Smooth shadow boundaries and reset on teleports.
      const sun = LIGHT.value;
      probeAge += dt;
      const moved = lastProbe.distanceToSquared(pos);
      const snap = moved > 64 || !Number.isFinite(probeAge);
      if (probeAge > .05 || moved > 16) {
        clearSun = !P.city?.raycast?.(pos.x, pos.y + chestH, pos.z, sun.x, sun.y, sun.z, 420, sunHit);
        lastProbe.copy(pos);
        probeAge = 0;
      }
      const exposure = clearSun ? 1 - .76 * night : 0;
      sunlit.value += (exposure - sunlit.value) * (snap ? 1 : ease(dt, 11));
    } else {
      // key light: from behind the camera, above and a little left, leaning toward the sun
      const cyw = Math.cos(camYaw), syw = Math.sin(camYaw), cpt = Math.cos(camPitch), spt = Math.sin(camPitch);
      const fx = -syw * cpt, fy = spt, fz = -cyw * cpt, ux = -syw * -spt, uy = cpt, uz = -cyw * -spt; // forward, up
      const rx = cyw, rz = -syw; // right
      V.w.set(-fx * 0.95 + ux * 0.55 - rx * 0.3 + SUN_DIR.x * 0.2, -fy * 0.95 + uy * 0.55 + SUN_DIR.y * 0.2, -fz * 0.95 + uz * 0.55 - rz * 0.3 + SUN_DIR.z * 0.2).normalize();
      LIGHT.value.copy(V.w);
    }
    let wx = 0, wz = 0;
    if (input && input.move) {
      const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
      wx = -fz * input.move.x + fx * input.move.y; wz = fx * input.move.x + fz * input.move.y;
    }
    const wish = Math.hypot(wx, wz);

    /* -- body yaw: velocity in the air, the move direction on the ground, the anchor when hanging still -- */
    let want = null;
    if (cling) {
      const climbYaw = -.48 * CL.vu / Math.max(9, speed) * Number(CL.running);
      want = Math.atan2(wall.nx, wall.nz) + climbYaw * (1 - sideRun) + 1.33 * CL.track;
    }
    else if (nReach && (ground ? hs < 2.5 : hs < 2)) want = Math.atan2(-(anchorMix.x - pos.x), -(anchorMix.z - pos.z));
    else if (hs > (ground ? 0.7 : 2)) want = Math.atan2(-vel.x, -vel.z);
    else if (ground && wish > 0.1) want = Math.atan2(-wx, -wz);
    if (!S.inited) { S.yaw = input && input.head ? camYaw : 0; S.inited = true; }
    else if (want != null) S.yaw = wrap(S.yaw + wrap(want - S.yaw) * ease(dt, lateral ? 20 : ground || cling ? 11 : 7));

    /* -- pose weights -- */
    const fall = smooth(14, -8, vel.y);          // 0 rising .. 1 falling
    // The palm reaches immediately. Hips leave the push-off leg next,
    // then the rear heel clears the edge as line tension comes on.
    const push = skyline && !cling ? smooth(0, .125, S.takeoff) : 1;
    S.air += ((ground || cling ? 0 : 1) - S.air) * ease(dt, 14);
    S.run += ((ground ? smooth(0.35, 1.6, hs) : 0) - S.run) * ease(dt, 10);
    S.swing += (((!ground && !cling && nAtt) ? 1 : 0) - S.swing) * ease(dt, nAtt ? 10 : 8);
    S.rise += (fall - S.rise) * ease(dt, 12);
    // Measure the line in the plane of travel. The low point is where
    // the anchor passes overhead, even if the launch is almost level.
    const grip = (P.ropes[0].state === "attached" ? 1 : 0) | (P.ropes[1].state === "attached" ? 2 : 0);
    // A brief two-hand overlap is a catch too. The outgoing wrist
    // stays on its line while the new shoulder absorbs the transfer.
    if (grip & ~S.grip) S.catchAge = 0;
    S.grip = grip;
    if (grip) {
      S.catchAge += dt;
      const side = grip === 2 ? 1 : grip === 1 ? -1 : 0;
      S.load += (side - S.load) * ease(dt, 13);
      // A two-hand catch still has a leading leg. Keep that choice through release.
      if (side) S.lead += (side - S.lead) * ease(dt, 10);
      const ahead = ((anchorMix.x - pos.x) * vel.x + (anchorMix.z - pos.z) * vel.z) / Math.max(1, hs);
      const angle = Math.atan2(ahead, Math.max(.5, anchorMix.y - pos.y - chestH));
      const weight = smooth(0, .33, S.catchAge);
      S.sweep += (weight - S.sweep) * ease(dt, 16);
      S.lift += (smooth(.51, -.63, angle) * weight * smooth(1, 9, speed) - S.lift) * ease(dt, 12);
    } else {
      // Release the previous leg drive before a second hand takes over.
      const relax = ground || cling ? 14 : 5;
      S.sweep *= Math.exp(-dt * relax);
      S.lift *= Math.exp(-dt * relax);
      S.load *= Math.exp(-dt * relax);
    }
    // Relative wind at the shoulders changes with steering and with the
    // vertical component of the launch, independently of the frame clock.
    const cross = (vel.x * Math.cos(S.yaw) - vel.z * Math.sin(S.yaw)) / Math.max(6, hs);
    S.drift += (clamp(3 * cross, -1, 1) - S.drift) * ease(dt, 7);
    // the dive: no rope, not on a wall, falling fast with time to spare before the floor below. It comes in over a fifth of a
    // second and holds until a quarter second before the floor, where the hero tucks for the landing roll (or a rope catches)
    let diveWant = 0;
    if (S.glideOn && !ground && !cling && !nAtt) diveWant = 1; // the glide: a flat swan dive with the arms spread
    else if (!ground && !cling && !nAtt && vel.y < (S.dive > 0.5 ? -5 : -8)) {
      const c = P.city;
      let floor = 0;
      if (c && c.topBelow) { const tb = c.topBelow(pos.x, pos.y - 0.05, pos.z, 0.3); floor = tb ? tb.y : c.isWater(pos.x, pos.z) ? 0 : c.groundY(pos.x, pos.z); }
      const v = -vel.y, drop = Math.max(0, pos.y - floor), g = (P.cfg && P.cfg.gravity) || DIVE_G, tt = (-v + Math.sqrt(v * v + 2 * g * drop)) / g;
      diveWant = tt > (S.dive > 0.5 ? 0.25 : 1.3) ? 1 : 0;
    }
    diveWant *= 1 - ready;
    S.dive += (diveWant - S.dive) * ease(dt, ready > .1 ? 20 : diveWant ? 5 : 16);
    if (S.dive < 0.001) S.dive = 0;
    // Angle controls the spine. Airspeed draws the elbows in, with the
    // trailing heels following later. Glide opens even in a steep dive.
    const descent = Math.atan2(Math.max(0, -vel.y), Math.max(6, hs));
    S.glide += ((S.glideOn && diveWant ? 1 : 0) - S.glide) * ease(dt, 10);
    const streamline = diveWant && !S.glideOn ? smooth(11, 49, -vel.y) : 0;
    S.stream += (streamline - S.stream) * ease(dt, 7);
    S.heels += (S.stream - S.heels) * ease(dt, 6);
    S.diveAgo = S.dive > 0.3 ? 0 : S.diveAgo + dt;
    H.diving = !ground && !nAtt && S.diveAgo < 0.45; // physics rolls a landing that comes from a dive
    // the landing roll, the punches, a hit, and the carry run on their own clocks
    if (S.roll >= 0) { S.roll += dt; if (S.roll > S.rollDur) { S.roll = -1; S.flip = false; } }
    if (S.atk) { S.atkT += dt; if (S.atkT > S.atk.dur) S.atk = null; }
    S.hitT += dt;
    S.carry += ((S.carryOn ? 1 : 0) - S.carry) * ease(dt, 10);
    const freq = clamp(0.7 + 0.25 * (cling ? speed : hs), 0.7, 2.4); // on a wall the climb speed sets the hands' pace
    S.phase = (S.phase + dt * freq * TAU) % (TAU * 100);

    /* -- body orientation: the up axis leans toward the rope and into the velocity -- */
    V.u.set(0, 1, 0);
    if (!ground && !cling) {
      const lean = smooth(2, 18, hs);
      if (nAtt) {
        V.a.set(anchorMix.x - pos.x, anchorMix.y - (pos.y + chestH), anchorMix.z - pos.z).normalize();
        V.u.addScaledVector(V.a, (skyline ? 1.1 : .5) * S.swing);
      }
      if (hs > .1) {
        const pitch = skyline ? push * (.39 + .35 * S.rise - (.28 + .87 * S.lift) * S.swing) : .28 - .15 * S.swing;
        V.u.x += (vel.x / hs) * lean * pitch;
        V.u.z += (vel.z / hs) * lean * pitch;
      }
    }
    V.u.normalize();
    if (S.dive > 0.001 && speed > 0.1) {
      // head first along the flight; a little of the facing direction makes a straight drop pitch forward through face-down
      V.n.set(vel.x / speed - Math.sin(S.yaw) * 0.35, vel.y / speed, vel.z / speed - Math.cos(S.yaw) * 0.35).normalize();
      // Keep the chest in profile against the steep chase camera.
      if (skyline) {
        // Bank about the current heading, including flights back across
        // the city. The assisted avenue happens to point down world -Z.
        const sway = .26 * S.drift - (.78 + .39 * S.stream - .56 * S.glide) * S.lead;
        const pitch = .21 * S.glide - (.05 + .55 * descent) * (1 - S.glide);
        const elevation = Math.tan(pitch) * Math.hypot(1, sway);
        V.n.set(-Math.sin(S.yaw) + sway * Math.cos(S.yaw), elevation, -Math.cos(S.yaw) - sway * Math.sin(S.yaw)).normalize();
      }
      V.u.lerp(V.n, S.dive).normalize();
    }
    if (lateral) {
      // The wall supports the feet, the upper body banks out over them.
      const bank = (.66 + .18 * CL.bend) * sideRun;
      const lean = .23 * sideRun / Math.max(speed, 1);
      V.u.x += wall.nx * bank + vel.x * lean;
      V.u.z += wall.nz * bank + vel.z * lean;
      V.u.normalize();
    }
    if (!cling && P.wallHit?.into > 2) {
      // A glancing shoulder deflects the chest, leaving the rope grip and yaw alone.
      const h = P.wallHit, k = .23 * smooth(2, 12, h.into) * Math.sin(Math.PI * clamp(h.age / .25, 0, 1));
      V.u.x += h.nx * k; V.u.z += h.nz * k; V.u.normalize();
    }
    // into the root's frame (root turns by the yaw), then the shortest turn from up
    const c = Math.cos(S.yaw), s = Math.sin(S.yaw);
    V.a.set(V.u.x * c - V.u.z * s, V.u.y, V.u.x * s + V.u.z * c); // Ry(−yaw) · u
    QA.setFromUnitVectors(UP, V.a);
    S.tiltQ.slerp(QA, ease(dt, cling ? 19 : 9 + 12 * CL.brace));
    // the roll: one forward turn about the hips' side axis, tucked into a ball low over the ground
    let rollK = 0, tuck = 0;
    if (S.roll >= 0) {
      rollK = clamp(S.roll / S.rollDur, 0, 1);
      tuck = Math.sin(Math.PI * Math.min(1, rollK * (S.flip ? 1 : 1.15)));
      const turn = TAU * smooth(0, S.flip ? .94 : .85, rollK);
      // Compose the turn with the incoming orientation. Replacing it on
      // frame one snapped a pitched dive upright before the flip began.
      QA.setFromAxisAngle(XAX, -turn);
      tilt.quaternion.copy(S.tiltQ);
      // Aerial somersaults pass over one shoulder. Leave the grounded
      // roll on its original axis and return to level before opening.
      if (skyline && S.flip) tilt.rotateZ(.37 * S.lead * tuck);
      tilt.quaternion.multiply(QA);
    }
    else tilt.quaternion.copy(S.tiltQ);
    // a hit: the body rocks back from the blow
    if (S.hitT < 0.4) { const k = Math.sin(Math.PI * S.hitT / 0.4) * 0.35; QA.setFromAxisAngle(XAX, k); tilt.quaternion.multiply(QA); }
    H.mantling = CL.mantle > 0;
    root.position.set(pos.x + CL.off.x, pos.y + CL.off.y, pos.z + CL.off.z);
    root.rotation.set(0, S.yaw + (skyline ? P.turn || 0 : 0), 0);
    if (skyline) tilt.rotateZ(P.bank || 0);
    tilt.position.set(0, chestH - (S.flip ? .16 : chestH - ROLL_PIVOT) * tuck, 0);
    holder.position.set(0, -chestH, 0);
    // squash and stretch about the feet, keeping the volume: a spring (substeps keep the spring stable)
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      S.sqV += (-300 * S.sq - 16 * S.sqV) * h;
      S.sq += S.sqV * h;
    }
    if (cling || S.roll >= 0) { S.sq = 0; S.sqV = 0; }
    S.sq = clamp(S.sq, -0.25, 0.25);
    const sy = 1 + 0.8 * S.sq, sxz = 1 / Math.sqrt(sy);
    holder.scale.set(sxz, sy, sxz);
    // the smear: at over SMEAR.from m/s the body stretches along its flight, thinner across (volume kept), about the chest
    S.smear = S.smearOn && !cling && S.roll < 0 ? clamp((speed - SMEAR.from) / SMEAR.span, 0, 1) * SMEAR.max : 0;
    if (S.smear > 1e-3) {
      // the velocity in the tilt's frame (root turns by the yaw, tilt by tiltQ)
      SM.v.set(vel.x, vel.y, vel.z).applyAxisAngle(UP, -S.yaw).applyQuaternion(QA.copy(tilt.quaternion).invert()).normalize();
      SM.b.set(0, 1, 0); if (Math.abs(SM.v.y) > 0.9) SM.b.set(1, 0, 0);
      SM.c.crossVectors(SM.v, SM.b).normalize(); SM.b.crossVectors(SM.c, SM.v);
      SM.r.makeBasis(SM.v, SM.b, SM.c);
      const along = 1 + S.smear, across = 1 / Math.sqrt(along);
      SM.s.makeScale(along, across, across);
      smear.matrix.copy(SM.r).multiply(SM.s).multiply(SM.t.copy(SM.r).transpose());
    } else smear.matrix.identity();
    smear.matrixWorldNeedsUpdate = true;
    root.updateMatrixWorld(true);
    holder.getWorldQuaternion(HQ);
    QB.copy(HQ).invert(); // world → model frame
    HP.setFromMatrixPosition(holder.matrixWorld);
    // A brush can last longer than the impact animation. Track that
    // facade while it is within arm's reach, even while sliding past it.
    let surface = null;
    if (brushNormal.lengthSq() > .5) {
      const h = P.city.raycast(pos.x, pos.y + chestH, pos.z, -brushNormal.x, 0, -brushNormal.z, 1.15, HIT);
      if (h) {
        brushNormal.set(h.nx, 0, h.nz).normalize();
        surface = (h.x - HP.x) * brushNormal.x + (h.z - HP.z) * brushNormal.z;
        plane.copy(brushNormal).applyQuaternion(QB);
      } else brushNormal.set(0, 0, 0);
    }

    /* -- the pose, layer by layer -- */
    const I = rig.I, wR = S.run, wA = S.air * push, wS = S.swing * push, cr = S.crouch * (1 - push * S.air);
    let hipsDx = 0, hipsDy = -0.02 + Math.sin(t * 1.9) * 0.004, hipsDz = 0, lean = 0.02 + Math.sin(t * 1.9 + 0.4) * 0.01, twist = 0, bank = 0, hipTw = 0;
    const stanceX = 0.12, ay = rig.ankleY, az = -0.05;
    for (let sd = 0; sd < 2; sd++) {
      const sx = sd === 0 ? 1 : -1;
      // idle: feet flat under the hips, arms hang with the elbows a little forward
      foot[sd].p.set(sx * stanceX, ay, az); foot[sd].pitch = 0; foot[sd].yaw = 0; pole[sd].copy(POLE[sd]);
      setArm(sd, sx * 0.1, -1, 0.05, sx * 0.14, -1, 0.42);
    }
    if (skyline) {
      const wait = (1 - wR) * (1 - wA) * (1 - wC);
      const breath = Math.sin(t * 2.3);
      hipsDx += (.035 + .012 * Math.sin(t * 1.16)) * wait;
      hipsDy -= (.049 - .007 * breath) * wait;
      hipsDz -= .035 * wait;
      hipTw -= .36 * wait;
      twist += (.77 + .07 * breath) * wait;
      lean += (.32 - .025 * breath) * wait;
      bank += .07 * wait;
      foot[0].p.set(.17, ay, .115); foot[0].yaw = .1;
      foot[1].p.set(-.16, ay, -.21); foot[1].yaw = -.45;
      setArm(0, .39, -.77, -.53, .27, -.81, .62);
      setArm(1, -.21, -.9, -.39, -.24, -.57, .8);
    }
    // Procedural stride while the clips load and for the offline
    // fallback. Bend knees by rotating the bones, never by moving a joint.
    if (wR > .001) {
      const ph = S.phase, stride = clamp(hs / 3.5, .26, 1);
      hipsDy -= (.045 + .028 * Math.cos(ph * 2)) * wR;
      lean += .19 * wR;
      hipTw += .15 * wR * Math.sin(ph);
      twist -= .26 * wR * Math.sin(ph);
      for (let sd = 0; sd < 2; sd++) {
        const sx = sd ? -1 : 1, th = ph + sd * Math.PI;
        const drive = Math.sin(th), lift = Math.max(0, Math.cos(th));
        foot[sd].p.set(sx * (.13 + .08 * lift), ay + .39 * lift * stride, az + .4 * drive * stride);
        foot[sd].pitch = lift * (.57 - .4 * drive);
        pole[sd].set(sx * (.18 + .24 * lift), .24, 1);
        V.a.set(sx * .2, -.79, -.76 * drive).normalize();
        V.b.set(sx * .12, .14 - .75 * drive, .82).normalize();
        arm[sd].up.lerp(V.a, wR).normalize();
        arm[sd].fore.lerp(V.b, wR).normalize();
      }
    }
    // Release into a running leap. Open the leading arm above the
    // shoulder, then peel both arms away as gravity takes the chest.
    const lead = S.lead, drift = S.drift;
    if (wA > .001) {
      const fall = S.rise;
      for (let sd = 0; sd < 2; sd++) {
        const sx = sd ? -1 : 1, knee = .5 + .5 * sx * lead;
        const open = 1 - knee;
        V.a.set(sx * (.6 + .35 * fall), -.56 + .88 * open + fall * (.48 - .56 * open) + .22 * sx * drift,
          -.72 + 1.22 * open - .64 * fall * open).normalize();
        V.b.set(sx * (.49 + .24 * fall), -.68 + 1.36 * open - .34 * fall * open + .13 * sx * drift,
          -.06 + .64 * open + .27 * fall).normalize();
        arm[sd].up.lerp(V.a, wA).normalize();
        arm[sd].fore.lerp(V.b, wA).normalize();
        V.k.set(sx * (.21 + .18 * fall + .09 * knee) + .12 * drift,
          ay + .14 + .43 * knee - .22 * knee * fall, -.49 + .61 * knee - .42 * knee * fall);
        foot[sd].p.lerp(V.k, wA);
        foot[sd].pitch += (.84 - .56 * knee - foot[sd].pitch) * wA;
        foot[sd].yaw += .19 * sx * wA;
        pole[sd].lerp(V.a.set(sx * (.32 + .56 * knee), .19, 1), wA);
      }
      hipsDy += (-.038 - hipsDy) * wA;
      lean += (.19 - .25 * fall - lean) * wA;
      twist += (.61 * lead + .27 * drift) * wA;
      hipTw -= (.31 * lead + .17 * drift) * wA;
      bank += (-.21 * lead + .27 * drift) * wA;
    }
    // dive: the arms from a wide swan spread to tucked back along the hips as the speed builds, the legs straight and together,
    // the toes pointed, the back a little arched
    const wD = S.dive;
    if (wD > 0.001) {
      const tuck = skyline || S.glideOn ? 0 : smooth(10, 30, speed);
      for (let sd = 0; sd < 2; sd++) {
        const sx = sd === 0 ? 1 : -1, fl = 0.04 * Math.sin(t * 13 + sd * 1.3) * (1 - tuck); // a flutter in the spread
        V.a.set(sx * 0.8, -0.45 + fl, -0.35); V.b.set(sx * 0.75, -0.4 + fl, -0.5);
        V.c.set(sx * 0.28, -0.82, -0.5); V.n.set(sx * 0.2, -0.78, -0.6);
        if (skyline) {
          // Open into the wind. The elbows lead their wrists as the
          // shoulder blades roll. Avoid identical straight arms in plan.
          const wing = sx * (.79 * lead - .49 * drift);
          const sweep = S.stream, spread = S.glide;
          const arc = Math.sin(Math.PI * sweep);
          V.a.set(sx * (.87 + .16 * spread - .61 * sweep), -.31 + .17 * wing + .39 * spread - .52 * sweep,
            -.34 - .18 * wing - .19 * arc);
          V.b.set(sx * (.74 + .31 * spread - .49 * sweep), -.08 + .34 * wing + .17 * spread - .75 * sweep,
            .14 + .21 * wing - .48 * sweep + .23 * wing * arc);
        }
        V.a.lerp(V.c, tuck).normalize(); V.b.lerp(V.n, tuck).normalize();
        arm[sd].up.lerp(V.a, wD).normalize(); arm[sd].fore.lerp(V.b, wD).normalize();
        V.k.set(sx * 0.07, ay - 0.02, az - 0.1);
        if (skyline) {
          const kick = sx * (.83 * lead + .29 * drift);
          const width = .225 + .105 * kick + .063 * S.glide;
          const flex = (1 - .78 * S.heels) * (.56 + .44 * kick);
          V.k.set(sx * (width + (.12 - width) * S.heels), ay + .41 * flex, az - .12 - .34 * flex);
          pole[sd].lerp(V.c.set(sx * (.66 + .26 * kick), .12, 1), wD);
          foot[sd].yaw += (sx * (.12 + .24 * flex) - foot[sd].yaw) * wD;
        }
        foot[sd].p.lerp(V.k, wD);
        foot[sd].pitch += (1.0 - foot[sd].pitch) * wD;
      }
      hipsDy = hipsDy * (1 - wD) + 0.01 * wD;
      lean = lean * (1 - wD) - 0.14 * wD;
      if (skyline) {
        const roll = (.46 - .32 * S.glide) * lead + .31 * drift;
        hipTw += (-.43 * roll - hipTw) * wD;
        twist += (roll + .26 * drift - twist) * wD;
        bank += (.24 * drift - .17 * lead * (1 - S.stream) - bank) * wD;
      }
    }
    // Stretch across the release, then fold one knee and open the other
    // leg. Counter-rotate the pelvis to lead the recovery with the chest.
    if (skyline && P.coil > .001) {
      const w = P.coil, lead = (P.coilSide || P.turn) > 0 ? 1 : 0;
      twist += .48 * w * (lead ? 1 : -1);
      hipTw -= .29 * w * (lead ? 1 : -1);
      for (let sd = 0; sd < 2; sd++) {
        const sx = sd ? -1 : 1, folded = sd === lead;
        if (folded) pole[sd].lerp(V.a.set(.37 * sx, 1, .26), w);
        V.k.set(sx * (folded ? .25 : .56), ay + (folded ? .52 : .22), az + (folded ? .29 : -.36));
        foot[sd].p.lerp(V.k, w);
        foot[sd].pitch += (.76 - foot[sd].pitch) * w;
        V.a.set(sx * .86, folded ? -.42 : .48, -.22).normalize();
        V.b.set(sx * .67, folded ? -.17 : .29, folded ? .56 : -.38).normalize();
        arm[sd].up.lerp(V.a, w).normalize();
        arm[sd].fore.lerp(V.b, w).normalize();
      }
    }
    // the roll: knees to the chest, arms round the shins, chin down
    if (tuck > 0.001) {
      for (let sd = 0; sd < 2; sd++) {
        const sx = sd === 0 ? 1 : -1;
        const offset = S.flip ? sx * lead : 0;
        // As the ankle passes the hip the knee must point up toward
        // the chest. A forward pole here flips the shin over the thigh.
        pole[sd].lerp(V.a.set(.31 * sx, 1, .14), smooth(.12, .76, tuck));
        V.k.set(sx * (.16 + .05 * offset), ay + .51 + .065 * offset, az + .39 - .064 * offset);
        foot[sd].p.lerp(V.k, tuck);
        foot[sd].pitch += (0.9 - foot[sd].pitch) * tuck;
        V.a.set(sx * (.3 + .22 * offset), -.55 - .26 * offset, .78).normalize(); V.b.set(-sx * .25, -.3 + .42 * offset, .9).normalize();
        arm[sd].up.lerp(V.a, tuck).normalize(); arm[sd].fore.lerp(V.b, tuck).normalize();
      }
      hipsDy -= 0.12 * tuck; lean += 0.6 * tuck;
    }
    // a punch (straight arm from the shoulder, the hips turn into it) or a kick (the leg out in front, the body leaning back)
    if (S.atk) {
      const k = Math.sin(Math.PI * clamp(S.atkT / S.atk.dur, 0, 1)), sd = S.atk.side, sx = sd === 0 ? 1 : -1;
      if (S.atk.kind === "kick") {
        V.k.set(sx * 0.1, ay + 0.78, az + 0.8);
        foot[sd].p.lerp(V.k, k); foot[sd].pitch += (-0.3 - foot[sd].pitch) * k;
        lean -= 0.2 * k; hipTw += sx * 0.25 * k;
        for (let a = 0; a < 2; a++) { const ax = a === 0 ? 1 : -1; V.a.set(ax * 0.7, -0.3, 0.3).normalize(); arm[a].up.lerp(V.a, k).normalize(); arm[a].fore.lerp(V.a, k).normalize(); }
      } else {
        V.a.set(sx * 0.12, 0.12, 1).normalize();
        arm[sd].up.lerp(V.a, k).normalize(); arm[sd].fore.lerp(V.a, k).normalize();
        const o = 1 - sd, ox = o === 0 ? 1 : -1; // the other fist guards the face
        V.a.set(ox * 0.25, -0.45, 0.55).normalize(); V.b.set(-ox * 0.35, 0.75, 0.3).normalize();
        arm[o].up.lerp(V.a, k * 0.8).normalize(); arm[o].fore.lerp(V.b, k * 0.8).normalize();
        twist += -sx * 0.35 * k; lean += 0.12 * k;
      }
    }
    // carrying someone over the left shoulder: the left arm holds the legs, the body leans into the weight
    if (S.carry > 0.001) {
      V.a.set(0.25, 0.75, 0.35).normalize(); V.b.set(-0.55, 0.45, -0.4).normalize();
      arm[0].up.lerp(V.a, S.carry).normalize(); arm[0].fore.lerp(V.b, S.carry).normalize();
      lean += 0.1 * S.carry;
    }
    // Catch, lengthen, pump. Key the shoulders first and drive the
    // opposite knee across the bottom. The hand contact is solved below.
    const swing = smooth(0, 1, wS) * (1 - tuck) * (1 - wD) * (1 - S.carry);
    if (swing > .001 && !S.atk) {
      const pull = S.load;
      const hang = S.sweep, drive = smooth(.17, .88, S.lift);
      const kick = smooth(.66, .99, S.lift);
      const wind = Math.sin(Math.PI * S.lift);
      for (let sd = 0; sd < 2; sd++) {
        const sx = sd ? -1 : 1, front = .5 + .5 * sx * lead;
        // The rear heel flicks up on the catch. It drops under the
        // hips *before* the other knee drives, then trails the kick.
        const rear = (1 - front) * (1 - .26 * hang) * (1 - smooth(.05, .43, S.lift));
        const knee = front * (.08 + .87 * drive) + .87 * rear;
        V.k.set(sx * (.14 + .18 * knee + .08 * wind + .18 * kick * front + .073 * rear) + pull * .135 * wind,
          ay + .02 + .52 * knee + .03 * wind - .11 * kick * front + .17 * kick * (1 - front),
          -.27 + .23 * hang - .24 * rear + front * (.13 * drive + .23 * kick) - .37 * (1 - front) * drive);
        foot[sd].p.lerp(V.k, swing);
        foot[sd].pitch += (.66 + .21 * rear - .48 * front * drive - foot[sd].pitch) * swing;
        foot[sd].yaw += (.22 * sx * knee - foot[sd].yaw) * swing;
        pole[sd].lerp(V.a.set(sx * (.26 + .72 * knee), .18, 1), swing);
        // The free elbow trails the shoulder. The wrist follows it
        // through the low point before turning into the next reach.
        V.a.set(sx * (.32 + .72 * wind + .15 * kick), -.72 + .74 * wind + .34 * kick, -.89 + .61 * kick).normalize();
        V.b.set(sx * (.42 + .56 * wind - .22 * kick), -.88 + .52 * wind + 1.37 * kick, .58 - 1.06 * wind + .33 * drive).normalize();
        arm[sd].up.lerp(V.a, swing).normalize();
        arm[sd].fore.lerp(V.b, swing).normalize();
      }
      hipsDx += (.075 * pull - hipsDx) * swing;
      hipsDy += (-.04 + .047 * wind - .07 * drive - hipsDy) * swing;
      hipsDz += (.066 * hang - .13 * drive - hipsDz) * swing;
      lean += (.25 - .37 * hang + .52 * drive - lean) * swing;
      twist += (pull * (.6 + .42 * wind - .84 * kick) - twist) * swing;
      hipTw += (-lead * (.18 + .27 * drive) - hipTw) * swing;
      // A positive bank raises the left shoulder in model space.
      bank += (-pull * (.06 + .28 * wind + .07 * kick) - bank) * swing;
    }
    // land: a crouch, arms out, a forward lean
    if (cr > 0.001) {
      hipsDy -= 0.3 * cr; lean += 0.4 * cr;
      for (let sd = 0; sd < 2; sd++) {
        const sx = sd === 0 ? 1 : -1;
        foot[sd].p.x += sx * 0.07 * cr; foot[sd].p.z += 0.03 * cr;
        V.a.set(sx * 0.6, -0.7, 0.35).normalize(); V.b.set(sx * 0.6, -0.5, 0.6).normalize();
        arm[sd].up.lerp(V.a, cr); arm[sd].fore.lerp(V.b, cr);
        arm[sd].up.normalize(); arm[sd].fore.normalize();
      }
    }
    if (CL.brace > .001 && !S.atk) {
      for (let sd = 0; sd < 2; sd++) {
        const sx = sd ? -1 : 1;
        arm[sd].up.lerp(V.a.set(sx * .65, -.46, .60), CL.brace).normalize();
        arm[sd].fore.lerp(V.b.set(-sx * .41, .65, .64), CL.brace).normalize();
      }
    }
    // the rope arms reach along the rope to the anchor; a yank snaps the elbow back
    for (let sd = 0; sd < 2; sd++) {
      const r = P.ropes[sd], w = S.reach[sd];
      if (w < 0.001) continue;
      const sx = sd === 0 ? 1 : -1;
      const shoulder = I[sd === 0 ? "LeftArm" : "RightArm"].b;
      shoulder.getWorldPosition(V.k);
      V.a.set(r.anchor.x - V.k.x, r.anchor.y - V.k.y, r.anchor.z - V.k.z);
      if (V.a.lengthSq() < 1e-4) V.a.set(0, 1, 0);
      V.a.normalize().applyQuaternion(QB); // model frame
      const y = S.yank[sd];
      V.b.copy(V.a); // upper arm
      V.c.copy(V.a); // forearm
      // Let the elbow absorb the catch. Opposed offsets keep the
      // forearm and upper arm centred on the line as it goes taut.
      const flex = (.06 + .26 * (1 - S.sweep)) * wS;
      V.n.set(sx, -.45, -.35).addScaledVector(V.a, -V.n.dot(V.a));
      V.b.addScaledVector(V.n, flex).normalize();
      V.c.addScaledVector(V.n, -flex).normalize();
      if (y > 0.01) {
        V.n.set(sx * 0.3, -0.5, -0.8).normalize(); V.b.lerp(V.n, 0.85 * y).normalize();
        V.n.set(sx * 0.15, 0.25, 0.95).normalize(); V.c.lerp(V.n, 0.9 * y).normalize();
        lean += 0.2 * y * w;
      }
      arm[sd].up.lerp(V.b, w).normalize(); arm[sd].fore.lerp(V.c, w).normalize();
    }
    // on a wall: chest in close, hips toward the hand that pulls, knees out wide (a frog crouch), the feet on their holds. The
    // hands go on their holds with the arm IK once the spine is posed (below).
    if (wC > 0.001) {
      const L = CL.limb, nx = CL.nx, nz = CL.nz, sp = Math.hypot(CL.vu, CL.vv), mv = smooth(0.2, 1.5, sp);
      const du = sp > 0.01 ? CL.vu / sp : 0, dv = sp > 0.01 ? CL.vv / sp : 0;
      const pull = held(1) - held(0); // +1 while the right hand pulls and the left reaches
      const reach = 1 - Math.min(held(0), held(1)); // a hand is off the wall: the body sags on the other, then pulls up
      const br = Math.sin(t * 1.6), shift = (Math.sin(t * 0.55) * 0.7 + Math.sin(t * 1.37 + 1) * 0.3) * (1 - mv); // breath, idle shifts
      const drive = CL.running ? Math.sin(TAU * CL.stride) * smooth(.04, .21, CL.grabT) : 0;
      const cx = -.055 * pull - .035 * shift + .045 * drive + .17 * CL.track;
      const cy = -.13 - .07 * Math.max(0, -dv) * mv - .035 * reach * mv + .008 * br - .16 * press + .055 * sideRun;
      const cz = (.16 - .06 * press) * (1 - sideRun);
      hipsDx += (cx - hipsDx) * wC; hipsDy += (cy - hipsDy) * wC; hipsDz += (cz - hipsDz) * wC;
      lean += (0.16 + 0.05 * reach - 0.14 * Math.max(0, -dv) * mv + 0.03 * br - lean) * wC; // going down the chest comes off a little to look down
      twist += (-.16 * pull + .32 * drive - twist) * wC;
      bank += (.14 * pull + .05 * shift - bank) * wC;
      hipTw += (.1 * pull - .24 * drive - hipTw) * wC;
      for (let sd = 0; sd < 2; sd++) {
        const l = L[2 + sd], sx = sd === 0 ? 1 : -1, sw = l.moving ? Math.sin(Math.PI * Math.min(1, l.t)) : 0;
        TV.set(l.pos.x + nx * FOOT_OUT, l.pos.y + FOOT_UP, l.pos.z + nz * FOOT_OUT);
        foot[sd].p.lerp(toModel(TV), wL);
        foot[sd].pitch += (-0.15 + 0.6 * sw - foot[sd].pitch) * wC;
        foot[sd].yaw = (sx * .35 * (1 - sideRun) + CL.track * .22) * wC;
        pole[sd].lerp(V.k.set(sx * (1 - .72 * sideRun) + .38 * CL.track, .3, -.45 + 1.45 * sideRun), wC);
      }
      // the head looks along the climb: up going up, to the side going along, down past the shoulder going down
      CL.look = mv; CL.lookYaw = -0.85 * du * (1 - .72 * sideRun) + 0.4 * Math.max(0, -dv); CL.lookPitch = -0.6 * dv - 0.05 - 0.15 * Math.max(0, -dv);
    }
    // the mantle: the knees tuck and the chest leans in over the edge
    if (CL.mantle > 0) {
      const k = 1 - CL.mantle, arc = Math.sin(Math.PI * k), wl = smooth(0.1, 0.35, k) * (1 - smooth(0.6, 1, k));
      lean += 0.5 * arc; hipsDy -= 0.1 * arc;
      for (let sd = 0; sd < 2; sd++) {
        foot[sd].p.lerp(V.k.set((sd === 0 ? 1 : -1) * 0.15, ay + 0.36, az + 0.12), wl);
        foot[sd].pitch += 0.3 * wl;
      }
    }

    /* -- the head looks where the camera looks -- */
    let lookY = clamp(wrap(camYaw - S.yaw), -0.9, 0.9) * 0.55, lookP = clamp(-camPitch * 0.45, -0.5, 0.5) - lean * 0.5;
    if (wC > 0.001) { const k = wC * CL.look; lookY += (CL.lookYaw - lookY) * k; lookP += (CL.lookPitch - lookP) * k; } // on a wall: along the climb
    if (wD > 0.001) { lookY *= 1 - wD; lookP += (-0.55 - lookP) * wD; } // diving: along the dive, up in the body's frame
    if (skyline) {
      // Spot the launch just before unwinding into the next pose.
      lookY += -.6 * (twist + hipTw) + .3 * Math.sin(P.turn || 0);
      lookP -= .13 * wS * S.lift;
    }
    if (tuck > 0.001) { lookY *= 1 - tuck; lookP += (0.5 - lookP) * tuck; } // rolling: chin to the chest
    S.headYaw += (lookY - S.headYaw) * ease(dt, 8);
    S.headPitch += (lookP - S.headPitch) * ease(dt, 8);

    /* -- write the bones -- */
    E.set(0, hipTw, bank * 0.3);
    QA.setFromEuler(E);
    turnBone(I.Hips, TQ.identity(), QA);
    const dHips = I.Hips.D;
    rig.hips.position.copy(rig.hipsRest).add(V.a.set(hipsDx, hipsDy, hipsDz).applyMatrix3(rig.armInv));
    E.set(lean * 0.4, twist * 0.4, bank * 0.4);
    turnBone(I.Spine02, dHips, QA.setFromEuler(E));
    E.set(lean * 0.35, twist * 0.35, bank * 0.35);
    turnBone(I.Spine01, I.Spine02.D, QA.setFromEuler(E));
    E.set(lean * 0.25, twist * 0.25, bank * 0.25);
    turnBone(I.Spine, I.Spine01.D, QA.setFromEuler(E));
    const dChest = I.Spine.D;
    E.set(S.headPitch, S.headYaw, 0);
    turnBone(I.Head, I.Spine.D, QA.setFromEuler(E));
    // on a wall (or over the top): the hands on their holds with the arm IK, from where the posed spine puts the shoulders
    const wArm = Math.max(palms, wM);
    if (wArm > 0.001) {
      rig.hips.updateMatrixWorld(true);
      const nx = CL.nx, nz = CL.nz, k = smooth(0, 0.2, 1 - CL.mantle);
      for (let sd = 0; sd < 2; sd++) {
        const n = sd === 0 ? "Left" : "Right", sx = sd === 0 ? 1 : -1, l = CL.limb[sd];
        I[n + "Arm"].b.getWorldPosition(TV); toModel(TV);
        if (wM > wL) { TV2.copy(l.pos).lerp(CL.edge[sd], k); ARM_POLE.set(sx * 0.4, 0.2, -1); } // press on the roof, elbows back
        else { TV2.set(l.pos.x + nx * PALM_OUT, l.pos.y, l.pos.z + nz * PALM_OUT); ARM_POLE.set(sx * .75 * (1 - .62 * sideRun) + .42 * CL.track, -.6, -.25 - .55 * sideRun); } // elbows out and down
        armIK(TV, toModel(TV2), ARM_POLE, sd);
        arm[sd].up.lerp(ikArm[sd].up, wArm).normalize(); arm[sd].fore.lerp(ikArm[sd].fore, wArm).normalize();
        I[n + "UpLeg"].b.getWorldPosition(hipW[sd]); toModel(hipW[sd]);
      }
    }
    if (surface !== null && wArm <= .001) rig.hips.updateMatrixWorld(true);
    for (let sd = 0; sd < 2; sd++) {
      const n = sd === 0 ? "Left" : "Right";
      const limit = (S.reach[sd] > .01 || wA > .05) && !S.atk && wArm < .001 ? Math.min(Math.PI, dt * 17) : Math.PI;
      reachArc(arm[sd].up, lastArm[sd].up, limit);
      reachArc(arm[sd].fore, lastArm[sd].fore, limit);
      if (surface !== null) {
        // Project the desired endpoints out of the facade. Only solve a
        // new bend for the arm that would otherwise pass through glass.
        const a = arm[sd], lengths = rig.len[sd], ankle = foot[sd].p;
        ankle.addScaledVector(plane, Math.max(0, surface + FOOT_OUT - ankle.dot(plane)));
        // On the catch the runner is still turning. Guide the knee forward
        // along the glass, not into it, while the ankle takes the weight.
        if (lateral) pole[sd].addScaledVector(plane, Math.max(0, .38 - pole[sd].dot(plane)));
        I[n + "Arm"].b.getWorldPosition(TV); toModel(TV);
        TV2.copy(TV).addScaledVector(a.up, lengths.upper).addScaledVector(a.fore, lengths.fore + PALM);
        const gap = surface + PALM_OUT - TV2.dot(plane);
        if (gap > 0) {
          TV2.addScaledVector(plane, gap);
          ARM_POLE.copy(a.up).addScaledVector(plane, gap);
          armIK(TV, TV2, ARM_POLE, sd);
          a.up.copy(ikArm[sd].up); a.fore.copy(ikArm[sd].fore);
          lastArm[sd].up.copy(a.up); lastArm[sd].fore.copy(a.fore);
        }
      }
      aimBone(I[n + "Arm"], dChest, arm[sd].up);
      aimBone(I[n + "ForeArm"], I[n + "Arm"].D, arm[sd].fore);
      // legs: the hip joint moves with the hips offset; the ankle target is in the model frame
      const u = I[n + "UpLeg"];
      hipP.subVectors(u.pos, I.Hips.pos).applyQuaternion(dHips).add(I.Hips.pos);
      hipP.x += hipsDx; hipP.y += hipsDy; hipP.z += hipsDz;
      if (wArm > 0.001) hipP.lerp(hipW[sd], wL); // on a wall the feet must stay on their holds: the hip where the posed hips put it
      legIK(hipP, foot[sd].p, pole[sd], sd);
      aimBone(u, dHips, thighD);
      aimBone(I[n + "Leg"], u.D, shinD);
      // the foot keeps its own pitch in the world (flat when planted), whatever the shin does
      const f = I[n + "Foot"];
      // Roll the sole flat at contact. Let the ankle unwind on recovery.
      const sole = CL.on ? -CL.track * (.23 + .72 * held(sd + 2)) : 0;
      QA.setFromEuler(EF.set(foot[sd].pitch, foot[sd].yaw, sole));
      turnBone(f, I[n + "Leg"].D, QC.copy(I[n + "Leg"].D).invert().multiply(QA));
    }
    // on the ground, the motion capture takes over from the code-built idle and run; the landing crouch, a rope arm, a yank
    // and the head's look stay on top of it
    groundClips(dt, hs, ground && !cling && S.roll < 0 && !S.atk, cr, hipsDx, hipsDy, hipsDz);
    root.updateMatrixWorld(true);
    // the hands: a palm's width past the wrist bone, along the forearm
    for (let sd = 0; sd < 2; sd++) {
      const n = sd === 0 ? "Left" : "Right";
      I[n + "Hand"].b.getWorldPosition(handPos[sd]);
      I[n + "ForeArm"].b.getWorldPosition(V.a);
      V.b.subVectors(handPos[sd], V.a).normalize();
      handPos[sd].addScaledVector(V.b, 0.075);
    }
    I.Head.b.getWorldPosition(headPos);
    headPos.y += 0.09;
    placeRead(dt);
    for (let sd = 0; sd < 2; sd++) { CL.palm[sd].copy(handPos[sd]); I[sd === 0 ? "LeftFoot" : "RightFoot"].b.getWorldPosition(footPos[sd]); }

    if (contact) contact.update(P, footPos, S.yaw, root.visible ? opacity : 0);

    /* -- a name for the tests -- */
    const yk = Math.max(S.yank[0], S.yank[1]);
    H.pose = S.roll >= 0 ? (S.flip ? "flip" : "roll") : S.atk ? S.atk.kind : S.carry > 0.5 && ground ? "carry" : yk > 0.35 ? "yank" : cr > 0.15 ? "land" : cling ? "cling" : ground ? (wR > 0.5 ? "run" : "idle") : nAtt ? "swing" : S.dive > 0.5 ? (S.glideOn ? "glide" : "dive") : vel.y > 1 ? "jump" : "fall";
    H.yaw = S.yaw;
  };
  H.setSmear = (on) => { S.smearOn = !!on; };

  H.hand = (side) => handPos[side === 1 || side === "right" ? 1 : 0];
  H.setVisible = (b) => { visible = !!b; applyVisible(); };
  H.setOpacity = (a) => { opacity = clamp(a, 0, 1); OPA.value = opacity; applyVisible(); };
  H.setSun = (direction, blueHour = 0) => {
    if (LIGHT.value.distanceToSquared(direction) > .0001) probeAge = Infinity;
    LIGHT.value.copy(direction).normalize();
    night = clamp(blueHour, 0, 1);
  };
  H.setYaw = (y) => { S.yaw = y; S.inited = true; };
  // the landing roll (main calls it on the physics roll event), a punch or kick, a blow taken from (dx, dz), carrying someone
  H.roll = (dur) => { S.roll = 0; S.rollDur = dur || S.rollDur; S.land = 0; S.crouch = 0; S.flip = false; };
  // a tucked flip in the air (a release boost): the same turn as the roll, with no ground under it
  H.flip = (dur) => { H.roll(dur); S.flip = true; };
  // the glide (main passes the physics' gliding flag every frame)
  H.setGlide = (on) => { S.glideOn = !!on; };
  // apex: start at the strike's full reach (the key pose a hit-stop holds), and the rest of the move follows through
  H.attack = (kind, side, apex = false) => { S.atk = { kind, side: side ? 1 : 0, dur: kind === "kick" ? 0.42 : 0.26 }; S.atkT = apex ? S.atk.dur * 0.5 : 0; };
  // a multiple: a see-through copy of the body as it is now, that fades in GHOST.life s. False before the rig and its tools load.
  H.ghost = () => {
    if (!rig || !SU || !root.visible) return false;
    const k = ghostNext++ % 2;
    if (!ghosts[k]) ghosts[k] = makeGhost(k);
    const q = ghosts[k];
    if (!q) return false;
    if (!q.g.parent) scene.add(q.g);
    const src = mesh.body.skeleton.bones;
    for (let i = 0; i < src.length && i < q.bones.length; i++) { q.bones[i].position.copy(src[i].position); q.bones[i].quaternion.copy(src[i].quaternion); q.bones[i].scale.copy(src[i].scale); }
    q.g.matrix.copy(holder.matrixWorld);
    q.g.matrixWorldNeedsUpdate = true;
    q.t = 0; q.sk.material.opacity = GHOST.alpha; q.g.visible = true;
    return true;
  };
  H.hit = (dx, dz) => { S.hitT = 0; S.hitX = dx; S.hitZ = dz; };
  H.setCarry = (on) => { S.carryOn = !!on; };
  H.diving = false;
  // in a car: no hero to draw (the pose keeps running underneath)
  H.setHidden = (b) => { S.hidden = !!b; applyVisible(); };
  H.info = () => ({
    sunlit: sunlit.value, contact: !!contact?.mesh.visible,
    model: H.model, visible: root.visible, opacity, pose: H.pose, yaw: S.yaw, tris: H.tris, squash: S.sq, smear: S.smear, ghosts: ghosts.filter((q) => q && q.g.visible).length,
    weights: { run: S.run, air: S.air, swing: S.swing, dive: S.dive, roll: S.roll >= 0 ? S.roll / S.rollDur : -1, carry: S.carry, crouch: S.crouch, cling: S.cling, reach: S.reach.slice(), yank: S.yank.slice() },
    // the motion capture: how much it shows, the loop weights (idle, walk, jog, run) and the moving loops' phase
    clips: { loaded: !!MC.data, on: MC.on, w: MC.w.slice(), phase: MC.phase },
    hands: [handPos[0].toArray(), handPos[1].toArray()], head: headPos.toArray(), feet: [footPos[0].toArray(), footPos[1].toArray()],
    // the wall climb: each limb's hold (world), whether it is stepping, and the gait clock
    climb: { on: CL.on, grab: CL.grabT, phase: CL.phase, still: CL.still, mantle: CL.mantle, wall: [CL.nx, CL.nz],
      limbs: CL.limb.map((l) => ({ moving: l.moving, grab: l.grab, t: l.t, hold: l.pos.toArray() })) },
  });
  H.meshes = mesh;
  return H;
}
