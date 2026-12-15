import { createFlightMoves, arcProgress } from "./skyline-moves.js";
import { createRenderScale } from "./render-scale.js";
import { createStreet } from "./skyline-street.js";
import * as T from "three";
import { createHero } from "./hero.js";
import { createStrand } from "./strand.js";
import { createCues } from "./skyline-cues.js";
import { createSkylineAudio } from "./skyline-audio.js";
import { district, sunDirection } from "./district.js";

T.ColorManagement.enabled = false;
const canvas = document.querySelector("canvas");
const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false });
renderer.outputColorSpace = T.LinearSRGBColorSpace;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(62, 1, 0.06, 1600);
const city = district(scene);
const street = createStreet(scene);
const hero = createHero(scene, renderer, true);
hero.setSun(sunDirection);
hero.setVisible(true);
hero.setOpacity(1);
hero.setSmear(false);
hero.setYaw(0);

const { clamp, smoothstep } = T.MathUtils;
const pos = new T.Vector3(0, 124, 0),
  vel = new T.Vector3(0, 5, -44);
const ropes = [0, 1].map(() => ({ state: "idle", anchor: new T.Vector3() }));
const player = { pos, vel, ropes, chest: 1.25, turn: 0, coil: 0, bank: 0 };
const input = { head: { quat: camera.quaternion }, move: { x: 0, y: 0 } };
const strand = createStrand(scene);
const moves = createFlightMoves();
const cues = createCues();
const sound = createSkylineAudio(cues.sound);
let reduced = cues.reduced;
matchMedia("(prefers-reduced-motion:reduce)").addEventListener("change", () => { reduced = cues.reduced; });
const GOLD_START = 0.46,
  GOLD_END = 0.95;
let launches = 0,
  maneuver = "stretch",
  twistSide = 1;
let boost = 0,
  yaw = 0.12,
  cameraDistance = 5.4,
  sweep = 0,
  light = 0,
  swipeUp = false;
