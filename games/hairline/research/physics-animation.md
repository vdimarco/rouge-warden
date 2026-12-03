# Platformer physics and procedural animation

Research for Hairline. Short sentences. Every fact has a tag.

Tags:
- [CODE] read from published source code in this session (strongest).
- [SEARCH] a web search result snippet. Not opened in full.
- [MEMORY] from the author's prior knowledge. Not re-checked here. Treat as "unverified" until checked.
- [CALC] computed here from [CODE] numbers.
- [PROPOSED] a design choice for Hairline. Not a fact about another game.

Network note: raw.githubusercontent.com worked. Many other hosts (maddymakesgames.com, deadcells.wiki.gg, andreasaristidou.com) did not resolve. So many facts below rest on search snippets or memory. These are marked.

## 1. Controller feel numbers

### 1.1 Celeste [CODE]
Source: `Source/Player/Player.cs` in github.com/NoelFB/Celeste (published by the developers). Units are pixels and seconds. Celeste's view is 320x180. The player hitbox is 8x11 px (`normalHitbox = Hitbox(8, 11, -4, -11)`), ducking 8x6.

| Name | Value | Meaning |
|---|---|---|
| Gravity | 900 px/s^2 | |
| MaxFall | 160 px/s | terminal speed |
| FastMaxFall | 240 px/s | holding down, accel 300 px/s^2 |
| HalfGravThreshold | 40 px/s | gravity x0.5 while jump held and abs(vy) < 40 (apex hang) |
| MaxRun | 90 px/s | |
| RunAccel | 1000 px/s^2 | |
| RunReduce | 400 px/s^2 | decel when over max speed |
| AirMult | 0.65 | air accel is 65% of ground accel |
| JumpGraceTime | 0.1 s | coyote time (6 frames at 60 fps) |
| JumpSpeed | -105 px/s | initial jump speed |
| JumpHBoost | 40 px/s | extra horizontal speed on jump |
| VarJumpTime | 0.2 s | while button held, vy is clamped to at most the jump speed |
| CeilingVarJumpGrace | 0.05 s | |
| UpwardCornerCorrection | 4 px | nudge around a ceiling corner |
| DashSpeed / DashTime | 240 px/s / 0.15 s | |
| EndDashSpeed | 160 px/s | |
| WallJumpForceTime | 0.16 s | |
| WallSlideTime | 1.2 s | slide speed lerps from 20 to MaxFall |
| JumpThruAssistSpeed | -40 px/s | pushes you up through a one-way platform edge |
| Freeze (hit stop) | 0.05 s common, 0.1 s on big events, 0.01 s tiny | `Celeste.Freeze(.05f)` etc. |
| Directional shake | 0.1 s | on bounces |

Not in the file: the jump input buffer time. The code only calls `Input.Jump.ConsumeBuffer()`. The buffer length lives in the input class, which is not in the public repo. I recall 0.08 s [MEMORY, unverified].

How the jump works [CODE]. The variable jump holds vy at -105 for up to 0.2 s while jump is held. Releasing the button sets the timer to 0 at once. Gravity then pulls normally. Near the apex gravity halves while jump is held.

[CALC] A 60 Hz simulation of this gives an apex of about 24 px (3 tiles of 8 px, 2.2 player heights) and about 0.37 s to the apex.

Squash and stretch values in the same file [CODE]: jump `Scale = (0.6, 1.4)`. Fast fall lerps to `(0.5, 1.5)`. Wall bounce `(0.5, 1.5)` and `(1.5, 0.5)`. Scale returns to 1 at 1.75 per second (`Calc.Approach(scale, 1, 1.75 * dt)`), so a squash lasts about 0.23 s.

Third-party summaries give 5 to 6 frame coyote and buffer, and a rise/fall ratio of 1.4 [SEARCH, conflicts, unverified]. The code says 6 frames of coyote (0.1 s). Trust the code.

