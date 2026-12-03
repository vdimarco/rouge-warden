# Hairline: art direction

The locked references in `refs/locked/` are the look targets (see `LOCKED.md`): `anchor.jpg` (side), `topdown.jpg` and `topdown_mood.jpg` (plan), `transistor3d.jpg` (3D), `hero_sheet.jpg` (hero), four enemy sheets and `boss_latchup.jpg`. This file follows audit decisions A2 (hero size), A3 (hero design) and A4 (dither rule).

Earlier mood sources, looked at before the locked set existed:
- `refs/generated/probe_copper_wire.jpg` (test render, mood only, not locked): a boxy gray-and-cream robot with an amber antenna and cyan eye slits, walking on a copper pipe. Dark teal background of cyan electron columns and copper pipes. Copper ramps from dark brown through orange to pale yellow. A chip with gold pins at the right. Chunky pixels, 1 px dark outline, warm rim and cyan glow.
- `refs/video/frame_03.jpg`: a copper-brown "city" stack in zoom blur. Warm brown and pink with green flecks.
- `refs/video/frame_23.jpg`: a blue-gray maze of wires in plan view with soft depth blur. Cool white-blue highlights on slate.
- `refs/video/frame_21.jpg`: an orange-red helical structure under hot light. Black background, saturated red-orange, white highlights.
- `refs/video/frame_18.jpg`: the black and white Bell Labs photo (the 1947 transistor story). Not a style source.
- `refs/video/frame_06.jpg`: a board with a die and a blue light cone. Dark navy.
- `refs/video/frame_01.jpg`: a die photo, tan blocks on dark blue lines, inside a blue-lit circle (the lens).
- The other frames are talking head, stock photos and machine renders. They give no style beyond metal grays.

What the frames teach: strong warm and cool contrast, saturated light on near-black, metal that catches rim light, thin bright lines on dark.

## 1. Resolution and pixel scale

- Native render target: **480 x 270** (16:9). Source: lighting and WebGL research.
- Integer upscale, nearest filter, no smoothing. 4x at 1920x1080 (exact), 2x at 960x540, 3x at 1440x810. Letterbox if the window is not a multiple. On a phone use the largest integer that fits, with bars.
- One game pixel = one render pixel. Bloom and lighting run at 480x270. The glow is chunky.
- Pixels per tile: **16** side view, **8** top down. 3D uses the voxel-like unit of the tier (see `SCALE.md`).
- Whole-pixel positions at draw time. Shake and camera move in whole pixels. Never rotate pixel art by non-integer steps; rotate shape rigs, then quantize.

## 2. Hero size and design (audit A2, A3)

The design is `refs/locked/hero_sheet.jpg`. Older numbers (12 px wide, 24 px tall, a 6 x 2 visor slit, four pad feet, a backpack) are void.

- Width: **20 px** in tier A (side) and tier B (top down). **24 px** in tier C (3D).
- Side view: about **34 px tall** with the antenna (the hero is about 2 tiles). Head about 20 x 14. Torso about 14 x 10. Legs 6. Antenna 4.
- Top down (round 4): a standing three-quarter figure, 20 px wide and 29 px tall, as in `topdown.jpg`. Head top and one face, visor, antenna, torso, two arms, two legs. Each of the 8 facings is its own drawing. No part is turned. The origin is at the feet. The older text (head top 20 across and 14 deep, hands and feet peek out, a 2 to 3 px lean) is void.
- 3D: 24 px wide, about 41 px tall (the side sizes times 1.2).
- Head: a big rounded box, the widest part. One small dark ear slot on each side.
- Visor: a wide panel on the face, not a slit. Dark bezel about 16 x 8 (`#1a1220`), cyan panel about 12 x 4 (`#5ff3ff`), bright core about 6 x 2 (`#e8ffff`). In the side view the panel sits on the front half of the head, as in the left figure of the sheet.
- Antenna: a copper pipe 2 px thick (`#d9772c`) on a dark collar. It rises 3 px, then bends 90 degrees to the front for 3 px. Amber tip 2 x 2 (`#ffb23d`, core `#fff3c8`) with a glow. On the sheet the tip is the same copper as the pipe. The amber tip is the lead's choice (A3), so the antenna reads at small size.
- Torso: a box with one dark chest slot about 4 x 1. Two arms about 3 px thick with a cuff band and a small gripper hand. Two block legs about 5 px wide with a 1 px dark sole.
- Collider: about 14 x 28 (side). Top down hurt circle about r 7 (the old r 4 times 20 / 12). The physics owner sets the final values.
- Enemies: small 10 to 16 px, medium 24 to 32 px, large 48 to 64 px, boss 120 to 180 px.
- Readability rule: at a quarter of its size the hero is a cream block with a cyan bar and one amber pixel on top.
- The part sizes above are targets within 1 px. The overall 20 x 34 (and 24 px in 3D) is fixed.

