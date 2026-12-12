# Engine research: the systems a browser lane battler needs

Hollow Crown runs in the browser on WebGL2. We write every line ourselves: no libraries, no build step. This file covers the engine systems outside the renderer. The renderer is in `research/rendering.md`.

Sources were cited from known published work. Links were not fetched again in this session, so check a link before you quote it in user-facing text.

Scale we design for:
- 10 heroes (5 per side, 9 of them bots in a solo match).
- About 120 lane units alive at peak, 60 structures and neutral camps, 200 projectiles, 4000 particles.
- Map about 192 x 192 world units. One world unit is about one hero shoulder width.
- Target: 60 fps render on a mid phone, simulation under 3 ms per tick on the main thread.

---

## 1. Sources and what we take from each

| Source | What we take |
| --- | --- |
| Glenn Fiedler, "Fix Your Timestep!", Gaffer on Games, 2004. gafferongames.com/post/fix_your_timestep/ | Fixed `dt`, an accumulator, render with `alpha = acc/dt` between the previous and current state. Clamp the catch-up to stop the "spiral of death". |
| Glenn Fiedler, "Floating Point Determinism" and "Deterministic Lockstep", Gaffer on Games, 2010 and 2014 | Same inputs plus same order plus same float operations give the same result on one machine. Across browsers, `Math.sin` and similar may differ in the last bit. |
| Mark Terrano and Paul Bettner, "1500 Archers on a 28.8: Network Programming in Age of Empires and Beyond", GDC 2001 | Simulation that steps only from a log of player commands stamped with a turn number. We use it for replays and bot testing, and keep the door open for lockstep play later. |
| Robert Nystrom, "Game Programming Patterns" (2014), gameprogrammingpatterns.com: Game Loop, Update Method, Component, Data Locality, Object Pool, Spatial Partition, Event Queue, Type Object, Command, Bytecode, Dirty Flag | Loop shape; components as data; pools with no allocation in the tick; event queue for damage and death; Type Object for unit and ability kinds; Command for player and bot input; Dirty Flag for stat recompute. |
| Richard Fabian, "Data-Oriented Design" (2018), dataorienteddesign.com | Struct of arrays in typed arrays, systems as loops over dense data. |
| Christer Ericson, "Real-Time Collision Detection" (2005), ch. 7 Spatial Partitioning | Uniform grid with hashed cells, cell size about 2x the common query radius. |
| Amit Patel, Red Blob Games: "Introduction to A*", "Implementation of A*", "Flow Field Pathfinding for Tower Defense", "Grid pathfinding optimizations"; and "Amit's A* Pages" (theory.stanford.edu/~amitp/GameProgramming) | A* with octile heuristic and tie-breaking; breadth-first / Dijkstra fields toward a goal for many units; when a flow field beats many A* calls. |
| Elijah Emerson, "Crowd Pathfinding and Steering Using Flow Field Tiles", Game AI Pro (2013), ch. 23 | Cost field, integration field, flow field; tiles so one blocked cell only rebuilds its tile. |
| Daniel Harabor and Alban Grastien, "Online Graph Pruning for Pathfinding on Grid Maps" (Jump Point Search), AAAI 2011 | Optional speed-up for uniform-cost grids. We keep plain A* first and measure. |
| Adi Botea et al., "Near Optimal Hierarchical Path-Finding" (HPA*), 2004 | Not needed at our map size; noted as the fallback if A* cost grows. |
| Mikko Mononen, "Simple Stupid Funnel Algorithm", digestingduck blog, 2010 | String pulling idea. On a grid we use the simpler line-of-sight pruning (below). |
| Craig Reynolds, "Steering Behaviors For Autonomous Characters", GDC 1999 (red3d.com/cwr/steer/gdc99/); "Flocks, Herds, and Schools" (Boids), SIGGRAPH 1987 | Seek, arrive, separation, path following, obstacle avoidance. |
| Jur van den Berg et al., "Reciprocal Velocity Obstacles", ICRA 2008; "Reciprocal n-Body Collision Avoidance" (ORCA), 2011 (gamma.cs.unc.edu/RVO2) | Each agent takes half the avoidance work. We use a cheap sampled version, not full ORCA. |
| Ioannis Karamouzas et al., "A Predictive Collision Avoidance Model for Pedestrian Simulation", 2009 | Time-to-collision force: avoid the neighbor you will hit first, not the nearest one. |
| Damian Isla, "Handling Complexity in the Halo 2 AI", GDC 2005 | Behavior trees for small, readable action logic. |
| Dave Mark and Kevin Dill, "Improving AI Decision Modeling Through Utility Theory", GDC 2010; Dave Mark, "Building a Better Centaur: AI at Massive Scale", GDC 2015 | Utility AI with response curves (Infinite Axis Utility System): each choice scores the product of several curve-shaped considerations. |
| Dave Mark, "Modular Tactical Influence Maps", Game AI Pro 2 (2015) | A coarse threat and control map that bots read to choose safe and dangerous places. |
| Unreal Engine "Gameplay Ability System" docs and the community GASDocumentation (tranek) | Idea only: abilities, effects and tags as data; stat modifiers with add and multiply stages. No code or terms copied. |
| David Rosen, "An Indie Approach to Procedural Animation", GDC 2014 (Overgrowth) | Few key poses, blended and driven by physics springs and IK, looks alive with little data. Main model for our characters. |
| Andreas Aristidou and Joan Lasenby, "FABRIK", 2011; the analytic two-bone IK (law of cosines) | Two-bone IK for legs and arms; FABRIK for tails, chains, cloth strips. |
| Rune Skovbo Johansen, "Automated Semi-Procedural Animation for Character Locomotion", 2009 | Foot planting: feet lock to the ground while in stance and swing on a curve to the next step. |
| Inigo Quilez, "distance functions" and "smooth minimum" articles, iquilezles.org | Signed distance shapes and smooth union for modelling props and creatures. |
| Mikola Lysenko, 0fps.net: "Meshing in a Minecraft Game" (greedy meshing), "Smooth Voxel Terrain part 2" (surface nets), 2012 | Voxel to mesh, and SDF to mesh with naive surface nets. |
| Paul Bourke, "Polygonising a scalar field" (marching cubes) | Reference for the alternative to surface nets. |
| Chris Wilson, "A Tale of Two Clocks", web.dev (HTML5 Rocks), 2013 | Music scheduling: a JS timer looks ahead and schedules notes on the audio clock. |
| MDN: Web Audio API, Gamepad API, Pointer Events, Page Visibility API | Platform behavior and limits. |
| Tomas Pettersson (DrPetter), sfxr, 2007 | Parameter model for synthesized effect sounds (wave, envelope, slide, vibrato, filters). |
| Casey Muratori, "Immediate-Mode Graphical User Interfaces", 2005 | IMGUI: the UI is a function called each frame; no retained widget tree. |
| Martin Jonasson and Petri Purho, "Juice it or lose it", 2012; Jan Willem Nijman, "The Art of Screenshake", 2013 | Hit stop, shake, flashes, knockback. Feel matters as much as rules. |
| This repo: `public/hairline/engine/API.md` | Proven layout: folders with an `index.js`, pure code that runs in node, `?test` hooks, a contract file. |

