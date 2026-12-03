# Hairline: rigs (skeleton and part spec)

Read `BRIEF.md` first. Sizes come from `ART_DIRECTION.md` section 2. Looks come from `BIBLE.md` sections 6, 9 and 10 and the F1 stand-in sheets in `refs/generated/mockups/` (`hero-side-sheet.png`, `hero-topdown-3d.png`, `enemies-and-boss.png`). Motion rules come from `research/physics-animation.md`.

Scope: hero (3 rigs), E1 to E4 (one rig each), boss Latch-Up (one rig). No bitmap sprites. Every body is drawn live from the parts below.

## 0. Honest status of the numbers

- Bone lengths, box sizes, limits and frame counts are **design values for Hairline [L]**. No real machine has these. Do not show them in the codex as physics.
- The hero sizes (12 px wide, 24 px tall with antenna, hitbox 12x18, top-down circle r 4) are fixed by `ART_DIRECTION.md`.
- Physical meaning of parts (visor = sensor aperture, antenna = control link to the fab, pad feet = surface-force adhesion) is from `BIBLE.md` section 6 [B].
- F1 is a script mockup, not AI art. It fixes size, palette and outline only. The rigs below must match it, and the reference-compare tool (IoU) will test that.
- Two mismatches found, left for the lead to decide:
  1. `BIBLE.md` says the boss is a four-slab stack. The F1 mockup draws six slabs. This file follows the Bible (four slabs, P N P N).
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
- Materials: `ramp` lists palette slots from dark to light. The shader picks a step from the lit normal. 3 steps for small parts, 4 for large ones (`ART_DIRECTION.md` 6).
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

Shared by all three hero rigs: the same bone names where a bone exists in the view, the same part names, and the same palette slots.

### 4.1 Shared palette slots

| Slot | Hex | Use |
|---|---|---|
| OUT | `#1a1220` | outline |
| SHELL_L | `#f2e6d0` | shell light |
| SHELL_M | `#c9b79a` | shell mid |
| SHELL_D | `#6e5f52` | shell dark, seams, pads |
| VISOR | `#5ff3ff` | visor slit |
| VISOR_C | `#e8ffff` | visor hot core |
| ANT | `#ffb23d` | antenna tip |
| ANT_C | `#fff3c8` | antenna tip core |
| FLASH | `#ffffff` | hit flash |

All nine are in the shared 16 of `ART_DIRECTION.md`. The hero shell ramp is `[SHELL_D, SHELL_M, SHELL_L]`. The hero never gets biome colours.

### 4.2 Shared bone names

`root`, `hip`, `torso`, `head`, `antenna`, `pack`, `shoulderN`, `upperArmN`, `foreArmN`, `thighN`, `shinN`, `footN`. `N` is `L` or `R` (side view: `N` = `near` or `far`; top view: left and right of aim). `weaponMount` is a mount on `foreArmR`. Top view adds four pad bones.

### 4.3 Side rig (`hero_side`)

Silhouette: 12 wide, 20 body, 4 antenna = 24 tall. Pad feet are 1 px high at the bottom (the F1 sheet shows four dark pads under the shell).

Vertical stack (y up, feet at 0): pads 0 to 1, shins 1 to 3, thighs 3 to 5, hip at 5, torso 5 to 12, head 12 to 20, antenna 20 to 24.

Bone lengths (px): torso 7, head 8, antenna 4 (4 verlet points of 1 px), thigh 2, shin 2, foot 3, upper arm 3, fore arm 3.

Joint limits (degrees from rest):

| Bone | Limit | Why |
|---|---|---|
| hip | none; translates in y by -2 to +1 for bob and crouch | carrier body |
| torso | -12 to 12 | lean |
| head | -15 to 15 | look and lag |
| thigh | -50 to 50 | stride (rest points down) |
| shin | -80 to 0 with `bend` +1 (knee back) | two-bone IK |
| foot | -35 to 35 | pad tilt on slopes |
| shoulder / upperArm | -170 to 170 | swing |
| foreArm | 0 to 140 | elbow |
| antenna | verlet, no limit | secondary |

Arms are stowed inside the shell in idle (`when:"armed"`). They slide out of shoulder slots for attacks and skills. This keeps the 12 px silhouette clean for the 6x6 readability rule.

Feet: legs use two-bone IK from `hip` to a foot target (foot planting on slopes). Run speed is 135 px/s [PROPOSED, `physics-animation.md` 13]. A 4 px leg cannot cover 17 px per step without sliding. The run clip therefore lifts the pads and skitters (6-frame cycle at 24 fps, 33.75 px per cycle at 135 px/s). Foot sliding in stance is accepted. Game license: pad-grip carriers glide on the surface. Say it in the codex.

Parts (sizes in px, `at` in the bone frame):

