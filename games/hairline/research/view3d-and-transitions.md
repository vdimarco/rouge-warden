# View 3D and transitions (side, top down, 3D)

Scope: BRIEF item 13. Part 1: a small 3D mode in the WebGL2 low-res pixel renderer. Part 2: the transistor world from real geometry. Part 3: view transitions and the shrink switch. Part 4: engine layering.

Marking rules. "Sourced" = found this session by WebSearch (snippet only; the page was not opened). "Computed" = arithmetic from sourced numbers. "Memory" = from my own knowledge, not checked here. "Unverified" = do not ship as fact until checked. "Game license" = a number chosen for play.

## 1. A small 3D mode in the pixel renderer

### 1.1 Choose the technique

| Technique | Cost at 480x270 | Collision | Look | Verdict |
|---|---|---|---|---|
| Low-poly meshes, rasterized to a G-buffer | Cheap. Cost is vertices (few) plus 130k pixels. | Boxes, easy | Crisp planes, normal-lit | **Use** |
| SDF raymarch of the whole scene | 130k px x 32-64 steps x N primitives per frame. Fine on a GPU, bad on SwiftShader (estimate, unverified). | Needs SDF on CPU too | Smooth, blobby | Only for small effects (carriers, field glow) |
| Voxels (3D texture + DDA march) | Medium. 128^3 R8 = 2 MB. | Trivial (grid) | Most "pixel" | Use the grid for collision only, not for drawing |

Reason: a transistor is mostly boxes and prisms (fin, gate, spacer, contact, metal). Instanced boxes plus a few tapered prisms are enough. One instanced cube mesh with per-instance matrix, color id and material id draws the whole transistor in 1-2 draw calls.

### 1.2 Pixelated 3D look: what others do

