// XR gloves and fitted wrist plates share one instanced draw. Tracked joints use a second draw.
// Keep both in tracking space, with world-space line tips for physics and the chase camera.
import * as THREE from "three";
import { COLORS, GAME } from "./config.js";
import { smoothNormals } from "./comic.js";
import { PROP_GLSL, HULL_HEAD, hullPush, hullMaterial, inkTwin, partsBuilder, place, cupOut, rgb } from "./rope.js";

const CONTROLLER_TIP = [0, 0.02, -0.1];
const HAND_TIP = [0, 0.019, -0.042];
const JOINTS = 25;
// each joint's next joint toward the finger tip (−1: a tip, or the wrist)
const CHILD = [-1, 2, 3, 4, -1, 6, 7, 8, 9, -1, 11, 12, 13, 14, -1, 16, 17, 18, 19, -1, 21, 22, 23, 24, -1];
const METACARPAL = { 5: 1, 10: 1, 15: 1, 20: 1 };
// the glove joints that glow for a tutorial hint (hands have no buttons: the fingers that do the job light up)
const GLOW_JOINTS = { trigger: [3, 4, 8, 9], grip: [12, 13, 14, 17, 18, 19, 22, 23, 24], stick: [8, 9], wrist: [0, 5, 10, 15, 20] };
const GLOW_ID = { trigger: 1, grip: 2, stick: 3, wrist: 4 };
const GLOVE = 0x313763;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* ---------------- the models ---------------- */
// The controller pose uses a curled glove. Tracked hands supply their own joints, so only the
// fitted backplate is shared. aInfo holds the part, tutorial glow ID, heart index and material.
function buildGauntlets() {
  const B = partsBuilder(), CUFF = 0x101329, TRIM = 0xf3395e, LIGHT = 0x7cfbff;
  const pad = (x, y, z, w, h, d, tilt, color, info) =>
    B.add(new THREE.SphereGeometry(1, 10, 7), place(x, y, z, tilt, 0, 0, w, h, d), color, info);

  // Controller frame: −Z follows the aim ray, +Y faces out of the glove.
  pad(0, -0.011, -0.018, 0.043, 0.028, 0.061, 0.05, GLOVE, [0, 2, 0, 4]);
  B.add(new THREE.CylinderGeometry(0.034, 0.042, 0.086, 12),
    place(0, -0.018, 0.062, -1.7, 0, 0, 1, 1, 0.83), CUFF, [0, 4, 0, 4]);
  for (const z of [0.049, 0.062]) {
    B.add(new THREE.CylinderGeometry(0.038, 0.039, 0.007, 12),
      place(0, -0.018, z, -1.7, 0, 0, 1, 1, 0.87), TRIM, [0, 4, 0, 0]);
  }

  // Distinct handed parts preserve the winding of the ink hull when a controller disconnects.
  for (let side = 0; side < 2; side++) {
    const sign = side === 0 ? 1 : -1, part = side + 2;
    for (let j = 0; j < 4; j++) {
      const x = sign * (0.029 - j * 0.019), z = [-0.066, -0.071, -0.067, -0.057][j];
      const glow = j === 0 ? 1 : 2;
      pad(x, -0.009, z, 0.011, 0.017, 0.029, -0.5, GLOVE, [part, glow, 0, 4]);
      pad(x, -0.032, z - 0.011, 0.010, 0.022, 0.012, 0.32, CUFF, [part, glow, 0, 4]);
      pad(x, 0.005, z + 0.002, 0.009, 0.005, 0.012, -0.5, TRIM, [part, glow, 0, 0]);
    }
    pad(sign * 0.038, -0.023, -0.024, 0.017, 0.019, 0.035, -0.65, GLOVE, [part, 3, 0, 4]);
    pad(sign * 0.039, -0.042, -0.056, 0.013, 0.013, 0.022, -0.1, TRIM, [part, 3, 0, 0]);
  }

  // Same low, tapered shell for both inputs. A cyan seam meets the actual line origin.
  for (const [part, tip, length] of [[0, CONTROLLER_TIP, 0.134], [1, HAND_TIP, 0.074]]) {
    const [, y, z] = tip, center = z + length * 0.5;
    pad(0, y - 0.008, center, 0.026, 0.013, length * 0.5, 0, CUFF, [part, 0, 0, 4]);
    pad(0, y - 0.003, center, 0.022, 0.010, length * 0.5, 0, TRIM, [part, 0, 0, 0]);
    pad(0, y + 0.003, center, 0.015, 0.006, length * 0.45, 0, GLOVE, [part, 0, 0, 4]);
    pad(0, y + 0.005, z + length * 0.32, 0.003, 0.005, length * 0.32, 0.13, LIGHT, [part, 1, 0, 5]);
    for (let k = 0; k < 3; k++) {
      pad((k - 1) * 0.011, y + 0.007, z + length * 0.75, 0.0042, 0.003, 0.005, 0, TRIM, [part, 0, k + 1, 3]);
    }
  }
  return B.build();
}

