// Clips for the four enemies and the boss. Telegraph clips ('windup', 'telegraph', 'rings_windup')
// run 18 to 36 ticks (9 to 18 frames at 30 fps) and key a flash param, as the spec asks.
// Frame counts read as 30 fps animation frames; 1 frame = 2 sim ticks.

const loop = (frames, keys) => [...keys, { ...keys[0], f: frames }];
const K = (f, b, p, e, ik) => ({ f, ...(b ? { b } : {}), ...(p ? { p } : {}), ...(e ? { e } : {}), ...(ik ? { ik } : {}) });

// E1 Killer Particle (19 px; the three view entries share these clips).
export const KILLER_PARTICLE_CLIPS = [
  { id: 'drift', frames: 8, fps: 12, loop: true, keys: loop(8, [
    K(0, { body: [0, 0], glintA: 0, glintB: 0 }, { flare: 0, squash: 1 }),
    K(4, { body: [0, 1], glintA: 180, glintB: -180 }, { squash: 1.05 }, 'io'),
  ]) },
  // Spikes flare for 24 ticks (12 frames at 30 fps), then the dash.
  { id: 'windup', frames: 12, fps: 30, loop: false, keys: [
    K(0, { body: [0, 0], glintA: 0, glintB: 0 }, { flare: 0, squash: 1 }),
    K(3, { body: [-0.5, 0], glintA: 90, glintB: -90 }, { flare: 0.4, squash: 0.92 }, 'out'),
    K(6, { body: [0.5, 0], glintA: 200, glintB: -200 }, { flare: 0.75, squash: 0.85 }),
    K(9, { body: [-0.5, 0], glintA: 300, glintB: -300 }, { flare: 1, squash: 0.8 }),
    K(12, { body: [-1, 0], glintA: 360, glintB: -360 }, { flare: 1, squash: 0.78 }, 'in'),
  ] },
  { id: 'charge', frames: 6, fps: 30, loop: true, keys: loop(6, [
    K(0, { body: [0, 0], glintA: 0, glintB: 0 }, { flare: 1, squash: 1.2 }),
    K(3, { body: [0, 0], glintA: 180, glintB: -180 }, { flare: 1, squash: 1.25 }),
  ]) },
  { id: 'stick', frames: 4, fps: 12, loop: true, keys: loop(4, [
    K(0, { body: [0, 0], glintA: 0, glintB: 0 }, { flare: 0, squash: 0.9 }),
    K(2, { body: [0, 0], glintA: 0, glintB: 0 }, { squash: 1 }, 'io'),
  ]) },
  { id: 'hurt', frames: 4, fps: 30, loop: false, keys: [
    K(0, { body: [0, 0] }, { flare: 0, squash: 1 }),
    K(1, { body: [-1.5, 0] }, { squash: 0.8 }, 'out'),
    K(4, { body: [0, 0] }, { squash: 1 }, 'io'),
  ] },
  { id: 'die', frames: 10, fps: 30, loop: false, keys: [
    K(0, { body: [0, 0] }, { flare: 0, squash: 1 }),
    K(4, { body: [0, 0] }, { flare: 1, squash: 1.3 }, 'out'),
    K(10, { body: [0, -2] }, { flare: 1, squash: 0.7 }, 'in'),
  ] },
];

