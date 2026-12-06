// G-buffer pass (research/rendering.md 2.3): RT0 albedo + emissive, RT1 oct normal + material + id.
// Vertex: position f32x3, normal snorm8x4, color unorm8x4, attr u8x4 (material, bone0, bone1, weight1).
// Instance (24 floats): model matrix (16), id, flags, flash, boneRow, tint rgb, emissive add.
// Rigid-part skinning from the bone texture: 3 RGBA32F texels per bone (rows of a 4x3 matrix).
import { COMMON_GLSL } from './common.glsl.js';

export const MESH_VS = COMMON_GLSL + `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aNrm;
layout(location = 2) in vec4 aCol;
layout(location = 3) in uvec4 aAttr;
layout(location = 4) in vec4 iM0;
layout(location = 5) in vec4 iM1;
layout(location = 6) in vec4 iM2;
layout(location = 7) in vec4 iM3;
layout(location = 8) in vec4 iA;    // id, flags, flash, boneRow (-1 = none)
layout(location = 9) in vec4 iTint; // rgb multiply, emissive add
uniform highp sampler2D uBones;
uniform mat4 uVP;                   // only with SHADOW (the shadow pass passes its own)
out vec3 vNrm;
out vec3 vWorld;
out vec4 vCol;
out float vFlash;
flat out uvec2 vInfo;               // material byte, id

mat4 bone(int row, int b) {
  vec4 r0 = texelFetch(uBones, ivec2(b * 3, row), 0);
  vec4 r1 = texelFetch(uBones, ivec2(b * 3 + 1, row), 0);
  vec4 r2 = texelFetch(uBones, ivec2(b * 3 + 2, row), 0);
  return transpose(mat4(r0, r1, r2, vec4(0, 0, 0, 1)));
}

void main() {
  vec4 p = vec4(aPos, 1.0);
  vec3 n = aNrm.xyz;
  int row = int(iA.w);
  if (row >= 0) {
    mat4 m = bone(row, int(aAttr.y));
    float w1 = float(aAttr.w) / 255.0;
    if (w1 > 0.0) m = m * (1.0 - w1) + bone(row, int(aAttr.z)) * w1;
    p = m * p;
    n = mat3(m) * n;
  }
  mat4 M = mat4(iM0, iM1, iM2, iM3);
  vec4 w = M * p;
  vWorld = w.xyz;
  vNrm = normalize(mat3(M) * n);
  // Color alpha 255 = plain; lower alpha = emissive with strength 1 - a.
  vCol = vec4(aCol.rgb * iTint.rgb, clamp(1.0 - aCol.a + iTint.a, 0.0, 1.0));
  vFlash = iA.z;
  uint flags = uint(iA.y);
  uint mat = aAttr.x & 31u;
  if ((flags & 1u) != 0u) mat |= 128u; // unit outline
  if ((flags & 2u) != 0u) mat |= 64u;  // no outline
  vInfo = uvec2(mat, uint(iA.x) & 255u);
#ifdef SHADOW
  gl_Position = uVP * w;
#else
  gl_Position = pixelClip(w.xyz);
#endif
}`;

export const GBUFFER_FS = COMMON_GLSL + `
in vec3 vNrm;
in vec3 vWorld;
in vec4 vCol;
in float vFlash;
flat in uvec2 vInfo;
layout(location = 0) out vec4 oAlb;
layout(location = 1) out vec4 oNrm;
void main() {
  vec3 n = normalize(gl_FrontFacing ? vNrm : -vNrm);
  oAlb = vec4(mix(vCol.rgb, vec3(1.0), vFlash), vCol.a);
  oNrm = vec4(octEncode(n), float(vInfo.x) / 255.0, float(vInfo.y) / 255.0);
}`;

export const DEPTH_FS = `
void main() {}`;
