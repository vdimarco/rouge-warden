# Dead Cells: how it looks and how it was made

Status: partial. Web search worked. Page fetches were blocked by the network proxy (gamedeveloper.com, 80.lv, jikguard.com did not resolve). All facts below come from search-result excerpts, not full pages. Anything not seen in an excerpt is marked "unverified".

## Sources
- S1: Thomas Vasseur, "Art Design Deep Dive: Using a 3D pipeline for 2D animation in Dead Cells", Game Developer (Gamasutra), Jan 2018. https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i- (mirror: jikguard.com, wnhub.io/news/art/item-13775)
- S2: "Interview With the Developers of Dead Cells", 80.lv. https://80.lv/articles/interview-with-the-developers-of-dead-cells
- S3: "Art Design Deep Dive: Giving back colors to cryptic worlds in Dead Cells", Game Developer. https://gamedeveloper.com/production/art-design-deep-dive-giving-back-colors-to-cryptic-worlds-in-i-dead-cells-i-
- S4: Haxe blog, "Shiro Games Technology Stack" (Heaps engine). https://haxe.org/blog/shirogames-stack/
- S5: Chinese translation of S1 at 32comic.com (source of the 30 FPS line).
- S6: The Siege and the Sandfox devlog on Game Developer (uses Dead Cells as normal-map example).

The GDC talk itself (Vasseur) was not found. The Game Developer article is the written version of the same material. The talk is unverified.

## Pipeline: 3D model to 2D pixels (S1, S2)
- Motion Twin chose 3D-to-2D because hand-drawing Flash animation "took ages" and did not meet quality goals. The team needed pixel art without hand-drawing every retake. (S1)
- Vasseur was the only artist for the first year. He modelled and animated everything. (S1)
- Models and animation were done in 3ds Max by one person. (S2)
- Steps: model and skeleton in 3ds Max, export FBX, render with a homebrew tool at a very small size with no smoothing. (S1 via secondary summary)
- Animation is authored on keyframes like 2D animation. Poses are checked first. In-between frames are added only after the poses read well. (S1)
- Each frame is exported as PNG plus a normal map. A basic toon shader then renders the volume. (S1)
- Backgrounds and decor are hand-painted pixel art, then redrawn as normal maps, so the dynamic 3D light system tints and gives relief to them. (S2)
- Engine: Haxe with the Heaps engine, GPU shaders in HxSL. (S4; the Dead Cells link comes from a former-dev forum comment, treat as probable.)

## Numbers
- Character height: about 50 px in game. Source: secondary summary of S1 and a later write-up. Verified in two excerpts, not in the primary text.
- Animation rate: S5 says 3D makes 30 FPS animation easy. Whether the shipped game plays at 30 or 60 is unverified.
- Native resolution: unverified. No excerpt gave it. Do not state a number as fact.
- Frame counts per clip: unverified.
- Palette size per biome: unverified.
- Bloom strength and grading values: unverified. One tutorial site gives numbers but is unsourced marketing advice. Ignore it.

## Palette and biome identity (S3)
- Three pillars: saturated palette, Celtic architecture, alchemy.
- Rule: always saturated, never welcoming.
- Indoor biome Toxic Sewers uses a complementary palette. Outdoor Promenade of the Condemned uses an analogous palette.
- Alchemy ties lore, monsters, gameplay and biomes together, so biomes feel linked.
- Backgrounds use the same three pillars, which keeps very different biomes coherent.
- Roles: Vasseur art director and lead artist. Gwenael Masse decor artist.
- Per-biome hex values: unverified.

## Lighting, outline, rim, bloom
- Normal-map dynamic lighting on characters and backgrounds is confirmed (S1, S2).
- Enemies and environments emit coloured light that affects nearby pixels. (S2)
- Need to stand out drove colours, lighting and animation choices. (S2)
- Glow is used for crits and magic. Only a secondary source says so.
- Outline method and rim light: unverified. The toon shader implies a flat-banded look. The black outline is visible in screenshots but no source describes how it is made.
- Palette swaps for enemy tiers: unverified secondary claim.
- UI style: unverified. Not covered in any excerpt.

## Lessons from others (S6)
- Normal maps work best to "sculpt" large forms, not fine detail.

## What Hairline copies, and what it changes
Copies:
- Characters as a small 3D-like model animated on keyframes, rendered to a tiny target with no smoothing. Hairline does this live in WebGL2 instead of baking PNGs.
- Normal map beside every colour pixel, lit by dynamic coloured lights. Hairline derives normals from the procedural shapes, not from a 3ds Max render.
- Hand-set pose keyframes first, then in-betweens.
- Emissive pixels cast coloured light on neighbours.
- Backgrounds lit with normals, so light gives relief.
- Hero about 50 px tall as a starting target. Tune after a look test.
- One palette rule per biome: pick complementary for indoor, analogous for open spaces. Keep it saturated but not welcoming.
- A single unifying theme per world (Dead Cells: alchemy; Hairline: fabrication).

Changes:
- No baked sprite PNGs. Brief rule 4 forbids bitmap character sheets, so the body is drawn by shaders and lit at runtime.
- Biome identity comes from physical scale and real light sources: EUV violet-blue, laser red, plasma, thermal orange, electron blue. Each tier gets its own palette and its own physics.
- Pillars become: saturated palette, fab-floor and chip architecture, lithography.
- Resolution, fps and palette sizes are Hairline's own choice, not Dead Cells facts. Record them in docs/DECISIONS.md and mark them as design choices.
- Frame rate: animate at the game tick, with clips stored as keyframes. Do not claim Dead Cells uses 60 or 30.
- Open items to verify later: native resolution, frame counts, outline method, UI. Retry once gamedeveloper.com and 80.lv are allowed.