// E2 Via Void (round 6: 4 tendrils in two pieces each; the clips sway them, the flange does not turn).
// The idle clip does not key `grow`: views/actors.js sets it from the game's `size`, so the hole grows as the void does.
// sway(v, w): the lower pieces lean by v (alternating), the upper pieces bend on by w.
const sway = (v, w = v) => ({ tl0: v, tl1: -v, tl2: v, tl3: -v, tu0: w, tu1: -w, tu2: w, tu3: -w });
export const VIA_VOID_CLIPS = [
  { id: 'idle_grow', frames: 24, fps: 12, loop: true, keys: loop(24, [
    K(0, { ring: [0, 0], ...sway(-10, -14) }, { open: 0 }),
    K(6, { ...sway(0, 12) }, null, 'io'),
    K(12, { ...sway(10, 14) }, null, 'io'),
    K(18, { ...sway(0, -12) }, null, 'io'),
  ]) },
  // Telegraph: 30 ticks. The tendrils stand up stiff and spread, the hole opens to full size and the hot rim blinks on.
  { id: 'windup', frames: 15, fps: 30, loop: false, keys: [
    K(0, { ring: [0, 0], ...sway(0, 0) }, { grow: 0.45, open: 0 }),
    K(4, { ring: [0, -1], ...sway(-24, -30) }, { grow: 0.8, open: 1 }, 'out'),
    K(7, { ring: [0, 0], ...sway(-10, 20) }, { grow: 0.9, open: 0.2 }),
    K(10, { ring: [0, -1], ...sway(-28, -36) }, { grow: 1, open: 1 }),
    K(15, { ring: [0, 0], ...sway(-34, -44) }, { grow: 1, open: 1 }, 'in'),
  ] },
  { id: 'open_pit', frames: 12, fps: 30, loop: false, keys: [
    K(0, { ring: [0, 0], ...sway(-34, -44) }, { grow: 1, open: 1 }),
    K(12, { ring: [0, 0], ...sway(-12, 10) }, { grow: 1, open: 1 }, 'out'),
  ] },
  { id: 'spit', frames: 8, fps: 30, loop: false, events: [{ f: 3, e: 'spawn_beads' }], keys: [
    K(0, { ring: [0, 0], ...sway(-12, 10) }, { grow: 1, open: 1 }),
    K(3, { ring: [0, 1], ...sway(16, 20) }, { grow: 0.9, open: 1 }, 'out'),
    K(8, { ring: [0, 0], ...sway(0, 0) }, { grow: 1, open: 1 }, 'io'),
  ] },
  { id: 'retract', frames: 10, fps: 30, loop: false, keys: [
    K(0, { ring: [0, 0], ...sway(0, 0) }, { grow: 1, open: 1 }),
    K(10, { ring: [0, 0], ...sway(-10, -14) }, { grow: 0.35, open: 0 }, 'io'),
  ] },
  { id: 'hurt', frames: 4, fps: 30, loop: false, keys: [
    K(0, { ring: [0, 0], ...sway(0, 0) }, null),
    K(1, { ring: [0, -1], ...sway(30, 40) }, null, 'out'),
    K(4, { ring: [0, 0], ...sway(0, 0) }, null, 'io'),
  ] },
  { id: 'die', frames: 12, fps: 30, loop: false, keys: [
    K(0, { ring: [0, 0], ...sway(0, 0) }, { grow: 0.5, open: 0 }),
    K(12, { ring: [0, -2], ...sway(40, 50) }, { grow: 0.35, open: 1 }, 'out'),
  ] },
];

// E3 Single-Event Upset (26 px; both entries share these clips). `strike` above 0.5 shows the white outer ring.
const rays = (v) => ({ ray0: v, ray1: -v, ray2: v, ray3: -v, ray4: v, ray5: -v, ray6: v, ray7: -v });
export const SEU_STRIKE_CLIPS = [
  { id: 'spin', frames: 8, fps: 12, loop: true, keys: loop(8, [
    K(0, { ring: 0, ...rays(0) }, { strike: 0 }),
    K(4, { ring: 180, ...rays(3) }, null, 'lin'),
  ]) },
  // Telegraph: 36 ticks (18 frames at 30 fps). The rays grow and flash.
  { id: 'telegraph', frames: 18, fps: 30, loop: false, keys: [
    K(0, { ring: 0, ...rays(0) }, { strike: 0 }),
    K(5, { ring: 100, ...rays(6) }, { strike: 0.7 }, 'out'),
    K(8, { ring: 160, ...rays(0) }, { strike: 0.2 }),
    K(12, { ring: 260, ...rays(-8) }, { strike: 0.8 }),
    K(18, { ring: 360, ...rays(10) }, { strike: 0.9 }, 'in'),
  ] },
  { id: 'strike', frames: 6, fps: 30, loop: false, events: [{ f: 2, e: 'flip_zone' }], keys: [
    K(0, { ring: 0, ...rays(10) }, { strike: 0.9 }),
    K(2, { ring: 180, ...rays(0) }, { strike: 1 }, 'out'),
    K(6, { ring: 360, ...rays(0) }, { strike: 1 }),
  ] },
  { id: 'recover', frames: 12, fps: 30, loop: false, keys: [
    K(0, { ring: 0, ...rays(0) }, { strike: 1 }),
    K(12, { ring: 90, ...rays(0) }, { strike: 0 }, 'io'),
  ] },
  { id: 'hurt', frames: 4, fps: 30, loop: false, keys: [
    K(0, { ring: 0 }, null),
    K(1, { ring: 40, ...rays(-8) }, null, 'out'),
    K(4, { ring: 0, ...rays(0) }, null, 'io'),
  ] },
  { id: 'die', frames: 8, fps: 30, loop: false, keys: [
    K(0, { ring: 0, ...rays(0) }, { strike: 0 }),
    K(8, { ring: 300, ...rays(10) }, { strike: 1 }, 'out'),
  ] },
];

