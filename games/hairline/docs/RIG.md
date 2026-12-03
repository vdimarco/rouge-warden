# Hairline: rigs (skeleton and part spec)

Read `BRIEF.md` and `AUDIT.md` first. Sizes come from `ART_DIRECTION.md` section 2. Looks come from the locked references in `refs/locked/` (`hero_sheet.jpg`, the four enemy sheets, `boss_latchup.jpg`) and `BIBLE.md` sections 6, 9 and 10. Motion rules come from `research/physics-animation.md`.

Audit note (2026-12-03): section 4 (hero) was rewritten to audit decisions A2 and A3. The old hero came from the F1 script stand-ins (12 x 24 px, a visor slit, a backpack, four pad feet). That hero is void. Sections 5 and 6 (enemies, boss) are unchanged. The F1 mockups are superseded and are no longer a compare target.

Scope: hero (3 rigs), E1 to E4 (one rig each), boss Latch-Up (one rig). No bitmap sprites. Every body is drawn live from the parts below.

## 0. Honest status of the numbers

- Bone lengths, box sizes, limits and frame counts are **design values for Hairline [L]**. No real machine has these. Do not show them in the codex as physics.
- The hero sizes (20 px wide and about 34 px tall in the side view, 20 px wide top down, 24 px wide in 3D, side collider about 14 x 28) are fixed by audit A2 and `ART_DIRECTION.md` section 2.
- Physical meaning of parts (visor panel = sensor window, antenna = control link to the lab tool, soles = surface-force adhesion) is from `BIBLE.md` section 6 [B].
- The locked fal images are paintings, not pixel art. They fix shape, proportion, colour and light. The rigs must match their silhouettes, and the reference-compare tool (IoU) tests that. F1 (script mockups) is superseded.
- Two mismatches found, left for the lead to decide:
  1. `BIBLE.md` says the boss is a four-slab stack. The old F1 mockup drew six slabs. This file follows the Bible (four slabs, P N P N). The locked `boss_latchup.jpg` also shows a stacked four-layer machine.
  2. `BIBLE.md` says E3 is magenta-white. The B2 palette has no magenta. This file uses the B2 EUV violet ramp plus `#e0e8f6`. Magenta stays with the boss (B3 latch-up ramp).

## 1. Sources and how they were used

Verified in this session (search result seen, page not read in full unless noted):
- Inigo Quilez, "2D distance functions" (iquilezles.org/articles/distfunctions2d). Source for capsule and rounded-box SDFs. The search result says the rounded box is listed as exact.
- Inigo Quilez, "Smooth minimum" (iquilezles.org/articles/smin). Source for the smooth union `k` blend radius. Used for the `sdfunion` primitive.
- Thomas Vasseur, "Art Design Deep Dive: Using a 3D pipeline for 2D animation in Dead Cells", Game Developer, January 2018 (also summarised at jikguard.com). Search result says: he built a character and skeleton, animated key poses first, then added in-betweens only once timing worked. We copy the idea "key poses first, minimum frames". We do not copy the 3D-to-sprite step (we draw live). A GDC talk by him was not found.

From `research/physics-animation.md` (tags kept):
- Jakobsen, "Advanced Character Physics", GDC 2001 [SEARCH]: verlet chains for tails and antenna.
- Aristidou and Lasenby, "FABRIK", Graphical Models 73(5), 2011 [SEARCH]: chains of 3 or more bones.
- Two-bone IK by the law of cosines [standard].
- Celeste `Player.cs` [CODE]: squash and stretch, hit stop.
- Springs: damped spring, k 80 to 400 [PROPOSED].
- Purcell, "Life at low Reynolds number", Am. J. Phys. 45(1), 1977 [MEMORY, unverified here]: small tiers use overdamped motion.
- Penner easing [MEMORY].

Unverified: Dead Cells frame counts, hit stop and i-frame data. Hairline numbers below are its own.

## 2. Conventions (all rigs)

- Unit: 1 unit = 1 render pixel (480x270 target). Positions snap to whole pixels at draw time. Rig math is float.
- Axes:
  - `side`: x forward (flip for facing), y up, origin at the feet centre on the ground.
  - `top`: aim-local frame. +x forward (aim), +y right of aim, z up (height). Origin at footprint centre. The whole rig is turned to one of 8 facings (multiples of 45 degrees). Shapes are evaluated as SDFs in the rotated frame and then snapped. Pixel art is never rotated by other angles.
  - `3d`: right-handed, x right, y up, z toward the viewer. The model faces -z (forward). Origin at the feet centre.
- Bone: `pos` is the joint position in the parent's frame in the rest pose, no rotation applied. `rot` in a pose is a delta in degrees from the rest pose, counter-clockwise positive for `side`, clockwise-on-screen positive for `top` (y points right), right-hand rule about the named axis for `3d`. `len` is the tip distance along the rest direction `dir` (unit vector). A bone rotates about its own `pos` (the pivot).
- Limits `lim` are `[min, max]` degrees of `rot`. A clip that leaves them is clamped and logged by the tool.
- Params are extra scalar channels (scale, glow, growth) that clips can key.
- Draw order: larger `z` draws later (on top). Side and top use `z`. 3D uses the depth buffer; `z` is ignored there.
- Materials: `ramp` lists palette slots from dark to light. The shader picks a step from the lit normal. 3 steps for small parts, 4 for large ones (`ART_DIRECTION.md` 6). Steps are flat. Dither is allowed only in a narrow band between two steps, about a quarter of a step wide (audit A4). A part must never be a full-area checker.
- Normals: `bevel.mode` is `sdf` (normal from the SDF gradient inside `px` of the edge, like a rounded pillow), `edge` (flat face, bevel strip on the edge only) or `flat`. For `edge`: lit strip on the top and left, dark strip on the bottom and right (`ART_DIRECTION.md` 6).
- Emissive: the part writes colour to the emissive buffer. It feeds bloom. `light` makes it a point light too.
- Outline: 1 px from depth jumps (4 neighbours). Hero: `#1a1220`. Others: darkest colour of the part's ramp. Emissive-only enemies (E4) use no outline and rely on glow.
- Hit flash: for 2 ticks every part uses slot `FLASH` (`#ffffff`).
- Hit stop and squash use the numbers in `physics-animation.md` section 13 [PROPOSED]. Squash scales about the feet (side) or the centre (top, 3D).
- Boxes: `hurt` boxes take damage. `hit` boxes deal it. Weapon hit boxes live in weapon data and are anchored to the `weaponMount` bone. The rig lists only body hit boxes (touch damage, special moves).
- Rig clip rate: locomotion at 12 fps or 24 fps; actions at 30 fps (one frame = 2 ticks of the 60 Hz sim). A clip stores sparse key poses; the engine interpolates (ease per key). Frames are the played length, not the key count.
- Facing in `side`: draw mirrored with x scale -1. The rim light is recomputed after the flip.
- Low-Reynolds note: enemies in later tiers use damping ratio at or above 1.0 for secondary parts (Purcell, unverified). Tier A uses 0.6.

## 3. JSON schema (engine loads this)

