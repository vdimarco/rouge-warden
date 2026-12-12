// Rigid-part rig (research/engine.md 12.1): joint hierarchy, forward kinematics, bone rows.
// createRig(unitDef, recipeSockets?) -> Rig
//   rig.local    Float32Array(J*4)  local rotation per joint (quat x, y, z, w), written by the animator
//   rig.rootPos  Float32Array(3)    extra root offset in model units (root y and z of the key)
//   rig.world    Float32Array(J*12) model-space joint matrices, row-major 3x4 (after fk())
//   rig.solve(rootMatrix?) -> Float32Array(J*12) skin matrices (posed * rest inverse, times rootMatrix),
//                 row-major 3x4: the bone rows of render/bones.js. Recipe parts are model space at rest.
// Joint offsets: `offset` in the table (heroes-1, heroes-2), else the recipe sockets named after joints
// ({ joint: { at } } in model space at rest), else a stand-in layout from the proportions (units.json).
// Tips (bone vectors, for stick figures, IK and grips): `tip`, else `length` with the bind directions,
// else the offset of the next joint in the chain. A chain bone (spine, chest, neck, upper arm, forearm,
// thigh, shin) always ends where its chain child starts, so drawn parts never split (rig.tipFixes lists
// table tips that were moved).
// rig.fkJoint(i) updates one joint from its parent's world matrix (IK uses it on a chain only).

const CHAIN = { root: 'spine', spine: 'chest', chest: 'neck', neck: 'head', upperArmL: 'foreArmL', upperArmR: 'foreArmR',
  foreArmL: 'handL', foreArmR: 'handR', thighL: 'shinL', thighR: 'shinR', shinL: 'footL', shinR: 'footR' };

export function createRig(def, recipeSockets = null) {
  const joints = def.rig.joints, J = joints.length;
  const parent = new Int16Array(J), offset = new Float32Array(J * 3), tip = new Float32Array(J * 3);
  const names = joints.map((j) => j.name);
  const layout = needsLayout(joints) ? standInLayout(def) : null;
  const restPos = new Float32Array(J * 3); // model-space rest positions (no rotation needed: rest angles are zero)
  joints.forEach((j, i) => { parent[i] = j.parent == null ? -1 : def.index[j.parent]; });
  const order = def.order || Int16Array.from(joints.map((_, i) => i));
  for (const i of order) {
    const j = joints[i];
    let o = j.offset;
    const s = recipeSockets && recipeSockets[j.name];
    if (!o && s && s.at) {
      const p = parent[i];
      o = p < 0 ? s.at : [s.at[0] - restPos[p * 3], s.at[1] - restPos[p * 3 + 1], s.at[2] - restPos[p * 3 + 2]];
    }
    if (!o && layout) o = layout.offset[j.name];
    o = o || [0, 0, 0];
    offset.set(o, i * 3);
    const p = parent[i];
    for (let k = 0; k < 3; k++) restPos[i * 3 + k] = (p < 0 ? 0 : restPos[p * 3 + k]) + o[k];
  }
  joints.forEach((j, i) => {
    let t = j.tip;
    if (!t && j.length != null) t = bindDir(j.name, def).map((v) => v * j.length);
    if (!t && layout && layout.tip[j.name]) t = layout.tip[j.name];
    if (!t) {
      const c = CHAIN[j.name] && def.index[CHAIN[j.name]];
      const kids = names.map((_, k) => k).filter((k) => parent[k] === i);
      const ci = c !== undefined && c !== null && parent[c] === i ? c : kids.length === 1 ? kids[0] : -1;
      t = ci >= 0 ? Array.from(offset.subarray(ci * 3, ci * 3 + 3)) : [0, 0, 0];
    }
    tip.set(t, i * 3);
  });
  // chain bones end at their chain child (critic R0a motion 15: bodies drew as two blocks)
  const tipFixes = [];
  joints.forEach((j, i) => {
    const cn = CHAIN[j.name], c = cn != null ? def.index[cn] : undefined;
    if (c == null || parent[c] !== i || j.name === 'root') return;
    const ox = offset[c * 3], oy = offset[c * 3 + 1], oz = offset[c * 3 + 2];
    const gap = Math.hypot(tip[i * 3] - ox, tip[i * 3 + 1] - oy, tip[i * 3 + 2] - oz);
    if (gap > 1e-6) { tipFixes.push({ joint: j.name, gap }); tip[i * 3] = ox; tip[i * 3 + 1] = oy; tip[i * 3 + 2] = oz; }
  });

  const local = new Float32Array(J * 4);
  for (let i = 0; i < J; i++) local[i * 4 + 3] = 1;
  const world = new Float32Array(J * 12), restInv = new Float32Array(J * 12), skin = new Float32Array(J * 12);
  const rootPos = new Float32Array(3), weaponPos = new Float32Array(3);
  const weapon = def.index.weapon ?? -1;

  const rig = {
    def, names, count: J, order, parent, offset, tip, tipFixes, local, world, skin, rootPos, weaponPos, weaponPosOn: false, weapon,
    index: (n) => def.index[n] ?? -1,
    height: def.height,
    resetPose() { local.fill(0); for (let i = 0; i < J; i++) local[i * 4 + 3] = 1; rootPos.fill(0); rig.weaponPosOn = false; },
    // Forward kinematics in model space (y up from the ground at rest).
    fk() { fkInto(rig, world); return world; },
    // One joint from its parent's (already fresh) world matrix.
    fkJoint(i) { fkOne(rig, world, i); },
    solve(rootMatrix) {
      fkInto(rig, world);
      for (let i = 0; i < J; i++) mul34(skin, i, world, i, restInv, i);
      if (rootMatrix) for (let i = 0; i < J; i++) preMul44(skin, i, rootMatrix);
      return skin;
    },
    jointPos(i, out) { out[0] = world[i * 12 + 3]; out[1] = world[i * 12 + 7]; out[2] = world[i * 12 + 11]; return out; },
    // End of the bone (joint position + rotated tip).
    tipPos(i, out) {
      const m = world, o = i * 12, x = tip[i * 3], y = tip[i * 3 + 1], z = tip[i * 3 + 2];
      out[0] = m[o] * x + m[o + 1] * y + m[o + 2] * z + m[o + 3];
      out[1] = m[o + 4] * x + m[o + 5] * y + m[o + 6] * z + m[o + 7];
      out[2] = m[o + 8] * x + m[o + 9] * y + m[o + 10] * z + m[o + 11];
      return out;
    },
  };
  // Rest matrices (all local rotations identity) and their inverses (pure translations).
  rig.resetPose();
  fkInto(rig, world);
  for (let i = 0; i < J; i++) {
    const o = i * 12;
    restInv.set([1, 0, 0, -world[o + 3], 0, 1, 0, -world[o + 7], 0, 0, 1, -world[o + 11]], o);
  }
  rig.rest = Float32Array.from(world);
  return rig;
}

