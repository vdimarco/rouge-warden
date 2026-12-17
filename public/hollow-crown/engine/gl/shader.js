// Programs: prepends the version, precision and defines; reports compile errors with the source line;
// caches programs by source hash per context.
import { hashSeed } from '../core/rng.js';
import { track, cacheFor } from './registry.js';

const PRECISION = [
  'precision highp float;', 'precision highp int;', 'precision highp sampler2D;', 'precision highp sampler3D;',
  'precision highp usampler2D;', 'precision highp isampler2D;', 'precision highp sampler2DShadow;', 'precision highp sampler2DArray;',
].join('\n');

function header(defines) {
  let s = '#version 300 es\n' + PRECISION + '\n';
  if (defines) for (const k of Object.keys(defines)) s += `#define ${k} ${defines[k] === true ? 1 : defines[k]}\n`;
  return s + '#line 1\n'; // error line numbers then match the caller's source
}

// Turn "ERROR: 0:5: 'x' : undeclared identifier" into lines that quote the source.
function explain(name, stage, src, info) {
  const lines = src.split('\n');
  const out = [`shader "${name}" (${stage}) failed to compile:`];
  for (const raw of info.split('\n')) {
    const m = raw.match(/^\s*(?:ERROR|WARNING):\s*\d+:(\d+):\s*(.*)$/);
    if (!m) { if (raw.trim()) out.push('  ' + raw.trim()); continue; }
    const n = +m[1];
    out.push(`  line ${n}: ${m[2]}`);
    if (lines[n - 1] !== undefined) out.push(`  ${String(n).padStart(4)} | ${lines[n - 1]}`);
  }
  return out.join('\n');
}

function compile(gl, type, src, name, defines) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, header(defines) + src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    const info = gl.getShaderInfoLog(sh) || '';
    gl.deleteShader(sh);
    throw new Error(explain(name, type === gl.VERTEX_SHADER ? 'vertex' : 'fragment', src, info));
  }
  return sh;
}

// opts: { defines: { NAME: value }, name, attribs: { name: location } }
// -> { prog, u: { name: location }, block(name, binding), name }
export function program(gl, vs, fs, opts = {}) {
  const name = opts.name || 'program';
  const key = hashSeed(vs) + ':' + hashSeed(fs) + ':' + vs.length + ':' + fs.length + ':' + JSON.stringify(opts.defines || null) + ':' + JSON.stringify(opts.attribs || null);
  const cache = cacheFor(gl, 'programs');
  const hit = cache.get(key);
  if (hit) return hit;

  const v = compile(gl, gl.VERTEX_SHADER, vs, name, opts.defines);
  const f = compile(gl, gl.FRAGMENT_SHADER, fs, name, opts.defines);
  const prog = gl.createProgram();
  gl.attachShader(prog, v);
  gl.attachShader(prog, f);
  if (opts.attribs) for (const k of Object.keys(opts.attribs)) gl.bindAttribLocation(prog, opts.attribs[k], k);
  gl.linkProgram(prog);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) {
    const info = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`program "${name}" failed to link: ${info}`);
  }
  track(gl, 'program', prog);

  const u = {};
  const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(prog, i);
    const loc = gl.getUniformLocation(prog, info.name);
    if (loc === null) continue; // uniforms in blocks have no location
    u[info.name] = loc;
    if (info.name.endsWith('[0]')) u[info.name.slice(0, -3)] = loc;
  }
  const p = {
    prog, u, name,
    block(blockName, binding) {
      const idx = gl.getUniformBlockIndex(prog, blockName);
      if (idx === gl.INVALID_INDEX) return false;
      gl.uniformBlockBinding(prog, idx, binding);
      return true;
    },
  };
  cache.set(key, p);
  return p;
}