| Part | Bone | Primitive | Size | Ramp | z | Bevel | Notes |
|---|---|---|---|---|---|---|---|
| padFar x2 | footFar | ellipse 2x1 each at toe and heel | 2x1 | SHELL_D | 1 | flat | 2 of the 4 pads |
| shinFar | shinFar | capsule r 0.75 | len 2 | SHELL_D | 2 | sdf 1 | dark |
| thighFar | thighFar | capsule r 1 | len 2 | SHELL_D | 3 | sdf 1 | |
| armFar | upperArmR/foreArmR | capsule r 1 | 3 + 3 | SHELL_M | 4 | sdf 1 | `armed` only |
| pack | pack | rbox | 4x8, r 1 | SHELL_D, SHELL_M | 5 | edge 1 | behind the torso, fab kit |
| torso | torso | rbox | 11x7, r 1.5 | SHELL_D, SHELL_M, SHELL_L | 6 | edge 1 | |
| padNear x2 | footNear | ellipse 2x1 | 2x1 | SHELL_D | 7 | flat | |
| shinNear | shinNear | capsule r 0.75 | len 2 | SHELL_M | 8 | sdf 1 | |
| thighNear | thighNear | capsule r 1 | len 2 | SHELL_M | 9 | sdf 1 | |
| head | head | rbox | 12x8, r 2 | SHELL_D, SHELL_M, SHELL_L | 10 | edge 1 | rounded square block |
| seam | head | rbox | 12x1 at y 0 | SHELL_D | 11 | flat | head to torso seam |
| visor | head | rbox | 6x2, r 0.5 at (2.5, 3.5) | VISOR | 12 | flat | emissive |
| visorCore | head | rbox | 2x1 at (4.5, 3.5) | VISOR_C | 13 | flat | emissive hot core |
| antenna | antenna | capsule r 0.5 | 4 | SHELL_D | 14 | flat | verlet chain, 1 px wide |
| tip | antenna (end point) | ellipse 2x2 | 2x2 | ANT, ANT_C | 15 | flat | emissive |
| armNear | upperArmL/foreArmL | capsule r 1 | 3 + 3 | SHELL_M, SHELL_L | 16 | sdf 1 | `armed` only |

Emissive: `visor` (k 1.0), `visorCore` (k 1.5), `tip` (k 1.0, point light colour ANT, radius 6 px, no shadow). The visor light is a faint cyan, radius 8, k 0.4.

Secondary parts:
- Antenna: verlet, 4 points, stick 1 px, K = 4, damping 0.985, gravity 0.4 of body gravity (`physics-animation.md` 5, 13). Root pinned to the `head` top. Tip lags during runs. A spring fallback (k 200, ratio 0.6) is used on the lowest quality step.
- Pack: spring on its angle, k 200, ratio 0.6, range +-6 degrees, driven by body acceleration.
- Head: spring lag, k 200, ratio 0.6.

Hurt and hit boxes (side):
- Hurt: rect 12x18, bottom at y 0, centred (matches the `ART_DIRECTION.md` hitbox). The antenna and the top 2 px of the head are outside it on purpose.
- Hurt, roll and crouch: rect 12x10, bottom at y 0. During roll i-frames (ticks 3 to 15 of 24 [PROPOSED]) the hurt box is disabled.
- Hit: none on the body. Weapon boxes anchor at `weaponMount`.