const glv = (hex) => { const c = rgb(hex); return `vec3(${c[0].toFixed(4)}, ${c[1].toFixed(4)}, ${c[2].toFixed(4)})`; };
const GLOW_C = glv(COLORS.sludgeGlow);

/* ---------------- hands ---------------- */
export function createHands(rig, scene, settings) {
  let visible = true, glowName = null, glowSide = null, hearts = 3, gold = 0, time = 0;

  const lgeo = buildGauntlets();
  smoothNormals(lgeo);
  const instAttr = new THREE.InstancedBufferAttribute(new Float32Array(2 * 4), 4).setUsage(THREE.DynamicDrawUsage);
  lgeo.setAttribute("aInst", instAttr);
  const lVS = `
      attribute vec3 aCol; attribute vec4 aInfo;
      attribute vec4 aInst; // controller/tracked, ready, tutorial glow, hand side
      #ifdef HULL
      attribute vec3 aOutline;
      #endif
      ${HULL_HEAD}
      uniform float uGlow, uTime, uHearts;
      varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec3 vL; varying float vM; varying float vG; varying float vH;
      void main() {
        float part = aInfo.x;
        float show = part < 1.5 ? 1.0 - step(0.5, abs(aInst.x - part))
                                : (1.0 - aInst.x) * (1.0 - step(0.5, abs(part - 2.0 - aInst.w)));
        vW = vec3(0.0); vN = vec3(0.0, 1.0, 0.0); vC = aCol; vL = position; vM = aInfo.w; vG = 0.0; vH = -1.0;
        // the parts this one does not use fold away outside the view
        if (show < 0.5) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
        mat4 m = modelMatrix * instanceMatrix;
        vec4 w = m * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(m) * normal);
        if (aInfo.y > 0.5 && abs(aInfo.y - uGlow) < 0.5 && aInst.z > 0.5) vG = 0.55 + 0.45 * sin(uTime * 5.0);
        if (aInfo.w > 4.5) vC *= mix(0.28, 1.0, aInst.y);
        if (aInfo.z > 0.5) vH = aInfo.z < uHearts + 0.5 ? 1.0 : 0.0;
        #ifdef HULL
        ${hullPush("w.xyz", "mat3(m) * aOutline")}
        #endif
        gl_Position = projectionMatrix * viewMatrix * w;
      }`;
  const lUniforms = { uGlow: { value: 0 }, uTime: { value: 0 }, uHearts: { value: 3 }, uGold: { value: 0 } };
  const lmat = new THREE.ShaderMaterial({
    uniforms: lUniforms,
    side: THREE.DoubleSide,
    vertexShader: lVS.replace(HULL_HEAD, ""),
    fragmentShader: `
      uniform float uGold;
      varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec3 vL; varying float vM; varying float vG; varying float vH;
      ${PROP_GLSL}
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
        if (!gl_FrontFacing) N = -N;
        vec3 base = vC; float metal = 0.0, gloss = 0.3;
        if (vM > 3.5) gloss = 0.0;
        if (uGold > 0.5 && vM < 0.5) { base = ${glv(COLORS.gold)}; metal = 1.0; gloss = 0.9; }
        // Model-space dots stay fixed as the hand moves.
        vec3 col = shadePropX(base, N, V, metal, gloss, propDots(vL, N, 0.004));
        if (vM > 4.5) col = vC;
        if (vM > 2.5 && vM < 3.5) {
          // a heart lamp: lit red, or dark glass once that heart is gone
          col = vH > 0.5 ? mix(vec3(1.0, 0.24, 0.28), vec3(1.0, 0.85, 0.7), comicStep(0.86, dot(N, V))) : shadeProp(vec3(0.16, 0.08, 0.1), N, V, 0.0, 0.9);
        }
        col = mix(col, ${GLOW_C}, vG * 0.55) + ${GLOW_C} * vG * 0.35;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const launchers = new THREE.InstancedMesh(lgeo, lmat, 2);
  launchers.name = "launchers";
  launchers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  launchers.frustumCulled = false;
  launchers.count = 0;
  launchers.visible = false;
  launchers.add(inkTwin(launchers, hullMaterial({ vertexShader: lVS, uniforms: lUniforms, width: 0.0007, px: 1.8 })));
  rig.add(launchers);

  // the gloves: 25 joints a hand, each a sphere stretched along its bone to the next joint
  const jgeo = new THREE.SphereGeometry(1, 12, 8);
  const jAttr = new THREE.InstancedBufferAttribute(new Float32Array(JOINTS * 2), 1).setUsage(THREE.DynamicDrawUsage);
  jgeo.setAttribute("aGlow", jAttr);
  const jVS = `
      attribute float aGlow;
      ${HULL_HEAD}
      uniform float uTime;
      varying vec3 vW; varying vec3 vN; varying float vG;
      void main() {
        mat4 m = modelMatrix * instanceMatrix;
        // stretched spheres: divide the normal by the squared scale so it stays true
        vec3 s2 = vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz));
        vN = normalize(mat3(m) * (normal / max(s2, vec3(1e-10))));
        vec4 w = m * vec4(position, 1.0);
        #ifdef HULL
        ${hullPush("w.xyz", "vN")}
        #endif
        vW = w.xyz;
        vG = aGlow * (0.55 + 0.45 * sin(uTime * 5.0));
        gl_Position = projectionMatrix * viewMatrix * w;
      }`;
  const jUniforms = { uTime: { value: 0 } };
  const jmat = new THREE.ShaderMaterial({
    uniforms: jUniforms,
    vertexShader: jVS.replace(HULL_HEAD, ""),
    fragmentShader: `
      varying vec3 vW; varying vec3 vN; varying float vG;
      ${PROP_GLSL}
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
        vec3 col = shadeProp(${glv(GLOVE)}, N, V, 0.0, 0.5);
        col = mix(col, ${GLOW_C}, vG * 0.55) + ${GLOW_C} * vG * 0.35;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const joints = new THREE.InstancedMesh(jgeo, jmat, JOINTS * 2);
  joints.name = "gloves";
  joints.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  joints.frustumCulled = false;
  joints.count = 0;
  joints.visible = false;
  joints.add(inkTwin(joints, hullMaterial({ vertexShader: jVS, uniforms: jUniforms, width: 0.0006, px: 1.8 })));
  rig.add(joints);

  /* ---- scratch ---- */
  const tips = [new THREE.Vector3(), new THREE.Vector3()];
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), O = new THREE.Vector3(), F = new THREE.Vector3();
  const A = new THREE.Vector3(), B = new THREE.Vector3(), Nn = new THREE.Vector3(), BK = new THREE.Vector3();
  const M = new THREE.Matrix4(), S = new THREE.Vector3();
  const frames = [new THREE.Matrix4(), new THREE.Matrix4()];
  const shown = [{ mode: -1, ready: false }, { mode: -1, ready: false }];
  const hudSide = () => (settings && settings.hand === "left" ? 1 : 0);
  // Does glove i glow? The stick hint lights the turning hand, the wrist hint the hand with the HUD.
  const glows = (i) => {
    if (!glowName) return false;
    if (glowSide != null) return glowSide === i;
    if (glowName === "stick") return i === 1 - hudSide();
    if (glowName === "wrist") return i === hudSide();
    return true;
  };
  // Which glove joints glow on hand i. Hands turn with the wrist arrows, so the stick hint lights the HUD wrist and
  // the other hand's index finger that pokes it.
  const jointGlow = (i) => {
    if (!glowName || (glowSide != null && glowSide !== i)) return null;
    if (glowName === "stick") return i === hudSide() ? GLOW_JOINTS.wrist : GLOW_JOINTS.stick;
    if (glowName === "wrist") return i === hudSide() ? GLOW_JOINTS.wrist : null;
    return GLOW_JOINTS[glowName];
  };

  // The controller frame: forward along the aim ray, up from the grip. The grip's −z runs up the handle,
  // so across the ray it points up; that holds for any runtime that tilts the handle away from the ray.
  function controllerFrame(h, out) {
    F.copy(h.aimLocal.dir);
    if (F.lengthSq() < 1e-9) F.set(0, 0, -1); else F.normalize();
    Y.set(0, 0, -1).applyQuaternion(h.gripLocal.quat);
    Y.addScaledVector(F, -Y.dot(F));
    if (Y.lengthSq() < 0.02) { Y.set(0, 1, 0).applyQuaternion(h.gripLocal.quat); Y.addScaledVector(F, -Y.dot(F)); }
    if (Y.lengthSq() < 1e-6) Y.set(0, 1, 0);
    Y.normalize();
    Z.copy(F).negate();
    X.crossVectors(Y, Z);
    return out.makeBasis(X, Y, Z).setPosition(h.aimLocal.pos);
  }

  const jp = (J, j, v) => v.set(J[j * 4], J[j * 4 + 1], J[j * 4 + 2]);
  // The glove joints of one hand into instances k0..k0+24, and the plate frame on the back of the hand.
  function handFrame(h, k0, out) {
    const J = h.joints;
    // the palm normal from the wrist and the index and little metacarpals (a left hand is mirrored)
    jp(J, 5, A).sub(jp(J, 0, O)); jp(J, 20, B).sub(O);
    Nn.crossVectors(A, B);
    if (h.side === "left") Nn.negate();
    if (Nn.lengthSq() < 1e-12) Nn.set(0, -1, 0); else Nn.normalize();
    const glowSet = jointGlow(h.index);
    for (let j = 0; j < JOINTS; j++) {
      const r = Math.max(0.005, J[j * 4 + 3] || 0.008) * 1.08, c = CHILD[j];
      jp(J, j, A);
      if (c >= 0) {
        jp(J, c, B);
        Y.copy(B).sub(A);
        const l = Y.length();
        if (l < 1e-5) Y.set(0, 1, 0); else Y.divideScalar(l);
        // roll: the flat side of each bone lies in the palm
        Z.copy(Nn).addScaledVector(Y, -Nn.dot(Y));
        if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1).addScaledVector(Y, -Y.z);
        Z.normalize();
        X.crossVectors(Y, Z);
        const wide = METACARPAL[j] ? 1.4 : 1.0, thick = METACARPAL[j] ? 0.85 : 1.0;
        O.copy(A).add(B).multiplyScalar(0.5);
        M.makeBasis(X, Y, Z).scale(S.set(r * wide, l * 0.5 + r * 0.55, r * thick)).setPosition(O);
      } else if (j === 0) {
        // the wrist joint draws the palm: a flat pad from the wrist to the knuckles, as wide as the knuckles
        jp(J, 11, B);
        Y.copy(B).sub(A);
        const l = Math.max(0.02, Y.length());
        Y.divideScalar(l);
        Z.copy(Nn).addScaledVector(Y, -Nn.dot(Y)).normalize();
        X.crossVectors(Y, Z);
        jp(J, 6, O); jp(J, 21, F);
        const wide = Math.max(0.025, O.distanceTo(F) * 0.5 + 0.006);
        O.copy(A).lerp(B, 0.42);
        M.makeBasis(X, Y, Z).scale(S.set(wide, l * 0.55, Math.max(0.011, r * 0.62))).setPosition(O);
      } else M.makeScale(r, r, r).setPosition(A);
      joints.setMatrixAt(k0 + j, M);
      jAttr.setX(k0 + j, glowSet && glowSet.includes(j) ? 1 : 0);
    }
    // the plate: on the back of the hand, a little toward the wrist, pointing along the fingers
    jp(J, 0, A); jp(J, 11, B);
    BK.copy(Nn).negate();
    F.copy(B).sub(A);
    F.addScaledVector(BK, -F.dot(BK));
    if (F.lengthSq() < 1e-9) F.set(0, 0, -1); else F.normalize();
    O.copy(A).lerp(B, 0.42).addScaledVector(BK, Math.max(0.008, J[10 * 4 + 3] || 0.01) + 0.004);
    Y.copy(BK); Z.copy(F).negate(); X.crossVectors(Y, Z);
    return out.makeBasis(X, Y, Z).setPosition(O);
  }

  const H = {
    visible: true,
    update(input, P, dt) {
      time += dt || 0;
      lmat.uniforms.uTime.value = time; jmat.uniforms.uTime.value = time;
      let nl = 0, nj = 0;
      const xr = input.mode === "xr";
      for (let i = 0; i < 2; i++) {
        const h = input.hands[i], sh = shown[i];
        sh.mode = -1; sh.ready = false;
        if (!xr) {
          // flat play: the tips sit 0.1 m ahead of the grips, low in the view
          tips[i].set(0, 0, -0.1).applyQuaternion(h.gripQuat).add(h.gripPos);
          continue;
        }
        if (!h.connected) continue;
        const out = !!(P && P.ropes[i] && P.ropes[i].state !== "idle") || cupOut[i];
        let frame = null, tip = null, mode = 0;
        if (h.kind === "hand") {
          if (!h.joints) continue;
          frame = handFrame(h, nj * JOINTS, frames[i]);
          nj++;
          tip = HAND_TIP; mode = 1;
        } else {
          frame = controllerFrame(h, frames[i]);
          tip = CONTROLLER_TIP;
        }
        tips[i].set(tip[0], tip[1], tip[2]).applyMatrix4(frame).applyMatrix4(rig.matrixWorld);
        launchers.setMatrixAt(nl, frame);
        instAttr.setXYZW(nl, mode, out ? 0 : 1, glows(i) ? 1 : 0, i);
        sh.mode = mode; sh.ready = !out;
        nl++;
      }
      launchers.count = nl; joints.count = nj * JOINTS;
      launchers.visible = visible && nl > 0;
      joints.visible = visible && nj > 0;
      if (nl) { launchers.instanceMatrix.needsUpdate = true; instAttr.needsUpdate = true; }
      if (nj) { joints.instanceMatrix.needsUpdate = true; jAttr.needsUpdate = true; }
    },
    // the world point a rope leaves from
    tip: (side) => tips[side === "right" || side === 1 ? 1 : 0],
    // 3 lamps on the back of each hand
    setHearts(n) { hearts = n == null ? 3 : clamp(Math.round(n), 0, 3); lmat.uniforms.uHearts.value = hearts; },
    // a tutorial hint: "trigger" | "grip" | "stick" | "wrist" | null. side (0/1) picks one hand; by default the stick
    // hint lights the turning hand and the wrist hint the hand with the HUD.
    glow(control, side) {
      glowName = GLOW_ID[control] ? control : null;
      glowSide = side === 0 || side === 1 ? side : side === "left" ? 0 : side === "right" ? 1 : null;
      lmat.uniforms.uGlow.value = glowName ? GLOW_ID[glowName] : 0;
      if (!glowName) { jAttr.array.fill(0); jAttr.needsUpdate = true; }
    },
    // Loonie unlock: gold trim at 100
    setStyle(bank) { gold = bank >= GAME.unlocks.launcher ? 1 : 0; lmat.uniforms.uGold.value = gold; },
    setVisible(v) {
      visible = H.visible = !!v;
      if (!visible) { launchers.visible = false; joints.visible = false; }
    },
    // what is drawn, for the tests
    info: () => ({
      visible, hearts, gold, glow: glowName,
      hands: shown.map((s, i) => ({ mode: s.mode === 1 ? "hand" : s.mode === 0 ? "launcher" : null, ready: s.ready, plunger: false, tip: tips[i].toArray() })),
      launchers: launchers.visible ? launchers.count : 0, joints: joints.visible ? joints.count : 0,
    }),
    meshes: { launchers, joints },
  };
  return H;
}
