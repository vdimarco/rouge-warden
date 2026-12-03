# Top down view (Tier B) for Hairline

Status: partial. Web search worked, but returned snippets only. No page was fetched. Every fact below is tagged: "sourced" (seen in a search result), "design" (my number, to tune), or "unverified" (from memory, not checked).
Scope: Tier B is the die floor plan seen from above. 8-way movement, no gravity, walls and traces cast shadows. See BRIEF item 13.

## Sources
- T1: Enter the Gungeon wiki, Dodge Roll (Move). https://enterthegungeon.wiki.gg/wiki/Dodge_Roll_(Move)
- T2: Steam community threads on Gungeon i-frames (anecdotal). https://steamcommunity.com/app/311690/discussions/0/368542585858479737
- T3: Fan-made Hades stats document (Google Doc, unofficial). https://docs.google.com/document/d/1TrGT9IU42fUCIBLpBgCrBioVCjg_u82acutfbcu82kM
- T4: Hades on Wikipedia (isometric view). https://en.wikipedia.org/wiki/Hades_(video_game)
- T5: Jan Willem Nijman (Vlambeer), "The Art of Screenshake", INDIGO Classes. Via Game Developer: https://gamedeveloper.com/design/vlambeer-co-founder-shares-advice-on-building-better-action-games
- T6: Infovore, "Making Game Feel", quoting the Rock Paper Shotgun interview (camera offset about 6 px toward aim, decaying shake). https://infovore.org/?p=5275
- T7: Amit Patel, "2D Visibility", Red Blob Games. https://www.redblobgames.com/articles/visibility/
- T8: Visibility polygon, Wikipedia (angular sweep dates from 1985-86). https://en.wikipedia.org/wiki/Visibility_polygon
- T9: Jonathan Whiting, "2D Tilemap Collision". https://jonathanwhiting.com/tutorial/collision/
- T10: Phaser Ninja physics `Circle.js` (circle vs tile by Voronoi region). https://unpkg.com/phaser@2.2.1/docs/Circle.js__.html
- T11: Lecture notes, Southampton, IC design (row flipping shares rails). https://www.southampton.ac.uk/~bim/notes/icd/lecture/pdf_old/icd06x.pdf
- T12: US patent 8513978, Power routing in standard cell designs. https://patents.google.com/patent/US8513978
- T13: Smith, "Application-Specific Integrated Circuits", ch. 17 routing. https://www10.aeccafe.com/book/ASIC/CH17/CH17.2.htm
- T14: US patent 6900540 (preferred direction alternates between layers). https://patents.google.com/patent/US6900540
- L: `research/lighting-shadows.md` (S1 to S20 are cited from it).

## 1. Camera angle: pure top down or 3/4
- Hades is shown in an isometric view (T4, sourced). I did not find the exact tilt angle. Unverified.
- Gungeon and Nuclear Throne use a 3/4 tilt with tall sprites: you see the front of characters and the top of walls. (Common knowledge, unverified here.)
- Decision for Hairline: **pure plan view with a small fake lean (design).** Reasons:
  1. A floor plan is a plan. Wires, vias, cells and pads are flat shapes seen from above. A 3/4 tilt hides the truth of the layout.
  2. Wall shadows from pure plan lighting are simple (section 6). In 3/4 every wall needs a front face to draw.
  3. Procedural characters are cheaper from above (section 3).
- Add depth cheaply: draw metal wires as raised strips with a 1 to 2 px lit edge and a 2 to 3 px drop shadow. Taller things (pads, capacitors, bond wires) get a longer shadow. That reads as height without a tilt.
- Metal layers can be shown as stacked levels with a parallax shift of 1 px per level at the screen edge (design). Do not use real perspective. Real 3D belongs to Tier C.
- Camera values at 480x270 (design): look-ahead toward aim of 6 px (T6 sourced for Nuclear Throne), smoothing about 0.12 s, room-edge clamp, shake decaying in about 0.15 s.

## 2. Feel numbers

Hades, Gungeon and Nuclear Throne exact values were NOT found. I give the sourced hints and my own start values. Units: the low-res grid, 480x270, 1 px = 1 unit. A human-sized hero is about 12 px wide (design). 60 Hz fixed step.

