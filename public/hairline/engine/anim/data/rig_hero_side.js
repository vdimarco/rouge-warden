// Rig data hero_side (hairline.rig/1). Clips are in clips_hero.js.
// Built from refs/locked/hero_sheet.jpg (left figure) at the audit A2 size: 20 px wide, 34 px tall.
// Head 20 x 13, torso 14 x 10, legs 6, antenna 5 (the sheet has a taller antenna and a flatter head
// than the A2 targets; both are inside the 1 px tolerance). Feet centre is the origin. x forward, y up.
// Round 5 (critic review of round 4, hero items 1 to 5):
//   visor   a cyan panel 11 x 7 in a 1 px dark bezel, with a lighter core bar 7 x 2;
//   tip     an amber-white 2 x 2 tip that glows (the view lets its halo show on the wall round it);
//   legs    cream, with a 1 px brown sole;
//   shade   the far arm and the far leg are the mid cream one light step down, not the grey tone. The grey
//           tone is only a 1 px band under the head and under the torso. The deepest ramp step is brown;
//   arm     a light sleeve (the torso side is the mid tone), a 2 px brown cuff, a mid hand with a 2 x 2 gripper notch;
//   line    the outline is the slot LINE, not OUT. OUT stays for the bezel and the slots.
// Round 6: LINE is #6e5f52, a shared colour (see PALETTE).
import { HERO_PALETTE, T_L, T_M, T_D, T_PIPE, O_D, piece, detail, rbox, CORE_GLOW } from './_hero_common.js';

// Two slots of this rig only. LINE is the outline. BROWN is the trim (soles, cuffs, torso base) and the deepest
// shade step of the shell. The hero sheet has a dark brown line and warm brown shade, but the shared palette
// has no brown, and this rig is also drawn in other palettes (the descent draws it in a B2 frame).
// Round 6: LINE is the darkest tone of the cream ramp, #6e5f52 (critic, hero item 2). It is a shared colour, so
// every biome palette has it, and no view swaps it. (Round 5 drew the line in the B1 brown #3a1d10 in the side
// view only; that brown is in no other palette.) BROWN holds the same shared colour; views/side.js draws the
// trim in the B1 brown #6b3216 (heroRamps there), because the side room is always B1.
const PALETTE = Object.freeze({ ...HERO_PALETTE, LINE: '#6e5f52', BROWN: '#6e5f52', VISOR_D: '#3fe0ff' });
// Lit ramps of the shell with a brown deepest step (the sheet's shadows are warm brown).
const W_L = ['SHELL_M', 'SHELL_L', 'SHELL_L', 'SHELL_L'];
const W_M = ['BROWN', 'SHELL_M', 'SHELL_M', 'SHELL_M', 'SHELL_L'];
// The legs stay cream in any light: they are low, where the lamps reach least.
const W_LEG = ['SHELL_M', 'SHELL_M', 'SHELL_M', 'SHELL_L'];
const W_LEG_FAR = ['SHELL_M', 'SHELL_M', 'SHELL_M', 'SHELL_M'];
const T_BROWN = ['BROWN', 'BROWN', 'BROWN', 'BROWN'];
void T_L; void T_M;
// An outlined piece with the brown line. `shift` moves the piece down the ramp (the far limbs are in shade).
const pc = (id, bone, prim, at, z, ramp, extra, shift) => {
  const p = piece(id, bone, prim, at, z, ramp, extra);
  p.outline = 'LINE';
  if (shift) p.mat = { ramp, shift };
  return p;
};

// Glow of the side rig. The visor panel is large, so its halo must stay small: a strong halo covered the
// bezel. The tip is the hero's beacon (audit A3): it glows enough for a halo ring on the wall round it.
const VISOR_GLOW = { slot: 'VISOR', k: 0.3, light: { color: 'VISOR', radius: 16, k: 0.45, shadow: false } };
const TIP_GLOW = { slot: 'ANT', k: 0.5, light: { color: 'ANT', radius: 12, k: 0.6, shadow: false } };
const HALO_GLOW = { slot: 'ANT', k: 0.4 };