```json
{
  "schema": "hairline.rig/1",
  "id": "hero_side",
  "view": "side",
  "axes": "x forward, y up, origin at feet centre",
  "size": [12, 24],
  "palette": { "OUT": "#1a1220", "SHELL_L": "#f2e6d0", "SHELL_M": "#c9b79a", "SHELL_D": "#6e5f52", "VISOR": "#5ff3ff", "VISOR_C": "#e8ffff", "ANT": "#ffb23d", "ANT_C": "#fff3c8", "FLASH": "#ffffff" },
  "params": [ { "id": "armed", "def": 0, "min": 0, "max": 1 }, { "id": "squashX", "def": 1, "min": 0.6, "max": 1.4 }, { "id": "squashY", "def": 1, "min": 0.6, "max": 1.4 } ],
  "bones": [
    { "id": "root", "parent": null, "pos": [0, 0], "len": 0 },
    { "id": "hip", "parent": "root", "pos": [0, 5], "len": 0 },
    { "id": "torso", "parent": "hip", "pos": [0, 0], "len": 7, "dir": [0, 1], "lim": [-12, 12] },
    { "id": "head", "parent": "torso", "pos": [0, 7], "len": 8, "dir": [0, 1], "lim": [-15, 15] },
    { "id": "antenna", "parent": "head", "pos": [0, 8], "len": 4, "dir": [0, 1], "lim": [-40, 40] },
    { "id": "pack", "parent": "torso", "pos": [-5, 3], "len": 8, "dir": [0, 1], "lim": [-6, 6] },
    { "id": "thighNear", "parent": "hip", "pos": [-2, 0], "len": 2, "dir": [0, -1], "lim": [-50, 50], "ik": "two-bone", "bend": 1 },
    { "id": "shinNear", "parent": "thighNear", "pos": [0, -2], "len": 2, "dir": [0, -1], "lim": [-80, 0] },
    { "id": "footNear", "parent": "shinNear", "pos": [0, -2], "len": 3, "dir": [1, 0], "lim": [-35, 35] },
    { "id": "thighFar", "parent": "hip", "pos": [2, 0], "len": 2, "dir": [0, -1], "lim": [-50, 50], "ik": "two-bone", "bend": 1 },
    { "id": "shinFar", "parent": "thighFar", "pos": [0, -2], "len": 2, "dir": [0, -1], "lim": [-80, 0] },
    { "id": "footFar", "parent": "shinFar", "pos": [0, -2], "len": 3, "dir": [1, 0], "lim": [-35, 35] },
    { "id": "upperArmL", "parent": "torso", "pos": [1, 6], "len": 3, "dir": [0, -1], "lim": [-170, 170] },
    { "id": "foreArmL", "parent": "upperArmL", "pos": [0, -3], "len": 3, "dir": [0, -1], "lim": [0, 140] },
    { "id": "upperArmR", "parent": "torso", "pos": [-1, 6], "len": 3, "dir": [0, -1], "lim": [-170, 170] },
    { "id": "foreArmR", "parent": "upperArmR", "pos": [0, -3], "len": 3, "dir": [0, -1], "lim": [0, 140], "mount": "weaponMount" }
  ],
  "parts": [
    { "id": "padFar", "bone": "footFar", "prim": { "t": "ellipse", "r": [1, 0.5], "copies": [[0.5, -0.5], [2.5, -0.5]] }, "z": 1, "mat": { "ramp": ["SHELL_D"] }, "bevel": { "mode": "flat" }, "outline": "inherit" },
    { "id": "shinFar", "bone": "shinFar", "prim": { "t": "capsule", "a": [0, 0], "b": [0, -2], "r": 0.75 }, "z": 2, "mat": { "ramp": ["SHELL_D"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit" },
    { "id": "thighFar", "bone": "thighFar", "prim": { "t": "capsule", "a": [0, 0], "b": [0, -2], "r": 1 }, "z": 3, "mat": { "ramp": ["SHELL_D"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit" },
    { "id": "armFar", "bone": "upperArmR", "prim": { "t": "capsule", "a": [0, 0], "b": [0, -3], "r": 1 }, "z": 4, "mat": { "ramp": ["SHELL_D", "SHELL_M"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit", "when": "armed" },
    { "id": "pack", "bone": "pack", "prim": { "t": "rbox", "size": [4, 8], "r": 1 }, "at": [0, 4], "z": 5, "mat": { "ramp": ["SHELL_D", "SHELL_M"] }, "bevel": { "mode": "edge", "px": 1 }, "outline": "inherit" },
    { "id": "torso", "bone": "torso", "prim": { "t": "rbox", "size": [11, 7], "r": 1.5 }, "at": [0, 3.5], "z": 6, "mat": { "ramp": ["SHELL_D", "SHELL_M", "SHELL_L"] }, "bevel": { "mode": "edge", "px": 1 }, "outline": "inherit" },
    { "id": "padNear", "bone": "footNear", "prim": { "t": "ellipse", "r": [1, 0.5], "copies": [[0.5, -0.5], [2.5, -0.5]] }, "z": 7, "mat": { "ramp": ["SHELL_D"] }, "bevel": { "mode": "flat" }, "outline": "inherit" },
    { "id": "shinNear", "bone": "shinNear", "prim": { "t": "capsule", "a": [0, 0], "b": [0, -2], "r": 0.75 }, "z": 8, "mat": { "ramp": ["SHELL_D", "SHELL_M"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit" },
    { "id": "thighNear", "bone": "thighNear", "prim": { "t": "capsule", "a": [0, 0], "b": [0, -2], "r": 1 }, "z": 9, "mat": { "ramp": ["SHELL_D", "SHELL_M"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit" },
    { "id": "head", "bone": "head", "prim": { "t": "rbox", "size": [12, 8], "r": 2 }, "at": [0, 4], "z": 10, "mat": { "ramp": ["SHELL_D", "SHELL_M", "SHELL_L"] }, "bevel": { "mode": "edge", "px": 1 }, "outline": "inherit" },
    { "id": "seam", "bone": "head", "prim": { "t": "rbox", "size": [11, 1], "r": 0 }, "at": [0, 0.5], "z": 11, "mat": { "ramp": ["SHELL_D"] }, "bevel": { "mode": "flat" }, "outline": "none" },
    { "id": "visor", "bone": "head", "prim": { "t": "rbox", "size": [6, 2], "r": 0.5 }, "at": [2.5, 4.5], "z": 12, "mat": { "ramp": ["VISOR"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "VISOR", "k": 1.0, "light": { "color": "VISOR", "radius": 8, "k": 0.4, "shadow": false } }, "outline": "none" },
    { "id": "visorCore", "bone": "head", "prim": { "t": "rbox", "size": [2, 1], "r": 0 }, "at": [4.5, 4.5], "z": 13, "mat": { "ramp": ["VISOR_C"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "VISOR_C", "k": 1.5 }, "outline": "none" },
    { "id": "antenna", "bone": "antenna", "prim": { "t": "capsule", "a": [0, 0], "b": [0, 2], "r": 0.5 }, "z": 14, "mat": { "ramp": ["SHELL_D"] }, "bevel": { "mode": "flat" }, "outline": "inherit" },
    { "id": "tip", "bone": "antenna", "prim": { "t": "ellipse", "r": [1, 1] }, "at": [0, 3], "z": 15, "mat": { "ramp": ["ANT", "ANT_C"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "ANT", "k": 1.0, "light": { "color": "ANT", "radius": 6, "k": 0.5, "shadow": false } }, "outline": "none" },
    { "id": "armNear", "bone": "upperArmL", "prim": { "t": "capsule", "a": [0, 0], "b": [0, -3], "r": 1 }, "z": 16, "mat": { "ramp": ["SHELL_D", "SHELL_M", "SHELL_L"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit", "when": "armed" }
  ],
  "chains": [
    { "id": "antennaChain", "kind": "verlet", "root": "antenna", "n": 4, "stick": 1, "iters": 4, "damp": 0.985, "gravity": 0.4, "parts": ["antenna", "tip"] },
    { "id": "packLag", "kind": "spring", "root": "pack", "n": 1, "stick": 0, "k": 200, "zeta": 0.6 },
    { "id": "headLag", "kind": "spring", "root": "head", "n": 1, "stick": 0, "k": 200, "zeta": 0.6 }
  ],
  "boxes": {
    "hurt": [
      { "id": "stand", "shape": "rect", "bone": "root", "at": [0, 9], "size": [12, 18], "state": "always" },
      { "id": "low", "shape": "rect", "bone": "root", "at": [0, 5], "size": [12, 10], "state": "roll" }
    ],
    "hit": []
  },
  "clips": [
    { "id": "idle", "frames": 8, "fps": 12, "loop": true },
    { "id": "run", "frames": 6, "fps": 24, "loop": true, "events": [{ "f": 0, "e": "step" }, { "f": 3, "e": "step" }] },
    { "id": "run_start", "frames": 3, "fps": 24, "loop": false },
    { "id": "run_stop", "frames": 3, "fps": 24, "loop": false },
    { "id": "jump_up", "frames": 3, "fps": 12, "loop": false },
    { "id": "jump_apex", "frames": 2, "fps": 12, "loop": true },
    { "id": "fall", "frames": 2, "fps": 12, "loop": true },
    { "id": "land", "frames": 4, "fps": 30, "loop": false, "events": [{ "f": 0, "e": "dust" }] },
    { "id": "air_hop", "frames": 6, "fps": 30, "loop": false },
    { "id": "roll", "frames": 12, "fps": 30, "loop": false, "events": [{ "f": 2, "e": "iframes_on" }, { "f": 7, "e": "iframes_off" }] },
    { "id": "attack1", "frames": 10, "fps": 30, "loop": false, "events": [{ "f": 3, "e": "hit_on" }, { "f": 6, "e": "hit_off" }, { "f": 7, "e": "cancel_window" }] },
    { "id": "attack2", "frames": 10, "fps": 30, "loop": false, "events": [{ "f": 3, "e": "hit_on" }, { "f": 6, "e": "hit_off" }, { "f": 7, "e": "cancel_window" }] },
    { "id": "attack3", "frames": 14, "fps": 30, "loop": false, "events": [{ "f": 5, "e": "hit_on" }, { "f": 9, "e": "hit_off" }] },
    { "id": "parry", "frames": 8, "fps": 30, "loop": false, "events": [{ "f": 1, "e": "parry_on" }, { "f": 5, "e": "parry_off" }] },
    { "id": "skill_cast", "frames": 12, "fps": 30, "loop": false },
    { "id": "wall_cling", "frames": 2, "fps": 12, "loop": true, "note": "needs the wall-cling ability" },
    { "id": "hurt", "frames": 6, "fps": 30, "loop": false },
    { "id": "die", "frames": 14, "fps": 24, "loop": false, "note": "carrier is scrapped; parts scatter as debris" },
    { "id": "print_in", "frames": 12, "fps": 24, "loop": false, "note": "carrier prints in at a port, built line by line" }
  ]
}
```