One file per rig, format `hairline.rig/1`. The engine reads the `data` blocks in section 4 onward. The schema is JSON Schema draft 2020-12 in compact form. `lim`, `dir`, `pos` use arrays of numbers.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "hairline.rig/1",
  "type": "object",
  "required": ["schema", "id", "view", "axes", "palette", "bones", "parts", "boxes", "clips"],
  "properties": {
    "schema": { "const": "hairline.rig/1" },
    "id": { "type": "string" },
    "view": { "enum": ["side", "top", "3d"] },
    "axes": { "type": "string" },
    "size": { "type": "array", "items": { "type": "number" }, "description": "native bounding size [w,h(,d)] in px" },
    "facings": { "type": "integer", "description": "top view only: 8" },
    "palette": { "type": "object", "additionalProperties": { "type": "string", "pattern": "^#[0-9a-fA-F]{6}$" } },
    "params": { "type": "array", "items": { "type": "object", "required": ["id", "def", "min", "max"], "properties": { "id": {"type":"string"}, "def": {"type":"number"}, "min": {"type":"number"}, "max": {"type":"number"} } } },
    "bones": { "type": "array", "items": { "type": "object", "required": ["id", "parent", "pos", "len"], "properties": {
      "id": {"type":"string"}, "parent": {"type": ["string", "null"]},
      "pos": {"type":"array","items":{"type":"number"},"minItems":2,"maxItems":3},
      "len": {"type":"number"},
      "dir": {"type":"array","items":{"type":"number"}},
      "lim": {"type":"array","items":{"type":"number"},"minItems":2,"maxItems":2},
      "lim3": {"type":"object","description":"3d: per-axis [min,max]","additionalProperties":{"type":"array","items":{"type":"number"}}},
      "ik": {"enum": ["two-bone", "fabrik", "none"]},
      "bend": {"type":"integer","enum":[-1,1]},
      "mount": {"type":"string","description":"named attach point, e.g. weaponMount"}
    } } },
    "parts": { "type": "array", "items": { "type": "object", "required": ["id", "bone", "prim", "mat"], "properties": {
      "id": {"type":"string"}, "bone": {"type":"string"},
      "prim": { "type": "object", "required": ["t"], "properties": { "t": { "enum": ["capsule", "rbox", "ellipse", "poly", "ring", "spikes", "sdfunion", "box3", "sphere", "capsule3", "cyl", "torus", "trail"] } } },
      "at": {"type":"array","items":{"type":"number"}},
      "rot": {"type":"number"},
      "z": {"type":"integer"},
      "mat": { "type": "object", "required": ["ramp"], "properties": { "ramp": {"type":"array","items":{"type":"string"}}, "steps": {"type":"integer"} } },
      "bevel": { "type": "object", "properties": { "mode": {"enum":["sdf","edge","flat"]}, "px": {"type":"number"} } },
      "emissive": { "type": "object", "properties": { "slot": {"type":"string"}, "k": {"type":"number"}, "light": {"type":"object"} } },
      "outline": { "type": "string", "description": "inherit | none | a palette slot" },
      "when": { "type": "string", "description": "state tag; part is drawn only then" },
      "paramScale": { "type": "string", "description": "param id that scales this part" }
    } } },
    "chains": { "type": "array", "description": "secondary motion", "items": { "type": "object", "required": ["id", "kind", "root", "n", "stick"], "properties": {
      "id": {"type":"string"}, "kind": {"enum":["verlet","spring"]}, "root": {"type":"string"},
      "n": {"type":"integer"}, "stick": {"type":"number"}, "iters": {"type":"integer"},
      "damp": {"type":"number"}, "gravity": {"type":"number"},
      "k": {"type":"number"}, "zeta": {"type":"number"},
      "parts": {"type":"array","items":{"type":"string"}}
    } } },
    "boxes": { "type": "object", "properties": {
      "hurt": {"type":"array","items":{"type":"object"}},
      "hit": {"type":"array","items":{"type":"object"}}
    } },
    "clips": { "type": "array", "items": { "type": "object", "required": ["id", "frames", "fps", "loop"], "properties": {
      "id": {"type":"string"}, "frames": {"type":"integer"}, "fps": {"type":"integer"}, "loop": {"type":"boolean"},
      "events": {"type":"array","items":{"type":"object","required":["f","e"],"properties":{"f":{"type":"integer"},"e":{"type":"string"}}}},
      "note": {"type":"string"}
    } } }
  }
}
```

Box shape objects: `{"id","shape":"rect|circle|capsule|sphere|cyl","bone","at":[...],"size":[...] or "r","state":"always|roll|...","dmg":0..1}`. Rect size is `[w,h]` (side, top) or `[w,h,d]` (3D).

## 4. Hero FIDUCIAL (FID-01)

Design source: `refs/locked/hero_sheet.jpg` (side, front, back). Decisions: audit A2 (size) and A3 (design). The same bone names, part names and palette slots are used in all three hero rigs where the bone exists in the view.

The built rig data is in `public/hairline/engine/anim/data/rig_hero_side.js`, `rig_hero_top.js` and `rig_hero_3d.js` (exported to `engine/content/rigs/*.json`). That data is the final word on each number. This section is the spec it must meet. The old JSON blocks in this section described the void 12 x 24 hero and were removed. The schema in section 3 did not change.

### 4.1 Shared palette slots

| Slot | Hex | Use |
|---|---|---|
| OUT | `#1a1220` | outline, visor bezel, ear slots, chest slot |
| SHELL_L | `#f2e6d0` | shell light |
| SHELL_M | `#c9b79a` | shell mid |
| SHELL_D | `#6e5f52` | shell dark, soles, hands, antenna collar, seams |
| VISOR | `#5ff3ff` | visor panel |
| VISOR_C | `#e8ffff` | visor bright core |
| COPPER | `#d9772c` | antenna pipe |
| ANT | `#ffb23d` | antenna tip |
| ANT_C | `#fff3c8` | antenna tip core |
| FLASH | `#ffffff` | hit flash |

All ten are in the shared 16 of `ART_DIRECTION.md` (`#d9772c` is the Fabrication copper). The shell ramp is `[SHELL_D, SHELL_M, SHELL_L]`. The hero never gets biome colours. The cuff band on the forearm uses SHELL_D; the sheet shows a grey-blue band, and no shared colour matches it.

### 4.2 Shared bone names

`root`, `hip`, `torso`, `head`, `antenna` (two segments: `antenna` up, `antennaTip` forward), `shoulderN`, `upperArmN`, `foreArmN`, `handN`, `thighN`, `shinN`, `footN`. `N` is `L` or `R` (side view: `near` or `far`; top view: left and right of aim). `weaponMount` is a mount on the hand of the weapon arm.

Removed from the old rig: `pack` (the sheet has no backpack) and the four pad bones of the top view.

### 4.3 Side rig (`hero_side`)

Silhouette at rest: **20 px wide, 34 px tall.** Vertical stack (y up, feet at 0): legs 0 to 6, torso 6 to 16, head 16 to 30, antenna 30 to 34. (6 + 10 + 14 + 4 = 34.)

Part sizes are targets within 1 px. The overall 20 x 34 is fixed.

| Part | Bone | Primitive | Size (px) | Ramp | Bevel | Notes |
|---|---|---|---|---|---|---|
| legFar | thighFar, shinFar | rbox r 1 | 5 x 5 | SHELL_D, SHELL_M | edge 1 | block leg, behind |
| soleFar | footFar | rbox | 6 x 1 | SHELL_D | flat | dark sole, toe 1 px forward |
| armFar | upperArmFar, foreArmFar | capsule r 1.5 | 4 + 4 | SHELL_D, SHELL_M | sdf 1 | behind the torso |
| torso | torso | rbox r 1.5 | 14 x 10 | SHELL_D, SHELL_M, SHELL_L | edge 1 | box, narrower than the head |
| chestSlot | torso | rbox | 4 x 1 | OUT | flat | on the front half, upper third |
| legNear | thighNear, shinNear | rbox r 1 | 5 x 5 | SHELL_M, SHELL_L | edge 1 | block leg, in front |
| soleNear | footNear | rbox | 6 x 1 | SHELL_D | flat | |
| head | head | rbox r 3 | 20 x 14 | SHELL_D, SHELL_M, SHELL_L | edge 1 | the largest part |
| bezel | head | rbox r 1.5 | about 12 x 8 | OUT | flat | on the front half of the head (three-quarter pose of the sheet) |
| visor | head | rbox r 1 | about 9 x 4 | VISOR | flat | emissive panel inside the bezel |
| visorCore | head | rbox | about 4 x 2 | VISOR_C | flat | emissive bright core |
| ear | head | rbox r 0.5 | 1 x 3 | OUT | flat | on the rear half of the head side |
| collar | antenna | rbox | 3 x 1 | SHELL_D | flat | at the head top, a little behind centre |
| pipeUp | antenna | capsule r 1 | len 3 | COPPER | sdf 1 | rises from the collar |
| pipeFwd | antennaTip | capsule r 1 | len 3 | COPPER | sdf 1 | bends 90 degrees to the front |
| tip | antennaTip (end) | rbox r 0.5 | 2 x 2 | ANT, ANT_C | flat | emissive, small light |
| armNear | upperArmNear, foreArmNear | capsule r 1.5 | 4 + 4 | SHELL_M, SHELL_L | sdf 1 | in front of the torso |
| cuffNear | foreArmNear | rbox | 3 x 1 | SHELL_D | flat | band near the wrist |
| handNear | handNear | rbox r 0.5 | 3 x 3 | SHELL_D | flat | gripper; holds the weapon |

Draw order, back to front: legFar, soleFar, armFar, torso, chestSlot, legNear, soleNear, head, bezel, visor, visorCore, ear, collar, pipeUp, pipeFwd, tip, armNear, cuffNear, handNear. `z` values are unique.

Arms are always drawn. The old "stowed arms" rule is void. Shoulders sit at the torso top, 1 px inside the torso edge.

Bone lengths (px): torso 10, head 14, antenna 3 + 3, thigh 3, shin 3, foot 5, upper arm 4, fore arm 4, hand 2.

Joint limits (degrees from rest):

| Bone | Limit | Why |
|---|---|---|
| hip | none; translates in y by -3 to +2 for bob and crouch | carrier body |
| torso | -12 to 12 | lean |
| head | -15 to 15 | look and lag |
| thigh | -50 to 50 | stride (rest points down) |
| shin | -80 to 0 with `bend` +1 (knee back) | two-bone IK |
| foot | -35 to 35 | sole tilt on slopes |
| upperArm | -170 to 170 | swing |
| foreArm | 0 to 140 | elbow |
| antenna | -25 to 25 at the base; the bend keeps 90 degrees within 20 | it is a stiff pipe |

Feet: legs use two-bone IK from `hip` to a foot target (foot planting on slopes). The legs are 6 px long. At the retuned run speed (about 190 px/s, see below) a 6-frame cycle at 24 fps covers about 47 px, so each step is about 24 px. A 6 px leg cannot cover that without sliding. The run clip is a fast shuffle with a strong body bob and arm swing. Foot sliding in stance is accepted. Game license: the carrier glides on its soles. Say it in the codex.

Emissive: `visor` (k 1.0, with a faint cyan light, radius about 14, k 0.4, no shadow), `visorCore` (k 1.5), `tip` (k 1.0, point light colour ANT, radius about 10, no shadow). The light radii are the old ones times 20 / 12.

Secondary parts:
- Antenna: a stiff pipe on a spring, not a rope. Base angle spring k 200, ratio 0.6, range 25 degrees, driven by body acceleration. The tip lags and settles with one small overshoot. Tier C uses ratio 1.0 or more.
- Head: spring lag, k 200, ratio 0.6.
- Hands: 1 px lag behind the forearm on fast swings.

Hurt and hit boxes (side):
- Collider (physics): about 14 x 28, bottom at y 0, centred (audit A2). The physics owner sets the final value.
- Hurt: the same rect as the collider. The antenna and the head corners are outside it on purpose.
- Hurt, roll and crouch: about 14 x 16, bottom at y 0. During roll i-frames the hurt box is disabled.
- Hit: none on the body. Weapon boxes anchor at `weaponMount`.

Movement numbers: the old hero was 24 px tall. The new one is 34 px, a factor of 1.42. Audit A2 scales jump, run and roll by about 1.4 so the feel per body height stays. Old run 135 px/s becomes about 190. Old held jump 48 px becomes about 67. The physics owner sets the final numbers and records them in `public/hairline/engine/API.md`.

Clips (unchanged list and events; the poses are rebuilt for the new parts):

| Clip | Frames | fps | Loop | Events |
|---|---|---|---|---|
| idle | 8 | 12 | yes | |
| run | 6 | 24 | yes | step at 0 and 3 |
| run_start, run_stop | 3 | 24 | no | |
| jump_up | 3 | 12 | no | |
| jump_apex, fall | 2 | 12 | yes | |
| land | 4 | 30 | no | dust at 0 |
| air_hop | 6 | 30 | no | |
| roll | 12 | 30 | no | iframes_on at 2, iframes_off at 7 |
| attack1, attack2 | 10 | 30 | no | hit_on 3, hit_off 6, cancel_window 7 |
| attack3 | 14 | 30 | no | hit_on 5, hit_off 9 |
| parry | 8 | 30 | no | parry_on 1, parry_off 5 |
| skill_cast | 12 | 30 | no | |
| wall_cling | 2 | 12 | yes | needs the cling ability |
| hurt | 6 | 30 | no | |
| die | 14 | 24 | no | carrier is scrapped; parts scatter |
| print_in | 12 | 24 | no | carrier prints in at a port, line by line |

Roll: the big head cannot tuck into a ball. The roll is a low forward tumble: the body pitches forward, the head leads, the arms fold in. The silhouette stays under 20 px tall for the i-frame ticks.

### 4.4 Top-down rig (`hero_top`)

**Round 4: this section is void.** The rig is now a standing three-quarter figure, 20 px wide and 29 px tall, with one pose per facing and no turned record (`draw: 'tq'`, `anim/tq.js`). The origin is at the feet. The spec is in `public/hairline/engine/API.md`, "Round 4: plan view". The text below describes the round 3 rig and is kept as history.

**20 px wide** (across the aim). Parts keep the side-rig names where they exist.

Height rule: screen offset = `-z * 0.33` px on screen y. Heights (z): soles 0, torso 4, arms 5, head 9, antenna tip 11. So the head sits about 3 px up-screen of the feet. This is the lean.

Facings: 8, set by aim. Index 0 is east, then clockwise on screen: E, SE, S, SW, W, NW, N, NE. The rig is built in the aim-local frame (+x forward) and rotated by 45 degrees times the index. Walk direction does not set the facing; aim does.

How parts read from above (it is a plan view):

| Part | Size (px, along aim x across aim) | Colour | Notes |
|---|---|---|---|
| soles x2 | 5 x 4 each | SHELL_D | under the torso; they step out 2 px front and back in the walk clip |
| torso | 10 x 14 | SHELL_D, SHELL_M | mostly hidden under the head |
| arms x2 | 3 wide, at y -9 and +9 | SHELL_M, SHELL_L | at the sides; they swing forward in attacks |
| hands x2 | 3 x 3 | SHELL_D | peek out in front of the head when the arms swing |
| head | 14 x 20, r 3 | SHELL_D, SHELL_M, SHELL_L | the main shape; edge bevel 1 px |
| visor strip | 2 x 12 on the forward edge | VISOR, core VISOR_C 1 x 6 | the panel seen from above; emissive |
| ears | 3 x 1 on each side edge | OUT | |
| antenna pipe | 4 x 2, from the head centre forward | COPPER | the bent pipe seen from above |
| tip | 2 x 2 at the pipe end | ANT, ANT_C | emissive, drawn last |

Facing table (data the engine derives):

| Index | Facing | Visor strip | Notes |
|---|---|---|---|
| 0 | E | right edge of the head | |
| 1 | SE | lower right corner, stair-stepped | |
| 2 | S | bottom edge | camera sees the face side |
| 3 | SW | lower left corner | |
| 4 | W | left edge | |
| 5, 6, 7 | NW, N, NE | upper edge, drawn 1 px thinner | the lean hides part of it |

The visor light casts a small cyan pool forward on the floor, so the aim reads in every facing. The antenna pipe also points along the aim.

Hurt: circle about r 7 at the centre (the old r 4 times 20 / 12). Wall radius about 8. The physics owner sets the final values. Roll: same circle, disabled during i-frames.

Clips: idle (6 at 12 fps, loop), walk (6 at 24, loop, step at 0 and 3), roll (12 at 30, iframes 2 to 7), attack1 and attack2 (10 at 30), attack3 (14 at 30), parry (8 at 30), skill_cast (12 at 30), hurt (6 at 30), die (14 at 24), print_in (12 at 24). Events as in the side rig.

### 4.5 3D rig (`hero_3d`)

**24 px wide, about 41 px tall** (the side sizes times 1.2). The parts match the side rig as low-poly rounded boxes. Rendering uses the same low-res target, orthographic camera, no MSAA, outline from depth and normal jumps, world-space dither in the step bands only (A4).

Parts and sizes (x by y by z, in px):

| Part | Bone | Primitive | Size | Ramp |
|---|---|---|---|---|
| legs x2 | thigh*, shin* | box3 r 1 | 6 x 6 x 7 | SHELL_D, SHELL_M |
| soles x2 | foot* | box3 | 6 x 1 x 8 | SHELL_D |
| torso | torso | box3 r 1.5 | 17 x 12 x 12 | SHELL_D, SHELL_M, SHELL_L |
| chestSlot | torso | box3 | 5 x 1 x 1 on the front face | OUT |
| arms x2 | upperArm*, foreArm* | capsule3 r 2 | 5 + 5 | SHELL_M, SHELL_L |
| cuffs x2 | foreArm* | box3 | 4 x 1 x 4 | SHELL_D |
| hands x2 | hand* | box3 r 0.5 | 4 x 4 x 4 | SHELL_D |
| head | head | box3 r 3 | 24 x 17 x 17 | SHELL_D, SHELL_M, SHELL_L |
| bezel | head | box3 r 1.5 | 19 x 10 x 1 on the front face | OUT |
| visor | head | box3 r 1 | 14 x 5 x 1 | VISOR (emissive) |
| visorCore | head | box3 | 7 x 2 x 1 | VISOR_C (emissive) |
| ears x2 | head | box3 | 1 x 4 x 2 on the side faces | OUT |
| collar | antenna | box3 | 4 x 1 x 4 | SHELL_D |
| pipeUp | antenna | capsule3 r 1.2 | len 4 | COPPER |
| pipeFwd | antennaTip | capsule3 r 1.2 | len 4 toward -z | COPPER |
| tip | antennaTip end | sphere r 1.5 | | ANT, ANT_C (emissive + light) |
| backPort | torso | box3 | 4 x 3 x 1 on the back face | OUT |

Stack: legs 0 to 7, torso 7 to 19, head 19 to 36, antenna 36 to 41.

Bones: as the side rig, with `L` and `R` limbs and `shoulder*` bones. 3D limits use three axes (`lim3`): hinge limits as in the side rig about x, plus a yaw (y) and roll (z) for the hips and shoulders.

Normals come from the rounded-box SDF gradient (`bevel.mode: "sdf"`, `px` 1). The visor is a flat emissive face, not a hole. Hurt: capsule r 8, from y 3 to y 33, centred on the root axis. Roll: capsule r 8, height 16; disabled during i-frames. The hero casts a shadow in the solid view (audit L7).

Secondary: antenna spring in two axes, head spring, as in the side rig.

Clips: as the top-down list, with `hop` (8 at 30, dust at 0) added and `idle` at 8 frames.

## 5. Enemy rigs

Rules for all enemies (`BIBLE.md` section 9, `ART_DIRECTION.md` never-do 5): no right angles, no antenna, round or spiky or ringed or trailing. Telegraph frames below are the Bible's wind-up counts. The Bible says "frames"; we read them as 60 Hz ticks and give the clip length at 30 fps (ticks / 2) [interpretation, flag to the lead]. Outline: the darkest colour of the part's ramp.

Physics basis is in `BIBLE.md` section 9. Short form, with the tag the Bible gives:
- E1: killer particle, about half the feature size [B]; Brownian drift, D = kT / 6 pi eta r [D].
- E2: electromigration void, MTTF = A J^-n exp(Ea / kT) [S: ISPD slides, patents].
- E3: soft error from neutrons and alpha particles, FIT per Mbit, JESD89 [S].
- E4: hot carrier injection damages gate oxide [B].
- Boss: latch-up, PNPN thyristor turns on when the product of the parasitic gains reaches 1 [B]; TI SCAA124 [S].

### 5.1 E1 Killer Particle (`killer_particle`), side view, 12 px

Small. Hurt circle r 5. Touch hit circle r 6 while charging.

Bones: `root`, `body` (rotation tumbles slowly, limit none), `glintA`, `glintB` (tiny offset bones that make the glints orbit). The 8 spikes are one `spikes` primitive and flare with the param `flare` (0 rest, 1 full wind-up). No per-spike bone, to keep the rig small.

Parts: `core` is an `sdfunion` of a circle r 4 and an irregular lump (circle r 2.5 at (1.5, 1)) with smooth blend `k` 1.5. This gives a crystal ball that is not a perfect circle. `spikes`: 8 triangles, length 2 at rest and 3 at flare, base 2 px, start radius 3.5, angles jittered by a fixed seed. `glints`: three 1x1 dots, pink-white. Ramp for the core: B1 steel `#2a3238 #4a555c #7d8a90 #b6c2c6`. Spike tips `#ff5a2a` (hot) at flare. Glints `#ff8fb0` and `#b6c2c6`. Outline `#2a3238`. Emissive: glints at k 0.6 and spike tips at k 0.5 x flare.

Secondary: none. A small spring on body scale for the squash on hit (k 300, ratio 0.5).

States as `when` tags: `lodged` shows a second smaller copy on the hero is not a rig (it is an FX parented to the hero's torso).

```json
{
  "schema": "hairline.rig/1",
  "id": "killer_particle",
  "view": "side",
  "axes": "x right, y up, origin at body centre",
  "size": [12, 12],
  "palette": { "OUT": "#2a3238", "ST_D": "#2a3238", "ST_M": "#4a555c", "ST_L": "#7d8a90", "ST_H": "#b6c2c6", "HOT": "#ff5a2a", "GLINT": "#ff8fb0", "FLASH": "#ffffff" },
  "params": [ { "id": "flare", "def": 0, "min": 0, "max": 1 }, { "id": "squash", "def": 1, "min": 0.7, "max": 1.3 } ],
  "bones": [
    { "id": "root", "parent": null, "pos": [0, 0], "len": 0 },
    { "id": "body", "parent": "root", "pos": [0, 0], "len": 6, "dir": [1, 0] },
    { "id": "glintA", "parent": "body", "pos": [0, 0], "len": 3, "dir": [1, 1], "lim": [-360, 360] },
    { "id": "glintB", "parent": "body", "pos": [0, 0], "len": 2, "dir": [-1, 1], "lim": [-360, 360] }
  ],
  "parts": [
    { "id": "spikes", "bone": "body", "prim": { "t": "spikes", "n": 8, "r0": 3.5, "len": 2, "lenFlare": 3, "w": 2, "seed": 11 }, "z": 1, "mat": { "ramp": ["ST_D", "ST_M", "ST_L", "HOT"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "HOT", "k": 0.5 }, "outline": "inherit", "paramScale": "flare" },
    { "id": "core", "bone": "body", "prim": { "t": "sdfunion", "k": 1.5, "items": [ { "t": "ellipse", "r": [4, 4] }, { "t": "ellipse", "r": [2.5, 2.5], "at": [1.5, 1] } ] }, "z": 2, "mat": { "ramp": ["ST_D", "ST_M", "ST_L", "ST_H"] }, "bevel": { "mode": "sdf", "px": 2 }, "outline": "inherit" },
    { "id": "glintA", "bone": "glintA", "prim": { "t": "rbox", "size": [1, 1], "r": 0 }, "at": [2.5, 0], "z": 3, "mat": { "ramp": ["GLINT"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "GLINT", "k": 0.6 }, "outline": "none" },
    { "id": "glintB", "bone": "glintB", "prim": { "t": "rbox", "size": [1, 1], "r": 0 }, "at": [1.5, 0], "z": 3, "mat": { "ramp": ["ST_H"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "ST_H", "k": 0.6 }, "outline": "none" }
  ],
  "chains": [ { "id": "squashSpring", "kind": "spring", "root": "body", "n": 1, "stick": 0, "k": 300, "zeta": 0.5 } ],
  "boxes": {
    "hurt": [ { "id": "body", "shape": "circle", "bone": "body", "at": [0, 0], "r": 5, "state": "always" } ],
    "hit": [ { "id": "touch", "shape": "circle", "bone": "body", "at": [0, 0], "r": 6, "state": "charge", "dmg": 1 } ]
  },
  "clips": [
    { "id": "drift", "frames": 8, "fps": 12, "loop": true, "note": "random-walk path is code; the clip only shimmers the glints" },
    { "id": "windup", "frames": 12, "fps": 30, "loop": false, "note": "24 ticks, flare 0 to 1" },
    { "id": "charge", "frames": 6, "fps": 30, "loop": true },
    { "id": "stick", "frames": 4, "fps": 12, "loop": true, "note": "stuck to a wire: spikes flat toward the wall" },
    { "id": "hurt", "frames": 4, "fps": 30, "loop": false },
    { "id": "die", "frames": 10, "fps": 30, "loop": false, "note": "shatters into 6 to 8 debris particles" }
  ]
}
```

### 5.2 E2 Via Void (`via_void`), side view, 24 px

Medium. A dark hole with a bright copper ring and thin tendrils, set in a wire or via floor. It grows while current flows.

Bones: `root` (fixed to the wire surface), `ring`, `core`, `tendril0` to `tendril5` (6 tendrils, each one bone, 5 px long, set at 60 degree spacing on the visible half so 4 show above the surface line and 2 hug it). Param `grow` 0.35 to 1.0 scales the core radius (3 to 8 px) and the ring (r 6 to 12).

Parts: `ring` is a ring r 12 w 3 at full growth (so 24 px wide), ramp copper `#6b3216 #a2501f #d9772c #f2a24a`, bevel sdf 1.5, a lit upper edge. `core` is a disc r 8 at full growth, colour `#04080c` with a 1 px inner edge `#3a1d10`. `tendrils` are capsules r 0.5, length 5, `#a2501f #f2a24a`. `heatShimmer` is an FX (not in the rig) tied to `grow`. Emissive: ring inner edge `#ffd08a` at k 0.5 x grow, tendril tips k 0.4. Outline: `#3a1d10`.

Secondary: tendrils sway with a spring (k 120, ratio 0.7, +-20 degrees) driven by a noise signal. The `mouth` mount on `core` is where copper beads spawn.

Hurt: circle at `core`, radius 3 + 6 x `grow` (so 9 at full size). Hit: when the pit is open the floor gap is level geometry, not a rig box. The bead is a projectile with its own box.

```json
{
  "schema": "hairline.rig/1",
  "id": "via_void",
  "view": "side",
  "axes": "x right, y up, origin at hole centre on the wire surface",
  "size": [24, 24],
  "palette": { "OUT": "#3a1d10", "CU_1": "#3a1d10", "CU_2": "#6b3216", "CU_3": "#a2501f", "CU_4": "#d9772c", "CU_5": "#f2a24a", "CU_6": "#ffd08a", "VOID": "#04080c", "FLASH": "#ffffff" },
  "params": [ { "id": "grow", "def": 0.35, "min": 0.35, "max": 1 }, { "id": "open", "def": 0, "min": 0, "max": 1 } ],
  "bones": [
    { "id": "root", "parent": null, "pos": [0, 0], "len": 0 },
    { "id": "ring", "parent": "root", "pos": [0, 0], "len": 12, "dir": [1, 0], "lim": [-30, 30] },
    { "id": "core", "parent": "root", "pos": [0, 0], "len": 8, "dir": [1, 0], "mount": "mouth" },
    { "id": "tendril0", "parent": "ring", "pos": [0, 12], "len": 5, "dir": [0, 1], "lim": [-20, 20] },
    { "id": "tendril1", "parent": "ring", "pos": [10, 6], "len": 5, "dir": [0.87, 0.5], "lim": [-20, 20] },
    { "id": "tendril2", "parent": "ring", "pos": [-10, 6], "len": 5, "dir": [-0.87, 0.5], "lim": [-20, 20] },
    { "id": "tendril3", "parent": "ring", "pos": [12, 0], "len": 5, "dir": [1, 0], "lim": [-20, 20] },
    { "id": "tendril4", "parent": "ring", "pos": [-12, 0], "len": 5, "dir": [-1, 0], "lim": [-20, 20] },
    { "id": "tendril5", "parent": "ring", "pos": [0, -12], "len": 5, "dir": [0, -1], "lim": [-20, 20] }
  ],
  "parts": [
    { "id": "tendrils", "bone": "ring", "prim": { "t": "capsule", "a": [0, 0], "b": [0, 5], "r": 0.5, "perBone": "tendril*" }, "z": 1, "mat": { "ramp": ["CU_3", "CU_5"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "CU_6", "k": 0.4 }, "outline": "inherit" },
    { "id": "ring", "bone": "ring", "prim": { "t": "ring", "r": 12, "w": 3 }, "z": 2, "mat": { "ramp": ["CU_2", "CU_3", "CU_4", "CU_5"] }, "bevel": { "mode": "sdf", "px": 1.5 }, "emissive": { "slot": "CU_6", "k": 0.5 }, "outline": "inherit", "paramScale": "grow" },
    { "id": "core", "bone": "core", "prim": { "t": "ellipse", "r": [8, 8] }, "z": 3, "mat": { "ramp": ["VOID", "CU_1"] }, "bevel": { "mode": "flat" }, "outline": "none", "paramScale": "grow" }
  ],
  "chains": [ { "id": "tendrilSway", "kind": "spring", "root": "ring", "n": 6, "stick": 0, "k": 120, "zeta": 0.7 } ],
  "boxes": {
    "hurt": [ { "id": "hole", "shape": "circle", "bone": "core", "at": [0, 0], "r": 9, "state": "always", "scaleParam": "grow", "rMin": 3 } ],
    "hit": []
  },
  "clips": [
    { "id": "idle_grow", "frames": 12, "fps": 12, "loop": true },
    { "id": "windup", "frames": 15, "fps": 30, "loop": false, "note": "30 ticks, ring brightens" },
    { "id": "open_pit", "frames": 12, "fps": 30, "loop": false, "note": "core dilates to full; pit lasts 3 s as level geometry" },
    { "id": "spit", "frames": 8, "fps": 30, "loop": false, "events": [{ "f": 3, "e": "spawn_beads" }] },
    { "id": "retract", "frames": 10, "fps": 30, "loop": false },
    { "id": "hurt", "frames": 4, "fps": 30, "loop": false },
    { "id": "die", "frames": 12, "fps": 30, "loop": false, "note": "ring collapses to copper dust" }
  ]
}
```

### 5.3 E3 Single-Event Upset (`seu_strike`), top view, 24 px

Medium. A ring with 8 radial rays, seen from above, a target glyph.

Bones: `root`, `ring` (spins), `core`, `ray0` to `ray7` (one per 45 degrees). Param `strike` 0 to 1 pushes the rays out from 2 px to 4 px long and brightens them. The growing floor ring (radius 36 px at the end of the 36-tick telegraph, per Bible) is an FX zone owned by the AI, not by the rig; the rig only syncs its glow to it.

Parts: `ring` is a ring r 6 w 2, ramp `#2a1458 #4a2a9a #7a52e0`. `core` is a disc r 2, `#e0e8f6` (slate white) with `#b49cff` rim. `rays` are capsules r 0.5 from r 8 to r 10 at rest, to r 12 at strike, colour `#7a52e0 #b49cff`. Total width 24 at strike. No boxes. Outline: `#2a1458`. Emissive: core k 1.2, rays k 0.8, ring k 0.4.

Rotation: `ring` spins 20 degrees per second at idle and 180 at strike. Rotation is applied as an SDF rotation, then snapped, so the rays step in clean pixel runs.

Hurt: circle r 7 at the centre. Hit: none on the body. The strike hit is the zone (circle r 36, grows during telegraph; damage only at strike time).

```json
{
  "schema": "hairline.rig/1",
  "id": "seu_strike",
  "view": "top",
  "axes": "screen-aligned plan view; x right, y down, z up; no facings",
  "size": [24, 24],
  "palette": { "OUT": "#2a1458", "V_1": "#2a1458", "V_2": "#4a2a9a", "V_3": "#7a52e0", "V_4": "#b49cff", "W": "#e0e8f6", "FLASH": "#ffffff" },
  "params": [ { "id": "strike", "def": 0, "min": 0, "max": 1 } ],
  "bones": [
    { "id": "root", "parent": null, "pos": [0, 0, 0], "len": 0 },
    { "id": "ring", "parent": "root", "pos": [0, 0, 1], "len": 6, "dir": [1, 0, 0], "lim": [-360, 360] },
    { "id": "core", "parent": "root", "pos": [0, 0, 2], "len": 2, "dir": [1, 0, 0] },
    { "id": "ray0", "parent": "ring", "pos": [0, 0, 0], "len": 4, "dir": [1, 0, 0], "lim": [-10, 10] },
    { "id": "ray1", "parent": "ring", "pos": [0, 0, 0], "len": 4, "dir": [0.71, 0.71, 0], "lim": [-10, 10] },
    { "id": "ray2", "parent": "ring", "pos": [0, 0, 0], "len": 4, "dir": [0, 1, 0], "lim": [-10, 10] },
    { "id": "ray3", "parent": "ring", "pos": [0, 0, 0], "len": 4, "dir": [-0.71, 0.71, 0], "lim": [-10, 10] },
    { "id": "ray4", "parent": "ring", "pos": [0, 0, 0], "len": 4, "dir": [-1, 0, 0], "lim": [-10, 10] },
    { "id": "ray5", "parent": "ring", "pos": [0, 0, 0], "len": 4, "dir": [-0.71, -0.71, 0], "lim": [-10, 10] },
    { "id": "ray6", "parent": "ring", "pos": [0, 0, 0], "len": 4, "dir": [0, -1, 0], "lim": [-10, 10] },
    { "id": "ray7", "parent": "ring", "pos": [0, 0, 0], "len": 4, "dir": [0.71, -0.71, 0], "lim": [-10, 10] }
  ],
  "parts": [
    { "id": "rays", "bone": "ring", "prim": { "t": "capsule", "a": [8, 0], "b": [10, 0], "r": 0.5, "perBone": "ray*", "bLenStrike": 12 }, "z": 1, "mat": { "ramp": ["V_3", "V_4"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "V_4", "k": 0.8 }, "outline": "inherit" },
    { "id": "ring", "bone": "ring", "prim": { "t": "ring", "r": 6, "w": 2 }, "z": 2, "mat": { "ramp": ["V_1", "V_2", "V_3"] }, "bevel": { "mode": "sdf", "px": 1 }, "emissive": { "slot": "V_3", "k": 0.4 }, "outline": "inherit" },
    { "id": "core", "bone": "core", "prim": { "t": "ellipse", "r": [2, 2] }, "z": 3, "mat": { "ramp": ["V_4", "W"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "W", "k": 1.2, "light": { "color": "V_4", "radius": 14, "k": 0.6, "shadow": false } }, "outline": "none" }
  ],
  "chains": [],
  "boxes": {
    "hurt": [ { "id": "body", "shape": "circle", "bone": "root", "at": [0, 0], "r": 7, "state": "always" } ],
    "hit": []
  },
  "clips": [
    { "id": "spin", "frames": 8, "fps": 12, "loop": true },
    { "id": "telegraph", "frames": 18, "fps": 30, "loop": false, "note": "36 ticks; strike param 0 to 0.6; floor ring grows as FX" },
    { "id": "strike", "frames": 6, "fps": 30, "loop": false, "events": [{ "f": 2, "e": "flip_zone" }] },
    { "id": "recover", "frames": 12, "fps": 30, "loop": false },
    { "id": "hurt", "frames": 4, "fps": 30, "loop": false },
    { "id": "die", "frames": 8, "fps": 30, "loop": false }
  ]
}
```

### 5.4 E4 Hot Carrier (`hot_carrier`), 3D view, small

A bright orange-white ball with a long comet tail. Ball r 5 (10 px). Tail 14 px (7 points, stick 2) tapering to 1 px.

Bones: `root`, `ball`, `core`, `tail` (a chain root). The tail is a verlet chain pinned to `ball`, trailing opposite to the velocity. At wind-up (18 ticks) the tail shortens (param `tailLen` 1 to 0.3) and the ball flares (param `flare`). This is the Bible's telegraph.

Parts: `ball` is a sphere r 5, ramp `#ff7a2a #ffc46a #fff0c0`. `core` is a sphere r 2.5 `#fff0c0`. `tail` is a `trail` primitive: capsules joined along the chain, radius 4 at the head to 0.5 at the tip, ramp `#ff5a2a #ff7a2a #ffc46a`. All parts emissive (k 1.0 for the ball, 0.8 for the tail). Light: point light `#ff7a2a`, radius 24, k 0.8, casts shadows (it is the enemy that lights the fin walls). No outline; the bloom and a 1 px lighter rim (`#fff0c0`) define the edge.

Secondary: tail verlet, 7 points, stick 2, K 6, damping 0.97, gravity 0, drag to velocity (see `physics-animation.md` 5). Low Reynolds (Purcell) does not apply at B3 as the hero scale is not a swimmer; the tail is a trail effect, not a physical object, and is stated so in the codex.

Hurt: sphere r 5. Hit: sphere r 5.5 (touch). The parry reflects it (70% per the Bible [S/D]).

```json
{
  "schema": "hairline.rig/1",
  "id": "hot_carrier",
  "view": "3d",
  "axes": "right-handed; x right, y up, z toward viewer; trail along +z in rest; origin at ball centre",
  "size": [10, 10, 24],
  "palette": { "OUT": "#ff5a2a", "H_1": "#ff5a2a", "H_2": "#ff7a2a", "H_3": "#ffc46a", "H_4": "#fff0c0", "FLASH": "#ffffff" },
  "params": [ { "id": "flare", "def": 0, "min": 0, "max": 1 }, { "id": "tailLen", "def": 1, "min": 0.3, "max": 1 } ],
  "bones": [
    { "id": "root", "parent": null, "pos": [0, 0, 0], "len": 0 },
    { "id": "ball", "parent": "root", "pos": [0, 0, 0], "len": 5, "dir": [0, 0, -1] },
    { "id": "core", "parent": "ball", "pos": [0, 0, 0], "len": 2.5, "dir": [0, 0, -1] },
    { "id": "tail", "parent": "ball", "pos": [0, 0, 5], "len": 14, "dir": [0, 0, 1], "ik": "fabrik" }
  ],
  "parts": [
    { "id": "tail", "bone": "tail", "prim": { "t": "trail", "n": 7, "r0": 4, "r1": 0.5 }, "mat": { "ramp": ["H_1", "H_2", "H_3"] }, "bevel": { "mode": "sdf", "px": 1 }, "emissive": { "slot": "H_3", "k": 0.8 }, "outline": "none", "paramScale": "tailLen" },
    { "id": "ball", "bone": "ball", "prim": { "t": "sphere", "r": 5 }, "mat": { "ramp": ["H_2", "H_3", "H_4"] }, "bevel": { "mode": "sdf", "px": 2 }, "emissive": { "slot": "H_3", "k": 1.0, "light": { "color": "H_2", "radius": 24, "k": 0.8, "shadow": true } }, "outline": "none" },
    { "id": "core", "bone": "core", "prim": { "t": "sphere", "r": 2.5 }, "mat": { "ramp": ["H_4"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "H_4", "k": 1.4 }, "outline": "none" }
  ],
  "chains": [ { "id": "tailChain", "kind": "verlet", "root": "tail", "n": 7, "stick": 2, "iters": 6, "damp": 0.97, "gravity": 0, "parts": ["tail"] } ],
  "boxes": {
    "hurt": [ { "id": "ball", "shape": "sphere", "bone": "ball", "at": [0, 0, 0], "r": 5, "state": "always" } ],
    "hit": [ { "id": "touch", "shape": "sphere", "bone": "ball", "at": [0, 0, 0], "r": 5.5, "state": "always", "dmg": 1 } ]
  },
  "clips": [
    { "id": "fly", "frames": 6, "fps": 24, "loop": true, "note": "core pulse only; path is code" },
    { "id": "windup", "frames": 9, "fps": 30, "loop": false, "note": "18 ticks; tail shortens, ball flares" },
    { "id": "bounce", "frames": 4, "fps": 30, "loop": false, "events": [{ "f": 0, "e": "scar_gate" }] },
    { "id": "lock", "frames": 6, "fps": 30, "loop": false },
    { "id": "hurt", "frames": 4, "fps": 30, "loop": false },
    { "id": "die", "frames": 10, "fps": 30, "loop": false, "note": "ball bursts into 10 ember particles" }
  ]
}
```

## 6. Boss: LATCH-UP (`latchup`), 3D view, B3 arena

Four-slab stack (P, N, P, N) as a rotating tower with a glowing core column. Taller and wider than any hero shape. No antenna. Height 132 px (inside the 120 to 180 boss band), footprint 104 x 104. A rotating square slab has a diagonal of about 136 px.

Bones: `root`, `base` (fixed plate), `slab1` to `slab4` (each yaws independently, limit none, speeds in the clips), `cap`, `core` (column), `gainRing`. Slabs sit at y = 8, 36, 64, 92, each 26 px thick with a 2 px gap that shows the core (28 px pitch). Footprints are 96, 88, 80, 72 px square (a stepped taper, the mockup's pyramid shape). Cap at y 120, 12 px tall, 32 px wide.

Parts:
- `base`: box3 104x6x104, r 1, gate metal ramp `#5a5240 #8e8466 #c8bc90`.
- `slab1` (P): box3 96x26x96, r 2, gate metal ramp.
- `slab2` (N): box3 88x26x88, r 2, fin silicon ramp `#2c3a70 #4c64a8 #7f9ad8 #bcd0f5`.
- `slab3` (P): box3 80x26x80, r 2, gate metal ramp shifted one step lighter.
- `slab4` (N): box3 72x26x72, r 2, fin silicon ramp shifted one step darker.
- `cap`: box3 32x12x32, r 2, `#5a5240 #8e8466`, with a pink emissive port 6x3 on top.
- `core`: cylinder r 8, height 120, latch-up ramp `#6a1a6a #c03ab0 #ff8ae8`, white-hot centre `#fff0c0`. Param `latch` 0 to 1 sets emissive k (0.2 to 1.6) and radius (6 to 12). It is mostly hidden inside the slabs, visible in the 2 px gaps and through 4 vent slits (3x6 px dark gaps) cut in each slab (shown as `vents`, an sdfunion subtraction at slab edges).
- `gainRing`: torus R 60, r 1.5 around the tower at y 70. Param `gain` 0 to 1 fills it from `#1d5c5c`-like teal to hot. It uses the B3 latch-up ramp as the meter colour. It reaches full at gain 1.0 (the Bible's latch point).
- Each slab has 6 rivet dots (1x1, `SHELL_L`-like highlight from its own ramp) as scale cues.

Outline: depth and normal jump, 1 px, colour is the darkest of the slab's ramp (`#5a5240` for P, `#2c3a70` for N). Emissive: core, vents, cap port, gain ring. Lights: core point light `#ff8ae8`, radius 80, k 0.7 x latch, shadows on.

Secondary: none physical. Each slab has a damped spring on yaw (k 40, ratio 1.0) so speed changes ease (heavy). Hit react: slabs shift 1 px in the hit direction for 3 ticks. The cap has no secondary motion.

Hurt volumes: `core` capsule r 8, height 120. Damage taken only when param `exposed` is 1 (during stagger after a power cycle, per the Bible). The slabs are armour boxes (25% damage taken outside the stagger [PROPOSED, tune in playtest]). Hit volumes: `column` cylinder r 14, full height, active only while latched (non-parryable). The three expanding current rings and hot-carrier volleys are projectiles and FX with their own boxes. The well sweep is a rotating hit volume on `slab2` (box 96x10x24 sweeping at the slab's edge).

```json
{
  "schema": "hairline.rig/1",
  "id": "latchup",
  "view": "3d",
  "axes": "right-handed; x right, y up, z toward viewer; origin at arena floor centre under the tower",
  "size": [104, 132, 104],
  "palette": { "OUT": "#5a5240", "G_1": "#5a5240", "G_2": "#8e8466", "G_3": "#c8bc90", "S_1": "#2c3a70", "S_2": "#4c64a8", "S_3": "#7f9ad8", "S_4": "#bcd0f5", "L_1": "#6a1a6a", "L_2": "#c03ab0", "L_3": "#ff8ae8", "HOT": "#fff0c0", "TEAL": "#1d6a72", "FLASH": "#ffffff" },
  "params": [ { "id": "latch", "def": 0, "min": 0, "max": 1 }, { "id": "gain", "def": 0, "min": 0, "max": 1 }, { "id": "exposed", "def": 0, "min": 0, "max": 1 } ],
  "bones": [
    { "id": "root", "parent": null, "pos": [0, 0, 0], "len": 0 },
    { "id": "base", "parent": "root", "pos": [0, 0, 0], "len": 6, "dir": [0, 1, 0] },
    { "id": "slab1", "parent": "root", "pos": [0, 8, 0], "len": 26, "dir": [0, 1, 0], "lim3": { "y": [-100000, 100000] } },
    { "id": "slab2", "parent": "root", "pos": [0, 36, 0], "len": 26, "dir": [0, 1, 0], "lim3": { "y": [-100000, 100000] } },
    { "id": "slab3", "parent": "root", "pos": [0, 64, 0], "len": 26, "dir": [0, 1, 0], "lim3": { "y": [-100000, 100000] } },
    { "id": "slab4", "parent": "root", "pos": [0, 92, 0], "len": 26, "dir": [0, 1, 0], "lim3": { "y": [-100000, 100000] } },
    { "id": "cap", "parent": "root", "pos": [0, 120, 0], "len": 12, "dir": [0, 1, 0], "lim3": { "y": [-45, 45] } },
    { "id": "core", "parent": "root", "pos": [0, 6, 0], "len": 120, "dir": [0, 1, 0] },
    { "id": "gainRing", "parent": "root", "pos": [0, 70, 0], "len": 0 }
  ],
  "parts": [
    { "id": "base", "bone": "base", "prim": { "t": "box3", "size": [104, 6, 104], "r": 1 }, "at": [0, 3, 0], "mat": { "ramp": ["G_1", "G_2", "G_3"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit" },
    { "id": "core", "bone": "core", "prim": { "t": "cyl", "r": 8, "h": 120 }, "at": [0, 60, 0], "mat": { "ramp": ["L_1", "L_2", "L_3", "HOT"] }, "bevel": { "mode": "sdf", "px": 2 }, "emissive": { "slot": "L_3", "k": 0.2, "kLatch": 1.6, "light": { "color": "L_3", "radius": 80, "k": 0.7, "shadow": true } }, "outline": "none", "paramScale": "latch" },
    { "id": "slab1", "bone": "slab1", "prim": { "t": "box3", "size": [96, 26, 96], "r": 2 }, "at": [0, 13, 0], "mat": { "ramp": ["G_1", "G_2", "G_3"] }, "bevel": { "mode": "sdf", "px": 1.5 }, "outline": "inherit" },
    { "id": "slab2", "bone": "slab2", "prim": { "t": "box3", "size": [88, 26, 88], "r": 2 }, "at": [0, 13, 0], "mat": { "ramp": ["S_1", "S_2", "S_3", "S_4"] }, "bevel": { "mode": "sdf", "px": 1.5 }, "outline": "inherit" },
    { "id": "slab3", "bone": "slab3", "prim": { "t": "box3", "size": [80, 26, 80], "r": 2 }, "at": [0, 13, 0], "mat": { "ramp": ["G_2", "G_3"], "shift": 1 }, "bevel": { "mode": "sdf", "px": 1.5 }, "outline": "inherit" },
    { "id": "slab4", "bone": "slab4", "prim": { "t": "box3", "size": [72, 26, 72], "r": 2 }, "at": [0, 13, 0], "mat": { "ramp": ["S_1", "S_2", "S_3"], "shift": -1 }, "bevel": { "mode": "sdf", "px": 1.5 }, "outline": "inherit" },
    { "id": "vents", "bone": "slab1", "prim": { "t": "sdfunion", "k": 0, "items": [ { "t": "box3", "size": [3, 6, 3], "at": [48, 13, 0] }, { "t": "box3", "size": [3, 6, 3], "at": [-48, 13, 0] }, { "t": "box3", "size": [3, 6, 3], "at": [0, 13, 48] }, { "t": "box3", "size": [3, 6, 3], "at": [0, 13, -48] } ], "op": "subtract", "repeatBones": ["slab1", "slab2", "slab3", "slab4"] }, "mat": { "ramp": ["L_1", "L_3"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "L_3", "k": 0.3, "kLatch": 1.2 }, "outline": "none" },
    { "id": "cap", "bone": "cap", "prim": { "t": "box3", "size": [32, 12, 32], "r": 2 }, "at": [0, 6, 0], "mat": { "ramp": ["G_1", "G_2", "G_3"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit" },
    { "id": "capPort", "bone": "cap", "prim": { "t": "box3", "size": [6, 1, 3], "r": 0 }, "at": [0, 12, 0], "mat": { "ramp": ["L_3"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "L_3", "k": 1.0 }, "outline": "none" },
    { "id": "gainRing", "bone": "gainRing", "prim": { "t": "torus", "R": 60, "r": 1.5 }, "mat": { "ramp": ["TEAL", "L_2", "L_3"] }, "bevel": { "mode": "sdf", "px": 1 }, "emissive": { "slot": "L_3", "k": 0.6 }, "outline": "none", "paramScale": "gain" }
  ],
  "chains": [
    { "id": "slabYaw1", "kind": "spring", "root": "slab1", "n": 1, "stick": 0, "k": 40, "zeta": 1.0 },
    { "id": "slabYaw2", "kind": "spring", "root": "slab2", "n": 1, "stick": 0, "k": 40, "zeta": 1.0 },
    { "id": "slabYaw3", "kind": "spring", "root": "slab3", "n": 1, "stick": 0, "k": 40, "zeta": 1.0 },
    { "id": "slabYaw4", "kind": "spring", "root": "slab4", "n": 1, "stick": 0, "k": 40, "zeta": 1.0 }
  ],
  "boxes": {
    "hurt": [
      { "id": "core", "shape": "cyl", "bone": "core", "at": [0, 60, 0], "r": 8, "size": [120], "state": "exposed", "dmg": 1.0 },
      { "id": "armour", "shape": "cyl", "bone": "root", "at": [0, 66, 0], "r": 44, "size": [124], "state": "always", "dmg": 0.25 }
    ],
    "hit": [
      { "id": "column", "shape": "cyl", "bone": "core", "at": [0, 60, 0], "r": 14, "size": [120], "state": "latched", "dmg": 1, "parry": false },
      { "id": "sweep", "shape": "rect", "bone": "slab2", "at": [44, 13, 0], "size": [96, 10, 24], "state": "well_sweep", "dmg": 1 }
    ]
  },
  "clips": [
    { "id": "idle", "frames": 16, "fps": 12, "loop": true, "note": "slabs counter-rotate slowly" },
    { "id": "phase_change", "frames": 24, "fps": 30, "loop": false },
    { "id": "rings_windup", "frames": 12, "fps": 30, "loop": false, "note": "24 ticks; three expanding current rings follow" },
    { "id": "rings_release", "frames": 8, "fps": 30, "loop": false, "events": [{ "f": 2, "e": "spawn_ring" }, { "f": 4, "e": "spawn_ring" }, { "f": 6, "e": "spawn_ring" }] },
    { "id": "well_sweep", "frames": 30, "fps": 30, "loop": false, "events": [{ "f": 8, "e": "hit_on" }, { "f": 24, "e": "hit_off" }] },
    { "id": "volley", "frames": 20, "fps": 30, "loop": false, "events": [{ "f": 8, "e": "spawn_hot_carriers" }] },
    { "id": "latch_on", "frames": 24, "fps": 30, "loop": false, "events": [{ "f": 12, "e": "column_on" }] },
    { "id": "latch_hold", "frames": 8, "fps": 12, "loop": true },
    { "id": "stagger_in", "frames": 12, "fps": 30, "loop": false, "note": "after a power cycle; core exposed" },
    { "id": "stagger_loop", "frames": 8, "fps": 12, "loop": true, "note": "lasts 4 s (Bible)" },
    { "id": "stagger_out", "frames": 12, "fps": 30, "loop": false },
    { "id": "hurt", "frames": 4, "fps": 30, "loop": false },
    { "id": "die", "frames": 60, "fps": 30, "loop": false, "note": "slabs fall away one by one; column fades" }
  ]
}
```

## 7. Engine checks the data must pass

Run by the rig loader and the rig viewer tool:
1. Every `parent` exists and the bone list is in parent-first order.
2. Hero side: the rest-pose silhouette is 20 px wide and 34 px tall, each within 1 px (30 body + 4 antenna). Hero top: 20 px across the aim at rest, lean at most 3 px. Hero 3D: 24 px wide within 1 px. (Audit A2. The old 12 x 24 check is void.)
3. Every colour is in the palette block, and each palette is a subset of the biome palette plus the shared 16 (`ART_DIRECTION.md` never-do 4). The E3 and boss colours come from the B2 and B3 lists above.
4. No pose in a clip leaves `lim` or `lim3`.
5. Hero silhouette test: at a quarter of its size the hero reads as a cream block with a cyan bar and one amber pixel on top. No enemy passes that test. The hero has a visor panel at least 8 px wide, two arms and two legs, and no part named `pack` or `pad*` (audit A3).
6. Enemy silhouette test: no enemy has a bounding-box fill above 85% with straight edges, and none has an antenna.
7. Loop check: for each `loop: true` clip, the last pose matches the first within 1 degree per joint (`physics-animation.md` 11).
8. Compare tool: draw each rig at rest beside the crop of its locked reference (`refs/locked/hero_sheet.jpg` left figure for the side rig, front figure for the 3D rig; the enemy and boss sheets for the others), scaled to the rig size, and report IoU. A target of 0.8 or more for the silhouette is a starting value [PROPOSED].
10. Dither check (audit A4): in the rest pose under one light, no part has more than a quarter of its pixels alternating in a checker. Shading is flat steps.
9. Draw-order check: `z` values unique per rig in side and top views.

## 8. Open questions for the lead

1. Frames vs ticks for enemy wind-ups (section 5): read as 60 Hz ticks. Confirm.
2. Closed: the boss is four slabs (Bible and the locked `boss_latchup.jpg`). F1 is superseded.
3. E3 colour: magenta (Bible) or violet (B2 palette). This file uses violet.
4. The hero's 6 px legs cannot keep up with the run speed without foot sliding. The run is a shuffle with body bob (section 4.3). Confirm after the hero rebuild.
7. The amber antenna tip is not on the locked sheet (the sheet's pipe is copper to the end). It is audit decision A3. Confirm with the user if the look pass reads wrong.
5. Top-down facing index set: 8 facings from aim. Walk direction does not affect it. Confirm.
6. Weapon hit boxes are not defined here. They belong in the weapon spec.
