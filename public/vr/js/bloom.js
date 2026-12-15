// In Full Swing: bloom for flat play. The bright parts of the view (neon, lit windows, the sun, the lamps) glow past their
// edges. No post-processing add-ons ship with the game, so this is a small pass of its own: the scene renders to a
// half-float target, a bright pass keeps what is over a threshold at half size, a chain of blurs at 1/2, 1/4, 1/8 and 1/16
// spreads it, and one full-screen draw adds it over the scene on the canvas. A headset always renders straight.
// The Verse pass rides on the same last draw (flat play, never the headset): it takes the comic look from the film
// "Spider-Man: Into the Spider-Verse". Out of focus, the colour plates slip off register (the red plate one way, the blue the
// other), as on a badly printed page, in place of a blur. A heavy blow flashes an impact frame for a moment: two inks and a red
// hold. While a goon winds up near the hero, wavy spider-sense lines shake over the hero's head. See verse in createBloom.
import * as THREE from "three";

// level → strength (how much glow is added) and threshold (the brightness where glow starts, with a soft knee)
export const BLOOM = {
  low: { strength: 0.55, threshold: 0.8, knee: 0.25 },
  high: { strength: 1.15, threshold: 0.62, knee: 0.3 },
};
const LEVELS = 4;

const VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const BRIGHT_FS = /* glsl */ `
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uThreshold, uKnee;
varying vec2 vUv;
void main() {
  // four taps (a 2 x 2 box at half size), then a soft knee on the brightest channel
  vec3 c = texture2D(uTex, vUv + uTexel * vec2(-0.5, -0.5)).rgb + texture2D(uTex, vUv + uTexel * vec2(0.5, -0.5)).rgb
         + texture2D(uTex, vUv + uTexel * vec2(-0.5, 0.5)).rgb + texture2D(uTex, vUv + uTexel * vec2(0.5, 0.5)).rgb;
  c *= 0.25;
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  float w = max(soft, br - uThreshold) / max(br, 1e-4);
  gl_FragColor = vec4(min(c * w, vec3(8.0)), 1.0);
}
`;
const BLUR_FS = /* glsl */ `
uniform sampler2D uTex;
uniform vec2 uDir; // one texel along the blur, in uv
varying vec2 vUv;
void main() {
  // a 9-tap Gaussian in five bilinear fetches
  vec3 c = texture2D(uTex, vUv).rgb * 0.2270270;
  c += (texture2D(uTex, vUv + uDir * 1.3846154).rgb + texture2D(uTex, vUv - uDir * 1.3846154).rgb) * 0.3162162;
  c += (texture2D(uTex, vUv + uDir * 3.2307692).rgb + texture2D(uTex, vUv - uDir * 3.2307692).rgb) * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}
`;
const COMPOSITE_FS = /* glsl */ `
uniform sampler2D uScene, uB0, uB1, uB2, uB3, uDepth;
uniform float uStrength;
uniform float uRush, uVerse, uNear, uFar, uFocus, uPlate, uImpact, uSense, uTime, uAspect, uEdge, uGrain, uLines, uHatch, uMood;
uniform vec3 uMoodTint;
uniform vec2 uTexel, uOrigin, uHead, uSunUV;
uniform float uShaft;
uniform vec3 uInk, uHold;
varying vec2 vUv;
vec3 glow(vec2 uv) {
  return (texture2D(uB0, uv).rgb * 1.0 + texture2D(uB1, uv).rgb * 0.8 + texture2D(uB2, uv).rgb * 0.6 + texture2D(uB3, uv).rgb * 0.45) * uStrength;
}
float viewZ(float z) { float n = z * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - n * (uFar - uNear)); }
void main() {
  vec3 c;
  float depth = 0.;
  if (uVerse > 0.5) {
    // the plates slip: none at the focus (the hero), more toward the far city and the sky, some very close to the lens
    float d = viewZ(texture2D(uDepth, vUv).r);
    depth = d;
    float oof = smoothstep(uFocus * 1.6, uFocus * 14.0, d) + 0.6 * (1.0 - smoothstep(uFocus * 0.25, uFocus * 0.6, d));
    oof += uEdge * smoothstep(0.3, 0.75, length((vUv - 0.5) * vec2(uAspect, 1.0)) / max(uAspect, 1.0) * 2.0); // more toward the frame edge
    vec2 off = vec2(1.0, 0.4) * uTexel * uPlate * oof * .17;
    c = vec3(texture2D(uScene, vUv + off).r, texture2D(uScene, vUv).g, texture2D(uScene, vUv - off).b);
    // Follow the flight out to the corners. Leave the rider and the aim
    // point sharp and keep the extra taps out of calm and static frames.
    vec2 radial = vUv - .5;
    float rr = dot(radial, radial);
    if (uRush > .015) {
      vec2 streak = radial * rr * (.008 + .034 * uRush);
      vec3 smear = texture2D(uScene, vUv - streak).rgb + texture2D(uScene, vUv + streak).rgb;
      smear += texture2D(uScene, vUv - 2.*streak).rgb + texture2D(uScene, vUv + 2.*streak).rgb;
      c = mix(c, .25*smear, .64*smoothstep(.015,.44,uRush));
    }
    c = (c + glow(vUv)) * (1. - .40*rr);
    // Monotone highlight rolloff keeps the sun brighter than the sky.
    c = min(c, vec3(.82)) + .18*(1.-exp(-max(c-.82,0.)/.18));
  } else {
    c = texture2D(uScene, vUv).rgb + glow(vUv);
    c = mix(c, 1.0 - exp(-c), smoothstep(0.85, 1.6, c));
  }
  if (uVerse > 0.5) {
    // spider-sense: seven wavy lines fan out over the head, boiling at 12 steps a second
    if (uSense > 0.01) {
      vec2 p = (vUv - uHead) * vec2(uAspect, 1.0);
      float r = length(p), a = atan(p.y, p.x);
      float k = clamp(floor((a - 0.35) / 0.35 + 0.5), 0.0, 6.0), ac = 0.35 + k * 0.35;
      float w = sin(r * 140.0 - uTime * 18.0 + k * 1.7) * 0.007;
      float line = 1.0 - smoothstep(0.0022, 0.0042, abs(r * sin(a - ac) - w));
      line *= step(0.0, cos(a - ac)) * smoothstep(0.045, 0.055, r) * (1.0 - smoothstep(0.1, 0.12, r)) * step(0.15, a) * step(a, 3.0);
      float border = 1.0 - smoothstep(.004,.006,abs(r * sin(a-ac)-w));
      border *= step(0.0,cos(a-ac)) * smoothstep(.04,.05,r) * (1.-smoothstep(.105,.125,r));
      c = mix(c, uInk, border * uSense);
      c = mix(c, mix(vec3(1.,.87,.12),uHold,smoothstep(.06,.11,r)), line * uSense);
    }
    // ink lines where the depth breaks (the edge of a roof, a body against the street): a step of over uLines of the
    // distance between the pixels either side; none toward the sky and the far haze
    if (uLines > 0.0) {
      float z0 = depth;
      float zl = viewZ(texture2D(uDepth, vUv - vec2(uTexel.x, 0.0)).r), zr = viewZ(texture2D(uDepth, vUv + vec2(uTexel.x, 0.0)).r);
      float zd = viewZ(texture2D(uDepth, vUv - vec2(0.0, uTexel.y)).r), zu = viewZ(texture2D(uDepth, vUv + vec2(0.0, uTexel.y)).r);
      float jump = (abs(zr - zl) + abs(zu - zd)) / max(z0, 0.1);
      float near = 1.0 - smoothstep(16., 156., z0);
      float outline = smoothstep(uLines, uLines * 2.0, jump) * near;
      // Split key and rim inks on the near side of a silhouette at chase distance.
      float rim = (1.-smoothstep(.24,.64,abs(z0/uFocus-1.))) * step(z0*1.4,max(max(zr,zl),max(zu,zd)));
      vec3 edge = mix(vec3(1.,.04,.28),vec3(.1,.96,1.),step(zl+zu,zr+zd));
      c = mix(c, mix(uInk,edge,rim), outline * .52);
    }
    // hatching in the shadows: diagonal ink lines 6 px apart, more of them the darker it is
    if (uHatch > 0.0) {
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      float dark = 1.0 - smoothstep(0.06, 0.26, l);
      float t = fract((gl_FragCoord.x + gl_FragCoord.y) / 6.0);
      float line = 1.0 - smoothstep(0.12, 0.28, abs(t - 0.5) * 2.0 * (1.0 - 0.5 * dark));
      c = mix(c, uInk, line * dark * uHatch * .56);
    }
    // the mood: the mid-tones and shadows lean to the tint (a fight's red, a beaten hero's blue), the light stays
    if (uMood > 0.0) {
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      vec3 toned = mix(vec3(l), c, 0.75) * uMoodTint * 1.25;
      c = mix(c, toned, uMood * (1.0 - smoothstep(0.45, 0.9, l)));
    }
    // paper: a fine grain and soft blotches, fixed to the page, seen in the mid-tones only (none on black, none on white)
    if (uGrain > 0.0) {
      vec2 px = gl_FragCoord.xy;
      float f = fract(sin(dot(floor(px), vec2(12.9898, 78.233))) * 43758.5453);
      vec2 q = floor(px / 9.0);
      float b = fract(sin(dot(q, vec2(39.346, 11.135))) * 24634.6345);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      float mid = smoothstep(0.04, 0.22, l) * (1.0 - smoothstep(0.7, 0.95, l));
      c *= 1.0 - uGrain * mid * (0.65 * f + 0.35 * b);
    }
    // Group long pen nibs and short bristles in uneven fans. The outer
    // marks step on twos while the centre of the swing remains clear.
    if (uRush > .01 || uImpact > .01) {
      vec2 anchor = uImpact > .01 ? clamp(uHead - vec2(0.,.035),vec2(.3),vec2(.7)) : uOrigin;
      vec2 p = vUv - anchor;
      vec2 edge = abs(p) / mix(anchor,1.-anchor,step(vec2(0.),p));
      float r = max(edge.x, edge.y);
      p.x *= uAspect;
      float angle = atan(p.y, p.x + .00001) * 0.15915494 + .5;
      float sector = floor(angle * 68.);
      float seed = fract(sin(sector * 73.17) * 2314.32);
      float beat = fract(seed + uTime * (1.2 + seed));
      float reach = (.18 + .42 * seed) * (.52 + .48 * beat) * sqrt(uRush);
      float tip = clamp((r - 1. + reach) / max(.001,reach),0.,1.);
      float nib = abs(fract(angle * 68.) - .5);
      float weight = (.045 + .19 * seed * seed) * tip;
      float stroke = 1.-smoothstep(weight,weight+.027,nib);
      stroke += .68 * (1.-smoothstep(.028,.05,abs(nib-.27))) * step(.42,tip);
      vec3 dye = seed < .33 ? vec3(1.,.025,.24) : seed < .64 ? vec3(.02,.92,1.) : vec3(1.,.92,.66);
      float pressure = smoothstep(.0,.21,tip) * uRush * .24;
      float trim = 1.-smoothstep(weight+.025,weight+.06,nib);
      c = mix(c,uInk,trim * pressure * .76);
      c = mix(c,dye,stroke * pressure * .95);
      if (uImpact > .01) {
        float l = dot(c, vec3(.299,.587,.114));
        vec3 poster = mix(uInk, uHold, smoothstep(.26,.31,l));
        poster = mix(poster,vec3(1.,.81,.36),smoothstep(.66,.69,l));
        float shard = smoothstep(.32,.36,r + .42*seed - nib*1.95);
        poster = mix(poster, mix(uInk,dye,step(.72,seed)),shard * smoothstep(.25,.7,r));
        c = mix(c,poster,uImpact);
      }
    }
  }
  // Sun shafts. A short radial gather of the far, warm sky, from Kenny Mitchell's
  // "Volumetric Light Scattering as a Post-Process" (GPU Gems 3, ch. 13). Buildings sit
  // closer than the sky, so they block the samples. The light is capped so it cannot wash the frame.
  if (uShaft > 0.0) {
    // the sky is pinned just short of the far plane; a tower a few hundred metres off is still short of that
    float here = smoothstep(0.99985, 0.99997, texture2D(uDepth, vUv).r);
    if (here < 1.0) { // Fully sky pixels contribute zero; avoid their radial gather.
      vec2 stepUV = (vUv - uSunUV) * 0.022;
      vec2 q = vUv;
      vec3 shafts = vec3(0.0);
      float illum = 0.07;
      for (int i = 0; i < 16; i++) {
        q -= stepUV;
        vec2 qq = clamp(q, vec2(0.001), vec2(0.999));
        float sky = smoothstep(0.99985, 0.99997, texture2D(uDepth, qq).r);
        vec3 s = texture2D(uScene, qq).rgb;
        float warm = smoothstep(0.25, 0.85, s.r - s.b);
        shafts += s * sky * warm * illum;
        illum *= 0.9;
      }
      // on the city, not piled onto the sun disc
      c += min(shafts, vec3(0.22)) * (1.0 - here) * uShaft;
    }
  }
  gl_FragColor = vec4(c, 1.0);
}
`;