function needsLayout(joints) { return joints.some((j) => !j.offset); }

// Bind directions (heroes-1 restPose 'bind'): spine chain up, arms and legs down, feet and weapon forward,
// coats and aprons hang down.
function bindDir(name) {
  if (/^foot|^weapon$/.test(name)) return [0, 0, 1];
  if (/^(upperArm|foreArm|hand|thigh|shin|coat|apron|lantern)/.test(name)) return [0, -1, 0];
  return [0, 1, 0];
}

// Stand-in layout for tables without offsets (units.json), from the measured proportions.
// Humanoids stand on two legs; units with `length` (or a quadruped note) stand on four.
// Model units: rest height = proportions.height. Feet rest on y = 0.
export function standInLayout(def) {
  const P = def.proportions || {}, H = P.height || 1, names = new Set(def.rig.joints.map((j) => j.name));
  const quad = P.length != null || /quadruped/i.test(def.rig.notes || '');
  const legH = (P.legs || 0.4) * H, ankle = 0.04 * H, leg = (legH - ankle) / 2;
  const offset = {}, tip = {};
  const set = (n, o, t) => { offset[n] = o; tip[n] = t; };
  if (!quad) {
    const torso = (P.trunk || P.torso || 0.35) * H, head = Math.max(0.1 * H, H - legH - torso);
    const hipW = 0.12 * H, shW = 0.2 * H, arm = (P.armReach || 0.35) * H;
    set('root', [0, legH, 0], [0, 0, 0]);
    set('spine', [0, 0, 0], [0, torso / 2, 0]);
    set('chest', [0, torso / 2, 0], [0, torso / 2, 0]);
    set('neck', [0, torso / 2, 0], [0, 0.02 * H, 0]);
    set('head', [0, 0.02 * H, 0], [0, head, 0]);
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      set('upperArm' + s, [x * shW, torso * 0.42, 0], [0, -arm * 0.45, 0]);
      set('foreArm' + s, [0, -arm * 0.45, 0], [0, -arm * 0.4, 0]);
      set('hand' + s, [0, -arm * 0.4, 0], [0, -arm * 0.15, 0]);
      set('thigh' + s, [x * hipW, 0, 0], [0, -leg, 0]);
      set('shin' + s, [0, -leg, 0], [0, -leg, 0]);
      set('foot' + s, [0, -leg, 0], [0, -ankle, 0.12 * H]);
    }
  } else {
    const L = (P.length || 1) * H, bodyH = H - legH, w = 0.18 * H;
    set('root', [0, legH, -L * 0.28], [0, 0, 0]);
    set('spine', [0, 0, 0], [0, bodyH * 0.3, L * 0.28]);
    set('chest', [0, 0, L * 0.56], [0, bodyH * 0.3, L * 0.1]);
    set('neck', [0, bodyH * 0.3, L * 0.12], [0, 0.02 * H, L * 0.1]);
    set('head', [0, 0.02 * H, L * 0.1], [0, -0.05 * H, L * 0.16]);
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      set('upperArm' + s, [x * w, 0, 0], [0, -leg, 0]);
      set('foreArm' + s, [0, -leg, 0], [0, -leg, 0]);
      set('hand' + s, [0, -leg, 0], [0, -ankle, 0.08 * H]);
      set('thigh' + s, [x * w, 0, 0], [0, -leg, 0]);
      set('shin' + s, [0, -leg, 0], [0, -leg, 0]);
      set('foot' + s, [0, -leg, 0], [0, -ankle, 0.08 * H]);
    }
  }
  // Extras: a short bone near the parent, pointing a sensible way.
  const extra = {
    weapon: [[0, 0, 0.1 * H], [0, 0, 0.15 * H]], jaw: [[0, -0.03 * H, 0.05 * H], [0, -0.02 * H, 0.1 * H]],
    quills: [[0, 0.15 * H, 0], [0, 0.15 * H, -0.1 * H]], tail: [[0, 0.05 * H, -0.05 * H], [0, 0, -0.2 * H]],
    tail1: [[0, 0.05 * H, -0.05 * H], [0, 0, -0.2 * H]], tail2: [[0, 0, -0.2 * H], [0, 0, -0.2 * H]],
    mane: [[0, 0.05 * H, 0], [0, 0.12 * H, -0.05 * H]], shard: [[0, (P.shell || 0.4) * H * 0.8, 0], [0, (P.shard || 0.3) * H, 0]],
    slingCord: [[0, -0.05 * H, 0], [0, -0.18 * H, 0]], scarf1: [[0, 0, -0.05 * H], [0, -0.06 * H, -0.08 * H]],
    scarf2: [[0, -0.06 * H, -0.08 * H], [0, -0.06 * H, -0.08 * H]], smoke: [[0, 0.1 * H, 0], [0, 0.1 * H, 0]],
    bellows: [[0, -0.05 * H, 0.06 * H], [0, 0, 0.12 * H]],
    'stoker.root': [[0, -legH + (P.stokerHeight || 0.45) * H * 0.45, -0.35 * H], [0, 0, 0]],
    'stoker.spine': [[0, 0, 0], [0, (P.stokerHeight || 0.45) * H * 0.35, 0]],
    'stoker.head': [[0, (P.stokerHeight || 0.45) * H * 0.35, 0], [0, (P.stokerHeight || 0.45) * H * 0.2, 0]],
    'stoker.armL': [[0.06 * H, (P.stokerHeight || 0.45) * H * 0.3, 0], [0, -0.1 * H, 0.08 * H]],
    'stoker.armR': [[-0.06 * H, (P.stokerHeight || 0.45) * H * 0.3, 0], [0, -0.1 * H, 0.08 * H]],
    'stoker.legL': [[0.05 * H, 0, 0], [0, -(P.stokerHeight || 0.45) * H * 0.45, 0]],
    'stoker.legR': [[-0.05 * H, 0, 0], [0, -(P.stokerHeight || 0.45) * H * 0.45, 0]],
  };
  if (quad && names.has('neck') && /chimney/i.test(def.rig.joints.find((j) => j.name === 'neck')?.note || def.rig.notes || '')) {
    // Bellows Ram: the neck is the chimney, straight up; the head is its cap.
    set('neck', [0, (P.kiln || 0.5) * H * 0.9, 0], [0, (P.chimney || 0.2) * H * 0.8, 0]);
    set('head', [0, (P.chimney || 0.2) * H * 0.8, 0], [0, (P.chimney || 0.2) * H * 0.2, 0]);
  }
  for (const n of names) {
    if (offset[n]) continue;
    const e = extra[n] || [[0, 0, 0], [0, 0.08 * H, 0]];
    set(n, e[0], e[1]);
  }
  return { offset, tip };
}

