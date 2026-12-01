# Gloam Downs: light the dark middle of the Lamp-room

## Why
The player asked: "fix the dark middle of the lamp room". The last change (`2026-11-30-gloam-downs-lamproom-fix`) made the hall lamp-lit but left this undone. At the wide layouts the middle of the start view was the darkest part of the frame: 0.191 at 1280x720, 0.183 at 844x390 and 0.190 at 800x600, against a frame of about 0.21. Behind the lamplighter the camera frames 5 m of bare floor between the well and the ability post. No lamp reached it, so it sat at the floor's dark tone.

## What changes
1. A lit way: four low wood lamp posts line the worn strip between the well and the map table (`hub.js` `PATH_POSTS`). Each holds an amber lamp on an iron arm that lights a warm pool on the floor. The posts are the lamp road's posts brought inside. Life gives each lamp a halo and moths.
2. The far pair stands wider than the near pair (1.75 m and 1.15 m from the middle), so the map table shows between them.
3. The arch stones over the run door go on a lit ramp of stone only, and the crown lamp's glow is one step warmer and brighter, so the door's crown still reads 1.4 times the frame with the brighter middle.
4. The far moor in front of and behind the hall, and the moor behind the back wall, are coarser. The camera does not see them. This pays for the posts.
5. A new rule in `bake.mjs --check` (`MID_BOX`) and a new check in `gloam-downs-hall-look.e2e.mjs`: the middle of the start view is at least as bright as the frame.

## What does not change
- No station moves. The stations stay reachable, within 6 m of the path and 3.2 m or more apart. The click, the card and its 3.4 m shut do not change.
- The hall camera does not change.
- The door stays a dark plank door framed by light. The kiln and the Ember bell keep their shapes.
- No flat lift: the floor ramp, ambient light and sky light do not change. The other places bake byte for byte as before.
- No paid generation. Nothing from Hades or Dead Cells.