### 4.4 Top-down rig (`hero_top`)

Footprint 12x12 plus a 2 px lean for height. Parts keep the side-rig names where they exist (`torso`, `head`, `pack`, `antenna`, `foot*`, arms).

Height rule: screen offset = `-z * 0.33` px on screen y (so z 6 gives about 2 px). This is the "2 px lean" of `ART_DIRECTION.md` section 2. Heights (z): pads 0, torso 3, pack 4, arms 4, head 6, antenna base 6, tip 8.

Facings: 8, set by aim. Index 0 is east, then clockwise on screen: E, SE, S, SW, W, NW, N, NE. The rig is built in the aim-local frame and rotated by 45 degrees times the index. Walk direction does not set the facing; aim does. Legs are four pads at the corners of the 12x12 footprint. They peek out from under the 10x10 shell. They shuffle (skitter in and out by 1 px) in the walk clip.

How parts read from above (it is a plan view):
- `torso`: 10x10 rounded box, the top of the shell.
- `head`: 8x8 rounded box on top, shifted 0.5 px forward. It carries the visor slit on its forward edge. The slit is 6x2 when it faces N or S, 2x6 when it faces E or W, and a 3-step staircase on diagonals (the SDF rotation handles it).
- `pack`: 4x8 box on the rear half, z 4. It shows above the torso edge when the hero faces away from the camera (N, NE, NW), and hides under the head when it faces S.
- `antenna`: a 2x2 amber dot with glow, drawn last, at the head centre, z 8. It moves on screen only by the lean and the verlet lag. The verlet chain here is a 2-point lag (the dot lags 0 to 1 px opposite to the motion).

Palette: the same nine slots as 4.1.

Joint limits: `torso` yaw -30 to 30 (twist toward the aim), `head` yaw -45 to 45, arms as in the side rig (swing in the ground plane, the `rot` unit is yaw), pads translate 0 to 1 px.

Hurt: circle r 4 at the centre. Roll: same circle, disabled during i-frames. Hit: none on the body.

