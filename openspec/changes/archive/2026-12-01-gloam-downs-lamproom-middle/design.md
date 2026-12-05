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
- **Four posts, two pairs.** Near pair at x ±1.5, z 2.25, with `ctx.lamp(r 4.2, k 1.25)`. Far pair at x ±2.25, z -0.5, with `ctx.lamp(r 3.6, k 1.0)`. Each lantern sits on its post's top at 1.1 m (`pathLamp`).
- **Review fixes (second pass).** The first pass had posts at ±1.15 and ±1.75, each lamp on an arm reaching 0.3 m in over the path, pale wood, near-white glass, and three moths per lamp. Three faults came from that:
  - From the start view, a far lamp sat on the map table's front-left corner. Now every lantern projects clear of the table at all six layouts. The hall-look e2e checks it with `__gloam.project` (the lantern's disc against the table's box), and that check fails on the first pass at 800x600.
  - The moths and the pale halo (`LAMP_PALE` on a brighten) drew as flat mint squares beside the new lamps, in the middle of the frame. The lit way's lamps are now `bare` in `life.js`: two small halo dabs close round the glass (0.05 to 0.1 m out, not 0.12 to 0.28 m) that never grow or turn pale, and no moths. The hall-look e2e counts mint pixels round each lantern on a shot with the page's buttons hidden (the green PARRY ring sits over a lantern on phones): 0 at all six layouts. On the first pass that count fails at 1280x720.
  - Walking up, the near pair with its inward arms read as a pale gallows framing the lamplighter, with near-white disc lamps and a ring of round amber halo discs. Now the post is short dark wood (its lit ramp stops at wood 2, as the door's planks do), with no arm, the glass is fire 1 to 2 (amber), not fire 2 to 3, and the halo is the two small dabs above. In the map view, near-white pixels fell from 0.43% (first pass) to 0.11% (main: 0.11%), and bright pixels from 1.19% to 1.25% (main: 1.20%).
  - The posts were not walls. The walk map samples the scenery at points 0.25 m apart, and a 0.07 m post between two points left no mark, so the lamplighter could walk through it. Each post now stands on a grid point (`PATH_POSTS` are multiples of 0.25), and the lamplighter stops 0.39 m from its centre (probed in the page by walking at each post from both sides). `gloam-downs-hub.test.mjs` checks that each post's cell is a wall.
- **The near pair moved forward** to z 2.25. There, at ±1.5, its lanterns project either side of the map table, and its pools reach a little nearer the lamplighter. The clear walk between the near posts is about 2.86 m (3.0 m between centres, less each post's 0.07 m radius); in the walk map 11 open cells lie between them. The nearest station standing point (the well's) is 1.03 m from a post.
- **The door's crown.** The hall-look e2e asks the crown to be 1.4 times the frame. A brighter middle raises the frame, so the crown fell to 1.40 at 800x600. The 7 arch stones turn onto a stone-only lit ramp (stone 3 to 4) and no longer end on sand, and the glow behind the crown fan uses fire 2 in place of fire 1. In the second pass the crown fire goes from k 1.1 to 1.35, and the far pair is softer. The crown is now 1.45 to 1.49 at the wide layouts. (In the first pass, a stronger crown fire on the old ramp made the arch darker; on the stone-only ramp it helps a little.)
- **The download.** The posts alone cost about 6 KB. The far moor in front of the hall (res 2.2 to 2.8), behind it (2.6 to 3.2), and behind the back wall (0.5 to 0.62) pay for them. Coarser terrace was tried and dropped: it lifted the bottom of the view. The download is 0.416 MB (415,704 bytes) with the 0.42 MB limit (the second pass's thicker posts and lantern caps cost about 4 KB). That leaves 4.3 KB, and the splat codec's gzip size can jump by up to 14 KB, so the next change to this place has to pay for itself.
- **The places in `hub.js`.** `PATH_POSTS` and `pathLamp()` sit next to `ROAD`, so the bake and `life.js` agree on the lamps.

## Measured
Start view, new save, device scale 2. Middle is the centre cell of a 5 by 5 grid. "Now" is after the second pass.

| Layout | Middle before | Middle now | Frame now | Crown over frame now |
|---|---|---|---|---|
| 1280x720 | 0.191 | 0.256 | 0.222 | 1.45 |
| 800x600 | 0.190 | 0.245 | 0.224 | 1.46 |
| 844x390 | 0.183 | 0.241 | 0.219 | 1.49 |
| 390x844 | 0.208 | 0.246 | 0.213 | 1.63 |
| 360x640 | 0.229 | 0.252 | 0.209 | 1.64 |
| 320x640 | 0.221 | 0.254 | 0.210 | 1.59 |

CPU check: mean 0.223 to 0.236, flagstones 0.202 to 0.252, middle band 0.88 to 1.25 times the mean, near white 0.08% of the frame. At 1280x720 the top third is still brighter than the bottom (0.265 against 0.172), so the light still runs toward the door.

The floor at the lamplighter's feet (the 5 by 5 row under the middle) is about as it was (0.21 at 1280x720). The lift is in the middle of the frame, where the lamps are, not an even wash. A pool round the figure itself was not added: the download has 4.3 KB left, and the start mat is meant to stay a calm dark place to stand.

## Repeatable checks
- `node games/gloam-downs/bake.mjs lamproom --check`: the new rule "no dark middle" (`MID_BOX` in `lib/check.mjs`: 0.25 to 0.75 wide, 0.4 to 0.6 high, less the lamplighter's box) at least the frame's mean. Main fails it at 0.88.
- `qa/lab/gloam-downs-hall-look.e2e.mjs`: at each of the six layouts the centre cell is at least the frame and under 1.6 times it (main fails it at 1280x720, 844x390 and 800x600); no lit way lantern covers the map table, and no mint pixels show round the lanterns (the first pass fails both).
- `qa/lab/gloam-downs-hub.test.mjs`: each post is a wall in the walk map, 1 m or more from every station's standing point, and the near pair leaves 2.5 m or more of walk.
- `qa/lab/gloam-downs-life.test.mjs`: each lit way lamp has a halo and no moth.
- Mint pixels and near-white pixels in the start, map and door shots (`final/` in the session scratch folder), counted with a short script; and the shots looked at one by one.