### 1.2 Other games
- Super Meat Boy: Tommy Refenes called the air control "a lot of duct tape physics". He spent about two months tuning it [SEARCH: gamedeveloper.com "Making Meat Boy Move" and other pages]. No official numbers found. Do not quote any.
- Hollow Knight: a modder claim says 5 frame coyote, no buffer, a rise/fall gravity ratio of 1.6, and apex near 0.32 s [SEARCH, one site, no method, unverified]. A dev blog says the jump is a cancel: release cuts the ascent [SEARCH]. No datamined numbers found.
- Dead Cells: the roll makes the player invulnerable (lead designer Sebastien Benard, quoted in press) [SEARCH]. Reviews call the i-frames "generous" [SEARCH]. Rolling into an enemy body pushes the player through it [SEARCH]. Exact frame counts not found. Mark "unverified". The existing file `research/deadcells-gameplay.md` may hold more.
- Roll in Hairline: treat as design, not copy. See the table in section 11.

### 1.3 Deriving a jump from design targets
Method [SEARCH: Kyle Pittman, GDC 2016, "Math for Game Programmers: Building a Better Jump"; formulas also in GDQuest "Kinematic jump formulas"]. Pick height H and time to apex t.
- g = 2H / t^2
- v0 = 2H / t
- Check: v0 = sqrt(2 g H)

Use a higher gravity on the way down than up (fall gravity larger) so the jump feels snappy. A pure parabola feels floaty [SEARCH]. Add a short low-gravity hang at the apex, like Celeste's half gravity below 40 px/s [CODE].

Worked check [CALC] with H = 24 px, t = 0.37 s: g = 351 px/s^2, v0 = 130 px/s. This is different from Celeste's 900/105 because Celeste holds speed constant for 0.2 s. Both shapes are valid. Hairline should use the Celeste shape (hold, then gravity) because it gives a clean variable jump.

## 2. Input rules that make it forgiving
- Coyote time: after leaving a ledge, a jump still works for N ms. Celeste 100 ms [CODE].
- Jump buffer: a press just before landing fires on landing. Typical 80 to 100 ms [MEMORY, Celeste about 80 ms, unverified].
- Variable jump: releasing cuts the rise [CODE].
- Corner correction: nudge up to 4 px around a ceiling corner when jumping [CODE: `UpwardCornerCorrection = 4`]. Same idea sideways when running into a ledge.
- Air control: 65% of ground accel in the air [CODE].
- Apex hang: half gravity when slow and jump held [CODE].
- Consume rules: one press may fire only one action (jump or roll). `ConsumeBuffer()` clears it [CODE].

## 3. Tile collision, slopes, one-way platforms

### 3.1 Integer pixels with a float remainder (TowerFall and Celeste)
Maddy Thorson's article "Celeste & TowerFall Physics" [SEARCH snippet; the page did not load]. Positions are integers. Each frame the movement is added to a float remainder. The object moves by round(remainder) whole pixels, one pixel at a time, and the remainder keeps the rest. Solids use the same scheme. A rider moves with its platform.

Why use it: no float drift, exact pixel collision, a deterministic replay, and it fits a pixel-art look.

Pseudocode for X:
```
remX += dx
move = round(remX); remX -= move
sign = sign(move)
while move != 0:
  if !solidAt(x + sign, y): x += sign; move -= sign
  else: onHitX(); break
```
For Hairline the world renders at 480x270 with 1 world pixel equal to 1 render pixel. The same scheme fits.

### 3.2 Swept AABB
Used for fast bodies and bullets. Test the moving box against a tile as a ray against an expanded box (Minkowski sum). Return the entry time t in [0,1] and the normal. Slide along the normal for the remaining 1 - t. Source: Gamedev "Swept AABB" tutorials and Real-Time Collision Detection by Christer Ericson (2004), ch. 5 [MEMORY, unverified here].

With a 1 px stepper (3.1), the pixel walk already acts as a sweep. Use true swept AABB only for particles and projectiles that move more than 1 tile per tick. The max speed in the table is below 1 tile per tick for the player, so no tunnelling.

### 3.3 Slopes
Approach A: a height map per tile column (an array of 8 or 16 heights). The body's bottom center samples the height at its x. Snap y to the surface when the feet are within a small step distance. This is the classic approach from the SPG (Sonic Physics Guide, info.sonicretro.org) [SEARCH snippet: page exists; contents not read].
Approach B: treat 45 degree slopes as special tiles. While walking down, add a snap of up to 1 px per pixel moved so the body sticks to the slope instead of flying off.