---

## 2. Main loop and time

**Decision: fixed 30 Hz simulation, 60+ Hz render with interpolation.**

- Lane battlers read well at 30 ticks per second. Attack and cast times are about 0.2 to 1 s, so 33 ms granularity is enough. 30 Hz halves sim cost against 60 Hz.
- Loop (Fiedler): `acc += min(frameDt, 0.25)`; while `acc >= DT` run `step()`, `acc -= DT`; at most 4 steps per frame, then drop the rest (the game slows instead of freezing). Render with `alpha = acc / DT`.
- Each entity keeps `prevX, prevY, prevZ, prevYaw` written at the start of a tick. The renderer draws `lerp(prev, cur, alpha)`. Teleports set `prev = cur` to avoid a smear.
- Animation and particles that are only visual run on render time, not sim time. They never change game state.
- Time units in sim: integer ticks for cooldowns and durations (`ticks = ceil(seconds * 30)`). No float time drift.
- Pause, slow motion and fast forward for tests scale the number of steps per frame, never `DT`.
- Hidden tab: `visibilitychange` pauses the loop and suspends audio.
- Hit stop (a few frames of freeze on a heavy hit) is a render-side effect on the hit units only. The sim does not stop.

---

## 3. Entity store

**Decision: struct of arrays in typed arrays, fixed capacity, generational ids. Not a full archetype ECS.**

Why: one game, about 600 live entities, a known set of components. SoA gives tight loops and zero garbage. Archetypes add cost we do not need.

- Capacity `MAX_E = 2048`. Each field is a typed array of that length: `x, y, z, vx, vy, yaw, radius, team, kind, hp, hpMax, mana, ...`.
- Id = `index | (generation << 12)`. A stale id fails `alive(id)` after its slot is reused. Free slots come from a stack.
- Components are bits in a `Uint32Array mask`: `MOVER, UNIT, HERO, STRUCTURE, PROJECTILE, VISION, NAV, ANIM, LIGHT, ...`. Rare, large data (an ability list, an inventory, a bot brain) lives in plain side tables keyed by index, allocated once at spawn.
- Systems are plain functions run in a fixed order each tick. Iteration is over a dense list of live indices for each component group, kept sorted by index. Fixed order is required for determinism.
- Spawning and despawning inside a tick go to a queue applied at the end of the tick, so loops never see half-built entities.
- Kinds use Type Object: `kind` points to a frozen definition (stats, mesh recipe, rig, abilities, sounds). Instances only hold what changes.

System order per tick:
1. Apply commands (player and bots) for this tick.
2. AI think (bots and lane units, staggered).
3. Ability and order state machines (cast point, channel, backswing).
4. Status tick (durations, periodic effects).
5. Stat recompute for dirty units.
6. Movement: desired velocity from path or flow field, avoidance, integrate, resolve overlaps, slide on walls.
7. Spatial hash rebuild.
8. Projectiles move and hit.
9. Damage and heal queue resolve, deaths, rewards.
10. Vision (10 Hz) and fog state.
11. Spawns and despawns, events to the presentation layer.

---

## 4. Spatial hash

**Decision: uniform grid rebuilt each tick with a counting sort. Cell size 4 world units.**

- Typical query radii: melee 1.5, unit collision 0.5 to 1.5, attack ranges up to 7, aggro 8, area spells 2 to 6. Cell 4 keeps most queries to 3x3 to 5x5 cells.
- Map 192 units gives a 48 x 48 grid = 2304 cells.
- Rebuild: count entities per cell, prefix sum into `cellStart`, scatter indices into one `Int32Array items`. O(n), no allocation, deterministic order.
- Queries: `queryCircle(x, y, r, filterMask, out)`, `queryRay(x0, y0, x1, y1, width, out)`, `nearest(x, y, r, predicate)`. Results go into a caller array; exact distance test after the cell test.
- Static things (trees, structures) live in a second grid built once and patched on change.

---

## 5. Navigation

**Decision: grid navigation. 0.5 unit cells. A* for heroes and targeted orders, flow fields for lane waves, line-of-sight string pulling, a clearance map for unit size.**

Why a grid, not a navmesh: the map is drawn and edited as tiles and heightmap; dynamic blockers (trees cut down, summoned walls) are cell writes; grids are simple and fast enough at 384 x 384.

