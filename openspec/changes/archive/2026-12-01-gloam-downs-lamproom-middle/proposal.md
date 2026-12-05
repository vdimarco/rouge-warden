# Gloam Downs: light the dark middle of the Lamp-room

## Why
The player asked: "fix the dark middle of the lamp room". The last change (`2026-11-30-gloam-downs-lamproom-fix`) made the hall lamp-lit but left this undone. At the wide layouts the middle of the start view was the darkest part of the frame: 0.191 at 1280x720, 0.183 at 844x390 and 0.190 at 800x600, against a frame of about 0.21. Behind the lamplighter the camera frames 5 m of bare floor between the well and the ability post. No lamp reached it, so it sat at the floor's dark tone.

## What changes
1. A lit way: four short dark wood posts line the worn strip between the well and the map table (`hub.js` `PATH_POSTS`). Each carries a squat amber lantern with an iron cap on its top, and each lantern lights a warm pool on the floor. There is no arm over the path. Life gives each lamp two small halo dabs that stay amber and never grow, and no moths.
2. The near pair stands 1.5 m either side of the middle, 1.55 m ahead of the lamplighter's start. The far pair stands 2.25 m out. From the start view, all four lanterns stand clear of the map table. The far pair's light is a little softer, so it does not compete with the door. Each post stands on a point of the walk map's grid, so it is a wall the lamplighter stops at.
3. The arch stones over the run door go on a lit ramp of stone only. The crown lamp's glow is one step warmer and its fire a little stronger. So the door's crown still reads 1.4 times the frame or more with the brighter middle.
4. The far moor in front of and behind the hall, and the moor behind the back wall, are coarser. The camera does not see them. This pays for the posts.
5. A new rule in `bake.mjs --check` (`MID_BOX`) and new checks in `gloam-downs-hall-look.e2e.mjs`: the middle of the start view is at least as bright as the frame, no lantern covers the map table, and no mint flecks show round the lanterns. `gloam-downs-hub.test.mjs` checks that each post is a wall in the walk map.

## What does not change
- No station moves. The stations stay reachable, within 6 m of the path and 3.2 m or more apart. The click, the card and its 3.4 m shut do not change.
- The hall camera does not change.
- The door stays a dark plank door framed by light. The kiln and the Ember bell keep their shapes.
- No flat lift: the floor ramp, ambient light and sky light do not change. The other places bake byte for byte as before.
- No paid generation. Nothing from Hades or Dead Cells.