export function createBloom(renderer) {
  const rtOpts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
  const gl2 = renderer.capabilities.isWebGL2 !== false;
  const sceneRT = new THREE.WebGLRenderTarget(1, 1, { ...rtOpts, depthBuffer: true, stencilBuffer: true, samples: gl2 ? 4 : 0 });
  // the depth, for the Verse pass's plates (a depth with stencil, as the scene asks for a stencil buffer)
  sceneRT.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedInt248Type);
  sceneRT.depthTexture.format = THREE.DepthStencilFormat;
  const A = [], Bt = []; // per level: the blurred result, and the scratch for the first blur direction
  for (let i = 0; i < LEVELS; i++) { A.push(new THREE.WebGLRenderTarget(1, 1, rtOpts)); Bt.push(new THREE.WebGLRenderTarget(1, 1, rtOpts)); }
  const tri = new THREE.BufferGeometry();
  tri.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(tri, null);
  quad.frustumCulled = false;
  const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, fog: false });
  const bright = mk(BRIGHT_FS, { uTex: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0.8 }, uKnee: { value: 0.25 } });
  const blur = mk(BLUR_FS, { uTex: { value: null }, uDir: { value: new THREE.Vector2() } });
  const comp = mk(COMPOSITE_FS, { uScene: { value: sceneRT.texture }, uB0: { value: A[0].texture }, uB1: { value: A[1].texture }, uB2: { value: A[2].texture }, uB3: { value: A[3].texture }, uStrength: { value: 0.5 },
    uDepth: { value: sceneRT.depthTexture }, uVerse: { value: 0 }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uFocus: { value: 5 }, uPlate: { value: 0 },
    uOrigin: { value: new THREE.Vector2(.5,.5) }, uRush: { value: 0 }, uImpact: { value: 0 }, uSense: { value: 0 }, uEdge: { value: 0 }, uGrain: { value: 0 }, uLines: { value: 0 }, uHatch: { value: 0 }, uMood: { value: 0 }, uMoodTint: { value: new THREE.Color(1, 1, 1) }, uTime: { value: 0 }, uAspect: { value: 1 }, uTexel: { value: new THREE.Vector2() }, uHead: { value: new THREE.Vector2(0.5, 0.6) },
    uInk: { value: new THREE.Color(0x140a18) }, uHold: { value: new THREE.Color(0xe8203a) },
    uSunUV: { value: new THREE.Vector2(0.5, 0.7) }, uShaft: { value: 0 } });
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); // the glow levels when only the Verse pass runs
  black.needsUpdate = true;
  const size = new THREE.Vector2();
  let w = 0, h = 0;
  const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); const clear = renderer.autoClear; renderer.autoClear = false; try { renderer.render(quad, cam); } finally { renderer.autoClear = clear; } };

  const B = {
    level: "off", frames: 0, straight: false, last: { calls: 0, triangles: 0 }, // last: the scene's own draw counts (the passes after it would reset them)
    depth: () => sceneRT.depthTexture,
    verse: false, // the Verse pass ran on the last frame
    // render scene through camera with the glow of `level` ("off" | "low" | "high"). verse (or null): { focus (m, where the
    // plates are on register), plate (px, the slip far from the focus), impact 0..1, sense 0..1, head ({ x, y } in 0..1 uv),
    // time (s), edge (more slip toward the frame edge), grain (the paper), lines (the depth step that inks a line, 0 none),
    // hatch 0..1, mood 0..1 and moodTint (a Color) }. shaft (or null): { x, y } sun position in uv, for the light shafts.
    // With no glow, no verse and no shaft the scene draws straight to the canvas.
    render(scene, camera, level, verse = null, shaft = null) {
      const L = BLOOM[level];
      B.level = L ? level : "off";
      B.verse = !!verse;
      B.straight = !L && !verse && !shaft;
      if (B.straight) { renderer.render(scene, camera); B.last.calls = renderer.info.render.calls; B.last.triangles = renderer.info.render.triangles; return; }
      renderer.getDrawingBufferSize(size);
      if (size.x !== w || size.y !== h) {
        w = size.x; h = size.y;
        sceneRT.setSize(w, h);
        for (let i = 0; i < LEVELS; i++) { const s = 2 ** (i + 1); A[i].setSize(Math.max(1, Math.round(w / s)), Math.max(1, Math.round(h / s))); Bt[i].setSize(A[i].width, A[i].height); }
      }
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);
      B.last.calls = renderer.info.render.calls; B.last.triangles = renderer.info.render.triangles;
      const u = comp.uniforms;
      u.uShaft.value = shaft ? 1 : 0;
      if (shaft) u.uSunUV.value.set(shaft.x, shaft.y);
      u.uVerse.value = verse ? 1 : 0;
      if (verse) {
        u.uNear.value = camera.near; u.uFar.value = camera.far; u.uFocus.value = Math.max(0.5, verse.focus || 5);
        u.uEdge.value = verse.edge || 0; u.uGrain.value = verse.grain || 0;
        u.uLines.value = verse.lines || 0; u.uHatch.value = verse.hatch || 0; u.uMood.value = verse.mood || 0;
        if (verse.moodTint) u.uMoodTint.value.copy(verse.moodTint);
        if (verse.origin) u.uOrigin.value.copy(verse.origin);
        u.uRush.value = verse.rush || 0;
        u.uPlate.value = verse.plate || 0; u.uImpact.value = verse.impact || 0; u.uSense.value = verse.sense || 0;
        u.uTime.value = Math.floor((verse.time || 0) * 12) / 12; u.uAspect.value = w / h; u.uTexel.value.set(1 / w, 1 / h);
        if (verse.head) u.uHead.value.set(verse.head.x, verse.head.y);
      }
      if (!L) {
        // the Verse pass alone: no glow
        u.uStrength.value = 0;
        for (const k of ["uB0", "uB1", "uB2", "uB3"]) u[k].value = black;
        pass(comp, prev);
        B.frames++;
        return;
      }
      for (let i = 0; i < LEVELS; i++) u["uB" + i].value = A[i].texture;
      // the bright pass, to 1/2
      bright.uniforms.uTex.value = sceneRT.texture;
      bright.uniforms.uTexel.value.set(1 / w, 1 / h);
      bright.uniforms.uThreshold.value = L.threshold; bright.uniforms.uKnee.value = L.knee;
      pass(bright, A[0]);
      // each level: across into its scratch (reading the level above, which also shrinks it), then down into the level
      for (let i = 0; i < LEVELS; i++) {
        blur.uniforms.uTex.value = A[Math.max(0, i - 1)].texture; blur.uniforms.uDir.value.set(1 / A[i].width, 0);
        pass(blur, Bt[i]);
        blur.uniforms.uTex.value = Bt[i].texture; blur.uniforms.uDir.value.set(0, 1 / A[i].height);
        pass(blur, A[i]);
      }
      comp.uniforms.uStrength.value = L.strength;
      pass(comp, prev);
      B.frames++;
    },
    info: () => ({ level: B.level, verse: B.verse, size: [w, h], frames: B.frames }),
    dispose() { sceneRT.dispose(); black.dispose(); for (const t of [...A, ...Bt]) t.dispose(); tri.dispose(); bright.dispose(); blur.dispose(); comp.dispose(); },
  };
  return B;
}
