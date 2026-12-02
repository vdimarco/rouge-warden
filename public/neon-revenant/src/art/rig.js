// art/rig.js: rig JSON -> Rig (bone hierarchy in typed arrays, IK chains, attach points, lag
// springs, verlet chains). Lane G. The full format is in docs/log/G.md.
//
// A loaded Rig still carries `bones[].name`, `parts` and `boneCount` in the shape lane E's
// packRig reads (src/art/sdf.js), so the same object goes to rigDraw.registerRig and rasterizeRig.
//
// Space: the rig is authored facing +x, feet at (0, 0), y down. Angles: 0 = +x, positive =
// clockwise on screen. A bone's part space has +x along the bone.

import { ANIMATION } from '../config.js';

const DEG = Math.PI / 180;
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Scale that turns JSON angles into radians: `angleUnit: "deg"` or `"rad"` (default). */
export function angleScale(json) {
  const u = json && json.angleUnit;
  if (u === undefined || u === null || u === 'rad') return 1;
  if (u === 'deg') return DEG;
  throw new Error(`angleUnit must be "deg" or "rad", got ${JSON.stringify(u)}`);
}

/**
 * @typedef {object} Rig
 * @property {string} id
 * @property {number} boneCount
 * @property {{name:string, parent:number, x:number, y:number, angle:number, length:number, inherit:boolean}[]} bones
 * @property {object[]} parts lane E part records, untouched
 * @property {{name:string, upper:number, lower:number, bend:number, subtree:Uint16Array}[]} ikChains
 * @property {{name:string, bone:number, x:number, y:number}[]} attach
 * @property {{bone:number, smooth:number, velX:number, velY:number, max:number}[]} springs
 * @property {{name:string, bone:number, x:number, y:number, bones:Uint16Array, seg:number, gravity:number, damping:number, wind:number, collide:boolean}[]} chains
 * @property {Int16Array} parent parent index per bone, -1 for a root bone
 * @property {Float32Array} restX offset from the parent origin, in the parent's frame (root bones: from the feet)
 * @property {Float32Array} restY
 * @property {Float32Array} restAngle bind angle, local, radians
 * @property {Float32Array} length px along +x of the bone
 * @property {Uint8Array} inherit 1 = angle is relative to the parent, 0 = relative to the root
 * @property {Uint16Array} order bone indices, parents before children
 * @property {number} pivotX point the root angle turns the body about
 * @property {number} pivotY
 * @property {Map<string, number>} index bone name -> index
 * @property {string[]} warnings
 */

/**
 * @param {object} json rig JSON (docs/log/G.md)
 * @returns {Rig}
 */
