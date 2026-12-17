// Pose tables (design/anim/README.md): parse, check and pre-resolve the JSON files.
// loadPoseTables(json) -> { set, units: { id: UnitDef }, errors: [] }
// Pure: runs in node. Angles stay in degrees here; sample.js builds the quaternions.
//
// Both rest modes are supported:
//   sheet (units.json, heroes-2.json): rest = the sheet pose, all zeros; keys list only what moves.
//   bind  (heroes-1.json): rest = straight bind pose; every key lists every joint.
// A joint missing from a key takes the clip `base`, else rest (0, 0, 0).
// Root fields missing take the clip `baseRoot`, else 0.
// Repairs (listed in out.warnings, never silent):
//   - dip: a joint left out of a run of keys (no base) between two keys that both hold it 45 deg or more
//     to the same side of rest is filled by interpolation, not dropped to rest (Mirrow run arms:
//     100, rest, rest, 120 flapped 100 deg in 83 ms; critic R0a motion 3).
//   - grips: a weapon held in chest space with weaponPos keys and no rig.grips (heroes-2 Wren: "origin
//     at the right-hand grip, hands IK to the staff") gets grips { handR: 0 } and handR ik on every key,
//     except in death clips (the staff is dropped). The left hand waits on the table (two-handed keys).
// Impact keys: a key at a hit or release time (hitAt, releaseAt, hits, a hit or release event) or whose
// ref says impact (not "impact hold"). The animator samples them exactly at their time.

export const EASE = { linear: 0, in: 1, out: 2, inOut: 3, step: 4 };
export const ROOT_FIELDS = ['y', 'z', 'pitch', 'yaw', 'roll'];
// Clip fields copied as they are (README "Clip fields" and heroes-1/2 additions).
const CLIP_FIELDS = ['hitAt', 'releaseAt', 'castPoint', 'hits', 'next', 'holdLast', 'rootMotion', 'additive',
  'stride', 'airborne', 'dash', 'measured'];

export function loadPoseTables(json) {
  const errors = [];
  const err = (msg) => errors.push(msg);
  const warnings = [];
  const out = { set: json.set || null, version: json.version, fps: json.fps || 12, units: {}, errors, warnings };
  if (!json || typeof json !== 'object' || !json.units) { err('no units'); return out; }
  for (const [id, u] of Object.entries(json.units)) {
    try { out.units[id] = loadUnit(id, u, err, (m) => warnings.push(m)); } catch (e) { err(`${id}: ${e.message}`); }
  }
  return out;
}

function restMode(u) {
  return typeof u.restPose === 'string' && u.restPose.startsWith('bind') ? 'bind' : 'sheet';
}

function loadUnit(id, u, err, warn) {
  const joints = (u.rig && u.rig.joints) || [];
  if (!joints.length) throw new Error('rig has no joints');
  const index = Object.create(null);
  joints.forEach((j, i) => {
    if (j.name in index) err(`${id}: joint ${j.name} listed twice`);
    if (!Array.isArray(j.signs) || j.signs.length !== 3) err(`${id}: joint ${j.name} has no signs`);
    index[j.name] = i;
  });
  for (const j of joints) if (j.parent != null && !(j.parent in index)) err(`${id}: joint ${j.name} parent ${j.parent} missing`);
  if (joints[0].parent != null) err(`${id}: first joint must be the root`);
  // Evaluation order, parents first. Joint indices (bone numbers) keep the file order.
  const order = [], seen = new Uint8Array(joints.length);
  const visit = (i, depth) => {
    if (seen[i] === 2) return;
    if (seen[i] === 1 || depth > joints.length) { err(`${id}: joint ${joints[i].name} is in a parent loop`); return; }
    seen[i] = 1;
    const p = joints[i].parent;
    if (p != null && p in index) visit(index[p], depth + 1);
    seen[i] = 2; order.push(i);
  };
  joints.forEach((_, i) => visit(i, 0));
  const height = (u.proportions && u.proportions.height) || 1;
  const def = {
    id, role: u.role || '', sheet: u.sheet || '',
    rig: { joints: joints.map((j) => ({ ...j })), grips: (u.rig && u.rig.grips) || null, notes: (u.rig && u.rig.notes) || '' },
    index, order: Int16Array.from(order), jointCount: joints.length,
    proportions: u.proportions || { height: 1 }, height,
    poseHz: u.poseHz || 12, moveSpeed: u.moveSpeed || 0,
    restPose: restMode(u),
    clips: {},
  };
  // default grip for a chest-space weapon whose origin is the grip (see the header)
  const wj = joints.find((j) => j.name === 'weapon');
  const autoGrip = !def.rig.grips && wj && wj.parent === 'chest' && 'handR' in index && 'upperArmR' in index &&
    Object.values(u.clips || {}).some((c) => c.baseWeaponPos || (c.keys || []).some((k) => k.weaponPos));
  if (autoGrip) { def.rig.grips = { handR: 0 }; def.autoGrip = true; warn(`${id}: no rig.grips; handR holds the weapon origin`); }
  for (const [name, c] of Object.entries(u.clips || {})) def.clips[name] = loadClip(def, name, c, err, warn);
  // `next` may carry a condition ("castQ_pull on a hero hit"): then the game plays it, not the animator.
  for (const c of Object.values(def.clips)) {
    if (!c.next) continue;
    const [first, ...rest] = String(c.next).split(' ');
    if (!def.clips[first]) err(`${id} ${c.name}: next clip ${first} missing`);
    if (rest.length) { c.nextIf = { clip: first, when: rest.join(' ') }; c.next = null; }
  }
  return def;
}