```json
{
  "schema": "hairline.rig/1",
  "id": "hero_top",
  "view": "top",
  "axes": "aim-local: +x forward, +y right, z up; rig turned to 8 facings",
  "size": [12, 14],
  "facings": 8,
  "palette": { "OUT": "#1a1220", "SHELL_L": "#f2e6d0", "SHELL_M": "#c9b79a", "SHELL_D": "#6e5f52", "VISOR": "#5ff3ff", "VISOR_C": "#e8ffff", "ANT": "#ffb23d", "ANT_C": "#fff3c8", "FLASH": "#ffffff" },
  "params": [ { "id": "armed", "def": 0, "min": 0, "max": 1 }, { "id": "leanPx", "def": 0.33, "min": 0, "max": 0.5 } ],
  "bones": [
    { "id": "root", "parent": null, "pos": [0, 0, 0], "len": 0 },
    { "id": "hip", "parent": "root", "pos": [0, 0, 0], "len": 0 },
    { "id": "torso", "parent": "hip", "pos": [0, 0, 3], "len": 0, "lim": [-30, 30] },
    { "id": "head", "parent": "torso", "pos": [0.5, 0, 3], "len": 0, "lim": [-45, 45] },
    { "id": "antenna", "parent": "head", "pos": [0, 0, 2], "len": 2, "dir": [0, 0, 1] },
    { "id": "pack", "parent": "torso", "pos": [-3.5, 0, 1], "len": 0, "lim": [-6, 6] },
    { "id": "footFL", "parent": "root", "pos": [5, -5, 0], "len": 0, "lim": [0, 1] },
    { "id": "footFR", "parent": "root", "pos": [5, 5, 0], "len": 0, "lim": [0, 1] },
    { "id": "footBL", "parent": "root", "pos": [-5, -5, 0], "len": 0, "lim": [0, 1] },
    { "id": "footBR", "parent": "root", "pos": [-5, 5, 0], "len": 0, "lim": [0, 1] },
    { "id": "upperArmL", "parent": "torso", "pos": [1, -5, 1], "len": 3, "dir": [1, 0, 0], "lim": [-170, 170] },
    { "id": "foreArmL", "parent": "upperArmL", "pos": [3, 0, 0], "len": 3, "dir": [1, 0, 0], "lim": [0, 140] },
    { "id": "upperArmR", "parent": "torso", "pos": [1, 5, 1], "len": 3, "dir": [1, 0, 0], "lim": [-170, 170] },
    { "id": "foreArmR", "parent": "upperArmR", "pos": [3, 0, 0], "len": 3, "dir": [1, 0, 0], "lim": [0, 140], "mount": "weaponMount" }
  ],
  "parts": [
    { "id": "padFL", "bone": "footFL", "prim": { "t": "rbox", "size": [2, 2], "r": 0.5 }, "z": 0, "mat": { "ramp": ["SHELL_D"] }, "bevel": { "mode": "flat" }, "outline": "inherit" },
    { "id": "padFR", "bone": "footFR", "prim": { "t": "rbox", "size": [2, 2], "r": 0.5 }, "z": 0, "mat": { "ramp": ["SHELL_D"] }, "bevel": { "mode": "flat" }, "outline": "inherit" },
    { "id": "padBL", "bone": "footBL", "prim": { "t": "rbox", "size": [2, 2], "r": 0.5 }, "z": 0, "mat": { "ramp": ["SHELL_D"] }, "bevel": { "mode": "flat" }, "outline": "inherit" },
    { "id": "padBR", "bone": "footBR", "prim": { "t": "rbox", "size": [2, 2], "r": 0.5 }, "z": 0, "mat": { "ramp": ["SHELL_D"] }, "bevel": { "mode": "flat" }, "outline": "inherit" },
    { "id": "torso", "bone": "torso", "prim": { "t": "rbox", "size": [10, 10], "r": 2 }, "z": 3, "mat": { "ramp": ["SHELL_D", "SHELL_M", "SHELL_L"] }, "bevel": { "mode": "edge", "px": 1 }, "outline": "inherit" },
    { "id": "pack", "bone": "pack", "prim": { "t": "rbox", "size": [4, 8], "r": 1 }, "z": 4, "mat": { "ramp": ["SHELL_D", "SHELL_M"] }, "bevel": { "mode": "edge", "px": 1 }, "outline": "inherit" },
    { "id": "armL", "bone": "upperArmL", "prim": { "t": "capsule", "a": [0, 0], "b": [6, 0], "r": 1 }, "z": 4, "mat": { "ramp": ["SHELL_D", "SHELL_M"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit", "when": "armed" },
    { "id": "armR", "bone": "upperArmR", "prim": { "t": "capsule", "a": [0, 0], "b": [6, 0], "r": 1 }, "z": 4, "mat": { "ramp": ["SHELL_D", "SHELL_M", "SHELL_L"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit", "when": "armed" },
    { "id": "head", "bone": "head", "prim": { "t": "rbox", "size": [8, 8], "r": 2 }, "z": 6, "mat": { "ramp": ["SHELL_D", "SHELL_M", "SHELL_L"] }, "bevel": { "mode": "edge", "px": 1 }, "outline": "inherit" },
    { "id": "visor", "bone": "head", "prim": { "t": "rbox", "size": [2, 6], "r": 0.5 }, "at": [3, 0], "z": 7, "mat": { "ramp": ["VISOR"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "VISOR", "k": 1.0, "light": { "color": "VISOR", "radius": 8, "k": 0.4, "shadow": false } }, "outline": "none" },
    { "id": "visorCore", "bone": "head", "prim": { "t": "rbox", "size": [1, 2], "r": 0 }, "at": [3.5, 0], "z": 8, "mat": { "ramp": ["VISOR_C"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "VISOR_C", "k": 1.5 }, "outline": "none" },
    { "id": "tip", "bone": "antenna", "prim": { "t": "ellipse", "r": [1, 1] }, "z": 9, "mat": { "ramp": ["ANT", "ANT_C"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "ANT", "k": 1.0, "light": { "color": "ANT", "radius": 6, "k": 0.5, "shadow": false } }, "outline": "none" }
  ],
  "chains": [
    { "id": "tipLag", "kind": "spring", "root": "antenna", "n": 1, "stick": 0, "k": 200, "zeta": 0.6 },
    { "id": "packLag", "kind": "spring", "root": "pack", "n": 1, "stick": 0, "k": 200, "zeta": 0.6 }
  ],
  "boxes": {
    "hurt": [ { "id": "body", "shape": "circle", "bone": "root", "at": [0, 0], "r": 4, "state": "always" } ],
    "hit": []
  },
  "clips": [
    { "id": "idle", "frames": 6, "fps": 12, "loop": true },
    { "id": "walk", "frames": 6, "fps": 24, "loop": true, "events": [{ "f": 0, "e": "step" }, { "f": 3, "e": "step" }] },
    { "id": "roll", "frames": 12, "fps": 30, "loop": false, "events": [{ "f": 2, "e": "iframes_on" }, { "f": 7, "e": "iframes_off" }] },
    { "id": "attack1", "frames": 10, "fps": 30, "loop": false, "events": [{ "f": 3, "e": "hit_on" }, { "f": 6, "e": "hit_off" }, { "f": 7, "e": "cancel_window" }] },
    { "id": "attack2", "frames": 10, "fps": 30, "loop": false, "events": [{ "f": 3, "e": "hit_on" }, { "f": 6, "e": "hit_off" }, { "f": 7, "e": "cancel_window" }] },
    { "id": "attack3", "frames": 14, "fps": 30, "loop": false, "events": [{ "f": 5, "e": "hit_on" }, { "f": 9, "e": "hit_off" }] },
    { "id": "parry", "frames": 8, "fps": 30, "loop": false, "events": [{ "f": 1, "e": "parry_on" }, { "f": 5, "e": "parry_off" }] },
    { "id": "skill_cast", "frames": 12, "fps": 30, "loop": false },
    { "id": "hurt", "frames": 6, "fps": 30, "loop": false },
    { "id": "die", "frames": 14, "fps": 24, "loop": false },
    { "id": "print_in", "frames": 12, "fps": 24, "loop": false }
  ]
}
```