// E4 Hot Carrier (round 6: a flat rig that flies to +x; views/actors.js turns it to the motion).
export const HOT_CARRIER_CLIPS = [
  { id: 'fly', frames: 6, fps: 24, loop: true, keys: loop(6, [
    K(0, { core: 0, ball: [0, 0] }, { flare: 0 }),
    K(3, { core: 180, ball: [0, 0.5] }, { flare: 0.2 }, 'io'),
  ]) },
  // Telegraph: 18 ticks (9 frames at 30 fps). The head pulls back along its tail and the ring flares, twice.
  { id: 'windup', frames: 9, fps: 30, loop: false, keys: [
    K(0, { ball: [0, 0] }, { flare: 0 }),
    K(2, { ball: [-2, 0] }, { flare: 1 }, 'out'),
    K(4, { ball: [-3, 0] }, { flare: 0.2 }),
    K(6, { ball: [-4, 0] }, { flare: 1 }),
    K(9, { ball: [-5, 0] }, { flare: 1 }, 'in'),
  ] },
  { id: 'bounce', frames: 4, fps: 30, loop: false, events: [{ f: 0, e: 'scar_gate' }], keys: [
    K(0, { ball: [2, 0] }, { flare: 1 }),
    K(2, { ball: [0, 0] }, { flare: 0.7 }, 'out'),
    K(4, { ball: [0, 0] }, { flare: 0.3 }, 'io'),
  ] },
  { id: 'lock', frames: 6, fps: 30, loop: false, keys: [
    K(0, { ball: [0, 0] }, { flare: 0.3 }),
    K(6, { ball: [-2, 0] }, { flare: 1 }, 'out'),
  ] },
  { id: 'hurt', frames: 4, fps: 30, loop: false, keys: [
    K(0, { ball: [0, 0] }, { flare: 0 }),
    K(1, { ball: [-1.5, 0] }, { flare: 1 }, 'out'),
    K(4, { ball: [0, 0] }, { flare: 0.2 }, 'io'),
  ] },
  { id: 'die', frames: 10, fps: 30, loop: false, keys: [
    K(0, { ball: [0, 0] }, { flare: 0.5 }),
    K(4, { ball: [0, 0] }, { flare: 1 }, 'out'),
    K(10, { ball: [0, 0] }, { flare: 0 }, 'in'),
  ] },
];