function loadClip(def, name, c, err, warn) {
  const J = def.jointCount, where = `${def.id} ${name}`;
  const L = +c.length;
  if (!(L > 0)) err(`${where}: bad length ${c.length}`);
  const base = new Float32Array(J * 3);
  for (const [jn, v] of Object.entries(c.base || {})) {
    const i = def.index[jn];
    if (i === undefined) { err(`${where}: base joint ${jn} not in rig`); continue; }
    base[i * 3] = v[0]; base[i * 3 + 1] = v[1]; base[i * 3 + 2] = v[2];
  }
  const baseRoot = new Float32Array(5);
  ROOT_FIELDS.forEach((f, i) => { if (c.baseRoot && c.baseRoot[f] != null) baseRoot[i] = c.baseRoot[f]; });
  const baseWeaponPos = c.baseWeaponPos ? Float32Array.from(c.baseWeaponPos) : null;
  const keys = [];
  let prev = -1;
  for (const k of c.keys || []) {
    if (!(k.t > prev || (prev < 0 && k.t === 0)) || k.t > L + 1e-9) err(`${where}: key time ${k.t} out of order`);
    prev = k.t;
    const ease = EASE[k.ease];
    if (ease === undefined) err(`${where} t${k.t}: unknown ease ${k.ease}`);
    const angles = Float32Array.from(base);
    for (const [jn, v] of Object.entries(k.pose || {})) {
      const i = def.index[jn];
      if (i === undefined) { err(`${where} t${k.t}: joint ${jn} not in rig`); continue; }
      if (!Array.isArray(v) || v.length !== 3 || v.some((a) => !Number.isFinite(a))) { err(`${where} t${k.t}: bad angles for ${jn}`); continue; }
      angles[i * 3] = v[0]; angles[i * 3 + 1] = v[1]; angles[i * 3 + 2] = v[2];
    }
    const root = Float32Array.from(baseRoot);
    for (const [f, v] of Object.entries(k.root || {})) {
      const i = ROOT_FIELDS.indexOf(f);
      if (i < 0) err(`${where} t${k.t}: unknown root field ${f}`); else root[i] = v;
    }
    const wp = k.weaponPos || null;
    let ik = k.ik || null;
    if (!ik && def.autoGrip && !/^death/.test(name)) ik = { handR: 'handR' };
    keys.push({
      t: k.t, ease: ease || 0, easePow: k.easePow || 2, angles, root,
      weaponPos: wp ? Float32Array.from(wp) : baseWeaponPos,
      ik, attach: k.attach || null,
      impact: typeof k.ref === 'string' && /impact/i.test(k.ref) && !/after|hold|recover/i.test(k.ref),
      ref: k.ref || '', frame: k.frame ?? null, plannedFrame: k.plannedFrame ?? k.grid ?? null,
    });
  }
  fillDips(def, c, keys, base, where, warn);
  if (!keys.length) err(`${where}: no keys`);
  else if (keys[0].t !== 0) err(`${where}: first key not at 0`);
  if (c.loop && keys.length) {
    const a = keys[0], b = keys[keys.length - 1];
    if (Math.abs(b.t - L) > 1e-6) err(`${where}: loop has no key at t = length`);
    for (let i = 0; i < a.angles.length; i++) if (Math.abs(a.angles[i] - b.angles[i]) > 1e-6) { err(`${where}: loop not closed`); break; }
  }
  const events = (c.events || []).map((e) => {
    if (!(e.t >= 0 && e.t <= L + 1e-9)) err(`${where}: event ${e.name} at ${e.t} outside clip`);
    // `data` as in units.json; heroes-1 puts extra fields (fx, amp, what, at) on the event itself.
    let data = e.data;
    if (data === undefined) {
      const rest = {};
      for (const [f, v] of Object.entries(e)) if (f !== 't' && f !== 'name' && f !== 'grid') rest[f] = v;
      data = Object.keys(rest).length ? rest : null;
    }
    return { t: e.t, name: e.name, data };
  }).sort((a, b) => a.t - b.t);
  for (const tag of ['hitAt', 'releaseAt']) {
    if (c[tag] == null) continue;
    const want = tag === 'hitAt' ? 'hit' : 'release';
    if (!events.some((e) => e.name === want && Math.abs(e.t - c[tag]) < 1e-6)) err(`${where}: ${tag} has no ${want} event`);
  }
  // explicit impact keys: at a hit or release time
  const hitTimes = [c.hitAt, c.releaseAt, ...(Array.isArray(c.hits) ? c.hits : [])].filter((x) => x != null);
  for (const e of events) if (e.name === 'hit' || e.name === 'release') hitTimes.push(e.t);
  for (const k of keys) if (hitTimes.some((h) => Math.abs(h - k.t) < 1e-4)) k.impact = true;
  const clip = { name, unit: def.id, length: L, loop: !!c.loop, keys, events, jointCount: J,
    impactTimes: [...new Set(hitTimes.map((h) => +(+h).toFixed(6)))].sort((a, b) => a - b) };
  for (const f of CLIP_FIELDS) if (c[f] !== undefined) clip[f] = c[f];
  clip.additive = !!c.additive;
  clip.death = /^death/.test(name); // death clips drop the weapon rules (no ground clamp, no auto grip)
  return clip;
}