// ---------- FK ----------
const TMP = new Float32Array(12);
function fkInto(rig, W) {
  const order = rig.order;
  for (let n = 0; n < order.length; n++) fkOne(rig, W, order[n]);
}
function fkOne(rig, W, i) {
  const { parent, offset, local, rootPos, weapon } = rig;
  {
    const qx = local[i * 4], qy = local[i * 4 + 1], qz = local[i * 4 + 2], qw = local[i * 4 + 3];
    let ox = offset[i * 3], oy = offset[i * 3 + 1], oz = offset[i * 3 + 2];
    if (i === weapon && rig.weaponPosOn) { ox = rig.weaponPos[0]; oy = rig.weaponPos[1]; oz = rig.weaponPos[2]; }
    if (parent[i] < 0) { ox += rootPos[0]; oy += rootPos[1]; oz += rootPos[2]; }
    quatTo34(TMP, qx, qy, qz, qw, ox, oy, oz);
    const p = parent[i];
    if (p < 0) W.set(TMP, i * 12);
    else mul34(W, i, W, p, TMP, 0);
  }
}

export function quatTo34(m, x, y, z, w, tx, ty, tz) {
  const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  m[0] = 1 - 2 * (yy + zz); m[1] = 2 * (xy - wz); m[2] = 2 * (xz + wy); m[3] = tx;
  m[4] = 2 * (xy + wz); m[5] = 1 - 2 * (xx + zz); m[6] = 2 * (yz - wx); m[7] = ty;
  m[8] = 2 * (xz - wy); m[9] = 2 * (yz + wx); m[10] = 1 - 2 * (xx + yy); m[11] = tz;
  return m;
}