| Item | Value | Status |
|---|---|---|
| Gungeon dodge roll directions | 8, from input (T1) | sourced |
| Gungeon roll i-frames | start after frame 1, cover about 3/4 of the roll (T2) | anecdotal |
| Gungeon roll: kills mid-roll keep momentum (T1) | yes | sourced |
| Hades dash length | 7 frames, pivot dash 10 frames (T3) | unofficial doc, unverified |
| Hades run speed | 2.17 (unit not stated, T3) | unofficial doc, unverified |
| Hades dash i-frames | "a few frames in the middle" (guides) | sourced, vague |
| Nuclear Throne camera offset toward aim | about 6 px (T6) | sourced via blog |
| Max run speed | 90 px/s (7.5 body widths/s) | design |
| Time to full speed | 0.08 s (5 frames), accel 1100 px/s^2 | design |
| Time to stop | 0.06 s (4 frames), decel 1500 px/s^2 | design |
| 8-way diagonal | normalize the input vector. Never add 1.41x speed | design (standard practice) |
| Turn feel | no turn lag. Facing follows aim at once | design |
| Dodge roll duration | 0.30 s (18 frames) | design |
| Roll distance | 48 px (4 body widths), peak speed 190 px/s | design |
| Roll i-frames | frames 3 to 14 (12 frames, 0.2 s) | design |
| Roll recovery | 4 frames, then free move. Cancel into attack from frame 12 | design |
| Roll cooldown | 0.15 s after end | design |
| Roll curve | fast start, ease-out. v = peak x (1 - t^2) | design |
| Input buffer | 6 frames (0.1 s) | design |
| Hit stop on player hit | 4 to 6 frames | design |
| Hit stop on enemy hit | 2 to 3 frames | design |
| Shake on hit | 2 px amplitude, decays in 0.15 s | design |
| Melee wind-up / active / recovery | 6 / 4 / 10 frames | design |
| Player hitbox (circle) | radius 4 px. Hurtbox slightly smaller than art | design |
| Wall collision circle | radius 5 px | design |
| Enemy projectile speed | 70 to 140 px/s. Dodge-able by one roll at 12 frames of i-frames | design |

Check: the roll covers 48 px in 0.3 s. At 190 px/s peak that is plausible for an ease-out curve (mean speed 160 px/s). Tune against play.
A bot can validate these numbers (a run of the roll against a projectile ring) before human tuning.

## 3. Facing, drawing and animating from above
- Gungeon: 8 directions, aim follows the cursor, with weapon hand drawn over or under the body (my recollection, unverified). Hades: the character turns freely and the sprite is a 3D model (T4 only says isometric).
- Hairline has no sprite sheets (BRIEF). The player is a **process carrier** built from shapes. In plan view:
  - **Facing is a continuous angle**, not 4 or 8 frames. Rotate the shape rig by the angle, then quantize the drawn pixels to the grid. At 12 px size, rotation shimmer shows. Fix: snap the body angle to 16 steps (22.5 degrees), but keep the aim part (a lens or probe arm) at full angle. (design)
  - **Movement stays 8-way (input), facing is free (aim).** Mouse or right stick aims. With keyboard only, face the last move direction.
  - **Body parts from above:** a core disc, 4 legs or pads that walk in a gait driven by distance travelled (2 phase groups, alternating), a probe arm that points at the aim angle. Gait phase = distance / stride length (stride 6 px, design). Standing: legs relax in 0.1 s.
  - **Squash and stretch:** along the move vector, 1.15x stretch at peak roll speed, 0.9x squash on stop (design).
  - **Lean:** shift the body 1 px against acceleration. Shadow does not shift. This gives a fake height.
  - **Roll in plan view:** the body tumbles. Draw a rotation of the core's markings by 360 degrees over the roll, shadow stays round and shrinks by 15% at mid-roll (as if lifted). Cheap and readable.
  - **Normals from above:** the body writes a dome normal (centre faces up, edges tilt out). Lit by a lamp, the body gets a highlight toward the light. Rim light works as in the side view.
- Use the same rig data format as `research/physics-animation.md` (verlet tails, springs). Tail and legs just live in a plane.

