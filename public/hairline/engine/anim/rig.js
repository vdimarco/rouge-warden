// loadRig: validate rig JSON (hairline.rig/1) and build the object the animator uses.
// Pure code: runs in node. Checks follow games/hairline/docs/RIG.md section 7.

import { prepareBones, newLocal, solveFK, toWorld } from './fk.js';
import { compileClip } from './clips.js';
import { runChecks } from './checks.js';

export class RigError extends Error {
  constructor(check, msg) { super('rig check ' + check + ': ' + msg); this.check = check; }
}

export function loadRig(json, opts = {}) {
  if (!json || json.schema !== 'hairline.rig/1') throw new RigError(0, 'schema must be hairline.rig/1');
  for (const k of ['id', 'view', 'palette', 'bones', 'parts', 'boxes', 'clips']) {
    if (json[k] === undefined) throw new RigError(0, 'missing field ' + k);
  }
  if (!['side', 'top', '3d'].includes(json.view)) throw new RigError(0, 'unknown view ' + json.view);
  let pb;
  try { pb = prepareBones(json); } catch (e) { throw new RigError(1, e.message.replace(/^rig check 1: /, '')); }

  const params = (json.params || []).map((p) => ({ ...p }));
  const paramDefs = new Map(params.map((p) => [p.id, p]));
  const rig = {
    id: json.id, view: json.view, size: json.size || null, facings: json.facings || 1,
    palette: json.palette, variants: json.variants || {}, biomes: json.biomes || [], role: json.role || (json.id.startsWith('hero') ? 'hero' : 'enemy'),
    outlinePrepend: !!json.outlinePrepend, bones: pb.bones, index: pb.index,
    parts: json.parts, params, paramDefs, chains: [], chainOfPart: new Map(),
    boxes: json.boxes, clips: new Map(), src: json,
    paramDefaults() { const o = {}; for (const p of params) o[p.id] = p.def; return o; },
    hurtBoxes(pose, state) { return boxesAt(rig, rig.boxes.hurt, pose, state, true); },
    hitBoxes(pose, state) { return boxesAt(rig, rig.boxes.hit, pose, state, false); },
    restPose(params) { return restPose(rig, params); },
  };

  // Chains: validate the root and map parts.
  for (const c of json.chains || []) {
    if (!pb.index.has(c.root)) throw new RigError(1, 'chain ' + c.id + ' root ' + c.root + ' is not a bone');
    const root = pb.bones[pb.index.get(c.root)];
    const targets = c.kind === 'spring' ? (c.n > 1 ? root.children.slice(0, c.n) : [root.i]) : [root.i];
    const chain = { ...c, rootIndex: root.i, targets };
    rig.chains.push(chain);
    for (const pid of c.parts || []) rig.chainOfPart.set(pid, chain);
  }
  // Clips.
  const seen = new Set();
  for (const c of json.clips) {
    if (seen.has(c.id)) throw new RigError(0, 'duplicate clip ' + c.id);
    seen.add(c.id);
    rig.clips.set(c.id, compileClip(rig, c));
  }
  runChecks(rig, json, opts);
  return rig;
}

export function restPose(rig, params) {
  const local = newLocal(rig.bones.length);
  const world = solveFK(rig, local, []);
  const bones = {};
  rig.bones.forEach((b, i) => { bones[b.id] = world[i]; });
  return { view: rig.view, bones, params: { ...rig.paramDefaults(), ...(params || {}) }, chains: {}, state: null, facing: rig.view === 'side' ? 1 : 0, iframes: false };
}

function boxesAt(rig, list, pose, state, isHurt) {
  if (isHurt && pose.iframes) return [];
  const out = [];
  for (const b of list || []) {
    const st = b.state || 'always';
    if (st !== 'always') {
      const on = state === st || pose.state === st || (pose.params[st] || 0) > 0.5;
      if (!on) continue;
    }
    // Roll state replaces the standing box.
    if (b.id === 'stand' && (state === 'roll' || pose.state === 'roll')) continue;
    const wb = pose.bones[b.bone];
    const at = b.at || [0, 0, 0];
    const p = toWorld(rig, wb, at[0], at[1], at[2] || 0);
    const o = { id: b.id, shape: b.shape, x: p[0], y: p[1], z: p[2], dmg: b.dmg ?? 1, state: st, rot: wb.rot, parry: b.parry };
    if (b.shape === 'rect') { o.w = b.size[0]; o.h = b.size[1]; if (b.size[2] !== undefined) o.d = b.size[2]; } else {
      let r = b.r;
      if (b.scaleParam) r = Math.max(b.rMin ?? 0, r * (pose.params[b.scaleParam] ?? 1));
      o.r = r;
      if (b.size) o.h = b.size[0];
    }
    out.push(o);
  }
  return out;
}