// out[oi] = a[ai] * b[bi] for 3x4 row-major affine matrices (safe when out is a or b).
export function mul34(out, oi, a, ai, b, bi) {
  const A = ai * 12, B = bi * 12, O = oi * 12;
  const a0 = a[A], a1 = a[A + 1], a2 = a[A + 2], a3 = a[A + 3], a4 = a[A + 4], a5 = a[A + 5], a6 = a[A + 6], a7 = a[A + 7];
  const a8 = a[A + 8], a9 = a[A + 9], a10 = a[A + 10], a11 = a[A + 11];
  const b0 = b[B], b1 = b[B + 1], b2 = b[B + 2], b3 = b[B + 3], b4 = b[B + 4], b5 = b[B + 5], b6 = b[B + 6], b7 = b[B + 7];
  const b8 = b[B + 8], b9 = b[B + 9], b10 = b[B + 10], b11 = b[B + 11];
  out[O] = a0 * b0 + a1 * b4 + a2 * b8; out[O + 1] = a0 * b1 + a1 * b5 + a2 * b9; out[O + 2] = a0 * b2 + a1 * b6 + a2 * b10;
  out[O + 3] = a0 * b3 + a1 * b7 + a2 * b11 + a3;
  out[O + 4] = a4 * b0 + a5 * b4 + a6 * b8; out[O + 5] = a4 * b1 + a5 * b5 + a6 * b9; out[O + 6] = a4 * b2 + a5 * b6 + a6 * b10;
  out[O + 7] = a4 * b3 + a5 * b7 + a6 * b11 + a7;
  out[O + 8] = a8 * b0 + a9 * b4 + a10 * b8; out[O + 9] = a8 * b1 + a9 * b5 + a10 * b9; out[O + 10] = a8 * b2 + a9 * b6 + a10 * b10;
  out[O + 11] = a8 * b3 + a9 * b7 + a10 * b11 + a11;
}

// m[i] = M * m[i], M a column-major 4x4 (core m4) with an affine last row.
const R12 = new Float32Array(12);
function preMul44(m, i, M) {
  const O = i * 12, r = R12;
  for (let k = 0; k < 12; k++) r[k] = m[O + k];
  for (let row = 0; row < 3; row++) {
    for (let c = 0; c < 4; c++) {
      m[O + row * 4 + c] = M[row] * r[c] + M[4 + row] * r[4 + c] + M[8 + row] * r[8 + c] + (c === 3 ? M[12 + row] : 0);
    }
  }
}
