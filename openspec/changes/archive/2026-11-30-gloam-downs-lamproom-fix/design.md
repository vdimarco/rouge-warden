# Design: fix the lamp-lit Lamp-room

## Sources
The sources of the first pass stand (its design.md "Sources"). None of their pages could be opened here, so they are cited by title only. This pass adds no new technique; it takes away the ones that failed.
- **A dark door framed by light.** Doors in lit halls read when the leaf stays dark and the light is round it: the frame, the gap and the floor before it. This is the "doorway light" idea from James Gurney's Gurney Journey (2008), already cited in the first pass. Here it is the crown lamp above, a thin hot line in the side gaps and the old glow under the door. Not opened.
- **Light baked into colour, not laid over it.** The walls keep the Sunken Gaol's way: a lamp turns a material onto its lit ramp (`ctx.lamp`, `bake.mjs` fixMat), so the stone keeps its blocks. Emissive discs on a wall hid the stone; they are gone.
- **The lamp road.** Our own: the braziers' posts and the lanterns' glass, repeated smaller out onto the moor, the way a lit path leads off in the gaol's own torch rows. No outside source fits.
None of this copies Hades, Dead Cells or any other game.

## What failed, and why
- **The door.** The crown fire (r 7.5) and a second lamp in front of the planks turned the wood onto its lit ramp, which ran to brass and sand. Two emissive washes then lay on top. The iron bands' lit ramp ran to fire[1], so they turned red. Now the planks use `{ r: wood 0 to 1, g: wood 1 to 2 }` and the bands `{ g: iron 0 to 1 }`: lit, they stay wood and iron. The washes and the front lamp are gone. The side gaps are 27 still sticks a side of fire[2], fire[3] under 1 m.
- **The beams.** Seen from the hall camera, a beam 4.6 m up at z -3.6 or -6.2 is close to the eye and wide on the screen. Its few large splats drew as a flat band (oak) or a row of discs (the rod). Any beam there crosses a back station's view. So there are none.
- **The Keeper's Lamp.** On a 3 m stand by the table, it crossed the kiln and door views from near the camera. It is now 0.35 m tall on the table's near corner, with a 3 m pool.
- **The kiln and the bell.** The kiln had a bigger fire, a 1.1 pool, five soot discs and a wall wash. The bell had a lantern halo, a wall wash and two cressets of r 5.5 beside it. Now the kiln fire is 0.95 (k 0.9, r 4.2), its pool 1.2 at 0.7, and the back cressets k 0.75, r 3.6.
- **The moon.** Still sticks and discs of stone[3], stone[4] dithered on a warm floor read as smudges. The moon is the scene's key light already; the patches added nothing that read as moonlight.

## The download
The splat codec (`ink-studio/src/splat-codec.js`) writes blocks of 2048 rows. In a block, positions are quantized only if the block spans 13.1 m or less on each axis, and the covariance is packed only for axial splats. So the gzipped size depends on where block edges fall, and a few hundred splats moved early in the bake shift every later block. That is why sizes jumped by up to 14 KB for small changes. Laying the scenery's rows out by place was tried (a Morton sort of 3, 6 and 12 m cells): it halved the raw position columns but made the file 13 to 36 KB bigger, so it was dropped. Measured costs that are not noise: the six cold cressets cost 7.5 KB for 1,300 splats (thin bars at res 0.06), the Keeper's stand and the crown fan about 2 to 5 KB each. These were made coarser (res 0.07 to 0.1). Other cuts: the front crates 0.05 to 0.08, the parapet 0.1 to 0.15, the front pillars 0.11 to 0.14, the well 0.08 to 0.095, the terrace step 0.12 to 0.16, the moor round the walls 0.4 to 0.5, and no rug, tongs or wick sticks.

Result: 0.410 MB with the 0.42 MB limit (10 KB left), splats 147,179, scenery 132,927. Adding a lantern over the ability post cost 7 KB for 0.001 of mean luminance, so it was not kept.

## The start view
Measured by `qa/lab/gloam-downs-hall-look.e2e.mjs` and the session's scratch tools on 1280x720 shots at device scale 2. Before the first pass: red over blue 0.083, luminance std 0.114. First pass: 0.058, 0.110. Now: 0.074 new and 0.087 grown, std 0.110. A grown save changes 5.4% of the start view (first pass 2.9%). The spread of values did not widen; the frame is lit as dark floor and warm pools, and the CPU check's mean is 0.223 of a 0.22 minimum, so there is no room to darken more.

## Repeatable checks
`gloam-downs-hall-look.e2e.mjs` takes page shots at device scale 2 and reads them back in the page through a 2D canvas. It checks: the door's box in frame at the six layouts; the crown region 1.4 times the frame or more and the planks darker than it; at 1280x720 the top third brighter than the bottom third and red over blue 0.06 or more; a grown save changing 4% or more of the view; and with reduced motion 1% or fewer pixels changing over 0.5 s.
