# Animation pose tables

Keyframe pose tables that the engine plays on rigid-part skeletons (`research/engine.md` 12). One JSON file per group:

| File | Covers | Made by |
| --- | --- | --- |
| `units.json` | Barkling, Sparkslinger, Bellows Ram, Thornback, Cindermaw | `tools/anim/units_poses.py` |
| `heroes-1.json` | Brannoc, Sela, Oriel (Emberhold heroes) | `tools/anim/heroes-1.py` |
| `heroes-2.json` | Mirrow, Gorrum, Wren (Veilwood heroes) | `tools/anim/heroes_2_poses.py` |

Do not edit the JSON by hand. Edit the generator script and run it, then the check:

```
python3 -I games/hollow-crown/tools/anim/units_poses.py
python3 -I games/hollow-crown/tools/anim/check_anim.py
```

## State (2026-12-06)

All values are **provisional**. The motion clips and contact sheets in `refs/motion/units/` were never made (the fal account is out of balance). So the poses were authored, not measured:

- Proportions and rest poses come from the locked sheets (`refs/locked/units/*-sheet.webp`, Cindermaw from the unlocked `refs/units/cindermaw-sheet.webp`), measured in sheet pixels. Each unit's `proportions.note` lists the numbers.
- Timing comes from the BIBLE: windup is 35% of the attack interval, so `hitAt` or `releaseAt` = 0.35 x interval. Cast timings use the telegraph times in BIBLE 6.2.
- Every key has `frame: null` and every clip has `measured: false`.

When the clips exist (`python3 -I tools/motion/units.py single`, `video`, `cut`): open each contact sheet, find the frame that matches each key, write its number into the generator as the key's frame, correct the angles from the frame, set `measured=True`, and re-run.

## Format

```
{ version, fps: 12, status, conventions: {...},
  units: { <id>: {
    role, sheet, restFrom, proportions, poseHz, moveSpeed,
    rig: { joints: [ { name, parent, signs: [sp, sy, sr], note } ], notes },
    clips: { <action>: {
      length, loop, measured, base?, baseRoot?, stride?, hitAt?, releaseAt?, additive?,
      keys: [ { t, frame, ref, ease, root?: { y, z, pitch, yaw, roll }, pose?: { <joint>: [pitch, yaw, roll] } } ],
      events: [ { t, name, data? } ] } } } } }
```

### Joints
Humanoid set: `root, spine, chest, neck, head, upperArmL/R, foreArmL/R, handL/R, thighL/R, shinL/R, footL/R, weapon`, plus extras per unit (`slingCord`, `scarf1/2`, `bellows`, `stoker.*`, `jaw`, `quills`, `tail`, `mane`, `shard`, `tail1/2`, `smoke`).

