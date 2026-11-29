// Riftwalk: the retro looks. The scene draws into a small picture (240 pixels on its short side, about the 320 by
// 240 of the consoles), and a full-screen pass scales it up in the look of a console:
// - PS1: the GPU's fixed 4 by 4 dither offsets, then 15-bit colour (5 bits a channel), and no smoothing when it is
//   scaled up, so every pixel is a sharp block (psx-spx, "GPU Dithering").
// - N64: 15-bit colour with an ordered dither, then the video interface's work: a small blur that takes the dither
//   out again (its "dither filter"), a smooth scale-up and a soft sideways blur (n64brew wiki, "Video Interface").
// 'normal' draws the scene as it is. The page calls draw() in place of renderer.render().
import * as THREE from 'three';

// Colour: on the screen, Spark and three's materials write display (sRGB) colour, and Spark blends its splats in that
// colour. Into an ordinary render target they write linear light instead, which blends lighter. Both look at one flag:
// a target marked isXRRenderTarget with an sRGB texture gets display colour, as the screen does. The small picture is
// marked so, and its storage is plain RGBA8, so the GPU does not encode the colour a second time on write. The
// picture then matches the normal look, and the 15-bit cut works on display colour, as on the consoles.
import { LOOKS, NAMES, SHORT, lowSize, PS1_DITHER, ps1Channel } from './looks.js';
export { LOOKS, NAMES, SHORT, lowSize, PS1_DITHER, ps1Channel };

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const TABLE = `const float D[16] = float[16](${PS1_DITHER.map(v => v.toFixed(1)).join(', ')});`;
// Pass 1 for each look, at the small size. PS1: dither and 15-bit colour. N64: the same with an ordered dither of its
// own (a 4 by 4 Bayer table, 0 to 7), then the dither filter: each pixel takes the mean of its 3 by 3 neighbours that
// are within two 5-bit steps of it, so the dither goes and edges stay.
const QUANT = `
  varying vec2 vUv; uniform sampler2D uSrc; uniform vec2 uLow; uniform float uMode;
  ${TABLE}
  const float B[16] = float[16](0.0, 4.0, 1.0, 5.0, 6.0, 2.0, 7.0, 3.0, 1.0, 5.0, 0.0, 4.0, 7.0, 3.0, 6.0, 2.0);
  vec3 cut(vec2 px) {
    vec3 c = texture2D(uSrc, (px + 0.5) / uLow).rgb;
    int k = int(mod(px.y, 4.0)) * 4 + int(mod(px.x, 4.0));
    float d = uMode < 1.5 ? D[k] : B[k] - 3.5;
    return floor(clamp(floor(c * 255.0 + 0.5) + d, 0.0, 255.0) / 8.0) / 31.0;
  }
  void main() {
    vec2 px = floor(vUv * uLow); vec3 c = cut(px);
    if (uMode > 1.5) {
      vec3 sum = vec3(0.0); float n = 0.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec3 o = cut(clamp(px + vec2(i, j), vec2(0.0), uLow - 1.0));
        float near = step(max(max(abs(o.r - c.r), abs(o.g - c.g)), abs(o.b - c.b)), 2.0 / 31.0); sum += o * near; n += near;
      }
      c = sum / n;
    }
    gl_FragColor = vec4(c, 1.0);
  }`;
// Pass 2, at the screen's size. PS1: the nearest small pixel. N64: a smooth scale-up and a soft sideways blur.
const SHOW = `
  varying vec2 vUv; uniform sampler2D uLowTex; uniform vec2 uLow; uniform float uMode;
  void main() {
    if (uMode < 1.5) { gl_FragColor = vec4(texture2D(uLowTex, (floor(vUv * uLow) + 0.5) / uLow).rgb, 1.0); return; }
    vec2 dx = vec2(0.75 / uLow.x, 0.0);
    vec3 c = texture2D(uLowTex, vUv).rgb * 0.5 + (texture2D(uLowTex, vUv - dx).rgb + texture2D(uLowTex, vUv + dx).rgb) * 0.25;
    gl_FragColor = vec4(c, 1.0);
  }`;

export function makeRetro(renderer) {
  const make = filter => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true, minFilter: filter, magFilter: filter, generateMipmaps: false });
  const scene = make(THREE.LinearFilter), low = make(THREE.LinearFilter);
  scene.isXRRenderTarget = true; scene.texture.colorSpace = THREE.SRGBColorSpace; scene.texture.internalFormat = 'RGBA8';
  low.depthBuffer = false;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), cam = new THREE.Camera(), post = new THREE.Scene(); quad.frustumCulled = false; post.add(quad);
  const shared = { uLow: { value: new THREE.Vector2(4, 4) }, uMode: { value: 1 } };
  const quant = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: QUANT, uniforms: { ...shared, uSrc: { value: scene.texture } }, depthTest: false, depthWrite: false });
  const show = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: SHOW, uniforms: { ...shared, uLowTex: { value: low.texture } }, depthTest: false, depthWrite: false });
  // three compiles a ShaderMaterial as GLSL ES 3 on WebGL 2 (texture2D and gl_FragColor are its defines), which has
  // the constant arrays the dither tables need. Riftwalk needs WebGL 2 already.
  let look = 'normal';
  const api = {
    get look() { return look; },
    set look(v) { look = LOOKS.includes(v) ? v : 'normal'; },
    size: { width: 4, height: 4 },
    // The scene for this frame, in the look. A look other than normal draws the scene small first.
    draw(sceneToDraw, camera) {
      if (look === 'normal') { renderer.setRenderTarget(null); renderer.render(sceneToDraw, camera); return; }
      const view = renderer.getSize(new THREE.Vector2()), s = lowSize(view.x, view.y);
      if (s.width !== api.size.width || s.height !== api.size.height) { scene.setSize(s.width, s.height); low.setSize(s.width, s.height); api.size = s; }
      shared.uLow.value.set(s.width, s.height); shared.uMode.value = look === 'ps1' ? 1 : 2;
      renderer.setRenderTarget(scene); renderer.clear(); renderer.render(sceneToDraw, camera);
      quad.material = quant; renderer.setRenderTarget(low); renderer.render(post, cam);
      quad.material = show; renderer.setRenderTarget(null); renderer.render(post, cam);
    },
  };
  return api;
}