const leg = (side, x) => [
  { id: 'thigh' + side, parent: 'hip', pos: [x, 0], len: 3, dir: [0, -1], lim: [-50, 50], ik: 'two-bone', bend: 1 },
  { id: 'shin' + side, parent: 'thigh' + side, pos: [0, -3], len: 3, dir: [0, -1], lim: [-80, 0] },
  { id: 'foot' + side, parent: 'shin' + side, pos: [0, -3], len: 3, dir: [1, 0], lim: [-35, 35] },
];
const arm = (side, x, extra) => [
  { id: 'upperArm' + side, parent: 'torso', pos: [x, 9], len: 4, dir: [0, -1], lim: [-170, 170] },
  { id: 'foreArm' + side, parent: 'upperArm' + side, pos: [0, -4], len: 4, dir: [0, -1], lim: [0, 140], ...(extra || {}) },
];

// Thigh, shin and sole of one leg share a z and a join tag, so they read as one block.
// Each leg is 5 px wide. The legs stand 3 px apart, so the gap shows the floor line between them.
// Cream legs with a 1 px brown sole (hero_sheet.jpg).
const legParts = (side, z, tone) => [
  pc('thigh' + side, 'thigh' + side, rbox(5, 4, 1), [0, -1.5], z, tone, { join: 'leg' + side }),
  pc('shin' + side, 'shin' + side, rbox(5, 3, 0), [0, -1.5], z, tone, { join: 'leg' + side }),
  pc('sole' + side, 'foot' + side, rbox(5, 1, 0), [0, 0.5], z, T_BROWN, { join: 'leg' + side }),
];
// Arm: sleeve, forearm and hand share a z. A brown cuff band 2 px high lies over the wrist, and a dark notch
// 2 x 2 splits the hand into the two fingers of the gripper. Three bands (sleeve, cuff, hand), not five.
// The arm has its own outline. Where the arm lies over the torso that line is the 1 px gap between them.
// A band that reaches the edge of the silhouette is a piece with the z and the join tag of its parent, not a
// detail. The outline pass draws a line only next to a pixel with the outline mask, so a detail on the edge
// made a hole in the outline. Equal z: the later record wins, so a band comes after its parent in the list.
const armParts = (name, side, z, tone, shift) => [
  pc('arm' + name, 'upperArm' + side, rbox(4, 5, 1), [0, -2], z, tone, { join: 'arm' + name }, shift),
  pc('fore' + name, 'foreArm' + side, rbox(4, 5, 0), [0, -2], z, tone, { join: 'arm' + name }, shift),
  pc('hand' + name, 'foreArm' + side, rbox(4, 3, 1), [0, -4.5], z, W_M, { join: 'arm' + name }, shift),
  pc('cuff' + name, 'foreArm' + side, rbox(4, 2, 0), [0, -2], z, T_BROWN, { join: 'arm' + name }),
  detail('grip' + name, 'foreArm' + side, rbox(2, 2, 0), [0, -5], z + 2, ['OUT']),
];