export function loadRig(json) {
  if (!json || !Array.isArray(json.bones) || json.bones.length === 0) throw new Error('loadRig: rig needs a non-empty "bones" array');
  const k = angleScale(json);
  const src = json.bones, n = src.length;
  if (n > 255) throw new Error('loadRig: more than 255 bones');
  const id = String(json.id || json.name || 'rig');
  const warnings = [];
  const index = new Map();
  for (let i = 0; i < n; i++) {
    const name = src[i] && src[i].name;
    if (typeof name !== 'string' || !name) throw new Error(`loadRig(${id}): bone ${i} has no name`);
    if (index.has(name)) throw new Error(`loadRig(${id}): duplicate bone name "${name}"`);
    index.set(name, i);
  }
  const boneOf = (ref, what) => {
    const i = typeof ref === 'number' ? ref : index.get(ref);
    if (!(i >= 0 && i < n)) throw new Error(`loadRig(${id}): ${what} names unknown bone ${JSON.stringify(ref)}`);
    return i;
  };

  const parent = new Int16Array(n), restX = new Float32Array(n), restY = new Float32Array(n);
  const restAngle = new Float32Array(n), length = new Float32Array(n), inherit = new Uint8Array(n);
  const bones = [];
  for (let i = 0; i < n; i++) {
    const b = src[i];
    parent[i] = b.parent === undefined || b.parent === null || b.parent === '' ? -1 : boneOf(b.parent, `bone "${b.name}" parent`);
    if (parent[i] === i) throw new Error(`loadRig(${id}): bone "${b.name}" is its own parent`);
    restX[i] = num(b.x, 0); restY[i] = num(b.y, 0);
    restAngle[i] = num(b.angle, 0) * k;
    length[i] = Math.max(0, num(b.length, 0));
    inherit[i] = b.inherit === false ? 0 : 1;
    bones.push({ name: b.name, parent: parent[i], x: restX[i], y: restY[i], angle: restAngle[i], length: length[i], inherit: inherit[i] === 1 });
  }

  // Parents before children.
  const order = new Uint16Array(n), depth = new Int16Array(n).fill(-1);
  const depthOf = (i, guard) => {
    if (depth[i] >= 0) return depth[i];
    if (guard > n) throw new Error(`loadRig(${id}): parent cycle at bone "${src[i].name}"`);
    depth[i] = parent[i] < 0 ? 0 : depthOf(parent[i], guard + 1) + 1;
    return depth[i];
  };
  for (let i = 0; i < n; i++) depthOf(i, 0);
  Array.from({ length: n }, (_, i) => i).sort((a, b) => (depth[a] - depth[b]) || (a - b)).forEach((b, i) => { order[i] = b; });

  const isUnder = (b, anc) => { for (let p = b; p >= 0; p = parent[p]) if (p === anc) return true; return false; };

  const ikChains = (json.ikChains || []).map((c, ci) => {
    const name = String(c.name || `chain${ci}`);
    const upper = boneOf(c.upper, `ikChain "${name}" upper`), lower = boneOf(c.lower, `ikChain "${name}" lower`);
    if (parent[lower] !== upper) throw new Error(`loadRig(${id}): ikChain "${name}": "${src[lower].name}" must be a child of "${src[upper].name}"`);
    if (!(length[upper] > 0) || !(length[lower] > 0)) throw new Error(`loadRig(${id}): ikChain "${name}": both bones need a length > 0`);
    if (Math.abs(restX[lower] - length[upper]) > 0.01 || Math.abs(restY[lower]) > 0.01) {
      warnings.push(`ikChain "${name}": lower bone should sit at the tip of the upper bone (x = ${length[upper]}, y = 0); IK assumes it does`);
    }
    if (!inherit[lower]) warnings.push(`ikChain "${name}": lower bone has inherit:false; IK overrides its angle anyway`);
    const sub = [];
    for (let q = 0; q < n; q++) { const b = order[q]; if (b !== upper && isUnder(b, upper)) sub.push(b); }
    return { name, upper, lower, bend: num(c.bend, 1) < 0 ? -1 : 1, subtree: Uint16Array.from(sub) };
  });

  const attach = (json.attach || []).map((a, i) => ({
    name: String(a.name || `attach${i}`), bone: boneOf(a.bone, `attach "${a.name}"`), x: num(a.x, 0), y: num(a.y, 0),
  }));

  const springs = (json.springs || []).map((s, i) => ({
    bone: boneOf(s.bone, `spring ${i}`),
    smooth: Math.max(0, num(s.smooth, 0.1)),
    velX: num(s.velX, 0) * k, velY: num(s.velY, 0) * k,
    max: Math.abs(num(s.max, Math.PI / 2 / k)) * k,
  }));

  const chains = (json.chains || []).map((c, ci) => {
    const name = String(c.name || `chain${ci}`);
    if (!Array.isArray(c.bones) || c.bones.length === 0) throw new Error(`loadRig(${id}): chain "${name}" needs a "bones" array`);
    const list = Uint16Array.from(c.bones.map((b) => boneOf(b, `chain "${name}"`)));
    const bone = boneOf(c.bone, `chain "${name}" bone`);
    if (list.includes(bone)) throw new Error(`loadRig(${id}): chain "${name}" is pinned to one of its own bones`);
    return {
      name, bone, x: num(c.x, 0), y: num(c.y, 0), bones: list,
      seg: num(c.seg, ANIMATION.verletSeg) > 0 ? num(c.seg, ANIMATION.verletSeg) : ANIMATION.verletSeg,
      gravity: num(c.gravity, ANIMATION.verletGravity),
      damping: num(c.damping, ANIMATION.verletDamping),
      wind: num(c.wind, 0),
      collide: c.collide === true,
    };
  });

  let pivotX, pivotY;
  if (Array.isArray(json.pivot)) { pivotX = num(json.pivot[0], 0); pivotY = num(json.pivot[1], 0); }
  else { const r = order[0]; pivotX = restX[r]; pivotY = restY[r]; }

  const parts = Array.isArray(json.parts) ? json.parts : [];
  for (let i = 0; i < parts.length; i++) {
    const b = parts[i] && parts[i].bone;
    if (typeof b === 'string' ? !index.has(b) : !(b >= 0 && b < n)) warnings.push(`part ${i}: unknown bone ${JSON.stringify(b)}`);
  }

  return {
    id, height: num(json.height, 0), boneCount: n, bones, parts, ikChains, attach, springs, chains,
    parent, restX, restY, restAngle, length, inherit, order, pivotX, pivotY, index, warnings,
    // scratch for solveBones (art/pose.js): world x, y, angle, cos, sin per bone
    _x: new Float64Array(n), _y: new Float64Array(n), _a: new Float64Array(n), _c: new Float64Array(n), _s: new Float64Array(n),
  };
}

/** Index of the bone called `name`, or -1. No allocation. */
export function rigBoneIndex(rig, name) {
  const i = rig.index.get(name);
  return i === undefined ? -1 : i;
}

/** Index of the IK chain called `name`, or -1. */
export function rigChainIndex(rig, name) {
  for (let i = 0; i < rig.ikChains.length; i++) if (rig.ikChains[i].name === name) return i;
  return -1;
}

/** Index of the attach point called `name`, or -1. */
export function rigAttachIndex(rig, name) {
  for (let i = 0; i < rig.attach.length; i++) if (rig.attach[i].name === name) return i;
  return -1;
}
