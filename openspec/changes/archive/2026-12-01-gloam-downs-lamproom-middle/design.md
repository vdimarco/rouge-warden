# Design: light the dark middle of the Lamp-room

## Sources
- **Light the path, keep dark between the lights.** Robert Yang, "Level design workshop: how to light" (2017), https://www.blog.radiator.debacle.us/2017/12/level-design-workshop-how-to-light.html. Light the route and the exits, and keep dark places between the lit ones so the lit ones lead. Here the posts light the strip to the door and leave dark floor between the pools.
- **Lights along the route pull the player forward.** David Shaver and Robert Yang, GDC 2018, "Invisible Intuition: Blockmesh and Lighting Tips to Guide Players and Set the Mood", https://gdcvault.com/play/1025179/Level-Design-Workshop-Invisible-Intuition.
- **Leading lines.** "Guiding the player: leading lines in The Vanishing of Ethan Carter" (Game Developer). A row of objects points at the goal. Here the two pairs of posts point at the door.
- **Light draws the eye to exits.** Unity, "Level design basics: guiding players without telling them", https://unity.com/blog/level-design-basics.
- **The lamp itself.** James Gurney's notes on candlelight, already cited in the biome: a hot core with a fast falloff. The lamp road's posts (`gloam-downs-lamproom-fix`) are our own, and the lit way reuses them.

These pages were read in the diagnosis of this change. The technique is the game's own baked lamp (`ctx.lamp`: a material turns onto its lit ramp near a lamp), with a visible source for each pool. Nothing is copied from Hades, Dead Cells or any other game.

## Cause
Ink Studio's lamp falls off as `(1 - d/r)^2` (`sculpt.js`). The nearest lamps, the well's pool, the ability post's lamp, the map table's pool and the Keeper's Lamp, end 3 to 4.5 m short of the strip at x 0, z -1 to 3. The hall camera aims at the lamplighter at z 3.8, and the centre of the frame lands on that strip about 2.2 m past the figure. So the middle was the lamplighter's dark red cloak over unlit floor.

## Options tried (scratch bakes, measured at device scale 2)
| Option | Middle at 1280 | Verdict |
|---|---|---|
| Move the map table's pool or the well's pool | 0.192 to 0.196 | No visible change |
| Lower or raise the camera's pitch | 0.185 to 0.191 | Middle unchanged; frame darker |
| Lift the floor ramp | 0.253 | A flat even wash; ruled out |
| A haze spot from life | 0.198 | A flat haze; ruled out |
| One lantern hanging over the strip | 0.200 to 0.214 | Small gain for 8 KB |
| A low fire ring on the strip | 0.219 | In the path, hidden by the figure |
| Four low wood posts (chosen) | 0.262 | Lights a lit way to the door; the posts lead the eye |

## Decisions
- **Four posts, two pairs.** Near pair at x ±1.15, z 1.6; far pair at x ±1.75, z -0.5. Each lamp hangs 0.3 m in over the path at 1.12 m, with `ctx.lamp(r 4.2, k 1.25)`. The first try had the far pair at ±1.15; from the start camera its lamps covered the map table, so the far pair moved out. The walk between the near posts is 2.3 m.
- **The door's crown.** The hall-look e2e asks the crown to be 1.4 times the frame. A brighter middle raises the frame, so the crown fell to 1.40 at 800x600. Two changes bring it to 1.43 to 1.46 at the wide layouts: the 7 arch stones turn onto a stone-only lit ramp (stone 3 to 4) and no longer end on sand, and the glow behind the crown fan uses fire 2 in place of fire 1. A stronger crown fire did not help: on the old ramp it made the arch darker.
- **The download.** The posts alone cost about 6 KB. The far moor in front of the hall (res 2.2 to 2.8), behind it (2.6 to 3.2), and behind the back wall (0.5 to 0.62) pay for them. Coarser terrace was tried and dropped: it lifted the bottom of the view. The download is 0.411 MB with the 0.42 MB limit.
- **The places in `hub.js`.** `PATH_POSTS` and `pathLamp()` sit next to `ROAD`, so the bake and `life.js` agree on the lamps.

## Measured
Start view, new save, device scale 2. Middle is the centre cell of a 5 by 5 grid.

| Layout | Middle before | Middle now | Frame now | Crown over frame now |
|---|---|---|---|---|
| 1280x720 | 0.191 | 0.262 | 0.222 | 1.43 |
| 800x600 | 0.190 | 0.251 | 0.224 | 1.45 |
| 844x390 | 0.183 | 0.247 | 0.219 | 1.46 |
| 390x844 | 0.208 | 0.269 | 0.214 | 1.62 |
| 360x640 | 0.229 | 0.273 | 0.212 | 1.62 |
| 320x640 | 0.221 | 0.278 | 0.212 | 1.57 |

CPU check: mean 0.223 to 0.235, flagstones 0.202 to 0.245, middle band 0.88 to 1.21 times the mean, near white 0.08%. At 1280x720 the top third is still brighter than the bottom (0.265 against 0.172), so the light still runs toward the door.

## Repeatable checks
- `node games/gloam-downs/bake.mjs lamproom --check`: the new rule "no dark middle" (`MID_BOX` in `lib/check.mjs`: 0.25 to 0.75 wide, 0.4 to 0.6 high, less the lamplighter's box) at least the frame's mean. Main fails it at 0.88.
- `qa/lab/gloam-downs-hall-look.e2e.mjs`: at each of the six layouts the centre cell is at least the frame and under 1.6 times it. Main fails it at 1280x720, 844x390 and 800x600.