- Dead Cells: Motion Twin renders 3D models of the hero and monsters into 2D sprites with a small in-house tool; modelling and animation were done in 3DS Max. Sourced: Motion Twin interview on 80.lv ("Interview with the developers of Dead Cells"); Thomas Vasseur's art deep dive, JikGuard write-up "Art Design Deep Dive: Using a 3D pipeline for 2D animation in Dead Cells". Hairline does the same thing live: 3D shapes in, low-res pixels out. We do not bake sprites.
- Pixel-perfect outlines from depth and normals: compare the depth and normal of the four neighbours (up, down, left, right). Big depth jump = outline color. Big normal jump with no depth jump = highlight color on convex edges. Sourced: David Holland, "3D pixel art rendering" (Godot, reproducing t3ssel8r's look); The Codec blog "PixelArt". Use the 4-neighbour kernel to keep lines 1 px wide.
- No blending. Anything that resamples or anti-aliases breaks the post steps. Sourced (same Codec blog). So: nearest filters, no MSAA, palette quantize last.
- Shimmer: when the camera moves, pixels crawl. Common fix is to snap the camera to the texel grid and carry the sub-pixel offset into the final upscale. A 2026 paper, "Texel Splatting" (Dylan Ebert, arXiv 2603.14587), keeps pixels fixed to geometry instead. Sourced from search result text; read the paper before choosing. For Hairline start with snap + sub-pixel offset (cheap, known).
- Return of the Obra Dinn: 3D scene rendered in grayscale, then converted to 1-bit by dithering. Pope moved from Bayer to blue-noise, and mapped the dither on a sphere around the camera so it holds still when the camera turns. Sourced: PlayStation Blog "How Lucas Pope created the unique 1-bit art style of Return of the Obra Dinn"; Alan Zucconi "Shader Showcase Saturday #11". Hairline use: a stable ordered dither before palette quantize. Orbit-camera rotation makes screen-space dither swim, so for the 3D tier use object-space (world-space) dither coordinates or a sphere map as Pope did.
- Octopath Traveler (HD-2D): 3D environments, 2D sprites, tilt-shift depth of field. Memory; unverified. Take only the idea of a shallow depth blur, and only if budget allows. It breaks the "no blending" rule, so apply it before quantize, never after.
- T3dium (t3ssel8r "Drawing the Line on 3D Pixel Art" / Pixel Perfect): the transcript exists on SozAI (sourced as a search hit only). I did not read it. Unverified for details; the Holland and Codec pages cover the same ideas.

### 1.3 Pipeline for the 3D view (shares the 2D light pass)

1. Geometry pass into the low-res MRT: RGBA8 albedo+material id, RGBA8 normal (view or world) + roughness-ish byte, depth texture. Same size as the 2D G-buffer (480x270), so the same lighting pass can read it.
2. Shadows (see 1.4).
3. Light pass: the same deferred lights as the other views. Each light reads albedo, normal and depth, reconstructs position from depth. Emissive (channel glow, plasma) goes to the same emissive target, so bloom is shared.
4. Outline pass (depth and normal, 4 neighbours).
5. Palette quantize + dither. Upscale nearest, integer scale.

Depth precision: use a depth texture (24 or 32F), reversed or not; the scene is tiny (about 300 nm across), so the near/far ratio is small.

### 1.4 Shadows at low cost

- The scene is small. One shadow map covers all of it, so cascades are not needed. A cascaded map would be wasted work. Use one 512x512 depth map (262k texels, still cheaper than the main pass costs in color) for the one shadow-casting directional or spot light, with a 3x3 PCF or one hard tap. Pixel style likes hard edges, so one tap plus a slope bias is fine.
- Point lights: a cube shadow map is 6 passes. Too much. Give the 3D tier at most 1 shadow map light and treat other lights as unshadowed.
- Contact shadows: screen-space march along the light direction in the depth buffer, 12-16 steps at 480x270. Cheap and it fits the "SDF-lit" 2D look. Use it for small lights, plus the gate wrap and fin gaps.
- Capture a baked ambient: the transistor is static, so bake ambient occlusion per instance (vertex color) in the build tool.
- Memory: Microsoft DirectX and common engine docs describe cascaded shadow maps for large view distances. Not needed here.

### 1.5 Camera

- Chase camera: a spring arm behind the player at yaw you control. Cast the arm against the boxes (AABB ray test) and shorten it. Smooth with critically damped spring. Clamp pitch 15-60 degrees.
- Orbit: yaw by stick or A/D with a fixed pitch. Allow 8 snapped yaw stops (45 degrees) in the first slice. Snapped stops keep pixel art tidy and help controls on keyboard.
- Fixed iso: true isometric elevation is arctan(1/sqrt 2) = 35.264 degrees (computed). Pixel art "2:1 dimetric" uses arctan(0.5) = 26.565 degrees (computed). The 2:1 line gives clean pixel stairs. Recommend 26.565 with yaw 45.
- Recommendation for the slice: fixed 2:1 dimetric with 4 snapped yaw views (Fez-like, see 3.1). It is cheapest to test, and every view is legible. Add the chase camera only if play tests need it.
- Ortho or perspective: use orthographic. Pixel size stays constant, so pixels do not change size with depth. Hairline is about a scale story, so a perspective feel comes from lighting and fog (a fog toward the palette's dark).

### 1.6 Controls and collision in 3D

- Input: the same action names as the other views (move, jump or lift, dash, attack, shrink). Move relative to camera yaw. Keyboard 8-way; pad stick analog. Touch: left virtual stick + buttons, as in the 2D tiers.
- Player shape: capsule or an upright AABB (player is a "process" in a carrier; the carrier shape is ours). AABB is easiest against box geometry.
- Collision: world is a list of AABBs (plus tapered prisms approximated by stacked boxes) and a voxel occupancy grid built from them at load. Move one axis at a time (X, then Z, then Y), sweep against boxes, push out by the smallest axis. Fixed step 1/120 s. Step height up to 0.25 of the body for stairs. Slides along walls for free.
- Gravity in 3D: the first tier explained it as a pad grip. In tier C, forces at 30 nm are surface-dominated (see hardscifi-scale.md). Game license: keep a light "carrier on the surface" pull toward the nearest surface (wall or floor), so the player can walk on fin sidewalls. Surface-walking on the fin wraps well with the gate wrap, and it is simple: gravity = direction to the surface the player stands on. Mark as game license.
- Physics extras (small): electrons as particles with Verlet drift in a field; field = gradient from the gate voltage. Keep it a visual layer, no collision with the player except damage.
- Hit stop and i-frames work the same as in the other views (shared player process).

### 1.7 Performance budget (integrated GPU and SwiftShader)

Targets (estimates, to be measured by `qa/hairline/` perf test):

| Item | Budget |
|---|---|
| Frame | 16.6 ms at 60 fps on a mid laptop iGPU |
| 3D geometry | at most 20k triangles, at most 3 draw calls (instanced boxes, prisms, player) |
| Shadow map | 1 x 512x512, depth only |
| G-buffer | 3 attachments at 480x270 (130k px) |
| Lights | at most 12 per frame in the light pass, tiled or looped with early out |
| Contact shadow | 12-16 steps |
| Post | outline + quantize + upscale, about 3 full-screen passes |

At 130k pixels even an iGPU has lots of slack. The risks are the number of passes and any raymarch.

SwiftShader (software WebGL in headless Chromium): expect about 1 frame per second for heavy shaders. The repo already works around this with a `?test` mode that steps the game with a fixed dt instead of wall time (Gloam Downs QA; see AGENTS.md). Do the same: `?test` freezes time, advances N fixed steps, then reads pixels. Run Chromium with `--disable-gpu` for the browser checks as First Breath's QA does. Test the 3D view at Fast quality, with the shadow map at 256 and no contact shadow. Memory: these are the same flags the repo's other QA uses; confirm in `qa/first-breath/`.

Quality ladder for tier C: High (shadow 512 + contact + bloom) / Medium (shadow 256, no contact) / Fast (no shadow, baked AO only).

## 2. The transistor world from real geometry

Goal: a world a player can walk on, built from real numbers, scaled to one table. All lengths in nm.

### 2.1 Numbers that are sourced

| Item | Value | Source |
|---|---|---|
| Silicon lattice constant | 0.543 nm | brief; hardscifi-scale.md |
| Intel 22 nm FinFET (Tri-gate): fin pitch / height / width | 60 / 34 / about 13 nm | WebSearch result summarising Intel data (page from pc.watch and wikichip, not opened) |
| Intel 14 nm: fin pitch / fin height / fin width / gate pitch | 42 / 42 / 8 / 70 nm | same; 14 nm fact sheet on wikichip; AnandTech "Intel's 14nm Technology in Detail" |
| Intel 14 nm minimum metal pitch | 52 nm | pc.watch (Japanese article) |
| Intel 10 nm: fin pitch / fin height / gate pitch / fin width | 34 / 53 / 54 / about 7 nm | Intel Technology and Manufacturing Day deck (slideshare); Wikichip 10 nm article |
| IBM 2 nm nanosheet test chip (2021): 3 stacked sheets, each 5 nm thick x 40 nm wide; gate length 12 nm; 44 nm pitch; stack about 75 nm tall | | Tom's Hardware "IBM unveils world's first 2nm chip"; IBM Research blog "Introducing the world's first 2 nm node chip" (gate length 12 nm, dry inner spacer, bottom dielectric isolation) |
| Single-sheet extreme device: Intel, 6 nm gate length, 3 nm thick sheet | | IEEE Spectrum, "tsmc-n2" related coverage (title as returned) |
| Sheet thickness control | silicon loss of 0.5 nm or less in the release etch | Semiconductor Engineering, "What's different about next-gen transistors" |
| High-k metal gate | HfO2-based, first in volume at Intel 45 nm (2007), high-k-first gate-last flow, 20% more drive current, more than 5x less source-drain leakage | Intel press release 2007-11-11; Intel "High-k and Metal Gate Transistor Research" page; Register 2007-01-27; Physics Today |
| 45 nm EOT 1.0 nm, contacted gate pitch 160 nm, min gate length 35 nm | | UCSB ECE124D slides (secondary; deck not opened) |
| Trench contacts with local routing at 45 nm | | same UCSB deck |
| Node names ("7 nm", "2 nm") are marketing. They do not match any physical dimension. | | Wikipedia "2 nm process" (sourced); AGENTS-style rule: never use the node name as a length |

Caution: some web snippets mixed Intel 10 nm with foundry 7 nm. Treat them as different. Intel 10 nm roughly matches TSMC and Samsung 7 nm in density, but fin numbers differ by company.

### 2.2 Computed from the sourced numbers

- Effective channel width of a FinFET fin: W_eff = 2 x H_fin + W_fin. Gate wraps 3 sides (top and two walls).
  - 14 nm: 2 x 42 + 8 = 92 nm per fin. 10 nm: 2 x 53 + 7 = 113 nm per fin. (computed)
- Nanosheet: each sheet is wrapped on 4 sides: W_eff = 2 x (W + T).
  - IBM: 2 x (40 + 5) = 90 nm per sheet; 3 sheets = 270 nm. (computed)
- Fin width of 8 nm = about 14.7 lattice cells (8 / 0.543). 5 nm sheet = about 9 cells. (computed) Good fact for the atomic-tier hook.
- Fin pitch 42 nm vs fin width 8 nm: the gap between fins is 34 nm. A player carrier (about 6-10 nm wide at this tier, game license) fits in the gaps and not in the fin.
- Gate length 12 nm (IBM) is 22 cells.

### 2.3 Real structure (Memory, textbook; needs a citation pass)

Parts, bottom to top, with real material. Cite: Colinge, "FinFETs and Other Multi-Gate Transistors" (Springer 2008); Sze and Ng, "Physics of Semiconductor Devices"; Hisamoto et al., IEEE Trans. Electron Devices 2000, "FinFET: a self-aligned double-gate MOSFET scalable to 20 nm"; Auth et al., VLSI 2012, Intel 22 nm Tri-gate; Natarajan et al., IEDM 2014, Intel 14 nm; Loubet et al., VLSI 2017, IBM stacked nanosheet; Bae et al., IEDM 2018, Samsung 3 nm MBCFET. All memory; not opened. Mark each as unverified until opened.

1. Substrate: bulk silicon wafer (p-type for nMOS). Floor of the 3D world.
2. STI (shallow trench isolation): silicon dioxide in the trench between fins. Fin sticks out of it. Game floor between fins = oxide. Fin height above oxide = "fin height" in the tables.
3. Fin: silicon, slightly tapered (wider at the base). Channel is the part under the gate. Taper angle about 2-5 degrees (unverified).
4. Gate stack, wrapping 3 sides of the fin:
   - interfacial oxide (SiO2) about 0.5-1 nm (unverified),
   - high-k HfO2 about 1.5-2 nm (unverified),
   - work-function metals (TiN-based for pMOS, Ti/Al-based for nMOS; unverified details),
   - fill metal (tungsten or cobalt; unverified which, varies by node).
   Total EOT about 1 nm (sourced for 45 nm; later nodes are not checked).
5. Gate spacers: silicon nitride-like dielectric on both sides of the gate. Thickness about 5-8 nm (unverified). They set the gap from gate to contact. In nanosheet devices there are also inner spacers between the sheets at the gate edge (sourced: IBM "dry inner spacer").
6. Source and drain: epitaxial silicon-germanium for pMOS (compressive strain) and phosphorus-doped silicon for nMOS (tensile strain). The epi grows on the fin ends in faceted diamond shapes. (memory)
7. Contact: a trench contact on S/D (sourced at 45 nm as "trench contacts"), with silicide at the interface, then via to M0/M1. Metal pitch 52 nm at 14 nm (sourced). Min metal pitch on Intel 10 nm about 36 nm (memory; unverified).
8. Gate contact: a via on top of the gate, historically placed off the active area. Contact over active gate (CoAG) is newer. I found no source for it this session. Unverified.
9. ILD: low-k dielectric fills the volume. Draw as translucent fog or leave empty, because the player lives in the gaps.

Nanosheet-specific: sheets stacked vertically (3 in IBM's test), released by etching out SiGe sacrificial layers; gate fills the gaps between sheets. Sheet-to-sheet spacing: **unverified**. Game value: 10 nm (game license) until a source is read. Stack height 75 nm sourced (Tom's Hardware), but it may include more than the sheets.

### 2.4 Game scale table (proposal, add to docs/SCALE.md)

| Game thing | Real thing | Value used | Status |
|---|---|---|---|
| 1 world unit in tier C | 1 nm | 1 | design |
| Fin height / width / pitch | Intel 14 nm | 42 / 8 / 42 | sourced |
| Gate pitch | Intel 14 nm | 70 | sourced |
| Nanosheet | IBM 2 nm test chip | 5 x 40, 3 sheets, Lg 12, pitch 44 | sourced |
| Spacer | | 6 | unverified, game license |
| HfO2 layer | | 2 | unverified |
| Player carrier (tier C) | | 6 wide | game license |
| Camera view | | about 200 nm wide at 480 px = 0.42 nm per pixel | design |

At 0.42 nm per pixel the 8 nm fin is about 19 pixels wide. The 2 nm HfO2 layer is about 5 pixels: a visible glowing skin. That is a good, readable fit.

World choice for the slice: one 14 nm-style FinFET area (fins, one gate, spacers, epi S/D, contacts) and one short nanosheet stack room (3 sheets), as the boss arena or the second half. The brief says "keep small".

## 3. Transitions

### 3.1 How games switch dimension

- Fez: 3D world seen as four 2D views. The player rotates the view and the 2D platforms realign. Phil Fish: Fez is "about exploring a 3D world from four distinct 2D points of views". Sourced: Wikipedia "Fez (video game)"; Game Developer "The dimensions of Fez"; Phil Fish interview on Game Developer. A fan blog (veeenu, "FEZ: engine algorithms and ideas") says collision ignores the dimension that faces away; blog interpretation, unverified. Lesson: the data is 3D; each view is a projection with its own collision rule.
- Super Paper Mario, Echochrome, Crush, Nebulus: named in the same wave by Fish and reviewers. Sourced as a mention only. I found no source on their rules this session. Super Paper Mario flip (2D to 3D by a button) and Echochrome's perspective rule (things that look connected are connected) are memory; unverified.
- Super Mario Odyssey: a pixelated pipe takes Mario into a 2D 8-bit section in the 3D kingdom. The music changes. The return morphs Mario from 2D back to 3D. The sections sit inside the world. Sourced: MarioWiki "8-bit pipe"; GamesBeat "Super Mario Odyssey's interdimensional travel is one of its best visual tricks"; Twinfinite; PowerUp Gaming. Lesson: a diegetic portal, a sound cue, a visual morph.
- A Link to the Past dungeons: top-down floors connected by stairs, with a floor change and a loading wipe. Memory; I found nothing this session. Unverified. Lesson: stairs are a doorway, not a camera move.
- Paper Mario (the first two): paper cutout 2D characters in 3D sets. Memory; unverified.

### 3.2 Hairline: the shrink is the switch

Premise from the brief: the player is a process printed into a smaller carrier. The view changes because the carrier tier changes. Three beats.

1. Trigger: the player reaches a "print port" (real thing: the interface where the next carrier is instantiated; in the world a via/contact or a lithographic exposure site) and uses the shrink ability.
2. Carrier printing cutscene (short, 2-3 s, skippable after the first time): the old carrier dissolves into a pattern, an EUV-style exposure sweeps over it (13.5 nm light, from the brief), the pattern resolves into the new carrier. Text card: "Tier B: plan view" with the real scale number. This is the codex hook.
3. View swap under cover of the exposure flash. The camera and the world swap in the middle of the white-out, so no pop is seen.

Three ways to hide the swap, in cost order:

- A. Dither dissolve. Render old view and new view into two low-res targets. Final pass picks per pixel with a Bayer or blue-noise threshold that rises over 0.6 s. Stays pixel-pure (no true blending), looks like the dithering we already use. Cost: two scene renders for 36 frames; fine. In SwiftShader, test by stepping.
- B. Zoom. Both worlds stay centered on the same anchor. Scale the old view up (nearest, integer steps 1x, 2x, 4x, 8x) while the new view scales up from 1/8 to 1x. Real basis: the video in the brief is an infinite zoom. Use a log-scale zoom so each step looks equal.
- C. Wipe with the exposure beam (a line sweeping across the screen, the old view on one side and the new one on the other). Matches the EUV theme.

Recommend A + B + a printing flash (the cutscene covers the swap).

### 3.3 Share one anchor, one light system, one player process, one save

- Anchor continuity: pick a physical link between views, so the player goes down a real path. Side (cross-section of metal stack) -> top down (plan view of a cell layout) -> 3D (the transistor under that cell). The player drops through a via (M1 -> M0) in the side view, appears on the plan view of the cell, and shrinks into the contact of a source/drain, which stands as a pillar into the 3D scene. The 3D tier starts on top of a contact pillar looking at a fin. This is real stack order: gates and contacts are under the metal. (memory, textbook)
- One coordinate space: store the player pose in nm in a single "tier space" with the tier number. Each view maps it: side uses (x, y) as (along-wire, depth in stack), top down uses (x, z), 3D uses (x, y, z). When the tier changes, the position is remapped around the anchor by the scale ratio between tiers (SCALE.md). Values in the save are in nm and the tier id.
- One light system: lights are data `{pos(x,y,z), color, radius, intensity, shadow}`. Side and top-down views use z = 0 for flat lights. The 3D view uses all three components. The light pass takes the G-buffer and reads `lights[]` regardless of view. Same quantizing palette and same bloom.
- One player process: stats, abilities, inventory, health ("process state") live in the core. A view only reads inputs, writes intent (move vector, jump, dash, attack, shrink) and renders.
- One save: JSON with player process, tier unlocks, codex flags, run seed, and `view` (derived from tier). No view-specific data in the root; each view has its own `rooms` map under the world key. Matches worldgen-structure.md's save format (see that file).

## 4. Recommended engine layering: one core, three view modules

```
core/            (no view code)
  loop.js        fixed step (1/120 s physics, render at display rate), test mode with stepped time
  input.js       actions: move, jump, dash, attack, shrink, interact (keyboard, pad, touch)
  state.js       player process, tier, codex flags, save/load
  scale.js       SCALE.md as data; remap(pos, tierA, tierB, anchor)
  rng.js, audio.js, event bus
render/          (shared)
  target.js      low-res target + integer upscale
  gbuffer.js     MRT layout shared by all views (albedo, normal, depth, emissive)
  lights.js      light list + deferred light pass (reads gbuffer)
  post.js        bloom, outline (depth+normal), quantize+dither, upscale
  transition.js  dither dissolve, integer zoom, exposure flash; takes two views' output
views/
  side/    index.js  tiles, slopes, one-way platforms, Dead Cells controller; draws to gbuffer in 2D (z = depth layers)
  plan/    index.js  8-way move, wall and trace occluders; draws to gbuffer, top-down shadows
  solid/   index.js  instanced boxes/prisms, AABB sweep, camera rig, shadow map; draws to gbuffer in 3D
```

View module interface (same for all three):

```
{
  enter(state, anchor)         // build the scene around the anchor for this tier
  update(dt, input, state)     // fixed step; returns events (hit, pickup, shrinkRequest)
  draw(ctx)                    // fills the shared gbuffer + emissive, and registers lights
  exit(state)                  // writes the anchor and pose back into state
  hitTest / collide            // internal
}
```

Rules:

1. Views never touch the canvas or the light pass. They only fill the G-buffer and the light list. The light and post passes are shared. This is what makes the pixel look equal across views.
2. Only core/state.js is saved. Views rebuild from state + seed, so a load goes to any view.
3. Enemies are data (a process that picks behaviour per view): same 4 enemy types, each with 3 small "view bodies" (side, plan, solid). One AI brain, three shapes. Keeps scope low.
4. Transitions are a core service: `transition.run(fromView, toView, kind)` renders both views for the duration, then drops the old one.
5. Tests: node tests for core (state, scale remap, collision sweeps with no GL); browser smoke per view in `?test` stepped mode; one test for each transition checking the first and last frame against the views' own frames.
6. Order of work: core + render + side view first (done in the main plan), then plan view, then the solid view last. The solid view reuses gbuffer.js and lights.js unchanged. That is the check that the layering holds: if the 3D view needs a change in lights.js, the light data format was wrong.

## 5. Open questions and gaps

- Unverified: spacer thickness, HfO2 and interfacial oxide thickness in modern nodes, sheet spacing in IBM's stack, CoAG, taper angle, M0 pitch. Next step: open the Intel 14 nm IEDM paper (Natarajan 2014), IBM's VLSI 2017 stacked nanosheet paper (Loubet) and the AnandTech 14 nm article, and fill the table.
- I did not open the pages behind the search hits; all "sourced" values come from search snippets. Confirm before a codex entry cites them.
- Super Paper Mario, Echochrome and Link to the Past transition details: no source found. Do not quote them in the codex.
- Performance numbers are estimates. Measure with the `qa/hairline/` perf test on a real iGPU, and on SwiftShader in `?test` mode.
- Texel Splatting (arXiv 2603.14587) may beat camera snapping. Read before building the 3D camera.

## Sources (names)

- Motion Twin, "Interview with the developers of Dead Cells", 80.lv. Thomas Vasseur, Dead Cells 3D pipeline deep dive (JikGuard, 80.lv "Case study: Dead Cells character art pipeline").
- David Holland, "3D pixel art rendering" (davidholland.netlify.app). The Codec, "PixelArt" blog (thecodecofficial.github.io). ProPixelizer docs, "Edges and Outlines". Dylan Ebert, "Texel Splatting", arXiv 2603.14587. t3ssel8r, "Drawing the Line on 3D Pixel Art" (YouTube; transcript on SozAI).
- Lucas Pope on Obra Dinn, PlayStation Blog 2019-10-17; PC Gamer "Lucas Pope on the challenge of creating Obra Dinn's 1-bit aesthetic"; Alan Zucconi, "Shader Showcase Saturday #11".
- Intel, 14 nm technology fact sheet (wikichip PDF); AnandTech, "Intel's 14nm Technology in Detail" (anandtech.com/show/8367); pc.watch.impress.co.jp (Hiroshige Goto, 14 nm); Intel Technology and Manufacturing Day 2017 10 nm deck; WikiChip Fuse, "IEDM 2017 + ISSCC 2018: Intel's 10nm".
- IBM Research blog, "Introducing the world's first 2 nm node chip"; Tom's Hardware, "IBM unveils world's first 2nm chip"; IEEE Spectrum, TSMC N2 and IBM 2 nm articles; Semiconductor Engineering, "What's different about next-gen transistors"; Nature Electronics research highlight on Samsung "Nanosheet FETs at 3 nm" (IEDM 2018).
- Intel press release 2007-11-11 (45 nm high-k metal gate); Intel "High-k and Metal Gate Transistor Research"; The Register 2007-01-27; Physics Today "Semiconductor industry switches to hafnium-based transistors"; UCSB ECE124D "HiKMG" slides.
- Wikipedia, "Fez (video game)", "2 nm process"; Game Developer, "The dimensions of Fez" and Phil Fish interview; veeenu blog "FEZ: engine algorithms and ideas"; MarioWiki "8-bit pipe"; GamesBeat on Mario Odyssey interdimensional travel; Twinfinite; PowerUp Gaming.
- Textbooks (memory, not opened): Colinge, FinFETs and Other Multi-Gate Transistors; Sze and Ng, Physics of Semiconductor Devices; Hisamoto et al. 2000; Auth et al. VLSI 2012; Natarajan et al. IEDM 2014; Loubet et al. VLSI 2017; Bae et al. IEDM 2018.