Pick A with heights for 45, 22.5 and flat tiles. Keep slope speed flat (no gravity slide) to keep the feel simple. [PROPOSED]

### 3.4 One-way platforms
Rules [CODE-derived from Celeste's `JumpThru` handling]:
- Collide only when moving down (vy >= 0).
- Collide only if the body's feet were at or above the platform top on the previous tick.
- Holding down plus jump drops through (ignore the platform for about 0.2 s).
- If you jump up and clip the edge, nudge up 40 px/s so you pass (`JumpThruAssistSpeed = -40`) [CODE].

### 3.5 Moving platforms
From the same article [SEARCH]: move the solid first, then carry riders by the same integer step, then push anything it overlaps. If a rider cannot move, it is squished. Give carried actors the platform velocity at jump: Celeste adds "lift speed" capped at -130 vertical and 250 horizontal (`LiftYCap`, `LiftXCap`) [CODE].

## 4. Fixed timestep with interpolation
Source: Glenn Fiedler, "Fix Your Timestep!" gafferongames.com [SEARCH: summary only].
```
acc += min(frameTime, 0.25)
while acc >= dt: prev = cur; step(cur, dt); acc -= dt
alpha = acc / dt
draw(lerp(prev, cur, alpha))
```
- dt = 1/60 s. Cap the frame time (a spiral of death otherwise) [SEARCH].
- Interpolate render positions only. With integer pixel positions (3.1) lerp, then round at draw time so pixels do not shimmer. On a 60 Hz screen alpha is almost 0 or 1, so rounding is safe.
- Store `prev` for every part that is drawn.
- Read input once per tick, not once per frame. Keep a press buffer at tick granularity.

## 5. Verlet ropes, tails, cloth
Source: Thomas Jakobsen, "Advanced Character Physics", IO Interactive, GDC 2001 [SEARCH: confirmed title, author and venue].
```
for each point:  tmp = x;  x += (x - prev) * damping + a * dt*dt;  prev = tmp
repeat K times:  for each stick (a,b,len): satisfy distance
                 for each collider: push points out
```
- K = 4 to 8 iterations for a tail or scarf. Fixed K, fixed order.
- Pin the root point to the body's bone every tick.
- Damping 0.98 to 0.995.
- Gravity weak on the tail: a scale of 0.3 to 0.5 of body gravity [PROPOSED].
- Rigid collisions: one pass against tile solids by projecting the point out.
- Cost: O(points + sticks) [SEARCH]. A 12 point tail with K = 6 is about 72 distance solves.
- Jakobsen does not target rigid bodies [SEARCH, forum]. Do not use it for crates.

## 6. Particles
- Pool of structs in typed arrays (position, velocity, life, size, color index). No allocation per frame.
- Simulate on the fixed tick. Draw as batched quads in the low-res target.
- Types: dust puff on land (4 particles, Celeste uses `Dust.Burst(..., 4)` on jump [CODE]), hit sparks, debris, heat shimmer, embers.
- Pixel particles: 1 to 2 px, palette colors only, no alpha blend. Use dithering or a size shrink for fade.
- Hard sci-fi tie: debris from a hit is "contamination particles" in the codex. Tin debris at the EUV tier. Use the same pool with different tint [PROPOSED].
- Budget: 2048 live particles max. Drop the oldest first [PROPOSED].

## 7. 2D skeletal rig

### 7.1 Forward kinematics (FK)
Each bone has a local angle, length and parent. World position = parent transform times local. Clips store local angles. Store angles in degrees with 1 decimal in data.

### 7.2 Two-bone IK (legs, arms)
Analytic, one solution, exact. Given the root, target and bone lengths a and b, and d = distance(root, target) clamped to [|a - b|, a + b]:
- cos(knee) = (a^2 + b^2 - d^2) / (2ab) (law of cosines)
- Bend direction is a sign flag (knee forward or back).
- Use it for foot planting on slopes and for hand reach.

### 7.3 FABRIK
Source: Aristidou and Lasenby, "FABRIK: A fast, iterative solver for the Inverse Kinematics problem", Graphical Models 73(5), 243-260, 2011, doi 10.1016/j.gmod.2011.05.003 [SEARCH: confirmed citation]. A later paper adds joint constraints (Computer Animation and Virtual Worlds, 2016) [SEARCH].
Algorithm [MEMORY of the paper, standard]:
1. If the target is out of reach, stretch the chain straight toward it.
2. Else repeat: backward pass puts the end on the target and walks to the root, keeping bone lengths. Forward pass puts the root back and walks to the end. Stop when the end is within tolerance or after N iterations.
- It works on positions, so it needs no trig or matrices. Good for tails, tentacles, long limbs.
- Use N = 8, tolerance 0.25 px [PROPOSED].
- Use FABRIK for chains with 3 or more bones. Use two-bone IK for legs.

### 7.4 Procedural rendering
No sprite sheets (brief). Each bone draws a shape (capsule, polygon) with its own normal-lit material into the low-res target. Parts attach with a z-order table.

## 8. Keyframe clips, easing, blending
Clip data format [PROPOSED]:
```
clip: { name, fps: 12, loop, events:[{t, type}], keys:[ {t, pose:{bone:angle,...}, ease:"outCubic"} ] }
```
- Time in seconds. Sample at the fixed tick.
- Easing: linear, inQuad, outQuad, inOutCubic, outBack. Robert Penner's easing equations [MEMORY].
- Angles interpolate along the shortest arc.
- Blend two clips by weight w: angle = lerp(a, b, w). Cross fade over 0.08 to 0.15 s [PROPOSED].
- Layers: lower body from the run clip, upper body from the attack clip, with a bone mask.
- Events in clips: footstep, hit window open and close, spawn effect. This ties attack frames to data [PROPOSED].
- Animation on twos or threes (hold each pose for 2 to 3 ticks) gives a hand-drawn look. Dead Cells is known for fluid 3D-to-pixel motion; see `deadcells-look.md` [project file].

## 9. Secondary motion with springs
Damped spring on a value x toward target T (semi-implicit Euler, stable):
```
a = k*(T - x) - c*v;  v += a*dt;  x += v*dt
```
- Critical damping: c = 2*sqrt(k). Use a ratio 0.5 to 0.8 of that for a little overshoot.
- Use for: head or antenna lag, cape sway, camera follow, UI.
- Drive the spring target from the body's acceleration to get drag lag.
- Rule: stiffness k in 80 to 400 for small parts [PROPOSED].
- Hard sci-fi tie: at small scales, inertia matters less than viscous drag. At low Reynolds number the motion is overdamped (Purcell, "Life at low Reynolds number", Am. J. Phys. 45, 3, 1977 [MEMORY, unverified here]). So the small tiers should use a high damping ratio (1.0 or more). This is a place where the feel can match the science.

## 10. Squash and stretch, hit stop, shake

### 10.1 Squash and stretch
Keep volume: sx * sy about 1. Celeste uses `(0.6, 1.4)` on jump and decays to 1 in about 0.23 s [CODE]. Land squash `(1.2, 0.8)` is typical [PROPOSED]. Apply the scale at the feet, not the center, so the body does not float.

### 10.2 Hit stop
Freeze game time for a few ticks on a hit. Celeste: 50 ms common, 100 ms big, 10 ms tiny [CODE]. Dead Cells: not measured here [unverified]. Rule [PROPOSED]: light hit 3 ticks (50 ms), heavy hit 6 ticks (100 ms), kill 8 ticks. Freeze the attacker and the victim. Let particles and the camera keep running. Shake the sprites in the freeze for a tiny jitter (1 px).

### 10.3 Screen shake
Talks: "Juice it or lose it" (Jonasson and Purho, 2012) and "The Art of Screenshake" (Jan Willem Nijman, Vlambeer, 2013) [SEARCH: both confirmed as real talks]. Their rules, as commonly summarized [MEMORY]:
- Shake scales with the event size.
- Use a decaying trauma value, shake = trauma^2 (Squirrel Eiserloh, "Juicing Your Cameras With Math", GDC 2016 [MEMORY, unverified]).
- Prefer directional shake along the hit direction. Celeste has `DirectionalShake(dir, 0.1 s)` [CODE].
- Offset in whole pixels in a pixel game. Never rotate the pixel art.
- Always give an option to turn shake off.

## 11. Turning reference video frames into keyframes
No ML libraries (brief). The pipeline is a set of small tools.

1. Extract. `ffmpeg -i clip.mp4 -vf fps=12,scale=480:-1 frames/%03d.png`. ffmpeg is a plain tool, not ML. Frame rate: choose 12 fps for the data. Look at all frames at 24 or 30 fps once to find the key poses.
2. Pick key poses by eye: contact, down, passing, up for a run cycle (the four standard walk poses, from Richard Williams, "The Animator's Survival Kit" [MEMORY]).
3. Mark joints. A small browser tool shows a frame. The user (or an agent reading the image) clicks the 10 to 14 joints: head, neck, shoulder, elbow, hand (both sides), hip, knee, foot (both sides). It saves a JSON table of x, y per joint per frame. Click targets are snapped to the zoom grid.
4. Convert to angles. For each bone, angle = atan2(child - parent). Local angle = world angle - parent world angle. Normalize to (-180, 180]. Bone length = median length over frames. Compare bone length per frame with the median: a large error means a bad click. This check is the only "validation" needed.
5. Pose table (data):

   | frame | t | root | spine | head | thighL | shinL | thighR | shinR | upperArmL | foreArmL | ... |
   |---|---|---|---|---|---|---|---|---|---|---|---|
   | 0 | 0.00 | (x,y) | deg | deg | deg | deg | deg | deg | deg | deg | |

6. Fit to the rig. Scale all lengths to the Hairline carrier's bones. Keep angles. Keep root motion separate: store the root path and speed, so the foot does not slide (feet speed on the ground equals the root speed in stance).
7. Onion-skin compare tool. Draw the rig pose over the reference frame at 50 percent alpha. Also draw the previous and next key as ghost outlines in two colors. Toggle: side by side, overlay, and a diff (abs per channel of rig silhouette vs a thresholded reference silhouette). Report one number: percent of silhouette pixels that differ (IoU). Use IoU as the critic's score. No ML needed, just pixel math. This matches the BRIEF's "reference-compare overlay (side by side and diff)".
8. Loop check. Frame N must match frame 0 within 1 degree per joint. Show the max error.
9. Ease and timing. Compare the clip timing with the reference with a time plot: foot height vs t for both. Adjust easing until the curves overlap.
10. Cleanup. Round to 0.5 degree. Delete keys between two keys if linear interpolation predicts them within 1 degree.

History note: rotoscoping from filmed movement has a long record in games. Jordan Mechner filmed his brother for Prince of Persia (1989) [MEMORY, unverified here]. Muybridge's photo sequences (1878 to 1887) are the standard public domain reference for gait [MEMORY]. Hairline's reference is the user's video and any clips made via Viggle PINOC (see the repo's `higgsfield/models3d`).

