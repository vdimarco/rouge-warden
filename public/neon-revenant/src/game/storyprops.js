// game/storyprops.js: the story's objects in the world, as one-bone rigs for the rig drawer. Lane STORY.
// Each def's pivot is its floor contact (feet), +x to the right, y down; the funnel's pivot is its top.
// Lit parts use flags 50 (shadow, outline, rim); glowing parts 24 with an emissive strength.

const LIT = 50, GLOW = 24;
function rigOf(id, parts) { return { id, boneCount: 1, bones: [{ name: 'dot' }], parts }; }
function P(shape, a, b, r0, layer, ramp, shade, flags, emissive, extra) {
  const p = { shape, bone: 'dot', a, layer, ramp, shade, flags: flags === undefined ? LIT : flags };
  if (b) p.b = b;
  if (r0 !== undefined && r0 !== null) p.r0 = r0;
  if (extra !== undefined) p.extra = extra;
  if (shape === 'BOX') p.bevel = 0;
  if (emissive) p.emissive = emissive;
  return p;
}

/** Nona's catch-net under the main chute: two posts and a sagging rope mesh. `sag` 0 at rest, 1 just caught. */
export function netRigDef(sag) {
  const d = sag ? 3 : 0, parts = [
    P('RBOX', [-18, -9], [1.3, 9], 0.4, 0, 'hazard', -1),
    P('RBOX', [18, -9], [1.3, 9], 0.4, 0, 'hazard', -1),
    P('BOX', [-18, -12], [1.4, 0.8], null, 1, 'cable', -2),
    P('BOX', [18, -12], [1.4, 0.8], null, 1, 'cable', -2),
    P('CIRCLE', [-18, -18.5], null, 1.7, 1, 'steel', 1),
    P('CIRCLE', [18, -18.5], null, 1.7, 1, 'steel', 1),
  ];
  // the rim rope and the mesh: a shallow V of rope segments with cross strands
  const pts = [[-17, -17], [-11, -11 + d * 0.5], [-4, -8 + d], [4, -8 + d], [11, -11 + d * 0.5], [17, -17]];
  for (let i = 0; i < pts.length - 1; i++) parts.push(P('CAPSULE', pts[i], pts[i + 1], 0.6, 2, 'bone', 1));
  for (let i = 1; i < pts.length - 1; i++) parts.push(P('CAPSULE', [pts[i][0], pts[i][1]], [pts[i][0] * 0.7, -2], 0.4, 1, 'bone', 0));
  parts.push(P('CAPSULE', [-13, -9 + d], [13, -9 + d], 0.4, 1, 'bone', 0));
  parts.push(P('CAPSULE', [-9, -4 + d * 0.5], [9, -4 + d * 0.5], 0.4, 1, 'bone', -1));
  parts.push(P('BOX', [0, -1], [15, 1], null, 0, 'cable', -3));                 // its shadow and anchor plate
  return rigOf(sag ? 'story_net_sag' : 'story_net', parts);
}

/** The chute's mouth in the ceiling: a rusty funnel, dark inside, a drip of light at the lip. Pivot = top. */
export function funnelRigDef() {
  return rigOf('story_funnel', [
    P('TRAPEZOID', [0, 0], [0, 12], 5, 0, 'rust', -1, LIT, 0, undefined),
    P('TRAPEZOID', [0, 1], [0, 11], 3.4, 1, 'cable', -3, LIT, 0, undefined),
    P('BOX', [0, 12], [8, 0.8], null, 2, 'steel', 0),
    P('CIRCLE', [-6, 6], null, 0.7, 2, 'steel', 1),
    P('CIRCLE', [6, 6], null, 0.7, 2, 'steel', 1),
  ].map((p) => (p.shape === 'TRAPEZOID' ? { ...p, r1: p.r0 + 3.5 } : p)));
}

/** A memory ember: a small orange spark (the player's colour) with a hot core. Pivot = its centre. */
export function emberRigDef() {
  return rigOf('story_ember', [
    P('CIRCLE', [0, 0], null, 2.6, 0, 'flame', 1, GLOW, 3),
    P('CIRCLE', [0, -0.5], null, 1.3, 1, 'pale', 3, GLOW, 6),
  ]);
}