Facing table (data the engine derives; shown for review):

| Index | Facing | Visor slit | Pack | Notes |
|---|---|---|---|---|
| 0 | E | 2x6 at right edge of head | left of torso, shows | |
| 1 | SE | 3-step diagonal, lower right | upper left | |
| 2 | S | 6x2 at bottom edge | hidden under head | camera sees the face |
| 3 | SW | diagonal, lower left | upper right | |
| 4 | W | 2x6 at left edge | right of torso | |
| 5 | NW | not visible (slit faces away) | lower right, shows | rim light only |
| 6 | N | not visible | lower edge, shows | |
| 7 | NE | not visible | lower left, shows | |

For N, NW and NE the slit is on the far edge of the head and is hidden by the head's own top. The visor light still casts a small cyan pool forward on the floor, so the aim reads. This follows plan-view rules in `research/topdown-view.md` (not re-checked here).

### 4.5 3D rig (`hero_3d`)

About 14 px wide with arm sleeves, 12 px with arms stowed. 24 px tall. The parts match the side rig, now as low-poly rounded boxes. Rendering uses the same low-res target, orthographic camera, no MSAA, outline from depth and normal jumps, world-space dither (`ART_DIRECTION.md` 4).

Bones: as the side rig, plus `pelvis` (hip), `spine` is the `torso`. Each leg has `thigh`, `shin`, `foot`. Each arm has `shoulder`, `upperArm`, `foreArm`. 3D limits use three axes (`lim3`): hinge limits as in the side rig about x, plus a yaw (y) and roll (z) for the hips and shoulders.

Parts and sizes (x by y by z, in px):

| Part | Bone | Primitive | Size | Ramp |
|---|---|---|---|---|
| pads x4 | foot* | box3 r 0.4 | 2x1x2 | SHELL_D |
| shin x2 | shin* | capsule3 r 0.75 | len 2 | SHELL_D, SHELL_M |
| thigh x2 | thigh* | capsule3 r 1 | len 2 | SHELL_D, SHELL_M |
| torso | torso | box3 r 1 | 10x7x8 | SHELL_D, SHELL_M, SHELL_L |
| sleeves x2 | shoulder* | box3 r 0.5 | 1x4x4 at x +-6.5 | SHELL_M |
| pack | pack | box3 r 1 | 6x8x3 at z +5.5 | SHELL_D, SHELL_M |
| head | head | box3 r 2 | 10x8x8 | SHELL_D, SHELL_M, SHELL_L |
| visor | head | box3 r 0.3 | 6x2x1 at z -4 (front face) | VISOR (emissive) |
| visorCore | head | box3 | 2x1x1 at z -4.2 | VISOR_C (emissive) |
| antenna | antenna | capsule3 r 0.5 | len 4 | SHELL_D |
| tip | antenna end | sphere r 1 | | ANT, ANT_C (emissive + light) |
| arms x2 | upperArm*, foreArm* | capsule3 r 1 | 3 + 3 | SHELL_M, SHELL_L (`armed` only) |

Normals come from the rounded-box SDF gradient (`bevel.mode: "sdf"`, `px` 1). The visor is a flat emissive face, not a hole. Hurt: capsule r 4, height 16 (from y 2 to y 18), centred on the root axis. Roll: capsule r 4, height 8; disabled during i-frames.

Secondary: antenna verlet in 3D (4 points, stick 1, K 4, damping 0.985), pack and head springs as in the side rig.

