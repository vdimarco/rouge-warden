// game/gearrigs.js: lane ITEMS2. Rig definitions of the new items: what each effect looks like in the room and
// in the card demos, and each new item's own look on the floor. One bone each ('dot').
//   gearRigDefs()   -> { kind: rig }  for the kinds of gear.forEachDraw (pivot: see each)
//   pickupRigDefs() -> { itemId: rig } the floor look: the pod's steel cradle with the item's shape over it

const one = (shape, a, b, r0, layer, ramp, shade, flags, emissive) => ({ shape, bone: 'dot', a, b, r0, layer, ramp, shade, flags, emissive });
const rig = (id, parts) => ({ id, boneCount: 1, bones: [{ name: 'dot' }], parts });
/** A steel part and a glowing part, as capsules (a to b) or circles (b undefined). */
const steel = (a, b, r, layer, shade) => one(b ? 'CAPSULE' : 'CIRCLE', a, b, r, layer || 0, 'steel', shade === undefined ? 0 : shade, 50, 0);
const glow = (ramp, a, b, r, layer, shade, em) => one(b ? 'CAPSULE' : 'CIRCLE', a, b, r, layer === undefined ? 1 : layer, ramp, shade === undefined ? 1 : shade, 8, em === undefined ? 3 : em);

/** Points of a ring of radius r about (0, 0) as short capsules. */
function ring(ramp, r, n, th, em, gap) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + (gap === undefined ? 0.45 : gap)) / n) * Math.PI * 2;
    out.push(glow(ramp, [Math.cos(a) * r, Math.sin(a) * r], [Math.cos(b) * r, Math.sin(b) * r], th, 0, 1, em));
  }
  return out;
}