function gold() {
  return !!arc && arc.angle >= GOLD_START && arc.angle <= GOLD_END;
}
function axis() {
  return clamp(steer + Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft")), -1, 1);
}
let cooldown = 0,
  side = 1,
  arc = null,
  held = false,
  steer = 0,
  clock = 0,
  pitch = -0.065,
  bank = 0,
  spin = 2;
const keys = new Set();
function catchLine() {
  // High above the roofs a hold accelerates the dive until a bay is in reach.
  if (arc || vel.y > 0 || pos.y > 58) return;
  side = Math.abs(axis()) > 0.12 ? Number(axis() > 0) : 1 - side;
  const angle = Math.atan2(vel.y, -vel.z);
  // Choose the radius from the incoming tangent and clearance at the nadir.
  const radius = clamp((pos.y - 8) / Math.max(0.001, 1 - Math.cos(angle)), 8, held ? 108 : 75);
  const centerY = pos.y + radius * Math.cos(angle);
  // Invert the arc's position equations so the catch starts here, on the incoming tangent.
  const centerZ = pos.z + radius * Math.sin(angle);
  arc = { angle, radius, centerY, centerZ, speed: Math.hypot(vel.y, vel.z) };
  const rope = ropes[side];
  rope.state = "attached";
  city.anchor(rope.anchor, side, centerY, centerZ);
  strand.fire(rope.anchor);
  sound.cast(side);
  spin = 2;
}
function release(manual = false) {
  if (!arc) return;
  const perfect = manual && gold();
  const early = arc.angle < GOLD_START;
  const drive = axis();
  arc = null;
  cooldown = 0.18;
  ropes[side].state = "idle";
  strand.drop();
  // Preserve the incoming tangent. A timed pump adds lift and forward
  // impulse, allowing a higher crest without an abrupt position change.
  if (perfect) {
    boost = 1;
    vel.y = Math.max(51, vel.y + 10);
    vel.z -= 12;
  }
  let trick = "LAUNCH";
  if (vel.y > 42) {
    launches++;
    twistSide = Math.abs(drive) > 0.24 ? Math.sign(drive) : side ? 1 : -1;
    const choice =
      manual && (swipeUp || keys.has("ArrowUp")) ? 2 : manual && Math.abs(drive) > 0.24 ? 0 : launches % 3;
    maneuver = ["twist", "stretch", "flip"][choice];
    trick = ["CORKSCREW", "SIDE GLIDE", "FRONT FLIP"][choice];
    moves.launch(maneuver, twistSide, .14, 1.32);
    if (maneuver === "flip") hero.flip(1.04);
    spin = 0;
  }
  cues.score(perfect, manual, trick, early);
  sound.release(perfect);
}
function step(dt) {
  clock += dt;
  cooldown -= dt;
  boost = Math.max(0, boost - dt * 0.55);
  const drive = axis();
  // Allow the tether to pull the body toward its anchor, then drift
  // back across the lane on release. Keep room to clear the trees.
  const pull = arc ? (side ? 1 : -1) * Math.cos(arc.angle) * 3.6 : 0;
  const target = drive * 8.6 + (pull + Math.sin(clock * 0.88) * 1.5) * (1 - Math.abs(drive));
  vel.x += ((target - pos.x) * 31 - vel.x * 10) * dt;
  pos.x += vel.x * dt;
  if (!arc && (cooldown <= 0 || pos.y < 20) && (held || pos.y <= 42)) catchLine();
  if (arc) {
    const a = arc;
    a.speed += ((pos.y > 75 ? 55 : 79) - a.speed) * dt * 2;
    a.angle += (dt * a.speed) / a.radius;
    vel.y = a.speed * Math.sin(a.angle);
    vel.z = -a.speed * Math.cos(a.angle);
    pos.y = a.centerY - a.radius * Math.cos(a.angle);
    pos.z = a.centerZ - a.radius * Math.sin(a.angle);
    if (a.angle >= (held ? 1.06 : 0.966) || pos.y > 93) release();
  } else {
    vel.y -= (held && pos.y > 58 ? 40 : 27) * dt;
    vel.z += (-44 - boost * 23 - vel.z) * dt * 2;
    pos.z += vel.z * dt;
    pos.y += vel.y * dt;
    // A flurry of taps can interrupt every catch. Preserve the street clearance.
    if (pos.y < 7) {
      pos.y = 7;
      vel.y = Math.max(0, vel.y);
    }
    spin += dt;
  }
  moves.update(dt, player, true);
  // The thread glints slightly before the timing window. Dampen the
  // chase rig in simulation time so its movement survives skipped frames.
  const glint =
    held && arc ? smoothstep(arc.angle, 0.27, GOLD_START) * (1 - smoothstep(arc.angle, GOLD_END, 1.04)) : 0;
  light += (glint - light) * (1 - Math.exp(-dt * 28));
  const lift = vel.y < 0 ? Math.atan2(vel.y, 34) : 0.23 * smoothstep(vel.y, 0, 63);
  const reversal = arc ? Math.sin(arc.angle * 2) : 0;
  const swingSide = side ? 1 : -1;
  const action = Math.sin(Math.PI * smoothstep(spin, 0.02, 1.75));
  const eased = 1 - Math.exp(-dt * 3.6);
  const orbit = action * twistSide * (maneuver === "flip" ? 0.59 : 0.45) + swingSide * reversal * 0.15;
  const look = 0.14 * Math.cos(clock * 0.85) + orbit - clamp(vel.x * 0.008, -0.15, 0.15);
  yaw += ((reduced ? 0.34 : 1) * look - yaw) * eased;
  pitch += (lift + 0.06 * reversal - pitch) * (1 - Math.exp(-dt * 4.7));
  const roll = -0.008 * vel.x - 0.08 * orbit + 0.054 * Math.sin(clock * 1.68);
  bank += ((reduced ? 0 : clamp(roll, -0.16, 0.16)) - bank) * eased;
  const dolly = 5.1 + 0.36 * smoothstep(vel.length(), 45, 85) - 0.51 * action;
  cameraDistance += ((reduced ? 5.3 : dolly) - cameraDistance) * eased;
  sweep += ((reduced ? 0 : smoothstep(vel.length(), 43, 86) * 0.84 + boost * 0.29) - sweep) * eased;
}
function render(dt) {
  city.scroll(pos.z, clock);
  street(pos.z, clock);
  camera.rotation.set(pitch, yaw, bank, "YXZ");
  camera.position
    .set(0, 0, cameraDistance + (camera.aspect < 1 ? 0.38 : 0))
    .applyQuaternion(camera.quaternion)
    .add(pos);
  camera.position.y += 1.12;
  camera.fov = (camera.aspect < 1 ? 68 : 59) + 11 * sweep;
  camera.updateProjectionMatrix();
  hero.update(dt, player, null, input);
  strand.draw(dt, hero.hand(side), camera, innerHeight, light);
  // Map the fixed target window and variable incoming angle to the arc.
  const progress = arc && held ? arcProgress(arc.angle, GOLD_START, GOLD_END) : -1;
  cues.draw(clock, progress, gold());
  sound.update(dt, pos, vel, !!arc);
  renderer.setRenderTarget(frame);
  renderer.render(scene, camera);
  renderer.setRenderTarget(glow);
  renderer.render(highlights, screenCamera);
  // Project a direction, keeping screen space flare locked to the sun.
  sunView.copy(sunDirection).transformDirection(camera.matrixWorldInverse);
  const facing = sunView.z < -0.1;
  sunView.applyMatrix4(camera.projectionMatrix);
  sunUV.set(0.5 + 0.5 * sunView.x, 0.5 + 0.5 * sunView.y);
  const edge = Math.max(Math.abs(sunView.x), Math.abs(sunView.y));
  const haze = facing && !reduced ? 1 - smoothstep(edge, 0.88, 1.22) : 0;
  if (haze > 0.001) {
    renderer.setRenderTarget(rays);
    renderer.render(scatter, screenCamera);
  }
  grade.uniforms.haze.value = haze;
  grade.uniforms.pump.value = reduced ? 0 : boost ** 3;
  renderer.setRenderTarget(null);
  grade.uniforms.speed.value = sweep;
  renderer.render(quad, screenCamera);
}
// Keep the center sharp while the edges stretch along the flight path.
const frame = new T.WebGLRenderTarget(1, 1);
const screenCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
// Average sixteen source pixels into each glow texel. Filtering before
// thresholding keeps distant window highlights from sparkling in motion.
const glow = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
const texel = new T.Vector2();
const screenVertex = `varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const highlights = new T.Mesh(
  new T.PlaneGeometry(2, 2),
  new T.ShaderMaterial({
    uniforms: { image: { value: frame.texture }, pixel: { value: texel } },
    vertexShader: screenVertex,
    fragmentShader: `
  varying vec2 st;
  uniform sampler2D image;
  uniform vec2 pixel;
  void main(){
    vec2 d=pixel*vec2(1.,-1.);
    vec3 rgb=.25*(texture2D(image,st+pixel).rgb+texture2D(image,st-pixel).rgb+
                  texture2D(image,st+d).rgb+texture2D(image,st-d).rgb);
    float energy=dot(rgb,vec3(.35,.5,.15));
    gl_FragColor=vec4(rgb*smoothstep(.40,.96,energy),1.);
  }`,
  }),
);
// Sample along the ray toward the sun on a 1/8 resolution target.
// Shadows in the bright pass occlude shafts behind buildings and bridges.
const sunView = new T.Vector3(),
  sunUV = new T.Vector2();
const rays = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
const scatter = new T.Mesh(
  highlights.geometry,
  new T.ShaderMaterial({
    uniforms: { lights: { value: glow.texture }, sunUV: { value: sunUV } },
    vertexShader: screenVertex,
    fragmentShader: `
 varying vec2 st;
 uniform sampler2D lights;
 uniform vec2 sunUV;
 void main(){
   vec2 offset=sunUV-st;
   float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
   float sum=0.;
   for(int i=0;i<16;i++){
     float u=(float(i)+grain)*.0625;
     vec3 beam=texture2D(lights,st+offset*(u*.9)).rgb;
     sum+=smoothstep(.58,.97,beam.r*.36+beam.g*.64);
   }
   float disc=smoothstep(.7,1.,texture2D(lights,clamp(sunUV,.002,.998)).g);
   gl_FragColor=vec4(sum*.0625,disc,0.,1.);
 }`,
  }),
);
const grade = new T.ShaderMaterial({
  uniforms: {
    image: { value: frame.texture },
    speed: { value: 0 },
    sunUV: { value: sunUV },
    rays: { value: rays.texture },
    haze: { value: 0 },
    pump: { value: 0 },
    lights: { value: glow.texture },
    pixel: { value: texel },
  },
  vertexShader: screenVertex,
  fragmentShader: `
 varying vec2 st;
 uniform sampler2D image;
 uniform float speed,haze,pump;
 uniform vec2 sunUV;
 uniform sampler2D rays;
 uniform sampler2D lights;
 uniform vec2 pixel;
 void main(){
  vec2 p=st-.5;
  float r=dot(p,p);
  vec2 blur=p*r*(.009+.033*speed);
  vec3 col=texture2D(image,st).rgb*.26;
  col+=(texture2D(image,st-blur).rgb+texture2D(image,st+blur).rgb)*.2;
  col+=(texture2D(image,st-blur*2.).rgb+texture2D(image,st+blur*2.).rgb)*.12;
  col+=(texture2D(image,st-blur*3.).rgb+texture2D(image,st+blur*3.).rgb)*.05;
  vec2 ring=pixel*7.;
  vec2 other=ring*vec2(1.,-1.);
  vec3 bloom=.25*(texture2D(lights,st+ring).rgb+texture2D(lights,st-ring).rgb+
                  texture2D(lights,st+other).rgb+texture2D(lights,st-other).rgb);
  col=col*.96+.15*bloom+.095*texture2D(lights,st).rgb;
  vec2 shafts=texture2D(rays,st).rg*haze;
  vec2 ratio=vec2(pixel.y/pixel.x,1.);
  float radius=length((sunUV-st)*ratio);
  float glint=exp(-11.*radius);
  col+=vec3(1.,.55,.28)*(shafts.x*.205+shafts.y*glint*.32);
  // Light trapped between lens elements moves opposite the source.
  vec2 ghost=(p+.63*(sunUV-.5))*ratio;
  col+=shafts.y*vec3(.085,.052,.025)*(1.-smoothstep(.029,.035,length(ghost)));
  col+=vec3(.14,.043,.067)*pump*smoothstep(.015,.3,r);
  col=col*(1.-r*.66);
  col+=.13*(col-vec3(dot(col,vec3(.28,.58,.14))));
  col+=vec3(.017,.018,.049)*(1.-smoothstep(.06,.48,col.g));
  col+=.016*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5);
  gl_FragColor=vec4(col,1.);
 }`,
});
const quad = new T.Mesh(new T.PlaneGeometry(2, 2), grade);
const renderScale = createRenderScale();
function resize() {
  camera.aspect = innerWidth / innerHeight;
  renderer.setPixelRatio(
    renderScale.scale * Math.min(devicePixelRatio, 2, Math.sqrt(1550000 / (innerWidth * innerHeight))),
  );
  renderer.setSize(innerWidth, innerHeight, false);
  frame.setSize(canvas.width, canvas.height);
  glow.setSize(Math.ceil(canvas.width / 4), Math.ceil(canvas.height / 4));
  rays.setSize(Math.ceil(canvas.width / 8), Math.ceil(canvas.height / 8));
  texel.set(1 / canvas.width, 1 / canvas.height);
}
resize();
addEventListener("resize", () => {
  renderScale.reset();
  resize();
});
const dialog = document.querySelector("dialog");
let originX,
  originY,
  pointer = null;
function clearInput() {
  pointer = null;
  held = swipeUp = false;
  steer = 0;
  keys.clear();
}
function pause() {
  clearInput();
  sound.setPaused(true);
  cues.stats(-pos.z);
  if (!dialog.open) dialog.showModal();
}
document.querySelector("#pause").onclick = pause;
document.querySelector("#rideMotion").onclick = () => {
  cues.cycleMotion();
  reduced = cues.reduced;
};
document.querySelector("#syncSound").onclick = () => {
  sound.setMuted(!cues.toggleSoundLink());
  sound.unlock();
};
document.querySelector("#sound").onclick = () => {
  sound.setMuted(!cues.toggleSound());
  sound.unlock();
};
document.querySelector("#resume").onclick = () => {
  sound.unlock();
  dialog.close();
};
dialog.addEventListener("close", () => {
  sound.setPaused(false);
  canvas.focus({ preventScroll: true });
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
canvas.tabIndex = -1;
canvas.onpointerdown = (e) => {
  if (!e.isPrimary || e.button !== 0 || dialog.open) return;
  sound.unlock();
  canvas.setPointerCapture(e.pointerId);
  pointer = e.pointerId;
  originX = e.clientX;
  originY = e.clientY;
  held = true;
  swipeUp = false;
};
function move(e) {
  if (pointer !== e.pointerId) return;
  steer = clamp((e.clientX - originX) / Math.min(104, innerWidth * 0.25), -1, 1);
  swipeUp = originY - e.clientY > Math.min(56, innerHeight * 0.105);
}
canvas.onpointermove = move;
canvas.onpointerup = (e) => {
  if (pointer !== e.pointerId) return;
  sound.unlock();
  move(e);
  pointer = null;
  held = keys.has("Space");
  if (!held) release(true);
  steer = 0;
  swipeUp = false;
};
canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
  if (pointer !== e.pointerId) return;
  clearInput();
};
addEventListener("keydown", (e) => {
  if (dialog.open || e.repeat) return;
  if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
  if (e.code === "Escape") {
    pause();
    return;
  }
  if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
  if (e.code === "Space") {
    sound.unlock();
    held = true;
  }
  keys.add(e.code);
});
addEventListener("keyup", (e) => {
  if (e.code === "Space" && keys.has("Space") && pointer === null) {
    held = false;
    release(true);
  }
  keys.delete(e.code);
});
let last = 0;
const loading = document.querySelector("#load");
let started = false;
function advance(dt) {
  if (!started) {
    if (hero.model === "loading" && performance.now() < 5000) return;
    // The model and renderer warm up before the first dive so loading
    // time never costs a player their first swing.
    for (let i = 0; i < 12; i++) hero.update(1 / 60, player, null, input);
    started = true;
    window.swingLaunch?.ready();
    loading.style.opacity = "0";
    setTimeout(() => (loading.hidden = true), 300);
  }
  for (let left = dt; left > 0; left -= 1 / 120) step(Math.min(left, 1 / 120));
  render(dt);
}
renderer.setAnimationLoop((now) => {
  if (renderScale.frame(now, !dialog.open && clock > 1)) resize();
  if (!dialog.open && now > last) {
    const emphasis = reduced ? 0 : smoothstep(boost, 0.67, 0.87) * (1 - smoothstep(boost, 0.91, 1));
    advance(Math.min(0.06, (now - last) / 1000) * (1 - 0.3 * emphasis));
  }
  last = now;
});