// Fill a "dip" (see the header): per joint and axis, a run of keys that leaves the joint out, with no
// base, between listed keys that both sit 45 deg or more to the same side of rest.
function fillDips(def, c, keys, base, where, warn) {
  const n = keys.length, raw = c.keys || [];
  if (n < 3) return;
  const listed = (ki, jn) => !!(raw[ki] && raw[ki].pose && raw[ki].pose[jn]);
  for (const [jn, i] of Object.entries(def.index)) {
    if (c.base && c.base[jn]) continue;
    const on = keys.map((_, ki) => listed(ki, jn));
    if (!on.some(Boolean) || on.every(Boolean)) continue;
    for (let a = 0; a < n; a++) {
      if (!on[a]) continue;
      // next listed key after a (wrapping on loops: the last key repeats key 0)
      let b = a + 1;
      while (b < n && !on[b]) b++;
      if (b === a + 1) continue;
      if (b >= n) continue; // runs to the end of a one-shot: rest is meant
      let changed = false;
      for (let ax = 0; ax < 3; ax++) {
        const va = keys[a].angles[i * 3 + ax], vb = keys[b].angles[i * 3 + ax], r = base[i * 3 + ax];
        if (!((va - r >= 45 && vb - r >= 45) || (r - va >= 45 && r - vb >= 45))) continue;
        for (let m = a + 1; m < b; m++) {
          const u = (keys[m].t - keys[a].t) / (keys[b].t - keys[a].t);
          keys[m].angles[i * 3 + ax] = va + (vb - va) * u;
        }
        changed = true;
      }
      if (changed) warn(`${where}: ${jn} left out of keys ${keys[a + 1].t} to ${keys[b - 1].t} between ${keys[a].t} and ${keys[b].t}; filled (dip)`);
    }
  }
}

// Merge several loaded tables into one unit map (ids must be unique across files).
export function mergeTables(list) {
  const units = {}, errors = [], warnings = [];
  for (const t of list) {
    errors.push(...t.errors);
    warnings.push(...(t.warnings || []));
    for (const [id, u] of Object.entries(t.units)) {
      if (units[id]) errors.push(`unit ${id} defined twice`);
      units[id] = { ...u, set: t.set };
    }
  }
  return { units, errors, warnings };
}