/** The D-night high-water line: a pale painted stripe 3.1 m up (about 52 px) and a big D. */
export function waterlineRigDef() {
  const parts = [P('BOX', [0, -52], [36, 0.4], null, 0, 'pale', 0)];
  for (let x = -33; x <= 33; x += 7) { const l = 2 + ((x * 7) & 3); parts.push(P('BOX', [x + ((x * 3) & 1), -51.6 + l / 2], [0.25, l / 2], null, 0, 'pale', -2)); }   // paint runs
  // a tall D beside a small notch, both in the same paint
  parts.push(P('CAPSULE', [-26, -63], [-26, -55], 0.6, 1, 'pale', 0));
  parts.push(P('ARC', [-26, -59], [1, 0], 4, 1, 'pale', 0, LIT, 0, 1.5708));
  parts[parts.length - 1].r1 = 0.6;
  parts.push(P('CAPSULE', [-19, -55.5], [-17, -53], 0.4, 1, 'pale', -1));
  parts.push(P('CAPSULE', [-17, -53], [-15, -55.5], 0.4, 1, 'pale', -1));
  return rigOf('story_waterline', parts);
}

/** Eleven harness clips locked on a stretch of railing (Scaffold Row, the strike). */
export function clipsRigDef() {
  const parts = [
    P('CAPSULE', [-34, -16], [34, -16], 0.9, 0, 'steel', -1),
    P('RBOX', [-34, -8], [0.9, 8], 0.3, 0, 'steel', -2),
    P('RBOX', [34, -8], [0.9, 8], 0.3, 0, 'steel', -2),
    P('RBOX', [0, -8], [0.9, 8], 0.3, 0, 'steel', -2),
  ];
  for (let i = 0; i < 11; i++) {
    const x = -30 + i * 6 + (i % 3) * 0.6, drop = 3 + (i * 7) % 4;
    parts.push(P('CAPSULE', [x, -16], [x + 0.4, -16 + drop], 0.35, 1, 'hazard', -1));       // a strap end
    parts.push(P('ARC', [x + 0.4, -15.4 + drop], [0, 1], 1.2, 2, 'steel', 1, LIT, 0, 2.6));  // the carabiner
    parts[parts.length - 1].r1 = 0.35;
  }
  return rigOf('story_clips', parts);
}

/** A Keeping booth: a phone box with a cyan screen and a 5 BITS/MIN plate (Neon Bazaar). */
export function boothRigDef(ringing) {
  return rigOf(ringing ? 'story_booth_ring' : 'story_booth', [
    P('RBOX', [0, -18], [8, 18], 1.2, 0, 'steel', -2),
    P('RBOX', [0, -36.5], [8.8, 1.4], 0.5, 1, 'steel', 0),
    P('RBOX', [0, -18], [6.2, 14], 0.6, 1, 'glass', -2),
    P('RBOX', [-1, -22], [3.2, 2.6], 0.4, 2, 'neon_cyan', ringing ? 3 : 1, GLOW, ringing ? 6 : 3),   // the screen
    P('RBOX', [3.6, -16.5], [1, 2.6], 0.4, 2, 'cable', -1),                                          // handset
    P('BOX', [0, -34], [5, 0.9], null, 2, 'hazard', 0),                                               // the price plate
    P('BOX', [0, -1], [8.5, 1], null, 2, 'cable', -2),
  ]);
}

/** A shelf of lunch tins, a name on each lid (Foundry Deck). */
export function tinsRigDef() {
  const parts = [
    P('BOX', [0, -12], [26, 0.8], null, 0, 'steel', -1),
    P('BOX', [0, -1], [26, 0.8], null, 0, 'steel', -1),
    P('BOX', [-25, -12], [0.8, 12], null, 0, 'steel', -2),
    P('BOX', [25, -12], [0.8, 12], null, 0, 'steel', -2),
    P('BOX', [0, -23], [26, 0.8], null, 0, 'steel', -1),
  ];
  const ramps = ['hazard', 'rust', 'steel', 'fatigues_green', 'concrete'];
  for (let row = 0; row < 2; row++) for (let i = 0; i < 8; i++) {
    const x = -22 + i * 6.2, y = row ? -4.5 : -15.5, r = ramps[(i * 3 + row * 2) % ramps.length];
    parts.push(P('RBOX', [x, y], [2.4, 2.6], 0.6, 1, r, (i + row) % 2 ? 0 : -1));
    parts.push(P('BOX', [x, y - 2.4], [2.2, 0.35], null, 2, 'pale', -1));                   // the name tape on the lid
  }
  return rigOf('story_tins', parts);
}