### 5.1 Grid data
- `walk: Uint8Array` 384 x 384 (147k cells). 0 blocked, 1..255 move cost (roads cheaper for lane units if we want).
- `clearance: Uint8Array`: distance in cells to the nearest blocked cell (a two-pass chamfer distance transform). A unit of radius r may stand on a cell only if `clearance >= ceil(r / 0.5)`. This lets one grid serve small and large units.
- `height` and `region` (high ground, river, base) for vision and rules.
- Dynamic blockers bump a `navVersion` and record the dirty rectangle.

### 5.2 A*
- Octile heuristic with a small tie-break factor (Red Blob). 8 neighbors, no corner cutting through blocked diagonals.
- Open list: binary heap over a preallocated `Int32Array`. Node state in typed arrays with a search stamp, so we never clear 147k cells per search.
- Budget: at most N node expansions per tick across all searches (start at 6000). Searches that run out continue next tick; the unit starts moving toward the goal meanwhile.
- Path request cache: same start cell group and goal cell within 1 s reuse the result.
- If the goal cell is blocked, the goal becomes the nearest walkable cell (spiral search on clearance).
- Jump Point Search only if profiling shows A* is the cost. HPA* is not needed at this size.

### 5.3 String pulling
- After A*, walk the cell path and drop any waypoint that the previous kept waypoint can see directly. "See" = a supercover line on the grid that stays on cells with enough clearance. Result: a few straight legs instead of cell zigzags.
- While moving, a unit also tests line of sight to the waypoint after next and skips ahead when clear (smooths after avoidance pushes it).

### 5.4 Flow fields for lane units
- Each lane has a polyline of waypoints from each base to the other. For each lane and each team we build an integration field toward the enemy end: Dijkstra from the goal over walk cost, plus a strong extra cost for cells far from the lane polyline, so waves keep to their lane.
- Flow direction per cell = the direction to the lowest neighbor, stored as one byte (8 directions plus "none") or as an angle byte for smoother lines. 6 fields x 147k bytes = under 1 MB.
- Built once at load. On a dynamic blocker, rebuild only the tiles (32 x 32 cells) whose values change, spread over a few ticks (Emerson).
- When a lane unit gets a target, it leaves the field and steers to the target directly; if the direct line is blocked, it asks for a short A* with a small node budget. After the target dies, it returns to the field.

### 5.5 Moving to attack
- An attack order moves to `range + targetRadius + selfRadius`, then stops. The goal point updates every 0.2 s while the target moves; full replans only when the target leaves the old path's end by more than 2 units.

---

## 6. Local avoidance and separation

**Decision: three layers, cheap to expensive: desired velocity, predictive steering, then a positional overlap fix.**

1. Desired velocity from path, flow field or chase.
2. Predictive avoidance (Karamouzas, Reynolds): for up to 6 nearest neighbors from the spatial hash, compute time to collision within 1.0 s; steer away from the neighbor with the smallest time, weighted by 1/t. Moving units only avoid units that also move; standing allies get a separation push instead.
3. Sampled velocity choice (a light RVO): for heroes only, test 7 candidate headings around the desired one and keep the one with the best mix of progress and lowest collision penalty. Lane units skip this; their flow field plus separation is enough and costs less.
4. Integrate with max speed and turn rate (heroes turn at about 0.6 to 1 turns per second, which gives the genre's weight).
5. Overlap resolve: 2 iterations over pairs from the hash. Push each pair apart by the overlap, split by inverse mass. Heroes and structures are heavy; lane units light; a unit casting or attacking is heavy (it holds its spot). Then project out of blocked cells using the clearance map (slide along walls).
6. Stuck check: if a unit moves under 10% of its expected distance for 1 s, it requests a new path with a temporary cost bump on the cells it is jammed in.

Units of the same team can share a "yield" rule: an idle ally gets a small push out of a moving ally's path, like a crowd making room.

---

## 7. Projectiles

**Decision: two kinds. Tracking projectiles always reach their target unless it blinks away or turns unseen. Free projectiles fly a line and are tested continuously.**

- Data per projectile in the entity store: position, velocity or target id, speed, radius, owner, team, hit mask, max range, pierce count, an `onHit` effect list, a visual id.
- Tracking: move toward the target's current position each tick at fixed speed. Hit when the distance is under the step length. If the target becomes untargetable, the projectile flies to the last known point and does nothing (the genre's dodge).
- Free (skill shots): sweep a capsule from the old to the new position against the spatial hash (`queryRay` with width). This stops tunnelling at high speed. A per-projectile hit set prevents hitting the same unit twice.
- Area at the end (`explode` effect) uses `queryCircle`.
- Arcs (lobbed shots) are free projectiles with a visual height curve; the hit is at the landing point at a planned tick.

---

## 8. Stats, damage and statuses

### 8.1 Stats
- Base stats from the kind and level. Modifiers from statuses and relics (items) in stages: `(base + flat) * (1 + sum of percent) * product of multipliers`, then clamps.
- A unit's final stats are cached and rebuilt only when its dirty flag is set (a status added or removed, a level up, a relic change).
- Armor style: damage taken = `damage * 100 / (100 + armor)` for armor >= 0. Smooth, never immune, easy to reason about. Negative armor raises damage up to a cap.

### 8.2 Damage
- Three damage types with original names: `steel` (reduced by armor), `arcane` (reduced by ward), `true` (not reduced).
- All damage and healing goes through one queue as events `{source, target, amount, type, flags, abilityId}`. The resolve step applies shields, reductions, lifesteal and reflection in a fixed order, then emits `damaged`, `killed`, `lastHit` events.
- Rewards (gold, experience) on death: the last hitter gets the bounty; experience is shared by nearby enemies in a radius. Exact numbers live in the design data, not the engine.

### 8.3 Status system
A status ("mark" in our data, to stay clear of borrowed terms) is data:

```js
{ id: 'ember_burn', duration: 3.0, tickEvery: 0.5, stack: 'refresh' | 'add' | 'independent' | 'strongest',
  maxStacks: 5, dispel: 'basic' | 'strong' | 'none', flags: ['silence'], mods: [{ stat: 'moveSpeed', pct: -20 }],
  onTick: [ effects ], onApply: [ effects ], onExpire: [ effects ], visual: 'burn', sound: 'sizzle' }
```

- Stored per unit in a small list (max 16 active). Flags are OR'ed into a `Uint32 stateFlags` each tick: `STUN, ROOT, SILENCE, DISARM, HIDDEN, INVULN, UNTARGETABLE, SLOW_IMMUNE`, and so on. Orders and abilities read the flags only.
- Durations in ticks. Status resistance shortens durations at apply time.
- The same status from different sources stacks by its `stack` rule. `strongest` keeps the largest value and the longest time.

---

## 9. Abilities and orders

**Decision: abilities are data. A small effect interpreter runs them. No code per ability unless a hook is truly needed.**

### 9.1 Orders
Every unit has one current order and a queue (shift-queue): `move`, `attackMove`, `attack`, `cast`, `hold`, `stop`, `follow`, `pickUp`. An order is a small state machine: approach, then act. Orders come from player input, bots and lane AI in the same form (Command pattern), stamped with the tick.

### 9.2 Ability definition

```js
{ id: 'cinder_lance', slot: 'Q', target: 'point' | 'unit' | 'none' | 'direction' | 'area',
  targetMask: ['enemy', 'unit'], range: 9, castPoint: 0.3, backswing: 0.4, channel: 0,
  cost: { mana: [80, 90, 100, 110] }, cooldown: [12, 11, 10, 9], levels: 4,
  effects: [
    { op: 'projectile', kind: 'free', speed: 18, radius: 0.6, range: 9, pierce: 99,
      onHit: [ { op: 'damage', type: 'arcane', amount: [90, 150, 210, 270] },
               { op: 'status', id: 'ember_burn', duration: 2 } ] }
  ],
  ai: { use: 'nuke', minTargets: 1 }, anim: 'cast_thrust', sfx: 'lance' }
```

- Numbers can be arrays per level. The interpreter picks the value for the current level.
- Effect ops (the whole set, kept small): `damage, heal, status, dispel, projectile, area, line, cone, dash, blink, knock, pull, summon, spawnZone, shield, mana, setCooldown, chain, delay, repeat, if`. `if` takes a few fixed tests (`targetIsHero`, `hpBelow`, `hasStatus`).
- Zones (lingering areas) are entities with a radius, a tick period and an effect list.
- Passive abilities are statuses that never expire, with triggers: `onAttack, onAttacked, onCast, onKill, onDamaged, everyTick`.
- Escape hatch: an ability may name a `hook` function in a registry for one-off logic. Each hook needs a test.
- Validation at load: unknown op, missing field or bad range fails with the ability id and path.
- Cast point and backswing make abilities feel weighty. Moving during backswing cancels it (genre skill: animation canceling).

---

## 10. Deterministic randomness

**Decision: `sfc32` (or `xoshiro128**`) seeded per match. Several named streams. No `Math.random` in sim code.**

- `xoshiro128**` (Blackman and Vigna, prng.di.unimi.it) and `sfc32` (Chris Doty-Humphrey, PractRand) are fast in 32-bit JS math with `Math.imul` and `>>> 0`. Seed via `splitmix32` from one match seed.
- Streams: `sim` (crits, spawns), `ai` (bot choices), `fx` (visual only, may be used freely by render code). Bots draw only from `ai` so that changing a visual effect never changes a match.
- Crits and procs use pseudo-random distribution (chance grows after each miss, resets on a hit) so streaks are rare. Our own formula; the idea is common.
- Float rules for replays across browsers: sim code uses only `+ - * /`, `Math.sqrt`, `Math.floor/round`, `Math.fround` where needed. These are exactly rounded in IEEE 754. Trig in sim goes through our own table `sinT, cosT, atan2T` (4096 entries, linear interpolation). Render code may use `Math.sin` freely.
- Replay file: seed, game version, and the command list `[tick, player, order]`. A test runs it in node and checks a state hash every 300 ticks.

---

## 11. Bot AI

**Decision: utility AI for "what to do", small behavior trees for "how to do it". Lane units use a fixed priority rule list. Bots think at 5 Hz, staggered.**

### 11.1 Lane units
Fixed rules, cheap, the genre convention: follow the lane field; target the nearest enemy unit in aggro range; switch to an enemy hero who attacks an allied hero nearby (aggro draw, timed lock of 2 s); structures target lane units first, then heroes who attack allied heroes under them. These rules give the player tools (pulling aggro) and must be stable and readable.

### 11.2 Heroes (bots)
- Utility layer (Mark and Dill, IAUS): a set of options, each scored as the product of considerations mapped through response curves (linear, quadratic, logistic, step). Options: `farmLane, fightNearby, chaseKill, retreat, returnToHeal, pushStructure, defendStructure, roamToLane, takeCamp, buyRelics, useEscape`.
- Considerations: own health and mana ratio, enemy heroes seen near, allies near, threat at my spot (from the influence map), distance to safety, gold to spend, wave position, cooldowns ready, kill chance (estimated damage over 3 s vs target health), time of match.
- Hysteresis: the current option gets a +15% bonus so bots do not flip every think.
- Behavior trees run the chosen option: for example `fightNearby` = select target (lowest effective health in reach) -> use abilities by `ai.use` tags in a combo order -> attack -> kite if ranged.
- Last hitting: predict a lane unit's health at the moment my attack lands (sum incoming attacks from the damage queue's pending projectiles), attack when it will be under my damage.
- Skill shots: aim at predicted position `p + v * t`, with an error that depends on difficulty.
- Influence map: 48 x 48 (one per spatial hash cell), updated at 2 Hz: enemy threat (damage per second reach), ally support, structure danger, fog (last seen positions decay). Bots read it to choose safe spots and retreat paths.
- Difficulty knobs: think rate, reaction delay (150 to 600 ms queue on new threats), aim error, last-hit accuracy, how well they use the influence map, item choice quality.
- Team layer (light): a coordinator assigns lanes at start and calls group pushes or defends based on a team score. Bots may ignore a call if their own utility is far higher.