export function gearRigDefs() {
  return {
    // pivot = floor contact
    jaws_open: rig('jaws_open', [
      steel([-13, -1.5], [13, -1.5], 1.6),
      steel([-13, -2], [-12, -8], 1.2, 1, 1), steel([13, -2], [12, -8], 1.2, 1, 1),
      // a row of upright teeth on each half, and the lamp of the plate between them
      glow('pale', [-11, -3], [-10, -7], 0.8, 2, 3, 2), glow('pale', [-7, -3], [-6.5, -6], 0.8, 2, 3, 2), glow('pale', [-3.5, -3], [-3.5, -5], 0.7, 2, 3, 2),
      glow('pale', [11, -3], [10, -7], 0.8, 2, 3, 2), glow('pale', [7, -3], [6.5, -6], 0.8, 2, 3, 2), glow('pale', [3.5, -3], [3.5, -5], 0.7, 2, 3, 2),
      glow('flame', [-1.5, -3], [1.5, -3], 1.3, 3, 2, 5),
    ]),
    jaws_shut: rig('jaws_shut', [
      steel([-8, -1.5], [8, -1.5], 1.5),
      steel([-8, -2], [-7, -12], 1.4, 1, 1), steel([8, -2], [7, -12], 1.4, 1, 1),
      steel([-7, -12], [0, -9], 1.1, 1, 1), steel([7, -12], [0, -9], 1.1, 1, 1),
      glow('pale', [-4, -10], [-3, -6], 0.7, 2, 3, 2), glow('pale', [4, -10], [3, -6], 0.7, 2, 3, 2),
      glow('flame', [-5, -7], [5, -7], 0.8, 3, 2, 4),
    ]),
    // pivot = centre, spins
    well: rig('gravity_well', [
      steel([0, 0], undefined, 4.0, 1, -2),
      glow('neon_purple', [0, 0], undefined, 2.0, 2, 3, 6),
      glow('neon_purple', [-9, 0], [-5, -3], 1.1, 0), glow('neon_purple', [9, 0], [5, 3], 1.1, 0),
      glow('neon_purple', [0, -9], [3, -5], 1.1, 0), glow('neon_purple', [0, 9], [-3, 5], 1.1, 0),
    ]),
    // pivot = floor contact
    pylon: rig('siphon_pylon', [
      steel([-5, -1.5], [5, -1.5], 1.6), steel([0, -2], [0, -17], 1.4),
      steel([-4, -3], [0, -9], 0.9, 0, -1), steel([4, -3], [0, -9], 0.9, 0, -1),
      glow('neon_green', [0, -21], undefined, 4.0, 1, 0, 2), glow('neon_green', [0, -21], undefined, 2.2, 2, 2, 4),
      glow('danger_red', [-3, -14], [3, -14], 0.8, 2, 2, 3),
    ]),
    // pivot = the field's centre
    dome: rig('stasis_dome', [...ring('hud_blue', 88, 44, 1.0, 3, 0.6), ...ring('neon_cyan', 80, 16, 0.6, 3, 0.14), steel([0, 0], undefined, 2.6, 1, 1), glow('hud_blue', [0, 0], undefined, 1.4, 2, 3, 5)]),
    // pivot = the tethered enemy's centre
    node: rig('tether_node', [...ring('hud_blue', 8, 6, 0.9, 3), glow('pale', [0, 0], undefined, 1.4, 2, 3, 4)]),
    // +x = the way it flies
    hookhead: rig('hook_head', [
      steel([-5, 0], [1, 0], 1.6), steel([1, -4], [1, 4], 1.4, 1),
      steel([1, -4], [6, -4], 1.3, 1), steel([1, 4], [6, 4], 1.3, 1),
      glow('hud_blue', [6, -4], undefined, 1.5, 2, 3, 5), glow('danger_red', [6, 4], undefined, 1.5, 2, 3, 5),
    ]),
    blade: rig('orbit_blade', [
      glow('neon_magenta', [-5, 0], [5, 0], 1.1, 0, 0, 2), glow('neon_magenta', [0, -5], [0, 5], 1.1, 0, 0, 2),
      glow('pale', [0, 0], undefined, 1.6, 1, 3, 3),
    ]),
    // held in the hand: pivot = the hand, +x = along the weapon
    held_pike: rig('held_pike', [
      steel([-14, 0], [30, 0], 0.9, 0, 1), steel([-14, 0], [-10, 0], 1.7, 1),
      glow('neon_cyan', [30, 0], [40, 0], 1.7, 1, 1, 3), glow('pale', [36, 0], [44, 0], 0.8, 2, 3, 5),
      steel([27, -3], [30, 0], 0.8, 1), steel([27, 3], [30, 0], 0.8, 1),
    ]),
    held_maul: rig('held_maul', [
      steel([-4, 0], [17, 0], 1.2, 0, 1),
      steel([19, -5], [19, 5], 4.4, 1),
      glow('flame', [22.5, -5], [22.5, 5], 1.3, 2, 2, 4),
    ]),
    held_fang: rig('held_fang', [steel([-2, 0], [3, 0], 1.1), glow('neon_magenta', [3, 0], [12, -2], 1.0, 1, 1, 3), glow('pale', [8, -1], [13, -3], 0.6, 2, 3, 4)]),
    held_whip: rig('held_whip', [steel([-3, 0], [5, 0], 1.5), glow('neon_green', [5, 0], [9, 3], 0.9, 1, 1, 3), glow('neon_green', [9, 3], [7, 7], 0.8, 1, 1, 3)]),
    // pivot = the shield's centre, faces +x
    shield_mirror: rig('shield_mirror', [
      glow('neon_cyan', [1, -11], [3, -5], 1.6, 0, 1, 3), glow('neon_cyan', [3, -5], [3, 6], 1.9, 0, 1, 3), glow('neon_cyan', [3, 6], [1, 11], 1.6, 0, 1, 3),
      glow('pale', [4, -7], [4, 1], 0.7, 2, 3, 5), steel([-1, -4], [-1, 4], 1.2, 1),
    ]),
    shield_ram: rig('shield_ram', [
      steel([2, -13], [2, 13], 3.2, 0, 0), steel([4, -13], [4, 13], 1.0, 1, 2),
      glow('flame', [5, -9], [5, -6], 1.2, 2, 2, 3), glow('flame', [5, -1], [5, 2], 1.2, 2, 2, 3), glow('flame', [5, 7], [5, 10], 1.2, 2, 2, 3),
      steel([0, -13], [6, -15], 1.2, 1, 1), steel([0, 13], [6, 15], 1.2, 1, 1),
    ]),
  };
}

/** The pod's cradle (as main.js podRigDef) under an item's own shape, which floats between 7 and 24 px up. */
function pickup(id, parts) {
  return rig('pick_' + id, [
    steel([-7, -1.5], [7, -1.5], 1.6), steel([-7, -1.5], [-5, -5], 1.0, 0, -1), steel([7, -1.5], [5, -5], 1.0, 0, -1),
    ...parts,
  ]);
}