```json
{
  "schema": "hairline.rig/1",
  "id": "hero_3d",
  "view": "3d",
  "axes": "right-handed; x right, y up, z toward viewer; model faces -z; origin at feet centre",
  "size": [14, 24, 8],
  "palette": { "OUT": "#1a1220", "SHELL_L": "#f2e6d0", "SHELL_M": "#c9b79a", "SHELL_D": "#6e5f52", "VISOR": "#5ff3ff", "VISOR_C": "#e8ffff", "ANT": "#ffb23d", "ANT_C": "#fff3c8", "FLASH": "#ffffff" },
  "params": [ { "id": "armed", "def": 0, "min": 0, "max": 1 } ],
  "bones": [
    { "id": "root", "parent": null, "pos": [0, 0, 0], "len": 0 },
    { "id": "hip", "parent": "root", "pos": [0, 5, 0], "len": 0 },
    { "id": "torso", "parent": "hip", "pos": [0, 0, 0], "len": 7, "dir": [0, 1, 0], "lim3": { "x": [-12, 12], "y": [-30, 30], "z": [-12, 12] } },
    { "id": "head", "parent": "torso", "pos": [0, 7, 0], "len": 8, "dir": [0, 1, 0], "lim3": { "x": [-15, 15], "y": [-60, 60], "z": [-10, 10] } },
    { "id": "antenna", "parent": "head", "pos": [0, 8, 0], "len": 4, "dir": [0, 1, 0], "lim3": { "x": [-40, 40], "z": [-40, 40] } },
    { "id": "pack", "parent": "torso", "pos": [0, 3, 5.5], "len": 8, "dir": [0, 1, 0], "lim3": { "x": [-6, 6] } },
    { "id": "thighL", "parent": "hip", "pos": [-2.5, 0, 0], "len": 2, "dir": [0, -1, 0], "lim3": { "x": [-50, 50], "y": [-20, 20], "z": [-15, 15] }, "ik": "two-bone", "bend": 1 },
    { "id": "shinL", "parent": "thighL", "pos": [0, -2, 0], "len": 2, "dir": [0, -1, 0], "lim3": { "x": [-80, 0] } },
    { "id": "footL", "parent": "shinL", "pos": [0, -2, 0], "len": 3, "dir": [0, 0, -1], "lim3": { "x": [-35, 35] } },
    { "id": "thighR", "parent": "hip", "pos": [2.5, 0, 0], "len": 2, "dir": [0, -1, 0], "lim3": { "x": [-50, 50], "y": [-20, 20], "z": [-15, 15] }, "ik": "two-bone", "bend": 1 },
    { "id": "shinR", "parent": "thighR", "pos": [0, -2, 0], "len": 2, "dir": [0, -1, 0], "lim3": { "x": [-80, 0] } },
    { "id": "footR", "parent": "shinR", "pos": [0, -2, 0], "len": 3, "dir": [0, 0, -1], "lim3": { "x": [-35, 35] } },
    { "id": "shoulderL", "parent": "torso", "pos": [-6, 6, 0], "len": 0 },
    { "id": "upperArmL", "parent": "shoulderL", "pos": [0, 0, 0], "len": 3, "dir": [0, -1, 0], "lim3": { "x": [-170, 170], "z": [-90, 90] } },
    { "id": "foreArmL", "parent": "upperArmL", "pos": [0, -3, 0], "len": 3, "dir": [0, -1, 0], "lim3": { "x": [0, 140] } },
    { "id": "shoulderR", "parent": "torso", "pos": [6, 6, 0], "len": 0 },
    { "id": "upperArmR", "parent": "shoulderR", "pos": [0, 0, 0], "len": 3, "dir": [0, -1, 0], "lim3": { "x": [-170, 170], "z": [-90, 90] } },
    { "id": "foreArmR", "parent": "upperArmR", "pos": [0, -3, 0], "len": 3, "dir": [0, -1, 0], "lim3": { "x": [0, 140] }, "mount": "weaponMount" }
  ],
  "parts": [
    { "id": "padsL", "bone": "footL", "prim": { "t": "box3", "size": [2, 1, 2], "r": 0.4, "copies": [[0, -0.5, -0.5], [0, -0.5, -2.5]] }, "mat": { "ramp": ["SHELL_D"] }, "bevel": { "mode": "sdf", "px": 0.5 }, "outline": "inherit" },
    { "id": "padsR", "bone": "footR", "prim": { "t": "box3", "size": [2, 1, 2], "r": 0.4, "copies": [[0, -0.5, -0.5], [0, -0.5, -2.5]] }, "mat": { "ramp": ["SHELL_D"] }, "bevel": { "mode": "sdf", "px": 0.5 }, "outline": "inherit" },
    { "id": "shinL", "bone": "shinL", "prim": { "t": "capsule3", "a": [0, 0, 0], "b": [0, -2, 0], "r": 0.75 }, "mat": { "ramp": ["SHELL_D", "SHELL_M"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit" },
    { "id": "shinR", "bone": "shinR", "prim": { "t": "capsule3", "a": [0, 0, 0], "b": [0, -2, 0], "r": 0.75 }, "mat": { "ramp": ["SHELL_D", "SHELL_M"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit" },
    { "id": "thighL", "bone": "thighL", "prim": { "t": "capsule3", "a": [0, 0, 0], "b": [0, -2, 0], "r": 1 }, "mat": { "ramp": ["SHELL_D", "SHELL_M"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit" },
    { "id": "thighR", "bone": "thighR", "prim": { "t": "capsule3", "a": [0, 0, 0], "b": [0, -2, 0], "r": 1 }, "mat": { "ramp": ["SHELL_D", "SHELL_M"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit" },
    { "id": "torso", "bone": "torso", "prim": { "t": "box3", "size": [10, 7, 8], "r": 1 }, "at": [0, 3.5, 0], "mat": { "ramp": ["SHELL_D", "SHELL_M", "SHELL_L"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit" },
    { "id": "sleeveL", "bone": "shoulderL", "prim": { "t": "box3", "size": [1, 4, 4], "r": 0.5 }, "at": [-0.5, -1, 0], "mat": { "ramp": ["SHELL_M"] }, "bevel": { "mode": "sdf", "px": 0.5 }, "outline": "inherit" },
    { "id": "sleeveR", "bone": "shoulderR", "prim": { "t": "box3", "size": [1, 4, 4], "r": 0.5 }, "at": [0.5, -1, 0], "mat": { "ramp": ["SHELL_M"] }, "bevel": { "mode": "sdf", "px": 0.5 }, "outline": "inherit" },
    { "id": "pack", "bone": "pack", "prim": { "t": "box3", "size": [6, 8, 3], "r": 1 }, "at": [0, 4, 0], "mat": { "ramp": ["SHELL_D", "SHELL_M"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit" },
    { "id": "head", "bone": "head", "prim": { "t": "box3", "size": [10, 8, 8], "r": 2 }, "at": [0, 4, 0], "mat": { "ramp": ["SHELL_D", "SHELL_M", "SHELL_L"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit" },
    { "id": "visor", "bone": "head", "prim": { "t": "box3", "size": [6, 2, 1], "r": 0.3 }, "at": [0, 4.5, -4], "mat": { "ramp": ["VISOR"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "VISOR", "k": 1.0, "light": { "color": "VISOR", "radius": 8, "k": 0.4, "shadow": false } }, "outline": "none" },
    { "id": "visorCore", "bone": "head", "prim": { "t": "box3", "size": [2, 1, 1], "r": 0 }, "at": [1, 4.5, -4.2], "mat": { "ramp": ["VISOR_C"] }, "bevel": { "mode": "flat" }, "emissive": { "slot": "VISOR_C", "k": 1.5 }, "outline": "none" },
    { "id": "antenna", "bone": "antenna", "prim": { "t": "capsule3", "a": [0, 0, 0], "b": [0, 2, 0], "r": 0.5 }, "mat": { "ramp": ["SHELL_D"] }, "bevel": { "mode": "flat" }, "outline": "inherit" },
    { "id": "tip", "bone": "antenna", "prim": { "t": "sphere", "r": 1 }, "at": [0, 3, 0], "mat": { "ramp": ["ANT", "ANT_C"] }, "bevel": { "mode": "sdf", "px": 1 }, "emissive": { "slot": "ANT", "k": 1.0, "light": { "color": "ANT", "radius": 6, "k": 0.5, "shadow": false } }, "outline": "none" },
    { "id": "armL", "bone": "upperArmL", "prim": { "t": "capsule3", "a": [0, 0, 0], "b": [0, -3, 0], "r": 1 }, "mat": { "ramp": ["SHELL_M", "SHELL_L"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit", "when": "armed" },
    { "id": "armR", "bone": "upperArmR", "prim": { "t": "capsule3", "a": [0, 0, 0], "b": [0, -3, 0], "r": 1 }, "mat": { "ramp": ["SHELL_M", "SHELL_L"] }, "bevel": { "mode": "sdf", "px": 1 }, "outline": "inherit", "when": "armed" }
  ],
  "chains": [
    { "id": "antennaChain", "kind": "verlet", "root": "antenna", "n": 4, "stick": 1, "iters": 4, "damp": 0.985, "gravity": 0.4, "parts": ["antenna", "tip"] },
    { "id": "packLag", "kind": "spring", "root": "pack", "n": 1, "stick": 0, "k": 200, "zeta": 0.6 },
    { "id": "headLag", "kind": "spring", "root": "head", "n": 1, "stick": 0, "k": 200, "zeta": 0.6 }
  ],
  "boxes": {
    "hurt": [
      { "id": "stand", "shape": "capsule", "bone": "root", "at": [0, 2, 0], "size": [16], "r": 4, "state": "always" },
      { "id": "low", "shape": "capsule", "bone": "root", "at": [0, 2, 0], "size": [8], "r": 4, "state": "roll" }
    ],
    "hit": []
  },
  "clips": [
    { "id": "idle", "frames": 8, "fps": 12, "loop": true },
    { "id": "walk", "frames": 6, "fps": 24, "loop": true, "events": [{ "f": 0, "e": "step" }, { "f": 3, "e": "step" }] },
    { "id": "hop", "frames": 8, "fps": 30, "loop": false, "events": [{ "f": 0, "e": "dust" }] },
    { "id": "roll", "frames": 12, "fps": 30, "loop": false, "events": [{ "f": 2, "e": "iframes_on" }, { "f": 7, "e": "iframes_off" }] },
    { "id": "attack1", "frames": 10, "fps": 30, "loop": false, "events": [{ "f": 3, "e": "hit_on" }, { "f": 6, "e": "hit_off" }, { "f": 7, "e": "cancel_window" }] },
    { "id": "attack2", "frames": 10, "fps": 30, "loop": false, "events": [{ "f": 3, "e": "hit_on" }, { "f": 6, "e": "hit_off" }, { "f": 7, "e": "cancel_window" }] },
    { "id": "attack3", "frames": 14, "fps": 30, "loop": false, "events": [{ "f": 5, "e": "hit_on" }, { "f": 9, "e": "hit_off" }] },
    { "id": "parry", "frames": 8, "fps": 30, "loop": false, "events": [{ "f": 1, "e": "parry_on" }, { "f": 5, "e": "parry_off" }] },
    { "id": "skill_cast", "frames": 12, "fps": 30, "loop": false },
    { "id": "hurt", "frames": 6, "fps": 30, "loop": false },
    { "id": "die", "frames": 14, "fps": 24, "loop": false },
    { "id": "print_in", "frames": 12, "fps": 24, "loop": false }
  ]
}
```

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
2. Hero side: the rest-pose silhouette is exactly 12 px wide and 24 px tall (20 body + 4 antenna). Hero top: footprint 12x12 at rest, plus lean at most 2 px. Hero 3D: width 12 with arms stowed, 14 with sleeves.
3. Every colour is in the palette block, and each palette is a subset of the biome palette plus the shared 16 (`ART_DIRECTION.md` never-do 4). The E3 and boss colours come from the B2 and B3 lists above.
4. No pose in a clip leaves `lim` or `lim3`.
5. Hero silhouette test: at 6x6 px the hero reads as a cream square with one amber pixel on top. No enemy passes that test.
6. Enemy silhouette test: no enemy has a bounding-box fill above 85% with straight edges, and none has an antenna.
7. Loop check: for each `loop: true` clip, the last pose matches the first within 1 degree per joint (`physics-animation.md` 11).
8. Compare tool: draw each rig at rest beside the F1 mockup crop and report IoU. A target of 0.8 or more for the silhouette is a starting value [PROPOSED].
9. Draw-order check: `z` values unique per rig in side and top views.

## 8. Open questions for the lead

1. Frames vs ticks for enemy wind-ups (section 5): read as 60 Hz ticks. Confirm.
2. Boss is four slabs (Bible) while F1 shows six. Pick one before the first boss art.
3. E3 colour: magenta (Bible) or violet (B2 palette). This file uses violet.
4. The hero's 5 px legs cannot keep up with 135 px/s without foot sliding. Keep the skitter, or lengthen the legs (breaks the 24 px height)?
5. Top-down facing index set: 8 facings from aim. Walk direction does not affect it. Confirm.
6. Weapon hit boxes are not defined here. They belong in the weapon spec.