Hard sci-fi note on motion: a human-scale gait does not scale down. A body at 70 um swims, it does not run (Reynolds number far below 1) [MEMORY, Purcell 1977]. So the early (human-like carrier) clips follow real gait data, and later tiers should use crawling, flagellar or surface-tension motion. The game license: keep run and jump feel at every tier, and say so in the codex.

## 12. Build recommendations (short)
1. Use the Celeste integer-pixel scheme plus the Celeste constants as the starting point. They are verified.
2. 60 Hz fixed step, interpolated render, input buffered per tick.
3. One state machine for the player: ground, air, roll, attack, hurt. Each state owns its clip and its timers.
4. Rig: FK clips plus two-bone IK for legs, FABRIK for the tail, Verlet for loose cloth, springs for head lag.
5. Feedback: hit stop and shake come from data in the attack clip events.
6. Tools: frame extractor, joint marker, pose table exporter, onion-skin and IoU compare, clip viewer.

## 13. Proposed numbers for Hairline
Render target 480x270. That is 1.5x Celeste's 320x180, so the player is scaled up by 1.5 and speeds by 1.5. Celeste values are [CODE]; all Hairline values are [PROPOSED] and need playtest.

| Item | Celeste [CODE] | Hairline proposal | Note |
|---|---|---|---|
| Tick | 60 Hz | 60 Hz fixed | |
| Player hitbox | 8x11 px | 12x18 px | stand; 12x10 roll/duck |
| Gravity | 900 px/s^2 | 1350 px/s^2 | x1.5 |
| Fall gravity mult | 1.0 | 1.15 | snappier fall |
| Max fall | 160 px/s | 240 px/s | |
| Fast fall max | 240 px/s | 330 px/s | down held |
| Apex half-gravity threshold | 40 px/s | 60 px/s, jump held | |
| Jump speed | -105 px/s | -160 px/s | |
| Variable jump hold | 0.2 s | 0.2 s | release cuts at once |
| Jump apex height | about 24 px [CALC] | about 54 px | 4.5x player height of 12 |
| Coyote time | 0.1 s | 0.1 s (6 ticks) | |
| Jump buffer | about 0.08 s [unverified] | 0.1 s (6 ticks) | |
| Run max | 90 px/s | 135 px/s | |
| Run accel | 1000 px/s^2 | 1500 px/s^2 | |
| Run decel (stop) | 400 px/s^2 [over-speed] | 1800 px/s^2 | tight stop |
| Air accel mult | 0.65 | 0.65 | |
| Ceiling corner fix | 4 px | 6 px | |
| Ledge side nudge | n/a | 4 px | |
| One-way assist | 40 px/s | 60 px/s | |
| Roll | dash 0.15 s [dash] | 0.40 s, speed 200 px/s | design, not a Celeste value |
| Roll i-frames | n/a | ticks 3 to 15 of 24 (0.05 to 0.25 s) | Dead Cells exact data unverified |
| Roll cooldown | 0.2 s [dash] | 0.15 s after end | |
| Wall slide max | 20 px/s | 30 px/s | tier unlock only |
| Hit stop | 0.05 / 0.1 s | light 3 ticks, heavy 6, kill 8 | |
| Shake | 0.1 s | trauma 0.3 / 0.5 / 0.8; decay 1.5 per s; max 4 px | whole pixels |
| Squash on jump | (0.6, 1.4) | (0.75, 1.25) | milder |
| Squash on land | n/a | (1.25, 0.75), 0.2 s | |
| Squash decay | 1.75 per s | 4 per s | |
| Verlet tail | n/a | 10 points, 3 px sticks, K = 6, damping 0.985 | |
| FABRIK | n/a | N = 8, tol 0.25 px | |
| Blend time | n/a | 0.1 s | |
| Spring head lag | n/a | k = 200, damping ratio 0.6 | |
| Particles max | n/a | 2048 | |
| Camera | n/a | spring k = 60, damping ratio 1.0 | see `deadcells-gameplay.md` |