Test: bot-vs-bot matches in node to 20 minutes with fixed seeds; report winner, kills, structures lost, mean ticks per second, and any stuck units.

---

## 12. Animation

**Decision: characters are rigs of rigid low-poly parts (and a few skinned meshes for cloth and tails). Motion = short keyframe tables made from video references, blended, then procedural layers on top. Poses are held in steps for the pixel look.**

### 12.1 Rig
- A rig is a bone hierarchy: `{name, parent, rest offset, rest rotation}`. Each mesh part is attached to one bone (rigid). Soft parts (capes, tails, sleeves) are short skinned strips with 2 to 4 bones each.
- Pose = local rotation (quaternion) per bone plus root offset. 12 to 30 bones per character.
- Bone matrices go to the bone texture described in `rendering.md` 2.14.

### 12.2 Clips from video references
- Flow: generate an animation video (image to video) from a locked character reference -> extract frames (ffmpeg, 12 fps) -> in our clip tool, place joint markers on each key frame over the frame image -> solve bone rotations from the markers (2D markers + rig lengths + a facing hint give the 3D pose; the user fixes depth with a slider) -> save a keyframe table.
- Keyframe table: `{ fps: 12, loop: true, keys: [ { t: 0, bones: { hip: [qx,qy,qz,qw], ... }, root: [x,y,z] }, ... ], events: [ { t: 0.3, name: 'hit' }, { t: 0.1, name: 'footL' } ] }`. Events drive the sim's attack point and footstep sounds.
- Clips per hero: idle, run, attack (2 variants), cast (2 to 3), channel, hurt flinch, stun, death, victory. Lane units: idle, walk, attack, death.

### 12.3 Blending and layers
- Crossfade between clips over 0.1 to 0.2 s (slerp per bone). Additive layers: breathing, aim upper body toward target, hit recoil.
- Run cycle speed follows the actual ground speed (stride matching), so feet do not slide.
- Procedural layers (Rosen):
  - Hit recoil: a damped spring on the spine and head, kicked by the hit direction.
  - Lean into turns and acceleration from a spring on the root.
  - Foot IK: analytic two-bone IK per leg, foot target from the terrain height below; pelvis drops by the lowest leg's offset. Foot planting (Johansen): in stance the foot target is locked in world space.
  - Look-at: head and chest turn toward the target, clamped.
  - Secondary motion: tails, capes, ears and weapon tassels as FABRIK or verlet chains, gravity plus a spring back to rest.
- Pose step (pixel look): the final pose updates at a held rate (8 to 12 Hz for characters, from `rendering.md`), while position moves every frame. Sharp action frames (impact) can override the hold.
- Death: switch to a short clip, then a cheap ragdoll of 6 verlet points with stiff links for the last fall, then the body sinks.

### 12.4 Props and world objects
The same rig and spring tools animate banners, trees in the wind (a 3-bone sway with noise), structure crystals (bob and spin), lane gates and doors (keyframes), water wheels and lanterns (springs).

---

## 13. Procedural mesh tools

**Decision: all models are built in code from recipes at load: SDF shapes meshed with surface nets for organic forms, lathe and extrude for crafted forms, voxels with greedy meshing for blocky forms. Flat shading by default, vertex color and material id per face.**

- Output format: interleaved `position (3 x f32), normal (oct-encoded 2 x i16 or 3 x i8), color (4 x u8), material + bone (2 x u8)`; 16 or 20 bytes per vertex; `Uint16` indices.
- Builders:
  - `box, cylinder, cone, sphere(ico level), capsule, torus` with segment counts kept low (6 to 12) for the faceted look.
  - `lathe(profile, segments)`: pots, towers, columns, lanterns.
  - `extrude(shape2d, depth, bevel)` and `sweep(shape2d, path)`: walls, blades, roofs, roads, trims.
  - `sdf` graph: primitives (sphere, box, round box, capsule, cone, torus) with union, subtract, intersect, smooth union (Quilez `smin`), twist, bend, mirror. Meshed with naive surface nets (Lysenko) at a chosen voxel size, then decimated by merging near-flat faces. Use for creatures, rocks, roots, cliffs.
  - `voxels(grid, palette)` with greedy meshing (Lysenko): for crates, ruins, terrain trims.
  - Mesh ops: `merge, transform, mirror, flatNormals, smoothNormals(angle), paint(fn), jitter(seed, amount), decimate`.
  - Terrain: heightmap chunks (32 x 32 cells), with cliff steps generated as vertical faces where height jumps by a full level, so cliffs read as clean pixel ledges.
- Recipes are JSON or small JS functions in `content/`. Built meshes are cached in memory; optional cache in IndexedDB by recipe hash if load time grows.
- Tool: a model viewer page that shows a recipe with the full pixel renderer, rotating, next to its locked reference image, with a pixel diff of silhouette and palette.

---

## 14. Physics

We need little rigid-body physics. The game is a top-down battler on a heightfield.
- Units: kinematic movers on the nav grid (section 6). Height = terrain height at (x, y).
- Knockback, dashes, pulls: scripted motion over a fixed number of ticks along a curve, with wall stop via the clearance map.
- Visual physics (render time only): debris and gibs as points with gravity and ground bounce; verlet chains for cloth and tails; springs for bounce. None of it touches the sim.

---

## 15. Level description format

**Decision: one JSON file per map, plus binary layers as base64 run-length data. An in-page editor writes the same file.**