## 4. Wall collision: circle vs tile
- Method (T9, T10 sourced, algorithm is my synthesis):
  1. Move on X by dx. Find tiles overlapped by the circle's box. For each solid tile, find the closest point on the tile rectangle to the circle centre. If distance < radius, push out along (centre - closest). 
  2. Repeat for Y with dy.
  3. Doing it per axis gives wall sliding for free (T9). The closest-point test gives smooth rounding at tile corners instead of sticking (T10 classifies by Voronoi region, which is the same thing).
- Substeps: cap the move per step to radius/2 (2.5 px). A roll at 190 px/s moves 3.2 px per frame, so use 2 substeps. (design)
- Corner help: if the circle hits a corner within 3 px of the tile edge, nudge it sideways (a corner-slip). Source: a Construct forum thread says the sprite should slide at a corner (sourced vaguely).
- Chip floor plan walls are long thin traces. Many are 1 to 2 tiles wide. Radius 5 px vs tile 8 px is fine. Use an 8 px tile so one tile is about two thirds of a body width (design).
- Some floor-plan features block movement but not light (see 6), and some block light but not movement (a thin wire you step over). Keep two masks: `solid` and `opaque`. Same idea as the "transmit" channel in L, section 7.
- Pits: gaps between wires are "oxide" floor. Falling is not a thing in plan view. Hazards use damage zones instead.

## 5. Room layouts
- Dead Cells pace in plan view means: rooms of 1 to 3 screens, 2 to 4 enemy groups, exits locked until clear (Gungeon and Hades style, common knowledge, unverified numbers).
- Design values at 480x270: a combat room is 30 x 17 tiles of 16 px, or 60 x 34 tiles of 8 px. I suggest 8 px tiles with rooms 1.5 to 3 screens wide (design).
- Layout is from the floor plan, see section 7. Each room is a **block** (a cell cluster) and corridors are **routing channels**.
- Use hand-made room templates with process variation (BRIEF premise: wafer lot, yield). Variation rules: a random subset of cells is "dead" (a dud: a wall), a random few vias are open (a gate to a new path).

## 6. How the lighting pipeline changes in plan view
Base pipeline is in L ("Recommended design"). What changes:

| Stage in L | Side view | Plan view change |
|---|---|---|
| G-buffer normals | xy plus height. Camera looks along z. | Same camera axis, but now the camera looks along the surface normal of the floor. Floor normal is (0,0,1) everywhere. Normals now come from the **height of each feature**: a wire is a raised strip, so its edge normals tilt outward. Write height h into the buffer, derive normal from the gradient of h (Sobel on 3 px). |
| Light direction | Mostly from the side, 2D light in the plane. | Light sits **above the floor** at height Lz. N.L = dot(N, normalize(Lxy - Pxy, Lz - h)). Without Lz, the floor goes flat. Set Lz about 24 px (design). |
| Shadows | Occluders are the tiles in the view plane. | Occluders are **tall objects on the floor**. A wall of height H casts a shadow of length H x d / (Lz - H) away from the light (similar triangles). Walls are not infinite blockers. Two options below. |
| Occluder mask | One mask. | Two masks: `opaque` (blocks light, full height) and `low` (a wire, casts a short shadow). |
| SDF | Static SDF per room by EDT. | Same. Build it from the `opaque` mask. Add a second SDF for `low` with a smaller step budget. |
| Rim light | N.z term, back light. | Floor features have almost no N.z change, so rim comes from the lit edge of each strip. Keep the rim term. Use it on bodies. |
| AO | From SDF. | Same, and stronger. Floor plans are full of narrow channels, and AO at channel edges gives depth for 4 taps. |
| Parallax | None. | 1 px per metal level (section 1). Optional. |