## 3. Palette rules

- Each biome has a fixed palette of 24 to 26 colours, plus a shared set (hero, UI, FX) of 16. Hairline picks these (Dead Cells palette sizes are unverified).
- Ramps of 4 to 6 steps per hue. Shadows shift toward blue-violet. Highlights shift toward warm yellow or white. Do not use pure black for outlines or darks; use the darkest ramp colour.
- Final pass quantizes to the biome palette with a stable ordered dither (Bayer 4x4, fixed to screen pixels; world-space for 3D).
- **Dither rule (audit A4):** a surface is flat ramp steps. Bayer dither appears only in a narrow band at the boundary between two ramp steps. The band is about a quarter of a step wide in light level. No surface may be a full-area checker. A check: in a flat lit area of 16 x 16 px, at most a quarter of the pixels differ from the main colour.
- Saturated, never welcoming (Dead Cells rule). Keep at least one colour contrast of warm against cool in every frame.
- Ambient never goes to black: floor of 12 to 18% of albedo, tinted by biome.

### Shared (hero, UI, FX), 16 colours
`#1a1220` outline, `#f2e6d0` shell light, `#c9b79a` shell mid, `#6e5f52` shell dark, `#5ff3ff` visor, `#e8ffff` visor core, `#ffb23d` antenna, `#fff3c8` antenna core, `#ffffff` hit flash, `#ff4d4d` damage, `#7bff9a` heal, `#d9772c` Fabrication, `#3fe0ff` Signal, `#7a52e0` Tolerance, `#e8e4dc` UI text, `#0b0d14` UI panel.

### Hub: Scribe Lane (24)
`#0b0c10 #14161d #1e222c #2c323f #424b5c #5f6b80 #8793a8 #b8c2d2 #3a2a1a #6a4a2a #a87a3e #e0b060 #ffe0a0 #12303a #1f5a66 #3fe0ff #5a1f1f #a03a2a #ff7a4a #3d3a2a #6e6a44 #aaa468 #d8d49a #fff4d0`

### B1: Package and upper metal (26), complementary copper vs cyan
- Dielectric and voids: `#04080c #08121a #0c1c26 #12303a #1a4350`
- Teal mids: `#1f5a66 #2b7b86`
- Copper ramp: `#3a1d10 #6b3216 #a2501f #d9772c #f2a24a #ffd08a`
- Electron cyan: `#0b5a73 #1596b8 #3fe0ff #bff8ff`
- Barrier and steel: `#2a3238 #4a555c #7d8a90 #b6c2c6`
- Hot and contaminant: `#ff5a2a #ffd36b #ff8fb0`
- Plan floor, grey-violet (round 4, from `topdown.jpg`): `#2b2536 #433c50`. B1 is now at the limit of 26.

### B2: Die floor plan (25), analogous blue to violet with a gold rail accent
- Darks: `#05060d #0a0d1c #11162b #1a2140 #242d56`
- Slate: `#34406e #46568c #5f72a8 #8497c4 #b4c2e2 #e0e8f6`
- EUV violet: `#2a1458 #4a2a9a #7a52e0 #b49cff`
- VDD gold: `#5c4310 #a67a1e #e0b040 #ffe08a`
- VSS teal: `#1d5c5c #3fa6a0`
- Hot row: `#ff6a3a #ffc070`
- Cell fill: `#2d7a5a #6fd49a`

### B3: FinFET cell (26), analogous indigo to mint with orange accent
- Darks: `#03030a #07071a #0d0f2a #151a44 #1f2660`
- Fin silicon: `#2c3a70 #4c64a8 #7f9ad8 #bcd0f5`
- STI oxide: `#12404a #1d6a72 #3aa6a6`
- HfO2 skin: `#6ff0e0 #d8fff6`
- Gate metal: `#5a5240 #8e8466 #c8bc90`
- Epi source and drain: `#1f6a4a #38b07a #8ef0b8`
- Hot carrier: `#ff7a2a #ffc46a #fff0c0`
- Latch-up: `#6a1a6a #c03ab0 #ff8ae8`

### Palette per view note
Same hero colours in all biomes. The hero always keeps its cream shell, so it is the lightest warm thing on screen.

## 4. Outline and rim light

- **Outline:** 1 px, only on characters, interactables, pickups, and large foreground silhouettes. Colour: `#1a1220` for the hero; the darkest ramp colour of the object for others (dark hue-shifted, not black). Built from depth jumps (4 neighbours). Normal jumps with no depth jump give a 1 px highlight on convex edges instead. Background decor gets no outline.
- **Rim light:** 1 px band on the edge facing the back light. Colour = biome accent: B1 cyan `#3fe0ff`, B2 violet `#b49cff`, B3 mint `#6ff0e0`, hub warm `#ffe0a0`. Strength 60% of the accent. Formula: pow(1 - N.z, 3) x max(dot(N.xy, L.xy), 0) x colour [H].
- **Top down:** floor features get a 1 to 2 px lit edge from bevel normals and a 2 to 3 px drop shadow. Tall things get longer shadows. Lamp height Lz about 24 px.
- **3D:** outline from depth and normal jumps (4 neighbours), world-space dither, orthographic, no MSAA.