// Boss LATCH-UP (3d). Slabs are P N P N and turn about y. Counter-rotation keeps the tower heavy.
const slabs = (a, b = a, c = a, d = a) => ({ slab1: { ry: a }, slab2: { ry: -b }, slab3: { ry: c }, slab4: { ry: -d } });
const hx = (x) => ({ slab1: [x, 0, 0], slab2: [x, 0, 0], slab3: [x, 0, 0], slab4: [x, 0, 0] });
export const LATCHUP_CLIPS = [
  { id: 'idle', frames: 16, fps: 12, loop: true, keys: loop(16, [
    K(0, slabs(0), { latch: 0, gain: 0, exposed: 0 }),
    K(8, slabs(6, 5, 4, 3), null, 'io'),
  ]) },
  { id: 'phase_change', frames: 24, fps: 30, loop: false, keys: [
    K(0, slabs(0), { latch: 0, gain: 0 }),
    K(12, slabs(180, 120, 90, 60), { latch: 0.5, gain: 0.5 }, 'in'),
    K(24, slabs(360, 300, 240, 180), { latch: 0, gain: 1 }, 'out'),
  ] },
  // Telegraph: 24 ticks (12 frames at 30 fps). The core flares and the slabs shudder.
  { id: 'rings_windup', frames: 12, fps: 30, loop: false, keys: [
    K(0, { ...slabs(0), cap: { ry: 0 } }, { latch: 0, gain: 0.4 }),
    K(4, { ...slabs(-8, 8, -8, 8), cap: { ry: -10 } }, { latch: 0.5 }, 'out'),
    K(8, { ...slabs(8, -8, 8, -8), cap: { ry: 10 } }, { latch: 0.8 }),
    K(12, { ...slabs(0), cap: { ry: 0 } }, { latch: 1 }, 'in'),
  ] },
  { id: 'rings_release', frames: 8, fps: 30, loop: false, events: [{ f: 2, e: 'spawn_ring' }, { f: 4, e: 'spawn_ring' }, { f: 6, e: 'spawn_ring' }], keys: [
    K(0, { ...slabs(0), cap: { ry: 0 } }, { latch: 1, gain: 0.5 }),
    K(4, { ...slabs(0), cap: { ry: 30 } }, { latch: 0.7 }, 'out'),
    K(8, { ...slabs(0), cap: { ry: 45 } }, { latch: 0, gain: 0.6 }, 'io'),
  ] },
  { id: 'well_sweep', frames: 30, fps: 30, loop: false, events: [{ f: 8, e: 'hit_on' }, { f: 24, e: 'hit_off' }], keys: [
    K(0, slabs(0), { latch: 0 }),
    K(8, { ...slabs(0), slab2: { ry: 0 } }, null, 'in'),
    K(24, { ...slabs(0), slab2: { ry: -540 } }, { latch: 0.3 }, 'out'),
    K(30, slabs(0), { latch: 0 }, 'io'),
  ] },
  { id: 'volley', frames: 20, fps: 30, loop: false, events: [{ f: 8, e: 'spawn_hot_carriers' }], keys: [
    K(0, { ...slabs(0), cap: { ry: 0 } }, { latch: 0 }),
    K(8, { ...slabs(0), cap: { ry: 40 } }, { latch: 0.8 }, 'out'),
    K(20, { ...slabs(0), cap: { ry: 0 } }, { latch: 0 }, 'io'),
  ] },
  { id: 'latch_on', state: 'latched', frames: 24, fps: 30, loop: false, events: [{ f: 12, e: 'column_on' }], keys: [
    K(0, slabs(0), { latch: 0, gain: 0.8 }),
    K(12, slabs(0), { latch: 1, gain: 1 }, 'in'),
    K(24, slabs(10, 10, 10, 10), { latch: 1, gain: 1 }, 'out'),
  ] },
  { id: 'latch_hold', state: 'latched', frames: 8, fps: 12, loop: true, keys: loop(8, [
    K(0, slabs(10, 10, 10, 10), { latch: 1, gain: 1 }),
    K(4, slabs(12, 8, 12, 8), { latch: 0.9 }, 'io'),
  ]) },
  { id: 'stagger_in', frames: 12, fps: 30, loop: false, keys: [
    K(0, slabs(10, 10, 10, 10), { latch: 1, gain: 1, exposed: 0 }),
    K(12, slabs(20, 14, 10, 6), { latch: 0.3, gain: 0, exposed: 1 }, 'out'),
  ] },
  { id: 'stagger_loop', frames: 8, fps: 12, loop: true, keys: loop(8, [
    K(0, slabs(20, 14, 10, 6), { latch: 0.3, exposed: 1 }),
    K(4, slabs(24, 16, 12, 8), null, 'io'),
  ]) },
  { id: 'stagger_out', frames: 12, fps: 30, loop: false, keys: [
    K(0, slabs(20, 14, 10, 6), { latch: 0.3, exposed: 1 }),
    K(12, slabs(0), { latch: 0, exposed: 0 }, 'io'),
  ] },
  // Slabs shift 1 px in the hit direction for 3 ticks.
  { id: 'hurt', frames: 4, fps: 30, loop: false, keys: [
    K(0, hx(0)),
    K(1, hx(1), null, 'out'),
    K(2, hx(1)),
    K(4, hx(0), null, 'io'),
  ] },
  { id: 'die', frames: 60, fps: 30, loop: false, keys: [
    K(0, { ...slabs(0), cap: { ry: 0 } }, { latch: 0.5, exposed: 1 }),
    K(30, { ...slabs(120, 90, 60, 30), cap: { ry: 40 } }, { latch: 1 }, 'in'),
    K(60, { ...slabs(360, 270, 180, 90), cap: { ry: -40 }, slab1: { ry: 360, y: -2 }, slab2: { ry: -270, y: -6 }, slab3: { ry: 180, y: -10 }, slab4: { ry: -90, y: -14 } }, { latch: 0 }, 'out'),
  ] },
];