```js
{ format: 'hollow-crown-map', version: 1, id: 'sundered_vale', size: [192, 192], navCell: 0.5,
  layers: { height: 'rle:...', material: 'rle:...', walk: 'rle:...', regions: 'rle:...' },
  palette: 'vale_dusk', sun: { dir: [-0.4, -1, -0.3], color: '#ffd9a0', ambientUp: '#6a7cc0', ambientDown: '#3a2a3a' },
  lanes: [ { id: 'north', points: [[12, 20], [20, 170], [172, 180]] }, ... ],
  entities: [ { prefab: 'tower_t1', team: 0, at: [30, 40], yaw: 0.5 }, { prefab: 'camp_small', at: [80, 60] }, ... ],
  lights: [ { at: [50, 2, 60], color: '#ffb060', radius: 6, flicker: 0.2 } ],
  props: [ { recipe: 'pine_a', at: [...], yaw, scale, seed } ],
  zones: [ { id: 'river', kind: 'water', poly: [...] } ] }
```

- Prefabs (structures, camps, shops, spawners) are defined in content files, not in the map.
- Load builds: nav grid and clearance, flow fields, static spatial grid, terrain chunks, prop instances.
- Validation: lanes connect both bases; every walkable cell reachable from both bases; no prefab on a blocked cell; light count per tile under the renderer's cap.
- Multiple places (other arenas, a tutorial yard) use the same format.

---

## 16. Audio

**Decision: WebAudio only. Effects are synthesized from parameter sets (sfxr style) and baked to AudioBuffers at load. Music is a small step sequencer with lookahead scheduling. Nothing loads from files unless we later add a short voice set.**

- Graph: `voices -> per-category gain (sfx, ui, music, ambience) -> master -> compressor -> destination`. Compressor settings tame stacked impacts.
- Effect synth: oscillators (square, saw, sine, triangle, noise) with ADSR, pitch slide, vibrato, low and high pass filters, bit crush; layered patches (a hit = noise burst + low thump + metallic ring). Baked once with `OfflineAudioContext` so playback is a cheap buffer source.
- Variation: each play picks pitch +-5% and gain +-2 dB from the `fx` RNG stream.
- Voice limit: 32 at once; per sound a max (for example 4 lane-unit hits) and a 40 ms repeat guard. Priority by loudness and distance to camera.
- Spatial: stereo pan from screen x; gain from distance to camera center; off-screen events quieter. No HRTF panner (cost on phones).
- Music: a step sequencer with patterns per instrument (synth voices from the same engine), scheduled 100 ms ahead on `audioContext.currentTime` by a 25 ms timer (Wilson). States: menu, early game, fight (crossfade when a team fight starts), victory, defeat. Stingers on kills and structures falling.
- Ambience: looped noise beds filtered per region (river, forest, base hum).
- Start on the first user gesture (`resume()`); suspend on `visibilitychange` hidden. The repo's `qa/arcade/quiet.mjs` must get an entry for this page.

---

## 17. Input

**Decision: an action map that turns raw input into game commands. Desktop uses genre-standard mouse and keys. Touch uses a move stick and drag-to-aim ability buttons. Gamepad mirrors touch.**

- Raw sources: Pointer Events (mouse, pen, touch in one path), keyboard (`code`, not `key`, so layouts work), Gamepad API polled each frame, wheel for zoom.
- Desktop: right click = move or attack the unit under the cursor; `A` + left click = attack move; `S` = stop; `H` = hold; `Q W E R` (and `D F`) = abilities; `1-6` = relics; `Shift` = queue; `Space` = center camera on hero; `Y` = lock camera; edge pan and middle-drag pan; click on the minimap to move the camera, right click to move the hero.
- Cast modes: normal (press key, then click target, right click cancels), quick cast (cast at cursor on key press), quick cast on release (shows range while held). Setting per player.
- Picking: screen point -> ray -> intersect terrain height -> world point. Unit picking uses a screen-space distance to each visible unit's projected center and radius (forgiving), with the GPU id buffer from `rendering.md` as an exact fallback.
- Touch (phones): left thumb virtual stick for direct movement (sim gets a move order to a point 2 units ahead, refreshed each tick); right side buttons for attack and abilities. Tap an ability to cast on the auto-target; drag from it to aim (line or circle preview), release to cast, drag to the cancel zone to cancel. Auto-target: nearest enemy hero in range, else lowest-health unit. Camera follows the hero; drag on the minimap to look.
- Gamepad: left stick move; right stick aims the last pressed ability; face buttons attack and abilities; shoulder buttons relics; same auto-target as touch.
- All controls produce the same command objects, stamped with the tick, into the command queue. A key remap screen edits the action map; it is stored in `localStorage`.
- Touch targets are at least 44 px on the shorter side (repo rule).

---

## 18. UI in the same pixel style

**Decision: immediate-mode UI drawn by our renderer with a procedural bitmap font and 9-slice panels, on a pixel grid that is an integer multiple of the game's low-res buffer.**

- UI canvas scale: UI pixels = game pixels x integer k (usually the same S as the world, so 1 UI pixel = 1 game texel; 2 on small phones if text is too small).
- Font: glyphs defined in code as small bitmaps (5 x 7 for body, 7 x 11 for titles, with an outline pass), packed into an atlas at load. Kerning by glyph width. Numbers have a tabular variant for timers.
- Widgets as calls each frame: `panel, label, button, bar (health/mana with damage trail), icon (ability icons drawn by the engine from icon recipes: tiny meshes or shape lists rendered to an atlas), cooldown sweep (stepped in 16 steps), tooltip, list, slider, toggle`. Hot and active ids for input (Muratori).
- Batching: all UI quads in one dynamic buffer, one or two draw calls (atlas + flat color).
- World-space UI (health bars, damage numbers, ground rings) is drawn at low-res in the effects pass so it shares the pixel grid (`rendering.md` pass 7).
- Layout: anchors (corners, edges, center) with safe-area insets; separate layouts for landscape desktop, landscape phone and portrait phone. The HUD: hero portrait and bars, ability row, relic slots, minimap, gold, match clock, team score, kill feed.
- Minimap: a 2D render of the map's material layer at start plus unit dots and fog each frame, drawn as pixels.