Check that the apex height of 54 px with H = 4.5 x player height reaches a 3 tile ledge (tile 16 px: 3 tiles = 48 px). Under this, a 3 tile gap-up is just reachable. Playtest this first.

## Sources
- Celeste source code, github.com/NoelFB/Celeste, `Source/Player/Player.cs` [CODE, read].
- Maddy Thorson, "Celeste & TowerFall Physics", maddymakesgames.com [SEARCH only].
- Thomas Jakobsen, "Advanced Character Physics", GDC 2001 [SEARCH].
- Andreas Aristidou and Joan Lasenby, "FABRIK", Graphical Models 73(5), 2011 [SEARCH].
- Glenn Fiedler, "Fix Your Timestep!", gafferongames.com [SEARCH].
- Kyle Pittman, "Math for Game Programmers: Building a Better Jump", GDC 2016 [SEARCH]; GDQuest "Kinematic jump formulas" [SEARCH].
- Jonasson and Purho, "Juice it or lose it" (2012); Nijman, "The Art of Screenshake" (2013) [SEARCH].
- Sonic Physics Guide, info.sonicretro.org [SEARCH, page exists].
- Game Developer, "Making Meat Boy Move" [SEARCH].
- Purcell, "Life at low Reynolds number", Am. J. Phys. 45(1), 3-11, 1977 [MEMORY].
- Williams, "The Animator's Survival Kit" [MEMORY]. Ericson, "Real-Time Collision Detection" [MEMORY].

## Unverified list
Celeste jump buffer time. All Hollow Knight and Super Meat Boy numbers. Dead Cells roll frame counts and hit stop. Eiserloh trauma formula. Mechner and Muybridge notes. Purcell citation page numbers.