// Boss LATCH-UP in the solid room (rig latchup_tq, flat three-quarter drawing). The same clip ids as LATCHUP_CLIPS, so
// views/actors.js picks them the same way. The layers do not turn: they sink, lift, shear and part.
// stack(a, b, c, d, cap): each layer moves by [x, y] against the one under it.
const stack = (body, l2 = [0, 0], l3 = l2, l4 = l3, cap = [0, 0]) => ({ body, l2, l3, l4, cap });
const REST = stack([0, 0]);
export const LATCHUP_TQ_CLIPS = [
  { id: 'idle', frames: 16, fps: 12, loop: true, keys: loop(16, [
    K(0, REST, { charge: 0 }),
    K(8, stack([0, -1], [0, 0], [0, 0], [0, 0], [0, 1]), null, 'io'),
  ]) },
  { id: 'phase_change', frames: 24, fps: 30, loop: false, keys: [
    K(0, REST, { charge: 0 }),
    K(6, stack([0, -3], [0, -1], [0, -1], [0, -1], [0, -1]), { charge: 1 }, 'in'),
    K(12, stack([0, 2], [0, 2], [0, 2], [0, 2], [0, 4]), { charge: 1 }, 'out'),
    K(24, REST, { charge: 0 }, 'io'),
  ] },
  // Telegraph of the rings: 24 ticks. The tower sinks on its legs, layer on layer, and the window frame turns white.
  { id: 'rings_windup', frames: 12, fps: 30, loop: false, keys: [
    K(0, REST, { charge: 0 }),
    K(3, stack([0, -2], [0, -1], [0, 0], [0, 0], [0, 0]), { charge: 1 }, 'out'),
    K(6, stack([0, -3], [0, -1], [0, -1], [0, 0], [0, 0]), { charge: 0.2 }),
    K(9, stack([0, -4], [0, -1], [0, -1], [0, -1], [0, 0]), { charge: 1 }),
    K(12, stack([0, -5], [0, -1], [0, -1], [0, -1], [0, -1]), { charge: 1 }, 'in'),
  ] },
  { id: 'rings_release', frames: 8, fps: 30, loop: false, events: [{ f: 2, e: 'spawn_ring' }, { f: 4, e: 'spawn_ring' }, { f: 6, e: 'spawn_ring' }], keys: [
    K(0, stack([0, -5], [0, -1], [0, -1], [0, -1], [0, -1]), { charge: 1 }),
    K(2, stack([0, 3], [0, 1], [0, 1], [0, 1], [0, 3]), { charge: 1 }, 'out'),
    K(8, REST, { charge: 0 }, 'io'),
  ] },
  // The sweep: the tower leans away, then swings across.
  { id: 'well_sweep', frames: 30, fps: 30, loop: false, events: [{ f: 8, e: 'hit_on' }, { f: 24, e: 'hit_off' }], keys: [
    K(0, REST, { charge: 0 }),
    K(8, stack([0, -1], [-2, 0], [-2, 0], [-2, 0], [-2, 0]), { charge: 1 }, 'in'),
    K(16, stack([0, 0], [2, 0], [2, 0], [2, 0], [2, 0]), { charge: 0.2 }, 'io'),
    K(24, stack([0, -1], [-2, 0], [-2, 0], [-2, 0], [-2, 0]), { charge: 0.2 }, 'io'),
    K(30, REST, { charge: 0 }, 'io'),
  ] },
  // The volley: the cap lifts off the top layer and the port turns white.
  { id: 'volley', frames: 20, fps: 30, loop: false, events: [{ f: 8, e: 'spawn_hot_carriers' }], keys: [
    K(0, REST, { charge: 0 }),
    K(8, stack([0, -1], [0, 0], [0, 0], [0, 0], [0, 6]), { charge: 1 }, 'out'),
    K(20, REST, { charge: 0 }, 'io'),
  ] },
  // Latch: the layers part and stay parted.
  { id: 'latch_on', state: 'latched', frames: 24, fps: 30, loop: false, events: [{ f: 12, e: 'column_on' }], keys: [
    K(0, REST, { charge: 0 }),
    K(6, stack([0, -4], [0, -1], [0, -1], [0, -1], [0, -1]), { charge: 1 }, 'in'),
    K(12, stack([0, 1], [0, 2], [0, 2], [0, 2], [0, 3]), { charge: 1 }, 'out'),
    K(24, stack([0, 0], [1, 2], [-1, 2], [1, 2], [0, 3]), { charge: 1 }, 'io'),
  ] },
  { id: 'latch_hold', state: 'latched', frames: 4, fps: 12, loop: true, keys: loop(4, [
    K(0, stack([0, 0], [1, 2], [-1, 2], [1, 2], [0, 3]), { charge: 1 }),
    K(2, stack([0, 0], [-1, 2], [1, 2], [-1, 2], [0, 3]), { charge: 1 }),
  ]) },
  { id: 'stagger_in', frames: 12, fps: 30, loop: false, keys: [
    K(0, stack([0, 0], [1, 2], [-1, 2], [1, 2], [0, 3]), { charge: 1 }),
    K(12, stack([0, -5], [-3, 0], [5, 0], [-4, 0], [3, -1]), { charge: 0 }, 'out'),
  ] },
  // Stagger: the supply is off. The tower slumps and the layers sit askew.
  { id: 'stagger_loop', frames: 8, fps: 12, loop: true, keys: loop(8, [
    K(0, stack([0, -5], [-3, 0], [5, 0], [-4, 0], [3, -1]), { charge: 0 }),
    K(4, stack([0, -4], [-3, 0], [5, 0], [-4, 0], [3, 0]), null, 'io'),
  ]) },
  { id: 'stagger_out', frames: 12, fps: 30, loop: false, keys: [
    K(0, stack([0, -5], [-3, 0], [5, 0], [-4, 0], [3, -1]), { charge: 0 }),
    K(12, REST, null, 'io'),
  ] },
  { id: 'hurt', frames: 4, fps: 30, loop: false, keys: [
    K(0, REST),
    K(1, stack([0, 0], [1, 0], [1, 0], [1, 0], [1, 0]), null, 'out'),
    K(4, REST, null, 'io'),
  ] },
  // Death: the layers slide off each other and the tower comes down.
  { id: 'die', frames: 60, fps: 30, loop: false, keys: [
    K(0, stack([0, -5], [-3, 0], [5, 0], [-4, 0], [3, -1]), { charge: 1 }),
    K(30, stack([0, -8], [-8, -2], [12, -3], [-12, -4], [8, -4]), { charge: 1 }, 'in'),
    K(60, stack([0, -12], [-14, -10], [22, -12], [-20, -12], [10, -10]), { charge: 0 }, 'out'),
  ] },
];
