# Gloam Downs: fix the lamp-lit Lamp-room

## Why
The player asked: "lamp room is boring make it more interesting and beautiful". The first pass (`2026-11-30-gloam-downs-lamproom-alive`) made the hall warmer and more furnished, but two reviews at device scale 2 found it broke the things a player looks at:
- The run door, meant as the landmark, was washed to a pale panel with red stripes. It read as a banner, not a door.
- An oak rafter and an iron tie-rod drew as a flat yellow band and a row of grey discs over the back stations.
- The kiln and the Ember bell turned into orange blobs under washes and halos.
- The moon patches on the floor read as blue smudges, not moonlight.
- The walls near lamps went flat tan and lost their stone.
- The terrace stayed a dead end, and its fireflies drew as flat green squares.
- A grown save barely showed in the start view, and the frame was cooler than before.
- The download limit went to 0.425 MB, past the brief's 0.42 MB cap, with 1.6 KB left.
- The canonical spec failed `openspec validate --strict` (two requirements over 500 characters), and some Check lines used scratch tools.
- A click on a station from 2.5 to 3 m opened its card and shut it on the next frame (this was there before).
- A near sound started at its full low level at its edge, so walking over the edge was a step.

## What changes
1. The door keeps its own colour: planks and iron bands whose lit ramps stop at the wood's and the iron's own tones, studs, and a thin line of hot light in the gaps at its sides. The plank washes and the lamp in front of them go.
2. No beams over the hall. The Keeper's Lamp becomes a small cage lamp on the map table's corner.
3. No emissive washes on any wall. The lanterns lose their baked halo (life's halo stays). The kiln's fire, pool and soot go back to near their old size; the back cressets light less far.
4. No moon beams or patches, and no pane colours on the floor. The dust drifts by the pane window only.
5. A lamp road: four low lamp posts out on the moor before the terrace, past the walk map. No fireflies.
6. Lit hall cressets are bigger (a larger flame, halo and floor pool), and the parapet is a dark, warm stone, not a cold blue band.
7. Thin props that cost a lot of download go: the rug, the tongs and the spent wicks. Some hidden or dark solids are coarser. The download limit is 0.42 MB.
8. `USE.shut` goes from 2.5 to 3.4 m, past the 3 m click.
9. A held near voice fades to silence over the last metre before its edge.
10. A new e2e, `qa/lab/gloam-downs-hall-look.e2e.mjs`, measures the start view in the repo. The spec's requirements are shortened.

## What does not change
- No station moves. Each stays within 6 m of the walk and at least 3.2 m from the others.
- The calm hall camera, its pitch from the first pass, the growth rules (`kindledCount`, `CRESSET_AT`, the tally) and the sound voices.
- No gameplay file changes. No new save field. No paid generation. Nothing from Hades or Dead Cells.
- The other places bake byte for byte as before.