export function pickupRigDefs() {
  return {
    longshore_pike: pickup('longshore_pike', [steel([-7, -7], [6, -20], 0.9, 1, 1), glow('neon_cyan', [6, -20], [10, -24], 1.8, 2, 2, 4), steel([2, -20], [6, -20], 0.8, 2), steel([6, -16], [6, -20], 0.8, 2)]),
    piledriver: pickup('piledriver', [steel([-5, -7], [3, -17], 1.4, 1, 1), steel([0, -22], [9, -15], 4.0, 2), glow('flame', [8, -21], [11, -19], 1.4, 3, 2, 4)]),
    twin_fangs: pickup('twin_fangs', [steel([-5, -8], [-3, -12], 1.3, 1), glow('neon_magenta', [-3, -12], [4, -23], 1.2, 2, 1, 3), steel([5, -8], [3, -12], 1.3, 1), glow('neon_magenta', [3, -12], [-4, -23], 1.2, 2, 1, 3)]),
    cable_whip: pickup('cable_whip', [...ring('neon_green', 7, 7, 1.0, 3, 0.8).map((p) => Object.assign(p, { a: [p.a[0], p.a[1] - 15], b: [p.b[0], p.b[1] - 15], layer: 1 })), glow('neon_green', [6, -15], [10, -23], 0.9, 2, 2, 4), steel([-7, -15], [-3, -15], 1.7, 2)]),
    mirror_guard: pickup('mirror_guard', [glow('neon_cyan', [0, -22], [0, -10], 5.0, 1, 0, 2), glow('neon_cyan', [0, -20], [0, -12], 3.0, 2, 2, 3), glow('pale', [-2, -20], [1, -17], 0.8, 3, 3, 5)]),
    ram_bulwark: pickup('ram_bulwark', [steel([-3, -22], [-3, -10], 3.2, 1), steel([3, -22], [3, -10], 3.2, 1), glow('flame', [-5, -18], [5, -18], 1.0, 2, 2, 3), glow('flame', [-5, -13], [5, -13], 1.0, 2, 2, 3)]),
    mag_hook: pickup('mag_hook', [steel([-5, -21], [-5, -13], 1.8, 1), steel([5, -21], [5, -13], 1.8, 1), steel([-5, -13], [0, -9], 1.8, 1), steel([5, -13], [0, -9], 1.8, 1), glow('hud_blue', [-5, -23], undefined, 2.0, 2, 3, 5), glow('danger_red', [5, -23], undefined, 2.0, 2, 3, 5)]),
    jaw_trap: pickup('jaw_trap', [steel([-8, -9], [8, -9], 1.4, 1), steel([-8, -10], [-8, -19], 1.3, 1), steel([8, -10], [8, -19], 1.3, 1), glow('pale', [-7, -17], [-3, -13], 0.9, 2, 3, 2), glow('pale', [7, -17], [3, -13], 0.9, 2, 3, 2), glow('flame', [0, -12], undefined, 2.0, 2, 2, 5)]),
    gravity_well: pickup('gravity_well', [steel([0, -16], undefined, 4.5, 1, -2), glow('neon_purple', [0, -16], undefined, 2.2, 2, 3, 6), ...ring('neon_purple', 9, 5, 0.9, 3).map((p) => Object.assign(p, { a: [p.a[0], p.a[1] - 16], b: [p.b[0], p.b[1] - 16] }))]),
    holo_decoy: pickup('holo_decoy', [glow('neon_cyan', [0, -23], undefined, 2.8, 1, 2, 3), glow('neon_cyan', [0, -19], [0, -13], 2.0, 1, 1, 2), glow('neon_cyan', [0, -13], [-4, -8], 1.0, 1, 1, 2), glow('neon_cyan', [0, -13], [4, -8], 1.0, 1, 1, 2), glow('pale', [-7, -17], [7, -17], 0.5, 2, 3, 4)]),
    orbit_blades: pickup('orbit_blades', [steel([0, -16], undefined, 2.2, 1, 1), ...[[0, -24], [7, -12], [-7, -12]].flatMap(([x, y]) => [glow('neon_magenta', [x - 3, y], [x + 3, y], 0.9, 2, 1, 3), glow('neon_magenta', [x, y - 3], [x, y + 3], 0.9, 2, 1, 3)])]),
    shock_tether: pickup('shock_tether', [steel([-7, -11], undefined, 3.0, 1), steel([7, -20], undefined, 3.0, 1), glow('hud_blue', [-5, -13], [-1, -18], 0.9, 2, 2, 4), glow('hud_blue', [-1, -18], [1, -13], 0.9, 2, 2, 4), glow('hud_blue', [1, -13], [5, -18], 0.9, 2, 2, 4)]),
    stasis_field: pickup('stasis_field', [...ring('hud_blue', 9, 10, 0.9, 3, 0.6).map((p) => Object.assign(p, { a: [p.a[0], p.a[1] - 16], b: [p.b[0], p.b[1] - 16] })), glow('pale', [0, -16], [0, -21], 0.8, 2, 3, 4), glow('pale', [0, -16], [4, -16], 0.8, 2, 3, 4)]),
    siphon_pylon: pickup('siphon_pylon', [steel([0, -7], [0, -16], 1.3, 1), glow('neon_green', [0, -20], undefined, 4.2, 2, 0, 3), glow('danger_red', [-1.6, -20], [1.6, -20], 1.0, 3, 2, 4), glow('danger_red', [0, -21.6], [0, -18.4], 1.0, 3, 2, 4)]),
  };
}