## 5. Light colours

All light is a game license. Real sources set the colour.

| Light | Colour | Use | Basis |
|---|---|---|---|
| Electron or signal | cyan `#3fe0ff` | current in wires, taps, hero visor | convention (L4) |
| Thermal | ramp `#a02a1a` dull red, `#ff5a2a`, `#ffd36b`, `#fff4d0` white | hot wires, hot rows, hot carriers | blackbody colour with temperature [B] |
| EUV 13.5 nm | violet `#7a52e0` (false colour; 13.5 nm is invisible) | print ports, exposure sweeps, B2 pulses | 92 eV photon [D] |
| CO2 laser 10.6 um | red `#ff3b30` (false colour, infrared) | later biome, pre-pulse and main pulse | TRUMPF [S] |
| Tin plasma | blue-white `#bfe8ff` core, `#7a52e0` halo | later biome | 25 to 50 eV plasma [S] |
| HfO2 glow | mint-white `#d8fff6` | gate skin in B3 | stylised high-k layer |
| Latch-up | magenta `#ff8ae8` | boss column | stylised |
| Hub lamp | warm `#ffd79a` | workshop light | stylised; a lab microscope lamp (the hub is in the FA lab) |

Each light is data `{pos(x,y,z), color, radius, intensity, shadow}`. Max 8 shadowed lights per frame, 16 total (High).

## 6. Environment shading

- Pixel art with normals: shapes write albedo, a normal and a height per pixel. Metal gets bevels (a 1 to 2 px lit edge on top and left, dark on bottom and right), with specular steps in the ramp (3 steps: base, mid highlight, hot).
- Copper: ramp `#3a1d10` to `#ffd08a`; edge highlight from the light. Barrier layer: a 1 to 2 px dark teal-gray line around copper (`#2a3238`, `#4a555c`), real TaN/Ta barrier.
- Dielectric: flat dark teal steps, with dither only in the band between two steps (A4); no outline.
- Silicon fins: blue-steel ramp with a mint HfO2 1-px skin.
- Fog: each biome fades far layers toward its darkest colour. 2 to 3 parallax layers in side view, 1 px per metal level in top down.
- Particles: 1 to 2 px, palette colours only, no alpha blend. Fade by size, or by a dither on the particle itself.

## 7. UI style

- A fab dashboard. Thin 1 px frames, near-black panels (`#0b0d14`), cream text (`#e8e4dc`), biome accent for the active element.
- Font: a 5 x 7 pixel font, drawn from data (no external font file). Minimum text height 7 px at 480x270. Numbers in a monospaced 5 x 7 face. All caps for labels, sentence case for codex.
- HUD (top left): Integrity as a segmented bar (a segment is 10 HP). Tj as a vertical 8-segment thermometer: blue to amber to red, with a tick at 105 C. Charge as 5 small cells. Weapons in two slots (bottom left). Skills in two slots (bottom right).
- Minimap: a wafer-map style grid of small squares (dies). Visited rooms bright.
- Damage numbers: 5 x 7 digits in `#e8e4dc`, crit in `#ffb23d`.
- Codex card: 1 px frame, a diagram, 3 lines of text, a source line in dim cream.
- Touch: buttons at least 44 CSS px on the shorter side.
- Transition card: "TIER B: PLAN VIEW. 100 nm" in the pixel font.
- Respect reduced motion and a shake option.

## 8. Never do

1. Never use a bitmap sprite sheet for a character. Bodies are drawn live.
2. Never smooth, blur or scale with linear filters. Nearest only. No MSAA.
3. Never use pure black outlines or pure black rooms.
4. Never use more colours than the biome palette plus the shared set.
5. Never draw an enemy with right angles and an antenna. That is the hero's silhouette.
6. Never change the hero's colours between views or biomes.
7. Never rotate pixel art at non-grid angles on screen.
8. Never show an [U] number as fact in the UI or codex.
9. Never say the transistor is alien technology as fact.
10. Never use a node name ("3 nm") as a size.
11. Never draw "hundreds of layers" for logic.
12. Never use a placeholder box or flat grey. Every shape has a lit, shaded surface.
13. Never use text under 7 px high.
14. Never let a glow wash out the hero. Keep the hero the lightest warm shape in the frame.
15. Never use camera shake without the option to turn it off.
16. Never blend after palette quantize.
17. Never mix 2D and 3D pixel sizes: one render pixel is one render pixel in all views.
18. Never cover a whole surface with a checker dither (A4).
19. Never draw the hero with a visor slit, a backpack or four pad feet. The locked sheet has a visor panel, two arms and two legs (A3).