export default {
  schema: 'hairline.rig/1',
  id: 'hero_side',
  view: 'side',
  axes: 'x forward, y up, origin at feet centre',
  size: [20, 34],
  palette: PALETTE,
  params: [
    { id: 'armed', def: 0, min: 0, max: 1 },
    { id: 'squashX', def: 1, min: 0.6, max: 1.4 },
    { id: 'squashY', def: 1, min: 0.6, max: 1.4 },
  ],
  bones: [
    { id: 'root', parent: null, pos: [0, 0], len: 0 },
    { id: 'hip', parent: 'root', pos: [0, 6], len: 0 },
    { id: 'torso', parent: 'hip', pos: [0, 0], len: 10, dir: [0, 1], lim: [-12, 12] },
    { id: 'head', parent: 'torso', pos: [0, 10], len: 13, dir: [0, 1], lim: [-15, 15] },
    { id: 'antenna', parent: 'head', pos: [-2, 13], len: 5, dir: [0, 1], lim: [-40, 40] },
    ...leg('Near', -4.5), ...leg('Far', 3.5),
    ...arm('L', -7), ...arm('R', 5, { mount: 'weaponMount' }),
  ],
  parts: [
    // Far side first. The far arm hangs behind the torso at rest (it was 1 px in front of it, which made the
    // front line of the torso 2 px thick) and swings out in a run. Mid cream, one light step down.
    ...armParts('Far', 'R', 1, W_M, -1),
    ...legParts('Far', 6, W_LEG_FAR),
    ...legParts('Near', 8, W_LEG),
    // Torso: a box in three tones. The side face is the mid tone. The front face (the front 5 px) is the
    // light tone and carries the chest slot. A dark line lies under the head and a dark row at the base.
    pc('torso', 'torso', rbox(14, 10, 2), [0, 5], 20, W_M, { join: 'torso' }),
    pc('torsoFront', 'torso', rbox(5, 7, 0), [4.5, 5.5], 20, W_L, { join: 'torso' }),
    pc('torsoBase', 'torso', rbox(12, 1, 0), [0, 0.5], 20, T_BROWN, { join: 'torso' }),
    detail('torsoNeck', 'torso', rbox(12, 1, 0), [0, 9.5], 22, O_D),
    detail('slot', 'torso', rbox(4, 1, 0), [4, 6.5], 24, ['OUT']),
    // Head: the big box in three tones. Light top (3 rows), mid face, dark bottom row.
    // Ear slot at the back. The visor: a dark bezel 13 x 9, a cyan panel 11 x 7 with a darker bottom row,
    // and a lighter core bar 7 x 2. 1 px of shell shows in front of the bezel and 2 px over and under it.
    pc('head', 'head', rbox(20, 13, 3), [0, 6.5], 30, W_M, { join: 'head' }),
    pc('headLight', 'head', rbox(18, 3, 2), [0, 11.5], 30, W_L, { join: 'head' }),
    pc('headBase', 'head', rbox(16, 1, 0), [0, 0.5], 30, T_D, { join: 'head' }),
    detail('ear', 'head', rbox(2, 3, 0), [-7, 6.5], 33, ['OUT']),
    detail('bezel', 'head', rbox(13, 9, 1), [2.5, 6.5], 34, ['OUT']),
    detail('visor', 'head', rbox(11, 7, 0), [2.5, 6.5], 35, ['VISOR'], { emissive: VISOR_GLOW }),
    detail('visorLow', 'head', rbox(11, 1, 0), [2.5, 3.5], 36, ['VISOR_D']),
    detail('visorCore', 'head', rbox(7, 2, 0), [2.5, 7], 37, ['VISOR_C'], { emissive: CORE_GLOW }),
    // Antenna, as on the sheet: a dark collar, a copper pipe 2 px thick that rises 3 px and bends 90 degrees
    // to the front. The tip is the lead's choice (audit A3): an amber-white core 2 x 2 with a 1 px amber halo
    // round it, drawn as pixels (a plus 4 x 4 without its corners). The halo has no outline: it is light.
    pc('collar', 'antenna', rbox(4, 1, 0), [0, 0.5], 40, T_D, { join: 'antenna' }),
    pc('antenna', 'antenna', rbox(2, 3, 0), [0, 2.5], 40, T_PIPE, { join: 'antenna' }),
    pc('antennaArm', 'antenna', rbox(4, 2, 0), [2, 3], 40, T_PIPE, { join: 'antenna' }),
    detail('tipHaloH', 'antenna', rbox(4, 2, 0), [5, 3], 41, ['ANT'], { emissive: HALO_GLOW }),
    detail('tipHaloV', 'antenna', rbox(2, 4, 0), [5, 3], 42, ['ANT'], { emissive: HALO_GLOW }),
    detail('tip', 'antenna', rbox(2, 2, 0), [5, 3], 43, ['ANT_C'], { emissive: TIP_GLOW }),
    // Near arm in front: the light tone, so it stands off the mid tone of the torso side.
    ...armParts('Near', 'L', 50, W_L, 0),
  ],
  chains: [
    // The antenna is a stiff pipe. It leans back with speed and wobbles when the speed changes.
    { id: 'antennaLag', kind: 'spring', root: 'antenna', n: 1, stick: 0, k: 260, zeta: 0.5, drive: 'vel', gain: 0.1, range: 16 },
    { id: 'headLag', kind: 'spring', root: 'head', n: 1, stick: 0, k: 200, zeta: 0.6 },
  ],
  boxes: {
    hurt: [
      { id: 'stand', shape: 'rect', bone: 'root', at: [0, 14], size: [14, 28], state: 'always' },
      { id: 'low', shape: 'rect', bone: 'root', at: [0, 7], size: [14, 14], state: 'roll' },
    ],
    hit: [],
  },
  clips: [],
  biomes: [],
  role: 'hero',
  outlinePrepend: true,
};