Four-legged units keep the same names: `upperArm/foreArm/hand` are the front legs, `thigh/shin/foot` the hind legs, `chest` is the shoulders, `spine` the rump. `weapon` is the damage or launch origin (shield, sling, fire mouth, tusks, Cindermaw's claw point).

### Angles
- Degrees `[pitch, yaw, roll]`, local to the parent. Rest pose (the sheet pose) is all zeros.
- Axes: the unit faces +Z, +Y is up, +X is the unit's own left.
- Readable meanings: pitch + tips a part forward (spine, head, hips and shoulders swing forward); on knees, elbows and quadruped leg middles + bends the joint; feet + points the toes down; jaw + opens; tail + raises; quills + flare. Yaw + turns left on center joints and twists a limb outward. Roll + tilts a center joint's top to the left and moves a limb outward. L and R are mirrored: the same numbers give a mirror pose.
- Math rule for the engine: `q = Ry(sy*yaw) * Rx(sp*pitch) * Rz(sr*roll)` with the joint's `signs`. Rx(+a) moves +Y toward +Z, Ry(+a) moves +Z toward +X, Rz(+a) moves +X toward +Y.
- Interpolate the angle numbers, then build the quaternion. Angles are not wrapped (the sling cord goes 0, 180, 360, 420 for a whirl).

### Root
`y` and `z` are offsets as a fraction of the unit's rest height (+y up, +z forward). `pitch`, `yaw`, `roll` in degrees. The legs are children of the root, so a root lean moves them too. Foot IK and planting run after the clip (`engine.md` 12.3). Death poses rely on a ground clamp.

### Keys
- `t` in seconds. A joint missing from a key takes the clip's `base` value, else rest. Root fields missing take `baseRoot`, else 0.
- `ease` is the ease of the segment that ends at this key: `linear`, `in` (slow start), `out` (fast start, soft arrival), `inOut` (smoothstep), `step` (hold the previous key, then jump; used to hold impact frames).
- `frame`: the 12 fps frame number in the measured clip; `null` until measured. `ref` says where the key came from.
- Loop clips repeat the first key at `t = length`.

### Clip fields
- `hitAt` and `releaseAt` repeat the time of the `hit` or `release` event. Attack clips are timed at the base interval and are scaled by attack speed.
- `stride`: tiles moved per walk cycle at `moveSpeed`. Playback rate = ground speed / (stride / length), so feet do not slide.
- `additive: true`: the clip is added on top of the current clip (Cindermaw `hit`).
- `poseHz`: the pose-step rate. Sample the clip at this rate and hold. A key whose `ref` says "impact" may break the hold.

### Events
`hit` (melee damage lands), `release` (projectile or spell leaves), `footL`, `footR`, `footHL`, `footFL`, `footHR`, `footFR`, `footPairA/B`, `footFront/Hind` (footsteps), `sfx` (data = sound id), `shake` (data = small, medium, large), `telegraph`, and visual cues named in `data` (`puff`, `glowUp`, `sapFlare`, `emberOut`, `fireOut`, `breakApart`, `seamPulse`, `seamOut`, `shardFlare`, `dissolve`, `sink`, `dropWeapon`).

## Clips in units.json

| Unit | Clips | Key timing |
| --- | --- | --- |
| Barkling (Veilwood melee) | idle 2.0 loop, walk 0.5 loop, attack 1.0, death 1.2 | hit 0.35 |
| Sparkslinger (Emberhold ranged) | idle 2.0 loop, walk 0.6 loop, attack 1.2, death 1.3 | release 0.42 |
| Bellows Ram (Emberhold siege) | idle 2.4 loop, walk 0.8 loop, attack 2.5, death 1.6 | release 0.875 |
| Thornback (small camp) | idle 1.8 loop, walk (trot) 0.45 loop, charge 0.36 loop, attack 1.1, death 1.2 | hit 0.385 |
| Cindermaw (boss) | idle 3.0 loop, run 1.2 loop, attack (Maul) 2.0, cast_quake 1.8, cast_spit 1.4, hit 0.35 additive, death 2.4 | hit 0.7, quake 1.0, spit 0.8 |

Not covered yet: Kilnguard, Sporecaster, Geode Beetle, Lampmoth, Cairnback, Pebbling, Mirefin (no motion job was planned for them).

## heroes-1.json (Brannoc, Sela, Oriel)

Same format as `units.json`, checked with `python3 -I games/hollow-crown/tools/anim/check_anim.py games/hollow-crown/design/anim/heroes-1.json`. Rebuild with `python3 -I games/hollow-crown/tools/anim/heroes-1.py`.

State (2026-12-06): provisional. `refs/motion/heroes-1/` is empty (no clips, fal balance exhausted), so no key could be measured on a video frame. Every key has `frame: null` and every clip `measured: false`. What was measured:
- Proportions, bone lengths and weapon holds on the turnaround sheets in pixels (`proportions.note` per hero): Brannoc on the locked sheet, Sela and Oriel on their unlocked sheets, Oriel's hunch on raw `oriel-sheet-c3-1`.
- Each key's `ref` says what it comes from: `sheet ...` (the rest stance as drawn) or `plan ...` (planned pose on the 12 fps grid).
- Poses were checked with a forward-kinematics stick-figure render (side and front) of every key of the main clips.

Differences from `units.json`:
- `restPose: bind`: the mesh is built straight (spine up, arms hanging, legs straight, feet and weapon tip pointing +Z). The sheet stance is the first key of each clip. Every key lists every joint, so no `base` is needed.
- `grid`: the 12 fps frame index of the key or event (t x 12). All keys and events sit on that grid. When the clips exist, write the measured clip frame into `frame`.
- `root.y` is a fraction of `proportions.height` (rest height to the top of the head, not the hat or kiln). It is solved from the legs: the lower foot touches the ground. Airborne and death keys set it directly.
- `easePow: 3` makes an `in` or `out` segment cubic (impacts and fast releases).
- `weapon` lives in chest space (not on a hand). `weaponPos` per key is the weapon origin in chest space in tiles; angles: pitch + = tip up, yaw + = tip to the left. Because the chest leans, a weapon that should be upright in the world can have pitch above 90 (Oriel's hunch).
- `ik` per key: `{ handR: 'handR', handL: 'handL' }` means solve that hand by two-bone IK to its grip on the weapon (`rig.grips`, distance along the weapon from its origin). The arm angles in the key are the FK fallback and the pole hint.
- `attach` per key: `{ hat: 'handL' }` or `{ lantern: 'handL' }` parents that part to the hand for the key span.
- Signs for the extra joints: `kiln`, `hat`, `lantern` are center joints; `coatF`, `coatB`, `apron` hang down and pitch + swings them forward. Coats and apron get a verlet layer; the lantern is physics only.
- Clip fields: `hitAt` (melee damage), `releaseAt` (projectile or spell leaves), `castPoint` (the sim's cast point), `airborne` (span stretched to the sim's flight time), `dash` (span stretched to the dash time), `stride` (tiles per cycle at `moveSpeed`), `additive` (hurt clips, weight 0.6).
- Attack clips are timed at the BIBLE attack interval. The hit or release sits on the grid frame nearest 35% of the interval; the engine time-warps the clip so that event lands on the sim's attack point.
- Events beyond the shared set: `smoke`, `kilnFlare`, `pump`, `leapStart`, `land`, `scrape` (Brannoc); `fuseLit`, `strike`, `dashStart`, `dashEnd`, `hatOff`, `candleOut` (Sela); `staffTap`, `cough`, `focusStart`, `gogglesDown`, `gogglesUp`, `blow`, `puff`, `beadCrack`, `beadFlare` (Oriel); `whoosh`, `twang`, `grunt`, `gasp`, `groan` are sound cues. `release` has `what` and `at` (`weapon:<distance>`, `handL` or `target`).

| Hero | Clips (length s) | Hit or release frame |
| --- | --- | --- |
| Brannoc | idle 2.0 loop, run 0.5 loop, attackA 1.58, attackB 1.58, castQ 0.92, castW 0.83, attackHeat 1.58 (E is passive), castR 1.5, hurt 0.42, stunned 1.17 loop, death 1.58, victory 2.0 loop, recall 1.58 loop | attacks hit g7 (0.583); Q release g5; W release g4; R land g10 |
| Sela | idle 2.42 loop, run 0.67 loop, attackA 1.42, attackB 1.42, castQ 0.83, castW 0.92, castE 0.42, castR_in 0.33, castR_loop 0.25 loop, castR_out 0.33, hurt, stunned, death 1.42, victory 2.0 loop, recall 1.58 loop | attacks release g6 (0.5); Q g4; W g5; E dash g1 to g4; R one bolt per loop at g0 |
| Oriel | idle 2.83 loop, run 0.67 loop, attackA 1.5, attackB 1.5, castQ 1.08, castW 0.92, castE 0.83, castR 1.33, hurt, stunned, death 1.58, victory 2.0 loop, recall 1.58 loop | attacks release g6 (0.5); Q g6 after focus g2 to g6; W g5; E g4; R g7 |

To re-key from clips: open `refs/motion/heroes-1/<hero>/<action>` contact sheets, find the frame that matches each key, set `frame`, correct the angles, set `measured` and re-run the generator.

## heroes-2.json (Mirrow, Gorrum, Wren)

Same format and conventions as `units.json` (rest pose = the sheet pose, all zeros; clip `base`; `signs`). Rebuild, check and look:

```
python3 -I games/hollow-crown/tools/anim/heroes_2_poses.py
python3 -I games/hollow-crown/tools/anim/check_anim.py games/hollow-crown/design/anim/heroes-2.json
python3 -I games/hollow-crown/tools/anim/stick_sheet.py games/hollow-crown/design/anim/heroes-2.json <outdir> [unit ...]
```

`stick_sheet.py` draws every key of every clip as a side and front stick figure (one PNG per unit). Use it after every change.

State (2026-12-06): provisional. `refs/motion/heroes-2/` has no clips (fal 403 "Exhausted balance", probed again 2026-12-06). Measured instead:
- Rest pose, bone offsets and lengths on the turnarounds in pixels (`proportions.note`): Mirrow and Gorrum on locked sheets, Wren on the unlocked one (robe to the floor per BIBLE 4.6).
- Key poses on the still pose sheets: `mirrow-poses` (locked), `gorrum-poses` and `wren-poses` (unlocked, motion only). Each key's `ref` names the panel (1 to 6 or 8, left to right, top row first) or says `authored`.
- `frame: null` on every key and `measured: false` on every clip.

Additions to the `units.json` format (readers that do not know them can ignore them):
- Rig joints carry `offset` (tiles, in the parent frame at rest; the root's offset is its rest position above the ground) and `tip` (the bone vector in tiles in the joint frame at rest). Mirrored L and R joints have x negated.
- Keys carry `plannedFrame` = round(t x 12): the 12 fps frame to compare with when the clip exists.
- `weaponPos` (key) and `baseWeaponPos` (clip): Wren's staff lives in chest space (`weapon` parent is `chest`); this is the grip offset in tiles in chest space. Her hands solve by two-bone IK to the staff (handR at the grip, handL 0.25 above when two-handed); the arm angles in the keys are the FK fallback and pole hint. Staff angles use the center-joint signs: pitch + tips the top forward, roll - lays it across to her left.
- `hits` lists every hit time when a clip has more than one (Mirrow `castW`); `hitAt` is the first.
- `next`: the clip to play after this one (`castE` -> `castE_land`, `castR_in` -> `castR_loop`, Gorrum `castQ` -> `castQ_pull` on a hero hit).
- `holdLast`: a one-shot that holds its last key (victory).
- `rootMotion` (Mirrow `castR`): the keys hold only the body bob; the engine adds the travel between the `leap` and `hit` events.
- Extra joints: Mirrow `wingL/R` (roll + opens; 110 to 130 shows the eye-spots to the camera), `antennaL/R`, `clawL` (left claw; `weapon` is the right claw). Gorrum `jaw` (+ opens), `mossCap`. Wren `halo` (shard orbit pivot; yaw spin is procedural), `robeF`, `robeB` (hang down; pitch + swings forward). Wings, antennae, moss and robe also get a spring or verlet layer.
- Rear-up rule (Gorrum, knuckle-walker): a root pitch of -a swings the legs forward by a, so the same keys set the thighs to about -a to keep the feet under him. Hands are ground contacts too: foot IK runs on handL and handR in the knuckle stance.
- Death keys go low and then rely on the ground clamp and the ragdoll in `research/engine.md` 12.3.

| Hero | poseHz | Clips (length s) | Hit or release |
| --- | --- | --- | --- |
| Mirrow | 12 | idle 1.5 loop, run 0.5 loop (stride 2.9), attackA 1.35, attackB 1.35, castQ 0.6, castW 0.8, castE 0.35, castE_land 0.4, castR 0.9, hurt 0.3 additive, stunned 1.2 loop, death 1.4, victory 2.0 hold, recall 1.6 loop | attacks hit 0.4725; Q release 0.25; W hits 0.2 and 0.45; E release (blink) 0.25; R leap 0.25, hit 0.55 |
| Gorrum | 10 | idle 2.5 loop, run 0.667 loop (gallop, stride 3.6), attackA 1.5, attackB 1.5, castQ 0.8, castQ_pull 0.5, castW 1.0, castE 0.6, castR 1.6, hurt 0.3 additive, stunned 1.6 loop, death 1.8, victory 2.0 hold, recall 2.0 loop | attacks hit 0.525; Q release 0.35; W hit 0.45; E release 0.333; R grow 0.5 |
| Wren | 10 | idle 2.0 loop, run 1.0 loop (glide, stride 5.3, no footsteps), attackA 1.5, attackB 1.5, castQ 0.7, castW 0.8, castE 0.6, castR_in 0.333, castR_loop 0.66 loop, castR_out 0.5, hurt 0.3 additive, stunned 1.4 loop, death 1.6, victory 2.0 hold, recall 2.0 loop | attacks release 0.525; Q 0.3; W 0.35 (ring lands 0.6 s later in the sim); E 0.25; R one pulse per loop at 0 |

Attack hit and release times are exactly 35% of the BIBLE interval (not snapped to the 12 fps grid). Events beyond the shared set: `dust`, `hide`, `blinkOut`, `blinkIn`, `leap`, `snuff` (Mirrow); `mossGrow`, `crack` (Gorrum); `shardFlare`, `shardDim` (Wren). Sound ids: `claw-rend`, `wing-snap`, `flit`, `snuff-hit`, `moth-death`, `stone-crack`, `root-crack`, `root-drag`, `chest-thump`, `timber-fall`, `chime`, `chime-long`, `staff-strike`, `glass-form`, `chord`, `glass-crack`.

To re-key from clips: run the motion pipeline in `refs/motion/heroes-2/NOTES.md`, open each contact sheet, find the frame for each key (start near `plannedFrame`), set `frame`, correct the angles in the generator, set `measured=True` and re-run.