Two ways to do shadows (pick by cost):
1. **Hard-edged "true" plan shadows.** Visibility polygon from the light: angular sweep over wall edges (T7, T8 sourced). It gives a polygon that you draw as a mask. Cost is CPU: O(n log n) in the edge count, a few hundred edges per room, so under 0.2 ms (estimate). Use it for the player light and hero lights. Merge tiles into long edges on the CPU first (run-length per row and column).
2. **SDF march (L technique 3), kept as the default.** It also gives soft penumbra for free (S10), which looks like extended light sources. Reuse it with one change: treat a pixel as lit if the march from the pixel to the light hits a wall tall enough to cover Lz at that distance. For a first cut, ignore height and march in the plane. That is a wall of infinite height. It is cheap and reads fine for floors where walls are tall relative to the light.
- Recommendation: SDF march with infinite-height walls for the large lights, plus a **drop shadow** for `low` features: sample the height map at the pixel offset by (light direction x height). That is a 1-tap fake shadow (design, similar to common 2D drop shadow practice, no source).
- **Player light:** a faint lamp on the player (radius about 4 body widths, L section "Dark rooms") still applies. In plan view it also reveals rooms: with the visibility polygon you can add **fog of war** (draw only what the polygon sees, dim memory). That is the Gungeon/Hades-like room clarity tool, and it is optional.
- Everything else in L (bloom, grade LUT, palette quantize, quality ladder) is unchanged. The budget is the same, since the pass count is the same. Add 1 tap for the drop shadow.

Pixel-lit look with normal maps when the camera looks straight down:
- A normal map holds orientation. From above, a flat floor has the same normal everywhere, so the normal map shows nothing. Gaps come from **height**, not from painted normals. Use bevel normals at feature edges (a 1 to 2 px ramp), which a 2D art pipeline can bake from the shape's distance field (S19 and S18 are related normal-map methods, from L). 
- Dead Cells normal-lit backgrounds (L S17) were side views. For plan view, it is the **bevel** that gives the look.

## 7. A chip floor plan as a level
Facts (sourced from T11 to T14 unless noted):
- Standard cells are placed in **rows**. Every second row is flipped upside down so adjacent rows share a power rail (T11, T12). VDD and VSS rails run along the row boundaries (T12). The VSS rail is drawn wider than VDD in one design, because it carries about twice the current (T12, patent claim, not universal).
- Each metal layer has a **preferred direction**, and it alternates between layers (T14), for example M1 horizontal, M2 vertical (T13). This is the Manhattan model: most wires only turn 90 degrees (T14 text).
- Vias connect layers, and each adds delay, so routers minimise layer changes (T14).
- Routing channels: in older channel-based routers, wires run in the gap between cell rows (T11 says flipped rows with no gaps go with non-channel routing). Modern chips route over the cells.
- Pads (bond pads or bumps) sit at the edge of the die, or in an array. Placement details were not found. Unverified here.
- Real dimensions are not sourced. Do not print numbers like "M1 pitch 40 nm" until the facts agent checks them (see `research/hardscifi-scale.md`).

Mapping to levels (design):
| Chip thing | Level element |
|---|---|
| Standard-cell row | A long hall with repeating rooms (cells) shoulder to shoulder |
| Power rails (VDD, VSS) | Two bright strips on the hall edges. Energy pickups and a damage hazard if the player touches the wrong one. VSS is wider |
| Flipped rows | Mirror every second hall. Two halls share one rail, so you can cross between them there |
| Routing channel | An open lane between halls with wires crossing. Fast travel, but exposed |
| Wires on the preferred direction | Horizontal wires on one level, vertical on the next. Walls on one layer, bridges on another |
| Via | A door or lift to another metal layer. It is the gate in a metroidvania: some vias need an unlock (a bigger tier) |
| Pad | A big room at the die edge: the boss arena or a shop. Bond wire is the exit to Tier A |
| Macro block (SRAM, PLL) | A large landmark room with its own look |
| Dud cell (yield) | A blocked room. Varies per run |
- Generator idea: choose a floorplan grid of 3 to 5 row halls, add a pad ring, place 2 to 3 macros, run a simple router (A* on a grid with alternating-direction costs) to lay trace walls and channels. The path the router finds becomes the main route. This is also the content-aware design for "metal layers seen from above": layers are shown as height levels (section 1).
- "Hot spot" rooms: high current rows glow (thermal). Real basis: current density and electromigration (needs a source from `hardscifi-scale.md`).

## 8. Risks
- Aim and move mapping on touch: not tested. Needs a twin-stick or auto-aim design.
- Numbers in section 2 are design guesses. No source gave Hades, Gungeon or Nuclear Throne exact speeds. Tune with the bot.
- Height-aware plan shadows are my derivation (similar triangles), not from a source.
- No page was fetched. The Hades stats doc is fan-made.