---

## 19. Debug and test tools to build with the engine

- `?test` hooks: step N ticks, set seed, spawn, read state, take a low-res screenshot. Same pattern as the repo's other games.
- Overlays (toggle keys): nav grid and clearance, flow field arrows, paths, spatial hash cells, influence map, unit order states, AI scores per bot, sim and render ms.
- Node tests: loop timing, RNG streams, entity store, spatial hash queries, A* and string pulling, flow fields, avoidance (no overlaps after N ticks in a crowd), projectile sweep, status stacking, ability interpreter, replay determinism (state hash), bot match smoke.
- Tools: clip tool (markers over video frames to keyframes), model viewer with reference compare, map editor, sound designer (sliders over the synth parameters, export JSON), particle editor.

---

## 20. Our engine modules

Engine lives in `public/hollow-crown/engine/` as plain ES modules. Content (heroes, abilities, maps, recipes, sounds) lives in `public/hollow-crown/content/`. Tools live in `games/hollow-crown/tools/`, tests in `qa/hollow-crown/`. Everything under `core, sim, nav, ai, anim, mesh, level` must run in node with no DOM. Renderer modules are in `rendering.md` section 4 and are listed here only by their entry point.

| File | Responsibility | Public API |
| --- | --- | --- |
| `core/loop.js` | Fixed 30 Hz step, catch-up clamp, render alpha, pause and speed | `createLoop({ hz, step(tick), render(alpha, frameDt), now, raf, maxSteps }) -> { start(), stop(), stepN(n), tick, alpha, setSpeed(k), paused }` |
| `core/rng.js` | Seeded streams (sfc32 / splitmix32), PRD chance helper | `createRng(seed) -> { stream(name) -> { next(), int(a,b), range(a,b), pick(arr), chance(p) } }`, `prdChance(p, misses)` |
| `core/math.js` | Vectors, quaternions, matrices, deterministic trig tables | `v2, v3, q4, m4` helpers; `sinT(a), cosT(a), atan2T(y,x), angleDiff(a,b), clamp, lerp, smoothstep` |
| `core/events.js` | Typed event queue, flushed once per tick | `createEvents() -> { emit(type, data), on(type, fn), flush() }` |
| `core/pool.js` | Fixed-size pools and growable typed arrays | `createPool(n, make) -> { get(), release(o) }`, `typed(Type, n)` |
| `core/config.js` | Constants and quality ladder | `CONFIG = { hz:30, dt, maxEntities:2048, navCell:0.5, hashCell:4, ... }` |
| `sim/world.js` | Entity store: SoA fields, generational ids, masks, side tables, spawn queue | `createWorld(cap) -> { spawn(kindDef, props) -> id, despawn(id), alive(id), idx(id), has(id, MASK), each(MASK, fn), fields, side }` |
| `sim/hash.js` | Spatial hash rebuilt per tick; static grid | `createHash(w, h, cell) -> { rebuild(world), queryCircle(x,y,r,mask,out), queryRay(x0,y0,x1,y1,w,mask,out), nearest(x,y,r,pred) }` |
| `sim/move.js` | Desired velocity, avoidance, integration, overlap resolve, wall slide, stuck check | `stepMovement(world, hash, nav, dt)` |
| `sim/orders.js` | Order state machines and queues | `issue(world, id, order, queue)`, `stepOrders(world, ctx)` |
| `sim/stats.js` | Stat stages, dirty recompute, armor and ward math | `recompute(world, id)`, `markDirty(world, id)`, `reduce(amount, type, target)` |
| `sim/status.js` | Status apply, stack, tick, expire, flags | `applyStatus(ctx, target, def, source, opts)`, `dispel(ctx, target, level)`, `stepStatuses(ctx)`, `hasFlag(world, id, FLAG)` |
| `sim/ability.js` | Load and validate ability data; cast flow; effect interpreter; hook registry | `loadAbilities(defs) -> table`, `canCast(ctx, id, slot, target)`, `cast(ctx, id, slot, target)`, `runEffects(ctx, effects, scope)`, `registerHook(name, fn)` |
| `sim/projectile.js` | Tracking and free projectiles, swept hits, arcs | `spawnProjectile(ctx, spec)`, `stepProjectiles(ctx)` |
| `sim/combat.js` | Damage and heal queue, attack timing, deaths, bounty and experience | `queueDamage(ctx, ev)`, `resolveDamage(ctx)`, `stepAttacks(ctx)` |
| `sim/vision.js` | Team vision at 10 Hz, high-ground rules, fog grids for the renderer | `stepVision(ctx) -> { visible: Uint8Array[team], explored }`, `canSee(team, id)` |
| `sim/match.js` | Rules: waves, spawns, camps, respawn timers, win check, replay log, state hash | `createMatch({ map, content, seed, players }) -> { step(commands), state, hash(), replay() }` |
| `nav/grid.js` | Walk, cost, clearance (chamfer), regions, dynamic blockers | `createNavGrid(level) -> { walkable(cx,cy,r), cost(cx,cy), block(rect), unblock(rect), version, toCell(x,y), toWorld(c) }` |
| `nav/astar.js` | A* with heap and stamps, node budget, cache, nearest walkable goal | `createPathfinder(grid) -> { request(from, to, radius) -> handle, step(budget), result(handle) }`, `findPath(grid, from, to, radius)` (sync, tests) |
| `nav/smooth.js` | Line of sight on grid, string pulling, skip-ahead | `lineOfSight(grid, a, b, radius)`, `pull(grid, cells, radius) -> points` |
| `nav/flow.js` | Lane flow fields in tiles, incremental rebuild | `buildLaneField(grid, lanePoints, team) -> field`, `sample(field, x, y) -> [dx, dy]`, `refresh(field, dirtyRect, budget)` |
| `ai/lane.js` | Lane unit and structure targeting rules, aggro draw | `stepLaneAI(ctx)` |
| `ai/utility.js` | Curves, considerations, option scoring with hysteresis | `curve(type, params)`, `scoreOptions(brain, ctx) -> best`, `createBrain(profile)` |
| `ai/bt.js` | Tiny behavior tree runtime | `seq, sel, cond, act, timer, invert` builders; `tick(tree, bb) -> 'run' | 'ok' | 'fail'` |
| `ai/influence.js` | Threat and support maps at 2 Hz, last-seen decay | `createInfluence(w, h) -> { update(ctx), threat(x,y,team), safest(near, radius, team) }` |
| `ai/bot.js` | Hero bot: options, combos, last hits, aim prediction, difficulty | `createBot(heroId, difficulty) -> { think(ctx) -> commands }` |
| `anim/rig.js` | Bone hierarchy, rest pose, world matrices, bone texture rows | `createRig(def) -> { bones, pose, solve(rootMatrix) -> Float32Array }` |
| `anim/clip.js` | Keyframe tables, sampling, events, crossfade, additive layers | `loadClip(json)`, `sample(clip, t, pose)`, `createAnimator(rig, clips) -> { play(name, fade), update(dt, speed), events() }` |
| `anim/ik.js` | Two-bone IK, look-at, FABRIK chains | `twoBone(rig, upper, lower, end, target, pole)`, `lookAt(rig, bone, target, limit)`, `fabrik(points, lengths, target, iters)` |
| `anim/procedural.js` | Springs, foot planting, lean, recoil, verlet chains, pose stepping, mini ragdoll | `spring(k, d)`, `createFootPlanter(rig, legs)`, `createChain(n, len)`, `poseStep(animator, hz)`, `ragdoll(rig)` |
| `mesh/build.js` | Primitive and ops builders, vertex format | `box, cylinder, cone, sphere, capsule, torus, lathe, extrude, sweep, merge, transform, mirror, flatNormals, smoothNormals, paint, jitter, decimate` -> `{ positions, normals, colors, attrs, indices }` |
| `mesh/sdf.js` | SDF graph and surface nets mesher | `sdf.sphere/box/roundBox/capsule/cone/torus`, `union, subtract, intersect, smoothUnion, twist, bend, mirror`, `meshSdf(fn, bounds, voxel) -> mesh` |
| `mesh/voxel.js` | Voxel grids and greedy meshing | `createVoxels(w, h, d)`, `greedyMesh(vox, palette) -> mesh` |
| `mesh/terrain.js` | Heightmap chunks with stepped cliffs | `buildTerrain(level, chunk) -> meshes[]`, `heightAt(x, y)` |
| `mesh/recipes.js` | Recipe runner and cache by hash | `buildRecipe(recipe, seed) -> mesh`, `cached(hash)` |
| `level/load.js` | Parse, decode RLE layers, validate, instantiate prefabs | `parseLevel(json) -> level`, `validate(level) -> errors[]`, `instantiate(level, match)` |
| `level/encode.js` | Write maps for the editor | `encodeLevel(level) -> json`, `rle(Uint8Array)`, `unrle(str)` |
| `audio/engine.js` | Context, buses, voices, limits, pan and distance, gesture start, visibility suspend | `createAudio() -> { unlock(), play(id, { x, y, gain }), setBus(name, gain), suspend(), resume() }` |
| `audio/synth.js` | sfxr-style patches baked with OfflineAudioContext | `bake(patch) -> Promise<AudioBuffer>`, `bakeAll(patches)` |
| `audio/music.js` | Step sequencer, lookahead scheduler, states, stingers | `createMusic(audio, songs) -> { setState(name), sting(name), stop() }` |
| `input/input.js` | Raw pointer, keyboard, wheel, gamepad state | `createInput(canvas) -> { pointers, keys, pads, wheel, poll(), consume() }` |
| `input/actions.js` | Action map, cast modes, remap, picking, command building | `createActions(input, map, camera, picker) -> { update(frame) -> commands[], remap(action, code), mode }` |
| `input/touch.js` | Virtual stick, ability buttons with drag-to-aim and cancel, auto-target | `createTouchControls(layout) -> { update(input) -> commands[], draw(ui) }` |
| `ui/font.js` | Procedural bitmap fonts into an atlas | `createFont(glyphs, opts) -> { measure(text), drawText(batch, text, x, y, color) }` |
| `ui/imgui.js` | Immediate-mode widgets, layout anchors, safe areas | `createUI(renderer, font) -> { begin(frame), panel, label, button, bar, icon, cooldown, tooltip, list, slider, toggle, end() }` |
| `ui/hud.js` | Game HUD and minimap built on imgui | `drawHud(ui, match, player)`, `drawMinimap(ui, match, fog)` |
| `render/index.js` | Pixel renderer (see `rendering.md`) | `createRenderer(canvas, opts) -> { beginFrame(camera, alpha), drawWorld(scene), drawEffects(list), drawUI(batch), endFrame(), resize(), stats }` |
| `game/main.js` | Wires match, renderer, audio, input, UI; screens (title, pick, match, result); `?test` hooks | `boot(canvas, options)`, `window.__hc` test API |

Rules for builders:
- A module imports only from `core/` and the modules it needs, by path. No cycles.
- No allocation in the sim tick after warm-up. Check with a heap-size test in the bot match.
- Sim never reads render, audio, input or DOM. Render reads sim state; it never writes it.
- Each folder gets an `index.js` that re-exports its public API, and a contract file (`engine/API.md`) is written before the build starts.
